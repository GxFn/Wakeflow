import { canonicalizeJson } from "../../foundation/data/canonical-json.js";
import { deriveStepViews, testAttemptWorkSet, unchangedStepIn, } from "../result/test-step-view.js";
/** 被后一份结果取代（`supersedes`）的结果既不当来源，也不当连续 flaky 规则读的上一次（1.4.11 B7b）。 */
function standingResults(history) {
    const superseded = new Set(history.targetResults.flatMap(({ result: entry }) => entry.supersedes === undefined ? [] : [entry.supersedes]));
    return history.targetResults
        .map((entry) => entry.result)
        .filter((entry) => !superseded.has(entry.targetResultId));
}
function testPackageOf(history, result) {
    const source = history.taskPackages.find((entry) => entry.taskPackage.taskPackageId === result.taskPackage.taskPackageId);
    return source === undefined || source.taskPackage.workType !== "test" ? null : source.taskPackage;
}
function testResultViews(history, results) {
    return results.flatMap((entry) => entry.workType === "test" && testPackageOf(history, entry) !== null
        ? [
            Object.freeze({
                targetTaskId: entry.targetTaskId,
                attemptOrdinal: entry.testExecution.ordinal,
                steps: entry.report.steps,
            }),
        ]
        : []);
}
/**
 * 链接没变（1.4.12 E1，决定 2）：两份包的实现基线按目标成集合、每项九个成员逐项相等（被测的产品没变），合同的
 * 环境（记录摘要与成员引用）与设置策略相等（准备环境的地方与做法没变）。两项对每一步同时成立或同时不成立。
 * 包的 `confirmedContext` 里的设置说明每份包都重写，不比较（登记的余项）。Wakeflow 之外改了产品分支（R33 那一类）
 * 基线看不见，今天没有任何规则看得见；返工什么都没改照样被接受也算变了（结果身份不同），偏严，代价是多跑一轮。
 */
function linkUnchanged(previous, next) {
    const baselines = (taskPackage) => canonicalizeJson([...taskPackage.implementationBaselines].sort((left, right) => left.targetTaskId < right.targetTaskId ? -1 : 1));
    const before = previous.testContract;
    const after = next.testContract;
    return (baselines(previous) === baselines(next) &&
        before.environment.recordDigest === after.environment.recordDigest &&
        before.environment.memberRef === after.environment.memberRef &&
        before.setupPolicy === after.setupPolicy);
}
/**
 * 这一代开始时从谱系沿用的来源，按 stepId（第 3 条）：前一代 T′ 是谱系的 `retestsTargetTaskId`，R′ 是它最近一份
 * 有效结果；链接没变、同一条验收标准的那一步逐字没变（`unchangedStepIn`）、并且它在 R′ 的视图里本身是有效通过时，
 * 沿用最初观察到通过的那份结果。递归读 R′ 的视图，所以可以一代代传下去：每一环基线相等、逐字相同，首尾就相同。
 * 谱系总指向更早规划的目标，递归深度等于代数，没有环。只读基线与步骤，不读谱系的种类：种类说的是走了哪条路，
 * 基线说的是事实。谱系为 null（第一代，或续接之后的新一代）什么都不沿用。
 */
function lineageCarriedSources(history, standing, taskPackage) {
    const carried = new Map();
    const lineage = taskPackage.lineage;
    if (lineage === null)
        return carried;
    const previousResult = standing
        .filter((entry) => entry.workType === "test" && entry.targetTaskId === lineage.retestsTargetTaskId)
        .reduce((latest, entry) => latest === null || entry.testExecution.ordinal > latest.testExecution.ordinal
        ? entry
        : latest, null);
    const previousPackage = previousResult === null ? null : testPackageOf(history, previousResult);
    if (previousResult === null || previousPackage === null)
        return carried;
    if (!linkUnchanged(previousPackage, taskPackage))
        return carried;
    const previousViews = demandTestStepViews(history, previousPackage, previousResult).steps;
    for (const step of taskPackage.testContract.steps) {
        const previousStep = unchangedStepIn(previousPackage.testContract.steps, step);
        const view = previousViews.find((entry) => entry.stepId === previousStep?.stepId);
        if (view === undefined)
            continue;
        if (view.verdict === "pass" && view.observed !== null && view.evidence !== null) {
            carried.set(step.stepId, Object.freeze({
                attemptOrdinal: previousResult.testExecution.ordinal,
                targetTaskId: previousResult.targetTaskId,
                observed: view.observed,
                evidence: view.evidence,
            }));
        }
        else if (view.verdict === null && view.baseline !== null) {
            carried.set(step.stepId, view.baseline);
        }
    }
    return carried;
}
/**
 * 一份测试包在这一代开始时从谱系沿用的来源（见 `lineageCarriedSources`）。投递准备与导入在还没有结果时读它，
 * 交给 `testAttemptWorkSet` 算这次尝试的工作集。
 */
export function demandTestCarriedSources(history, taskPackage) {
    return lineageCarriedSources(history, standingResults(history), taskPackage);
}
/**
 * 一份测试结果的逐步视图：本次尝试的记录；没有记录的步骤，同目标更早尝试里最近的那条记录，否则谱系沿用的来源
 * （1.4.12 E1）。再加这次尝试的工作集，检查结果的 `attemptScope` 读它。
 */
export function demandTestStepViews(history, taskPackage, result) {
    const standing = standingResults(history);
    const priorAttempts = testResultViews(history, standing.filter((entry) => entry.workType === "test" &&
        entry.targetTaskId === result.targetTaskId &&
        entry.testExecution.ordinal < result.testExecution.ordinal));
    const carried = lineageCarriedSources(history, standing, taskPackage);
    const steps = deriveStepViews(taskPackage.testContract.steps, { steps: result.report.steps, stepIds: result.testExecution.stepIds }, priorAttempts, carried);
    const workSet = testAttemptWorkSet(taskPackage.testContract.steps, result.testExecution.stepIds, carried);
    return Object.freeze({ steps, priorAttempts, workSet });
}
