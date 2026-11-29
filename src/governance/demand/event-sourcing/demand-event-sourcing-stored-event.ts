import { parseDemandEventStreamRevision } from "../../../contracts/identity/demand-event-stream-position.js";
import type { Sha256Digest } from "../../../foundation/crypto/sha256.js";
import { type Fail, failWith, ModuleError } from "../../../foundation/error/module-error.js";
import type { DemandAggregateState } from "../model/demand-aggregate-state-model.js";
import { computeDemandAggregateStateDigest } from "../model/demand-aggregate-state-wire.js";
import {
  assertDemandEventRelations,
  type DemandUncommittedEvent,
} from "./demand-event-sourcing-event.js";
import { encodeCurrentDemandEventVersion } from "./demand-event-sourcing-event-version-codec.js";
import {
  computeDemandEventSourcingPersistedEventEnvelopeDigest,
  DEMAND_EVENT_SOURCING_PERSISTED_EVENT_ARTIFACT_KIND,
  DEMAND_EVENT_SOURCING_PERSISTED_EVENT_SCHEMA_VERSION,
  type DemandEventSourcingPersistedEventEnvelope,
  parseDemandEventSourcingPersistedEventEnvelope,
} from "./demand-event-sourcing-persisted-event-envelope.js";
import {
  DEMAND_EVENT_SOURCING_CURRENT_STATE_MODEL_VERSION,
  parseDemandEventSourcingStateModelVersion,
} from "./demand-event-sourcing-state-version.js";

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

export type DemandEventSourcingStoredEventErrorReason = "state";

class DemandEventSourcingStoredEventError extends ModuleError<DemandEventSourcingStoredEventErrorReason> {
  static override readonly code = "wakeflow-demand-event-sourcing-stored-event";
}

const fail: Fail<DemandEventSourcingStoredEventErrorReason> = failWith(
  DemandEventSourcingStoredEventError,
);

/**
 * 只解析跨版本稳定的事件封装；载荷由事件升版注册表延迟解释。`errorPath` 是事件在外层记录里的位置，
 * 封装的拒绝位置接在它后面。
 */
export function parseDemandEventSourcingStoredEvent(
  value: unknown,
  errorPath?: string,
): Readonly<DemandEventSourcingPersistedEventEnvelope> {
  return parseDemandEventSourcingPersistedEventEnvelope(value, errorPath);
}

const CURRENT_STATE_MODEL_VERSION = parseDemandEventSourcingStateModelVersion(
  DEMAND_EVENT_SOURCING_CURRENT_STATE_MODEL_VERSION,
);

/**
 * 根据当前事件和已经演进的状态编码最新持久化事件封装。
 *
 * 这是事件的写入边界：事件自己的关系在这里再查一次（调用方可以是决策器，也可以是别处建出的带类型的事件），
 * 事件数据由当前版本的 Schema 认定一次。封装按持久化形状的键序直接建出：标识、时刻与摘要已经带着品牌，流位置
 * 是数字品牌，在这里解析一次；提交记录落盘前还会连同它的每个封装整体过一遍提交的 Schema。
 */
export function createDemandEventSourcingStoredEvent(
  event: Readonly<DemandUncommittedEvent>,
  streamRevision: number,
  state: Readonly<DemandAggregateState>,
): Readonly<DemandEventSourcingPersistedEventEnvelope> {
  if (state.demandId !== event.demandId) fail("state", "$state/demandId");
  assertDemandEventRelations(event);
  const encoded = encodeCurrentDemandEventVersion(event);
  return Object.freeze({
    artifactKind: DEMAND_EVENT_SOURCING_STORED_EVENT_ARTIFACT_KIND,
    schemaVersion: DEMAND_EVENT_SOURCING_STORED_EVENT_SCHEMA_VERSION,
    eventId: event.eventId,
    demandId: event.demandId,
    streamRevision: parseDemandEventStreamRevision(streamRevision, "$/streamRevision"),
    recordedAt: event.recordedAt,
    eventType: encoded.eventType,
    eventVersion: encoded.eventVersion,
    data: encoded.data,
    resultingStateModelVersion: CURRENT_STATE_MODEL_VERSION,
    resultingStateDigest: computeDemandAggregateStateDigest(state),
  });
}

export function computeDemandEventSourcingStoredEventDigest(
  event: Readonly<DemandEventSourcingPersistedEventEnvelope>,
): Sha256Digest {
  return computeDemandEventSourcingPersistedEventEnvelopeDigest(event);
}
