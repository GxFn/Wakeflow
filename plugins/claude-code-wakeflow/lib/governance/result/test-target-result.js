import { computeCanonicalJsonSha256Digest } from "../../foundation/crypto/canonical-json-sha256.js";
import { failWith, ModuleError } from "../../foundation/error/module-error.js";
import { assertDeliveryEnvelopeMatchesTaskPackage, parseDeliveryEnvelope, } from "../delivery/delivery-envelope.js";
import { parseTaskPackage } from "../tasking/task-package.js";
import { assertTestExecutionAttemptMatchesPackage } from "../testing/test-execution-attempt.js";
import { assertDeliveryBindingFollowsEnvelope } from "./implementation-target-result.js";
import { parseTargetResult, targetResultIdentityForClaim, } from "./target-result.js";
import { parseTestTargetResultReport, } from "./test-target-result-report.js";
/**
 * Test Result来源闭合失败时的稳定错误。位置一般是来源的名字（`$taskPackage`、`$envelope`、`$result`）；
 * 来源自己解析不过时，抛出的是来源模块自己的错误。只有报告与测试合同对不上的 `relation` 用报告内的位置
 * （`$/steps/1/stepId`）：那是目标写的报告错了，结果评审把它报成请求里那个成员的 `invalid-request/report`。
 */
export class TestTargetResultError extends ModuleError {
    static code = "wakeflow-test-target-result";
}
const fail = failWith(TestTargetResultError);
/**
 * 本次尝试范围内、报告里没有记录的合同步骤（按合同顺序）：`completed` 的导入要求它为空，测试评审的 accept
 * 读的也是这一份（1.4.11 B7b：标签是 `needs-review` 也一样，判定看逐步记录）。范围缺席即整份合同。
 */
export function unreportedTestStepIds(report, taskPackage, scope) {
    const inScope = scope === null ? null : new Set(scope);
    const reported = new Set(report.steps.map((step) => step.stepId));
    return Object.freeze(taskPackage.testContract.steps
        .map((step) => step.stepId)
        .filter((stepId) => (inScope === null || inScope.has(stepId)) && !reported.has(stepId)));
}
/**
 * Report 的每一步都属于合同并落在本次尝试的范围内（重跑可只跑失败子集）；
 * `completed` 必须覆盖范围内的每个 stepId 恰一次。
 */
function assertReportMatchesContract(report, taskPackage, scope) {
    // 重跑范围已由 assertTestExecutionAttemptMatchesPackage 证明属于合同。
    const scopedIds = scope === null
        ? new Set(taskPackage.testContract.steps.map((step) => step.stepId))
        : new Set(scope);
    const seen = new Set();
    for (const [index, step] of report.steps.entries()) {
        if (!scopedIds.has(step.stepId) || seen.has(step.stepId)) {
            fail("relation", `$/steps/${index}/stepId`);
        }
        seen.add(step.stepId);
    }
    if (report.outcome === "completed" &&
        unreportedTestStepIds(report, taskPackage, scope).length > 0) {
        fail("relation", "$/steps");
    }
}
/** 测试结果依据的任务包与信封：都是测试类型，信封对得上任务包，信封里的尝试也对得上任务包。 */
function parseTestPackageAndEnvelope(input) {
    const taskPackage = parseTaskPackage(input.taskPackage);
    if (taskPackage.workType !== "test")
        fail("task-package", "$taskPackage");
    const envelope = parseDeliveryEnvelope(input.envelope);
    assertDeliveryEnvelopeMatchesTaskPackage(envelope, taskPackage);
    if (envelope.workType !== "test")
        fail("envelope", "$envelope");
    assertTestExecutionAttemptMatchesPackage(envelope.attempt, taskPackage);
    return { taskPackage, envelope };
}
export function createTestTargetResult(input) {
    const { taskPackage, envelope } = parseTestPackageAndEnvelope(input);
    const report = parseTestTargetResultReport(input.report);
    assertDeliveryBindingFollowsEnvelope(envelope, input.delivery);
    const attempt = envelope.attempt;
    const stepIds = attempt.mode === "rerun" ? attempt.rerunSource.stepIds : null;
    assertReportMatchesContract(report, taskPackage, stepIds);
    const basis = {
        kind: "WakeflowTargetResult",
        schemaVersion: 1,
        workType: "test",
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
    };
    const result = parseTargetResult({
        ...basis,
        resultDigest: computeCanonicalJsonSha256Digest(basis),
    });
    if (result.workType !== "test")
        fail("relation", "$result");
    return result;
}
