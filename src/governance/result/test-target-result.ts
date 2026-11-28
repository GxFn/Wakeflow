import type { WakeflowDurableId } from "../../contracts/identity/wakeflow-durable-id.js";
import { computeCanonicalJsonSha256Digest } from "../../foundation/crypto/canonical-json-sha256.js";
import { type Fail, failWith, ModuleError } from "../../foundation/error/module-error.js";
import {
  assertDeliveryEnvelopeMatchesTaskPackage,
  type DeliveryEnvelope,
  DeliveryEnvelopeError,
  parseDeliveryEnvelope,
  type TestDeliveryEnvelope,
} from "../delivery/delivery-envelope.js";
import {
  parseTaskPackage,
  TaskPackageError,
  type TestTaskPackage,
} from "../tasking/task-package.js";
import {
  assertTestExecutionAttemptMatchesPackage,
  TestExecutionAttemptError,
} from "../testing/test-execution-attempt.js";
import {
  assertDeliveryBindingFollowsEnvelope,
  ImplementationTargetResultError,
} from "./implementation-target-result.js";
import {
  parseTargetResult,
  type TargetResultBasis,
  type TargetResultDeliveryBinding,
  TargetResultError,
  type TestTargetResult,
  targetResultIdentityForClaim,
} from "./target-result.js";
import {
  parseTestTargetResultReport,
  type TestTargetResultReport,
  TestTargetResultReportError,
} from "./test-target-result-report.js";

/**
 * Test 任务包（含测试合同）、逻辑尝试、投递信封与宿主效果处置的 Result 来源闭合。
 *
 * 本模块只证明 Report 逐步对应测试合同并属于精确的 Test 投递谱系；Evidence 内容真假和
 * 测试是否满足需求仍由 Controller 独立审查。
 */

export interface CreateTestTargetResultInput {
  /** 评审前取代的上一份结果的身份（R5）；缺席即第一份结果。 */
  readonly supersedes?: WakeflowDurableId<"target-result">;
  readonly taskPackage: Readonly<TestTaskPackage>;
  readonly envelope: Readonly<DeliveryEnvelope>;
  readonly delivery: Readonly<TargetResultDeliveryBinding>;
  readonly report: Readonly<TestTargetResultReport>;
}

export type TestTargetResultErrorReason =
  | "task-package"
  | "envelope"
  | "delivery"
  | "report"
  | "relation";

/**
 * Test Result来源闭合失败时的稳定错误。位置一般是来源的名字（`$taskPackage`、`$envelope`、`$report`、
 * `$delivery`、`$result`）。只有报告与测试合同对不上的 `relation` 用报告内的位置（`$/steps/1/stepId`）：那是
 * 目标写的报告错了，结果评审把它报成请求里那个成员的 `invalid-request/report`。
 */
export class TestTargetResultError extends ModuleError<TestTargetResultErrorReason> {
  static override readonly code = "wakeflow-test-target-result";
}

const fail: Fail<TestTargetResultErrorReason> = failWith(TestTargetResultError);

/**
 * Report 的每一步都属于合同并落在本次尝试的范围内（重跑可只跑失败子集）；
 * `completed` 必须覆盖范围内的每个 stepId 恰一次。
 */
function assertReportMatchesContract(
  report: Readonly<TestTargetResultReport>,
  taskPackage: Readonly<TestTaskPackage>,
  scope: readonly string[] | null,
): void {
  // 重跑范围已由 assertTestExecutionAttemptMatchesPackage 证明属于合同。
  const scopedIds =
    scope === null
      ? new Set(taskPackage.testContract.steps.map((step) => step.stepId))
      : new Set(scope);
  const seen = new Set<string>();
  for (const [index, step] of report.steps.entries()) {
    if (!scopedIds.has(step.stepId) || seen.has(step.stepId)) {
      fail("relation", `$/steps/${index}/stepId`);
    }
    seen.add(step.stepId);
  }
  if (report.outcome === "completed" && seen.size !== scopedIds.size) {
    fail("relation", "$/steps");
  }
}

