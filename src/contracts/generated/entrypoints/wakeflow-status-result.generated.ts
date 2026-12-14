/**
 * 此文件由 Wakeflow JSON Schema 生成，禁止手工修改。
 * Source: src/contracts/schemas/entrypoints/wakeflow-status-result.schema.json
 */

import type { Sha256Digest as WakeflowBrandSha256Digest } from "../../../foundation/crypto/sha256.js";
import type { PrefixedUuidV4 as WakeflowBrandPrefixedUuidV4 } from "../../../foundation/identity/uuid-v4.js";
import type { RuntimeJsonSchema } from "../../../foundation/schema/runtime-json-schema.js";

export type UtcInstant = string
export type ProgramId = WakeflowBrandPrefixedUuidV4<"program">
export type SingleLineText = string
export type Sha256Digest = WakeflowBrandSha256Digest
export type Count = number
export type DomainStatus = ("observed" | "unavailable")
export type NullableCode = (null | Code)
export type Code = string
export type RequirementId = WakeflowBrandPrefixedUuidV4<"requirement">
export type DemandId = WakeflowBrandPrefixedUuidV4<"demand">
export type NullableSingleLineText = (null | SingleLineText)
export type DemandType = ("requirement" | "bug" | "supplement" | "research")
export type PodId = WakeflowBrandPrefixedUuidV4<"pod">
export type Token = string
export type NullableToolName = (null | string)
export type WindowId = WakeflowBrandPrefixedUuidV4<"window">
export type HostId = ("codex" | "claude-code")
export type BindingId = WakeflowBrandPrefixedUuidV4<"window_binding">
export type DeliveryId = WakeflowBrandPrefixedUuidV4<"target-delivery">
export type ClaimId = WakeflowBrandPrefixedUuidV4<"work-claim">
export type TargetTaskId = WakeflowBrandPrefixedUuidV4<"target-task">
export type RepositoryId = WakeflowBrandPrefixedUuidV4<"repository">
/**
 * 仓库指针上观察到的分支名，按 git ref 文法收；不合文法为 null。
 */
export type NullableBranch = (null | string)
export type PortableResourcePath = string
export type DemandEventId = WakeflowBrandPrefixedUuidV4<"demand-event">
export type Frontier = (DemandFrontier | ImplementationFrontier | TestFrontier)
export type TaskPackageId = WakeflowBrandPrefixedUuidV4<"task-package">
export type Blocker = ({
kind: "research-evidence-missing"
owner: "demand-lifecycle"
} | {
kind: "awaiting-decision"
owner: "user"
escalationEventId: DemandEventId
} | {
kind: "external-condition"
owner: ("controller-implementation-review" | "controller-test-review")
targetTaskId: TargetTaskId
targetReviewDecisionId: WakeflowBrandPrefixedUuidV4<"target-review-decision">
decisionDigest: Sha256Digest
waitingOn?: ("user" | "condition")
} | {
kind: "dependency-superseded"
/**
 * 清除它的那一步：规划一个取代被阻塞目标的包（依赖改指取代者或去掉）。
 */
owner: "target-task-planning"
targetTaskId: TargetTaskId
dependsOnTargetTaskId: TargetTaskId
supersededByTargetTaskId: TargetTaskId
} | {
kind: "dependency-pending"
/**
 * 被挡住的那一步：被阻塞目标的投递准备，依赖被接受之前以 dependency-pending 被拒；与 dependency-superseded 的 owner（清除它的那一步）不同。
 */
owner: "target-delivery-preparation"
targetTaskId: TargetTaskId
dependsOnTargetTaskId: TargetTaskId
})

/**
 * wakeflow_status 的结果：一次观察派生的工作区投影——总体状态、配置与看板摘要、活动 Demand、窗口、pod、仓库指针、hook 通道、下一步；带 demandId 时附 Route 或归档回执。不含私有路径与句柄。
 */
