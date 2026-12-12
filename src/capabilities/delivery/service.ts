import path from "node:path";
import type {
  DemandAppendScope,
  DemandAppendToolSpec,
} from "../../application/command/demand-append-tool.js";
import type { WakeflowPresentationLanguage } from "../../configuration/wakeflow-config.js";
import type { WakeflowDurableId } from "../../contracts/identity/wakeflow-durable-id.js";
import {
  wakeflowOutcomeRecording,
  wakeflowPrepareReplacesCurrentEnvelope,
  wakeflowTargetPhaseAdmission,
} from "../../contracts/vocabulary/wakeflow-target-phases.js";
import { computeSha256Digest, type Sha256Digest } from "../../foundation/crypto/sha256.js";
import { CanonicalJsonError, encodeCanonicalJson } from "../../foundation/data/canonical-json.js";
import { ModuleError } from "../../foundation/error/module-error.js";
import { signalOptions } from "../../foundation/node/abort-signal.js";
import {
  parseUtcInstant,
  type UtcInstant,
  UtcInstantError,
} from "../../foundation/time/utc-instant.js";
import { readUtcWallClock } from "../../foundation/time/wall-clock.js";
import {
  computeDeliveryPromptDigest,
  createDeliveryEnvelope,
  type DeliveryEnvelope,
  deliveryTaskPackageRef,
} from "../../governance/delivery/delivery-envelope.js";
import type { DeliveryTestContractSection } from "../../governance/delivery/delivery-prompt-capacity.js";
import {
  createDeliveryOutcome,
  DELIVERY_LANDING_SILENCE_MILLISECONDS,
  type DeliveryOutcome,
} from "../../governance/delivery/delivery-outcome.js";
import {
  deliveryPermitPromptRef,
  materializeDeliveryPermitPrompt,
} from "../../governance/demand/delivery-permit-prompt-file.js";
import {
  createDeliveryRearm,
  type DeliveryRearm,
} from "../../governance/delivery/delivery-rearm.js";
import { createTargetDeliveryProductDefectRemediationContext } from "../../governance/review/target-delivery-product-defect-remediation-context.js";
import { createTargetDeliveryReworkContext } from "../../governance/review/target-delivery-rework-context.js";
import {
  type DemandAppendBinding,
  type DemandAppendEvent,
  type DemandAppendHold,
  preparedEnvelopeOf,
} from "../../governance/demand/demand-append.js";
import { demandTestCarriedSources } from "../../governance/demand/demand-test-step-views.js";
import type { DemandEventSourcingAggregate } from "../../governance/demand/event-sourcing/demand-event-sourcing-aggregate.js";
import type { DemandEventSourcingCommand } from "../../governance/demand/event-sourcing/demand-event-sourcing-decider.js";
import type { DemandEventStreamCommit } from "../../governance/demand/event-sourcing/demand-event-stream-commit.js";
import {
  type DeliveryBearingTarget,
  type DemandCurrentDeliveryBase,
  type DemandDeliveryOutcomeSummary,
  type DemandSupplementPackage,
  type DemandTargetTaskState,
  deliveryBearingTargetOf,
} from "../../governance/demand/model/demand-aggregate-state-model.js";
import { deliveryIssuedToAnotherBinding } from "../../governance/demand/model/demand-aggregate-state-delivery.js";
import { demandFinalRootRef } from "../../kernel/layout.js";
import { LedgerAuthorityStore } from "../../governance/ledger/ledger-authority-store.js";
import { LedgerAuthorityStoreError } from "../../governance/ledger/ledger-authority-store-contract.js";
import { windowSwitchedByRecords } from "../../application/observation/window-switched-records.js";
import { observeHostAssetState } from "../../application/observation/workspace-observation.js";
import type { TargetResult } from "../../governance/result/target-result.js";
import { testAttemptWorkSet } from "../../governance/result/test-step-view.js";
import {
  deriveTargetResultCallbackStatus,
  createTargetResultCallbackReissue,
  type TargetResultCallbackReissue,
} from "../../governance/result/target-result-callback.js";
import { parseControllerImplementationReviewDecision } from "../../governance/review/controller-implementation-review-decision.js";
import {
  computeTaskPackageDigest,
  type TaskPackage,
  type TestTaskPackage,
} from "../../governance/tasking/task-package.js";
import {
  createInitialTestExecutionAttempt,
  createRerunTestExecutionAttempt,
  type TestExecutionAttempt,
} from "../../governance/testing/test-execution-attempt.js";
import type { CommandExecution } from "../../kernel/command-shell.js";
import { fail, isWakeflowError, failWithBlockers as rejectWith } from "../../kernel/error.js";
import {
  type HelperObservationFileReference,
  readHelperObservationFile,
} from "../../kernel/helper-observation-file.js";
import { parsePublicRequestJson } from "../../kernel/public-request.js";
import { readHostHookObservationRecord } from "../../kernel/hook-observations.js";
import { deriveDurableId } from "../../kernel/ids.js";
import { listPodWorktreeReceipts } from "../../governance/pod/pod-worktree-receipts.js";
import { scanPrivacy } from "../../kernel/privacy-scan.js";
import { countPromptCharacters } from "../../kernel/prompt-digest.js";
import {
  createWorkClaim,
  deriveWorkClaimId,
  inspectWorkClaim,
  MAXIMUM_WORK_CLAIM_GENERATION,
  releaseWorkClaim,
  releaseWorkClaimIfHeld,
  takeWorkClaim,
  type WorkClaim,
} from "../../governance/delivery/work-claims.js";
import {
  readWakeflowSessionRecords,
  readWakeflowWindowBinding,
  readWakeflowWindowBindings,
  resolveWakeflowWindowRoute,
  type WakeflowWindowRoute,
} from "../../workspace/host/wakeflow-window-route.js";
import {
  type PrepareDeliveryRequest,
  RECORD_DELIVERY_OUTCOME_CONTRACT,
  type RearmDeliveryRequest,
  type RecordDeliveryOutcomeRequest,
  WAKEFLOW_DELIVERY_PUBLIC_SCHEMA_VERSION,
} from "./contract.js";
import {
  deriveClaimBlocker,
  deriveDeliveryDisposition,
  derivePrepareBlockers,
  deriveRearmBlockers,
  type HookLandingRecord,
  landingSilenceExceeded,
} from "./decide.js";
import {
  type DeliveryPromptResolvedAuthorityMember,
  type DeliveryPromptSupplementRecord,
  deliveryPromptRequirementMembers,
  deliveryPromptRequirementPackage,
  renderDeliveryPortablePrompt,
} from "./prompt.js";

/**
 * Wakeflow Capabilities / Delivery：三个追加型执行器（能力卡 6，ADR-0009，ADR-0012 D1 D2）。
 *
 * prepare：目标 phase 与绑定核对 → 取得窗口工作声明 → 渲染 prompt 骨架 → 追加信封事件 →
 * 返回一次性许可；窗口上同目标的孤儿声明只在追加提交之后回收，流修订 CAS 就是围栏（open-items
 * W13）。outcome：按目标会话的 hook 记录与 Agent 声明派生处置，rejected 释放声明。
 * rearm：同信封新声明新代际。宿主效果始终由 Agent 执行；原始句柄只以摘要出现。幂等追加的协议与结果框架在
 * 追加外壳里（`demand-append`，主题 C 批 A）；这里是三个工具的规格。
 */

/** 本切片每一步拿到的这次调用；宿主看法按工作区配置解析过一次（ADR-0025 D1）。 */
type SliceContext = DemandAppendScope;

/** 投递切片的路由拒绝都指向点名目标的字段（公共字节自 1.3 起如此）。 */
const ROUTE_ERROR_PATH = "$request.targetTaskId";

interface PermitOutcome {
  readonly envelope: Readonly<DeliveryEnvelope>;
  readonly route: Readonly<WakeflowWindowRoute>;
  readonly generation: number;
  /** 围栏：声明与签发事件所在的流修订。 */
  readonly fence: Readonly<{
    readonly claimId: WakeflowDurableId<"work-claim">;
    readonly claimDigest: Sha256Digest;
    readonly streamRevision: number;
  }>;
  readonly issuedAt: UtcInstant;
}

/** 回调重发的许可：不取声明、没有围栏；prompt 与摘要沿用结果事件里的回调记录。 */
interface CallbackPermitOutcome {
  readonly kind: "callback";
  readonly demandId: WakeflowDurableId<"demand">;
  readonly targetTaskId: WakeflowDurableId<"target-task">;
  readonly workType: "implementation" | "test";
  readonly phase: string;
  readonly callbackId: WakeflowDurableId<"target-delivery">;
  readonly resultDigest: Sha256Digest;
  readonly prompt: string;
  readonly promptDigest: Sha256Digest;
  readonly route: Readonly<WakeflowWindowRoute>;
  readonly generation: number;
  readonly issuedAt: UtcInstant;
}

type RearmOutcome = PermitOutcome | CallbackPermitOutcome;

function isCallbackPermit(outcome: RearmOutcome): outcome is CallbackPermitOutcome {
  return "kind" in outcome && outcome.kind === "callback";
}

/**
 * 许可一经签发（含重放与重臂），prompt 就以文件落在 Demand 根下，助手按 `promptRef` 读取并核对摘要（K6）。
 * 这里与 `replayPermit` 是"发出许可"的唯一边界：签发前置（本宿主资产核对，`assertHostAssetsCurrent`）
 * 在每条签发路径取得路由之后、追加或取声明之前统一执行，而不是在边界之后补查（W16）。
 */
async function materializedPermit<Permit extends RearmOutcome>(
  context: SliceContext,
  permit: Permit,
  aggregate: Readonly<DemandEventSourcingAggregate>,
): Promise<Readonly<{ aggregate: Readonly<DemandEventSourcingAggregate>; outcome: Permit }>> {
  if (isCallbackPermit(permit)) {
    await materializeDeliveryPermitPrompt(
      context.authority.demandRoot,
      "callback",
      permit.callbackId,
      permit.prompt,
      signalOptions(context.execution.signal),
    );
  } else {
    await materializeDeliveryPermitPrompt(
      context.authority.demandRoot,
      "delivery",
      permit.envelope.deliveryId,
      permit.envelope.portablePrompt,
      signalOptions(context.execution.signal),
    );
  }
  return { aggregate, outcome: permit };
}

interface OutcomeOutcome {
  readonly outcome: Readonly<DeliveryOutcome>;
  readonly targetTaskId: WakeflowDurableId<"target-task">;
  readonly workType: "implementation" | "test";
  /** 处置引用了落地记录时，许可与记录各自的字符数（ADR-0027 未决 1）；没有引用记录为 null。 */
  readonly landing: Readonly<LandingCharacters> | null;
}

/** 许可的 prompt 与落地记录覆盖的文本各有多少字符（去首尾空白后）；读不出的一边为 null。 */
interface LandingCharacters {
  readonly permitCharacters: number | null;
  readonly recordCharacters: number | null;
}

/** 会话记录里投递判定要用的那几项：落地字段、事件与记录覆盖的字符数。 */
type SessionLandingRecord = Readonly<
  HookLandingRecord & {
    readonly event: string;
    readonly promptCharacters: number | null;
  }
