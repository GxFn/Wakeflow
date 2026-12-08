/**
 * 此文件由 Wakeflow JSON Schema 生成，禁止手工修改。
 * Source: src/contracts/schemas/entrypoints/wakeflow-requirement-publication-result.schema.json
 */

import type { Sha256Digest as WakeflowBrandSha256Digest } from "../../../foundation/crypto/sha256.js";
import type { PrefixedUuidV4 as WakeflowBrandPrefixedUuidV4 } from "../../../foundation/identity/uuid-v4.js";
import type { RuntimeJsonSchema } from "../../../foundation/schema/runtime-json-schema.js";

/**
 * wakeflow_publish_requirement 的结果：preview 给出摘要、缺章与阻塞；apply 与 recover 给出需求包回执与看板状态。
 */
export type WakeflowRequirementPublicationResultV1 = (PreviewResult | MutationResult)
export type Action = ("publish" | "activate" | "withdraw")
export type Sha256Digest = WakeflowBrandSha256Digest
export type RequirementId = WakeflowBrandPrefixedUuidV4<"requirement">
export type SingleLineText = string
export type DemandType = ("requirement" | "bug" | "supplement" | "research")
export type Priority = ("P0" | "P1" | "P2" | "P3")
export type Text = string
export type PortableResourcePath = string
export type Anchor = string
export type Status = ("pending" | "parked" | "claimed" | "withdrawn" | "archived")

