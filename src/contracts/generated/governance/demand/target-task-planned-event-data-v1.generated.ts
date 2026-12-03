/**
 * 此文件由 Wakeflow JSON Schema 生成，禁止手工修改。
 * Source: src/contracts/schemas/governance/demand/target-task-planned-event-data-v1.schema.json
 */

import type { Sha256Digest as WakeflowBrandSha256Digest } from "../../../../foundation/crypto/sha256.js";
import type { PrefixedUuidV4 as WakeflowBrandPrefixedUuidV4 } from "../../../../foundation/identity/uuid-v4.js";
import type { RuntimeJsonSchema } from "../../../../foundation/schema/runtime-json-schema.js";

/**
 * Controller 为一个目标窗口规划的不可变 Target Task 执行合同。
 */
export type WakeflowTaskPackage = ({
artifactKind: "wakeflow-task-package"
schemaVersion: 1
programId: WakeflowBrandPrefixedUuidV4<"program">
configDigest: WakeflowSha256DigestText
demandId: WakeflowBrandPrefixedUuidV4<"demand">
demandAuthorityDigest: WakeflowSha256DigestText
taskPackageId: WakeflowBrandPrefixedUuidV4<"task-package">
targetTaskId: WakeflowBrandPrefixedUuidV4<"target-task">
createdAt: WakeflowUtcInstantText
assignment: (ImplementationAssignment | TestAssignment)
workType: ("implementation" | "test")
objective: string
confirmedContext: NonEmptyTextList
/**
 * @minItems 1
 * @maxItems 32
 */
selectedAuthorityRefs: [WakeflowLedgerAuthorityMemberReference, ...(WakeflowLedgerAuthorityMemberReference)[]]
boundaries: Boundaries
completionExpectations: NonEmptyTextList
commitExpectation?: ("commit" | "leave-uncommitted")
/**
 * @maxItems 32
 */
acceptanceAnchors: AcceptanceAnchor[]
lineage?: ((null | {
kind: "replacement"
replacesTargetTaskId: WakeflowBrandPrefixedUuidV4<"target-task">
} | {
kind: "continuation"
continuesTargetTaskId: WakeflowBrandPrefixedUuidV4<"target-task">
}) | (null | {
kind: "retest"
retestsTargetTaskId: WakeflowBrandPrefixedUuidV4<"target-task">
productDefectRemediationId: WakeflowBrandPrefixedUuidV4<"product-defect-remediation">
authorizationDigest: WakeflowSha256DigestText
} | {
kind: "contract-replacement"
retestsTargetTaskId: WakeflowBrandPrefixedUuidV4<"target-task">
escalationEventId: WakeflowBrandPrefixedUuidV4<"demand-event">
decisionEventId: WakeflowBrandPrefixedUuidV4<"demand-event">
}))
planReview?: ({
reviewer: "controller"
} | {
reviewer: "user"
confirmedAt: WakeflowUtcInstantText
})
sectionAnchors?: SectionAnchors
testContract?: TestContract
implementationBaselines?: ImplementationBaselines
dependsOn?: DependsOn
requiredEvidenceKinds?: RequiredEvidenceKinds
})
/**
 * Wakeflow portable records 使用的完整 lowercase SHA-256 digest 文本；算法前缀和 256-bit hexadecimal payload 都属于词法合同。
 */
export type WakeflowSha256DigestText = WakeflowBrandSha256Digest
/**
 * Wakeflow 持久记录与事件使用的严格 UTC instant 文本：四位年份、大写 T/Z，并允许省略小数秒或保留 1 至 9 位小数秒。
 */
export type WakeflowUtcInstantText = string
/**
 * @minItems 1
 * @maxItems 32
 */
export type NonEmptyTextList = [string, ...(string)[]]
/**
 * Wakeflow 持久协议使用的根内逻辑资源路径：以正斜杠分段、非空、相对且已经处于唯一结构形式。
 */
export type WakeflowPortableResourcePathText = string
/**
 * @maxItems 32
 */
export type TextList = string[]
/**
 * @maxItems 32
 */