>;

/** 结局请求里由 Controller 报告、结局记录带着的成员（W，层次计划 §10.2）。 */
const OUTCOME_MEMBERS: ReadonlySet<string> = new Set(["attempt", "readback", "observedAt"]);

/** 存下来的或 Wakeflow 合成的记录（§10.3）：原因固定为 `record`，路径是指向那份状态的请求字段。 */
function failRecord(error: unknown, path: string): never {
  if (error instanceof ModuleError) fail("precondition-failed", "record", path, { cause: error });
  throw error;
}

/** Controller 在这次调用里报告的结局：它的成员是请求的 `invalid-request`，规则是 `causeReason`。 */
function failOutcome(error: unknown): never {
  if (error instanceof ModuleError && error.path.startsWith("$/")) {
    const member = error.path.slice(2).split("/")[0] ?? "";
    if (OUTCOME_MEMBERS.has(member)) {
      fail("invalid-request", "delivery-outcome", `$request${error.path.slice(1)}`, {
        cause: error,
      });
    }
  }
  failRecord(error, "$request.deliveryId");
}

function nowFrom(options: Readonly<CommandExecution>): UtcInstant {
  return readUtcWallClock(options.clock);
}

function parseInstant(value: string, path: string): UtcInstant {
  try {
    return parseUtcInstant(value, path);
  } catch (error: unknown) {
    if (error instanceof UtcInstantError) fail("invalid-request", "time", path, { cause: error });
    throw error;
  }
}

// ---- 路由 ---------------------------------------------------------------------

function targetOf(context: SliceContext, targetTaskId: string): Readonly<DemandTargetTaskState> {
  const target = context.authority.loaded.aggregate.state.targetTasks.find(
    (entry) => entry.targetTaskId === targetTaskId,
  );
  if (target === undefined) fail("not-found", "target-unknown", "$request.targetTaskId");
  return target;
}

function deliveryTargetOf(
  context: SliceContext,
  deliveryId: string,
): Readonly<DeliveryBearingTarget> {
  return (
    deliveryBearingTargetOf(context.authority.loaded.aggregate.state, deliveryId) ??
    fail("not-found", "delivery-unknown", "$request.deliveryId")
  );
}

/**
 * prompt 里从窗口根到工作区根的相对路径：worktree 检出按回执路径，其余窗口按配置位置在工作区根上
 * 解析出窗口根。配置位置可以是工作区的兄弟目录（`../ProductA`），只数段数会把它算成 `../..`，
 * 任务包与需求包路径就都解析到工作区之外（gate-log §13.134）。
 */
function workspaceRootFromWindow(
  context: SliceContext,
  route: Readonly<WakeflowWindowRoute>,
): string {
  const workspaceRoot = context.workspaceRoot.absolutePath;
  const windowRoot =
    route.worktreePath ?? path.resolve(workspaceRoot, route.intent.root.configuredPlacement);
  const relative = path.relative(windowRoot, workspaceRoot);
  return relative === "" ? "." : relative;
}

/**
 * 窗口的路由：worktree pod 的产品窗口要求 worktree 回执存在且与当前绑定同代（能力卡 6，ADR-0010）；接收
 * 窗口自己的会话 id（X29）随路由给出，许可的 hostAction 带着它，Agent 发送时不必再去翻登记结果。
 */
async function loadRoute(
  context: SliceContext,
  windowId: WakeflowDurableId<"window">,
): Promise<Readonly<WakeflowWindowRoute>> {
  return resolveWakeflowWindowRoute(
    context.workspaceRoot,
    context.host,
    context.authority.config.model,
    windowId,
    { errorPath: ROUTE_ERROR_PATH, worktree: "required", signal: context.execution.signal },
  );
}

/** Test 窗口以附加目录方式读 pod 的 worktree：每仓库一条相对本窗口根的路径（ADR-0010 D4）。 */
async function attachedWorktreesFor(
  context: SliceContext,
  taskPackage: Readonly<TaskPackage>,
  route: Readonly<WakeflowWindowRoute>,
): Promise<
  readonly Readonly<{ readonly repositoryId: string; readonly pathFromWindow: string }>[]
> {
  if (taskPackage.workType !== "test" || route.intent.podPlacement !== "worktree")
    return Object.freeze([]);
  const receipts = await listPodWorktreeReceipts(
    context.workspaceRoot,
    context.host.hostId,
    route.intent.podId,
    signalOptions(context.execution.signal),
  );
  const windowRoot = path.resolve(
    context.workspaceRoot.absolutePath,
    route.intent.root.configuredPlacement,
  );
  return Object.freeze(
    receipts.map((receipt) =>
      Object.freeze({
        repositoryId: receipt.repositoryId,
        pathFromWindow: path.relative(windowRoot, receipt.path),
      }),
    ),
  );
}

// ---- 事件流 -------------------------------------------------------------------

async function loadEnvelope(
  context: SliceContext,
  deliveryId: WakeflowDurableId<"target-delivery">,
): Promise<Readonly<DeliveryEnvelope>> {
  return (
    (await preparedEnvelopeOf(context.events, deliveryId)) ??
    fail("not-found", "envelope-unknown", "$request.deliveryId")
  );
}

async function loadTaskPackage(
  context: SliceContext,
  target: Readonly<DemandTargetTaskState>,
): Promise<Readonly<TaskPackage>> {
  const located = await context.events.plannedTask(target.taskPackageId);
  if (located === null)
    fail("precondition-failed", "task-package-missing", "$request.targetTaskId");
  return located.event.data.taskPackage;
}

// ---- 声明 ---------------------------------------------------------------------

/**
 * 取声明的两种形态：窗口上没有孤儿时声明已经在盘上，`created` 记录它是否由本次新建（追加失败时
 * 精确回滚）；窗口上有同目标的孤儿声明时本声明只在内存里算出（围栏摘要由声明内容决定，不依赖落盘），
 * `deferredOrphan` 留给 `settleClaim` 在追加提交之后回收。
 */
interface TakenClaim {
  readonly claim: Readonly<WorkClaim>;
  readonly created: boolean;
  readonly deferredOrphan: Readonly<WorkClaim> | null;
}

async function takeClaim(
  context: SliceContext,
  route: Readonly<WakeflowWindowRoute>,
  holder: Readonly<{
    readonly demandId: WakeflowDurableId<"demand">;
    readonly targetTaskId: WakeflowDurableId<"target-task">;
    readonly deliveryId: WakeflowDurableId<"target-delivery">;
    readonly generation: number;
  }>,
  claimId: WakeflowDurableId<"work-claim">,
  now: UtcInstant,
): Promise<Readonly<TakenClaim>> {
  const signal = signalOptions(context.execution.signal);
  const windowId = route.binding.windowId;
  const existing = (await inspectWorkClaim(context.workspaceRoot, windowId, signal)).claim;
  const knownDeliveryIds = context.authority.loaded.aggregate.state.targetTasks.flatMap((entry) =>
    entry.phase === "planned" || entry.phase === "superseded"
      ? []
      : [entry.currentDelivery.deliveryId],
  );
  let orphan: Readonly<WorkClaim> | null = null;
  if (existing !== null && existing.claimId !== claimId) {
    const decision = deriveClaimBlocker(
      existing.holder,
      holder.demandId,
      holder.targetTaskId,
      knownDeliveryIds,
      committedReleaseCovers(context, existing),
    );
    if (decision.blocker !== null) rejectWith([decision.blocker], "$request.targetTaskId");
    // 孤儿判定来自上下文加载时的聚合快照，不受流修订 CAS 保护：持有者可能是一次已取声明、尚未追加
    // 的并发 prepare。这里不释放它；等本次追加以 CAS 提交、证明没有并发 prepare 赢在前面，再由
    // `settleClaim` 精确回收（open-items W13）。
    if (decision.reclaim) orphan = existing;
  }
  const claim = createWorkClaim({
    claimId,
    hostId: context.host.hostId,
    windowId,
    bindingId: route.binding.bindingId,
    holder,
    claimedAt: now,
  });
  if (orphan !== null) {
    await assertBindingUnchanged(context, route);
    return Object.freeze({ claim, created: false, deferredOrphan: orphan });
  }
  const taken = await takeWorkClaim(context.workspaceRoot, claim, signal);
  const created = taken.disposition === "created";
  try {
    await assertBindingUnchanged(context, route);
  } catch (error: unknown) {
    if (created) await releaseQuietly(context, taken.claim);
    throw error;
  }
  return Object.freeze({ claim: taken.claim, created, deferredOrphan: null });
}

/** 声明的围栏是某个当前投递的围栏，而那次投递已提交的结局准许释放它（释放本身没做完）。 */
function committedReleaseCovers(context: SliceContext, claim: Readonly<WorkClaim>): boolean {
  return context.authority.loaded.aggregate.state.targetTasks.some((entry) => {
    if (entry.phase === "planned" || entry.phase === "superseded") return false;
    const delivery: Readonly<
      DemandCurrentDeliveryBase & { readonly outcome?: Readonly<DemandDeliveryOutcomeSummary> }
    > = entry.currentDelivery;
    return (
      delivery.outcome?.claimHandling === "release-authorized" &&
      delivery.fence.claimId === claim.claimId &&
      delivery.fence.claimDigest === claim.claimDigest
    );
  });
}

/** 声明与绑定存储各自加锁：取得声明后复核绑定摘要，窗口在检查与声明之间被重绑时拒绝。 */
async function assertBindingUnchanged(
  context: SliceContext,
  route: Readonly<WakeflowWindowRoute>,
): Promise<void> {
  const current = await readWakeflowWindowBinding(
    context.workspaceRoot,
    context.host,
    context.authority.config.model,
    route.binding.windowId,
    { errorPath: ROUTE_ERROR_PATH, signal: context.execution.signal },
  );
  if (current.bindingDigest !== route.bindingDigest) {
    fail("precondition-failed", "binding-changed", "$request.targetTaskId");
  }
}

/**
 * 追加提交之后落实声明。延后回收的孤儿此刻才精确释放：流修订 CAS 已经证明它的持有者不可能再提交
 * 带着那份围栏的事件；持有者已自行回滚（claim-absent）不是错误。随后以独占创建写入本声明。
 * 没有延后孤儿时声明早已在盘上，这里什么都不做。
 */
async function settleClaim(context: SliceContext, taken: Readonly<TakenClaim>): Promise<void> {
  if (taken.deferredOrphan === null) return;
  const signal = signalOptions(context.execution.signal);
  try {
    await releaseWorkClaim(context.workspaceRoot, taken.deferredOrphan, signal);
  } catch (error: unknown) {
    if (!(isWakeflowError(error) && error.reason === "claim-absent")) throw error;
  }
  await takeWorkClaim(context.workspaceRoot, taken.claim, signal);
}

async function releaseQuietly(context: SliceContext, claim: Readonly<WorkClaim>): Promise<void> {
  try {
    await releaseWorkClaim(context.workspaceRoot, claim, signalOptions(context.execution.signal));
  } catch {
    // 追加失败后的回滚是尽力而为；残留声明由 endpoint 的 release-claim 恢复门处理。
  }
}

