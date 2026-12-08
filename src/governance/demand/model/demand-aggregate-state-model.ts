import type { WakeflowDemandAggregateState as DemandAggregateStateWire } from "../../../contracts/generated/governance/demand/demand-aggregate-state.generated.js";
import type { WakeflowDurableId } from "../../../contracts/identity/wakeflow-durable-id.js";
import type { EvidenceKind } from "../../../contracts/vocabulary/evidence-kinds.js";
import { isClosedTestGenerationPhase } from "../../../contracts/vocabulary/wakeflow-target-phases.js";
import type { Sha256Digest } from "../../../foundation/crypto/sha256.js";
import { type Fail, failWith, ModuleError } from "../../../foundation/error/module-error.js";
import type { UtcInstant } from "../../../foundation/time/utc-instant.js";
import type { WakeflowWindowHostBindingId } from "../../../contracts/identity/wakeflow-window-host-binding-id.js";
import type { WakeflowHostId } from "../../../contracts/vocabulary/wakeflow-host-id.js";
import type {
  DeliveryDisposition,
  DeliveryEvidenceKind,
  DeliveryReadbackStatus,
} from "../../delivery/delivery-outcome.js";
import type { TargetResult } from "../../result/target-result.js";
import type { ControllerImplementationReviewDecision } from "../../review/controller-implementation-review-decision.js";
import type { ControllerTestReviewDecision } from "../../review/controller-test-review-decision.js";
import type { TaskPackageCommitExpectation } from "../../tasking/task-package.js";
import type { TestExecutionAttempt } from "../../testing/test-execution-attempt.js";
import type { RequirementLineageReference } from "../../ledger/requirement-lineage.js";

/**
 * Wakeflow Governance / Demand Model / Aggregate Model：聚合状态的形状：每个阶段的目标状态、投递与结果的摘要、聚合错误。只有类型、错误与两个不读状态以外任何东西的小函数。
 *
 * 本状态不保存事件流修订号、事件尾部、身份/权威关系摘要或更新时间；这些事实
 * 属于事件溯源的持久化封装或快照。`authorityDigest` 让纯 Decider 能验证新任务绑定
 * publication 时冻结的 Authority；`targetTasks` 只保存调度前真正需要的最小摘要，
 * 完整 TaskPackage、Delivery Envelope、Delivery Outcome、Delivery Rearm、TargetResult
 * 与 Controller Review Decision 仍属于事件数据；状态只保存当前 Delivery（含围栏与
 * 结局摘要）、Result（含 wake-controller 回调的当前代际）和 Review 的最小摘要，工作声明
 * 本身在内核的共享协调根。测试合同在 test 任务包里；已经
 * 观察到产品缺陷的旧Test Target继续作为历史代际保留自己的attempt、Result与
 * Decision；合同被换掉的旧Test Target（1.4.11 B4）同样作为历史代际保留。`managedEvidence`只在首个Evidence
 * Event后出现，且只保存Manifest与payload 的精确selector；完整Manifest仍由Event拥有。`pendingTestRetest`只记录
 * 尚待创建的一代复测——产品缺陷修复之后的，或使用者选了换合同之后的——不复制完整Authorization、回答或事件
 * 历史。Pod归属记录在Demand身份 （identity.podId）里，不在聚合状态里。
 *
 * 聚合按关注点分在六个模块里（open-items L5，gate-log §13.255）：形状与错误（model，本模块）、准入与归一
 * （wire）、投递（delivery）、结果（result）、评审（review）、Demand 自己的转移（lifecycle）。依赖只有一个
 * 方向——model ← wire ← 其余四个。没有总入口：每个名字从声明它的模块导入（1.4.5 主题 D 批 1）。
 */

export const DEMAND_AGGREGATE_STATE_ARTIFACT_KIND = "wakeflow-demand-aggregate-state" as const;

export const DEMAND_AGGREGATE_STATE_SCHEMA_VERSION = 1 as const;

export type DemandLifecycle = "active" | "cancelled" | "completed";

interface DemandImplementationTargetTaskStateBase {
  readonly targetTaskId: WakeflowDurableId<"target-task">;
  readonly taskPackageId: WakeflowDurableId<"task-package">;
  readonly taskPackageDigest: Sha256Digest;
  /** 旧implementation状态不写入判别字段，以保持已有Event的state digest。 */
  readonly workType?: never;
  readonly repositoryId: WakeflowDurableId<"repository">;
  readonly windowId: WakeflowDurableId<"window">;
  readonly commitExpectation: TaskPackageCommitExpectation;
  readonly acceptanceAnchorIds: readonly string[];
  /** 已被评审判为 rework 的次数；从未 rework 的目标不写入，保持既有 state digest。 */
  readonly reworkCount?: number;
  /** 评审前被 `supersedes` 导入取代的结果（R5）；从未取代的目标不写入，保持既有 state digest。 */
  readonly supersededTargetResultIds?: readonly WakeflowDurableId<"target-result">[];
}

