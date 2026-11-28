/**
 * 此文件由 Wakeflow JSON Schema 生成，禁止手工修改。
 * Source: src/contracts/schemas/entrypoints/wakeflow-rearm-delivery-request.schema.json
 */

import type { PrefixedUuidV4 as WakeflowBrandPrefixedUuidV4 } from "../../../foundation/identity/uuid-v4.js";
import type { RuntimeJsonSchema } from "../../../foundation/schema/runtime-json-schema.js";

export type DemandId = WakeflowBrandPrefixedUuidV4<"demand">
export type DeliveryId = WakeflowBrandPrefixedUuidV4<"target-delivery">

/**
 * Rearm one delivery: a rejected target deliveryId gets a fresh claim and fence (generation plus one, same envelope); a callback deliveryId re-issues the wake-controller permit against the current Controller binding.
 */
export interface WakeflowRearmDeliveryRequestV1 {
/**
 * Absolute path of the existing Wakeflow workspace root.
 */
root: string
demandId: DemandId
/**
 * Client-generated key binding this request to at most one commit.
 */
idempotencyKey: string
/**
 * Optional; leave it out to append at the current revision. When given it must equal the current revision.
 */
expectedStreamRevision?: number
deliveryId: DeliveryId
}

/** 递归冻结生成的 Schema，阻止校验器首次使用前发生嵌套漂移。 */
function freezeGeneratedSchema<Value>(value: Value): Readonly<Value> {
  if (value !== null && typeof value === "object" && !Object.isFrozen(value)) {
    for (const child of Object.values(value)) freezeGeneratedSchema(child);
    Object.freeze(value);
  }
  return value;
}

/** 从 JSON 文本恢复 Schema，保留 `__proto__` 等普通 JSON 自有键。 */
function restoreGeneratedSchema(
  serialized: string,
): Readonly<Record<string, unknown>> {
  const value: unknown = JSON.parse(serialized);
  if (value === null || Array.isArray(value) || typeof value !== "object") {
    throw new TypeError("Generated Schema must be an object.");
  }
  return freezeGeneratedSchema(value as Record<string, unknown>);
}

/** Ajv 严格校验器使用的 Schema 派生运行时权威，与同一 Schema 生成的值类型成对；不得手工修改。 */
export const WAKEFLOW_REARM_DELIVERY_REQUEST_SCHEMA = restoreGeneratedSchema("{\"$schema\":\"https://json-schema.org/draft/2020-12/schema\",\"$id\":\"urn:wakeflow:entrypoints:rearm-delivery-request:v1\",\"x-wakeflow-runtime-export\":\"WAKEFLOW_REARM_DELIVERY_REQUEST_SCHEMA\",\"title\":\"WakeflowRearmDeliveryRequestV1\",\"description\":\"Rearm one delivery: a rejected target deliveryId gets a fresh claim and fence (generation plus one, same envelope); a callback deliveryId re-issues the wake-controller permit against the current Controller binding.\",\"$comment\":\"At most three target-mode rearms per envelope; beyond that the target must be prepared again with a new envelope.\",\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"root\",\"demandId\",\"idempotencyKey\",\"deliveryId\"],\"properties\":{\"root\":{\"type\":\"string\",\"minLength\":1,\"description\":\"Absolute path of the existing Wakeflow workspace root.\"},\"demandId\":{\"$ref\":\"#/$defs/demandId\"},\"idempotencyKey\":{\"type\":\"string\",\"minLength\":1,\"maxLength\":128,\"pattern\":\"^[A-Za-z0-9._:-]+$\",\"description\":\"Client-generated key binding this request to at most one commit.\"},\"expectedStreamRevision\":{\"type\":\"integer\",\"minimum\":1,\"maximum\":9007199254740991,\"description\":\"Optional; leave it out to append at the current revision. When given it must equal the current revision.\"},\"deliveryId\":{\"$ref\":\"#/$defs/deliveryId\"}},\"$defs\":{\"demandId\":{\"type\":\"string\",\"pattern\":\"^demand_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"deliveryId\":{\"type\":\"string\",\"pattern\":\"^target-delivery_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"}}}") as RuntimeJsonSchema<WakeflowRearmDeliveryRequestV1>;