// ---- prepare ------------------------------------------------------------------

interface PrepareInput {
  readonly targetTaskId: string;
  readonly authored: PrepareDeliveryRequest["authored"];
  readonly language: WakeflowPresentationLanguage;
}

type ReworkSource = Readonly<{
  readonly decision: ReturnType<typeof parseControllerImplementationReviewDecision>;
  readonly previousResult: Readonly<TargetResult>;
}>;

async function loadReworkSource(
  context: SliceContext,
  target: Readonly<DemandTargetTaskState>,
): Promise<ReworkSource> {
  if (target.phase !== "rework-requested")
    fail("precondition-failed", "rework-phase", "$request.targetTaskId");
  return loadReworkSourceById(
    context,
    target.currentDelivery.reviewDecision.targetReviewDecisionId,
    target.currentDelivery.targetResult.targetResultId,
  );
}

async function loadReworkSourceById(
  context: SliceContext,
  targetReviewDecisionId: string,
  targetResultId: string,
): Promise<ReworkSource> {
  const history = await context.events.history();
  const decisionSource = history.targetReviewDecisions.find(
    (entry) => entry.decision.targetReviewDecisionId === targetReviewDecisionId,
  );
  const resultSource = history.targetResults.find(
    (entry) => entry.result.targetResultId === targetResultId,
  );
  if (decisionSource === undefined || resultSource === undefined) {
    fail("precondition-failed", "rework-history", "$request.targetTaskId");
  }
  try {
    return Object.freeze({
      decision: parseControllerImplementationReviewDecision(decisionSource.decision),
      previousResult: resultSource.result,
    });
  } catch (error: unknown) {
    if (error instanceof ModuleError) {
      fail("precondition-failed", "rework-decision", "$request.targetTaskId", { cause: error });
    }
    throw error;
  }
}

async function loadRemediationSource(
  context: SliceContext,
  target: Readonly<DemandTargetTaskState>,
) {
  if (target.phase !== "product-defect-rework-requested") {
    fail("precondition-failed", "remediation-phase", "$request.targetTaskId");
  }
  return loadRemediationSourceById(
    context,
    target.productDefectRemediation.productDefectRemediationId,
    target.currentDelivery.targetResult.targetResultId,
  );
}

async function loadRemediationSourceById(
  context: SliceContext,
  productDefectRemediationId: string,
  targetResultId: string,
) {
  const history = await context.events.history();
  const authorizationSource = history.productDefectRemediationAuthorizations.find(
    (entry) => entry.authorization.productDefectRemediationId === productDefectRemediationId,
  );
  const resultSource = history.targetResults.find(
    (entry) => entry.result.targetResultId === targetResultId,
  );
  if (authorizationSource === undefined || resultSource === undefined) {
    fail("precondition-failed", "remediation-history", "$request.targetTaskId");
  }
  return Object.freeze({
    authorization: authorizationSource.authorization,
    previousResult: resultSource.result,
  });
}

/** 重跑范围来自 `request-another-attempt{stepIds}` 决定记录（§13.87 D6）。 */
async function loadRerunStepIds(
  context: SliceContext,
  targetReviewDecisionId: string,
): Promise<readonly string[] | null> {
  const history = await context.events.history();
  const decision = history.targetReviewDecisions.find(
    (entry) => entry.decision.targetReviewDecisionId === targetReviewDecisionId,
  )?.decision;
  if (decision?.kind !== "WakeflowControllerTestReviewDecision") {
    fail("precondition-failed", "rerun-decision", "$request.targetTaskId");
  }
  return decision.stepIds;
}

async function testAttemptFor(
  context: SliceContext,
  target: Readonly<DemandTargetTaskState>,
  taskPackage: Readonly<TestTaskPackage>,
  testAttemptId: WakeflowDurableId<"test-attempt">,
): Promise<Readonly<TestExecutionAttempt>> {
  if (target.workType !== "test")
    fail("precondition-failed", "target-work-type", "$request.targetTaskId");
  if (target.phase === "planned") {
    try {
      return createInitialTestExecutionAttempt({ testAttemptId, taskPackage });
    } catch (error: unknown) {
      failRecord(error, "$request.targetTaskId");
    }
  }
  // 换掉当前信封（rearm 用尽，或持有它的会话不在了、窗口已换绑）：这次尝试没有带回结果，原样重发同一次尝试。
  if (wakeflowPrepareReplacesCurrentEnvelope("test", target.phase) && "testAttempts" in target) {
    const current = target.testAttempts.at(-1);
    if (current === undefined)
      fail("precondition-failed", "rerun-history", "$request.targetTaskId");
    return current.attempt;
  }
  if (target.phase !== "test-another-attempt-requested") {
    fail("precondition-failed", "rerun-phase", "$request.targetTaskId");
  }
  const previousAttempt = target.testAttempts.at(-1);
  if (previousAttempt === undefined)
    fail("precondition-failed", "rerun-history", "$request.targetTaskId");
  const stepIds = await loadRerunStepIds(
    context,
    target.currentDelivery.reviewDecision.targetReviewDecisionId,
  );
  try {
    return createRerunTestExecutionAttempt({
      testAttemptId,
      taskPackage,
      previousAttempt: previousAttempt.attempt,
      previousResult: {
        targetResultId: target.currentDelivery.targetResult.targetResultId,
        resultDigest: target.currentDelivery.targetResult.resultDigest,
      },
      reviewDecision: {
        targetReviewDecisionId: target.currentDelivery.reviewDecision.targetReviewDecisionId,
        decisionDigest: target.currentDelivery.reviewDecision.decisionDigest,
      },
      stepIds,
    });
  } catch (error: unknown) {
    failRecord(error, "$request.targetTaskId");
  }
}

/**
 * prompt 里的测试合同。“只跑”是这次尝试的工作集（1.4.12 E1）：重跑的范围，或谱系沿用之后剩下的步骤；工作集是整份
 * 合同时不写。
 */
function testContractSection(
  taskPackage: Readonly<TestTaskPackage>,
  attempt: Readonly<TestExecutionAttempt>,
  carried: Readonly<Pick<ReadonlySet<string>, "has">>,
): DeliveryTestContractSection {
  const contract = taskPackage.testContract;
  return Object.freeze({
    question: contract.question,
    objectBoundary: contract.objectBoundary,
    steps: contract.steps.map((step) =>
      Object.freeze({
        stepId: step.stepId,
        given: step.given,
        when: step.when,
        // biome-ignore lint/suspicious/noThenProperty: Given/When/Then 合同步骤字段（§13.85 D1）
        then: step.then,
      }),
    ),
    environmentMemberRef: contract.environment.memberRef,
    allowedSkills: contract.allowedSkills,
    setupDirective: attempt.environmentSetup.directive,
    attemptOrdinal: attempt.ordinal,
    maxAttempts: contract.maxAttempts,
    stopConditions: contract.stopConditions,
    runOnlyStepIds: testAttemptWorkSet(
      contract.steps,
      attempt.mode === "rerun" ? attempt.rerunSource.stepIds : null,
      carried,
    ),
  });
}

interface PromptSources {
  readonly taskPackage: Readonly<TaskPackage>;
  readonly route: Readonly<WakeflowWindowRoute>;
  /** 阅读顺序里的需求文档：任务包选了 supplement 成员时是它选定的那些，否则是源需求的全部成员。 */
  readonly requirementMembers: readonly Readonly<DeliveryPromptResolvedAuthorityMember>[];
  readonly attachedWorktrees: readonly Readonly<{
    readonly repositoryId: string;
    readonly pathFromWindow: string;
  }>[];
  readonly rework: ReturnType<typeof createTargetDeliveryReworkContext> | null;
  readonly remediation: ReturnType<
    typeof createTargetDeliveryProductDefectRemediationContext
  > | null;
  readonly testContract: DeliveryTestContractSection | null;
  /** 准许是 `after-binding-replaced`（E1a 的改正轮）：prompt 说先前的会话可能收到过这个任务。 */
  readonly earlierSession: boolean;
}

function renderPrompt(
  context: SliceContext,
  input: PrepareInput,
  sources: PromptSources,
  pointer: Readonly<{
    readonly deliveryId: string;
    readonly claimDigest: string;
    readonly generation: number;
  }>,
): string {
  const { taskPackage, route } = sources;
  const instructionFile = context.host.resourceProfile.instructionFileName;
  const repositoryId =
    taskPackage.workType === "implementation" ? taskPackage.assignment.repositoryId : null;
  return renderDeliveryPortablePrompt({
    language: input.language,
    displayTitle: route.intent.displayTitle,
    taskPackage,
    authored: {
      goal: input.authored.goal,
      focus: input.authored.focus,
      boundary: input.authored.boundary,
    },
    identity: {
      demandId: taskPackage.demandId,
      podId: `${route.intent.podName} (${route.intent.podId})`,
      windowId: route.binding.windowId,
      repositoryId,
      bindingId: route.binding.bindingId,
    },
    readingOrder: {
      executionRootFromWorkspace:
        path.relative(
          context.workspaceRoot.absolutePath,
          route.worktreePath ??
            path.resolve(context.workspaceRoot.absolutePath, route.intent.root.configuredPlacement),
        ) || ".",
      workspaceRootFromWindow: workspaceRootFromWindow(context, route),
      attachedWorktrees: sources.attachedWorktrees,
      taskPackageRef: deliveryTaskPackageRef(taskPackage.demandId, taskPackage.taskPackageId),
      requirementSections:
        taskPackage.workType === "implementation" ? taskPackage.sectionAnchors : [],
      requirementPackage: deliveryPromptRequirementPackage(
        context.authority.config.model.storage.ledgerRoot,
        sources.requirementMembers,
      ),
      workspaceInstructionFile: instructionFile,
      repositoryInstructionFile: repositoryId === null ? null : instructionFile,
      stateRootRef: demandFinalRootRef(taskPackage.demandId),
    },
    returnPointer: pointer,
    rework: sources.rework,
    productDefectRemediation: sources.remediation,
    testContract: sources.testContract,
    earlierSession: sources.earlierSession,
  });
}

/** 一次签发落账之后的许可：围栏的流修订是签发事件自己的。 */
function issuedPermit(
  envelope: Readonly<DeliveryEnvelope>,
  route: Readonly<WakeflowWindowRoute>,
  generation: number,
  fence: Readonly<{
    readonly claimId: WakeflowDurableId<"work-claim">;
    readonly claimDigest: Sha256Digest;
  }>,
  issuedAt: UtcInstant,
  commit: Readonly<DemandEventStreamCommit>,
): PermitOutcome {
  return Object.freeze({
    envelope,
    route,
    generation,
    fence: Object.freeze({
      claimId: fence.claimId,
      claimDigest: fence.claimDigest,
      streamRevision: commit.events[0].streamRevision,
    }),
    issuedAt,
  });
}

