/**
 * 此文件由 Wakeflow JSON Schema 生成，禁止手工修改。
 * Source: src/contracts/schemas/governance/review/controller-product-defect-remediation-authorization.schema.json
 */

import type { Sha256Digest as WakeflowBrandSha256Digest } from "../../../../foundation/crypto/sha256.js";
import type { PrefixedUuidV4 as WakeflowBrandPrefixedUuidV4 } from "../../../../foundation/identity/uuid-v4.js";
import type { RuntimeJsonSchema } from "../../../../foundation/schema/runtime-json-schema.js";

export type ProductDefectRemediationId = WakeflowBrandPrefixedUuidV4<"product-defect-remediation">
export type ProgramId = WakeflowBrandPrefixedUuidV4<"program">
export type DemandId = WakeflowBrandPrefixedUuidV4<"demand">
export type WindowId = WakeflowBrandPrefixedUuidV4<"window">
/**
 * Wakeflow portable records 使用的完整 lowercase SHA-256 digest 文本；算法前缀和 256-bit hexadecimal payload 都属于词法合同。
 */
export type WakeflowSha256DigestText = WakeflowBrandSha256Digest
export type TargetTaskId = WakeflowBrandPrefixedUuidV4<"target-task">
export type TestAttemptId = WakeflowBrandPrefixedUuidV4<"test-attempt">
export type TargetResultId = WakeflowBrandPrefixedUuidV4<"target-result">
export type TargetReviewDecisionId = WakeflowBrandPrefixedUuidV4<"target-review-decision">
/**
 * Wakeflow 持久记录与事件使用的严格 UTC instant 文本：四位年份、大写 T/Z，并允许省略小数秒或保留 1 至 9 位小数秒。
 */
export type WakeflowUtcInstantText = string
export type TaskPackageId = WakeflowBrandPrefixedUuidV4<"task-package">
export type RepositoryId = WakeflowBrandPrefixedUuidV4<"repository">
export type HumanText = string
export type StepId = string

/**
 * Controller把一份精确Test产品缺陷结论映射到原TaskPackage边界内产品返工的不可变授权。
 */
