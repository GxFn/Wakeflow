import {
  readWakeflowConfigAuthoritySnapshot,
  type WakeflowConfigAuthoritySnapshot,
  WakeflowConfigAuthoritySnapshotError,
} from "../../configuration/wakeflow-config-authority-snapshot.js";
import type { WakeflowDurableId } from "../../contracts/identity/wakeflow-durable-id.js";
import type { Sha256Digest } from "../../foundation/crypto/sha256.js";
import { type Fail, failWith, ModuleError } from "../../foundation/error/module-error.js";
import type { DirectoryTreeCandidateRetirementReceipt } from "../../foundation/filesystem/durable-directory-tree-candidate-retirement.js";
import {
  type PortableResourcePath,
  parsePortableResourcePath,
} from "../../foundation/filesystem/portable-resource-path.js";
import {
  RootedDirectory,
  RootedDirectoryError,
} from "../../foundation/filesystem/rooted-directory.js";
import { OperationAbortedError } from "../../foundation/node/abort-signal.js";
import { settleStagesOfDeadWriters } from "../../kernel/workspace-locks.js";
import {
  assertDemandOperationConfigCurrent,
  closeDemandOperationAuthorityContext,
  type DemandOperationAuthorityContext,
  DemandOperationAuthorityContextError,
  openDemandOperationAuthorityContext,
  openDemandOperationRoot,
} from "../demand/demand-operation-authority-context.js";
import type { DemandEventSourcingAggregate } from "../demand/event-sourcing/demand-event-sourcing-aggregate.js";
import type { LoadedDemandEventSourcingRootAuthority } from "../demand/event-sourcing/demand-event-sourcing-root-authority.js";
import type {
  DemandEventStreamCommit,
  DemandEventStreamCommitWriter,
} from "../demand/event-sourcing/demand-event-stream-commit.js";
import {
  ManagedEvidenceConfiguredSourceRootError,
  openConfiguredManagedEvidenceSourceRoot,
} from "../evidence/managed-evidence-configured-source-root.js";
import type { ManagedEvidencePublicationRecordResult } from "./managed-evidence-publication-record-publisher.js";
import {
  ManagedEvidencePublicationStageMaterializationError,
  materializeManagedEvidencePublicationStage,
} from "./managed-evidence-publication-stage-materializer.js";
import {
  computeManagedEvidencePublicationTransactionDigest,
  type ManagedEvidencePublicationTransaction,
} from "../demand/managed-evidence/managed-evidence-publication-transaction.js";
import {
  appendManagedEvidencePublicationEvent,
  completeManagedEvidencePublicationTransaction,
  findManagedEvidencePublicationCommit,
  loadCurrentManagedEvidencePublicationTransaction,
  loadManagedEvidencePublicationHealthyAuthority,
  loadManagedEvidencePublicationTransactionAuthority,
  ManagedEvidencePublicationTransactionSettlementError,
  retireStaleManagedEvidencePublicationTransaction,
} from "./managed-evidence-publication-transaction-settlement.js";
import {
  createManagedEvidencePublicationTransactionJournal,
  loadManagedEvidencePublicationTransaction,
  ManagedEvidencePublicationTransactionStoreError,
  type StoredManagedEvidencePublicationTransaction,
} from "../demand/managed-evidence/managed-evidence-publication-transaction-store.js";
import {
  MANAGED_EVIDENCE_MANIFEST_FILE_NAME,
  MANAGED_EVIDENCE_PUBLICATION_TRANSACTION_REF,
  managedEvidencePublicationStageRef,
} from "../evidence/managed-evidence-resource-paths.js";

/** 还没发布的暂存树里的清单：暂存树里只有它是按"建暂存、链接、删暂存"写的。 */
function stageManifestRef(evidenceId: WakeflowDurableId<"evidence">): PortableResourcePath {
  return parsePortableResourcePath(
    `${managedEvidencePublicationStageRef(evidenceId)}/${MANAGED_EVIDENCE_MANIFEST_FILE_NAME}`,
  );
}

