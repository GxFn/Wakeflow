import { canonicalizeJson } from "../../foundation/data/canonical-json.js";
import type { TargetResult, TestTargetResult } from "../result/target-result.js";
import {
  deriveStepViews,
  type PriorTestResultView,
  type StepBaselineView,
  type StepView,
  testAttemptWorkSet,
  unchangedStepIn,
} from "../result/test-step-view.js";
import type { TestTaskPackage } from "../tasking/task-package.js";
import type { AuditedDemandTargetResultHistory } from "./event-sourcing/demand-event-sourcing-repository.js";

/**
 * Wakeflow Governance / Demand：一份测试结果在本 Demand 历史里的逐步视图（D6），与谱系沿用的来源（1.4.12 E1）。
 *
 * 从同一次完整审计的历史里挑出这个目标更早的尝试，并按谱系算出这一代开始时沿用的来源，交给逐步视图推导：评审的
 * 允许集、导入的覆盖、投递的“只跑”与 1.4.8 的判断函数用的是同一份挑法（1.4.8 从结果评审能力切片挪下来）。
 * 这里没有 I/O。
 */

export interface DemandTestStepViews {
  readonly steps: readonly Readonly<StepView>[];
  /** 同目标在这次尝试之前的尝试：连续 flaky 的规则读上一次（D7）。 */
  readonly priorAttempts: readonly Readonly<PriorTestResultView>[];
  /** 这次尝试的工作集（`testAttemptWorkSet`）：null 为整份合同。 */
  readonly workSet: readonly string[] | null;
}

/** 被后一份结果取代（`supersedes`）的结果既不当来源，也不当连续 flaky 规则读的上一次（1.4.11 B7b）。 */
function standingResults(
  history: Readonly<AuditedDemandTargetResultHistory>,
): readonly Readonly<TargetResult>[] {
  const superseded = new Set(
    history.targetResults.flatMap(({ result: entry }) =>
      entry.supersedes === undefined ? [] : [entry.supersedes],
    ),
  );
  return history.targetResults
    .map((entry) => entry.result)
    .filter((entry) => !superseded.has(entry.targetResultId));
}

function testPackageOf(
  history: Readonly<AuditedDemandTargetResultHistory>,
  result: Readonly<TestTargetResult>,
): Readonly<TestTaskPackage> | null {
  const source = history.taskPackages.find(
    (entry) => entry.taskPackage.taskPackageId === result.taskPackage.taskPackageId,
  );
  return source === undefined || source.taskPackage.workType !== "test" ? null : source.taskPackage;
}

function testResultViews(
  history: Readonly<AuditedDemandTargetResultHistory>,
  results: readonly Readonly<TargetResult>[],
): readonly Readonly<PriorTestResultView>[] {
  return results.flatMap((entry) =>
    entry.workType === "test" && testPackageOf(history, entry) !== null
      ? [
          Object.freeze({
            targetTaskId: entry.targetTaskId,
            attemptOrdinal: entry.testExecution.ordinal,
            steps: entry.report.steps,
          }),
        ]
      : [],
  );
}

/**
 * 链接没变（1.4.12 E1，决定 2）：两份包的实现基线按目标成集合、每项九个成员逐项相等（被测的产品没变），合同的
 * 环境（记录摘要与成员引用）与设置策略相等（准备环境的地方与做法没变）。两项对每一步同时成立或同时不成立。
 * 包的 `confirmedContext` 里的设置说明每份包都重写，不比较（登记的余项）。Wakeflow 之外改了产品分支（R33 那一类）
 * 基线看不见，今天没有任何规则看得见；返工什么都没改照样被接受也算变了（结果身份不同），偏严，代价是多跑一轮。
 */
function linkUnchanged(
  previous: Readonly<TestTaskPackage>,
  next: Readonly<TestTaskPackage>,
): boolean {
  const baselines = (taskPackage: Readonly<TestTaskPackage>) =>
    canonicalizeJson(
      [...taskPackage.implementationBaselines].sort((left, right) =>
        left.targetTaskId < right.targetTaskId ? -1 : 1,
      ),
    );
  const before = previous.testContract;
  const after = next.testContract;
  return (
    baselines(previous) === baselines(next) &&
    before.environment.recordDigest === after.environment.recordDigest &&
    before.environment.memberRef === after.environment.memberRef &&
    before.setupPolicy === after.setupPolicy
  );
}

