import {
  DEMAND_LIFECYCLE_JOURNAL_KIND,
  DEMAND_LIFECYCLE_JOURNAL_MAXIMUM_BYTES,
  type DemandRootReading,
  inspectDemandRecoveryRoute,
} from "../../governance/demand/demand-interruption.js";
import { assertDemandOperationConfigCurrentOrFail } from "../../governance/demand/demand-operation-authority-context.js";
import {
  assertNoActiveDemand,
  readDemandPodId,
} from "../../governance/demand/publication/demand-active-guard.js";
import { withPodMutation } from "../../governance/pod/pod-mutation-lock.js";
import {
  parseWakeflowDurableIdOfKind,
  WakeflowDurableIdError,
  type WakeflowDurableId,
} from "../../contracts/identity/wakeflow-durable-id.js";
import type { WakeflowErrorCode } from "../../contracts/vocabulary/wakeflow-error-code.js";
import { computeCanonicalJsonSha256Digest } from "../../foundation/crypto/canonical-json-sha256.js";
import type { Sha256Digest } from "../../foundation/crypto/sha256.js";
import { renderDeterministicJsonDocument } from "../../foundation/data/deterministic-json-document.js";
import { parseJsonValue, type JsonValue } from "../../foundation/data/json-value.js";
import { ModuleError } from "../../foundation/error/module-error.js";
import {
  readDeterministicJsonFile,
  readDeterministicJsonFileOrNull,
} from "../../foundation/filesystem/deterministic-json-file.js";
import {
  createFileAtomically,
  replaceFileAtomically,
} from "../../foundation/filesystem/durable-atomic-file-write.js";
import { materializeDirectoryPath } from "../../foundation/filesystem/durable-directory-materialization.js";
import { settleObservedResourceEntry } from "../../foundation/filesystem/durable-resource-entry-settlement.js";
import { unlinkRegularFileExactly } from "../../foundation/filesystem/exact-regular-file-unlink.js";
import type { PortableResourcePath } from "../../foundation/filesystem/portable-resource-path.js";
import { encodeUtf8 } from "../../foundation/text/utf8.js";
import type { UtcInstant } from "../../foundation/time/utc-instant.js";
import { listPodWorktreeReceiptsAnyHost } from "../../governance/pod/pod-worktree-receipts.js";
import { inspectWorkClaim, releaseWorkClaim } from "../../governance/delivery/work-claims.js";
import {
  DemandEventSourcingCommandHandlerError,
  executeDemandEventSourcingCommand,
} from "../../governance/demand/event-sourcing/demand-event-sourcing-command-handler.js";
import type { DemandEventSourcingCommand } from "../../governance/demand/event-sourcing/demand-event-sourcing-decider.js";
import {
  DemandEventSourcingRepository,
  DemandEventSourcingRepositoryError,
} from "../../governance/demand/event-sourcing/demand-event-sourcing-repository.js";
import { createDemandCompletion } from "../../governance/lifecycle/demand-completion.js";
import {
  buildDemandPostAcceptanceRoute,
  DemandPostAcceptanceRouteError,
} from "../../governance/demand/demand-post-acceptance-route.js";
import { readDemandResultReviewSnapshot } from "../../governance/demand/demand-result-review-snapshot.js";
import { afterMutationRefresh } from "../../application/observation/active-projection-refresh.js";
import { refreshLedgerReadingPagesQuietly } from "../../governance/observation/ledger-reading-pages.js";
import { fail, WakeflowError } from "../../kernel/error.js";
import {
  DEMAND_LIFECYCLE_JOURNALS_ROOT_REF,
  demandArchiveRef,
  demandLifecycleJournalRef,
} from "../../kernel/layout.js";
import { commandShellExecutionOptions } from "../../kernel/command-shell.js";
import { DEMAND_RECOVERY_TOOLS, type NextProjection } from "../../kernel/next-projection.js";
import {
  runPublicationTransaction,
  type PublicationTransactionEnvelope,
  type PublicationTransactionPhase,
  type PublicationTransactionPlan,
} from "../../kernel/publication-transaction.js";
import {
  archiveRequirementClaim,
  claimRequirementPackage,
  readRequirementClaimState,
  reclaimRequirementPackage,
  replaceRequirementClaimStateFile,
  withdrawRequirementClaim,
  type RequirementClaimState,
  type RequirementClaimStateSource,
} from "../../governance/ledger/requirement-board.js";
import {
  createArchiveManifest,
  findLatestDemandArchive,
  manifestDigest,
  manifestPath,
  mapFoundationError,
  readArchivePayload,
  readDemandRootSnapshot,
  readPayloadFiles,
  restoreDemandRoot,
  retireDemandRoot,
  sealDemandArchive,
  settleSealedArchive,
  payloadTexts,
  type ArchiveManifestBasis,
  type DemandArchiveManifest,
  type LocatedArchive,
  type PayloadFile,
} from "./archive.js";
import {
  closeSliceContext,
  demandRootExists,
  nextAfterMutation,
  now,
  openDemandHandle,
  openSliceContext,
  parseDemandId,
  previewNext,
  publicationEnvelope,
  releaseDemandHandle,
  signalOptions,
  type DemandHandle,
  type DemandServiceOptions,
  type DemandSliceContext,
} from "./context.js";
import {
  admitDemandCancellationResult,
  admitDemandCompletionResult,
  admitDemandContinuationResult,
  parseDemandCancellationRequest,
  parseDemandCompletionRequest,
  parseDemandContinuationRequest,
  WAKEFLOW_DEMAND_CANCELLATION_PUBLIC_TOOL_NAME,
  WAKEFLOW_DEMAND_COMPLETION_PUBLIC_TOOL_NAME,
  WAKEFLOW_DEMAND_CONTINUATION_PUBLIC_TOOL_NAME,
  WAKEFLOW_DEMAND_PUBLIC_SCHEMA_VERSION,
  type DemandCancellationRequest,
  type DemandCancellationResult,
  type DemandCompletionRequest,
  type DemandCompletionResult,
  type DemandContinuationRequest,
  type DemandContinuationResult,
} from "./contract.js";
import {
  cancellationReasonBlockers,
  computePayloadTreeDigest,
  demandWindowIds,
  deriveCancellationWithdrawalReason,
  deriveContinueBlockers,
  deriveDecisionBlockers,
  deriveLifecycleIds,
  deriveTerminalBlockers,
  payloadPrivacyBlockers,
  pendingReviewTargets,
  textPrivacyBlockers,
} from "./decide.js";
import { activeDemandOnPod, loadPackage, refreshBoardIndexQuietly } from "./service.js";
import { evaluateVerifyGates, type VerifyReport } from "./verify.js";

/**
 * Wakeflow Capabilities / Demand：完成即归档、取消、续接与记录决定（ADR-0012 D3、D5）。
 *
 * 完成与取消是同一个五步事务：终态事件 → 封归档包 → 需求包置终态 → （取消）释放
 * 工作声明 → 删活动根。每步幂等，步骤日志在活动根之外，recover 按日志向前重放。
 */

const JOURNAL_FILE_MODE = 0o600;
const JOURNAL_DIRECTORY_MODE = 0o700;
const JOURNAL_MAXIMUM_BYTES = DEMAND_LIFECYCLE_JOURNAL_MAXIMUM_BYTES;
const JOURNAL_KIND = DEMAND_LIFECYCLE_JOURNAL_KIND;

interface EventReceipt {
  readonly eventId: WakeflowDurableId<"demand-event">;
  readonly streamRevision: number;
  readonly commitId: WakeflowDurableId<"demand-event-commit">;
}

interface PackageReceipt {
  readonly requirementId: WakeflowDurableId<"requirement">;
  readonly recordRef: PortableResourcePath;
  readonly recordDigest: Sha256Digest;
  readonly status: RequirementClaimState["status"];
  readonly revision: number;
  readonly stateDigest: Sha256Digest;
}

interface ArchiveReceipt {
  readonly archiveRef: PortableResourcePath;
  readonly payloadTreeDigest: Sha256Digest;
  readonly fileCount: number;
  readonly totalBytes: number;
  readonly manifestDigest: Sha256Digest;
}

/** 计划里的一个需求包：看板状态的 CAS 预期与 Ledger 记录的谱系。 */
interface PlannedPackage {
  readonly requirementId: WakeflowDurableId<"requirement">;
  readonly expectedClaimStateDigest: Sha256Digest;
  readonly recordRef: PortableResourcePath;
  readonly recordDigest: Sha256Digest;
}

interface PlannedTerminalPackage extends PlannedPackage {
  readonly claimStateRevision: number;
}

interface TerminalPlan {
  readonly action: "complete" | "cancel";
  readonly demandId: WakeflowDurableId<"demand">;
  readonly expectedStreamRevision: number;
  readonly expectedStateDigest: Sha256Digest;
  readonly eventId: WakeflowDurableId<"demand-event">;
  readonly commitId: WakeflowDurableId<"demand-event-commit">;
  readonly reason: string | null;
  readonly completion: Readonly<{
    readonly routeDigest: Sha256Digest;
    readonly reviewSnapshotDigest: Sha256Digest;
    readonly testingMode: "controller-only" | "real-environment" | "not-applicable";
  }> | null;
  readonly package: Readonly<PlannedTerminalPackage>;
  /** 并入本 Demand 的 supplement 包（Q7），与 `package` 一起结算；没有并入过时不写这一项。 */
  readonly supplements?: readonly Readonly<PlannedTerminalPackage>[];
  readonly verify: Readonly<{ readonly observationDigest: Sha256Digest }>;
  readonly archive: Readonly<{
    readonly archiveRef: PortableResourcePath;
    readonly sourcePayloadTreeDigest: Sha256Digest;
  }>;
  readonly windowIds: readonly string[];
  readonly configDigest: Sha256Digest;
}

