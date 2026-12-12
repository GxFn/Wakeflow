import type { WakeflowDurableId } from "../../../contracts/identity/wakeflow-durable-id.js";
import {
  type WakeflowRearmableTargetPhase,
  type WakeflowTargetPrepareAdmission,
  wakeflowOutcomeRecording,
  wakeflowPrepareReplacesCurrentEnvelope,
  wakeflowRearmablePhase,
  wakeflowTargetPhaseAdmission,
} from "../../../contracts/vocabulary/wakeflow-target-phases.js";
import { computeCanonicalJsonSha256Digest } from "../../../foundation/crypto/canonical-json-sha256.js";
import type { WakeflowWindowHostBindingId } from "../../../contracts/identity/wakeflow-window-host-binding-id.js";
import { type DeliveryEnvelope, deliveryPurpose } from "../../delivery/delivery-envelope.js";
import type { DeliveryDisposition, DeliveryOutcome } from "../../delivery/delivery-outcome.js";
import { DELIVERY_REARM_LIMIT, type DeliveryRearm } from "../../delivery/delivery-rearm.js";
import {
  assertRerunTestExecutionAttemptFollows,
  type TestExecutionAttempt,
} from "../../testing/test-execution-attempt.js";
import {
  type DemandAggregateState,
  type DemandCurrentDeliveryBase,
  type DemandDeliveryOutcomeSummary,
  type DemandPlannedTargetTaskState,
  type DemandSupersededTargetTaskState,
  type DemandTargetTaskState,
  type DemandTestAttemptDeliverySummary,
  type DemandTestCurrentDeliveryBase,
  type DemandTestDeliveryPreparedTargetTaskState,
  type DemandTestHostEffectAcceptedTargetTaskState,
  type DemandTestHostEffectIndeterminateTargetTaskState,
  type DemandTestHostEffectRejectedTargetTaskState,
  type DemandTestPlannedTargetTaskState,
  fail,
  lastTestAttempt,
} from "./demand-aggregate-state-model.js";
import { parseDemandAggregateState, TEST_ATTEMPT_LIMIT } from "./demand-aggregate-state-wire.js";

/**
 * Wakeflow Governance / Demand Model / Aggregate Delivery：投递的三个转移：准备（含返工、产品缺陷修复与测试尝试的各自前提）、记录结局、rearm。
 *
 * 聚合按关注点分出来的一段（open-items L5，gate-log §13.255）；六个模块的分工与依赖方向写在
 * `demand-aggregate-state-model.ts`，每个名字从声明它的模块导入。
 */

type DeliveryBearingTargetTaskState = Exclude<
  DemandTargetTaskState,
  DemandPlannedTargetTaskState | DemandTestPlannedTargetTaskState | DemandSupersededTargetTaskState
>;

function deliveryBearingTargets(
  current: Readonly<DemandAggregateState>,
): readonly Readonly<DeliveryBearingTargetTaskState>[] {
  return current.targetTasks.filter(
    (entry): entry is Readonly<DeliveryBearingTargetTaskState> =>
      entry.phase !== "planned" && entry.phase !== "superseded",
  );
}

function currentDeliveryOf(
  envelope: Readonly<DeliveryEnvelope>,
  generation: number,
): Readonly<DemandCurrentDeliveryBase> {
  return Object.freeze({
    deliveryId: envelope.deliveryId,
    envelopeDigest: envelope.envelopeDigest,
    promptDigest: envelope.promptDigest,
    generation,
    hostId: envelope.route.hostId,
    bindingId: envelope.route.bindingId,
    fence: Object.freeze({
      claimId: envelope.fence.claimId,
      claimDigest: envelope.fence.claimDigest,
      streamRevision: envelope.fence.expectedStreamRevision + 1,
    }),
  });
}

function assertClaimUnused(
  current: Readonly<DemandAggregateState>,
  claimId: WakeflowDurableId<"work-claim">,
): void {
  if (
    deliveryBearingTargets(current).some((entry) => entry.currentDelivery.fence.claimId === claimId)
  ) {
    fail("transition", "$/targetTasks");
  }
}

