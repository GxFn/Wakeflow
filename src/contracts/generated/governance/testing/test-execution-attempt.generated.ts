/**
 * 此文件由 Wakeflow JSON Schema 生成，禁止手工修改。
 * Source: src/contracts/schemas/governance/testing/test-execution-attempt.schema.json
 */

import type { Sha256Digest as WakeflowBrandSha256Digest } from "../../../../foundation/crypto/sha256.js";
import type { PrefixedUuidV4 as WakeflowBrandPrefixedUuidV4 } from "../../../../foundation/identity/uuid-v4.js";
import type { RuntimeJsonSchema } from "../../../../foundation/schema/runtime-json-schema.js";

/**
 * Controller为一次真实环境Test执行授权的逻辑attempt。
 */
export type WakeflowTestExecutionAttempt = ({
kind: "WakeflowTestExecutionAttempt"
schemaVersion: 1
testAttemptId: TestAttemptId
targetTaskId: TargetTaskId
ordinal: number
mode: ("initial" | "rerun")
environmentSetup: EnvironmentSetup
rerunSource?: RerunSource
contract: Contract
})
export type TestAttemptId = WakeflowBrandPrefixedUuidV4<"test-attempt">
export type TargetTaskId = WakeflowBrandPrefixedUuidV4<"target-task">
export type TargetResultId = WakeflowBrandPrefixedUuidV4<"target-result">
/**
 * Wakeflow portable records 使用的完整 lowercase SHA-256 digest 文本；算法前缀和 256-bit hexadecimal payload 都属于词法合同。
 */
export type WakeflowSha256DigestText = WakeflowBrandSha256Digest
export type TargetReviewDecisionId = WakeflowBrandPrefixedUuidV4<"target-review-decision">
export type StepId = string
export type TaskPackageId = WakeflowBrandPrefixedUuidV4<"task-package">

