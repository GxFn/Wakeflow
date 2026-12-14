/**
 * 此文件由 Wakeflow JSON Schema 生成，禁止手工修改。
 * Source: src/contracts/schemas/entrypoints/wakeflow-maintenance-public-request.schema.json
 */

import type { Sha256Digest as WakeflowBrandSha256Digest } from "../../../foundation/crypto/sha256.js";
import type { PrefixedUuidV4 as WakeflowBrandPrefixedUuidV4 } from "../../../foundation/identity/uuid-v4.js";
import type { RuntimeJsonSchema } from "../../../foundation/schema/runtime-json-schema.js";

/**
 * One workspace Maintenance effect: preview derives a plan without writing, apply executes it only when planDigest matches, recover finishes an interrupted transaction by operation id.
 */
export type WakeflowMaintenancePublicRequestV1 = (FreshInitializePreviewRequest | FreshInitializeApplyRequest | ReconfigurePreviewRequest | ReconfigureApplyRequest | ReconcilePreviewRequest | ReconcileApplyRequest | DetachPreviewRequest | DetachApplyRequest | RecoverRequest)
/**
 * Absolute path of the existing workspace root.
 */
export type Root = string
/**
 * Selection-local logical key; unique across repositories, surfaces and windows.
 */
export type FreshSelectionKey = string
/**
 * Compatibility alias for the shared trimmed non-empty string constraint used by durable text fields.
 */
export type NonEmptyString = TrimmedNonEmptyString
/**
 * A non-empty string whose first and last characters are not whitespace; this mirrors the strict loader's trim check.
 */
export type TrimmedNonEmptyString = string
/**
 * A Wakeflow-tested persistent reasoning-effort value; host adapters map this shared concept to their own launch parameter.
 */
export type ReasoningEffort = ("medium" | "high" | "xhigh" | "max")
/**
 * Which window transport this workspace's Claude Code host uses: `tmux` panes driven by the tmux helper, or `desktop` sessions in the Claude desktop app's Code tab started through the desktop helper. Omission means tmux; one transport per workspace, and live pane or session identity stays host-local (ADR-0025).
 */
export type ClaudeWindowTransport = ("tmux" | "desktop")
/**
 * planDigest returned by preview; apply re-derives the plan and rejects a different digest.
 */
export type Sha256Digest = WakeflowBrandSha256Digest
/**
 * A passive JSON value. The receiving domain owner applies its narrower contract.
 */
export type JsonValue = (null | boolean | number | string | JsonValue[] | {
[k: string]: JsonValue
})
/**
 * detach-repository removes one repository and its windows; detach-workspace retires the config to wakeflow.detached.json.
 */
export type DetachAction = ("detach-repository" | "detach-workspace")
/**
 * Typed identifier of one prepared Maintenance transaction.
 */
export type MaintenanceOperationId = WakeflowBrandPrefixedUuidV4<"maintenance_operation">

export interface FreshInitializePreviewRequest {
root: Root
mode: "preview"
action: "fresh-initialize"
request: FreshInitializeBody
}
export interface FreshInitializeBody {
selection: FreshSelection
}
/**
 * The fresh-initialize selection, compiled into the typed Config; repositories and windows reference each other by selectionKey, and every selectionKey is unique across the whole selection (repositories, support surfaces and windows share one namespace). A refusal names the path in details.at and the rule in details.selection.
 */
