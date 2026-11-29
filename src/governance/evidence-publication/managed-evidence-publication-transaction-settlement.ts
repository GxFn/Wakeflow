import type { Sha256Digest } from "../../foundation/crypto/sha256.js";
import { type Fail, failWith, ModuleError } from "../../foundation/error/module-error.js";
import { inspectDirectoryTreeCandidate } from "../../foundation/filesystem/directory-tree-candidate-inspection.js";
import { DurableDirectoryTreeCandidateError } from "../../foundation/filesystem/directory-tree-candidate-plan.js";
import {
  type DirectoryTreeCandidateRetirementReceipt,
  DurableDirectoryTreeCandidateRetirementError,
  settleDirectoryTreeCandidateRetirement,
} from "../../foundation/filesystem/durable-directory-tree-candidate-retirement.js";
import type { RootedDirectory } from "../../foundation/filesystem/rooted-directory.js";
import type { WakeflowArtifactWriterStamp } from "../../kernel/wakeflow-artifact-identity.js";
import {
  DemandEventSourcingCommandHandlerError,
  type DemandEventSourcingCommandResult,
  executeDemandEventSourcingCommand,
} from "../demand/event-sourcing/demand-event-sourcing-command-handler.js";
import { DemandEventSourcingRepository } from "../demand/event-sourcing/demand-event-sourcing-repository.js";
import {
  type LoadedDemandEventSourcingRootAuthority,
  loadDemandEventSourcingRootAuthority,
  loadDemandEventSourcingRootAuthorityDuringManagedEvidencePublication,
} from "../demand/event-sourcing/demand-event-sourcing-root-authority.js";
import { upcastDemandEventSourcingStoredEvent } from "../demand/event-sourcing/demand-event-sourcing-upcaster.js";
import type { DemandEventStreamCommit } from "../demand/event-sourcing/demand-event-stream-commit.js";
import { LedgerAuthorityStore } from "../ledger/ledger-authority-store.js";
import { renderManagedEvidenceManifest } from "../evidence/managed-evidence-manifest.js";
import {
  ManagedEvidencePublicationRecordPublisherError,
  type ManagedEvidencePublicationRecordResult,
  publishManagedEvidencePublicationRecord,
} from "./managed-evidence-publication-record-publisher.js";
import {
  computeManagedEvidencePublicationTransactionDigest,
  deriveManagedEvidencePublicationEventSourcingCommand,
  deriveManagedEvidencePublicationRecordTreePlan,
  type ManagedEvidencePublicationTransaction,
} from "../demand/managed-evidence/managed-evidence-publication-transaction.js";
import {
  ManagedEvidencePublicationTransactionStoreError,
  requireCurrentManagedEvidencePublicationTransaction,
  retireManagedEvidencePublicationTransactionJournal,
  type StoredManagedEvidencePublicationTransaction,
} from "../demand/managed-evidence/managed-evidence-publication-transaction-store.js";

/**
 * Wakeflow Governance / Evidence Publication：已耐久Publication Transaction的不可逆边界结算。
 *
 * 本模块只处理Event追加、Event后final前向完成、Event前stale candidate退休，以及
 * journal-last闭合。Config/source准入与stage物化属于Application；本模块不会在
 * Event提交后读取source，也不会把Event回滚为文件删除。
 */

export interface ManagedEvidencePublicationTransactionCompletion {
  readonly eventDisposition: "committed" | "idempotent" | "existing";
  readonly commit: Readonly<DemandEventStreamCommit>;
  readonly record: Readonly<ManagedEvidencePublicationRecordResult>;
  readonly loaded: Readonly<LoadedDemandEventSourcingRootAuthority>;
}

export interface ManagedEvidencePublicationStaleRetirement {
  readonly candidateRetirement: Readonly<DirectoryTreeCandidateRetirementReceipt>;
  readonly loaded: Readonly<LoadedDemandEventSourcingRootAuthority>;
}

export type ManagedEvidencePublicationTransactionSettlementErrorReason =
  | "journal"
  | "event-sourcing"
  | "final"
  | "closure"
  | "recovery-required";

/** Event/final/journal结算无法安全确定时的稳定、脱敏错误。 */
export class ManagedEvidencePublicationTransactionSettlementError extends ModuleError<ManagedEvidencePublicationTransactionSettlementErrorReason> {
  static override readonly code = "wakeflow-managed-evidence-publication-transaction-settlement";
}

const fail: Fail<ManagedEvidencePublicationTransactionSettlementErrorReason> = failWith(
  ManagedEvidencePublicationTransactionSettlementError,
);