export interface WakeflowStatusResultV2 {
kind: "WakeflowStatus"
schemaVersion: 2
tool: "wakeflow_status"
observedAt: UtcInstant
overall: ("maintenance" | "blocked" | "degraded" | "active" | "idle" | "detached")
config: {
programId: ProgramId
displayName: SingleLineText
language: ("en" | "zh-Hans")
configDigest: Sha256Digest
pods: Count
windows: Count
repositories: Count
/**
 * Current configuration protocol identifier; older workspace formats are unsupported.
 */
schemaVersion: 2
}
board: {
status: DomainStatus
issue: NullableCode
counts: {
pending: Count
parked: Count
claimed: Count
withdrawn: Count
archived: Count
}
/**
 * @maxItems 64
 */
pending: {
requirementId: RequirementId
title: SingleLineText
priority: ("P0" | "P1" | "P2" | "P3")
/**
 * Present on a supplement package: the requirement it adds to. It is not claimed with wakeflow_create_demand; it joins the Demand that completed that requirement.
 */
supplements?: WakeflowBrandPrefixedUuidV4<"requirement">
/**
 * With supplements: the completed Demand to continue (wakeflow_continue_demand, continuation kind requirement-supplement, continuation.requirementId this package), or null while that requirement has no completed Demand yet; a withdrawn requirement never gets one: a supplement to it is refused at publication, and one published before the withdrawal stays pending until Design withdraws it.
 */
attachTo?: (null | DemandId)
/**
 * Present on a supplement package whose parent requirement is withdrawn, so it can never be attached: why the parent was withdrawn (superseded with successorId, demand-cancelled with demandId, or withdrawn by Design) and the way out, a Design step (next action supplement-stranded).
 */
parentWithdrawal?: {
kind: ("superseded" | "demand-cancelled" | "withdrawn")
successorId?: RequirementId
demandId?: DemandId
wayOut: SingleLineText
}
}[]
skipped: Count
}
/**
 * @maxItems 256
 */
demands: DemandSummary[]
/**
 * @maxItems 512
 */
windows: WindowSummary[]
/**
 * Present only when the request asked for detail summary: windows then lists only the windows that need handling.
 */
detail?: "summary"
/**
 * With detail summary: how many configured windows were left out of windows because nothing about them needs handling (registered, projection current, claim free, no attention needed, runtime not stale, launch parameters not drifted, permission mode not mismatched).
 */
windowsQuiet?: number
/**
 * @maxItems 512
 */
claims: ClaimSummary[]
/**
 * @maxItems 64
 */
pods: PodSummary[]
/**
 * @maxItems 64
 */
repositories: RepositorySummary[]
/**
 * @maxItems 2
 */
hooks: []|[HookChannel]|[HookChannel, HookChannel]
/**
 * @maxItems 256
 */
unmergedAccepted: AcceptedBranch[]
/**
 * 没有自带 status/issue 的域的观察状态：读不出时空列表不是“没有”，issue 说明是哪一步失败。
 */
domains: {
demands: ObservedDomain
claims: ObservedDomain
pods: ObservedDomain
projection: ObservedDomain
windowRuntime: ObservedDomain
archives: ObservedDomain1
}
/**
 * 因越过本结果的数组上限而被略去的条数；全为 0 时列表是完整的。
 */
truncated: {
demands: Count
windows: Count
claims: Count
pods: Count
repositories: Count
worktrees: Count
unmergedAccepted: Count
/**
 * 终态 Demand 的候选按终态时间新的在前，超过归档清单上限（1024，primary pod 的归档也计入）或 worktree pod 评审快照上限（64）而没读的条数（§13.130）。
 */
archives: number
}
projection: {
status: ("current" | "stale" | "missing" | "unsafe" | "unavailable")
/**
 * @maxItems 1024
 */
targets: {
resourcePath: PortableResourcePath
status: ("current" | "missing" | "stale" | "unsafe")
reason: NullableCode
}[]
/**
 * Present when a page is unsafe for a reason other than mode-drift (a mode reconcile converges): what the user does about the unsafe pages (next action projection-page-unsafe). No page is refreshed until then, and maintenance does not repair them.
 */
wayOut?: string
}
policy: {
deliveryLandingSilenceMilliseconds: Count
deliveryRearmLimit: Count
workClaimGenerationLimit: Count
workClaimRecoveryWindowMilliseconds: Count
targetResultCallbackSilenceMilliseconds: Count
targetResultCallbackGenerationLimit: Count
demandReworkEscalationThreshold: Count
hostHookRetentionMilliseconds: Count
}
route: (null | Route)
archive: (null | ArchiveReceipt)
next: NextProjection
/**
 * @maxItems 64
 */
nextActions: {
owner: ("controller" | "target" | "test" | "user" | "none")
tool: NullableToolName
reason: Code
subject: NullableCode
}[]
/**
 * Serving process artifact: its startup manifest digest and version, and whether it is still current. same: the manifest at its own path is unchanged; changed: overwritten in place; superseded: some session started under a higher artifact version (the next action's subject names it); unknown: no manifest. Does not identify any window runtime.
 */
runtime: {
artifactManifestDigest: (null | Sha256Digest)
artifactVersion: (null | string)
artifactOnDisk: ("same" | "changed" | "superseded" | "unknown")
}
/**
 * Files Wakeflow published per host (on Claude Code the window-transport helper, tmux.mjs or desktop.mjs, and the status line under tmux only) and whether their bytes are the artifact's; a non-current helper blocks wakeflow_prepare_delivery with host-asset-<status> until reconcile republishes it.
 *
 * @maxItems 8
 */
hostAssets: []|[{
hostId: HostId
status: ("current" | "missing" | "drift" | "mode" | "not-applicable" | "unavailable")
settings: ("current" | "custom" | "missing" | "drift" | "mode" | "unreadable" | "not-applicable")
companion: (null | SingleLineText)
}]|[{
hostId: HostId
status: ("current" | "missing" | "drift" | "mode" | "not-applicable" | "unavailable")
settings: ("current" | "custom" | "missing" | "drift" | "mode" | "unreadable" | "not-applicable")
companion: (null | SingleLineText)
}, {
hostId: HostId
status: ("current" | "missing" | "drift" | "mode" | "not-applicable" | "unavailable")
settings: ("current" | "custom" | "missing" | "drift" | "mode" | "unreadable" | "not-applicable")
companion: (null | SingleLineText)
}]|[{
hostId: HostId
status: ("current" | "missing" | "drift" | "mode" | "not-applicable" | "unavailable")
settings: ("current" | "custom" | "missing" | "drift" | "mode" | "unreadable" | "not-applicable")
companion: (null | SingleLineText)
}, {
hostId: HostId
status: ("current" | "missing" | "drift" | "mode" | "not-applicable" | "unavailable")
settings: ("current" | "custom" | "missing" | "drift" | "mode" | "unreadable" | "not-applicable")
companion: (null | SingleLineText)
}, {
hostId: HostId
status: ("current" | "missing" | "drift" | "mode" | "not-applicable" | "unavailable")
settings: ("current" | "custom" | "missing" | "drift" | "mode" | "unreadable" | "not-applicable")
companion: (null | SingleLineText)
}]|[{
hostId: HostId
status: ("current" | "missing" | "drift" | "mode" | "not-applicable" | "unavailable")
settings: ("current" | "custom" | "missing" | "drift" | "mode" | "unreadable" | "not-applicable")
companion: (null | SingleLineText)
}, {
hostId: HostId
status: ("current" | "missing" | "drift" | "mode" | "not-applicable" | "unavailable")
settings: ("current" | "custom" | "missing" | "drift" | "mode" | "unreadable" | "not-applicable")
companion: (null | SingleLineText)
}, {
hostId: HostId
status: ("current" | "missing" | "drift" | "mode" | "not-applicable" | "unavailable")
settings: ("current" | "custom" | "missing" | "drift" | "mode" | "unreadable" | "not-applicable")
companion: (null | SingleLineText)
}, {
hostId: HostId
status: ("current" | "missing" | "drift" | "mode" | "not-applicable" | "unavailable")
settings: ("current" | "custom" | "missing" | "drift" | "mode" | "unreadable" | "not-applicable")
companion: (null | SingleLineText)
}]|[{
hostId: HostId
status: ("current" | "missing" | "drift" | "mode" | "not-applicable" | "unavailable")
settings: ("current" | "custom" | "missing" | "drift" | "mode" | "unreadable" | "not-applicable")
companion: (null | SingleLineText)
}, {
hostId: HostId
status: ("current" | "missing" | "drift" | "mode" | "not-applicable" | "unavailable")
settings: ("current" | "custom" | "missing" | "drift" | "mode" | "unreadable" | "not-applicable")
companion: (null | SingleLineText)
}, {
hostId: HostId
status: ("current" | "missing" | "drift" | "mode" | "not-applicable" | "unavailable")
settings: ("current" | "custom" | "missing" | "drift" | "mode" | "unreadable" | "not-applicable")
companion: (null | SingleLineText)
}, {
hostId: HostId
status: ("current" | "missing" | "drift" | "mode" | "not-applicable" | "unavailable")
settings: ("current" | "custom" | "missing" | "drift" | "mode" | "unreadable" | "not-applicable")
companion: (null | SingleLineText)
}, {
hostId: HostId
status: ("current" | "missing" | "drift" | "mode" | "not-applicable" | "unavailable")
settings: ("current" | "custom" | "missing" | "drift" | "mode" | "unreadable" | "not-applicable")
companion: (null | SingleLineText)
}]|[{
hostId: HostId
status: ("current" | "missing" | "drift" | "mode" | "not-applicable" | "unavailable")
settings: ("current" | "custom" | "missing" | "drift" | "mode" | "unreadable" | "not-applicable")
companion: (null | SingleLineText)
}, {
hostId: HostId
status: ("current" | "missing" | "drift" | "mode" | "not-applicable" | "unavailable")
settings: ("current" | "custom" | "missing" | "drift" | "mode" | "unreadable" | "not-applicable")
companion: (null | SingleLineText)
}, {
hostId: HostId
status: ("current" | "missing" | "drift" | "mode" | "not-applicable" | "unavailable")
settings: ("current" | "custom" | "missing" | "drift" | "mode" | "unreadable" | "not-applicable")
companion: (null | SingleLineText)
}, {
hostId: HostId
status: ("current" | "missing" | "drift" | "mode" | "not-applicable" | "unavailable")
settings: ("current" | "custom" | "missing" | "drift" | "mode" | "unreadable" | "not-applicable")
companion: (null | SingleLineText)
}, {
hostId: HostId
status: ("current" | "missing" | "drift" | "mode" | "not-applicable" | "unavailable")
settings: ("current" | "custom" | "missing" | "drift" | "mode" | "unreadable" | "not-applicable")
companion: (null | SingleLineText)
}, {
hostId: HostId
status: ("current" | "missing" | "drift" | "mode" | "not-applicable" | "unavailable")
settings: ("current" | "custom" | "missing" | "drift" | "mode" | "unreadable" | "not-applicable")
companion: (null | SingleLineText)
}]|[{
hostId: HostId
status: ("current" | "missing" | "drift" | "mode" | "not-applicable" | "unavailable")
settings: ("current" | "custom" | "missing" | "drift" | "mode" | "unreadable" | "not-applicable")
companion: (null | SingleLineText)
}, {
hostId: HostId
status: ("current" | "missing" | "drift" | "mode" | "not-applicable" | "unavailable")
settings: ("current" | "custom" | "missing" | "drift" | "mode" | "unreadable" | "not-applicable")
companion: (null | SingleLineText)
}, {
hostId: HostId
status: ("current" | "missing" | "drift" | "mode" | "not-applicable" | "unavailable")
settings: ("current" | "custom" | "missing" | "drift" | "mode" | "unreadable" | "not-applicable")
companion: (null | SingleLineText)
}, {
hostId: HostId
status: ("current" | "missing" | "drift" | "mode" | "not-applicable" | "unavailable")
settings: ("current" | "custom" | "missing" | "drift" | "mode" | "unreadable" | "not-applicable")
companion: (null | SingleLineText)
}, {
hostId: HostId
status: ("current" | "missing" | "drift" | "mode" | "not-applicable" | "unavailable")
settings: ("current" | "custom" | "missing" | "drift" | "mode" | "unreadable" | "not-applicable")
companion: (null | SingleLineText)
}, {
hostId: HostId
status: ("current" | "missing" | "drift" | "mode" | "not-applicable" | "unavailable")
settings: ("current" | "custom" | "missing" | "drift" | "mode" | "unreadable" | "not-applicable")
companion: (null | SingleLineText)
}, {
hostId: HostId
status: ("current" | "missing" | "drift" | "mode" | "not-applicable" | "unavailable")
settings: ("current" | "custom" | "missing" | "drift" | "mode" | "unreadable" | "not-applicable")
companion: (null | SingleLineText)
}]|[{
hostId: HostId
status: ("current" | "missing" | "drift" | "mode" | "not-applicable" | "unavailable")
settings: ("current" | "custom" | "missing" | "drift" | "mode" | "unreadable" | "not-applicable")
companion: (null | SingleLineText)
}, {
hostId: HostId
status: ("current" | "missing" | "drift" | "mode" | "not-applicable" | "unavailable")
settings: ("current" | "custom" | "missing" | "drift" | "mode" | "unreadable" | "not-applicable")
companion: (null | SingleLineText)
}, {
hostId: HostId
status: ("current" | "missing" | "drift" | "mode" | "not-applicable" | "unavailable")
settings: ("current" | "custom" | "missing" | "drift" | "mode" | "unreadable" | "not-applicable")
companion: (null | SingleLineText)
}, {
hostId: HostId
status: ("current" | "missing" | "drift" | "mode" | "not-applicable" | "unavailable")
settings: ("current" | "custom" | "missing" | "drift" | "mode" | "unreadable" | "not-applicable")
companion: (null | SingleLineText)
}, {
hostId: HostId
status: ("current" | "missing" | "drift" | "mode" | "not-applicable" | "unavailable")
settings: ("current" | "custom" | "missing" | "drift" | "mode" | "unreadable" | "not-applicable")
companion: (null | SingleLineText)
}, {
hostId: HostId
status: ("current" | "missing" | "drift" | "mode" | "not-applicable" | "unavailable")
settings: ("current" | "custom" | "missing" | "drift" | "mode" | "unreadable" | "not-applicable")
companion: (null | SingleLineText)
}, {
hostId: HostId
status: ("current" | "missing" | "drift" | "mode" | "not-applicable" | "unavailable")
settings: ("current" | "custom" | "missing" | "drift" | "mode" | "unreadable" | "not-applicable")
companion: (null | SingleLineText)
}, {
hostId: HostId
status: ("current" | "missing" | "drift" | "mode" | "not-applicable" | "unavailable")
settings: ("current" | "custom" | "missing" | "drift" | "mode" | "unreadable" | "not-applicable")
companion: (null | SingleLineText)
}]
/**
 * Residue of the old JavaScript plugin in the workspace, repository and support roots (F4, ADR-0020): legacy instruction blocks, broad settings rules, old markers. Reported read-only with file and line; unreadable counts files that could not be checked.
 */
legacyResidue: {
status: DomainStatus
issue: NullableCode
/**
 * @maxItems 64
 */
items: {
root: string
kind: ("scope-block" | "broad-permission" | "additional-directories" | "root-marker" | "ledger-directory")
path: SingleLineText
line: (null | number)
detail: (null | SingleLineText)
}[]
itemsOmitted: number
unreadable: number
}
/**
 * 维护协议状态：idle 无事；busy 另一次维护进行中；recovery-required 要用 recover 收尾被打断的 apply；conflict 锁不安全；absent 与 bootstrap-prefix 是协议根未建、由对账重建；读不出为 unavailable。非 idle 时 overall 为 maintenance。
 */
maintenance: {
status: DomainStatus
protocol: ("idle" | "busy" | "recovery-required" | "conflict" | "absent" | "bootstrap-prefix" | "unknown")
/**
 * transactions 目录条目，按名排序、至多 64 条：kind 为 intent、journal 或 unknown；recoverable 为 true 时可用 operationId 调 recover；busy 时一律 false；名字不合约定的只能人工处理。
 *
 * @maxItems 64
 */
residues: {
name: SingleLineText
kind: ("intent" | "unknown")
operationId: (null | WakeflowBrandPrefixedUuidV4<"maintenance_operation">)
recoverable: boolean
}[]
residuesOmitted: Count
}
}
export interface DemandSummary {
demandId: DemandId
status: DomainStatus
issue: NullableCode
title: NullableSingleLineText
demandType: (null | DemandType)
podId: (null | PodId)
lifecycle: (null | ("active" | "cancelled" | "completed"))
disposition: (null | ("work-available" | "blocked" | "terminal" | "awaiting-decision"))
frontier: (null | Token)
owner: (null | ("controller" | "target" | "test" | "user" | "none"))
suggestedTool: NullableToolName
blockerCount: Count
streamRevision: (null | Count)
}
export interface WindowSummary {
windowId: WindowId
podId: PodId
role: ("controller" | "design" | "test" | "product")
identity: ("registered" | "unregistered" | "unobserved")
/**
 * 该窗口的运行投影与当前 Config 加 Binding 重算的比对，取各宿主里最差的一份；缺失或过期由 reconcile 重建，unsafe 只报告。
 */
projection: ("current" | "stale" | "missing" | "unsafe" | "unavailable")
hostId: (null | HostId)
bindingId: (null | BindingId)
claim: {
status: ("free" | "held")
demandId: (null | DemandId)
deliveryId: (null | DeliveryId)
generation: (null | Count)
}
lastObservation: (null | {
event: ("session-start" | "user-prompt-submit" | "stop" | "session-end" | "turn-complete" | "notification")
recordedAt: UtcInstant
/**
 * Manifest read by the hook observer; not the bound MCP process identity.
 */
observerManifestDigest: (null | Sha256Digest)
})
/**
 * needed when the bound session's latest hook record is a host Notification (permission prompt, login or usage limit); none once superseded; null without a binding or record.
 */
attention: (null | {
status: ("needed" | "none")
notificationType: (null | string)
recordedAt: (null | UtcInstant)
})
/**
 * Runtime identity of the bound window: unverified by default (hook records cannot prove the loaded MCP); stale when its latest session-start names an artifact version below the serving process, or the same version with a different manifest digest on the serving process's own host. A peer host's digest is never compared.
 */
runtime: {
status: ("unregistered" | "unverified" | "stale")
reason: (null | ("host-runtime-association-unavailable" | "binding-unavailable" | "session-started-under-older-artifact"))
}
/**
 * Whether the window still runs with the launch parameters recorded at its handshake; null without a binding. Information only. A binding written since 1.3.0 is compared by the window's own launch facts (comparison window): changes lists each named value that differs, and drifted with no change listed means a window fact outside those values moved (root, pod, title or host profile). An older binding is compared by the whole launch intent digest (comparison config), which any edit of the hosts block changes. Only a replacing handshake renews the record.
 */
launchIntent: (null | {
status: ("current" | "drifted")
registeredDigest: Sha256Digest
currentDigest: Sha256Digest
/**
 * The host CLI version the launch helper reported at the handshake; null when none was recorded.
 */
hostVersion: (null | string)
comparison: ("window" | "config")
/**
 * @maxItems 32
 */
changes: {
field: string
registered: (null | string)
current: (null | string)
}[]
})
/**
 * What the host reported about the bound session in its hook records, beside what this window is configured to launch with; null without a binding. model.configured may be an alias. permissionMode.observed is the mode on the session's latest hook record that carried one. Both pairs are shown side by side and not compared: after launch the model and the mode are the user's to change in that session.
 */
session: (null | {
model: {
configured: (null | string)
/**
 * The model the bound session last reported, at session start or at the end of a completed turn; null when it reported none. A report, not proof of what the session runs now.
 */
observed: (null | string)
}
permissionMode: {
configured: (null | string)
observed: (null | string)
}
})
}
export interface ClaimSummary {
windowId: WindowId
claimId: ClaimId
demandId: DemandId
targetTaskId: TargetTaskId
deliveryId: DeliveryId
generation: number
claimedAt: UtcInstant
orphan: boolean
}
export interface PodSummary {
podId: PodId
name: SingleLineText
placement: ("primary" | "worktree")
lifecycle: ("open" | "closing")
state: ("creating" | "ready" | "closing" | "closed" | "unobserved")
activeDemandId: (null | DemandId)
windows: {
total: Count
bound: Count
}
/**
 * @maxItems 64
 */
worktrees: {
repositoryId: RepositoryId
receipt: ("absent" | "present" | "checkout-missing" | "checkout-unknown")
disposal: (null | DisposalGuidance)
}[]
}
export interface DisposalGuidance {
suggested: SingleLineText
alternative: SingleLineText
}
export interface RepositorySummary {
repositoryId: RepositoryId
status: DomainStatus
issue: NullableCode
head: (null | string)
branch: NullableBranch
detached: boolean
branches: Count
/**
 * @maxItems 64
 */
worktrees: {
name: SingleLineText
branch: NullableBranch
prunable: boolean
}[]
}
export interface HookChannel {
hostId: HostId
status: DomainStatus
issue: NullableCode
directory: ("absent" | "private" | "mode")
records: Count
skipped: Count
}
export interface AcceptedBranch {
demandId: DemandId
targetTaskId: TargetTaskId
repositoryId: RepositoryId
branch: string
commit: string
acceptedAt: UtcInstant
repositoryObserved: boolean
/**
 * active：来自活动 Demand；archived：来自仍在配置里的 worktree pod 的终态 Demand，分支列到 pod 关闭记下处置为止；primary pod 的归档不列。
 */
source: ("active" | "archived")
}
export interface ObservedDomain {
status: DomainStatus
issue: NullableCode
}
/**
 * 为 unmergedAccepted 读 worktree pod 归档；没有 worktree pod 时只查待并入补充包的目标清单；看板读不出时 unavailable。
 */