export interface DemandPlannedTargetTaskState extends DemandImplementationTargetTaskStateBase {
  readonly phase: "planned";
}

export interface DemandDeliveryFenceSummary {
  readonly claimId: WakeflowDurableId<"work-claim">;
  readonly claimDigest: Sha256Digest;
  readonly streamRevision: number;
}

/** 当前投递的最小摘要：信封身份、代际、绑定代际与围栏；prompt 全文留在事件里。 */
export interface DemandCurrentDeliveryBase {
  readonly deliveryId: WakeflowDurableId<"target-delivery">;
  readonly envelopeDigest: Sha256Digest;
  readonly promptDigest: Sha256Digest;
  readonly generation: number;
  readonly hostId: WakeflowHostId;
  readonly bindingId: WakeflowWindowHostBindingId;
  readonly fence: Readonly<DemandDeliveryFenceSummary>;
}

export interface DemandDeliveryPreparedTargetTaskState
  extends DemandImplementationTargetTaskStateBase {
  readonly phase: "delivery-prepared";
  readonly currentDelivery: Readonly<DemandCurrentDeliveryBase>;
}

export interface DemandDeliveryOutcomeSummary {
  readonly outcomeDigest: Sha256Digest;
  readonly disposition: DeliveryDisposition;
  readonly evidenceKind: DeliveryEvidenceKind;
  readonly readbackStatus: DeliveryReadbackStatus;
  readonly claimHandling: "retain" | "release-authorized";
  readonly observedAt: UtcInstant;
}

interface DemandObservedHostEffectTargetTaskStateBase
  extends DemandImplementationTargetTaskStateBase {
  readonly currentDelivery: Readonly<
    DemandCurrentDeliveryBase & {
      readonly outcome: Readonly<DemandDeliveryOutcomeSummary>;
    }
  >;
}

export interface DemandHostEffectAcceptedTargetTaskState
  extends DemandObservedHostEffectTargetTaskStateBase {
  readonly phase: "host-effect-accepted";
}

export interface DemandHostEffectIndeterminateTargetTaskState
  extends DemandObservedHostEffectTargetTaskStateBase {
  readonly phase: "host-effect-indeterminate";
}

export interface DemandHostEffectRejectedTargetTaskState
  extends DemandObservedHostEffectTargetTaskStateBase {
  readonly phase: "host-effect-rejected";
}

/** 结果回调的当前代际：落地由读侧从 Controller 会话记录派生，这里只记签发事实。 */
export interface DemandTargetResultCallbackSummary {
  readonly callbackId: WakeflowDurableId<"target-delivery">;
  readonly generation: number;
  readonly promptDigest: Sha256Digest;
  readonly issuedAt: UtcInstant;
  readonly controllerWindowId: WakeflowDurableId<"window">;
  readonly bindingId: WakeflowWindowHostBindingId;
}

export interface DemandTargetResultSummary {
  readonly targetResultId: WakeflowDurableId<"target-result">;
  readonly resultDigest: Sha256Digest;
  readonly outcome: TargetResult["report"]["outcome"];
  readonly reportedAt: UtcInstant;
  readonly claimHandling: "release-authorized";
  readonly callback: Readonly<DemandTargetResultCallbackSummary>;
}

export interface DemandResultReportedTargetTaskState
  extends DemandImplementationTargetTaskStateBase {
  readonly phase: "result-reported";
  readonly currentDelivery: Readonly<
    DemandCurrentDeliveryBase & {
      readonly outcome: Readonly<DemandDeliveryOutcomeSummary>;
      readonly targetResult: Readonly<DemandTargetResultSummary>;
    }
  >;
}

export interface DemandTargetReviewDecisionSummary {
  readonly targetReviewDecisionId: WakeflowDurableId<"target-review-decision">;
  readonly decisionDigest: Sha256Digest;
  readonly decision: ControllerImplementationReviewDecision["decision"];
  readonly controllerWindowId: WakeflowDurableId<"window">;
  readonly decidedAt: UtcInstant;
}

