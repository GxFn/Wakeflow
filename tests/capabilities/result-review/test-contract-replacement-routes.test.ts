import { deepEqual, equal, ok, rejects } from "node:assert/strict";
import { test } from "node:test";

import {
  COMPLETE_DEMAND_TOOL,
  CONTINUE_DEMAND_TOOL,
} from "../../../src/capabilities/demand/tool.js";
import type { TestReviewDecisionRequest } from "../../../src/capabilities/result-review/contract.js";
import { TEST_REVIEW_DECISION_TOOL } from "../../../src/capabilities/result-review/tool.js";
import type { WakeflowTargetResultReviewInspectionResultV1 as TargetResultReviewInspectionResult } from "../../../src/contracts/generated/entrypoints/wakeflow-target-result-review-inspection-result.generated.js";
import { DemandEventSourcingRepository } from "../../../src/governance/demand/event-sourcing/demand-event-sourcing-repository.js";
import { withFixtureDemandRoot } from "../../governance/delivery/delivery-workspace.fixture.js";
import {
  cleanupTestDeliveryWorkspaceFixture,
  createTestDeliveryWorkspaceFixture,
  deliverFixtureTestTarget,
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
  TEST_REVIEW_DECIDED_AT,
  TEST_REVIEW_INSPECTED_AT,
  TEST_TARGET_STOPPED_AT,
  type TestStepContent,
} from "../../governance/review/controller-test-review-decision-service.fixture.js";
import { planFixtureTestTask } from "../../governance/tasking/test-task-planning.fixture.js";
import { useDisposableDurability } from "../../support/disposable-durability.js";
import { CODEX_TEST_HOST_RUNTIME } from "../../support/host-runtimes.js";
import { at, decisionOptions, plain, rejectedWith } from "./service.fixture.js";

useDisposableDurability();

/**
 * 再跑定不下来的另外两种失败步骤也走换合同（1.4.11 B7b），级别 2（能力）：同一步连续第二次 flaky（再跑被
 * `flaky-repeat` 拒，第一次 flaky 还点不了）与 Test 判为 out-of-scope 的失败步骤，都能在 `escalate{harness-defect}`
 * 里点名；使用者选了换合同，替换合同作为复测规划进来。被换掉的那一代声明的证据种类不再算进 required-evidence 门。
 */

const HARNESS_JUDGMENT = {
  decision: "escalate",
  assessment: { conclusion: "inconclusive", evidenceSufficiency: "sufficient" },
  independentChecks: [
    {
      checkId: "controller-harness-check",
      method: "对照验收标准读失败那一步的写法。",
      outcome: "failed",
      observation: "这一步按现在的写法再跑也定不下来。",
    },
  ],
} as const satisfies Pick<
  TestReviewDecisionRequest,
  "decision" | "assessment" | "independentChecks"
>;

const RERUN_JUDGMENT: Pick<
  TestReviewDecisionRequest,
  "decision" | "assessment" | "independentChecks"
> = {
  decision: "request-another-attempt",
  assessment: { conclusion: "inconclusive", evidenceSufficiency: "insufficient" },
  independentChecks: [
    {
      checkId: "controller-rerun-check",
      method: "复读失败那一步的证据。",
      outcome: "inconclusive",
      observation: "一次 flaky 不足以下结论，再跑一次。",
    },
  ],
};

const USER_QUESTION: NonNullable<
  NonNullable<TestReviewDecisionRequest["escalation"]>["userDecision"]
> = {
  issue: "失败那一步按现在的写法再跑也定不下来。",
  requirementRefs: [],
  evidence: [],
  recommendation: "换合同：只改这一步。",
};

function steps(fixture: Readonly<TestDeliveryWorkspaceFixture>): readonly [string, string] {
  const [first, second] = fixture.testStepIds;
  if (first === undefined || second === undefined) throw new Error("Expected two contract steps.");
  return [first, second];
}

function decide(request: Readonly<TestReviewDecisionRequest>, uuid: string) {
  return TEST_REVIEW_DECISION_TOOL.run(
    CODEX_TEST_HOST_RUNTIME,
    request,
    decisionOptions(TEST_REVIEW_DECIDED_AT, uuid),
  );
}

