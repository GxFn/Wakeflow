import type { WakeflowDurableId } from "../../contracts/identity/wakeflow-durable-id.js";
import type { TestStepVerdict } from "../../contracts/vocabulary/test-step-vocabulary.js";
import type { TestContractStep } from "../tasking/task-package.js";
import type { TestTargetResultStep } from "./test-target-result-report.js";

/**
 * Wakeflow Governance / Result：测试结果的逐步视图与并集判定（D6）。
 *
 * 一步的有效记录是本次尝试里记下的那一条；范围外的步骤沿用 approved 基线——先看同目标更早的尝试（同
 * stepId），再看 retest 链里的前代目标（引用同一需求验收条目的步骤），只有通过的步骤才是基线，最近一次
 * 优先。评审的允许集与 1.4.8 的判断函数读的是同一份视图，所以它在治理层（1.4.8 从结果评审能力切片挪下来，
 * 行为不变）。这里没有 I/O。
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
  /** 该结果所属合同每一步引用的需求验收条目，按 stepId；retest 链按相同条目匹配（条目号跨代际稳定，措辞不是）。 */
  readonly itemIdByStepId: ReadonlyMap<string, string>;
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
 * approved 基线：先看同目标更早的尝试（同 stepId），再看 retest 链里的前代目标（引用同一
 * 需求验收条目的步骤）；只有通过的步骤才是基线，最近一次优先。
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
          const match = [...result.itemIdByStepId.entries()].find(
            ([, itemId]) => itemId === contractStep.requirementRef.itemId,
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
