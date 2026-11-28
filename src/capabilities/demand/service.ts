import type { NextProjection } from "../../kernel/next-projection.js";
import {
  parseWakeflowDurableIdOfKind,
  type WakeflowDurableId,
} from "../../contracts/identity/wakeflow-durable-id.js";
import { computeCanonicalJsonSha256Digest } from "../../foundation/crypto/canonical-json-sha256.js";
import type { Sha256Digest } from "../../foundation/crypto/sha256.js";
import { parseJsonValue } from "../../foundation/data/json-value.js";
import { ModuleError } from "../../foundation/error/module-error.js";
import { removeRootedDirectoryTree } from "../../foundation/filesystem/rooted-directory-tree-removal.js";
import { WakeflowResourceProcessingContractError } from "../../foundation/resource/resource-processing-contract.js";
import { parseUtcInstant, type UtcInstant } from "../../foundation/time/utc-instant.js";
import { computeDemandEventStreamCommitDigest } from "../../governance/demand/event-sourcing/demand-event-stream-commit.js";
import { createDemandAuthority } from "../../governance/demand/model/demand-authority.js";
import { createDemandIdentity } from "../../governance/demand/model/demand-identity.js";
import { parseRequirementLineageReference } from "../../governance/ledger/requirement-lineage.js";
import { assertNoActiveDemand } from "../../governance/demand/publication/demand-active-guard.js";
import { assertDemandOperationConfigCurrentOrFail } from "../../governance/demand/demand-operation-authority-context.js";
import { withPodMutation } from "../../governance/pod/pod-mutation-lock.js";
import { DemandEventSourcingPublicationServiceError } from "../../governance/demand/publication/demand-event-sourcing-publication-contract.js";
import {
  publishDemandFromPackage,
  readPendingDemandPublication,
  recoverDemandPublication,
} from "../../governance/demand/publication/demand-event-sourcing-publication-service.js";
import {
  createDemandEventSourcingPublicationTransaction,
  type DemandEventSourcingPublicationTransaction,
} from "../../governance/demand/publication/demand-event-sourcing-publication-transaction.js";
import type { DemandEventSourcingPublicationResult } from "../../governance/demand/publication/demand-event-sourcing-publication-contract.js";
import { createLedgerAuthorityMemberReference } from "../../governance/ledger/ledger-authority-reader.js";
import {
  LedgerAuthorityStoreError,
  type LoadedLedgerAuthorityRecord,
} from "../../governance/ledger/ledger-authority-store.js";
import type { RequirementRecord } from "../../governance/ledger/ledger-authority-record.js";
import { afterMutationRefresh } from "../../application/observation/active-projection-refresh.js";
import { commandShellExecutionOptions } from "../../kernel/command-shell.js";
import { fail, failIo, WakeflowError } from "../../kernel/error.js";
import {
  runPublicationTransaction,
  type PublicationTransactionEnvelope,
  type PublicationTransactionPhase,
  type PublicationTransactionPlan,
} from "../../kernel/publication-transaction.js";
import {
  readRequirementClaimState,
  refreshRequirementBoardIndex,
} from "../../governance/ledger/requirement-board.js";
import {
  closeSliceContext,
  demandRootExists,
  nextAfterMutation,
  now,
  openSliceContext,
  parseDemandId,
  previewNext,
  publicationEnvelope,
  signalOptions,
  type DemandServiceOptions,
  type DemandSliceContext,
} from "./context.js";
import { retireDemandRoot } from "./archive.js";
import {
  admitDemandCreationResult,
  parseDemandCreationRequest,
  WAKEFLOW_DEMAND_CREATION_PUBLIC_TOOL_NAME,
  WAKEFLOW_DEMAND_PUBLIC_SCHEMA_VERSION,
  type DemandCreationRequest,
  type DemandCreationResult,
} from "./contract.js";
import { deriveCreationBlockers, deriveDemandCreationIds } from "./decide.js";

/**
 * Wakeflow Capabilities / Demand：认领即创建。
 *
 * create 的计划由需求包与看板认领状态确定性派生：demandId、事件与提交标识都不含
 * 随机与时间；身份与权威在 apply 取钟后创建，根先建后认领（ADR-0011 D7），
 * 根发布与看板 CAS 由治理层的发布服务在 sidecar 里保证幂等。
 */

export type { DemandServiceOptions } from "./context.js";

