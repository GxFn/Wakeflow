import { deepEqual, equal, ok, rejects } from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";

import { CANCEL_DEMAND_TOOL, CONTINUE_DEMAND_TOOL } from "../../../src/capabilities/demand/tool.js";
import type { TestReviewDecisionRequest } from "../../../src/capabilities/result-review/contract.js";
import { TEST_REVIEW_DECISION_TOOL } from "../../../src/capabilities/result-review/tool.js";
import { parseWakeflowConfig } from "../../../src/configuration/wakeflow-config.js";
import { renderWakeflowConfig } from "../../../src/configuration/wakeflow-config-document.js";
import { DemandEventSourcingRepository } from "../../../src/governance/demand/event-sourcing/demand-event-sourcing-repository.js";
import {
  demandArchivePageHistoryOf,
  renderDemandArchivePage,
} from "../../../src/governance/observation/demand-archive-page.js";
import { demandJudgmentRecordsOf } from "../../../src/governance/observation/demand-judgment-records.js";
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
} from "../../governance/review/controller-test-review-decision-service.fixture.js";
import { planFixtureTestTask } from "../../governance/tasking/test-task-planning.fixture.js";
import { useDisposableDurability } from "../../support/disposable-durability.js";
import { CODEX_TEST_HOST_RUNTIME } from "../../support/host-runtimes.js";
import { at, decisionOptions, plain, rejectedWith } from "./service.fixture.js";

useDisposableDurability();

/**
 * 写错的测试步骤的出路（1.4.11 B4），2 级（能力）测试：一步判为 harness-defect 的结果上，`escalate{harness-defect}`
 * 点名的步骤要是本次未通过、判为步骤错了或需要决定的，选项由 Wakeflow 填（换合同一行一条 Test 的建议，照旧写明还能
 * 不能再跑），同键重放同一份决定；回答只认两个记号；选了换合同，旧目标收尾、路由进测试规划，替换合同要带谱系、没
 * 点名的步骤逐字不动，点名的可以改；替换合同通过接受，判断只算新一代。另一条：尝试用尽时照旧写明只剩再次上报或取消，
 * 照旧之后只允许再上报，再上报等回答时取消 Demand；工作区换了呈现语言之后同键重放升级，交回的仍是当初记下的那一份
 * （选项的影响说明不按新语言重写）。需要决策的升级答了换合同的那个记号不授权什么。归档页列出被换掉的那一代与那一问。
 */

type TestEscalationWire = NonNullable<TestReviewDecisionRequest["escalation"]>;

const HARNESS_JUDGMENT = {
  decision: "escalate",
  assessment: { conclusion: "inconclusive", evidenceSufficiency: "sufficient" },
  independentChecks: [
    {
      checkId: "controller-harness-check",
      method: "对照验收标准读失败那一步的期望值。",
      outcome: "failed",
      observation: "期望值写错了，产品行为符合标准。",
    },
  ],
} as const satisfies Pick<
  TestReviewDecisionRequest,
  "decision" | "assessment" | "independentChecks"
>;

const USER_QUESTION: NonNullable<TestEscalationWire["userDecision"]> = {
  issue: "失败那一步的期望值与验收标准矛盾，改正后再跑同一步也过不了。",
  requirementRefs: [],
  evidence: [],
  recommendation: "换合同：只改这一步的期望值。",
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

/** 一份测试结果：第一步通过、第二步按给的分类失败；导入、目标会话停下、检查评审单元。 */
async function reviewedFailure(
  fixture: Readonly<TestDeliveryWorkspaceFixture>,
  classification: "harness-defect" | "needs-decision",
) {
  const [first, second] = steps(fixture);
  const delivered = await deliverFixtureTestTarget(fixture);
  await importFixtureTestResult(fixture, delivered, {
    steps: [
      passingStep(first, fixture.evidence),
      failingStep(second, fixture.evidence, classification),
    ],
  });
  await landFixtureTargetCompletion(fixture, fixture.testRoute, TEST_TARGET_STOPPED_AT);
  return inspectFixtureReview(fixture, fixture.testTargetTaskId, {
    clock: () => TEST_REVIEW_INSPECTED_AT,
  });
}

async function previewDecision(
  fixture: Readonly<TestDeliveryWorkspaceFixture>,
  chosenOption: string | null,
) {
  const preview = await CONTINUE_DEMAND_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
    root: fixture.workspacePath,
    mode: "preview",
    demandId: fixture.demandId,
    action: "record-decision",
    decision: { text: "使用者的回答。", chosenOption },
  });
  if (preview.kind !== "WakeflowDemandContinuationPreview") throw new Error("Expected a preview.");
  return preview;
}

