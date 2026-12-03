/** 一步引用的那一条验收标准：记录摘要加条目号（1.4.11 B4）；两个包各有的 ac-1 是两条。 */
export function testCriterionKey(requirementRef) {
    return `${requirementRef.recordDigest}\u0000${requirementRef.itemId}`;
}
function passedStep(results, match) {
    for (const result of results) {
        const stepId = match(result);
        if (stepId === null)
            continue;
        const step = result.steps.find((entry) => entry.stepId === stepId);
        if (step === undefined || step.verdict !== "pass")
            continue;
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
export function deriveStepViews(contractSteps, current, priorAttempts, retestedResults) {
    const latestFirst = (values) => [...values].sort((left, right) => right.attemptOrdinal - left.attemptOrdinal);
    const attempts = latestFirst(priorAttempts);
    const retested = latestFirst(retestedResults);
    return Object.freeze(contractSteps.map((contractStep) => {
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
        const baseline = passedStep(attempts, () => contractStep.stepId) ??
            passedStep(retested, (result) => {
                const key = testCriterionKey(contractStep.requirementRef);
                const match = [...result.criterionKeyByStepId.entries()].find(([, criterion]) => criterion === key);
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
    }));
}
/** 并集判定：本次 fail 即 fail，含 blocked 即 blocked，任何合同步骤既未通过也无基线即 cannot-conclude。 */
export function deriveUnionVerdict(views) {
    if (views.some((view) => view.verdict === "fail"))
        return "fail";
    if (views.some((view) => view.verdict === "blocked"))
        return "blocked";
    if (views.some((view) => view.verdict !== "pass" && view.baseline === null)) {
        return "cannot-conclude";
    }
    return "pass";
}
