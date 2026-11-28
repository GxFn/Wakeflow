/**
 * 此文件由 Wakeflow JSON Schema 生成，禁止手工修改。
 * Source: src/contracts/schemas/entrypoints/wakeflow-demand-continuation-result.schema.json
 */

import type { Sha256Digest as WakeflowBrandSha256Digest } from "../../../foundation/crypto/sha256.js";
import type { PrefixedUuidV4 as WakeflowBrandPrefixedUuidV4 } from "../../../foundation/identity/uuid-v4.js";
import type { RuntimeJsonSchema } from "../../../foundation/schema/runtime-json-schema.js";

/**
 * wakeflow_continue_demand 的结果：preview 给出阻塞项与计划摘要；apply 与 recover 返回事件回执与需求包回执（record-decision 的需求包回执恒为 null）。
 */
export type WakeflowDemandContinuationResultV1 = (PreviewResult | MutationResult)
export type Action = ("continue" | "record-decision")
/**
 * @maxItems 64
 */
export type Blockers = string[]
export type Sha256Digest = WakeflowBrandSha256Digest
export type DemandId = WakeflowBrandPrefixedUuidV4<"demand">
export type EventId = WakeflowBrandPrefixedUuidV4<"demand-event">
export type CommitId = WakeflowBrandPrefixedUuidV4<"demand-event-commit">
export type RequirementId = WakeflowBrandPrefixedUuidV4<"requirement">
export type PortableResourcePath = string

export interface PreviewResult {
kind: "WakeflowDemandContinuationPreview"
schemaVersion: 1
tool: "wakeflow_continue_demand"
mode: "preview"
action: Action
status: ("ready" | "blocked")
blockers: Blockers
planDigest: (null | Sha256Digest)
demandId: DemandId
next: NextProjection
}
export interface NextProjection {
/**
 * Identifiers the suggested call needs, so the next step does not begin with another status read. Absent when no Demand route applies.
 */
subject?: {
demandId: WakeflowBrandPrefixedUuidV4<"demand">
streamRevision: number
targetTaskId?: WakeflowBrandPrefixedUuidV4<"target-task">
deliveryId?: WakeflowBrandPrefixedUuidV4<"target-delivery">
}
frontier: (null | string)
owner: ("controller" | "target" | "test" | "user" | "none")
suggestedTool: (null | string)
/**
 * @maxItems 64
 */
blockers: string[]
}
export interface MutationResult {
kind: "WakeflowDemandContinuationMutation"
schemaVersion: 1
tool: "wakeflow_continue_demand"
mode: ("apply" | "recover")
action: Action
disposition: ("continued" | "decision-recorded" | "current" | "recovered")
demandId: DemandId
event: EventReceipt
package: (null | PackageReceipt)
supplement?: PackageReceipt1
next: NextProjection
}
export interface EventReceipt {
eventId: EventId
streamRevision: number
commitId: CommitId
}
export interface PackageReceipt {
requirementId: RequirementId
recordRef: PortableResourcePath
recordDigest: Sha256Digest
status: ("pending" | "parked" | "claimed" | "withdrawn" | "archived")
revision: number
stateDigest: Sha256Digest
}
/**
 * The supplement package this continuation attached to the Demand, now claimed by it; present only for a requirement-supplement continuation.
 */
