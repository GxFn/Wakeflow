/**
 * 此文件由 Wakeflow JSON Schema 生成，禁止手工修改。
 * Source: src/contracts/schemas/governance/demand/demand-event-sourcing-snapshot.schema.json
 */

import type { Sha256Digest as WakeflowBrandSha256Digest } from "../../../../foundation/crypto/sha256.js";
import type { PrefixedUuidV4 as WakeflowBrandPrefixedUuidV4 } from "../../../../foundation/identity/uuid-v4.js";
import type { RuntimeJsonSchema } from "../../../../foundation/schema/runtime-json-schema.js";

/**
 * Wakeflow portable records 使用的完整 lowercase SHA-256 digest 文本；算法前缀和 256-bit hexadecimal payload 都属于词法合同。
 */
export type WakeflowSha256DigestText = WakeflowBrandSha256Digest
export type DemandId = WakeflowBrandPrefixedUuidV4<"demand">
export type EventId = WakeflowBrandPrefixedUuidV4<"demand-event">
/**
 * 由 Demand domain event reducer 唯一生成的最小业务 Aggregate state。
 */
export type WakeflowDemandAggregateState = ({
artifactKind: "wakeflow-demand-aggregate-state"
schemaVersion: 1
demandId: WakeflowBrandPrefixedUuidV4<"demand">
authorityDigest: WakeflowSha256DigestText
lifecycle: ("active" | "cancelled" | "completed")
/**
 * @maxItems 10000
 */
targetTasks: TargetTask[]
/**
 * @minItems 1
 * @maxItems 10000
 */
managedEvidence?: [ManagedEvidenceSummary, ...(ManagedEvidenceSummary)[]]
pendingTestRetest?: ({
kind: "product-defect-retest"
testReviewDecision: PendingTestRetestReviewDecision
productDefectRemediation: {
productDefectRemediationId: WakeflowBrandPrefixedUuidV4<"product-defect-remediation">
authorizationDigest: WakeflowSha256DigestText
}
previousTestTarget: PendingTestRetestPreviousTarget
} | {
kind: "test-contract-replacement"
testReviewDecision: PendingTestRetestReviewDecision
userDecision: {
escalationEventId: WakeflowBrandPrefixedUuidV4<"demand-event">
decisionEventId: WakeflowBrandPrefixedUuidV4<"demand-event">
}
previousTestTarget: PendingTestRetestPreviousTarget
})
awaitingDecision?: {
escalationEventId: WakeflowBrandPrefixedUuidV4<"demand-event">
issue: string
source: ({
kind: "rework-brake"
targetTaskId: WakeflowBrandPrefixedUuidV4<"target-task">
reworkCount: number
} | {
kind: "review-decision"
targetTaskId: WakeflowBrandPrefixedUuidV4<"target-task">
targetReviewDecisionId: WakeflowBrandPrefixedUuidV4<"target-review-decision">
decisionDigest: WakeflowSha256DigestText
})
}
/**
 * 历次 requirement-supplement 续接并入的 supplement 需求包，按并入顺序；它们的验收标准与源需求的一起构成本 Demand 的验收全集。没有并入过时省略，既有状态摘要不变。
 *
 * @minItems 1
 */
supplements?: [{
requirementId: WakeflowBrandPrefixedUuidV4<"requirement">
recordRef: WakeflowPortableResourcePathText
recordDigest: WakeflowSha256DigestText
}, ...({
requirementId: WakeflowBrandPrefixedUuidV4<"requirement">
recordRef: WakeflowPortableResourcePathText
recordDigest: WakeflowSha256DigestText
})[]]
continuation?: {
eventId: WakeflowBrandPrefixedUuidV4<"demand-event">
kind: ("optimization" | "requirement-supplement" | "verified-bug")
planningRequired: boolean
/**
 * 续接那一刻已存在的 test 目标：它们是上一轮的历史，不再算作未终结或当前的测试代际。空时省略。
 *
 * @minItems 1
 */
historicalTestTargetIds?: [WakeflowBrandPrefixedUuidV4<"target-task">, ...(WakeflowBrandPrefixedUuidV4<"target-task">)[]]
}
})
export type TargetTask = ({
targetTaskId: WakeflowBrandPrefixedUuidV4<"target-task">
taskPackageId: WakeflowBrandPrefixedUuidV4<"task-package">
taskPackageDigest: WakeflowSha256DigestText
workType?: "test"
repositoryId?: WakeflowBrandPrefixedUuidV4<"repository">
windowId: WakeflowBrandPrefixedUuidV4<"window">
commitExpectation?: ("commit" | "leave-uncommitted")
/**
 * @minItems 1
 * @maxItems 32
 */
acceptanceAnchorIds?: [string, ...(string)[]]
phase: ("planned" | "test-delivery-prepared" | "test-host-effect-accepted" | "test-host-effect-indeterminate" | "test-host-effect-rejected" | "test-result-reported" | "test-accepted" | "test-another-attempt-requested" | "test-product-defect" | "test-review-blocked" | "test-escalated" | "test-harness-defect" | "test-contract-replaced" | "delivery-prepared" | "host-effect-accepted" | "host-effect-indeterminate" | "host-effect-rejected" | "result-reported" | "accepted" | "product-defect-rework-requested" | "rework-requested" | "escalated" | "review-blocked" | "superseded")
currentDelivery?: (CurrentDelivery | TestCurrentDelivery | TestObservedCurrentDelivery | TestResultCurrentDelivery | TestReviewedCurrentDelivery)
/**
 * @minItems 1
 * @maxItems 10
 */
testAttempts?: [TestAttemptState]|[TestAttemptState, TestAttemptState]|[TestAttemptState, TestAttemptState, TestAttemptState]|[TestAttemptState, TestAttemptState, TestAttemptState, TestAttemptState]|[TestAttemptState, TestAttemptState, TestAttemptState, TestAttemptState, TestAttemptState]|[TestAttemptState, TestAttemptState, TestAttemptState, TestAttemptState, TestAttemptState, TestAttemptState]|[TestAttemptState, TestAttemptState, TestAttemptState, TestAttemptState, TestAttemptState, TestAttemptState, TestAttemptState]|[TestAttemptState, TestAttemptState, TestAttemptState, TestAttemptState, TestAttemptState, TestAttemptState, TestAttemptState, TestAttemptState]|[TestAttemptState, TestAttemptState, TestAttemptState, TestAttemptState, TestAttemptState, TestAttemptState, TestAttemptState, TestAttemptState, TestAttemptState]|[TestAttemptState, TestAttemptState, TestAttemptState, TestAttemptState, TestAttemptState, TestAttemptState, TestAttemptState, TestAttemptState, TestAttemptState, TestAttemptState]
productDefectRemediation?: ProductDefectRemediation
reworkCount?: number
supersededByTargetTaskId?: WakeflowBrandPrefixedUuidV4<"target-task">
/**
 * @maxItems 32
 */
supersededTargetResultIds?: WakeflowBrandPrefixedUuidV4<"target-result">[]
})
/**
 * Wakeflow 持久记录与事件使用的严格 UTC instant 文本：四位年份、大写 T/Z，并允许省略小数秒或保留 1 至 9 位小数秒。
 */
