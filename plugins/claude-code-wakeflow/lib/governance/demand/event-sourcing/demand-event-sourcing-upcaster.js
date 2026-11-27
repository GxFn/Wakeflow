import { failWith, ModuleError } from "../../../foundation/error/module-error.js";
import { EventSourcingVersionEvolutionError } from "../../../foundation/event-sourcing/event-sourcing-version-evolution.js";
import { DemandEventSourcingEventError, } from "./demand-event-sourcing-event.js";
import { decodeDemandEventSourcingPersistedEvent } from "./demand-event-sourcing-event-version-codec.js";
import { DemandEventSourcingPersistedEventEnvelopeError, parseDemandEventSourcingPersistedEventEnvelope, } from "./demand-event-sourcing-persisted-event-envelope.js";
export class DemandEventSourcingUpcasterError extends ModuleError {
    static code = "wakeflow-demand-event-sourcing-upcaster";
}
const fail = failWith(DemandEventSourcingUpcasterError);
/** 版本演进失败按位置与原因归类：事件类型不认、版本不认、编解码失败，其余是升级本身失败。 */
function failVersionEvolution(error) {
    if (error.path === "$/eventType") {
        fail("unsupported-event-type", "$/eventType", error);
    }
    if (error.reason === "unsupported-version") {
        fail("unsupported-version", "$/eventVersion", error);
    }
    if (error.reason === "codec")
        fail("codec", "$/data", error);
    fail("upcast", "$/data", error);
}
/** 把任一受支持的持久化版本转换为当前归约器事件。 */
export function upcastDemandEventSourcingStoredEvent(value) {
    let envelope;
    try {
        envelope = parseDemandEventSourcingPersistedEventEnvelope(value);
    }
    catch (error) {
        if (error instanceof DemandEventSourcingPersistedEventEnvelopeError) {
            fail("input", error.path, error);
        }
        throw error;
    }
    try {
        return decodeDemandEventSourcingPersistedEvent(envelope);
    }
    catch (error) {
        if (error instanceof EventSourcingVersionEvolutionError)
            failVersionEvolution(error);
        if (error instanceof DemandEventSourcingEventError) {
            fail("event", "$event", error);
        }
        throw error;
    }
}
