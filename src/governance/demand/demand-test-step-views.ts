import type { TargetResult, TestTargetResult } from "../result/target-result.js";
import {
  deriveStepViews,
  type PriorTestResultView,
  type StepView,
  testCriterionKey,
} from "../result/test-step-view.js";
import type { TestTaskPackage } from "../tasking/task-package.js";
import type { AuditedDemandTargetResultHistory } from "./event-sourcing/demand-event-sourcing-repository.js";

/**
 * Wakeflow Governance / Demand：一份测试结果在本 Demand 历史里的逐步视图（D6）。
 *
 * 从同一次完整审计的历史里挑出这个目标更早的尝试与 retest 链里前代目标的结果，交给逐步视图推导：评审的
 * 允许集与 1.4.8 的判断函数用的是同一份挑法（1.4.8 从结果评审能力切片挪下来，行为不变）。这里没有 I/O。
 */

export interface DemandTestStepViews {
  readonly steps: readonly Readonly<StepView>[];
  /** 同目标在这次尝试之前的尝试：连续 flaky 的规则读上一次（D7）。 */
  readonly priorAttempts: readonly Readonly<PriorTestResultView>[];
}

function testResultView(
  history: Readonly<AuditedDemandTargetResultHistory>,
  result: Readonly<TestTargetResult>,
): Readonly<PriorTestResultView> | null {
  const source = history.taskPackages.find(
    (entry) => entry.taskPackage.taskPackageId === result.taskPackage.taskPackageId,
  );
  if (source === undefined || source.taskPackage.workType !== "test") return null;
  return Object.freeze({
    targetTaskId: result.targetTaskId,
    attemptOrdinal: result.testExecution.ordinal,
    steps: result.report.steps,
    criterionKeyByStepId: new Map(
      source.taskPackage.testContract.steps.map(
        (step) => [step.stepId, testCriterionKey(step.requirementRef)] as const,
      ),
    ),
  });
}

function testResultViews(
  history: Readonly<AuditedDemandTargetResultHistory>,
  results: readonly Readonly<TargetResult>[],
): readonly Readonly<PriorTestResultView>[] {
  return results.flatMap((entry) => {
    const view = entry.workType === "test" ? testResultView(history, entry) : null;
    return view === null ? [] : [view];
  });
}

/**
 * 一份测试结果的逐步视图：本次尝试的记录，范围外的步骤沿用同目标更早尝试或 retest 链前代目标的通过记录。
 * 被后一份结果取代（`supersedes`）的结果既不当基线，也不当连续 flaky 规则读的上一次（1.4.11 B7b）：撤回的
 * 报告里的通过不算数。
 */
export function demandTestStepViews(
  history: Readonly<AuditedDemandTargetResultHistory>,
  taskPackage: Readonly<TestTaskPackage>,
  result: Readonly<TestTargetResult>,
): Readonly<DemandTestStepViews> {
  const superseded = new Set(
    history.targetResults.flatMap(({ result: entry }) =>
      entry.supersedes === undefined ? [] : [entry.supersedes],
    ),
  );
  const standing = history.targetResults
    .map((entry) => entry.result)
    .filter((entry) => !superseded.has(entry.targetResultId));
  const priorAttempts = testResultViews(
    history,
    standing.filter(
      (entry) =>
        entry.workType === "test" &&
        entry.targetTaskId === result.targetTaskId &&
        entry.testExecution.ordinal < result.testExecution.ordinal,
    ),
  );
  const lineage = taskPackage.lineage;
  const retested = testResultViews(
    history,
    lineage === null
      ? []
      : standing.filter((entry) => entry.targetTaskId === lineage.retestsTargetTaskId),
  );
  const steps = deriveStepViews(
    taskPackage.testContract.steps,
    { steps: result.report.steps, stepIds: result.testExecution.stepIds },
    priorAttempts,
    retested,
  );
  return Object.freeze({ steps, priorAttempts });
}