function assertCommitRelation(
  commit: Readonly<DemandEventStreamCommit>,
  transaction: Readonly<ManagedEvidencePublicationTransaction>,
): void {
  const expected = transaction.demandEventSourcingAppend;
  const storedEvent = commit.events[0];
  if (
    commit.commitId !== expected.commitId ||
    commit.demandId !== transaction.manifest.demandId ||
    commit.commandDigest !== expected.commandDigest ||
    commit.expectedStreamRevision !== expected.expectedStreamRevision ||
    commit.firstStreamRevision !== expected.expectedStreamRevision + 1 ||
    commit.lastStreamRevision !== expected.expectedStreamRevision + 1 ||
    commit.events.length !== 1 ||
    storedEvent === undefined ||
    storedEvent.eventId !== expected.eventId
  ) {
    fail("event-sourcing", "$event");
  }
  // 升级失败原样上抛：两个调用方的结算把它和事件存储的其他失败一样报成 event-sourcing。
  const event = upcastDemandEventSourcingStoredEvent(storedEvent);
  if (
    event.eventType !== "evidence.managed-evidence-recorded" ||
    renderManagedEvidenceManifest(event.data.manifest) !==
      renderManagedEvidenceManifest(transaction.manifest)
  ) {
    fail("event-sourcing", "$event");
  }
}

/** 加载 Demand 根权威失败（权威自己的，或它下面任何模块的）：闭包无法证明。 */
function mapRootAuthorityError(error: ModuleError<string>): never {
  fail("closure", "$demandRoot", error);
}

/** journal 退休失败：Store 报的恢复需求原样是恢复需求；其余失败（含 Store 下面任何模块的）是 journal。 */
function mapStoreError(error: ModuleError<string>): never {
  if (
    error instanceof ManagedEvidencePublicationTransactionStoreError &&
    error.reason === "recovery-required"
  ) {
    fail("recovery-required", "$journal", error);
  }
  fail("journal", "$journal", error);
}

/** 读取journal仍存在时的完整Demand事务期Authority。 */
export async function loadManagedEvidencePublicationTransactionAuthority(
  demandRoot: RootedDirectory,
  ledgerRoot: RootedDirectory,
  signal: AbortSignal | undefined,
): Promise<Readonly<LoadedDemandEventSourcingRootAuthority>> {
  try {
    return await loadDemandEventSourcingRootAuthorityDuringManagedEvidencePublication(
      demandRoot,
      new LedgerAuthorityStore(ledgerRoot),
      {
        audit: true,
        ...(signal === undefined ? {} : { signal }),
      },
    );
  } catch (error: unknown) {
    if (error instanceof ModuleError) mapRootAuthorityError(error);
    throw error;
  }
}

/** journal缺失时加载普通健康Demand Authority。 */
export async function loadManagedEvidencePublicationHealthyAuthority(
  demandRoot: RootedDirectory,
  ledgerRoot: RootedDirectory,
  signal: AbortSignal | undefined,
): Promise<Readonly<LoadedDemandEventSourcingRootAuthority>> {
  try {
    return await loadDemandEventSourcingRootAuthority(
      demandRoot,
      new LedgerAuthorityStore(ledgerRoot),
      {
        audit: true,
        ...(signal === undefined ? {} : { signal }),
      },
    );
  } catch (error: unknown) {
    if (error instanceof ModuleError) mapRootAuthorityError(error);
    throw error;
  }
}

/**
 * 在真实当前Aggregate上执行Transaction绑定的exact Event命令。`writer` 是本进程的写者戳（C11）：
 * 事务只绑定命令摘要与事件身份，戳不进它们，所以带戳的提交仍与事务对得上。
 */
export async function appendManagedEvidencePublicationEvent(
  demandRoot: RootedDirectory,
  transaction: Readonly<ManagedEvidencePublicationTransaction>,
  signal: AbortSignal | undefined,
  writer: Readonly<WakeflowArtifactWriterStamp> | null = null,
): Promise<Readonly<DemandEventSourcingCommandResult>> {
  try {
    const result = await executeDemandEventSourcingCommand(
      new DemandEventSourcingRepository(demandRoot),
      deriveManagedEvidencePublicationEventSourcingCommand(transaction),
      {
        commitId: transaction.demandEventSourcingAppend.commitId,
        expectedStreamRevision: transaction.demandEventSourcingAppend.expectedStreamRevision,
        writer,
        ...(signal === undefined ? {} : { signal }),
      },
    );
    assertCommitRelation(result.commit, transaction);
    return result;
  } catch (error: unknown) {
    if (error instanceof ManagedEvidencePublicationTransactionSettlementError) {
      throw error;
    }
    if (
      error instanceof DemandEventSourcingCommandHandlerError &&
      error.reason === "concurrency-conflict"
    ) {
      fail("recovery-required", "$event", error);
    }
    // 追加或升级读回失败（命令处理器自己的，或它下面任何模块的）：Event 无效或冲突。
    if (error instanceof ModuleError) fail("event-sourcing", "$event", error);
    throw error;
  }
}

