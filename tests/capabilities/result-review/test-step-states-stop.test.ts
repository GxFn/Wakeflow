import { deepEqual, equal, ok, rejects } from "node:assert/strict";
import { test } from "node:test";
import type { TestReviewDecisionRequest } from "../../../src/capabilities/result-review/contract.js";
import { isWakeflowError } from "../../../src/kernel/error.js";
import {
  cleanupTestDeliveryWorkspaceFixture,
  type TestDeliveryWorkspaceFixture,
} from "../../governance/delivery/test-delivery-workspace.fixture.js";
import {
  inspectFixtureReview,
  landFixtureTargetCompletion,
} from "../../governance/review/controller-implementation-review-decision-service.fixture.js";
import {
  failingStep,
  fixtureTestDecisionRequest,
  importFixtureTestResult,
  passingStep,
  type TestStepContent,
  type TestStepFailureContent,
} from "../../governance/review/controller-test-review-decision-service.fixture.js";
import { useDisposableDurability } from "../../support/disposable-durability.js";
import { at, plain } from "./service.fixture.js";
import {
  answerReplace,
  attemptRound,
  createThreeStepTestFixture,
  decideTest,
  deliverAt,
  escalateHarness,
  history,
  planReplacement,
  RERUN_JUDGMENT,
  reworded,
} from "./test-step-states.fixture.js";

useDisposableDurability();

/**
 * 停下时不留没有记录的步骤（1.4.12 E1 决定 8，H30），级别 2（能力），三步的合同：同一个原因挡住了接连两步，
 * 运行停下，报告记下试过的两步与没开始的那一步（`blocked`，原因的分类，写明没开始、为什么）。环境的原因：blocked
 * 决定等使用者，恢复之后的重跑范围漏掉一步被拒（`step-uncovered`），整个范围准入。合同的设置写错了（B1）：一次
 * `harness-defect` 升级点名全部三步，使用者选换合同，替换合同的第一份 prompt 没有“只跑”，每一步都未决。
 */

function threeSteps(fixture: Readonly<TestDeliveryWorkspaceFixture>) {
  const [first, second, third] = fixture.testStepIds;
  if (first === undefined || second === undefined || third === undefined) {
    throw new Error("Expected three steps.");
  }
  return [first, second, third] as const;
}

/** 试过的两步被同一个原因挡住，第三步没开始：三步都记 `blocked`，第三步写明没开始与原因。 */
function stoppedRun(
  fixture: Readonly<TestDeliveryWorkspaceFixture>,
  classification: TestStepFailureContent["classification"],
  cause: string,
): readonly TestStepContent[] {
  const [first, second, third] = threeSteps(fixture);
  return [
    failingStep(first, fixture.evidence, classification, "blocked"),
    failingStep(second, fixture.evidence, classification, "blocked"),
    {
      ...failingStep(third, fixture.evidence, classification, "blocked"),
      observed: `not started: the run stopped after ${first} and ${second} were stopped by ${cause}.`,
    },
  ];
}

