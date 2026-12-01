function escalationQuestions(history) {
    return history.escalations.map((source) => {
        const answer = history.decisionRecords.find((record) => record.decision.escalationEventId === source.sourceEvent.eventId);
        const escalation = source.escalation;
        return Object.freeze({
            path: "escalation",
            targetTaskId: escalation.source.targetTaskId,
            askedAt: source.recordedAt,
            question: escalation.issue,
            options: Object.freeze(escalation.options.map((entry) => Object.freeze({ option: entry.option, impact: entry.impact }))),
            recommendation: escalation.recommendation,
            answer: answer === undefined
                ? null
                : Object.freeze({
                    answeredAt: answer.recordedAt,
                    text: answer.decision.text,
                    chosenOption: answer.decision.chosenOption,
                }),
            followedWithoutAnswer: null,
        });
    });
}
function waitsOnUser(decision) {
    return decision.decision === "blocked" && decision.waitingOn?.party === "user";
}
function userAnswerOf(decision) {
    const resumption = decision.resumption;
    return resumption?.kind === "condition-cleared" ? resumption.userAnswer : null;
}
/** 一份搁置等使用者的决定，与恢复它的那份决定（没有为 null）。 */
function parkQuestion(targetTaskId, parked, following) {
    const answer = following === null ? null : userAnswerOf(following);
    return Object.freeze({
        path: "park",
        targetTaskId,
        askedAt: parked.decidedAt,
        question: parked.waitingOn?.party === "user" ? parked.waitingOn.question : null,
        options: Object.freeze([]),
        recommendation: null,
        answer: following === null || answer === null
            ? null
            : Object.freeze({ answeredAt: following.decidedAt, text: answer, chosenOption: null }),
        followedWithoutAnswer: following === null || answer !== null
            ? null
            : Object.freeze({ decision: following.decision, at: following.decidedAt }),
    });
}
/**
 * 一个目标的搁置问题：每份等使用者的搁置决定一条；一份带回了回答、而它恢复的决定没有记下在等使用者的决定，
 * 也是一条（问题没有记录）。
 */
function parkQuestionsOf(targetTaskId, decisions) {
    const byId = new Map(decisions.map((entry) => [entry.targetReviewDecisionId, entry]));
    const followingOf = (decisionId) => decisions.find((entry) => entry.resumption?.previousDecisionId === decisionId) ?? null;
    return decisions.flatMap((decision) => {
        if (waitsOnUser(decision)) {
            return [parkQuestion(targetTaskId, decision, followingOf(decision.targetReviewDecisionId))];
        }
        const resumption = decision.resumption;
        if (resumption === null || userAnswerOf(decision) === null)
            return [];
        const previous = byId.get(resumption.previousDecisionId);
        if (previous !== undefined && waitsOnUser(previous))
            return [];
        // 回答带回来了，问题却没有记下（被恢复的决定写于 1.4.8 之前，或没写在等使用者）。
        return [parkQuestion(targetTaskId, previous ?? decision, decision)];
    });
}
function byAskedAt(left, right) {
    return left.askedAt < right.askedAt ? -1 : left.askedAt > right.askedAt ? 1 : 0;
}
/** 一条 Demand 问过使用者的全部问题，两条路排在一起，连同回答与时刻。 */
export function demandUserQuestionsOf(history, records) {
    const parks = records.targets.flatMap((target) => parkQuestionsOf(target.targetTaskId, target.decisions));
    return Object.freeze({
        // 稳定排序：上报在前，同一时刻保持各自的先后。
        questions: Object.freeze([...escalationQuestions(history), ...parks].sort(byAskedAt)),
        blockedBeforeJudgmentFacts: records.targets
            .flatMap((target) => target.decisions)
            .filter((decision) => decision.decision === "blocked" && !decision.knowsJudgmentFacts).length,
    });
}
const PARKED_PHASES = new Set(["review-blocked", "test-review-blocked"]);
/** 此刻还搁置着等使用者回答的问题，按评审快照里目标的次序。 */
export function openUserQuestionsOf(snapshot) {
    return Object.freeze(snapshot.targets.flatMap((target) => {
        if (target.status !== "review-decided" || !PARKED_PHASES.has(target.phase ?? ""))
            return [];
        const waitingOn = target.reviewDecision?.waitingOn;
        return waitingOn?.party === "user" ? [waitingOn.question] : [];
    }));
}
