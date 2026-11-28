/**
 * 此文件由 Wakeflow JSON Schema 生成，禁止手工修改。
 * Source: src/contracts/schemas/entrypoints/wakeflow-target-task-planning-request.schema.json
 */

import type { Sha256Digest as WakeflowBrandSha256Digest } from "../../../foundation/crypto/sha256.js";
import type { PrefixedUuidV4 as WakeflowBrandPrefixedUuidV4 } from "../../../foundation/identity/uuid-v4.js";
import type { RuntimeJsonSchema } from "../../../foundation/schema/runtime-json-schema.js";

export type DemandId = WakeflowBrandPrefixedUuidV4<"demand">
export type RequestedTaskPackage = (ImplementationTaskPackageRequest | TestTaskPackageRequest)
export type RepositoryId = WakeflowBrandPrefixedUuidV4<"repository">
export type WindowId = WakeflowBrandPrefixedUuidV4<"window">
export type HumanText = string
/**
 * @minItems 1
 * @maxItems 32
 */
export type NonEmptyTextList = [HumanText, ...(HumanText)[]]
export type PortableResourcePath = string
/**
 * @maxItems 32
 */
export type TextList = HumanText[]
export type AnchorId = string
export type Sha256Digest = WakeflowBrandSha256Digest
export type Anchor = string
export type Lineage = (null | {
kind: "replacement"
replacesTargetTaskId: TargetTaskId
} | {
kind: "continuation"
continuesTargetTaskId: TargetTaskId
})
export type TargetTaskId = WakeflowBrandPrefixedUuidV4<"target-task">
export type SkillPath = string
export type TestLineageRequest = (null | {
kind: "retest"
retestsTargetTaskId: TargetTaskId
})

/**
 * Append one immutable Implementation or Test TaskPackage to a Demand; the same idempotency key and body replays the first result. 实现包的每个验收锚点带 requirementRef；同仓库再来一个包必须声明 lineage。
 */
