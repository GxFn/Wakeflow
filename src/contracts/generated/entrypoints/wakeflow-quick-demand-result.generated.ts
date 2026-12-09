/**
 * 此文件由 Wakeflow JSON Schema 生成，禁止手工修改。
 * Source: src/contracts/schemas/entrypoints/wakeflow-quick-demand-result.schema.json
 */

import type { Sha256Digest as WakeflowBrandSha256Digest } from "../../../foundation/crypto/sha256.js";
import type { PrefixedUuidV4 as WakeflowBrandPrefixedUuidV4 } from "../../../foundation/identity/uuid-v4.js";
import type { RuntimeJsonSchema } from "../../../foundation/schema/runtime-json-schema.js";

/**
 * wakeflow_quick_demand result: the preview with the generated package, or what the four steps did.
 */
export type WakeflowQuickDemandResultV1 = (PreviewResult | MutationResult)
export type Sha256Digest = WakeflowBrandSha256Digest

export interface PreviewResult {
kind: "WakeflowQuickDemandPreview"
schemaVersion: 1
tool: "wakeflow_quick_demand"
mode: "preview"
status: ("ready" | "blocked")
/**
 * @maxItems 64
 */
blockers: string[]
planDigest: (null | Sha256Digest)
summary: {
title: string
repositoryId: WakeflowBrandPrefixedUuidV4<"repository">
repositoryName: (null | string)
language: ("en" | "zh-Hans")
/**
 * @maxItems 5
 */
criteria: []|[{
itemId: string
text: string
}]|[{
itemId: string
text: string
}, {
itemId: string
text: string
}]|[{
itemId: string
text: string
}, {
itemId: string
text: string
}, {
itemId: string
text: string
}]|[{
itemId: string
text: string
}, {
itemId: string
text: string
}, {
itemId: string
text: string
}, {
itemId: string
text: string
}]|[{
itemId: string
text: string
}, {
itemId: string
text: string
}, {
itemId: string
text: string
}, {
itemId: string
text: string
}, {
itemId: string
text: string
}]
requirement: string
landing: string
steps: ("publish" | "claim" | "plan" | "prepare")[]
/**
 * Only when the plan runs in a worktree pod (the calling Controller's): that pod and the branch of its checkout of this repository, null when it has no receipt or is detached.
 */
pod?: {
podId: WakeflowBrandPrefixedUuidV4<"pod">
name: string
branch: (null | string)
}
}
next: Next
}
/**
 * Next Controller responsibility derived from the route after this append.
 */
export interface Next {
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
kind: "WakeflowQuickDemandMutation"
schemaVersion: 1
tool: "wakeflow_quick_demand"
mode: "apply"
status: ("prepared" | "stopped")
stoppedAt: (null | "publish" | "claim" | "plan" | "prepare")
requirementId: (null | WakeflowBrandPrefixedUuidV4<"requirement">)
demandId: (null | WakeflowBrandPrefixedUuidV4<"demand">)
targetTaskId: (null | WakeflowBrandPrefixedUuidV4<"target-task">)
/**
 * @maxItems 4
 */
steps: []|[Step]|[Step, Step]|[Step, Step, Step]|[Step, Step, Step, Step]
/**
 * The wakeflow_prepare_delivery result when status is prepared: its permit is what you send.
 */
delivery?: {
[k: string]: unknown | undefined
}
next: Next
}
export interface Step {
step: ("publish" | "claim" | "plan" | "prepare")
status: string
error?: Refusal
}
/**
 * The refusing tool's public error: its code and reason as that tool would have returned them.
 */