/** prepare 与 rearm 的重放：许可从签发事件重建，信封从 prepared 事件读回。 */
async function replayPermit(
  context: SliceContext,
  commit: Readonly<DemandEventStreamCommit>,
  event: DemandAppendEvent<"delivery.delivery-prepared" | "delivery.delivery-rearmed">,
): Promise<PermitOutcome> {
  const prepared = event.eventType === "delivery.delivery-prepared";
  const envelope = prepared
    ? event.data.envelope
    : await loadEnvelope(context, event.data.rearm.deliveryId);
  const route = await loadRoute(context, envelope.route.windowId);
  // 重放也是一次发出许可：助手字节已漂移、或窗口此刻换成了别的对话，就不再交出同一许可（W16，L37）。
  const requestPath = prepared ? "$request.targetTaskId" : "$request.deliveryId";
  // 窗口在签发之后被换代：许可的落点取自当前绑定，信封却是旧那一代的——交出去就是把旧 prompt 发进新会话，它的
  // 结局与导入都会被拒（与 outcome、rearm 同一条规则；1.4.11，V5 L07 DF1）。
  if (route.binding.bindingId !== envelope.route.bindingId) {
    fail("precondition-failed", "binding-changed", requestPath);
  }
  await assertHostAssetsCurrent(context, route, requestPath);
  await assertWindowNotSwitched(context, route, requestPath);
  return prepared
    ? issuedPermit(envelope, route, 1, envelope.fence, event.recordedAt, commit)
    : issuedPermit(
        envelope,
        route,
        event.data.rearm.generation,
        event.data.rearm.fence,
        event.recordedAt,
        commit,
      );
}

/**
 * 新信封换掉当前这份的阶段（发送前被拒，或投递还在飞）：窗口当前的路由，以及当前信封绑定的是否已经不是它——窗口
 * 在那之后被替换过，那份信封 rearm 不了、也再等不到结局或导入，只能换新信封。别的阶段不读路由（阻塞项的先后不变）。
 */
async function rejectedTargetRoute(
  context: SliceContext,
  target: Readonly<DemandTargetTaskState>,
  workType: "implementation" | "test",
  taskPackage: Readonly<TaskPackage>,
): Promise<Readonly<{ route: Readonly<WakeflowWindowRoute> | null; bindingReplaced: boolean }>> {
  if (
    !wakeflowPrepareReplacesCurrentEnvelope(workType, target.phase) ||
    target.phase === "planned" ||
    target.phase === "superseded"
  ) {
    return Object.freeze({ route: null, bindingReplaced: false });
  }
  const route = await loadRoute(context, taskPackage.assignment.windowId);
  return Object.freeze({
    route,
    bindingReplaced: deliveryIssuedToAnotherBinding(
      target.currentDelivery,
      route.binding.bindingId,
    ),
  });
}

/** 准入之后的路由：发送前被拒的目标在判断阻塞项时已经读过，别的阶段到这里才读。 */
async function admittedRoute(
  context: SliceContext,
  known: Readonly<WakeflowWindowRoute> | null,
  taskPackage: Readonly<TaskPackage>,
): Promise<Readonly<WakeflowWindowRoute>> {
  return known ?? loadRoute(context, taskPackage.assignment.windowId);
}

/** 新信封落账之前要留到提交之后的：信封、路由、取得的声明与签发时刻。 */
interface PreparePending {
  readonly envelope: Readonly<DeliveryEnvelope>;
  readonly route: Readonly<WakeflowWindowRoute>;
  readonly taken: Readonly<TakenClaim>;
  readonly now: UtcInstant;
}

async function decidePrepare(
  context: SliceContext,
  input: PrepareInput,
  binding: Readonly<DemandAppendBinding>,
  hold: DemandAppendHold,
) {
  const target = targetOf(context, input.targetTaskId);
  const currentGeneration =
    target.phase === "planned" || target.phase === "superseded"
      ? null
      : target.currentDelivery.generation;
  const taskPackage = await loadTaskPackage(context, target);
  const state = context.authority.loaded.aggregate.state;
  const workType = target.workType === "test" ? "test" : "implementation";
  const rejected = await rejectedTargetRoute(context, target, workType, taskPackage);
  const blockers = derivePrepareBlockers({
    workType,
    phase: target.phase,
    generation: currentGeneration,
    bindingReplaced: rejected.bindingReplaced,
    escalated: state.awaitingDecision?.source.targetTaskId === target.targetTaskId,
    // R4：依赖的实现目标以聚合里的阶段为准，包本身从已规划事件重读（与 coverage 同一做法）。
    pendingDependencies:
      taskPackage.workType === "implementation"
        ? (taskPackage.dependsOn ?? []).filter(
            (targetTaskId) =>
              state.targetTasks.find((entry) => entry.targetTaskId === targetTaskId)?.phase !==
              "accepted",
          )
        : [],
  });
  if (blockers.length > 0) rejectWith(blockers, "$request.targetTaskId");
  const route = await admittedRoute(context, rejected.route, taskPackage);
  await assertHostAssetsCurrent(context, route);
  await assertWindowNotSwitched(context, route);
  const demandId = context.authority.loaded.identity.demandId;
  const deliveryId = deriveDurableId(
    "target-delivery",
    "prepare-delivery",
    demandId,
    binding.idempotencyKey,
  );
  const claimId = deriveWorkClaimId("prepare-delivery", demandId, binding.idempotencyKey);
  const now = nowFrom(context.execution);
  const sources = await prepareSources(context, target, taskPackage, route, binding);
  const taken = await takeClaim(
    context,
    route,
    { demandId, targetTaskId: target.targetTaskId, deliveryId, generation: 1 },
    claimId,
    now,
  );
  // 没有提交（含撞上 stream-revision）：只回滚本次新建的声明；延后回收的孤儿原样留给它的持有者。
  if (taken.created) hold(() => releaseQuietly(context, taken.claim));
  const portablePrompt = renderPrompt(context, input, sources.prompt, {
    deliveryId,
    claimDigest: taken.claim.claimDigest,
    generation: 1,
  });
  const envelope = createEnvelope(input, sources, taken.claim, {
    deliveryId,
    taskPackage,
    route,
    portablePrompt,
    expectedStreamRevision: binding.expectedStreamRevision,
    preparedAt: now,
  });
  const command = Object.freeze({
    commandType: "delivery.prepare-delivery",
    commandVersion: 1,
    eventId: deriveDurableId("demand-event", "prepare-delivery", demandId, binding.idempotencyKey),
    envelope,
    taskPackage,
    ...(sources.reworkSource === null ? {} : { reworkSource: sources.reworkSource }),
    ...(sources.remediationSource === null
      ? {}
      : { productDefectRemediationSource: sources.remediationSource }),
  } satisfies DemandEventSourcingCommand);
  return { command, pending: { envelope, route, taken, now } };
}

/** `wakeflow_prepare_delivery` 的规格；登记在本切片的 `tool.ts`。 */
export const PREPARE_DELIVERY_SPEC: DemandAppendToolSpec<
  PrepareDeliveryRequest,
  PrepareInput,
  PreparePending,
  PermitOutcome,
  "delivery.delivery-prepared"
> = {
  kind: "WakeflowPrepareDeliveryResult",
  schemaVersion: WAKEFLOW_DELIVERY_PUBLIC_SCHEMA_VERSION,
  eventTypes: ["delivery.delivery-prepared"],
  input: (request) => ({
    targetTaskId: request.targetTaskId,
    authored: request.authored,
    language: request.language ?? "en",
  }),
  decide: decidePrepare,
  committed: async (context, { envelope, route, taken, now }, commit) => {
    await settleClaim(context, taken);
    return issuedPermit(envelope, route, 1, taken.claim, now, commit);
  },
  replay: (context, _input, commit, event) => replayPermit(context, commit, event),
  settle: materializedPermit,
  body: permitBody,
};

/**
 * F1（ADR-0020 决定 1 的 B 类）：许可一经签发，Controller 就会免提示运行已发布的窗口传输助手去投递，所以
 * 签发前由服务器核对本宿主已发布资产的字节——按配置的传输选出的那组期望（ADR-0025 D6：状态栏可选，
 * 伴随的助手必在）。字节不是制品的就拒绝——被改写的助手不该跑；对账会重新发布它。只核对投递窗口所在宿主
 * 就是本宿主的情形。
 *
 * 这是发出许可的统一前置（W16）：新 prepare、prepare 与 rearm 的同键重放、rearm 换代、回调重发及其重放
 * 都在取得路由之后、追加或取声明之前调用；`requestPath` 指向该工具请求里点名目标的字段。
 */
async function assertHostAssetsCurrent(
  context: SliceContext,
  route: Readonly<WakeflowWindowRoute>,
  requestPath = "$request.targetTaskId",
): Promise<void> {
  const assets = context.host.transport.assets;
  if (assets === null || route.binding.hostId !== context.host.hostId) return;
  const observed = await observeHostAssetState(
    context.workspaceRoot,
    context.host.hostId,
    assets,
    context.execution.signal,
  );
  if (observed.status === "current") return;
  rejectWith(
    [`host-asset-${observed.status}${observed.companion === null ? "" : `:${observed.companion}`}`],
    requestPath,
  );
}

/**
 * 窗口里跑着一段 Wakeflow 没有绑定的对话（open-items L37，1.4.11）：送进去的 prompt 落在使用者自己的那段对话里，
 * 落地也永远证明不了（观察器不为没有绑定的会话写提示记录）。起止记录说得出时——与 status 的
 * `window-session-switched` 同一条规则（`windowSwitchedByRecords`，只读起止记录）——拒绝签发，`details` 点名窗口、
 * status 给这种窗口的路线与下一步归使用者；记录说不出时（开始记录没有宿主进程号、任何一条读不出、传输凭进程认不出
 * 会话）不拒绝。Controller 不必先去看窗口：服务端只读记录。被清空、还没认下的窗口不在这里（登记簿 L37 的问题）。
 * 新 prepare、prepare 与 rearm 的同键重放、rearm 换代都在宿主资产核对之后、取声明之前调用（路由已经保证绑定属于
 * 本宿主）。签发之后、粘贴之前才换的对话这里看不见（登记簿 L37 的余项）。绑定清单在这里另读一次：路由只交回
 * 这一个窗口的绑定，为一次读把清单穿过共用的路由类型不值得。
 */
async function assertWindowNotSwitched(
  context: SliceContext,
  route: Readonly<WakeflowWindowRoute>,
  requestPath = "$request.targetTaskId",
): Promise<void> {
  if (context.host.transport.clearedSessionRebind !== "helper-observation") return;
  const bindings = await readWakeflowWindowBindings(
    context.workspaceRoot,
    context.host,
    context.authority.config.model,
    { errorPath: requestPath, signal: context.execution.signal },
  );
  const switched = await windowSwitchedByRecords({
    root: context.workspaceRoot,
    hostId: context.host.hostId,
    transport: context.host.transport,
    sessionId: route.binding.handle.value,
    boundSessionIds: new Set(bindings.map((binding) => binding.handle.value)),
    signal: context.execution.signal,
  });
  if (!switched) return;
  fail("precondition-failed", "window-session-switched", requestPath, {
    details: {
      windowId: route.binding.windowId,
      route: "window-session-switched",
      nextOwner: "user",
    },
  });
}

