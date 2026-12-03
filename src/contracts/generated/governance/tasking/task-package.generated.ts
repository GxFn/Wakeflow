/**
 * 此文件由 Wakeflow JSON Schema 生成，禁止手工修改。
 * Source: src/contracts/schemas/governance/tasking/task-package.schema.json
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
programId: ProgramId
configDigest: WakeflowSha256DigestText
demandId: DemandId
demandAuthorityDigest: WakeflowSha256DigestText
taskPackageId: TaskPackageId
targetTaskId: TargetTaskId
createdAt: WakeflowUtcInstantText
assignment: Assignment
workType: ("implementation" | "test")
objective: HumanText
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
lineage?: (Lineage | TestLineage)
planReview?: PlanReview
sectionAnchors?: SectionAnchors
testContract?: TestContract
implementationBaselines?: ImplementationBaselines
dependsOn?: DependsOn
requiredEvidenceKinds?: RequiredEvidenceKinds
})
export type ProgramId = WakeflowBrandPrefixedUuidV4<"program">
/**
 * Wakeflow portable records 使用的完整 lowercase SHA-256 digest 文本；算法前缀和 256-bit hexadecimal payload 都属于词法合同。
 */
export type WakeflowSha256DigestText = WakeflowBrandSha256Digest
export type DemandId = WakeflowBrandPrefixedUuidV4<"demand">
export type TaskPackageId = WakeflowBrandPrefixedUuidV4<"task-package">
export type TargetTaskId = WakeflowBrandPrefixedUuidV4<"target-task">
/**
 * Wakeflow 持久记录与事件使用的严格 UTC instant 文本：四位年份、大写 T/Z，并允许省略小数秒或保留 1 至 9 位小数秒。
 */
export type WakeflowUtcInstantText = string
export type Assignment = (ImplementationAssignment | TestAssignment)
export type RepositoryId = WakeflowBrandPrefixedUuidV4<"repository">
export type WindowId = WakeflowBrandPrefixedUuidV4<"window">
export type HumanText = string
/**
 * @minItems 1
 * @maxItems 32
 */
export type NonEmptyTextList = [HumanText, ...(HumanText)[]]
/**
 * Wakeflow 持久协议使用的根内逻辑资源路径：以正斜杠分段、非空、相对且已经处于唯一结构形式。
 */
export type WakeflowPortableResourcePathText = string
/**
 * @maxItems 32
 */
export type TextList = HumanText[]
export type AnchorId = string
export type Lineage = (null | {
kind: "replacement"
replacesTargetTaskId: TargetTaskId
} | {
kind: "continuation"
continuesTargetTaskId: TargetTaskId
})
export type TestLineage = (null | {
kind: "retest"
retestsTargetTaskId: TargetTaskId
productDefectRemediationId: ProductDefectRemediationId
authorizationDigest: WakeflowSha256DigestText
} | {
kind: "contract-replacement"
retestsTargetTaskId: TargetTaskId
escalationEventId: DemandEventId
decisionEventId: DemandEventId
})
export type ProductDefectRemediationId = WakeflowBrandPrefixedUuidV4<"product-defect-remediation">
export type DemandEventId = WakeflowBrandPrefixedUuidV4<"demand-event">
export type PlanReview = ({
reviewer: "controller"
} | {
reviewer: "user"
confirmedAt: WakeflowUtcInstantText
})
/**
 * @maxItems 32
 */
export type SectionAnchors = string[]
export type StepId = string
export type SkillPath = string
/**
 * @minItems 1
 * @maxItems 32
 */
export type ImplementationBaselines = [ImplementationBaseline, ...(ImplementationBaseline)[]]
export type TargetResultId = WakeflowBrandPrefixedUuidV4<"target-result">
export type TargetReviewDecisionId = WakeflowBrandPrefixedUuidV4<"target-review-decision">
/**
 * 实现目标在投递准备前必须已接受的其他实现目标（本 Demand 已规划的目标；R4，§13.210）。
 *
 * @maxItems 32
 */
export type DependsOn = TargetTaskId[]
/**
 * 完成前本 Demand 必须持有的受管证据种类（取所有已规划包的并集；R4，§13.210）。
 *
 * @maxItems 7
 */