/** 测试结果依据的任务包与信封：都是测试类型，信封对得上任务包，信封里的尝试也对得上任务包。 */
function parseTestPackageAndEnvelope(input: Readonly<CreateTestTargetResultInput>): Readonly<{
  taskPackage: Readonly<TestTaskPackage>;
  envelope: Readonly<TestDeliveryEnvelope>;
}> {
  let taskPackage: ReturnType<typeof parseTaskPackage>;
  let envelope: ReturnType<typeof parseDeliveryEnvelope>;
  try {
    taskPackage = parseTaskPackage(input.taskPackage);
  } catch (error: unknown) {
    if (error instanceof TaskPackageError) fail("task-package", "$taskPackage", error);
    throw error;
  }
  if (taskPackage.workType !== "test") fail("task-package", "$taskPackage");
  try {
    envelope = parseDeliveryEnvelope(input.envelope);
    assertDeliveryEnvelopeMatchesTaskPackage(envelope, taskPackage);
  } catch (error: unknown) {
    if (error instanceof DeliveryEnvelopeError) fail("envelope", "$envelope", error);
    throw error;
  }
  if (envelope.workType !== "test") fail("envelope", "$envelope");
  try {
    assertTestExecutionAttemptMatchesPackage(envelope.attempt, taskPackage);
  } catch (error: unknown) {
    if (error instanceof TestExecutionAttemptError) fail("envelope", "$envelope", error);
    throw error;
  }
  return { taskPackage, envelope };
}

export function createTestTargetResult(
  input: Readonly<CreateTestTargetResultInput>,
): Readonly<TestTargetResult> {
  const { taskPackage, envelope } = parseTestPackageAndEnvelope(input);
  let report: ReturnType<typeof parseTestTargetResultReport>;
  try {
    report = parseTestTargetResultReport(input.report);
  } catch (error: unknown) {
    if (error instanceof TestTargetResultReportError) fail("report", "$report", error);
    throw error;
  }
  try {
    assertDeliveryBindingFollowsEnvelope(envelope, input.delivery);
  } catch (error: unknown) {
    if (error instanceof ImplementationTargetResultError && error.reason === "delivery") {
      fail("delivery", "$delivery", error);
    }
    throw error;
  }
  const attempt = envelope.attempt;
  const stepIds = attempt.mode === "rerun" ? attempt.rerunSource.stepIds : null;
  assertReportMatchesContract(report, taskPackage, stepIds);
  const basis = {
    kind: "WakeflowTargetResult" as const,
    schemaVersion: 1 as const,
    workType: "test" as const,
    ...targetResultIdentityForClaim(input.delivery.fence.claimId, input.supersedes),
    programId: taskPackage.programId,
    demandId: taskPackage.demandId,
    targetTaskId: taskPackage.targetTaskId,
    deliveryId: envelope.deliveryId,
    taskPackage: Object.freeze({
      taskPackageId: taskPackage.taskPackageId,
      ref: envelope.target.taskPackageRef,
      digest: envelope.target.taskPackageDigest,
    }),
    assignment: taskPackage.assignment,
    delivery: Object.freeze({
      generation: input.delivery.generation,
      fence: Object.freeze({
        claimId: input.delivery.fence.claimId,
        claimDigest: input.delivery.fence.claimDigest,
      }),
      outcomeDigest: input.delivery.outcomeDigest,
      disposition: input.delivery.disposition,
      readbackStatus: input.delivery.readbackStatus,
      observedAt: input.delivery.observedAt,
    }),
    testExecution: Object.freeze({
      testAttemptId: attempt.testAttemptId,
      ordinal: attempt.ordinal,
      stepIds,
    }),
    report,
  } satisfies Readonly<TargetResultBasis>;
  let result: ReturnType<typeof parseTargetResult>;
  try {
    result = parseTargetResult({
      ...basis,
      resultDigest: computeCanonicalJsonSha256Digest(basis),
    });
  } catch (error: unknown) {
    if (error instanceof TargetResultError) fail("relation", "$result", error);
    throw error;
  }
  if (result.workType !== "test") fail("relation", "$result");
  return result;
}