/** 只在Recovery中按Commit ID有界扫描不可变提交历史。 */
export async function findManagedEvidencePublicationCommit(
  demandRoot: RootedDirectory,
  transaction: Readonly<ManagedEvidencePublicationTransaction>,
  signal: AbortSignal | undefined,
): Promise<Readonly<DemandEventStreamCommit> | null> {
  try {
    const commit = await new DemandEventSourcingRepository(demandRoot).findCommitById(
      transaction.demandEventSourcingAppend.commitId,
      signal === undefined ? undefined : { signal },
    );
    if (commit !== null) assertCommitRelation(commit, transaction);
    return commit;
  } catch (error: unknown) {
    if (error instanceof ManagedEvidencePublicationTransactionSettlementError) {
      throw error;
    }
    // 查找或升级读回失败（仓库自己的，或它下面任何模块的）：Event 无效或冲突。
    if (error instanceof ModuleError) fail("event-sourcing", "$event", error);
    throw error;
  }
}

async function publishFinal(
  demandRoot: RootedDirectory,
  transaction: Readonly<ManagedEvidencePublicationTransaction>,
  signal: AbortSignal | undefined,
): Promise<Readonly<ManagedEvidencePublicationRecordResult>> {
  try {
    return await publishManagedEvidencePublicationRecord(
      demandRoot,
      transaction,
      signal === undefined ? undefined : { signal },
    );
  } catch (error: unknown) {
    if (
      error instanceof ManagedEvidencePublicationRecordPublisherError &&
      (error.reason === "commit-uncertain" || error.reason === "durability-failure")
    ) {
      fail("recovery-required", "$final", error);
    }
    // 发布失败（发布器自己的，或它下面 journal、资源合同等任何模块的）：final 无法安全完成。
    if (error instanceof ModuleError) fail("final", "$final", error);
    throw error;
  }
}

async function retireJournal(
  demandRoot: RootedDirectory,
  stored: Readonly<StoredManagedEvidencePublicationTransaction>,
  signal: AbortSignal | undefined,
): Promise<void> {
  try {
    const current = await requireCurrentManagedEvidencePublicationTransaction(
      demandRoot,
      stored.transaction,
      stored.source.node,
      signal === undefined ? undefined : { signal },
    );
    await retireManagedEvidencePublicationTransactionJournal(
      demandRoot,
      current,
      signal === undefined ? undefined : { signal },
    );
  } catch (error: unknown) {
    if (error instanceof ModuleError) mapStoreError(error);
    throw error;
  }
}

/** Event已提交后，只允许发布/重用final并以journal-last恢复健康Root。 */
export async function completeManagedEvidencePublicationTransaction(
  demandRoot: RootedDirectory,
  ledgerRoot: RootedDirectory,
  stored: Readonly<StoredManagedEvidencePublicationTransaction>,
  eventDisposition: ManagedEvidencePublicationTransactionCompletion["eventDisposition"],
  signal: AbortSignal | undefined,
): Promise<Readonly<ManagedEvidencePublicationTransactionCompletion>> {
  const transaction = stored.transaction;
  const commit = await findManagedEvidencePublicationCommit(demandRoot, transaction, signal);
  if (commit === null) fail("recovery-required", "$event");
  const beforeFinal = await loadManagedEvidencePublicationTransactionAuthority(
    demandRoot,
    ledgerRoot,
    signal,
  );
  if (
    beforeFinal.inventory.managedEvidence.publication?.transactionDigest !==
    stored.transactionDigest
  ) {
    fail("closure", "$demandRoot");
  }
  const record = await publishFinal(demandRoot, transaction, signal);
  const finalAuthority = await loadManagedEvidencePublicationTransactionAuthority(
    demandRoot,
    ledgerRoot,
    signal,
  );
  if (
    finalAuthority.inventory.managedEvidence.publication?.physicalState !== "final" ||
    finalAuthority.inventory.managedEvidence.publication.transactionDigest !==
      stored.transactionDigest
  ) {
    fail("closure", "$demandRoot");
  }
  await retireJournal(demandRoot, stored, signal);
  const loaded = await loadManagedEvidencePublicationHealthyAuthority(
    demandRoot,
    ledgerRoot,
    signal,
  );
  return Object.freeze({
    eventDisposition,
    commit,
    record,
    loaded,
  });
}