export interface FreshSelection {
program: {
displayName: string
description?: string
}
presentation: {
/**
 * Language of Wakeflow-generated text; en when omitted.
 */
language?: ("en" | "zh-Hans")
}
topology: {
/**
 * @maxItems 256
 */
repositories: FreshRepository[]
/**
 * @maxItems 256
 */
supportSurfaces: FreshSupportSurface[]
/**
 * @maxItems 256
 */
windows: FreshWindow[]
}
storage: {
/**
 * Ledger placement relative to the workspace root, inside it (ledger) or beside it (../<name>-ledger).
 */
ledgerRoot: string
}
/**
 * Reserved; must be an empty object.
 */
governance: {

}
hosts: Hosts
}
export interface FreshRepository {
selectionKey: FreshSelectionKey
/**
 * Repository root relative to the workspace root; it must already be its own Git repository.
 */
path: string
displayName: string
description?: string
/**
 * owner-managed leaves the repository's instruction files alone; managed-block lets Wakeflow keep one bounded block there.
 */
instructionManagement: ("owner-managed" | "managed-block")
}
export interface FreshSupportSurface {
selectionKey: FreshSelectionKey
capability: ("design" | "test")
/**
 * For either owner, use a workspace-relative path with at most one leading `../`.
 */
path: string
displayName: string
description?: string
ownership: ("wakeflow-managed" | "external-owned")
/**
 * Required for external-owned surfaces and forbidden for wakeflow-managed surfaces.
 */
instructionManagement?: ("owner-managed" | "managed-block")
}
export interface FreshWindow {
selectionKey: FreshSelectionKey
role: ("controller" | "design" | "test" | "product")
displayName: string
description?: string
/**
 * Where the window works: the program root, one repository (by its selectionKey) or one support surface (by its selectionKey).
 */
root: ({
kind: "program"
} | {
kind: ("repository" | "support-surface")
selectionKey: FreshSelectionKey
})
}
/**
 * Per-host launch and container preferences (`claude-code`, `codex`); an empty object inherits the profile. Models and reasoning effort by role under `<host>.launch.modelByRole` / `reasoningEffortByRole`, Claude's permission mode under `claude-code.launch.permissionMode`, the tmux session name under `claude-code.tmux.sessionName`. Build the request from this schema alone, never from another workspace's config.
 */
export interface Hosts {
codex?: CodexHost
"claude-code"?: ClaudeHost
}
/**
 * Codex launch preferences; live handles and observations never belong here.
 */
export interface CodexHost {
launch?: CodexLaunch
}
/**
 * Optional Codex model and reasoning-effort pins by protocol role; missing keys inherit the current tested profile.
 */
export interface CodexLaunch {
modelByRole?: ModelByRole
reasoningEffortByRole?: ReasoningEffortByRole
}
/**
 * Optional non-empty host model identifiers keyed only by supported protocol roles or default.
 */
export interface ModelByRole {
controller?: NonEmptyString
design?: NonEmptyString
test?: NonEmptyString
product?: NonEmptyString
default?: NonEmptyString
}
/**
 * Optional tested reasoning-effort preferences keyed only by supported protocol roles or default.
 */
export interface ReasoningEffortByRole {
controller?: ReasoningEffort
design?: ReasoningEffort
test?: ReasoningEffort
product?: ReasoningEffort
default?: ReasoningEffort
}
/**
 * Claude Code launch, window-transport and tmux-container preferences; live locators stay host-local.
 */
export interface ClaudeHost {
launch?: ClaudeLaunch
windowTransport?: ClaudeWindowTransport
tmux?: ClaudeTmux
}
/**
 * Optional Claude model, reasoning-effort, and permission-mode preferences by protocol role; missing values inherit the tested profile.
 */
export interface ClaudeLaunch {
modelByRole?: ModelByRole
reasoningEffortByRole?: ReasoningEffortByRole
/**
 * auto (default) lets Claude Code review each action itself; acceptEdits stops for commands; bypassPermissions requires an explicit durable user choice.
 */
permissionMode?: ("auto" | "acceptEdits" | "bypassPermissions")
}
/**
 * Desired Claude tmux container names only; actual live locator identity is intentionally excluded from durable config.
 */