/**
 * 当前投递签发给的不是窗口现在的绑定：窗口在这份投递签发之后被替换过（1.4.12 E1a）。新信封能不能取代当前这份、
 * 投递切片准备时读路由的 `bindingReplaced`、窗口判断找等一份新信封的目标（E3c，H40），都是这一个比较。
 */
export function deliveryIssuedToAnotherBinding(
  current: Readonly<Pick<DemandCurrentDeliveryBase, "bindingId">>,
  bindingId: string,
): boolean {
  return current.bindingId !== bindingId;
}

/**
 * 当前投递签发给的不是 `bindingId`（窗口在那之后换绑了），这一阶段的当前信封能被签发给 `bindingId` 的新信封取代：
 * 投递还在飞（`after-binding-replaced`：结局再也记不下；先前那个窗口的结果在新的准备取代这份信封之前仍导入得进来
 * ——所以换绑不是来自 inspect 的步骤时，文本先问使用者），或发送前被拒（`after-rearm-exhausted`：rearm 要原来的
 * 绑定，拒绝 `binding-changed`）。准备的准入（`currentEnvelopeReplaceable`）与窗口判断找等新信封的目标
 * （`targetAwaitingNewEnvelope`，1.4.12 E3c，H40）是这同一个判断：判断点名的准备，准入必收；准入收的，判断必点名。
 */
function envelopeReplaceableAfterBindingChange(
  admission: WakeflowTargetPrepareAdmission | undefined,
  current: Readonly<Pick<DemandCurrentDeliveryBase, "bindingId">>,
  bindingId: string,
): boolean {
  return (
    deliveryIssuedToAnotherBinding(current, bindingId) &&
    (admission === "after-rearm-exhausted" || admission === "after-binding-replaced")
  );
}

/**
 * 这个窗口上等一份新信封的目标（1.4.12 E3c，H40）：当前投递签发给了窗口先前的绑定，而准备的准入换得掉它
 * （`envelopeReplaceableAfterBindingChange`：还在飞，或发送前被拒），即放掉认领或撤回、重开并换绑之后步骤停下了。
 * 没有为 null；有几个时取最先规划的那个（各自要准备，一次一个）。
 */
export function targetAwaitingNewEnvelope(
  state: Readonly<Pick<DemandAggregateState, "targetTasks">>,
  windowId: string,
  bindingId: string,
): Readonly<DeliveryBearingTargetTaskState> | null {
  return (
    state.targetTasks.find(
      (entry): entry is Readonly<DeliveryBearingTargetTaskState> =>
        entry.windowId === windowId &&
        entry.phase !== "planned" &&
        entry.phase !== "superseded" &&
        envelopeReplaceableAfterBindingChange(
          wakeflowTargetPhaseAdmission(
            entry.workType === "test" ? "test" : "implementation",
            entry.phase,
          )?.prepare,
          entry.currentDelivery,
          bindingId,
        ),
    ) ?? null
  );
}

/**
 * 当前信封何时可以被一份新信封取代：新信封绑定的窗口绑定不是当前信封的那一个——窗口在那之后被替换过，那份信封
 * 再也 rearm 不了（rearm 拒绝 `binding-changed`），投递还在飞的也再记不下结局（1.4.12 E1a）；发送前被拒的
 * 另有一条：rearm 已经用尽。只认代际时，窗口一被替换目标就既不能重签也不能重新准备（1.3.0 终验的桌面一轮）。
 */
function currentEnvelopeReplaceable(
  admission: WakeflowTargetPrepareAdmission | undefined,
  current: Readonly<Pick<DemandCurrentDeliveryBase, "generation" | "bindingId">>,
  replacementBindingId: WakeflowWindowHostBindingId,
): boolean {
  if (deliveryIssuedToAnotherBinding(current, replacementBindingId)) {
    return envelopeReplaceableAfterBindingChange(admission, current, replacementBindingId);
  }
  return admission === "after-rearm-exhausted" && current.generation > DELIVERY_REARM_LIMIT;
}

