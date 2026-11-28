import { parseWakeflowDurableIdOfKind, } from "../../../contracts/identity/wakeflow-durable-id.js";
import { parseSha256Digest } from "../../../foundation/crypto/sha256.js";
import { parsePlainRecord } from "../../../foundation/data/passive-own-data.js";
import { failWith, ModuleError } from "../../../foundation/error/module-error.js";
import { computeDemandAggregateStateDigest, parseDemandAggregateState, } from "../model/demand-aggregate-state.js";
import { assertSupportedDemandEventSourcingStateModelVersion } from "./demand-event-sourcing-state-version.js";
import { computeDemandEventSourcingStoredEventDigest, parseDemandEventSourcingStoredEvent, } from "./demand-event-sourcing-stored-event.js";
import { upcastDemandEventSourcingStoredEvent } from "./demand-event-sourcing-upcaster.js";
import { parseDemandEventCommitSequence, parseDemandEventStreamRevision, } from "../../../contracts/identity/demand-event-stream-position.js";
class DemandEventSourcingAggregateError extends ModuleError {
    static code = "wakeflow-demand-event-sourcing-aggregate";
}
const fail = failWith(DemandEventSourcingAggregateError);
const FIELDS = Object.freeze([
    "commitSequence",
    "demandId",
    "lastCommitDigest",
    "lastEvent",
    "lastEventDigest",
    "state",
    "stateDigest",
    "streamRevision",
]);
/**
 * 聚合的最后一个事件：先按存储形状解析，再确认它的状态模型版本受支持、事件本身升级得上来。各下层错误
 * 自己说出位置；存储形状的位置接在 `$/lastEvent` 之后。
 */
function parseAggregateLastEvent(value) {
    const lastEvent = parseDemandEventSourcingStoredEvent(value, "$/lastEvent");
    assertSupportedDemandEventSourcingStateModelVersion(lastEvent.resultingStateModelVersion, "$/lastEvent/resultingStateModelVersion");
    upcastDemandEventSourcingStoredEvent(lastEvent);
    return lastEvent;
}
/** 对进程内聚合游标和状态事实执行完整的防御性复验。 */
export function parseDemandEventSourcingAggregate(value) {
    const record = parsePlainRecord(value, "$aggregate");
    const keys = Object.keys(record).sort();
    if (keys.length !== FIELDS.length || keys.some((key, index) => key !== FIELDS[index])) {
        fail("input", "$aggregate");
    }
    const demandId = parseWakeflowDurableIdOfKind(record.demandId, "demand", "$/demandId");
    const lastEvent = parseAggregateLastEvent(record.lastEvent);
    const state = parseDemandAggregateState(record.state, "$/state");
    const streamRevision = parseDemandEventStreamRevision(record.streamRevision, "$/streamRevision");
    const commitSequence = parseDemandEventCommitSequence(record.commitSequence, "$/commitSequence");
    const lastEventDigest = parseSha256Digest(record.lastEventDigest, "$/lastEventDigest");
    const stateDigest = parseSha256Digest(record.stateDigest, "$/stateDigest");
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
        lastCommitDigest: parseSha256Digest(record.lastCommitDigest, "$/lastCommitDigest"),
        lastEvent,
        lastEventDigest,
        state,
        stateDigest,
    });
}