type CreateRequest = Extract<DemandCreationRequest, { readonly mode: "preview" | "apply" }>;

interface CreatePlan {
  readonly action: "create";
  readonly requirementId: string;
  readonly expectedClaimStateDigest: Sha256Digest;
  readonly recordDigest: Sha256Digest;
  readonly demandId: string;
  readonly eventId: string;
  readonly commitId: string;
  readonly demand: Readonly<{
    readonly title: string;
    readonly goal: string;
    readonly completionDefinition: string;
  }>;
  readonly podId: string;
  readonly configDigest: Sha256Digest;
}

interface PublicationReceipt {
  readonly demandId: string;
  readonly identityDigest: Sha256Digest;
  readonly authorityDigest: Sha256Digest;
  readonly commandDigest: Sha256Digest;
  readonly event: Readonly<{ readonly eventId: string; readonly streamRevision: 1 }>;
  readonly commit: Readonly<{
    readonly commitId: string;
    readonly commitSequence: 1;
    readonly commitDigest: Sha256Digest;
  }>;
  readonly stateDigest: Sha256Digest;
  readonly claim: Readonly<{
    readonly requirementId: string;
    readonly stateRevision: number;
    readonly stateDigest: Sha256Digest;
  }>;
}

interface CreateOutcome {
  readonly disposition: "created" | "current" | "recovered";
  readonly demandId: WakeflowDurableId<"demand">;
  readonly publication: PublicationReceipt;
}

interface CreateFacts {
  demandId: string | null;
}

/** 预演身份与权威关系用的固定时间；不发布。 */
const DRAFT_INSTANT = parseUtcInstant("2000-01-01T00:00:00.000Z");

type LoadedPackage = Readonly<LoadedLedgerAuthorityRecord<RequirementRecord>>;

export async function loadPackage(
  context: DemandSliceContext,
  requirementId: string,
): Promise<LoadedPackage | null> {
  try {
    // 请求与计划里的需求身份是字符串：换成类型化身份在这里做一次（此前 Ledger 门面自己做）。
    return await context.store.loadRequirement(
      parseWakeflowDurableIdOfKind(requirementId, "requirement", "$requirementId"),
      signalOptions(context.signal),
    );
  } catch (error: unknown) {
    if (error instanceof LedgerAuthorityStoreError) {
      if (error.reason === "not-found") return null;
      failIo("ledger", "$ledger", error);
    }
    throw error;
  }
}

/**
 * ADR-0011 D7 按 ADR-0010 D3 收窄：一个 pod 同一时刻只推进一个 Demand。返回该 pod 上
 * 另一个活动 Demand 的标识，没有即 null；`excluding` 让 continue 忽略自己。
 */
export async function activeDemandOnPod(
  context: DemandSliceContext,
  podId: string,
  excluding: string | null,
): Promise<string | null> {
  try {
    await assertNoActiveDemand(context.root, context.signal, excluding, podId);
    return null;
  } catch (error: unknown) {
    if (error instanceof WakeflowError && error.reason === "pod-busy") {
      // 守卫保证 details 带占用者；没有就不是这里能解释的错误，原样上抛。
      const demandId = error.details?.demandId;
      if (demandId !== undefined) return demandId;
    }
    throw error;
  }
}

/** 请求缺省指向 primary pod；配置里不存在的 podId 在阻塞项里报出，不在这里抛。 */
function requestedPod(context: DemandSliceContext, podId: string | undefined) {
  const requestedPodId = podId ?? context.snapshot.indexes.primaryPod.pod.podId;
  const pod = Object.hasOwn(context.snapshot.indexes.podById, requestedPodId)
    ? context.snapshot.indexes.podById[requestedPodId as WakeflowDurableId<"pod">]
    : undefined;
  return Object.freeze({ requestedPodId, pod: pod ?? null });
}

/** Demand 身份原样带着的请求成员（W，层次计划 §10.2）。 */
const DEMAND_TEXT_MEMBERS: ReadonlySet<string> = new Set(["title", "goal", "completionDefinition"]);