/**
 * Wakeflow Governance / Evidence Publication：Managed Evidence跨资源发布的Application/Recovery。
 *
 * 固定顺序为“journal → complete stage → Event append → final publish → 事务期闭包
 * → journal retire → healthy闭包”。Transaction不保存可变phase；恢复只观察exact
 * journal、record tree和Commit事实。Event提交前可以退休安全candidate，Event提交后
 * 只能前向完成，绝不重新读取source或回滚Event。
 *
 * 本Service仍位于公共协议之下：它不分配ID、不解释MCP输入，也不调用任何宿主能力。
 */

export interface ManagedEvidencePublicationApplicationOptions {
  readonly signal?: AbortSignal;
  /** 本进程的写者戳（C11），盖在证据记录的事件提交上；省略或 null 即不盖戳。 */
  readonly writer?: Readonly<DemandEventStreamCommitWriter> | null;
}

export interface ManagedEvidencePublicationCompletionResult {
  readonly disposition: "completed";
  readonly transaction: Readonly<ManagedEvidencePublicationTransaction>;
  readonly transactionDigest: Sha256Digest;
  readonly eventDisposition: "committed" | "idempotent" | "existing";
  readonly commit: Readonly<DemandEventStreamCommit>;
  readonly record: Readonly<ManagedEvidencePublicationRecordResult>;
  readonly loaded: Readonly<LoadedDemandEventSourcingRootAuthority>;
}

export interface ManagedEvidencePublicationRetirementResult {
  readonly disposition: "retired-stale";
  readonly transaction: Readonly<ManagedEvidencePublicationTransaction>;
  readonly transactionDigest: Sha256Digest;
  readonly candidateRetirement: Readonly<DirectoryTreeCandidateRetirementReceipt>;
  readonly loaded: Readonly<LoadedDemandEventSourcingRootAuthority>;
}

export interface ManagedEvidencePublicationHealthyResult {
  readonly disposition: "healthy";
  readonly loaded: Readonly<LoadedDemandEventSourcingRootAuthority>;
}

export type ManagedEvidencePublicationRecoveryResult =
  | Readonly<ManagedEvidencePublicationCompletionResult>
  | Readonly<ManagedEvidencePublicationRetirementResult>
  | Readonly<ManagedEvidencePublicationHealthyResult>;

export type ManagedEvidencePublicationEffectAuthority =
  | "unchanged"
  | "recoverable"
  | "current"
  | "unknown";

export type ManagedEvidencePublicationApplicationServiceErrorReason =
  | "transaction"
  | "config"
  | "demand"
  | "source-root"
  | "journal"
  | "stage"
  | "event-sourcing"
  | "final"
  | "closure"
  | "aborted"
  | "recovery-required"
  | "operation-failure";

/**
 * Application无法证明无副作用、可恢复或已完成状态时的稳定、脱敏错误。`publicationAuthority`
 * 是发布效果的权威（公开为 `details.authority`），在模块错误的公共字段之后单独记。
 */
export class ManagedEvidencePublicationApplicationServiceError extends ModuleError<ManagedEvidencePublicationApplicationServiceErrorReason> {
  static override readonly code = "wakeflow-managed-evidence-publication-application-service";
  readonly publicationAuthority: ManagedEvidencePublicationEffectAuthority;

  constructor(
    reason: ManagedEvidencePublicationApplicationServiceErrorReason,
    path: string,
    options?: ErrorOptions,
    publicationAuthority: ManagedEvidencePublicationEffectAuthority = "unknown",
  ) {
    super(reason, path, options);
    this.publicationAuthority = publicationAuthority;
  }
}

interface RecoveryRoots {
  readonly config: Readonly<WakeflowConfigAuthoritySnapshot>;
  readonly demandRoot: RootedDirectory;
  readonly ledgerRoot: RootedDirectory;
}