interface TerminalOutcome {
  readonly disposition: "completed" | "cancelled" | "current" | "recovered";
  readonly demandId: WakeflowDurableId<"demand">;
  readonly terminalEvent: EventReceipt;
  readonly archive: ArchiveReceipt;
  readonly package: PackageReceipt;
  readonly releasedClaims: number;
}

interface TerminalFacts {
  verify: VerifyReport | null;
  archiveRef: PortableResourcePath | null;
}

interface Journal {
  readonly kind: typeof JOURNAL_KIND;
  readonly schemaVersion: 1;
  readonly plan: TerminalPlan | ContinuePlan;
  readonly planDigest: Sha256Digest;
  readonly verify: VerifyReport | null;
}

function planDigest(plan: Readonly<TerminalPlan | ContinuationPlan>): Sha256Digest {
  return computeCanonicalJsonSha256Digest(plan, "$plan");
}

function blockedPlan<Plan>(blockers: readonly string[]): PublicationTransactionPlan<Plan> {
  return Object.freeze({ status: "blocked", blockers, plan: null, digest: null });
}

function readyPlan<Plan extends TerminalPlan | ContinuationPlan>(
  plan: Plan,
): PublicationTransactionPlan<Plan> {
  return Object.freeze({
    status: "ready",
    blockers: Object.freeze([]),
    plan,
    digest: planDigest(plan),
  });
}

async function readClaim(
  context: DemandSliceContext,
  requirementId: string,
): Promise<RequirementClaimStateSource | null> {
  return readRequirementClaimState(context.root, requirementId, context.signal);
}

function packageReceipt(
  source: RequirementClaimStateSource,
  lineage: Readonly<{
    readonly recordRef: PortableResourcePath;
    readonly recordDigest: Sha256Digest;
  }>,
): PackageReceipt {
  return Object.freeze({
    requirementId: source.state.requirementId,
    recordRef: lineage.recordRef,
    recordDigest: lineage.recordDigest,
    status: source.state.status,
    revision: source.state.revision,
    stateDigest: source.digest,
  });
}

/**
 * 认领状态已经是这一步要的样子、这一次不必再写时，先把这个名字落盘再沿用（1.4.1 段 1b，“沿用之前先
 * 落盘”）：上一次替换可能死在改名之后、同步 `board/` 之前，不留别的痕迹；调用方接着删活动根或删日志，
 * 不补这一次同步，掉电之后认领状态可以退回旧的一份，而能把它重做一遍的日志已经没有了。
 */
async function settleReusedClaimState(
  context: DemandSliceContext,
  source: RequirementClaimStateSource,
): Promise<void> {
  try {
    await settleObservedResourceEntry(context.root, source.read.resourcePath, "present", {
      expectedNode: source.read.node,
      ...signalOptions(context.signal),
      errorPath: "$board",
    });
  } catch (error: unknown) {
    mapFoundationError(error, "claim-settle", "$board");
  }
}

// ---- 步骤日志 ------------------------------------------------------------

/**
 * 读回只查 `kind`（B19）：计划的类型由这里的强转给出，重放路径上的 `parseDemandId(plan.demandId)` 与
 * `commitIdOf(plan.commitId)` 是这些标识唯一的复核，日志有了 Schema 之后一起删除。
 */
async function readJournal(context: DemandSliceContext, demandId: string): Promise<Journal | null> {
  try {
    const read = await readDeterministicJsonFileOrNull(
      context.root,
      demandLifecycleJournalRef(demandId),
      {
        maximumBytes: JOURNAL_MAXIMUM_BYTES,
        ...signalOptions(context.signal),
      },
    );
    if (read === null) return null;
    const value = read.value;
    const kind =
      value !== null && typeof value === "object" && !Array.isArray(value)
        ? (value as Record<string, unknown>).kind
        : undefined;
    if (kind !== JOURNAL_KIND) fail("recovery-required", "journal-invalid", "$journal");
    return value as unknown as Journal;
  } catch (error: unknown) {
    mapFoundationError(error, "journal-read", "$journal");
  }
}

async function writeJournal(context: DemandSliceContext, journal: Journal): Promise<void> {
  const ref = demandLifecycleJournalRef(journal.plan.demandId);
  const bytes = encodeUtf8(
    renderDeterministicJsonDocument(parseJsonValue(journal, "$journal"), "$journal"),
    "$journal",
  );
  try {
    await materializeDirectoryPath(context.root, DEMAND_LIFECYCLE_JOURNALS_ROOT_REF, {
      mode: JOURNAL_DIRECTORY_MODE,
      ...signalOptions(context.signal),
    });
    const existing = await readJournal(context, journal.plan.demandId);
    if (existing === null) {
      await createFileAtomically(context.root, ref, bytes, {
        mode: JOURNAL_FILE_MODE,
        ...signalOptions(context.signal),
      });
    } else if (existing.planDigest !== journal.planDigest) {
      const current = await readDeterministicJsonFile(context.root, ref, {
        maximumBytes: JOURNAL_MAXIMUM_BYTES,
        ...signalOptions(context.signal),
      });
      await replaceFileAtomically(context.root, ref, bytes, {
        mode: JOURNAL_FILE_MODE,
        expected: {
          resourcePath: current.resourcePath,
          node: current.node,
          byteCount: current.byteCount,
          digest: current.digest,
        },
        ...signalOptions(context.signal),
      });
    }
  } catch (error: unknown) {
    mapFoundationError(error, "journal-write", "$journal");
  }
}

async function deleteJournal(context: DemandSliceContext, demandId: string): Promise<void> {
  const ref = demandLifecycleJournalRef(demandId);
  try {
    const current = await readDeterministicJsonFileOrNull(context.root, ref, {
      maximumBytes: JOURNAL_MAXIMUM_BYTES,
      ...signalOptions(context.signal),
    });
    if (current === null) return;
    await unlinkRegularFileExactly(context.root, ref, {
      expectedNode: current.node,
      ...signalOptions(context.signal),
    });
  } catch (error: unknown) {
    mapFoundationError(error, "journal-delete", "$journal");
  }
}

// ---- 事件追加 ------------------------------------------------------------

function commitIdOf(value: string): WakeflowDurableId<"demand-event-commit"> {
  try {
    return parseWakeflowDurableIdOfKind(value, "demand-event-commit", "$plan.commitId");
  } catch (error: unknown) {
    if (error instanceof WakeflowDurableIdError)
      fail("unexpected", "commit-id", "$plan.commitId", { cause: error });
    throw error;
  }
}

/**
 * 别的切片在用的命令处理表（层次计划 §10.6，RC6b），路径换成本切片的：生命周期命令由 Wakeflow 从计划
 * 构造、不来自请求成员，所以 `input` 仍是前置条件而不是 `invalid-request`；`stream` 是别的切片报的
 * 事件流 I/O 失败。
 */
const COMMAND_ERROR_TABLE = Object.freeze({
  "idempotency-conflict": ["idempotency-mismatch", "request-digest"],
  "decision-rejected": ["precondition-failed", "decision-rejected"],
  input: ["precondition-failed", "command"],
} as const satisfies Readonly<Record<string, readonly [WakeflowErrorCode, string]>>);

function mapCommandError(error: unknown): never {
  if (error instanceof DemandEventSourcingCommandHandlerError) {
    if (error.reason === "concurrency-conflict") {
      fail("concurrency-conflict", "stream-revision", "$demandRoot", {
        cause: error,
        retryable: true,
      });
    }
    if (error.reason === "stream") {
      fail("io-failure", "event-stream", "$demandRoot", { cause: error });
    }
    const [code, reason] = COMMAND_ERROR_TABLE[error.reason];
    fail(code, reason, "$demandRoot", { cause: error });
  }
  // 读写事件流的是仓储：它把存储、重放与事件解析的失败都报成自己的错误（读取者翻译一次）。
  if (error instanceof DemandEventSourcingRepositoryError) {
    fail("io-failure", "event-stream", "$demandRoot", { cause: error });
  }
  throw error;
}

async function appendLifecycleEvent(
  context: DemandSliceContext,
  handle: DemandHandle,
  command: Readonly<DemandEventSourcingCommand>,
  commitId: WakeflowDurableId<"demand-event-commit">,
  expectedStreamRevision: number,
): Promise<Readonly<{ readonly receipt: EventReceipt; readonly committed: boolean }>> {
  try {
    const result = await executeDemandEventSourcingCommand(
      new DemandEventSourcingRepository(handle.demandRoot),
      command,
      {
        commitId,
        expectedStreamRevision,
        writer: context.writer,
        ...signalOptions(context.signal),
      },
    );
    return Object.freeze({
      receipt: Object.freeze({
        eventId: result.commit.events[0].eventId,
        streamRevision: result.commit.lastStreamRevision,
        commitId: result.commit.commitId,
      }),
      committed: result.disposition === "committed",
    });
  } catch (error: unknown) {
    mapCommandError(error);
  }
}