test("环境挡住接连两步：blocked 报告记下全部三步；blocked 决定等使用者；恢复之后漏掉没开始那一步的范围被拒，整个范围准入", async () => {
  const fixture = await createThreeStepTestFixture(2);
  try {
    const [first, second, third] = threeSteps(fixture);
    const round = await attemptRound(
      fixture,
      "13",
      stoppedRun(fixture, "environment", "the unreachable test service"),
      "blocked",
    );
    equal(round.imported.status, "committed");
    const unit = round.inspection.reviewUnit;
    deepEqual(
      plain(unit.testSteps?.map((step) => [step.stepId, step.verdict])),
      [first, second, third].map((stepId) => [stepId, "blocked"]),
    );
    deepEqual(plain(unit.allowedDecisions), ["blocked", "escalate"]);
    const parked = await decideTest(
      {
        ...fixtureTestDecisionRequest(
          fixture,
          round.inspection,
          round.imported.event.streamRevision,
          "states-park",
        ),
        decision: "blocked",
        assessment: { conclusion: "inconclusive", evidenceSufficiency: "insufficient" },
        independentChecks: [
          {
            checkId: "states-environment-check",
            method: "Read the stop record against the environment's access boundary.",
            outcome: "inconclusive",
            observation: "The test service refuses access; no step reached the product.",
          },
        ],
        blockingReasons: ["The test service is unreachable."],
        waitingOn: { party: "user", question: "Who restores access to the test service?" },
      },
      "13:04:00",
      1,
    );
    equal(parked.target.phase, "test-review-blocked");
    const waiting = await inspectFixtureReview(fixture, fixture.testTargetTaskId, {
      clock: () => at("13:05:00"),
    });
    const resumption = (
      stepIds: NonNullable<TestReviewDecisionRequest["stepIds"]>,
      key: string,
    ): TestReviewDecisionRequest => ({
      ...fixtureTestDecisionRequest(fixture, waiting, parked.event.streamRevision, key),
      ...RERUN_JUDGMENT,
      stepIds,
      resumption: {
        previousDecisionId: parked.decision.targetReviewDecisionId,
        basis: { kind: "condition-cleared", userAnswer: "Access is back now." },
        summary: "The user restored access to the test service.",
      },
    });
    await rejects(
      decideTest(resumption([first, second], "states-resume-partial"), "13:06:00", 2),
      (error: unknown) => {
        if (!isWakeflowError(error) || error.reason !== "step-uncovered") return false;
        equal(error.toPublicDetails().details?.blocker, `step-uncovered:${third}`);
        return true;
      },
    );
    const resumed = await decideTest(
      resumption([first, second, third], "states-resume"),
      "13:06:00",
      3,
    );
    equal(resumed.target.phase, "test-another-attempt-requested");
  } finally {
    await cleanupTestDeliveryWorkspaceFixture(fixture);
  }
});

test("B1：合同的设置写错了，运行停下、每一步都有记录；一次 harness-defect 升级点名全部；换合同之后第一份 prompt 没有只跑，每一步都未决", async () => {
  const fixture = await createThreeStepTestFixture(2);
  try {
    const [first, second, third] = threeSteps(fixture);
    const round = await attemptRound(
      fixture,
      "13",
      stoppedRun(fixture, "harness-defect", "the contract's own setup step"),
      "blocked",
    );
    const escalated = await escalateHarness(
      fixture,
      round.inspection,
      [first, second, third],
      "13:04:00",
      1,
    );
    equal(escalated.target.phase, "test-harness-defect");
    const recorded = await history(fixture);
    equal(recorded.escalations.length, 1);
    await answerReplace(fixture);
    // 替换合同改正第一步依赖的设置；另外两步逐字不变，它们在被换掉的那一代不是有效通过。
    const replacement = await planReplacement(
      fixture,
      reworded(
        fixture.testTaskRequest.taskPackage.testContract,
        0,
        "given",
        "已确认的真实环境、冻结实现基线与按合同准备好的测试账户",
      ),
      "states-b1-replacement",
    );
    const delivered = await deliverAt(
      replacement,
      replacement.testTargetTaskId,
      replacement.testRoute,
      "14",
    );
    ok(!delivered.prepared.permit.prompt.includes("- run only:"));
    // 工作集是整份合同：少报一步的 completed 被拒。
    await rejects(
      importFixtureTestResult(replacement, delivered, {
        idempotencyKey: "states-b1-import-partial",
        reportedAt: at("14:01:00"),
        steps: [passingStep(first, fixture.evidence), passingStep(second, fixture.evidence)],
      }),
      (error: unknown) =>
        isWakeflowError(error) &&
        `${error.code}/${error.reason}/${error.path}` ===
          "invalid-request/report/$request/report/content/steps" &&
        error.toPublicDetails().causeReason === "relation",
    );
    await importFixtureTestResult(replacement, delivered, {
      idempotencyKey: "states-b1-import",
      reportedAt: at("14:01:00"),
      steps: [passingStep(first, fixture.evidence)],
      outcome: "needs-review",
    });
    await landFixtureTargetCompletion(replacement, replacement.testRoute, at("14:02:00"));
    const inspection = await inspectFixtureReview(replacement, replacement.testTargetTaskId, {
      clock: () => at("14:03:00"),
    });
    deepEqual(
      plain(
        inspection.reviewUnit.testSteps?.map((step) => [step.stepId, step.verdict, step.baseline]),
      ),
      [
        [first, "pass", null],
        [second, null, null],
        [third, null, null],
      ],
    );
  } finally {
    await cleanupTestDeliveryWorkspaceFixture(fixture);
  }
});
