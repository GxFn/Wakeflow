import { deriveStepViews, testCriterionKey, } from "../result/test-step-view.js";
function testResultView(history, result) {
    const source = history.taskPackages.find((entry) => entry.taskPackage.taskPackageId === result.taskPackage.taskPackageId);
    if (source === undefined || source.taskPackage.workType !== "test")
        return null;
    return Object.freeze({
        targetTaskId: result.targetTaskId,
        attemptOrdinal: result.testExecution.ordinal,
        steps: result.report.steps,
        criterionKeyByStepId: new Map(source.taskPackage.testContract.steps.map((step) => [step.stepId, testCriterionKey(step.requirementRef)])),
    });
}
function testResultViews(history, results) {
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
export function demandTestStepViews(history, taskPackage, result) {
    const superseded = new Set(history.targetResults.flatMap(({ result: entry }) => entry.supersedes === undefined ? [] : [entry.supersedes]));
    const standing = history.targetResults
        .map((entry) => entry.result)
        .filter((entry) => !superseded.has(entry.targetResultId));
    const priorAttempts = testResultViews(history, standing.filter((entry) => entry.workType === "test" &&
        entry.targetTaskId === result.targetTaskId &&
        entry.testExecution.ordinal < result.testExecution.ordinal));
    const lineage = taskPackage.lineage;
    const retested = testResultViews(history, lineage === null
        ? []
        : standing.filter((entry) => entry.targetTaskId === lineage.retestsTargetTaskId));
    const steps = deriveStepViews(taskPackage.testContract.steps, { steps: result.report.steps, stepIds: result.testExecution.stepIds }, priorAttempts, retested);
    return Object.freeze({ steps, priorAttempts });
}
