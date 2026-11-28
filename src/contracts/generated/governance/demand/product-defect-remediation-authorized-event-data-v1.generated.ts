/**
 * 此文件由 Wakeflow JSON Schema 生成，禁止手工修改。
 * Source: src/contracts/schemas/governance/demand/product-defect-remediation-authorized-event-data-v1.schema.json
 */

import type { Sha256Digest as WakeflowBrandSha256Digest } from "../../../../foundation/crypto/sha256.js";
import type { PrefixedUuidV4 as WakeflowBrandPrefixedUuidV4 } from "../../../../foundation/identity/uuid-v4.js";
import type { RuntimeJsonSchema } from "../../../../foundation/schema/runtime-json-schema.js";

/**
 * Wakeflow portable records 使用的完整 lowercase SHA-256 digest 文本；算法前缀和 256-bit hexadecimal payload 都属于词法合同。
 */
export type WakeflowSha256DigestText = WakeflowBrandSha256Digest
/**
 * Wakeflow 持久记录与事件使用的严格 UTC instant 文本：四位年份、大写 T/Z，并允许省略小数秒或保留 1 至 9 位小数秒。
 */
export type WakeflowUtcInstantText = string

/**
 * review.product-defect-remediation-authorized.v1 的严格事件数据。
 */
export interface WakeflowProductDefectRemediationAuthorizedEventDataV1 {
authorization: WakeflowControllerProductDefectRemediationAuthorization
}
/**
 * Controller把一份精确Test产品缺陷结论映射到原TaskPackage边界内产品返工的不可变授权。
 */
export interface WakeflowControllerProductDefectRemediationAuthorization {
kind: "WakeflowControllerProductDefectRemediationAuthorization"
schemaVersion: 1
productDefectRemediationId: WakeflowBrandPrefixedUuidV4<"product-defect-remediation">
programId: WakeflowBrandPrefixedUuidV4<"program">
demandId: WakeflowBrandPrefixedUuidV4<"demand">
controllerWindowId: WakeflowBrandPrefixedUuidV4<"window">
source: Source
/**
 * @minItems 1
 * @maxItems 32
 */
affectedTargets: [AffectedTarget, ...(AffectedTarget)[]]
boundary: "existing-task-packages-only"
authorizationRationale: string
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
testTargetTaskId: WakeflowBrandPrefixedUuidV4<"target-task">
testAttemptId: WakeflowBrandPrefixedUuidV4<"test-attempt">
targetResult: {
targetResultId: WakeflowBrandPrefixedUuidV4<"target-result">
resultDigest: WakeflowSha256DigestText
}
testReviewDecision: {
targetReviewDecisionId: WakeflowBrandPrefixedUuidV4<"target-review-decision">
decisionDigest: WakeflowSha256DigestText
decidedAt: WakeflowUtcInstantText
}
testTaskPackage: {
taskPackageId: WakeflowBrandPrefixedUuidV4<"task-package">
taskPackageDigest: WakeflowSha256DigestText
}
}
export interface AffectedTarget {
baseline: ImplementationBaseline
correctionObjective: string
/**
 * @minItems 1
 * @maxItems 20
 */
failedStepIds: [string]|[string, string]|[string, string, string]|[string, string, string, string]|[string, string, string, string, string]|[string, string, string, string, string, string]|[string, string, string, string, string, string, string]|[string, string, string, string, string, string, string, string]|[string, string, string, string, string, string, string, string, string]|[string, string, string, string, string, string, string, string, string, string]|[string, string, string, string, string, string, string, string, string, string, string]|[string, string, string, string, string, string, string, string, string, string, string, string]|[string, string, string, string, string, string, string, string, string, string, string, string, string]|[string, string, string, string, string, string, string, string, string, string, string, string, string, string]|[string, string, string, string, string, string, string, string, string, string, string, string, string, string, string]|[string, string, string, string, string, string, string, string, string, string, string, string, string, string, string, string]|[string, string, string, string, string, string, string, string, string, string, string, string, string, string, string, string, string]|[string, string, string, string, string, string, string, string, string, string, string, string, string, string, string, string, string, string]|[string, string, string, string, string, string, string, string, string, string, string, string, string, string, string, string, string, string, string]|[string, string, string, string, string, string, string, string, string, string, string, string, string, string, string, string, string, string, string, string]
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
export interface FailedStep {
stepId: string
observed: string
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
export const WAKEFLOW_PRODUCT_DEFECT_REMEDIATION_AUTHORIZED_EVENT_DATA_V1_SCHEMA = restoreGeneratedSchema("{\"$schema\":\"https://json-schema.org/draft/2020-12/schema\",\"$id\":\"urn:wakeflow:governance:demand:product-defect-remediation-authorized-event-data:v1\",\"x-wakeflow-runtime-export\":\"WAKEFLOW_PRODUCT_DEFECT_REMEDIATION_AUTHORIZED_EVENT_DATA_V1_SCHEMA\",\"title\":\"WakeflowProductDefectRemediationAuthorizedEventDataV1\",\"description\":\"review.product-defect-remediation-authorized.v1 的严格事件数据。\",\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"authorization\"],\"properties\":{\"authorization\":{\"$ref\":\"urn:wakeflow:governance:review:controller-product-defect-remediation-authorization:v1\"}}}") as RuntimeJsonSchema<WakeflowProductDefectRemediationAuthorizedEventDataV1>;