export interface WakeflowTargetTaskPlanningRequestV1 {
/**
 * Absolute path of the existing Wakeflow workspace root.
 */
root: string
demandId: DemandId
/**
 * Client-generated key binding this request to at most one commit.
 */
idempotencyKey: string
/**
 * Optional; leave it out to append at the current revision. When given it must equal the current revision.
 */
expectedStreamRevision?: number
taskPackage: RequestedTaskPackage
/**
 * 需求包 taskPlanReview 为 user 时必带：用户过目任务清单的时间；Wakeflow 只记录，不核实内容。仅适用于 implementation 任务包；test 任务包携带它会以 task-plan-review-not-requested 拒绝。
 */
planReview?: {
confirmedAt: string
}
}
export interface ImplementationTaskPackageRequest {
assignment: ImplementationAssignment
workType: "implementation"
objective: HumanText
confirmedContext: NonEmptyTextList
/**
 * @minItems 1
 * @maxItems 32
 */
selectedAuthorityMemberRefs: [PortableResourcePath, ...(PortableResourcePath)[]]
boundaries: Boundaries
completionExpectations: NonEmptyTextList
commitExpectation: ("commit" | "leave-uncommitted")
/**
 * @minItems 1
 * @maxItems 32
 */
acceptanceAnchors: [AcceptanceAnchor, ...(AcceptanceAnchor)[]]
lineage: Lineage
/**
 * @maxItems 32
 */
sectionAnchors: Anchor[]
/**
 * Implementation targets of this Demand whose results must be accepted before this target's delivery can be prepared.
 *
 * @maxItems 32
 */
dependsOn?: TargetTaskId[]
/**
 * Managed evidence kinds the Demand must hold before completion (union over all planned packages).
 *
 * @maxItems 7
 */
requiredEvidenceKinds?: []|[("hook-observation" | "transcript" | "test-output" | "diff" | "document" | "link" | "commit")]|[("hook-observation" | "transcript" | "test-output" | "diff" | "document" | "link" | "commit"), ("hook-observation" | "transcript" | "test-output" | "diff" | "document" | "link" | "commit")]|[("hook-observation" | "transcript" | "test-output" | "diff" | "document" | "link" | "commit"), ("hook-observation" | "transcript" | "test-output" | "diff" | "document" | "link" | "commit"), ("hook-observation" | "transcript" | "test-output" | "diff" | "document" | "link" | "commit")]|[("hook-observation" | "transcript" | "test-output" | "diff" | "document" | "link" | "commit"), ("hook-observation" | "transcript" | "test-output" | "diff" | "document" | "link" | "commit"), ("hook-observation" | "transcript" | "test-output" | "diff" | "document" | "link" | "commit"), ("hook-observation" | "transcript" | "test-output" | "diff" | "document" | "link" | "commit")]|[("hook-observation" | "transcript" | "test-output" | "diff" | "document" | "link" | "commit"), ("hook-observation" | "transcript" | "test-output" | "diff" | "document" | "link" | "commit"), ("hook-observation" | "transcript" | "test-output" | "diff" | "document" | "link" | "commit"), ("hook-observation" | "transcript" | "test-output" | "diff" | "document" | "link" | "commit"), ("hook-observation" | "transcript" | "test-output" | "diff" | "document" | "link" | "commit")]|[("hook-observation" | "transcript" | "test-output" | "diff" | "document" | "link" | "commit"), ("hook-observation" | "transcript" | "test-output" | "diff" | "document" | "link" | "commit"), ("hook-observation" | "transcript" | "test-output" | "diff" | "document" | "link" | "commit"), ("hook-observation" | "transcript" | "test-output" | "diff" | "document" | "link" | "commit"), ("hook-observation" | "transcript" | "test-output" | "diff" | "document" | "link" | "commit"), ("hook-observation" | "transcript" | "test-output" | "diff" | "document" | "link" | "commit")]|[("hook-observation" | "transcript" | "test-output" | "diff" | "document" | "link" | "commit"), ("hook-observation" | "transcript" | "test-output" | "diff" | "document" | "link" | "commit"), ("hook-observation" | "transcript" | "test-output" | "diff" | "document" | "link" | "commit"), ("hook-observation" | "transcript" | "test-output" | "diff" | "document" | "link" | "commit"), ("hook-observation" | "transcript" | "test-output" | "diff" | "document" | "link" | "commit"), ("hook-observation" | "transcript" | "test-output" | "diff" | "document" | "link" | "commit"), ("hook-observation" | "transcript" | "test-output" | "diff" | "document" | "link" | "commit")]
}
export interface ImplementationAssignment {
repositoryId: RepositoryId
windowId?: WindowId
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
recordDigest: Sha256Digest
sectionAnchor: Anchor
itemId: string
}
export interface TestTaskPackageRequest {
workType: "test"
objective: HumanText
confirmedContext: NonEmptyTextList
/**
 * @minItems 1
 * @maxItems 32
 */
selectedAuthorityMemberRefs: [PortableResourcePath, ...(PortableResourcePath)[]]
boundaries: Boundaries
completionExpectations: NonEmptyTextList
testContract: TestContractRequest
lineage: TestLineageRequest
/**
 * Managed evidence kinds the Demand must hold before completion (union over all planned packages).
 *
 * @maxItems 7
 */
requiredEvidenceKinds?: []|[("hook-observation" | "transcript" | "test-output" | "diff" | "document" | "link" | "commit")]|[("hook-observation" | "transcript" | "test-output" | "diff" | "document" | "link" | "commit"), ("hook-observation" | "transcript" | "test-output" | "diff" | "document" | "link" | "commit")]|[("hook-observation" | "transcript" | "test-output" | "diff" | "document" | "link" | "commit"), ("hook-observation" | "transcript" | "test-output" | "diff" | "document" | "link" | "commit"), ("hook-observation" | "transcript" | "test-output" | "diff" | "document" | "link" | "commit")]|[("hook-observation" | "transcript" | "test-output" | "diff" | "document" | "link" | "commit"), ("hook-observation" | "transcript" | "test-output" | "diff" | "document" | "link" | "commit"), ("hook-observation" | "transcript" | "test-output" | "diff" | "document" | "link" | "commit"), ("hook-observation" | "transcript" | "test-output" | "diff" | "document" | "link" | "commit")]|[("hook-observation" | "transcript" | "test-output" | "diff" | "document" | "link" | "commit"), ("hook-observation" | "transcript" | "test-output" | "diff" | "document" | "link" | "commit"), ("hook-observation" | "transcript" | "test-output" | "diff" | "document" | "link" | "commit"), ("hook-observation" | "transcript" | "test-output" | "diff" | "document" | "link" | "commit"), ("hook-observation" | "transcript" | "test-output" | "diff" | "document" | "link" | "commit")]|[("hook-observation" | "transcript" | "test-output" | "diff" | "document" | "link" | "commit"), ("hook-observation" | "transcript" | "test-output" | "diff" | "document" | "link" | "commit"), ("hook-observation" | "transcript" | "test-output" | "diff" | "document" | "link" | "commit"), ("hook-observation" | "transcript" | "test-output" | "diff" | "document" | "link" | "commit"), ("hook-observation" | "transcript" | "test-output" | "diff" | "document" | "link" | "commit"), ("hook-observation" | "transcript" | "test-output" | "diff" | "document" | "link" | "commit")]|[("hook-observation" | "transcript" | "test-output" | "diff" | "document" | "link" | "commit"), ("hook-observation" | "transcript" | "test-output" | "diff" | "document" | "link" | "commit"), ("hook-observation" | "transcript" | "test-output" | "diff" | "document" | "link" | "commit"), ("hook-observation" | "transcript" | "test-output" | "diff" | "document" | "link" | "commit"), ("hook-observation" | "transcript" | "test-output" | "diff" | "document" | "link" | "commit"), ("hook-observation" | "transcript" | "test-output" | "diff" | "document" | "link" | "commit"), ("hook-observation" | "transcript" | "test-output" | "diff" | "document" | "link" | "commit")]
}
export interface TestContractRequest {
question: HumanText
objectBoundary: HumanText
/**
 * @minItems 1
 * @maxItems 20
 */
steps: [TestContractStepRequest]|[TestContractStepRequest, TestContractStepRequest]|[TestContractStepRequest, TestContractStepRequest, TestContractStepRequest]|[TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest]|[TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest]|[TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest]|[TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest]|[TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest]|[TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest]|[TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest]|[TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest]|[TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest]|[TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest]|[TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest]|[TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest]|[TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest]|[TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest]|[TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest]|[TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest]|[TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest, TestContractStepRequest]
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
export interface TestContractStepRequest {
given: HumanText
when: HumanText
then: HumanText
requirementRef: RequirementRef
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
export const WAKEFLOW_TARGET_TASK_PLANNING_REQUEST_SCHEMA = restoreGeneratedSchema("{\"$schema\":\"https://json-schema.org/draft/2020-12/schema\",\"$id\":\"urn:wakeflow:entrypoints:target-task-planning-request:v1\",\"x-wakeflow-runtime-export\":\"WAKEFLOW_TARGET_TASK_PLANNING_REQUEST_SCHEMA\",\"title\":\"WakeflowTargetTaskPlanningRequestV1\",\"description\":\"Append one immutable Implementation or Test TaskPackage to a Demand; the same idempotency key and body replays the first result. 实现包的每个验收锚点带 requirementRef；同仓库再来一个包必须声明 lineage。\",\"type\":\"object\",\"$defs\":{\"requestedTaskPackage\":{\"oneOf\":[{\"$ref\":\"#/$defs/implementationTaskPackageRequest\"},{\"$ref\":\"#/$defs/testTaskPackageRequest\"}]},\"implementationTaskPackageRequest\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"acceptanceAnchors\",\"assignment\",\"boundaries\",\"commitExpectation\",\"completionExpectations\",\"confirmedContext\",\"lineage\",\"objective\",\"sectionAnchors\",\"selectedAuthorityMemberRefs\",\"workType\"],\"properties\":{\"assignment\":{\"$ref\":\"#/$defs/implementationAssignment\"},\"workType\":{\"const\":\"implementation\"},\"objective\":{\"$ref\":\"#/$defs/humanText\"},\"confirmedContext\":{\"$ref\":\"#/$defs/nonEmptyTextList\"},\"selectedAuthorityMemberRefs\":{\"type\":\"array\",\"minItems\":1,\"maxItems\":32,\"items\":{\"$ref\":\"#/$defs/portableResourcePath\"}},\"boundaries\":{\"$ref\":\"#/$defs/boundaries\"},\"completionExpectations\":{\"$ref\":\"#/$defs/nonEmptyTextList\"},\"commitExpectation\":{\"enum\":[\"commit\",\"leave-uncommitted\"]},\"acceptanceAnchors\":{\"type\":\"array\",\"minItems\":1,\"maxItems\":32,\"items\":{\"$ref\":\"#/$defs/acceptanceAnchor\"}},\"lineage\":{\"$ref\":\"#/$defs/lineage\"},\"sectionAnchors\":{\"type\":\"array\",\"maxItems\":32,\"uniqueItems\":true,\"items\":{\"$ref\":\"#/$defs/anchor\"}},\"dependsOn\":{\"type\":\"array\",\"maxItems\":32,\"uniqueItems\":true,\"items\":{\"$ref\":\"#/$defs/targetTaskId\"},\"description\":\"Implementation targets of this Demand whose results must be accepted before this target's delivery can be prepared.\"},\"requiredEvidenceKinds\":{\"type\":\"array\",\"maxItems\":7,\"uniqueItems\":true,\"items\":{\"enum\":[\"hook-observation\",\"transcript\",\"test-output\",\"diff\",\"document\",\"link\",\"commit\"]},\"description\":\"Managed evidence kinds the Demand must hold before completion (union over all planned packages).\"}}},\"testTaskPackageRequest\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"workType\",\"objective\",\"confirmedContext\",\"selectedAuthorityMemberRefs\",\"boundaries\",\"completionExpectations\",\"testContract\",\"lineage\"],\"properties\":{\"workType\":{\"const\":\"test\"},\"objective\":{\"$ref\":\"#/$defs/humanText\"},\"confirmedContext\":{\"$ref\":\"#/$defs/nonEmptyTextList\"},\"selectedAuthorityMemberRefs\":{\"type\":\"array\",\"minItems\":1,\"maxItems\":32,\"items\":{\"$ref\":\"#/$defs/portableResourcePath\"}},\"boundaries\":{\"$ref\":\"#/$defs/boundaries\"},\"completionExpectations\":{\"$ref\":\"#/$defs/nonEmptyTextList\"},\"testContract\":{\"$ref\":\"#/$defs/testContractRequest\"},\"lineage\":{\"$ref\":\"#/$defs/testLineageRequest\"},\"requiredEvidenceKinds\":{\"type\":\"array\",\"maxItems\":7,\"uniqueItems\":true,\"items\":{\"enum\":[\"hook-observation\",\"transcript\",\"test-output\",\"diff\",\"document\",\"link\",\"commit\"]},\"description\":\"Managed evidence kinds the Demand must hold before completion (union over all planned packages).\"}}},\"demandId\":{\"type\":\"string\",\"pattern\":\"^demand_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"repositoryId\":{\"type\":\"string\",\"pattern\":\"^repository_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"windowId\":{\"type\":\"string\",\"pattern\":\"^window_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"humanText\":{\"type\":\"string\",\"minLength\":1,\"maxLength\":16384,\"pattern\":\"^(?!\\\\s)[\\\\s\\\\S]*\\\\S$\"},\"nonEmptyTextList\":{\"type\":\"array\",\"minItems\":1,\"maxItems\":32,\"items\":{\"$ref\":\"#/$defs/humanText\"}},\"implementationAssignment\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"repositoryId\"],\"properties\":{\"repositoryId\":{\"$ref\":\"#/$defs/repositoryId\"},\"windowId\":{\"$ref\":\"#/$defs/windowId\"}}},\"boundaries\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"inScope\",\"outOfScope\",\"forbidden\"],\"properties\":{\"inScope\":{\"$ref\":\"#/$defs/nonEmptyTextList\"},\"outOfScope\":{\"$ref\":\"#/$defs/textList\"},\"forbidden\":{\"$ref\":\"#/$defs/textList\"}}},\"textList\":{\"type\":\"array\",\"maxItems\":32,\"items\":{\"$ref\":\"#/$defs/humanText\"}},\"anchorId\":{\"type\":\"string\",\"minLength\":1,\"maxLength\":128,\"pattern\":\"^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$\"},\"acceptanceAnchor\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"anchorId\",\"claim\",\"probe\",\"expected\",\"requirementRef\"],\"properties\":{\"anchorId\":{\"$ref\":\"#/$defs/anchorId\"},\"claim\":{\"$ref\":\"#/$defs/humanText\"},\"probe\":{\"$ref\":\"#/$defs/humanText\"},\"expected\":{\"$ref\":\"#/$defs/humanText\"},\"requirementRef\":{\"$ref\":\"#/$defs/requirementRef\"}}},\"portableResourcePath\":{\"type\":\"string\",\"minLength\":1,\"pattern\":\"^(?!/)(?![A-Za-z][A-Za-z0-9+.-]*:)(?!\\\\.{1,2}(?:/|$))(?!.*\\\\/\\\\.{1,2}(?:/|$))(?!.*\\\\\\\\)(?!.*//)(?!.*\\\\/$)(?!\\\\s)(?!.*\\\\s$)(?!.*\\\\/\\\\s)(?!.*\\\\s\\\\/)(?!.*[\\\\u0000-\\\\u001F\\\\u007F-\\\\u009F]).+$\"},\"sha256Digest\":{\"type\":\"string\",\"pattern\":\"^sha256:[0-9a-f]{64}$\"},\"targetTaskId\":{\"type\":\"string\",\"pattern\":\"^target-task_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"anchor\":{\"type\":\"string\",\"minLength\":1,\"maxLength\":128,\"pattern\":\"^[\\\\p{L}\\\\p{N}][\\\\p{L}\\\\p{N}-]{0,127}$\"},\"requirementRef\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"recordDigest\",\"sectionAnchor\",\"itemId\"],\"properties\":{\"recordDigest\":{\"$ref\":\"#/$defs/sha256Digest\"},\"sectionAnchor\":{\"$ref\":\"#/$defs/anchor\"},\"itemId\":{\"type\":\"string\",\"pattern\":\"^ac-[1-9][0-9]{0,2}$\"}}},\"lineage\":{\"oneOf\":[{\"type\":\"null\"},{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"kind\",\"replacesTargetTaskId\"],\"properties\":{\"kind\":{\"const\":\"replacement\"},\"replacesTargetTaskId\":{\"$ref\":\"#/$defs/targetTaskId\"}}},{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"kind\",\"continuesTargetTaskId\"],\"properties\":{\"kind\":{\"const\":\"continuation\"},\"continuesTargetTaskId\":{\"$ref\":\"#/$defs/targetTaskId\"}}}]},\"skillPath\":{\"type\":\"string\",\"minLength\":1,\"maxLength\":128,\"pattern\":\"^skills/[a-z0-9]+(?:-[a-z0-9]+)*/SKILL\\\\.md$\"},\"testContractStepRequest\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"given\",\"when\",\"then\",\"requirementRef\"],\"properties\":{\"given\":{\"$ref\":\"#/$defs/humanText\"},\"when\":{\"$ref\":\"#/$defs/humanText\"},\"then\":{\"$ref\":\"#/$defs/humanText\"},\"requirementRef\":{\"$ref\":\"#/$defs/requirementRef\"}}},\"testContractRequest\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"question\",\"objectBoundary\",\"steps\",\"allowedSkills\",\"setupPolicy\",\"maxAttempts\",\"stopConditions\"],\"properties\":{\"question\":{\"$ref\":\"#/$defs/humanText\"},\"objectBoundary\":{\"$ref\":\"#/$defs/humanText\"},\"steps\":{\"type\":\"array\",\"minItems\":1,\"maxItems\":20,\"items\":{\"$ref\":\"#/$defs/testContractStepRequest\"}},\"allowedSkills\":{\"type\":\"array\",\"maxItems\":8,\"uniqueItems\":true,\"items\":{\"$ref\":\"#/$defs/skillPath\"}},\"setupPolicy\":{\"enum\":[\"fresh-once\",\"fresh-per-attempt\",\"reuse-existing\"]},\"maxAttempts\":{\"type\":\"integer\",\"minimum\":1,\"maximum\":10},\"stopConditions\":{\"type\":\"array\",\"minItems\":1,\"maxItems\":8,\"items\":{\"$ref\":\"#/$defs/humanText\"}}}},\"testLineageRequest\":{\"oneOf\":[{\"type\":\"null\"},{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"kind\",\"retestsTargetTaskId\"],\"properties\":{\"kind\":{\"const\":\"retest\"},\"retestsTargetTaskId\":{\"$ref\":\"#/$defs/targetTaskId\"}}}]}},\"additionalProperties\":false,\"required\":[\"root\",\"demandId\",\"idempotencyKey\",\"taskPackage\"],\"properties\":{\"root\":{\"type\":\"string\",\"minLength\":1,\"description\":\"Absolute path of the existing Wakeflow workspace root.\"},\"demandId\":{\"$ref\":\"#/$defs/demandId\"},\"idempotencyKey\":{\"type\":\"string\",\"minLength\":1,\"maxLength\":128,\"pattern\":\"^[A-Za-z0-9._:-]+$\",\"description\":\"Client-generated key binding this request to at most one commit.\"},\"expectedStreamRevision\":{\"type\":\"integer\",\"minimum\":1,\"maximum\":9007199254740991,\"description\":\"Optional; leave it out to append at the current revision. When given it must equal the current revision.\"},\"taskPackage\":{\"$ref\":\"#/$defs/requestedTaskPackage\"},\"planReview\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"confirmedAt\"],\"properties\":{\"confirmedAt\":{\"type\":\"string\",\"minLength\":20,\"maxLength\":30,\"pattern\":\"^[0-9]{4}-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12][0-9]|3[01])T(?:[01][0-9]|2[0-3]):[0-5][0-9]:[0-5][0-9](?:\\\\.[0-9]{1,9})?Z$\"}},\"description\":\"需求包 taskPlanReview 为 user 时必带：用户过目任务清单的时间；Wakeflow 只记录，不核实内容。仅适用于 implementation 任务包；test 任务包携带它会以 task-plan-review-not-requested 拒绝。\"}}}") as RuntimeJsonSchema<WakeflowTargetTaskPlanningRequestV1>;
