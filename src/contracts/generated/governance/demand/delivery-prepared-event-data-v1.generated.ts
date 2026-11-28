/**
 * 此文件由 Wakeflow JSON Schema 生成，禁止手工修改。
 * Source: src/contracts/schemas/governance/demand/delivery-prepared-event-data-v1.schema.json
 */

import type { Sha256Digest as WakeflowBrandSha256Digest } from "../../../../foundation/crypto/sha256.js";
import type { PrefixedUuidV4 as WakeflowBrandPrefixedUuidV4 } from "../../../../foundation/identity/uuid-v4.js";
import type { RuntimeJsonSchema } from "../../../../foundation/schema/runtime-json-schema.js";

/**
 * 一次投递的不可变信封：任务包入口、当前绑定代际、可移植 prompt 及其摘要、围栏令牌；实现与 test 两类任务共用。
 */
export type WakeflowDeliveryEnvelope = ({
kind: "WakeflowDeliveryEnvelope"
schemaVersion: 1
deliveryId: WakeflowBrandPrefixedUuidV4<"target-delivery">
programId: WakeflowBrandPrefixedUuidV4<"program">
configDigest: WakeflowSha256DigestText
demandId: WakeflowBrandPrefixedUuidV4<"demand">
workType: ("implementation" | "test")
target: {
targetTaskId: WakeflowBrandPrefixedUuidV4<"target-task">
taskPackageId: WakeflowBrandPrefixedUuidV4<"task-package">
taskPackageRef: WakeflowPortableResourcePathText
taskPackageDigest: WakeflowSha256DigestText
}
route: {
hostId: ("codex" | "claude-code")
windowId: WakeflowBrandPrefixedUuidV4<"window">
bindingId: WakeflowBrandPrefixedUuidV4<"window_binding">
bindingDigest: WakeflowSha256DigestText
}
language: ("en" | "zh-Hans")
portablePrompt: string
promptDigest: WakeflowSha256DigestText
fence: Fence
rework?: Rework
productDefectRemediation?: ProductDefectRemediation
attempt?: WakeflowTestExecutionAttempt
preparedAt: WakeflowUtcInstantText
envelopeDigest: WakeflowSha256DigestText
})
/**
 * Wakeflow portable records 使用的完整 lowercase SHA-256 digest 文本；算法前缀和 256-bit hexadecimal payload 都属于词法合同。
 */
export type WakeflowSha256DigestText = WakeflowBrandSha256Digest
/**
 * Wakeflow 持久协议使用的根内逻辑资源路径：以正斜杠分段、非空、相对且已经处于唯一结构形式。
 */
export type WakeflowPortableResourcePathText = string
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
 * Wakeflow 持久记录与事件使用的严格 UTC instant 文本：四位年份、大写 T/Z，并允许省略小数秒或保留 1 至 9 位小数秒。
 */
export type WakeflowUtcInstantText = string

/**
 * `delivery.delivery-prepared` 事件的数据：一份投递信封。
 */
export interface WakeflowDeliveryPreparedEventDataV1 {
envelope: WakeflowDeliveryEnvelope
}
export interface Fence {
claimId: WakeflowBrandPrefixedUuidV4<"work-claim">
claimDigest: WakeflowSha256DigestText
expectedStreamRevision: number
}
export interface Rework {
decision: {
targetReviewDecisionId: WakeflowBrandPrefixedUuidV4<"target-review-decision">
decisionDigest: WakeflowSha256DigestText
}
previousResult: {
targetResultId: WakeflowBrandPrefixedUuidV4<"target-result">
resultDigest: WakeflowSha256DigestText
}
rationaleSummary: string
/**
 * @minItems 1
 * @maxItems 32
 */
requiredCorrections: [RequiredCorrection, ...(RequiredCorrection)[]]
}
export interface RequiredCorrection {
checkId: string
outcome: ("failed" | "inconclusive")
methodSummary: string
observationSummary: string
}
export interface ProductDefectRemediation {
authorization: {
productDefectRemediationId: WakeflowBrandPrefixedUuidV4<"product-defect-remediation">
authorizationDigest: WakeflowSha256DigestText
}
testReviewDecision: {
targetReviewDecisionId: WakeflowBrandPrefixedUuidV4<"target-review-decision">
decisionDigest: WakeflowSha256DigestText
}
previousResult: {
targetResultId: WakeflowBrandPrefixedUuidV4<"target-result">
resultDigest: WakeflowSha256DigestText
}
authorizationRationaleSummary: string
correctionObjectiveSummary: string
/**
 * @minItems 1
 * @maxItems 20
 */
requiredCorrections: [ProductDefectRequiredCorrection]|[ProductDefectRequiredCorrection, ProductDefectRequiredCorrection]|[ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection]|[ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection]|[ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection]|[ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection]|[ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection]|[ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection]|[ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection]|[ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection]|[ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection]|[ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection]|[ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection]|[ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection]|[ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection]|[ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection]|[ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection]|[ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection]|[ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection]|[ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection, ProductDefectRequiredCorrection]
}
export interface ProductDefectRequiredCorrection {
stepId: string
observedSummary: string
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
export const WAKEFLOW_DELIVERY_PREPARED_EVENT_DATA_V1_SCHEMA = restoreGeneratedSchema("{\"$schema\":\"https://json-schema.org/draft/2020-12/schema\",\"$id\":\"urn:wakeflow:governance:demand:event-sourcing:delivery-prepared-data:v1\",\"x-wakeflow-runtime-export\":\"WAKEFLOW_DELIVERY_PREPARED_EVENT_DATA_V1_SCHEMA\",\"title\":\"WakeflowDeliveryPreparedEventDataV1\",\"description\":\"`delivery.delivery-prepared` 事件的数据：一份投递信封。\",\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"envelope\"],\"properties\":{\"envelope\":{\"$ref\":\"urn:wakeflow:governance:delivery:delivery-envelope:v1\"}}}") as RuntimeJsonSchema<WakeflowDeliveryPreparedEventDataV1>;