/** 测试目标里新信封换掉当前这份的那几个阶段的状态（rearm 用尽，或窗口已换绑）。 */
type ReplaceableTestTargetState =
  | DemandTestDeliveryPreparedTargetTaskState
  | DemandTestHostEffectAcceptedTargetTaskState
  | DemandTestHostEffectIndeterminateTargetTaskState
  | DemandTestHostEffectRejectedTargetTaskState;

function isReplaceableTestTarget(
  target: Readonly<DemandTargetTaskState>,
): target is Readonly<ReplaceableTestTargetState> {
  return (
    target.workType === "test" &&
    "testAttempts" in target &&
    wakeflowPrepareReplacesCurrentEnvelope("test", target.phase)
  );
}

/** `delivery.delivery-prepared.v1` 使用的纯状态转换：实现与 test 两类目标共用。 */
/**
 * rearm 用尽（或窗口已被替换）的测试投递换新信封：同一次尝试原样重发，只替换这次尝试的投递摘要；
 * 被换掉的投递没有带回结果（发送前被拒，或持有它的会话不在了），所以不产生新的尝试序号。
 */
function replaceTestAttemptDelivery(
  current: Readonly<DemandAggregateState>,
  target: Readonly<ReplaceableTestTargetState>,
  attempt: Readonly<TestExecutionAttempt>,
  replacement: Readonly<{
    readonly currentDelivery: Readonly<DemandTestCurrentDeliveryBase>;
    readonly attemptDelivery: Readonly<DemandTestAttemptDeliverySummary>;
  }>,
): Readonly<DemandAggregateState> {
  const replaced = lastTestAttempt(target.testAttempts);
  if (
    !currentEnvelopeReplaceable(
      wakeflowTargetPhaseAdmission("test", target.phase)?.prepare,
      target.currentDelivery,
      replacement.currentDelivery.bindingId,
    ) ||
    replaced.delivery.deliveryId !== target.currentDelivery.deliveryId ||
    computeCanonicalJsonSha256Digest(replaced.attempt) !== computeCanonicalJsonSha256Digest(attempt)
  ) {
    fail("transition", "$/targetTasks");
  }
  return parseDemandAggregateState({
    ...current,
    targetTasks: current.targetTasks.map((entry) =>
      entry.targetTaskId === target.targetTaskId
        ? {
            ...target,
            phase: "test-delivery-prepared",
            currentDelivery: replacement.currentDelivery,
            testAttempts: [
              ...target.testAttempts.slice(0, -1),
              { attempt, delivery: replacement.attemptDelivery },
            ],
          }
        : entry,
    ),
  });
}

/**
 * 目标处在阶段表允许 rearm 的阶段（open-items L1）。运行时查表，类型上收窄到表里 `rearm: true` 的那些
 * 阶段对应的状态——它们都带着一次已有结局的投递。
 */
function isRearmableTarget<Target extends { readonly phase: string }>(
  target: Target,
): target is Extract<Target, { readonly phase: WakeflowRearmableTargetPhase }> {
  return wakeflowRearmablePhase(target.phase);
}

type TestDeliveryEnvelope = Extract<DeliveryEnvelope, { readonly workType: "test" }>;
type ImplementationDeliveryEnvelope = Exclude<DeliveryEnvelope, { readonly workType: "test" }>;
type ImplementationTargetTaskState = Exclude<DemandTargetTaskState, { readonly workType: "test" }>;
type DeliveryPurpose = ReturnType<typeof deliveryPurpose>;

/**
 * 给测试目标准备投递：信封里的尝试必须是这个目标、这份任务包的。三种情形——当前信封换新（被拒的 rearm 用尽或
 * 窗口已替换，在飞的窗口已替换）、第一次尝试、评审要求再跑一次之后的重跑（接得上上一项，谱系未满，依据的结果与决定就是当前
 * 这一份）。
 */
