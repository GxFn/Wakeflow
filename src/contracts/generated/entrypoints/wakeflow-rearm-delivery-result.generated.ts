/**
 * 此文件由 Wakeflow JSON Schema 生成，禁止手工修改。
 * Source: src/contracts/schemas/entrypoints/wakeflow-rearm-delivery-result.schema.json
 */

import type { Sha256Digest as WakeflowBrandSha256Digest } from "../../../foundation/crypto/sha256.js";
import type { PrefixedUuidV4 as WakeflowBrandPrefixedUuidV4 } from "../../../foundation/identity/uuid-v4.js";
import type { RuntimeJsonSchema } from "../../../foundation/schema/runtime-json-schema.js";

/**
 * Result of one rearm: the new generation with its permit, the appended event and next; a callback rearm re-issues the wake-controller permit without a work claim (kind callback).
 */
export type WakeflowRearmDeliveryResultV1 = ({
kind: "WakeflowRearmDeliveryResult"
schemaVersion: 1
tool: "wakeflow_rearm_delivery"
status: ("rearmed" | "idempotent")
demandId: DemandId
rearm: Rearm
delivery: Delivery
permit: Permit
event: Event
commit: Commit
stateDigest: Sha256Digest
next: Next
})
export type DemandId = WakeflowBrandPrefixedUuidV4<"demand">
export type DeliveryId = WakeflowBrandPrefixedUuidV4<"target-delivery">
export type Sha256Digest = WakeflowBrandSha256Digest
export type TargetTaskId = WakeflowBrandPrefixedUuidV4<"target-task">
export type WindowId = WakeflowBrandPrefixedUuidV4<"window">
export type BindingId = string
export type ClaimId = WakeflowBrandPrefixedUuidV4<"work-claim">
export type UtcInstant = string
export type EventId = WakeflowBrandPrefixedUuidV4<"demand-event">
export type CommitId = WakeflowBrandPrefixedUuidV4<"demand-event-commit">

export interface Rearm {
kind: ("target" | "callback")
previousGeneration: number
generation: number
}
export interface Delivery {
deliveryId: DeliveryId
envelopeDigest: Sha256Digest
promptDigest: Sha256Digest
generation: number
workType: ("implementation" | "test" | "callback")
targetTaskId: TargetTaskId
windowId: WindowId
phase: ("delivery-prepared" | "test-delivery-prepared" | "result-reported" | "test-result-reported")
}
export interface Permit {
prompt: string
/**
 * Workspace-relative file that holds this prompt verbatim, written by Wakeflow when the permit was issued; a host helper delivers it by reference instead of the agent retyping the prompt.
 */
promptRef: string
/**
 * sha256 of the trimmed prompt; the helper refuses a prompt file whose digest differs.
 */
promptDigest: WakeflowBrandSha256Digest
hostAction: HostAction
fence: (null | Fence)
issuedAt: UtcInstant
}
/**
 * Agent 执行的一次性宿主动作：把 prompt 送进目标窗口；原始句柄不出现，Agent 以句柄摘要核对自己观察到的会话，定位器由 register_window_binding inspect 提供。
 */
