import type { WakeflowDurableId } from "../../contracts/identity/wakeflow-durable-id.js";
import type { TestStepVerdict } from "../../contracts/vocabulary/test-step-vocabulary.js";
import type { TestContractStep } from "../tasking/task-package.js";
import type { TestTargetResultStep } from "./test-target-result-report.js";

/**
 * Wakeflow Governance / Result：测试结果的逐步视图与并集判定（D6）。
 *
 * 一步的有效记录是本次尝试里记下的那一条；范围外的步骤沿用 approved 基线——先看同目标更早的尝试（同
 * stepId），再看 retest 链里的前代目标（引用同一条验收标准的步骤：记录摘要加条目，1.4.11 B4 起不只按条目号——
 * 并入 supplement 包的 Demand 里两个包各有自己的 ac-1），只有通过的步骤才是基线，最近一次优先。前代只往回看
 * 一代：前代自己沿用的更早基线不会传到这一代。评审的允许集与 1.4.8 的判断函数读的是同一份视图，所以它在治理层
 * （1.4.8 从结果评审能力切片挪下来，行为不变）。这里没有 I/O。
 */

/** 逐步记录里的证据引用：路径与摘要，种类由整份报告的定位符表达。 */
export interface StepEvidenceRef {
  readonly ref: string;
  readonly digest: string;
}

export interface StepBaselineView {
  readonly attemptOrdinal: number;
  readonly targetTaskId: WakeflowDurableId<"target-task">;
  readonly observed: string;
  readonly evidence: Readonly<StepEvidenceRef>;
}

/** 逐步视图：合同的 GWT 加本次尝试的记录；范围外步骤沿用 approved 基线（D6）。 */
export interface StepView {
  readonly stepId: string;
  readonly given: string;
  readonly when: string;
  readonly expected: string;
  readonly observed: string | null;
  readonly evidence: Readonly<StepEvidenceRef> | null;
  readonly verdict: TestStepVerdict | null;
  readonly failure: Readonly<TestTargetResultStep["failure"]> | null;
  readonly baseline: Readonly<StepBaselineView> | null;
}

export interface PriorTestResultView {
  readonly targetTaskId: WakeflowDurableId<"target-task">;
  readonly attemptOrdinal: number;
  readonly steps: readonly Readonly<TestTargetResultStep>[];
  /**
   * 该结果所属合同每一步引用的验收标准（`testCriterionKey`：记录摘要加条目），按 stepId；retest 链按相同的验收
   * 标准匹配（条目跨代际稳定，措辞不是）。
   */
  readonly criterionKeyByStepId: ReadonlyMap<string, string>;
}

/** 一步引用的那一条验收标准：记录摘要加条目号（1.4.11 B4）；两个包各有的 ac-1 是两条。 */
export function testCriterionKey(
  requirementRef: Readonly<{ readonly recordDigest: string; readonly itemId: string }>,
): string {
  return `${requirementRef.recordDigest}\u0000${requirementRef.itemId}`;
}

function passedStep(
  results: readonly Readonly<PriorTestResultView>[],
  match: (result: Readonly<PriorTestResultView>) => string | null,
): Readonly<StepBaselineView> | null {
  for (const result of results) {
    const stepId = match(result);
    if (stepId === null) continue;
    const step = result.steps.find((entry) => entry.stepId === stepId);
    if (step === undefined || step.verdict !== "pass") continue;
    return Object.freeze({
      attemptOrdinal: result.attemptOrdinal,
      targetTaskId: result.targetTaskId,
      observed: step.observed,
      evidence: step.evidence,
    });
  }
  return null;
}

/**
 * approved 基线：先看同目标更早的尝试（同 stepId），再看 retest 链里的前代目标（引用同一条验收标准——记录摘要
 * 加条目——的步骤）；只有通过的步骤才是基线，最近一次优先。
 */
export function deriveStepViews(
  contractSteps: readonly Readonly<TestContractStep>[],
  current: Readonly<{
    readonly steps: readonly Readonly<TestTargetResultStep>[];
    readonly stepIds: readonly string[] | null;
  }>,
  priorAttempts: readonly Readonly<PriorTestResultView>[],
  retestedResults: readonly Readonly<PriorTestResultView>[],
): readonly Readonly<StepView>[] {
  const latestFirst = (values: readonly Readonly<PriorTestResultView>[]) =>
    [...values].sort((left, right) => right.attemptOrdinal - left.attemptOrdinal);
  const attempts = latestFirst(priorAttempts);
  const retested = latestFirst(retestedResults);
  return Object.freeze(
    contractSteps.map((contractStep) => {
      const recorded = current.steps.find((step) => step.stepId === contractStep.stepId);
      const inScope = current.stepIds === null || current.stepIds.includes(contractStep.stepId);
      if (recorded !== undefined && inScope) {
        return Object.freeze({
          stepId: contractStep.stepId,
          given: contractStep.given,
          when: contractStep.when,
          expected: contractStep.then,
          observed: recorded.observed,
          evidence: recorded.evidence,
          verdict: recorded.verdict,
          failure: recorded.failure ?? null,
          baseline: null,
        });
      }
      const baseline =
        passedStep(attempts, () => contractStep.stepId) ??
        passedStep(retested, (result) => {
          const key = testCriterionKey(contractStep.requirementRef);
          const match = [...result.criterionKeyByStepId.entries()].find(
            ([, criterion]) => criterion === key,
          );
          return match === undefined ? null : match[0];
        });
      return Object.freeze({
        stepId: contractStep.stepId,
        given: contractStep.given,
        when: contractStep.when,
        expected: contractStep.then,
        observed: null,
        evidence: null,
        verdict: null,
        failure: null,
        baseline,
      });
    }),
  );
}

/** 并集判定：本次 fail 即 fail，含 blocked 即 blocked，任何合同步骤既未通过也无基线即 cannot-conclude。 */
export function deriveUnionVerdict(views: readonly Readonly<StepView>[]): TestStepVerdict {
  if (views.some((view) => view.verdict === "fail")) return "fail";
  if (views.some((view) => view.verdict === "blocked")) return "blocked";
  if (views.some((view) => view.verdict !== "pass" && view.baseline === null)) {
    return "cannot-conclude";
  }
  return "pass";
}