/**
 * 这一代开始时从谱系沿用的来源，按 stepId（第 3 条）：前一代 T′ 是谱系的 `retestsTargetTaskId`，R′ 是它最近一份
 * 有效结果；链接没变、同一条验收标准的那一步逐字没变（`unchangedStepIn`）、并且它在 R′ 的视图里本身是有效通过时，
 * 沿用最初观察到通过的那份结果。递归读 R′ 的视图，所以可以一代代传下去：每一环基线相等、逐字相同，首尾就相同。
 * 谱系总指向更早规划的目标，递归深度等于代数，没有环。只读基线与步骤，不读谱系的种类：种类说的是走了哪条路，
 * 基线说的是事实。谱系为 null（第一代，或续接之后的新一代）什么都不沿用。
 */
function lineageCarriedSources(
  history: Readonly<AuditedDemandTargetResultHistory>,
  standing: readonly Readonly<TargetResult>[],
  taskPackage: Readonly<TestTaskPackage>,
): ReadonlyMap<string, Readonly<StepBaselineView>> {
  const carried = new Map<string, Readonly<StepBaselineView>>();
  const lineage = taskPackage.lineage;
  if (lineage === null) return carried;
  const previousResult = standing
    .filter(
      (entry): entry is Readonly<TestTargetResult> =>
        entry.workType === "test" && entry.targetTaskId === lineage.retestsTargetTaskId,
    )
    .reduce<Readonly<TestTargetResult> | null>(
      (latest, entry) =>
        latest === null || entry.testExecution.ordinal > latest.testExecution.ordinal
          ? entry
          : latest,
      null,
    );
  const previousPackage = previousResult === null ? null : testPackageOf(history, previousResult);
  if (previousResult === null || previousPackage === null) return carried;
  if (!linkUnchanged(previousPackage, taskPackage)) return carried;
  const previousViews = demandTestStepViews(history, previousPackage, previousResult).steps;
  for (const step of taskPackage.testContract.steps) {
    const previousStep = unchangedStepIn(previousPackage.testContract.steps, step);
    const view = previousViews.find((entry) => entry.stepId === previousStep?.stepId);
    if (view === undefined) continue;
    if (view.verdict === "pass" && view.observed !== null && view.evidence !== null) {
      carried.set(
        step.stepId,
        Object.freeze({
          attemptOrdinal: previousResult.testExecution.ordinal,
          targetTaskId: previousResult.targetTaskId,
          observed: view.observed,
          evidence: view.evidence,
        }),
      );
    } else if (view.verdict === null && view.baseline !== null) {
      carried.set(step.stepId, view.baseline);
    }
  }
  return carried;
}

/**
 * 一份测试包在这一代开始时从谱系沿用的来源（见 `lineageCarriedSources`）。投递准备与导入在还没有结果时读它，
 * 交给 `testAttemptWorkSet` 算这次尝试的工作集。
 */
export function demandTestCarriedSources(
  history: Readonly<AuditedDemandTargetResultHistory>,
  taskPackage: Readonly<TestTaskPackage>,
): ReadonlyMap<string, Readonly<StepBaselineView>> {
  return lineageCarriedSources(history, standingResults(history), taskPackage);
}

/**
 * 一份测试结果的逐步视图：本次尝试的记录；没有记录的步骤，同目标更早尝试里最近的那条记录，否则谱系沿用的来源
 * （1.4.12 E1）。再加这次尝试的工作集，检查结果的 `attemptScope` 读它。
 */
export function demandTestStepViews(
  history: Readonly<AuditedDemandTargetResultHistory>,
  taskPackage: Readonly<TestTaskPackage>,
  result: Readonly<TestTargetResult>,
): Readonly<DemandTestStepViews> {
  const standing = standingResults(history);
  const priorAttempts = testResultViews(
    history,
    standing.filter(
      (entry) =>
        entry.workType === "test" &&
        entry.targetTaskId === result.targetTaskId &&
        entry.testExecution.ordinal < result.testExecution.ordinal,
    ),
  );
  const carried = lineageCarriedSources(history, standing, taskPackage);
  const steps = deriveStepViews(
    taskPackage.testContract.steps,
    { steps: result.report.steps, stepIds: result.testExecution.stepIds },
    priorAttempts,
    carried,
  );
  const workSet = testAttemptWorkSet(
    taskPackage.testContract.steps,
    result.testExecution.stepIds,
    carried,
  );
  return Object.freeze({ steps, priorAttempts, workSet });
}
