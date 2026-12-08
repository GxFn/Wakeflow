/**
 * 此文件由 Wakeflow JSON Schema 生成，禁止手工修改。
 * Source: src/contracts/schemas/entrypoints/wakeflow-maintenance-public-result.schema.json
 */

import type { Sha256Digest as WakeflowBrandSha256Digest } from "../../../foundation/crypto/sha256.js";
import type { PrefixedUuidV4 as WakeflowBrandPrefixedUuidV4 } from "../../../foundation/identity/uuid-v4.js";
import type { RuntimeJsonSchema } from "../../../foundation/schema/runtime-json-schema.js";

/**
 * Closed successful MCP output contract for one Wakeflow workspace Maintenance effect. Nested plans and receipts remain owned by their producing domains; every result carries next.
 */
export type WakeflowMaintenancePublicResultV1 = (PreviewResult | MutationResult)
export type PreviewResult = ({
kind: "WakeflowMaintenancePublicPreviewResult"
schemaVersion: 1
tool: "wakeflow_maintain_workspace"
hostId: HostId
mode: "preview"
action: Action
status: ("ready" | "blocked")
blockerCodes: string[]
planDigest: NullableSha256Digest
/**
 * What a ready preview will do: a WakeflowMaintenancePlanSummary whose steps each appear once (boundary shared-static or host-capability, stepKind or operationKind, ownerId, targetKey, targetExists), or the view of a recovery plan reconcile returns first. Apply re-derives the full plan and compares planDigest.
 */
plan: (DomainObject | null)
freshConfigCompilation: (DomainObject | null)
launchIntents: LaunchIntents
launchSetDigest: NullableSha256Digest
next: Next
})
export type HostId = ("codex" | "claude-code")
export type Action = ("fresh-initialize" | "reconfigure" | "reconcile" | "detach-repository" | "detach-workspace")
export type NullableSha256Digest = (Sha256Digest | null)
export type Sha256Digest = WakeflowBrandSha256Digest
export type LaunchIntents = DomainObject[]
export type MutationResult = ({
kind: "WakeflowMaintenancePublicMutationResult"
schemaVersion: 1
tool: "wakeflow_maintain_workspace"
hostId: HostId
mode: ("apply" | "recover")
action: (Action | null)
status: ("completed" | "no-op" | "recovered")
operationId: (MaintenanceOperationId | null)
planDigest: Sha256Digest
stepReceipts: DomainObject[]
launchIntents: LaunchIntents1
launchSetDigest: NullableSha256Digest
/**
 * detach-workspace apply only: relative paths and kinds the exit path leaves in place (.wakeflow-active, .wakeflow-local, the ledger root, support surface directories, worktree checkouts, branches, plugin hooks).
 *
 * @maxItems 64
 */
leftBehind?: string[]
next: Next
})
export type MaintenanceOperationId = WakeflowBrandPrefixedUuidV4<"maintenance_operation">
/**
 * The windows to launch after a fresh-initialize, a reconfigure that switched the window transport, or a recover that finished an interrupted fresh-initialize; empty otherwise.
 */
export type LaunchIntents1 = DomainObject[]

/**
 * A JSON object whose narrower relation contract is enforced by its producing domain owner.
 */
export interface DomainObject {
[k: string]: unknown | undefined
}
/**
 * Next responsibility derived after this call: who acts, which tool, and what blocks.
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
 * @maxItems 32
 */