/** 一次尝试：投递 → 导入逐步记录 → 测试会话 Stop 记录 → 检查评审单元。 */
async function attemptRound(
  fixture: Readonly<TestDeliveryWorkspaceFixture>,
  attempt: number,
  stepsReported: readonly TestStepContent[],
  times: Readonly<{ reportedAt: string; stoppedAt: string; inspectedAt: string }> | null = null,
): Promise<Readonly<TargetResultReviewInspectionResult>> {
  const delivered = await deliverFixtureTestTarget(
    fixture,
    attempt === 1 ? {} : { expectedStreamRevision: await currentFixtureStreamRevision(fixture) },
    attempt,
  );
  await importFixtureTestResult(fixture, delivered, {
    idempotencyKey: `routes-import-${attempt}`,
    steps: stepsReported,
    ...(times === null ? {} : { reportedAt: at(times.reportedAt) }),
  });
  await landFixtureTargetCompletion(
    fixture,
    fixture.testRoute,
    times === null ? TEST_TARGET_STOPPED_AT : at(times.stoppedAt),
  );
  return inspectFixtureReview(fixture, fixture.testTargetTaskId, {
    clock: () => (times === null ? TEST_REVIEW_INSPECTED_AT : at(times.inspectedAt)),
  });
}

async function escalateHarness(
  fixture: Readonly<TestDeliveryWorkspaceFixture>,
  inspection: Readonly<TargetResultReviewInspectionResult>,
  stepId: string,
  key: string,
  uuid: string,
) {
  return decide(
    {
      ...fixtureTestDecisionRequest(
        fixture,
        inspection,
        await currentFixtureStreamRevision(fixture),
        key,
      ),
      ...HARNESS_JUDGMENT,
      escalation: {
        classification: "harness-defect",
        stepIds: [stepId],
        userDecision: USER_QUESTION,
      },
    },
    uuid,
  );
}

/** 使用者选了换合同：经续接的预览与应用记下回答。 */
async function answerReplace(fixture: Readonly<TestDeliveryWorkspaceFixture>) {
  const request = {
    root: fixture.workspacePath,
    demandId: fixture.demandId,
    action: "record-decision" as const,
    decision: { text: "换合同。", chosenOption: "replace-test-contract" },
  };
  const preview = await CONTINUE_DEMAND_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
    ...request,
    mode: "preview",
  });
  if (preview.kind !== "WakeflowDemandContinuationPreview" || preview.planDigest === null) {
    throw new Error("Expected a ready continuation preview.");
  }
  const recorded = await CONTINUE_DEMAND_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
    ...request,
    mode: "apply",
    planDigest: preview.planDigest,
  });
  if (recorded.kind !== "WakeflowDemandContinuationMutation") {
    throw new Error("Expected a continuation mutation.");
  }
  return recorded;
}

/** 替换合同：带复测谱系，只改点名的第二步的期望值；`withoutEvidenceKinds` 时这一代不声明证据种类。 */
async function planReplacement(
  fixture: Readonly<TestDeliveryWorkspaceFixture>,
  withoutEvidenceKinds = false,
) {
  const contract = fixture.testTaskRequest.taskPackage.testContract;
  const [firstStep, secondStep] = contract.steps;
  if (firstStep === undefined || secondStep === undefined) throw new Error("Expected two steps.");
  const corrected = {
    ...contract,
    steps: [
      firstStep,
      {
        ...secondStep,
        // biome-ignore lint/suspicious/noThenProperty: Given/When/Then 合同步骤字段（§13.85 D1）
        then: "入口按标准返回 201" as typeof secondStep.then,
      },
    ] as typeof contract.steps,
  };
  return planFixtureTestTask(fixture, await currentFixtureStreamRevision(fixture), {
    idempotencyKey: "routes-replacement",
    taskPackage: {
      lineage: { kind: "retest", retestsTargetTaskId: fixture.testTargetTaskId },
      testContract: corrected,
      ...(withoutEvidenceKinds ? { requiredEvidenceKinds: [] } : {}),
    },
  });
}

async function requiredEvidenceBlockers(
  fixture: Readonly<TestDeliveryWorkspaceFixture>,
): Promise<readonly string[]> {
  const preview = await COMPLETE_DEMAND_TOOL.run(
    CODEX_TEST_HOST_RUNTIME,
    { root: fixture.workspacePath, demandId: fixture.demandId, mode: "preview" },
    { clock: () => at("12:50:00"), durability: "none" },
  );
  if (preview.kind !== "WakeflowDemandCompletionPreview") {
    throw new Error("Expected a completion preview.");
  }
  return preview.blockers.filter((blocker) => blocker.startsWith("verify:required-evidence"));
}