function buildIdentityAndAuthority(
  context: DemandSliceContext,
  demand: CreatePlan["demand"],
  loaded: LoadedPackage,
  demandId: string,
  createdAt: UtcInstant,
  podId: string,
) {
  try {
    const lineage = parseRequirementLineageReference({
      artifactKind: "wakeflow-requirement-lineage",
      schemaVersion: 1,
      requirementId: loaded.record.requirementId,
      recordRef: loaded.recordRef,
      recordDigest: loaded.recordDigest,
    });
    const identity = createDemandIdentity(
      {
        programId: context.snapshot.model.program.programId,
        demandId,
        title: demand.title,
        goal: demand.goal,
        completionDefinition: demand.completionDefinition,
        demandType: loaded.record.demandType,
        source: lineage,
        podId,
      },
      { clock: () => createdAt },
    );
    const authority = createDemandAuthority(identity, {
      authorityRefs: loaded.documents.map((document) =>
        createLedgerAuthorityMemberReference(loaded, document.path),
      ),
      testingDecision: {
        mode: loaded.record.testingDecision.mode,
        summary: loaded.record.testingDecision.summary,
        environmentMemberRef: null,
      },
    });
    return Object.freeze({ identity, authority });
  } catch (error: unknown) {
    // 身份、谱系与权威三份记录的成员名互不相同，一个 catch 就能分出请求写的成员与需求包那一边。
    if (error instanceof ModuleError) {
      const member = error.path.startsWith("$/") ? (error.path.slice(2).split("/")[0] ?? "") : "";
      if (DEMAND_TEXT_MEMBERS.has(member)) {
        fail("invalid-request", "demand", `$request/demand${error.path.slice(1)}`, {
          cause: error,
        });
      }
      fail("precondition-failed", "package-authority", "$request.requirementId", { cause: error });
    }
    throw error;
  }
}

function blocked(blockers: readonly string[]): PublicationTransactionPlan<CreatePlan> {
  return Object.freeze({ status: "blocked", blockers, plan: null, digest: null });
}

/**
 * 这份计划自己上一次被打断留下的创建：它不算"别的活动 Demand"，也不算"根已经在"——同一个请求再发
 * 一次就是把它做完（1.4 第 5 段 5a 的 B 行，ADR-0031）。标识由需求包与它的看板状态推出，所以认得出是
 * 不是自己的。没有就是 null。
 */
async function ownPendingCreation(
  context: DemandSliceContext,
  ids: ReturnType<typeof creationIdsOf>,
): Promise<string | null> {
  if (ids === null) return null;
  return (await pendingPublicationOf(context, ids.demandId)) === null ? null : ids.demandId;
}

function creationIdsOf(
  requirementId: string,
  claim: Awaited<ReturnType<typeof readRequirementClaimState>>,
) {
  return claim === null ? null : deriveDemandCreationIds(requirementId, claim.digest);
}

/** Demand 根已经在、而它不是这份计划自己没做完的那一次创建。 */
async function foreignDemandRootExists(
  context: DemandSliceContext,
  demandId: string,
  ownPendingDemandId: string | null,
): Promise<boolean> {
  return ownPendingDemandId === null && (await demandRootExists(context.root, demandId));
}

async function planCreate(
  context: DemandSliceContext,
  input: CreateRequest,
  facts: CreateFacts,
): Promise<PublicationTransactionPlan<CreatePlan>> {
  const claim = await readRequirementClaimState(context.root, input.requirementId, context.signal);
  const loaded = claim === null ? null : await loadPackage(context, input.requirementId);
  const programId = context.snapshot.model.program.programId;
  const { requestedPodId, pod } = requestedPod(context, input.podId);
  const ids = creationIdsOf(input.requirementId, claim);
  const ownPendingDemandId = await ownPendingCreation(context, ids);
  const blockers = [
    ...deriveCreationBlockers({
      claim: claim?.state ?? null,
      programMatches: loaded !== null && loaded.record.programId === programId,
      recordMatches:
        loaded !== null &&
        claim !== null &&
        loaded.recordDigest === claim.state.recordDigest &&
        loaded.record.programId === claim.state.programId,
      supplements: loaded?.record.supplements ?? null,
      pod:
        pod === null
          ? null
          : {
              podId: pod.podId,
              lifecycle: pod.lifecycle,
              activeDemandId: await activeDemandOnPod(context, pod.podId, ownPendingDemandId),
            },
      requestedPodId,
    }),
  ];
  if (claim === null || loaded === null || ids === null) return blocked(blockers);
  facts.demandId = ids.demandId;
  const demand = Object.freeze({
    title: input.demand.title,
    goal: input.demand.goal,
    completionDefinition: input.demand.completionDefinition,
  });
  try {
    buildIdentityAndAuthority(context, demand, loaded, ids.demandId, DRAFT_INSTANT, requestedPodId);
  } catch (error: unknown) {
    // RC4：标题、目标或完成定义不合规与请求不合 Schema 一样，在预览里也是拒绝，不是阻塞项。
    if (error instanceof WakeflowError && error.code !== "invalid-request") {
      blockers.push(error.reason);
    } else throw error;
  }
  if (await foreignDemandRootExists(context, ids.demandId, ownPendingDemandId)) {
    blockers.push("demand-root-exists");
  }
  if (blockers.length > 0) return blocked(Object.freeze(blockers));
  const plan: CreatePlan = Object.freeze({
    action: "create",
    requirementId: input.requirementId,
    expectedClaimStateDigest: claim.digest,
    recordDigest: loaded.recordDigest,
    demandId: ids.demandId,
    eventId: ids.eventId,
    commitId: ids.commitId,
    demand,
    podId: requestedPodId,
    configDigest: context.snapshot.configDigest,
  });
  return Object.freeze({
    status: "ready",
    blockers: Object.freeze([]),
    plan,
    digest: computeCanonicalJsonSha256Digest(parseJsonValue(plan, "$plan")),
  });
}

