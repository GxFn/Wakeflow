/**
 * 此文件由 Wakeflow JSON Schema 生成，禁止手工修改。
 * Source: src/contracts/schemas/governance/review/controller-test-review-decision.schema.json
 */

import type { Sha256Digest as WakeflowBrandSha256Digest } from "../../../../foundation/crypto/sha256.js";
import type { PrefixedUuidV4 as WakeflowBrandPrefixedUuidV4 } from "../../../../foundation/identity/uuid-v4.js";
import type { RuntimeJsonSchema } from "../../../../foundation/schema/runtime-json-schema.js";

/**
 * Controller基于精确Result Review Snapshot作出的单test Target审查决定：accept、request-another-attempt（附 stepIds）、blocked 或 escalate（附分类；product-defect 走授权返工，needs-decision 走用户决策，harness-defect 点名写错的步骤、由用户在换合同与照旧之间选）；1.4.8 起可带四个可选的判断事实成员。
 */
export type WakeflowControllerTestReviewDecision = ({
kind: "WakeflowControllerTestReviewDecision"
schemaVersion: 1
targetReviewDecisionId: TargetReviewDecisionId
programId: WakeflowBrandPrefixedUuidV4<"program">
demandId: WakeflowBrandPrefixedUuidV4<"demand">
targetTaskId: WakeflowBrandPrefixedUuidV4<"target-task">
controllerWindowId: WakeflowBrandPrefixedUuidV4<"window">
reviewed: Reviewed
testExecution: TestExecution
decision: ("accept" | "request-another-attempt" | "blocked" | "escalate")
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
stepIds: (null | [StepId]|[StepId, StepId]|[StepId, StepId, StepId]|[StepId, StepId, StepId, StepId]|[StepId, StepId, StepId, StepId, StepId]|[StepId, StepId, StepId, StepId, StepId, StepId]|[StepId, StepId, StepId, StepId, StepId, StepId, StepId]|[StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId]|[StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId]|[StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId]|[StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId]|[StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId]|[StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId]|[StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId]|[StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId]|[StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId]|[StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId]|[StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId]|[StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId]|[StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId])
escalation: (null | TestEscalation)
resumption: (null | Resumption)
callbackLanding: (null | {
recordId: string
landedAt: WakeflowUtcInstantText
})
targetCompletion: (null | {
recordId: string
event: ("stop" | "turn-complete")
observedAt: WakeflowUtcInstantText
})
waitingOn?: WaitingOn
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
export type TestAttemptId = WakeflowBrandPrefixedUuidV4<"test-attempt">
export type Token = string
export type HumanText = string
export type StepId = string
/**
 * @maxItems 32
 */
export type TextList = HumanText[]
export type TestEscalation = ({
classification: ("product-defect" | "needs-decision" | "harness-defect")
remediation?: Remediation
userDecision?: Escalation
/**
 * @minItems 1
 * @maxItems 20
 */
stepIds?: [StepId]|[StepId, StepId]|[StepId, StepId, StepId]|[StepId, StepId, StepId, StepId]|[StepId, StepId, StepId, StepId, StepId]|[StepId, StepId, StepId, StepId, StepId, StepId]|[StepId, StepId, StepId, StepId, StepId, StepId, StepId]|[StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId]|[StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId]|[StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId]|[StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId]|[StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId]|[StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId]|[StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId]|[StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId]|[StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId]|[StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId]|[StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId]|[StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId]|[StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId]
})
export type TargetTaskId = WakeflowBrandPrefixedUuidV4<"target-task">
export type DemandEventId = WakeflowBrandPrefixedUuidV4<"demand-event">
export type WaitingOn = ({
party: "user"
question: HumanText
} | {
party: "condition"
})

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
export interface TestExecution {
testAttemptId: TestAttemptId
}
export interface Assessment {
conclusion: ("satisfied" | "defect-observed" | "inconclusive")
evidenceSufficiency: ("sufficient" | "insufficient")
}
export interface IndependentCheck {
checkId: Token
method: HumanText
outcome: ("passed" | "failed" | "inconclusive")
observation: HumanText
/**
 * @minItems 1
 * @maxItems 20
 */
stepIds?: [StepId]|[StepId, StepId]|[StepId, StepId, StepId]|[StepId, StepId, StepId, StepId]|[StepId, StepId, StepId, StepId, StepId]|[StepId, StepId, StepId, StepId, StepId, StepId]|[StepId, StepId, StepId, StepId, StepId, StepId, StepId]|[StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId]|[StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId]|[StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId]|[StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId]|[StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId]|[StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId]|[StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId]|[StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId]|[StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId]|[StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId]|[StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId]|[StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId]|[StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId]
establishedBy?: ("own-run" | "reading")
}
export interface Remediation {
/**
 * @minItems 1
 * @maxItems 32
 */
affectedTargets: [{
targetTaskId: TargetTaskId
/**
 * @minItems 1
 * @maxItems 20
 */
failedStepIds: [StepId]|[StepId, StepId]|[StepId, StepId, StepId]|[StepId, StepId, StepId, StepId]|[StepId, StepId, StepId, StepId, StepId]|[StepId, StepId, StepId, StepId, StepId, StepId]|[StepId, StepId, StepId, StepId, StepId, StepId, StepId]|[StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId]|[StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId]|[StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId]|[StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId]|[StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId]|[StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId]|[StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId]|[StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId]|[StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId]|[StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId]|[StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId]|[StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId]|[StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId]
correctionObjective: HumanText
}, ...({
targetTaskId: TargetTaskId
/**
 * @minItems 1
 * @maxItems 20
 */
failedStepIds: [StepId]|[StepId, StepId]|[StepId, StepId, StepId]|[StepId, StepId, StepId, StepId]|[StepId, StepId, StepId, StepId, StepId]|[StepId, StepId, StepId, StepId, StepId, StepId]|[StepId, StepId, StepId, StepId, StepId, StepId, StepId]|[StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId]|[StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId]|[StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId]|[StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId]|[StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId]|[StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId]|[StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId]|[StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId]|[StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId]|[StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId]|[StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId]|[StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId]|[StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId]
correctionObjective: HumanText
})[]]
authorizationRationale: HumanText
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
export const WAKEFLOW_CONTROLLER_TEST_REVIEW_DECISION_SCHEMA = restoreGeneratedSchema("{\"$schema\":\"https://json-schema.org/draft/2020-12/schema\",\"$id\":\"urn:wakeflow:governance:review:controller-test-review-decision:v1\",\"x-wakeflow-runtime-export\":\"WAKEFLOW_CONTROLLER_TEST_REVIEW_DECISION_SCHEMA\",\"title\":\"WakeflowControllerTestReviewDecision\",\"description\":\"Controller基于精确Result Review Snapshot作出的单test Target审查决定：accept、request-another-attempt（附 stepIds）、blocked 或 escalate（附分类；product-defect 走授权返工，needs-decision 走用户决策，harness-defect 点名写错的步骤、由用户在换合同与照旧之间选）；1.4.8 起可带四个可选的判断事实成员。\",\"$comment\":\"决定准入按逐步分类由切片规则给出（ADR-0012 D4 路由表）：本 Schema 只约束形状与最小一致性。escalate{product-defect} 携带 remediation 并在同一提交附带缺陷修复授权事件；escalate{needs-decision} 携带 userDecision 并附带 Demand 升级事件；escalate{harness-defect}（1.4.11 B4）携带点名的 stepIds 与 userDecision，userDecision.options 是 Wakeflow 填的两项（replace-test-contract、keep-test-contract），同样附带 Demand 升级事件。1.4.8 的可选成员没写就是缺席，从不为 null（存量决定的摘要与评审单元摘要因此不变）：independentChecks[] 上的 stepIds（这条检查核的是测试合同里的哪些步骤；是否属于该合同由切片核对；与决定顶层的重跑范围 stepIds 是两个成员）与 establishedBy（own-run、reading）；waitingOn 只属于 blocked（等使用者时带问题原文，等别的条件时只有 party）；resumption.basis 为 condition-cleared 时可带 userAnswer（使用者的原话，至多 1024，ADR-0020 决定 4 的补记）。\",\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"kind\",\"schemaVersion\",\"targetReviewDecisionId\",\"programId\",\"demandId\",\"targetTaskId\",\"controllerWindowId\",\"reviewed\",\"testExecution\",\"decision\",\"assessment\",\"independentChecks\",\"rationale\",\"blockingReasons\",\"residualRisks\",\"stepIds\",\"escalation\",\"resumption\",\"callbackLanding\",\"targetCompletion\",\"decidedAt\",\"decisionDigest\"],\"properties\":{\"kind\":{\"const\":\"WakeflowControllerTestReviewDecision\"},\"schemaVersion\":{\"const\":1},\"targetReviewDecisionId\":{\"$ref\":\"#/$defs/targetReviewDecisionId\"},\"programId\":{\"$ref\":\"urn:wakeflow:governance:tasking:task-package:v1#/properties/programId\"},\"demandId\":{\"$ref\":\"urn:wakeflow:governance:tasking:task-package:v1#/properties/demandId\"},\"targetTaskId\":{\"$ref\":\"urn:wakeflow:governance:tasking:task-package:v1#/properties/targetTaskId\"},\"controllerWindowId\":{\"$ref\":\"urn:wakeflow:governance:tasking:task-package:v1#/$defs/windowId\"},\"reviewed\":{\"$ref\":\"#/$defs/reviewed\"},\"testExecution\":{\"$ref\":\"#/$defs/testExecution\"},\"decision\":{\"enum\":[\"accept\",\"request-another-attempt\",\"blocked\",\"escalate\"]},\"assessment\":{\"$ref\":\"#/$defs/assessment\"},\"independentChecks\":{\"type\":\"array\",\"minItems\":1,\"maxItems\":32,\"items\":{\"$ref\":\"#/$defs/independentCheck\"}},\"rationale\":{\"$ref\":\"#/$defs/humanText\"},\"blockingReasons\":{\"$ref\":\"#/$defs/textList\"},\"residualRisks\":{\"$ref\":\"#/$defs/textList\"},\"decidedAt\":{\"$ref\":\"urn:wakeflow:foundation:time:utc-instant:v1\"},\"decisionDigest\":{\"$ref\":\"urn:wakeflow:foundation:crypto:sha256-digest:v1\"},\"stepIds\":{\"oneOf\":[{\"type\":\"null\"},{\"type\":\"array\",\"minItems\":1,\"maxItems\":20,\"uniqueItems\":true,\"items\":{\"$ref\":\"#/$defs/stepId\"}}]},\"escalation\":{\"oneOf\":[{\"type\":\"null\"},{\"$ref\":\"#/$defs/testEscalation\"}]},\"resumption\":{\"oneOf\":[{\"type\":\"null\"},{\"$ref\":\"#/$defs/resumption\"}]},\"callbackLanding\":{\"oneOf\":[{\"type\":\"null\"},{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"recordId\",\"landedAt\"],\"properties\":{\"recordId\":{\"type\":\"string\",\"minLength\":1,\"maxLength\":256,\"pattern\":\"^[A-Za-z0-9._:-]{1,256}$\"},\"landedAt\":{\"$ref\":\"urn:wakeflow:foundation:time:utc-instant:v1\"}}}]},\"targetCompletion\":{\"oneOf\":[{\"type\":\"null\"},{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"recordId\",\"event\",\"observedAt\"],\"properties\":{\"recordId\":{\"type\":\"string\",\"minLength\":1,\"maxLength\":256,\"pattern\":\"^[A-Za-z0-9._:-]{1,256}$\"},\"event\":{\"enum\":[\"stop\",\"turn-complete\"]},\"observedAt\":{\"$ref\":\"urn:wakeflow:foundation:time:utc-instant:v1\"}}}]},\"waitingOn\":{\"$ref\":\"#/$defs/waitingOn\"}},\"allOf\":[{\"if\":{\"properties\":{\"decision\":{\"const\":\"accept\"}},\"required\":[\"decision\"]},\"then\":{\"properties\":{\"reviewed\":{\"type\":\"object\",\"properties\":{\"targetResultOutcome\":{\"const\":\"completed\"}}},\"assessment\":{\"type\":\"object\",\"properties\":{\"conclusion\":{\"const\":\"satisfied\"},\"evidenceSufficiency\":{\"const\":\"sufficient\"}}},\"independentChecks\":{\"type\":\"array\",\"items\":{\"type\":\"object\",\"properties\":{\"outcome\":{\"const\":\"passed\"}}}},\"blockingReasons\":{\"type\":\"array\",\"maxItems\":0},\"stepIds\":{\"type\":\"null\"},\"escalation\":{\"type\":\"null\"},\"targetCompletion\":{\"type\":\"object\"}}}},{\"if\":{\"properties\":{\"decision\":{\"const\":\"request-another-attempt\"}},\"required\":[\"decision\"]},\"then\":{\"properties\":{\"stepIds\":{\"type\":\"array\"},\"escalation\":{\"type\":\"null\"},\"blockingReasons\":{\"type\":\"array\",\"maxItems\":0}}}},{\"if\":{\"properties\":{\"decision\":{\"const\":\"blocked\"}},\"required\":[\"decision\"]},\"then\":{\"properties\":{\"blockingReasons\":{\"type\":\"array\",\"minItems\":1},\"stepIds\":{\"type\":\"null\"},\"escalation\":{\"type\":\"null\"}}},\"else\":{\"properties\":{\"waitingOn\":false}}},{\"if\":{\"properties\":{\"decision\":{\"const\":\"escalate\"}},\"required\":[\"decision\"]},\"then\":{\"properties\":{\"escalation\":{\"type\":\"object\"},\"stepIds\":{\"type\":\"null\"}}}}],\"$defs\":{\"targetReviewDecisionId\":{\"type\":\"string\",\"pattern\":\"^target-review-decision_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"taskPackageId\":{\"type\":\"string\",\"pattern\":\"^task-package_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"targetResultId\":{\"type\":\"string\",\"pattern\":\"^target-result_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"testAttemptId\":{\"type\":\"string\",\"pattern\":\"^test-attempt_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"reviewed\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"snapshotDigest\",\"reviewUnitDigest\",\"stateDigest\",\"streamRevision\",\"taskPackageId\",\"taskPackageDigest\",\"targetResultId\",\"targetResultDigest\",\"targetResultOutcome\",\"targetResultReportedAt\"],\"properties\":{\"snapshotDigest\":{\"$ref\":\"urn:wakeflow:foundation:crypto:sha256-digest:v1\"},\"reviewUnitDigest\":{\"$ref\":\"urn:wakeflow:foundation:crypto:sha256-digest:v1\"},\"stateDigest\":{\"$ref\":\"urn:wakeflow:foundation:crypto:sha256-digest:v1\"},\"streamRevision\":{\"type\":\"integer\",\"minimum\":1},\"taskPackageId\":{\"$ref\":\"#/$defs/taskPackageId\"},\"taskPackageDigest\":{\"$ref\":\"urn:wakeflow:foundation:crypto:sha256-digest:v1\"},\"targetResultId\":{\"$ref\":\"#/$defs/targetResultId\"},\"targetResultDigest\":{\"$ref\":\"urn:wakeflow:foundation:crypto:sha256-digest:v1\"},\"targetResultOutcome\":{\"enum\":[\"completed\",\"blocked\",\"needs-review\"]},\"targetResultReportedAt\":{\"$ref\":\"urn:wakeflow:foundation:time:utc-instant:v1\"}}},\"testExecution\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"testAttemptId\"],\"properties\":{\"testAttemptId\":{\"$ref\":\"#/$defs/testAttemptId\"}}},\"assessment\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"conclusion\",\"evidenceSufficiency\"],\"properties\":{\"conclusion\":{\"enum\":[\"satisfied\",\"defect-observed\",\"inconclusive\"]},\"evidenceSufficiency\":{\"enum\":[\"sufficient\",\"insufficient\"]}}},\"independentCheck\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"checkId\",\"method\",\"outcome\",\"observation\"],\"properties\":{\"checkId\":{\"$ref\":\"#/$defs/token\"},\"method\":{\"$ref\":\"#/$defs/humanText\"},\"outcome\":{\"enum\":[\"passed\",\"failed\",\"inconclusive\"]},\"observation\":{\"$ref\":\"#/$defs/humanText\"},\"stepIds\":{\"type\":\"array\",\"minItems\":1,\"maxItems\":20,\"uniqueItems\":true,\"items\":{\"$ref\":\"#/$defs/stepId\"}},\"establishedBy\":{\"enum\":[\"own-run\",\"reading\"]}}},\"textList\":{\"type\":\"array\",\"maxItems\":32,\"uniqueItems\":true,\"items\":{\"$ref\":\"#/$defs/humanText\"}},\"token\":{\"type\":\"string\",\"minLength\":1,\"maxLength\":128,\"pattern\":\"^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$\"},\"humanText\":{\"type\":\"string\",\"minLength\":1,\"maxLength\":8192,\"pattern\":\"^(?!\\\\s)(?![\\\\s\\\\S]*\\\\r)(?![\\\\s\\\\S]*[\\\\u0000-\\\\u0009\\\\u000b-\\\\u001f\\\\u007f-\\\\u009f])[\\\\s\\\\S]*\\\\S$\"},\"stepId\":{\"type\":\"string\",\"pattern\":\"^ts-[1-9][0-9]?$\"},\"targetTaskId\":{\"type\":\"string\",\"pattern\":\"^target-task_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"demandEventId\":{\"type\":\"string\",\"pattern\":\"^demand-event_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"escalation\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"issue\",\"requirementRefs\",\"evidence\",\"options\",\"recommendation\"],\"properties\":{\"issue\":{\"type\":\"string\",\"minLength\":1,\"maxLength\":8192,\"pattern\":\"^(?!\\\\s)(?![\\\\s\\\\S]*\\\\r)(?![\\\\s\\\\S]*[\\\\u0000-\\\\u0009\\\\u000b-\\\\u001f\\\\u007f-\\\\u009f])[\\\\s\\\\S]*\\\\S$\"},\"requirementRefs\":{\"type\":\"array\",\"maxItems\":16,\"items\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"recordDigest\",\"sectionAnchor\"],\"properties\":{\"recordDigest\":{\"$ref\":\"urn:wakeflow:foundation:crypto:sha256-digest:v1\"},\"sectionAnchor\":{\"type\":\"string\",\"minLength\":1,\"maxLength\":128,\"pattern\":\"^[\\\\p{L}\\\\p{N}][\\\\p{L}\\\\p{N}-]{0,127}$\"}}}},\"evidence\":{\"type\":\"array\",\"maxItems\":16,\"items\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"kind\",\"id\",\"digest\"],\"properties\":{\"kind\":{\"enum\":[\"target-result\",\"review-decision\",\"managed-evidence\",\"host-effect\"]},\"id\":{\"type\":\"string\",\"minLength\":1,\"maxLength\":128},\"digest\":{\"$ref\":\"urn:wakeflow:foundation:crypto:sha256-digest:v1\"}}}},\"options\":{\"type\":\"array\",\"minItems\":1,\"maxItems\":4,\"items\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"option\",\"impact\"],\"properties\":{\"option\":{\"type\":\"string\",\"minLength\":1,\"maxLength\":1024,\"pattern\":\"^(?!\\\\s)(?![\\\\s\\\\S]*\\\\r)(?![\\\\s\\\\S]*[\\\\u0000-\\\\u0009\\\\u000b-\\\\u001f\\\\u007f-\\\\u009f])[\\\\s\\\\S]*\\\\S$\"},\"impact\":{\"type\":\"string\",\"minLength\":1,\"maxLength\":2048,\"pattern\":\"^(?!\\\\s)(?![\\\\s\\\\S]*\\\\r)(?![\\\\s\\\\S]*[\\\\u0000-\\\\u0009\\\\u000b-\\\\u001f\\\\u007f-\\\\u009f])[\\\\s\\\\S]*\\\\S$\"}}}},\"recommendation\":{\"type\":\"string\",\"minLength\":1,\"maxLength\":4096,\"pattern\":\"^(?!\\\\s)(?![\\\\s\\\\S]*\\\\r)(?![\\\\s\\\\S]*[\\\\u0000-\\\\u0009\\\\u000b-\\\\u001f\\\\u007f-\\\\u009f])[\\\\s\\\\S]*\\\\S$\"}}},\"remediation\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"affectedTargets\",\"authorizationRationale\"],\"properties\":{\"affectedTargets\":{\"type\":\"array\",\"minItems\":1,\"maxItems\":32,\"items\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"targetTaskId\",\"failedStepIds\",\"correctionObjective\"],\"properties\":{\"targetTaskId\":{\"$ref\":\"#/$defs/targetTaskId\"},\"failedStepIds\":{\"type\":\"array\",\"minItems\":1,\"maxItems\":20,\"uniqueItems\":true,\"items\":{\"$ref\":\"#/$defs/stepId\"}},\"correctionObjective\":{\"$ref\":\"#/$defs/humanText\"}}}},\"authorizationRationale\":{\"$ref\":\"#/$defs/humanText\"}}},\"testEscalation\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"classification\"],\"properties\":{\"classification\":{\"enum\":[\"product-defect\",\"needs-decision\",\"harness-defect\"]},\"remediation\":{\"$ref\":\"#/$defs/remediation\"},\"userDecision\":{\"$ref\":\"#/$defs/escalation\"},\"stepIds\":{\"type\":\"array\",\"minItems\":1,\"maxItems\":20,\"uniqueItems\":true,\"items\":{\"$ref\":\"#/$defs/stepId\"}}},\"allOf\":[{\"if\":{\"properties\":{\"classification\":{\"const\":\"harness-defect\"}},\"required\":[\"classification\"]},\"then\":{\"required\":[\"stepIds\"],\"properties\":{\"stepIds\":{\"type\":\"array\",\"minItems\":1}}},\"else\":{\"properties\":{\"stepIds\":false}}},{\"if\":{\"properties\":{\"classification\":{\"const\":\"product-defect\"}},\"required\":[\"classification\"]},\"then\":{\"required\":[\"remediation\"],\"properties\":{\"remediation\":{\"$ref\":\"#/$defs/remediation\"},\"userDecision\":false}},\"else\":{\"required\":[\"userDecision\"],\"properties\":{\"userDecision\":{\"$ref\":\"#/$defs/escalation\"},\"remediation\":false}}}]},\"resumption\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"previousDecisionId\",\"basis\",\"summary\"],\"properties\":{\"previousDecisionId\":{\"$ref\":\"#/$defs/targetReviewDecisionId\"},\"basis\":{\"oneOf\":[{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"kind\"],\"properties\":{\"kind\":{\"const\":\"condition-cleared\"},\"userAnswer\":{\"type\":\"string\",\"minLength\":1,\"maxLength\":1024,\"pattern\":\"^(?!\\\\s)(?![\\\\s\\\\S]*\\\\r)(?![\\\\s\\\\S]*[\\\\u0000-\\\\u0009\\\\u000b-\\\\u001f\\\\u007f-\\\\u009f])[\\\\s\\\\S]*\\\\S$\"}}},{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"kind\",\"escalationEventId\"],\"properties\":{\"kind\":{\"const\":\"decision-recorded\"},\"escalationEventId\":{\"$ref\":\"#/$defs/demandEventId\"}}}]},\"summary\":{\"$ref\":\"#/$defs/humanText\"}}},\"waitingOn\":{\"oneOf\":[{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"party\",\"question\"],\"properties\":{\"party\":{\"const\":\"user\"},\"question\":{\"$ref\":\"#/$defs/humanText\"}}},{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"party\"],\"properties\":{\"party\":{\"const\":\"condition\"}}}]}}}") as RuntimeJsonSchema<WakeflowControllerTestReviewDecision>;
