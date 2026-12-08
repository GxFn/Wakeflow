import type { WakeflowDurableId } from "../../contracts/identity/wakeflow-durable-id.js";
import { computeCanonicalJsonSha256Digest } from "../../foundation/crypto/canonical-json-sha256.js";
import { type Fail, failWith, ModuleError } from "../../foundation/error/module-error.js";
import {
  assertDeliveryEnvelopeMatchesTaskPackage,
  type DeliveryEnvelope,
  parseDeliveryEnvelope,
  type TestDeliveryEnvelope,
} from "../delivery/delivery-envelope.js";
import { parseTaskPackage, type TestTaskPackage } from "../tasking/task-package.js";
import { assertTestExecutionAttemptMatchesPackage } from "../testing/test-execution-attempt.js";
import { assertDeliveryBindingFollowsEnvelope } from "./implementation-target-result.js";
import {
  parseTargetResult,
  type TargetResultBasis,
  type TargetResultDeliveryBinding,
  type TestTargetResult,
  targetResultIdentityForClaim,
} from "./target-result.js";
import {
  parseTestTargetResultReport,
  type TestTargetResultReport,
} from "./test-target-result-report.js";
import { testAttemptWorkSet } from "./test-step-view.js";

/**
 * Test 任务包（含测试合同）、逻辑尝试、投递信封与宿主效果处置的 Result 来源闭合。
 *
 * 本模块只证明 Report 逐步对应测试合同并属于精确的 Test 投递谱系；Evidence 内容真假和
 * 测试是否满足需求仍由 Controller 独立审查。
 */

export interface CreateTestTargetResultInput {
  /**
   * 评审前取代的上一份结果（R5）：它的身份与它记下的步骤；缺席即第一份结果。取代它的报告要把这些步骤都记上
   * （1.4.12 E1b）：一次观察只能由同一步的另一次观察替换，不能由沉默替换。
   */
  readonly supersedes?: Readonly<{
    readonly targetResultId: WakeflowDurableId<"target-result">;
    readonly stepIds: readonly string[];
  }>;
  readonly taskPackage: Readonly<TestTaskPackage>;
  readonly envelope: Readonly<DeliveryEnvelope>;
  readonly delivery: Readonly<TargetResultDeliveryBinding>;
  readonly report: Readonly<TestTargetResultReport>;
  /**
   * 这一代开始时从谱系沿用的步骤（`demandTestCarriedSources`，1.4.12 E1）：`completed` 要覆盖的是这次尝试的
   * 工作集，沿用的步骤不在其中。
   */
  readonly carried: Readonly<Pick<ReadonlySet<string>, "has">>;
}

export type TestTargetResultErrorReason = "task-package" | "envelope" | "relation";

/**
 * Test Result来源闭合失败时的稳定错误。位置一般是来源的名字（`$taskPackage`、`$envelope`、`$result`）；
 * 来源自己解析不过时，抛出的是来源模块自己的错误。只有报告与测试合同对不上的 `relation` 用报告内的位置
 * （`$/steps/1/stepId`）：那是目标写的报告错了，结果评审把它报成请求里那个成员的 `invalid-request/report`。
 */
export class TestTargetResultError extends ModuleError<TestTargetResultErrorReason> {
  static override readonly code = "wakeflow-test-target-result";
}

const fail: Fail<TestTargetResultErrorReason> = failWith(TestTargetResultError);

/**
 * Report 的每一步都属于合同并落在本次尝试的范围内（重跑可只跑失败子集；首次尝试的范围是整份合同，Test 跑了
 * 沿用的步骤也照收，记录优先）；`completed` 必须覆盖这次尝试工作集（`testAttemptWorkSet`，1.4.12 E1）里的每一步；
 * 取代上一份结果的报告必须记下那份记下的每一步（1.4.12 E1b）——被取代的结果不当来源，漏记的那一步本会落回沿用
 * 的通过或更早的记录，把这次观察到的失败悄悄抹掉。
 */
function assertReportMatchesContract(
  report: Readonly<TestTargetResultReport>,
  taskPackage: Readonly<TestTaskPackage>,
  scope: readonly string[] | null,
  carried: Readonly<Pick<ReadonlySet<string>, "has">>,
  supersededStepIds: readonly string[],
): void {
  // 重跑范围已由 assertTestExecutionAttemptMatchesPackage 证明属于合同。
  const contractStepIds = taskPackage.testContract.steps.map((step) => step.stepId);
  const scopedIds = new Set(scope ?? contractStepIds);
  const seen = new Set<string>();
  for (const [index, step] of report.steps.entries()) {
    if (!scopedIds.has(step.stepId) || seen.has(step.stepId)) {
      fail("relation", `$/steps/${index}/stepId`);
    }
    seen.add(step.stepId);
  }
  const workSet =
    testAttemptWorkSet(taskPackage.testContract.steps, scope, carried) ?? contractStepIds;
  if (report.outcome === "completed" && workSet.some((stepId) => !seen.has(stepId))) {
    fail("relation", "$/steps");
  }
  if (supersededStepIds.some((stepId) => !seen.has(stepId))) fail("relation", "$/steps");
}

/** 测试结果依据的任务包与信封：都是测试类型，信封对得上任务包，信封里的尝试也对得上任务包。 */
function parseTestPackageAndEnvelope(input: Readonly<CreateTestTargetResultInput>): Readonly<{
  taskPackage: Readonly<TestTaskPackage>;
  envelope: Readonly<TestDeliveryEnvelope>;
}> {
  const taskPackage = parseTaskPackage(input.taskPackage);
  if (taskPackage.workType !== "test") fail("task-package", "$taskPackage");
  const envelope = parseDeliveryEnvelope(input.envelope);
  assertDeliveryEnvelopeMatchesTaskPackage(envelope, taskPackage);
  if (envelope.workType !== "test") fail("envelope", "$envelope");
  assertTestExecutionAttemptMatchesPackage(envelope.attempt, taskPackage);
  return { taskPackage, envelope };
}

export function createTestTargetResult(
  input: Readonly<CreateTestTargetResultInput>,
): Readonly<TestTargetResult> {
  const { taskPackage, envelope } = parseTestPackageAndEnvelope(input);
  const report = parseTestTargetResultReport(input.report);
  assertDeliveryBindingFollowsEnvelope(envelope, input.delivery);
  const attempt = envelope.attempt;
  const stepIds = attempt.mode === "rerun" ? attempt.rerunSource.stepIds : null;
  assertReportMatchesContract(
    report,
    taskPackage,
    stepIds,
    input.carried,
    input.supersedes?.stepIds ?? [],
  );
  const basis = {
    kind: "WakeflowTargetResult" as const,
    schemaVersion: 1 as const,
    workType: "test" as const,
    ...targetResultIdentityForClaim(input.delivery.fence.claimId, input.supersedes?.targetResultId),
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
  const result = parseTargetResult({
    ...basis,
    resultDigest: computeCanonicalJsonSha256Digest(basis),
  });
  if (result.workType !== "test") fail("relation", "$result");
  return result;
}
