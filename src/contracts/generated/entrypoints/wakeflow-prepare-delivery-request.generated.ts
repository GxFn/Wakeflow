/**
 * 此文件由 Wakeflow JSON Schema 生成，禁止手工修改。
 * Source: src/contracts/schemas/entrypoints/wakeflow-prepare-delivery-request.schema.json
 */

import type { PrefixedUuidV4 as WakeflowBrandPrefixedUuidV4 } from "../../../foundation/identity/uuid-v4.js";
import type { RuntimeJsonSchema } from "../../../foundation/schema/runtime-json-schema.js";

export type DemandId = WakeflowBrandPrefixedUuidV4<"demand">
export type TargetTaskId = WakeflowBrandPrefixedUuidV4<"target-task">

/**
 * Append one delivery for a target that may be prepared (planned, rework or another attempt requested, rearm exhausted): take the window work claim, render the prompt and return the one-shot permit. If the window binding changed after issue, you can also prepare a new envelope for a prepared, accepted, indeterminate or rejected-before-send delivery whose result has yet to be imported.
 */
export interface WakeflowPrepareDeliveryRequestV1 {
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
targetTaskId: TargetTaskId
authored: Authored
language?: ("en" | "zh-Hans")
}
/**
 * Controller 撰写的三段人话：目标、完成焦点（至多两条）、关键边界；其余骨架由 Wakeflow 渲染。
 */
export interface Authored {
goal: string
/**
 * @minItems 1
 * @maxItems 2
 */
focus: [string]|[string, string]
boundary: string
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
export const WAKEFLOW_PREPARE_DELIVERY_REQUEST_SCHEMA = restoreGeneratedSchema("{\"$schema\":\"https://json-schema.org/draft/2020-12/schema\",\"$id\":\"urn:wakeflow:entrypoints:prepare-delivery-request:v1\",\"x-wakeflow-runtime-export\":\"WAKEFLOW_PREPARE_DELIVERY_REQUEST_SCHEMA\",\"title\":\"WakeflowPrepareDeliveryRequestV1\",\"description\":\"Append one delivery for a target that may be prepared (planned, rework or another attempt requested, rearm exhausted): take the window work claim, render the prompt and return the one-shot permit. If the window binding changed after issue, you can also prepare a new envelope for a prepared, accepted, indeterminate or rejected-before-send delivery whose result has yet to be imported.\",\"$comment\":\"Append shape (ADR-0012 D2): idempotencyKey plus expectedStreamRevision. Implementation and test targets share the tool; Wakeflow derives the work type, the rework or remediation context, and the test attempt from the Demand state.\",\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"root\",\"demandId\",\"idempotencyKey\",\"targetTaskId\",\"authored\"],\"properties\":{\"root\":{\"type\":\"string\",\"minLength\":1,\"description\":\"Absolute path of the existing Wakeflow workspace root.\"},\"demandId\":{\"$ref\":\"#/$defs/demandId\"},\"idempotencyKey\":{\"type\":\"string\",\"minLength\":1,\"maxLength\":128,\"pattern\":\"^[A-Za-z0-9._:-]+$\",\"description\":\"Client-generated key binding this request to at most one commit.\"},\"expectedStreamRevision\":{\"type\":\"integer\",\"minimum\":1,\"maximum\":9007199254740991,\"description\":\"Optional; leave it out to append at the current revision. When given it must equal the current revision.\"},\"targetTaskId\":{\"$ref\":\"#/$defs/targetTaskId\"},\"authored\":{\"$ref\":\"#/$defs/authored\"},\"language\":{\"enum\":[\"en\",\"zh-Hans\"]}},\"$defs\":{\"demandId\":{\"type\":\"string\",\"pattern\":\"^demand_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"targetTaskId\":{\"type\":\"string\",\"pattern\":\"^target-task_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"authored\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"goal\",\"focus\",\"boundary\"],\"description\":\"Controller 撰写的三段人话：目标、完成焦点（至多两条）、关键边界；其余骨架由 Wakeflow 渲染。\",\"properties\":{\"goal\":{\"type\":\"string\",\"minLength\":1,\"maxLength\":2048,\"pattern\":\"^(?!\\\\s)[\\\\s\\\\S]*\\\\S$\"},\"focus\":{\"type\":\"array\",\"minItems\":1,\"maxItems\":2,\"items\":{\"type\":\"string\",\"minLength\":1,\"maxLength\":512,\"pattern\":\"^(?!\\\\s)[\\\\s\\\\S]*\\\\S$\"}},\"boundary\":{\"type\":\"string\",\"minLength\":1,\"maxLength\":1024,\"pattern\":\"^(?!\\\\s)[\\\\s\\\\S]*\\\\S$\"}}}}}") as RuntimeJsonSchema<WakeflowPrepareDeliveryRequestV1>;