async function recordDecision(
  fixture: Readonly<TestDeliveryWorkspaceFixture>,
  chosenOption: string,
) {
  const preview = await previewDecision(fixture, chosenOption);
  if (preview.planDigest === null) throw new Error(`Expected a ready plan: ${preview.blockers}`);
  const recorded = await CONTINUE_DEMAND_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
    root: fixture.workspacePath,
    mode: "apply",
    demandId: fixture.demandId,
    action: "record-decision",
    decision: { text: "使用者的回答。", chosenOption },
    planDigest: preview.planDigest,
  });
  if (recorded.kind !== "WakeflowDemandContinuationMutation")
    throw new Error("Expected a mutation.");
  return recorded;
}

function history(fixture: Readonly<TestDeliveryWorkspaceFixture>) {
  return withFixtureDemandRoot(fixture, (root) =>
    new DemandEventSourcingRepository(root).auditTargetResultHistory(),
  );
}

/**
 * 把工作区的呈现语言换掉：按规范的配置文档写回 `wakeflow.config.json`。夹具的私有文件权限位不是对账认的样子
 * （`private-mode-drift`），走不了 reconfigure；这里只要配置读出来是另一种语言。
 */
function switchLanguage(
  fixture: Readonly<TestDeliveryWorkspaceFixture>,
  language: "en" | "zh-Hans",
) {
  const file = path.join(fixture.workspacePath, "wakeflow.config.json");
  const config = parseWakeflowConfig(JSON.parse(readFileSync(file, "utf8")));
  writeFileSync(
    file,
    renderWakeflowConfig({ ...config, presentation: { ...config.presentation, language } }),
  );
}