function mapPublicationError(error: unknown): never {
  if (error instanceof DemandEventSourcingPublicationServiceError) {
    switch (error.reason) {
      case "cas-mismatch":
      case "lock-timeout":
        fail("concurrency-conflict", "publication", "$board", { cause: error, retryable: true });
        break;
      case "recovery-required":
        fail("recovery-required", "demand-publication", "$demandRoot", { cause: error });
        break;
      case "conflict":
      case "package-not-found":
      case "authority":
        fail("precondition-failed", "publication", "$request", { cause: error });
        break;
      default:
        fail("io-failure", "publication", "$demandRoot", { cause: error });
    }
  }
  // 发布存储的资源操作准入：它原来的改名把这里报成 `operation-failure`（I/O 一类）。
  if (error instanceof WakeflowResourceProcessingContractError) {
    fail("io-failure", "publication", "$demandRoot", { cause: error });
  }
  throw error;
}

function publicationReceipt(
  publication: Readonly<DemandEventSourcingPublicationResult>,
): PublicationReceipt {
  const commit = publication.loaded.firstCommit;
  const event = commit.events[0];
  const claim = publication.claim.state;
  if (
    commit.commitSequence !== 1 ||
    commit.lastStreamRevision !== 1 ||
    event.eventType !== "publication.demand-published" ||
    claim.status !== "claimed" ||
    claim.claim === null ||
    claim.claim.demandId !== publication.demandId
  ) {
    fail("unexpected", "publication-receipt", "$demandRoot");
  }
  return Object.freeze({
    demandId: publication.demandId,
    identityDigest: publication.loaded.identityDigest,
    authorityDigest: publication.loaded.authorityDigest,
    commandDigest: commit.commandDigest,
    event: Object.freeze({ eventId: event.eventId, streamRevision: 1 as const }),
    commit: Object.freeze({
      commitId: commit.commitId,
      commitSequence: 1 as const,
      commitDigest: computeDemandEventStreamCommitDigest(commit),
    }),
    stateDigest: event.resultingStateDigest,
    claim: Object.freeze({
      requirementId: claim.requirementId,
      stateRevision: claim.revision,
      stateDigest: publication.claim.digest,
    }),
  });
}

async function applyCreate(context: DemandSliceContext, plan: CreatePlan): Promise<CreateOutcome> {
  return withPodMutation(
    context.root,
    plan.podId,
    async () => {
      await assertDemandOperationConfigCurrentOrFail(
        context.root,
        context.snapshot,
        context.signal,
      );
      return applyCreateLocked(context, plan);
    },
    context.signal,
  );
}