interface DemandReviewedTargetTaskStateBase extends DemandImplementationTargetTaskStateBase {
  readonly currentDelivery: Readonly<
    DemandCurrentDeliveryBase & {
      readonly outcome: Readonly<DemandDeliveryOutcomeSummary>;
      readonly targetResult: Readonly<DemandTargetResultSummary>;
      readonly reviewDecision: Readonly<DemandTargetReviewDecisionSummary>;
    }
  >;
}

export interface DemandAcceptedTargetTaskState extends DemandReviewedTargetTaskStateBase {
  readonly phase: "accepted";
}

export interface DemandProductDefectRemediationSummary {
  readonly productDefectRemediationId: WakeflowDurableId<"product-defect-remediation">;
  readonly authorizationDigest: Sha256Digest;
  readonly testReviewDecisionId: WakeflowDurableId<"target-review-decision">;
  readonly testReviewDecisionDigest: Sha256Digest;
  readonly failedStepIds: readonly [string, ...string[]];
  readonly correctionObjective: string;
  readonly authorizedAt: UtcInstant;
}

export interface DemandProductDefectReworkRequestedTargetTaskState
  extends DemandReviewedTargetTaskStateBase {
  readonly phase: "product-defect-rework-requested";
  readonly productDefectRemediation: Readonly<DemandProductDefectRemediationSummary>;
}

export interface DemandReworkRequestedTargetTaskState extends DemandReviewedTargetTaskStateBase {
  readonly phase: "rework-requested";
}

/** 实现评审升级给用户；用户回答后由 Controller 带 resumption 再决定（§13.87 D4）。 */
export interface DemandEscalatedTargetTaskState extends DemandReviewedTargetTaskStateBase {
  readonly phase: "escalated";
}

export interface DemandReviewBlockedTargetTaskState extends DemandReviewedTargetTaskStateBase {
  readonly phase: "review-blocked";
}

/** 被替代的实现目标：终态，不再参与路由、完成与仓库独占；历史在事件流里。 */
export interface DemandSupersededTargetTaskState extends DemandImplementationTargetTaskStateBase {
  readonly phase: "superseded";
  readonly supersededByTargetTaskId: WakeflowDurableId<"target-task">;
}

export type DemandReviewedTargetPhase =
  | DemandAcceptedTargetTaskState["phase"]
  | DemandReworkRequestedTargetTaskState["phase"]
  | DemandEscalatedTargetTaskState["phase"]
  | DemandReviewBlockedTargetTaskState["phase"];

export type DemandTargetTaskState =
  | DemandPlannedTargetTaskState
  | DemandDeliveryPreparedTargetTaskState
  | DemandHostEffectAcceptedTargetTaskState
  | DemandHostEffectIndeterminateTargetTaskState
  | DemandHostEffectRejectedTargetTaskState
  | DemandResultReportedTargetTaskState
  | DemandAcceptedTargetTaskState
  | DemandProductDefectReworkRequestedTargetTaskState
  | DemandReworkRequestedTargetTaskState
  | DemandEscalatedTargetTaskState
  | DemandReviewBlockedTargetTaskState
  | DemandSupersededTargetTaskState
  | DemandTestPlannedTargetTaskState
  | DemandTestDeliveryPreparedTargetTaskState
  | DemandTestHostEffectAcceptedTargetTaskState
  | DemandTestHostEffectIndeterminateTargetTaskState
  | DemandTestHostEffectRejectedTargetTaskState
  | DemandTestResultReportedTargetTaskState
  | DemandTestAcceptedTargetTaskState
  | DemandTestAnotherAttemptRequestedTargetTaskState
  | DemandTestProductDefectTargetTaskState
  | DemandTestReviewBlockedTargetTaskState
  | DemandTestEscalatedTargetTaskState
  | DemandTestHarnessDefectTargetTaskState
  | DemandTestContractReplacedTargetTaskState;

/** 带投递的目标：规划之后、被替代之前的每个阶段都有 `currentDelivery`。 */
export type DeliveryBearingTarget = Exclude<
  DemandTargetTaskState,
  { readonly phase: "planned" | "superseded" }
>;

/** 当前投递是 `deliveryId` 的那个目标；没有或不止一个都是 null，由调用方说出自己的 `not-found`。 */
export function deliveryBearingTargetOf(
  state: Readonly<{ readonly targetTasks: readonly Readonly<DemandTargetTaskState>[] }>,
  deliveryId: string,
): Readonly<DeliveryBearingTarget> | null {
  const candidates = state.targetTasks.filter(
    (entry): entry is DeliveryBearingTarget =>
      entry.phase !== "planned" &&
      entry.phase !== "superseded" &&
      entry.currentDelivery.deliveryId === deliveryId,
  );
  return candidates.length === 1 ? (candidates[0] ?? null) : null;
}