export interface HostAction {
effect: "send-prompt-to-window"
hostId: ("codex" | "claude-code")
windowId: WindowId
displayTitle: string
bindingId: BindingId
handleDigest: Sha256Digest
/**
 * How this workspace reaches the recipient window: the tmux helper's deliver, the desktop app's message to a session, or a Codex project thread. Choose the route by this field, never by guessing from the prompt.
 */
transport: ("tmux-session" | "desktop-session" | "project-thread")
/**
 * The recipient window's desktop session id under the desktop-session transport; null otherwise or when its locator has none.
 */
desktopSessionId: (null | WakeflowBrandPrefixedUuidV4<"local">)
}
export interface Fence {
claimId: ClaimId
claimDigest: Sha256Digest
streamRevision: number
}
export interface Event {
eventId: EventId
streamRevision: number
}
export interface Commit {
commitId: CommitId
commitSequence: number
commitDigest: Sha256Digest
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
export const WAKEFLOW_REARM_DELIVERY_RESULT_SCHEMA = restoreGeneratedSchema("{\"$schema\":\"https://json-schema.org/draft/2020-12/schema\",\"$id\":\"urn:wakeflow:entrypoints:rearm-delivery-result:v1\",\"x-wakeflow-runtime-export\":\"WAKEFLOW_REARM_DELIVERY_RESULT_SCHEMA\",\"title\":\"WakeflowRearmDeliveryResultV1\",\"description\":\"Result of one rearm: the new generation with its permit, the appended event and next; a callback rearm re-issues the wake-controller permit without a work claim (kind callback).\",\"$comment\":\"A target rearm re-issues the original envelope's prompt with a new fence; a callback rearm re-issues the callback's portable prompt with a null fence (envelopeDigest then holds the result digest). Sending remains the Agent host effect.\",\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"kind\",\"schemaVersion\",\"tool\",\"status\",\"demandId\",\"rearm\",\"delivery\",\"permit\",\"event\",\"commit\",\"stateDigest\",\"next\"],\"properties\":{\"kind\":{\"const\":\"WakeflowRearmDeliveryResult\"},\"schemaVersion\":{\"const\":1},\"tool\":{\"const\":\"wakeflow_rearm_delivery\"},\"status\":{\"enum\":[\"rearmed\",\"idempotent\"]},\"demandId\":{\"$ref\":\"#/$defs/demandId\"},\"rearm\":{\"$ref\":\"#/$defs/rearm\"},\"delivery\":{\"$ref\":\"#/$defs/delivery\"},\"permit\":{\"$ref\":\"#/$defs/permit\"},\"event\":{\"$ref\":\"#/$defs/event\"},\"commit\":{\"$ref\":\"#/$defs/commit\"},\"stateDigest\":{\"$ref\":\"#/$defs/sha256Digest\"},\"next\":{\"$ref\":\"#/$defs/next\"}},\"allOf\":[{\"if\":{\"properties\":{\"rearm\":{\"type\":\"object\",\"properties\":{\"kind\":{\"const\":\"callback\"}}}}},\"then\":{\"properties\":{\"delivery\":{\"type\":\"object\",\"properties\":{\"workType\":{\"const\":\"callback\"}}},\"permit\":{\"type\":\"object\",\"properties\":{\"fence\":{\"type\":\"null\"}}}}},\"else\":{\"properties\":{\"delivery\":{\"type\":\"object\",\"properties\":{\"workType\":{\"enum\":[\"implementation\",\"test\"]}}},\"permit\":{\"type\":\"object\",\"properties\":{\"fence\":{\"type\":\"object\"}}}}}}],\"$defs\":{\"demandId\":{\"type\":\"string\",\"pattern\":\"^demand_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"targetTaskId\":{\"type\":\"string\",\"pattern\":\"^target-task_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"deliveryId\":{\"type\":\"string\",\"pattern\":\"^target-delivery_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"windowId\":{\"type\":\"string\",\"pattern\":\"^window_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"claimId\":{\"type\":\"string\",\"pattern\":\"^work-claim_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"eventId\":{\"type\":\"string\",\"pattern\":\"^demand-event_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"commitId\":{\"type\":\"string\",\"pattern\":\"^demand-event-commit_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"sha256Digest\":{\"type\":\"string\",\"pattern\":\"^sha256:[0-9a-f]{64}$\"},\"utcInstant\":{\"type\":\"string\",\"minLength\":20,\"maxLength\":30,\"pattern\":\"^[0-9]{4}-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12][0-9]|3[01])T(?:[01][0-9]|2[0-3]):[0-5][0-9]:[0-5][0-9](?:\\\\.[0-9]{1,9})?Z$\"},\"bindingId\":{\"type\":\"string\",\"minLength\":1,\"maxLength\":128,\"pattern\":\"^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$\"},\"next\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"frontier\",\"owner\",\"suggestedTool\",\"blockers\"],\"description\":\"Next Controller responsibility derived from the route after this append.\",\"properties\":{\"subject\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"demandId\",\"streamRevision\"],\"description\":\"Identifiers the suggested call needs, so the next step does not begin with another status read. Absent when no Demand route applies.\",\"properties\":{\"demandId\":{\"type\":\"string\",\"pattern\":\"^demand_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"streamRevision\":{\"type\":\"integer\",\"minimum\":1},\"targetTaskId\":{\"type\":\"string\",\"pattern\":\"^target-task_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"deliveryId\":{\"type\":\"string\",\"pattern\":\"^target-delivery_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"}}},\"frontier\":{\"oneOf\":[{\"type\":\"null\"},{\"type\":\"string\",\"minLength\":1,\"maxLength\":128}]},\"owner\":{\"enum\":[\"controller\",\"target\",\"test\",\"user\",\"none\"]},\"suggestedTool\":{\"oneOf\":[{\"type\":\"null\"},{\"type\":\"string\",\"minLength\":1,\"maxLength\":128}]},\"blockers\":{\"type\":\"array\",\"maxItems\":64,\"items\":{\"type\":\"string\",\"minLength\":1,\"maxLength\":256}}}},\"event\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"eventId\",\"streamRevision\"],\"properties\":{\"eventId\":{\"$ref\":\"#/$defs/eventId\"},\"streamRevision\":{\"type\":\"integer\",\"minimum\":1,\"maximum\":9007199254740991}}},\"commit\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"commitId\",\"commitSequence\",\"commitDigest\"],\"properties\":{\"commitId\":{\"$ref\":\"#/$defs/commitId\"},\"commitSequence\":{\"type\":\"integer\",\"minimum\":1,\"maximum\":9007199254740991},\"commitDigest\":{\"$ref\":\"#/$defs/sha256Digest\"}}},\"hostAction\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"effect\",\"hostId\",\"windowId\",\"displayTitle\",\"bindingId\",\"handleDigest\",\"transport\",\"desktopSessionId\"],\"description\":\"Agent 执行的一次性宿主动作：把 prompt 送进目标窗口；原始句柄不出现，Agent 以句柄摘要核对自己观察到的会话，定位器由 register_window_binding inspect 提供。\",\"properties\":{\"effect\":{\"const\":\"send-prompt-to-window\"},\"hostId\":{\"enum\":[\"codex\",\"claude-code\"]},\"windowId\":{\"$ref\":\"#/$defs/windowId\"},\"displayTitle\":{\"type\":\"string\",\"minLength\":1,\"maxLength\":256},\"bindingId\":{\"$ref\":\"#/$defs/bindingId\"},\"handleDigest\":{\"$ref\":\"#/$defs/sha256Digest\"},\"transport\":{\"enum\":[\"tmux-session\",\"desktop-session\",\"project-thread\"],\"description\":\"How this workspace reaches the recipient window: the tmux helper's deliver, the desktop app's message to a session, or a Codex project thread. Choose the route by this field, never by guessing from the prompt.\"},\"desktopSessionId\":{\"description\":\"The recipient window's desktop session id under the desktop-session transport; null otherwise or when its locator has none.\",\"oneOf\":[{\"type\":\"null\"},{\"type\":\"string\",\"pattern\":\"^local_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"}]}}},\"fence\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"claimId\",\"claimDigest\",\"streamRevision\"],\"properties\":{\"claimId\":{\"$ref\":\"#/$defs/claimId\"},\"claimDigest\":{\"$ref\":\"#/$defs/sha256Digest\"},\"streamRevision\":{\"type\":\"integer\",\"minimum\":2,\"maximum\":9007199254740991}}},\"permit\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"prompt\",\"promptRef\",\"promptDigest\",\"hostAction\",\"fence\",\"issuedAt\"],\"properties\":{\"prompt\":{\"type\":\"string\",\"minLength\":1,\"maxLength\":65536},\"promptRef\":{\"$ref\":\"#/$defs/portableResourcePath\",\"description\":\"Workspace-relative file that holds this prompt verbatim, written by Wakeflow when the permit was issued; a host helper delivers it by reference instead of the agent retyping the prompt.\"},\"promptDigest\":{\"$ref\":\"#/$defs/sha256Digest\",\"description\":\"sha256 of the trimmed prompt; the helper refuses a prompt file whose digest differs.\"},\"hostAction\":{\"$ref\":\"#/$defs/hostAction\"},\"fence\":{\"oneOf\":[{\"type\":\"null\"},{\"$ref\":\"#/$defs/fence\"}]},\"issuedAt\":{\"$ref\":\"#/$defs/utcInstant\"}}},\"delivery\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"deliveryId\",\"envelopeDigest\",\"promptDigest\",\"generation\",\"workType\",\"targetTaskId\",\"windowId\",\"phase\"],\"properties\":{\"deliveryId\":{\"$ref\":\"#/$defs/deliveryId\"},\"envelopeDigest\":{\"$ref\":\"#/$defs/sha256Digest\"},\"promptDigest\":{\"$ref\":\"#/$defs/sha256Digest\"},\"generation\":{\"type\":\"integer\",\"minimum\":1,\"maximum\":4},\"workType\":{\"enum\":[\"implementation\",\"test\",\"callback\"]},\"targetTaskId\":{\"$ref\":\"#/$defs/targetTaskId\"},\"windowId\":{\"$ref\":\"#/$defs/windowId\"},\"phase\":{\"enum\":[\"delivery-prepared\",\"test-delivery-prepared\",\"result-reported\",\"test-result-reported\"]}}},\"rearm\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"kind\",\"previousGeneration\",\"generation\"],\"properties\":{\"kind\":{\"enum\":[\"target\",\"callback\"]},\"previousGeneration\":{\"type\":\"integer\",\"minimum\":1,\"maximum\":3},\"generation\":{\"type\":\"integer\",\"minimum\":2,\"maximum\":4}}},\"portableResourcePath\":{\"type\":\"string\",\"minLength\":1,\"pattern\":\"^(?!/)(?![A-Za-z][A-Za-z0-9+.-]*:)(?!\\\\.{1,2}(?:/|$))(?!.*\\\\/\\\\.{1,2}(?:/|$))(?!.*\\\\\\\\)(?!.*//)(?!.*\\\\/$)(?!\\\\s)(?!.*\\\\s$)(?!.*\\\\/\\\\s)(?!.*\\\\s\\\\/)(?!.*[\\\\u0000-\\\\u001F\\\\u007F-\\\\u009F]).+$\"}}}") as RuntimeJsonSchema<WakeflowRearmDeliveryResultV1>;