test("换合同：点名规则与固定选项，重放同一份决定；回答只认记号；替换合同带谱系、没点名的步骤逐字不动；新一代接受，判断只算它", async () => {
  const fixture = await createTestDeliveryWorkspaceFixture({ maxAttempts: 2 });
  try {
    const [first, second] = steps(fixture);
    const inspection = await reviewedFailure(fixture, "harness-defect");
    deepEqual(plain(inspection.reviewUnit.allowedDecisions), [
      "request-another-attempt",
      "escalate",
    ]);
    const revision = await currentFixtureStreamRevision(fixture);
    const request = (key: string, escalation: TestEscalationWire) => ({
      ...fixtureTestDecisionRequest(fixture, inspection, revision, key),
      ...HARNESS_JUDGMENT,
      escalation,
    });
    const uuid = "b4b4b4b4-b4b4-44b4-84b4-b4b4b4b4b4b4";
    await rejects(
      decide(
        request("harness-passed-step", {
          classification: "harness-defect",
          stepIds: [first],
          userDecision: USER_QUESTION,
        }),
        uuid,
      ),
      rejectedWith("harness-step"),
    );
    await rejects(
      decide(
        request("harness-no-steps", {
          classification: "harness-defect",
          userDecision: USER_QUESTION,
        }),
        uuid,
      ),
      rejectedWith("harness-steps-missing"),
    );
    await rejects(
      decide(
        request("harness-own-options", {
          classification: "harness-defect",
          stepIds: [second],
          userDecision: { ...USER_QUESTION, options: [{ option: "换", impact: "换掉。" }] },
        }),
        uuid,
      ),
      rejectedWith("escalation-options-fixed"),
    );
    const escalationRequest = request("harness-escalate", {
      classification: "harness-defect",
      stepIds: [second],
      userDecision: USER_QUESTION,
    });
    const escalated = await decide(escalationRequest, uuid);
    equal(escalated.status, "committed");
    equal(escalated.target.phase, "test-harness-defect");
    equal(escalated.next.frontier, "decision-required");
    const escalationEventId = escalated.attached.escalationEventId;
    if (escalationEventId === null) throw new Error("harness-defect must attach the escalation");
    const replay = await decide(escalationRequest, uuid);
    equal(replay.status, "idempotent");
    equal(replay.decision.decisionDigest, escalated.decision.decisionDigest);

    // 选项是 Wakeflow 写的：换合同一行一条 Test 自己的建议，照旧写明还能再跑（用了 1 次，共 2 次）；升级事件带着同一份。
    const recorded = await history(fixture);
    const decision = recorded.targetReviewDecisions.at(-1)?.decision;
    if (
      decision?.kind !== "WakeflowControllerTestReviewDecision" ||
      decision.escalation?.classification !== "harness-defect"
    ) {
      throw new Error("Expected the harness-defect decision.");
    }
    deepEqual(plain(decision.escalation.stepIds), [second]);
    const [replace, keep] = decision.escalation.userDecision.options;
    equal(replace?.option, "replace-test-contract");
    ok(
      replace?.impact.endsWith(`\n${second} (ac-2): 按 harness-defect 处理 ${second}。`),
      replace?.impact,
    );
    equal(keep?.option, "keep-test-contract");
    ok(keep?.impact.includes("still possible (1 of 2 attempts used)"), keep?.impact);
    deepEqual(
      plain(recorded.escalations.at(-1)?.escalation.options),
      plain(decision.escalation.userDecision.options),
    );

    // 回答只认两个记号：没选、选了别的，预览都拒，什么都不记。
    deepEqual(plain((await previewDecision(fixture, null)).blockers), ["decision-option-missing"]);
    deepEqual(plain((await previewDecision(fixture, "按当前结果接受。")).blockers), [
      "decision-option-unknown",
    ]);
    const answered = await recordDecision(fixture, "replace-test-contract");
    equal(answered.disposition, "decision-recorded");
    equal(answered.next.frontier, "test-task-planning");
    const afterAnswer = await history(fixture);
    const oldTarget = afterAnswer.aggregate.state.targetTasks.find(
      (target) => target.targetTaskId === fixture.testTargetTaskId,
    );
    equal(oldTarget?.phase, "test-contract-replaced");
    const pending = afterAnswer.aggregate.state.pendingTestRetest;
    if (pending?.kind !== "test-contract-replacement") throw new Error("Expected a replacement.");
    equal(pending.userDecision.escalationEventId, escalationEventId);
    await rejects(
      inspectFixtureReview(fixture, fixture.testTargetTaskId, { clock: () => at("12:38:00") }),
      rejectedWith("target-phase"),
    );

    // 替换合同：不带谱系被拒；改了没点名的那一步被拒；点名的那一步改了期望值，通过。
    const contract = fixture.testTaskRequest.taskPackage.testContract;
    const [firstStep, secondStep] = contract.steps;
    if (firstStep === undefined || secondStep === undefined) throw new Error("Expected two steps.");
    const lineage = { kind: "retest" as const, retestsTargetTaskId: fixture.testTargetTaskId };
    const plan = (
      key: string,
      overrides: NonNullable<Parameters<typeof planFixtureTestTask>[2]>["taskPackage"] = {},
    ) =>
      planFixtureTestTask(fixture, afterAnswer.aggregate.streamRevision, {
        idempotencyKey: key,
        taskPackage: { lineage, ...overrides },
      });
    await rejects(
      plan("replacement-no-lineage", { lineage: null }),
      rejectedWith("lineage-retest-required"),
    );
    await rejects(
      plan("replacement-unnamed-changed", {
        testContract: {
          ...contract,
          steps: [
            {
              ...firstStep,
              // biome-ignore lint/suspicious/noThenProperty: Given/When/Then 合同步骤字段（§13.85 D1）
              then: "改过的期望" as typeof firstStep.then,
            },
            secondStep,
          ] as typeof contract.steps,
        },
      }),
      rejectedWith("contract-step-changed"),
    );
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
    const planned = await plan("replacement", { testContract: corrected });
    equal(planned.status, "committed");
    if (planned.targetTask.workType !== "test") throw new Error("Expected a Test target.");
    deepEqual(plain(planned.targetTask.lineage), {
      kind: "contract-replacement",
      retestsTargetTaskId: fixture.testTargetTaskId,
      escalationEventId,
      decisionEventId: pending.userDecision.decisionEventId,
    });
    equal(planned.next.frontier, "test-delivery-planning");
    equal((await plan("replacement", { testContract: corrected })).status, "idempotent");

    // 新一代从头跑、两步都过，接受：完成预检；判断只算新一代，被换掉的那一代不计。
    const second2 = { ...fixture, testTargetTaskId: planned.targetTask.targetTaskId };
    const delivered = await deliverFixtureTestTarget(
      second2,
      { expectedStreamRevision: planned.event.streamRevision },
      2,
    );
    await importFixtureTestResult(second2, delivered, {
      idempotencyKey: "fixture-test-import-replacement",
      steps: [passingStep(first, fixture.evidence), passingStep(second, fixture.evidence)],
      reportedAt: at("12:44:00"),
    });
    await landFixtureTargetCompletion(fixture, fixture.testRoute, at("12:45:00"));
    const replaced = await inspectFixtureReview(second2, second2.testTargetTaskId, {
      clock: () => at("12:46:00"),
    });
    deepEqual(plain(replaced.reviewUnit.allowedDecisions), ["accept", "escalate"]);
    const accepted = await decide(
      fixtureTestDecisionRequest(
        fixture,
        replaced,
        await currentFixtureStreamRevision(fixture),
        "replacement-accept",
      ),
      "b5b5b5b5-b5b5-45b5-85b5-b5b5b5b5b5b5",
    );
    equal(accepted.target.phase, "test-accepted");
    equal(accepted.next.frontier, "demand-completion-preflight");
    const completed = await history(fixture);
    deepEqual(
      demandJudgmentRecordsOf(completed)
        .targets.filter((target) => target.workType === "test")
        .map((target) => [target.phase, target.counted]),
      [
        ["test-contract-replaced", false],
        ["test-accepted", true],
      ],
    );
    // 归档页：被换掉的那一代照原样印阶段，问过使用者的那一问带着两个选项与选的记号。
    const pageHistory = demandArchivePageHistoryOf(completed);
    const page = renderDemandArchivePage(
      {
        demandId: fixture.demandId,
        revision: "0000000001",
        outcome: "completed",
        archivedAt: "2026-12-02T00:00:00.000Z",
        manifestDigest: `sha256:${"0".repeat(64)}` as never,
        identity: {
          title: "合同替换",
          goal: "目标",
          completionDefinition: "完成",
          demandType: null,
          requirementId: null,
          recordDigest: null,
        } as never,
        verify: null,
        evidenceCount: 0,
        targets: pageHistory.targets,
        pending: pageHistory.pending,
        measures: null,
        judgment: pageHistory.judgment,
        criterionTexts: null,
        delegatedItemTexts: null,
        questions: pageHistory.questions,
        timeline: [],
        commitRecords: pageHistory.commitRecords,
      },
      "en",
    );
    ok(page.includes("Target 2 · test · test-contract-replaced"), page);
    ok(page.includes("Target 3 · test · test-accepted"));
    ok(page.includes("options: replace-test-contract ("));
    ok(page.includes("(chosen: replace-test-contract)"));
  } finally {
    await cleanupTestDeliveryWorkspaceFixture(fixture);
  }
});

