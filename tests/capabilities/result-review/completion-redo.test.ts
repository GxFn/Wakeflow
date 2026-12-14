import { deepEqual, equal, ok, rejects } from "node:assert/strict";
import { test } from "node:test";
import type { TestReviewDecisionRequest } from "../../../src/capabilities/result-review/contract.js";
import { parseUtcInstant } from "../../../src/foundation/time/utc-instant.js";
import { replaceFixtureWindowRoute } from "../../governance/delivery/delivery-workspace.fixture.js";
import {
  cleanupTestDeliveryWorkspaceFixture,
  createTestDeliveryWorkspaceFixture,
  type TestDeliveryWorkspaceFixture,
} from "../../governance/delivery/test-delivery-workspace.fixture.js";
import {
  currentFixtureStreamRevision,
  inspectFixtureReview,
  landFixtureTargetCompletion,
} from "../../governance/review/controller-implementation-review-decision-service.fixture.js";
import {
  failingStep,
  fixtureTestDecisionRequest,
  importFixtureTestResult,
  passingStep,
} from "../../governance/review/controller-test-review-decision-service.fixture.js";
import { useDisposableDurability } from "../../support/disposable-durability.js";
import { writeUnproducibleHookRecord } from "../../support/observed-hook-record.js";
import { allows, at, plain, rejectedWith } from "./service.fixture.js";
import { attemptRound, decideTest, deliverAt, RERUN_JUDGMENT } from "./test-step-states.fixture.js";

useDisposableDurability();

/**
 * 级别 2（能力）：完成记录到不了时的出路（1.4.12 批 E1c，登记 H41）。测试目标的每一步都通过了，报告的会话却没有
 * 留下一轮结束的记录、随后窗口换成了另一个会话：完成证据是 `session-replaced`，接受被拒；窗口现在的会话把这次
 * 尝试再做一遍——重跑点名这次尝试的工作集（检查结果的 `attemptScope`），记录的依据是缺的那条完成记录（证据不足、
 * 一条未决的检查）；准备出的提示“只跑”这些步骤、落在新会话里，再导入，新会话的一轮结束确认完成，接受可达。到
 * 尝试上限时只剩上报。`pending` 里要等读的会话在报告之后静够了才准入（读用夹具的时钟，不真等）；再做一遍时
 * 报告漏掉的点名步骤是未决，接受被拒（评审 S1）。投递切片没有改动：重跑的准备照旧。记录都经真实的观察器写下，
 * 只有接回同一段对话的那条开始记录是手写的（夹具跑在 Codex 上，Codex 不报来源）：它不把那只钟拨回去（1.4.13 N，H60）。
 */

/** 记录的依据是缺的那条完成记录：证据不足，一条未决的检查点名它。 */
const REDO_JUDGMENT = {
  ...RERUN_JUDGMENT,
  independentChecks: [
    {
      checkId: "controller-completion-record",
      method: "Read the unit's targetCompletion after the window went idle.",
      outcome: "inconclusive",
      observation:
        "The session that reported never recorded the end of its turn; the window now runs another session.",
    },
  ],
} as const satisfies Pick<
  TestReviewDecisionRequest,
  "decision" | "assessment" | "independentChecks"
>;

async function replaceTestWindow(
  fixture: Readonly<TestDeliveryWorkspaceFixture>,
  hour: string,
  minute = "10",
) {
  const replacement = await replaceFixtureWindowRoute(fixture, fixture.testRoute.windowId, {
    value: "codex-host-thread:completion-redo-replacement",
    uuid: "c3c3c3c3-c3c3-43c3-83c3-c3c3c3c3c3c3",
    observedAt: at(`${hour}:${minute}:00`),
    registeredAt: at(`${hour}:${minute}:10`),
  });
  return Object.freeze({
    ...fixture.testRoute,
    rawHandle: replacement.rawHandle,
    bindingId: replacement.bindingId,
  });
}

