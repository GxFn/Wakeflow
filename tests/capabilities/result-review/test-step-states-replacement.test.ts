import { deepEqual, equal, ok, rejects } from "node:assert/strict";
import { test } from "node:test";
import { demandJudgmentRecordsOf } from "../../../src/governance/observation/demand-judgment-records.js";
import { isWakeflowError } from "../../../src/kernel/error.js";
import {
  cleanupTestDeliveryWorkspaceFixture,
  createTestDeliveryWorkspaceFixture,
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
} from "../../governance/review/controller-test-review-decision-service.fixture.js";
import { useDisposableDurability } from "../../support/disposable-durability.js";
import { at, plain } from "./service.fixture.js";
import {
  answerReplace,
  attemptRound,
  decideTest,
  escalateHarness,
  history,
  planReplacement,
  reworded,
} from "./test-step-states.fixture.js";

useDisposableDurability();

/**
 * 换合同之后的沿用（1.4.12 E1），级别 2（能力）：替换合同不改环境与设置策略时，没点名、通过过的那一步保留它的
 * 通过——连着换两次合同，那一步在第三代仍是有效通过，来源是第一代那份结果，接受时它一次也没再跑，判断里它沿用
 * 第一代。新一代又跑了沿用的那一步、记成失败时，它自己的记录为准（接受被拒）；取代那份报告的报告要记下它记下的
 * 每一步（E1b）：漏掉那一步被拒为 `relation`，照记失败的仍被拒接受，重跑后通过的可以接受。
 */

function steps(fixture: Readonly<TestDeliveryWorkspaceFixture>): readonly [string, string] {
  const [first, second] = fixture.testStepIds;
  if (first === undefined || second === undefined) throw new Error("Expected two steps.");
  return [first, second];
}

/** 第一代：第一步通过、第二步写错了；点名第二步换合同，使用者选了换。 */
async function firstGenerationReplaced(fixture: Readonly<TestDeliveryWorkspaceFixture>) {
  const [first, second] = steps(fixture);
  const round = await attemptRound(fixture, "13", [
    passingStep(first, fixture.evidence),
    failingStep(second, fixture.evidence, "harness-defect"),
  ]);
  await escalateHarness(fixture, round.inspection, [second], "13:04:00", 1);
  await answerReplace(fixture);
}

/** 接受被拒，第一个阻塞项是 `verdict:fail`。 */
function refusedForFailure(error: unknown): boolean {
  return (
    isWakeflowError(error) &&
    error.reason === "verdict" &&
    error.toPublicDetails().details?.blocker === "verdict:fail"
  );
}

/**
 * 评审 M1 的第 1-3 步：换合同之后的第一份 prompt 只跑第二步，Test 还是又跑了沿用的第一步，记成 flaky 失败；
 * 这份 needs-review 导入准入（范围是整份合同）。
 */
async function carriedStepRecordedFailing(fixture: Readonly<TestDeliveryWorkspaceFixture>) {
  const [first, second] = steps(fixture);
  await firstGenerationReplaced(fixture);
  const replacement = await planReplacement(
    fixture,
    reworded(fixture.testTaskRequest.taskPackage.testContract, 1, "then", "入口按标准返回 201"),
    "states-supersede",
  );
  const round = await attemptRound(
    replacement,
    "14",
    [failingStep(first, fixture.evidence, "flaky"), passingStep(second, fixture.evidence)],
    "needs-review",
  );
  ok(round.delivered.prepared.permit.prompt.includes(`- run only: ${second} (`));
  equal(round.imported.status, "committed");
  return { replacement, round };
}