test("尝试用尽时照旧写明只剩再次上报或取消；照旧之后只允许再上报，再上报等回答时取消 Demand", async () => {
  const fixture = await createTestDeliveryWorkspaceFixture({ maxAttempts: 1 });
  try {
    const [, second] = steps(fixture);
    const inspection = await reviewedFailure(fixture, "harness-defect");
    // 唯一的一次尝试已经用了：不能再跑。
    deepEqual(plain(inspection.reviewUnit.allowedDecisions), ["escalate"]);
    const escalationRequest: TestReviewDecisionRequest = {
      ...fixtureTestDecisionRequest(
        fixture,
        inspection,
        await currentFixtureStreamRevision(fixture),
        "keep-escalate",
      ),
      ...HARNESS_JUDGMENT,
      escalation: {
        classification: "harness-defect",
        stepIds: [second],
        userDecision: USER_QUESTION,
      },
    };
    const escalated = await decide(escalationRequest, "b6b6b6b6-b6b6-46b6-86b6-b6b6b6b6b6b6");
    const escalationEventId = escalated.attached.escalationEventId;
    if (escalationEventId === null) throw new Error("harness-defect must attach the escalation");
    const keep = (await history(fixture)).escalations.at(-1)?.escalation.options[1];
    equal(keep?.option, "keep-test-contract");
    ok(keep?.impact.includes("all 1 attempts used"), keep?.impact);
    ok(keep?.impact.includes("another escalation or cancelling the Demand"), keep?.impact);
    // 换了呈现语言之后同键重放：按幂等键取回当初记下的那份决定，选项文字不按新语言重写。
    switchLanguage(fixture, "zh-Hans");
    const replayed = await decide(escalationRequest, "b6b6b6b6-b6b6-46b6-86b6-b6b6b6b6b6b6");
    equal(replayed.status, "idempotent");
    equal(replayed.decision.decisionDigest, escalated.decision.decisionDigest);
    equal(replayed.attached.escalationEventId, escalationEventId);
    const replayedHistory = await history(fixture);
    equal(replayedHistory.escalations.length, 1);
    equal(replayedHistory.escalations[0]?.escalation.options[1]?.impact, keep?.impact);

    const kept = await recordDecision(fixture, "keep-test-contract");
    equal(kept.next.frontier, "test-result-review");
    const resumed = await inspectFixtureReview(fixture, fixture.testTargetTaskId, {
      clock: () => at("12:39:00"),
    });
    deepEqual(plain(resumed.reviewUnit.allowedDecisions), ["escalate"]);
    const again = await decide(
      {
        ...fixtureTestDecisionRequest(
          fixture,
          resumed,
          await currentFixtureStreamRevision(fixture),
          "keep-escalate-again",
        ),
        ...HARNESS_JUDGMENT,
        escalation: {
          classification: "harness-defect",
          stepIds: [second],
          userDecision: USER_QUESTION,
        },
        resumption: {
          previousDecisionId: escalated.decision.targetReviewDecisionId,
          basis: { kind: "decision-recorded", escalationEventId },
          summary: "使用者答了照旧；同一步再跑也过不了，再问一次。",
        },
      },
      "b7b7b7b7-b7b7-47b7-87b7-b7b7b7b7b7b7",
    );
    equal(again.target.phase, "test-harness-defect");
    equal(again.next.frontier, "decision-required");
    // 新的一问按换过之后的语言写：换语言确实生效了，前面的重放没有被它改写。
    const reasked = (await history(fixture)).escalations.map(
      (entry) => entry.escalation.options[1],
    );
    equal(reasked[0]?.impact, keep?.impact);
    ok(reasked[1]?.impact.includes("只剩再次上报或取消"), reasked[1]?.impact);
    const cancellation = {
      root: fixture.workspacePath,
      demandId: fixture.demandId,
      reason: "使用者决定不再继续。",
    };
    const preview = await CANCEL_DEMAND_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
      ...cancellation,
      mode: "preview",
    });
    if (preview.kind !== "WakeflowDemandCancellationPreview" || preview.planDigest === null) {
      throw new Error("Expected a ready cancellation preview.");
    }
    const cancelled = await CANCEL_DEMAND_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
      ...cancellation,
      mode: "apply",
      planDigest: preview.planDigest,
    });
    equal(cancelled.kind, "WakeflowDemandCancellationMutation");
  } finally {
    await cleanupTestDeliveryWorkspaceFixture(fixture);
  }
});