/** 已到终态或已续接时，从提交找回同一事件的回执；找不到即不是本计划写的终态。 */
async function findEventReceipt(
  context: DemandSliceContext,
  handle: DemandHandle,
  commitId: WakeflowDurableId<"demand-event-commit">,
): Promise<EventReceipt> {
  let commit: Awaited<ReturnType<DemandEventSourcingRepository["findCommitById"]>>;
  try {
    commit = await new DemandEventSourcingRepository(handle.demandRoot).findCommitById(
      commitId,
      signalOptions(context.signal),
    );
  } catch (error: unknown) {
    mapCommandError(error);
  }
  if (commit === null) fail("precondition-failed", "terminal-commit-mismatch", "$demandRoot");
  return Object.freeze({
    eventId: commit.events[0].eventId,
    streamRevision: commit.lastStreamRevision,
    commitId: commit.commitId,
  });
}

// ---- 完成与取消：计划 -------------------------------------------------------

async function postAcceptanceStage(
  handle: DemandHandle,
  signal: AbortSignal | undefined,
): Promise<ReturnType<typeof buildDemandPostAcceptanceRoute> | null> {
  try {
    const snapshot = await readDemandResultReviewSnapshot(handle.demandRoot, signalOptions(signal));
    return buildDemandPostAcceptanceRoute(handle.loaded, snapshot);
  } catch (error: unknown) {
    if (error instanceof DemandPostAcceptanceRouteError) return null;
    mapFoundationError(error, "review-snapshot", "$demandRoot");
  }
}

/** complete 的完成依据：只在路由已到 completion-preflight 时存在。 */
function completionOf(route: ReturnType<typeof buildDemandPostAcceptanceRoute> | null) {
  if (route === null || route.nextStage.status !== "completion-preflight") return null;
  return Object.freeze({
    routeDigest: route.routeDigest,
    reviewSnapshotDigest: route.reviewSnapshotDigest,
    testingMode: route.nextStage.testingClosure.mode,
  });
}

/**
 * 这个 Demand 停在一个被打断的事务上时，生命周期命令不按自己的规则回答，改为点名接手的出口（1.4.1 段
 * 1b）：`details.tool` 是带 `mode: "recover"` 去调的工具，`details` 里的另一项就是那次调用要带的参数，
 * 名字照那个工具的请求来——创建、完成、取消、续接是 `operationId`，证据工具的 recover 只认 `demandId`。
 * 追加候选归工作区维护（reconcile），不带标识。四个都不可原样重试。判断在 `inspectDemandRecoveryRoute`，
 * 这里只把回答写成拒绝；只在本来就要拒绝或挡住的路径上调用，recover 自己的路径不经过这里，所以一个
 * recover 不会点名自己。
 */
async function failIfDemandInterrupted(
  context: DemandSliceContext,
  demandId: string,
  reading: Readonly<DemandRootReading>,
  cause?: unknown,
): Promise<void> {
  const route = await inspectDemandRecoveryRoute(
    context.root,
    context.ledgerRoot,
    demandId,
    reading,
    signalOptions(context.signal),
  );
  if (route === null) return;
  if (route.kind === "publication") {
    fail("recovery-required", "demand-publication", "$demandRoot", {
      ...(cause === undefined ? {} : { cause }),
      details: { tool: DEMAND_RECOVERY_TOOLS.publication, operationId: demandId },
    });
  }
  if (route.kind === "evidence") {
    fail("recovery-required", "evidence-publication-pending", "$demandRoot", {
      ...(cause === undefined ? {} : { cause }),
      details: { tool: DEMAND_RECOVERY_TOOLS.evidence, demandId },
    });
  }
  if (route.kind === "append-candidates") {
    fail("recovery-required", "append-candidates-pending", "$demandRoot", {
      ...(cause === undefined ? {} : { cause }),
      details: { tool: DEMAND_RECOVERY_TOOLS["append-candidates"] },
    });
  }
  fail("recovery-required", "lifecycle-journal-pending", "$journal", {
    ...(cause === undefined ? {} : { cause }),
    details: { tool: DEMAND_RECOVERY_TOOLS[route.action], operationId: demandId },
  });
}

/**
 * 计划阶段打开 Demand 根：根在但打不开（`demand-authority`）时先看它是不是停在被打断的事务上，是就
 * 点名出口；不是，原来的拒绝照旧。根自己不安全（符号链接、不是目录，`root-invalid/demand-root`）不替换。
 */
async function openDemandHandleOrSignpost(
  context: DemandSliceContext,
  demandId: WakeflowDurableId<"demand">,
): Promise<DemandHandle | null> {
  try {
    return await openDemandHandle(context, demandId);
  } catch (error: unknown) {
    if (
      error instanceof WakeflowError &&
      error.code === "precondition-failed" &&
      error.reason === "demand-authority"
    ) {
      await failIfDemandInterrupted(context, demandId, { root: "unloadable" }, error);
    }
    throw error;
  }
}

async function terminalBlockedWithoutRoot(
  context: DemandSliceContext,
  demandId: string,
): Promise<PublicationTransactionPlan<TerminalPlan>> {
  await failIfDemandInterrupted(context, demandId, { root: "absent" });
  const archive = await findLatestDemandArchive(context.ledgerRoot, demandId, context.signal);
  return blockedPlan(
    archive === null ? ["demand-root-absent"] : [`already-archived:${archive.manifest.outcome}`],
  );
}

interface TerminalRequestInput {
  readonly action: "complete" | "cancel";
  readonly demandId: WakeflowDurableId<"demand">;
  readonly reason: string | null;
}

async function planTerminal(
  context: DemandSliceContext,
  input: TerminalRequestInput,
  facts: TerminalFacts,
): Promise<PublicationTransactionPlan<TerminalPlan>> {
  const demandId = input.demandId;
  const handle = await openDemandHandleOrSignpost(context, demandId);
  if (handle === null) return terminalBlockedWithoutRoot(context, demandId);
  const { loaded } = handle;
  const state = loaded.aggregate.state;
  if (state.lifecycle !== "active") {
    await failIfDemandInterrupted(context, demandId, { root: "loads", lifecycle: state.lifecycle });
  }
  const route = await postAcceptanceStage(handle, context.signal);
  const claim = await readClaim(context, loaded.identity.source.requirementId);
  const supplements = await Promise.all(
    (state.supplements ?? []).map(async (lineage) =>
      Object.freeze({ lineage, claim: await readClaim(context, lineage.requirementId) }),
    ),
  );
  const rootSnapshot = await readDemandRootSnapshot(handle.demandRoot, context.signal);
  const payload = await readPayloadFiles(handle.demandRoot, rootSnapshot.payload, context.signal);
  const payloadBlockers = payloadPrivacyBlockers(payloadTexts(payload));
  const windowIds = demandWindowIds(state);
  const verify = await evaluateVerifyGates({
    workspaceRoot: context.root,
    ledgerRoot: context.ledgerRoot,
    snapshot: context.snapshot,
    demandRoot: handle.demandRoot,
    loaded,
    claim,
    windowIds,
    payloadBlockers,
    signal: context.signal,
  });
  facts.verify = verify;
  const archiveRef = demandArchiveRef(demandId, loaded.aggregate.streamRevision + 1);
  facts.archiveRef = archiveRef;
  const existingArchive = await findLatestDemandArchive(
    context.ledgerRoot,
    demandId,
    context.signal,
  );
  const blockers = deriveTerminalBlockers({
    action: input.action,
    lifecycle: state.lifecycle,
    awaitingDecision: state.awaitingDecision !== undefined,
    postAcceptanceStage: route === null ? "unavailable" : route.nextStage.status,
    demandId,
    claim: claim?.state ?? null,
    pendingReviews: pendingReviewTargets(state),
    gates: verify.gates,
    payloadBlockers,
    textBlockers:
      input.reason === null
        ? []
        : [
            ...textPrivacyBlockers("reason", input.reason),
            ...cancellationReasonBlockers(demandId, input.reason),
          ],
    archiveConflict: existingArchive !== null && existingArchive.archiveRef === archiveRef,
    supplementClaims: supplements.map(({ lineage, claim: attached }) => ({
      requirementId: lineage.requirementId,
      claim: attached?.state ?? null,
    })),
  });
  // 只有 complete 依赖接受后路由；cancel 在路由不可用时照常进行（路由不可用对 complete 已是阻塞项）。
  if (blockers.length > 0 || claim === null || (input.action === "complete" && route === null)) {
    // 根是 active 而命令被挡住：续接的事件已经追加、认领还没回来时就是这样，出口是 continue 的 recover。
    // 终态的根在上面已经问过一次。
    if (state.lifecycle === "active") {
      await failIfDemandInterrupted(context, demandId, { root: "loads", lifecycle: "active" });
    }
    return blockedPlan(blockers);
  }
  const ids = deriveLifecycleIds(demandId, input.action, loaded.aggregate.streamRevision);
  return readyPlan<TerminalPlan>(
    Object.freeze({
      action: input.action,
      demandId,
      expectedStreamRevision: loaded.aggregate.streamRevision,
      expectedStateDigest: loaded.aggregate.stateDigest,
      eventId: ids.eventId,
      commitId: ids.commitId,
      reason: input.reason,
      completion: input.action === "complete" ? completionOf(route) : null,
      package: Object.freeze({
        requirementId: claim.state.requirementId,
        expectedClaimStateDigest: claim.digest,
        claimStateRevision: claim.state.revision,
        recordRef: loaded.identity.source.recordRef,
        recordDigest: loaded.identity.source.recordDigest,
      }),
      ...(supplements.length === 0
        ? {}
        : {
            // 看板上没有它的包上面已经是阻塞项，走不到这里。
            supplements: Object.freeze(
              supplements.flatMap(({ lineage, claim: attached }) =>
                attached === null
                  ? []
                  : [
                      Object.freeze({
                        requirementId: lineage.requirementId,
                        expectedClaimStateDigest: attached.digest,
                        claimStateRevision: attached.state.revision,
                        recordRef: lineage.recordRef,
                        recordDigest: lineage.recordDigest,
                      }),
                    ],
              ),
            ),
          }),
      verify: Object.freeze({ observationDigest: verify.observationDigest }),
      archive: Object.freeze({
        archiveRef,
        sourcePayloadTreeDigest: rootSnapshot.payloadTreeDigest,
      }),
      windowIds,
      configDigest: context.snapshot.configDigest,
    }),
  );
}