interface DemandTestTargetTaskStateBase {
  readonly targetTaskId: WakeflowDurableId<"target-task">;
  readonly taskPackageId: WakeflowDurableId<"task-package">;
  readonly taskPackageDigest: Sha256Digest;
  readonly workType: "test";
  readonly windowId: WakeflowDurableId<"window">;
  /** 评审前被 `supersedes` 导入取代的结果（R5）；从未取代的目标不写入。 */
  readonly supersededTargetResultIds?: readonly WakeflowDurableId<"target-result">[];
}

export interface DemandTestPlannedTargetTaskState extends DemandTestTargetTaskStateBase {
  readonly phase: "planned";
}

export interface DemandTestAttemptDeliverySummary {
  readonly deliveryId: WakeflowDurableId<"target-delivery">;
  readonly envelopeDigest: Sha256Digest;
  readonly preparedAt: UtcInstant;
}

export interface DemandTestAttemptState {
  readonly attempt: Readonly<TestExecutionAttempt>;
  readonly delivery: Readonly<DemandTestAttemptDeliverySummary>;
}

export type DemandTestAttemptLineage = readonly [
  Readonly<DemandTestAttemptState>,
  ...Readonly<DemandTestAttemptState>[],
];

/** 谱系是非空元组，最后一项必然存在；`Array.prototype.at` 不做元组推断，所以在这里收窄一次。 */
export function lastTestAttempt(
  lineage: DemandTestAttemptLineage,
): Readonly<DemandTestAttemptState> {
  return lineage[lineage.length - 1] ?? lineage[0];
}

export interface DemandTestCurrentDeliveryBase extends DemandCurrentDeliveryBase {
  readonly testAttemptId: WakeflowDurableId<"test-attempt">;
}

export interface DemandTestDeliveryPreparedTargetTaskState extends DemandTestTargetTaskStateBase {
  readonly phase: "test-delivery-prepared";
  readonly currentDelivery: Readonly<DemandTestCurrentDeliveryBase>;
  readonly testAttempts: DemandTestAttemptLineage;
}

interface DemandTestObservedHostEffectTargetTaskStateBase extends DemandTestTargetTaskStateBase {
  readonly currentDelivery: Readonly<
    DemandTestCurrentDeliveryBase & {
      readonly outcome: Readonly<DemandDeliveryOutcomeSummary>;
    }
  >;
  readonly testAttempts: DemandTestAttemptLineage;
}

export interface DemandTestHostEffectAcceptedTargetTaskState
  extends DemandTestObservedHostEffectTargetTaskStateBase {
  readonly phase: "test-host-effect-accepted";
}

export interface DemandTestHostEffectIndeterminateTargetTaskState
  extends DemandTestObservedHostEffectTargetTaskStateBase {
  readonly phase: "test-host-effect-indeterminate";
}

export interface DemandTestHostEffectRejectedTargetTaskState
  extends DemandTestObservedHostEffectTargetTaskStateBase {
  readonly phase: "test-host-effect-rejected";
}

export interface DemandTestResultReportedTargetTaskState
  extends DemandTestObservedHostEffectTargetTaskStateBase {
  readonly phase: "test-result-reported";
  readonly currentDelivery: Readonly<
    DemandTestCurrentDeliveryBase & {
      readonly outcome: Readonly<DemandDeliveryOutcomeSummary>;
      readonly targetResult: Readonly<DemandTargetResultSummary>;
    }
  >;
}

export interface DemandTestReviewDecisionSummary {
  readonly targetReviewDecisionId: WakeflowDurableId<"target-review-decision">;
  readonly decisionDigest: Sha256Digest;
  readonly decision: ControllerTestReviewDecision["decision"];
  readonly controllerWindowId: WakeflowDurableId<"window">;
  readonly decidedAt: UtcInstant;
}

interface DemandTestReviewedTargetTaskStateBase
  extends DemandTestObservedHostEffectTargetTaskStateBase {
  readonly currentDelivery: Readonly<
    DemandTestCurrentDeliveryBase & {
      readonly outcome: Readonly<DemandDeliveryOutcomeSummary>;
      readonly targetResult: Readonly<DemandTargetResultSummary>;
      readonly reviewDecision: Readonly<DemandTestReviewDecisionSummary>;
    }
  >;
}

