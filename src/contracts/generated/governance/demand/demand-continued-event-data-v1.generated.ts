/**
 * 此文件由 Wakeflow JSON Schema 生成，禁止手工修改。
 * Source: src/contracts/schemas/governance/demand/demand-continued-event-data-v1.schema.json
 */

import type { Sha256Digest as WakeflowBrandSha256Digest } from "../../../../foundation/crypto/sha256.js";
import type { PrefixedUuidV4 as WakeflowBrandPrefixedUuidV4 } from "../../../../foundation/identity/uuid-v4.js";
import type { RuntimeJsonSchema } from "../../../../foundation/schema/runtime-json-schema.js";

/**
 * Wakeflow 持久协议使用的根内逻辑资源路径：以正斜杠分段、非空、相对且已经处于唯一结构形式。
 */
export type WakeflowPortableResourcePathText = string
/**
 * Wakeflow portable records 使用的完整 lowercase SHA-256 digest 文本；算法前缀和 256-bit hexadecimal payload 都属于词法合同。
 */
export type WakeflowSha256DigestText = WakeflowBrandSha256Digest

/**
 * lifecycle.demand-continued persisted event v1 的严格 payload：从归档重开一个已完成 Demand 的续接谱系。
 */
export interface WakeflowDemandContinuedEventDataV1 {
continuation: {
kind: ("optimization" | "requirement-supplement" | "verified-bug")
summary: string
archiveRef: WakeflowPortableResourcePathText
archiveManifestDigest: WakeflowSha256DigestText
previousStreamRevision: number
/**
 * requirement-supplement 续接并入的 supplement 需求包（Q7 裁决，1.3.0）：它的验收标准从这次续接起属于本 Demand。只在 kind 为 requirement-supplement 时出现；更早的续接事件没有它，重放保持当时的状态。
 */
supplement?: {
requirementId: WakeflowBrandPrefixedUuidV4<"requirement">
recordRef: WakeflowPortableResourcePathText
recordDigest: WakeflowSha256DigestText
}
}
/**
 * 续接那一刻已存在的 test 目标，由续接决策从续接前状态算出并随事件持久化：它们是上一轮的历史，不再算作未终结或当前的测试代际。没有 test 目标时省略；早期写入的事件也没有该字段，重放时保持当时的状态不变。
 *
 * @minItems 1
 */
historicalTestTargetIds?: [WakeflowBrandPrefixedUuidV4<"target-task">, ...(WakeflowBrandPrefixedUuidV4<"target-task">)[]]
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
export const WAKEFLOW_DEMAND_CONTINUED_EVENT_DATA_V1_SCHEMA = restoreGeneratedSchema("{\"$schema\":\"https://json-schema.org/draft/2020-12/schema\",\"$id\":\"urn:wakeflow:governance:demand:event-sourcing:demand-continued-data:v1\",\"x-wakeflow-runtime-export\":\"WAKEFLOW_DEMAND_CONTINUED_EVENT_DATA_V1_SCHEMA\",\"title\":\"WakeflowDemandContinuedEventDataV1\",\"description\":\"lifecycle.demand-continued persisted event v1 的严格 payload：从归档重开一个已完成 Demand 的续接谱系。\",\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"continuation\"],\"properties\":{\"continuation\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"kind\",\"summary\",\"archiveRef\",\"archiveManifestDigest\",\"previousStreamRevision\"],\"properties\":{\"kind\":{\"enum\":[\"optimization\",\"requirement-supplement\",\"verified-bug\"]},\"summary\":{\"type\":\"string\",\"minLength\":1,\"maxLength\":4096,\"pattern\":\"^(?!\\\\s)[\\\\s\\\\S]*\\\\S$\"},\"archiveRef\":{\"$ref\":\"urn:wakeflow:foundation:filesystem:portable-resource-path:v1\"},\"archiveManifestDigest\":{\"$ref\":\"urn:wakeflow:foundation:crypto:sha256-digest:v1\"},\"previousStreamRevision\":{\"type\":\"integer\",\"minimum\":2,\"maximum\":9007199254740991},\"supplement\":{\"description\":\"requirement-supplement 续接并入的 supplement 需求包（Q7 裁决，1.3.0）：它的验收标准从这次续接起属于本 Demand。只在 kind 为 requirement-supplement 时出现；更早的续接事件没有它，重放保持当时的状态。\",\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"requirementId\",\"recordRef\",\"recordDigest\"],\"properties\":{\"requirementId\":{\"type\":\"string\",\"pattern\":\"^requirement_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"recordRef\":{\"$ref\":\"urn:wakeflow:foundation:filesystem:portable-resource-path:v1\"},\"recordDigest\":{\"$ref\":\"urn:wakeflow:foundation:crypto:sha256-digest:v1\"}}}}},\"historicalTestTargetIds\":{\"description\":\"续接那一刻已存在的 test 目标，由续接决策从续接前状态算出并随事件持久化：它们是上一轮的历史，不再算作未终结或当前的测试代际。没有 test 目标时省略；早期写入的事件也没有该字段，重放时保持当时的状态不变。\",\"type\":\"array\",\"minItems\":1,\"uniqueItems\":true,\"items\":{\"type\":\"string\",\"pattern\":\"^target-task_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"}}}}") as RuntimeJsonSchema<WakeflowDemandContinuedEventDataV1>;
