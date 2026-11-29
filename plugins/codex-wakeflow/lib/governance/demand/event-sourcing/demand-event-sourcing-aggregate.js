import { failWith, ModuleError } from "../../../foundation/error/module-error.js";
import { computeDemandAggregateStateDigest } from "../model/demand-aggregate-state-wire.js";
import { assertSupportedDemandEventSourcingStateModelVersion } from "./demand-event-sourcing-state-version.js";
import { computeDemandEventSourcingStoredEventDigest } from "./demand-event-sourcing-stored-event.js";
import { upcastDemandEventSourcingStoredEvent } from "./demand-event-sourcing-upcaster.js";
class DemandEventSourcingAggregateError extends ModuleError {
    static code = "wakeflow-demand-event-sourcing-aggregate";
}
const fail = failWith(DemandEventSourcingAggregateError);
/**
 * 由已经带类型的事实合成一次聚合重建结果，并核对它们之间的关系。
 *
 * 两个调用方交来的都是认定过的值：重放一条提交得到的（提交与封装由各自的解析认定，状态是归约器的输出），
 * 或从快照恢复的（快照文档的解析认定了状态与游标）。这里不再重新解析标识、摘要、流位置与状态；查的是类型
 * 说不出的东西：最后一个事件的状态模型版本受支持、事件本身升级得上来，游标、事件、状态与三个摘要彼此相符。
 */
export function createDemandEventSourcingAggregate(facts) {
    const { demandId, commitSequence, streamRevision, lastEvent, lastEventDigest, state, stateDigest, } = facts;
    assertSupportedDemandEventSourcingStateModelVersion(lastEvent.resultingStateModelVersion, "$/lastEvent/resultingStateModelVersion");
    upcastDemandEventSourcingStoredEvent(lastEvent);
    if (commitSequence > streamRevision ||
        lastEvent.demandId !== demandId ||
        lastEvent.streamRevision !== streamRevision ||
        state.demandId !== demandId ||
        computeDemandEventSourcingStoredEventDigest(lastEvent) !== lastEventDigest ||
        computeDemandAggregateStateDigest(state) !== stateDigest ||
        lastEvent.resultingStateDigest !== stateDigest) {
        fail("relation", "$aggregate");
    }
    return Object.freeze({
        demandId,
        commitSequence,
        streamRevision,
        lastCommitDigest: facts.lastCommitDigest,
        lastEvent,
        lastEventDigest,
        state,
        stateDigest,
    });
}
