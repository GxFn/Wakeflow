import { equal, rejects } from "node:assert/strict";
import { test } from "node:test";

import { IMPORT_TARGET_RESULT_TOOL } from "../../../src/capabilities/result-review/tool.js";
import { createWakeflowDurableId } from "../../../src/contracts/identity/wakeflow-durable-id.js";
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
import { implementationReviewJudgmentWire } from "../../governance/review/controller-implementation-review-decision.fixture.js";
import {
  cleanupControllerImplementationReviewDecisionServiceFixture,
  createControllerImplementationReviewDecisionServiceFixture,
  currentFixtureStreamRevision,
  decideFixtureImplementation,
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
 * 评审决定里 Controller 自己写的 `waitingOn`（1.4.8）也照这条线分：写在 blocked 之外、或问题与等待方不配，
 * 是请求的 `invalid-request/review-decision`，路径是请求里的那个成员。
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
      IMPORT_TARGET_RESULT_TOOL.run(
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

test("评审决定的 waitingOn 写在 blocked 之外、或等使用者却没带问题：invalid-request/review-decision，路径是请求里的那个成员（1.4.8）", async () => {
  const fixture = await createControllerImplementationReviewDecisionServiceFixture();
  try {
    // 夹具的请求是一份 accept：waitingOn 只属于 blocked。
    await rejects(
      decideFixtureImplementation(fixture, {
        idempotencyKey: "w-waiting-on-accept",
        waitingOn: { party: "condition" },
      }),
      refusedAs("invalid-request", "review-decision", "$request/waitingOn", "schema"),
    );
    // 请求 Schema 里问题是可选的；"等使用者必带问题"由记录把关，位置指到 question。
    await rejects(
      decideFixtureImplementation(fixture, {
        ...implementationReviewJudgmentWire("blocked"),
        idempotencyKey: "w-waiting-on-user-without-question",
        waitingOn: { party: "user" },
      }),
      refusedAs("invalid-request", "review-decision", "$request/waitingOn/question", "text"),
    );
    await rejects(
      decideFixtureImplementation(fixture, {
        ...implementationReviewJudgmentWire("blocked"),
        idempotencyKey: "w-waiting-on-condition-with-question",
        waitingOn: { party: "condition", question: "What are we waiting for?" },
      }),
      refusedAs("invalid-request", "review-decision", "$request/waitingOn/question", "text"),
    );
  } finally {
    await cleanupControllerImplementationReviewDecisionServiceFixture(fixture);
  }
});

test("completed 结果的 accept 带着本 Demand 没有的证据 id、或任务包没有的锚点：被拒并点名那个 id，什么都没记（L08 D2）", async () => {
  const fixture = await createControllerImplementationReviewDecisionServiceFixture();
  try {
    const [anchor] = fixture.inspection.reviewUnit.taskPackage.acceptanceAnchors;
    if (anchor === undefined) throw new Error("Expected an acceptance anchor.");
    const bogus = createWakeflowDurableId("evidence");
    const revision = await currentFixtureStreamRevision(fixture);
    await rejects(
      decideFixtureImplementation(fixture, {
        idempotencyKey: "d2-completed-bogus-evidence",
        anchorEvidence: [{ anchorId: anchor.anchorId, evidenceIds: [bogus] }],
      }),
      (error: unknown) => {
        if (!isWakeflowError(error)) return false;
        const blocker = String(error.toPublicDetails().details?.blocker);
        equal(
          `${error.code}/${error.reason}/${blocker}`,
          `precondition-failed/anchor-evidence/anchor-evidence:unknown-evidence:${bogus}`,
        );
        return true;
      },
    );
    // 证据是本 Demand 的，锚点却不是任务包的：同样被拒并点名那个锚点（1.4.12 E1a 的改正轮）。
    await rejects(
      decideFixtureImplementation(fixture, {
        idempotencyKey: "d2-completed-unknown-anchor",
        anchorEvidence: [
          { anchorId: "no-such-anchor", evidenceIds: [fixture.evidence.evidenceId] },
        ],
      }),
      (error: unknown) =>
        isWakeflowError(error) &&
        `${error.code}/${error.reason}/${String(error.toPublicDetails().details?.blocker)}` ===
          "precondition-failed/anchor-evidence/anchor-evidence:unknown-anchor:no-such-anchor",
    );
    equal(await currentFixtureStreamRevision(fixture), revision);
  } finally {
    await cleanupControllerImplementationReviewDecisionServiceFixture(fixture);
  }
});