function prepareTestDelivery(
  current: Readonly<DemandAggregateState>,
  target: Readonly<DemandTargetTaskState>,
  envelope: Readonly<TestDeliveryEnvelope>,
  currentDelivery: ReturnType<typeof currentDeliveryOf>,
): Readonly<DemandAggregateState> {
  if (
    target.workType !== "test" ||
    envelope.attempt.targetTaskId !== target.targetTaskId ||
    envelope.attempt.contract.taskPackageId !== target.taskPackageId ||
    envelope.attempt.contract.taskPackageDigest !== target.taskPackageDigest
  ) {
    fail("transition", "$/targetTasks");
  }
  const attemptDelivery = Object.freeze({
    deliveryId: envelope.deliveryId,
    envelopeDigest: envelope.envelopeDigest,
    preparedAt: envelope.preparedAt,
  });
  const testCurrentDelivery = Object.freeze({
    ...currentDelivery,
    testAttemptId: envelope.attempt.testAttemptId,
  });
  if (isReplaceableTestTarget(target)) {
    return replaceTestAttemptDelivery(current, target, envelope.attempt, {
      currentDelivery: testCurrentDelivery,
      attemptDelivery,
    });
  }
  if (envelope.attempt.mode === "initial") {
    if (target.phase !== "planned") fail("transition", "$/targetTasks");
    return parseDemandAggregateState({
      ...current,
      targetTasks: current.targetTasks.map((entry) =>
        entry.targetTaskId === target.targetTaskId
          ? {
              ...target,
              phase: "test-delivery-prepared",
              currentDelivery: testCurrentDelivery,
              testAttempts: [{ attempt: envelope.attempt, delivery: attemptDelivery }],
            }
          : entry,
      ),
    });
  }
  if (target.phase !== "test-another-attempt-requested") {
    fail("transition", "$/targetTasks");
  }
  const previousAttempt = lastTestAttempt(target.testAttempts);
  assertRerunTestExecutionAttemptFollows(envelope.attempt, previousAttempt.attempt);
  const rerunSource = envelope.attempt.rerunSource;
  if (
    target.testAttempts.length >= TEST_ATTEMPT_LIMIT ||
    target.testAttempts.some(
      (entry) => entry.attempt.testAttemptId === envelope.attempt.testAttemptId,
    ) ||
    rerunSource.previousResult.targetResultId !==
      target.currentDelivery.targetResult.targetResultId ||
    rerunSource.previousResult.resultDigest !== target.currentDelivery.targetResult.resultDigest ||
    rerunSource.reviewDecision.targetReviewDecisionId !==
      target.currentDelivery.reviewDecision.targetReviewDecisionId ||
    rerunSource.reviewDecision.decisionDigest !==
      target.currentDelivery.reviewDecision.decisionDigest ||
    target.currentDelivery.reviewDecision.decision !== "request-another-attempt"
  ) {
    fail("transition", "$/targetTasks");
  }
  return parseDemandAggregateState({
    ...current,
    targetTasks: current.targetTasks.map((entry) =>
      entry.targetTaskId === target.targetTaskId
        ? {
            ...target,
            phase: "test-delivery-prepared",
            currentDelivery: testCurrentDelivery,
            testAttempts: [
              ...target.testAttempts,
              { attempt: envelope.attempt, delivery: attemptDelivery },
            ],
          }
        : entry,
    ),
  });
}