async function applyCreateLocked(
  context: DemandSliceContext,
  plan: CreatePlan,
): Promise<CreateOutcome> {
  const loaded = await loadPackage(context, plan.requirementId);
  if (loaded === null) fail("precondition-failed", "package-record-absent", "$ledger");
  // 上一次创建被打断时留下的标记带着当时的时间：沿用它，同一份计划就得到同一份事务，各步按"做过"重入。
  const pending = await pendingPublicationOf(context, plan.demandId);
  const at = pending === null ? now(context) : pending.identity.createdAt;
  const { identity, authority } = buildIdentityAndAuthority(
    context,
    plan.demand,
    loaded,
    plan.demandId,
    at,
    plan.podId,
  );
  let transaction: Readonly<DemandEventSourcingPublicationTransaction>;
  try {
    // 事务只建一次：关系错误在这里报成前置条件而不是 I/O，发布服务直接用这份事务。
    transaction = createDemandEventSourcingPublicationTransaction({
      identity,
      authority,
      eventId: plan.eventId,
      commitId: plan.commitId,
      recordedAt: at,
      expectedClaimStateDigest: plan.expectedClaimStateDigest,
    });
  } catch (error: unknown) {
    if (error instanceof ModuleError) {
      fail("precondition-failed", "transaction", "$plan", { cause: error });
    }
    throw error;
  }
  let publication: Readonly<DemandEventSourcingPublicationResult>;
  try {
    publication = await publishDemandFromPackage(
      context.root,
      context.store,
      transaction,
      signalOptions(context.signal),
    );
  } catch (error: unknown) {
    mapPublicationError(error);
  }
  await refreshBoardIndexQuietly(context);
  return Object.freeze({
    disposition: publication.wroteDemandRoot ? "created" : "current",
    demandId: publication.demandId,
    publication: publicationReceipt(publication),
  });
}

/**
 * 看板索引按配置的语言重写一遍。索引是自愈的投影：权威状态已经提交，与并发写者的争用不能让这次调用
 * 报失败。认领在发布事务里已经刷新过一次，但那一层不读配置——索引被删掉之后它只能按英文重建（L10）。
 */
export async function refreshBoardIndexQuietly(context: DemandSliceContext): Promise<void> {
  try {
    await refreshRequirementBoardIndex(
      context.root,
      context.signal,
      context.snapshot.model.presentation.language,
    );
  } catch (error: unknown) {
    if (!(error instanceof WakeflowError) || error.reason !== "board-index-contended") throw error;
  }
}

/** 这个 Demand 有没有一次还没收尾的创建（暂存根或 Demand 根里的发布标记）。 */
async function pendingPublicationOf(context: DemandSliceContext, demandId: string) {
  try {
    return await readPendingDemandPublication(
      context.root,
      parseDemandId(demandId, "$plan.demandId"),
      signalOptions(context.signal),
    );
  } catch (error: unknown) {
    mapPublicationError(error);
  }
}

/**
 * 一次再也认领不了的创建（L10）：暂存或根已经在，需求包却在它认领之前被撤回、或被别的 Demand 认领。
 * 这个 Demand 从未认领过任何东西，暂存与根里只有创建自己写下的字节；重放只会一直报认领冲突，根留着，
 * pod 一直被占。出口是退役：删掉暂存，根先改名再删，然后以 `creation-abandoned` 说明没有可恢复的了。
 * 包仍可认领（pending 且摘要未变）或已经是这个 Demand 的，不归这里管。调用方持有这个 pod 的变更锁。
 */
async function abandonUnclaimableCreation(
  context: DemandSliceContext,
  pending: Readonly<DemandEventSourcingPublicationTransaction>,
): Promise<void> {
  const source = await readRequirementClaimState(
    context.root,
    pending.requirementId,
    context.signal,
  );
  const claimable =
    source !== null &&
    source.state.status === "pending" &&
    source.digest === pending.expectedClaimStateDigest;
  if (claimable || source?.state.claim?.demandId === pending.demandId) return;
  try {
    await removeRootedDirectoryTree(
      context.root,
      pending.stageRef,
      { missing: "ignore", ...signalOptions(context.signal) },
      "$stage",
    );
  } catch (error: unknown) {
    fail("io-failure", "demand-stage-remove", "$stage", { cause: error });
  }
  await retireDemandRoot(context.root, pending.demandId, pending.identityDigest, context.signal, {
    residual: true,
  });
  fail("precondition-failed", "creation-abandoned", "$request.operationId", {
    details: {
      requirementId: pending.requirementId,
      packageStatus: source?.state.status ?? "absent",
    },
  });
}