// ---- 完成与取消：应用 -------------------------------------------------------

async function completionCommand(
  context: DemandSliceContext,
  handle: DemandHandle,
  plan: TerminalPlan,
  claim: RequirementClaimStateSource,
  at: UtcInstant,
): Promise<Readonly<DemandEventSourcingCommand>> {
  const route = await postAcceptanceStage(handle, context.signal);
  if (
    route === null ||
    route.nextStage.status !== "completion-preflight" ||
    plan.completion === null
  ) {
    fail("precondition-failed", "completion-route", "$demandRoot");
  }
  try {
    const completion = createDemandCompletion(
      {
        controllerWindowId: demandPodScope(context, handle).controllerWindow.windowId,
        routeSource: {
          status: "completion-preflight",
          testingClosure: { mode: route.nextStage.testingClosure.mode },
          programId: route.programId,
          demandId: route.demandId,
          authorityDigest: route.authorityDigest,
          routeDigest: route.routeDigest,
          reviewSnapshotDigest: route.reviewSnapshotDigest,
          observedState: route.observedEventStream,
        },
        packageSource: {
          requirementId: handle.loaded.identity.source.requirementId,
          recordRef: handle.loaded.identity.source.recordRef,
          recordDigest: handle.loaded.identity.source.recordDigest,
          claimStateRevision: claim.state.revision,
          claimStateDigest: claim.digest,
        },
      },
      { clock: () => at },
    );
    return Object.freeze({
      commandType: "lifecycle.complete-demand",
      commandVersion: 1,
      eventId: plan.eventId,
      authority: handle.loaded.authority,
      completion,
    });
  } catch (error: unknown) {
    if (error instanceof ModuleError) {
      fail("precondition-failed", "completion", "$demandRoot", { cause: error });
    }
    throw error;
  }
}

function cancellationCommand(
  plan: TerminalPlan,
  at: UtcInstant,
): Readonly<DemandEventSourcingCommand> {
  if (plan.reason === null) fail("unexpected", "cancel-reason", "$plan");
  return Object.freeze({
    commandType: "lifecycle.cancel-demand",
    commandVersion: 1,
    demandId: plan.demandId,
    eventId: plan.eventId,
    recordedAt: at,
    reason: plan.reason,
  });
}

/** 步骤 1：终态事件。活动即追加；已终态则按 commitId 找回同一事件。 */
async function terminalEvent(
  context: DemandSliceContext,
  handle: DemandHandle,
  plan: TerminalPlan,
  claim: RequirementClaimStateSource,
): Promise<Readonly<{ readonly receipt: EventReceipt; readonly committed: boolean }>> {
  if (handle.loaded.aggregate.state.lifecycle !== "active") {
    return Object.freeze({
      receipt: await findEventReceipt(context, handle, commitIdOf(plan.commitId)),
      committed: false,
    });
  }
  if (handle.loaded.aggregate.streamRevision !== plan.expectedStreamRevision) {
    fail("concurrency-conflict", "stream-advanced", "$demandRoot", { retryable: true });
  }
  const at = now(context);
  const command =
    plan.action === "complete"
      ? await completionCommand(context, handle, plan, claim, at)
      : cancellationCommand(plan, at);
  return appendLifecycleEvent(
    context,
    handle,
    command,
    commitIdOf(plan.commitId),
    plan.expectedStreamRevision,
  );
}

/** Demand 所在 pod 的作用域；配置里已没有该 pod 时是 `precondition-failed/pod-unknown`。 */
function demandPodScope(context: DemandSliceContext, handle: DemandHandle) {
  const podId = handle.loaded.identity.podId;
  const scope = Object.hasOwn(context.snapshot.indexes.podScopes, podId)
    ? context.snapshot.indexes.podScopes[podId]
    : undefined;
  if (scope === undefined) {
    fail("precondition-failed", "pod-unknown", "$demandRoot", { details: { podId } });
  }
  return scope;
}

/** worktree 来源成员：配置里的 worktree 意图加各宿主回执里的分支与 HEAD；从不含路径。 */
async function worktreeMember(
  context: DemandSliceContext,
  scope: ReturnType<typeof demandPodScope>,
): Promise<DemandArchiveManifest["worktree"]> {
  if (scope.pod.placement !== "worktree") return null;
  const receipts = await listPodWorktreeReceiptsAnyHost(
    context.root,
    scope.pod.podId,
    signalOptions(context.signal),
  );
  return {
    podId: scope.pod.podId,
    name: scope.pod.name,
    placement: "worktree",
    repositories: scope.pod.worktrees.map((worktree) => {
      const receipt = receipts.find((entry) => entry.repositoryId === worktree.repositoryId);
      return {
        repositoryId: worktree.repositoryId,
        suggestedName: worktree.suggestedName,
        branch: receipt?.branch ?? null,
        head: receipt?.head ?? null,
      };
    }),
  };
}

/** 步骤 2：封归档包；负载是写入终态事件之后的活动根。 */
async function sealArchive(
  context: DemandSliceContext,
  handle: DemandHandle,
  plan: TerminalPlan,
  receipt: EventReceipt,
  verify: VerifyReport,
): Promise<ArchiveReceipt> {
  const podScope = demandPodScope(context, handle);
  const worktree = await worktreeMember(context, podScope);
  const rootSnapshot = await readDemandRootSnapshot(handle.demandRoot, context.signal);
  const payload = await readPayloadFiles(handle.demandRoot, rootSnapshot.payload, context.signal);
  const archivedAt = now(context);
  const sealed = await sealDemandArchive(
    context.ledgerRoot,
    {
      demandId: plan.demandId,
      streamRevision: receipt.streamRevision,
      payload,
      verifyReport: parseJsonValue(verify, "$verify"),
      manifest: (payloadSummary, reportDigest) =>
        createArchiveManifest({
          archiveRef: demandArchiveRef(plan.demandId, receipt.streamRevision),
          demandId: plan.demandId,
          programId: handle.loaded.identity.programId,
          requirementId: plan.package.requirementId,
          outcome: plan.action === "complete" ? "completed" : "cancelled",
          terminalEvent: receipt,
          archivedAt,
          controllerWindowId: podScope.controllerWindow.windowId,
          podId: handle.loaded.identity.podId,
          package: manifestPackage(plan.package),
          ...manifestSupplements(plan),
          verify: {
            observationDigest: verify.observationDigest,
            reportDigest,
            gateCount: verify.gates.length,
            failedCount: verify.gates.filter((gate) => gate.status !== "pass").length,
          },
          payload: payloadSummary,
          worktree,
        }),
    },
    context.signal,
  );
  return archiveReceipt(sealed.archiveRef, sealed.manifest);
}

function archiveReceipt(
  archiveRef: PortableResourcePath,
  manifest: DemandArchiveManifest,
): ArchiveReceipt {
  return Object.freeze({
    archiveRef,
    payloadTreeDigest: manifestDigest(manifest.payload.treeDigest, "$manifest.payload.treeDigest"),
    fileCount: manifest.payload.fileCount,
    totalBytes: manifest.payload.totalBytes,
    manifestDigest: manifestDigest(manifest.manifestDigest, "$manifest.manifestDigest"),
  });
}

function manifestPackage(member: Readonly<PlannedTerminalPackage>) {
  return {
    requirementId: member.requirementId,
    recordRef: member.recordRef,
    recordDigest: member.recordDigest,
    claimStateRevision: member.claimStateRevision,
  };
}

/** 清单的 `supplements`：非空才写这一项。 */
function manifestSupplements(plan: TerminalPlan) {
  const [first, ...rest] = (plan.supplements ?? []).map(manifestPackage);
  const supplements: NonNullable<ArchiveManifestBasis["supplements"]> | null =
    first === undefined ? null : [first, ...rest];
  return supplements === null ? {} : { supplements };
}

function manifestLineage(manifest: DemandArchiveManifest) {
  return Object.freeze({
    recordRef: manifestPath(manifest.package.recordRef, "$manifest.package.recordRef"),
    recordDigest: manifestDigest(manifest.package.recordDigest, "$manifest.package.recordDigest"),
  });
}

/**
 * 步骤 3：需求包 claimed → archived（完成）或 withdrawn（取消）；已到位即 current。源需求包与并入的
 * supplement 包走同一条规则，逐个结算。
 */
