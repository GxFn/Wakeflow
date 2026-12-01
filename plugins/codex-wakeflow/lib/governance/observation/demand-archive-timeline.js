function recordAt(value, key) {
    const member = typeof value === "object" && value !== null && !Array.isArray(value)
        ? value[key]
        : undefined;
    return typeof member === "object" && member !== null && !Array.isArray(member)
        ? member
        : {};
}
function stringAt(value, key) {
    const member = value[key];
    return typeof member === "string" && member !== "" ? member : null;
}
function secondsBetween(earlier, later) {
    if (earlier === null || later === null)
        return null;
    const from = Date.parse(earlier);
    const to = Date.parse(later);
    if (Number.isNaN(from) || Number.isNaN(to) || to < from)
        return null;
    return Math.round((to - from) / 1000);
}
function targetDraft(draft, targetTaskId) {
    let target = draft.targets.get(targetTaskId);
    if (target === undefined) {
        target = { rows: [], results: [], lastDeliveryId: null };
        draft.targets.set(targetTaskId, target);
    }
    return target;
}
function addRow(draft, targetTaskId, at, step) {
    if (targetTaskId === null)
        return;
    targetDraft(draft, targetTaskId).rows.push(Object.freeze({ at, step }));
}
function readPlanned(draft, event) {
    const targetTaskId = stringAt(recordAt(event.data, "taskPackage"), "targetTaskId");
    addRow(draft, targetTaskId, event.recordedAt, { kind: "planned" });
}
function readPrepared(draft, event) {
    const envelope = recordAt(event.data, "envelope");
    const deliveryId = stringAt(envelope, "deliveryId");
    const targetTaskId = stringAt(recordAt(envelope, "target"), "targetTaskId");
    if (deliveryId === null || targetTaskId === null)
        return;
    draft.deliveryTargets.set(deliveryId, targetTaskId);
    targetDraft(draft, targetTaskId).lastDeliveryId = deliveryId;
    addRow(draft, targetTaskId, event.recordedAt, { kind: "delivery-prepared" });
}
function readOutcome(draft, event) {
    const outcome = recordAt(event.data, "outcome");
    const deliveryId = stringAt(outcome, "deliveryId");
    if (deliveryId === null)
        return;
    draft.outcomeAt.set(deliveryId, event.recordedAt);
    addRow(draft, draft.deliveryTargets.get(deliveryId) ?? null, event.recordedAt, {
        kind: "delivery-outcome",
        disposition: stringAt(outcome, "disposition") ?? "unknown",
        evidence: stringAt(recordAt(outcome, "evidence"), "kind") ?? "unknown",
    });
}
function readRearm(draft, event) {
    const deliveryId = stringAt(recordAt(event.data, "rearm"), "deliveryId");
    if (deliveryId === null)
        return;
    addRow(draft, draft.deliveryTargets.get(deliveryId) ?? null, event.recordedAt, {
        kind: "delivery-rearmed",
    });
}
function readResult(draft, event) {
    const result = recordAt(event.data, "result");
    const targetTaskId = stringAt(result, "targetTaskId");
    if (targetTaskId === null)
        return;
    const target = targetDraft(draft, targetTaskId);
    target.results.push({
        deliveryId: stringAt(result, "deliveryId"),
        resultId: stringAt(result, "targetResultId"),
        at: event.recordedAt,
    });
    addRow(draft, targetTaskId, event.recordedAt, {
        kind: "result-imported",
        resultNumber: target.results.length,
        outcome: stringAt(recordAt(result, "report"), "outcome") ?? "unknown",
    });
}
function readDecision(draft, event) {
    const decision = recordAt(event.data, "decision");
    const resultId = stringAt(recordAt(decision, "reviewed"), "targetResultId");
    if (resultId !== null && !draft.firstDecisionAt.has(resultId)) {
        draft.firstDecisionAt.set(resultId, event.recordedAt);
    }
    addRow(draft, stringAt(decision, "targetTaskId"), event.recordedAt, {
        kind: "decided",
        decision: stringAt(decision, "decision") ?? "unknown",
    });
}
function readEscalation(draft, event) {
    const source = recordAt(recordAt(event.data, "escalation"), "source");
    addRow(draft, stringAt(source, "targetTaskId"), event.recordedAt, { kind: "escalated" });
}
const READERS = new Map([
    ["tasking.target-task-planned", readPlanned],
    ["delivery.delivery-prepared", readPrepared],
    ["delivery.delivery-outcome-recorded", readOutcome],
    ["delivery.delivery-rearmed", readRearm],
    ["result.target-result-recorded", readResult],
    ["review.target-result-decided", readDecision],
    ["lifecycle.demand-escalated", readEscalation],
]);
function byTime(left, right) {
    return left.at < right.at ? -1 : left.at > right.at ? 1 : 0;
}
function finish(draft, targetTaskId, target) {
    const last = target.lastDeliveryId;
    const result = last === null ? undefined : target.results.find((entry) => entry.deliveryId === last);
    const resultId = result?.resultId ?? null;
    return Object.freeze({
        targetTaskId,
        // 稳定排序：同一时刻保持事件的先后，回答排在同一时刻的事件之后。
        rows: Object.freeze([...target.rows].sort(byTime)),
        deliveryToResultSeconds: secondsBetween(last === null ? null : (draft.outcomeAt.get(last) ?? null), result?.at ?? null),
        resultToDecisionSeconds: secondsBetween(result?.at ?? null, resultId === null ? null : (draft.firstDecisionAt.get(resultId) ?? null)),
    });
}
/** 每个目标的时间线，按目标第一次出现的先后；没有任何一步的目标不出现。 */
export function demandArchiveTimelineOf(events, answers = []) {
    const draft = {
        targets: new Map(),
        deliveryTargets: new Map(),
        outcomeAt: new Map(),
        firstDecisionAt: new Map(),
    };
    for (const event of events)
        READERS.get(event.eventType)?.(draft, event);
    for (const answer of answers) {
        addRow(draft, answer.targetTaskId, answer.recordedAt, { kind: "answer-recorded" });
    }
    return Object.freeze([...draft.targets.entries()].map(([targetTaskId, target]) => finish(draft, targetTaskId, target)));
}
