import type { WakeflowDurableId } from "../../../contracts/identity/wakeflow-durable-id.js";
import type { Sha256Digest } from "../../../foundation/crypto/sha256.js";
import { type Fail, failWith, ModuleError } from "../../../foundation/error/module-error.js";
import type { DemandAggregateState } from "../model/demand-aggregate-state-model.js";
import { computeDemandAggregateStateDigest } from "../model/demand-aggregate-state-wire.js";
import { assertSupportedDemandEventSourcingStateModelVersion } from "./demand-event-sourcing-state-version.js";
import type { DemandEventSourcingPersistedEventEnvelope } from "./demand-event-sourcing-persisted-event-envelope.js";
import { computeDemandEventSourcingStoredEventDigest } from "./demand-event-sourcing-stored-event.js";
import { upcastDemandEventSourcingStoredEvent } from "./demand-event-sourcing-upcaster.js";
import type {
  DemandEventCommitSequence,
  DemandEventStreamRevision,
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

export type DemandEventSourcingAggregateErrorReason = "relation";

class DemandEventSourcingAggregateError extends ModuleError<DemandEventSourcingAggregateErrorReason> {
  static override readonly code = "wakeflow-demand-event-sourcing-aggregate";
}

const fail: Fail<DemandEventSourcingAggregateErrorReason> = failWith(
  DemandEventSourcingAggregateError,
);

/**
 * 由已经带类型的事实合成一次聚合重建结果，并核对它们之间的关系。
 *
 * 两个调用方交来的都是认定过的值：重放一条提交得到的（提交与封装由各自的解析认定，状态是归约器的输出），
 * 或从快照恢复的（快照文档的解析认定了状态与游标）。这里不再重新解析标识、摘要、流位置与状态；查的是类型
 * 说不出的东西：最后一个事件的状态模型版本受支持、事件本身升级得上来，游标、事件、状态与三个摘要彼此相符。
 */
export function createDemandEventSourcingAggregate(
  facts: Readonly<DemandEventSourcingAggregate>,
): Readonly<DemandEventSourcingAggregate> {
  const {
    demandId,
    commitSequence,
    streamRevision,
    lastEvent,
    lastEventDigest,
    state,
    stateDigest,
  } = facts;
  assertSupportedDemandEventSourcingStateModelVersion(
    lastEvent.resultingStateModelVersion,
    "$/lastEvent/resultingStateModelVersion",
  );
  upcastDemandEventSourcingStoredEvent(lastEvent);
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
    lastCommitDigest: facts.lastCommitDigest,
    lastEvent,
    lastEventDigest,
    state,
    stateDigest,
  });
}