async function settlePackage(
  context: DemandSliceContext,
  plan: TerminalPlan,
  member: Readonly<Pick<PlannedPackage, "requirementId" | "recordRef" | "recordDigest">>,
): Promise<PackageReceipt> {
  const lineage = { recordRef: member.recordRef, recordDigest: member.recordDigest };
  const source = await readClaim(context, member.requirementId);
  if (source === null) fail("recovery-required", "claim-state-vanished", "$board");
  const state = source.state;
  const settled =
    plan.action === "complete"
      ? state.status === "archived" && state.archive?.demandId === plan.demandId
      : state.status === "withdrawn";
  if (settled) {
    await settleReusedClaimState(context, source);
    return packageReceipt(source, lineage);
  }
  if (state.status !== "claimed" || state.claim?.demandId !== plan.demandId) {
    fail("precondition-failed", `package-claim:${state.status}`, "$board");
  }
  const at = now(context);
  const next =
    plan.action === "complete"
      ? archiveRequirementClaim(state, at)
      : withdrawRequirementClaim(
          state,
          deriveCancellationWithdrawalReason(plan.demandId, plan.reason),
          at,
        );
  await replaceRequirementClaimStateFile(context.root, source, next, context.signal);
  const reread = await readClaim(context, member.requirementId);
  if (reread === null) fail("recovery-required", "claim-state-vanished", "$board");
  return packageReceipt(reread, lineage);
}

/** 步骤 4（取消）：释放本 Demand 在各窗口上的工作声明。 */
async function releaseClaims(context: DemandSliceContext, plan: TerminalPlan): Promise<number> {
  if (plan.action !== "cancel") return 0;
  let released = 0;
  for (const windowId of plan.windowIds) {
    const inspected = await inspectWorkClaim(context.root, windowId, signalOptions(context.signal));
    if (inspected.claim === null) continue;
    if (inspected.claim.holder.demandId !== plan.demandId) continue;
    await releaseWorkClaim(context.root, inspected.claim, signalOptions(context.signal));
    released += 1;
  }
  return released;
}

/** 在这个 Demand 所属 pod 的变更锁内执行；配置在拿到锁之后复核。 */
async function withDemandPodMutation<Result>(
  context: DemandSliceContext,
  demandId: string,
  operation: (podId: string) => Promise<Result>,
): Promise<Result> {
  const podId = await readDemandPodId(context.root, demandId, context.signal);
  if (podId === null) fail("precondition-failed", "pod-unknown", "$demandRoot");
  return withPodMutation(
    context.root,
    podId,
    async () => {
      await assertDemandOperationConfigCurrentOrFail(
        context.root,
        context.snapshot,
        context.signal,
      );
      return operation(podId);
    },
    context.signal,
  );
}

/** 这份计划是不是已经记在日志里：是的话它已经被接受过一次，重入照做。 */
async function journalHoldsPlan(
  context: DemandSliceContext,
  demandId: string,
  digest: Sha256Digest,
): Promise<boolean> {
  return (await readJournal(context, demandId))?.planDigest === digest;
}

/** 锁外算的计划进锁之后已经过期：让调用方重新读 status，从它点名的那一步接着做。 */
function failPlanStale(): never {
  fail("concurrency-conflict", "stream-advanced", "$demandRoot", { retryable: true });
}

/**
 * 应用带进 pod 锁的计划是在锁外算的（1.4.1 段 1b；与 recover 在锁内读日志是同一件事的另一半）。等锁期间
 * 别的调用可能已经完成、取消或续接了这个 Demand；照旧计划做下去，会把那份日志改写成这一份，而“绑定本
 * 计划的归档已封”认的是按动作与修订号派生的提交标识，认得出上一轮完成封的归档，于是把续接之后还活着
 * 的根当残根删掉。所以写日志之前核对一次：日志里已经是这份计划（上一次应用没做完的重入）就照做；否则
 * 根必须还打得开、仍是 active，流的修订号与状态摘要就是计划里的那两个。
 */
async function assertTerminalPlanCurrent(
  context: DemandSliceContext,
  plan: TerminalPlan,
): Promise<void> {
  if (await journalHoldsPlan(context, plan.demandId, planDigest(plan))) return;
  const handle = await openDemandHandle(context, plan.demandId, { reload: true });
  const aggregate = handle?.loaded.aggregate;
  if (
    aggregate === undefined ||
    aggregate.state.lifecycle !== "active" ||
    aggregate.streamRevision !== plan.expectedStreamRevision ||
    aggregate.stateDigest !== plan.expectedStateDigest
  ) {
    failPlanStale();
  }
}

async function applyTerminalLocked(
  context: DemandSliceContext,
  plan: TerminalPlan,
  verify: VerifyReport,
  disposition: "apply" | "recover",
): Promise<TerminalOutcome> {
  const demandId = parseDemandId(plan.demandId);
  if (disposition === "apply") await assertTerminalPlanCurrent(context, plan);
  await writeJournal(context, {
    kind: JOURNAL_KIND,
    schemaVersion: 1,
    plan,
    planDigest: planDigest(plan),
    verify,
  });
  const settled = await settleTerminalAndArchive(context, plan, verify);
  const packageState = await settlePackage(context, plan, plan.package);
  for (const supplement of plan.supplements ?? []) {
    await settlePackage(context, plan, supplement);
  }
  const releasedClaims = await releaseClaims(context, plan);
  await releaseDemandHandle(context);
  await retireDemandRoot(
    context.root,
    plan.demandId,
    settled.archive.payloadTreeDigest,
    context.signal,
    { residual: settled.residual },
  );
  await deleteJournal(context, plan.demandId);
  await refreshBoardIndexQuietly(context);
  // 账本里的人读页面（历史索引与这个 Demand 的一页，1.4 第 3 段）也是自愈的投影：归档已封，写不成不报失败。
  await refreshLedgerReadingPagesQuietly(context.ledgerRoot, {
    language: context.snapshot.model.presentation.language,
    preferDemandId: plan.demandId,
    ...signalOptions(context.signal),
  });
  return Object.freeze({
    disposition:
      disposition === "recover"
        ? "recovered"
        : settled.committed
          ? plan.action === "complete"
            ? "completed"
            : "cancelled"
          : "current",
    demandId,
    terminalEvent: settled.terminal,
    archive: settled.archive,
    package: packageState,
    releasedClaims,
  });
}

interface TerminalSettlement {
  readonly terminal: EventReceipt;
  readonly archive: ArchiveReceipt;
  readonly committed: boolean;
  /** 进入事务前归档已封且绑定本计划：活动根若还在，只是删根中断留下的残根。 */
  readonly residual: boolean;
}

/**
 * 步骤 1 与 2：终态事件与归档包。绑定本计划的归档已封时两者都从清单取回，不再打开活动根（W19）；
 * 根已删而归档在，同样取清单；否则追加（或找回）终态事件并封档。沿用已经在盘面上的归档之前先把它的
 * 名字落盘（`settleSealedArchive`）：后面的步骤删活动根、删日志，都以归档还在为前提。
 */
async function settleTerminalAndArchive(
  context: DemandSliceContext,
  plan: TerminalPlan,
  verify: VerifyReport,
): Promise<TerminalSettlement> {
  const demandId = parseDemandId(plan.demandId);
  const sealed = await sealedArchiveOfPlan(context, plan);
  if (sealed !== null) {
    await settleSealedArchive(context.ledgerRoot, plan.demandId, sealed.archiveRef, context.signal);
    return Object.freeze({
      terminal: sealed.manifest.terminalEvent,
      archive: archiveReceipt(sealed.archiveRef, sealed.manifest),
      committed: false,
      residual: true,
    });
  }
  let handle = await openDemandHandle(context, demandId, { reload: true });
  if (handle === null) {
    const located = await findLatestDemandArchive(context.ledgerRoot, demandId, context.signal);
    if (located === null)
      fail("recovery-required", "demand-root-and-archive-absent", "$demandRoot");
    await settleSealedArchive(
      context.ledgerRoot,
      plan.demandId,
      located.archiveRef,
      context.signal,
    );
    return Object.freeze({
      terminal: located.manifest.terminalEvent,
      archive: archiveReceipt(located.archiveRef, located.manifest),
      committed: false,
      residual: false,
    });
  }
  const claim = await readClaim(context, plan.package.requirementId);
  if (claim === null) fail("recovery-required", "claim-state-vanished", "$board");
  const appended = await terminalEvent(context, handle, plan, claim);
  handle = await openDemandHandle(context, demandId, { reload: true });
  if (handle === null) fail("recovery-required", "demand-root-vanished", "$demandRoot");
  const archive = await sealArchive(context, handle, plan, appended.receipt, verify);
  return Object.freeze({
    terminal: appended.receipt,
    archive,
    committed: appended.committed,
    residual: false,
  });
}

/**
 * 绑定本计划的已封归档（W19）：demandId、结局、需求包记录摘要与终态事件的 commitId 都与计划一致。
 * 它在即说明终态事件已提交、归档已封；之后的步骤不再依赖活动根，残根按日志授权清除。
 */
async function sealedArchiveOfPlan(
  context: DemandSliceContext,
  plan: TerminalPlan,
): Promise<LocatedArchive | null> {
  const located = await findLatestDemandArchive(context.ledgerRoot, plan.demandId, context.signal);
  if (located === null) return null;
  const manifest = located.manifest;
  const bound =
    manifest.demandId === plan.demandId &&
    manifest.outcome === (plan.action === "complete" ? "completed" : "cancelled") &&
    manifest.package.recordDigest === plan.package.recordDigest &&
    manifest.terminalEvent.commitId === plan.commitId;
  return bound ? located : null;
}

/**
 * recover 按日志重放：重放哪一份，以拿到 pod 锁之后读到的为准（1.4.1 段 1b）。锁外读到的只是“有日志”
 * 这条线索：等锁期间别的调用可能已经把那一份收尾并删掉，甚至已经续接了这个 Demand；拿着锁外的旧副本
 * 重放，会把日志重新写回去、把续接之后还活着的根当残根删掉。锁内日志已不在时返回 null，由调用方按
 * 无日志的情形回答。
 */