export interface PreviewResult {
kind: "WakeflowRequirementPublicationPreview"
schemaVersion: 1
tool: "wakeflow_publish_requirement"
mode: "preview"
action: Action
status: ("ready" | "blocked")
/**
 * @maxItems 64
 */
blockers: string[]
planDigest: (null | Sha256Digest)
requirementId: (null | RequirementId)
summary: (null | PreviewSummary)
next: NextProjection
}
export interface PreviewSummary {
title: SingleLineText
demandType: DemandType
priority: Priority
testingDecision: TestingDecision
/**
 * @maxItems 24
 */
sections: {
path: PortableResourcePath
anchor: Anchor
heading: SingleLineText
text: string
}[]
/**
 * @maxItems 32
 */
missingSections: {
path: PortableResourcePath
anchor: Anchor
}[]
/**
 * What applying this publication does besides adding the package, in Wakeflow's words and the workspace language: the package it replaces and what happens to it, the requirement it adds to and where its work goes, and what a parked package waits for. Absent when there is none. Part of the page the user confirms.
 *
 * @minItems 1
 * @maxItems 3
 */
effects?: [{
kind: ("supersedes" | "supplements" | "parked")
text: string
}]|[{
kind: ("supersedes" | "supplements" | "parked")
text: string
}, {
kind: ("supersedes" | "supplements" | "parked")
text: string
}]|[{
kind: ("supersedes" | "supplements" | "parked")
text: string
}, {
kind: ("supersedes" | "supplements" | "parked")
text: string
}, {
kind: ("supersedes" | "supplements" | "parked")
text: string
}]
}
export interface TestingDecision {
mode: ("controller-only" | "real-environment" | "not-applicable")
summary: Text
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
kind: "WakeflowRequirementPublicationMutation"
schemaVersion: 1
tool: "wakeflow_publish_requirement"
mode: ("apply" | "recover")
action: Action
disposition: ("published" | "current" | "activated" | "withdrawn" | "recovered")
package: PackageReceipt
superseded: (null | PackageReceipt)
next: NextProjection
}
export interface PackageReceipt {
requirementId: RequirementId
recordRef: PortableResourcePath
recordDigest: Sha256Digest
status: Status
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
export const WAKEFLOW_REQUIREMENT_PUBLICATION_RESULT_SCHEMA = restoreGeneratedSchema("{\"$schema\":\"https://json-schema.org/draft/2020-12/schema\",\"$id\":\"urn:wakeflow:entrypoints:requirement-publication-result:v1\",\"x-wakeflow-runtime-export\":\"WAKEFLOW_REQUIREMENT_PUBLICATION_RESULT_SCHEMA\",\"title\":\"WakeflowRequirementPublicationResultV1\",\"description\":\"wakeflow_publish_requirement 的结果：preview 给出摘要、缺章与阻塞；apply 与 recover 给出需求包回执与看板状态。\",\"type\":\"object\",\"oneOf\":[{\"$ref\":\"#/$defs/previewResult\"},{\"$ref\":\"#/$defs/mutationResult\"}],\"$defs\":{\"previewResult\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"kind\",\"schemaVersion\",\"tool\",\"mode\",\"action\",\"status\",\"blockers\",\"planDigest\",\"requirementId\",\"summary\",\"next\"],\"properties\":{\"kind\":{\"const\":\"WakeflowRequirementPublicationPreview\"},\"schemaVersion\":{\"const\":1},\"tool\":{\"const\":\"wakeflow_publish_requirement\"},\"mode\":{\"const\":\"preview\"},\"action\":{\"$ref\":\"#/$defs/action\"},\"status\":{\"enum\":[\"ready\",\"blocked\"]},\"blockers\":{\"type\":\"array\",\"maxItems\":64,\"items\":{\"type\":\"string\",\"minLength\":1,\"maxLength\":256}},\"planDigest\":{\"oneOf\":[{\"type\":\"null\"},{\"$ref\":\"#/$defs/sha256Digest\"}]},\"requirementId\":{\"oneOf\":[{\"type\":\"null\"},{\"$ref\":\"#/$defs/requirementId\"}]},\"summary\":{\"oneOf\":[{\"type\":\"null\"},{\"$ref\":\"#/$defs/previewSummary\"}]},\"next\":{\"$ref\":\"#/$defs/nextProjection\"}}},\"mutationResult\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"kind\",\"schemaVersion\",\"tool\",\"mode\",\"action\",\"disposition\",\"package\",\"superseded\",\"next\"],\"properties\":{\"kind\":{\"const\":\"WakeflowRequirementPublicationMutation\"},\"schemaVersion\":{\"const\":1},\"tool\":{\"const\":\"wakeflow_publish_requirement\"},\"mode\":{\"enum\":[\"apply\",\"recover\"]},\"action\":{\"$ref\":\"#/$defs/action\"},\"disposition\":{\"enum\":[\"published\",\"current\",\"activated\",\"withdrawn\",\"recovered\"]},\"package\":{\"$ref\":\"#/$defs/packageReceipt\"},\"superseded\":{\"oneOf\":[{\"type\":\"null\"},{\"$ref\":\"#/$defs/packageReceipt\"}]},\"next\":{\"$ref\":\"#/$defs/nextProjection\"}}},\"previewSummary\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"title\",\"demandType\",\"priority\",\"testingDecision\",\"sections\",\"missingSections\"],\"properties\":{\"title\":{\"$ref\":\"#/$defs/singleLineText\"},\"demandType\":{\"$ref\":\"#/$defs/demandType\"},\"priority\":{\"$ref\":\"#/$defs/priority\"},\"testingDecision\":{\"$ref\":\"#/$defs/testingDecision\"},\"sections\":{\"type\":\"array\",\"maxItems\":24,\"items\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"path\",\"anchor\",\"heading\",\"text\"],\"properties\":{\"path\":{\"$ref\":\"#/$defs/portableResourcePath\"},\"anchor\":{\"$ref\":\"#/$defs/anchor\"},\"heading\":{\"$ref\":\"#/$defs/singleLineText\"},\"text\":{\"type\":\"string\",\"maxLength\":12000}}}},\"missingSections\":{\"type\":\"array\",\"maxItems\":32,\"items\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"path\",\"anchor\"],\"properties\":{\"path\":{\"$ref\":\"#/$defs/portableResourcePath\"},\"anchor\":{\"$ref\":\"#/$defs/anchor\"}}}},\"effects\":{\"description\":\"What applying this publication does besides adding the package, in Wakeflow's words and the workspace language: the package it replaces and what happens to it, the requirement it adds to and where its work goes, and what a parked package waits for. Absent when there is none. Part of the page the user confirms.\",\"type\":\"array\",\"minItems\":1,\"maxItems\":3,\"items\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"kind\",\"text\"],\"properties\":{\"kind\":{\"enum\":[\"supersedes\",\"supplements\",\"parked\"]},\"text\":{\"type\":\"string\",\"minLength\":1,\"maxLength\":12000}}}}}},\"packageReceipt\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"requirementId\",\"recordRef\",\"recordDigest\",\"status\",\"revision\",\"stateDigest\"],\"properties\":{\"requirementId\":{\"$ref\":\"#/$defs/requirementId\"},\"recordRef\":{\"$ref\":\"#/$defs/portableResourcePath\"},\"recordDigest\":{\"$ref\":\"#/$defs/sha256Digest\"},\"status\":{\"$ref\":\"#/$defs/status\"},\"revision\":{\"type\":\"integer\",\"minimum\":1,\"maximum\":9007199254740991},\"stateDigest\":{\"$ref\":\"#/$defs/sha256Digest\"}}},\"nextProjection\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"frontier\",\"owner\",\"suggestedTool\",\"blockers\"],\"properties\":{\"subject\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"demandId\",\"streamRevision\"],\"description\":\"Identifiers the suggested call needs, so the next step does not begin with another status read. Absent when no Demand route applies.\",\"properties\":{\"demandId\":{\"type\":\"string\",\"pattern\":\"^demand_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"streamRevision\":{\"type\":\"integer\",\"minimum\":1},\"targetTaskId\":{\"type\":\"string\",\"pattern\":\"^target-task_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"deliveryId\":{\"type\":\"string\",\"pattern\":\"^target-delivery_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"}}},\"frontier\":{\"oneOf\":[{\"type\":\"null\"},{\"type\":\"string\",\"minLength\":1,\"maxLength\":128}]},\"owner\":{\"enum\":[\"controller\",\"target\",\"test\",\"user\",\"none\"]},\"suggestedTool\":{\"oneOf\":[{\"type\":\"null\"},{\"type\":\"string\",\"minLength\":1,\"maxLength\":128}]},\"blockers\":{\"type\":\"array\",\"maxItems\":64,\"items\":{\"type\":\"string\",\"minLength\":1,\"maxLength\":256}}}},\"action\":{\"enum\":[\"publish\",\"activate\",\"withdraw\"]},\"status\":{\"enum\":[\"pending\",\"parked\",\"claimed\",\"withdrawn\",\"archived\"]},\"sha256Digest\":{\"type\":\"string\",\"pattern\":\"^sha256:[0-9a-f]{64}$\"},\"portableResourcePath\":{\"type\":\"string\",\"minLength\":1,\"maxLength\":1024,\"pattern\":\"^(?!/)(?![A-Za-z][A-Za-z0-9+.-]*:)(?!\\\\.{1,2}(?:/|$))(?!.*\\\\/\\\\.{1,2}(?:/|$))(?!.*\\\\\\\\)(?!.*//)(?!.*\\\\/$)(?!\\\\s)(?!.*\\\\s$)(?!.*\\\\/\\\\s)(?!.*\\\\s\\\\/)(?!.*[\\\\u0000-\\\\u001F\\\\u007F-\\\\u009F]).+$\"},\"requirementId\":{\"type\":\"string\",\"pattern\":\"^requirement_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"anchor\":{\"type\":\"string\",\"minLength\":1,\"maxLength\":128,\"pattern\":\"^[\\\\p{L}\\\\p{N}][\\\\p{L}\\\\p{N}-]{0,127}$\"},\"singleLineText\":{\"type\":\"string\",\"minLength\":1,\"maxLength\":256,\"pattern\":\"^(?!\\\\s)[^\\\\u0000-\\\\u001F\\\\u007F]*\\\\S$\"},\"demandType\":{\"enum\":[\"requirement\",\"bug\",\"supplement\",\"research\"]},\"priority\":{\"enum\":[\"P0\",\"P1\",\"P2\",\"P3\"]},\"testingDecision\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"mode\",\"summary\"],\"properties\":{\"mode\":{\"enum\":[\"controller-only\",\"real-environment\",\"not-applicable\"]},\"summary\":{\"$ref\":\"#/$defs/text\"}}},\"text\":{\"type\":\"string\",\"minLength\":1,\"maxLength\":4096,\"pattern\":\"^(?!\\\\s)[\\\\s\\\\S]*\\\\S$\"}}}") as RuntimeJsonSchema<WakeflowRequirementPublicationResultV1>;