export type WakeflowUtcInstantText = string
/**
 * Controller为一次真实环境Test执行授权的逻辑attempt。
 */
export type WakeflowTestExecutionAttempt = ({
kind: "WakeflowTestExecutionAttempt"
schemaVersion: 1
testAttemptId: WakeflowBrandPrefixedUuidV4<"test-attempt">
targetTaskId: WakeflowBrandPrefixedUuidV4<"target-task">
ordinal: number
mode: ("initial" | "rerun")
environmentSetup: EnvironmentSetup
rerunSource?: RerunSource
contract: Contract
})
/**
 * Wakeflow 持久协议使用的根内逻辑资源路径：以正斜杠分段、非空、相对且已经处于唯一结构形式。
 */
export type WakeflowPortableResourcePathText = string

/**
 * Demand Event Stream 某一 immutable commit boundary 的可删除 Aggregate checkpoint。
 */
export interface WakeflowDemandEventSourcingSnapshot {
artifactKind: "wakeflow-demand-event-sourcing-snapshot"
schemaVersion: 1
versionCompatibilityDigest: WakeflowSha256DigestText
demandId: DemandId
commitSequence: number
streamRevision: number
lastCommitDigest: WakeflowSha256DigestText
lastEventId: EventId
lastEventDigest: WakeflowSha256DigestText
state: WakeflowDemandAggregateState
stateDigest: WakeflowSha256DigestText
}
export interface CurrentDelivery {
deliveryId: WakeflowBrandPrefixedUuidV4<"target-delivery">
envelopeDigest: WakeflowSha256DigestText
promptDigest: WakeflowSha256DigestText
generation: number
hostId: ("codex" | "claude-code")
bindingId: WakeflowBrandPrefixedUuidV4<"window_binding">
fence: Fence
outcome?: Outcome
targetResult?: TargetResult
reviewDecision?: ReviewDecision
}
export interface Fence {
claimId: WakeflowBrandPrefixedUuidV4<"work-claim">
claimDigest: WakeflowSha256DigestText
streamRevision: number
}
export interface Outcome {
outcomeDigest: WakeflowSha256DigestText
disposition: ("accepted" | "indeterminate" | "rejected-before-send")
evidenceKind: ("hook-record" | "hook-record-identity" | "host-send-return" | "agent-declaration" | "controller-resolution")
readbackStatus: ("confirmed" | "pending" | "unavailable")
claimHandling: ("retain" | "release-authorized")
observedAt: WakeflowUtcInstantText
}
export interface TargetResult {
targetResultId: WakeflowBrandPrefixedUuidV4<"target-result">
resultDigest: WakeflowSha256DigestText
outcome: ("completed" | "blocked" | "needs-review")
reportedAt: WakeflowUtcInstantText
claimHandling: "release-authorized"
callback: {
callbackId: WakeflowBrandPrefixedUuidV4<"target-delivery">
generation: number
promptDigest: WakeflowSha256DigestText
issuedAt: WakeflowUtcInstantText
controllerWindowId: WakeflowBrandPrefixedUuidV4<"window">
bindingId: WakeflowBrandPrefixedUuidV4<"window_binding">
}
}
export interface ReviewDecision {
targetReviewDecisionId: WakeflowBrandPrefixedUuidV4<"target-review-decision">
decisionDigest: WakeflowSha256DigestText
decision: ("accept" | "rework" | "blocked" | "escalate")
controllerWindowId: WakeflowBrandPrefixedUuidV4<"window">
decidedAt: WakeflowUtcInstantText
}
export interface TestCurrentDelivery {
deliveryId: WakeflowBrandPrefixedUuidV4<"target-delivery">
envelopeDigest: WakeflowSha256DigestText
promptDigest: WakeflowSha256DigestText
generation: number
hostId: ("codex" | "claude-code")
bindingId: WakeflowBrandPrefixedUuidV4<"window_binding">
fence: Fence
testAttemptId: WakeflowBrandPrefixedUuidV4<"test-attempt">
}
export interface TestObservedCurrentDelivery {
deliveryId: WakeflowBrandPrefixedUuidV4<"target-delivery">
envelopeDigest: WakeflowSha256DigestText
promptDigest: WakeflowSha256DigestText
generation: number
hostId: ("codex" | "claude-code")
bindingId: WakeflowBrandPrefixedUuidV4<"window_binding">
fence: Fence
testAttemptId: WakeflowBrandPrefixedUuidV4<"test-attempt">
outcome: Outcome
}
export interface TestResultCurrentDelivery {
deliveryId: WakeflowBrandPrefixedUuidV4<"target-delivery">
envelopeDigest: WakeflowSha256DigestText
promptDigest: WakeflowSha256DigestText
generation: number
hostId: ("codex" | "claude-code")
bindingId: WakeflowBrandPrefixedUuidV4<"window_binding">
fence: Fence
testAttemptId: WakeflowBrandPrefixedUuidV4<"test-attempt">
outcome: Outcome
targetResult: TargetResult
}
export interface TestReviewedCurrentDelivery {
deliveryId: WakeflowBrandPrefixedUuidV4<"target-delivery">
envelopeDigest: WakeflowSha256DigestText
promptDigest: WakeflowSha256DigestText
generation: number
hostId: ("codex" | "claude-code")
bindingId: WakeflowBrandPrefixedUuidV4<"window_binding">
fence: Fence
testAttemptId: WakeflowBrandPrefixedUuidV4<"test-attempt">
outcome: Outcome
targetResult: TargetResult
reviewDecision: TestReviewDecision
}
export interface TestReviewDecision {
targetReviewDecisionId: WakeflowBrandPrefixedUuidV4<"target-review-decision">
decisionDigest: WakeflowSha256DigestText
decision: ("accept" | "request-another-attempt" | "blocked" | "escalate")
controllerWindowId: WakeflowBrandPrefixedUuidV4<"window">
decidedAt: WakeflowUtcInstantText
}
export interface TestAttemptState {
attempt: WakeflowTestExecutionAttempt
delivery: TestAttemptDelivery
}
export interface EnvironmentSetup {
policy: ("fresh-once" | "fresh-per-attempt" | "reuse-existing")
directive: ("prepare-fresh-environment" | "reuse-confirmed-environment")
}
export interface RerunSource {
previousAttemptId: WakeflowBrandPrefixedUuidV4<"test-attempt">
previousResult: {
targetResultId: WakeflowBrandPrefixedUuidV4<"target-result">
resultDigest: WakeflowSha256DigestText
}
reviewDecision: {
targetReviewDecisionId: WakeflowBrandPrefixedUuidV4<"target-review-decision">
decisionDigest: WakeflowSha256DigestText
}
stepIds: (null | [string]|[string, string]|[string, string, string]|[string, string, string, string]|[string, string, string, string, string]|[string, string, string, string, string, string]|[string, string, string, string, string, string, string]|[string, string, string, string, string, string, string, string]|[string, string, string, string, string, string, string, string, string]|[string, string, string, string, string, string, string, string, string, string]|[string, string, string, string, string, string, string, string, string, string, string]|[string, string, string, string, string, string, string, string, string, string, string, string]|[string, string, string, string, string, string, string, string, string, string, string, string, string]|[string, string, string, string, string, string, string, string, string, string, string, string, string, string]|[string, string, string, string, string, string, string, string, string, string, string, string, string, string, string]|[string, string, string, string, string, string, string, string, string, string, string, string, string, string, string, string]|[string, string, string, string, string, string, string, string, string, string, string, string, string, string, string, string, string]|[string, string, string, string, string, string, string, string, string, string, string, string, string, string, string, string, string, string]|[string, string, string, string, string, string, string, string, string, string, string, string, string, string, string, string, string, string, string]|[string, string, string, string, string, string, string, string, string, string, string, string, string, string, string, string, string, string, string, string])
}
export interface Contract {
taskPackageId: WakeflowBrandPrefixedUuidV4<"task-package">
taskPackageDigest: WakeflowSha256DigestText
}
export interface TestAttemptDelivery {
deliveryId: WakeflowBrandPrefixedUuidV4<"target-delivery">
envelopeDigest: WakeflowSha256DigestText
preparedAt: WakeflowUtcInstantText
}
export interface ProductDefectRemediation {
productDefectRemediationId: WakeflowBrandPrefixedUuidV4<"product-defect-remediation">
authorizationDigest: WakeflowSha256DigestText
testReviewDecisionId: WakeflowBrandPrefixedUuidV4<"target-review-decision">
testReviewDecisionDigest: WakeflowSha256DigestText
/**
 * @minItems 1
 * @maxItems 20
 */
failedStepIds: [string]|[string, string]|[string, string, string]|[string, string, string, string]|[string, string, string, string, string]|[string, string, string, string, string, string]|[string, string, string, string, string, string, string]|[string, string, string, string, string, string, string, string]|[string, string, string, string, string, string, string, string, string]|[string, string, string, string, string, string, string, string, string, string]|[string, string, string, string, string, string, string, string, string, string, string]|[string, string, string, string, string, string, string, string, string, string, string, string]|[string, string, string, string, string, string, string, string, string, string, string, string, string]|[string, string, string, string, string, string, string, string, string, string, string, string, string, string]|[string, string, string, string, string, string, string, string, string, string, string, string, string, string, string]|[string, string, string, string, string, string, string, string, string, string, string, string, string, string, string, string]|[string, string, string, string, string, string, string, string, string, string, string, string, string, string, string, string, string]|[string, string, string, string, string, string, string, string, string, string, string, string, string, string, string, string, string, string]|[string, string, string, string, string, string, string, string, string, string, string, string, string, string, string, string, string, string, string]|[string, string, string, string, string, string, string, string, string, string, string, string, string, string, string, string, string, string, string, string]
correctionObjective: string
authorizedAt: WakeflowUtcInstantText
}
export interface ManagedEvidenceSummary {
evidenceId: WakeflowBrandPrefixedUuidV4<"evidence">
kind: ("hook-observation" | "transcript" | "test-output" | "diff" | "document" | "link" | "commit")
manifestDigest: WakeflowSha256DigestText
payloadArtifactDigest: WakeflowSha256DigestText
}
export interface PendingTestRetestReviewDecision {
targetReviewDecisionId: WakeflowBrandPrefixedUuidV4<"target-review-decision">
decisionDigest: WakeflowSha256DigestText
}
export interface PendingTestRetestPreviousTarget {
targetTaskId: WakeflowBrandPrefixedUuidV4<"target-task">
taskPackageId: WakeflowBrandPrefixedUuidV4<"task-package">
taskPackageDigest: WakeflowSha256DigestText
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
export const WAKEFLOW_DEMAND_EVENT_SOURCING_SNAPSHOT_SCHEMA = restoreGeneratedSchema("{\"$schema\":\"https://json-schema.org/draft/2020-12/schema\",\"$id\":\"urn:wakeflow:governance:demand:event-sourcing-snapshot:v1\",\"x-wakeflow-runtime-export\":\"WAKEFLOW_DEMAND_EVENT_SOURCING_SNAPSHOT_SCHEMA\",\"title\":\"WakeflowDemandEventSourcingSnapshot\",\"description\":\"Demand Event Stream 某一 immutable commit boundary 的可删除 Aggregate checkpoint。\",\"$comment\":\"正常 load 从最新兼容 snapshot 加载并只 replay 后续 commits；full audit 仍从 commit 1 验证完整 authority。\",\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"artifactKind\",\"schemaVersion\",\"versionCompatibilityDigest\",\"demandId\",\"commitSequence\",\"streamRevision\",\"lastCommitDigest\",\"lastEventId\",\"lastEventDigest\",\"state\",\"stateDigest\"],\"properties\":{\"artifactKind\":{\"const\":\"wakeflow-demand-event-sourcing-snapshot\"},\"schemaVersion\":{\"const\":1},\"versionCompatibilityDigest\":{\"$ref\":\"urn:wakeflow:foundation:crypto:sha256-digest:v1\"},\"demandId\":{\"$ref\":\"#/$defs/demandId\"},\"commitSequence\":{\"type\":\"integer\",\"minimum\":1,\"maximum\":9007199254740991},\"streamRevision\":{\"type\":\"integer\",\"minimum\":1,\"maximum\":9007199254740991},\"lastCommitDigest\":{\"$ref\":\"urn:wakeflow:foundation:crypto:sha256-digest:v1\"},\"lastEventId\":{\"$ref\":\"#/$defs/eventId\"},\"lastEventDigest\":{\"$ref\":\"urn:wakeflow:foundation:crypto:sha256-digest:v1\"},\"state\":{\"$ref\":\"urn:wakeflow:governance:demand:aggregate-state:v1\"},\"stateDigest\":{\"$ref\":\"urn:wakeflow:foundation:crypto:sha256-digest:v1\"}},\"$defs\":{\"demandId\":{\"type\":\"string\",\"pattern\":\"^demand_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"eventId\":{\"type\":\"string\",\"pattern\":\"^demand-event_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"}}}") as RuntimeJsonSchema<WakeflowDemandEventSourcingSnapshot>;