async function replayTerminalJournal(
  context: DemandSliceContext,
  action: "complete" | "cancel",
  demandId: WakeflowDurableId<"demand">,
): Promise<TerminalOutcome | null> {
  return withDemandPodMutation(context, demandId, async () => {
    const journal = await readJournal(context, demandId);
    if (journal === null) return null;
    if (journal.plan.action !== action)
      fail("precondition-failed", `journal-action:${journal.plan.action}`, "$journal");
    if (journal.verify === null) fail("recovery-required", "journal-verify-missing", "$journal");
    return applyTerminalLocked(context, journal.plan, journal.verify, "recover");
  });
}

/** recover：有日志按日志重放；无日志而归档已在，说明事务已经收尾。 */
async function recoverTerminal(
  context: DemandSliceContext,
  action: "complete" | "cancel",
  demandId: WakeflowDurableId<"demand">,
): Promise<TerminalOutcome> {
  if ((await readJournal(context, demandId)) !== null) {
    const replayed = await replayTerminalJournal(context, action, demandId);
    if (replayed !== null) return replayed;
  }
  const handle = await openDemandHandle(context, demandId);
  if (handle !== null) fail("not-found", "journal-absent", "$request.operationId");
  const located = await findLatestDemandArchive(context.ledgerRoot, demandId, context.signal);
  if (located === null) fail("not-found", "demand-unknown", "$request.operationId");
  const expected = action === "complete" ? "completed" : "cancelled";
  if (located.manifest.outcome !== expected) {
    fail(
      "precondition-failed",
      `archive-outcome:${located.manifest.outcome}`,
      "$request.operationId",
    );
  }
  const claim = await readClaim(context, located.manifest.requirementId);
  if (claim === null) fail("recovery-required", "claim-state-vanished", "$board");
  return Object.freeze({
    disposition: "recovered",
    demandId,
    terminalEvent: located.manifest.terminalEvent,
    archive: archiveReceipt(located.archiveRef, located.manifest),
    package: packageReceipt(claim, manifestLineage(located.manifest)),
    releasedClaims: 0,
  });
}

// ---- 完成与取消：公共入口 ----------------------------------------------------

type TerminalRequest = DemandCompletionRequest | DemandCancellationRequest;

function assembleTerminalResult(
  action: "complete" | "cancel",
  envelope: Readonly<PublicationTransactionEnvelope>,
  input: TerminalRequest,
  phase: PublicationTransactionPhase<TerminalPlan, TerminalOutcome>,
  next: NextProjection,
  facts: TerminalFacts,
): JsonValue {
  const complete = action === "complete";
  const base = {
    schemaVersion: WAKEFLOW_DEMAND_PUBLIC_SCHEMA_VERSION,
    tool: complete
      ? WAKEFLOW_DEMAND_COMPLETION_PUBLIC_TOOL_NAME
      : WAKEFLOW_DEMAND_CANCELLATION_PUBLIC_TOOL_NAME,
    next,
  };
  if (phase.mode === "preview") {
    if (input.mode === "recover") fail("unexpected", "preview-mode", "$request.mode");
    return parseJsonValue(
      {
        ...base,
        kind: complete ? "WakeflowDemandCompletionPreview" : "WakeflowDemandCancellationPreview",
        mode: "preview",
        status: phase.planned.status,
        blockers: phase.planned.blockers,
        planDigest: phase.planned.digest,
        demandId: input.demandId,
        verify:
          facts.verify === null
            ? null
            : { observationDigest: facts.verify.observationDigest, gates: facts.verify.gates },
        archiveRef: facts.archiveRef,
      },
      "$result",
    );
  }
  return parseJsonValue(
    {
      ...base,
      kind: complete ? "WakeflowDemandCompletionMutation" : "WakeflowDemandCancellationMutation",
      mode: envelope.mode,
      disposition: phase.outcome.disposition,
      demandId: phase.outcome.demandId,
      terminalEvent: phase.outcome.terminalEvent,
      archive: phase.outcome.archive,
      package: phase.outcome.package,
      releasedClaims: phase.outcome.releasedClaims,
    },
    "$result",
  );
}

async function executeTerminal<Request extends TerminalRequest, Result>(
  action: "complete" | "cancel",
  tool: string,
  parse: (value: JsonValue) => Request,
  admit: (value: unknown) => Result,
  value: unknown,
  options: DemandServiceOptions,
): Promise<Result> {
  const facts: TerminalFacts = { verify: null, archiveRef: null };
  return runPublicationTransaction<
    Request,
    DemandSliceContext,
    TerminalPlan,
    TerminalOutcome,
    Result,
    WakeflowDurableId<"demand">
  >(
    {
      mutationScope: "shared",
      tool,
      parseRequest: (raw) => {
        const request = parse(raw);
        return { envelope: publicationEnvelope(request), input: request };
      },
      open: (root) => openSliceContext(root, options),
      close: closeSliceContext,
      plan: (context, input) => {
        if (input.mode === "recover") fail("unexpected", "plan-mode", "$request.mode");
        return planTerminal(
          context,
          { action, demandId: input.demandId, reason: "reason" in input ? input.reason : null },
          facts,
        );
      },
      apply: (context, _input, plan) => {
        if (facts.verify === null) fail("unexpected", "verify-missing", "$plan");
        const verify = facts.verify;
        return afterMutationRefresh(context.root, context.signal, () =>
          withDemandPodMutation(context, plan.demandId, () =>
            applyTerminalLocked(context, plan, verify, "apply"),
          ),
        );
      },
      recover: (context, operationId) =>
        afterMutationRefresh(context.root, context.signal, () =>
          recoverTerminal(context, action, operationId),
        ),
      next: async (context, phase) =>
        phase.mode === "preview"
          ? previewNext(tool, `demand-${action}-apply`, phase.planned)
          : nextAfterMutation(context, phase.outcome.demandId),
      result: (envelope, input, phase, next) =>
        admit(assembleTerminalResult(action, envelope, input, phase, next, facts)),
      privateValues: (context) => [context.snapshot.ledgerRoot, context.ledgerRoot.absolutePath],
      // 完成可以一次调用（1.4 第 5 段 5b；用户 2026-11-16：归档之前不另作确认）：应用不带 planDigest 时就地
      // 推导计划、过完成的门，门不过什么都不写、以 preview 的形状交回阻塞项。取消是使用者的决定，照旧先预览。
      directApply: action === "complete",
    },
    value,
    commandShellExecutionOptions(options.durability, options.signal),
  );
}

/** 执行一次 `wakeflow_complete_demand`。 */
export async function executeDemandCompletionRequest(
  value: unknown,
  options: DemandServiceOptions = {},
): Promise<DemandCompletionResult> {
  return executeTerminal(
    "complete",
    WAKEFLOW_DEMAND_COMPLETION_PUBLIC_TOOL_NAME,
    parseDemandCompletionRequest,
    admitDemandCompletionResult,
    value,
    options,
  );
}

/** 执行一次 `wakeflow_cancel_demand`。 */
export async function executeDemandCancellationRequest(
  value: unknown,
  options: DemandServiceOptions = {},
): Promise<DemandCancellationResult> {
  return executeTerminal(
    "cancel",
    WAKEFLOW_DEMAND_CANCELLATION_PUBLIC_TOOL_NAME,
    parseDemandCancellationRequest,
    admitDemandCancellationResult,
    value,
    options,
  );
}

// ---- 续接与记录决定 ----------------------------------------------------------

interface ContinuePlan {
  readonly action: "continue";
  readonly demandId: WakeflowDurableId<"demand">;
  readonly archiveRef: PortableResourcePath;
  readonly archiveManifestDigest: Sha256Digest;
  readonly payloadTreeDigest: Sha256Digest;
  readonly expectedStreamRevision: number;
  readonly eventId: WakeflowDurableId<"demand-event">;
  readonly commitId: WakeflowDurableId<"demand-event-commit">;
  readonly continuation: Readonly<{
    readonly kind: "optimization" | "requirement-supplement" | "verified-bug";
    readonly summary: string;
  }>;
  readonly package: Readonly<PlannedPackage>;
  /** requirement-supplement 续接并入的 supplement 包（Q7）：pending → 由本 Demand 认领。别的谱系没有这一项。 */
  readonly supplement?: Readonly<PlannedPackage>;
  /** 归档清单里此前并入的 supplement 包：与源需求包一起 archived → claimed。没有时不写这一项。 */
  readonly attached?: readonly Readonly<PlannedPackage>[];
  readonly configDigest: Sha256Digest;
}

interface DecisionPlan {
  readonly action: "record-decision";
  readonly demandId: WakeflowDurableId<"demand">;
  readonly expectedStreamRevision: number;
  readonly eventId: WakeflowDurableId<"demand-event">;
  readonly commitId: WakeflowDurableId<"demand-event-commit">;
  readonly escalationEventId: WakeflowDurableId<"demand-event">;
  readonly decision: Readonly<{ readonly text: string; readonly chosenOption: string | null }>;
  readonly configDigest: Sha256Digest;
}

type ContinuationPlan = ContinuePlan | DecisionPlan;

interface ContinuationOutcome {
  readonly disposition: "continued" | "decision-recorded" | "current" | "recovered";
  readonly action: "continue" | "record-decision";
  readonly demandId: WakeflowDurableId<"demand">;
  readonly event: EventReceipt;
  readonly package: PackageReceipt | null;
  /** 这次续接并入的 supplement 包的回执；没有并入时不给。 */
  readonly supplement?: PackageReceipt;
}