interface PrepareSources {
  readonly prompt: PromptSources;
  readonly attempt: Readonly<TestExecutionAttempt> | null;
  readonly reworkSource: ReworkSource | null;
  readonly remediationSource: Awaited<ReturnType<typeof loadRemediationSource>> | null;
}

/** 一份并入的 supplement 需求包记录：按聚合里记下的谱系从 Ledger 读回，摘要不符即拒绝。 */
async function loadSupplementRecord(
  context: SliceContext,
  lineage: Readonly<DemandSupplementPackage>,
): Promise<Readonly<DeliveryPromptSupplementRecord>> {
  let loaded: Awaited<ReturnType<LedgerAuthorityStore["loadRequirement"]>>;
  try {
    loaded = await new LedgerAuthorityStore(context.authority.ledgerRoot).loadRequirement(
      lineage.requirementId,
      signalOptions(context.execution.signal),
    );
  } catch (error: unknown) {
    // 读需求包记录的是 Ledger 存储：它把读与解析的失败都报成自己的错误，这里只认它（读取者翻译一次）。
    if (!(error instanceof LedgerAuthorityStoreError)) throw error;
    fail("precondition-failed", "requirement-record", "$ledger", { cause: error });
  }
  if (loaded.recordDigest !== lineage.recordDigest) {
    fail("precondition-failed", "requirement-record-drift", "$ledger");
  }
  return Object.freeze({ recordDigest: loaded.recordDigest, record: loaded.record });
}

/**
 * 任务包选定的成员所属的 supplement 需求包记录（Q7 裁决）。只在任务包确实选了源需求之外的记录时才读——
 * 没有 supplement 的 Demand 不多一次读取。
 */
async function selectedSupplementRecords(
  context: SliceContext,
  taskPackage: Readonly<TaskPackage>,
): Promise<readonly Readonly<DeliveryPromptSupplementRecord>[]> {
  const sourceDigest = context.authority.loaded.identity.source.recordDigest;
  const wanted = new Set(
    taskPackage.selectedAuthorityRefs
      .map((reference) => reference.recordDigest)
      .filter((digest) => digest !== sourceDigest),
  );
  const records: Readonly<DeliveryPromptSupplementRecord>[] = [];
  for (const lineage of context.authority.loaded.aggregate.state.supplements ?? []) {
    if (wanted.has(lineage.recordDigest))
      records.push(await loadSupplementRecord(context, lineage));
  }
  return Object.freeze(records);
}

async function prepareSources(
  context: SliceContext,
  target: Readonly<DemandTargetTaskState>,
  taskPackage: Readonly<TaskPackage>,
  route: Readonly<WakeflowWindowRoute>,
  binding: Readonly<DemandAppendBinding>,
): Promise<PrepareSources> {
  const attachedWorktrees = await attachedWorktreesFor(context, taskPackage, route);
  const requirementMembers = deliveryPromptRequirementMembers(
    context.authority.loaded.admittedAuthority.resolvedAuthority,
    taskPackage.selectedAuthorityRefs,
    await selectedSupplementRecords(context, taskPackage),
  );
  const earlierSession =
    wakeflowTargetPhaseAdmission(taskPackage.workType, target.phase)?.prepare ===
    "after-binding-replaced";
  if (taskPackage.workType === "test") {
    const testAttemptId = deriveDurableId(
      "test-attempt",
      "prepare-delivery",
      taskPackage.demandId,
      binding.idempotencyKey,
    );
    const attempt = await testAttemptFor(context, target, taskPackage, testAttemptId);
    return Object.freeze({
      prompt: {
        taskPackage,
        route,
        requirementMembers,
        attachedWorktrees,
        rework: null,
        remediation: null,
        testContract: testContractSection(
          taskPackage,
          attempt,
          demandTestCarriedSources(await context.events.history(), taskPackage),
        ),
        earlierSession,
      },
      attempt,
      reworkSource: null,
      remediationSource: null,
    });
  }
  const basis = await implementationBasis(context, target);
  try {
    return Object.freeze({
      prompt: {
        taskPackage,
        route,
        requirementMembers,
        attachedWorktrees,
        rework:
          basis.reworkSource === null
            ? null
            : createTargetDeliveryReworkContext(basis.reworkSource),
        remediation:
          basis.remediationSource === null
            ? null
            : createTargetDeliveryProductDefectRemediationContext(basis.remediationSource),
        testContract: null,
        earlierSession,
      },
      attempt: null,
      ...basis,
    });
  } catch (error: unknown) {
    failRecord(error, "$request.targetTaskId");
  }
}

type ImplementationBasis = Pick<PrepareSources, "reworkSource" | "remediationSource">;

/**
 * 实现投递的返工依据：返工与缺陷修复各从当前决定取；换掉当前信封时（rearm 用尽，或窗口已换绑）从当前信封
 * 原样带过来，否则新 prompt 会丢掉评审决定与必改项，像一次全新的任务。
 */
async function implementationBasis(
  context: SliceContext,
  target: Readonly<DemandTargetTaskState>,
): Promise<ImplementationBasis> {
  const none = { reworkSource: null, remediationSource: null };
  if (target.phase === "rework-requested") {
    return { ...none, reworkSource: await loadReworkSource(context, target) };
  }
  if (target.phase === "product-defect-rework-requested") {
    return { ...none, remediationSource: await loadRemediationSource(context, target) };
  }
  if (
    !wakeflowPrepareReplacesCurrentEnvelope("implementation", target.phase) ||
    target.phase === "planned" ||
    target.phase === "superseded"
  )
    return none;
  const replaced = await loadEnvelope(context, target.currentDelivery.deliveryId);
  if (replaced.workType !== "implementation") return none;
  if (replaced.rework !== undefined) {
    const { decision, previousResult } = replaced.rework;
    return {
      ...none,
      reworkSource: await loadReworkSourceById(
        context,
        decision.targetReviewDecisionId,
        previousResult.targetResultId,
      ),
    };
  }
  const remediation = replaced.productDefectRemediation;
  if (remediation === undefined) return none;
  return {
    ...none,
    remediationSource: await loadRemediationSourceById(
      context,
      remediation.authorization.productDefectRemediationId,
      remediation.previousResult.targetResultId,
    ),
  };
}

function createEnvelope(
  input: PrepareInput,
  sources: PrepareSources,
  claim: Readonly<WorkClaim>,
  facts: Readonly<{
    readonly deliveryId: WakeflowDurableId<"target-delivery">;
    readonly taskPackage: Readonly<TaskPackage>;
    readonly route: Readonly<WakeflowWindowRoute>;
    readonly portablePrompt: string;
    readonly expectedStreamRevision: number;
    readonly preparedAt: UtcInstant;
  }>,
): Readonly<DeliveryEnvelope> {
  const { taskPackage, route } = facts;
  const shared = {
    deliveryId: facts.deliveryId,
    programId: taskPackage.programId,
    configDigest: taskPackage.configDigest,
    demandId: taskPackage.demandId,
    target: {
      targetTaskId: taskPackage.targetTaskId,
      taskPackageId: taskPackage.taskPackageId,
      taskPackageRef: deliveryTaskPackageRef(taskPackage.demandId, taskPackage.taskPackageId),
      taskPackageDigest: computeTaskPackageDigest(taskPackage),
    },
    route: {
      hostId: route.binding.hostId,
      windowId: route.binding.windowId,
      bindingId: route.binding.bindingId,
      bindingDigest: route.bindingDigest,
    },
    language: input.language,
    portablePrompt: facts.portablePrompt,
    promptDigest: computeDeliveryPromptDigest(facts.portablePrompt),
    fence: {
      claimId: claim.claimId,
      claimDigest: claim.claimDigest,
      expectedStreamRevision: facts.expectedStreamRevision,
    },
    preparedAt: facts.preparedAt,
  };
  try {
    if (taskPackage.workType === "test") {
      if (sources.attempt === null) fail("unexpected", "attempt-missing", "$request.targetTaskId");
      return createDeliveryEnvelope({
        ...shared,
        workType: "test",
        attempt: sources.attempt,
      });
    }
    return createDeliveryEnvelope({
      ...shared,
      workType: "implementation",
      ...(sources.prompt.rework === null ? {} : { rework: sources.prompt.rework }),
      ...(sources.prompt.remediation === null
        ? {}
        : { productDefectRemediation: sources.prompt.remediation }),
    });
  } catch (error: unknown) {
    failRecord(error, "$request.targetTaskId");
  }
}

/**
 * 回执里的阶段来自签发事件而不是当前聚合（W17）：信封的 workType 决定签发时目标所在的阶段
 * （implementation → `delivery-prepared`，test → `test-delivery-prepared`，与结果 Schema 的枚举一致）。
 * 同键重放时目标可能已记录结局（`host-effect-rejected` 等），那是当前状态，只进 `next`。
 */
function permitPhase(
  workType: DeliveryEnvelope["workType"],
): "delivery-prepared" | "test-delivery-prepared" {
  return workType === "test" ? "test-delivery-prepared" : "delivery-prepared";
}

function permitBody(outcome: PermitOutcome) {
  const { route } = outcome;
  return {
    delivery: {
      deliveryId: outcome.envelope.deliveryId,
      envelopeDigest: outcome.envelope.envelopeDigest,
      promptDigest: outcome.envelope.promptDigest,
      generation: outcome.generation,
      workType: outcome.envelope.workType,
      targetTaskId: outcome.envelope.target.targetTaskId,
      windowId: outcome.envelope.route.windowId,
      phase: permitPhase(outcome.envelope.workType),
    },
    permit: {
      prompt: outcome.envelope.portablePrompt,
      promptRef: deliveryPermitPromptRef(
        outcome.envelope.demandId,
        "delivery",
        outcome.envelope.deliveryId,
      ),
      promptDigest: outcome.envelope.promptDigest,
      hostAction: {
        effect: "send-prompt-to-window",
        hostId: route.binding.hostId,
        windowId: route.binding.windowId,
        displayTitle: route.intent.displayTitle,
        bindingId: route.binding.bindingId,
        handleDigest: route.handleDigest,
        transport: route.transport,
        desktopSessionId: route.desktopSessionId,
      },
      fence: outcome.fence,
      issuedAt: outcome.issuedAt,
    },
  };
}

function callbackPermitBody(outcome: CallbackPermitOutcome) {
  const { route } = outcome;
  return {
    delivery: {
      deliveryId: outcome.callbackId,
      // 回调没有信封：绑定的是结果本身，这里记结果摘要。
      envelopeDigest: outcome.resultDigest,
      promptDigest: outcome.promptDigest,
      generation: outcome.generation,
      workType: "callback",
      targetTaskId: outcome.targetTaskId,
      windowId: route.binding.windowId,
      phase: outcome.phase,
    },
    permit: {
      prompt: outcome.prompt,
      promptRef: deliveryPermitPromptRef(outcome.demandId, "callback", outcome.callbackId),
      promptDigest: outcome.promptDigest,
      hostAction: {
        effect: "send-prompt-to-window",
        hostId: route.binding.hostId,
        windowId: route.binding.windowId,
        displayTitle: route.intent.displayTitle,
        bindingId: route.binding.bindingId,
        handleDigest: route.handleDigest,
        transport: route.transport,
        desktopSessionId: route.desktopSessionId,
      },
      fence: null,
      issuedAt: outcome.issuedAt,
    },
  };
}