async function recoverCreate(
  context: DemandSliceContext,
  operationId: string,
): Promise<CreateOutcome> {
  const demandId = parseDemandId(operationId, "$request.operationId");
  const pending = await pendingPublicationOf(context, demandId);
  if (pending === null) return recoverCreateLocked(context, operationId);
  return withPodMutation(
    context.root,
    pending.identity.podId,
    async () => {
      await assertDemandOperationConfigCurrentOrFail(
        context.root,
        context.snapshot,
        context.signal,
      );
      await assertNoActiveDemand(context.root, context.signal, demandId, pending.identity.podId);
      await abandonUnclaimableCreation(context, pending);
      return recoverCreateLocked(context, operationId);
    },
    context.signal,
  );
}

async function recoverCreateLocked(
  context: DemandSliceContext,
  operationId: string,
): Promise<CreateOutcome> {
  const demandId = parseDemandId(operationId, "$request.operationId");
  let publication: Readonly<DemandEventSourcingPublicationResult>;
  try {
    publication = await recoverDemandPublication(
      context.root,
      context.store,
      demandId,
      signalOptions(context.signal),
    );
  } catch (error: unknown) {
    if (
      error instanceof DemandEventSourcingPublicationServiceError &&
      error.reason === "not-found"
    ) {
      fail("not-found", "publication-absent", "$request.operationId", { cause: error });
    }
    mapPublicationError(error);
  }
  await refreshBoardIndexQuietly(context);
  return Object.freeze({
    disposition: "recovered",
    demandId,
    publication: publicationReceipt(publication),
  });
}

function assembleCreateResult(
  envelope: Readonly<PublicationTransactionEnvelope>,
  input: DemandCreationRequest,
  phase: PublicationTransactionPhase<CreatePlan, CreateOutcome>,
  next: NextProjection,
  facts: CreateFacts,
): DemandCreationResult {
  const base = {
    schemaVersion: WAKEFLOW_DEMAND_PUBLIC_SCHEMA_VERSION,
    tool: WAKEFLOW_DEMAND_CREATION_PUBLIC_TOOL_NAME,
    next,
  };
  if (phase.mode === "preview") {
    if (input.mode === "recover") fail("unexpected", "preview-mode", "$request.mode");
    return admitDemandCreationResult({
      ...base,
      kind: "WakeflowDemandCreationPreview",
      mode: "preview",
      status: phase.planned.status,
      blockers: phase.planned.blockers,
      planDigest: phase.planned.digest,
      demandId: facts.demandId,
      requirementId: input.requirementId,
    });
  }
  return admitDemandCreationResult({
    ...base,
    kind: "WakeflowDemandCreationMutation",
    mode: envelope.mode,
    disposition: phase.outcome.disposition,
    publication: phase.outcome.publication,
  });
}

/** 执行一次 `wakeflow_create_demand`。 */
export async function executeDemandCreationRequest(
  value: unknown,
  options: DemandServiceOptions = {},
): Promise<DemandCreationResult> {
  const facts: CreateFacts = { demandId: null };
  return runPublicationTransaction<
    DemandCreationRequest,
    DemandSliceContext,
    CreatePlan,
    CreateOutcome,
    DemandCreationResult
  >(
    {
      mutationScope: "shared",
      directApply: true,
      tool: WAKEFLOW_DEMAND_CREATION_PUBLIC_TOOL_NAME,
      parseRequest: (raw) => {
        const request = parseDemandCreationRequest(raw);
        return { envelope: publicationEnvelope(request), input: request };
      },
      open: (root) => openSliceContext(root, options),
      close: closeSliceContext,
      plan: (context, input) => {
        if (input.mode === "recover") fail("unexpected", "plan-mode", "$request.mode");
        return planCreate(context, input, facts);
      },
      apply: (context, _input, plan) =>
        afterMutationRefresh(context.root, context.signal, () => applyCreate(context, plan)),
      recover: (context, operationId) =>
        afterMutationRefresh(context.root, context.signal, () =>
          recoverCreate(context, operationId),
        ),
      next: async (context, phase) =>
        phase.mode === "preview"
          ? previewNext(
              WAKEFLOW_DEMAND_CREATION_PUBLIC_TOOL_NAME,
              "demand-creation-apply",
              phase.planned,
            )
          : nextAfterMutation(context, phase.outcome.demandId),
      result: (envelope, input, phase, next) =>
        assembleCreateResult(envelope, input, phase, next, facts),
      privateValues: (context) => [context.snapshot.ledgerRoot, context.ledgerRoot.absolutePath],
    },
    value,
    commandShellExecutionOptions(options.durability, options.signal),
  );
}