blockers: string[]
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
export const WAKEFLOW_MAINTENANCE_PUBLIC_RESULT_SCHEMA = restoreGeneratedSchema("{\"$schema\":\"https://json-schema.org/draft/2020-12/schema\",\"$id\":\"urn:wakeflow:entrypoints:maintenance-public-result:v1\",\"x-wakeflow-runtime-export\":\"WAKEFLOW_MAINTENANCE_PUBLIC_RESULT_SCHEMA\",\"title\":\"WakeflowMaintenancePublicResultV1\",\"description\":\"Closed successful MCP output contract for one Wakeflow workspace Maintenance effect. Nested plans and receipts remain owned by their producing domains; every result carries next.\",\"type\":\"object\",\"oneOf\":[{\"$ref\":\"#/$defs/previewResult\"},{\"$ref\":\"#/$defs/mutationResult\"}],\"$defs\":{\"sha256Digest\":{\"type\":\"string\",\"pattern\":\"^sha256:[0-9a-f]{64}$\"},\"nullableSha256Digest\":{\"oneOf\":[{\"$ref\":\"#/$defs/sha256Digest\"},{\"type\":\"null\"}]},\"maintenanceOperationId\":{\"type\":\"string\",\"pattern\":\"^maintenance_operation_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"hostId\":{\"enum\":[\"codex\",\"claude-code\"]},\"action\":{\"enum\":[\"fresh-initialize\",\"reconfigure\",\"reconcile\",\"detach-repository\",\"detach-workspace\"]},\"domainObject\":{\"type\":\"object\",\"description\":\"A JSON object whose narrower relation contract is enforced by its producing domain owner.\"},\"launchIntents\":{\"type\":\"array\",\"items\":{\"$ref\":\"#/$defs/domainObject\"}},\"next\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"frontier\",\"owner\",\"suggestedTool\",\"blockers\"],\"description\":\"Next responsibility derived after this call: who acts, which tool, and what blocks.\",\"properties\":{\"subject\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"demandId\",\"streamRevision\"],\"description\":\"Identifiers the suggested call needs, so the next step does not begin with another status read. Absent when no Demand route applies.\",\"properties\":{\"demandId\":{\"type\":\"string\",\"pattern\":\"^demand_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"streamRevision\":{\"type\":\"integer\",\"minimum\":1},\"targetTaskId\":{\"type\":\"string\",\"pattern\":\"^target-task_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"deliveryId\":{\"type\":\"string\",\"pattern\":\"^target-delivery_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"}}},\"frontier\":{\"oneOf\":[{\"type\":\"null\"},{\"type\":\"string\",\"minLength\":1,\"maxLength\":128}]},\"owner\":{\"enum\":[\"controller\",\"target\",\"test\",\"user\",\"none\"]},\"suggestedTool\":{\"oneOf\":[{\"type\":\"null\"},{\"type\":\"string\",\"minLength\":1,\"maxLength\":128}]},\"blockers\":{\"type\":\"array\",\"maxItems\":32,\"items\":{\"type\":\"string\",\"minLength\":1,\"maxLength\":128}}}},\"previewResult\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"kind\",\"schemaVersion\",\"tool\",\"hostId\",\"mode\",\"action\",\"status\",\"blockerCodes\",\"planDigest\",\"plan\",\"freshConfigCompilation\",\"launchIntents\",\"launchSetDigest\",\"next\"],\"properties\":{\"kind\":{\"const\":\"WakeflowMaintenancePublicPreviewResult\"},\"schemaVersion\":{\"const\":1},\"tool\":{\"const\":\"wakeflow_maintain_workspace\"},\"hostId\":{\"$ref\":\"#/$defs/hostId\"},\"mode\":{\"const\":\"preview\"},\"action\":{\"$ref\":\"#/$defs/action\"},\"status\":{\"enum\":[\"ready\",\"blocked\"]},\"blockerCodes\":{\"type\":\"array\",\"items\":{\"type\":\"string\"}},\"planDigest\":{\"$ref\":\"#/$defs/nullableSha256Digest\"},\"plan\":{\"oneOf\":[{\"$ref\":\"#/$defs/domainObject\"},{\"type\":\"null\"}],\"description\":\"What a ready preview will do: a WakeflowMaintenancePlanSummary whose steps each appear once (boundary shared-static or host-capability, stepKind or operationKind, ownerId, targetKey, targetExists), or the view of a recovery plan reconcile returns first. Apply re-derives the full plan and compares planDigest.\"},\"freshConfigCompilation\":{\"oneOf\":[{\"$ref\":\"#/$defs/domainObject\"},{\"type\":\"null\"}]},\"launchIntents\":{\"$ref\":\"#/$defs/launchIntents\"},\"launchSetDigest\":{\"$ref\":\"#/$defs/nullableSha256Digest\"},\"next\":{\"$ref\":\"#/$defs/next\"}},\"allOf\":[{\"if\":{\"required\":[\"status\"],\"properties\":{\"status\":{\"const\":\"ready\"}}},\"then\":{\"properties\":{\"blockerCodes\":{\"type\":\"array\",\"maxItems\":0},\"planDigest\":{\"$ref\":\"#/$defs/sha256Digest\"},\"plan\":{\"$ref\":\"#/$defs/domainObject\"}}},\"else\":{\"properties\":{\"blockerCodes\":{\"type\":\"array\",\"minItems\":1},\"planDigest\":{\"type\":\"null\"},\"plan\":{\"type\":\"null\"},\"launchIntents\":{\"type\":\"array\",\"maxItems\":0},\"launchSetDigest\":{\"type\":\"null\"}}}}]},\"mutationResult\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"kind\",\"schemaVersion\",\"tool\",\"hostId\",\"mode\",\"action\",\"status\",\"operationId\",\"planDigest\",\"stepReceipts\",\"launchIntents\",\"launchSetDigest\",\"next\"],\"properties\":{\"kind\":{\"const\":\"WakeflowMaintenancePublicMutationResult\"},\"schemaVersion\":{\"const\":1},\"tool\":{\"const\":\"wakeflow_maintain_workspace\"},\"hostId\":{\"$ref\":\"#/$defs/hostId\"},\"mode\":{\"enum\":[\"apply\",\"recover\"]},\"action\":{\"oneOf\":[{\"$ref\":\"#/$defs/action\"},{\"type\":\"null\"}]},\"status\":{\"enum\":[\"completed\",\"no-op\",\"recovered\"]},\"operationId\":{\"oneOf\":[{\"$ref\":\"#/$defs/maintenanceOperationId\"},{\"type\":\"null\"}]},\"planDigest\":{\"$ref\":\"#/$defs/sha256Digest\"},\"stepReceipts\":{\"type\":\"array\",\"items\":{\"$ref\":\"#/$defs/domainObject\"}},\"launchIntents\":{\"description\":\"The windows to launch after a fresh-initialize, a reconfigure that switched the window transport, or a recover that finished an interrupted fresh-initialize; empty otherwise.\",\"$ref\":\"#/$defs/launchIntents\"},\"launchSetDigest\":{\"$ref\":\"#/$defs/nullableSha256Digest\"},\"leftBehind\":{\"type\":\"array\",\"maxItems\":64,\"items\":{\"type\":\"string\",\"minLength\":1,\"maxLength\":256},\"description\":\"detach-workspace apply only: relative paths and kinds the exit path leaves in place (.wakeflow-active, .wakeflow-local, the ledger root, support surface directories, worktree checkouts, branches, plugin hooks).\"},\"next\":{\"$ref\":\"#/$defs/next\"}},\"allOf\":[{\"if\":{\"required\":[\"mode\"],\"properties\":{\"mode\":{\"const\":\"apply\"}}},\"then\":{\"properties\":{\"action\":{\"$ref\":\"#/$defs/action\"},\"status\":{\"enum\":[\"completed\",\"no-op\"]}}},\"else\":{\"properties\":{\"action\":{\"type\":\"null\"},\"status\":{\"const\":\"recovered\"},\"operationId\":{\"$ref\":\"#/$defs/maintenanceOperationId\"}}}}]}}}") as RuntimeJsonSchema<WakeflowMaintenancePublicResultV1>;