/** rearm 的主体：换代或重发的那一代，加许可。 */
function rearmBody(outcome: RearmOutcome) {
  const generations = {
    previousGeneration: outcome.generation - 1,
    generation: outcome.generation,
  };
  return isCallbackPermit(outcome)
    ? { rearm: { kind: "callback" as const, ...generations }, ...callbackPermitBody(outcome) }
    : { rearm: { kind: "target" as const, ...generations }, ...permitBody(outcome) };
}

// ---- outcome ------------------------------------------------------------------

const SEND_RETURN_MAXIMUM_BYTES = 16 * 1024;

/**
 * E2（ADR-0020 决定 2）：Agent 交回宿主发送调用的原样返回值时，由 Wakeflow 算它规范 JSON 的 sha256 作为
 * `evidenceDigest`——摘要的定义因此在合同里而不在 Agent 手里；同时给出的 evidenceDigest 必须一致。记录只留
 * 摘要，不留内容。
 */
/** 复审 D6：failure 只随没送出去的尝试记录，summary 走凭证扫描（与归档、终态文本同一策略）。 */
/** 请求里的 attempt：给了 `outcome` 引用时请求里没有它，所以成员是可选的；这里是给出时的形状。 */
type OutcomeAttempt = NonNullable<RecordDeliveryOutcomeRequest["attempt"]>;

function normalizeAttemptFailure(attempt: OutcomeAttempt): {
  readonly failure?: NonNullable<OutcomeAttempt["failure"]>;
} {
  if (attempt.failure === undefined) return {};
  if (attempt.status === "sent") {
    rejectWith(["attempt-failure-unexpected"], "$request.attempt.failure");
  }
  if (attempt.failure.summary !== null) {
    const blockers: string[] = [];
    for (const finding of scanPrivacy(attempt.failure.summary)) {
      blockers.push(`privacy:attempt-failure:${finding.line}:${finding.kind}`);
    }
    if (blockers.length > 0) rejectWith(blockers, "$request.attempt.failure.summary");
  }
  return { failure: { code: attempt.failure.code, summary: attempt.failure.summary } };
}

function normalizeOutcomeAttempt(attempt: OutcomeAttempt): OutcomeAttempt {
  const failure = normalizeAttemptFailure(attempt);
  if (attempt.sendReturn === undefined) {
    return Object.freeze({
      status: attempt.status,
      ...(attempt.evidenceDigest === undefined ? {} : { evidenceDigest: attempt.evidenceDigest }),
      ...failure,
    });
  }
  let bytes: Uint8Array;
  try {
    bytes = encodeCanonicalJson(attempt.sendReturn, "$request.attempt.sendReturn");
  } catch (error: unknown) {
    if (error instanceof CanonicalJsonError) {
      rejectWith(["send-return-invalid"], "$request.attempt.sendReturn", error);
    }
    throw error;
  }
  if (bytes.byteLength > SEND_RETURN_MAXIMUM_BYTES) {
    rejectWith(["send-return-too-large"], "$request.attempt.sendReturn");
  }
  const computed = computeSha256Digest(bytes, "$request.attempt.sendReturn");
  if (attempt.evidenceDigest !== undefined && attempt.evidenceDigest !== computed) {
    rejectWith(["send-return-digest-mismatch"], "$request.attempt.evidenceDigest");
  }
  return Object.freeze({ status: attempt.status, evidenceDigest: computed, ...failure });
}

interface OutcomeInput {
  readonly deliveryId: RecordDeliveryOutcomeRequest["deliveryId"];
  readonly claimDigest: RecordDeliveryOutcomeRequest["claimDigest"];
  readonly attempt: OutcomeAttempt;
  readonly readback: RecordDeliveryOutcomeRequest["readback"] | undefined;
  readonly resolution: RecordDeliveryOutcomeRequest["resolution"] | undefined;
  readonly observedAt: UtcInstant;
}

/** 请求里的结局观察：内联给出的三项，或助手落盘的那份文件的引用（ADR-0029 决定 4）。 */
type OutcomeObservationInput =
  | Readonly<Pick<OutcomeInput, "attempt" | "readback" | "observedAt">>
  | Readonly<{
      outcomeFile: Readonly<HelperObservationFileReference>;
      /** 请求里观察之外的成员：读回文件之后与它的内容拼成一份内联请求，用同一份 Schema 重新准入。 */
      rest: Readonly<Omit<RecordDeliveryOutcomeRequest, "outcome">>;
    }>;

/** 结局观察文件里允许出现的成员。 */
const OUTCOME_FILE_MEMBERS: readonly string[] = Object.freeze([
  "attempt",
  "readback",
  "observedAt",
]);

type OutcomeRequestInput = Readonly<
  Pick<OutcomeInput, "deliveryId" | "claimDigest" | "resolution">
> &
  Readonly<{ observation: OutcomeObservationInput }>;

function inlineOutcomeObservation(
  request: Readonly<
    Pick<RecordDeliveryOutcomeRequest, "attempt" | "readback" | "observedAt" | "outcome">
  >,
  path: string,
): Readonly<Pick<OutcomeInput, "attempt" | "readback" | "observedAt">> {
  if (request.attempt === undefined || request.observedAt === undefined) {
    fail("invalid-request", "outcome-observation-required", path);
  }
  return Object.freeze({
    attempt: normalizeOutcomeAttempt(request.attempt),
    readback: request.readback,
    observedAt: parseInstant(request.observedAt, `${path}.observedAt`),
  });
}

/** 结局观察从请求里取：给了 `outcome` 引用就不能再内联任何一项，免得两处说法不一。 */
function outcomeObservationInput(
  request: Readonly<RecordDeliveryOutcomeRequest>,
): OutcomeObservationInput {
  if (request.outcome === undefined) return inlineOutcomeObservation(request, "$request");
  if (
    request.attempt !== undefined ||
    request.readback !== undefined ||
    request.observedAt !== undefined
  ) {
    fail("invalid-request", "outcome-file-and-inline", "$request.outcome");
  }
  const { outcome, ...rest } = request;
  return Object.freeze({ outcomeFile: outcome, rest });
}

/**
 * 按引用读回助手落盘的结局观察，再用同一份请求 Schema 里那三项的规则准入：文件里只能有 `attempt`、
 * `readback`、`observedAt`。读回来的仍是 Agent 转报的观察（attempt 是自述），处置照旧由 hook 记录定。
 */
async function resolveOutcomeObservation(
  context: SliceContext,
  observation: OutcomeObservationInput,
): Promise<Readonly<Pick<OutcomeInput, "attempt" | "readback" | "observedAt">>> {
  if (!("outcomeFile" in observation)) return observation;
  const path = "$request.outcome";
  const content = await readHelperObservationFile(
    context.workspaceRoot,
    context.host.hostId,
    observation.outcomeFile,
    path,
    context.execution.signal,
  );
  if (
    content === null ||
    typeof content !== "object" ||
    Array.isArray(content) ||
    Object.keys(content).some((member) => !OUTCOME_FILE_MEMBERS.includes(member))
  ) {
    fail("precondition-failed", "observation-file-content", `${path}.file`);
  }
  let admitted: RecordDeliveryOutcomeRequest;
  try {
    // 拼成的是一份新的请求值（已准入的其余成员加文件内容）：按公共请求再准入一次，
    // 同一个被动解析、同一份 Schema。
    admitted = RECORD_DELIVERY_OUTCOME_CONTRACT.parseRequest(
      parsePublicRequestJson({ ...observation.rest, ...content }),
    );
  } catch (error: unknown) {
    if (isWakeflowError(error) && error.code === "invalid-request") {
      fail("precondition-failed", "observation-file-content", `${path}.file`, { cause: error });
    }
    throw error;
  }
  return inlineOutcomeObservation(admitted, path);
}

/** 目标会话的落地记录：共享的会话读取（全量上限、读不出即证据作废），映射成投递要看的那几项。 */
async function sessionRecords(
  context: SliceContext,
  sessionId: string,
  since: UtcInstant,
): Promise<readonly SessionLandingRecord[]> {
  const records = await readWakeflowSessionRecords(
    context.workspaceRoot,
    context.host.hostId,
    sessionId,
    since,
    context.execution.signal,
  );
  return records.map((record) =>
    Object.freeze({
      recordId: record.recordId,
      promptDigest: record.promptDigest,
      promptPermitIds: record.promptPermitIds,
      recordedAt: record.recordedAt,
      event: record.event,
      promptCharacters: record.promptCharacters,
    }),
  );
}

/**
 * 按身份落地时文本被宿主改动了多少，一眼看得出（ADR-0027 未决 1）：许可的 prompt 与落地记录覆盖的文本各有
 * 多少字符。摘要相符时两数相等；记录早于该字段或已被修剪时那一边为 null。没有引用记录就没有这一项。
 */
function landingCharacters(
  prompt: string,
  hookRecordId: string | null,
  landed: Readonly<{ readonly promptCharacters: number | null }> | null | undefined,
): Readonly<LandingCharacters> | null {
  if (hookRecordId === null) return null;
  return Object.freeze({
    permitCharacters: countPromptCharacters(prompt),
    recordCharacters: landed?.promptCharacters ?? null,
  });
}

/**
 * 重放时按处置引用的记录标识重读那条记录，让结果与首次记录报同样的字符数；记录已被修剪或读不出时只不再报，
 * 重放的处置不受影响。
 */
async function replayLandingFindings(
  context: SliceContext,
  prompt: string,
  hookRecordId: string | null,
): Promise<Pick<OutcomeOutcome, "landing">> {
  if (hookRecordId === null) return { landing: null };
  let read: Awaited<ReturnType<typeof readHostHookObservationRecord>>;
  try {
    read = await readHostHookObservationRecord(
      context.workspaceRoot,
      context.host.hostId,
      hookRecordId,
      signalOptions(context.execution.signal),
    );
  } catch (error: unknown) {
    if (context.execution.signal?.aborted === true) throw error;
    return { landing: landingCharacters(prompt, hookRecordId, null) };
  }
  return { landing: landingCharacters(prompt, hookRecordId, read?.record) };
}

function outcomeDraft(
  input: OutcomeInput,
  target: Readonly<DeliveryBearingTarget>,
  decision: ReturnType<typeof deriveDeliveryDisposition>,
): Readonly<DeliveryOutcome> {
  if (!decision.accepted) rejectWith([decision.blocker], "$request.attempt");
  const attemptDigest = input.attempt.evidenceDigest ?? null;
  // 从未到达窗口的投递没有回读（复审 D7）：rejected-before-send 的回读一律 unavailable、无摘要。
  const readback =
    decision.disposition === "rejected-before-send"
      ? { status: "unavailable" as const, evidenceDigest: null }
      : (input.readback ?? { status: "unavailable" as const });
  try {
    return createDeliveryOutcome({
      deliveryId: target.currentDelivery.deliveryId,
      generation: target.currentDelivery.generation,
      fence: {
        claimId: target.currentDelivery.fence.claimId,
        claimDigest: target.currentDelivery.fence.claimDigest,
      },
      disposition: decision.disposition,
      attempt: {
        status: input.attempt.status,
        evidenceDigest: attemptDigest,
        ...(input.attempt.failure === undefined ? {} : { failure: input.attempt.failure }),
      },
      readback: {
        status: readback.status,
        evidenceDigest: readback.evidenceDigest ?? null,
      },
      evidence: {
        kind: decision.evidenceKind,
        hookRecordId: decision.hookRecordId,
        rationale: decision.rationale,
      },
      observedAt: input.observedAt,
    });
  } catch (error: unknown) {
    failOutcome(error);
  }
}

