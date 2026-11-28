/**
 * 此文件由 Wakeflow JSON Schema 生成，禁止手工修改。
 * Source: src/contracts/schemas/entrypoints/wakeflow-implementation-review-decision-result.schema.json
 */

import type { Sha256Digest as WakeflowBrandSha256Digest } from "../../../foundation/crypto/sha256.js";
import type { PrefixedUuidV4 as WakeflowBrandPrefixedUuidV4 } from "../../../foundation/identity/uuid-v4.js";
import type { RuntimeJsonSchema } from "../../../foundation/schema/runtime-json-schema.js";

export type DemandId = WakeflowBrandPrefixedUuidV4<"demand">
export type TargetReviewDecisionId = WakeflowBrandPrefixedUuidV4<"target-review-decision">
export type Sha256Digest = WakeflowBrandSha256Digest
export type UtcInstant = string
export type TargetTaskId = WakeflowBrandPrefixedUuidV4<"target-task">
export type DemandEventId = WakeflowBrandPrefixedUuidV4<"demand-event">
export type EventId = WakeflowBrandPrefixedUuidV4<"demand-event">
export type CommitId = WakeflowBrandPrefixedUuidV4<"demand-event-commit">

/**
 * Result of one implementation review decision append: the decision summary, the target phase it produced, any attached Demand escalation event, receipts, and the next frontier.
 */