const fail: Fail<ManagedEvidencePublicationApplicationServiceErrorReason> = failWith(
  ManagedEvidencePublicationApplicationServiceError,
);

function assertNotAborted(signal: AbortSignal | undefined): void {
  if (signal?.aborted === true) fail("aborted", "$signal");
}

function sameExpectedAggregate(
  aggregate: Readonly<DemandEventSourcingAggregate>,
  transaction: Readonly<ManagedEvidencePublicationTransaction>,
): boolean {
  const expected = transaction.demandEventSourcingAppend;
  return (
    aggregate.streamRevision === expected.expectedStreamRevision &&
    aggregate.stateDigest === expected.expectedStateDigest &&
    aggregate.lastEvent.eventId === expected.expectedLastEventId &&
    aggregate.lastEventDigest === expected.expectedLastEventDigest
  );
}

function sameConfigRelation(
  config: Readonly<WakeflowConfigAuthoritySnapshot>,
  transaction: Readonly<ManagedEvidencePublicationTransaction>,
): boolean {
  const manifest = transaction.manifest;
  return (
    config.configDigest === manifest.recordedBy.configDigest &&
    config.model.program.programId === manifest.programId &&
    config.indexes.controllerWindow.windowId === manifest.recordedBy.windowId
  );
}

function assertConfigRelation(
  config: Readonly<WakeflowConfigAuthoritySnapshot>,
  transaction: Readonly<ManagedEvidencePublicationTransaction>,
): void {
  if (!sameConfigRelation(config, transaction)) fail("config", "$config");
}

function assertHealthyBaseline(
  context: Readonly<DemandOperationAuthorityContext>,
  transaction: Readonly<ManagedEvidencePublicationTransaction>,
): void {
  const manifest = transaction.manifest;
  assertConfigRelation(context.config, transaction);
  if (
    context.loaded.identity.programId !== manifest.programId ||
    context.loaded.identity.demandId !== manifest.demandId ||
    context.loaded.authorityDigest !== manifest.demandAuthorityDigest ||
    context.loaded.aggregate.state.lifecycle !== "active" ||
    !sameExpectedAggregate(context.loaded.aggregate, transaction)
  ) {
    fail("demand", "$demand");
  }
}

function mapContextError(error: DemandOperationAuthorityContextError): never {
  if (error.reason === "config" || error.reason === "stale-config") {
    fail("config", "$config", error);
  }
  fail("demand", "$demand", error);
}

/**
 * journal 的创建或读取失败：已有 journal 与提交不确定要求显式恢复；其余失败（Store 自己的，或它下面
 * 任何模块的）都是 journal 不可用。
 */
function mapStoreError(error: ModuleError<string>): never {
  if (
    error instanceof ManagedEvidencePublicationTransactionStoreError &&
    (error.reason === "transaction-exists" || error.reason === "recovery-required")
  ) {
    fail("recovery-required", "$journal", error);
  }
  fail("journal", "$journal", error);
}

function settlementFailure(
  error: ManagedEvidencePublicationTransactionSettlementError,
): ManagedEvidencePublicationApplicationServiceError {
  return new ManagedEvidencePublicationApplicationServiceError(error.reason, error.path, {
    cause: error,
  });
}

/** 中止也在这里带上发布效果的权威（unchanged / recoverable / current），调用方据此决定是否 recover。 */
function contextualizeFailure(
  error: unknown,
  publicationAuthority: ManagedEvidencePublicationEffectAuthority,
): unknown {
  const mapped =
    error instanceof ManagedEvidencePublicationTransactionSettlementError
      ? settlementFailure(error)
      : error instanceof OperationAbortedError
        ? new ManagedEvidencePublicationApplicationServiceError("aborted", "$signal", {
            cause: error,
          })
        : error;
  if (mapped instanceof ManagedEvidencePublicationApplicationServiceError) {
    return new ManagedEvidencePublicationApplicationServiceError(
      mapped.reason,
      mapped.path,
      mapped.cause === undefined ? undefined : { cause: mapped.cause },
      publicationAuthority,
    );
  }
  return mapped;
}

