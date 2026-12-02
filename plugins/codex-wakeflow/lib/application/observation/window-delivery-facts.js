import { OperationAbortedError } from "../../foundation/node/abort-signal.js";
import { demandEventLookup } from "../../governance/demand/demand-append.js";
import { closeDemandOperationRoot, openDemandOperationRoot, } from "../../governance/demand/demand-operation-authority-context.js";
import { classifyTargetSessionPrompts } from "../../governance/result/target-session-prompts.js";
import { listHelperNudgeRecords } from "../../kernel/helper-observation-file.js";
import { HOST_HOOK_RECORDS_MAXIMUM, readHostHookObservationRecord, readHostHookObservations, } from "../../kernel/hook-observations.js";
/** 这一代投递被接受时点名的落地记录；还没被接受、或接受的证据不是 hook 记录时为 null。 */
async function landingOf(input, outcomes) {
    const accepted = outcomes
        .map((entry) => entry.event.data.outcome)
        .filter((outcome) => outcome.generation === input.claim.holder.generation &&
        outcome.disposition === "accepted" &&
        outcome.evidence.hookRecordId !== null)
        .at(-1);
    const recordId = accepted?.evidence.hookRecordId ?? null;
    if (recordId === null)
        return null;
    const read = await readHostHookObservationRecord(input.root, input.hostId, recordId, {
        ...(input.signal === undefined ? {} : { signal: input.signal }),
    });
    return read === null
        ? null
        : Object.freeze({
            recordId,
            recordedAt: read.record.recordedAt,
            sessionId: read.record.sessionId,
        });
}
/** 落地之后会话里的记录：不是 Controller 发的提示条数，与最后一条记录之后静了多久。 */
async function afterLanding(input, landing) {
    const signal = input.signal === undefined ? {} : { signal: input.signal };
    const inventory = await readHostHookObservations(input.root, input.hostId, { sessionId: landing.sessionId, since: landing.recordedAt, limit: HOST_HOOK_RECORDS_MAXIMUM }, signal);
    if (!inventory.complete || inventory.unreadable > 0)
        return null;
    const records = inventory.records.filter((record) => record.recordId !== landing.recordId);
    const nudges = await listHelperNudgeRecords(input.root, input.hostId, input.signal);
    const prompts = classifyTargetSessionPrompts({
        from: landing.recordedAt,
        until: input.now,
        records: records.filter((record) => record.event === "user-prompt-submit"),
        nudgeDigests: new Set(nudges
            .filter((nudge) => nudge.windowId === input.claim.windowId)
            .map((nudge) => nudge.textDigest)),
    });
    const latest = Math.max(Date.parse(landing.recordedAt), ...records.map((record) => Date.parse(record.recordedAt)));
    return Object.freeze({
        outside: prompts.outsidePrompts,
        quietMilliseconds: Math.max(0, Date.parse(input.now) - latest),
    });
}
async function readDeliveryFacts(input, demandRoot) {
    const events = demandEventLookup(demandRoot, input.signal);
    const resultImported = (await events.targetResult(input.claim.claimId)) !== null;
    const landing = await landingOf(input, await events.deliveryOutcomes(input.claim.holder.deliveryId));
    if (landing === null) {
        return Object.freeze({
            landing: null,
            resultImported,
            outsidePromptsSinceLanding: 0,
            quietMilliseconds: 0,
        });
    }
    const after = await afterLanding(input, landing);
    if (after === null)
        return null;
    return Object.freeze({
        landing: Object.freeze({ recordId: landing.recordId, recordedAt: landing.recordedAt }),
        resultImported,
        outsidePromptsSinceLanding: after.outside,
        quietMilliseconds: after.quietMilliseconds,
    });
}
export async function observeWindowDelivery(input) {
    let demandRoot = null;
    try {
        demandRoot = await openDemandOperationRoot(input.root, input.claim.holder.demandId);
        return await readDeliveryFacts(input, demandRoot);
    }
    catch (error) {
        if (error instanceof OperationAbortedError || input.signal?.aborted === true)
            throw error;
        return null;
    }
    finally {
        if (demandRoot !== null)
            await closeDemandOperationRoot(demandRoot).catch(() => undefined);
    }
}
