import { computeCanonicalJsonSha256Digest } from "../../foundation/crypto/canonical-json-sha256.js";
import { failWith, ModuleError } from "../../foundation/error/module-error.js";
import { assertDeliveryEnvelopeMatchesTaskPackage, parseDeliveryEnvelope, } from "../delivery/delivery-envelope.js";
import { parseTaskPackage } from "../tasking/task-package.js";
import { parseImplementationTargetResultReport, } from "./implementation-target-result-report.js";
import { parseTargetResult, targetResultIdentityForClaim, } from "./target-result.js";
/**
 * implementation来源闭合失败时的稳定错误。位置一般是来源的名字（`$taskPackage`、`$envelope`、`$delivery`、
 * `$result`）；来源自己解析不过时，抛出的是来源模块自己的错误。只有报告与任务包对不上的 `relation` 用报告内
 * 的位置（`$/anchorEvidence`）：那是目标写的报告错了，结果评审把它报成请求里那个成员的
 * `invalid-request/report`。
 */
export class ImplementationTargetResultError extends ModuleError {
    static code = "wakeflow-implementation-target-result";
}
const fail = failWith(ImplementationTargetResultError);
function assertReportMatchesTaskPackage(report, taskPackage) {
    if (report.repositoryChange.repositoryId !== taskPackage.assignment.repositoryId) {
        fail("relation", "$/repositoryChange/repositoryId");
    }
    const expectedAnchors = taskPackage.acceptanceAnchors.map((anchor) => anchor.anchorId);
    // 记录版本 2：任务包里的每条验收锚点恰好一项结论，不多不少（ADR-0030 决定 2）。版本 1 的报告没有这一项。
    if (report.anchorResults !== undefined) {
        const answered = report.anchorResults.map((entry) => entry.anchorId);
        if (answered.length !== expectedAnchors.length ||
            expectedAnchors.some((anchorId) => !answered.includes(anchorId))) {
            fail("relation", "$/anchorResults");
        }
    }
    const actualAnchors = report.anchorEvidence.map((entry) => entry.anchorId);
    if (actualAnchors.some((anchorId) => !expectedAnchors.includes(anchorId)) ||
        (report.outcome === "completed" &&
            (actualAnchors.length !== expectedAnchors.length ||
                expectedAnchors.some((anchorId) => !actualAnchors.includes(anchorId))))) {
        fail("relation", "$/anchorEvidence");
    }
    if ((report.outcome === "completed" &&
        taskPackage.commitExpectation === "commit" &&
        report.repositoryChange.disposition !== "committed") ||
        (report.outcome === "completed" &&
            taskPackage.commitExpectation === "leave-uncommitted" &&
            report.repositoryChange.disposition === "committed")) {
        fail("relation", "$/repositoryChange/disposition");
    }
}
/**
 * 只有 accepted 或 indeterminate 的投递代际能产生 Result；初代际的围栏必须就是信封里的围栏，
 * 后续代际的围栏由 rearm 事件与聚合转换证明。
 */
export function assertDeliveryBindingFollowsEnvelope(envelope, delivery) {
    const disposition = delivery.disposition;
    if ((disposition !== "accepted" && disposition !== "indeterminate") ||
        !Number.isSafeInteger(delivery.generation) ||
        delivery.generation < 1 ||
        (delivery.generation === 1 &&
            (delivery.fence.claimId !== envelope.fence.claimId ||
                delivery.fence.claimDigest !== envelope.fence.claimDigest))) {
        fail("delivery", "$delivery");
    }
}
export function createImplementationTargetResult(input) {
    const taskPackage = parseTaskPackage(input.taskPackage);
    if (taskPackage.workType !== "implementation")
        fail("task-package", "$taskPackage");
    const envelope = parseDeliveryEnvelope(input.envelope);
    assertDeliveryEnvelopeMatchesTaskPackage(envelope, taskPackage);
    if (envelope.workType !== "implementation")
        fail("envelope", "$envelope");
    const report = parseImplementationTargetResultReport(input.report);
    assertDeliveryBindingFollowsEnvelope(envelope, input.delivery);
    assertReportMatchesTaskPackage(report, taskPackage);
    const basis = {
        kind: "WakeflowTargetResult",
        schemaVersion: 1,
        workType: "implementation",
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
        report,
    };
    const result = parseTargetResult({
        ...basis,
        resultDigest: computeCanonicalJsonSha256Digest(basis),
    });
    if (result.workType !== "implementation")
        fail("relation", "$result");
    return result;
}