export type SectionAnchors = string[]
/**
 * @minItems 1
 * @maxItems 32
 */
export type ImplementationBaselines = [ImplementationBaseline, ...(ImplementationBaseline)[]]
/**
 * 实现目标在投递准备前必须已接受的其他实现目标（本 Demand 已规划的目标；R4，§13.210）。
 *
 * @maxItems 32
 */
export type DependsOn = WakeflowBrandPrefixedUuidV4<"target-task">[]
/**
 * 完成前本 Demand 必须持有的受管证据种类（取所有已规划包的并集；R4，§13.210）。
 *
 * @maxItems 7
 */
export type RequiredEvidenceKinds = []|[("hook-observation" | "transcript" | "test-output" | "diff" | "document" | "link" | "commit")]|[("hook-observation" | "transcript" | "test-output" | "diff" | "document" | "link" | "commit"), ("hook-observation" | "transcript" | "test-output" | "diff" | "document" | "link" | "commit")]|[("hook-observation" | "transcript" | "test-output" | "diff" | "document" | "link" | "commit"), ("hook-observation" | "transcript" | "test-output" | "diff" | "document" | "link" | "commit"), ("hook-observation" | "transcript" | "test-output" | "diff" | "document" | "link" | "commit")]|[("hook-observation" | "transcript" | "test-output" | "diff" | "document" | "link" | "commit"), ("hook-observation" | "transcript" | "test-output" | "diff" | "document" | "link" | "commit"), ("hook-observation" | "transcript" | "test-output" | "diff" | "document" | "link" | "commit"), ("hook-observation" | "transcript" | "test-output" | "diff" | "document" | "link" | "commit")]|[("hook-observation" | "transcript" | "test-output" | "diff" | "document" | "link" | "commit"), ("hook-observation" | "transcript" | "test-output" | "diff" | "document" | "link" | "commit"), ("hook-observation" | "transcript" | "test-output" | "diff" | "document" | "link" | "commit"), ("hook-observation" | "transcript" | "test-output" | "diff" | "document" | "link" | "commit"), ("hook-observation" | "transcript" | "test-output" | "diff" | "document" | "link" | "commit")]|[("hook-observation" | "transcript" | "test-output" | "diff" | "document" | "link" | "commit"), ("hook-observation" | "transcript" | "test-output" | "diff" | "document" | "link" | "commit"), ("hook-observation" | "transcript" | "test-output" | "diff" | "document" | "link" | "commit"), ("hook-observation" | "transcript" | "test-output" | "diff" | "document" | "link" | "commit"), ("hook-observation" | "transcript" | "test-output" | "diff" | "document" | "link" | "commit"), ("hook-observation" | "transcript" | "test-output" | "diff" | "document" | "link" | "commit")]|[("hook-observation" | "transcript" | "test-output" | "diff" | "document" | "link" | "commit"), ("hook-observation" | "transcript" | "test-output" | "diff" | "document" | "link" | "commit"), ("hook-observation" | "transcript" | "test-output" | "diff" | "document" | "link" | "commit"), ("hook-observation" | "transcript" | "test-output" | "diff" | "document" | "link" | "commit"), ("hook-observation" | "transcript" | "test-output" | "diff" | "document" | "link" | "commit"), ("hook-observation" | "transcript" | "test-output" | "diff" | "document" | "link" | "commit"), ("hook-observation" | "transcript" | "test-output" | "diff" | "document" | "link" | "commit")]

/**
 * tasking.target-task-planned persisted event v1 的严格 payload。
 */
export interface WakeflowTargetTaskPlannedEventDataV1 {
taskPackage: WakeflowTaskPackage
}
export interface ImplementationAssignment {
repositoryId: WakeflowBrandPrefixedUuidV4<"repository">
windowId: WakeflowBrandPrefixedUuidV4<"window">
}
export interface TestAssignment {
windowId: WakeflowBrandPrefixedUuidV4<"window">
}
/**
 * 跨领域只读消费一份已验证需求包成员的完整 ref/digest 关系；成员角色为 requirement、landing 或 attachment。
 */