export type RequiredEvidenceKinds = []|[("hook-observation" | "transcript" | "test-output" | "diff" | "document" | "link" | "commit")]|[("hook-observation" | "transcript" | "test-output" | "diff" | "document" | "link" | "commit"), ("hook-observation" | "transcript" | "test-output" | "diff" | "document" | "link" | "commit")]|[("hook-observation" | "transcript" | "test-output" | "diff" | "document" | "link" | "commit"), ("hook-observation" | "transcript" | "test-output" | "diff" | "document" | "link" | "commit"), ("hook-observation" | "transcript" | "test-output" | "diff" | "document" | "link" | "commit")]|[("hook-observation" | "transcript" | "test-output" | "diff" | "document" | "link" | "commit"), ("hook-observation" | "transcript" | "test-output" | "diff" | "document" | "link" | "commit"), ("hook-observation" | "transcript" | "test-output" | "diff" | "document" | "link" | "commit"), ("hook-observation" | "transcript" | "test-output" | "diff" | "document" | "link" | "commit")]|[("hook-observation" | "transcript" | "test-output" | "diff" | "document" | "link" | "commit"), ("hook-observation" | "transcript" | "test-output" | "diff" | "document" | "link" | "commit"), ("hook-observation" | "transcript" | "test-output" | "diff" | "document" | "link" | "commit"), ("hook-observation" | "transcript" | "test-output" | "diff" | "document" | "link" | "commit"), ("hook-observation" | "transcript" | "test-output" | "diff" | "document" | "link" | "commit")]|[("hook-observation" | "transcript" | "test-output" | "diff" | "document" | "link" | "commit"), ("hook-observation" | "transcript" | "test-output" | "diff" | "document" | "link" | "commit"), ("hook-observation" | "transcript" | "test-output" | "diff" | "document" | "link" | "commit"), ("hook-observation" | "transcript" | "test-output" | "diff" | "document" | "link" | "commit"), ("hook-observation" | "transcript" | "test-output" | "diff" | "document" | "link" | "commit"), ("hook-observation" | "transcript" | "test-output" | "diff" | "document" | "link" | "commit")]|[("hook-observation" | "transcript" | "test-output" | "diff" | "document" | "link" | "commit"), ("hook-observation" | "transcript" | "test-output" | "diff" | "document" | "link" | "commit"), ("hook-observation" | "transcript" | "test-output" | "diff" | "document" | "link" | "commit"), ("hook-observation" | "transcript" | "test-output" | "diff" | "document" | "link" | "commit"), ("hook-observation" | "transcript" | "test-output" | "diff" | "document" | "link" | "commit"), ("hook-observation" | "transcript" | "test-output" | "diff" | "document" | "link" | "commit"), ("hook-observation" | "transcript" | "test-output" | "diff" | "document" | "link" | "commit")]

