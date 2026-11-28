import { type Fail, failWith, ModuleError } from "../../foundation/error/module-error.js";
import { parseTargetResult, type TargetResult } from "../result/target-result.js";
import {
  type ControllerProductDefectRemediationAuthorization,
  parseControllerProductDefectRemediationAuthorization,
} from "./controller-product-defect-remediation-authorization.js";
import {
  projectTargetDeliveryProductDefectRemediationContext,
  type TargetDeliveryProductDefectRemediationContext,
} from "../delivery/delivery-envelope.js";

/**
 * Wakeflow Governance / Review：从完整产品缺陷Authorization历史组装投递投影。
 *
 * 本模块验证Authorization选中的产品baseline与先前accepted TargetResult后，只投影
 * Target执行所需的有界来源（失败步骤编号与观察摘要）；它不修改TaskPackage、不授权
 * 跨包修复，也不读取文件。
 */

export interface CreateTargetDeliveryProductDefectRemediationContextInput {
  readonly authorization: Readonly<ControllerProductDefectRemediationAuthorization>;
  readonly previousResult: Readonly<TargetResult>;
}

export type TargetDeliveryProductDefectRemediationContextErrorReason =
  | "authorization"
  | "result"
  | "relation";

/**
 * 授权与上一份产品结果对不上（位置 `$authorization`）。来源自己解析不过时，抛出的是来源模块自己的错误。
 */
class TargetDeliveryProductDefectRemediationContextError extends ModuleError<TargetDeliveryProductDefectRemediationContextErrorReason> {
  static override readonly code = "wakeflow-target-delivery-product-defect-remediation-context";
}

const fail: Fail<TargetDeliveryProductDefectRemediationContextErrorReason> = failWith(
  TargetDeliveryProductDefectRemediationContextError,
);

/** 从完整Authorization与产品Result创建最小产品缺陷修复投影。 */
export function createTargetDeliveryProductDefectRemediationContext(
  input: Readonly<CreateTargetDeliveryProductDefectRemediationContextInput>,
): Readonly<TargetDeliveryProductDefectRemediationContext> {
  const authorization = parseControllerProductDefectRemediationAuthorization(input.authorization);
  const previousResult = parseTargetResult(input.previousResult);
  const affected = authorization.affectedTargets.find(
    (target) => target.baseline.targetTaskId === previousResult.targetTaskId,
  );
  if (
    previousResult.workType !== "implementation" ||
    affected === undefined ||
    authorization.programId !== previousResult.programId ||
    authorization.demandId !== previousResult.demandId ||
    affected.baseline.taskPackageId !== previousResult.taskPackage.taskPackageId ||
    affected.baseline.taskPackageDigest !== previousResult.taskPackage.digest ||
    affected.baseline.repositoryId !== previousResult.assignment.repositoryId ||
    affected.baseline.windowId !== previousResult.assignment.windowId ||
    affected.baseline.targetResultId !== previousResult.targetResultId ||
    affected.baseline.resultDigest !== previousResult.resultDigest
  ) {
    fail("relation", "$authorization");
  }
  const failedStepById = new Map(
    authorization.failedSteps.map((step) => [step.stepId, step] as const),
  );
  const requiredCorrections = affected.failedStepIds.map((stepId) => {
    const step = failedStepById.get(stepId);
    if (step === undefined) fail("relation", "$authorization");
    return Object.freeze({ stepId: step.stepId, observed: step.observed });
  });
  return projectTargetDeliveryProductDefectRemediationContext({
    authorization: Object.freeze({
      productDefectRemediationId: authorization.productDefectRemediationId,
      authorizationDigest: authorization.authorizationDigest,
    }),
    testReviewDecision: Object.freeze({
      targetReviewDecisionId: authorization.source.testReviewDecision.targetReviewDecisionId,
      decisionDigest: authorization.source.testReviewDecision.decisionDigest,
    }),
    previousResult: Object.freeze({
      targetResultId: previousResult.targetResultId,
      resultDigest: previousResult.resultDigest,
    }),
    authorizationRationale: authorization.authorizationRationale,
    correctionObjective: affected.correctionObjective,
    requiredCorrections,
  });
}