export interface ObservedDomain1 {
status: DomainStatus
issue: NullableCode
}
export interface Route {
kind: "WakeflowDemandControllerRoute"
schemaVersion: 1
programId: ProgramId
demandId: DemandId
demandType: DemandType
lifecycle: ("active" | "cancelled" | "completed")
authorityDigest: Sha256Digest
observedEventStream: ObservedEventStream
reviewSnapshotDigest: Sha256Digest
postAcceptanceRouteDigest?: Sha256Digest
disposition: ("work-available" | "blocked" | "terminal" | "awaiting-decision")
/**
 * @maxItems 10000
 */
frontiers: Frontier[]
/**
 * @maxItems 10000
 */
blockers: Blocker[]
routeDigest: Sha256Digest
}
export interface ObservedEventStream {
streamRevision: number
stateDigest: Sha256Digest
lastEventId: DemandEventId
lastEventDigest: Sha256Digest
}
export interface DemandFrontier {
scope: "demand"
kind: ("implementation-task-planning" | "research-completion-required" | "demand-completion-preflight" | "test-task-planning" | "decision-required")
owner: ("target-task-planning" | "demand-lifecycle" | "demand-completion" | "test-task-planning" | "user")
/**
 * @minItems 1
 * @maxItems 20
 */
uncovered?: [string]|[string, string]|[string, string, string]|[string, string, string, string]|[string, string, string, string, string]|[string, string, string, string, string, string]|[string, string, string, string, string, string, string]|[string, string, string, string, string, string, string, string]|[string, string, string, string, string, string, string, string, string]|[string, string, string, string, string, string, string, string, string, string]|[string, string, string, string, string, string, string, string, string, string, string]|[string, string, string, string, string, string, string, string, string, string, string, string]|[string, string, string, string, string, string, string, string, string, string, string, string, string]|[string, string, string, string, string, string, string, string, string, string, string, string, string, string]|[string, string, string, string, string, string, string, string, string, string, string, string, string, string, string]|[string, string, string, string, string, string, string, string, string, string, string, string, string, string, string, string]|[string, string, string, string, string, string, string, string, string, string, string, string, string, string, string, string, string]|[string, string, string, string, string, string, string, string, string, string, string, string, string, string, string, string, string, string]|[string, string, string, string, string, string, string, string, string, string, string, string, string, string, string, string, string, string, string]|[string, string, string, string, string, string, string, string, string, string, string, string, string, string, string, string, string, string, string, string]
}
export interface ImplementationFrontier {
scope: "target"
kind: ("implementation-delivery-planning" | "implementation-host-effect-execution" | "implementation-target-result-import" | "implementation-host-effect-rearm" | "implementation-result-review" | "implementation-review-blocked")
owner: ("target-delivery-preparation" | "agent-host" | "target-result-import" | "target-host-effect-rearm" | "controller-implementation-review")
target: ImplementationTarget
/**
 * 只在 rearm 前沿上出现：要重签的那份投递，即 wakeflow_rearm_delivery 的 deliveryId。
 */
deliveryId?: WakeflowBrandPrefixedUuidV4<"target-delivery">
}
export interface ImplementationTarget {
workType: "implementation"
targetTaskId: TargetTaskId
taskPackageId: TaskPackageId
taskPackageDigest: Sha256Digest
repositoryId: RepositoryId
windowId: WindowId
phase: ("planned" | "delivery-prepared" | "host-effect-accepted" | "host-effect-indeterminate" | "host-effect-rejected" | "result-reported" | "product-defect-rework-requested" | "rework-requested" | "escalated" | "review-blocked" | "superseded")
}
export interface TestFrontier {
scope: "target"
kind: ("test-delivery-planning" | "test-host-effect-execution" | "test-target-result-import" | "test-result-review" | "test-delivery-rerun-planning" | "test-review-blocked" | "test-host-effect-rearm")
owner: ("test-delivery-preparation" | "agent-host" | "target-result-import" | "controller-test-review" | "target-host-effect-rearm")
target: TestTarget
/**
 * 只在 rearm 前沿上出现：要重签的那份投递，即 wakeflow_rearm_delivery 的 deliveryId。
 */
deliveryId?: WakeflowBrandPrefixedUuidV4<"target-delivery">
}
export interface TestTarget {
workType: "test"
targetTaskId: TargetTaskId
taskPackageId: TaskPackageId
taskPackageDigest: Sha256Digest
windowId: WindowId
phase: ("planned" | "test-delivery-prepared" | "test-host-effect-accepted" | "test-host-effect-indeterminate" | "test-host-effect-rejected" | "test-result-reported" | "test-another-attempt-requested" | "test-product-defect" | "test-review-blocked" | "test-escalated" | "test-harness-defect")
}
export interface ArchiveReceipt {
demandId: DemandId
outcome: ("completed" | "cancelled")
archiveRef: PortableResourcePath
archivedAt: UtcInstant
terminalEvent: {
eventId: DemandEventId
streamRevision: number
}
manifestDigest: Sha256Digest
title: string
goal: string
testingMode: (string | null)
evidenceCount: number
verify: ({
gateCount: number
failedCount: number
} | null)
/**
 * @maxItems 1024
 */
acceptedTargets: {
targetTaskId: string
repositoryId: (string | null)
branch: (string | null)
commit: (string | null)
summary: (string | null)
}[]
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
frontier: (null | Token)
owner: ("controller" | "target" | "test" | "user" | "none")
suggestedTool: NullableToolName
/**
 * @maxItems 64
 */
blockers: Code[]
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
export const WAKEFLOW_STATUS_RESULT_SCHEMA = restoreGeneratedSchema("{\"$schema\":\"https://json-schema.org/draft/2020-12/schema\",\"$id\":\"urn:wakeflow:entrypoints:status-result:v1\",\"x-wakeflow-runtime-export\":\"WAKEFLOW_STATUS_RESULT_SCHEMA\",\"title\":\"WakeflowStatusResultV2\",\"description\":\"wakeflow_status 的结果：一次观察派生的工作区投影——总体状态、配置与看板摘要、活动 Demand、窗口、pod、仓库指针、hook 通道、下一步；带 demandId 时附 Route 或归档回执。不含私有路径与句柄。\",\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"kind\",\"schemaVersion\",\"tool\",\"observedAt\",\"overall\",\"config\",\"board\",\"demands\",\"windows\",\"claims\",\"pods\",\"repositories\",\"hooks\",\"unmergedAccepted\",\"domains\",\"truncated\",\"projection\",\"policy\",\"route\",\"archive\",\"next\",\"nextActions\",\"runtime\",\"maintenance\",\"hostAssets\",\"legacyResidue\"],\"properties\":{\"kind\":{\"const\":\"WakeflowStatus\"},\"schemaVersion\":{\"const\":2},\"tool\":{\"const\":\"wakeflow_status\"},\"observedAt\":{\"$ref\":\"#/$defs/utcInstant\"},\"overall\":{\"enum\":[\"maintenance\",\"blocked\",\"degraded\",\"active\",\"idle\",\"detached\"]},\"config\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"programId\",\"displayName\",\"language\",\"configDigest\",\"pods\",\"windows\",\"repositories\",\"schemaVersion\"],\"properties\":{\"programId\":{\"$ref\":\"#/$defs/programId\"},\"displayName\":{\"$ref\":\"#/$defs/singleLineText\"},\"language\":{\"enum\":[\"en\",\"zh-Hans\"]},\"configDigest\":{\"$ref\":\"#/$defs/sha256Digest\"},\"pods\":{\"$ref\":\"#/$defs/count\"},\"windows\":{\"$ref\":\"#/$defs/count\"},\"repositories\":{\"$ref\":\"#/$defs/count\"},\"schemaVersion\":{\"const\":2,\"description\":\"Current configuration protocol identifier; older workspace formats are unsupported.\"}}},\"board\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"status\",\"issue\",\"counts\",\"pending\",\"skipped\"],\"properties\":{\"status\":{\"$ref\":\"#/$defs/domainStatus\"},\"issue\":{\"$ref\":\"#/$defs/nullableCode\"},\"counts\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"pending\",\"parked\",\"claimed\",\"withdrawn\",\"archived\"],\"properties\":{\"pending\":{\"$ref\":\"#/$defs/count\"},\"parked\":{\"$ref\":\"#/$defs/count\"},\"claimed\":{\"$ref\":\"#/$defs/count\"},\"withdrawn\":{\"$ref\":\"#/$defs/count\"},\"archived\":{\"$ref\":\"#/$defs/count\"}}},\"pending\":{\"type\":\"array\",\"maxItems\":64,\"items\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"requirementId\",\"title\",\"priority\"],\"properties\":{\"requirementId\":{\"$ref\":\"#/$defs/requirementId\"},\"title\":{\"$ref\":\"#/$defs/singleLineText\"},\"priority\":{\"enum\":[\"P0\",\"P1\",\"P2\",\"P3\"]},\"supplements\":{\"description\":\"Present on a supplement package: the requirement it adds to. It is not claimed with wakeflow_create_demand; it joins the Demand that completed that requirement.\",\"$ref\":\"#/$defs/requirementId\"},\"attachTo\":{\"description\":\"With supplements: the completed Demand to continue (wakeflow_continue_demand, continuation kind requirement-supplement, continuation.requirementId this package), or null while that requirement has no completed Demand yet; a withdrawn requirement never gets one: a supplement to it is refused at publication, and one published before the withdrawal stays pending until Design withdraws it.\",\"oneOf\":[{\"type\":\"null\"},{\"$ref\":\"#/$defs/demandId\"}]},\"parentWithdrawal\":{\"description\":\"Present on a supplement package whose parent requirement is withdrawn, so it can never be attached: why the parent was withdrawn (superseded with successorId, demand-cancelled with demandId, or withdrawn by Design) and the way out, a Design step (next action supplement-stranded).\",\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"kind\",\"wayOut\"],\"properties\":{\"kind\":{\"enum\":[\"superseded\",\"demand-cancelled\",\"withdrawn\"]},\"successorId\":{\"$ref\":\"#/$defs/requirementId\"},\"demandId\":{\"$ref\":\"#/$defs/demandId\"},\"wayOut\":{\"$ref\":\"#/$defs/singleLineText\"}}}}}},\"skipped\":{\"$ref\":\"#/$defs/count\"}}},\"demands\":{\"type\":\"array\",\"maxItems\":256,\"items\":{\"$ref\":\"#/$defs/demandSummary\"}},\"windows\":{\"type\":\"array\",\"maxItems\":512,\"items\":{\"$ref\":\"#/$defs/windowSummary\"}},\"detail\":{\"const\":\"summary\",\"description\":\"Present only when the request asked for detail summary: windows then lists only the windows that need handling.\"},\"windowsQuiet\":{\"$ref\":\"#/$defs/count\",\"description\":\"With detail summary: how many configured windows were left out of windows because nothing about them needs handling (registered, projection current, claim free, no attention needed, runtime not stale, launch parameters not drifted, permission mode not mismatched).\"},\"claims\":{\"type\":\"array\",\"maxItems\":512,\"items\":{\"$ref\":\"#/$defs/claimSummary\"}},\"pods\":{\"type\":\"array\",\"maxItems\":64,\"items\":{\"$ref\":\"#/$defs/podSummary\"}},\"repositories\":{\"type\":\"array\",\"maxItems\":64,\"items\":{\"$ref\":\"#/$defs/repositorySummary\"}},\"hooks\":{\"type\":\"array\",\"maxItems\":2,\"items\":{\"$ref\":\"#/$defs/hookChannel\"}},\"unmergedAccepted\":{\"type\":\"array\",\"maxItems\":256,\"items\":{\"$ref\":\"#/$defs/acceptedBranch\"}},\"domains\":{\"description\":\"没有自带 status/issue 的域的观察状态：读不出时空列表不是“没有”，issue 说明是哪一步失败。\",\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"demands\",\"claims\",\"pods\",\"projection\",\"windowRuntime\",\"archives\"],\"properties\":{\"demands\":{\"$ref\":\"#/$defs/observedDomain\"},\"claims\":{\"$ref\":\"#/$defs/observedDomain\"},\"pods\":{\"$ref\":\"#/$defs/observedDomain\"},\"projection\":{\"$ref\":\"#/$defs/observedDomain\"},\"windowRuntime\":{\"$ref\":\"#/$defs/observedDomain\"},\"archives\":{\"description\":\"为 unmergedAccepted 读 worktree pod 归档；没有 worktree pod 时只查待并入补充包的目标清单；看板读不出时 unavailable。\",\"$ref\":\"#/$defs/observedDomain\"}}},\"truncated\":{\"description\":\"因越过本结果的数组上限而被略去的条数；全为 0 时列表是完整的。\",\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"demands\",\"windows\",\"claims\",\"pods\",\"repositories\",\"worktrees\",\"unmergedAccepted\",\"archives\"],\"properties\":{\"demands\":{\"$ref\":\"#/$defs/count\"},\"windows\":{\"$ref\":\"#/$defs/count\"},\"claims\":{\"$ref\":\"#/$defs/count\"},\"pods\":{\"$ref\":\"#/$defs/count\"},\"repositories\":{\"$ref\":\"#/$defs/count\"},\"worktrees\":{\"$ref\":\"#/$defs/count\"},\"unmergedAccepted\":{\"$ref\":\"#/$defs/count\"},\"archives\":{\"description\":\"终态 Demand 的候选按终态时间新的在前，超过归档清单上限（1024，primary pod 的归档也计入）或 worktree pod 评审快照上限（64）而没读的条数（§13.130）。\",\"$ref\":\"#/$defs/count\"}}},\"projection\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"status\",\"targets\"],\"properties\":{\"status\":{\"enum\":[\"current\",\"stale\",\"missing\",\"unsafe\",\"unavailable\"]},\"targets\":{\"type\":\"array\",\"maxItems\":1024,\"items\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"resourcePath\",\"status\",\"reason\"],\"properties\":{\"resourcePath\":{\"$ref\":\"#/$defs/portableResourcePath\"},\"status\":{\"enum\":[\"current\",\"missing\",\"stale\",\"unsafe\"]},\"reason\":{\"$ref\":\"#/$defs/nullableCode\"}}}},\"wayOut\":{\"description\":\"Present when a page is unsafe for a reason other than mode-drift (a mode reconcile converges): what the user does about the unsafe pages (next action projection-page-unsafe). No page is refreshed until then, and maintenance does not repair them.\",\"$ref\":\"#/$defs/singleLineText\"}}},\"policy\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"deliveryLandingSilenceMilliseconds\",\"deliveryRearmLimit\",\"workClaimGenerationLimit\",\"workClaimRecoveryWindowMilliseconds\",\"targetResultCallbackSilenceMilliseconds\",\"targetResultCallbackGenerationLimit\",\"demandReworkEscalationThreshold\",\"hostHookRetentionMilliseconds\"],\"properties\":{\"deliveryLandingSilenceMilliseconds\":{\"$ref\":\"#/$defs/count\"},\"deliveryRearmLimit\":{\"$ref\":\"#/$defs/count\"},\"workClaimGenerationLimit\":{\"$ref\":\"#/$defs/count\"},\"workClaimRecoveryWindowMilliseconds\":{\"$ref\":\"#/$defs/count\"},\"targetResultCallbackSilenceMilliseconds\":{\"$ref\":\"#/$defs/count\"},\"targetResultCallbackGenerationLimit\":{\"$ref\":\"#/$defs/count\"},\"demandReworkEscalationThreshold\":{\"$ref\":\"#/$defs/count\"},\"hostHookRetentionMilliseconds\":{\"$ref\":\"#/$defs/count\"}}},\"route\":{\"oneOf\":[{\"type\":\"null\"},{\"$ref\":\"#/$defs/route\"}]},\"archive\":{\"oneOf\":[{\"type\":\"null\"},{\"$ref\":\"#/$defs/archiveReceipt\"}]},\"next\":{\"$ref\":\"#/$defs/nextProjection\"},\"nextActions\":{\"type\":\"array\",\"maxItems\":64,\"items\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"owner\",\"tool\",\"reason\",\"subject\"],\"properties\":{\"owner\":{\"enum\":[\"controller\",\"target\",\"test\",\"user\",\"none\"]},\"tool\":{\"$ref\":\"#/$defs/nullableToolName\"},\"reason\":{\"$ref\":\"#/$defs/code\"},\"subject\":{\"$ref\":\"#/$defs/nullableCode\"}}}},\"runtime\":{\"description\":\"Serving process artifact: its startup manifest digest and version, and whether it is still current. same: the manifest at its own path is unchanged; changed: overwritten in place; superseded: some session started under a higher artifact version (the next action's subject names it); unknown: no manifest. Does not identify any window runtime.\",\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"artifactManifestDigest\",\"artifactVersion\",\"artifactOnDisk\"],\"properties\":{\"artifactManifestDigest\":{\"oneOf\":[{\"type\":\"null\"},{\"$ref\":\"#/$defs/sha256Digest\"}]},\"artifactVersion\":{\"oneOf\":[{\"type\":\"null\"},{\"type\":\"string\",\"minLength\":5,\"maxLength\":64}]},\"artifactOnDisk\":{\"enum\":[\"same\",\"changed\",\"superseded\",\"unknown\"]}}},\"hostAssets\":{\"description\":\"Files Wakeflow published per host (on Claude Code the window-transport helper, tmux.mjs or desktop.mjs, and the status line under tmux only) and whether their bytes are the artifact's; a non-current helper blocks wakeflow_prepare_delivery with host-asset-<status> until reconcile republishes it.\",\"type\":\"array\",\"maxItems\":8,\"items\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"hostId\",\"status\",\"settings\",\"companion\"],\"properties\":{\"hostId\":{\"$ref\":\"#/$defs/hostId\"},\"status\":{\"enum\":[\"current\",\"missing\",\"drift\",\"mode\",\"not-applicable\",\"unavailable\"]},\"settings\":{\"enum\":[\"current\",\"custom\",\"missing\",\"drift\",\"mode\",\"unreadable\",\"not-applicable\"]},\"companion\":{\"oneOf\":[{\"type\":\"null\"},{\"$ref\":\"#/$defs/singleLineText\"}]}}}},\"legacyResidue\":{\"description\":\"Residue of the old JavaScript plugin in the workspace, repository and support roots (F4, ADR-0020): legacy instruction blocks, broad settings rules, old markers. Reported read-only with file and line; unreadable counts files that could not be checked.\",\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"status\",\"issue\",\"items\",\"itemsOmitted\",\"unreadable\"],\"properties\":{\"status\":{\"$ref\":\"#/$defs/domainStatus\"},\"issue\":{\"$ref\":\"#/$defs/nullableCode\"},\"items\":{\"type\":\"array\",\"maxItems\":64,\"items\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"root\",\"kind\",\"path\",\"line\",\"detail\"],\"properties\":{\"root\":{\"type\":\"string\",\"pattern\":\"^(?:workspace\\\\.root|repository\\\\.repository_[0-9a-f-]{36}\\\\.root|support\\\\.surface_[0-9a-f-]{36}\\\\.root)$\"},\"kind\":{\"enum\":[\"scope-block\",\"broad-permission\",\"additional-directories\",\"root-marker\",\"ledger-directory\"]},\"path\":{\"$ref\":\"#/$defs/singleLineText\"},\"line\":{\"oneOf\":[{\"type\":\"null\"},{\"type\":\"integer\",\"minimum\":1,\"maximum\":1000000}]},\"detail\":{\"oneOf\":[{\"type\":\"null\"},{\"$ref\":\"#/$defs/singleLineText\"}]}}}},\"itemsOmitted\":{\"type\":\"integer\",\"minimum\":0},\"unreadable\":{\"type\":\"integer\",\"minimum\":0}}},\"maintenance\":{\"description\":\"维护协议状态：idle 无事；busy 另一次维护进行中；recovery-required 要用 recover 收尾被打断的 apply；conflict 锁不安全；absent 与 bootstrap-prefix 是协议根未建、由对账重建；读不出为 unavailable。非 idle 时 overall 为 maintenance。\",\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"status\",\"protocol\",\"residues\",\"residuesOmitted\"],\"properties\":{\"status\":{\"$ref\":\"#/$defs/domainStatus\"},\"protocol\":{\"enum\":[\"idle\",\"busy\",\"recovery-required\",\"conflict\",\"absent\",\"bootstrap-prefix\",\"unknown\"]},\"residues\":{\"description\":\"transactions 目录条目，按名排序、至多 64 条：kind 为 intent、journal 或 unknown；recoverable 为 true 时可用 operationId 调 recover；busy 时一律 false；名字不合约定的只能人工处理。\",\"type\":\"array\",\"maxItems\":64,\"items\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"name\",\"kind\",\"operationId\",\"recoverable\"],\"properties\":{\"name\":{\"$ref\":\"#/$defs/singleLineText\"},\"kind\":{\"enum\":[\"intent\",\"unknown\"]},\"operationId\":{\"oneOf\":[{\"type\":\"null\"},{\"type\":\"string\",\"pattern\":\"^maintenance_operation_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"}]},\"recoverable\":{\"type\":\"boolean\"}}}},\"residuesOmitted\":{\"$ref\":\"#/$defs/count\"}}}},\"$defs\":{\"count\":{\"type\":\"integer\",\"minimum\":0,\"maximum\":9007199254740991},\"domainStatus\":{\"enum\":[\"observed\",\"unavailable\"]},\"observedDomain\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"status\",\"issue\"],\"properties\":{\"status\":{\"$ref\":\"#/$defs/domainStatus\"},\"issue\":{\"$ref\":\"#/$defs/nullableCode\"}}},\"token\":{\"type\":\"string\",\"pattern\":\"^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$\"},\"code\":{\"type\":\"string\",\"minLength\":1,\"maxLength\":256,\"pattern\":\"^[A-Za-z0-9][A-Za-z0-9._:,/-]{0,255}$\"},\"nullableCode\":{\"oneOf\":[{\"type\":\"null\"},{\"$ref\":\"#/$defs/code\"}]},\"nullableToolName\":{\"oneOf\":[{\"type\":\"null\"},{\"type\":\"string\",\"pattern\":\"^wakeflow_[a-z][a-z0-9_]{2,62}$\"}]},\"singleLineText\":{\"type\":\"string\",\"minLength\":1,\"maxLength\":512,\"pattern\":\"^\\\\P{Cc}+$\"},\"nullableSingleLineText\":{\"oneOf\":[{\"type\":\"null\"},{\"$ref\":\"#/$defs/singleLineText\"}]},\"sha256Digest\":{\"type\":\"string\",\"pattern\":\"^sha256:[0-9a-f]{64}$\"},\"utcInstant\":{\"type\":\"string\",\"minLength\":20,\"maxLength\":30,\"pattern\":\"^[0-9]{4}-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12][0-9]|3[01])T(?:[01][0-9]|2[0-3]):[0-5][0-9]:[0-5][0-9](?:\\\\.[0-9]{1,9})?Z$\"},\"portableResourcePath\":{\"type\":\"string\",\"minLength\":1,\"pattern\":\"^(?!/)(?![A-Za-z][A-Za-z0-9+.-]*:)(?!\\\\.{1,2}(?:/|$))(?!.*\\\\/\\\\.{1,2}(?:/|$))(?!.*\\\\\\\\)(?!.*//)(?!.*\\\\/$)(?!\\\\s)(?!.*\\\\s$)(?!.*\\\\/\\\\s)(?!.*\\\\s\\\\/)(?!.*[\\\\u0000-\\\\u001F\\\\u007F-\\\\u009F]).+$\"},\"programId\":{\"type\":\"string\",\"pattern\":\"^program_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"demandId\":{\"type\":\"string\",\"pattern\":\"^demand_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"requirementId\":{\"type\":\"string\",\"pattern\":\"^requirement_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"targetTaskId\":{\"type\":\"string\",\"pattern\":\"^target-task_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"taskPackageId\":{\"type\":\"string\",\"pattern\":\"^task-package_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"repositoryId\":{\"type\":\"string\",\"pattern\":\"^repository_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"windowId\":{\"type\":\"string\",\"pattern\":\"^window_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"podId\":{\"type\":\"string\",\"pattern\":\"^pod_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"claimId\":{\"type\":\"string\",\"pattern\":\"^work-claim_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"deliveryId\":{\"type\":\"string\",\"pattern\":\"^target-delivery_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"demandEventId\":{\"type\":\"string\",\"pattern\":\"^demand-event_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"bindingId\":{\"type\":\"string\",\"pattern\":\"^window_binding_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"hostId\":{\"enum\":[\"codex\",\"claude-code\"]},\"demandType\":{\"enum\":[\"requirement\",\"bug\",\"supplement\",\"research\"]},\"demandSummary\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"demandId\",\"status\",\"issue\",\"title\",\"demandType\",\"podId\",\"lifecycle\",\"disposition\",\"frontier\",\"owner\",\"suggestedTool\",\"blockerCount\",\"streamRevision\"],\"properties\":{\"demandId\":{\"$ref\":\"#/$defs/demandId\"},\"status\":{\"$ref\":\"#/$defs/domainStatus\"},\"issue\":{\"$ref\":\"#/$defs/nullableCode\"},\"title\":{\"$ref\":\"#/$defs/nullableSingleLineText\"},\"demandType\":{\"oneOf\":[{\"type\":\"null\"},{\"$ref\":\"#/$defs/demandType\"}]},\"podId\":{\"oneOf\":[{\"type\":\"null\"},{\"$ref\":\"#/$defs/podId\"}]},\"lifecycle\":{\"oneOf\":[{\"type\":\"null\"},{\"enum\":[\"active\",\"cancelled\",\"completed\"]}]},\"disposition\":{\"oneOf\":[{\"type\":\"null\"},{\"enum\":[\"work-available\",\"blocked\",\"terminal\",\"awaiting-decision\"]}]},\"frontier\":{\"oneOf\":[{\"type\":\"null\"},{\"$ref\":\"#/$defs/token\"}]},\"owner\":{\"oneOf\":[{\"type\":\"null\"},{\"enum\":[\"controller\",\"target\",\"test\",\"user\",\"none\"]}]},\"suggestedTool\":{\"$ref\":\"#/$defs/nullableToolName\"},\"blockerCount\":{\"$ref\":\"#/$defs/count\"},\"streamRevision\":{\"oneOf\":[{\"type\":\"null\"},{\"$ref\":\"#/$defs/count\"}]}}},\"windowSummary\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"windowId\",\"podId\",\"role\",\"identity\",\"hostId\",\"bindingId\",\"claim\",\"lastObservation\",\"attention\",\"projection\",\"runtime\",\"launchIntent\",\"session\"],\"properties\":{\"windowId\":{\"$ref\":\"#/$defs/windowId\"},\"podId\":{\"$ref\":\"#/$defs/podId\"},\"role\":{\"enum\":[\"controller\",\"design\",\"test\",\"product\"]},\"identity\":{\"enum\":[\"registered\",\"unregistered\",\"unobserved\"]},\"projection\":{\"description\":\"该窗口的运行投影与当前 Config 加 Binding 重算的比对，取各宿主里最差的一份；缺失或过期由 reconcile 重建，unsafe 只报告。\",\"enum\":[\"current\",\"stale\",\"missing\",\"unsafe\",\"unavailable\"]},\"hostId\":{\"oneOf\":[{\"type\":\"null\"},{\"$ref\":\"#/$defs/hostId\"}]},\"bindingId\":{\"oneOf\":[{\"type\":\"null\"},{\"$ref\":\"#/$defs/bindingId\"}]},\"claim\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"status\",\"demandId\",\"deliveryId\",\"generation\"],\"properties\":{\"status\":{\"enum\":[\"free\",\"held\"]},\"demandId\":{\"oneOf\":[{\"type\":\"null\"},{\"$ref\":\"#/$defs/demandId\"}]},\"deliveryId\":{\"oneOf\":[{\"type\":\"null\"},{\"$ref\":\"#/$defs/deliveryId\"}]},\"generation\":{\"oneOf\":[{\"type\":\"null\"},{\"$ref\":\"#/$defs/count\"}]}}},\"lastObservation\":{\"oneOf\":[{\"type\":\"null\"},{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"event\",\"recordedAt\",\"observerManifestDigest\"],\"properties\":{\"event\":{\"enum\":[\"session-start\",\"user-prompt-submit\",\"stop\",\"session-end\",\"turn-complete\",\"notification\"]},\"recordedAt\":{\"$ref\":\"#/$defs/utcInstant\"},\"observerManifestDigest\":{\"oneOf\":[{\"type\":\"null\"},{\"$ref\":\"#/$defs/sha256Digest\"}],\"description\":\"Manifest read by the hook observer; not the bound MCP process identity.\"}}}]},\"attention\":{\"description\":\"needed when the bound session's latest hook record is a host Notification (permission prompt, login or usage limit); none once superseded; null without a binding or record.\",\"oneOf\":[{\"type\":\"null\"},{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"status\",\"notificationType\",\"recordedAt\"],\"properties\":{\"status\":{\"enum\":[\"needed\",\"none\"]},\"notificationType\":{\"oneOf\":[{\"type\":\"null\"},{\"type\":\"string\",\"pattern\":\"^[A-Za-z][A-Za-z0-9_-]{0,63}$\"}]},\"recordedAt\":{\"oneOf\":[{\"type\":\"null\"},{\"$ref\":\"#/$defs/utcInstant\"}]}}}]},\"runtime\":{\"description\":\"Runtime identity of the bound window: unverified by default (hook records cannot prove the loaded MCP); stale when its latest session-start names an artifact version below the serving process, or the same version with a different manifest digest on the serving process's own host. A peer host's digest is never compared.\",\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"status\",\"reason\"],\"properties\":{\"status\":{\"enum\":[\"unregistered\",\"unverified\",\"stale\"]},\"reason\":{\"oneOf\":[{\"type\":\"null\"},{\"enum\":[\"host-runtime-association-unavailable\",\"binding-unavailable\",\"session-started-under-older-artifact\"]}]}}},\"launchIntent\":{\"description\":\"Whether the window still runs with the launch parameters recorded at its handshake; null without a binding. Information only. A binding written since 1.3.0 is compared by the window's own launch facts (comparison window): changes lists each named value that differs, and drifted with no change listed means a window fact outside those values moved (root, pod, title or host profile). An older binding is compared by the whole launch intent digest (comparison config), which any edit of the hosts block changes. Only a replacing handshake renews the record.\",\"oneOf\":[{\"type\":\"null\"},{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"status\",\"registeredDigest\",\"currentDigest\",\"hostVersion\",\"comparison\",\"changes\"],\"properties\":{\"status\":{\"enum\":[\"current\",\"drifted\"]},\"registeredDigest\":{\"$ref\":\"#/$defs/sha256Digest\"},\"currentDigest\":{\"$ref\":\"#/$defs/sha256Digest\"},\"hostVersion\":{\"description\":\"The host CLI version the launch helper reported at the handshake; null when none was recorded.\",\"oneOf\":[{\"type\":\"null\"},{\"type\":\"string\",\"minLength\":1,\"maxLength\":64}]},\"comparison\":{\"enum\":[\"window\",\"config\"]},\"changes\":{\"type\":\"array\",\"maxItems\":32,\"items\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"field\",\"registered\",\"current\"],\"properties\":{\"field\":{\"type\":\"string\",\"minLength\":1,\"maxLength\":32},\"registered\":{\"oneOf\":[{\"type\":\"null\"},{\"type\":\"string\",\"maxLength\":128}]},\"current\":{\"oneOf\":[{\"type\":\"null\"},{\"type\":\"string\",\"maxLength\":128}]}}}}}}]},\"session\":{\"description\":\"What the host reported about the bound session in its hook records, beside what this window is configured to launch with; null without a binding. model.configured may be an alias. permissionMode.observed is the mode on the session's latest hook record that carried one. Both pairs are shown side by side and not compared: after launch the model and the mode are the user's to change in that session.\",\"oneOf\":[{\"type\":\"null\"},{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"model\",\"permissionMode\"],\"properties\":{\"model\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"configured\",\"observed\"],\"properties\":{\"configured\":{\"oneOf\":[{\"type\":\"null\"},{\"type\":\"string\",\"minLength\":1,\"maxLength\":128}]},\"observed\":{\"description\":\"The model the bound session last reported, at session start or at the end of a completed turn; null when it reported none. A report, not proof of what the session runs now.\",\"oneOf\":[{\"type\":\"null\"},{\"type\":\"string\",\"minLength\":1,\"maxLength\":256}]}}},\"permissionMode\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"configured\",\"observed\"],\"properties\":{\"configured\":{\"oneOf\":[{\"type\":\"null\"},{\"type\":\"string\",\"minLength\":1,\"maxLength\":128}]},\"observed\":{\"oneOf\":[{\"type\":\"null\"},{\"type\":\"string\",\"minLength\":1,\"maxLength\":64}]}}}}}]}}},\"claimSummary\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"windowId\",\"claimId\",\"demandId\",\"targetTaskId\",\"deliveryId\",\"generation\",\"claimedAt\",\"orphan\"],\"properties\":{\"windowId\":{\"$ref\":\"#/$defs/windowId\"},\"claimId\":{\"$ref\":\"#/$defs/claimId\"},\"demandId\":{\"$ref\":\"#/$defs/demandId\"},\"targetTaskId\":{\"$ref\":\"#/$defs/targetTaskId\"},\"deliveryId\":{\"$ref\":\"#/$defs/deliveryId\"},\"generation\":{\"type\":\"integer\",\"minimum\":1,\"maximum\":64},\"claimedAt\":{\"$ref\":\"#/$defs/utcInstant\"},\"orphan\":{\"type\":\"boolean\"}}},\"podSummary\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"podId\",\"name\",\"placement\",\"lifecycle\",\"state\",\"activeDemandId\",\"windows\",\"worktrees\"],\"properties\":{\"podId\":{\"$ref\":\"#/$defs/podId\"},\"name\":{\"$ref\":\"#/$defs/singleLineText\"},\"placement\":{\"enum\":[\"primary\",\"worktree\"]},\"lifecycle\":{\"enum\":[\"open\",\"closing\"]},\"state\":{\"enum\":[\"creating\",\"ready\",\"closing\",\"closed\",\"unobserved\"]},\"activeDemandId\":{\"oneOf\":[{\"type\":\"null\"},{\"$ref\":\"#/$defs/demandId\"}]},\"windows\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"total\",\"bound\"],\"properties\":{\"total\":{\"$ref\":\"#/$defs/count\"},\"bound\":{\"$ref\":\"#/$defs/count\"}}},\"worktrees\":{\"type\":\"array\",\"maxItems\":64,\"items\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"repositoryId\",\"receipt\",\"disposal\"],\"properties\":{\"repositoryId\":{\"$ref\":\"#/$defs/repositoryId\"},\"receipt\":{\"enum\":[\"absent\",\"present\",\"checkout-missing\",\"checkout-unknown\"]},\"disposal\":{\"oneOf\":[{\"type\":\"null\"},{\"$ref\":\"#/$defs/disposalGuidance\"}]}}}}}},\"disposalGuidance\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"suggested\",\"alternative\"],\"properties\":{\"suggested\":{\"$ref\":\"#/$defs/singleLineText\"},\"alternative\":{\"$ref\":\"#/$defs/singleLineText\"}}},\"repositorySummary\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"repositoryId\",\"status\",\"issue\",\"head\",\"branch\",\"detached\",\"branches\",\"worktrees\"],\"properties\":{\"repositoryId\":{\"$ref\":\"#/$defs/repositoryId\"},\"status\":{\"$ref\":\"#/$defs/domainStatus\"},\"issue\":{\"$ref\":\"#/$defs/nullableCode\"},\"head\":{\"oneOf\":[{\"type\":\"null\"},{\"type\":\"string\",\"pattern\":\"^[0-9a-f]{40}(?:[0-9a-f]{24})?$\"}]},\"branch\":{\"$ref\":\"#/$defs/nullableBranch\"},\"detached\":{\"type\":\"boolean\"},\"branches\":{\"$ref\":\"#/$defs/count\"},\"worktrees\":{\"type\":\"array\",\"maxItems\":64,\"items\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"name\",\"branch\",\"prunable\"],\"properties\":{\"name\":{\"$ref\":\"#/$defs/singleLineText\"},\"branch\":{\"$ref\":\"#/$defs/nullableBranch\"},\"prunable\":{\"type\":\"boolean\"}}}}}},\"nullableBranch\":{\"description\":\"仓库指针上观察到的分支名，按 git ref 文法收；不合文法为 null。\",\"oneOf\":[{\"type\":\"null\"},{\"type\":\"string\",\"minLength\":1,\"maxLength\":255,\"pattern\":\"^(?![-./])(?!.*\\\\.\\\\.)(?!.*@\\\\{)(?!.*//)(?!.*/\\\\.)(?!.*\\\\.lock(?:/|$))(?!.*[/.]$)[^\\\\u0000-\\\\u0020\\\\u007F~^:?*\\\\[\\\\\\\\]+$\"}]},\"hookChannel\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"hostId\",\"status\",\"issue\",\"directory\",\"records\",\"skipped\"],\"properties\":{\"hostId\":{\"$ref\":\"#/$defs/hostId\"},\"status\":{\"$ref\":\"#/$defs/domainStatus\"},\"issue\":{\"$ref\":\"#/$defs/nullableCode\"},\"directory\":{\"enum\":[\"absent\",\"private\",\"mode\"]},\"records\":{\"$ref\":\"#/$defs/count\"},\"skipped\":{\"$ref\":\"#/$defs/count\"}}},\"acceptedBranch\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"demandId\",\"targetTaskId\",\"repositoryId\",\"branch\",\"commit\",\"acceptedAt\",\"repositoryObserved\",\"source\"],\"properties\":{\"demandId\":{\"$ref\":\"#/$defs/demandId\"},\"targetTaskId\":{\"$ref\":\"#/$defs/targetTaskId\"},\"repositoryId\":{\"$ref\":\"#/$defs/repositoryId\"},\"branch\":{\"type\":\"string\",\"minLength\":1,\"maxLength\":255,\"pattern\":\"^[A-Za-z0-9][A-Za-z0-9._/-]{0,254}$\"},\"commit\":{\"type\":\"string\",\"pattern\":\"^[0-9a-f]{40}(?:[0-9a-f]{24})?$\"},\"acceptedAt\":{\"$ref\":\"#/$defs/utcInstant\"},\"repositoryObserved\":{\"type\":\"boolean\"},\"source\":{\"description\":\"active：来自活动 Demand；archived：来自仍在配置里的 worktree pod 的终态 Demand，分支列到 pod 关闭记下处置为止；primary pod 的归档不列。\",\"enum\":[\"active\",\"archived\"]}}},\"archiveReceipt\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"demandId\",\"outcome\",\"archiveRef\",\"archivedAt\",\"terminalEvent\",\"manifestDigest\",\"title\",\"goal\",\"testingMode\",\"evidenceCount\",\"verify\",\"acceptedTargets\"],\"properties\":{\"demandId\":{\"$ref\":\"#/$defs/demandId\"},\"outcome\":{\"enum\":[\"completed\",\"cancelled\"]},\"archiveRef\":{\"$ref\":\"#/$defs/portableResourcePath\"},\"archivedAt\":{\"$ref\":\"#/$defs/utcInstant\"},\"terminalEvent\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"eventId\",\"streamRevision\"],\"properties\":{\"eventId\":{\"$ref\":\"#/$defs/demandEventId\"},\"streamRevision\":{\"type\":\"integer\",\"minimum\":2,\"maximum\":9007199254740991}}},\"manifestDigest\":{\"$ref\":\"#/$defs/sha256Digest\"},\"title\":{\"type\":\"string\",\"maxLength\":256},\"goal\":{\"type\":\"string\",\"maxLength\":512},\"testingMode\":{\"oneOf\":[{\"type\":\"string\",\"maxLength\":64},{\"type\":\"null\"}]},\"evidenceCount\":{\"type\":\"integer\",\"minimum\":0,\"maximum\":4096},\"verify\":{\"oneOf\":[{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"gateCount\",\"failedCount\"],\"properties\":{\"gateCount\":{\"type\":\"integer\",\"minimum\":0,\"maximum\":64},\"failedCount\":{\"type\":\"integer\",\"minimum\":0,\"maximum\":64}}},{\"type\":\"null\"}]},\"acceptedTargets\":{\"type\":\"array\",\"maxItems\":1024,\"items\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"targetTaskId\",\"repositoryId\",\"branch\",\"commit\",\"summary\"],\"properties\":{\"targetTaskId\":{\"type\":\"string\",\"maxLength\":128},\"repositoryId\":{\"oneOf\":[{\"type\":\"string\",\"maxLength\":128},{\"type\":\"null\"}]},\"branch\":{\"oneOf\":[{\"type\":\"string\",\"maxLength\":256},{\"type\":\"null\"}]},\"commit\":{\"oneOf\":[{\"type\":\"string\",\"maxLength\":128},{\"type\":\"null\"}]},\"summary\":{\"oneOf\":[{\"type\":\"string\",\"maxLength\":280},{\"type\":\"null\"}]}}}}}},\"nextProjection\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"frontier\",\"owner\",\"suggestedTool\",\"blockers\"],\"properties\":{\"subject\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"demandId\",\"streamRevision\"],\"description\":\"Identifiers the suggested call needs, so the next step does not begin with another status read. Absent when no Demand route applies.\",\"properties\":{\"demandId\":{\"type\":\"string\",\"pattern\":\"^demand_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"streamRevision\":{\"type\":\"integer\",\"minimum\":1},\"targetTaskId\":{\"type\":\"string\",\"pattern\":\"^target-task_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"deliveryId\":{\"type\":\"string\",\"pattern\":\"^target-delivery_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"}}},\"frontier\":{\"oneOf\":[{\"type\":\"null\"},{\"$ref\":\"#/$defs/token\"}]},\"owner\":{\"enum\":[\"controller\",\"target\",\"test\",\"user\",\"none\"]},\"suggestedTool\":{\"$ref\":\"#/$defs/nullableToolName\"},\"blockers\":{\"type\":\"array\",\"maxItems\":64,\"items\":{\"$ref\":\"#/$defs/code\"}}}},\"route\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"kind\",\"schemaVersion\",\"programId\",\"demandId\",\"demandType\",\"lifecycle\",\"authorityDigest\",\"observedEventStream\",\"reviewSnapshotDigest\",\"disposition\",\"frontiers\",\"blockers\",\"routeDigest\"],\"properties\":{\"kind\":{\"const\":\"WakeflowDemandControllerRoute\"},\"schemaVersion\":{\"const\":1},\"programId\":{\"$ref\":\"#/$defs/programId\"},\"demandId\":{\"$ref\":\"#/$defs/demandId\"},\"demandType\":{\"$ref\":\"#/$defs/demandType\"},\"lifecycle\":{\"enum\":[\"active\",\"cancelled\",\"completed\"]},\"authorityDigest\":{\"$ref\":\"#/$defs/sha256Digest\"},\"observedEventStream\":{\"$ref\":\"#/$defs/observedEventStream\"},\"reviewSnapshotDigest\":{\"$ref\":\"#/$defs/sha256Digest\"},\"postAcceptanceRouteDigest\":{\"$ref\":\"#/$defs/sha256Digest\"},\"disposition\":{\"enum\":[\"work-available\",\"blocked\",\"terminal\",\"awaiting-decision\"]},\"frontiers\":{\"type\":\"array\",\"maxItems\":10000,\"items\":{\"$ref\":\"#/$defs/frontier\"}},\"blockers\":{\"type\":\"array\",\"maxItems\":10000,\"items\":{\"$ref\":\"#/$defs/blocker\"}},\"routeDigest\":{\"$ref\":\"#/$defs/sha256Digest\"}}},\"observedEventStream\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"streamRevision\",\"stateDigest\",\"lastEventId\",\"lastEventDigest\"],\"properties\":{\"streamRevision\":{\"type\":\"integer\",\"minimum\":1,\"maximum\":9007199254740991},\"stateDigest\":{\"$ref\":\"#/$defs/sha256Digest\"},\"lastEventId\":{\"$ref\":\"#/$defs/demandEventId\"},\"lastEventDigest\":{\"$ref\":\"#/$defs/sha256Digest\"}}},\"frontier\":{\"oneOf\":[{\"$ref\":\"#/$defs/demandFrontier\"},{\"$ref\":\"#/$defs/implementationFrontier\"},{\"$ref\":\"#/$defs/testFrontier\"}]},\"demandFrontier\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"scope\",\"kind\",\"owner\"],\"properties\":{\"scope\":{\"const\":\"demand\"},\"kind\":{\"enum\":[\"implementation-task-planning\",\"research-completion-required\",\"demand-completion-preflight\",\"test-task-planning\",\"decision-required\"]},\"owner\":{\"enum\":[\"target-task-planning\",\"demand-lifecycle\",\"demand-completion\",\"test-task-planning\",\"user\"]},\"uncovered\":{\"type\":\"array\",\"minItems\":1,\"maxItems\":20,\"items\":{\"type\":\"string\",\"pattern\":\"^(requirement_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}/)?ac-[1-9][0-9]{0,2}$\"}}}},\"implementationFrontier\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"scope\",\"kind\",\"owner\",\"target\"],\"properties\":{\"scope\":{\"const\":\"target\"},\"kind\":{\"enum\":[\"implementation-delivery-planning\",\"implementation-host-effect-execution\",\"implementation-target-result-import\",\"implementation-host-effect-rearm\",\"implementation-result-review\",\"implementation-review-blocked\"]},\"owner\":{\"enum\":[\"target-delivery-preparation\",\"agent-host\",\"target-result-import\",\"target-host-effect-rearm\",\"controller-implementation-review\"]},\"target\":{\"$ref\":\"#/$defs/implementationTarget\"},\"deliveryId\":{\"$ref\":\"#/$defs/deliveryId\",\"description\":\"只在 rearm 前沿上出现：要重签的那份投递，即 wakeflow_rearm_delivery 的 deliveryId。\"}}},\"testFrontier\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"scope\",\"kind\",\"owner\",\"target\"],\"properties\":{\"scope\":{\"const\":\"target\"},\"kind\":{\"enum\":[\"test-delivery-planning\",\"test-host-effect-execution\",\"test-target-result-import\",\"test-result-review\",\"test-delivery-rerun-planning\",\"test-review-blocked\",\"test-host-effect-rearm\"]},\"owner\":{\"enum\":[\"test-delivery-preparation\",\"agent-host\",\"target-result-import\",\"controller-test-review\",\"target-host-effect-rearm\"]},\"target\":{\"$ref\":\"#/$defs/testTarget\"},\"deliveryId\":{\"$ref\":\"#/$defs/deliveryId\",\"description\":\"只在 rearm 前沿上出现：要重签的那份投递，即 wakeflow_rearm_delivery 的 deliveryId。\"}}},\"implementationTarget\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"workType\",\"targetTaskId\",\"taskPackageId\",\"taskPackageDigest\",\"repositoryId\",\"windowId\",\"phase\"],\"properties\":{\"workType\":{\"const\":\"implementation\"},\"targetTaskId\":{\"$ref\":\"#/$defs/targetTaskId\"},\"taskPackageId\":{\"$ref\":\"#/$defs/taskPackageId\"},\"taskPackageDigest\":{\"$ref\":\"#/$defs/sha256Digest\"},\"repositoryId\":{\"$ref\":\"#/$defs/repositoryId\"},\"windowId\":{\"$ref\":\"#/$defs/windowId\"},\"phase\":{\"enum\":[\"planned\",\"delivery-prepared\",\"host-effect-accepted\",\"host-effect-indeterminate\",\"host-effect-rejected\",\"result-reported\",\"product-defect-rework-requested\",\"rework-requested\",\"escalated\",\"review-blocked\",\"superseded\"]}}},\"testTarget\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"workType\",\"targetTaskId\",\"taskPackageId\",\"taskPackageDigest\",\"windowId\",\"phase\"],\"properties\":{\"workType\":{\"const\":\"test\"},\"targetTaskId\":{\"$ref\":\"#/$defs/targetTaskId\"},\"taskPackageId\":{\"$ref\":\"#/$defs/taskPackageId\"},\"taskPackageDigest\":{\"$ref\":\"#/$defs/sha256Digest\"},\"windowId\":{\"$ref\":\"#/$defs/windowId\"},\"phase\":{\"enum\":[\"planned\",\"test-delivery-prepared\",\"test-host-effect-accepted\",\"test-host-effect-indeterminate\",\"test-host-effect-rejected\",\"test-result-reported\",\"test-another-attempt-requested\",\"test-product-defect\",\"test-review-blocked\",\"test-escalated\",\"test-harness-defect\"]}}},\"blocker\":{\"oneOf\":[{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"kind\",\"owner\"],\"properties\":{\"kind\":{\"const\":\"research-evidence-missing\"},\"owner\":{\"const\":\"demand-lifecycle\"}}},{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"kind\",\"owner\",\"escalationEventId\"],\"properties\":{\"kind\":{\"const\":\"awaiting-decision\"},\"owner\":{\"const\":\"user\"},\"escalationEventId\":{\"$ref\":\"#/$defs/demandEventId\"}}},{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"kind\",\"owner\",\"targetTaskId\",\"targetReviewDecisionId\",\"decisionDigest\"],\"properties\":{\"kind\":{\"const\":\"external-condition\"},\"owner\":{\"enum\":[\"controller-implementation-review\",\"controller-test-review\"]},\"targetTaskId\":{\"$ref\":\"#/$defs/targetTaskId\"},\"targetReviewDecisionId\":{\"type\":\"string\",\"pattern\":\"^target-review-decision_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"decisionDigest\":{\"$ref\":\"#/$defs/sha256Digest\"},\"waitingOn\":{\"enum\":[\"user\",\"condition\"]}}},{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"kind\",\"owner\",\"targetTaskId\",\"dependsOnTargetTaskId\",\"supersededByTargetTaskId\"],\"properties\":{\"kind\":{\"const\":\"dependency-superseded\"},\"owner\":{\"const\":\"target-task-planning\",\"description\":\"清除它的那一步：规划一个取代被阻塞目标的包（依赖改指取代者或去掉）。\"},\"targetTaskId\":{\"$ref\":\"#/$defs/targetTaskId\"},\"dependsOnTargetTaskId\":{\"$ref\":\"#/$defs/targetTaskId\"},\"supersededByTargetTaskId\":{\"$ref\":\"#/$defs/targetTaskId\"}}},{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"kind\",\"owner\",\"targetTaskId\",\"dependsOnTargetTaskId\"],\"properties\":{\"kind\":{\"const\":\"dependency-pending\"},\"owner\":{\"const\":\"target-delivery-preparation\",\"description\":\"被挡住的那一步：被阻塞目标的投递准备，依赖被接受之前以 dependency-pending 被拒；与 dependency-superseded 的 owner（清除它的那一步）不同。\"},\"targetTaskId\":{\"$ref\":\"#/$defs/targetTaskId\"},\"dependsOnTargetTaskId\":{\"$ref\":\"#/$defs/targetTaskId\"}}}]}}}") as RuntimeJsonSchema<WakeflowStatusResultV2>;
