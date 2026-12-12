import { OperationAbortedError } from "../../foundation/node/abort-signal.js";
import { demandEventLookup } from "../../governance/demand/demand-append.js";
import { targetAwaitingNewEnvelope } from "../../governance/demand/model/demand-aggregate-state-delivery.js";
import { closeDemandOperationRoot, openDemandOperationRoot, } from "../../governance/demand/demand-operation-authority-context.js";
import { classifyTargetSessionPrompts } from "../../governance/result/target-session-prompts.js";
import { listHelperNudgeRecords } from "../../kernel/helper-observation-file.js";
import { nextAt } from "../../kernel/next-projection.js";
import { HOST_HOOK_RECORDS_MAXIMUM, readHostHookObservationRecord, readHostHookObservations, } from "../../kernel/hook-observations.js";
import { listActiveDemandIds } from "./workspace-observation.js";
/**
 * 这一代投递被接受时点名的落地记录；没有记下发送时为 null（没发出去）。说不出时为 undefined，不能当成没落地（检出没了
 * 的那一行会撤回一份没落地的投递，把它记成发送前被拒）：发出去了而结局是 indeterminate——发送证明不了落地，之后没有
 * 落地记录也证明不了没落地；被接受了却说不出是哪一条——接受的证据不是 hook 记录，或那条记录读不出（过期清掉了、坏了）。
 */
async function landingOf(input, outcomes) {
    const generation = outcomes
        .map((entry) => entry.event.data.outcome)
        .filter((outcome) => outcome.generation === input.claim.holder.generation);
    const accepted = generation.filter((outcome) => outcome.disposition === "accepted").at(-1);
    if (accepted === undefined)
        return generation.at(-1)?.disposition === "indeterminate" ? undefined : null;
    const recordId = accepted.evidence.hookRecordId;
    if (recordId === null)
        return undefined;
    const read = await readHostHookObservationRecord(input.root, input.hostId, recordId, {
        ...(input.signal === undefined ? {} : { signal: input.signal }),
    });
    return read === null
        ? undefined
        : Object.freeze({
            recordId,
            recordedAt: read.record.recordedAt,
            sessionId: read.record.sessionId,
        });
}
/**
 * 落地之后会话里的记录：不是 Controller 发的提示条数、续跑短句条数，与最后一条记录之后静了多久。推过几次（判断的
 * 上限读它，L07 GP3）数的是：落地的会话里、落地之后、摘要等于这个窗口某条推送记录的提示——助手写下推送记录的
 * 每一种短句都算，重启带过去的那句也在内；三行把关：读全了才数、只读落地的会话、只认这个窗口的推送记录。
 */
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
        nudges: prompts.nudgePrompts,
        quietMilliseconds: Math.max(0, Date.parse(input.now) - latest),
    });
}
async function readDeliveryFacts(input, demandRoot) {
    const events = demandEventLookup(demandRoot, input.signal);
    const resultImported = (await events.targetResult(input.claim.claimId)) !== null;
    const landing = await landingOf(input, await events.deliveryOutcomes(input.claim.holder.deliveryId));
    if (landing === undefined)
        return null;
    if (landing === null) {
        return Object.freeze({
            landing: null,
            resultImported,
            outsidePromptsSinceLanding: 0,
            nudgesSinceLanding: 0,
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
        nudgesSinceLanding: after.nudges,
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
/**
 * 一个 Demand 当前聚合里、这个窗口上等新信封的目标（`targetAwaitingNewEnvelope`）；不是活动的 Demand 没有。status 从
 * 观察已读出的聚合取，inspect 从 Demand 根读出的取，同一个函数。
 */
export function earlierBindingDeliveryOfAggregate(aggregate, windowId, bindingId) {
    if (aggregate.state.lifecycle !== "active")
        return null;
    const target = targetAwaitingNewEnvelope(aggregate.state, windowId, bindingId);
    if (target === null)
        return null;
    return Object.freeze({
        demandId: aggregate.demandId,
        streamRevision: aggregate.streamRevision,
        targetTaskId: target.targetTaskId,
        workType: target.workType === "test" ? "test" : "implementation",
    });
}
/**
 * 重新准备那个目标的 `next`：准备前沿，带准备要的标识（与 Demand 路由给的 `next` 同一种形状）。inspect 给这个窗口的、
 * 带 demandId 的 status 给这个 Demand 的（1.4.12 E3c，H40）是同一步。
 */
export function earlierBindingPrepareNext(earlier) {
    const { demandId, streamRevision, targetTaskId, workType } = earlier;
    return nextAt(`${workType}-delivery-planning`, {
        subject: { demandId, streamRevision, targetTaskId },
    });
}
/** 一个 Demand 里等新信封的目标；读不出时为 null（只有取消上抛），Demand 的操作根总会关上。 */
async function earlierBindingDeliveryIn(input, demandId) {
    let demandRoot = null;
    try {
        demandRoot = await openDemandOperationRoot(input.root, demandId);
        const aggregate = await demandEventLookup(demandRoot, input.signal).current();
        if (aggregate === null)
            return null;
        return earlierBindingDeliveryOfAggregate(aggregate, input.windowId, input.bindingId);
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
/**
 * 不持有认领的窗口：它的目标有没有一份签发给了窗口先前绑定、准备换得掉的投递（还在飞或发送前被拒，1.4.12 E3c，
 * H40）。逐个读活动 Demand 的当前聚合，比较是 `earlierBindingDeliveryOfAggregate`（status 从它的观察读同一个函数）。读不出的 Demand 跳过：与别的旁证
 * 一样不让 inspect 失败，判断照没有这件事说；只有取消上抛。
 */
export async function observeEarlierBindingDelivery(input) {
    let demandIds;
    try {
        demandIds = await listActiveDemandIds(input.root, input.signal);
    }
    catch (error) {
        if (error instanceof OperationAbortedError || input.signal?.aborted === true)
            throw error;
        return null;
    }
    for (const demandId of demandIds) {
        const found = await earlierBindingDeliveryIn(input, demandId);
        if (found !== null)
            return found;
    }
    return null;
}
