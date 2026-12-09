/** 一步引用的那一条验收标准：记录摘要加条目号（1.4.11 B4）；两个包各有的 ac-1 是两条。 */
function testCriterionKey(requirementRef) {
    return `${requirementRef.recordDigest}\u0000${requirementRef.itemId}`;
}
/**
 * 一步在另一份合同里没变的那一步（1.4.12 E1）：引用同一条验收标准（`testCriterionKey`），given/when/then 逐字
 * 相同；找不到或有一个字不同即 null。替换合同的守卫（没点名的步骤逐字不动，1.4.11 B4）与沿用（前一代的有效
 * 通过只带到没变的步骤上）读的都是它。合同对每条验收标准写一步；万一同键有两步，比的是最后那一步（与 B4 守卫
 * 按键建表时一样）。
 */
export function unchangedStepIn(steps, step) {
    const key = testCriterionKey(step.requirementRef);
    const match = steps.findLast((entry) => testCriterionKey(entry.requirementRef) === key);
    return match !== undefined &&
        match.given === step.given &&
        match.when === step.when &&
        match.then === step.then
        ? match
        : null;
}
/**
 * 同目标更早的尝试里这一步的状态（第 2 条）：记了它的最近一份是通过即来源，不通过即 null（未决，更早的通过不越过
 * 它）；没有一份记了它时 undefined，交给谱系沿用。
 */
function earlierAttemptSource(latestFirst, stepId) {
    for (const result of latestFirst) {
        const step = result.steps.find((entry) => entry.stepId === stepId);
        if (step === undefined)
            continue;
        if (step.verdict !== "pass")
            return null;
        return Object.freeze({
            attemptOrdinal: result.attemptOrdinal,
            targetTaskId: result.targetTaskId,
            observed: step.observed,
            evidence: step.evidence,
        });
    }
    return undefined;
}
/**
 * 一步的三种状态写成逐步视图（见文件头）：本次尝试范围内的记录；决定范围点名而没有记录时未决；否则同目标
 * 更早尝试里最近的那条记录；否则 `carried`——这一代开始时从谱系沿用的来源，按 stepId（`demandTestStepViews` 按
 * 没变的链接算，1.4.12 E1）。
 */
export function deriveStepViews(contractSteps, current, priorAttempts, carried) {
    const attempts = [...priorAttempts].sort((left, right) => right.attemptOrdinal - left.attemptOrdinal);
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
        // 这次尝试的决定范围点名了它却没有记录：不取更早的来源，未决（1.4.12 E1c）。E1b 的路上点名的步骤决定时就是
        // 失败或未决，照旧；再做一遍时它们是完成没来的通过，跳过它的那次尝试没有证明任何新的东西。
        const earlier = current.stepIds !== null && inScope
            ? null
            : earlierAttemptSource(attempts, contractStep.stepId);
        return Object.freeze({
            stepId: contractStep.stepId,
            given: contractStep.given,
            when: contractStep.when,
            expected: contractStep.then,
            observed: null,
            evidence: null,
            verdict: null,
            failure: null,
            baseline: earlier === undefined ? (carried.get(contractStep.stepId) ?? null) : earlier,
        });
    }));
}
/** 未决的步骤（没有记录、也没有有效的来源）：accept 逐一以 `step-unreported:<id>` 点名，重跑范围必须含它们。 */
export function undecidedStepIds(views) {
    return Object.freeze(views
        .filter((view) => view.verdict === null && view.baseline === null)
        .map((view) => view.stepId));
}
/**
 * 一次尝试的工作集（1.4.12 E1）：带着决定范围的尝试（重跑）就是那份范围——决定的准入要求它恰为失败加未决的步骤，
 * 只有每一步都通过而完成记录没确认时恰为上一次尝试的工作集（1.4.12 E1c）；其余的尝试是谱系没有沿用的每一步，
 * 即它开始时不是有效通过的合同步骤。null 表示整份合同。投递的“只跑”、
 * `completed` 导入要覆盖的步骤、检查结果的 `attemptScope.stepIds` 都是它，没有哪一个读者另算。
 * 今天的两条路上它不会是空的：替换合同至少点名一个在被换掉的那一代没通过的步骤（点名的步骤不沿用），产品缺陷
 * 修复至少换掉一项实现基线（什么都不沿用）；没有第三条路，所以这里不为空集写分支（ADR-0031）。
 */
export function testAttemptWorkSet(contractSteps, decisionScope, carried) {
    const stepIds = decisionScope ??
        contractSteps.map((step) => step.stepId).filter((stepId) => !carried.has(stepId));
    const members = new Set(stepIds);
    return contractSteps.every((step) => members.has(step.stepId))
        ? null
        : Object.freeze([...stepIds]);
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