test("每一步都通过、报告的会话没留下一轮结束而窗口被换：重跑这次尝试的工作集，提示只跑它、落在新会话里，新会话的一轮结束确认完成，接受可达", {
  timeout: 90_000,
}, async () => {
  const fixture = await createTestDeliveryWorkspaceFixture({ maxAttempts: 3 });
  try {
    const [first, second] = fixture.testStepIds;
    if (first === undefined || second === undefined) throw new Error("Expected two steps.");
    // 第一次尝试：第二步 flaky 失败，重跑它。
    const round1 = await attemptRound(fixture, "13", [
      passingStep(first, fixture.evidence),
      failingStep(second, fixture.evidence, "flaky"),
    ]);
    const rerun1 = await decideTest(
      {
        ...fixtureTestDecisionRequest(
          fixture,
          round1.inspection,
          round1.imported.event.streamRevision,
          "redo-rerun-1",
        ),
        ...RERUN_JUDGMENT,
        stepIds: [second],
      },
      "13:05:00",
      1,
    );
    equal(rerun1.status, "committed");

    // 第二次尝试只跑第二步并通过；导入之后报告的会话没有留下一轮结束。
    const delivered2 = await deliverAt(fixture, fixture.testTargetTaskId, fixture.testRoute, "14");
    ok(delivered2.prepared.permit.prompt.includes(`- run only: ${second} (`));
    const imported2 = await importFixtureTestResult(fixture, delivered2, {
      idempotencyKey: "redo-import-2",
      reportedAt: at("14:01:00"),
      steps: [passingStep(second, fixture.evidence)],
    });
    equal(imported2.status, "committed");
    // 记录没来（pending）、读的会话还没静够：窗口也许还在这一轮里，允许集与拒绝同这一批之前。
    const early = await inspectFixtureReview(fixture, fixture.testTargetTaskId, {
      clock: () => at("14:05:00"),
    });
    equal(early.reviewUnit.targetCompletion.status, "pending");
    deepEqual(plain(early.reviewUnit.allowedDecisions), ["escalate"]);
    await rejects(
      decideTest(
        {
          ...fixtureTestDecisionRequest(
            fixture,
            early,
            imported2.event.streamRevision,
            "redo-too-early",
          ),
          ...REDO_JUDGMENT,
          stepIds: [second],
        },
        "14:05:30",
        7,
      ),
      rejectedWith("target-completion-pending"),
    );
    // 静够了（报告之后那段静，窗口判断 stalled 的那一个）：同一条出路准入。
    const quiet = await inspectFixtureReview(fixture, fixture.testTargetTaskId, {
      clock: () => at("14:11:00"),
    });
    equal(quiet.reviewUnit.targetCompletion.status, "pending");
    deepEqual(plain(quiet.reviewUnit.allowedDecisions), ["request-another-attempt", "escalate"]);

    const replaced = await replaceTestWindow(fixture, "14", "15");
    const inspection = await inspectFixtureReview(fixture, fixture.testTargetTaskId, {
      clock: () => at("14:20:00"),
    });
    equal(inspection.reviewUnit.targetCompletion.status, "session-replaced");
    deepEqual(plain(inspection.reviewUnit.allowedDecisions), [
      "request-another-attempt",
      "escalate",
    ]);
    // Controller 要点名的步骤就在结果里：这次尝试的工作集。
    deepEqual(plain(inspection.reviewUnit.attemptScope), { ordinal: 2, stepIds: [second] });
    const revision = await currentFixtureStreamRevision(fixture);
    const request = (key: string) => fixtureTestDecisionRequest(fixture, inspection, revision, key);
    await rejects(
      decideTest(request("redo-accept"), "14:21:00", 2),
      rejectedWith("target-completion-pending"),
    );
    // 检查全部通过：点名拒绝，告诉 Controller 改什么。
    await rejects(
      decideTest(
        {
          ...request("redo-passed-checks"),
          decision: "request-another-attempt",
          assessment: { conclusion: "inconclusive", evidenceSufficiency: "insufficient" },
          stepIds: [second],
        },
        "14:21:00",
        3,
      ),
      rejectedWith("rerun-checks"),
    );
    await rejects(
      decideTest(
        { ...request("redo-extra-step"), ...REDO_JUDGMENT, stepIds: [first, second] },
        "14:21:00",
        4,
      ),
      rejectedWith("step-scope"),
    );
    const redo = await decideTest(
      { ...request("redo-rerun-2"), ...REDO_JUDGMENT, stepIds: [second] },
      "14:22:00",
      5,
    );
    equal(redo.status, "committed");
    equal(redo.decision.targetCompletion, "session-replaced");
    equal(redo.target.phase, "test-another-attempt-requested");
    equal(redo.target.attemptCount, 2);

    // 同一个任务交给窗口现在的会话：提示只跑同一个工作集，落在新会话里；它报告、停下。
    const delivered3 = await deliverAt(fixture, fixture.testTargetTaskId, replaced, "15");
    equal(delivered3.recorded.outcome.disposition, "accepted");
    const prompt = delivered3.prepared.permit.prompt;
    ok(prompt.includes("- attempt: 3 of 3"));
    ok(prompt.includes(`- run only: ${second} (`));
    const imported3 = await importFixtureTestResult(fixture, delivered3, {
      idempotencyKey: "redo-import-3",
      reportedAt: at("15:01:00"),
      steps: [passingStep(second, fixture.evidence)],
    });
    equal(imported3.status, "committed");
    await landFixtureTargetCompletion(fixture, replaced, at("15:02:00"));
    const again = await inspectFixtureReview(fixture, fixture.testTargetTaskId, {
      clock: () => at("15:03:00"),
    });
    equal(again.reviewUnit.targetCompletion.status, "confirmed");
    equal(allows(again.reviewUnit, "accept"), true);
    const accepted = await decideTest(
      fixtureTestDecisionRequest(fixture, again, imported3.event.streamRevision, "redo-accept-3"),
      "15:05:00",
      6,
    );
    equal(accepted.status, "committed");
    equal(accepted.target.phase, "test-accepted");
    equal(accepted.target.attemptCount, 3);
  } finally {
    await cleanupTestDeliveryWorkspaceFixture(fixture);
  }
});