/** 配置里的 pod（只取 continue 需要的 id 与 lifecycle）；已不存在即 null。 */
function configuredPod(context: DemandSliceContext, podId: WakeflowDurableId<"pod">) {
  const pod = Object.hasOwn(context.snapshot.indexes.podById, podId)
    ? context.snapshot.indexes.podById[podId]
    : undefined;
  return pod === undefined ? null : Object.freeze({ podId: pod.podId, lifecycle: pod.lifecycle });
}

async function planContinue(
  context: DemandSliceContext,
  input: Extract<DemandContinuationRequest, { readonly action: "continue" }>,
): Promise<PublicationTransactionPlan<ContinuationPlan>> {
  const demandId = input.demandId;
  const handle = await openDemandHandleOrSignpost(context, demandId);
  // 根在时续接本来就被挡住；它若停在被打断的事务上，点名出口。根不在时不问：续接可以接手“根已退役、
  // 终态日志还在”的状态，自己改写那份日志。
  if (handle !== null) {
    await failIfDemandInterrupted(context, demandId, {
      root: "loads",
      lifecycle: handle.loaded.aggregate.state.lifecycle,
    });
  }
  const archive = await findLatestDemandArchive(context.ledgerRoot, demandId, context.signal);
  const claim = archive === null ? null : await readClaim(context, archive.manifest.requirementId);
  const requested = input.continuation.requirementId ?? null;
  const supplement = requested === null ? null : await supplementCandidate(context, requested);
  const attached = await Promise.all(
    (archive?.manifest.supplements ?? []).map(async (member) =>
      Object.freeze({ member, claim: await readClaim(context, member.requirementId) }),
    ),
  );
  const blockers = deriveContinueBlockers({
    rootPresent: handle !== null,
    archiveOutcome: archive?.manifest.outcome ?? null,
    demandId,
    claim: claim?.state ?? null,
    supplement: {
      kind: input.continuation.kind,
      requirementId: requested,
      claim: supplement?.claim?.state ?? null,
      record: supplement?.record ?? null,
      sourceRequirementId: archive?.manifest.requirementId ?? null,
    },
    attachedSupplements: attached.map(({ member, claim: state }) => ({
      requirementId: member.requirementId,
      claim: state?.state ?? null,
    })),
    otherActiveDemandId:
      archive === null ? null : await activeDemandOnPod(context, archive.manifest.podId, demandId),
    archivedPodId: archive?.manifest.podId ?? null,
    pod: archive === null ? null : configuredPod(context, archive.manifest.podId),
    textBlockers: textPrivacyBlockers("summary", input.continuation.summary),
  });
  if (blockers.length > 0 || archive === null || claim === null) return blockedPlan(blockers);
  const ids = deriveLifecycleIds(
    demandId,
    "continue",
    archive.manifest.terminalEvent.streamRevision,
  );
  return readyPlan<ContinuationPlan>(
    Object.freeze({
      action: "continue",
      demandId,
      archiveRef: archive.archiveRef,
      archiveManifestDigest: manifestDigest(
        archive.manifest.manifestDigest,
        "$manifest.manifestDigest",
      ),
      payloadTreeDigest: manifestDigest(
        archive.manifest.payload.treeDigest,
        "$manifest.payload.treeDigest",
      ),
      expectedStreamRevision: archive.manifest.terminalEvent.streamRevision,
      eventId: ids.eventId,
      commitId: ids.commitId,
      continuation: Object.freeze({
        kind: input.continuation.kind,
        summary: input.continuation.summary,
      }),
      package: Object.freeze({
        requirementId: archive.manifest.requirementId,
        expectedClaimStateDigest: claim.digest,
        ...manifestLineage(archive.manifest),
      }),
      ...plannedSupplement(requested, supplement),
      ...plannedAttached(attached),
      configDigest: context.snapshot.configDigest,
    }),
  );
}

interface SupplementCandidate {
  readonly claim: RequirementClaimStateSource | null;
  readonly record: Readonly<{
    readonly recordRef: PortableResourcePath;
    readonly recordDigest: Sha256Digest;
    readonly programMatches: boolean;
    readonly demandType: RequirementClaimState["demandType"];
    readonly supplements: string | null;
  }> | null;
}

/** 续接要并入的 supplement 包：看板状态与 Ledger 记录里决定它能不能并入的事实。 */
async function supplementCandidate(
  context: DemandSliceContext,
  requirementId: WakeflowDurableId<"requirement">,
): Promise<SupplementCandidate> {
  const claim = await readClaim(context, requirementId);
  const loaded = claim === null ? null : await loadPackage(context, requirementId);
  return Object.freeze({
    claim,
    record:
      loaded === null
        ? null
        : Object.freeze({
            recordRef: loaded.recordRef,
            recordDigest: loaded.recordDigest,
            programMatches: loaded.record.programId === context.snapshot.model.program.programId,
            demandType: loaded.record.demandType,
            supplements: loaded.record.supplements ?? null,
          }),
  });
}

/** 计划的 `supplement`：请求里给了包才有这一项；走到这里时阻塞项已经保证它 pending 且记录与看板一致。 */
function plannedSupplement(
  requirementId: WakeflowDurableId<"requirement"> | null,
  candidate: SupplementCandidate | null,
) {
  if (requirementId === null || candidate?.claim == null || candidate.record === null) return {};
  return {
    supplement: Object.freeze({
      requirementId,
      expectedClaimStateDigest: candidate.claim.digest,
      recordRef: candidate.record.recordRef,
      recordDigest: candidate.record.recordDigest,
    }),
  };
}

/** 计划的 `attached`：归档清单里此前并入的 supplement 包；没有时不写这一项。 */
function plannedAttached(
  attached: readonly Readonly<{
    readonly member: NonNullable<DemandArchiveManifest["supplements"]>[number];
    readonly claim: RequirementClaimStateSource | null;
  }>[],
) {
  const planned = attached.flatMap(({ member, claim }) =>
    claim === null
      ? []
      : [
          Object.freeze({
            requirementId: member.requirementId,
            expectedClaimStateDigest: claim.digest,
            recordRef: manifestPath(member.recordRef, "$manifest.supplements.recordRef"),
            recordDigest: manifestDigest(member.recordDigest, "$manifest.supplements.recordDigest"),
          }),
        ],
  );
  return planned.length === 0 ? {} : { attached: Object.freeze(planned) };
}

async function planDecision(
  context: DemandSliceContext,
  input: Extract<DemandContinuationRequest, { readonly action: "record-decision" }>,
): Promise<PublicationTransactionPlan<ContinuationPlan>> {
  const demandId = input.demandId;
  const handle = await openDemandHandleOrSignpost(context, demandId);
  const state = handle?.loaded.aggregate.state;
  if (state === undefined) {
    await failIfDemandInterrupted(context, demandId, { root: "absent" });
  } else if (state.lifecycle !== "active") {
    await failIfDemandInterrupted(context, demandId, { root: "loads", lifecycle: state.lifecycle });
  }
  const blockers = deriveDecisionBlockers({
    rootPresent: handle !== null,
    lifecycle: state?.lifecycle ?? null,
    awaitingDecision: state?.awaitingDecision !== undefined,
    textBlockers: textPrivacyBlockers("decision", input.decision.text),
  });
  if (blockers.length > 0 || handle === null || state?.awaitingDecision === undefined)
    return blockedPlan(blockers);
  const ids = deriveLifecycleIds(
    demandId,
    "record-decision",
    handle.loaded.aggregate.streamRevision,
  );
  return readyPlan<ContinuationPlan>(
    Object.freeze({
      action: "record-decision",
      demandId,
      expectedStreamRevision: handle.loaded.aggregate.streamRevision,
      eventId: ids.eventId,
      commitId: ids.commitId,
      escalationEventId: state.awaitingDecision.escalationEventId,
      decision: Object.freeze({
        text: input.decision.text,
        chosenOption: input.decision.chosenOption,
      }),
      configDigest: context.snapshot.configDigest,
    }),
  );
}

async function restoredPayload(
  context: DemandSliceContext,
  plan: ContinuePlan,
): Promise<readonly PayloadFile[]> {
  const payload = await readArchivePayload(context.ledgerRoot, plan.archiveRef, context.signal);
  const digest = computePayloadTreeDigest(
    payload.map((file) => ({
      resourcePath: file.resourcePath,
      byteCount: file.bytes.byteLength,
      digest: file.digest,
    })),
  );
  if (digest !== plan.payloadTreeDigest)
    fail("precondition-failed", "archive-payload-drift", "$archive");
  return payload;
}

/**
 * 步骤 3（续接）：需求包回到由本 Demand 认领；已 claimed 即 current。源需求包与此前并入的 supplement 包是
 * archived → claimed（`reclaim`），这次并入的 supplement 包是 pending → claimed（`claim`）。
 */
async function claimPackageForDemand(
  context: DemandSliceContext,
  plan: ContinuePlan,
  member: Readonly<PlannedPackage>,
  transition: "reclaim" | "claim",
): Promise<PackageReceipt> {
  const source = await readClaim(context, member.requirementId);
  if (source === null) fail("recovery-required", "claim-state-vanished", "$board");
  const lineage = { recordRef: member.recordRef, recordDigest: member.recordDigest };
  if (source.state.status === "claimed" && source.state.claim?.demandId === plan.demandId) {
    await settleReusedClaimState(context, source);
    return packageReceipt(source, lineage);
  }
  const next =
    transition === "reclaim"
      ? reclaimRequirementPackage(source.state, plan.demandId, now(context))
      : claimRequirementPackage(source.state, plan.demandId, now(context));
  await replaceRequirementClaimStateFile(context.root, source, next, context.signal);
  const reread = await readClaim(context, member.requirementId);
  if (reread === null) fail("recovery-required", "claim-state-vanished", "$board");
  return packageReceipt(reread, lineage);
}