export interface PackageReceipt1 {
requirementId: RequirementId
recordRef: PortableResourcePath
recordDigest: Sha256Digest
status: ("pending" | "parked" | "claimed" | "withdrawn" | "archived")
revision: number
stateDigest: Sha256Digest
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
export const WAKEFLOW_DEMAND_CONTINUATION_RESULT_SCHEMA = restoreGeneratedSchema("{\"$schema\":\"https://json-schema.org/draft/2020-12/schema\",\"$id\":\"urn:wakeflow:entrypoints:demand-continuation-result:v1\",\"x-wakeflow-runtime-export\":\"WAKEFLOW_DEMAND_CONTINUATION_RESULT_SCHEMA\",\"title\":\"WakeflowDemandContinuationResultV1\",\"description\":\"wakeflow_continue_demand 的结果：preview 给出阻塞项与计划摘要；apply 与 recover 返回事件回执与需求包回执（record-decision 的需求包回执恒为 null）。\",\"type\":\"object\",\"oneOf\":[{\"$ref\":\"#/$defs/previewResult\"},{\"$ref\":\"#/$defs/mutationResult\"}],\"$defs\":{\"previewResult\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"kind\",\"schemaVersion\",\"tool\",\"mode\",\"action\",\"status\",\"blockers\",\"planDigest\",\"demandId\",\"next\"],\"properties\":{\"kind\":{\"const\":\"WakeflowDemandContinuationPreview\"},\"schemaVersion\":{\"const\":1},\"tool\":{\"const\":\"wakeflow_continue_demand\"},\"mode\":{\"const\":\"preview\"},\"action\":{\"$ref\":\"#/$defs/action\"},\"status\":{\"enum\":[\"ready\",\"blocked\"]},\"blockers\":{\"$ref\":\"#/$defs/blockers\"},\"planDigest\":{\"oneOf\":[{\"type\":\"null\"},{\"$ref\":\"#/$defs/sha256Digest\"}]},\"demandId\":{\"$ref\":\"#/$defs/demandId\"},\"next\":{\"$ref\":\"#/$defs/nextProjection\"}}},\"mutationResult\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"kind\",\"schemaVersion\",\"tool\",\"mode\",\"action\",\"disposition\",\"demandId\",\"event\",\"package\",\"next\"],\"properties\":{\"kind\":{\"const\":\"WakeflowDemandContinuationMutation\"},\"schemaVersion\":{\"const\":1},\"tool\":{\"const\":\"wakeflow_continue_demand\"},\"mode\":{\"enum\":[\"apply\",\"recover\"]},\"action\":{\"$ref\":\"#/$defs/action\"},\"disposition\":{\"enum\":[\"continued\",\"decision-recorded\",\"current\",\"recovered\"]},\"demandId\":{\"$ref\":\"#/$defs/demandId\"},\"event\":{\"$ref\":\"#/$defs/eventReceipt\"},\"package\":{\"oneOf\":[{\"type\":\"null\"},{\"$ref\":\"#/$defs/packageReceipt\"}]},\"supplement\":{\"description\":\"The supplement package this continuation attached to the Demand, now claimed by it; present only for a requirement-supplement continuation.\",\"$ref\":\"#/$defs/packageReceipt\"},\"next\":{\"$ref\":\"#/$defs/nextProjection\"}}},\"action\":{\"enum\":[\"continue\",\"record-decision\"]},\"packageReceipt\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"requirementId\",\"recordRef\",\"recordDigest\",\"status\",\"revision\",\"stateDigest\"],\"properties\":{\"requirementId\":{\"$ref\":\"#/$defs/requirementId\"},\"recordRef\":{\"$ref\":\"#/$defs/portableResourcePath\"},\"recordDigest\":{\"$ref\":\"#/$defs/sha256Digest\"},\"status\":{\"enum\":[\"pending\",\"parked\",\"claimed\",\"withdrawn\",\"archived\"]},\"revision\":{\"type\":\"integer\",\"minimum\":1,\"maximum\":9007199254740991},\"stateDigest\":{\"$ref\":\"#/$defs/sha256Digest\"}}},\"eventReceipt\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"eventId\",\"streamRevision\",\"commitId\"],\"properties\":{\"eventId\":{\"$ref\":\"#/$defs/eventId\"},\"streamRevision\":{\"type\":\"integer\",\"minimum\":1,\"maximum\":9007199254740991},\"commitId\":{\"$ref\":\"#/$defs/commitId\"}}},\"eventId\":{\"type\":\"string\",\"pattern\":\"^demand-event_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"commitId\":{\"type\":\"string\",\"pattern\":\"^demand-event-commit_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"portableResourcePath\":{\"type\":\"string\",\"minLength\":1,\"pattern\":\"^(?!/)(?![A-Za-z][A-Za-z0-9+.-]*:)(?!\\\\.{1,2}(?:/|$))(?!.*\\\\/\\\\.{1,2}(?:/|$))(?!.*\\\\\\\\)(?!.*//)(?!.*\\\\/$)(?!\\\\s)(?!.*\\\\s$)(?!.*\\\\/\\\\s)(?!.*\\\\s\\\\/)(?!.*[\\\\u0000-\\\\u001F\\\\u007F-\\\\u009F]).+$\"},\"sha256Digest\":{\"type\":\"string\",\"pattern\":\"^sha256:[0-9a-f]{64}$\"},\"demandId\":{\"type\":\"string\",\"pattern\":\"^demand_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"requirementId\":{\"type\":\"string\",\"pattern\":\"^requirement_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"nextProjection\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"frontier\",\"owner\",\"suggestedTool\",\"blockers\"],\"properties\":{\"subject\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"demandId\",\"streamRevision\"],\"description\":\"Identifiers the suggested call needs, so the next step does not begin with another status read. Absent when no Demand route applies.\",\"properties\":{\"demandId\":{\"type\":\"string\",\"pattern\":\"^demand_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"streamRevision\":{\"type\":\"integer\",\"minimum\":1},\"targetTaskId\":{\"type\":\"string\",\"pattern\":\"^target-task_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"deliveryId\":{\"type\":\"string\",\"pattern\":\"^target-delivery_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"}}},\"frontier\":{\"oneOf\":[{\"type\":\"null\"},{\"type\":\"string\",\"minLength\":1,\"maxLength\":128}]},\"owner\":{\"enum\":[\"controller\",\"target\",\"test\",\"user\",\"none\"]},\"suggestedTool\":{\"oneOf\":[{\"type\":\"null\"},{\"type\":\"string\",\"minLength\":1,\"maxLength\":128}]},\"blockers\":{\"type\":\"array\",\"maxItems\":64,\"items\":{\"type\":\"string\",\"minLength\":1,\"maxLength\":256}}}},\"blockers\":{\"type\":\"array\",\"maxItems\":64,\"items\":{\"type\":\"string\",\"minLength\":1,\"maxLength\":256}}}}") as RuntimeJsonSchema<WakeflowDemandContinuationResultV1>;