test("每一步都通过、导入之后 0.2 秒 Controller 把同一段对话接回来（开始记录，来源 resume）而完成记录一直没来：再做一遍在报告之后十分钟准入，钟不从接回算起（1.4.13 N，登记 H60，走查第 4 行）", {
  timeout: 60_000,
}, async () => {
  const fixture = await createTestDeliveryWorkspaceFixture({ maxAttempts: 2 });
  try {
    const [first, second] = fixture.testStepIds;
    if (first === undefined || second === undefined) throw new Error("Expected two steps.");
    const delivered = await deliverAt(fixture, fixture.testTargetTaskId, fixture.testRoute, "13");
    const imported = await importFixtureTestResult(fixture, delivered, {
      idempotencyKey: "resume-import-1",
      reportedAt: at("13:01:00"),
    });
    equal(imported.status, "committed");
    await writeUnproducibleHookRecord(
      fixture.workspaceRoot,
      {
        hostId: "codex",
        event: "session-start",
        sessionId: fixture.testRoute.rawHandle,
        cwd: fixture.testRoute.windowPath,
        recordedAt: parseUtcInstant("2026-08-29T13:01:00.200Z"),
        startSource: "resume",
      },
      "the review fixture runs on Codex, which reports no start source; Claude Code writes this record when the Controller resumes the same conversation (register H60, the walk's line 4)",
    );
    // 报告之后还不到十分钟：照旧等。
    const early = await inspectFixtureReview(fixture, fixture.testTargetTaskId, {
      clock: () => at("13:10:30"),
    });
    equal(early.reviewUnit.targetCompletion.status, "pending");
    deepEqual(plain(early.reviewUnit.allowedDecisions), ["escalate"]);
    // 报告之后恰好十分钟：接回是报告之后唯一的一条记录，它不把钟拨回去；这一刻请求再做一遍被收下。
    const quiet = await inspectFixtureReview(fixture, fixture.testTargetTaskId, {
      clock: () => at("13:11:00"),
    });
    equal(quiet.reviewUnit.targetCompletion.status, "pending");
    deepEqual(plain(quiet.reviewUnit.allowedDecisions), ["request-another-attempt", "escalate"]);
    const redo = await decideTest(
      {
        ...fixtureTestDecisionRequest(fixture, quiet, imported.event.streamRevision, "resume-redo"),
        ...REDO_JUDGMENT,
        stepIds: [first, second],
      },
      "13:11:00",
      1,
    );
    equal(redo.status, "committed");
    equal(redo.decision.targetCompletion, "pending");
    equal(redo.target.phase, "test-another-attempt-requested");
  } finally {
    await cleanupTestDeliveryWorkspaceFixture(fixture);
  }
});