async function applyContinue(
  context: DemandSliceContext,
  plan: ContinuePlan,
): Promise<ContinuationOutcome> {
  return withDemandPodMutation(context, plan.demandId, async (podId) => {
    await assertNoActiveDemand(context.root, context.signal, plan.demandId, podId);
    return applyContinueLocked(context, plan, "apply");
  });
}

/**
 * 续接的计划同样是锁外算的（见 `assertTerminalPlanCurrent`）：过期的续接会把更早的归档放回到一个之后又
 * 完成或取消过的 Demand 上。写日志之前核对：日志里已经是这份计划就照做；否则根必须不在，最近的归档就是
 * 计划要放回的那一份。
 */
async function assertContinuePlanCurrent(
  context: DemandSliceContext,
  plan: ContinuePlan,
): Promise<void> {
  if (await journalHoldsPlan(context, plan.demandId, planDigest(plan))) return;
  if (await demandRootExists(context.root, plan.demandId)) failPlanStale();
  const latest = await findLatestDemandArchive(context.ledgerRoot, plan.demandId, context.signal);
  if (
    latest === null ||
    latest.archiveRef !== plan.archiveRef ||
    latest.manifest.manifestDigest !== plan.archiveManifestDigest
  ) {
    failPlanStale();
  }
}

async function applyContinueLocked(
  context: DemandSliceContext,
  plan: ContinuePlan,
  disposition: "apply" | "recover",
): Promise<ContinuationOutcome> {
  const demandId = parseDemandId(plan.demandId);
  if (disposition === "apply") await assertContinuePlanCurrent(context, plan);
  await writeJournal(context, {
    kind: JOURNAL_KIND,
    schemaVersion: 1,
    plan,
    planDigest: planDigest(plan),
    verify: null,
  });
  await releaseDemandHandle(context);
  await restoreDemandRoot(
    context.root,
    plan.demandId,
    await restoredPayload(context, plan),
    context.signal,
  );
  const handle = await openDemandHandle(context, demandId, { reload: true });
  if (handle === null) fail("recovery-required", "demand-root-restore", "$demandRoot");
  let event: EventReceipt;
  let committed = false;
  if (handle.loaded.aggregate.state.lifecycle === "completed") {
    const appended = await appendLifecycleEvent(
      context,
      handle,
      Object.freeze({
        commandType: "lifecycle.continue-demand",
        commandVersion: 1,
        demandId,
        eventId: plan.eventId,
        recordedAt: now(context),
        continuation: Object.freeze({
          kind: plan.continuation.kind,
          summary: plan.continuation.summary,
          archiveRef: plan.archiveRef,
          archiveManifestDigest: plan.archiveManifestDigest,
          previousStreamRevision: plan.expectedStreamRevision,
          ...(plan.supplement === undefined
            ? {}
            : {
                supplement: Object.freeze({
                  requirementId: plan.supplement.requirementId,
                  recordRef: plan.supplement.recordRef,
                  recordDigest: plan.supplement.recordDigest,
                }),
              }),
        }),
      }),
      commitIdOf(plan.commitId),
      plan.expectedStreamRevision,
    );
    event = appended.receipt;
    committed = appended.committed;
  } else {
    event = await findEventReceipt(context, handle, commitIdOf(plan.commitId));
  }
  const packageState = await claimPackageForDemand(context, plan, plan.package, "reclaim");
  for (const member of plan.attached ?? []) {
    await claimPackageForDemand(context, plan, member, "reclaim");
  }
  const supplementState =
    plan.supplement === undefined
      ? null
      : await claimPackageForDemand(context, plan, plan.supplement, "claim");
  await deleteJournal(context, plan.demandId);
  await refreshBoardIndexQuietly(context);
  return Object.freeze({
    disposition: disposition === "recover" ? "recovered" : committed ? "continued" : "current",
    action: "continue",
    demandId,
    event,
    package: packageState,
    ...(supplementState === null ? {} : { supplement: supplementState }),
  });
}

async function applyDecision(
  context: DemandSliceContext,
  plan: DecisionPlan,
): Promise<ContinuationOutcome> {
  const demandId = plan.demandId;
  const handle = await openDemandHandle(context, demandId, { reload: true });
  if (handle === null) fail("precondition-failed", "demand-root-absent", "$demandRoot");
  const appended = await appendLifecycleEvent(
    context,
    handle,
    Object.freeze({
      commandType: "lifecycle.record-decision",
      commandVersion: 1,
      demandId,
      eventId: plan.eventId,
      recordedAt: now(context),
      decision: Object.freeze({
        escalationEventId: plan.escalationEventId,
        text: plan.decision.text,
        chosenOption: plan.decision.chosenOption,
      }),
    }),
    plan.commitId,
    plan.expectedStreamRevision,
  );
  return Object.freeze({
    disposition: appended.committed ? "decision-recorded" : "current",
    action: "record-decision",
    demandId,
    event: appended.receipt,
    package: null,
  });
}

async function recoverContinuation(
  context: DemandSliceContext,
  demandId: WakeflowDurableId<"demand">,
): Promise<ContinuationOutcome> {
  const observed = await readJournal(context, demandId);
  if (observed === null || observed.plan.action !== "continue") {
    fail("not-found", "journal-absent", "$request.operationId");
  }
  // 重放哪一份以锁内读到的为准，理由见 `replayTerminalJournal`：拿锁外的旧副本重放，会把更早的归档
  // 盖回到一个之后又完成过的 Demand 上。
  return withDemandPodMutation(context, demandId, async (podId) => {
    const journal = await readJournal(context, demandId);
    if (journal === null || journal.plan.action !== "continue") {
      fail("not-found", "journal-absent", "$request.operationId");
    }
    await assertNoActiveDemand(context.root, context.signal, demandId, podId);
    return applyContinueLocked(context, journal.plan, "recover");
  });
}

function assembleContinuationResult(
  envelope: Readonly<PublicationTransactionEnvelope>,
  input: DemandContinuationRequest,
  phase: PublicationTransactionPhase<ContinuationPlan, ContinuationOutcome>,
  next: NextProjection,
): DemandContinuationResult {
  const base = {
    schemaVersion: WAKEFLOW_DEMAND_PUBLIC_SCHEMA_VERSION,
    tool: WAKEFLOW_DEMAND_CONTINUATION_PUBLIC_TOOL_NAME,
    next,
  };
  if (phase.mode === "preview") {
    if (input.mode === "recover") fail("unexpected", "preview-mode", "$request.mode");
    return admitDemandContinuationResult({
      ...base,
      kind: "WakeflowDemandContinuationPreview",
      mode: "preview",
      action: input.action,
      status: phase.planned.status,
      blockers: phase.planned.blockers,
      planDigest: phase.planned.digest,
      demandId: input.demandId,
    });
  }
  return admitDemandContinuationResult({
    ...base,
    kind: "WakeflowDemandContinuationMutation",
    mode: envelope.mode,
    action: phase.outcome.action,
    disposition: phase.outcome.disposition,
    demandId: phase.outcome.demandId,
    event: phase.outcome.event,
    package: phase.outcome.package,
    ...(phase.outcome.supplement === undefined ? {} : { supplement: phase.outcome.supplement }),
  });
}

/** 执行一次 `wakeflow_continue_demand`。 */
export async function executeDemandContinuationRequest(
  value: unknown,
  options: DemandServiceOptions = {},
): Promise<DemandContinuationResult> {
  return runPublicationTransaction<
    DemandContinuationRequest,
    DemandSliceContext,
    ContinuationPlan,
    ContinuationOutcome,
    DemandContinuationResult,
    WakeflowDurableId<"demand">
  >(
    {
      mutationScope: "shared",
      tool: WAKEFLOW_DEMAND_CONTINUATION_PUBLIC_TOOL_NAME,
      parseRequest: (raw) => {
        const request = parseDemandContinuationRequest(raw);
        return { envelope: publicationEnvelope(request), input: request };
      },
      open: (root) => openSliceContext(root, options),
      close: closeSliceContext,
      plan: (context, input) => {
        if (input.mode === "recover") fail("unexpected", "plan-mode", "$request.mode");
        return input.action === "continue"
          ? planContinue(context, input)
          : planDecision(context, input);
      },
      apply: (context, _input, plan) =>
        afterMutationRefresh(context.root, context.signal, () =>
          plan.action === "continue" ? applyContinue(context, plan) : applyDecision(context, plan),
        ),
      recover: (context, operationId) =>
        afterMutationRefresh(context.root, context.signal, () =>
          recoverContinuation(context, operationId),
        ),
      next: async (context, phase) =>
        phase.mode === "preview"
          ? previewNext(
              WAKEFLOW_DEMAND_CONTINUATION_PUBLIC_TOOL_NAME,
              "demand-continuation-apply",
              phase.planned,
            )
          : nextAfterMutation(context, phase.outcome.demandId),
      result: (envelope, input, phase, next) =>
        assembleContinuationResult(envelope, input, phase, next),
      privateValues: (context) => [context.snapshot.ledgerRoot, context.ledgerRoot.absolutePath],
    },
    value,
    commandShellExecutionOptions(options.durability, options.signal),
  );
}
