import { WAKEFLOW_SHA256_DIGEST_SCHEMA } from "../../../contracts/generated/foundation/sha256-digest.generated.js";
import { WAKEFLOW_UTC_INSTANT_SCHEMA } from "../../../contracts/generated/foundation/utc-instant.generated.js";
import { WAKEFLOW_DEMAND_EVENT_SOURCING_STORED_EVENT_SCHEMA } from "../../../contracts/generated/governance/demand/demand-event-sourcing-stored-event.generated.js";
import type { WakeflowDurableId } from "../../../contracts/identity/wakeflow-durable-id.js";
import { computeCanonicalJsonSha256Digest } from "../../../foundation/crypto/canonical-json-sha256.js";
import type { Sha256Digest } from "../../../foundation/crypto/sha256.js";
import {
  type JsonObject,
  type JsonValue,
  parseJsonValue,
} from "../../../foundation/data/json-value.js";
import { type Fail, failWith, ModuleError } from "../../../foundation/error/module-error.js";
import { createRuntimeJsonSchemaValidator } from "../../../foundation/schema/runtime-json-schema.js";
import { parseUtcInstant, type UtcInstant } from "../../../foundation/time/utc-instant.js";
import {
  type DemandEventSourcingStateModelVersion,
  parseDemandEventSourcingStateModelVersion,
} from "./demand-event-sourcing-state-version.js";
import {
  type DemandEventStreamRevision,
  parseDemandEventStreamRevision,
} from "../../../contracts/identity/demand-event-stream-position.js";

/**
 * Wakeflow Governance / Demand Event Sourcing：跨事件版本稳定的持久化事件封装。
 *
 * 本层只解析事件标识、位置、类型与版本路由、原始 JSON 数据和历史状态摘要元数据。
 * 它不决定 `eventType` 是否受支持，也不把数据解释为当前版本的领域事件。
 */

export const DEMAND_EVENT_SOURCING_PERSISTED_EVENT_ARTIFACT_KIND =
  "wakeflow-demand-event-sourcing-event" as const;
export const DEMAND_EVENT_SOURCING_PERSISTED_EVENT_SCHEMA_VERSION = 1 as const;

export interface DemandEventSourcingPersistedEventEnvelope {
  readonly artifactKind: typeof DEMAND_EVENT_SOURCING_PERSISTED_EVENT_ARTIFACT_KIND;
  readonly schemaVersion: typeof DEMAND_EVENT_SOURCING_PERSISTED_EVENT_SCHEMA_VERSION;
  readonly eventId: WakeflowDurableId<"demand-event">;
  readonly demandId: WakeflowDurableId<"demand">;
  readonly streamRevision: DemandEventStreamRevision;
  readonly recordedAt: UtcInstant;
  readonly eventType: string;
  readonly eventVersion: number;
  readonly data: Readonly<JsonObject>;
  readonly resultingStateModelVersion: DemandEventSourcingStateModelVersion;
  readonly resultingStateDigest: Sha256Digest;
}

export type DemandEventSourcingPersistedEventEnvelopeErrorReason = "schema";

class DemandEventSourcingPersistedEventEnvelopeError extends ModuleError<DemandEventSourcingPersistedEventEnvelopeErrorReason> {
  static override readonly code = "wakeflow-demand-event-sourcing-persisted-event-envelope";
}

const fail: Fail<DemandEventSourcingPersistedEventEnvelopeErrorReason> = failWith(
  DemandEventSourcingPersistedEventEnvelopeError,
);

const validateWire = createRuntimeJsonSchemaValidator(
  WAKEFLOW_DEMAND_EVENT_SOURCING_STORED_EVENT_SCHEMA,
  [WAKEFLOW_SHA256_DIGEST_SCHEMA, WAKEFLOW_UTC_INSTANT_SCHEMA],
);

function isJsonObject(value: JsonValue): value is JsonObject {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

/**
 * 事件数据是一个独立、递归冻结的 JSON 对象：不是合法 JSON 由 JSON 准入报出，不是对象是 schema。读回封装
 * 与写入器编码当前事件用的是同一步。
 */
export function parseDemandEventSourcingPersistedEventData(
  value: unknown,
  path: string,
): Readonly<JsonObject> {
  const data = parseJsonValue(value, path);
  if (!isJsonObject(data)) fail("schema", path);
  return data;
}

/**
 * 解析 envelope；未知 eventType/eventVersion 在本层仍是有效路由事实。`errorPath` 是事件在外层记录里的
 * 位置（`$/lastEvent`、`$/events/0`）：拒绝的位置接在它后面。单独解析时不给，位置相对事件本身（JSON
 * 准入的根是 `$event`）。各字段的值错误由各自的解析器说出。
 */
export function parseDemandEventSourcingPersistedEventEnvelope(
  value: unknown,
  errorPath?: string,
): Readonly<DemandEventSourcingPersistedEventEnvelope> {
  const json = parseJsonValue(value, errorPath ?? "$event");
  const base = errorPath ?? "$";
  const result = validateWire(json);
  if (!result.ok) fail("schema", `${base}${result.path.slice(1)}`);
  const wire = result.value;
  const recordedAt = parseUtcInstant(wire.recordedAt, `${base}/recordedAt`);
  const data = parseDemandEventSourcingPersistedEventData(wire.data, `${base}/data`);
  const resultingStateModelVersion = parseDemandEventSourcingStateModelVersion(
    wire.resultingStateModelVersion,
    `${base}/resultingStateModelVersion`,
  );
  const streamRevision = parseDemandEventStreamRevision(
    wire.streamRevision,
    `${base}/streamRevision`,
  );
  return Object.freeze({
    artifactKind: DEMAND_EVENT_SOURCING_PERSISTED_EVENT_ARTIFACT_KIND,
    schemaVersion: DEMAND_EVENT_SOURCING_PERSISTED_EVENT_SCHEMA_VERSION,
    eventId: wire.eventId,
    demandId: wire.demandId,
    streamRevision,
    recordedAt,
    eventType: wire.eventType,
    eventVersion: wire.eventVersion,
    data,
    resultingStateModelVersion,
    resultingStateDigest: wire.resultingStateDigest,
  });
}

/** 封装是本模块解析出来或写入器按同一形状建出来的带类型的值；规范 JSON 摘要自己做 JSON 准入。 */
export function computeDemandEventSourcingPersistedEventEnvelopeDigest(
  envelope: Readonly<DemandEventSourcingPersistedEventEnvelope>,
): Sha256Digest {
  return computeCanonicalJsonSha256Digest(envelope);
}