export interface WakeflowImplementationReviewDecisionResultV1 {
kind: "WakeflowImplementationReviewDecisionResult"
schemaVersion: 1
tool: "wakeflow_record_implementation_review_decision"
status: ("committed" | "idempotent")
demandId: DemandId
decision: {
targetReviewDecisionId: TargetReviewDecisionId
decisionDigest: Sha256Digest
decision: ("accept" | "rework" | "blocked" | "escalate")
decidedAt: UtcInstant
callbackLanding: ("landed" | "unlanded")
targetCompletion: ("confirmed" | "pending")
}
target: {
targetTaskId: TargetTaskId
phase: ("accepted" | "rework-requested" | "review-blocked" | "escalated")
reworkCount: number
}
attached: {
escalationEventId: (null | DemandEventId)
}
event: EventReceipt
commit: CommitReceipt
stateDigest: Sha256Digest
next: Next
/**
 * Present when the request carried thenPlan: planned with the wakeflow_plan_target_task result under planning (next then continues from that plan), or refused with the planner's error; the recorded accept stands either way.
 */
thenPlan?: {
status: ("planned" | "refused")
planning?: {
[k: string]: unknown | undefined
}
error?: Refusal
}
/**
 * Present when the request carried thenComplete: completed with the wakeflow_complete_demand result under completion (next then continues from it), blocked with the completion preview's blockers, or refused with the error; the recorded accept stands either way.
 */
thenComplete?: {
status: ("completed" | "blocked" | "refused")
completion?: {
[k: string]: unknown | undefined
}
/**
 * @maxItems 64
 */
blockers?: string[]
error?: Refusal
}
}
export interface EventReceipt {
eventId: EventId
streamRevision: number
}
export interface CommitReceipt {
commitId: CommitId
commitSequence: number
commitDigest: Sha256Digest
}
/**
 * Next responsibility derived from the route after this call.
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
operationId?: string
bindingAuthority?: string
claimAuthority?: string
eventAuthority?: string
publicationAuthority?: string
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
export const WAKEFLOW_IMPLEMENTATION_REVIEW_DECISION_RESULT_SCHEMA = restoreGeneratedSchema("{\"$schema\":\"https://json-schema.org/draft/2020-12/schema\",\"$id\":\"urn:wakeflow:entrypoints:implementation-review-decision-result:v1\",\"x-wakeflow-runtime-export\":\"WAKEFLOW_IMPLEMENTATION_REVIEW_DECISION_RESULT_SCHEMA\",\"title\":\"WakeflowImplementationReviewDecisionResultV1\",\"description\":\"Result of one implementation review decision append: the decision summary, the target phase it produced, any attached Demand escalation event, receipts, and the next frontier.\",\"$comment\":\"The Decision is the only implementation Target acceptance authority. It records Controller judgment but does not run checks, dispatch rework, or complete the Demand.\",\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"kind\",\"schemaVersion\",\"tool\",\"status\",\"demandId\",\"decision\",\"target\",\"attached\",\"event\",\"commit\",\"stateDigest\",\"next\"],\"properties\":{\"kind\":{\"const\":\"WakeflowImplementationReviewDecisionResult\"},\"schemaVersion\":{\"const\":1},\"tool\":{\"const\":\"wakeflow_record_implementation_review_decision\"},\"status\":{\"enum\":[\"committed\",\"idempotent\"]},\"demandId\":{\"$ref\":\"#/$defs/demandId\"},\"decision\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"targetReviewDecisionId\",\"decisionDigest\",\"decision\",\"decidedAt\",\"callbackLanding\",\"targetCompletion\"],\"properties\":{\"targetReviewDecisionId\":{\"$ref\":\"#/$defs/targetReviewDecisionId\"},\"decisionDigest\":{\"$ref\":\"#/$defs/sha256Digest\"},\"decision\":{\"enum\":[\"accept\",\"rework\",\"blocked\",\"escalate\"]},\"decidedAt\":{\"$ref\":\"#/$defs/utcInstant\"},\"callbackLanding\":{\"enum\":[\"landed\",\"unlanded\"]},\"targetCompletion\":{\"enum\":[\"confirmed\",\"pending\"]}}},\"target\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"targetTaskId\",\"phase\",\"reworkCount\"],\"properties\":{\"targetTaskId\":{\"$ref\":\"#/$defs/targetTaskId\"},\"phase\":{\"enum\":[\"accepted\",\"rework-requested\",\"review-blocked\",\"escalated\"]},\"reworkCount\":{\"type\":\"integer\",\"minimum\":0,\"maximum\":1024}}},\"attached\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"escalationEventId\"],\"properties\":{\"escalationEventId\":{\"oneOf\":[{\"type\":\"null\"},{\"$ref\":\"#/$defs/demandEventId\"}]}}},\"event\":{\"$ref\":\"#/$defs/eventReceipt\"},\"commit\":{\"$ref\":\"#/$defs/commitReceipt\"},\"stateDigest\":{\"$ref\":\"#/$defs/sha256Digest\"},\"next\":{\"$ref\":\"#/$defs/next\"},\"thenPlan\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"status\"],\"properties\":{\"status\":{\"enum\":[\"planned\",\"refused\"]},\"planning\":{\"type\":\"object\"},\"error\":{\"$ref\":\"#/$defs/refusal\"}},\"description\":\"Present when the request carried thenPlan: planned with the wakeflow_plan_target_task result under planning (next then continues from that plan), or refused with the planner's error; the recorded accept stands either way.\"},\"thenComplete\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"status\"],\"properties\":{\"status\":{\"enum\":[\"completed\",\"blocked\",\"refused\"]},\"completion\":{\"type\":\"object\"},\"blockers\":{\"type\":\"array\",\"maxItems\":64,\"items\":{\"type\":\"string\",\"maxLength\":256}},\"error\":{\"$ref\":\"#/$defs/refusal\"}},\"description\":\"Present when the request carried thenComplete: completed with the wakeflow_complete_demand result under completion (next then continues from it), blocked with the completion preview's blockers, or refused with the error; the recorded accept stands either way.\"}},\"$defs\":{\"demandId\":{\"type\":\"string\",\"pattern\":\"^demand_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"targetTaskId\":{\"type\":\"string\",\"pattern\":\"^target-task_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"targetReviewDecisionId\":{\"type\":\"string\",\"pattern\":\"^target-review-decision_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"demandEventId\":{\"type\":\"string\",\"pattern\":\"^demand-event_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"sha256Digest\":{\"type\":\"string\",\"pattern\":\"^sha256:[0-9a-f]{64}$\"},\"eventId\":{\"type\":\"string\",\"pattern\":\"^demand-event_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"commitId\":{\"type\":\"string\",\"pattern\":\"^demand-event-commit_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"eventReceipt\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"eventId\",\"streamRevision\"],\"properties\":{\"eventId\":{\"$ref\":\"#/$defs/eventId\"},\"streamRevision\":{\"type\":\"integer\",\"minimum\":1,\"maximum\":9007199254740991}}},\"commitReceipt\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"commitId\",\"commitSequence\",\"commitDigest\"],\"properties\":{\"commitId\":{\"$ref\":\"#/$defs/commitId\"},\"commitSequence\":{\"type\":\"integer\",\"minimum\":1,\"maximum\":9007199254740991},\"commitDigest\":{\"$ref\":\"#/$defs/sha256Digest\"}}},\"next\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"frontier\",\"owner\",\"suggestedTool\",\"blockers\"],\"description\":\"Next responsibility derived from the route after this call.\",\"properties\":{\"subject\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"demandId\",\"streamRevision\"],\"description\":\"Identifiers the suggested call needs, so the next step does not begin with another status read. Absent when no Demand route applies.\",\"properties\":{\"demandId\":{\"type\":\"string\",\"pattern\":\"^demand_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"streamRevision\":{\"type\":\"integer\",\"minimum\":1},\"targetTaskId\":{\"type\":\"string\",\"pattern\":\"^target-task_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"deliveryId\":{\"type\":\"string\",\"pattern\":\"^target-delivery_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"}}},\"frontier\":{\"oneOf\":[{\"type\":\"null\"},{\"type\":\"string\",\"minLength\":1,\"maxLength\":128}]},\"owner\":{\"enum\":[\"controller\",\"target\",\"test\",\"user\",\"none\"]},\"suggestedTool\":{\"oneOf\":[{\"type\":\"null\"},{\"type\":\"string\",\"minLength\":1,\"maxLength\":128}]},\"blockers\":{\"type\":\"array\",\"maxItems\":64,\"items\":{\"type\":\"string\",\"minLength\":1,\"maxLength\":256}}}},\"utcInstant\":{\"type\":\"string\",\"minLength\":20,\"maxLength\":30,\"pattern\":\"^[0-9]{4}-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12][0-9]|3[01])T(?:[01][0-9]|2[0-3]):[0-5][0-9]:[0-5][0-9](?:\\\\.[0-9]{1,9})?Z$\"},\"refusal\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"code\",\"reason\"],\"description\":\"The refusing tool's public error: its code and reason as that tool would have returned them.\",\"properties\":{\"code\":{\"type\":\"string\",\"maxLength\":64},\"reason\":{\"type\":\"string\",\"maxLength\":256},\"path\":{\"type\":\"string\",\"maxLength\":512},\"retryable\":{\"type\":\"boolean\"},\"details\":{\"type\":\"object\",\"additionalProperties\":{\"type\":\"string\"}},\"causeCode\":{\"type\":\"string\",\"maxLength\":64},\"causeReason\":{\"type\":\"string\",\"maxLength\":256},\"operationId\":{\"type\":\"string\",\"maxLength\":128},\"bindingAuthority\":{\"type\":\"string\",\"maxLength\":32},\"claimAuthority\":{\"type\":\"string\",\"maxLength\":32},\"eventAuthority\":{\"type\":\"string\",\"maxLength\":32},\"publicationAuthority\":{\"type\":\"string\",\"maxLength\":32}}}}}") as RuntimeJsonSchema<WakeflowImplementationReviewDecisionResultV1>;
