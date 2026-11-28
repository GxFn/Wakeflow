import type { WakeflowDurableId } from "../../contracts/identity/wakeflow-durable-id.js";
import { computeCanonicalJsonSha256Digest } from "../../foundation/crypto/canonical-json-sha256.js";
import { type Fail, failWith, ModuleError } from "../../foundation/error/module-error.js";
import {
  assertDeliveryEnvelopeMatchesTaskPackage,
  type DeliveryEnvelope,
  DeliveryEnvelopeError,
  parseDeliveryEnvelope,
} from "../delivery/delivery-envelope.js";
import {
  type ImplementationTaskPackage,
  parseTaskPackage,
  TaskPackageError,
} from "../tasking/task-package.js";
import {
  type ImplementationTargetResultReport,
  ImplementationTargetResultReportError,
  parseImplementationTargetResultReport,
} from "./implementation-target-result-report.js";
import {
  type ImplementationTargetResult,
  parseTargetResult,
  type TargetResultBasis,
  type TargetResultDeliveryBinding,
  TargetResultError,
  targetResultIdentityForClaim,
} from "./target-result.js";

/**
 * 单仓库 implementation 来源闭合并创建 authority-enriched TargetResult。
 *
 * 本模块只解释 implementation 任务包、投递信封与仓库策略；共享 Result 解析、
 * typed 身份与确定性摘要仍由 `target-result` 拥有。投递代际与围栏来自聚合的当前投递。
 */

export interface CreateImplementationTargetResultInput {
  /** 评审前取代的上一份结果的身份（R5）；缺席即第一份结果。 */
  readonly supersedes?: WakeflowDurableId<"target-result">;
  readonly taskPackage: Readonly<ImplementationTaskPackage>;
  readonly envelope: Readonly<DeliveryEnvelope>;
  readonly delivery: Readonly<TargetResultDeliveryBinding>;
  readonly report: Readonly<ImplementationTargetResultReport>;
}

export type ImplementationTargetResultErrorReason =
  | "task-package"
  | "envelope"
  | "delivery"
  | "report"
  | "relation";

/**
 * implementation来源闭合失败时的稳定错误。位置一般是来源的名字（`$taskPackage`、`$envelope`、`$report`、
 * `$delivery`、`$result`）。只有报告与任务包对不上的 `relation` 用报告内的位置（`$/anchorEvidence`）：那是
 * 目标写的报告错了，结果评审把它报成请求里那个成员的 `invalid-request/report`。
 */
export class ImplementationTargetResultError extends ModuleError<ImplementationTargetResultErrorReason> {
  static override readonly code = "wakeflow-implementation-target-result";
}

const fail: Fail<ImplementationTargetResultErrorReason> = failWith(ImplementationTargetResultError);

function assertReportMatchesTaskPackage(
  report: Readonly<ImplementationTargetResultReport>,
  taskPackage: Readonly<ImplementationTaskPackage>,
): void {
  if (report.repositoryChange.repositoryId !== taskPackage.assignment.repositoryId) {
    fail("relation", "$/repositoryChange/repositoryId");
  }
  const expectedAnchors = taskPackage.acceptanceAnchors.map((anchor) => anchor.anchorId);
  // 记录版本 2：任务包里的每条验收锚点恰好一项结论，不多不少（ADR-0030 决定 2）。版本 1 的报告没有这一项。
  if (report.anchorResults !== undefined) {
    const answered = report.anchorResults.map((entry) => entry.anchorId);
    if (
      answered.length !== expectedAnchors.length ||
      expectedAnchors.some((anchorId) => !answered.includes(anchorId))
    ) {
      fail("relation", "$/anchorResults");
    }
  }
  const actualAnchors = report.anchorEvidence.map((entry) => entry.anchorId);
  if (
    actualAnchors.some((anchorId) => !expectedAnchors.includes(anchorId)) ||
    (report.outcome === "completed" &&
      (actualAnchors.length !== expectedAnchors.length ||
        expectedAnchors.some((anchorId) => !actualAnchors.includes(anchorId))))
  ) {
    fail("relation", "$/anchorEvidence");
  }
  if (
    (report.outcome === "completed" &&
      taskPackage.commitExpectation === "commit" &&
      report.repositoryChange.disposition !== "committed") ||
    (report.outcome === "completed" &&
      taskPackage.commitExpectation === "leave-uncommitted" &&
      report.repositoryChange.disposition === "committed")
  ) {
    fail("relation", "$/repositoryChange/disposition");
  }
}

/**
 * 只有 accepted 或 indeterminate 的投递代际能产生 Result；初代际的围栏必须就是信封里的围栏，
 * 后续代际的围栏由 rearm 事件与聚合转换证明。
 */
export function assertDeliveryBindingFollowsEnvelope(
  envelope: Readonly<DeliveryEnvelope>,
  delivery: Readonly<TargetResultDeliveryBinding>,
): void {
  const disposition: string = delivery.disposition;
  if (
    (disposition !== "accepted" && disposition !== "indeterminate") ||
    !Number.isSafeInteger(delivery.generation) ||
    delivery.generation < 1 ||
    (delivery.generation === 1 &&
      (delivery.fence.claimId !== envelope.fence.claimId ||
        delivery.fence.claimDigest !== envelope.fence.claimDigest))
  ) {
    fail("delivery", "$delivery");
  }
}

export function createImplementationTargetResult(
  input: Readonly<CreateImplementationTargetResultInput>,
): Readonly<ImplementationTargetResult> {
  let taskPackage: ReturnType<typeof parseTaskPackage>;
  let envelope: ReturnType<typeof parseDeliveryEnvelope>;
  let report: ReturnType<typeof parseImplementationTargetResultReport>;
  try {
    taskPackage = parseTaskPackage(input.taskPackage);
  } catch (error: unknown) {
    if (error instanceof TaskPackageError) fail("task-package", "$taskPackage", error);
    throw error;
  }
  if (taskPackage.workType !== "implementation") fail("task-package", "$taskPackage");
  try {
    envelope = parseDeliveryEnvelope(input.envelope);
    assertDeliveryEnvelopeMatchesTaskPackage(envelope, taskPackage);
  } catch (error: unknown) {
    if (error instanceof DeliveryEnvelopeError) fail("envelope", "$envelope", error);
    throw error;
  }
  if (envelope.workType !== "implementation") fail("envelope", "$envelope");
  try {
    report = parseImplementationTargetResultReport(input.report);
  } catch (error: unknown) {
    if (error instanceof ImplementationTargetResultReportError) fail("report", "$report", error);
    throw error;
  }
  assertDeliveryBindingFollowsEnvelope(envelope, input.delivery);
  assertReportMatchesTaskPackage(report, taskPackage);
  const basis = {
    kind: "WakeflowTargetResult" as const,
    schemaVersion: 1 as const,
    workType: "implementation" as const,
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
  if (result.workType !== "implementation") fail("relation", "$result");
  return result;
}