export interface Refusal {
code: string
reason: string
path?: string
retryable?: boolean
details?: {
[k: string]: string | undefined
}
causeCode?: string
causeReason?: string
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
export const WAKEFLOW_QUICK_DEMAND_RESULT_SCHEMA = restoreGeneratedSchema("{\"$schema\":\"https://json-schema.org/draft/2020-12/schema\",\"$id\":\"urn:wakeflow:entrypoints:quick-demand-result:v1\",\"x-wakeflow-runtime-export\":\"WAKEFLOW_QUICK_DEMAND_RESULT_SCHEMA\",\"title\":\"WakeflowQuickDemandResultV1\",\"description\":\"wakeflow_quick_demand result: the preview with the generated package, or what the four steps did.\",\"type\":\"object\",\"oneOf\":[{\"$ref\":\"#/$defs/previewResult\"},{\"$ref\":\"#/$defs/mutationResult\"}],\"$defs\":{\"previewResult\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"kind\",\"schemaVersion\",\"tool\",\"mode\",\"status\",\"blockers\",\"planDigest\",\"summary\",\"next\"],\"properties\":{\"kind\":{\"const\":\"WakeflowQuickDemandPreview\"},\"schemaVersion\":{\"const\":1},\"tool\":{\"const\":\"wakeflow_quick_demand\"},\"mode\":{\"const\":\"preview\"},\"status\":{\"enum\":[\"ready\",\"blocked\"]},\"blockers\":{\"type\":\"array\",\"maxItems\":64,\"items\":{\"type\":\"string\",\"minLength\":1,\"maxLength\":256}},\"planDigest\":{\"oneOf\":[{\"type\":\"null\"},{\"$ref\":\"#/$defs/sha256Digest\"}]},\"summary\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"title\",\"repositoryId\",\"repositoryName\",\"language\",\"criteria\",\"requirement\",\"landing\",\"steps\"],\"properties\":{\"title\":{\"type\":\"string\",\"maxLength\":120},\"repositoryId\":{\"type\":\"string\",\"pattern\":\"^repository_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"repositoryName\":{\"oneOf\":[{\"type\":\"null\"},{\"type\":\"string\",\"maxLength\":256}]},\"language\":{\"enum\":[\"en\",\"zh-Hans\"]},\"criteria\":{\"type\":\"array\",\"maxItems\":5,\"items\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"itemId\",\"text\"],\"properties\":{\"itemId\":{\"type\":\"string\",\"pattern\":\"^ac-[1-5]$\"},\"text\":{\"type\":\"string\",\"maxLength\":2000}}}},\"requirement\":{\"type\":\"string\",\"maxLength\":16384},\"landing\":{\"type\":\"string\",\"maxLength\":16384},\"steps\":{\"type\":\"array\",\"items\":{\"enum\":[\"publish\",\"claim\",\"plan\",\"prepare\"]}},\"pod\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"podId\",\"name\",\"branch\"],\"description\":\"Only when the plan runs in a worktree pod (the calling Controller's): that pod and the branch of its checkout of this repository, null when it has no receipt or is detached.\",\"properties\":{\"podId\":{\"type\":\"string\",\"pattern\":\"^pod_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"name\":{\"type\":\"string\",\"pattern\":\"^[a-z][a-z0-9-]{0,31}$\"},\"branch\":{\"oneOf\":[{\"type\":\"null\"},{\"type\":\"string\",\"pattern\":\"^[A-Za-z0-9][A-Za-z0-9._/-]{0,254}$\"}]}}}}},\"next\":{\"$ref\":\"#/$defs/next\"}}},\"mutationResult\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"kind\",\"schemaVersion\",\"tool\",\"mode\",\"status\",\"stoppedAt\",\"requirementId\",\"demandId\",\"targetTaskId\",\"steps\",\"next\"],\"properties\":{\"kind\":{\"const\":\"WakeflowQuickDemandMutation\"},\"schemaVersion\":{\"const\":1},\"tool\":{\"const\":\"wakeflow_quick_demand\"},\"mode\":{\"const\":\"apply\"},\"status\":{\"enum\":[\"prepared\",\"stopped\"]},\"stoppedAt\":{\"enum\":[null,\"publish\",\"claim\",\"plan\",\"prepare\"]},\"requirementId\":{\"oneOf\":[{\"type\":\"null\"},{\"type\":\"string\",\"pattern\":\"^requirement_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"}]},\"demandId\":{\"oneOf\":[{\"type\":\"null\"},{\"type\":\"string\",\"pattern\":\"^demand_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"}]},\"targetTaskId\":{\"oneOf\":[{\"type\":\"null\"},{\"type\":\"string\",\"pattern\":\"^target-task_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"}]},\"steps\":{\"type\":\"array\",\"maxItems\":4,\"items\":{\"$ref\":\"#/$defs/step\"}},\"delivery\":{\"type\":\"object\",\"description\":\"The wakeflow_prepare_delivery result when status is prepared: its permit is what you send.\"},\"next\":{\"$ref\":\"#/$defs/next\"}}},\"next\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"frontier\",\"owner\",\"suggestedTool\",\"blockers\"],\"description\":\"Next Controller responsibility derived from the route after this append.\",\"properties\":{\"subject\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"demandId\",\"streamRevision\"],\"description\":\"Identifiers the suggested call needs, so the next step does not begin with another status read. Absent when no Demand route applies.\",\"properties\":{\"demandId\":{\"type\":\"string\",\"pattern\":\"^demand_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"streamRevision\":{\"type\":\"integer\",\"minimum\":1},\"targetTaskId\":{\"type\":\"string\",\"pattern\":\"^target-task_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"deliveryId\":{\"type\":\"string\",\"pattern\":\"^target-delivery_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"}}},\"frontier\":{\"oneOf\":[{\"type\":\"null\"},{\"type\":\"string\",\"minLength\":1,\"maxLength\":128}]},\"owner\":{\"enum\":[\"controller\",\"target\",\"test\",\"user\",\"none\"]},\"suggestedTool\":{\"oneOf\":[{\"type\":\"null\"},{\"type\":\"string\",\"minLength\":1,\"maxLength\":128}]},\"blockers\":{\"type\":\"array\",\"maxItems\":64,\"items\":{\"type\":\"string\",\"minLength\":1,\"maxLength\":256}}}},\"sha256Digest\":{\"type\":\"string\",\"pattern\":\"^sha256:[0-9a-f]{64}$\"},\"refusal\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"code\",\"reason\"],\"description\":\"The refusing tool's public error: its code and reason as that tool would have returned them.\",\"properties\":{\"code\":{\"type\":\"string\",\"maxLength\":64},\"reason\":{\"type\":\"string\",\"maxLength\":256},\"path\":{\"type\":\"string\",\"maxLength\":512},\"retryable\":{\"type\":\"boolean\"},\"details\":{\"type\":\"object\",\"additionalProperties\":{\"type\":\"string\"}},\"causeCode\":{\"type\":\"string\",\"maxLength\":64},\"causeReason\":{\"type\":\"string\",\"maxLength\":256}}},\"step\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"step\",\"status\"],\"properties\":{\"step\":{\"enum\":[\"publish\",\"claim\",\"plan\",\"prepare\"]},\"status\":{\"type\":\"string\",\"maxLength\":64},\"error\":{\"$ref\":\"#/$defs/refusal\"}}}}}") as RuntimeJsonSchema<WakeflowQuickDemandResultV1>;
