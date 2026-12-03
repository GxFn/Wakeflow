/**
 * 此文件由 Wakeflow JSON Schema 生成，禁止手工修改。
 * Source: src/contracts/schemas/governance/demand/demand-aggregate-state.schema.json
 */

import type { Sha256Digest as WakeflowBrandSha256Digest } from "../../../../foundation/crypto/sha256.js";
import type { PrefixedUuidV4 as WakeflowBrandPrefixedUuidV4 } from "../../../../foundation/identity/uuid-v4.js";
import type { RuntimeJsonSchema } from "../../../../foundation/schema/runtime-json-schema.js";

/**
 * 由 Demand domain event reducer 唯一生成的最小业务 Aggregate state。
 */
export type WakeflowDemandAggregateState = ({
artifactKind: "wakeflow-demand-aggregate-state"
schemaVersion: 1
demandId: DemandId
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
pendingTestRetest?: PendingTestRetest
awaitingDecision?: {
escalationEventId: DemandEventId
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
eventId: DemandEventId
kind: ("optimization" | "requirement-supplement" | "verified-bug")
planningRequired: boolean
/**
 * 续接那一刻已存在的 test 目标：它们是上一轮的历史，不再算作未终结或当前的测试代际。空时省略。
 *
 * @minItems 1
 */
historicalTestTargetIds?: [TargetTaskId, ...(TargetTaskId)[]]
}
})
export type DemandId = WakeflowBrandPrefixedUuidV4<"demand">
/**
 * Wakeflow portable records 使用的完整 lowercase SHA-256 digest 文本；算法前缀和 256-bit hexadecimal payload 都属于词法合同。
 */
export type WakeflowSha256DigestText = WakeflowBrandSha256Digest
export type TargetTask = ({
targetTaskId: TargetTaskId
taskPackageId: TaskPackageId
taskPackageDigest: WakeflowSha256DigestText
workType?: "test"
repositoryId?: RepositoryId
windowId: WindowId
commitExpectation?: ("commit" | "leave-uncommitted")
/**
 * @minItems 1
 * @maxItems 32
 */
acceptanceAnchorIds?: [AnchorId, ...(AnchorId)[]]
phase: ("planned" | "test-delivery-prepared" | "test-host-effect-accepted" | "test-host-effect-indeterminate" | "test-host-effect-rejected" | "test-result-reported" | "test-accepted" | "test-another-attempt-requested" | "test-product-defect" | "test-review-blocked" | "test-escalated" | "test-harness-defect" | "test-contract-replaced" | "delivery-prepared" | "host-effect-accepted" | "host-effect-indeterminate" | "host-effect-rejected" | "result-reported" | "accepted" | "product-defect-rework-requested" | "rework-requested" | "escalated" | "review-blocked" | "superseded")
currentDelivery?: (CurrentDelivery | TestCurrentDelivery | TestObservedCurrentDelivery | TestResultCurrentDelivery | TestReviewedCurrentDelivery)
/**
 * @minItems 1
 * @maxItems 10
 */
testAttempts?: [TestAttemptState]|[TestAttemptState, TestAttemptState]|[TestAttemptState, TestAttemptState, TestAttemptState]|[TestAttemptState, TestAttemptState, TestAttemptState, TestAttemptState]|[TestAttemptState, TestAttemptState, TestAttemptState, TestAttemptState, TestAttemptState]|[TestAttemptState, TestAttemptState, TestAttemptState, TestAttemptState, TestAttemptState, TestAttemptState]|[TestAttemptState, TestAttemptState, TestAttemptState, TestAttemptState, TestAttemptState, TestAttemptState, TestAttemptState]|[TestAttemptState, TestAttemptState, TestAttemptState, TestAttemptState, TestAttemptState, TestAttemptState, TestAttemptState, TestAttemptState]|[TestAttemptState, TestAttemptState, TestAttemptState, TestAttemptState, TestAttemptState, TestAttemptState, TestAttemptState, TestAttemptState, TestAttemptState]|[TestAttemptState, TestAttemptState, TestAttemptState, TestAttemptState, TestAttemptState, TestAttemptState, TestAttemptState, TestAttemptState, TestAttemptState, TestAttemptState]
productDefectRemediation?: ProductDefectRemediation
reworkCount?: number
supersededByTargetTaskId?: TargetTaskId
/**
 * @maxItems 32
 */
supersededTargetResultIds?: WakeflowBrandPrefixedUuidV4<"target-result">[]
})
export type TargetTaskId = WakeflowBrandPrefixedUuidV4<"target-task">
export type TaskPackageId = WakeflowBrandPrefixedUuidV4<"task-package">
export type RepositoryId = WakeflowBrandPrefixedUuidV4<"repository">
export type WindowId = WakeflowBrandPrefixedUuidV4<"window">
export type AnchorId = string
export type TargetDeliveryId = WakeflowBrandPrefixedUuidV4<"target-delivery">
export type BindingId = WakeflowBrandPrefixedUuidV4<"window_binding">
export type ClaimId = WakeflowBrandPrefixedUuidV4<"work-claim">
/**
 * Wakeflow 持久记录与事件使用的严格 UTC instant 文本：四位年份、大写 T/Z，并允许省略小数秒或保留 1 至 9 位小数秒。
 */
export type WakeflowUtcInstantText = string
export type TargetReviewDecisionId = WakeflowBrandPrefixedUuidV4<"target-review-decision">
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
export type StepId = string
export type EvidenceId = WakeflowBrandPrefixedUuidV4<"evidence">
export type PendingTestRetest = ({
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
escalationEventId: DemandEventId
decisionEventId: DemandEventId
}
previousTestTarget: PendingTestRetestPreviousTarget
})
export type DemandEventId = WakeflowBrandPrefixedUuidV4<"demand-event">
/**
 * Wakeflow 持久协议使用的根内逻辑资源路径：以正斜杠分段、非空、相对且已经处于唯一结构形式。
 */
