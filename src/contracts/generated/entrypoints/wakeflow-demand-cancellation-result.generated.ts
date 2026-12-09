/**
 * 此文件由 Wakeflow JSON Schema 生成，禁止手工修改。
 * Source: src/contracts/schemas/entrypoints/wakeflow-demand-cancellation-result.schema.json
 */

import type { Sha256Digest as WakeflowBrandSha256Digest } from "../../../foundation/crypto/sha256.js";
import type { PrefixedUuidV4 as WakeflowBrandPrefixedUuidV4 } from "../../../foundation/identity/uuid-v4.js";
import type { RuntimeJsonSchema } from "../../../foundation/schema/runtime-json-schema.js";

/**
 * wakeflow_cancel_demand 的结果：preview 给出 verify 报告、归档引用与阻塞项；apply 与 recover 返回取消事件回执、归档回执、需求包回执（withdrawn）、释放的工作声明数与需要使用者看的那份清单（与完成相同）。
 */
export type WakeflowDemandCancellationResultV1 = (PreviewResult | MutationResult)
/**
 * @maxItems 64
 */
export type Blockers = string[]
export type Sha256Digest = WakeflowBrandSha256Digest
export type DemandId = WakeflowBrandPrefixedUuidV4<"demand">
export type PortableResourcePath = string
export type EventId = WakeflowBrandPrefixedUuidV4<"demand-event">
export type CommitId = WakeflowBrandPrefixedUuidV4<"demand-event-commit">
export type RequirementId = WakeflowBrandPrefixedUuidV4<"requirement">

export interface PreviewResult {
kind: "WakeflowDemandCancellationPreview"
schemaVersion: 1
tool: "wakeflow_cancel_demand"
mode: "preview"
status: ("ready" | "blocked")
blockers: Blockers
planDigest: (null | Sha256Digest)
demandId: DemandId
verify: (null | VerifyReport)
archiveRef: (null | PortableResourcePath)
earlierArchive?: EarlierArchive
next: NextProjection
}
export interface VerifyReport {
observationDigest: Sha256Digest
/**
 * @minItems 1
 * @maxItems 64
 */
gates: [{
gate: string
status: ("pass" | "fail" | "unavailable")
detail: (null | string)
}, ...({
gate: string
status: ("pass" | "fail" | "unavailable")
detail: (null | string)
})[]]
}
/**
 * A Demand continued after an earlier closing: the archive of that closing could not be read (its manifest is missing, invalid or does not match its digest, or, once the closing was committed, could not be read at all). Reported only; closing goes on. Tell the user which archive is damaged.
 */