async function assertConfigCurrent(
  workspaceRoot: RootedDirectory,
  config: Readonly<WakeflowConfigAuthoritySnapshot>,
  signal: AbortSignal | undefined,
): Promise<void> {
  try {
    await assertDemandOperationConfigCurrent(workspaceRoot, config, signal);
  } catch (error: unknown) {
    if (error instanceof DemandOperationAuthorityContextError) {
      mapContextError(error);
    }
    throw error;
  }
}

/** 引用类来源没有物理根：payload 是来源投影，由 Manifest 重建。 */
async function openSourceRoot(
  workspaceRoot: RootedDirectory,
  config: Readonly<WakeflowConfigAuthoritySnapshot>,
  transaction: Readonly<ManagedEvidencePublicationTransaction>,
  signal: AbortSignal | undefined,
): Promise<RootedDirectory | null> {
  const source = transaction.manifest.source;
  if (source.kind !== "managed-path") return null;
  try {
    return await openConfiguredManagedEvidenceSourceRoot(
      workspaceRoot,
      config,
      source,
      signal === undefined ? {} : { signal },
    );
  } catch (error: unknown) {
    if (error instanceof ManagedEvidenceConfiguredSourceRootError) {
      fail("source-root", "$sourceRoot", error);
    }
    throw error;
  }
}

async function closeSourceRoot(root: RootedDirectory): Promise<void> {
  try {
    await root.close();
  } catch (error: unknown) {
    if (error instanceof RootedDirectoryError) fail("source-root", "$sourceRoot", error);
    throw error;
  }
}

/**
 * 暂存树物化失败：物化器报的恢复需求原样是恢复需求；其余失败（物化器自己的，或它下面 journal、
 * payload、资源合同等任何模块的）都是暂存树没能安全完成。
 */
async function materializeStage(
  sourceRoot: RootedDirectory | null,
  demandRoot: RootedDirectory,
  transaction: Readonly<ManagedEvidencePublicationTransaction>,
  signal: AbortSignal | undefined,
): Promise<void> {
  try {
    await materializeManagedEvidencePublicationStage(
      sourceRoot,
      demandRoot,
      transaction,
      signal === undefined ? undefined : { signal },
    );
  } catch (error: unknown) {
    if (
      error instanceof ManagedEvidencePublicationStageMaterializationError &&
      error.reason === "recovery-required"
    ) {
      fail("recovery-required", "$stage", error);
    }
    if (error instanceof ModuleError) fail("stage", "$stage", error);
    throw error;
  }
}

async function readConfig(
  workspaceRoot: RootedDirectory,
  signal: AbortSignal | undefined,
): Promise<Readonly<WakeflowConfigAuthoritySnapshot>> {
  try {
    return await readWakeflowConfigAuthoritySnapshot(
      workspaceRoot,
      signal === undefined ? undefined : { signal },
    );
  } catch (error: unknown) {
    if (error instanceof WakeflowConfigAuthoritySnapshotError) {
      fail("config", "$config", error);
    }
    throw error;
  }
}

async function openRecoveryRoots(
  workspaceRoot: RootedDirectory,
  demandId: WakeflowDurableId<"demand">,
  signal: AbortSignal | undefined,
): Promise<Readonly<RecoveryRoots>> {
  const config = await readConfig(workspaceRoot, signal);
  let ledgerRoot: RootedDirectory | undefined;
  let demandRoot: RootedDirectory | undefined;
  try {
    ledgerRoot = await RootedDirectory.open(config.ledgerRoot, "$ledgerRoot");
    if (ledgerRoot.absolutePath !== config.ledgerRoot) fail("config", "$ledgerRoot");
    demandRoot = await openDemandOperationRoot(workspaceRoot, demandId);
    return Object.freeze({ config, demandRoot, ledgerRoot });
  } catch (error: unknown) {
    if (demandRoot !== undefined) {
      try {
        await demandRoot.close();
      } catch {
        // 首个根关系错误优先。
      }
    }
    if (ledgerRoot !== undefined) {
      try {
        await ledgerRoot.close();
      } catch {
        // 首个根关系错误优先。
      }
    }
    if (error instanceof ManagedEvidencePublicationApplicationServiceError) {
      throw error;
    }
    if (error instanceof DemandOperationAuthorityContextError) {
      mapContextError(error);
    }
    if (error instanceof RootedDirectoryError) fail("demand", "$demandRoot", error);
    throw error;
  }
}