export interface WakeflowLedgerAuthorityMemberReference {
artifactKind: "wakeflow-ledger-authority-member-reference"
schemaVersion: 1
family: "requirement"
recordId: WakeflowBrandPrefixedUuidV4<"requirement">
recordRef: WakeflowPortableResourcePathText
recordDigest: WakeflowSha256DigestText
memberPath: WakeflowPortableResourcePathText
memberRef: WakeflowPortableResourcePathText
memberDigest: WakeflowSha256DigestText
role: ("requirement" | "landing" | "attachment")
mediaType: string
}
export interface Boundaries {
inScope: NonEmptyTextList
outOfScope: TextList
forbidden: TextList
}
export interface AcceptanceAnchor {
anchorId: string
claim: string
probe: string
expected: string
requirementRef: RequirementRef
}
export interface RequirementRef {
recordDigest: WakeflowSha256DigestText
sectionAnchor: string
itemId: string
}
export interface TestContract {
question: string
objectBoundary: string
/**
 * @minItems 1
 * @maxItems 20
 */
steps: [TestContractStep]|[TestContractStep, TestContractStep]|[TestContractStep, TestContractStep, TestContractStep]|[TestContractStep, TestContractStep, TestContractStep, TestContractStep]|[TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep]|[TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep]|[TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep]|[TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep]|[TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep]|[TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep]|[TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep]|[TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep]|[TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep]|[TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep]|[TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep]|[TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep]|[TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep]|[TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep]|[TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep]|[TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep]
environment: WakeflowLedgerAuthorityMemberReference
/**
 * @maxItems 8
 */
allowedSkills: []|[string]|[string, string]|[string, string, string]|[string, string, string, string]|[string, string, string, string, string]|[string, string, string, string, string, string]|[string, string, string, string, string, string, string]|[string, string, string, string, string, string, string, string]
setupPolicy: ("fresh-once" | "fresh-per-attempt" | "reuse-existing")
maxAttempts: number
/**
 * @minItems 1
 * @maxItems 8
 */
stopConditions: [string]|[string, string]|[string, string, string]|[string, string, string, string]|[string, string, string, string, string]|[string, string, string, string, string, string]|[string, string, string, string, string, string, string]|[string, string, string, string, string, string, string, string]
}
export interface TestContractStep {
stepId: string
given: string
when: string
then: string
requirementRef: RequirementRef
}
export interface ImplementationBaseline {
targetTaskId: WakeflowBrandPrefixedUuidV4<"target-task">
taskPackageId: WakeflowBrandPrefixedUuidV4<"task-package">
taskPackageDigest: WakeflowSha256DigestText
repositoryId: WakeflowBrandPrefixedUuidV4<"repository">
windowId: WakeflowBrandPrefixedUuidV4<"window">
targetResultId: WakeflowBrandPrefixedUuidV4<"target-result">
resultDigest: WakeflowSha256DigestText
targetReviewDecisionId: WakeflowBrandPrefixedUuidV4<"target-review-decision">
decisionDigest: WakeflowSha256DigestText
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
export const WAKEFLOW_TARGET_TASK_PLANNED_EVENT_DATA_V1_SCHEMA = restoreGeneratedSchema("{\"$schema\":\"https://json-schema.org/draft/2020-12/schema\",\"$id\":\"urn:wakeflow:governance:demand:event-sourcing:target-task-planned-data:v1\",\"x-wakeflow-runtime-export\":\"WAKEFLOW_TARGET_TASK_PLANNED_EVENT_DATA_V1_SCHEMA\",\"title\":\"WakeflowTargetTaskPlannedEventDataV1\",\"description\":\"tasking.target-task-planned persisted event v1 的严格 payload。\",\"$comment\":\"完整 TaskPackage 是已发生的任务规划事实；事件流是权威，后续同 ID 文件只是可重建投影。\",\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"taskPackage\"],\"properties\":{\"taskPackage\":{\"$ref\":\"urn:wakeflow:governance:tasking:task-package:v1\"}}}") as RuntimeJsonSchema<WakeflowTargetTaskPlannedEventDataV1>;