/** 评审要求返工之后的投递：信封带的返工依据就是当前这份决定与这份结果，并且是一份新的投递。 */
function assertReworkBasisMatches(
  target: Extract<ImplementationTargetTaskState, { readonly phase: "rework-requested" }>,
  envelope: Readonly<ImplementationDeliveryEnvelope>,
  purpose: DeliveryPurpose,
): void {
  if (
    purpose !== "implementation-review-rework" ||
    envelope.rework === undefined ||
    envelope.deliveryId === target.currentDelivery.deliveryId ||
    envelope.rework.decision.targetReviewDecisionId !==
      target.currentDelivery.reviewDecision.targetReviewDecisionId ||
    envelope.rework.decision.decisionDigest !==
      target.currentDelivery.reviewDecision.decisionDigest ||
    envelope.rework.previousResult.targetResultId !==
      target.currentDelivery.targetResult.targetResultId ||
    envelope.rework.previousResult.resultDigest !== target.currentDelivery.targetResult.resultDigest
  ) {
    fail("transition", "$/targetTasks");
  }
}

/**
 * 产品缺陷修复的投递：信封带的修复依据就是记下的那份授权、那次测试评审决定与当前这份结果，要改的步骤与
 * 记下的失败步骤逐项相同，并且是一份新的投递。
 */
function assertRemediationBasisMatches(
  target: Extract<
    ImplementationTargetTaskState,
    { readonly phase: "product-defect-rework-requested" }
  >,
  envelope: Readonly<ImplementationDeliveryEnvelope>,
  purpose: DeliveryPurpose,
): void {
  const remediation = envelope.productDefectRemediation;
  if (
    purpose !== "product-defect-remediation" ||
    remediation === undefined ||
    envelope.deliveryId === target.currentDelivery.deliveryId ||
    remediation.authorization.productDefectRemediationId !==
      target.productDefectRemediation.productDefectRemediationId ||
    remediation.authorization.authorizationDigest !==
      target.productDefectRemediation.authorizationDigest ||
    remediation.testReviewDecision.targetReviewDecisionId !==
      target.productDefectRemediation.testReviewDecisionId ||
    remediation.testReviewDecision.decisionDigest !==
      target.productDefectRemediation.testReviewDecisionDigest ||
    remediation.previousResult.targetResultId !==
      target.currentDelivery.targetResult.targetResultId ||
    remediation.previousResult.resultDigest !== target.currentDelivery.targetResult.resultDigest ||
    remediation.requiredCorrections.length !==
      target.productDefectRemediation.failedStepIds.length ||
    remediation.requiredCorrections.some(
      (correction, index) =>
        correction.stepId !== target.productDefectRemediation.failedStepIds[index],
    )
  ) {
    fail("transition", "$/targetTasks");
  }
}

/**
 * 给实现目标准备投递时各阶段自己的前提：planned 只收初次投递；被换掉的信封要确实换得掉（被拒的不能再 rearm，
 * 在飞的窗口已换绑）；返工与产品缺陷修复各自核对依据。阶段表已经挡掉不能准备投递的阶段，落到最后一支的是表与这里不一致。
 */
function assertImplementationDeliveryAdmitted(
  target: Readonly<ImplementationTargetTaskState>,
  envelope: Readonly<ImplementationDeliveryEnvelope>,
): void {
  const purpose = deliveryPurpose(envelope);
  if (target.phase === "planned") {
    if (purpose !== "initial") fail("transition", "$/targetTasks");
  } else if (wakeflowPrepareReplacesCurrentEnvelope("implementation", target.phase)) {
    // rearm 用尽、或窗口已被替换之后换新信封重新准备（被拒的，或还在飞的，1.4.12 E1a）。状态不保留当前信封的返工
    // 依据，由切片从当前信封原样带过来，决策器校验依据与信封自洽；这里只守住"当前那份信封确实被换得掉"。
    if (
      !("currentDelivery" in target) ||
      !currentEnvelopeReplaceable(
        wakeflowTargetPhaseAdmission("implementation", target.phase)?.prepare,
        target.currentDelivery,
        envelope.route.bindingId,
      )
    ) {
      fail("transition", "$/targetTasks");
    }
  } else if (target.phase === "rework-requested") {
    assertReworkBasisMatches(target, envelope, purpose);
  } else if (target.phase === "product-defect-rework-requested") {
    assertRemediationBasisMatches(target, envelope, purpose);
  } else {
    fail("transition", "$/targetTasks");
  }
}

