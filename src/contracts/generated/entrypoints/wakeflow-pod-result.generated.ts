/**
 * 此文件由 Wakeflow JSON Schema 生成，禁止手工修改。
 * Source: src/contracts/schemas/entrypoints/wakeflow-pod-result.schema.json
 */

import type { Sha256Digest as WakeflowBrandSha256Digest } from "../../../foundation/crypto/sha256.js";
import type { PrefixedUuidV4 as WakeflowBrandPrefixedUuidV4 } from "../../../foundation/identity/uuid-v4.js";
import type { RuntimeJsonSchema } from "../../../foundation/schema/runtime-json-schema.js";

/**
 * Result of one wakeflow_pod call: the preview plan (pod identity, derived windows and worktree intents, blockers, planDigest) or the mutation disposition with the pod's derived state and next.
 */
export type WakeflowPodResultV1 = (PreviewResult | MutationResult)
export type Sha256Digest = WakeflowBrandSha256Digest
export type PodId = WakeflowBrandPrefixedUuidV4<"pod">
export type PodName = string
/**
 * Derived from the config record plus receipts: creating until every window is bound and every worktree receipt is valid, ready after that, closing once the Controller requested closing, closed once no window binding and no checkout remain.
 */
export type PodState = ("creating" | "ready" | "closing" | "closed")
export type WindowId = WakeflowBrandPrefixedUuidV4<"window">
export type RepositoryId = WakeflowBrandPrefixedUuidV4<"repository">

export interface PreviewResult {
kind: "WakeflowPodPreview"
schemaVersion: 1
tool: "wakeflow_pod"
mode: "preview"
status: ("ready" | "blocked")
/**
 * @maxItems 64
 */
blockers: string[]
planDigest: (Sha256Digest | null)
plan: (PlanView | null)
/**
 * Create previews only, and only when there is something to say. relative-path-dependency: the repository's root package.json reaches outside the repository by a relative path (file:../Name and the like). Such a dependency resolves next to the main checkout, not next to a worktree checkout, so the repository's own install and tests may not run in this pod. It never blocks; tell the user before applying.
 *
 * @minItems 1
 * @maxItems 64
 */
advisories?: [{
code: "relative-path-dependency"
repositoryId: RepositoryId
count: number
/**
 * Up to eight of the dependency names, in name order.
 *
 * @maxItems 8
 */
dependencies: []|[string]|[string, string]|[string, string, string]|[string, string, string, string]|[string, string, string, string, string]|[string, string, string, string, string, string]|[string, string, string, string, string, string, string]|[string, string, string, string, string, string, string, string]
}, ...({
code: "relative-path-dependency"
repositoryId: RepositoryId
count: number
/**
 * Up to eight of the dependency names, in name order.
 *
 * @maxItems 8
 */
dependencies: []|[string]|[string, string]|[string, string, string]|[string, string, string, string]|[string, string, string, string, string]|[string, string, string, string, string, string]|[string, string, string, string, string, string, string]|[string, string, string, string, string, string, string, string]
})[]]
next: Next
}
export interface PlanView {
kind: ("create" | "close-request" | "close-complete")
pod: PodView
/**
 * @maxItems 256
 */
windows: WindowView[]
/**
 * @maxItems 64
 */
worktrees: WorktreeView[]
}
export interface PodView {
podId: PodId
name: PodName
placement: ("primary" | "worktree")
state: PodState
}
export interface WindowView {
windowId: WindowId
role: ("controller" | "design" | "test" | "product")
displayTitle: string
bound: boolean
}
export interface WorktreeView {
repositoryId: RepositoryId
windowId: WindowId
suggestedName: string
/**
 * absent: no receipt yet; present: receipt admitted and the checkout exists; checkout-missing: the checkout directory is gone; checkout-unknown: it could not be inspected and is treated as possibly present.
 */
receipt: ("absent" | "present" | "checkout-missing" | "checkout-unknown")
/**
 * Guidance for a checkout that is still present while the pod is closing; null otherwise. Wakeflow never removes worktrees itself.
 */
disposal: (null | {
/**
 * Suggested git worktree command for the Agent; it carries the checkout path relative to the workspace root (for a sibling worktree a ../ chain), never an absolute path.
 */
suggested: string
alternative: string
})
}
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
 * @maxItems 32
 */
