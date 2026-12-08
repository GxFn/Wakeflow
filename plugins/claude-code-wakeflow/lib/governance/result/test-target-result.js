import { computeCanonicalJsonSha256Digest } from "../../foundation/crypto/canonical-json-sha256.js";
import { failWith, ModuleError } from "../../foundation/error/module-error.js";
import { assertDeliveryEnvelopeMatchesTaskPackage, parseDeliveryEnvelope, } from "../delivery/delivery-envelope.js";
import { parseTaskPackage } from "../tasking/task-package.js";
import { assertTestExecutionAttemptMatchesPackage } from "../testing/test-execution-attempt.js";
import { assertDeliveryBindingFollowsEnvelope } from "./implementation-target-result.js";
import { parseTargetResult, targetResultIdentityForClaim, } from "./target-result.js";
import { parseTestTargetResultReport, } from "./test-target-result-report.js";
import { testAttemptWorkSet } from "./test-step-view.js";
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
 * Report 的每一步都属于合同并落在本次尝试的范围内（重跑可只跑失败子集；首次尝试的范围是整份合同，Test 跑了
 * 沿用的步骤也照收，记录优先）；`completed` 必须覆盖这次尝试工作集（`testAttemptWorkSet`，1.4.12 E1）里的每一步；
 * 取代上一份结果的报告必须记下那份记下的每一步（1.4.12 E1b）——被取代的结果不当来源，漏记的那一步本会落回沿用
 * 的通过或更早的记录，把这次观察到的失败悄悄抹掉。
 */
function assertReportMatchesContract(report, taskPackage, scope, carried, supersededStepIds) {
    // 重跑范围已由 assertTestExecutionAttemptMatchesPackage 证明属于合同。
    const contractStepIds = taskPackage.testContract.steps.map((step) => step.stepId);
    const scopedIds = new Set(scope ?? contractStepIds);
    const seen = new Set();
    for (const [index, step] of report.steps.entries()) {
        if (!scopedIds.has(step.stepId) || seen.has(step.stepId)) {
            fail("relation", `$/steps/${index}/stepId`);
        }
        seen.add(step.stepId);
    }
    const workSet = testAttemptWorkSet(taskPackage.testContract.steps, scope, carried) ?? contractStepIds;
    if (report.outcome === "completed" && workSet.some((stepId) => !seen.has(stepId))) {
        fail("relation", "$/steps");
    }
    if (supersededStepIds.some((stepId) => !seen.has(stepId)))
        fail("relation", "$/steps");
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
    assertReportMatchesContract(report, taskPackage, stepIds, input.carried, input.supersedes?.stepIds ?? []);
    const basis = {
        kind: "WakeflowTargetResult",
        schemaVersion: 1,
        workType: "test",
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
    };
    const result = parseTargetResult({
        ...basis,
        resultDigest: computeCanonicalJsonSha256Digest(basis),
    });
    if (result.workType !== "test")
        fail("relation", "$result");
    return result;
}