test("再做一遍点名两步、报告只记了一步：漏掉的那步不取更早那份完成没来的通过，未决，接受被拒，允许重跑与上报（1.4.12 E1c，评审 S1）", {
  timeout: 90_000,
}, async () => {
  const fixture = await createTestDeliveryWorkspaceFixture({ maxAttempts: 3 });
  try {
    const [first, second] = fixture.testStepIds;
    if (first === undefined || second === undefined) throw new Error("Expected two steps.");
    // 第一次尝试每一步都通过，报告的会话没留下一轮结束，窗口随后被换：再做一遍点名整份合同。
    const delivered1 = await deliverAt(fixture, fixture.testTargetTaskId, fixture.testRoute, "13");
    const imported1 = await importFixtureTestResult(fixture, delivered1, {
      idempotencyKey: "omitted-import-1",
      reportedAt: at("13:01:00"),
    });
    equal(imported1.status, "committed");
    const replaced = await replaceTestWindow(fixture, "13");
    const inspection = await inspectFixtureReview(fixture, fixture.testTargetTaskId, {
      clock: () => at("13:20:00"),
    });
    equal(inspection.reviewUnit.targetCompletion.status, "session-replaced");
    const redo = await decideTest(
      {
        ...fixtureTestDecisionRequest(
          fixture,
          inspection,
          await currentFixtureStreamRevision(fixture),
          "omitted-redo",
        ),
        ...REDO_JUDGMENT,
        stepIds: [first, second],
      },
      "13:21:00",
      1,
    );
    equal(redo.status, "committed");

    // 新会话的报告是 needs-review、只记了第二步，然后停下：完成证据确认了。
    const delivered2 = await deliverAt(fixture, fixture.testTargetTaskId, replaced, "14");
    const imported2 = await importFixtureTestResult(fixture, delivered2, {
      idempotencyKey: "omitted-import-2",
      reportedAt: at("14:01:00"),
      outcome: "needs-review",
      steps: [passingStep(second, fixture.evidence)],
    });
    equal(imported2.status, "committed");
    await landFixtureTargetCompletion(fixture, replaced, at("14:02:00"));
    const after = await inspectFixtureReview(fixture, fixture.testTargetTaskId, {
      clock: () => at("14:03:00"),
    });
    equal(after.reviewUnit.targetCompletion.status, "confirmed");
    const [firstView] = after.reviewUnit.testSteps ?? [];
    equal(firstView?.stepId, first);
    equal(firstView?.verdict, null);
    equal(firstView?.baseline, null);
    deepEqual(plain(after.reviewUnit.allowedDecisions), ["request-another-attempt", "escalate"]);
    await rejects(
      decideTest(
        fixtureTestDecisionRequest(
          fixture,
          after,
          imported2.event.streamRevision,
          "omitted-accept",
        ),
        "14:05:00",
        2,
      ),
      rejectedWith("verdict"),
    );
  } finally {
    await cleanupTestDeliveryWorkspaceFixture(fixture);
  }
});

test("到尝试上限时每一步都通过、窗口被换而完成记录没来：允许的决定只剩上报，重跑被拒 attempt-capacity", {
  timeout: 60_000,
}, async () => {
  const fixture = await createTestDeliveryWorkspaceFixture({ maxAttempts: 1 });
  try {
    const [first, second] = fixture.testStepIds;
    if (first === undefined || second === undefined) throw new Error("Expected two steps.");
    const delivered = await deliverAt(fixture, fixture.testTargetTaskId, fixture.testRoute, "13");
    const imported = await importFixtureTestResult(fixture, delivered, {
      idempotencyKey: "capacity-import-1",
      reportedAt: at("13:01:00"),
    });
    equal(imported.status, "committed");
    await replaceTestWindow(fixture, "13");
    const inspection = await inspectFixtureReview(fixture, fixture.testTargetTaskId, {
      clock: () => at("13:20:00"),
    });
    equal(inspection.reviewUnit.targetCompletion.status, "session-replaced");
    deepEqual(plain(inspection.reviewUnit.allowedDecisions), ["escalate"]);
    deepEqual(plain(inspection.reviewUnit.attemptScope), { ordinal: 1, stepIds: null });
    await rejects(
      decideTest(
        {
          ...fixtureTestDecisionRequest(
            fixture,
            inspection,
            imported.event.streamRevision,
            "capacity-rerun",
          ),
          ...REDO_JUDGMENT,
          stepIds: [first, second],
        },
        "13:21:00",
        1,
      ),
      rejectedWith("attempt-capacity"),
    );
  } finally {
    await cleanupTestDeliveryWorkspaceFixture(fixture);
  }
});