export interface EarlierArchive {
archiveRef: PortableResourcePath
issue: ("archive-manifest-missing" | "archive-manifest-schema" | "archive-manifest-digest" | "archive-manifest-unreadable")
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
kind: "WakeflowDemandCancellationMutation"
schemaVersion: 1
tool: "wakeflow_cancel_demand"
mode: ("apply" | "recover")
disposition: ("cancelled" | "current" | "recovered")
demandId: DemandId
terminalEvent: EventReceipt
archive: ArchiveReceipt
package: PackageReceipt
releasedClaims: number
attention: Attention
earlierArchive?: EarlierArchive
next: NextProjection
}
export interface EventReceipt {
eventId: EventId
streamRevision: number
commitId: CommitId
}
export interface ArchiveReceipt {
archiveRef: PortableResourcePath
payloadTreeDigest: Sha256Digest
fileCount: number
totalBytes: number
manifestDigest: Sha256Digest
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
 * What in the archived record needs the user's attention, in the workspace language: repeat summary and lines to the user as written, then name the page (relative to the ledger root). unavailable when the archive could not be read back.
 */
export interface Attention {
state: ("listed" | "none" | "unavailable")
summary: string
/**
 * @maxItems 24
 */
lines: string[]
omitted: number
page: PortableResourcePath
/**
 * How many answers of the user this Demand recorded (answered escalations and answers brought back to parked results), counted since its last closing for a continued Demand; absent when unavailable.
 */
answersRecorded?: number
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
export const WAKEFLOW_DEMAND_CANCELLATION_RESULT_SCHEMA = restoreGeneratedSchema("{\"$schema\":\"https://json-schema.org/draft/2020-12/schema\",\"$id\":\"urn:wakeflow:entrypoints:demand-cancellation-result:v1\",\"x-wakeflow-runtime-export\":\"WAKEFLOW_DEMAND_CANCELLATION_RESULT_SCHEMA\",\"title\":\"WakeflowDemandCancellationResultV1\",\"description\":\"wakeflow_cancel_demand 的结果：preview 给出 verify 报告、归档引用与阻塞项；apply 与 recover 返回取消事件回执、归档回执、需求包回执（withdrawn）、释放的工作声明数与需要使用者看的那份清单（与完成相同）。\",\"type\":\"object\",\"oneOf\":[{\"$ref\":\"#/$defs/previewResult\"},{\"$ref\":\"#/$defs/mutationResult\"}],\"$defs\":{\"previewResult\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"kind\",\"schemaVersion\",\"tool\",\"mode\",\"status\",\"blockers\",\"planDigest\",\"demandId\",\"verify\",\"archiveRef\",\"next\"],\"properties\":{\"kind\":{\"const\":\"WakeflowDemandCancellationPreview\"},\"schemaVersion\":{\"const\":1},\"tool\":{\"const\":\"wakeflow_cancel_demand\"},\"mode\":{\"const\":\"preview\"},\"status\":{\"enum\":[\"ready\",\"blocked\"]},\"blockers\":{\"$ref\":\"#/$defs/blockers\"},\"planDigest\":{\"oneOf\":[{\"type\":\"null\"},{\"$ref\":\"#/$defs/sha256Digest\"}]},\"demandId\":{\"$ref\":\"#/$defs/demandId\"},\"verify\":{\"oneOf\":[{\"type\":\"null\"},{\"$ref\":\"#/$defs/verifyReport\"}]},\"archiveRef\":{\"oneOf\":[{\"type\":\"null\"},{\"$ref\":\"#/$defs/portableResourcePath\"}]},\"earlierArchive\":{\"$ref\":\"#/$defs/earlierArchive\"},\"next\":{\"$ref\":\"#/$defs/nextProjection\"}}},\"mutationResult\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"kind\",\"schemaVersion\",\"tool\",\"mode\",\"disposition\",\"demandId\",\"terminalEvent\",\"archive\",\"package\",\"releasedClaims\",\"attention\",\"next\"],\"properties\":{\"kind\":{\"const\":\"WakeflowDemandCancellationMutation\"},\"schemaVersion\":{\"const\":1},\"tool\":{\"const\":\"wakeflow_cancel_demand\"},\"mode\":{\"enum\":[\"apply\",\"recover\"]},\"disposition\":{\"enum\":[\"cancelled\",\"current\",\"recovered\"]},\"demandId\":{\"$ref\":\"#/$defs/demandId\"},\"terminalEvent\":{\"$ref\":\"#/$defs/eventReceipt\"},\"archive\":{\"$ref\":\"#/$defs/archiveReceipt\"},\"package\":{\"$ref\":\"#/$defs/packageReceipt\"},\"releasedClaims\":{\"type\":\"integer\",\"minimum\":0,\"maximum\":1024},\"attention\":{\"$ref\":\"#/$defs/attention\"},\"earlierArchive\":{\"$ref\":\"#/$defs/earlierArchive\"},\"next\":{\"$ref\":\"#/$defs/nextProjection\"}}},\"attention\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"state\",\"summary\",\"lines\",\"omitted\",\"page\"],\"description\":\"What in the archived record needs the user's attention, in the workspace language: repeat summary and lines to the user as written, then name the page (relative to the ledger root). unavailable when the archive could not be read back.\",\"properties\":{\"state\":{\"enum\":[\"listed\",\"none\",\"unavailable\"]},\"summary\":{\"type\":\"string\",\"minLength\":1,\"maxLength\":512},\"lines\":{\"type\":\"array\",\"maxItems\":24,\"items\":{\"type\":\"string\",\"minLength\":1,\"maxLength\":512}},\"omitted\":{\"type\":\"integer\",\"minimum\":0,\"maximum\":4096},\"page\":{\"$ref\":\"#/$defs/portableResourcePath\"},\"answersRecorded\":{\"type\":\"integer\",\"minimum\":0,\"maximum\":4096,\"description\":\"How many answers of the user this Demand recorded (answered escalations and answers brought back to parked results), counted since its last closing for a continued Demand; absent when unavailable.\"}}},\"earlierArchive\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"archiveRef\",\"issue\"],\"description\":\"A Demand continued after an earlier closing: the archive of that closing could not be read (its manifest is missing, invalid or does not match its digest, or, once the closing was committed, could not be read at all). Reported only; closing goes on. Tell the user which archive is damaged.\",\"properties\":{\"archiveRef\":{\"$ref\":\"#/$defs/portableResourcePath\"},\"issue\":{\"enum\":[\"archive-manifest-missing\",\"archive-manifest-schema\",\"archive-manifest-digest\",\"archive-manifest-unreadable\"]}}},\"verifyReport\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"observationDigest\",\"gates\"],\"properties\":{\"observationDigest\":{\"$ref\":\"#/$defs/sha256Digest\"},\"gates\":{\"type\":\"array\",\"minItems\":1,\"maxItems\":64,\"items\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"gate\",\"status\",\"detail\"],\"properties\":{\"gate\":{\"type\":\"string\",\"minLength\":1,\"maxLength\":64},\"status\":{\"enum\":[\"pass\",\"fail\",\"unavailable\"]},\"detail\":{\"oneOf\":[{\"type\":\"null\"},{\"type\":\"string\",\"minLength\":1,\"maxLength\":256}]}}}}}},\"archiveReceipt\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"archiveRef\",\"payloadTreeDigest\",\"fileCount\",\"totalBytes\",\"manifestDigest\"],\"properties\":{\"archiveRef\":{\"$ref\":\"#/$defs/portableResourcePath\"},\"payloadTreeDigest\":{\"$ref\":\"#/$defs/sha256Digest\"},\"fileCount\":{\"type\":\"integer\",\"minimum\":1,\"maximum\":9007199254740991},\"totalBytes\":{\"type\":\"integer\",\"minimum\":0,\"maximum\":9007199254740991},\"manifestDigest\":{\"$ref\":\"#/$defs/sha256Digest\"}}},\"packageReceipt\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"requirementId\",\"recordRef\",\"recordDigest\",\"status\",\"revision\",\"stateDigest\"],\"properties\":{\"requirementId\":{\"$ref\":\"#/$defs/requirementId\"},\"recordRef\":{\"$ref\":\"#/$defs/portableResourcePath\"},\"recordDigest\":{\"$ref\":\"#/$defs/sha256Digest\"},\"status\":{\"enum\":[\"pending\",\"parked\",\"claimed\",\"withdrawn\",\"archived\"]},\"revision\":{\"type\":\"integer\",\"minimum\":1,\"maximum\":9007199254740991},\"stateDigest\":{\"$ref\":\"#/$defs/sha256Digest\"}}},\"eventReceipt\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"eventId\",\"streamRevision\",\"commitId\"],\"properties\":{\"eventId\":{\"$ref\":\"#/$defs/eventId\"},\"streamRevision\":{\"type\":\"integer\",\"minimum\":1,\"maximum\":9007199254740991},\"commitId\":{\"$ref\":\"#/$defs/commitId\"}}},\"eventId\":{\"type\":\"string\",\"pattern\":\"^demand-event_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"commitId\":{\"type\":\"string\",\"pattern\":\"^demand-event-commit_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"portableResourcePath\":{\"type\":\"string\",\"minLength\":1,\"pattern\":\"^(?!/)(?![A-Za-z][A-Za-z0-9+.-]*:)(?!\\\\.{1,2}(?:/|$))(?!.*\\\\/\\\\.{1,2}(?:/|$))(?!.*\\\\\\\\)(?!.*//)(?!.*\\\\/$)(?!\\\\s)(?!.*\\\\s$)(?!.*\\\\/\\\\s)(?!.*\\\\s\\\\/)(?!.*[\\\\u0000-\\\\u001F\\\\u007F-\\\\u009F]).+$\"},\"sha256Digest\":{\"type\":\"string\",\"pattern\":\"^sha256:[0-9a-f]{64}$\"},\"demandId\":{\"type\":\"string\",\"pattern\":\"^demand_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"requirementId\":{\"type\":\"string\",\"pattern\":\"^requirement_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"nextProjection\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"frontier\",\"owner\",\"suggestedTool\",\"blockers\"],\"properties\":{\"subject\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"demandId\",\"streamRevision\"],\"description\":\"Identifiers the suggested call needs, so the next step does not begin with another status read. Absent when no Demand route applies.\",\"properties\":{\"demandId\":{\"type\":\"string\",\"pattern\":\"^demand_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"streamRevision\":{\"type\":\"integer\",\"minimum\":1},\"targetTaskId\":{\"type\":\"string\",\"pattern\":\"^target-task_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"deliveryId\":{\"type\":\"string\",\"pattern\":\"^target-delivery_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"}}},\"frontier\":{\"oneOf\":[{\"type\":\"null\"},{\"type\":\"string\",\"minLength\":1,\"maxLength\":128}]},\"owner\":{\"enum\":[\"controller\",\"target\",\"test\",\"user\",\"none\"]},\"suggestedTool\":{\"oneOf\":[{\"type\":\"null\"},{\"type\":\"string\",\"minLength\":1,\"maxLength\":128}]},\"blockers\":{\"type\":\"array\",\"maxItems\":64,\"items\":{\"type\":\"string\",\"minLength\":1,\"maxLength\":256}}}},\"blockers\":{\"type\":\"array\",\"maxItems\":64,\"items\":{\"type\":\"string\",\"minLength\":1,\"maxLength\":256}}}}") as RuntimeJsonSchema<WakeflowDemandCancellationResultV1>;
