/**
 * 此文件由 Wakeflow JSON Schema 生成，禁止手工修改。
 * Source: src/contracts/schemas/entrypoints/wakeflow-window-host-binding-registration-result.schema.json
 */

import type { Sha256Digest as WakeflowBrandSha256Digest } from "../../../foundation/crypto/sha256.js";
import type { PrefixedUuidV4 as WakeflowBrandPrefixedUuidV4 } from "../../../foundation/identity/uuid-v4.js";
import type { RuntimeJsonSchema } from "../../../foundation/schema/runtime-json-schema.js";

/**
 * One execution-endpoint result: an inspection with the recomputed launch intent and state, or a mutation receipt; no session handles, tmux coordinates or paths (the locator is projected as present, absent or not-applicable, and on the desktop transport an inspection adds the desktop session id the app's tools take); every result carries next.
 */
export type WakeflowWindowHostBindingRegistrationResultV1 = (InspectionResult | MutationResult)
export type HostId = ("codex" | "claude-code")
export type WindowId = WakeflowBrandPrefixedUuidV4<"window">
export type Role = ("controller" | "design" | "test" | "product")
export type Sha256Digest = WakeflowBrandSha256Digest
export type PodId = WakeflowBrandPrefixedUuidV4<"pod">
export type RepositoryId = WakeflowBrandPrefixedUuidV4<"repository">
export type LaunchValueText = (null | string)
export type BindingId = WakeflowBrandPrefixedUuidV4<"window_binding">
export type UtcInstant = string
export type AskReason = ("observation-unavailable" | "checkout-branch-exists" | "session-switched" | "cleared-holding-work" | "stale-holding-work" | "nudges-exhausted" | "checkout-missing-holding-work" | "checkout-missing-window-open" | "dialog" | "menu" | "input-not-empty")
/**
 * One step of the judged action on this transport. helper: run the transport helper with exactly these arguments, piping this inspect result to it when input is inspect-result. registration: this tool's operation with the helper's printed observation or with the liveness given to this inspect. tool: another Wakeflow tool. host-tool: the host app's own tool, what it needs and, where it sets one, the value to set. ask-user: nothing to run; ask the user for this reason.
 */
export type WindowStep = ({
kind: "helper"
command: ("launch" | "resume" | "rebind" | "close" | "mark" | "nudge")
/**
 * @maxItems 8
 */
arguments: []|[string]|[string, string]|[string, string, string]|[string, string, string, string]|[string, string, string, string, string]|[string, string, string, string, string, string]|[string, string, string, string, string, string, string]|[string, string, string, string, string, string, string, string]
input: (null | "inspect-result")
} | {
kind: "registration"
operation: ("register" | "replace" | "relocate" | "release-claim")
observation: ("helper-output" | "inspect-liveness")
} | {
kind: "tool"
tool: ("wakeflow_record_delivery_outcome" | "wakeflow_prepare_delivery")
} | {
kind: "host-tool"
tool: ("unarchive_session" | "send_message" | "set_session_permission_mode" | "set_session_effort" | "set_session_title")
/**
 * @maxItems 4
 */
needs: []|[("session" | "title" | "permission-mode" | "effort" | "continue-text")]|[("session" | "title" | "permission-mode" | "effort" | "continue-text"), ("session" | "title" | "permission-mode" | "effort" | "continue-text")]|[("session" | "title" | "permission-mode" | "effort" | "continue-text"), ("session" | "title" | "permission-mode" | "effort" | "continue-text"), ("session" | "title" | "permission-mode" | "effort" | "continue-text")]|[("session" | "title" | "permission-mode" | "effort" | "continue-text"), ("session" | "title" | "permission-mode" | "effort" | "continue-text"), ("session" | "title" | "permission-mode" | "effort" | "continue-text"), ("session" | "title" | "permission-mode" | "effort" | "continue-text")]
/**
 * The value to set, where the step sets one (the permission mode or the reasoning effort this inspect resolved).
 */
value?: string
} | {
kind: "ask-user"
reason: AskReason
})
export type PortableResourcePath = string