/**
 * 同键重放，并发的同键赢家先落账时也走这里（X4）：结局取自那条提交。重放不要求投递仍是当前投递——目标可能已换到
 * 更新的信封，身份从被重放投递的信封取。
 */
async function replayOutcome(
  context: SliceContext,
  input: OutcomeRequestInput,
  event: DemandAppendEvent<"delivery.delivery-outcome-recorded">,
): Promise<OutcomeOutcome> {
  const envelope = await loadEnvelope(context, input.deliveryId);
  const outcome = event.data.outcome;
  const findings = await replayLandingFindings(
    context,
    envelope.portablePrompt,
    outcome.evidence.hookRecordId,
  );
  // 追加已提交而释放未完成的裂缝由重放路径补做；助手对缺失或已易主的声明无事可做。
  if (outcome.claimHandling === "release-authorized") {
    await releaseClaimFor(context, envelope.route.windowId, outcome.fence);
  }
  return Object.freeze({
    outcome,
    targetTaskId: envelope.target.targetTaskId,
    workType: envelope.workType,
    ...findings,
  });
}

function assertOutcomeRecordable(
  target: Readonly<DeliveryBearingTarget>,
  claimDigest: string,
): boolean {
  if (target.currentDelivery.fence.claimDigest !== claimDigest) {
    fail("precondition-failed", "fence-mismatch", "$request.claimDigest");
  }
  // 阶段许可只有一份：contracts 的 Target 阶段表旁那一张（聚合的转移守卫读同一张）。
  const recording = wakeflowOutcomeRecording(target.phase);
  if (recording === null) rejectWith([`target-phase:${target.phase}`], "$request.deliveryId");
  return recording === "reevaluation";
}

function decideOutcome(
  context: SliceContext,
  input: OutcomeInput,
  envelope: Readonly<DeliveryEnvelope>,
  records: readonly SessionLandingRecord[],
  currentlyIndeterminate: boolean,
): ReturnType<typeof deriveDeliveryDisposition> {
  const resolution = input.resolution;
  const landing = records.filter((record) => record.event === "user-prompt-submit");
  return deriveDeliveryDisposition({
    sendReturnProvesLanding: context.host.transport.landingEvidence === "send-return",
    attempt: {
      status: input.attempt.status,
      evidenceDigest: input.attempt.evidenceDigest ?? null,
    },
    readback: {
      status: input.readback?.status ?? "unavailable",
      evidenceDigest: input.readback?.evidenceDigest ?? null,
    },
    landingRecords: landing,
    expectedPromptDigest: envelope.promptDigest,
    permitId: envelope.deliveryId,
    resolution:
      resolution === undefined
        ? null
        : {
            disposition: resolution.disposition,
            hookRecordId: resolution.hookRecordId ?? null,
            rationale: resolution.rationale,
          },
    // 显式解决引用的证据必须是落地记录本身，与自动判定同一标准。
    resolutionRecordFound:
      resolution?.hookRecordId !== undefined &&
      landing.some((record) => record.recordId === resolution.hookRecordId),
    currentlyIndeterminate,
  });
}

/** Hook uncertainty cannot negate an independent host receipt or Controller decision. */
async function observedOutcomeDecision(
  context: SliceContext,
  input: OutcomeInput,
  envelope: Readonly<DeliveryEnvelope>,
  sessionId: string,
  currentlyIndeterminate: boolean,
): Promise<
  Readonly<{
    decision: ReturnType<typeof deriveDeliveryDisposition>;
    records: readonly SessionLandingRecord[];
  }>
> {
  try {
    const records = await sessionRecords(context, sessionId, envelope.preparedAt);
    return {
      decision: decideOutcome(context, input, envelope, records, currentlyIndeterminate),
      records,
    };
  } catch (error: unknown) {
    const partial =
      isWakeflowError(error) &&
      (error.reason === "observation-query-incomplete" ||
        error.reason === "observation-query-unavailable");
    if (!partial) throw error;
    const independent = decideOutcome(context, input, envelope, [], currentlyIndeterminate);
    if (
      independent.accepted &&
      (independent.evidenceKind === "host-send-return" ||
        independent.evidenceKind === "controller-resolution")
    )
      return { decision: independent, records: [] };
    throw error;
  }
}

/** 结局落账之前要留到提交之后的：结局、目标、信封、路由与读到的落地记录。 */
interface OutcomePending {
  readonly outcome: Readonly<DeliveryOutcome>;
  readonly target: Readonly<DeliveryBearingTarget>;
  readonly envelope: Readonly<DeliveryEnvelope>;
  readonly route: Readonly<WakeflowWindowRoute>;
  readonly records: readonly SessionLandingRecord[];
}

async function decideOutcomeRecord(
  context: SliceContext,
  requested: OutcomeRequestInput,
  binding: Readonly<DemandAppendBinding>,
) {
  // 重放不读观察文件（它只为紧接着的那一次调用存在）；第一次落账才按引用读回。
  const input: OutcomeInput = Object.freeze({
    deliveryId: requested.deliveryId,
    claimDigest: requested.claimDigest,
    resolution: requested.resolution,
    ...(await resolveOutcomeObservation(context, requested.observation)),
  });
  const target = deliveryTargetOf(context, input.deliveryId);
  const currentlyIndeterminate = assertOutcomeRecordable(target, input.claimDigest);
  const envelope = await loadEnvelope(context, input.deliveryId);
  const route = await loadRoute(context, envelope.route.windowId);
  // 窗口已被换代就不能用新会话的记录给旧信封定处置（复审 D27，与 rearm 同一条规则）。
  if (route.binding.bindingId !== envelope.route.bindingId) {
    fail("precondition-failed", "binding-changed", "$request.deliveryId");
  }
  const { decision, records } = await observedOutcomeDecision(
    context,
    input,
    envelope,
    route.binding.handle.value,
    currentlyIndeterminate,
  );
  if (!decision.accepted) {
    const blockers = [decision.blocker];
    if (
      decision.blocker === "landing-evidence-missing" &&
      (await silenceExceededFor(
        context,
        { deliveryId: envelope.deliveryId, generation: target.currentDelivery.generation },
        input.observedAt,
      ))
    ) {
      blockers.push("landing-silence-exceeded");
    }
    rejectWith(blockers, "$request.attempt");
  }
  const outcome = outcomeDraft(input, target, decision);
  const command = Object.freeze({
    commandType: "delivery.record-delivery-outcome",
    commandVersion: 1,
    eventId: deriveDurableId(
      "demand-event",
      "record-delivery-outcome",
      context.authority.loaded.identity.demandId,
      binding.idempotencyKey,
    ),
    outcome,
  } satisfies DemandEventSourcingCommand);
  return { command, pending: { outcome, target, envelope, route, records } };
}

/**
 * 结局落账之后：释放获准释放的声明，报出落地记录的字符数。落地记录里窗口的权限模式只是记录：使用者在窗口里
 * 有意改的东西不进 `next`（使用者 2026-12-01），status 的窗口 `session` 照实报它。
 */
async function committedOutcome(
  context: SliceContext,
  { outcome, target, envelope, route, records }: OutcomePending,
): Promise<OutcomeOutcome> {
  if (outcome.claimHandling === "release-authorized") {
    await releaseClaimFor(context, route.binding.windowId, outcome.fence);
  }
  const landed =
    outcome.evidence.hookRecordId === null
      ? undefined
      : records.find((record) => record.recordId === outcome.evidence.hookRecordId);
  return Object.freeze({
    outcome,
    targetTaskId: target.targetTaskId,
    workType: target.workType === "test" ? ("test" as const) : ("implementation" as const),
    landing: landingCharacters(envelope.portablePrompt, outcome.evidence.hookRecordId, landed),
  });
}

/**
 * 只释放仍属于本次投递的声明；缺失或已易主（例如已被 rearm 重取）都不是错误。只在结局事件已提交或同键重放之后
 * 执行，所以不带调用的取消信号（与导入的 `releaseFence` 同一条规则，L07 DE2）：取消不应留下事件已准许释放的声明。
 */
async function releaseClaimFor(
  context: SliceContext,
  windowId: string,
  fence: Readonly<{ readonly claimId: string; readonly claimDigest: string }>,
): Promise<void> {
  await releaseWorkClaimIfHeld(context.workspaceRoot, windowId, fence);
}

async function silenceExceededFor(
  context: SliceContext,
  delivery: Readonly<{
    readonly deliveryId: WakeflowDurableId<"target-delivery">;
    readonly generation: number;
  }>,
  now: UtcInstant,
): Promise<boolean> {
  const outcomes = await context.events.deliveryOutcomes(delivery.deliveryId);
  // 静默从本代第一次 indeterminate 起算；更早一代被解决并 rearm 之后不再计入。
  const first = outcomes.find(
    (entry) =>
      entry.event.data.outcome.generation === delivery.generation &&
      entry.event.data.outcome.disposition === "indeterminate",
  );
  return first !== undefined && landingSilenceExceeded(first.event.recordedAt, now);
}

const OUTCOME_PHASE_SUFFIX = Object.freeze({
  accepted: "accepted",
  indeterminate: "indeterminate",
  "rejected-before-send": "rejected",
} as const);

function outcomeBody(outcome: OutcomeOutcome) {
  // phase 取自结局本身：重放时目标可能已换到更新的信封，结果仍要与首次记录一致。
  const phase = `${outcome.workType === "test" ? "test-" : ""}host-effect-${OUTCOME_PHASE_SUFFIX[outcome.outcome.disposition]}`;
  return {
    outcome: {
      deliveryId: outcome.outcome.deliveryId,
      generation: outcome.outcome.generation,
      disposition: outcome.outcome.disposition,
      evidenceKind: outcome.outcome.evidence.kind,
      hookRecordId: outcome.outcome.evidence.hookRecordId,
      claimHandling: outcome.outcome.claimHandling,
      observedAt: outcome.outcome.observedAt,
      outcomeDigest: outcome.outcome.outcomeDigest,
      landing: outcome.landing,
    },
    target: { targetTaskId: outcome.targetTaskId, workType: outcome.workType, phase },
  };
}

/** `wakeflow_record_delivery_outcome` 的规格；登记在本切片的 `tool.ts`。 */
export const RECORD_DELIVERY_OUTCOME_SPEC: DemandAppendToolSpec<
  RecordDeliveryOutcomeRequest,
  OutcomeRequestInput,
  OutcomePending,
  OutcomeOutcome,
  "delivery.delivery-outcome-recorded"