export function prepareDeliveryInDemandAggregateState(
  current: Readonly<DemandAggregateState>,
  envelope: Readonly<DeliveryEnvelope>,
): Readonly<DemandAggregateState> {
  const target = current.targetTasks.find(
    (entry) => entry.targetTaskId === envelope.target.targetTaskId,
  );
  // 等回答不挡别的目标（1.4.12 批 N2，裁决第 3 项 d）：被升级的目标由阶段表与下面的来源比较挡住，依赖它的由切片挡住。
  if (
    current.lifecycle !== "active" ||
    envelope.demandId !== current.demandId ||
    target === undefined ||
    target.taskPackageId !== envelope.target.taskPackageId ||
    target.taskPackageDigest !== envelope.target.taskPackageDigest ||
    target.windowId !== envelope.route.windowId ||
    deliveryBearingTargets(current).some(
      (entry) => entry.currentDelivery.deliveryId === envelope.deliveryId,
    )
  ) {
    fail("transition", "$/targetTasks");
  }
  // 阶段表是"这个阶段能不能准备投递"的唯一来源（open-items L1）：表说不能的，下面按用途展开的分支
  // 一个都不进；分支只负责各自用途的前提（返工依据、代际上限、尝试合同）。升级的来源目标在阶段表不挡时也要等回答
  // （1.4.12 之前的 rework 刹车把它留在 rework-requested）。
  if (
    (wakeflowTargetPhaseAdmission(target.workType ?? "implementation", target.phase)?.prepare ??
      "no") === "no" ||
    current.awaitingDecision?.source.targetTaskId === target.targetTaskId
  ) {
    fail("transition", "$/targetTasks");
  }
  assertClaimUnused(current, envelope.fence.claimId);
  const currentDelivery = currentDeliveryOf(envelope, 1);
  if (envelope.workType === "test") {
    return prepareTestDelivery(current, target, envelope, currentDelivery);
  }
  if (target.workType === "test") fail("transition", "$/targetTasks");
  assertImplementationDeliveryAdmitted(target, envelope);
  return parseDemandAggregateState({
    ...current,
    targetTasks: current.targetTasks.map((entry) => {
      if (entry.targetTaskId !== target.targetTaskId) return entry;
      if (target.phase === "product-defect-rework-requested") {
        const { productDefectRemediation: _productDefectRemediation, ...withoutRemediation } =
          target;
        return {
          ...withoutRemediation,
          phase: "delivery-prepared",
          currentDelivery,
        };
      }
      const { currentDelivery: _previous, ...withoutDelivery } = target as typeof target & {
        readonly currentDelivery?: unknown;
      };
      return {
        ...withoutDelivery,
        phase: "delivery-prepared",
        currentDelivery,
      };
    }),
  });
}

function phaseForDisposition(
  workType: "implementation" | "test",
  disposition: DeliveryDisposition,
): DemandTargetTaskState["phase"] {
  if (workType === "test") {
    return disposition === "accepted"
      ? "test-host-effect-accepted"
      : disposition === "indeterminate"
        ? "test-host-effect-indeterminate"
        : "test-host-effect-rejected";
  }
  return disposition === "accepted"
    ? "host-effect-accepted"
    : disposition === "indeterminate"
      ? "host-effect-indeterminate"
      : "host-effect-rejected";
}

/**
 * `delivery.delivery-outcome-recorded.v1` 使用的纯状态转换。首次处置来自
 * delivery-prepared；indeterminate 之后允许再记一次（hook 记录到达或 Controller 显式解决）。
 */