export interface DemandTestAcceptedTargetTaskState extends DemandTestReviewedTargetTaskStateBase {
  readonly phase: "test-accepted";
}

export interface DemandTestAnotherAttemptRequestedTargetTaskState
  extends DemandTestReviewedTargetTaskStateBase {
  readonly phase: "test-another-attempt-requested";
}

export interface DemandTestProductDefectTargetTaskState
  extends DemandTestReviewedTargetTaskStateBase {
  readonly phase: "test-product-defect";
}

export interface DemandTestReviewBlockedTargetTaskState
  extends DemandTestReviewedTargetTaskStateBase {
  readonly phase: "test-review-blocked";
}

/** 测试评审 `escalate{needs-decision}`：升级给用户，回答后带 resumption 再决定。 */
export interface DemandTestEscalatedTargetTaskState extends DemandTestReviewedTargetTaskStateBase {
  readonly phase: "test-escalated";
}

/**
 * 测试评审 `escalate{harness-defect}`（1.4.11 B4）：合同里点名的步骤本身错了，升级给用户，选项是 Wakeflow 给的
 * 换合同 / 照旧。照旧之后带 resumption 再决定；换合同时这一代收尾为 `test-contract-replaced`。状态不带升级分类，
 * 所以这一种升级要有自己的阶段，归约才认得出该核对哪个记号。
 */
export interface DemandTestHarnessDefectTargetTaskState
  extends DemandTestReviewedTargetTaskStateBase {
  readonly phase: "test-harness-defect";
}

/** 使用者选了换合同的那一代（1.4.11 B4）：收尾，历史留在状态里；下一代由待复测授权的替换合同接管。 */
export interface DemandTestContractReplacedTargetTaskState
  extends DemandTestReviewedTargetTaskStateBase {
  readonly phase: "test-contract-replaced";
}

export interface DemandAggregateState {
  readonly artifactKind: typeof DEMAND_AGGREGATE_STATE_ARTIFACT_KIND;
  readonly schemaVersion: typeof DEMAND_AGGREGATE_STATE_SCHEMA_VERSION;
  readonly demandId: WakeflowDurableId<"demand">;
  readonly authorityDigest: Sha256Digest;
  readonly lifecycle: DemandLifecycle;
  readonly targetTasks: readonly Readonly<DemandTargetTaskState>[];
  /** 已由Event记录的Managed Evidence最小selector；完整Manifest不复制到Aggregate。 */
  readonly managedEvidence?: readonly Readonly<DemandManagedEvidenceSummary>[];
  /** 已获授权、尚未由 retest 谱系的 test 任务包消费的一次复测：产品缺陷修复之后的，或合同替换的。 */
  readonly pendingTestRetest?: Readonly<DemandPendingTestRetest>;
  /** 一次尚未得到用户回答的升级；存在时路由为 awaiting-decision（ADR-0012 D5）。 */
  readonly awaitingDecision?: Readonly<DemandAwaitingDecision>;
  /** 最近一次从归档重开的续接谱系；`planningRequired` 直到新任务包规划完成。 */
  readonly continuation?: Readonly<DemandContinuationState>;
  /**
   * 历次 requirement-supplement 续接并入的 supplement 需求包（Q7 裁决），按并入顺序。它们的验收标准与源需求的
   * 一起构成验收全集；没有并入过时不写入，既有 state digest 不变。
   */
  readonly supplements?: readonly Readonly<DemandSupplementPackage>[];
}

/** 并入 Demand 的一个 supplement 需求包：标识、Ledger 记录引用与记录摘要（与源需求的谱系引用同形）。 */
export type DemandSupplementPackage = Pick<
  RequirementLineageReference,
  "requirementId" | "recordRef" | "recordDigest"
>;

export interface DemandAwaitingDecision {
  readonly escalationEventId: WakeflowDurableId<"demand-event">;
  readonly issue: string;
  readonly source: NonNullable<DemandAggregateStateWire["awaitingDecision"]>["source"];
}

export type DemandContinuationKind = "optimization" | "requirement-supplement" | "verified-bug";

export interface DemandContinuationState {
  readonly eventId: WakeflowDurableId<"demand-event">;
  readonly kind: DemandContinuationKind;
  readonly planningRequired: boolean;
  /** 续接那一刻已存在的 test 目标：上一轮的历史，不再算未终结或当前的测试代际。 */
  readonly historicalTestTargetIds?: readonly WakeflowDurableId<"target-task">[];
}