export interface EnvironmentSetup {
policy: ("fresh-once" | "fresh-per-attempt" | "reuse-existing")
directive: ("prepare-fresh-environment" | "reuse-confirmed-environment")
}
export interface RerunSource {
previousAttemptId: TestAttemptId
previousResult: {
targetResultId: TargetResultId
resultDigest: WakeflowSha256DigestText
}
reviewDecision: {
targetReviewDecisionId: TargetReviewDecisionId
decisionDigest: WakeflowSha256DigestText
}
stepIds: (null | [StepId]|[StepId, StepId]|[StepId, StepId, StepId]|[StepId, StepId, StepId, StepId]|[StepId, StepId, StepId, StepId, StepId]|[StepId, StepId, StepId, StepId, StepId, StepId]|[StepId, StepId, StepId, StepId, StepId, StepId, StepId]|[StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId]|[StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId]|[StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId]|[StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId]|[StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId]|[StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId]|[StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId]|[StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId]|[StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId]|[StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId]|[StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId]|[StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId]|[StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId, StepId])
}
export interface Contract {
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
export const WAKEFLOW_TEST_EXECUTION_ATTEMPT_SCHEMA = restoreGeneratedSchema("{\"$schema\":\"https://json-schema.org/draft/2020-12/schema\",\"$id\":\"urn:wakeflow:governance:testing:test-execution-attempt:v1\",\"x-wakeflow-runtime-export\":\"WAKEFLOW_TEST_EXECUTION_ATTEMPT_SCHEMA\",\"title\":\"WakeflowTestExecutionAttempt\",\"description\":\"Controller为一次真实环境Test执行授权的逻辑attempt。\",\"$comment\":\"initial与rerun都是有独立身份和连续ordinal的logical Test attempt；host-send替代授权不创建新attempt。rerun绑定上一attempt、精确Result和Controller request-another-attempt Decision。environmentSetup是按test 任务包 testContract 的 setupPolicy派生的执行指令，不是环境已准备回执。\",\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"kind\",\"schemaVersion\",\"testAttemptId\",\"targetTaskId\",\"contract\",\"ordinal\",\"mode\",\"environmentSetup\"],\"properties\":{\"kind\":{\"const\":\"WakeflowTestExecutionAttempt\"},\"schemaVersion\":{\"const\":1},\"testAttemptId\":{\"$ref\":\"#/$defs/testAttemptId\"},\"targetTaskId\":{\"$ref\":\"#/$defs/targetTaskId\"},\"ordinal\":{\"type\":\"integer\",\"minimum\":1,\"maximum\":10},\"mode\":{\"enum\":[\"initial\",\"rerun\"]},\"environmentSetup\":{\"$ref\":\"#/$defs/environmentSetup\"},\"rerunSource\":{\"$ref\":\"#/$defs/rerunSource\"},\"contract\":{\"$ref\":\"#/$defs/contract\"}},\"allOf\":[{\"if\":{\"properties\":{\"mode\":{\"const\":\"initial\"}},\"required\":[\"mode\"]},\"then\":{\"properties\":{\"ordinal\":{\"const\":1},\"rerunSource\":false}},\"else\":{\"required\":[\"rerunSource\"],\"properties\":{\"ordinal\":{\"type\":\"integer\",\"minimum\":2,\"maximum\":10}}}},{\"if\":{\"properties\":{\"environmentSetup\":{\"type\":\"object\",\"properties\":{\"policy\":{\"const\":\"reuse-existing\"}},\"required\":[\"policy\"]}}},\"then\":{\"properties\":{\"environmentSetup\":{\"type\":\"object\",\"properties\":{\"directive\":{\"const\":\"reuse-confirmed-environment\"}}}}}},{\"if\":{\"properties\":{\"environmentSetup\":{\"type\":\"object\",\"properties\":{\"policy\":{\"const\":\"fresh-per-attempt\"}},\"required\":[\"policy\"]}}},\"then\":{\"properties\":{\"environmentSetup\":{\"type\":\"object\",\"properties\":{\"directive\":{\"const\":\"prepare-fresh-environment\"}}}}}},{\"if\":{\"properties\":{\"environmentSetup\":{\"type\":\"object\",\"properties\":{\"policy\":{\"const\":\"fresh-once\"}},\"required\":[\"policy\"]}}},\"then\":{\"if\":{\"properties\":{\"mode\":{\"const\":\"initial\"}}},\"then\":{\"properties\":{\"environmentSetup\":{\"type\":\"object\",\"properties\":{\"directive\":{\"const\":\"prepare-fresh-environment\"}}}}},\"else\":{\"properties\":{\"environmentSetup\":{\"type\":\"object\",\"properties\":{\"directive\":{\"const\":\"reuse-confirmed-environment\"}}}}}}}],\"$defs\":{\"testAttemptId\":{\"type\":\"string\",\"pattern\":\"^test-attempt_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"targetResultId\":{\"type\":\"string\",\"pattern\":\"^target-result_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"targetReviewDecisionId\":{\"type\":\"string\",\"pattern\":\"^target-review-decision_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"rerunSource\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"previousAttemptId\",\"previousResult\",\"reviewDecision\",\"stepIds\"],\"properties\":{\"previousAttemptId\":{\"$ref\":\"#/$defs/testAttemptId\"},\"previousResult\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"targetResultId\",\"resultDigest\"],\"properties\":{\"targetResultId\":{\"$ref\":\"#/$defs/targetResultId\"},\"resultDigest\":{\"$ref\":\"urn:wakeflow:foundation:crypto:sha256-digest:v1\"}}},\"reviewDecision\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"targetReviewDecisionId\",\"decisionDigest\"],\"properties\":{\"targetReviewDecisionId\":{\"$ref\":\"#/$defs/targetReviewDecisionId\"},\"decisionDigest\":{\"$ref\":\"urn:wakeflow:foundation:crypto:sha256-digest:v1\"}}},\"stepIds\":{\"oneOf\":[{\"type\":\"null\"},{\"type\":\"array\",\"minItems\":1,\"maxItems\":20,\"uniqueItems\":true,\"items\":{\"$ref\":\"#/$defs/stepId\"}}]}}},\"environmentSetup\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"policy\",\"directive\"],\"properties\":{\"policy\":{\"enum\":[\"fresh-once\",\"fresh-per-attempt\",\"reuse-existing\"]},\"directive\":{\"enum\":[\"prepare-fresh-environment\",\"reuse-confirmed-environment\"]}}},\"targetTaskId\":{\"type\":\"string\",\"pattern\":\"^target-task_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"taskPackageId\":{\"type\":\"string\",\"pattern\":\"^task-package_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"contract\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"taskPackageId\",\"taskPackageDigest\"],\"properties\":{\"taskPackageId\":{\"$ref\":\"#/$defs/taskPackageId\"},\"taskPackageDigest\":{\"$ref\":\"urn:wakeflow:foundation:crypto:sha256-digest:v1\"}}},\"stepId\":{\"type\":\"string\",\"pattern\":\"^ts-[1-9][0-9]?$\"}}}") as RuntimeJsonSchema<WakeflowTestExecutionAttempt>;
