import type { Sha256Digest } from "../../../foundation/crypto/sha256.js";
import { type Fail, failWith, ModuleError } from "../../../foundation/error/module-error.js";
import {
  computeDemandAggregateStateDigest,
  type DemandAggregateState,
} from "../model/demand-aggregate-state.js";
import type { DemandUncommittedEvent } from "./demand-event-sourcing-event.js";
import { encodeCurrentDemandEventVersion } from "./demand-event-sourcing-event-version-codec.js";
import {
  computeDemandEventSourcingPersistedEventEnvelopeDigest,
  DEMAND_EVENT_SOURCING_PERSISTED_EVENT_ARTIFACT_KIND,
  DEMAND_EVENT_SOURCING_PERSISTED_EVENT_SCHEMA_VERSION,
  type DemandEventSourcingPersistedEventEnvelope,
  DemandEventSourcingPersistedEventEnvelopeError,
  parseDemandEventSourcingPersistedEventEnvelope,
} from "./demand-event-sourcing-persisted-event-envelope.js";
import { DEMAND_EVENT_SOURCING_CURRENT_STATE_MODEL_VERSION } from "./demand-event-sourcing-state-version.js";

/**
 * Demand 事件溯源持久化事件的兼容门面和当前版本写入器。
 *
 * 事件封装准入、版本编解码器、事件升版转换器和当前事件模型分别属于相邻模块。
 * 本模块保留 Event Store 与 Commit 使用的稳定名称，并保证写入器只产生各事件家族
 * 的最新版本。
 */

const DEMAND_EVENT_SOURCING_STORED_EVENT_ARTIFACT_KIND =
  DEMAND_EVENT_SOURCING_PERSISTED_EVENT_ARTIFACT_KIND;
const DEMAND_EVENT_SOURCING_STORED_EVENT_SCHEMA_VERSION =
  DEMAND_EVENT_SOURCING_PERSISTED_EVENT_SCHEMA_VERSION;

export type DemandEventSourcingStoredEvent = DemandEventSourcingPersistedEventEnvelope;

export type DemandEventSourcingStoredEventErrorReason =
  | "json"
  | "schema"
  | "revision"
  | "digest"
  | "state-version"
  | "state";

export class DemandEventSourcingStoredEventError extends ModuleError<DemandEventSourcingStoredEventErrorReason> {
  static override readonly code = "wakeflow-demand-event-sourcing-stored-event";
}

const fail: Fail<DemandEventSourcingStoredEventErrorReason> = failWith(
  DemandEventSourcingStoredEventError,
);

const EVENT_JSON_ROOT = "$event";

/**
 * 封装说出的位置相对事件本身（`$/recordedAt`，JSON 准入时是 `$event/…`）；调用方给了事件所在的位置
 * （`$/lastEvent`）时接在它后面。
 */
function eventFieldPath(errorPath: string | undefined, path: string): string {
  if (errorPath === undefined) return path;
  if (path.startsWith("$/")) return `${errorPath}${path.slice(1)}`;
  if (path.startsWith(EVENT_JSON_ROOT)) return `${errorPath}${path.slice(EVENT_JSON_ROOT.length)}`;
  return errorPath;
}

function mapEnvelopeError(
  error: DemandEventSourcingPersistedEventEnvelopeError,
  errorPath: string | undefined,
): never {
  const path = eventFieldPath(errorPath, error.path);
  if (error.reason === "json") fail("json", path);
  if (error.reason === "revision") fail("revision", path);
  if (error.reason === "digest") fail("digest", path);
  if (error.reason === "state-version") fail("state-version", path);
  fail("schema", path);
}

/**
 * 只解析跨版本稳定的事件封装；载荷由事件升版注册表延迟解释。`errorPath` 是事件在外层记录里的位置，
 * 拒绝的位置接在它后面。
 */
export function parseDemandEventSourcingStoredEvent(
  value: unknown,
  errorPath?: string,
): Readonly<DemandEventSourcingStoredEvent> {
  try {
    return parseDemandEventSourcingPersistedEventEnvelope(value);
  } catch (error: unknown) {
    if (error instanceof DemandEventSourcingPersistedEventEnvelopeError) {
      mapEnvelopeError(error, errorPath);
    }
    throw error;
  }
}

/** 根据当前事件和已经演进的状态编码最新持久化事件封装。 */
export function createDemandEventSourcingStoredEvent(
  event: Readonly<DemandUncommittedEvent>,
  streamRevision: number,
  state: Readonly<DemandAggregateState>,
): Readonly<DemandEventSourcingStoredEvent> {
  if (state.demandId !== event.demandId) fail("state", "$state/demandId");
  const encoded = encodeCurrentDemandEventVersion(event);
  return parseDemandEventSourcingStoredEvent({
    artifactKind: DEMAND_EVENT_SOURCING_STORED_EVENT_ARTIFACT_KIND,
    schemaVersion: DEMAND_EVENT_SOURCING_STORED_EVENT_SCHEMA_VERSION,
    eventId: event.eventId,
    demandId: event.demandId,
    streamRevision,
    recordedAt: event.recordedAt,
    eventType: encoded.eventType,
    eventVersion: encoded.eventVersion,
    data: encoded.data,
    resultingStateModelVersion: DEMAND_EVENT_SOURCING_CURRENT_STATE_MODEL_VERSION,
    resultingStateDigest: computeDemandAggregateStateDigest(state),
  });
}

export function computeDemandEventSourcingStoredEventDigest(
  event: Readonly<DemandEventSourcingStoredEvent>,
): Sha256Digest {
  return computeDemandEventSourcingPersistedEventEnvelopeDigest(event);
}