export interface InspectionResult {
kind: "WakeflowWindowBindingInspection"
schemaVersion: 1
tool: "wakeflow_register_window_binding"
hostId: HostId
windowId: WindowId
role: Role
launchIntent: {
intentDigest: Sha256Digest
podId: PodId
podName: string
podPlacement: ("primary" | "worktree")
role: Role
displayTitle: string
root: {
kind: ("program" | "repository" | "support-surface")
rootId: string
configuredPlacement: string
}
worktree: (WorktreeIntent | null)
/**
 * @maxItems 64
 */
attachedWorktrees: AttachedWorktree[]
execution: DomainObject
}
/**
 * The launch values this inspect resolved, by name: the configured value, the session value the rule considered (the last one on the window's records, or the one carried at its last registration), the value used in execution and the steps (a resume or in-place restart passes no permission mode, so that one applies only at a relaunch), and where it came from - configured, session (kept from the session), tightened (the session's was looser than the configuration), not-kept (a value that is not carried, such as plan) or transport (this transport sets another value). Null where the host resolves no launch values.
 */
launchValues: (null | {
[k: string]: ResolvedLaunchValue | undefined
})
binding: ({
status: "unregistered"
} | {
status: "registered"
bindingId: BindingId
bindingDigest: Sha256Digest
registeredAt: UtcInstant
launchIntentDigest: Sha256Digest
})
claim: ({
status: "absent"
} | {
status: "held"
claimId: string
claimDigest: Sha256Digest
demandId: WakeflowBrandPrefixedUuidV4<"demand">
claimedAt: UtcInstant
expiresAt: UtcInstant
expired: boolean
})
locator: {
status: ("present" | "absent" | "not-applicable")
/**
 * The host session the locator names, where the transport locates a window by one (the desktop app's `local_` id): look that session up by it rather than by title.
 */
sessionId?: string
}
/**
 * The window's condition and the one action for it, from the same facts and judgment status uses; reason says why when the action is ask-user, otherwise null; steps carry the action out on this transport, in order (empty when there is nothing to run).
 */
judgment: {
condition: ("unregistered" | "unobservable" | "absent-resumable" | "absent-not-resumable" | "checkout-missing" | "cleared" | "switched" | "stale" | "stalled" | "awaiting-user" | "nominal")
action: ("ask-user" | "recover-session" | "recover-session-and-continue" | "launch-and-bind" | "release-claim-and-launch" | "withdraw-delivery-and-launch" | "prepare-delivery" | "adopt-session" | "return-to-session" | "return-to-session-quietly" | "restart-in-place" | "wait-for-turn" | "continue" | "none")
reason: (null | AskReason)
/**
 * @maxItems 16
 */
steps: []|[WindowStep]|[WindowStep, WindowStep]|[WindowStep, WindowStep, WindowStep]|[WindowStep, WindowStep, WindowStep, WindowStep]|[WindowStep, WindowStep, WindowStep, WindowStep, WindowStep]|[WindowStep, WindowStep, WindowStep, WindowStep, WindowStep, WindowStep]|[WindowStep, WindowStep, WindowStep, WindowStep, WindowStep, WindowStep, WindowStep]|[WindowStep, WindowStep, WindowStep, WindowStep, WindowStep, WindowStep, WindowStep, WindowStep]|[WindowStep, WindowStep, WindowStep, WindowStep, WindowStep, WindowStep, WindowStep, WindowStep, WindowStep]|[WindowStep, WindowStep, WindowStep, WindowStep, WindowStep, WindowStep, WindowStep, WindowStep, WindowStep, WindowStep]|[WindowStep, WindowStep, WindowStep, WindowStep, WindowStep, WindowStep, WindowStep, WindowStep, WindowStep, WindowStep, WindowStep]|[WindowStep, WindowStep, WindowStep, WindowStep, WindowStep, WindowStep, WindowStep, WindowStep, WindowStep, WindowStep, WindowStep, WindowStep]|[WindowStep, WindowStep, WindowStep, WindowStep, WindowStep, WindowStep, WindowStep, WindowStep, WindowStep, WindowStep, WindowStep, WindowStep, WindowStep]|[WindowStep, WindowStep, WindowStep, WindowStep, WindowStep, WindowStep, WindowStep, WindowStep, WindowStep, WindowStep, WindowStep, WindowStep, WindowStep, WindowStep]|[WindowStep, WindowStep, WindowStep, WindowStep, WindowStep, WindowStep, WindowStep, WindowStep, WindowStep, WindowStep, WindowStep, WindowStep, WindowStep, WindowStep, WindowStep]|[WindowStep, WindowStep, WindowStep, WindowStep, WindowStep, WindowStep, WindowStep, WindowStep, WindowStep, WindowStep, WindowStep, WindowStep, WindowStep, WindowStep, WindowStep, WindowStep]
}
/**
 * What reached the bound session since the claimed delivery landed. Present only while that delivery has landed, its result is not imported and the session's records were read in full; absent means not counted, not zero.
 */
sinceLanding?: {
/**
 * Prompts there that carried no Wakeflow permit and matched no recorded push. The count cannot say who sent them.
 */
outsidePrompts: number
}
next: Next
}
/**
 * Worktree intent attached to the product window of a worktree pod: the host creates the checkout from the local HEAD under the suggested name; the actual path and branch come back in the registration receipt.
 */
