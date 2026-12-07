import { deepEqual, equal, rejects } from "node:assert/strict";
import { test } from "node:test";

import type { TestReviewDecisionRequest } from "../../../src/capabilities/result-review/contract.js";
import { TEST_REVIEW_DECISION_TOOL } from "../../../src/capabilities/result-review/tool.js";
import type { WakeflowTargetResultReviewInspectionResultV1 as TargetResultReviewInspectionResult } from "../../../src/contracts/generated/entrypoints/wakeflow-target-result-review-inspection-result.generated.js";
import type { UtcInstant } from "../../../src/foundation/time/utc-instant.js";
import { isWakeflowError } from "../../../src/kernel/error.js";
import {
  cleanupTestDeliveryWorkspaceFixture,
  createTestDeliveryWorkspaceFixture,
  deliverFixtureTestTarget,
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
  TEST_REVIEW_DECIDED_AT,
  TEST_REVIEW_INSPECTED_AT,
  TEST_TARGET_STOPPED_AT,
  type TestStepContent,
} from "../../governance/review/controller-test-review-decision-service.fixture.js";
import { useDisposableDurability } from "../../support/disposable-durability.js";
import { CODEX_TEST_HOST_RUNTIME } from "../../support/host-runtimes.js";
import { at, decisionOptions, plain } from "./service.fixture.js";

useDisposableDurability();

/**
 * 测试结果的覆盖与被取代的结果（1.4.11 B7b），级别 2（能力）：accept 不看结果的标签，看本次尝试范围内每一步有没有
 * 记录——漏报一步的 needs-review 接受被拒（`step-unreported`），范围内每一步都记了、都过了的 needs-review 被接受；
 * 被 `supersedes` 取代的结果既不给后面的尝试当基线，也不当连续 flaky 规则读的上一次。
 */

function contractSteps(fixture: Readonly<TestDeliveryWorkspaceFixture>): readonly [string, string] {
  const [first, second] = fixture.testStepIds;
  if (first === undefined || second === undefined) throw new Error("Expected two contract steps.");
  return [first, second];
}

/** 拒绝的原因是第一个阻塞项；其余阻塞项按顺序在 details 里。 */
function refusedWith(reason: string, blockers: readonly string[]) {
  return (error: unknown) =>
    isWakeflowError(error) &&
    error.code === "precondition-failed" &&
    error.reason === reason &&
    blockers.every((blocker) => Object.values(error.details ?? {}).includes(blocker));
}

const RERUN_JUDGMENT: Pick<
  TestReviewDecisionRequest,
  "decision" | "assessment" | "independentChecks"
> = {
  decision: "request-another-attempt",
  assessment: { conclusion: "inconclusive", evidenceSufficiency: "insufficient" },
  independentChecks: [
    {
      checkId: "controller-rerun-scope",
      method: "对照合同逐步核对报告覆盖与证据。",
      outcome: "inconclusive",
      observation: "报告没有让每一步都通过，需再跑确认。",
    },
  ],
};

/** 首轮的更正报告：在首轮报告（12:34:00）与 Stop（12:35:00）之间。 */
const CORRECTED_AT = at("12:34:30");

function decide(request: Readonly<TestReviewDecisionRequest>, uuid: string) {
  return TEST_REVIEW_DECISION_TOOL.run(
    CODEX_TEST_HOST_RUNTIME,
    request,
    decisionOptions(TEST_REVIEW_DECIDED_AT, uuid),
  );
}

/** 一次尝试：投递 → 导入（可再导入一份取代前一份）→ 测试会话 Stop 记录 → 检查投影。 */
async function attemptRound(
  fixture: Readonly<TestDeliveryWorkspaceFixture>,
  attempt: number,
  expectedStreamRevision: number | undefined,
  report: Readonly<{
    steps: readonly TestStepContent[];
    outcome: "completed" | "needs-review";
    /** 首轮在导入之后、Stop 之前以 `supersedes` 更正的那份报告（报告于 `CORRECTED_AT`）。 */
    replacedBy?: readonly TestStepContent[];
    reportedAt?: UtcInstant;
    stoppedAt?: UtcInstant;
    inspectedAt?: UtcInstant;
  }>,
): Promise<
  Readonly<{
    inspection: Readonly<TargetResultReviewInspectionResult>;
    streamRevision: number;
    supersededResultId: string | null;
  }>
> {
  const delivered = await deliverFixtureTestTarget(
    fixture,
    expectedStreamRevision === undefined ? {} : { expectedStreamRevision },
    attempt,
  );
  let imported = await importFixtureTestResult(fixture, delivered, {
    idempotencyKey: `coverage-import-${attempt}`,
    steps: report.steps,
    outcome: report.outcome,
    ...(report.reportedAt === undefined ? {} : { reportedAt: report.reportedAt }),
  });
  equal(imported.status, "committed");
  let supersededResultId: string | null = null;
  if (report.replacedBy !== undefined) {
    supersededResultId = imported.result.targetResultId;
    imported = await importFixtureTestResult(fixture, delivered, {
      idempotencyKey: `coverage-import-${attempt}-corrected`,
      steps: report.replacedBy,
      outcome: report.outcome,
      reportedAt: CORRECTED_AT,
      supersedes: supersededResultId,
    });
    equal(imported.status, "committed");
    equal(imported.result.supersedes, supersededResultId);
  }
  await landFixtureTargetCompletion(
    fixture,
    fixture.testRoute,
    report.stoppedAt ?? TEST_TARGET_STOPPED_AT,
  );
  const inspectedAt = report.inspectedAt ?? TEST_REVIEW_INSPECTED_AT;
  const inspection = await inspectFixtureReview(fixture, fixture.testTargetTaskId, {
    clock: () => inspectedAt,
  });
  return Object.freeze({
    inspection,
    streamRevision: imported.event.streamRevision,
    supersededResultId,
  });
}