> = {
  kind: "WakeflowRecordDeliveryOutcomeResult",
  schemaVersion: WAKEFLOW_DELIVERY_PUBLIC_SCHEMA_VERSION,
  committedStatus: "recorded",
  eventTypes: ["delivery.delivery-outcome-recorded"],
  input: (request) =>
    Object.freeze({
      deliveryId: request.deliveryId,
      claimDigest: request.claimDigest,
      resolution: request.resolution,
      observation: outcomeObservationInput(request),
    }),
  decide: decideOutcomeRecord,
  committed: committedOutcome,
  replay: (context, input, _commit, event) => replayOutcome(context, input, event),
  nextBlockers: (outcome) =>
    outcome.outcome.disposition === "indeterminate" ? ["landing-evidence-missing"] : [],
  body: outcomeBody,
};

// ---- rearm --------------------------------------------------------------------

interface RearmInput {
  readonly deliveryId: RearmDeliveryRequest["deliveryId"];
}

type ResultBearingTarget = Extract<
  DemandTargetTaskState,
  { readonly phase: "result-reported" | "test-result-reported" }
>;

/** 回调 id 命中某个已回报结果的当前回调即走回调分支；否则按投递 id 查找。 */
function callbackTargetOf(
  context: SliceContext,
  callbackId: string,
): Readonly<ResultBearingTarget> | null {
  const target = context.authority.loaded.aggregate.state.targetTasks.find(
    (entry): entry is ResultBearingTarget =>
      (entry.phase === "result-reported" || entry.phase === "test-result-reported") &&
      entry.currentDelivery.targetResult.callback.callbackId === callbackId,
  );
  return target ?? null;
}

/** 回调重发的许可：prompt 沿用结果事件里的回调记录，代际与时刻取自重发记录。 */
function reissuedCallback(
  context: SliceContext,
  target: Readonly<ResultBearingTarget>,
  route: Readonly<WakeflowWindowRoute>,
  prompt: string,
  reissue: Readonly<TargetResultCallbackReissue>,
): CallbackPermitOutcome {
  return Object.freeze({
    kind: "callback" as const,
    demandId: context.authority.loaded.identity.demandId,
    targetTaskId: target.targetTaskId,
    workType: target.workType === "test" ? ("test" as const) : ("implementation" as const),
    phase: target.phase,
    callbackId: reissue.callbackId,
    resultDigest: target.currentDelivery.targetResult.resultDigest,
    prompt,
    promptDigest: reissue.promptDigest,
    route,
    generation: reissue.generation,
    issuedAt: reissue.issuedAt,
  });
}

async function replayCallbackReissue(
  context: SliceContext,
  event: DemandAppendEvent<"result.callback-reissued">,
): Promise<CallbackPermitOutcome> {
  const reissue = event.data.reissue;
  const target = callbackTargetOf(context, reissue.callbackId);
  if (target === null) fail("precondition-failed", "callback-phase", "$request.deliveryId");
  const located = await loadResultEvent(context, target.currentDelivery.fence.claimId);
  const route = await loadRoute(context, reissue.controllerWindowId);
  await assertHostAssetsCurrent(context, route, "$request.deliveryId");
  return reissuedCallback(context, target, route, located.callback.portablePrompt, reissue);
}

async function loadResultEvent(context: SliceContext, claimId: WakeflowDurableId<"work-claim">) {
  const located = await context.events.targetResult(claimId);
  if (located === null) fail("precondition-failed", "result-missing", "$request.deliveryId");
  return located.event.data;
}

/** rearm 落账之前要留到提交之后的：目标换代的信封、路由、声明与时刻，或回调重发的许可。 */
type RearmPending =
  | Readonly<{
      kind: "target";
      envelope: Readonly<DeliveryEnvelope>;
      route: Readonly<WakeflowWindowRoute>;
      taken: Readonly<TakenClaim>;
      generation: number;
      now: UtcInstant;
    }>
  | Readonly<{ kind: "callback"; permit: CallbackPermitOutcome }>;

/**
 * 回调重发（§13.87 D1）：只在 silent（签发后超过静默阈值仍无落地记录）时允许；不取声明，
 * 按当前 Controller 绑定重算目标（绑定已换即旧代际作废），代际加一，上限三次。静默阈值与代际上限都是投递的
 * 那两个值（S5）：落地静默 `DELIVERY_LANDING_SILENCE_MILLISECONDS` 与声明代际上限 `MAXIMUM_WORK_CLAIM_GENERATION`。
 */
async function decideCallbackReissue(
  context: SliceContext,
  target: Readonly<ResultBearingTarget>,
  binding: Readonly<DemandAppendBinding>,
) {
  const callback = target.currentDelivery.targetResult.callback;
  if (callback.generation >= MAXIMUM_WORK_CLAIM_GENERATION) {
    rejectWith([`callback-limit:${callback.generation}`], "$request.deliveryId");
  }
  const route = await loadRoute(context, callback.controllerWindowId);
  await assertHostAssetsCurrent(context, route, "$request.deliveryId");
  const now = nowFrom(context.execution);
  const records = await sessionRecords(context, route.binding.handle.value, callback.issuedAt);
  const status = deriveTargetResultCallbackStatus({
    issuedAt: callback.issuedAt,
    promptDigest: callback.promptDigest,
    callbackId: callback.callbackId,
    landingRecords: records,
    acknowledged: false,
    now,
    silenceMilliseconds: DELIVERY_LANDING_SILENCE_MILLISECONDS,
  });
  if (status.status !== "silent") rejectWith([`callback-${status.status}`], "$request.deliveryId");
  const located = await loadResultEvent(context, target.currentDelivery.fence.claimId);
  let reissue: Readonly<TargetResultCallbackReissue>;
  try {
    reissue = createTargetResultCallbackReissue({
      targetResultId: target.currentDelivery.targetResult.targetResultId,
      callbackId: callback.callbackId,
      previousGeneration: callback.generation,
      generation: callback.generation + 1,
      controllerWindowId: callback.controllerWindowId,
      bindingId: route.binding.bindingId,
      bindingDigest: route.bindingDigest,
      promptDigest: callback.promptDigest,
      issuedAt: now,
    });
  } catch (error: unknown) {
    failRecord(error, "$request.deliveryId");
  }
  const command = Object.freeze({
    commandType: "result.reissue-callback",
    commandVersion: 1,
    eventId: deriveDurableId(
      "demand-event",
      "reissue-callback",
      context.authority.loaded.identity.demandId,
      binding.idempotencyKey,
    ),
    reissue,
  } satisfies DemandEventSourcingCommand);
  const permit = reissuedCallback(context, target, route, located.callback.portablePrompt, reissue);
  return { command, pending: { kind: "callback" as const, permit } };
}

async function decideRearm(
  context: SliceContext,
  input: RearmInput,
  binding: Readonly<DemandAppendBinding>,
  hold: DemandAppendHold,
) {
  const callbackTarget = callbackTargetOf(context, input.deliveryId);
  if (callbackTarget !== null) return decideCallbackReissue(context, callbackTarget, binding);
  const target = deliveryTargetOf(context, input.deliveryId);
  const blockers = deriveRearmBlockers({
    phase: target.phase,
    generation: target.currentDelivery.generation,
  });
  if (blockers.length > 0) rejectWith(blockers, "$request.deliveryId");
  if (!("outcome" in target.currentDelivery)) {
    fail("precondition-failed", "outcome-missing", "$request.deliveryId");
  }
  const currentOutcome: Readonly<DemandDeliveryOutcomeSummary> = target.currentDelivery.outcome;
  const current: Readonly<DemandCurrentDeliveryBase> = target.currentDelivery;
  const envelope = await loadEnvelope(context, input.deliveryId);
  const route = await loadRoute(context, envelope.route.windowId);
  // 与 prepare 同一前置：换代也是发出许可，取声明之前先核对本宿主资产（W16）。
  await assertHostAssetsCurrent(context, route, "$request.deliveryId");
  if (route.binding.bindingId !== envelope.route.bindingId) {
    fail("precondition-failed", "binding-changed", "$request.deliveryId");
  }
  // 同样的签发前置：窗口换成了别的对话，重发的 prompt 也只会落进使用者的那一段（L37）。
  await assertWindowNotSwitched(context, route, "$request.deliveryId");
  const demandId = context.authority.loaded.identity.demandId;
  const claimId = deriveWorkClaimId("rearm-delivery", demandId, binding.idempotencyKey);
  const now = nowFrom(context.execution);
  const generation = current.generation + 1;
  const taken = await takeClaim(
    context,
    route,
    { demandId, targetTaskId: target.targetTaskId, deliveryId: envelope.deliveryId, generation },
    claimId,
    now,
  );
  // 与 prepare 同一规则：没有提交就只回滚本次新建的声明，延后回收的孤儿不动。
  if (taken.created) hold(() => releaseQuietly(context, taken.claim));
  let rearm: Readonly<DeliveryRearm>;
  try {
    rearm = createDeliveryRearm({
      deliveryId: envelope.deliveryId,
      previousGeneration: current.generation,
      generation,
      previousFence: { claimId: current.fence.claimId, claimDigest: current.fence.claimDigest },
      rejectedOutcomeDigest: currentOutcome.outcomeDigest,
      fence: {
        claimId: taken.claim.claimId,
        claimDigest: taken.claim.claimDigest,
        expectedStreamRevision: binding.expectedStreamRevision,
      },
      rearmedAt: now,
    });
  } catch (error: unknown) {
    failRecord(error, "$request.deliveryId");
  }
  const command = Object.freeze({
    commandType: "delivery.rearm-delivery",
    commandVersion: 1,
    eventId: deriveDurableId("demand-event", "rearm-delivery", demandId, binding.idempotencyKey),
    rearm,
  } satisfies DemandEventSourcingCommand);
  return {
    command,
    pending: { kind: "target" as const, envelope, route, taken, generation, now },
  };
}

/** `wakeflow_rearm_delivery` 的规格；登记在本切片的 `tool.ts`。 */
export const REARM_DELIVERY_SPEC: DemandAppendToolSpec<
  RearmDeliveryRequest,
  RearmInput,
  RearmPending,
  RearmOutcome,
  "delivery.delivery-rearmed" | "result.callback-reissued"
> = {
  kind: "WakeflowRearmDeliveryResult",
  schemaVersion: WAKEFLOW_DELIVERY_PUBLIC_SCHEMA_VERSION,
  committedStatus: "rearmed",
  eventTypes: ["delivery.delivery-rearmed", "result.callback-reissued"],
  input: (request) => Object.freeze({ deliveryId: request.deliveryId }),
  decide: decideRearm,
  committed: async (context, pending, commit) => {
    if (pending.kind === "callback") return pending.permit;
    const { envelope, route, taken, generation, now } = pending;
    await settleClaim(context, taken);
    return issuedPermit(envelope, route, generation, taken.claim, now, commit);
  },
  replay: (context, _input, commit, event) =>
    event.eventType === "result.callback-reissued"
      ? replayCallbackReissue(context, event)
      : replayPermit(context, commit, event),
  settle: materializedPermit,
  body: rearmBody,
};
