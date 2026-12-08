import { deepEqual, equal, ok, rejects } from "node:assert/strict";
import { test } from "node:test";
import { IMPLEMENTATION_REVIEW_DECISION_TOOL } from "../../../src/capabilities/result-review/tool.js";
import { isWakeflowError } from "../../../src/kernel/error.js";
import {
  cleanupTestDeliveryWorkspaceFixture,
  createTestDeliveryWorkspaceFixture,
} from "../../governance/delivery/test-delivery-workspace.fixture.js";
import {
  fixtureImplementationDecisionRequest,
  importFixtureImplementationResult,
  inspectFixtureReview,
  landFixtureTargetCompletion,
} from "../../governance/review/controller-implementation-review-decision-service.fixture.js";
import {
  failingStep,
  fixtureTestDecisionRequest,
  passingStep,
} from "../../governance/review/controller-test-review-decision-service.fixture.js";
import { planFixtureTestTask } from "../../governance/tasking/test-task-planning.fixture.js";
import { useDisposableDurability } from "../../support/disposable-durability.js";
import { CODEX_TEST_HOST_RUNTIME } from "../../support/host-runtimes.js";
import { at, decisionOptions, plain } from "./service.fixture.js";
import { attemptRound, decideTest, deliverAt, RERUN_JUDGMENT } from "./test-step-states.fixture.js";

useDisposableDurability();

/**
 * H29 进与出（1.4.12 E1），级别 2（能力）：产品缺陷修好之后的复测换了被测的产品，前一代的通过不沿用。复测第一份
 * 报告（needs-review）漏了前一代通过过的那一步：它是未决——接受被拒（`step-unreported`），点名它的重跑准入，
 * 准备好的 prompt 只跑它，导入，接受。也是 L09 C1 在导入这一层的测试：漏报的那一步进了重跑的范围，不按前代的
 * 通过算过。
 */

test("产品缺陷修好之后的复测：第一份报告漏了前一代通过的那一步，接受被拒为 step-unreported；点名它的重跑准入、prompt 只跑它；导入之后接受", async () => {
  const fixture = await createTestDeliveryWorkspaceFixture({ maxAttempts: 2 });
  try {
    const [first, second] = fixture.testStepIds;
    if (first === undefined || second === undefined) throw new Error("Expected two steps.");
    // 第一代：第一步通过，第二步是产品缺陷；升级并授权修复。
    const round0 = await attemptRound(fixture, "13", [
      passingStep(first, fixture.evidence),
      failingStep(second, fixture.evidence, "product-defect"),
    ]);
    const escalated = await decideTest(
      {
        ...fixtureTestDecisionRequest(
          fixture,
          round0.inspection,
          round0.imported.event.streamRevision,
          "states-defect-escalate",
        ),
        decision: "escalate",
        assessment: { conclusion: "defect-observed", evidenceSufficiency: "sufficient" },
        independentChecks: [
          {
            checkId: "states-defect-check",
            method: "Read the failed step's evidence against the criterion.",
            outcome: "failed",
            observation: "The product does not meet the second criterion.",
          },
        ],
        escalation: {
          classification: "product-defect",
          remediation: {
            affectedTargets: [
              {
                targetTaskId: fixture.targetTaskId,
                failedStepIds: [second],
                correctionObjective: "Repair the second criterion.",
              },
            ],
            authorizationRationale: "Only the product failure needs a repair.",
          },
        },
      },
      "13:04:00",
      1,
    );
    equal(escalated.target.phase, "test-product-defect");

    // 修复交付、接受；复测按谱系规划进来。
    const repair = await deliverAt(fixture, fixture.targetTaskId, fixture.route, "14");
    const repaired = await importFixtureImplementationResult(fixture, repair, {
      idempotencyKey: "states-repair-import",
      evidence: fixture.evidence,
      reportedAt: at("14:01:00"),
    });
    await landFixtureTargetCompletion(fixture, fixture.route, at("14:02:00"));
    const repairReview = await inspectFixtureReview(fixture, fixture.targetTaskId, {
      clock: () => at("14:03:00"),
    });
    const accepted = await IMPLEMENTATION_REVIEW_DECISION_TOOL.run(
      CODEX_TEST_HOST_RUNTIME,
      fixtureImplementationDecisionRequest(
        fixture,
        repairReview,
        repaired.event.streamRevision,
        "accept",
        "states-repair-accept",
      ),
      decisionOptions(at("14:04:00"), "00000000-0000-4000-8000-000000000002"),
    );
    const planned = await planFixtureTestTask(
      fixture,
      accepted.event.streamRevision,
      {
        idempotencyKey: "states-retest-plan",
        taskPackage: { lineage: { kind: "retest", retestsTargetTaskId: fixture.testTargetTaskId } },
      },
      { clock: () => at("14:05:00"), durability: "none" },
    );
    const retest = {
      ...fixture,
      testTargetTaskId: planned.targetTask.targetTaskId,
      testTaskPackageId: planned.targetTask.taskPackageId,
    };

    // 复测第一次尝试：被测的产品换了，什么都不沿用，prompt 不限范围；报告漏了第一步。
    const round1 = await attemptRound(
      retest,
      "15",
      [passingStep(second, fixture.evidence)],
      "needs-review",
    );
    ok(!round1.delivered.prepared.permit.prompt.includes("- run only:"));
    const unit1 = round1.inspection.reviewUnit;
    deepEqual(plain(unit1.attemptScope), { ordinal: 1, stepIds: null });
    equal(unit1.testSteps?.[0]?.verdict, null);
    equal(unit1.testSteps?.[0]?.baseline, null);
    deepEqual(plain(unit1.allowedDecisions), ["request-another-attempt", "escalate"]);
    const revision1 = round1.imported.event.streamRevision;
    await rejects(
      decideTest(
        fixtureTestDecisionRequest(retest, round1.inspection, revision1, "states-retest-accept-1"),
        "15:04:00",
        3,
      ),
      (error: unknown) => {
        if (!isWakeflowError(error) || error.reason !== "verdict") return false;
        const details = error.toPublicDetails().details;
        equal(details?.blocker2, `step-unreported:${first}`);
        return true;
      },
    );
    const rerun = await decideTest(
      {
        ...fixtureTestDecisionRequest(retest, round1.inspection, revision1, "states-retest-rerun"),
        ...RERUN_JUDGMENT,
        stepIds: [first],
      },
      "15:04:00",
      4,
    );
    equal(rerun.target.phase, "test-another-attempt-requested");

    // 第二次尝试只跑它；另一步沿用同一个目标第一次尝试的通过；接受。
    const round2 = await attemptRound(retest, "16", [passingStep(first, fixture.evidence)]);
    ok(round2.delivered.prepared.permit.prompt.includes(`- run only: ${first} (`));
    const unit2 = round2.inspection.reviewUnit;
    deepEqual(plain(unit2.attemptScope), { ordinal: 2, stepIds: [first] });
    equal(unit2.testSteps?.[1]?.baseline?.targetTaskId, retest.testTargetTaskId);
    equal(unit2.testSteps?.[1]?.baseline?.attemptOrdinal, 1);
    const final = await decideTest(
      fixtureTestDecisionRequest(
        retest,
        round2.inspection,
        round2.imported.event.streamRevision,
        "states-retest-accept-2",
      ),
      "16:04:00",
      5,
    );
    equal(final.target.phase, "test-accepted");
  } finally {
    await cleanupTestDeliveryWorkspaceFixture(fixture);
  }
});