export interface ClaudeTmux {
/**
 * Desired bounded, control-free tmux session name of the primary pod; omission inherits the Claude host profile. Worktree pods open their own session named <this name>-<pod name>.
 */
sessionName?: TrimmedNonEmptyString
/**
 * Optional safe tmux -L socket name; omission uses the adapter's tested default container.
 */
socketName?: string
}
export interface FreshInitializeApplyRequest {
root: Root
mode: "apply"
action: "fresh-initialize"
request: FreshInitializeBody
planDigest: Sha256Digest
}
export interface ReconfigurePreviewRequest {
root: Root
mode: "preview"
action: "reconfigure"
request: ReconfigureBody
}
export interface ReconfigureBody {
/**
 * Complete desired Config document revalidated by the Configuration owner.
 */
desiredConfig: (null | boolean | number | string | JsonValue[] | {
[k: string]: JsonValue
})
}
export interface ReconfigureApplyRequest {
root: Root
mode: "apply"
action: "reconfigure"
request: ReconfigureBody
planDigest: Sha256Digest
}
export interface ReconcilePreviewRequest {
root: Root
mode: "preview"
action: "reconcile"
request: ReconcileBody
}
export interface ReconcileBody {

}
export interface ReconcileApplyRequest {
root: Root
mode: "apply"
action: "reconcile"
request: ReconcileBody
planDigest: Sha256Digest
}
export interface DetachPreviewRequest {
root: Root
mode: "preview"
action: DetachAction
request: DetachBody
}
export interface DetachBody {
/**
 * Required by detach-repository, rejected by detach-workspace.
 */
repositoryId?: WakeflowBrandPrefixedUuidV4<"repository">
}
export interface DetachApplyRequest {
root: Root
mode: "apply"
action: DetachAction
request: DetachBody
planDigest: Sha256Digest
}
export interface RecoverRequest {
root: Root
mode: "recover"
operationId: MaintenanceOperationId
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
export const WAKEFLOW_MAINTENANCE_PUBLIC_REQUEST_SCHEMA = restoreGeneratedSchema("{\"$schema\":\"https://json-schema.org/draft/2020-12/schema\",\"$id\":\"urn:wakeflow:entrypoints:maintenance-public-request:v1\",\"x-wakeflow-runtime-export\":\"WAKEFLOW_MAINTENANCE_PUBLIC_REQUEST_SCHEMA\",\"title\":\"WakeflowMaintenancePublicRequestV1\",\"description\":\"One workspace Maintenance effect: preview derives a plan without writing, apply executes it only when planDigest matches, recover finishes an interrupted transaction by operation id.\",\"type\":\"object\",\"oneOf\":[{\"$ref\":\"#/$defs/freshInitializePreviewRequest\"},{\"$ref\":\"#/$defs/freshInitializeApplyRequest\"},{\"$ref\":\"#/$defs/reconfigurePreviewRequest\"},{\"$ref\":\"#/$defs/reconfigureApplyRequest\"},{\"$ref\":\"#/$defs/reconcilePreviewRequest\"},{\"$ref\":\"#/$defs/reconcileApplyRequest\"},{\"$ref\":\"#/$defs/detachPreviewRequest\"},{\"$ref\":\"#/$defs/detachApplyRequest\"},{\"$ref\":\"#/$defs/recoverRequest\"}],\"$defs\":{\"jsonValue\":{\"description\":\"A passive JSON value. The receiving domain owner applies its narrower contract.\",\"oneOf\":[{\"type\":\"null\"},{\"type\":\"boolean\"},{\"type\":\"number\"},{\"type\":\"string\"},{\"type\":\"array\",\"items\":{\"$ref\":\"#/$defs/jsonValue\"}},{\"type\":\"object\",\"additionalProperties\":{\"$ref\":\"#/$defs/jsonValue\"}}]},\"root\":{\"type\":\"string\",\"description\":\"Absolute path of the existing workspace root.\"},\"sha256Digest\":{\"type\":\"string\",\"pattern\":\"^sha256:[0-9a-f]{64}$\",\"description\":\"planDigest returned by preview; apply re-derives the plan and rejects a different digest.\"},\"maintenanceOperationId\":{\"type\":\"string\",\"pattern\":\"^maintenance_operation_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\",\"description\":\"Typed identifier of one prepared Maintenance transaction.\"},\"freshInitializeBody\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"selection\"],\"properties\":{\"selection\":{\"$ref\":\"#/$defs/freshSelection\"}}},\"reconfigureBody\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"desiredConfig\"],\"properties\":{\"desiredConfig\":{\"$ref\":\"#/$defs/jsonValue\",\"description\":\"Complete desired Config document revalidated by the Configuration owner.\"}}},\"reconcileBody\":{\"type\":\"object\",\"additionalProperties\":false,\"maxProperties\":0},\"detachAction\":{\"enum\":[\"detach-repository\",\"detach-workspace\"],\"description\":\"detach-repository removes one repository and its windows; detach-workspace retires the config to wakeflow.detached.json.\"},\"detachBody\":{\"type\":\"object\",\"additionalProperties\":false,\"properties\":{\"repositoryId\":{\"type\":\"string\",\"pattern\":\"^repository_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\",\"description\":\"Required by detach-repository, rejected by detach-workspace.\"}}},\"detachPreviewRequest\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"root\",\"mode\",\"action\",\"request\"],\"properties\":{\"root\":{\"$ref\":\"#/$defs/root\"},\"mode\":{\"const\":\"preview\"},\"action\":{\"$ref\":\"#/$defs/detachAction\"},\"request\":{\"$ref\":\"#/$defs/detachBody\"}}},\"detachApplyRequest\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"root\",\"mode\",\"action\",\"request\",\"planDigest\"],\"properties\":{\"root\":{\"$ref\":\"#/$defs/root\"},\"mode\":{\"const\":\"apply\"},\"action\":{\"$ref\":\"#/$defs/detachAction\"},\"request\":{\"$ref\":\"#/$defs/detachBody\"},\"planDigest\":{\"$ref\":\"#/$defs/sha256Digest\"}}},\"freshInitializePreviewRequest\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"root\",\"mode\",\"action\",\"request\"],\"properties\":{\"root\":{\"$ref\":\"#/$defs/root\"},\"mode\":{\"const\":\"preview\"},\"action\":{\"const\":\"fresh-initialize\"},\"request\":{\"$ref\":\"#/$defs/freshInitializeBody\"}}},\"freshInitializeApplyRequest\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"root\",\"mode\",\"action\",\"request\",\"planDigest\"],\"properties\":{\"root\":{\"$ref\":\"#/$defs/root\"},\"mode\":{\"const\":\"apply\"},\"action\":{\"const\":\"fresh-initialize\"},\"request\":{\"$ref\":\"#/$defs/freshInitializeBody\"},\"planDigest\":{\"$ref\":\"#/$defs/sha256Digest\"}}},\"reconfigurePreviewRequest\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"root\",\"mode\",\"action\",\"request\"],\"properties\":{\"root\":{\"$ref\":\"#/$defs/root\"},\"mode\":{\"const\":\"preview\"},\"action\":{\"const\":\"reconfigure\"},\"request\":{\"$ref\":\"#/$defs/reconfigureBody\"}}},\"reconfigureApplyRequest\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"root\",\"mode\",\"action\",\"request\",\"planDigest\"],\"properties\":{\"root\":{\"$ref\":\"#/$defs/root\"},\"mode\":{\"const\":\"apply\"},\"action\":{\"const\":\"reconfigure\"},\"request\":{\"$ref\":\"#/$defs/reconfigureBody\"},\"planDigest\":{\"$ref\":\"#/$defs/sha256Digest\"}}},\"reconcilePreviewRequest\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"root\",\"mode\",\"action\",\"request\"],\"properties\":{\"root\":{\"$ref\":\"#/$defs/root\"},\"mode\":{\"const\":\"preview\"},\"action\":{\"const\":\"reconcile\"},\"request\":{\"$ref\":\"#/$defs/reconcileBody\"}}},\"reconcileApplyRequest\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"root\",\"mode\",\"action\",\"request\",\"planDigest\"],\"properties\":{\"root\":{\"$ref\":\"#/$defs/root\"},\"mode\":{\"const\":\"apply\"},\"action\":{\"const\":\"reconcile\"},\"request\":{\"$ref\":\"#/$defs/reconcileBody\"},\"planDigest\":{\"$ref\":\"#/$defs/sha256Digest\"}}},\"recoverRequest\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"root\",\"mode\",\"operationId\"],\"properties\":{\"root\":{\"$ref\":\"#/$defs/root\"},\"mode\":{\"const\":\"recover\"},\"operationId\":{\"$ref\":\"#/$defs/maintenanceOperationId\"}}},\"freshSelectionKey\":{\"type\":\"string\",\"pattern\":\"^[a-z][a-z0-9-]{0,63}$\",\"description\":\"Selection-local logical key; unique across repositories, surfaces and windows.\"},\"freshRepository\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"selectionKey\",\"path\",\"displayName\",\"instructionManagement\"],\"properties\":{\"selectionKey\":{\"$ref\":\"#/$defs/freshSelectionKey\"},\"path\":{\"type\":\"string\",\"minLength\":1,\"maxLength\":512,\"description\":\"Repository root relative to the workspace root; it must already be its own Git repository.\"},\"displayName\":{\"type\":\"string\",\"minLength\":1,\"maxLength\":512},\"description\":{\"type\":\"string\",\"minLength\":1,\"maxLength\":512},\"instructionManagement\":{\"enum\":[\"owner-managed\",\"managed-block\"],\"description\":\"owner-managed leaves the repository's instruction files alone; managed-block lets Wakeflow keep one bounded block there.\"}}},\"freshSupportSurface\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"selectionKey\",\"capability\",\"path\",\"displayName\",\"ownership\"],\"properties\":{\"selectionKey\":{\"$ref\":\"#/$defs/freshSelectionKey\"},\"capability\":{\"enum\":[\"design\",\"test\"]},\"path\":{\"type\":\"string\",\"minLength\":1,\"maxLength\":512,\"description\":\"For either owner, use a workspace-relative path with at most one leading `../`.\"},\"displayName\":{\"type\":\"string\",\"minLength\":1,\"maxLength\":512},\"description\":{\"type\":\"string\",\"minLength\":1,\"maxLength\":512},\"ownership\":{\"enum\":[\"wakeflow-managed\",\"external-owned\"]},\"instructionManagement\":{\"enum\":[\"owner-managed\",\"managed-block\"],\"description\":\"Required for external-owned surfaces and forbidden for wakeflow-managed surfaces.\"}}},\"freshWindowRoot\":{\"oneOf\":[{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"kind\"],\"properties\":{\"kind\":{\"const\":\"program\"}}},{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"kind\",\"selectionKey\"],\"properties\":{\"kind\":{\"enum\":[\"repository\",\"support-surface\"]},\"selectionKey\":{\"$ref\":\"#/$defs/freshSelectionKey\"}}}]},\"freshWindow\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"selectionKey\",\"role\",\"displayName\",\"root\"],\"properties\":{\"selectionKey\":{\"$ref\":\"#/$defs/freshSelectionKey\"},\"role\":{\"enum\":[\"controller\",\"design\",\"test\",\"product\"]},\"displayName\":{\"type\":\"string\",\"minLength\":1,\"maxLength\":512},\"description\":{\"type\":\"string\",\"minLength\":1,\"maxLength\":512},\"root\":{\"$ref\":\"#/$defs/freshWindowRoot\",\"description\":\"Where the window works: the program root, one repository (by its selectionKey) or one support surface (by its selectionKey).\"}}},\"freshSelection\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"program\",\"presentation\",\"topology\",\"storage\",\"governance\",\"hosts\"],\"description\":\"The fresh-initialize selection, compiled into the typed Config; repositories and windows reference each other by selectionKey, and every selectionKey is unique across the whole selection (repositories, support surfaces and windows share one namespace). A refusal names the path in details.at and the rule in details.selection.\",\"properties\":{\"program\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"displayName\"],\"properties\":{\"displayName\":{\"type\":\"string\",\"minLength\":1,\"maxLength\":512},\"description\":{\"type\":\"string\",\"minLength\":1,\"maxLength\":512}}},\"presentation\":{\"type\":\"object\",\"additionalProperties\":false,\"properties\":{\"language\":{\"enum\":[\"en\",\"zh-Hans\"],\"description\":\"Language of Wakeflow-generated text; en when omitted.\"}}},\"topology\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"repositories\",\"supportSurfaces\",\"windows\"],\"properties\":{\"repositories\":{\"type\":\"array\",\"maxItems\":256,\"items\":{\"$ref\":\"#/$defs/freshRepository\"}},\"supportSurfaces\":{\"type\":\"array\",\"maxItems\":256,\"items\":{\"$ref\":\"#/$defs/freshSupportSurface\"}},\"windows\":{\"type\":\"array\",\"maxItems\":256,\"items\":{\"$ref\":\"#/$defs/freshWindow\"}}}},\"storage\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"ledgerRoot\"],\"properties\":{\"ledgerRoot\":{\"type\":\"string\",\"minLength\":1,\"maxLength\":512,\"description\":\"Ledger placement relative to the workspace root, inside it (ledger) or beside it (../<name>-ledger).\"}}},\"governance\":{\"type\":\"object\",\"additionalProperties\":false,\"properties\":{},\"description\":\"Reserved; must be an empty object.\"},\"hosts\":{\"$ref\":\"#/$defs/hosts\",\"description\":\"Per-host launch and container preferences (`claude-code`, `codex`); an empty object inherits the profile. Models and reasoning effort by role under `<host>.launch.modelByRole` / `reasoningEffortByRole`, Claude's permission mode under `claude-code.launch.permissionMode`, the tmux session name under `claude-code.tmux.sessionName`. Build the request from this schema alone, never from another workspace's config.\"}}},\"hosts\":{\"description\":\"Optional durable launch/container preferences for the two supported hosts. Omission inherits the tested host profile and never means disabled, registered, or live.\",\"type\":\"object\",\"additionalProperties\":false,\"properties\":{\"codex\":{\"$ref\":\"#/$defs/codexHost\"},\"claude-code\":{\"$ref\":\"#/$defs/claudeHost\"}}},\"codexHost\":{\"description\":\"Codex launch preferences; live handles and observations never belong here.\",\"type\":\"object\",\"additionalProperties\":false,\"properties\":{\"launch\":{\"$ref\":\"#/$defs/codexLaunch\"}}},\"claudeHost\":{\"description\":\"Claude Code launch, window-transport and tmux-container preferences; live locators stay host-local.\",\"type\":\"object\",\"additionalProperties\":false,\"properties\":{\"launch\":{\"$ref\":\"#/$defs/claudeLaunch\"},\"windowTransport\":{\"$ref\":\"#/$defs/claudeWindowTransport\"},\"tmux\":{\"$ref\":\"#/$defs/claudeTmux\"}}},\"claudeWindowTransport\":{\"enum\":[\"tmux\",\"desktop\"],\"description\":\"Which window transport this workspace's Claude Code host uses: `tmux` panes driven by the tmux helper, or `desktop` sessions in the Claude desktop app's Code tab started through the desktop helper. Omission means tmux; one transport per workspace, and live pane or session identity stays host-local (ADR-0025).\"},\"codexLaunch\":{\"description\":\"Optional Codex model and reasoning-effort pins by protocol role; missing keys inherit the current tested profile.\",\"type\":\"object\",\"additionalProperties\":false,\"properties\":{\"modelByRole\":{\"$ref\":\"#/$defs/modelByRole\"},\"reasoningEffortByRole\":{\"$ref\":\"#/$defs/reasoningEffortByRole\"}}},\"claudeLaunch\":{\"description\":\"Optional Claude model, reasoning-effort, and permission-mode preferences by protocol role; missing values inherit the tested profile.\",\"type\":\"object\",\"additionalProperties\":false,\"properties\":{\"modelByRole\":{\"$ref\":\"#/$defs/modelByRole\"},\"reasoningEffortByRole\":{\"$ref\":\"#/$defs/reasoningEffortByRole\"},\"permissionMode\":{\"enum\":[\"auto\",\"acceptEdits\",\"bypassPermissions\"],\"description\":\"auto (default) lets Claude Code review each action itself; acceptEdits stops for commands; bypassPermissions requires an explicit durable user choice.\"}}},\"modelByRole\":{\"description\":\"Optional non-empty host model identifiers keyed only by supported protocol roles or default.\",\"type\":\"object\",\"additionalProperties\":false,\"properties\":{\"controller\":{\"$ref\":\"#/$defs/nonEmptyString\"},\"design\":{\"$ref\":\"#/$defs/nonEmptyString\"},\"test\":{\"$ref\":\"#/$defs/nonEmptyString\"},\"product\":{\"$ref\":\"#/$defs/nonEmptyString\"},\"default\":{\"$ref\":\"#/$defs/nonEmptyString\"}}},\"reasoningEffortByRole\":{\"description\":\"Optional tested reasoning-effort preferences keyed only by supported protocol roles or default.\",\"type\":\"object\",\"additionalProperties\":false,\"properties\":{\"controller\":{\"$ref\":\"#/$defs/reasoningEffort\"},\"design\":{\"$ref\":\"#/$defs/reasoningEffort\"},\"test\":{\"$ref\":\"#/$defs/reasoningEffort\"},\"product\":{\"$ref\":\"#/$defs/reasoningEffort\"},\"default\":{\"$ref\":\"#/$defs/reasoningEffort\"}}},\"reasoningEffort\":{\"enum\":[\"medium\",\"high\",\"xhigh\",\"max\"],\"description\":\"A Wakeflow-tested persistent reasoning-effort value; host adapters map this shared concept to their own launch parameter.\"},\"claudeTmux\":{\"description\":\"Desired Claude tmux container names only; actual live locator identity is intentionally excluded from durable config.\",\"type\":\"object\",\"additionalProperties\":false,\"properties\":{\"sessionName\":{\"$ref\":\"#/$defs/claudeTmuxSessionName\",\"description\":\"Desired bounded, control-free tmux session name of the primary pod; omission inherits the Claude host profile. Worktree pods open their own session named <this name>-<pod name>.\"},\"socketName\":{\"$ref\":\"#/$defs/claudeTmuxSocketName\",\"description\":\"Optional safe tmux -L socket name; omission uses the adapter's tested default container.\"}}},\"claudeTmuxSessionName\":{\"type\":\"string\",\"allOf\":[{\"$ref\":\"#/$defs/trimmedNonEmptyString\"}],\"maxLength\":128,\"pattern\":\"^[^\\\\u0000-\\\\u001F\\\\u007F-\\\\u009F]+$\",\"description\":\"Desired Claude tmux session name for the primary pod, bounded to 128 control-free characters before any host effect; every worktree pod opens its own session named <this name>-<pod name>.\"},\"claudeTmuxSocketName\":{\"type\":\"string\",\"pattern\":\"^(?!\\\\.{1,2}$)[A-Za-z0-9._-]{1,128}$\",\"description\":\"Safe tmux -L socket name shared with the Claude locator contract; slash, whitespace, controls, and dot-only aliases are rejected.\"},\"nonEmptyString\":{\"allOf\":[{\"$ref\":\"#/$defs/trimmedNonEmptyString\"}],\"description\":\"Compatibility alias for the shared trimmed non-empty string constraint used by durable text fields.\"},\"trimmedNonEmptyString\":{\"type\":\"string\",\"minLength\":1,\"pattern\":\"^(?!\\\\s)[\\\\s\\\\S]*\\\\S$\",\"description\":\"A non-empty string whose first and last characters are not whitespace; this mirrors the strict loader's trim check.\"}}}") as RuntimeJsonSchema<WakeflowMaintenancePublicRequestV1>;