/** 当前测试代际的 test 目标：排除续接前留下的历史 test 目标。 */
export function currentTestTargetsOf(
  state: Readonly<{
    readonly targetTasks: readonly Readonly<DemandTargetTaskState>[];
    readonly continuation?: Readonly<DemandContinuationState> | undefined;
  }>,
): readonly Readonly<DemandTargetTaskState>[] {
  const historical = state.continuation?.historicalTestTargetIds ?? [];
  return state.targetTasks.filter(
    (target) => target.workType === "test" && !historical.includes(target.targetTaskId),
  );
}

/**
 * 实现规划仍被接纳：没有待消费的复测，当前测试代际里也没有 test 目标——测试一旦开始，这一代不再接受新的实现包。
 * 聚合的规划转换与 Controller 路由的规划缺口读这同一条（tasking 的准入另按目标逐条点名同样的两件事）。
 */
export function implementationPlanningAdmitted(
  state: Readonly<{
    readonly targetTasks: readonly Readonly<DemandTargetTaskState>[];
    readonly continuation?: Readonly<DemandContinuationState> | undefined;
    readonly pendingTestRetest?: Readonly<DemandPendingTestRetest> | undefined;
  }>,
): boolean {
  return state.pendingTestRetest === undefined && currentTestTargetsOf(state).length === 0;
}

/**
 * Demand 当前的目标：没有被替换的实现目标，加上当前测试代际里没有收尾的 test 目标（产品缺陷修复或合同替换收掉的
 * 代际不算，`isClosedTestGenerationPhase`）。验收覆盖（只数其中已接受的）、required-evidence 门与完成的转换
 * 读的是这同一份：后来的记录替换掉的包不再算数（1.4.11 B7b）。
 */
export function currentTargetsOf(
  state: Readonly<{
    readonly targetTasks: readonly Readonly<DemandTargetTaskState>[];
    readonly continuation?: Readonly<DemandContinuationState> | undefined;
  }>,
): readonly Readonly<DemandTargetTaskState>[] {
  return Object.freeze([
    ...state.targetTasks.filter(
      (target) => target.workType !== "test" && target.phase !== "superseded",
    ),
    ...currentTestTargetsOf(state).filter((target) => !isClosedTestGenerationPhase(target.phase)),
  ]);
}

export interface DemandManagedEvidenceSummary {
  readonly evidenceId: WakeflowDurableId<"evidence">;
  readonly kind: EvidenceKind;
  readonly manifestDigest: Sha256Digest;
  readonly payloadArtifactDigest: Sha256Digest;
}

interface DemandPendingTestRetestBase {
  readonly previousTestTarget: Readonly<{
    readonly targetTaskId: WakeflowDurableId<"target-task">;
    readonly taskPackageId: WakeflowDurableId<"task-package">;
    readonly taskPackageDigest: Sha256Digest;
  }>;
  readonly testReviewDecision: Readonly<{
    readonly targetReviewDecisionId: WakeflowDurableId<"target-review-decision">;
    readonly decisionDigest: Sha256Digest;
  }>;
}

/** 产品缺陷修复之后的复测：由 Controller 的缺陷修复授权写下。 */
export interface DemandProductDefectPendingTestRetest extends DemandPendingTestRetestBase {
  readonly kind: "product-defect-retest";
  readonly productDefectRemediation: Readonly<{
    readonly productDefectRemediationId: WakeflowDurableId<"product-defect-remediation">;
    readonly authorizationDigest: Sha256Digest;
  }>;
}

/**
 * 合同替换（1.4.11 B4）：只由记下 `replace-test-contract` 的那次回答写下，引用那次升级与回答的事件；不复制回答
 * 正文，点名的步骤在那份评审决定里。
 */
export interface DemandContractReplacementPendingTestRetest extends DemandPendingTestRetestBase {
  readonly kind: "test-contract-replacement";
  readonly userDecision: Readonly<{
    readonly escalationEventId: WakeflowDurableId<"demand-event">;
    readonly decisionEventId: WakeflowDurableId<"demand-event">;
  }>;
}

export type DemandPendingTestRetest =
  | DemandProductDefectPendingTestRetest
  | DemandContractReplacementPendingTestRetest;

export type DemandAggregateStateErrorReason = "schema" | "relation" | "transition";

class DemandAggregateStateError extends ModuleError<DemandAggregateStateErrorReason> {
  static override readonly code = "wakeflow-demand-aggregate-state";
}

export const fail: Fail<DemandAggregateStateErrorReason> = failWith(DemandAggregateStateError);
