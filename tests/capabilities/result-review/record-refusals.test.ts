import { equal, rejects } from "node:assert/strict";
import { test } from "node:test";

import { executeTargetResultImportRequest } from "../../../src/capabilities/result-review/service.js";
import { isWakeflowError } from "../../../src/kernel/error.js";
import {
  cleanupDeliveryWorkspaceFixture,
  createDeliveryWorkspaceFixture,
  deliverFixtureTarget,
} from "../../governance/delivery/delivery-workspace.fixture.js";
import {
  cleanupTestDeliveryWorkspaceFixture,
  createTestDeliveryWorkspaceFixture,
  deliverFixtureTestTarget,
} from "../../governance/delivery/test-delivery-workspace.fixture.js";
import { createImplementationTargetResultReportContentFixture } from "../../governance/result/implementation-target-result-report.fixture.js";
import {
  currentFixtureStreamRevision,
  loadFixtureTaskPackage,
  recordFixtureEvidence,
} from "../../governance/review/controller-implementation-review-decision-service.fixture.js";
import {
  importFixtureTestResult,
  passingStep,
} from "../../governance/review/controller-test-review-decision-service.fixture.js";
import { useDisposableDurability } from "../../support/disposable-durability.js";
import { CODEX_TEST_HOST_RUNTIME } from "../../support/host-runtimes.js";
import { DISPOSABLE_WORKSPACE_DURABILITY } from "../../support/prepared-workspace.js";

useDisposableDurability();

/**
 * 2 级（能力）：结果导入在两种记录拒绝上的公开回答（W，层次计划 §10.2–§10.3）。目标写的测试报告与测试合同
 * 对不上是请求的 `invalid-request/report`，路径是请求里那一步的 `stepId`；Wakeflow 自己合成的报告记录
 * 坏了（这里由注入的时钟读不出时间造成）是 `precondition-failed/record`，路径是指向那份状态的
 * `$request.deliveryId`。每个用例都钉住 `causeReason`：它是读出失败的那一层的原因（时钟读取、报告记录）。
 */

function refusedAs(code: string, reason: string, path: string, causeReason: string) {
  return (error: unknown) => {
    if (!isWakeflowError(error)) return false;
    equal(`${error.code}/${error.reason}/${error.path}`, `${code}/${reason}/${path}`);
    equal(error.toPublicDetails().causeReason, causeReason);
    return true;
  };
}

test("测试报告里有一步不在测试合同里：invalid-request/report，路径是请求里那一步的 stepId", async () => {
  const fixture = await createTestDeliveryWorkspaceFixture();
  try {
    const delivered = await deliverFixtureTestTarget(fixture);
    const [first, ...rest] = fixture.testStepIds;
    if (first === undefined) throw new Error("Expected a test contract step.");
    // 形状合乎请求 Schema（ts-<n>），但这份合同里没有这一步。
    const outside = "ts-99";
    if (fixture.testStepIds.includes(outside)) {
      throw new Error("Expected ts-99 outside the contract.");
    }
    await rejects(
      importFixtureTestResult(fixture, delivered, {
        idempotencyKey: "w-test-report-unknown-step",
        steps: [
          passingStep(outside, fixture.evidence),
          ...rest.map((stepId) => passingStep(stepId, fixture.evidence)),
        ],
      }),
      refusedAs("invalid-request", "report", "$request/report/content/steps/0/stepId", "relation"),
    );
  } finally {
    await cleanupTestDeliveryWorkspaceFixture(fixture);
  }
});

test("Wakeflow 合成的报告记录读不出时间（注入的时钟失败）：precondition-failed/record 于 $request.deliveryId", async () => {
  const fixture = await createDeliveryWorkspaceFixture();
  try {
    const delivered = await deliverFixtureTarget(fixture);
    const evidence = await recordFixtureEvidence(fixture);
    const taskPackage = await loadFixtureTaskPackage(
      fixture,
      delivered.envelope.target.taskPackageId,
    );
    await rejects(
      executeTargetResultImportRequest(
        CODEX_TEST_HOST_RUNTIME,
        {
          root: fixture.workspacePath,
          demandId: fixture.demandId,
          idempotencyKey: "w-report-clock-failure",
          expectedStreamRevision: await currentFixtureStreamRevision(fixture),
          deliveryId: delivered.prepared.delivery.deliveryId,
          claimDigest: delivered.prepared.permit.fence.claimDigest,
          report: {
            workType: "implementation",
            content: createImplementationTargetResultReportContentFixture(taskPackage, evidence),
          },
        },
        {
          clock: () => {
            throw new Error("injected clock failure");
          },
          durability: DISPOSABLE_WORKSPACE_DURABILITY,
        },
      ),
      refusedAs("precondition-failed", "record", "$request.deliveryId", "clock-failure"),
    );
  } finally {
    await cleanupDeliveryWorkspaceFixture(fixture);
  }
});