test("需要决策的升级答了换合同的那个记号：只是自由文本，不授权替换，目标仍是 test-escalated", async () => {
  const fixture = await createTestDeliveryWorkspaceFixture({ maxAttempts: 2 });
  try {
    const inspection = await reviewedFailure(fixture, "needs-decision");
    const escalated = await decide(
      {
        ...fixtureTestDecisionRequest(
          fixture,
          inspection,
          await currentFixtureStreamRevision(fixture),
          "needs-escalate",
        ),
        ...HARNESS_JUDGMENT,
        escalation: {
          classification: "needs-decision",
          userDecision: {
            ...USER_QUESTION,
            options: [{ option: "replace-test-contract", impact: "我写的选项。" }],
          },
        },
      },
      "b8b8b8b8-b8b8-48b8-88b8-b8b8b8b8b8b8",
    );
    equal(escalated.target.phase, "test-escalated");
    const answered = await recordDecision(fixture, "replace-test-contract");
    equal(answered.next.frontier, "test-result-review");
    const state = (await history(fixture)).aggregate.state;
    equal(state.pendingTestRetest, undefined);
    equal(
      state.targetTasks.find((target) => target.targetTaskId === fixture.testTargetTaskId)?.phase,
      "test-escalated",
    );
  } finally {
    await cleanupTestDeliveryWorkspaceFixture(fixture);
  }
});
