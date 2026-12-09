/**
 * 此文件由 Wakeflow JSON Schema 生成，禁止手工修改。
 * Source: src/contracts/schemas/governance/review/controller-implementation-review-decision.schema.json
 */

import type { Sha256Digest as WakeflowBrandSha256Digest } from "../../../../foundation/crypto/sha256.js";
import type { PrefixedUuidV4 as WakeflowBrandPrefixedUuidV4 } from "../../../../foundation/identity/uuid-v4.js";
import type { RuntimeJsonSchema } from "../../../../foundation/schema/runtime-json-schema.js";

/**
 * Controller基于精确Result Review Snapshot作出的单implementation Target审查决定：accept、rework、blocked 或 escalate（ADR-0012 D5）；1.4.8 起可带五个可选的判断事实成员。
 */
export type WakeflowControllerImplementationReviewDecision = ({
anchorEvidence?: (null | [AnchorEvidence, ...(AnchorEvidence)[]])
kind: "WakeflowControllerImplementationReviewDecision"
schemaVersion: 1
targetReviewDecisionId: TargetReviewDecisionId
programId: WakeflowBrandPrefixedUuidV4<"program">
demandId: WakeflowBrandPrefixedUuidV4<"demand">
targetTaskId: WakeflowBrandPrefixedUuidV4<"target-task">
controllerWindowId: WakeflowBrandPrefixedUuidV4<"window">
reviewed: Reviewed
decision: ("accept" | "rework" | "blocked" | "escalate")
assessment: Assessment
/**
 * @minItems 1
 * @maxItems 32
 */
independentChecks: [IndependentCheck, ...(IndependentCheck)[]]
rationale: HumanText
blockingReasons: TextList
residualRisks: TextList
decidedAt: WakeflowUtcInstantText
decisionDigest: WakeflowSha256DigestText
escalation: (null | Escalation)
resumption: (null | Resumption)
callbackLanding: (null | {
recordId: string
landedAt: WakeflowUtcInstantText
})
targetCompletion: (null | {
recordId: string
event: ("stop" | "turn-complete" | "session-end")
observedAt: WakeflowUtcInstantText
})
waitingOn?: WaitingOn
/**
 * @minItems 1
 * @maxItems 16
 */
delegatedItems?: [string]|[string, string]|[string, string, string]|[string, string, string, string]|[string, string, string, string, string]|[string, string, string, string, string, string]|[string, string, string, string, string, string, string]|[string, string, string, string, string, string, string, string]|[string, string, string, string, string, string, string, string, string]|[string, string, string, string, string, string, string, string, string, string]|[string, string, string, string, string, string, string, string, string, string, string]|[string, string, string, string, string, string, string, string, string, string, string, string]|[string, string, string, string, string, string, string, string, string, string, string, string, string]|[string, string, string, string, string, string, string, string, string, string, string, string, string, string]|[string, string, string, string, string, string, string, string, string, string, string, string, string, string, string]|[string, string, string, string, string, string, string, string, string, string, string, string, string, string, string, string]
})
export type TargetReviewDecisionId = WakeflowBrandPrefixedUuidV4<"target-review-decision">
/**
 * Wakeflow portable records 使用的完整 lowercase SHA-256 digest 文本；算法前缀和 256-bit hexadecimal payload 都属于词法合同。
 */
export type WakeflowSha256DigestText = WakeflowBrandSha256Digest
export type TaskPackageId = WakeflowBrandPrefixedUuidV4<"task-package">
export type TargetResultId = WakeflowBrandPrefixedUuidV4<"target-result">
/**
 * Wakeflow 持久记录与事件使用的严格 UTC instant 文本：四位年份、大写 T/Z，并允许省略小数秒或保留 1 至 9 位小数秒。
 */
export type WakeflowUtcInstantText = string
export type Token = string
export type HumanText = string
/**
 * @maxItems 32
 */
export type TextList = HumanText[]
export type DemandEventId = WakeflowBrandPrefixedUuidV4<"demand-event">
export type WaitingOn = ({
party: "user"
question: HumanText
} | {
party: "condition"
})

