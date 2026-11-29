import {
  parseWakeflowDurableIdOfKind,
  type WakeflowDurableId,
} from "../../../contracts/identity/wakeflow-durable-id.js";
import { parseSha256Digest, type Sha256Digest } from "../../../foundation/crypto/sha256.js";
import { parsePlainRecord } from "../../../foundation/data/passive-own-data.js";
import { type Fail, failWith, ModuleError } from "../../../foundation/error/module-error.js";
import type { DemandAggregateState } from "../model/demand-aggregate-state-model.js";
import {
  computeDemandAggregateStateDigest,
  parseDemandAggregateState,
} from "../model/demand-aggregate-state-wire.js";
import { assertSupportedDemandEventSourcingStateModelVersion } from "./demand-event-sourcing-state-version.js";
import type { DemandEventSourcingPersistedEventEnvelope } from "./demand-event-sourcing-persisted-event-envelope.js";
import {
  computeDemandEventSourcingStoredEventDigest,
  parseDemandEventSourcingStoredEvent,
} from "./demand-event-sourcing-stored-event.js";
import { upcastDemandEventSourcingStoredEvent } from "./demand-event-sourcing-upcaster.js";
import {
  type DemandEventCommitSequence,
  type DemandEventStreamRevision,
  parseDemandEventCommitSequence,
  parseDemandEventStreamRevision,
} from "../../../contracts/identity/demand-event-stream-position.js";

/**
 * Wakeflow Governance / Demand Event Sourcing：一次聚合重建结果。
 *
 * 聚合只保存当前状态、事件流游标和尾部证明，不携带完整历史事件数组。完整历史属于
 * 事件存储；完整审计通过流式重放独立完成。
 */

export interface DemandEventSourcingAggregate {
  readonly demandId: WakeflowDurableId<"demand">;
  readonly commitSequence: DemandEventCommitSequence;
  readonly streamRevision: DemandEventStreamRevision;
  readonly lastCommitDigest: Sha256Digest;
  readonly lastEvent: Readonly<DemandEventSourcingPersistedEventEnvelope>;
  readonly lastEventDigest: Sha256Digest;
  readonly state: Readonly<DemandAggregateState>;
  readonly stateDigest: Sha256Digest;
}

export type DemandEventSourcingAggregateErrorReason = "input" | "relation";

class DemandEventSourcingAggregateError extends ModuleError<DemandEventSourcingAggregateErrorReason> {
  static override readonly code = "wakeflow-demand-event-sourcing-aggregate";
}

const fail: Fail<DemandEventSourcingAggregateErrorReason> = failWith(
  DemandEventSourcingAggregateError,
);

const FIELDS = Object.freeze([
  "commitSequence",
  "demandId",
  "lastCommitDigest",
  "lastEvent",
  "lastEventDigest",
  "state",
  "stateDigest",
  "streamRevision",
] as const);

/**
 * 聚合的最后一个事件：先按存储形状解析，再确认它的状态模型版本受支持、事件本身升级得上来。各下层错误
 * 自己说出位置；存储形状的位置接在 `$/lastEvent` 之后。
 */
function parseAggregateLastEvent(
  value: unknown,
): Readonly<DemandEventSourcingPersistedEventEnvelope> {
  const lastEvent = parseDemandEventSourcingStoredEvent(value, "$/lastEvent");
  assertSupportedDemandEventSourcingStateModelVersion(
    lastEvent.resultingStateModelVersion,
    "$/lastEvent/resultingStateModelVersion",
  );
  upcastDemandEventSourcingStoredEvent(lastEvent);
  return lastEvent;
}

/** 对进程内聚合游标和状态事实执行完整的防御性复验。 */
export function parseDemandEventSourcingAggregate(
  value: unknown,
): Readonly<DemandEventSourcingAggregate> {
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
  if (
    commitSequence > streamRevision ||
    lastEvent.demandId !== demandId ||
    lastEvent.streamRevision !== streamRevision ||
    state.demandId !== demandId ||
    computeDemandEventSourcingStoredEventDigest(lastEvent) !== lastEventDigest ||
    computeDemandAggregateStateDigest(state) !== stateDigest ||
    lastEvent.resultingStateDigest !== stateDigest
  ) {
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
