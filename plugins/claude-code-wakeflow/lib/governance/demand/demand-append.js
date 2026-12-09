import { signalOptions } from "../../foundation/node/abort-signal.js";
import { fail } from "../../kernel/error.js";
import { deriveDemandCommitId } from "../../kernel/ids.js";
import { closeDemandOperationAuthorityContext, DemandOperationAuthorityContextError, failDemandOperationContext, failIfDemandArchived, openDemandOperationAuthorityContext, } from "./demand-operation-authority-context.js";
import { DemandEventSourcingCommandHandlerError, executeDemandEventSourcingCommand, } from "./event-sourcing/demand-event-sourcing-command-handler.js";
import { DemandEventSourcingRepository, DemandEventSourcingRepositoryError, } from "./event-sourcing/demand-event-sourcing-repository.js";
import { upcastDemandEventSourcingStoredEvent } from "./event-sourcing/demand-event-sourcing-upcaster.js";
import { computeDemandEventStreamCommitDigest, } from "./event-sourcing/demand-event-stream-commit.js";
/** Demand 打不开或关不上时的公开回答都指向请求的 Demand（Config 的失败指向 `$config`）。 */
export async function openDemandToolAuthority(root, demandId, signal) {
    try {
        return await openDemandOperationAuthorityContext(root, demandId, signal);
    }
    catch (error) {
        if (error instanceof DemandOperationAuthorityContextError) {
            await failIfDemandArchived(root, demandId, error, "$request.demandId", signal);
            failDemandOperationContext(error, "$request.demandId");
        }
        throw error;
    }
}
export async function closeDemandToolAuthority(authority) {
    try {
        await closeDemandOperationAuthorityContext(authority);
    }
    catch (error) {
        if (error instanceof DemandOperationAuthorityContextError) {
            failDemandOperationContext(error, "$request.demandId");
        }
        throw error;
    }
}
/** 读事件流的失败对调用方是同一件事：请求的 Demand 的事件流读不出。 */
function failEventStream(error) {
    if (error instanceof DemandEventSourcingRepositoryError) {
        fail("io-failure", "event-stream", "$request.demandId", { cause: error });
    }
    throw error;
}
async function readEventStream(read) {
    try {
        return await read();
    }
    catch (error) {
        failEventStream(error);
    }
}
export function demandEventLookup(demandRoot, signal) {
    const repository = new DemandEventSourcingRepository(demandRoot);
    const options = signalOptions(signal);
    return Object.freeze({
        plannedTask: (taskPackageId) => readEventStream(() => repository.findTargetTaskPlannedEvent(taskPackageId, options)),
        preparedDelivery: (deliveryId) => readEventStream(() => repository.findDeliveryPreparedEvent(deliveryId, options)),
        deliveryOutcomes: (deliveryId) => readEventStream(() => repository.findDeliveryOutcomeRecordedEvents(deliveryId, options)),
        targetResult: (claimId) => readEventStream(() => repository.findTargetResultRecordedEvent(claimId, options)),
        history: () => readEventStream(() => repository.auditTargetResultHistory(options)),
        current: () => readEventStream(async () => (await repository.load(options))?.aggregate ?? null),
    });
}
/** 这次投递准备时封存的信封；事件流里没有这次投递是 null，由切片说出自己的 `not-found`。 */
export async function preparedEnvelopeOf(events, deliveryId) {
    return (await events.preparedDelivery(deliveryId))?.event.data.envelope ?? null;
}
/** 命令处理器的失败：领域规则的拒绝指向切片给的字段，其余各有固定的回答；每一行都带着原因。 */
const HANDLER_REFUSALS = Object.freeze({
    "concurrency-conflict": [
        "concurrency-conflict",
        "stream-revision",
        "$request.expectedStreamRevision",
    ],
    "idempotency-conflict": ["idempotency-mismatch", "request-digest", "$request.idempotencyKey"],
    input: ["invalid-request", "command", "$request"],
    stream: ["io-failure", "event-stream", "$request.demandId"],
});
function failAppend(error, decisionPath) {
    if (error instanceof DemandEventSourcingCommandHandlerError) {
        if (error.reason === "decision-rejected") {
            fail("precondition-failed", "decision-rejected", decisionPath, { cause: error });
        }
        const [code, reason, path] = HANDLER_REFUSALS[error.reason];
        fail(code, reason, path, { cause: error });
    }
    throw error;
}
/** 补偿按登记的逆序撤回；补偿本身是尽力而为，它的失败不盖过让它运行的那个失败。 */
async function releaseHolds(holds) {
    for (const release of [...holds].reverse()) {
        try {
            await release();
        }
        catch {
            // 残留由它自己的恢复门处理（例如 endpoint 的 release-claim）。
        }
    }
}
function isAppendEventOf(event, eventTypes) {
    return eventTypes.some((eventType) => eventType === event.eventType);
}
async function replayCommit(scope, input, steps, commit, aggregate) {
    const event = upcastDemandEventSourcingStoredEvent(commit.events[0]);
    if (!isAppendEventOf(event, steps.eventTypes)) {
        fail("precondition-failed", "commit-kind", "$request.idempotencyKey");
    }
    return Object.freeze({
        disposition: "idempotent",
        commit,
        aggregate,
        outcome: await steps.replay(scope, input, commit, event),
    });
}
/** 执行一次幂等追加；`scope` 原样交给切片的三步。 */
export async function appendDemandCommand(scope, request, requestDigest, input, steps, options) {
    const { demandRoot, loaded } = scope.authority;
    const current = loaded.aggregate.streamRevision;
    const binding = Object.freeze({
        demandId: request.demandId,
        commitId: deriveDemandCommitId(request.demandId, request.idempotencyKey),
        idempotencyKey: request.idempotencyKey,
        requestDigest,
        expectedStreamRevision: request.expectedStreamRevision ?? current,
    });
    const repository = new DemandEventSourcingRepository(demandRoot);
    // 幂等键先于任何领域校验解析：重试不该因为之后才成立的条件被误拒。查找拿打开时加载的聚合去对身份索引，
    // 没绑定过的键只读索引之后的提交（open-items K19）。
    const bound = await readEventStream(() => repository.findCommitByIdempotencyKey(binding.idempotencyKey, {
        loaded: loaded.aggregate,
        ...signalOptions(options.signal),
    }));
    if (bound !== null) {
        if (bound.idempotency?.requestDigest !== requestDigest) {
            fail("idempotency-mismatch", "request-digest", "$request.idempotencyKey");
        }
        return replayCommit(scope, input, steps, bound, loaded.aggregate);
    }
    // 过期修订在任何读取与声明之前拒绝，并说出观察到的修订。
    if (binding.expectedStreamRevision !== current) {
        fail("concurrency-conflict", "stream-revision", "$request.expectedStreamRevision", {
            details: { observed: String(current) },
        });
    }
    const holds = [];
    let decided;
    let executed;
    try {
        decided = await steps.decide(scope, input, binding, (release) => {
            holds.push(release);
        });
        executed = await executeDemandEventSourcingCommand(repository, decided.command, {
            commitId: binding.commitId,
            expectedStreamRevision: binding.expectedStreamRevision,
            idempotency: { key: binding.idempotencyKey, requestDigest },
            // 上面查过了：到打开时的那条提交为止没有绑定。流没有动，处理器就不查第二次。
            idempotencyKeyUnboundThrough: loaded.aggregate.commitSequence,
            writer: options.writer,
            ...signalOptions(options.signal),
        });
    }
    catch (error) {
        await releaseHolds(holds);
        failAppend(error, steps.decisionPath ?? "$request");
    }
    // 同键的并发赢家先落账：本次的决定作废，回答与重放相同。
    if (executed.disposition === "idempotent") {
        return replayCommit(scope, input, steps, executed.commit, executed.aggregate);
    }
    return Object.freeze({
        disposition: "committed",
        commit: executed.commit,
        aggregate: executed.aggregate,
        outcome: await steps.committed(scope, decided.pending, executed.commit),
    });
}
/** 结果里的提交回执：第一个事件、提交身份，与提交之后的状态摘要——都取自这条提交，重放也一样。 */
export function demandAppendReceipt(commit) {
    const [first] = commit.events;
    const last = commit.events.at(-1) ?? first;
    return Object.freeze({
        event: Object.freeze({ eventId: first.eventId, streamRevision: first.streamRevision }),
        commit: Object.freeze({
            commitId: commit.commitId,
            commitSequence: commit.commitSequence,
            commitDigest: computeDemandEventStreamCommitDigest(commit),
        }),
        stateDigest: last.resultingStateDigest,
    });
}