export interface WakeflowControllerProductDefectRemediationAuthorization {
kind: "WakeflowControllerProductDefectRemediationAuthorization"
schemaVersion: 1
productDefectRemediationId: ProductDefectRemediationId
programId: ProgramId
demandId: DemandId
controllerWindowId: WindowId
source: Source
/**
 * @minItems 1
 * @maxItems 32
 */
affectedTargets: [AffectedTarget, ...(AffectedTarget)[]]
boundary: "existing-task-packages-only"
authorizationRationale: HumanText
authorizedAt: WakeflowUtcInstantText
authorizationDigest: WakeflowSha256DigestText
/**
 * @minItems 1
 * @maxItems 20
 */
failedSteps: [FailedStep]|[FailedStep, FailedStep]|[FailedStep, FailedStep, FailedStep]|[FailedStep, FailedStep, FailedStep, FailedStep]|[FailedStep, FailedStep, FailedStep, FailedStep, FailedStep]|[FailedStep, FailedStep, FailedStep, FailedStep, FailedStep, FailedStep]|[FailedStep, FailedStep, FailedStep, FailedStep, FailedStep, FailedStep, FailedStep]|[FailedStep, FailedStep, FailedStep, FailedStep, FailedStep, FailedStep, FailedStep, FailedStep]|[FailedStep, FailedStep, FailedStep, FailedStep, FailedStep, FailedStep, FailedStep, FailedStep, FailedStep]|[FailedStep, FailedStep, FailedStep, FailedStep, FailedStep, FailedStep, FailedStep, FailedStep, FailedStep, FailedStep]|[FailedStep, FailedStep, FailedStep, FailedStep, FailedStep, FailedStep, FailedStep, FailedStep, FailedStep, FailedStep, FailedStep]|[FailedStep, FailedStep, FailedStep, FailedStep, FailedStep, FailedStep, FailedStep, FailedStep, FailedStep, FailedStep, FailedStep, FailedStep]|[FailedStep, FailedStep, FailedStep, FailedStep, FailedStep, FailedStep, FailedStep, FailedStep, FailedStep, FailedStep, FailedStep, FailedStep, FailedStep]|[FailedStep, FailedStep, FailedStep, FailedStep, FailedStep, FailedStep, FailedStep, FailedStep, FailedStep, FailedStep, FailedStep, FailedStep, FailedStep, FailedStep]|[FailedStep, FailedStep, FailedStep, FailedStep, FailedStep, FailedStep, FailedStep, FailedStep, FailedStep, FailedStep, FailedStep, FailedStep, FailedStep, FailedStep, FailedStep]|[FailedStep, FailedStep, FailedStep, FailedStep, FailedStep, FailedStep, FailedStep, FailedStep, FailedStep, FailedStep, FailedStep, FailedStep, FailedStep, FailedStep, FailedStep, FailedStep]|[FailedStep, FailedStep, FailedStep, FailedStep, FailedStep, FailedStep, FailedStep, FailedStep, FailedStep, FailedStep, FailedStep, FailedStep, FailedStep, FailedStep, FailedStep, FailedStep, FailedStep]|[FailedStep, FailedStep, FailedStep, FailedStep, FailedStep, FailedStep, FailedStep, FailedStep, FailedStep, FailedStep, FailedStep, FailedStep, FailedStep, FailedStep, FailedStep, FailedStep, FailedStep, FailedStep]|[FailedStep, FailedStep, FailedStep, FailedStep, FailedStep, FailedStep, FailedStep, FailedStep, FailedStep, FailedStep, FailedStep, FailedStep, FailedStep, FailedStep, FailedStep, FailedStep, FailedStep, FailedStep, FailedStep]|[FailedStep, FailedStep, FailedStep, FailedStep, FailedStep, FailedStep, FailedStep, FailedStep, FailedStep, FailedStep, FailedStep, FailedStep, FailedStep, FailedStep, FailedStep, FailedStep, FailedStep, FailedStep, FailedStep, FailedStep]
}
export interface Source {
reviewSnapshotDigest: WakeflowSha256DigestText
stateDigest: WakeflowSha256DigestText
streamRevision: number
testTargetTaskId: TargetTaskId
testAttemptId: TestAttemptId
targetResult: {
targetResultId: TargetResultId
resultDigest: WakeflowSha256DigestText
}
testReviewDecision: {
targetReviewDecisionId: TargetReviewDecisionId
decisionDigest: WakeflowSha256DigestText
decidedAt: WakeflowUtcInstantText
}
testTaskPackage: {
taskPackageId: TaskPackageId
taskPackageDigest: WakeflowSha256DigestText
}
}
export interface AffectedTarget {
baseline: ImplementationBaseline
correctionObjective: HumanText
/**
 * @minItems 1
 * @maxItems 20
 */
failedStepIds: [StepId]|[StepId, StepId]|[StepId, StepId, StepId]|[StepId, StepId, StepId, StepId]|[StepId, StepId, StepId, StepId, StepId]|[StepId, StepId, StepId, StepId, StepId, StepId]|[StepId, StepId, StepId, StepId, StepId, StepId, StepId]|[StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId]|[StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId]|[StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId]|[StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId]|[StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId]|[StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId]|[StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId]|[StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId]|[StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId]|[StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId]|[StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId]|[StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId]|[StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId]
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
export interface FailedStep {
stepId: StepId
observed: HumanText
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
export const WAKEFLOW_CONTROLLER_PRODUCT_DEFECT_REMEDIATION_AUTHORIZATION_SCHEMA = restoreGeneratedSchema("{\"$schema\":\"https://json-schema.org/draft/2020-12/schema\",\"$id\":\"urn:wakeflow:governance:review:controller-product-defect-remediation-authorization:v1\",\"x-wakeflow-runtime-export\":\"WAKEFLOW_CONTROLLER_PRODUCT_DEFECT_REMEDIATION_AUTHORIZATION_SCHEMA\",\"title\":\"WakeflowControllerProductDefectRemediationAuthorization\",\"description\":\"Controller把一份精确Test产品缺陷结论映射到原TaskPackage边界内产品返工的不可变授权。\",\"$comment\":\"Authorization只确定受影响Implementation baseline、失败步骤映射与修复目标；它由 Controller 的 escalate{product-defect} 测试决定在同一提交派生，不修改Aggregate、不创建Delivery、不授予跨TaskPackage权限。\",\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"kind\",\"schemaVersion\",\"productDefectRemediationId\",\"programId\",\"demandId\",\"controllerWindowId\",\"source\",\"failedSteps\",\"affectedTargets\",\"boundary\",\"authorizationRationale\",\"authorizedAt\",\"authorizationDigest\"],\"properties\":{\"kind\":{\"const\":\"WakeflowControllerProductDefectRemediationAuthorization\"},\"schemaVersion\":{\"const\":1},\"productDefectRemediationId\":{\"$ref\":\"#/$defs/productDefectRemediationId\"},\"programId\":{\"$ref\":\"#/$defs/programId\"},\"demandId\":{\"$ref\":\"#/$defs/demandId\"},\"controllerWindowId\":{\"$ref\":\"#/$defs/windowId\"},\"source\":{\"$ref\":\"#/$defs/source\"},\"affectedTargets\":{\"type\":\"array\",\"minItems\":1,\"maxItems\":32,\"items\":{\"$ref\":\"#/$defs/affectedTarget\"}},\"boundary\":{\"const\":\"existing-task-packages-only\"},\"authorizationRationale\":{\"$ref\":\"#/$defs/humanText\"},\"authorizedAt\":{\"$ref\":\"urn:wakeflow:foundation:time:utc-instant:v1\"},\"authorizationDigest\":{\"$ref\":\"urn:wakeflow:foundation:crypto:sha256-digest:v1\"},\"failedSteps\":{\"type\":\"array\",\"minItems\":1,\"maxItems\":20,\"items\":{\"$ref\":\"#/$defs/failedStep\"}}},\"$defs\":{\"programId\":{\"type\":\"string\",\"pattern\":\"^program_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"demandId\":{\"type\":\"string\",\"pattern\":\"^demand_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"productDefectRemediationId\":{\"type\":\"string\",\"pattern\":\"^product-defect-remediation_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"targetTaskId\":{\"type\":\"string\",\"pattern\":\"^target-task_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"taskPackageId\":{\"type\":\"string\",\"pattern\":\"^task-package_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"repositoryId\":{\"type\":\"string\",\"pattern\":\"^repository_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"windowId\":{\"type\":\"string\",\"pattern\":\"^window_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"testAttemptId\":{\"type\":\"string\",\"pattern\":\"^test-attempt_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"targetResultId\":{\"type\":\"string\",\"pattern\":\"^target-result_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"targetReviewDecisionId\":{\"type\":\"string\",\"pattern\":\"^target-review-decision_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"source\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"reviewSnapshotDigest\",\"stateDigest\",\"streamRevision\",\"testTargetTaskId\",\"testTaskPackage\",\"testAttemptId\",\"targetResult\",\"testReviewDecision\"],\"properties\":{\"reviewSnapshotDigest\":{\"$ref\":\"urn:wakeflow:foundation:crypto:sha256-digest:v1\"},\"stateDigest\":{\"$ref\":\"urn:wakeflow:foundation:crypto:sha256-digest:v1\"},\"streamRevision\":{\"type\":\"integer\",\"minimum\":1,\"maximum\":9007199254740991},\"testTargetTaskId\":{\"$ref\":\"#/$defs/targetTaskId\"},\"testAttemptId\":{\"$ref\":\"#/$defs/testAttemptId\"},\"targetResult\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"targetResultId\",\"resultDigest\"],\"properties\":{\"targetResultId\":{\"$ref\":\"#/$defs/targetResultId\"},\"resultDigest\":{\"$ref\":\"urn:wakeflow:foundation:crypto:sha256-digest:v1\"}}},\"testReviewDecision\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"targetReviewDecisionId\",\"decisionDigest\",\"decidedAt\"],\"properties\":{\"targetReviewDecisionId\":{\"$ref\":\"#/$defs/targetReviewDecisionId\"},\"decisionDigest\":{\"$ref\":\"urn:wakeflow:foundation:crypto:sha256-digest:v1\"},\"decidedAt\":{\"$ref\":\"urn:wakeflow:foundation:time:utc-instant:v1\"}}},\"testTaskPackage\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"taskPackageId\",\"taskPackageDigest\"],\"properties\":{\"taskPackageId\":{\"$ref\":\"#/$defs/taskPackageId\"},\"taskPackageDigest\":{\"$ref\":\"urn:wakeflow:foundation:crypto:sha256-digest:v1\"}}}}},\"affectedTarget\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"baseline\",\"failedStepIds\",\"correctionObjective\"],\"properties\":{\"baseline\":{\"$ref\":\"#/$defs/implementationBaseline\"},\"correctionObjective\":{\"$ref\":\"#/$defs/humanText\"},\"failedStepIds\":{\"type\":\"array\",\"minItems\":1,\"maxItems\":20,\"uniqueItems\":true,\"items\":{\"$ref\":\"#/$defs/stepId\"}}}},\"implementationBaseline\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"targetTaskId\",\"taskPackageId\",\"taskPackageDigest\",\"repositoryId\",\"windowId\",\"targetResultId\",\"resultDigest\",\"targetReviewDecisionId\",\"decisionDigest\"],\"properties\":{\"targetTaskId\":{\"$ref\":\"#/$defs/targetTaskId\"},\"taskPackageId\":{\"$ref\":\"#/$defs/taskPackageId\"},\"taskPackageDigest\":{\"$ref\":\"urn:wakeflow:foundation:crypto:sha256-digest:v1\"},\"repositoryId\":{\"$ref\":\"#/$defs/repositoryId\"},\"windowId\":{\"$ref\":\"#/$defs/windowId\"},\"targetResultId\":{\"$ref\":\"#/$defs/targetResultId\"},\"resultDigest\":{\"$ref\":\"urn:wakeflow:foundation:crypto:sha256-digest:v1\"},\"targetReviewDecisionId\":{\"$ref\":\"#/$defs/targetReviewDecisionId\"},\"decisionDigest\":{\"$ref\":\"urn:wakeflow:foundation:crypto:sha256-digest:v1\"}}},\"humanText\":{\"type\":\"string\",\"minLength\":1,\"maxLength\":8192,\"pattern\":\"^(?!\\\\s)(?![\\\\s\\\\S]*\\\\r)(?![\\\\s\\\\S]*[\\\\u0000-\\\\u0009\\\\u000b-\\\\u001f\\\\u007f-\\\\u009f])[\\\\s\\\\S]*\\\\S$\"},\"stepId\":{\"type\":\"string\",\"pattern\":\"^ts-[1-9][0-9]?$\"},\"failedStep\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"stepId\",\"observed\"],\"properties\":{\"stepId\":{\"$ref\":\"#/$defs/stepId\"},\"observed\":{\"$ref\":\"#/$defs/humanText\"}}}}}") as RuntimeJsonSchema<WakeflowControllerProductDefectRemediationAuthorization>;