blockers: string[]
}
export interface MutationResult {
kind: "WakeflowPodMutation"
schemaVersion: 1
tool: "wakeflow_pod"
mode: ("apply" | "recover")
disposition: ("created" | "already-created" | "closing" | "closed" | "healthy" | "retired")
/**
 * The pod after the mutation; null once it is closed (removed from config) or when recover found no such pod.
 */
pod: (PodView | null)
/**
 * @maxItems 256
 */
windows: WindowView[]
/**
 * @maxItems 64
 */
worktrees: WorktreeView[]
/**
 * Receipt files retired by this call (recover retires receipts that no longer match a binding or a checkout; closed removes the pod's receipt directory).
 */
retiredReceipts: number
next: Next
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
export const WAKEFLOW_POD_RESULT_SCHEMA = restoreGeneratedSchema("{\"$schema\":\"https://json-schema.org/draft/2020-12/schema\",\"$id\":\"urn:wakeflow:entrypoints:pod-result:v1\",\"x-wakeflow-runtime-export\":\"WAKEFLOW_POD_RESULT_SCHEMA\",\"title\":\"WakeflowPodResultV1\",\"description\":\"Result of one wakeflow_pod call: the preview plan (pod identity, derived windows and worktree intents, blockers, planDigest) or the mutation disposition with the pod's derived state and next.\",\"$comment\":\"Results carry typed IDs, names, roles and states only; never a host handle or an absolute path. The one exception is disposal.suggested, whose suggested git worktree command carries the checkout path relative to the workspace root.\",\"type\":\"object\",\"oneOf\":[{\"$ref\":\"#/$defs/previewResult\"},{\"$ref\":\"#/$defs/mutationResult\"}],\"$defs\":{\"sha256Digest\":{\"type\":\"string\",\"pattern\":\"^sha256:[0-9a-f]{64}$\"},\"podId\":{\"type\":\"string\",\"pattern\":\"^pod_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"windowId\":{\"type\":\"string\",\"pattern\":\"^window_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"repositoryId\":{\"type\":\"string\",\"pattern\":\"^repository_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"podName\":{\"type\":\"string\",\"pattern\":\"^[a-z][a-z0-9-]{0,31}$\"},\"podState\":{\"enum\":[\"creating\",\"ready\",\"closing\",\"closed\"],\"description\":\"Derived from the config record plus receipts: creating until every window is bound and every worktree receipt is valid, ready after that, closing once the Controller requested closing, closed once no window binding and no checkout remain.\"},\"podView\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"podId\",\"name\",\"placement\",\"state\"],\"properties\":{\"podId\":{\"$ref\":\"#/$defs/podId\"},\"name\":{\"$ref\":\"#/$defs/podName\"},\"placement\":{\"enum\":[\"primary\",\"worktree\"]},\"state\":{\"$ref\":\"#/$defs/podState\"}}},\"windowView\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"windowId\",\"role\",\"displayTitle\",\"bound\"],\"properties\":{\"windowId\":{\"$ref\":\"#/$defs/windowId\"},\"role\":{\"enum\":[\"controller\",\"design\",\"test\",\"product\"]},\"displayTitle\":{\"type\":\"string\",\"maxLength\":256},\"bound\":{\"type\":\"boolean\"}}},\"worktreeView\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"repositoryId\",\"windowId\",\"suggestedName\",\"receipt\",\"disposal\"],\"properties\":{\"repositoryId\":{\"$ref\":\"#/$defs/repositoryId\"},\"windowId\":{\"$ref\":\"#/$defs/windowId\"},\"suggestedName\":{\"type\":\"string\",\"pattern\":\"^[a-z][a-z0-9-]{0,63}$\"},\"receipt\":{\"enum\":[\"absent\",\"present\",\"checkout-missing\",\"checkout-unknown\"],\"description\":\"absent: no receipt yet; present: receipt admitted and the checkout exists; checkout-missing: the checkout directory is gone; checkout-unknown: it could not be inspected and is treated as possibly present.\"},\"disposal\":{\"description\":\"Guidance for a checkout that is still present while the pod is closing; null otherwise. Wakeflow never removes worktrees itself.\",\"oneOf\":[{\"type\":\"null\"},{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"suggested\",\"alternative\"],\"properties\":{\"suggested\":{\"description\":\"Suggested git worktree command for the Agent; it carries the checkout path relative to the workspace root (for a sibling worktree a ../ chain), never an absolute path.\",\"type\":\"string\",\"minLength\":1,\"maxLength\":512},\"alternative\":{\"type\":\"string\",\"minLength\":1,\"maxLength\":512}}}]}}},\"next\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"frontier\",\"owner\",\"suggestedTool\",\"blockers\"],\"properties\":{\"subject\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"demandId\",\"streamRevision\"],\"description\":\"Identifiers the suggested call needs, so the next step does not begin with another status read. Absent when no Demand route applies.\",\"properties\":{\"demandId\":{\"type\":\"string\",\"pattern\":\"^demand_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"streamRevision\":{\"type\":\"integer\",\"minimum\":1},\"targetTaskId\":{\"type\":\"string\",\"pattern\":\"^target-task_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"deliveryId\":{\"type\":\"string\",\"pattern\":\"^target-delivery_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"}}},\"frontier\":{\"oneOf\":[{\"type\":\"null\"},{\"type\":\"string\",\"minLength\":1,\"maxLength\":128}]},\"owner\":{\"enum\":[\"controller\",\"target\",\"test\",\"user\",\"none\"]},\"suggestedTool\":{\"oneOf\":[{\"type\":\"null\"},{\"type\":\"string\",\"minLength\":1,\"maxLength\":128}]},\"blockers\":{\"type\":\"array\",\"maxItems\":32,\"items\":{\"type\":\"string\",\"minLength\":1,\"maxLength\":128}}}},\"planView\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"kind\",\"pod\",\"windows\",\"worktrees\"],\"properties\":{\"kind\":{\"enum\":[\"create\",\"close-request\",\"close-complete\"]},\"pod\":{\"$ref\":\"#/$defs/podView\"},\"windows\":{\"type\":\"array\",\"maxItems\":256,\"items\":{\"$ref\":\"#/$defs/windowView\"}},\"worktrees\":{\"type\":\"array\",\"maxItems\":64,\"items\":{\"$ref\":\"#/$defs/worktreeView\"}}}},\"previewResult\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"kind\",\"schemaVersion\",\"tool\",\"mode\",\"status\",\"blockers\",\"planDigest\",\"plan\",\"next\"],\"properties\":{\"kind\":{\"const\":\"WakeflowPodPreview\"},\"schemaVersion\":{\"const\":1},\"tool\":{\"const\":\"wakeflow_pod\"},\"mode\":{\"const\":\"preview\"},\"status\":{\"enum\":[\"ready\",\"blocked\"]},\"blockers\":{\"type\":\"array\",\"maxItems\":64,\"items\":{\"type\":\"string\",\"minLength\":1,\"maxLength\":256}},\"planDigest\":{\"oneOf\":[{\"$ref\":\"#/$defs/sha256Digest\"},{\"type\":\"null\"}]},\"plan\":{\"oneOf\":[{\"$ref\":\"#/$defs/planView\"},{\"type\":\"null\"}]},\"advisories\":{\"description\":\"Create previews only, and only when there is something to say. relative-path-dependency: the repository's root package.json reaches outside the repository by a relative path (file:../Name and the like). Such a dependency resolves next to the main checkout, not next to a worktree checkout, so the repository's own install and tests may not run in this pod. It never blocks; tell the user before applying.\",\"type\":\"array\",\"minItems\":1,\"maxItems\":64,\"items\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"code\",\"repositoryId\",\"count\",\"dependencies\"],\"properties\":{\"code\":{\"const\":\"relative-path-dependency\"},\"repositoryId\":{\"$ref\":\"#/$defs/repositoryId\"},\"count\":{\"type\":\"integer\",\"minimum\":1,\"maximum\":4096},\"dependencies\":{\"description\":\"Up to eight of the dependency names, in name order.\",\"type\":\"array\",\"maxItems\":8,\"items\":{\"type\":\"string\",\"minLength\":1,\"maxLength\":214}}}}},\"next\":{\"$ref\":\"#/$defs/next\"}}},\"mutationResult\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"kind\",\"schemaVersion\",\"tool\",\"mode\",\"disposition\",\"pod\",\"windows\",\"worktrees\",\"retiredReceipts\",\"next\"],\"properties\":{\"kind\":{\"const\":\"WakeflowPodMutation\"},\"schemaVersion\":{\"const\":1},\"tool\":{\"const\":\"wakeflow_pod\"},\"mode\":{\"enum\":[\"apply\",\"recover\"]},\"disposition\":{\"enum\":[\"created\",\"already-created\",\"closing\",\"closed\",\"healthy\",\"retired\"]},\"pod\":{\"oneOf\":[{\"$ref\":\"#/$defs/podView\"},{\"type\":\"null\"}],\"description\":\"The pod after the mutation; null once it is closed (removed from config) or when recover found no such pod.\"},\"windows\":{\"type\":\"array\",\"maxItems\":256,\"items\":{\"$ref\":\"#/$defs/windowView\"}},\"worktrees\":{\"type\":\"array\",\"maxItems\":64,\"items\":{\"$ref\":\"#/$defs/worktreeView\"}},\"retiredReceipts\":{\"type\":\"integer\",\"minimum\":0,\"maximum\":4096,\"description\":\"Receipt files retired by this call (recover retires receipts that no longer match a binding or a checkout; closed removes the pod's receipt directory).\"},\"next\":{\"$ref\":\"#/$defs/next\"}}}}}") as RuntimeJsonSchema<WakeflowPodResultV1>;