/** Event仍缺失且Transaction基线已过期时，退休safe candidate并恢复健康Root。 */
export async function retireStaleManagedEvidencePublicationTransaction(
  demandRoot: RootedDirectory,
  ledgerRoot: RootedDirectory,
  stored: Readonly<StoredManagedEvidencePublicationTransaction>,
  signal: AbortSignal | undefined,
): Promise<Readonly<ManagedEvidencePublicationStaleRetirement>> {
  const beforeRetirement = await loadManagedEvidencePublicationTransactionAuthority(
    demandRoot,
    ledgerRoot,
    signal,
  );
  const targetSelector = beforeRetirement.aggregate.state.managedEvidence?.find(
    (selector) => selector.evidenceId === stored.transaction.manifest.evidenceId,
  );
  if (
    beforeRetirement.inventory.managedEvidence.publication?.transactionDigest !==
      stored.transactionDigest ||
    targetSelector !== undefined ||
    (await findManagedEvidencePublicationCommit(demandRoot, stored.transaction, signal)) !== null
  ) {
    fail("recovery-required", "$event");
  }
  const plan = deriveManagedEvidencePublicationRecordTreePlan(stored.transaction);
  let candidateRetirement: Readonly<DirectoryTreeCandidateRetirementReceipt>;
  try {
    candidateRetirement = await settleDirectoryTreeCandidateRetirement(
      demandRoot,
      plan.candidateRootPath,
      plan.directoryPlan,
      signal === undefined ? undefined : { signal },
    );
  } catch (error: unknown) {
    if (error instanceof DurableDirectoryTreeCandidateRetirementError) {
      fail("recovery-required", "$stage", error);
    }
    throw error;
  }
  const current = await loadManagedEvidencePublicationTransactionAuthority(
    demandRoot,
    ledgerRoot,
    signal,
  );
  if (current.inventory.managedEvidence.publication?.physicalState !== "absent") {
    fail("closure", "$demandRoot");
  }
  await retireJournal(demandRoot, stored, signal);
  const loaded = await loadManagedEvidencePublicationHealthyAuthority(
    demandRoot,
    ledgerRoot,
    signal,
  );
  return Object.freeze({ candidateRetirement, loaded });
}

/**
 * journal已经退休后，从健康Root重新证明同一Transaction的Event与完整final仍current。
 */
export async function loadCurrentManagedEvidencePublicationTransaction(
  demandRoot: RootedDirectory,
  ledgerRoot: RootedDirectory,
  transaction: Readonly<ManagedEvidencePublicationTransaction>,
  transactionDigest: Sha256Digest,
  signal: AbortSignal | undefined,
): Promise<Readonly<ManagedEvidencePublicationTransactionCompletion>> {
  if (computeManagedEvidencePublicationTransactionDigest(transaction) !== transactionDigest) {
    fail("event-sourcing", "$transaction");
  }
  const loaded = await loadManagedEvidencePublicationHealthyAuthority(
    demandRoot,
    ledgerRoot,
    signal,
  );
  const commit = await findManagedEvidencePublicationCommit(demandRoot, transaction, signal);
  const manifest = transaction.manifest;
  const selector = loaded.aggregate.state.managedEvidence?.find(
    (candidate) => candidate.evidenceId === manifest.evidenceId,
  );
  const inventory = loaded.inventory.managedEvidence.records.find(
    (candidate) => candidate.evidenceId === manifest.evidenceId,
  );
  if (
    commit === null ||
    selector?.manifestDigest !== manifest.manifestDigest ||
    selector.payloadArtifactDigest !== manifest.payload.artifactDigest ||
    inventory?.manifestDigest !== manifest.manifestDigest ||
    inventory.payloadArtifactDigest !== manifest.payload.artifactDigest ||
    inventory.recordTreePlanDigest !== transaction.recordTreePlanDigest ||
    loaded.identity.demandId !== manifest.demandId ||
    loaded.identity.programId !== manifest.programId ||
    loaded.authorityDigest !== manifest.demandAuthorityDigest
  ) {
    fail("closure", "$demandRoot");
  }
  const plan = deriveManagedEvidencePublicationRecordTreePlan(transaction);
  let finalRecord: Awaited<ReturnType<typeof inspectDirectoryTreeCandidate>>;
  try {
    finalRecord = await inspectDirectoryTreeCandidate(
      demandRoot,
      plan.destinationRootPath,
      plan.directoryPlan,
      {
        expectedRootNode: inventory.rootNode,
        ...(signal === undefined ? {} : { signal }),
      },
    );
  } catch (error: unknown) {
    if (error instanceof DurableDirectoryTreeCandidateError) {
      fail("closure", "$final", error);
    }
    throw error;
  }
  return Object.freeze({
    eventDisposition: "existing" as const,
    commit,
    record: Object.freeze({
      disposition: "current" as const,
      transactionDigest: computeManagedEvidencePublicationTransactionDigest(transaction),
      finalRecord,
      publication: null,
    }),
    loaded,
  });
}