test("连续第二次 flaky：第一次还点不了、再跑；第二次再跑被拒，点名换合同，回答之后规划替换合同", async () => {
  const fixture = await createTestDeliveryWorkspaceFixture({ maxAttempts: 3 });
  try {
    const [first, second] = steps(fixture);
    const round1 = await attemptRound(fixture, 1, [
      passingStep(first, fixture.evidence),
      failingStep(second, fixture.evidence, "flaky"),
    ]);
    // 第一次 flaky 还有再跑的路：点不了。
    await rejects(
      escalateHarness(
        fixture,
        round1,
        second,
        "routes-flaky-escalate-1",
        "f1f1f1f1-f1f1-4f1f-8f1f-f1f1f1f1f1f1",
      ),
      rejectedWith("harness-step"),
    );
    const rerun = await decide(
      {
        ...fixtureTestDecisionRequest(
          fixture,
          round1,
          await currentFixtureStreamRevision(fixture),
          "routes-flaky-rerun-1",
        ),
        ...RERUN_JUDGMENT,
        stepIds: [second],
      },
      "f2f2f2f2-f2f2-4f2f-8f2f-f2f2f2f2f2f2",
    );
    equal(rerun.status, "committed");

    const round2 = await attemptRound(
      fixture,
      2,
      [failingStep(second, fixture.evidence, "flaky")],
      {
        reportedAt: "12:44:00",
        stoppedAt: "12:45:00",
        inspectedAt: "12:46:00",
      },
    );
    deepEqual(plain(round2.reviewUnit.allowedDecisions), ["escalate"]);
    await rejects(
      decide(
        {
          ...fixtureTestDecisionRequest(
            fixture,
            round2,
            await currentFixtureStreamRevision(fixture),
            "routes-flaky-rerun-2",
          ),
          ...RERUN_JUDGMENT,
          stepIds: [second],
        },
        "f3f3f3f3-f3f3-4f3f-8f3f-f3f3f3f3f3f3",
      ),
      rejectedWith("flaky-repeat"),
    );
    const escalated = await escalateHarness(
      fixture,
      round2,
      second,
      "routes-flaky-escalate-2",
      "f4f4f4f4-f4f4-4f4f-8f4f-f4f4f4f4f4f4",
    );
    equal(escalated.status, "committed");
    equal(escalated.target.phase, "test-harness-defect");
    // 照旧那一项写明不能再跑、为什么；读回的事件流过了仓库对点名步骤的复核。
    const recorded = await withFixtureDemandRoot(fixture, (root) =>
      new DemandEventSourcingRepository(root).auditTargetResultHistory(),
    );
    const keep = recorded.escalations.at(-1)?.escalation.options[1];
    equal(keep?.option, "keep-test-contract");
    ok(keep?.impact.includes("or a step was flaky twice in a row"), keep?.impact);

    const answered = await answerReplace(fixture);
    equal(answered.next.frontier, "test-task-planning");
    const planned = await planReplacement(fixture);
    equal(planned.status, "committed");
    if (planned.targetTask.workType !== "test") throw new Error("Expected a Test target.");
    equal(planned.targetTask.lineage?.kind, "contract-replacement");
  } finally {
    await cleanupTestDeliveryWorkspaceFixture(fixture);
  }
});

test("out-of-scope 的失败步骤：没有再跑的路，点名换合同、回答、规划替换合同；被换掉的那一代声明的证据种类不再算数", async () => {
  const fixture = await createTestDeliveryWorkspaceFixture({
    maxAttempts: 2,
    requiredEvidenceKinds: ["document"],
  });
  try {
    const [first, second] = steps(fixture);
    deepEqual(plain(await requiredEvidenceBlockers(fixture)), ["verify:required-evidence:fail"]);
    const inspection = await attemptRound(fixture, 1, [
      passingStep(first, fixture.evidence),
      failingStep(second, fixture.evidence, "out-of-scope"),
    ]);
    deepEqual(plain(inspection.reviewUnit.allowedDecisions), ["escalate"]);
    const escalated = await escalateHarness(
      fixture,
      inspection,
      second,
      "routes-scope-escalate",
      "f5f5f5f5-f5f5-4f5f-8f5f-f5f5f5f5f5f5",
    );
    equal(escalated.target.phase, "test-harness-defect");
    const answered = await answerReplace(fixture);
    equal(answered.next.frontier, "test-task-planning");
    // 替换合同不再声明那个种类：被换掉的那一代收尾了，它的包不再算进这道门。
    const planned = await planReplacement(fixture, true);
    equal(planned.status, "committed");
    if (planned.targetTask.workType !== "test") throw new Error("Expected a Test target.");
    equal(planned.targetTask.lineage?.kind, "contract-replacement");
    deepEqual(plain(await requiredEvidenceBlockers(fixture)), []);
  } finally {
    await cleanupTestDeliveryWorkspaceFixture(fixture);
  }
});