export type WakeflowPortableResourcePathText = string

export interface CurrentDelivery {
deliveryId: TargetDeliveryId
envelopeDigest: WakeflowSha256DigestText
promptDigest: WakeflowSha256DigestText
generation: number
hostId: ("codex" | "claude-code")
bindingId: BindingId
fence: Fence
outcome?: Outcome
targetResult?: TargetResult
reviewDecision?: ReviewDecision
}
export interface Fence {
claimId: ClaimId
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
callbackId: TargetDeliveryId
generation: number
promptDigest: WakeflowSha256DigestText
issuedAt: WakeflowUtcInstantText
controllerWindowId: WindowId
bindingId: BindingId
}
}
export interface ReviewDecision {
targetReviewDecisionId: TargetReviewDecisionId
decisionDigest: WakeflowSha256DigestText
decision: ("accept" | "rework" | "blocked" | "escalate")
controllerWindowId: WindowId
decidedAt: WakeflowUtcInstantText
}
export interface TestCurrentDelivery {
deliveryId: TargetDeliveryId
envelopeDigest: WakeflowSha256DigestText
promptDigest: WakeflowSha256DigestText
generation: number
hostId: ("codex" | "claude-code")
bindingId: BindingId
fence: Fence
testAttemptId: WakeflowBrandPrefixedUuidV4<"test-attempt">
}
export interface TestObservedCurrentDelivery {
deliveryId: TargetDeliveryId
envelopeDigest: WakeflowSha256DigestText
promptDigest: WakeflowSha256DigestText
generation: number
hostId: ("codex" | "claude-code")
bindingId: BindingId
fence: Fence
testAttemptId: WakeflowBrandPrefixedUuidV4<"test-attempt">
outcome: Outcome
}
export interface TestResultCurrentDelivery {
deliveryId: TargetDeliveryId
envelopeDigest: WakeflowSha256DigestText
promptDigest: WakeflowSha256DigestText
generation: number
hostId: ("codex" | "claude-code")
bindingId: BindingId
fence: Fence
testAttemptId: WakeflowBrandPrefixedUuidV4<"test-attempt">
outcome: Outcome
targetResult: TargetResult
}
export interface TestReviewedCurrentDelivery {
deliveryId: TargetDeliveryId
envelopeDigest: WakeflowSha256DigestText
promptDigest: WakeflowSha256DigestText
generation: number
hostId: ("codex" | "claude-code")
bindingId: BindingId
fence: Fence
testAttemptId: WakeflowBrandPrefixedUuidV4<"test-attempt">
outcome: Outcome
targetResult: TargetResult
reviewDecision: TestReviewDecision
}
export interface TestReviewDecision {
targetReviewDecisionId: TargetReviewDecisionId
decisionDigest: WakeflowSha256DigestText
decision: ("accept" | "request-another-attempt" | "blocked" | "escalate")
controllerWindowId: WindowId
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
deliveryId: TargetDeliveryId
envelopeDigest: WakeflowSha256DigestText
preparedAt: WakeflowUtcInstantText
}
export interface ProductDefectRemediation {
productDefectRemediationId: WakeflowBrandPrefixedUuidV4<"product-defect-remediation">
authorizationDigest: WakeflowSha256DigestText
testReviewDecisionId: TargetReviewDecisionId
testReviewDecisionDigest: WakeflowSha256DigestText
/**
 * @minItems 1
 * @maxItems 20
 */
failedStepIds: [StepId]|[StepId, StepId]|[StepId, StepId, StepId]|[StepId, StepId, StepId, StepId]|[StepId, StepId, StepId, StepId, StepId]|[StepId, StepId, StepId, StepId, StepId, StepId]|[StepId, StepId, StepId, StepId, StepId, StepId, StepId]|[StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId]|[StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId]|[StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId]|[StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId]|[StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId]|[StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId]|[StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId]|[StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId]|[StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId]|[StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId]|[StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId]|[StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId]|[StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId]
correctionObjective: string
authorizedAt: WakeflowUtcInstantText
}
export interface ManagedEvidenceSummary {
evidenceId: EvidenceId
kind: ("hook-observation" | "transcript" | "test-output" | "diff" | "document" | "link" | "commit")
manifestDigest: WakeflowSha256DigestText
payloadArtifactDigest: WakeflowSha256DigestText
}
export interface PendingTestRetestReviewDecision {
targetReviewDecisionId: TargetReviewDecisionId
decisionDigest: WakeflowSha256DigestText
}
export interface PendingTestRetestPreviousTarget {
targetTaskId: TargetTaskId
taskPackageId: TaskPackageId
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
export const WAKEFLOW_DEMAND_AGGREGATE_STATE_SCHEMA = restoreGeneratedSchema("{\"$schema\":\"https://json-schema.org/draft/2020-12/schema\",\"$id\":\"urn:wakeflow:governance:demand:aggregate-state:v1\",\"x-wakeflow-runtime-export\":\"WAKEFLOW_DEMAND_AGGREGATE_STATE_SCHEMA\",\"title\":\"WakeflowDemandAggregateState\",\"description\":\"由 Demand domain event reducer 唯一生成的最小业务 Aggregate state。\",\"$comment\":\"stream revision、event tail 与 snapshot metadata 不进入本状态；authorityDigest 是 TaskPackage 准入所需的 publication 派生事实。managedEvidence 只在首个Evidence Event后出现，并仅投影ID与双摘要selector；完整Manifest留在Event。当前测试任务包只指向当前测试合同；旧 Test Target 保留其 Card、attempt、Result 与 Decision 历史。pendingTestRetest 只投影已授权但尚未由新 Card 消费的一次复测（产品缺陷修复之后的，或使用者选了换合同之后的），不复制完整 Authorization 或回答。Pod不以空占位字段提前进入状态模型。\",\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"artifactKind\",\"schemaVersion\",\"demandId\",\"authorityDigest\",\"lifecycle\",\"targetTasks\"],\"properties\":{\"artifactKind\":{\"const\":\"wakeflow-demand-aggregate-state\"},\"schemaVersion\":{\"const\":1},\"demandId\":{\"$ref\":\"#/$defs/demandId\"},\"authorityDigest\":{\"$ref\":\"urn:wakeflow:foundation:crypto:sha256-digest:v1\"},\"lifecycle\":{\"enum\":[\"active\",\"cancelled\",\"completed\"]},\"targetTasks\":{\"type\":\"array\",\"maxItems\":10000,\"items\":{\"$ref\":\"#/$defs/targetTask\"}},\"managedEvidence\":{\"type\":\"array\",\"minItems\":1,\"maxItems\":10000,\"items\":{\"$ref\":\"#/$defs/managedEvidenceSummary\"}},\"pendingTestRetest\":{\"$ref\":\"#/$defs/pendingTestRetest\"},\"awaitingDecision\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"escalationEventId\",\"issue\",\"source\"],\"properties\":{\"escalationEventId\":{\"$ref\":\"#/$defs/demandEventId\"},\"issue\":{\"type\":\"string\",\"minLength\":1,\"maxLength\":8192,\"pattern\":\"^(?!\\\\s)[\\\\s\\\\S]*\\\\S$\"},\"source\":{\"oneOf\":[{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"kind\",\"targetTaskId\",\"reworkCount\"],\"properties\":{\"kind\":{\"const\":\"rework-brake\"},\"targetTaskId\":{\"type\":\"string\",\"pattern\":\"^target-task_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"reworkCount\":{\"type\":\"integer\",\"minimum\":1,\"maximum\":1024}}},{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"kind\",\"targetTaskId\",\"targetReviewDecisionId\",\"decisionDigest\"],\"properties\":{\"kind\":{\"const\":\"review-decision\"},\"targetTaskId\":{\"type\":\"string\",\"pattern\":\"^target-task_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"targetReviewDecisionId\":{\"type\":\"string\",\"pattern\":\"^target-review-decision_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"decisionDigest\":{\"$ref\":\"urn:wakeflow:foundation:crypto:sha256-digest:v1\"}}}]}}},\"supplements\":{\"description\":\"历次 requirement-supplement 续接并入的 supplement 需求包，按并入顺序；它们的验收标准与源需求的一起构成本 Demand 的验收全集。没有并入过时省略，既有状态摘要不变。\",\"type\":\"array\",\"minItems\":1,\"items\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"requirementId\",\"recordRef\",\"recordDigest\"],\"properties\":{\"requirementId\":{\"type\":\"string\",\"pattern\":\"^requirement_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"recordRef\":{\"$ref\":\"urn:wakeflow:foundation:filesystem:portable-resource-path:v1\"},\"recordDigest\":{\"$ref\":\"urn:wakeflow:foundation:crypto:sha256-digest:v1\"}}}},\"continuation\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"eventId\",\"kind\",\"planningRequired\"],\"properties\":{\"eventId\":{\"$ref\":\"#/$defs/demandEventId\"},\"kind\":{\"enum\":[\"optimization\",\"requirement-supplement\",\"verified-bug\"]},\"planningRequired\":{\"type\":\"boolean\"},\"historicalTestTargetIds\":{\"description\":\"续接那一刻已存在的 test 目标：它们是上一轮的历史，不再算作未终结或当前的测试代际。空时省略。\",\"type\":\"array\",\"minItems\":1,\"uniqueItems\":true,\"items\":{\"$ref\":\"#/$defs/targetTaskId\"}}}}},\"allOf\":[{\"if\":{\"type\":\"object\",\"properties\":{\"lifecycle\":{\"const\":\"completed\"}},\"required\":[\"lifecycle\"]},\"then\":{\"type\":\"object\",\"properties\":{\"targetTasks\":{\"type\":\"array\",\"items\":{\"type\":\"object\",\"allOf\":[{\"if\":{\"properties\":{\"workType\":{\"const\":\"test\"}},\"required\":[\"workType\"]},\"then\":{\"properties\":{\"phase\":{\"enum\":[\"test-accepted\",\"test-product-defect\",\"test-contract-replaced\"]}}},\"else\":{\"properties\":{\"phase\":{\"enum\":[\"accepted\",\"superseded\"]}}}}]}}}}}],\"$defs\":{\"demandId\":{\"type\":\"string\",\"pattern\":\"^demand_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"evidenceId\":{\"type\":\"string\",\"pattern\":\"^evidence_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"managedEvidenceSummary\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"evidenceId\",\"kind\",\"manifestDigest\",\"payloadArtifactDigest\"],\"properties\":{\"evidenceId\":{\"$ref\":\"#/$defs/evidenceId\"},\"kind\":{\"enum\":[\"hook-observation\",\"transcript\",\"test-output\",\"diff\",\"document\",\"link\",\"commit\"]},\"manifestDigest\":{\"$ref\":\"urn:wakeflow:foundation:crypto:sha256-digest:v1\"},\"payloadArtifactDigest\":{\"$ref\":\"urn:wakeflow:foundation:crypto:sha256-digest:v1\"}}},\"targetTaskId\":{\"type\":\"string\",\"pattern\":\"^target-task_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"taskPackageId\":{\"type\":\"string\",\"pattern\":\"^task-package_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"repositoryId\":{\"type\":\"string\",\"pattern\":\"^repository_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"windowId\":{\"type\":\"string\",\"pattern\":\"^window_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"anchorId\":{\"type\":\"string\",\"minLength\":1,\"maxLength\":128,\"pattern\":\"^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$\"},\"stepId\":{\"type\":\"string\",\"pattern\":\"^ts-[1-9][0-9]?$\"},\"targetTask\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"targetTaskId\",\"taskPackageId\",\"taskPackageDigest\",\"windowId\",\"phase\"],\"properties\":{\"targetTaskId\":{\"$ref\":\"#/$defs/targetTaskId\"},\"taskPackageId\":{\"$ref\":\"#/$defs/taskPackageId\"},\"taskPackageDigest\":{\"$ref\":\"urn:wakeflow:foundation:crypto:sha256-digest:v1\"},\"workType\":{\"const\":\"test\"},\"repositoryId\":{\"$ref\":\"#/$defs/repositoryId\"},\"windowId\":{\"$ref\":\"#/$defs/windowId\"},\"commitExpectation\":{\"enum\":[\"commit\",\"leave-uncommitted\"]},\"acceptanceAnchorIds\":{\"type\":\"array\",\"minItems\":1,\"maxItems\":32,\"uniqueItems\":true,\"items\":{\"$ref\":\"#/$defs/anchorId\"}},\"phase\":{\"enum\":[\"planned\",\"test-delivery-prepared\",\"test-host-effect-accepted\",\"test-host-effect-indeterminate\",\"test-host-effect-rejected\",\"test-result-reported\",\"test-accepted\",\"test-another-attempt-requested\",\"test-product-defect\",\"test-review-blocked\",\"test-escalated\",\"test-harness-defect\",\"test-contract-replaced\",\"delivery-prepared\",\"host-effect-accepted\",\"host-effect-indeterminate\",\"host-effect-rejected\",\"result-reported\",\"accepted\",\"product-defect-rework-requested\",\"rework-requested\",\"escalated\",\"review-blocked\",\"superseded\"]},\"currentDelivery\":{\"oneOf\":[{\"$ref\":\"#/$defs/currentDelivery\"},{\"$ref\":\"#/$defs/testCurrentDelivery\"},{\"$ref\":\"#/$defs/testObservedCurrentDelivery\"},{\"$ref\":\"#/$defs/testResultCurrentDelivery\"},{\"$ref\":\"#/$defs/testReviewedCurrentDelivery\"}]},\"testAttempts\":{\"type\":\"array\",\"minItems\":1,\"maxItems\":10,\"items\":{\"$ref\":\"#/$defs/testAttemptState\"}},\"productDefectRemediation\":{\"$ref\":\"#/$defs/productDefectRemediation\"},\"reworkCount\":{\"type\":\"integer\",\"minimum\":1,\"maximum\":1024},\"supersededByTargetTaskId\":{\"$ref\":\"#/$defs/targetTaskId\"},\"supersededTargetResultIds\":{\"type\":\"array\",\"maxItems\":32,\"uniqueItems\":true,\"items\":{\"type\":\"string\",\"pattern\":\"^target-result_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"}}},\"allOf\":[{\"if\":{\"properties\":{\"phase\":{\"const\":\"test-host-effect-accepted\"}},\"required\":[\"phase\"]},\"then\":{\"properties\":{\"currentDelivery\":{\"type\":\"object\",\"properties\":{\"outcome\":{\"type\":\"object\",\"properties\":{\"disposition\":{\"const\":\"accepted\"},\"claimHandling\":{\"const\":\"retain\"}}}}}}}},{\"if\":{\"properties\":{\"phase\":{\"const\":\"test-host-effect-indeterminate\"}},\"required\":[\"phase\"]},\"then\":{\"properties\":{\"currentDelivery\":{\"type\":\"object\",\"properties\":{\"outcome\":{\"type\":\"object\",\"properties\":{\"disposition\":{\"const\":\"indeterminate\"},\"claimHandling\":{\"const\":\"retain\"}}}}}}}},{\"if\":{\"properties\":{\"phase\":{\"const\":\"test-host-effect-rejected\"}},\"required\":[\"phase\"]},\"then\":{\"properties\":{\"currentDelivery\":{\"type\":\"object\",\"properties\":{\"outcome\":{\"type\":\"object\",\"properties\":{\"disposition\":{\"const\":\"rejected-before-send\"},\"claimHandling\":{\"const\":\"release-authorized\"}}}}}}}},{\"if\":{\"properties\":{\"phase\":{\"const\":\"product-defect-rework-requested\"}},\"required\":[\"phase\"]},\"then\":{\"required\":[\"productDefectRemediation\"],\"properties\":{\"workType\":false,\"productDefectRemediation\":{\"$ref\":\"#/$defs/productDefectRemediation\"}}},\"else\":{\"properties\":{\"productDefectRemediation\":false}}},{\"if\":{\"properties\":{\"workType\":{\"const\":\"test\"},\"phase\":{\"enum\":[\"test-accepted\",\"test-another-attempt-requested\",\"test-product-defect\",\"test-review-blocked\",\"test-escalated\",\"test-harness-defect\",\"test-contract-replaced\"]}},\"required\":[\"workType\",\"phase\"]},\"then\":{\"required\":[\"currentDelivery\",\"testAttempts\"],\"properties\":{\"currentDelivery\":{\"$ref\":\"#/$defs/testReviewedCurrentDelivery\"},\"testAttempts\":{\"type\":\"array\",\"minItems\":1,\"maxItems\":10,\"items\":{\"$ref\":\"#/$defs/testAttemptState\"}}}}},{\"if\":{\"properties\":{\"workType\":{\"const\":\"test\"},\"phase\":{\"const\":\"test-result-reported\"}},\"required\":[\"workType\",\"phase\"]},\"then\":{\"required\":[\"currentDelivery\",\"testAttempts\"],\"properties\":{\"currentDelivery\":{\"$ref\":\"#/$defs/testResultCurrentDelivery\"},\"testAttempts\":{\"type\":\"array\",\"minItems\":1,\"maxItems\":10,\"items\":{\"$ref\":\"#/$defs/testAttemptState\"}}}}},{\"if\":{\"properties\":{\"workType\":{\"const\":\"test\"},\"phase\":{\"enum\":[\"test-host-effect-accepted\",\"test-host-effect-indeterminate\",\"test-host-effect-rejected\"]}},\"required\":[\"workType\",\"phase\"]},\"then\":{\"required\":[\"currentDelivery\",\"testAttempts\"],\"properties\":{\"currentDelivery\":{\"$ref\":\"#/$defs/testObservedCurrentDelivery\"},\"testAttempts\":{\"type\":\"array\",\"minItems\":1,\"maxItems\":10,\"items\":{\"$ref\":\"#/$defs/testAttemptState\"}}}}},{\"if\":{\"properties\":{\"workType\":{\"const\":\"test\"},\"phase\":{\"const\":\"planned\"}},\"required\":[\"workType\",\"phase\"]},\"then\":{\"properties\":{\"currentDelivery\":false,\"testAttempts\":false}}},{\"if\":{\"properties\":{\"workType\":{\"const\":\"test\"},\"phase\":{\"const\":\"test-delivery-prepared\"}},\"required\":[\"workType\",\"phase\"]},\"then\":{\"required\":[\"currentDelivery\",\"testAttempts\"],\"properties\":{\"currentDelivery\":{\"$ref\":\"#/$defs/testCurrentDelivery\"},\"testAttempts\":{\"type\":\"array\",\"minItems\":1,\"maxItems\":10,\"items\":{\"$ref\":\"#/$defs/testAttemptState\"}}}}},{\"if\":{\"properties\":{\"phase\":{\"const\":\"planned\"}},\"required\":[\"phase\"]},\"then\":{\"properties\":{\"currentDelivery\":false}}},{\"if\":{\"properties\":{\"phase\":{\"const\":\"delivery-prepared\"}},\"required\":[\"phase\"]},\"then\":{\"required\":[\"currentDelivery\"],\"properties\":{\"currentDelivery\":{\"type\":\"object\",\"properties\":{\"outcome\":false,\"targetResult\":false,\"reviewDecision\":false}}}}},{\"if\":{\"properties\":{\"phase\":{\"const\":\"host-effect-accepted\"}},\"required\":[\"phase\"]},\"then\":{\"required\":[\"currentDelivery\"],\"properties\":{\"currentDelivery\":{\"type\":\"object\",\"required\":[\"outcome\"],\"properties\":{\"targetResult\":false,\"reviewDecision\":false,\"outcome\":{\"type\":\"object\",\"required\":[\"disposition\",\"claimHandling\"],\"properties\":{\"disposition\":{\"const\":\"accepted\"},\"claimHandling\":{\"const\":\"retain\"}}}}}}}},{\"if\":{\"properties\":{\"phase\":{\"const\":\"host-effect-indeterminate\"}},\"required\":[\"phase\"]},\"then\":{\"required\":[\"currentDelivery\"],\"properties\":{\"currentDelivery\":{\"type\":\"object\",\"required\":[\"outcome\"],\"properties\":{\"targetResult\":false,\"reviewDecision\":false,\"outcome\":{\"type\":\"object\",\"required\":[\"disposition\",\"claimHandling\"],\"properties\":{\"disposition\":{\"const\":\"indeterminate\"},\"claimHandling\":{\"const\":\"retain\"}}}}}}}},{\"if\":{\"properties\":{\"phase\":{\"const\":\"host-effect-rejected\"}},\"required\":[\"phase\"]},\"then\":{\"required\":[\"currentDelivery\"],\"properties\":{\"currentDelivery\":{\"type\":\"object\",\"required\":[\"outcome\"],\"properties\":{\"targetResult\":false,\"reviewDecision\":false,\"outcome\":{\"type\":\"object\",\"required\":[\"disposition\",\"claimHandling\"],\"properties\":{\"disposition\":{\"const\":\"rejected-before-send\"},\"claimHandling\":{\"const\":\"release-authorized\"}}}}}}}},{\"if\":{\"properties\":{\"phase\":{\"const\":\"result-reported\"}},\"required\":[\"phase\"]},\"then\":{\"required\":[\"currentDelivery\"],\"properties\":{\"currentDelivery\":{\"type\":\"object\",\"required\":[\"outcome\",\"targetResult\"],\"properties\":{\"outcome\":{\"type\":\"object\",\"required\":[\"disposition\"],\"properties\":{\"disposition\":{\"enum\":[\"accepted\",\"indeterminate\"]}}},\"targetResult\":{},\"reviewDecision\":false}}}}},{\"if\":{\"properties\":{\"phase\":{\"enum\":[\"accepted\",\"product-defect-rework-requested\",\"rework-requested\",\"escalated\",\"review-blocked\"]}},\"required\":[\"phase\"]},\"then\":{\"required\":[\"currentDelivery\"],\"properties\":{\"currentDelivery\":{\"type\":\"object\",\"required\":[\"outcome\",\"targetResult\",\"reviewDecision\"],\"properties\":{\"outcome\":{\"type\":\"object\",\"required\":[\"disposition\"],\"properties\":{\"disposition\":{\"enum\":[\"accepted\",\"indeterminate\"]}}},\"targetResult\":{},\"reviewDecision\":{}}}}}},{\"if\":{\"properties\":{\"phase\":{\"const\":\"product-defect-rework-requested\"}},\"required\":[\"phase\"]},\"then\":{\"properties\":{\"currentDelivery\":{\"type\":\"object\",\"properties\":{\"reviewDecision\":{\"type\":\"object\",\"properties\":{\"decision\":{\"const\":\"accept\"}}}}}}}},{\"if\":{\"properties\":{\"phase\":{\"const\":\"accepted\"}},\"required\":[\"phase\"]},\"then\":{\"properties\":{\"currentDelivery\":{\"type\":\"object\",\"properties\":{\"reviewDecision\":{\"type\":\"object\",\"properties\":{\"decision\":{\"const\":\"accept\"}}}}}}}},{\"if\":{\"properties\":{\"phase\":{\"const\":\"rework-requested\"}},\"required\":[\"phase\"]},\"then\":{\"properties\":{\"currentDelivery\":{\"type\":\"object\",\"properties\":{\"reviewDecision\":{\"type\":\"object\",\"properties\":{\"decision\":{\"const\":\"rework\"}}}}}}}},{\"if\":{\"properties\":{\"phase\":{\"const\":\"escalated\"}},\"required\":[\"phase\"]},\"then\":{\"properties\":{\"currentDelivery\":{\"type\":\"object\",\"properties\":{\"reviewDecision\":{\"type\":\"object\",\"properties\":{\"decision\":{\"const\":\"escalate\"}}}}}}}},{\"if\":{\"properties\":{\"phase\":{\"const\":\"review-blocked\"}},\"required\":[\"phase\"]},\"then\":{\"properties\":{\"currentDelivery\":{\"type\":\"object\",\"properties\":{\"reviewDecision\":{\"type\":\"object\",\"properties\":{\"decision\":{\"const\":\"blocked\"}}}}}}}},{\"if\":{\"properties\":{\"phase\":{\"const\":\"superseded\"}},\"required\":[\"phase\"]},\"then\":{\"required\":[\"supersededByTargetTaskId\",\"repositoryId\"],\"properties\":{\"workType\":false,\"currentDelivery\":false,\"productDefectRemediation\":false,\"supersededByTargetTaskId\":{\"$ref\":\"#/$defs/targetTaskId\"},\"repositoryId\":{\"$ref\":\"#/$defs/repositoryId\"}}},\"else\":{\"properties\":{\"supersededByTargetTaskId\":false}}}]},\"targetDeliveryId\":{\"type\":\"string\",\"pattern\":\"^target-delivery_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"bindingId\":{\"type\":\"string\",\"pattern\":\"^window_binding_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"currentDelivery\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"deliveryId\",\"envelopeDigest\",\"promptDigest\",\"generation\",\"hostId\",\"bindingId\",\"fence\"],\"properties\":{\"deliveryId\":{\"$ref\":\"#/$defs/targetDeliveryId\"},\"envelopeDigest\":{\"$ref\":\"urn:wakeflow:foundation:crypto:sha256-digest:v1\"},\"promptDigest\":{\"$ref\":\"urn:wakeflow:foundation:crypto:sha256-digest:v1\"},\"generation\":{\"type\":\"integer\",\"minimum\":1,\"maximum\":4},\"hostId\":{\"enum\":[\"codex\",\"claude-code\"]},\"bindingId\":{\"$ref\":\"#/$defs/bindingId\"},\"fence\":{\"$ref\":\"#/$defs/fence\"},\"outcome\":{\"$ref\":\"#/$defs/outcome\"},\"targetResult\":{\"$ref\":\"#/$defs/targetResult\"},\"reviewDecision\":{\"$ref\":\"#/$defs/reviewDecision\"}}},\"testCurrentDelivery\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"deliveryId\",\"envelopeDigest\",\"promptDigest\",\"generation\",\"hostId\",\"bindingId\",\"fence\",\"testAttemptId\"],\"properties\":{\"deliveryId\":{\"$ref\":\"#/$defs/targetDeliveryId\"},\"envelopeDigest\":{\"$ref\":\"urn:wakeflow:foundation:crypto:sha256-digest:v1\"},\"promptDigest\":{\"$ref\":\"urn:wakeflow:foundation:crypto:sha256-digest:v1\"},\"generation\":{\"type\":\"integer\",\"minimum\":1,\"maximum\":4},\"hostId\":{\"enum\":[\"codex\",\"claude-code\"]},\"bindingId\":{\"$ref\":\"#/$defs/bindingId\"},\"fence\":{\"$ref\":\"#/$defs/fence\"},\"testAttemptId\":{\"type\":\"string\",\"pattern\":\"^test-attempt_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"}}},\"testObservedCurrentDelivery\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"deliveryId\",\"envelopeDigest\",\"promptDigest\",\"generation\",\"hostId\",\"bindingId\",\"fence\",\"testAttemptId\",\"outcome\"],\"properties\":{\"deliveryId\":{\"$ref\":\"#/$defs/targetDeliveryId\"},\"envelopeDigest\":{\"$ref\":\"urn:wakeflow:foundation:crypto:sha256-digest:v1\"},\"promptDigest\":{\"$ref\":\"urn:wakeflow:foundation:crypto:sha256-digest:v1\"},\"generation\":{\"type\":\"integer\",\"minimum\":1,\"maximum\":4},\"hostId\":{\"enum\":[\"codex\",\"claude-code\"]},\"bindingId\":{\"$ref\":\"#/$defs/bindingId\"},\"fence\":{\"$ref\":\"#/$defs/fence\"},\"testAttemptId\":{\"type\":\"string\",\"pattern\":\"^test-attempt_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"outcome\":{\"$ref\":\"#/$defs/outcome\"}}},\"testResultCurrentDelivery\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"deliveryId\",\"envelopeDigest\",\"promptDigest\",\"generation\",\"hostId\",\"bindingId\",\"fence\",\"testAttemptId\",\"outcome\",\"targetResult\"],\"properties\":{\"deliveryId\":{\"$ref\":\"#/$defs/targetDeliveryId\"},\"envelopeDigest\":{\"$ref\":\"urn:wakeflow:foundation:crypto:sha256-digest:v1\"},\"promptDigest\":{\"$ref\":\"urn:wakeflow:foundation:crypto:sha256-digest:v1\"},\"generation\":{\"type\":\"integer\",\"minimum\":1,\"maximum\":4},\"hostId\":{\"enum\":[\"codex\",\"claude-code\"]},\"bindingId\":{\"$ref\":\"#/$defs/bindingId\"},\"fence\":{\"$ref\":\"#/$defs/fence\"},\"testAttemptId\":{\"type\":\"string\",\"pattern\":\"^test-attempt_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"outcome\":{\"$ref\":\"#/$defs/outcome\"},\"targetResult\":{\"$ref\":\"#/$defs/targetResult\"}}},\"testReviewedCurrentDelivery\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"deliveryId\",\"envelopeDigest\",\"promptDigest\",\"generation\",\"hostId\",\"bindingId\",\"fence\",\"testAttemptId\",\"outcome\",\"targetResult\",\"reviewDecision\"],\"properties\":{\"deliveryId\":{\"$ref\":\"#/$defs/targetDeliveryId\"},\"envelopeDigest\":{\"$ref\":\"urn:wakeflow:foundation:crypto:sha256-digest:v1\"},\"promptDigest\":{\"$ref\":\"urn:wakeflow:foundation:crypto:sha256-digest:v1\"},\"generation\":{\"type\":\"integer\",\"minimum\":1,\"maximum\":4},\"hostId\":{\"enum\":[\"codex\",\"claude-code\"]},\"bindingId\":{\"$ref\":\"#/$defs/bindingId\"},\"fence\":{\"$ref\":\"#/$defs/fence\"},\"testAttemptId\":{\"type\":\"string\",\"pattern\":\"^test-attempt_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"outcome\":{\"$ref\":\"#/$defs/outcome\"},\"targetResult\":{\"$ref\":\"#/$defs/targetResult\"},\"reviewDecision\":{\"$ref\":\"#/$defs/testReviewDecision\"}}},\"testAttemptState\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"attempt\",\"delivery\"],\"properties\":{\"attempt\":{\"$ref\":\"urn:wakeflow:governance:testing:test-execution-attempt:v1\"},\"delivery\":{\"$ref\":\"#/$defs/testAttemptDelivery\"}}},\"claimId\":{\"type\":\"string\",\"pattern\":\"^work-claim_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"demandEventId\":{\"type\":\"string\",\"pattern\":\"^demand-event_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"targetResult\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"targetResultId\",\"resultDigest\",\"outcome\",\"reportedAt\",\"claimHandling\",\"callback\"],\"properties\":{\"targetResultId\":{\"type\":\"string\",\"pattern\":\"^target-result_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"resultDigest\":{\"$ref\":\"urn:wakeflow:foundation:crypto:sha256-digest:v1\"},\"outcome\":{\"enum\":[\"completed\",\"blocked\",\"needs-review\"]},\"reportedAt\":{\"$ref\":\"urn:wakeflow:foundation:time:utc-instant:v1\"},\"claimHandling\":{\"const\":\"release-authorized\"},\"callback\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"callbackId\",\"generation\",\"promptDigest\",\"issuedAt\",\"controllerWindowId\",\"bindingId\"],\"properties\":{\"callbackId\":{\"$ref\":\"#/$defs/targetDeliveryId\"},\"generation\":{\"type\":\"integer\",\"minimum\":1,\"maximum\":4},\"promptDigest\":{\"$ref\":\"urn:wakeflow:foundation:crypto:sha256-digest:v1\"},\"issuedAt\":{\"$ref\":\"urn:wakeflow:foundation:time:utc-instant:v1\"},\"controllerWindowId\":{\"$ref\":\"#/$defs/windowId\"},\"bindingId\":{\"$ref\":\"#/$defs/bindingId\"}}}}},\"targetReviewDecisionId\":{\"type\":\"string\",\"pattern\":\"^target-review-decision_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"reviewDecision\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"targetReviewDecisionId\",\"decisionDigest\",\"decision\",\"controllerWindowId\",\"decidedAt\"],\"properties\":{\"targetReviewDecisionId\":{\"$ref\":\"#/$defs/targetReviewDecisionId\"},\"decisionDigest\":{\"$ref\":\"urn:wakeflow:foundation:crypto:sha256-digest:v1\"},\"decision\":{\"enum\":[\"accept\",\"rework\",\"blocked\",\"escalate\"]},\"controllerWindowId\":{\"$ref\":\"#/$defs/windowId\"},\"decidedAt\":{\"$ref\":\"urn:wakeflow:foundation:time:utc-instant:v1\"}}},\"productDefectRemediation\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"productDefectRemediationId\",\"authorizationDigest\",\"testReviewDecisionId\",\"testReviewDecisionDigest\",\"failedStepIds\",\"correctionObjective\",\"authorizedAt\"],\"properties\":{\"productDefectRemediationId\":{\"type\":\"string\",\"pattern\":\"^product-defect-remediation_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"authorizationDigest\":{\"$ref\":\"urn:wakeflow:foundation:crypto:sha256-digest:v1\"},\"testReviewDecisionId\":{\"$ref\":\"#/$defs/targetReviewDecisionId\"},\"testReviewDecisionDigest\":{\"$ref\":\"urn:wakeflow:foundation:crypto:sha256-digest:v1\"},\"failedStepIds\":{\"type\":\"array\",\"minItems\":1,\"maxItems\":20,\"uniqueItems\":true,\"items\":{\"$ref\":\"#/$defs/stepId\"}},\"correctionObjective\":{\"type\":\"string\",\"minLength\":1,\"maxLength\":8192,\"pattern\":\"^(?!\\\\s)(?![\\\\s\\\\S]*\\\\r)(?![\\\\s\\\\S]*[\\\\u0000-\\\\u0009\\\\u000b-\\\\u001f\\\\u007f-\\\\u009f])[\\\\s\\\\S]*\\\\S$\"},\"authorizedAt\":{\"$ref\":\"urn:wakeflow:foundation:time:utc-instant:v1\"}}},\"testReviewDecision\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"targetReviewDecisionId\",\"decisionDigest\",\"decision\",\"controllerWindowId\",\"decidedAt\"],\"properties\":{\"targetReviewDecisionId\":{\"$ref\":\"#/$defs/targetReviewDecisionId\"},\"decisionDigest\":{\"$ref\":\"urn:wakeflow:foundation:crypto:sha256-digest:v1\"},\"decision\":{\"enum\":[\"accept\",\"request-another-attempt\",\"blocked\",\"escalate\"]},\"controllerWindowId\":{\"$ref\":\"#/$defs/windowId\"},\"decidedAt\":{\"$ref\":\"urn:wakeflow:foundation:time:utc-instant:v1\"}}},\"pendingTestRetest\":{\"$comment\":\"两种待复测（1.4.11 B4）：产品缺陷修复授权写下的 product-defect-retest，与使用者回答 replace-test-contract 写下的 test-contract-replacement；后者引用那次升级与回答的事件，不复制回答正文。\",\"oneOf\":[{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"kind\",\"previousTestTarget\",\"testReviewDecision\",\"productDefectRemediation\"],\"properties\":{\"kind\":{\"const\":\"product-defect-retest\"},\"testReviewDecision\":{\"$ref\":\"#/$defs/pendingTestRetestReviewDecision\"},\"productDefectRemediation\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"productDefectRemediationId\",\"authorizationDigest\"],\"properties\":{\"productDefectRemediationId\":{\"type\":\"string\",\"pattern\":\"^product-defect-remediation_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"authorizationDigest\":{\"$ref\":\"urn:wakeflow:foundation:crypto:sha256-digest:v1\"}}},\"previousTestTarget\":{\"$ref\":\"#/$defs/pendingTestRetestPreviousTarget\"}}},{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"kind\",\"previousTestTarget\",\"testReviewDecision\",\"userDecision\"],\"properties\":{\"kind\":{\"const\":\"test-contract-replacement\"},\"testReviewDecision\":{\"$ref\":\"#/$defs/pendingTestRetestReviewDecision\"},\"userDecision\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"escalationEventId\",\"decisionEventId\"],\"properties\":{\"escalationEventId\":{\"$ref\":\"#/$defs/demandEventId\"},\"decisionEventId\":{\"$ref\":\"#/$defs/demandEventId\"}}},\"previousTestTarget\":{\"$ref\":\"#/$defs/pendingTestRetestPreviousTarget\"}}}]},\"pendingTestRetestReviewDecision\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"targetReviewDecisionId\",\"decisionDigest\"],\"properties\":{\"targetReviewDecisionId\":{\"$ref\":\"#/$defs/targetReviewDecisionId\"},\"decisionDigest\":{\"$ref\":\"urn:wakeflow:foundation:crypto:sha256-digest:v1\"}}},\"pendingTestRetestPreviousTarget\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"targetTaskId\",\"taskPackageId\",\"taskPackageDigest\"],\"properties\":{\"targetTaskId\":{\"$ref\":\"#/$defs/targetTaskId\"},\"taskPackageId\":{\"$ref\":\"#/$defs/taskPackageId\"},\"taskPackageDigest\":{\"$ref\":\"urn:wakeflow:foundation:crypto:sha256-digest:v1\"}}},\"fence\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"claimId\",\"claimDigest\",\"streamRevision\"],\"properties\":{\"claimId\":{\"$ref\":\"#/$defs/claimId\"},\"claimDigest\":{\"$ref\":\"urn:wakeflow:foundation:crypto:sha256-digest:v1\"},\"streamRevision\":{\"type\":\"integer\",\"minimum\":2,\"maximum\":9007199254740991}}},\"outcome\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"outcomeDigest\",\"disposition\",\"evidenceKind\",\"readbackStatus\",\"claimHandling\",\"observedAt\"],\"properties\":{\"outcomeDigest\":{\"$ref\":\"urn:wakeflow:foundation:crypto:sha256-digest:v1\"},\"disposition\":{\"enum\":[\"accepted\",\"indeterminate\",\"rejected-before-send\"]},\"evidenceKind\":{\"enum\":[\"hook-record\",\"hook-record-identity\",\"host-send-return\",\"agent-declaration\",\"controller-resolution\"]},\"readbackStatus\":{\"enum\":[\"confirmed\",\"pending\",\"unavailable\"]},\"claimHandling\":{\"enum\":[\"retain\",\"release-authorized\"]},\"observedAt\":{\"$ref\":\"urn:wakeflow:foundation:time:utc-instant:v1\"}}},\"testAttemptDelivery\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"deliveryId\",\"envelopeDigest\",\"preparedAt\"],\"properties\":{\"deliveryId\":{\"$ref\":\"#/$defs/targetDeliveryId\"},\"envelopeDigest\":{\"$ref\":\"urn:wakeflow:foundation:crypto:sha256-digest:v1\"},\"preparedAt\":{\"$ref\":\"urn:wakeflow:foundation:time:utc-instant:v1\"}}}}}") as RuntimeJsonSchema<WakeflowDemandAggregateState>;