export interface WorktreeIntent {
repositoryId: RepositoryId
suggestedName: string
basePolicy: "local-head"
}
export interface AttachedWorktree {
repositoryId: RepositoryId
productWindowId: WindowId
}
/**
 * A JSON object whose narrower relation contract is enforced by its producing domain owner.
 */
export interface DomainObject {
[k: string]: unknown | undefined
}
export interface ResolvedLaunchValue {
configured: LaunchValueText
observed: LaunchValueText
used: LaunchValueText
source: ("configured" | "session" | "tightened" | "not-kept" | "transport")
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
export interface MutationResult {
kind: "WakeflowWindowBindingMutation"
schemaVersion: 1
tool: "wakeflow_register_window_binding"
hostId: HostId
windowId: WindowId
operation: ("register" | "replace" | "relocate" | "decommission" | "release-claim")
disposition: ("registered" | "replayed" | "replaced" | "relocated" | "decommissioned" | "claim-released")
binding: (BindingSummary | null)
worktree: (WorktreeSummary | null)
verification: (("machine-verified" | "manual-host-gate") | null)
claim: ({
claimId: string
claimDigest: Sha256Digest
} | null)
projection: (ProjectionReceipt | null)
/**
 * After a relaunch (a register or replace whose new session started in a new process), the launch values whose source is not configured, by name, with the same members as inspect's launchValues: name the window and each of them to the user, with the way back, before anything is delivered there. Null when every value is the configured one, when the new session continues another in the same process (a cleared session adopted), for the other operations, and where the host resolves no launch values.
 */
launchValuesNotConfigured: (null | {
[k: string]: ResolvedLaunchValue | undefined
})
next: Next
}
export interface BindingSummary {
bindingId: BindingId
bindingDigest: Sha256Digest
registeredAt: UtcInstant
launchIntentDigest: Sha256Digest
}
/**
 * The admitted worktree receipt without its path: HEAD, branch (null when detached), and lock state.
 */
export interface WorktreeSummary {
head: string
branch: (string | null)
detached: boolean
locked: boolean
}
export interface ProjectionReceipt {
resourceRef: PortableResourcePath
projectionDigest: Sha256Digest
documentDigest: Sha256Digest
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
export const WAKEFLOW_WINDOW_HOST_BINDING_REGISTRATION_RESULT_SCHEMA = restoreGeneratedSchema("{\"$schema\":\"https://json-schema.org/draft/2020-12/schema\",\"$id\":\"urn:wakeflow:entrypoints:window-host-binding-registration-result:v1\",\"x-wakeflow-runtime-export\":\"WAKEFLOW_WINDOW_HOST_BINDING_REGISTRATION_RESULT_SCHEMA\",\"title\":\"WakeflowWindowHostBindingRegistrationResultV1\",\"description\":\"One execution-endpoint result: an inspection with the recomputed launch intent and state, or a mutation receipt; no session handles, tmux coordinates or paths (the locator is projected as present, absent or not-applicable, and on the desktop transport an inspection adds the desktop session id the app's tools take); every result carries next.\",\"type\":\"object\",\"oneOf\":[{\"$ref\":\"#/$defs/inspectionResult\"},{\"$ref\":\"#/$defs/mutationResult\"}],\"$defs\":{\"windowId\":{\"type\":\"string\",\"pattern\":\"^window_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"bindingId\":{\"type\":\"string\",\"pattern\":\"^window_binding_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"sha256Digest\":{\"type\":\"string\",\"pattern\":\"^sha256:[0-9a-f]{64}$\"},\"utcInstant\":{\"type\":\"string\",\"minLength\":20,\"maxLength\":30,\"pattern\":\"^[0-9]{4}-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12][0-9]|3[01])T(?:[01][0-9]|2[0-3]):[0-5][0-9]:[0-5][0-9](?:\\\\.[0-9]{1,9})?Z$\"},\"hostId\":{\"enum\":[\"codex\",\"claude-code\"]},\"role\":{\"enum\":[\"controller\",\"design\",\"test\",\"product\"]},\"portableResourcePath\":{\"type\":\"string\",\"minLength\":1,\"maxLength\":1024,\"pattern\":\"^(?!/)(?![A-Za-z][A-Za-z0-9+.-]*:)(?!\\\\.{1,2}(?:/|$))(?!.*\\\\/\\\\.{1,2}(?:/|$))(?!.*\\\\\\\\)(?!.*//)(?!.*\\\\/$)(?!\\\\s)(?!.*\\\\s$)(?!.*\\\\/\\\\s)(?!.*\\\\s\\\\/)(?!.*[\\\\u0000-\\\\u001F\\\\u007F-\\\\u009F]).+$\"},\"domainObject\":{\"type\":\"object\",\"description\":\"A JSON object whose narrower relation contract is enforced by its producing domain owner.\"},\"next\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"frontier\",\"owner\",\"suggestedTool\",\"blockers\"],\"properties\":{\"subject\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"demandId\",\"streamRevision\"],\"description\":\"Identifiers the suggested call needs, so the next step does not begin with another status read. Absent when no Demand route applies.\",\"properties\":{\"demandId\":{\"type\":\"string\",\"pattern\":\"^demand_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"streamRevision\":{\"type\":\"integer\",\"minimum\":1},\"targetTaskId\":{\"type\":\"string\",\"pattern\":\"^target-task_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"deliveryId\":{\"type\":\"string\",\"pattern\":\"^target-delivery_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"}}},\"frontier\":{\"oneOf\":[{\"type\":\"null\"},{\"type\":\"string\",\"minLength\":1,\"maxLength\":128}]},\"owner\":{\"enum\":[\"controller\",\"target\",\"test\",\"user\",\"none\"]},\"suggestedTool\":{\"oneOf\":[{\"type\":\"null\"},{\"type\":\"string\",\"minLength\":1,\"maxLength\":128}]},\"blockers\":{\"type\":\"array\",\"maxItems\":32,\"items\":{\"type\":\"string\",\"minLength\":1,\"maxLength\":128}}},\"description\":\"Next responsibility derived after this call: who acts, which tool, and what blocks.\"},\"bindingSummary\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"bindingId\",\"bindingDigest\",\"registeredAt\",\"launchIntentDigest\"],\"properties\":{\"bindingId\":{\"$ref\":\"#/$defs/bindingId\"},\"bindingDigest\":{\"$ref\":\"#/$defs/sha256Digest\"},\"registeredAt\":{\"$ref\":\"#/$defs/utcInstant\"},\"launchIntentDigest\":{\"$ref\":\"#/$defs/sha256Digest\"}}},\"projectionReceipt\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"resourceRef\",\"projectionDigest\",\"documentDigest\"],\"properties\":{\"resourceRef\":{\"$ref\":\"#/$defs/portableResourcePath\"},\"projectionDigest\":{\"$ref\":\"#/$defs/sha256Digest\"},\"documentDigest\":{\"$ref\":\"#/$defs/sha256Digest\"}}},\"inspectionResult\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"kind\",\"schemaVersion\",\"tool\",\"hostId\",\"windowId\",\"role\",\"launchIntent\",\"launchValues\",\"binding\",\"claim\",\"locator\",\"judgment\",\"next\"],\"properties\":{\"kind\":{\"const\":\"WakeflowWindowBindingInspection\"},\"schemaVersion\":{\"const\":1},\"tool\":{\"const\":\"wakeflow_register_window_binding\"},\"hostId\":{\"$ref\":\"#/$defs/hostId\"},\"windowId\":{\"$ref\":\"#/$defs/windowId\"},\"role\":{\"$ref\":\"#/$defs/role\"},\"launchIntent\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"intentDigest\",\"podId\",\"podName\",\"podPlacement\",\"role\",\"displayTitle\",\"root\",\"worktree\",\"attachedWorktrees\",\"execution\"],\"properties\":{\"intentDigest\":{\"$ref\":\"#/$defs/sha256Digest\"},\"podId\":{\"$ref\":\"#/$defs/podId\"},\"podName\":{\"type\":\"string\",\"pattern\":\"^[a-z][a-z0-9-]{0,31}$\"},\"podPlacement\":{\"enum\":[\"primary\",\"worktree\"]},\"role\":{\"$ref\":\"#/$defs/role\"},\"displayTitle\":{\"type\":\"string\",\"maxLength\":256},\"root\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"kind\",\"rootId\",\"configuredPlacement\"],\"properties\":{\"kind\":{\"enum\":[\"program\",\"repository\",\"support-surface\"]},\"rootId\":{\"type\":\"string\",\"maxLength\":256},\"configuredPlacement\":{\"type\":\"string\",\"maxLength\":1024}}},\"worktree\":{\"oneOf\":[{\"$ref\":\"#/$defs/worktreeIntent\"},{\"type\":\"null\"}]},\"attachedWorktrees\":{\"type\":\"array\",\"maxItems\":64,\"items\":{\"$ref\":\"#/$defs/attachedWorktree\"}},\"execution\":{\"$ref\":\"#/$defs/domainObject\"}}},\"launchValues\":{\"description\":\"The launch values this inspect resolved, by name: the configured value, the session value the rule considered (the last one on the window's records, or the one carried at its last registration), the value used in execution and the steps (a resume or in-place restart passes no permission mode, so that one applies only at a relaunch), and where it came from - configured, session (kept from the session), tightened (the session's was looser than the configuration), not-kept (a value that is not carried, such as plan) or transport (this transport sets another value). Null where the host resolves no launch values.\",\"oneOf\":[{\"type\":\"null\"},{\"type\":\"object\",\"maxProperties\":16,\"propertyNames\":{\"pattern\":\"^[a-z][A-Za-z0-9]{0,31}$\"},\"additionalProperties\":{\"$ref\":\"#/$defs/resolvedLaunchValue\"}}]},\"binding\":{\"oneOf\":[{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"status\"],\"properties\":{\"status\":{\"const\":\"unregistered\"}}},{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"status\",\"bindingId\",\"bindingDigest\",\"registeredAt\",\"launchIntentDigest\"],\"properties\":{\"status\":{\"const\":\"registered\"},\"bindingId\":{\"$ref\":\"#/$defs/bindingId\"},\"bindingDigest\":{\"$ref\":\"#/$defs/sha256Digest\"},\"registeredAt\":{\"$ref\":\"#/$defs/utcInstant\"},\"launchIntentDigest\":{\"$ref\":\"#/$defs/sha256Digest\"}}}]},\"claim\":{\"oneOf\":[{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"status\"],\"properties\":{\"status\":{\"const\":\"absent\"}}},{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"status\",\"claimId\",\"claimDigest\",\"demandId\",\"claimedAt\",\"expiresAt\",\"expired\"],\"properties\":{\"status\":{\"const\":\"held\"},\"claimId\":{\"type\":\"string\",\"minLength\":1,\"maxLength\":128},\"claimDigest\":{\"$ref\":\"#/$defs/sha256Digest\"},\"demandId\":{\"type\":\"string\",\"pattern\":\"^demand_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"claimedAt\":{\"$ref\":\"#/$defs/utcInstant\"},\"expiresAt\":{\"$ref\":\"#/$defs/utcInstant\"},\"expired\":{\"type\":\"boolean\"}}}]},\"locator\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"status\"],\"properties\":{\"status\":{\"enum\":[\"present\",\"absent\",\"not-applicable\"]},\"sessionId\":{\"type\":\"string\",\"minLength\":1,\"maxLength\":128,\"description\":\"The host session the locator names, where the transport locates a window by one (the desktop app's `local_` id): look that session up by it rather than by title.\"}}},\"judgment\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"condition\",\"action\",\"reason\",\"steps\"],\"description\":\"The window's condition and the one action for it, from the same facts and judgment status uses; reason says why when the action is ask-user, otherwise null; steps carry the action out on this transport, in order (empty when there is nothing to run).\",\"properties\":{\"condition\":{\"enum\":[\"unregistered\",\"unobservable\",\"absent-resumable\",\"absent-not-resumable\",\"checkout-missing\",\"cleared\",\"switched\",\"stale\",\"stalled\",\"awaiting-user\",\"nominal\"]},\"action\":{\"enum\":[\"ask-user\",\"recover-session\",\"recover-session-and-continue\",\"launch-and-bind\",\"release-claim-and-launch\",\"withdraw-delivery-and-launch\",\"prepare-delivery\",\"adopt-session\",\"return-to-session\",\"return-to-session-quietly\",\"restart-in-place\",\"wait-for-turn\",\"continue\",\"none\"]},\"reason\":{\"oneOf\":[{\"type\":\"null\"},{\"$ref\":\"#/$defs/askReason\"}]},\"steps\":{\"type\":\"array\",\"maxItems\":16,\"items\":{\"$ref\":\"#/$defs/windowStep\"}}}},\"sinceLanding\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"outsidePrompts\"],\"description\":\"What reached the bound session since the claimed delivery landed. Present only while that delivery has landed, its result is not imported and the session's records were read in full; absent means not counted, not zero.\",\"properties\":{\"outsidePrompts\":{\"type\":\"integer\",\"minimum\":0,\"maximum\":16384,\"description\":\"Prompts there that carried no Wakeflow permit and matched no recorded push. The count cannot say who sent them.\"}}},\"next\":{\"$ref\":\"#/$defs/next\"}}},\"mutationResult\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"kind\",\"schemaVersion\",\"tool\",\"hostId\",\"windowId\",\"operation\",\"disposition\",\"binding\",\"worktree\",\"verification\",\"claim\",\"projection\",\"launchValuesNotConfigured\",\"next\"],\"properties\":{\"kind\":{\"const\":\"WakeflowWindowBindingMutation\"},\"schemaVersion\":{\"const\":1},\"tool\":{\"const\":\"wakeflow_register_window_binding\"},\"hostId\":{\"$ref\":\"#/$defs/hostId\"},\"windowId\":{\"$ref\":\"#/$defs/windowId\"},\"operation\":{\"enum\":[\"register\",\"replace\",\"relocate\",\"decommission\",\"release-claim\"]},\"disposition\":{\"enum\":[\"registered\",\"replayed\",\"replaced\",\"relocated\",\"decommissioned\",\"claim-released\"]},\"binding\":{\"oneOf\":[{\"$ref\":\"#/$defs/bindingSummary\"},{\"type\":\"null\"}]},\"worktree\":{\"oneOf\":[{\"$ref\":\"#/$defs/worktreeSummary\"},{\"type\":\"null\"}]},\"verification\":{\"oneOf\":[{\"enum\":[\"machine-verified\",\"manual-host-gate\"]},{\"type\":\"null\"}]},\"claim\":{\"oneOf\":[{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"claimId\",\"claimDigest\"],\"properties\":{\"claimId\":{\"type\":\"string\",\"minLength\":1,\"maxLength\":128},\"claimDigest\":{\"$ref\":\"#/$defs/sha256Digest\"}}},{\"type\":\"null\"}]},\"projection\":{\"oneOf\":[{\"$ref\":\"#/$defs/projectionReceipt\"},{\"type\":\"null\"}]},\"launchValuesNotConfigured\":{\"description\":\"After a relaunch (a register or replace whose new session started in a new process), the launch values whose source is not configured, by name, with the same members as inspect's launchValues: name the window and each of them to the user, with the way back, before anything is delivered there. Null when every value is the configured one, when the new session continues another in the same process (a cleared session adopted), for the other operations, and where the host resolves no launch values.\",\"oneOf\":[{\"type\":\"null\"},{\"type\":\"object\",\"minProperties\":1,\"maxProperties\":16,\"propertyNames\":{\"pattern\":\"^[a-z][A-Za-z0-9]{0,31}$\"},\"additionalProperties\":{\"$ref\":\"#/$defs/resolvedLaunchValue\"}}]},\"next\":{\"$ref\":\"#/$defs/next\"}}},\"podId\":{\"type\":\"string\",\"pattern\":\"^pod_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"repositoryId\":{\"type\":\"string\",\"pattern\":\"^repository_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"worktreeIntent\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"repositoryId\",\"suggestedName\",\"basePolicy\"],\"description\":\"Worktree intent attached to the product window of a worktree pod: the host creates the checkout from the local HEAD under the suggested name; the actual path and branch come back in the registration receipt.\",\"properties\":{\"repositoryId\":{\"$ref\":\"#/$defs/repositoryId\"},\"suggestedName\":{\"type\":\"string\",\"pattern\":\"^[a-z][a-z0-9-]{0,63}$\"},\"basePolicy\":{\"const\":\"local-head\"}}},\"attachedWorktree\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"repositoryId\",\"productWindowId\"],\"properties\":{\"repositoryId\":{\"$ref\":\"#/$defs/repositoryId\"},\"productWindowId\":{\"$ref\":\"#/$defs/windowId\"}}},\"worktreeSummary\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"head\",\"branch\",\"detached\",\"locked\"],\"description\":\"The admitted worktree receipt without its path: HEAD, branch (null when detached), and lock state.\",\"properties\":{\"head\":{\"type\":\"string\",\"pattern\":\"^(?:[0-9a-f]{40}|[0-9a-f]{64})$\"},\"branch\":{\"oneOf\":[{\"type\":\"string\",\"minLength\":1,\"maxLength\":255},{\"type\":\"null\"}]},\"detached\":{\"type\":\"boolean\"},\"locked\":{\"type\":\"boolean\"}}},\"launchValueText\":{\"oneOf\":[{\"type\":\"null\"},{\"type\":\"string\",\"minLength\":1,\"maxLength\":128,\"pattern\":\"^[^\\\\u0000-\\\\u001f\\\\u007f-\\\\u009f]+$\"}]},\"resolvedLaunchValue\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"configured\",\"observed\",\"used\",\"source\"],\"properties\":{\"configured\":{\"$ref\":\"#/$defs/launchValueText\"},\"observed\":{\"$ref\":\"#/$defs/launchValueText\"},\"used\":{\"$ref\":\"#/$defs/launchValueText\"},\"source\":{\"enum\":[\"configured\",\"session\",\"tightened\",\"not-kept\",\"transport\"]}}},\"askReason\":{\"enum\":[\"observation-unavailable\",\"checkout-branch-exists\",\"session-switched\",\"cleared-holding-work\",\"stale-holding-work\",\"nudges-exhausted\",\"checkout-missing-holding-work\",\"checkout-missing-window-open\",\"dialog\",\"menu\",\"input-not-empty\"]},\"windowStep\":{\"description\":\"One step of the judged action on this transport. helper: run the transport helper with exactly these arguments, piping this inspect result to it when input is inspect-result. registration: this tool's operation with the helper's printed observation or with the liveness given to this inspect. tool: another Wakeflow tool. host-tool: the host app's own tool, what it needs and, where it sets one, the value to set. ask-user: nothing to run; ask the user for this reason.\",\"oneOf\":[{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"kind\",\"command\",\"arguments\",\"input\"],\"properties\":{\"kind\":{\"const\":\"helper\"},\"command\":{\"enum\":[\"launch\",\"resume\",\"rebind\",\"close\",\"mark\",\"nudge\"]},\"arguments\":{\"type\":\"array\",\"maxItems\":8,\"items\":{\"type\":\"string\",\"minLength\":1,\"maxLength\":128}},\"input\":{\"oneOf\":[{\"type\":\"null\"},{\"const\":\"inspect-result\"}]}}},{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"kind\",\"operation\",\"observation\"],\"properties\":{\"kind\":{\"const\":\"registration\"},\"operation\":{\"enum\":[\"register\",\"replace\",\"relocate\",\"release-claim\"]},\"observation\":{\"enum\":[\"helper-output\",\"inspect-liveness\"]}}},{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"kind\",\"tool\"],\"properties\":{\"kind\":{\"const\":\"tool\"},\"tool\":{\"enum\":[\"wakeflow_record_delivery_outcome\",\"wakeflow_prepare_delivery\"]}}},{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"kind\",\"tool\",\"needs\"],\"properties\":{\"kind\":{\"const\":\"host-tool\"},\"tool\":{\"enum\":[\"unarchive_session\",\"send_message\",\"set_session_permission_mode\",\"set_session_effort\",\"set_session_title\"]},\"needs\":{\"type\":\"array\",\"maxItems\":4,\"items\":{\"enum\":[\"session\",\"title\",\"permission-mode\",\"effort\",\"continue-text\"]}},\"value\":{\"description\":\"The value to set, where the step sets one (the permission mode or the reasoning effort this inspect resolved).\",\"type\":\"string\",\"minLength\":1,\"maxLength\":64}}},{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"kind\",\"reason\"],\"properties\":{\"kind\":{\"const\":\"ask-user\"},\"reason\":{\"$ref\":\"#/$defs/askReason\"}}}]}}}") as RuntimeJsonSchema<WakeflowWindowHostBindingRegistrationResultV1>;