/** 以 `supersedes` 取代那份报告（14:05），再记一次测试会话的 Stop（14:06），检查（14:07）。 */
async function supersedeAndInspect(
  replacement: Readonly<TestDeliveryWorkspaceFixture>,
  round: Awaited<ReturnType<typeof carriedStepRecordedFailing>>["round"],
  key: string,
  reported: readonly TestStepContent[],
  outcome: "completed" | "needs-review",
) {
  const imported = await importFixtureTestResult(replacement, round.delivered, {
    idempotencyKey: key,
    reportedAt: at("14:05:00"),
    steps: reported,
    outcome,
    supersedes: round.imported.result.targetResultId,
  });
  equal(imported.status, "committed");
  await landFixtureTargetCompletion(replacement, replacement.testRoute, at("14:06:00"));
  const inspection = await inspectFixtureReview(replacement, replacement.testTargetTaskId, {
    clock: () => at("14:07:00"),
  });
  return { imported, inspection };
}

test("连着换两次合同：没点名的那一步在第三代仍是有效通过，来源是第一代那份结果；接受时它一次也没再跑", async () => {
  const fixture = await createTestDeliveryWorkspaceFixture({ maxAttempts: 2 });
  try {
    const [first, second] = steps(fixture);
    await firstGenerationReplaced(fixture);
    const contract = fixture.testTaskRequest.taskPackage.testContract;
    const generation2 = await planReplacement(
      fixture,
      reworded(contract, 1, "then", "入口按标准返回 201"),
      "states-chain-2",
    );
    // 第二代：只跑第二步，改过的写法还是错的；再点名它换一次。
    const round2 = await attemptRound(generation2, "14", [
      failingStep(second, fixture.evidence, "harness-defect"),
    ]);
    ok(round2.delivered.prepared.permit.prompt.includes(`- run only: ${second} (`));
    await escalateHarness(generation2, round2.inspection, [second], "14:04:00", 2);
    await answerReplace(generation2);
    const generation3 = await planReplacement(
      generation2,
      reworded(generation2.testTaskRequest.taskPackage.testContract, 1, "then", "入口返回 201"),
      "states-chain-3",
    );
    // 第三代：还是只跑第二步，这次过了；第一步的来源是第一代那份结果。
    const round3 = await attemptRound(generation3, "15", [passingStep(second, fixture.evidence)]);
    ok(round3.delivered.prepared.permit.prompt.includes(`- run only: ${second} (`));
    deepEqual(plain(round3.inspection.reviewUnit.attemptScope), { ordinal: 1, stepIds: [second] });
    const view = round3.inspection.reviewUnit.testSteps?.[0];
    equal(view?.stepId, first);
    equal(view?.verdict, null);
    equal(view?.baseline?.targetTaskId, fixture.testTargetTaskId);
    equal(view?.baseline?.attemptOrdinal, 1);
    const accepted = await decideTest(
      fixtureTestDecisionRequest(
        generation3,
        round3.inspection,
        round3.imported.event.streamRevision,
        "states-chain-accept",
      ),
      "15:04:00",
      3,
    );
    equal(accepted.target.phase, "test-accepted");
    // 第一代之后的每份结果都只有第二步的记录；判断里第一步沿用第一代的第 1 次尝试。
    const audited = await history(fixture);
    deepEqual(
      audited.targetResults
        .map((entry) => entry.result)
        .filter((result) => result.workType === "test")
        .map((result) =>
          result.workType === "test" ? result.report.steps.map((step) => step.stepId) : [],
        ),
      [[first, second], [second], [second]],
    );
    const judged = demandJudgmentRecordsOf(audited).targets.find(
      (target) => target.targetTaskId === generation3.testTargetTaskId,
    );
    deepEqual(
      plain(judged?.units.map((entry) => [entry.unitId, entry.stepVerdict, entry.carried])),
      [
        [first, null, { attemptOrdinal: 1, targetTaskId: fixture.testTargetTaskId }],
        [second, "pass", null],
      ],
    );
  } finally {
    await cleanupTestDeliveryWorkspaceFixture(fixture);
  }
});

