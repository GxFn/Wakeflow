import type { DemandUncommittedEvent } from "./demand-event-sourcing-event.js";
import { decodeDemandEventSourcingPersistedEvent } from "./demand-event-sourcing-event-version-codec.js";
import { parseDemandEventSourcingPersistedEventEnvelope } from "./demand-event-sourcing-persisted-event-envelope.js";

/**
 * Wakeflow Governance / Demand Event Sourcing：持久化事件的版本演进与升版转换。
 *
 * 处理顺序依次为事件封装准入、事件家族编解码、逐级版本注册表转换和当前事件模型
 * 投影。未知类型或版本会在归约器执行前失败。本模块不修改持久化字节或摘要、不读取
 * 文件或快照，也不承担状态模型版本的历史摘要验证。失败由各层自己的错误说出（封装、
 * 版本演进、事件），读出事件的模块翻译一次。
 */

/** 把任一受支持的持久化版本转换为当前归约器事件。 */
export function upcastDemandEventSourcingStoredEvent(
  value: unknown,
): Readonly<DemandUncommittedEvent> {
  return decodeDemandEventSourcingPersistedEvent(
    parseDemandEventSourcingPersistedEventEnvelope(value),
  );
}