test("漏报一步的 needs-review 接受被拒（step-unreported），补跑后范围内每一步都记了、都过了的 needs-review 被接受", async () => {
  const fixture = await createTestDeliveryWorkspaceFixture({ maxAttempts: 2 });
  try {
    const [first, second] = contractSteps(fixture);
    // 首轮只记了第一步：第二步在范围内没有记录，标签是 needs-review。
    const round1 = await attemptRound(fixture, 1, undefined, {
      steps: [passingStep(first, fixture.evidence)],
      outcome: "needs-review",
    });
    deepEqual(plain(round1.inspection.reviewUnit.allowedDecisions), [
      "request-another-attempt",
      "escalate",
    ]);
    await rejects(
      decide(
        fixtureTestDecisionRequest(
          fixture,
          round1.inspection,
          round1.streamRevision,
          "coverage-accept-1",
        ),
        "c1c1c1c1-c1c1-4c1c-8c1c-c1c1c1c1c1c1",
      ),
      refusedWith("verdict", ["verdict:cannot-conclude", `step-unreported:${second}`]),
    );
    const rerun = await decide(
      {
        ...fixtureTestDecisionRequest(
          fixture,
          round1.inspection,
          round1.streamRevision,
          "coverage-rerun-1",
        ),
        ...RERUN_JUDGMENT,
        stepIds: [second],
      },
      "c2c2c2c2-c2c2-4c2c-8c2c-c2c2c2c2c2c2",
    );
    equal(rerun.status, "committed");

    // 第二次尝试的范围只有第二步，记了、过了；标签仍是 needs-review：此前要求 completed，现在可以接受。
    const round2 = await attemptRound(fixture, 2, rerun.event.streamRevision, {
      steps: [passingStep(second, fixture.evidence)],
      outcome: "needs-review",
      reportedAt: at("12:44:00"),
      stoppedAt: at("12:45:00"),
      inspectedAt: at("12:46:00"),
    });
    equal(round2.inspection.reviewUnit.targetResult.report.outcome, "needs-review");
    deepEqual(plain(round2.inspection.reviewUnit.allowedDecisions), ["accept", "escalate"]);
    const accepted = await decide(
      fixtureTestDecisionRequest(
        fixture,
        round2.inspection,
        round2.streamRevision,
        "coverage-accept-2",
      ),
      "c3c3c3c3-c3c3-4c3c-8c3c-c3c3c3c3c3c3",
    );
    equal(accepted.status, "committed");
    equal(accepted.target.phase, "test-accepted");
  } finally {
    await cleanupTestDeliveryWorkspaceFixture(fixture);
  }
});

test("被取代的结果不当基线、也不当上一次：撤回的通过不让漏报的步骤离开再跑范围，连续 flaky 读的是取代它的那一份", async () => {
  const fixture = await createTestDeliveryWorkspaceFixture({ maxAttempts: 3 });
  try {
    const [first, second] = contractSteps(fixture);
    // 首轮先报第一步通过、第二步 harness-defect，再以 supersedes 更正为两步都 flaky。
    const round1 = await attemptRound(fixture, 1, undefined, {
      steps: [
        passingStep(first, fixture.evidence),
        failingStep(second, fixture.evidence, "harness-defect"),
      ],
      replacedBy: [
        failingStep(first, fixture.evidence, "flaky"),
        failingStep(second, fixture.evidence, "flaky"),
      ],
      outcome: "needs-review",
    });
    deepEqual(plain(round1.inspection.reviewUnit.supersededResults), [round1.supersededResultId]);
    const rerun = await decide(
      {
        ...fixtureTestDecisionRequest(
          fixture,
          round1.inspection,
          round1.streamRevision,
          "superseded-rerun-1",
        ),
        ...RERUN_JUDGMENT,
        stepIds: [first, second],
      },
      "c4c4c4c4-c4c4-4c4c-8c4c-c4c4c4c4c4c4",
    );
    equal(rerun.status, "committed");

    // 第二次尝试只记了第二步、又是 flaky；第一步没有记录。
    const round2 = await attemptRound(fixture, 2, rerun.event.streamRevision, {
      steps: [failingStep(second, fixture.evidence, "flaky")],
      outcome: "needs-review",
      reportedAt: at("12:44:00"),
      stoppedAt: at("12:45:00"),
      inspectedAt: at("12:46:00"),
    });
    const [firstView] = round2.inspection.reviewUnit.testSteps ?? [];
    equal(firstView?.verdict, null);
    // 撤回的那份里第一步的通过不是基线：它仍是未决步骤。
    equal(firstView?.baseline, null);
    deepEqual(plain(round2.inspection.reviewUnit.allowedDecisions), ["escalate"]);
    // 第二步上一次（取代后的那份）也是 flaky：再跑被拒；漏掉第一步的范围同样不够。读撤回的那份时，
    // 第二步上一次是 harness-defect、第一步有基线，这次再跑会被接纳。
    await rejects(
      decide(
        {
          ...fixtureTestDecisionRequest(
            fixture,
            round2.inspection,
            round2.streamRevision,
            "superseded-rerun-2",
          ),
          ...RERUN_JUDGMENT,
          stepIds: [second],
        },
        "c5c5c5c5-c5c5-4c5c-8c5c-c5c5c5c5c5c5",
      ),
      refusedWith("flaky-repeat", [`flaky-repeat:${second}`, `step-uncovered:${first}`]),
    );
  } finally {
    await cleanupTestDeliveryWorkspaceFixture(fixture);
  }
});