export function recordDeliveryOutcomeInDemandAggregateState(
  current: Readonly<DemandAggregateState>,
  outcome: Readonly<DeliveryOutcome>,
): Readonly<DemandAggregateState> {
  const candidates = deliveryBearingTargets(current).filter(
    (entry) => entry.currentDelivery.deliveryId === outcome.deliveryId,
  );
  const target = candidates.length === 1 ? candidates[0] : undefined;
  if (
    target === undefined ||
    current.lifecycle !== "active" ||
    target.currentDelivery.generation !== outcome.generation ||
    target.currentDelivery.fence.claimId !== outcome.fence.claimId ||
    target.currentDelivery.fence.claimDigest !== outcome.fence.claimDigest
  ) {
    fail("transition", "$/targetTasks");
  }
  // 哪些阶段能记、哪一次是再记，与投递切片的守卫读同一张表（contracts 的阶段表旁）。
  const recording = wakeflowOutcomeRecording(target.phase);
  if (recording === null) fail("transition", "$/targetTasks");
  if (recording === "reevaluation" && outcome.disposition === "indeterminate") {
    fail("transition", "$/targetTasks");
  }
  const workType = target.workType === "test" ? "test" : "implementation";
  const summary: DemandDeliveryOutcomeSummary = Object.freeze({
    outcomeDigest: outcome.outcomeDigest,
    disposition: outcome.disposition,
    evidenceKind: outcome.evidence.kind,
    readbackStatus: outcome.readback.status,
    claimHandling: outcome.claimHandling,
    observedAt: outcome.observedAt,
  });
  return parseDemandAggregateState({
    ...current,
    targetTasks: current.targetTasks.map((entry) =>
      entry.targetTaskId === target.targetTaskId
        ? {
            ...entry,
            phase: phaseForDisposition(workType, outcome.disposition),
            currentDelivery: {
              ...target.currentDelivery,
              outcome: summary,
            },
          }
        : entry,
    ),
  });
}

/** `delivery.delivery-rearmed.v1` 使用的纯状态转换：同一信封、新声明与围栏、代际加一。 */
export function rearmDeliveryInDemandAggregateState(
  current: Readonly<DemandAggregateState>,
  rearm: Readonly<DeliveryRearm>,
): Readonly<DemandAggregateState> {
  const candidates = deliveryBearingTargets(current).filter(
    (entry) => entry.currentDelivery.deliveryId === rearm.deliveryId,
  );
  const target = candidates.length === 1 ? candidates[0] : undefined;
  // rearmedAt 只保留来源时钟的审计事实；因果关系由处置摘要、围栏与追加 CAS 建立。
  if (
    target === undefined ||
    current.lifecycle !== "active" ||
    // 哪些阶段允许 rearm 由阶段表说了算（open-items L1）：与预览的判定是同一列；升级的来源目标从不在 rearm 的阶段。
    !isRearmableTarget(target) ||
    target.currentDelivery.generation !== rearm.previousGeneration ||
    target.currentDelivery.fence.claimId !== rearm.previousFence.claimId ||
    target.currentDelivery.fence.claimDigest !== rearm.previousFence.claimDigest ||
    target.currentDelivery.outcome.outcomeDigest !== rearm.rejectedOutcomeDigest ||
    target.currentDelivery.outcome.disposition !== "rejected-before-send" ||
    rearm.generation > DELIVERY_REARM_LIMIT + 1
  ) {
    fail("transition", "$/targetTasks");
  }
  assertClaimUnused(current, rearm.fence.claimId);
  const { outcome: _outcome, ...withoutOutcome } = target.currentDelivery;
  const rearmed = {
    ...withoutOutcome,
    generation: rearm.generation,
    fence: {
      claimId: rearm.fence.claimId,
      claimDigest: rearm.fence.claimDigest,
      streamRevision: rearm.fence.expectedStreamRevision + 1,
    },
  };
  return parseDemandAggregateState({
    ...current,
    targetTasks: current.targetTasks.map((entry) =>
      entry.targetTaskId === target.targetTaskId
        ? {
            ...entry,
            phase: target.workType === "test" ? "test-delivery-prepared" : "delivery-prepared",
            currentDelivery: rearmed,
          }
        : entry,
    ),
  });
}