export interface AnchorEvidence {
anchorId: string
/**
 * @minItems 1
 * @maxItems 16
 */
evidenceIds: [WakeflowBrandPrefixedUuidV4<"evidence">]|[WakeflowBrandPrefixedUuidV4<"evidence">, WakeflowBrandPrefixedUuidV4<"evidence">]|[WakeflowBrandPrefixedUuidV4<"evidence">, WakeflowBrandPrefixedUuidV4<"evidence">, WakeflowBrandPrefixedUuidV4<"evidence">]|[WakeflowBrandPrefixedUuidV4<"evidence">, WakeflowBrandPrefixedUuidV4<"evidence">, WakeflowBrandPrefixedUuidV4<"evidence">, WakeflowBrandPrefixedUuidV4<"evidence">]|[WakeflowBrandPrefixedUuidV4<"evidence">, WakeflowBrandPrefixedUuidV4<"evidence">, WakeflowBrandPrefixedUuidV4<"evidence">, WakeflowBrandPrefixedUuidV4<"evidence">, WakeflowBrandPrefixedUuidV4<"evidence">]|[WakeflowBrandPrefixedUuidV4<"evidence">, WakeflowBrandPrefixedUuidV4<"evidence">, WakeflowBrandPrefixedUuidV4<"evidence">, WakeflowBrandPrefixedUuidV4<"evidence">, WakeflowBrandPrefixedUuidV4<"evidence">, WakeflowBrandPrefixedUuidV4<"evidence">]|[WakeflowBrandPrefixedUuidV4<"evidence">, WakeflowBrandPrefixedUuidV4<"evidence">, WakeflowBrandPrefixedUuidV4<"evidence">, WakeflowBrandPrefixedUuidV4<"evidence">, WakeflowBrandPrefixedUuidV4<"evidence">, WakeflowBrandPrefixedUuidV4<"evidence">, WakeflowBrandPrefixedUuidV4<"evidence">]|[WakeflowBrandPrefixedUuidV4<"evidence">, WakeflowBrandPrefixedUuidV4<"evidence">, WakeflowBrandPrefixedUuidV4<"evidence">, WakeflowBrandPrefixedUuidV4<"evidence">, WakeflowBrandPrefixedUuidV4<"evidence">, WakeflowBrandPrefixedUuidV4<"evidence">, WakeflowBrandPrefixedUuidV4<"evidence">, WakeflowBrandPrefixedUuidV4<"evidence">]|[WakeflowBrandPrefixedUuidV4<"evidence">, WakeflowBrandPrefixedUuidV4<"evidence">, WakeflowBrandPrefixedUuidV4<"evidence">, WakeflowBrandPrefixedUuidV4<"evidence">, WakeflowBrandPrefixedUuidV4<"evidence">, WakeflowBrandPrefixedUuidV4<"evidence">, WakeflowBrandPrefixedUuidV4<"evidence">, WakeflowBrandPrefixedUuidV4<"evidence">, WakeflowBrandPrefixedUuidV4<"evidence">]|[WakeflowBrandPrefixedUuidV4<"evidence">, WakeflowBrandPrefixedUuidV4<"evidence">, WakeflowBrandPrefixedUuidV4<"evidence">, WakeflowBrandPrefixedUuidV4<"evidence">, WakeflowBrandPrefixedUuidV4<"evidence">, WakeflowBrandPrefixedUuidV4<"evidence">, WakeflowBrandPrefixedUuidV4<"evidence">, WakeflowBrandPrefixedUuidV4<"evidence">, WakeflowBrandPrefixedUuidV4<"evidence">, WakeflowBrandPrefixedUuidV4<"evidence">]|[WakeflowBrandPrefixedUuidV4<"evidence">, WakeflowBrandPrefixedUuidV4<"evidence">, WakeflowBrandPrefixedUuidV4<"evidence">, WakeflowBrandPrefixedUuidV4<"evidence">, WakeflowBrandPrefixedUuidV4<"evidence">, WakeflowBrandPrefixedUuidV4<"evidence">, WakeflowBrandPrefixedUuidV4<"evidence">, WakeflowBrandPrefixedUuidV4<"evidence">, WakeflowBrandPrefixedUuidV4<"evidence">, WakeflowBrandPrefixedUuidV4<"evidence">, WakeflowBrandPrefixedUuidV4<"evidence">]|[WakeflowBrandPrefixedUuidV4<"evidence">, WakeflowBrandPrefixedUuidV4<"evidence">, WakeflowBrandPrefixedUuidV4<"evidence">, WakeflowBrandPrefixedUuidV4<"evidence">, WakeflowBrandPrefixedUuidV4<"evidence">, WakeflowBrandPrefixedUuidV4<"evidence">, WakeflowBrandPrefixedUuidV4<"evidence">, WakeflowBrandPrefixedUuidV4<"evidence">, WakeflowBrandPrefixedUuidV4<"evidence">, WakeflowBrandPrefixedUuidV4<"evidence">, WakeflowBrandPrefixedUuidV4<"evidence">, WakeflowBrandPrefixedUuidV4<"evidence">]|[WakeflowBrandPrefixedUuidV4<"evidence">, WakeflowBrandPrefixedUuidV4<"evidence">, WakeflowBrandPrefixedUuidV4<"evidence">, WakeflowBrandPrefixedUuidV4<"evidence">, WakeflowBrandPrefixedUuidV4<"evidence">, WakeflowBrandPrefixedUuidV4<"evidence">, WakeflowBrandPrefixedUuidV4<"evidence">, WakeflowBrandPrefixedUuidV4<"evidence">, WakeflowBrandPrefixedUuidV4<"evidence">, WakeflowBrandPrefixedUuidV4<"evidence">, WakeflowBrandPrefixedUuidV4<"evidence">, WakeflowBrandPrefixedUuidV4<"evidence">, WakeflowBrandPrefixedUuidV4<"evidence">]|[WakeflowBrandPrefixedUuidV4<"evidence">, WakeflowBrandPrefixedUuidV4<"evidence">, WakeflowBrandPrefixedUuidV4<"evidence">, WakeflowBrandPrefixedUuidV4<"evidence">, WakeflowBrandPrefixedUuidV4<"evidence">, WakeflowBrandPrefixedUuidV4<"evidence">, WakeflowBrandPrefixedUuidV4<"evidence">, WakeflowBrandPrefixedUuidV4<"evidence">, WakeflowBrandPrefixedUuidV4<"evidence">, WakeflowBrandPrefixedUuidV4<"evidence">, WakeflowBrandPrefixedUuidV4<"evidence">, WakeflowBrandPrefixedUuidV4<"evidence">, WakeflowBrandPrefixedUuidV4<"evidence">, WakeflowBrandPrefixedUuidV4<"evidence">]|[WakeflowBrandPrefixedUuidV4<"evidence">, WakeflowBrandPrefixedUuidV4<"evidence">, WakeflowBrandPrefixedUuidV4<"evidence">, WakeflowBrandPrefixedUuidV4<"evidence">, WakeflowBrandPrefixedUuidV4<"evidence">, WakeflowBrandPrefixedUuidV4<"evidence">, WakeflowBrandPrefixedUuidV4<"evidence">, WakeflowBrandPrefixedUuidV4<"evidence">, WakeflowBrandPrefixedUuidV4<"evidence">, WakeflowBrandPrefixedUuidV4<"evidence">, WakeflowBrandPrefixedUuidV4<"evidence">, WakeflowBrandPrefixedUuidV4<"evidence">, WakeflowBrandPrefixedUuidV4<"evidence">, WakeflowBrandPrefixedUuidV4<"evidence">, WakeflowBrandPrefixedUuidV4<"evidence">]|[WakeflowBrandPrefixedUuidV4<"evidence">, WakeflowBrandPrefixedUuidV4<"evidence">, WakeflowBrandPrefixedUuidV4<"evidence">, WakeflowBrandPrefixedUuidV4<"evidence">, WakeflowBrandPrefixedUuidV4<"evidence">, WakeflowBrandPrefixedUuidV4<"evidence">, WakeflowBrandPrefixedUuidV4<"evidence">, WakeflowBrandPrefixedUuidV4<"evidence">, WakeflowBrandPrefixedUuidV4<"evidence">, WakeflowBrandPrefixedUuidV4<"evidence">, WakeflowBrandPrefixedUuidV4<"evidence">, WakeflowBrandPrefixedUuidV4<"evidence">, WakeflowBrandPrefixedUuidV4<"evidence">, WakeflowBrandPrefixedUuidV4<"evidence">, WakeflowBrandPrefixedUuidV4<"evidence">, WakeflowBrandPrefixedUuidV4<"evidence">]
}
export interface Reviewed {
snapshotDigest: WakeflowSha256DigestText
reviewUnitDigest: WakeflowSha256DigestText
stateDigest: WakeflowSha256DigestText
streamRevision: number
taskPackageId: TaskPackageId
taskPackageDigest: WakeflowSha256DigestText
targetResultId: TargetResultId
targetResultDigest: WakeflowSha256DigestText
targetResultOutcome: ("completed" | "blocked" | "needs-review")
targetResultReportedAt: WakeflowUtcInstantText
}
export interface Assessment {
requirementAlignment: ("aligned" | "mismatch" | "unresolved")
implementationQuality: ("satisfactory" | "defective" | "unverified")
}
export interface IndependentCheck {
checkId: Token
method: HumanText
outcome: ("passed" | "failed" | "inconclusive")
observation: HumanText
/**
 * @minItems 1
 * @maxItems 32
 */
anchorIds?: [Token, ...(Token)[]]
establishedBy?: ("own-run" | "reported-runs" | "reading")
}
export interface Escalation {
issue: string
/**
 * @maxItems 16
 */
requirementRefs: []|[{
recordDigest: WakeflowSha256DigestText
sectionAnchor: string
}]|[{
recordDigest: WakeflowSha256DigestText
sectionAnchor: string
}, {
recordDigest: WakeflowSha256DigestText
sectionAnchor: string
}]|[{
recordDigest: WakeflowSha256DigestText
sectionAnchor: string
}, {
recordDigest: WakeflowSha256DigestText
sectionAnchor: string
}, {
recordDigest: WakeflowSha256DigestText
sectionAnchor: string
}]|[{
recordDigest: WakeflowSha256DigestText
sectionAnchor: string
}, {
recordDigest: WakeflowSha256DigestText
sectionAnchor: string
}, {
recordDigest: WakeflowSha256DigestText
sectionAnchor: string
}, {
recordDigest: WakeflowSha256DigestText
sectionAnchor: string
}]|[{
recordDigest: WakeflowSha256DigestText
sectionAnchor: string
}, {
recordDigest: WakeflowSha256DigestText
sectionAnchor: string
}, {
recordDigest: WakeflowSha256DigestText
sectionAnchor: string
}, {
recordDigest: WakeflowSha256DigestText
sectionAnchor: string
}, {
recordDigest: WakeflowSha256DigestText
sectionAnchor: string
}]|[{
recordDigest: WakeflowSha256DigestText
sectionAnchor: string
}, {
recordDigest: WakeflowSha256DigestText
sectionAnchor: string
}, {
recordDigest: WakeflowSha256DigestText
sectionAnchor: string
}, {
recordDigest: WakeflowSha256DigestText
sectionAnchor: string
}, {
recordDigest: WakeflowSha256DigestText
sectionAnchor: string
}, {
recordDigest: WakeflowSha256DigestText
sectionAnchor: string
}]|[{
recordDigest: WakeflowSha256DigestText
sectionAnchor: string
}, {
recordDigest: WakeflowSha256DigestText
sectionAnchor: string
}, {
recordDigest: WakeflowSha256DigestText
sectionAnchor: string
}, {
recordDigest: WakeflowSha256DigestText
sectionAnchor: string
}, {
recordDigest: WakeflowSha256DigestText
sectionAnchor: string
}, {
recordDigest: WakeflowSha256DigestText
sectionAnchor: string
}, {
recordDigest: WakeflowSha256DigestText
sectionAnchor: string
}]|[{
recordDigest: WakeflowSha256DigestText
sectionAnchor: string
}, {
recordDigest: WakeflowSha256DigestText
sectionAnchor: string
}, {
recordDigest: WakeflowSha256DigestText
sectionAnchor: string
}, {
recordDigest: WakeflowSha256DigestText
sectionAnchor: string
}, {
recordDigest: WakeflowSha256DigestText
sectionAnchor: string
}, {
recordDigest: WakeflowSha256DigestText
sectionAnchor: string
}, {
recordDigest: WakeflowSha256DigestText
sectionAnchor: string
}, {
recordDigest: WakeflowSha256DigestText
sectionAnchor: string
}]|[{
recordDigest: WakeflowSha256DigestText
sectionAnchor: string
}, {
recordDigest: WakeflowSha256DigestText
sectionAnchor: string
}, {
recordDigest: WakeflowSha256DigestText
sectionAnchor: string
}, {
recordDigest: WakeflowSha256DigestText
sectionAnchor: string
}, {
recordDigest: WakeflowSha256DigestText
sectionAnchor: string
}, {
recordDigest: WakeflowSha256DigestText
sectionAnchor: string
}, {
recordDigest: WakeflowSha256DigestText
sectionAnchor: string
}, {
recordDigest: WakeflowSha256DigestText
sectionAnchor: string
}, {
recordDigest: WakeflowSha256DigestText
sectionAnchor: string
}]|[{
recordDigest: WakeflowSha256DigestText
sectionAnchor: string
}, {
recordDigest: WakeflowSha256DigestText
sectionAnchor: string
}, {
recordDigest: WakeflowSha256DigestText
sectionAnchor: string
}, {
recordDigest: WakeflowSha256DigestText
sectionAnchor: string
}, {
recordDigest: WakeflowSha256DigestText
sectionAnchor: string
}, {
recordDigest: WakeflowSha256DigestText
sectionAnchor: string
}, {
recordDigest: WakeflowSha256DigestText
sectionAnchor: string
}, {
recordDigest: WakeflowSha256DigestText
sectionAnchor: string
}, {
recordDigest: WakeflowSha256DigestText
sectionAnchor: string
}, {
recordDigest: WakeflowSha256DigestText
sectionAnchor: string
}]|[{
recordDigest: WakeflowSha256DigestText
sectionAnchor: string
}, {
recordDigest: WakeflowSha256DigestText
sectionAnchor: string
}, {
recordDigest: WakeflowSha256DigestText
sectionAnchor: string
}, {
recordDigest: WakeflowSha256DigestText
sectionAnchor: string
}, {
recordDigest: WakeflowSha256DigestText
sectionAnchor: string
}, {
recordDigest: WakeflowSha256DigestText
sectionAnchor: string
}, {
recordDigest: WakeflowSha256DigestText
sectionAnchor: string
}, {
recordDigest: WakeflowSha256DigestText
sectionAnchor: string
}, {
recordDigest: WakeflowSha256DigestText
sectionAnchor: string
}, {
recordDigest: WakeflowSha256DigestText
sectionAnchor: string
}, {
recordDigest: WakeflowSha256DigestText
sectionAnchor: string
}]|[{
recordDigest: WakeflowSha256DigestText
sectionAnchor: string
}, {
recordDigest: WakeflowSha256DigestText
sectionAnchor: string
}, {
recordDigest: WakeflowSha256DigestText
sectionAnchor: string
}, {
recordDigest: WakeflowSha256DigestText
sectionAnchor: string
}, {
recordDigest: WakeflowSha256DigestText
sectionAnchor: string
}, {
recordDigest: WakeflowSha256DigestText
sectionAnchor: string
}, {
recordDigest: WakeflowSha256DigestText
sectionAnchor: string
}, {
recordDigest: WakeflowSha256DigestText
sectionAnchor: string
}, {
recordDigest: WakeflowSha256DigestText
sectionAnchor: string
}, {
recordDigest: WakeflowSha256DigestText
sectionAnchor: string
}, {
recordDigest: WakeflowSha256DigestText
sectionAnchor: string
}, {
recordDigest: WakeflowSha256DigestText
sectionAnchor: string
}]|[{
recordDigest: WakeflowSha256DigestText
sectionAnchor: string
}, {
recordDigest: WakeflowSha256DigestText
sectionAnchor: string
}, {
recordDigest: WakeflowSha256DigestText
sectionAnchor: string
}, {
recordDigest: WakeflowSha256DigestText
sectionAnchor: string
}, {
recordDigest: WakeflowSha256DigestText
sectionAnchor: string
}, {
recordDigest: WakeflowSha256DigestText
sectionAnchor: string
}, {
recordDigest: WakeflowSha256DigestText
sectionAnchor: string
}, {
recordDigest: WakeflowSha256DigestText
sectionAnchor: string
}, {
recordDigest: WakeflowSha256DigestText
sectionAnchor: string
}, {
recordDigest: WakeflowSha256DigestText
sectionAnchor: string
}, {
recordDigest: WakeflowSha256DigestText
sectionAnchor: string
}, {
recordDigest: WakeflowSha256DigestText
sectionAnchor: string
}, {
recordDigest: WakeflowSha256DigestText
sectionAnchor: string
}]|[{
recordDigest: WakeflowSha256DigestText
sectionAnchor: string
}, {
recordDigest: WakeflowSha256DigestText
sectionAnchor: string
}, {
recordDigest: WakeflowSha256DigestText
sectionAnchor: string
}, {
recordDigest: WakeflowSha256DigestText
sectionAnchor: string
}, {
recordDigest: WakeflowSha256DigestText
sectionAnchor: string
}, {
recordDigest: WakeflowSha256DigestText
sectionAnchor: string
}, {
recordDigest: WakeflowSha256DigestText
sectionAnchor: string
}, {
recordDigest: WakeflowSha256DigestText
sectionAnchor: string
}, {
recordDigest: WakeflowSha256DigestText
sectionAnchor: string
}, {
recordDigest: WakeflowSha256DigestText
sectionAnchor: string
}, {
recordDigest: WakeflowSha256DigestText
sectionAnchor: string
}, {
recordDigest: WakeflowSha256DigestText
sectionAnchor: string
}, {
recordDigest: WakeflowSha256DigestText
sectionAnchor: string
}, {
recordDigest: WakeflowSha256DigestText
sectionAnchor: string
}]|[{
recordDigest: WakeflowSha256DigestText
sectionAnchor: string
}, {
recordDigest: WakeflowSha256DigestText
sectionAnchor: string
}, {
recordDigest: WakeflowSha256DigestText
sectionAnchor: string
}, {
recordDigest: WakeflowSha256DigestText
sectionAnchor: string
}, {
recordDigest: WakeflowSha256DigestText
sectionAnchor: string
}, {
recordDigest: WakeflowSha256DigestText
sectionAnchor: string
}, {
recordDigest: WakeflowSha256DigestText
sectionAnchor: string
}, {
recordDigest: WakeflowSha256DigestText
sectionAnchor: string
}, {
recordDigest: WakeflowSha256DigestText
sectionAnchor: string
}, {
recordDigest: WakeflowSha256DigestText
sectionAnchor: string
}, {
recordDigest: WakeflowSha256DigestText
sectionAnchor: string
}, {
recordDigest: WakeflowSha256DigestText
sectionAnchor: string
}, {
recordDigest: WakeflowSha256DigestText
sectionAnchor: string
}, {
recordDigest: WakeflowSha256DigestText
sectionAnchor: string
}, {
recordDigest: WakeflowSha256DigestText
sectionAnchor: string
}]|[{
recordDigest: WakeflowSha256DigestText
sectionAnchor: string
}, {
recordDigest: WakeflowSha256DigestText
sectionAnchor: string
}, {
recordDigest: WakeflowSha256DigestText
sectionAnchor: string
}, {
recordDigest: WakeflowSha256DigestText
sectionAnchor: string
}, {
recordDigest: WakeflowSha256DigestText
sectionAnchor: string
}, {
recordDigest: WakeflowSha256DigestText
sectionAnchor: string
}, {
recordDigest: WakeflowSha256DigestText
sectionAnchor: string
}, {
recordDigest: WakeflowSha256DigestText
sectionAnchor: string
}, {
recordDigest: WakeflowSha256DigestText
sectionAnchor: string
}, {
recordDigest: WakeflowSha256DigestText
sectionAnchor: string
}, {
recordDigest: WakeflowSha256DigestText
sectionAnchor: string
}, {
recordDigest: WakeflowSha256DigestText
sectionAnchor: string
}, {
recordDigest: WakeflowSha256DigestText
sectionAnchor: string
}, {
recordDigest: WakeflowSha256DigestText
sectionAnchor: string
}, {
recordDigest: WakeflowSha256DigestText
sectionAnchor: string
}, {
recordDigest: WakeflowSha256DigestText
sectionAnchor: string
}]
/**
 * @maxItems 16
 */
evidence: []|[{
kind: ("target-result" | "review-decision" | "managed-evidence" | "host-effect")
id: string
digest: WakeflowSha256DigestText
}]|[{
kind: ("target-result" | "review-decision" | "managed-evidence" | "host-effect")
id: string
digest: WakeflowSha256DigestText
}, {
kind: ("target-result" | "review-decision" | "managed-evidence" | "host-effect")
id: string
digest: WakeflowSha256DigestText
}]|[{
kind: ("target-result" | "review-decision" | "managed-evidence" | "host-effect")
id: string
digest: WakeflowSha256DigestText
}, {
kind: ("target-result" | "review-decision" | "managed-evidence" | "host-effect")
id: string
digest: WakeflowSha256DigestText
}, {
kind: ("target-result" | "review-decision" | "managed-evidence" | "host-effect")
id: string
digest: WakeflowSha256DigestText
}]|[{
kind: ("target-result" | "review-decision" | "managed-evidence" | "host-effect")
id: string
digest: WakeflowSha256DigestText
}, {
kind: ("target-result" | "review-decision" | "managed-evidence" | "host-effect")
id: string
digest: WakeflowSha256DigestText
}, {
kind: ("target-result" | "review-decision" | "managed-evidence" | "host-effect")
id: string
digest: WakeflowSha256DigestText
}, {
kind: ("target-result" | "review-decision" | "managed-evidence" | "host-effect")
id: string
digest: WakeflowSha256DigestText
}]|[{
kind: ("target-result" | "review-decision" | "managed-evidence" | "host-effect")
id: string
digest: WakeflowSha256DigestText
}, {
kind: ("target-result" | "review-decision" | "managed-evidence" | "host-effect")
id: string
digest: WakeflowSha256DigestText
}, {
kind: ("target-result" | "review-decision" | "managed-evidence" | "host-effect")
id: string
digest: WakeflowSha256DigestText
}, {
kind: ("target-result" | "review-decision" | "managed-evidence" | "host-effect")
id: string
digest: WakeflowSha256DigestText
}, {
kind: ("target-result" | "review-decision" | "managed-evidence" | "host-effect")
id: string
digest: WakeflowSha256DigestText
}]|[{
kind: ("target-result" | "review-decision" | "managed-evidence" | "host-effect")
id: string
digest: WakeflowSha256DigestText
}, {
kind: ("target-result" | "review-decision" | "managed-evidence" | "host-effect")
id: string
digest: WakeflowSha256DigestText
}, {
kind: ("target-result" | "review-decision" | "managed-evidence" | "host-effect")
id: string
digest: WakeflowSha256DigestText
}, {
kind: ("target-result" | "review-decision" | "managed-evidence" | "host-effect")
id: string
digest: WakeflowSha256DigestText
}, {
kind: ("target-result" | "review-decision" | "managed-evidence" | "host-effect")
id: string
digest: WakeflowSha256DigestText
}, {
kind: ("target-result" | "review-decision" | "managed-evidence" | "host-effect")
id: string
digest: WakeflowSha256DigestText
}]|[{
kind: ("target-result" | "review-decision" | "managed-evidence" | "host-effect")
id: string
digest: WakeflowSha256DigestText
}, {
kind: ("target-result" | "review-decision" | "managed-evidence" | "host-effect")
id: string
digest: WakeflowSha256DigestText
}, {
kind: ("target-result" | "review-decision" | "managed-evidence" | "host-effect")
id: string
digest: WakeflowSha256DigestText
}, {
kind: ("target-result" | "review-decision" | "managed-evidence" | "host-effect")
id: string
digest: WakeflowSha256DigestText
}, {
kind: ("target-result" | "review-decision" | "managed-evidence" | "host-effect")
id: string
digest: WakeflowSha256DigestText
}, {
kind: ("target-result" | "review-decision" | "managed-evidence" | "host-effect")
id: string
digest: WakeflowSha256DigestText
}, {
kind: ("target-result" | "review-decision" | "managed-evidence" | "host-effect")
id: string
digest: WakeflowSha256DigestText
}]|[{
kind: ("target-result" | "review-decision" | "managed-evidence" | "host-effect")
id: string
digest: WakeflowSha256DigestText
}, {
kind: ("target-result" | "review-decision" | "managed-evidence" | "host-effect")
id: string
digest: WakeflowSha256DigestText
}, {
kind: ("target-result" | "review-decision" | "managed-evidence" | "host-effect")
id: string
digest: WakeflowSha256DigestText
}, {
kind: ("target-result" | "review-decision" | "managed-evidence" | "host-effect")
id: string
digest: WakeflowSha256DigestText
}, {
kind: ("target-result" | "review-decision" | "managed-evidence" | "host-effect")
id: string
digest: WakeflowSha256DigestText
}, {
kind: ("target-result" | "review-decision" | "managed-evidence" | "host-effect")
id: string
digest: WakeflowSha256DigestText
}, {
kind: ("target-result" | "review-decision" | "managed-evidence" | "host-effect")
id: string
digest: WakeflowSha256DigestText
}, {
kind: ("target-result" | "review-decision" | "managed-evidence" | "host-effect")
id: string
digest: WakeflowSha256DigestText
}]|[{
kind: ("target-result" | "review-decision" | "managed-evidence" | "host-effect")
id: string
digest: WakeflowSha256DigestText
}, {
kind: ("target-result" | "review-decision" | "managed-evidence" | "host-effect")
id: string
digest: WakeflowSha256DigestText
}, {
kind: ("target-result" | "review-decision" | "managed-evidence" | "host-effect")
id: string
digest: WakeflowSha256DigestText
}, {
kind: ("target-result" | "review-decision" | "managed-evidence" | "host-effect")
id: string
digest: WakeflowSha256DigestText
}, {
kind: ("target-result" | "review-decision" | "managed-evidence" | "host-effect")
id: string
digest: WakeflowSha256DigestText
}, {
kind: ("target-result" | "review-decision" | "managed-evidence" | "host-effect")
id: string
digest: WakeflowSha256DigestText
}, {
kind: ("target-result" | "review-decision" | "managed-evidence" | "host-effect")
id: string
digest: WakeflowSha256DigestText
}, {
kind: ("target-result" | "review-decision" | "managed-evidence" | "host-effect")
id: string
digest: WakeflowSha256DigestText
}, {
kind: ("target-result" | "review-decision" | "managed-evidence" | "host-effect")
id: string
digest: WakeflowSha256DigestText
}]|[{
kind: ("target-result" | "review-decision" | "managed-evidence" | "host-effect")
id: string
digest: WakeflowSha256DigestText
}, {
kind: ("target-result" | "review-decision" | "managed-evidence" | "host-effect")
id: string
digest: WakeflowSha256DigestText
}, {
kind: ("target-result" | "review-decision" | "managed-evidence" | "host-effect")
id: string
digest: WakeflowSha256DigestText
}, {
kind: ("target-result" | "review-decision" | "managed-evidence" | "host-effect")
id: string
digest: WakeflowSha256DigestText
}, {
kind: ("target-result" | "review-decision" | "managed-evidence" | "host-effect")
id: string
digest: WakeflowSha256DigestText
}, {
kind: ("target-result" | "review-decision" | "managed-evidence" | "host-effect")
id: string
digest: WakeflowSha256DigestText
}, {
kind: ("target-result" | "review-decision" | "managed-evidence" | "host-effect")
id: string
digest: WakeflowSha256DigestText
}, {
kind: ("target-result" | "review-decision" | "managed-evidence" | "host-effect")
id: string
digest: WakeflowSha256DigestText
}, {
kind: ("target-result" | "review-decision" | "managed-evidence" | "host-effect")
id: string
digest: WakeflowSha256DigestText
}, {
kind: ("target-result" | "review-decision" | "managed-evidence" | "host-effect")
id: string
digest: WakeflowSha256DigestText
}]|[{
kind: ("target-result" | "review-decision" | "managed-evidence" | "host-effect")
id: string
digest: WakeflowSha256DigestText
}, {
kind: ("target-result" | "review-decision" | "managed-evidence" | "host-effect")
id: string
digest: WakeflowSha256DigestText
}, {
kind: ("target-result" | "review-decision" | "managed-evidence" | "host-effect")
id: string
digest: WakeflowSha256DigestText
}, {
kind: ("target-result" | "review-decision" | "managed-evidence" | "host-effect")
id: string
digest: WakeflowSha256DigestText
}, {
kind: ("target-result" | "review-decision" | "managed-evidence" | "host-effect")
id: string
digest: WakeflowSha256DigestText
}, {
kind: ("target-result" | "review-decision" | "managed-evidence" | "host-effect")
id: string
digest: WakeflowSha256DigestText
}, {
kind: ("target-result" | "review-decision" | "managed-evidence" | "host-effect")
id: string
digest: WakeflowSha256DigestText
}, {
kind: ("target-result" | "review-decision" | "managed-evidence" | "host-effect")
id: string
digest: WakeflowSha256DigestText
}, {
kind: ("target-result" | "review-decision" | "managed-evidence" | "host-effect")
id: string
digest: WakeflowSha256DigestText
}, {
kind: ("target-result" | "review-decision" | "managed-evidence" | "host-effect")
id: string
digest: WakeflowSha256DigestText
}, {
kind: ("target-result" | "review-decision" | "managed-evidence" | "host-effect")
id: string
digest: WakeflowSha256DigestText
}]|[{
kind: ("target-result" | "review-decision" | "managed-evidence" | "host-effect")
id: string
digest: WakeflowSha256DigestText
}, {
kind: ("target-result" | "review-decision" | "managed-evidence" | "host-effect")
id: string
digest: WakeflowSha256DigestText
}, {
kind: ("target-result" | "review-decision" | "managed-evidence" | "host-effect")
id: string
digest: WakeflowSha256DigestText
}, {
kind: ("target-result" | "review-decision" | "managed-evidence" | "host-effect")
id: string
digest: WakeflowSha256DigestText
}, {
kind: ("target-result" | "review-decision" | "managed-evidence" | "host-effect")
id: string
digest: WakeflowSha256DigestText
}, {
kind: ("target-result" | "review-decision" | "managed-evidence" | "host-effect")
id: string
digest: WakeflowSha256DigestText
}, {
kind: ("target-result" | "review-decision" | "managed-evidence" | "host-effect")
id: string
digest: WakeflowSha256DigestText
}, {
kind: ("target-result" | "review-decision" | "managed-evidence" | "host-effect")
id: string
digest: WakeflowSha256DigestText
}, {
kind: ("target-result" | "review-decision" | "managed-evidence" | "host-effect")
id: string
digest: WakeflowSha256DigestText
}, {
kind: ("target-result" | "review-decision" | "managed-evidence" | "host-effect")
id: string
digest: WakeflowSha256DigestText
}, {
kind: ("target-result" | "review-decision" | "managed-evidence" | "host-effect")
id: string
digest: WakeflowSha256DigestText
}, {
kind: ("target-result" | "review-decision" | "managed-evidence" | "host-effect")
id: string
digest: WakeflowSha256DigestText
}]|[{
kind: ("target-result" | "review-decision" | "managed-evidence" | "host-effect")
id: string
digest: WakeflowSha256DigestText
}, {
kind: ("target-result" | "review-decision" | "managed-evidence" | "host-effect")
id: string
digest: WakeflowSha256DigestText
}, {
kind: ("target-result" | "review-decision" | "managed-evidence" | "host-effect")
id: string
digest: WakeflowSha256DigestText
}, {
kind: ("target-result" | "review-decision" | "managed-evidence" | "host-effect")
id: string
digest: WakeflowSha256DigestText
}, {
kind: ("target-result" | "review-decision" | "managed-evidence" | "host-effect")
id: string
digest: WakeflowSha256DigestText
}, {
kind: ("target-result" | "review-decision" | "managed-evidence" | "host-effect")
id: string
digest: WakeflowSha256DigestText
}, {
kind: ("target-result" | "review-decision" | "managed-evidence" | "host-effect")
id: string
digest: WakeflowSha256DigestText
}, {
kind: ("target-result" | "review-decision" | "managed-evidence" | "host-effect")
id: string
digest: WakeflowSha256DigestText
}, {
kind: ("target-result" | "review-decision" | "managed-evidence" | "host-effect")
id: string
digest: WakeflowSha256DigestText
}, {
kind: ("target-result" | "review-decision" | "managed-evidence" | "host-effect")
id: string
digest: WakeflowSha256DigestText
}, {
kind: ("target-result" | "review-decision" | "managed-evidence" | "host-effect")
id: string
digest: WakeflowSha256DigestText
}, {
kind: ("target-result" | "review-decision" | "managed-evidence" | "host-effect")
id: string
digest: WakeflowSha256DigestText
}, {
kind: ("target-result" | "review-decision" | "managed-evidence" | "host-effect")
id: string
digest: WakeflowSha256DigestText
}]|[{
kind: ("target-result" | "review-decision" | "managed-evidence" | "host-effect")
id: string
digest: WakeflowSha256DigestText
}, {
kind: ("target-result" | "review-decision" | "managed-evidence" | "host-effect")
id: string
digest: WakeflowSha256DigestText
}, {
kind: ("target-result" | "review-decision" | "managed-evidence" | "host-effect")
id: string
digest: WakeflowSha256DigestText
}, {
kind: ("target-result" | "review-decision" | "managed-evidence" | "host-effect")
id: string
digest: WakeflowSha256DigestText
}, {
kind: ("target-result" | "review-decision" | "managed-evidence" | "host-effect")
id: string
digest: WakeflowSha256DigestText
}, {
kind: ("target-result" | "review-decision" | "managed-evidence" | "host-effect")
id: string
digest: WakeflowSha256DigestText
}, {
kind: ("target-result" | "review-decision" | "managed-evidence" | "host-effect")
id: string
digest: WakeflowSha256DigestText
}, {
kind: ("target-result" | "review-decision" | "managed-evidence" | "host-effect")
id: string
digest: WakeflowSha256DigestText
}, {
kind: ("target-result" | "review-decision" | "managed-evidence" | "host-effect")
id: string
digest: WakeflowSha256DigestText
}, {
kind: ("target-result" | "review-decision" | "managed-evidence" | "host-effect")
id: string
digest: WakeflowSha256DigestText
}, {
kind: ("target-result" | "review-decision" | "managed-evidence" | "host-effect")
id: string
digest: WakeflowSha256DigestText
}, {
kind: ("target-result" | "review-decision" | "managed-evidence" | "host-effect")
id: string
digest: WakeflowSha256DigestText
}, {
kind: ("target-result" | "review-decision" | "managed-evidence" | "host-effect")
id: string
digest: WakeflowSha256DigestText
}, {
kind: ("target-result" | "review-decision" | "managed-evidence" | "host-effect")
id: string
digest: WakeflowSha256DigestText
}]|[{
kind: ("target-result" | "review-decision" | "managed-evidence" | "host-effect")
id: string
digest: WakeflowSha256DigestText
}, {
kind: ("target-result" | "review-decision" | "managed-evidence" | "host-effect")
id: string
digest: WakeflowSha256DigestText
}, {
kind: ("target-result" | "review-decision" | "managed-evidence" | "host-effect")
id: string
digest: WakeflowSha256DigestText
}, {
kind: ("target-result" | "review-decision" | "managed-evidence" | "host-effect")
id: string
digest: WakeflowSha256DigestText
}, {
kind: ("target-result" | "review-decision" | "managed-evidence" | "host-effect")
id: string
digest: WakeflowSha256DigestText
}, {
kind: ("target-result" | "review-decision" | "managed-evidence" | "host-effect")
id: string
digest: WakeflowSha256DigestText
}, {
kind: ("target-result" | "review-decision" | "managed-evidence" | "host-effect")
id: string
digest: WakeflowSha256DigestText
}, {
kind: ("target-result" | "review-decision" | "managed-evidence" | "host-effect")
id: string
digest: WakeflowSha256DigestText
}, {
kind: ("target-result" | "review-decision" | "managed-evidence" | "host-effect")
id: string
digest: WakeflowSha256DigestText
}, {
kind: ("target-result" | "review-decision" | "managed-evidence" | "host-effect")
id: string
digest: WakeflowSha256DigestText
}, {
kind: ("target-result" | "review-decision" | "managed-evidence" | "host-effect")
id: string
digest: WakeflowSha256DigestText
}, {
kind: ("target-result" | "review-decision" | "managed-evidence" | "host-effect")
id: string
digest: WakeflowSha256DigestText
}, {
kind: ("target-result" | "review-decision" | "managed-evidence" | "host-effect")
id: string
digest: WakeflowSha256DigestText
}, {
kind: ("target-result" | "review-decision" | "managed-evidence" | "host-effect")
id: string
digest: WakeflowSha256DigestText
}, {
kind: ("target-result" | "review-decision" | "managed-evidence" | "host-effect")
id: string
digest: WakeflowSha256DigestText
}]|[{
kind: ("target-result" | "review-decision" | "managed-evidence" | "host-effect")
id: string
digest: WakeflowSha256DigestText
}, {
kind: ("target-result" | "review-decision" | "managed-evidence" | "host-effect")
id: string
digest: WakeflowSha256DigestText
}, {
kind: ("target-result" | "review-decision" | "managed-evidence" | "host-effect")
id: string
digest: WakeflowSha256DigestText
}, {
kind: ("target-result" | "review-decision" | "managed-evidence" | "host-effect")
id: string
digest: WakeflowSha256DigestText
}, {
kind: ("target-result" | "review-decision" | "managed-evidence" | "host-effect")
id: string
digest: WakeflowSha256DigestText
}, {
kind: ("target-result" | "review-decision" | "managed-evidence" | "host-effect")
id: string
digest: WakeflowSha256DigestText
}, {
kind: ("target-result" | "review-decision" | "managed-evidence" | "host-effect")
id: string
digest: WakeflowSha256DigestText
}, {
kind: ("target-result" | "review-decision" | "managed-evidence" | "host-effect")
id: string
digest: WakeflowSha256DigestText
}, {
kind: ("target-result" | "review-decision" | "managed-evidence" | "host-effect")
id: string
digest: WakeflowSha256DigestText
}, {
kind: ("target-result" | "review-decision" | "managed-evidence" | "host-effect")
id: string
digest: WakeflowSha256DigestText
}, {
kind: ("target-result" | "review-decision" | "managed-evidence" | "host-effect")
id: string
digest: WakeflowSha256DigestText
}, {
kind: ("target-result" | "review-decision" | "managed-evidence" | "host-effect")
id: string
digest: WakeflowSha256DigestText
}, {
kind: ("target-result" | "review-decision" | "managed-evidence" | "host-effect")
id: string
digest: WakeflowSha256DigestText
}, {
kind: ("target-result" | "review-decision" | "managed-evidence" | "host-effect")
id: string
digest: WakeflowSha256DigestText
}, {
kind: ("target-result" | "review-decision" | "managed-evidence" | "host-effect")
id: string
digest: WakeflowSha256DigestText
}, {
kind: ("target-result" | "review-decision" | "managed-evidence" | "host-effect")
id: string
digest: WakeflowSha256DigestText
}]
/**
 * @minItems 1
 * @maxItems 4
 */
options: [{
option: string
impact: string
}]|[{
option: string
impact: string
}, {
option: string
impact: string
}]|[{
option: string
impact: string
}, {
option: string
impact: string
}, {
option: string
impact: string
}]|[{
option: string
impact: string
}, {
option: string
impact: string
}, {
option: string
impact: string
}, {
option: string
impact: string
}]
recommendation: string
}
export interface Resumption {
previousDecisionId: TargetReviewDecisionId
basis: ({
kind: "condition-cleared"
userAnswer?: string
} | {
kind: "decision-recorded"
escalationEventId: DemandEventId
})
summary: HumanText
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
export const WAKEFLOW_CONTROLLER_IMPLEMENTATION_REVIEW_DECISION_SCHEMA = restoreGeneratedSchema("{\"$schema\":\"https://json-schema.org/draft/2020-12/schema\",\"$id\":\"urn:wakeflow:governance:review:controller-implementation-review-decision:v1\",\"x-wakeflow-runtime-export\":\"WAKEFLOW_CONTROLLER_IMPLEMENTATION_REVIEW_DECISION_SCHEMA\",\"title\":\"WakeflowControllerImplementationReviewDecision\",\"description\":\"Controller基于精确Result Review Snapshot作出的单implementation Target审查决定：accept、rework、blocked 或 escalate（ADR-0012 D5）；1.4.8 起可带五个可选的判断事实成员。\",\"$comment\":\"本记录保存Controller的独立审查陈述和精确并发基线；accept 要求结果 completed，或结果为 needs-review 且 anchorEvidence 把每个锚点绑定到受管证据（§13.121 D7），并要求锚点全映射与目标会话完成证据；非 accept 决定的 anchorEvidence 必须为 null；escalate 携带给用户的问题、需求引用、证据、备选方案与建议并附带 Demand 升级事件；blocked 与 escalated 之后的新决定携带 resumption。callbackLanding 与 targetCompletion 由 Wakeflow 从 hook 记录派生。1.4.8 的可选成员没写就是缺席，从不为 null（存量决定的摘要与评审单元摘要因此不变）：independentChecks[] 上的 anchorIds（这条检查核的是任务包里的哪些验收锚点；是否属于该任务包由切片核对）与 establishedBy（own-run、reported-runs、reading）；waitingOn 只属于 blocked（等使用者时带问题原文，等别的条件时只有 party）；resumption.basis 为 condition-cleared 时可带 userAnswer（使用者的原话，至多 1024，ADR-0020 决定 4 的补记）；delegatedItems 是这次决定所依的源需求里交给 Controller 直接决定的条目 cd-N（是否存在由切片核对）。\",\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"kind\",\"schemaVersion\",\"targetReviewDecisionId\",\"programId\",\"demandId\",\"targetTaskId\",\"controllerWindowId\",\"reviewed\",\"decision\",\"assessment\",\"independentChecks\",\"rationale\",\"blockingReasons\",\"residualRisks\",\"escalation\",\"resumption\",\"callbackLanding\",\"targetCompletion\",\"decidedAt\",\"decisionDigest\"],\"properties\":{\"anchorEvidence\":{\"oneOf\":[{\"type\":\"null\"},{\"type\":\"array\",\"minItems\":1,\"maxItems\":64,\"items\":{\"$ref\":\"#/$defs/anchorEvidence\"}}]},\"kind\":{\"const\":\"WakeflowControllerImplementationReviewDecision\"},\"schemaVersion\":{\"const\":1},\"targetReviewDecisionId\":{\"$ref\":\"#/$defs/targetReviewDecisionId\"},\"programId\":{\"$ref\":\"urn:wakeflow:governance:tasking:task-package:v1#/properties/programId\"},\"demandId\":{\"$ref\":\"urn:wakeflow:governance:tasking:task-package:v1#/properties/demandId\"},\"targetTaskId\":{\"$ref\":\"urn:wakeflow:governance:tasking:task-package:v1#/properties/targetTaskId\"},\"controllerWindowId\":{\"$ref\":\"urn:wakeflow:governance:tasking:task-package:v1#/$defs/windowId\"},\"reviewed\":{\"$ref\":\"#/$defs/reviewed\"},\"decision\":{\"enum\":[\"accept\",\"rework\",\"blocked\",\"escalate\"]},\"assessment\":{\"$ref\":\"#/$defs/assessment\"},\"independentChecks\":{\"type\":\"array\",\"minItems\":1,\"maxItems\":32,\"items\":{\"$ref\":\"#/$defs/independentCheck\"}},\"rationale\":{\"$ref\":\"#/$defs/humanText\"},\"blockingReasons\":{\"$ref\":\"#/$defs/textList\"},\"residualRisks\":{\"$ref\":\"#/$defs/textList\"},\"decidedAt\":{\"$ref\":\"urn:wakeflow:foundation:time:utc-instant:v1\"},\"decisionDigest\":{\"$ref\":\"urn:wakeflow:foundation:crypto:sha256-digest:v1\"},\"escalation\":{\"oneOf\":[{\"type\":\"null\"},{\"$ref\":\"#/$defs/escalation\"}]},\"resumption\":{\"oneOf\":[{\"type\":\"null\"},{\"$ref\":\"#/$defs/resumption\"}]},\"callbackLanding\":{\"oneOf\":[{\"type\":\"null\"},{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"recordId\",\"landedAt\"],\"properties\":{\"recordId\":{\"type\":\"string\",\"minLength\":1,\"maxLength\":256,\"pattern\":\"^[A-Za-z0-9._:-]{1,256}$\"},\"landedAt\":{\"$ref\":\"urn:wakeflow:foundation:time:utc-instant:v1\"}}}]},\"targetCompletion\":{\"oneOf\":[{\"type\":\"null\"},{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"recordId\",\"event\",\"observedAt\"],\"properties\":{\"recordId\":{\"type\":\"string\",\"minLength\":1,\"maxLength\":256,\"pattern\":\"^[A-Za-z0-9._:-]{1,256}$\"},\"event\":{\"enum\":[\"stop\",\"turn-complete\",\"session-end\"]},\"observedAt\":{\"$ref\":\"urn:wakeflow:foundation:time:utc-instant:v1\"}}}]},\"waitingOn\":{\"$ref\":\"#/$defs/waitingOn\"},\"delegatedItems\":{\"type\":\"array\",\"minItems\":1,\"maxItems\":16,\"uniqueItems\":true,\"items\":{\"type\":\"string\",\"pattern\":\"^cd-[1-9][0-9]{0,2}$\"}}},\"allOf\":[{\"if\":{\"properties\":{\"decision\":{\"const\":\"accept\"},\"reviewed\":{\"type\":\"object\",\"properties\":{\"targetResultOutcome\":{\"const\":\"needs-review\"}},\"required\":[\"targetResultOutcome\"]}},\"required\":[\"decision\",\"reviewed\"]},\"then\":{\"properties\":{\"anchorEvidence\":{\"type\":\"array\",\"minItems\":1}},\"required\":[\"anchorEvidence\"]}},{\"if\":{\"properties\":{\"decision\":{\"not\":{\"const\":\"accept\"}}},\"required\":[\"decision\"]},\"then\":{\"properties\":{\"anchorEvidence\":{\"type\":\"null\"}}}},{\"if\":{\"properties\":{\"decision\":{\"const\":\"accept\"}},\"required\":[\"decision\"]},\"then\":{\"properties\":{\"reviewed\":{\"type\":\"object\",\"properties\":{\"targetResultOutcome\":{\"enum\":[\"completed\",\"needs-review\"]}}},\"assessment\":{\"type\":\"object\",\"properties\":{\"requirementAlignment\":{\"const\":\"aligned\"},\"implementationQuality\":{\"const\":\"satisfactory\"}}},\"independentChecks\":{\"type\":\"array\",\"items\":{\"type\":\"object\",\"properties\":{\"outcome\":{\"const\":\"passed\"}}}},\"blockingReasons\":{\"type\":\"array\",\"maxItems\":0},\"escalation\":{\"type\":\"null\"},\"targetCompletion\":{\"type\":\"object\"}}}},{\"if\":{\"properties\":{\"decision\":{\"const\":\"rework\"}},\"required\":[\"decision\"]},\"then\":{\"properties\":{\"assessment\":{\"type\":\"object\",\"properties\":{\"requirementAlignment\":{\"const\":\"aligned\"}}},\"blockingReasons\":{\"type\":\"array\",\"maxItems\":0},\"escalation\":{\"type\":\"null\"}}}},{\"if\":{\"properties\":{\"decision\":{\"const\":\"blocked\"}},\"required\":[\"decision\"]},\"then\":{\"properties\":{\"blockingReasons\":{\"type\":\"array\",\"minItems\":1},\"escalation\":{\"type\":\"null\"}}},\"else\":{\"properties\":{\"waitingOn\":false}}},{\"if\":{\"properties\":{\"decision\":{\"const\":\"escalate\"}},\"required\":[\"decision\"]},\"then\":{\"properties\":{\"escalation\":{\"type\":\"object\"},\"assessment\":{\"type\":\"object\",\"properties\":{\"requirementAlignment\":{\"enum\":[\"mismatch\",\"unresolved\"]}}}}}}],\"$defs\":{\"anchorEvidence\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"anchorId\",\"evidenceIds\"],\"properties\":{\"anchorId\":{\"type\":\"string\",\"minLength\":1,\"maxLength\":128,\"pattern\":\"^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$\"},\"evidenceIds\":{\"type\":\"array\",\"minItems\":1,\"maxItems\":16,\"items\":{\"type\":\"string\",\"pattern\":\"^evidence_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"}}}},\"targetReviewDecisionId\":{\"type\":\"string\",\"pattern\":\"^target-review-decision_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"taskPackageId\":{\"type\":\"string\",\"pattern\":\"^task-package_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"targetResultId\":{\"type\":\"string\",\"pattern\":\"^target-result_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"reviewed\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"snapshotDigest\",\"reviewUnitDigest\",\"stateDigest\",\"streamRevision\",\"taskPackageId\",\"taskPackageDigest\",\"targetResultId\",\"targetResultDigest\",\"targetResultOutcome\",\"targetResultReportedAt\"],\"properties\":{\"snapshotDigest\":{\"$ref\":\"urn:wakeflow:foundation:crypto:sha256-digest:v1\"},\"reviewUnitDigest\":{\"$ref\":\"urn:wakeflow:foundation:crypto:sha256-digest:v1\"},\"stateDigest\":{\"$ref\":\"urn:wakeflow:foundation:crypto:sha256-digest:v1\"},\"streamRevision\":{\"type\":\"integer\",\"minimum\":1},\"taskPackageId\":{\"$ref\":\"#/$defs/taskPackageId\"},\"taskPackageDigest\":{\"$ref\":\"urn:wakeflow:foundation:crypto:sha256-digest:v1\"},\"targetResultId\":{\"$ref\":\"#/$defs/targetResultId\"},\"targetResultDigest\":{\"$ref\":\"urn:wakeflow:foundation:crypto:sha256-digest:v1\"},\"targetResultOutcome\":{\"enum\":[\"completed\",\"blocked\",\"needs-review\"]},\"targetResultReportedAt\":{\"$ref\":\"urn:wakeflow:foundation:time:utc-instant:v1\"}}},\"assessment\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"requirementAlignment\",\"implementationQuality\"],\"properties\":{\"requirementAlignment\":{\"enum\":[\"aligned\",\"mismatch\",\"unresolved\"]},\"implementationQuality\":{\"enum\":[\"satisfactory\",\"defective\",\"unverified\"]}}},\"independentCheck\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"checkId\",\"method\",\"outcome\",\"observation\"],\"properties\":{\"checkId\":{\"$ref\":\"#/$defs/token\"},\"method\":{\"$ref\":\"#/$defs/humanText\"},\"outcome\":{\"enum\":[\"passed\",\"failed\",\"inconclusive\"]},\"observation\":{\"$ref\":\"#/$defs/humanText\"},\"anchorIds\":{\"type\":\"array\",\"minItems\":1,\"maxItems\":32,\"uniqueItems\":true,\"items\":{\"$ref\":\"#/$defs/token\"}},\"establishedBy\":{\"enum\":[\"own-run\",\"reported-runs\",\"reading\"]}}},\"textList\":{\"type\":\"array\",\"maxItems\":32,\"uniqueItems\":true,\"items\":{\"$ref\":\"#/$defs/humanText\"}},\"token\":{\"type\":\"string\",\"minLength\":1,\"maxLength\":128,\"pattern\":\"^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$\"},\"humanText\":{\"type\":\"string\",\"minLength\":1,\"maxLength\":8192,\"pattern\":\"^(?!\\\\s)(?![\\\\s\\\\S]*\\\\r)(?![\\\\s\\\\S]*[\\\\u0000-\\\\u0009\\\\u000b-\\\\u001f\\\\u007f-\\\\u009f])[\\\\s\\\\S]*\\\\S$\"},\"escalation\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"issue\",\"requirementRefs\",\"evidence\",\"options\",\"recommendation\"],\"properties\":{\"issue\":{\"type\":\"string\",\"minLength\":1,\"maxLength\":8192,\"pattern\":\"^(?!\\\\s)(?![\\\\s\\\\S]*\\\\r)(?![\\\\s\\\\S]*[\\\\u0000-\\\\u0009\\\\u000b-\\\\u001f\\\\u007f-\\\\u009f])[\\\\s\\\\S]*\\\\S$\"},\"requirementRefs\":{\"type\":\"array\",\"maxItems\":16,\"items\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"recordDigest\",\"sectionAnchor\"],\"properties\":{\"recordDigest\":{\"$ref\":\"urn:wakeflow:foundation:crypto:sha256-digest:v1\"},\"sectionAnchor\":{\"type\":\"string\",\"minLength\":1,\"maxLength\":128,\"pattern\":\"^[\\\\p{L}\\\\p{N}][\\\\p{L}\\\\p{N}-]{0,127}$\"}}}},\"evidence\":{\"type\":\"array\",\"maxItems\":16,\"items\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"kind\",\"id\",\"digest\"],\"properties\":{\"kind\":{\"enum\":[\"target-result\",\"review-decision\",\"managed-evidence\",\"host-effect\"]},\"id\":{\"type\":\"string\",\"minLength\":1,\"maxLength\":128},\"digest\":{\"$ref\":\"urn:wakeflow:foundation:crypto:sha256-digest:v1\"}}}},\"options\":{\"type\":\"array\",\"minItems\":1,\"maxItems\":4,\"items\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"option\",\"impact\"],\"properties\":{\"option\":{\"type\":\"string\",\"minLength\":1,\"maxLength\":1024,\"pattern\":\"^(?!\\\\s)(?![\\\\s\\\\S]*\\\\r)(?![\\\\s\\\\S]*[\\\\u0000-\\\\u0009\\\\u000b-\\\\u001f\\\\u007f-\\\\u009f])[\\\\s\\\\S]*\\\\S$\"},\"impact\":{\"type\":\"string\",\"minLength\":1,\"maxLength\":2048,\"pattern\":\"^(?!\\\\s)(?![\\\\s\\\\S]*\\\\r)(?![\\\\s\\\\S]*[\\\\u0000-\\\\u0009\\\\u000b-\\\\u001f\\\\u007f-\\\\u009f])[\\\\s\\\\S]*\\\\S$\"}}}},\"recommendation\":{\"type\":\"string\",\"minLength\":1,\"maxLength\":4096,\"pattern\":\"^(?!\\\\s)(?![\\\\s\\\\S]*\\\\r)(?![\\\\s\\\\S]*[\\\\u0000-\\\\u0009\\\\u000b-\\\\u001f\\\\u007f-\\\\u009f])[\\\\s\\\\S]*\\\\S$\"}}},\"demandEventId\":{\"type\":\"string\",\"pattern\":\"^demand-event_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"resumption\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"previousDecisionId\",\"basis\",\"summary\"],\"properties\":{\"previousDecisionId\":{\"$ref\":\"#/$defs/targetReviewDecisionId\"},\"basis\":{\"oneOf\":[{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"kind\"],\"properties\":{\"kind\":{\"const\":\"condition-cleared\"},\"userAnswer\":{\"type\":\"string\",\"minLength\":1,\"maxLength\":1024,\"pattern\":\"^(?!\\\\s)(?![\\\\s\\\\S]*\\\\r)(?![\\\\s\\\\S]*[\\\\u0000-\\\\u0009\\\\u000b-\\\\u001f\\\\u007f-\\\\u009f])[\\\\s\\\\S]*\\\\S$\"}}},{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"kind\",\"escalationEventId\"],\"properties\":{\"kind\":{\"const\":\"decision-recorded\"},\"escalationEventId\":{\"$ref\":\"#/$defs/demandEventId\"}}}]},\"summary\":{\"$ref\":\"#/$defs/humanText\"}}},\"waitingOn\":{\"oneOf\":[{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"party\",\"question\"],\"properties\":{\"party\":{\"const\":\"user\"},\"question\":{\"$ref\":\"#/$defs/humanText\"}}},{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"party\"],\"properties\":{\"party\":{\"const\":\"condition\"}}}]}}}") as RuntimeJsonSchema<WakeflowControllerImplementationReviewDecision>;