export interface ImplementationAssignment {
repositoryId: RepositoryId
windowId: WindowId
}
export interface TestAssignment {
windowId: WindowId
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
anchorId: AnchorId
claim: HumanText
probe: HumanText
expected: HumanText
requirementRef: RequirementRef
}
export interface RequirementRef {
recordDigest: WakeflowSha256DigestText
sectionAnchor: string
itemId: string
}
export interface TestContract {
question: HumanText
objectBoundary: HumanText
/**
 * @minItems 1
 * @maxItems 20
 */
steps: [TestContractStep]|[TestContractStep, TestContractStep]|[TestContractStep, TestContractStep, TestContractStep]|[TestContractStep, TestContractStep, TestContractStep, TestContractStep]|[TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep]|[TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep]|[TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep]|[TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep]|[TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep]|[TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep]|[TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep]|[TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep]|[TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep]|[TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep]|[TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep]|[TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep]|[TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep]|[TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep]|[TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep]|[TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep, TestContractStep]
environment: WakeflowLedgerAuthorityMemberReference
/**
 * @maxItems 8
 */
allowedSkills: []|[SkillPath]|[SkillPath, SkillPath]|[SkillPath, SkillPath, SkillPath]|[SkillPath, SkillPath, SkillPath, SkillPath]|[SkillPath, SkillPath, SkillPath, SkillPath, SkillPath]|[SkillPath, SkillPath, SkillPath, SkillPath, SkillPath, SkillPath]|[SkillPath, SkillPath, SkillPath, SkillPath, SkillPath, SkillPath, SkillPath]|[SkillPath, SkillPath, SkillPath, SkillPath, SkillPath, SkillPath, SkillPath, SkillPath]
setupPolicy: ("fresh-once" | "fresh-per-attempt" | "reuse-existing")
maxAttempts: number
/**
 * @minItems 1
 * @maxItems 8
 */
stopConditions: [HumanText]|[HumanText, HumanText]|[HumanText, HumanText, HumanText]|[HumanText, HumanText, HumanText, HumanText]|[HumanText, HumanText, HumanText, HumanText, HumanText]|[HumanText, HumanText, HumanText, HumanText, HumanText, HumanText]|[HumanText, HumanText, HumanText, HumanText, HumanText, HumanText, HumanText]|[HumanText, HumanText, HumanText, HumanText, HumanText, HumanText, HumanText, HumanText]
}
export interface TestContractStep {
stepId: StepId
given: HumanText
when: HumanText
then: HumanText
requirementRef: RequirementRef
}
export interface ImplementationBaseline {
targetTaskId: TargetTaskId
taskPackageId: TaskPackageId
taskPackageDigest: WakeflowSha256DigestText
repositoryId: RepositoryId
windowId: WindowId
targetResultId: TargetResultId
resultDigest: WakeflowSha256DigestText
targetReviewDecisionId: TargetReviewDecisionId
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
export const WAKEFLOW_TASK_PACKAGE_SCHEMA = restoreGeneratedSchema("{\"$schema\":\"https://json-schema.org/draft/2020-12/schema\",\"$id\":\"urn:wakeflow:governance:tasking:task-package:v1\",\"x-wakeflow-runtime-export\":\"WAKEFLOW_TASK_PACKAGE_SCHEMA\",\"title\":\"WakeflowTaskPackage\",\"description\":\"Controller 为一个目标窗口规划的不可变 Target Task 执行合同。\",\"$comment\":\"workType 是 implementation/test 两个闭合变体的判别字段；Demand 状态、Config 拓扑、完整 authority closure 与 test 任务包 来源关系由 Tasking service 校验。 实现任务包的验收锚点必须引用需求包验收标准的一条（requirementRef），谱系 lineage 为 replacement、continuation 或 null，planReview 记录需求包要求的任务清单审阅（ADR-0011 补充、ADR-0012 D5）。\",\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"artifactKind\",\"schemaVersion\",\"programId\",\"configDigest\",\"demandId\",\"demandAuthorityDigest\",\"taskPackageId\",\"targetTaskId\",\"createdAt\",\"assignment\",\"workType\",\"objective\",\"confirmedContext\",\"selectedAuthorityRefs\",\"boundaries\",\"completionExpectations\",\"acceptanceAnchors\"],\"properties\":{\"artifactKind\":{\"const\":\"wakeflow-task-package\"},\"schemaVersion\":{\"const\":1},\"programId\":{\"$ref\":\"#/$defs/programId\"},\"configDigest\":{\"$ref\":\"urn:wakeflow:foundation:crypto:sha256-digest:v1\"},\"demandId\":{\"$ref\":\"#/$defs/demandId\"},\"demandAuthorityDigest\":{\"$ref\":\"urn:wakeflow:foundation:crypto:sha256-digest:v1\"},\"taskPackageId\":{\"$ref\":\"#/$defs/taskPackageId\"},\"targetTaskId\":{\"$ref\":\"#/$defs/targetTaskId\"},\"createdAt\":{\"$ref\":\"urn:wakeflow:foundation:time:utc-instant:v1\"},\"assignment\":{\"$ref\":\"#/$defs/assignment\"},\"workType\":{\"enum\":[\"implementation\",\"test\"]},\"objective\":{\"$ref\":\"#/$defs/humanText\"},\"confirmedContext\":{\"$ref\":\"#/$defs/nonEmptyTextList\"},\"selectedAuthorityRefs\":{\"type\":\"array\",\"minItems\":1,\"maxItems\":32,\"items\":{\"$ref\":\"urn:wakeflow:governance:ledger:authority-member-reference:v1\"}},\"boundaries\":{\"$ref\":\"#/$defs/boundaries\"},\"completionExpectations\":{\"$ref\":\"#/$defs/nonEmptyTextList\"},\"commitExpectation\":{\"enum\":[\"commit\",\"leave-uncommitted\"]},\"acceptanceAnchors\":{\"type\":\"array\",\"maxItems\":32,\"items\":{\"$ref\":\"#/$defs/acceptanceAnchor\"}},\"lineage\":{\"anyOf\":[{\"$ref\":\"#/$defs/lineage\"},{\"$ref\":\"#/$defs/testLineage\"}]},\"planReview\":{\"$ref\":\"#/$defs/planReview\"},\"sectionAnchors\":{\"$ref\":\"#/$defs/sectionAnchors\"},\"testContract\":{\"$ref\":\"#/$defs/testContract\"},\"implementationBaselines\":{\"$ref\":\"#/$defs/implementationBaselines\"},\"dependsOn\":{\"$ref\":\"#/$defs/dependsOn\"},\"requiredEvidenceKinds\":{\"$ref\":\"#/$defs/requiredEvidenceKinds\"}},\"allOf\":[{\"if\":{\"properties\":{\"workType\":{\"const\":\"implementation\"}},\"required\":[\"workType\"]},\"then\":{\"required\":[\"commitExpectation\",\"lineage\",\"planReview\",\"sectionAnchors\"],\"properties\":{\"commitExpectation\":{\"enum\":[\"commit\",\"leave-uncommitted\"]},\"assignment\":{\"$ref\":\"#/$defs/implementationAssignment\"},\"acceptanceAnchors\":{\"type\":\"array\",\"minItems\":1},\"lineage\":{\"$ref\":\"#/$defs/lineage\"},\"planReview\":{\"$ref\":\"#/$defs/planReview\"},\"sectionAnchors\":{\"$ref\":\"#/$defs/sectionAnchors\"},\"testContract\":false,\"implementationBaselines\":false,\"dependsOn\":{\"$ref\":\"#/$defs/dependsOn\"},\"requiredEvidenceKinds\":{\"$ref\":\"#/$defs/requiredEvidenceKinds\"}}},\"else\":{\"required\":[\"testContract\",\"implementationBaselines\",\"lineage\"],\"properties\":{\"testContract\":{\"$ref\":\"#/$defs/testContract\"},\"implementationBaselines\":{\"$ref\":\"#/$defs/implementationBaselines\"},\"assignment\":{\"$ref\":\"#/$defs/testAssignment\"},\"commitExpectation\":false,\"acceptanceAnchors\":{\"type\":\"array\",\"maxItems\":0},\"lineage\":{\"$ref\":\"#/$defs/testLineage\"},\"planReview\":false,\"sectionAnchors\":false,\"dependsOn\":false,\"requiredEvidenceKinds\":{\"$ref\":\"#/$defs/requiredEvidenceKinds\"}}}}],\"$defs\":{\"programId\":{\"type\":\"string\",\"pattern\":\"^program_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"demandId\":{\"type\":\"string\",\"pattern\":\"^demand_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"taskPackageId\":{\"type\":\"string\",\"pattern\":\"^task-package_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"targetTaskId\":{\"type\":\"string\",\"pattern\":\"^target-task_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"repositoryId\":{\"type\":\"string\",\"pattern\":\"^repository_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"windowId\":{\"type\":\"string\",\"pattern\":\"^window_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"humanText\":{\"type\":\"string\",\"minLength\":1,\"maxLength\":16384,\"pattern\":\"^(?!\\\\s)[\\\\s\\\\S]*\\\\S$\"},\"nonEmptyTextList\":{\"type\":\"array\",\"minItems\":1,\"maxItems\":32,\"items\":{\"$ref\":\"#/$defs/humanText\"}},\"assignment\":{\"oneOf\":[{\"$ref\":\"#/$defs/implementationAssignment\"},{\"$ref\":\"#/$defs/testAssignment\"}]},\"implementationAssignment\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"repositoryId\",\"windowId\"],\"properties\":{\"repositoryId\":{\"$ref\":\"#/$defs/repositoryId\"},\"windowId\":{\"$ref\":\"#/$defs/windowId\"}}},\"testAssignment\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"windowId\"],\"properties\":{\"windowId\":{\"$ref\":\"#/$defs/windowId\"}}},\"boundaries\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"inScope\",\"outOfScope\",\"forbidden\"],\"properties\":{\"inScope\":{\"$ref\":\"#/$defs/nonEmptyTextList\"},\"outOfScope\":{\"$ref\":\"#/$defs/textList\"},\"forbidden\":{\"$ref\":\"#/$defs/textList\"}}},\"textList\":{\"type\":\"array\",\"maxItems\":32,\"items\":{\"$ref\":\"#/$defs/humanText\"}},\"anchorId\":{\"type\":\"string\",\"minLength\":1,\"maxLength\":128,\"pattern\":\"^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$\"},\"acceptanceAnchor\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"anchorId\",\"claim\",\"probe\",\"expected\",\"requirementRef\"],\"properties\":{\"anchorId\":{\"$ref\":\"#/$defs/anchorId\"},\"claim\":{\"$ref\":\"#/$defs/humanText\"},\"probe\":{\"$ref\":\"#/$defs/humanText\"},\"expected\":{\"$ref\":\"#/$defs/humanText\"},\"requirementRef\":{\"$ref\":\"#/$defs/requirementRef\"}}},\"requirementRef\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"recordDigest\",\"sectionAnchor\",\"itemId\"],\"properties\":{\"recordDigest\":{\"$ref\":\"urn:wakeflow:foundation:crypto:sha256-digest:v1\"},\"sectionAnchor\":{\"type\":\"string\",\"minLength\":1,\"maxLength\":128,\"pattern\":\"^[\\\\p{L}\\\\p{N}][\\\\p{L}\\\\p{N}-]{0,127}$\"},\"itemId\":{\"type\":\"string\",\"pattern\":\"^ac-[1-9][0-9]{0,2}$\"}}},\"lineage\":{\"oneOf\":[{\"type\":\"null\"},{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"kind\",\"replacesTargetTaskId\"],\"properties\":{\"kind\":{\"const\":\"replacement\"},\"replacesTargetTaskId\":{\"$ref\":\"#/$defs/targetTaskId\"}}},{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"kind\",\"continuesTargetTaskId\"],\"properties\":{\"kind\":{\"const\":\"continuation\"},\"continuesTargetTaskId\":{\"$ref\":\"#/$defs/targetTaskId\"}}}]},\"planReview\":{\"oneOf\":[{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"reviewer\"],\"properties\":{\"reviewer\":{\"const\":\"controller\"}}},{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"reviewer\",\"confirmedAt\"],\"properties\":{\"reviewer\":{\"const\":\"user\"},\"confirmedAt\":{\"$ref\":\"urn:wakeflow:foundation:time:utc-instant:v1\"}}}]},\"sectionAnchors\":{\"type\":\"array\",\"maxItems\":32,\"uniqueItems\":true,\"items\":{\"type\":\"string\",\"minLength\":1,\"maxLength\":128,\"pattern\":\"^[\\\\p{L}\\\\p{N}][\\\\p{L}\\\\p{N}-]{0,127}$\"}},\"stepId\":{\"type\":\"string\",\"pattern\":\"^ts-[1-9][0-9]?$\"},\"skillPath\":{\"type\":\"string\",\"minLength\":1,\"maxLength\":128,\"pattern\":\"^skills/[a-z0-9]+(?:-[a-z0-9]+)*/SKILL\\\\.md$\"},\"testContractStep\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"stepId\",\"given\",\"when\",\"then\",\"requirementRef\"],\"properties\":{\"stepId\":{\"$ref\":\"#/$defs/stepId\"},\"given\":{\"$ref\":\"#/$defs/humanText\"},\"when\":{\"$ref\":\"#/$defs/humanText\"},\"then\":{\"$ref\":\"#/$defs/humanText\"},\"requirementRef\":{\"$ref\":\"#/$defs/requirementRef\"}}},\"testContract\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"question\",\"objectBoundary\",\"steps\",\"environment\",\"allowedSkills\",\"setupPolicy\",\"maxAttempts\",\"stopConditions\"],\"properties\":{\"question\":{\"$ref\":\"#/$defs/humanText\"},\"objectBoundary\":{\"$ref\":\"#/$defs/humanText\"},\"steps\":{\"type\":\"array\",\"minItems\":1,\"maxItems\":20,\"items\":{\"$ref\":\"#/$defs/testContractStep\"}},\"environment\":{\"$ref\":\"urn:wakeflow:governance:ledger:authority-member-reference:v1\"},\"allowedSkills\":{\"type\":\"array\",\"maxItems\":8,\"uniqueItems\":true,\"items\":{\"$ref\":\"#/$defs/skillPath\"}},\"setupPolicy\":{\"enum\":[\"fresh-once\",\"fresh-per-attempt\",\"reuse-existing\"]},\"maxAttempts\":{\"type\":\"integer\",\"minimum\":1,\"maximum\":10},\"stopConditions\":{\"type\":\"array\",\"minItems\":1,\"maxItems\":8,\"items\":{\"$ref\":\"#/$defs/humanText\"}}}},\"implementationBaseline\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"targetTaskId\",\"taskPackageId\",\"taskPackageDigest\",\"repositoryId\",\"windowId\",\"targetResultId\",\"resultDigest\",\"targetReviewDecisionId\",\"decisionDigest\"],\"properties\":{\"targetTaskId\":{\"$ref\":\"#/$defs/targetTaskId\"},\"taskPackageId\":{\"$ref\":\"#/$defs/taskPackageId\"},\"taskPackageDigest\":{\"$ref\":\"urn:wakeflow:foundation:crypto:sha256-digest:v1\"},\"repositoryId\":{\"$ref\":\"#/$defs/repositoryId\"},\"windowId\":{\"$ref\":\"#/$defs/windowId\"},\"targetResultId\":{\"$ref\":\"#/$defs/targetResultId\"},\"resultDigest\":{\"$ref\":\"urn:wakeflow:foundation:crypto:sha256-digest:v1\"},\"targetReviewDecisionId\":{\"$ref\":\"#/$defs/targetReviewDecisionId\"},\"decisionDigest\":{\"$ref\":\"urn:wakeflow:foundation:crypto:sha256-digest:v1\"}}},\"implementationBaselines\":{\"type\":\"array\",\"minItems\":1,\"maxItems\":32,\"items\":{\"$ref\":\"#/$defs/implementationBaseline\"}},\"testLineage\":{\"oneOf\":[{\"type\":\"null\"},{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"kind\",\"retestsTargetTaskId\",\"productDefectRemediationId\",\"authorizationDigest\"],\"properties\":{\"kind\":{\"const\":\"retest\"},\"retestsTargetTaskId\":{\"$ref\":\"#/$defs/targetTaskId\"},\"productDefectRemediationId\":{\"$ref\":\"#/$defs/productDefectRemediationId\"},\"authorizationDigest\":{\"$ref\":\"urn:wakeflow:foundation:crypto:sha256-digest:v1\"}}},{\"description\":\"使用者选了换合同之后的替换合同（1.4.11 B4）：引用被换掉的那一代、那次升级与记下回答的事件。\",\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"kind\",\"retestsTargetTaskId\",\"escalationEventId\",\"decisionEventId\"],\"properties\":{\"kind\":{\"const\":\"contract-replacement\"},\"retestsTargetTaskId\":{\"$ref\":\"#/$defs/targetTaskId\"},\"escalationEventId\":{\"$ref\":\"#/$defs/demandEventId\"},\"decisionEventId\":{\"$ref\":\"#/$defs/demandEventId\"}}}]},\"demandEventId\":{\"type\":\"string\",\"pattern\":\"^demand-event_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"targetResultId\":{\"type\":\"string\",\"pattern\":\"^target-result_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"targetReviewDecisionId\":{\"type\":\"string\",\"pattern\":\"^target-review-decision_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"productDefectRemediationId\":{\"type\":\"string\",\"pattern\":\"^product-defect-remediation_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"dependsOn\":{\"description\":\"实现目标在投递准备前必须已接受的其他实现目标（本 Demand 已规划的目标；R4，§13.210）。\",\"type\":\"array\",\"maxItems\":32,\"uniqueItems\":true,\"items\":{\"$ref\":\"#/$defs/targetTaskId\"}},\"requiredEvidenceKinds\":{\"description\":\"完成前本 Demand 必须持有的受管证据种类（取所有已规划包的并集；R4，§13.210）。\",\"type\":\"array\",\"maxItems\":7,\"uniqueItems\":true,\"items\":{\"enum\":[\"hook-observation\",\"transcript\",\"test-output\",\"diff\",\"document\",\"link\",\"commit\"]}}}}") as RuntimeJsonSchema<WakeflowTaskPackage>;