async function closeRecoveryRoots(roots: Readonly<RecoveryRoots>): Promise<void> {
  let failure: unknown;
  try {
    await roots.demandRoot.close();
  } catch (error: unknown) {
    failure = error;
  }
  try {
    await roots.ledgerRoot.close();
  } catch (error: unknown) {
    if (failure === undefined) failure = error;
  }
  if (failure !== undefined) fail("demand", "$demandRoot", failure);
}

export class ManagedEvidencePublicationApplicationService {
  readonly #workspaceRoot: RootedDirectory;

  constructor(workspaceRoot: RootedDirectory) {
    this.#workspaceRoot = workspaceRoot;
  }

  /**
   * 应用一份exact Transaction；现存journal始终转交显式recover。事务是本编解码签发的类型化值；
   * 它与调用方给的摘要的关系仍核对。
   */
  async apply(
    transaction: Readonly<ManagedEvidencePublicationTransaction>,
    transactionDigest: Sha256Digest,
    options: ManagedEvidencePublicationApplicationOptions = {},
  ): Promise<Readonly<ManagedEvidencePublicationCompletionResult>> {
    assertNotAborted(options.signal);
    if (computeManagedEvidencePublicationTransactionDigest(transaction) !== transactionDigest) {
      fail("transaction", "$transaction");
    }
    let context: Readonly<DemandOperationAuthorityContext> | undefined;
    let sourceRoot: RootedDirectory | null | undefined;
    let result: Readonly<ManagedEvidencePublicationCompletionResult> | undefined;
    let publicationAuthority: ManagedEvidencePublicationEffectAuthority = "unchanged";
    let failure: unknown;
    try {
      try {
        context = await openDemandOperationAuthorityContext(
          this.#workspaceRoot,
          transaction.manifest.demandId,
          options.signal,
        );
      } catch (error: unknown) {
        if (error instanceof DemandOperationAuthorityContextError) {
          mapContextError(error);
        }
        throw error;
      }
      try {
        assertHealthyBaseline(context, transaction);
      } catch (error: unknown) {
        if (
          error instanceof ManagedEvidencePublicationApplicationServiceError &&
          (error.reason === "config" || error.reason === "demand")
        ) {
          const completion = await loadCurrentManagedEvidencePublicationTransaction(
            context.demandRoot,
            context.ledgerRoot,
            transaction,
            transactionDigest,
            options.signal,
          );
          result = Object.freeze({
            disposition: "completed" as const,
            transaction,
            transactionDigest,
            ...completion,
          });
          publicationAuthority = "current";
        } else {
          throw error;
        }
      }
      if (result === undefined) {
        await assertConfigCurrent(this.#workspaceRoot, context.config, options.signal);
        sourceRoot = await openSourceRoot(
          this.#workspaceRoot,
          context.config,
          transaction,
          options.signal,
        );
        let stored: Readonly<StoredManagedEvidencePublicationTransaction>;
        try {
          stored = await createManagedEvidencePublicationTransactionJournal(
            context.demandRoot,
            transaction,
            options.signal === undefined ? undefined : { signal: options.signal },
          );
        } catch (error: unknown) {
          if (error instanceof ModuleError) mapStoreError(error);
          throw error;
        }
        publicationAuthority = "recoverable";
        if (stored.transactionDigest !== transactionDigest) fail("transaction", "$transaction");
        await materializeStage(sourceRoot, context.demandRoot, transaction, options.signal);
        if (sourceRoot !== null) await closeSourceRoot(sourceRoot);
        sourceRoot = undefined;
        const event = await appendManagedEvidencePublicationEvent(
          context.demandRoot,
          transaction,
          options.signal,
          options.writer,
        );
        const completion = await completeManagedEvidencePublicationTransaction(
          context.demandRoot,
          context.ledgerRoot,
          stored,
          event.disposition,
          options.signal,
        );
        result = Object.freeze({
          disposition: "completed" as const,
          transaction: stored.transaction,
          transactionDigest: stored.transactionDigest,
          ...completion,
        });
        publicationAuthority = "current";
      }
    } catch (error: unknown) {
      failure = contextualizeFailure(error, publicationAuthority);
    }
    if (sourceRoot !== undefined && sourceRoot !== null) {
      try {
        await closeSourceRoot(sourceRoot);
      } catch (error: unknown) {
        if (failure === undefined) {
          failure = contextualizeFailure(error, publicationAuthority);
        }
      }
    }
    if (context !== undefined) {
      try {
        await closeDemandOperationAuthorityContext(context);
      } catch (error: unknown) {
        if (failure === undefined) {
          failure =
            error instanceof DemandOperationAuthorityContextError
              ? new ManagedEvidencePublicationApplicationServiceError(
                  "demand",
                  "$demand",
                  { cause: error },
                  publicationAuthority,
                )
              : error;
        }
      }
    }
    if (failure !== undefined) throw failure;
    if (result === undefined) fail("operation-failure", "$result");
    return result;
  }

  /**
   * 恢复固定journal：目标Commit存在时前向完成；Commit缺失且CAS已过期时安全退休。
   */
  async recover(
    demandId: WakeflowDurableId<"demand">,
    options: ManagedEvidencePublicationApplicationOptions = {},
  ): Promise<Readonly<ManagedEvidencePublicationRecoveryResult>> {
    assertNotAborted(options.signal);
    let roots: Readonly<RecoveryRoots> | undefined;
    let sourceRoot: RootedDirectory | null | undefined;
    let result: Readonly<ManagedEvidencePublicationRecoveryResult> | undefined;
    let publicationAuthority: ManagedEvidencePublicationEffectAuthority = "unknown";
    let failure: unknown;
    try {
      roots = await openRecoveryRoots(this.#workspaceRoot, demandId, options.signal);
      // 先结算再读：上一次记录死在"日志（或暂存树的清单）已链接、创建暂存还没删"的那一刻时，目标带着两个
      // 链接留下，严格的读取与清点认不出它，这次恢复自己就走不下去（真实进程里量出来的两个点）。
      await settleStagesOfDeadWriters(
        roots.demandRoot,
        [MANAGED_EVIDENCE_PUBLICATION_TRANSACTION_REF],
        options.signal,
      );
      let stored: Readonly<StoredManagedEvidencePublicationTransaction> | null;
      try {
        stored = await loadManagedEvidencePublicationTransaction(
          roots.demandRoot,
          options.signal === undefined ? undefined : { signal: options.signal },
        );
      } catch (error: unknown) {
        if (error instanceof ModuleError) mapStoreError(error);
        throw error;
      }
      if (stored !== null) {
        await settleStagesOfDeadWriters(
          roots.demandRoot,
          [stageManifestRef(stored.transaction.manifest.evidenceId)],
          options.signal,
        );
      }
      if (stored === null) {
        await assertConfigCurrent(this.#workspaceRoot, roots.config, options.signal);
        const loaded = await loadManagedEvidencePublicationHealthyAuthority(
          roots.demandRoot,
          roots.ledgerRoot,
          options.signal,
        );
        result = Object.freeze({
          disposition: "healthy" as const,
          loaded,
        });
        publicationAuthority = "current";
      } else {
        publicationAuthority = "recoverable";
        if (stored.transaction.manifest.demandId !== demandId) fail("journal", "$journal");
        const authority = await loadManagedEvidencePublicationTransactionAuthority(
          roots.demandRoot,
          roots.ledgerRoot,
          options.signal,
        );
        if (
          authority.inventory.managedEvidence.publication?.transactionDigest !==
          stored.transactionDigest
        ) {
          fail("closure", "$demandRoot");
        }
        await assertConfigCurrent(this.#workspaceRoot, roots.config, options.signal);
        const existing = await findManagedEvidencePublicationCommit(
          roots.demandRoot,
          stored.transaction,
          options.signal,
        );
        const targetSelector = authority.aggregate.state.managedEvidence?.find(
          (selector) => selector.evidenceId === stored.transaction.manifest.evidenceId,
        );
        const physicalState = authority.inventory.managedEvidence.publication?.physicalState;
        if (existing === null && targetSelector !== undefined) {
          // Event selector存在却找不到Transaction绑定的Commit，不能把stage当作可回滚事实。
          fail("recovery-required", "$event");
        }
        if (existing !== null) {
          const completion = await completeManagedEvidencePublicationTransaction(
            roots.demandRoot,
            roots.ledgerRoot,
            stored,
            "existing",
            options.signal,
          );
          result = Object.freeze({
            disposition: "completed" as const,
            transaction: stored.transaction,
            transactionDigest: stored.transactionDigest,
            ...completion,
          });
          publicationAuthority = "current";
        } else if (
          !sameExpectedAggregate(authority.aggregate, stored.transaction) ||
          (physicalState !== "stage-complete" &&
            !sameConfigRelation(roots.config, stored.transaction))
        ) {
          const retirement = await retireStaleManagedEvidencePublicationTransaction(
            roots.demandRoot,
            roots.ledgerRoot,
            stored,
            options.signal,
          );
          result = Object.freeze({
            disposition: "retired-stale" as const,
            transaction: stored.transaction,
            transactionDigest: stored.transactionDigest,
            ...retirement,
          });
          publicationAuthority = "unchanged";
        } else {
          if (physicalState !== "stage-complete") {
            sourceRoot = await openSourceRoot(
              this.#workspaceRoot,
              roots.config,
              stored.transaction,
              options.signal,
            );
            await materializeStage(
              sourceRoot,
              roots.demandRoot,
              stored.transaction,
              options.signal,
            );
            if (sourceRoot !== null) await closeSourceRoot(sourceRoot);
            sourceRoot = undefined;
          }
          const event = await appendManagedEvidencePublicationEvent(
            roots.demandRoot,
            stored.transaction,
            options.signal,
            options.writer,
          );
          const completion = await completeManagedEvidencePublicationTransaction(
            roots.demandRoot,
            roots.ledgerRoot,
            stored,
            event.disposition,
            options.signal,
          );
          result = Object.freeze({
            disposition: "completed" as const,
            transaction: stored.transaction,
            transactionDigest: stored.transactionDigest,
            ...completion,
          });
          publicationAuthority = "current";
        }
      }
    } catch (error: unknown) {
      failure = contextualizeFailure(error, publicationAuthority);
    }
    if (sourceRoot !== undefined && sourceRoot !== null) {
      try {
        await closeSourceRoot(sourceRoot);
      } catch (error: unknown) {
        if (failure === undefined) {
          failure = contextualizeFailure(error, publicationAuthority);
        }
      }
    }
    if (roots !== undefined) {
      try {
        await closeRecoveryRoots(roots);
      } catch (error: unknown) {
        if (failure === undefined) {
          failure = contextualizeFailure(error, publicationAuthority);
        }
      }
    }
    if (failure !== undefined) throw failure;
    if (result === undefined) fail("operation-failure", "$result");
    return result;
  }
}