test("沿用的那一步自己记了失败，它的记录为准；取代那份报告时漏掉它被拒为 relation，照记失败的取代准入、接受仍被拒", async () => {
  const fixture = await createTestDeliveryWorkspaceFixture({ maxAttempts: 2 });
  try {
    const [first, second] = steps(fixture);
    const { replacement, round } = await carriedStepRecordedFailing(fixture);
    // 记录为准：工作集只有第二步，第一步却记了失败，它没有基线，接受被拒。
    const unit = round.inspection.reviewUnit;
    deepEqual(plain(unit.attemptScope), { ordinal: 1, stepIds: [second] });
    equal(unit.testSteps?.[0]?.verdict, "fail");
    equal(unit.testSteps?.[0]?.baseline, null);
    await rejects(
      decideTest(
        fixtureTestDecisionRequest(
          replacement,
          round.inspection,
          round.imported.event.streamRevision,
          "states-supersede-accept-1",
        ),
        "14:04:00",
        2,
      ),
      refusedForFailure,
    );
    // 只报第二步的报告取代它：第一步那次观察到的失败会被沉默抹掉，被拒。规则不看标签——completed 本来就要覆盖工作集，
    // needs-review 没有覆盖的要求，只有这条规则拦它（复看 F1）。
    for (const outcome of ["completed", "needs-review"] as const) {
      await rejects(
        importFixtureTestResult(replacement, round.delivered, {
          idempotencyKey: `states-supersede-partial-${outcome}`,
          outcome,
          reportedAt: at("14:05:00"),
          steps: [passingStep(second, fixture.evidence)],
          supersedes: round.imported.result.targetResultId,
        }),
        (error: unknown) =>
          isWakeflowError(error) &&
          `${error.code}/${error.reason}/${error.path}` ===
            "invalid-request/report/$request/report/content/steps" &&
          error.toPublicDetails().causeReason === "relation",
        outcome,
      );
    }
    // 两步都记、第一步仍失败的取代准入：第一步还是失败，接受仍被拒。
    const corrected = await supersedeAndInspect(
      replacement,
      round,
      "states-supersede-failing",
      [failingStep(first, fixture.evidence, "flaky"), passingStep(second, fixture.evidence)],
      "needs-review",
    );
    equal(corrected.imported.result.supersedes, round.imported.result.targetResultId);
    equal(corrected.inspection.reviewUnit.testSteps?.[0]?.verdict, "fail");
    equal(corrected.inspection.reviewUnit.testSteps?.[0]?.baseline, null);
    await rejects(
      decideTest(
        fixtureTestDecisionRequest(
          replacement,
          corrected.inspection,
          corrected.imported.event.streamRevision,
          "states-supersede-accept-2",
        ),
        "14:08:00",
        3,
      ),
      refusedForFailure,
    );
  } finally {
    await cleanupTestDeliveryWorkspaceFixture(fixture);
  }
});

test("沿用的那一步自己记了失败，取代的报告把它重跑通过、带上证据：取代准入，接受准入", async () => {
  const fixture = await createTestDeliveryWorkspaceFixture({ maxAttempts: 2 });
  try {
    const [first, second] = steps(fixture);
    const { replacement, round } = await carriedStepRecordedFailing(fixture);
    const corrected = await supersedeAndInspect(
      replacement,
      round,
      "states-supersede-passing",
      [passingStep(first, fixture.evidence), passingStep(second, fixture.evidence)],
      "completed",
    );
    equal(corrected.inspection.reviewUnit.testSteps?.[0]?.verdict, "pass");
    deepEqual(plain(corrected.inspection.reviewUnit.allowedDecisions), ["accept", "escalate"]);
    const accepted = await decideTest(
      fixtureTestDecisionRequest(
        replacement,
        corrected.inspection,
        corrected.imported.event.streamRevision,
        "states-supersede-accept",
      ),
      "14:08:00",
      2,
    );
    equal(accepted.target.phase, "test-accepted");
  } finally {
    await cleanupTestDeliveryWorkspaceFixture(fixture);
  }
});
