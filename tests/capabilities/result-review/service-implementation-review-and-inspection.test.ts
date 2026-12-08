import { deepEqual, equal, ok, rejects } from "node:assert/strict";
import { readFileSync, renameSync, symlinkSync, unlinkSync, writeFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import type { WakeflowTargetResultReviewInspectionResultV1 as TargetResultReviewInspectionResult } from "../../../src/contracts/generated/entrypoints/wakeflow-target-result-review-inspection-result.generated.js";
import { IMPLEMENTATION_REVIEW_DECISION_TOOL } from "../../../src/capabilities/result-review/tool.js";
import {
  createWakeflowDurableId,
  parseWakeflowDurableIdOfKind,
} from "../../../src/contracts/identity/wakeflow-durable-id.js";
import { parseSha256Digest } from "../../../src/foundation/crypto/sha256.js";
import { RootedDirectory } from "../../../src/foundation/filesystem/rooted-directory.js";
import { DemandEventSourcingRepository } from "../../../src/governance/demand/event-sourcing/demand-event-sourcing-repository.js";
import { isWakeflowError } from "../../../src/kernel/error.js";
import {
  createWorkClaim,
  inspectWorkClaim,
  releaseWorkClaim,
  takeWorkClaim,
} from "../../../src/governance/delivery/work-claims.js";
import {
  cleanupDeliveryWorkspaceFixture,
  createDeliveryWorkspaceFixture,
  deliverFixtureTarget,
  withFixtureDemandRoot,
} from "../../governance/delivery/delivery-workspace.fixture.js";
import { FIXTURE_REQUIREMENT_MARKDOWN } from "../../governance/ledger/requirement-package.fixture.js";
import { createImplementationTargetResultReportContentFixture } from "../../governance/result/implementation-target-result-report.fixture.js";
import { implementationReviewJudgmentWire } from "../../governance/review/controller-implementation-review-decision.fixture.js";
import {
  cleanupControllerImplementationReviewDecisionServiceFixture,
  createControllerImplementationReviewDecisionServiceFixture,
  currentFixtureStreamRevision,
  decideFixtureImplementation,
  fixtureImplementationDecisionRequest,
  importFixtureImplementationResult,
  inspectFixtureReview,
  landFixtureCallback,
  landFixtureTargetCompletion,
  loadFixtureTaskPackage,
  REVIEW_INSPECTED_AT,
  readControllerImplementationReviewDecisionServiceSnapshot,
  recordFixtureEvidence,
  registerFixtureControllerWindow,
} from "../../governance/review/controller-implementation-review-decision-service.fixture.js";
import {
  createControllerTestReviewDecisionServiceFixture,
  TEST_REVIEW_INSPECTED_AT,
} from "../../governance/review/controller-test-review-decision-service.fixture.js";
import { useDisposableDurability } from "../../support/disposable-durability.js";
import { CODEX_TEST_HOST_RUNTIME } from "../../support/host-runtimes.js";
import {
  allows,
  at,
  decisionOptions,
  plain,
  rearmCallback,
  rejectedWith,
} from "./service.fixture.js";

useDisposableDurability();

/**
 * result-review 切片效果（§13.87 D1–D8）之实现评审决定与评审检查，2 级（能力）测试：落地后的回调
 * 不再重发；过期基线被拒；blocked/escalated 之后只有带 resumption 的再决定回到同一结果；rework 之后
 * 再投递、再导入形成新的评审单元并保留历史；needs-review 结果按锚点绑定本 Demand 托管证据后接受
 * （§13.121 D7）；评审检查接纳超长合同步骤并按 detail=summary 收窄任务包；1.4.8 的判断事实成员——搁置着
 * 等使用者的结果把问题随评审单元带出、结束等待的决定必须带回答、检查点名的锚点与决定所依的条目都要
 * 认得；一次接受的结果带着它在记录里留下的（`acceptance`：每个锚点的结论、依据与凭什么接受，以及留给使用者的
 * 那几行），别的决定不带，重放交回同样的一份。拆自 service.test.ts
 * （测试门清理 D4，open-items D9），与 service-import-and-callback、service-test-review 共用
 * service.fixture.ts。第一条断言接受之后 `next` 是完成前的门，用覆盖全部验收条目的包（`coverAllCriteria`）：只锚
 * ac-1 时接受之后先规划没锚到的 ac-2（1.4.12 批 N1，见 demand-controller-route-planning）。1.4.8 那一条用缺省的包
 * （ac-2 没锚到）：缺口只列出，搁置着等使用者时下一步照旧归使用者。
 */

const OTHER_DECISION_ID = parseWakeflowDurableIdOfKind(
  "target-review-decision_11111111-1111-4111-8111-111111111111",
  "target-review-decision",
);
const OTHER_EVENT_ID = "demand-event_22222222-2222-4222-8222-222222222222";

/** 以阻塞项拒绝：原因是第一个阻塞码，位置是请求里的那个成员，`details.blocker` 是完整的阻塞项。 */
function blockedBy(reason: string, fieldPath: string, blocker: string) {
  return (error: unknown) => {
    if (!isWakeflowError(error)) return false;
    equal(
      `${error.code}/${error.reason}/${error.path}`,
      `precondition-failed/${reason}/${fieldPath}`,
    );
    equal(error.toPublicDetails().details?.blocker, blocker);
    return true;
  };
}

/** 公开拒绝的四个记号：code、reason、path 与 causeReason。 */
function refusedAs(code: string, reason: string, fieldPath: string, causeReason: string) {
  return (error: unknown) => {
    if (!isWakeflowError(error)) return false;
    equal(`${error.code}/${error.reason}/${error.path}`, `${code}/${reason}/${fieldPath}`);
    equal(error.toPublicDetails().causeReason, causeReason);
    return true;
  };
}

test("落地后的回调不再重发；过期基线被拒；blocked 之后只有带 condition-cleared resumption 的再决定回到同一结果", async () => {
  const fixture = await createControllerImplementationReviewDecisionServiceFixture({
    coverAllCriteria: true,
  });
  try {
    await landFixtureCallback(
      fixture,
      fixture.controllerRoute,
      fixture.imported.callback.permit.prompt,
    );
    const callbackId = fixture.imported.callback.callbackId;
    const revision = fixture.imported.event.streamRevision;
    await rejects(
      rearmCallback(fixture, callbackId, "fixture-callback-rearm-landed", revision, at("12:25:00")),
      rejectedWith("callback-landed"),
    );
    const landed = await inspectFixtureReview(fixture, fixture.targetTaskId);
    equal(landed.reviewUnit.status, "reported");
    equal(landed.reviewUnit.callback.status, "landed");
    equal(typeof landed.reviewUnit.callback.landedRecordId, "string");
    // 评审单元带着回调自己的投递标识：重发静默的回调时把它交给 wakeflow_rearm_delivery（1.3.0 终验）。
    equal(landed.reviewUnit.callback.callbackId, callbackId);
    equal(landed.reviewUnit.targetCompletion.status, "confirmed");
    deepEqual(plain(landed.reviewUnit.allowedDecisions), [
      "accept",
      "rework",
      "blocked",
      "escalate",
    ]);
    equal(landed.reviewUnit.resumptionBasis, null);
    equal(landed.reviewUnit.currentDecision, null);

    await rejects(
      decideFixtureImplementation(fixture, {
        reviewUnitDigest: parseSha256Digest(`sha256:${"0".repeat(64)}`),
      }),
      rejectedWith("review-unit-stale"),
    );
    await rejects(
      decideFixtureImplementation(fixture, {
        resumption: {
          previousDecisionId: OTHER_DECISION_ID,
          basis: { kind: "condition-cleared" },
          summary: "没有可续的决定。",
        },
      }),
      rejectedWith("resumption-unexpected"),
    );
    // 1.4.8：这份需求没有"可由 Controller 直接决定的事项"一节，点名任何一条都不认识；什么都没记。
    await rejects(
      decideFixtureImplementation(fixture, { delegatedItems: ["cd-1"] }),
      blockedBy("delegated-items", "$request.decision", "delegated-items:unknown-item:cd-1"),
    );

    const blocked = await decideFixtureImplementation(
      fixture,
      {
        ...implementationReviewJudgmentWire("blocked"),
        idempotencyKey: "fixture-decision-blocked",
      },
      decisionOptions(at("12:15:00"), "b1b1b1b1-b1b1-4b1b-8b1b-b1b1b1b1b1b1"),
    );
    equal(blocked.status, "committed");
    equal(blocked.target.phase, "review-blocked");
    equal(blocked.decision.decision, "blocked");
    equal(blocked.decision.callbackLanding, "landed");
    equal(blocked.decision.targetCompletion, "confirmed");
    equal(blocked.attached.escalationEventId, null);
    equal(blocked.next.frontier, "implementation-review-blocked");
    // 没写 waitingOn 的搁置与 1.4.8 之前一样：下一步仍归 Controller，评审单元里也没有这个键。
    equal(blocked.next.owner, "controller");
    const waiting = await inspectFixtureReview(fixture, fixture.targetTaskId, {
      clock: () => at("12:16:00"),
    });
    equal(waiting.reviewUnit.status, "review-blocked");
    equal(Object.hasOwn(waiting.reviewUnit.currentDecision?.decision ?? {}, "waitingOn"), false);
    equal(
      waiting.reviewUnit.currentDecision?.decision.targetReviewDecisionId,
      blocked.decision.targetReviewDecisionId,
    );
    deepEqual(plain(waiting.reviewUnit.resumptionBasis), { kind: "condition-cleared" });
    equal(waiting.reviewUnit.callback.status, "acknowledged");
    equal(allows(waiting.reviewUnit, "accept"), true);
    equal(waiting.snapshotDigest === landed.snapshotDigest, false);

    const base = fixtureImplementationDecisionRequest(
      fixture,
      waiting,
      blocked.event.streamRevision,
      "accept",
      "fixture-decision-resumed",
    );
    const options = decisionOptions(at("12:17:00"), "a2a2a2a2-a2a2-4a2a-8a2a-a2a2a2a2a2a2");
    await rejects(
      IMPLEMENTATION_REVIEW_DECISION_TOOL.run(CODEX_TEST_HOST_RUNTIME, base, options),
      rejectedWith("resumption-missing"),
    );
    await rejects(
      IMPLEMENTATION_REVIEW_DECISION_TOOL.run(
        CODEX_TEST_HOST_RUNTIME,
        {
          ...base,
          resumption: {
            previousDecisionId: OTHER_DECISION_ID,
            basis: { kind: "condition-cleared" },
            summary: "错误的前一决定。",
          },
        },
        options,
      ),
      rejectedWith("resumption-previous-decision"),
    );
    await rejects(
      IMPLEMENTATION_REVIEW_DECISION_TOOL.run(
        CODEX_TEST_HOST_RUNTIME,
        {
          ...base,
          resumption: {
            previousDecisionId: blocked.decision.targetReviewDecisionId,
            basis: { kind: "decision-recorded", escalationEventId: OTHER_EVENT_ID },
            summary: "blocked 之后不能以用户决定续审。",
          },
        },
        options,
      ),
      rejectedWith("resumption-basis"),
    );
    const resumption = {
      previousDecisionId: blocked.decision.targetReviewDecisionId,
      basis: { kind: "condition-cleared" as const },
      summary: "外部依赖已恢复，可以继续评审。",
    };
    const accepted = await IMPLEMENTATION_REVIEW_DECISION_TOOL.run(
      CODEX_TEST_HOST_RUNTIME,
      { ...base, resumption },
      options,
    );
    equal(accepted.status, "committed");
    equal(accepted.target.phase, "accepted");
    equal(accepted.decision.decision, "accept");
    // 该夹具的 Demand 没有测试阶段：实现接受后直接进入完成预检。
    equal(accepted.next.frontier, "demand-completion-preflight");
    const replay = await IMPLEMENTATION_REVIEW_DECISION_TOOL.run(
      CODEX_TEST_HOST_RUNTIME,
      { ...base, resumption },
      options,
    );
    equal(replay.status, "idempotent");
    equal(replay.decision.targetReviewDecisionId, accepted.decision.targetReviewDecisionId);
    equal(replay.event.eventId, accepted.event.eventId);
    // 接受后的再决定：修订对得上，但目标已经不在待评审的 phase。
    await rejects(
      IMPLEMENTATION_REVIEW_DECISION_TOOL.run(
        CODEX_TEST_HOST_RUNTIME,
        {
          ...base,
          resumption,
          idempotencyKey: "fixture-decision-after-accept",
          expectedStreamRevision: accepted.event.streamRevision,
        },
        options,
      ),
      rejectedWith("target-phase"),
    );
  } finally {
    await cleanupControllerImplementationReviewDecisionServiceFixture(fixture);
  }
});

test("1.4.8：搁置着等使用者的结果把问题随评审单元带出，结束等待的决定必须带回答、再搁置不必；检查点名的锚点与决定所依的条目都要认得", async () => {
  const fixture = await createControllerImplementationReviewDecisionServiceFixture({
    requirementMarkdown: `${FIXTURE_REQUIREMENT_MARKDOWN}
## 可由 Controller 直接决定的事项

- 两个等价的参数名保留哪一个。
- 一条不影响结果的告警是否保留。
`,
  });
  try {
    const judgment = implementationReviewJudgmentWire("blocked");
    const [check] = judgment.independentChecks;
    const QUESTION = "保留旧的默认值，还是按新需求改掉？";
    const ANSWER = "保留旧的默认值。";

    // 检查点名的锚点不在任务包里、决定所依的条目不在需求里：拒绝，什么都没记。
    await rejects(
      decideFixtureImplementation(fixture, {
        ...judgment,
        idempotencyKey: "fixture-park-unknown-anchor",
        independentChecks: [{ ...check, anchorIds: ["planning-commit", "ac-9"] }],
      }),
      blockedBy("check-anchors", "$request.decision", "check-anchors:unknown-anchor:ac-9"),
    );
    await rejects(
      decideFixtureImplementation(fixture, {
        ...judgment,
        idempotencyKey: "fixture-park-unknown-item",
        delegatedItems: ["cd-2", "cd-3"],
      }),
      blockedBy("delegated-items", "$request.decision", "delegated-items:unknown-item:cd-3"),
    );

    // 搁置，等使用者回答：下一步是使用者的，前沿与工具（没有）照旧。
    const parked = await decideFixtureImplementation(
      fixture,
      {
        ...judgment,
        idempotencyKey: "fixture-park-user",
        independentChecks: [{ ...check, anchorIds: ["planning-commit"], establishedBy: "reading" }],
        waitingOn: { party: "user", question: QUESTION },
      },
      decisionOptions(at("12:15:00"), "b1b1b1b1-b1b1-4b1b-8b1b-b1b1b1b1b1b1"),
    );
    equal(parked.target.phase, "review-blocked");
    equal(parked.next.frontier, "implementation-review-blocked");
    equal(parked.next.owner, "user");
    equal(parked.next.suggestedTool, null);
    deepEqual(plain(parked.next.blockers), ["external-condition"]);
    // 变更之后重排的进度索引在"等使用者的事"里列出这个问题（从内存里的评审快照取，不另读盘）。
    const index = readFileSync(
      path.join(fixture.workspacePath, ".wakeflow-active", "index.md"),
      "utf8",
    );
    ok(index.includes(` · your answer: ${QUESTION}\n`), index);

    // 接手的 Controller 会话从评审单元读到使用者被问了什么，以及这条检查核的是哪个锚点、怎么得出的。
    const waiting = await inspectFixtureReview(fixture, fixture.targetTaskId, {
      clock: () => at("12:16:00"),
    });
    equal(waiting.reviewUnit.status, "review-blocked");
    deepEqual(plain(waiting.reviewUnit.currentDecision?.decision.waitingOn), {
      party: "user",
      question: QUESTION,
    });
    deepEqual(plain(waiting.reviewUnit.currentDecision?.decision.independentChecks), [
      { ...check, anchorIds: ["planning-commit"], establishedBy: "reading" },
    ]);
    deepEqual(plain(waiting.reviewUnit.resumptionBasis), { kind: "condition-cleared" });
    equal(allows(waiting.reviewUnit, "accept"), true);

    // 结束等待的决定不带使用者的回答：拒绝，原因说的就是缺什么。
    const resumed = (previousDecisionId: typeof parked.decision.targetReviewDecisionId) => ({
      previousDecisionId,
      basis: { kind: "condition-cleared" as const },
      summary: "使用者已经回答。",
    });
    await rejects(
      IMPLEMENTATION_REVIEW_DECISION_TOOL.run(
        CODEX_TEST_HOST_RUNTIME,
        {
          ...fixtureImplementationDecisionRequest(
            fixture,
            waiting,
            parked.event.streamRevision,
            "accept",
            "fixture-park-accept-without-answer",
          ),
          resumption: resumed(parked.decision.targetReviewDecisionId),
        },
        decisionOptions(at("12:17:00"), "b2b2b2b2-b2b2-4b2b-8b2b-b2b2b2b2b2b2"),
      ),
      blockedBy(
        "resumption-user-answer-missing",
        "$request.resumption",
        "resumption-user-answer-missing",
      ),
    );

    // 再搁置一次（使用者还没答）不要求回答。
    const parkedAgain = await IMPLEMENTATION_REVIEW_DECISION_TOOL.run(
      CODEX_TEST_HOST_RUNTIME,
      {
        ...fixtureImplementationDecisionRequest(
          fixture,
          waiting,
          parked.event.streamRevision,
          "blocked",
          "fixture-park-user-again",
        ),
        resumption: resumed(parked.decision.targetReviewDecisionId),
        waitingOn: { party: "user", question: QUESTION },
      },
      decisionOptions(at("12:18:00"), "b3b3b3b3-b3b3-4b3b-8b3b-b3b3b3b3b3b3"),
    );
    equal(parkedAgain.status, "committed");
    equal(parkedAgain.next.owner, "user");
    const stillWaiting = await inspectFixtureReview(fixture, fixture.targetTaskId, {
      clock: () => at("12:19:00"),
    });

    // 使用者答了，但还要等一个外部条件：回答记在这次续接上，搁置改为等条件，下一步回到 Controller。
    const awaitingCondition = await IMPLEMENTATION_REVIEW_DECISION_TOOL.run(
      CODEX_TEST_HOST_RUNTIME,
      {
        ...fixtureImplementationDecisionRequest(
          fixture,
          stillWaiting,
          parkedAgain.event.streamRevision,
          "blocked",
          "fixture-park-condition",
        ),
        resumption: {
          ...resumed(parkedAgain.decision.targetReviewDecisionId),
          basis: { kind: "condition-cleared", userAnswer: ANSWER },
        },
        waitingOn: { party: "condition" },
        delegatedItems: ["cd-1"],
      },
      decisionOptions(at("12:20:00"), "b4b4b4b4-b4b4-4b4b-8b4b-b4b4b4b4b4b4"),
    );
    equal(awaitingCondition.next.owner, "controller");
    const conditional = await inspectFixtureReview(fixture, fixture.targetTaskId, {
      clock: () => at("12:21:00"),
    });
    const current = conditional.reviewUnit.currentDecision?.decision;
    deepEqual(plain(current?.waitingOn), { party: "condition" });
    deepEqual(plain(current?.resumption?.basis), { kind: "condition-cleared", userAnswer: ANSWER });
    equal(current?.workType, "implementation");
    deepEqual(plain(current?.workType === "implementation" ? current.delegatedItems : null), [
      "cd-1",
    ]);
    // 前两次搁置在历史里，各带着当时的问题。
    deepEqual(
      conditional.reviewUnit.priorReviewHistory.map((entry) => plain(entry.decision.waitingOn)),
      [
        { party: "user", question: QUESTION },
        { party: "user", question: QUESTION },
      ],
    );

    // 现在等的是条件：接受不要求回答；依 cd-2 接受，条目记在决定上。
    const accepted = await IMPLEMENTATION_REVIEW_DECISION_TOOL.run(
      CODEX_TEST_HOST_RUNTIME,
      {
        ...fixtureImplementationDecisionRequest(
          fixture,
          conditional,
          awaitingCondition.event.streamRevision,
          "accept",
          "fixture-park-accepted",
        ),
        resumption: resumed(awaitingCondition.decision.targetReviewDecisionId),
        delegatedItems: ["cd-2"],
      },
      decisionOptions(at("12:22:00"), "b5b5b5b5-b5b5-4b5b-8b5b-b5b5b5b5b5b5"),
    );
    equal(accepted.target.phase, "accepted");
    // 这次接受没有检查点名锚点：第一次搁置时那条点名它的检查（同一份结果、读出来的、没有结论）仍然算数；
    // 决定依 cd-2，所以这一条不列给使用者。
    deepEqual(plain(accepted.acceptance), {
      anchors: [
        {
          anchorId: "planning-commit",
          criterion: "ac-1",
          conclusion: "unknown",
          basis: "controller-reading",
          grounds: ["cd-2"],
        },
      ],
      attention: {
        summary: "This accept leaves nothing in the record that needs the user's attention.",
        lines: [],
        omitted: 0,
      },
    });
    equal(Object.hasOwn(parked, "acceptance"), false);
    equal(Object.hasOwn(awaitingCondition, "acceptance"), false);
    const snapshot = await readControllerImplementationReviewDecisionServiceSnapshot(fixture);
    const target = snapshot.targets.find((entry) => entry.targetTaskId === fixture.targetTaskId);
    if (target?.status !== "review-decided") throw new Error("Expected a decided target.");
    const decision = target.reviewDecision;
    if (decision.kind !== "WakeflowControllerImplementationReviewDecision") {
      throw new Error("Expected an implementation decision.");
    }
    deepEqual(plain(decision.delegatedItems), ["cd-2"]);
    equal(Object.hasOwn(decision, "waitingOn"), false);
    deepEqual(plain(decision.resumption?.basis), { kind: "condition-cleared" });
  } finally {
    await cleanupControllerImplementationReviewDecisionServiceFixture(fixture);
  }
});

const WRITER_1_4_8 = Object.freeze({
  version: "1.4.8",
  manifestDigest: parseSha256Digest(`sha256:${"8".repeat(64)}`),
});

/** 一份报告说这个锚点"没跑"的结果，导入、目标会话结束，交回夹具与评审检查。 */
async function notRunReviewFixture(
  options: Parameters<typeof createDeliveryWorkspaceFixture>[0] = {},
) {
  const fixture = await createDeliveryWorkspaceFixture(options);
  try {
    await registerFixtureControllerWindow(fixture);
    const delivered = await deliverFixtureTarget(fixture);
    const evidence = await recordFixtureEvidence(fixture);
    const taskPackage = await loadFixtureTaskPackage(
      fixture,
      delivered.envelope.target.taskPackageId,
    );
    const reported = createImplementationTargetResultReportContentFixture(taskPackage, evidence);
    const imported = await importFixtureImplementationResult(fixture, delivered, {
      evidence,
      content: {
        ...reported,
        anchorResults: reported.anchorResults.map((entry) => ({
          ...entry,
          status: "not-run",
          observed: "No run of this anchor was made.",
        })),
      },
    });
    await landFixtureTargetCompletion(fixture, fixture.route);
    const inspection = await inspectFixtureReview(fixture, fixture.targetTaskId);
    return { fixture, imported, inspection };
  } catch (error: unknown) {
    await cleanupDeliveryWorkspaceFixture(fixture);
    throw error;
  }
}

test("1.4.8：接受的结果带着这次接受在记录里留下的——没跑的锚点没有凭据就列出一行，重放交回同样的一份；搁置不带", async () => {
  const { fixture, imported, inspection } = await notRunReviewFixture();
  try {
    const blocked = await IMPLEMENTATION_REVIEW_DECISION_TOOL.run(
      CODEX_TEST_HOST_RUNTIME,
      fixtureImplementationDecisionRequest(
        fixture,
        inspection,
        imported.event.streamRevision,
        "blocked",
        "fixture-not-run-blocked",
      ),
      decisionOptions(at("12:15:00"), "c1c1c1c1-c1c1-4c1c-8c1c-c1c1c1c1c1c1"),
    );
    equal(Object.hasOwn(blocked, "acceptance"), false);
    const waiting = await inspectFixtureReview(fixture, fixture.targetTaskId, {
      clock: () => at("12:16:00"),
    });
    const request = {
      ...fixtureImplementationDecisionRequest(
        fixture,
        waiting,
        blocked.event.streamRevision,
        "accept",
        "fixture-not-run-accept",
      ),
      resumption: {
        previousDecisionId: blocked.decision.targetReviewDecisionId,
        basis: { kind: "condition-cleared" as const },
        summary: "外部条件已满足。",
      },
    };
    // 写者戳说 1.4.8：没带新成员的这份决定读回来也"知道"判断事实，重放与落账算出同一份。
    const options = {
      ...decisionOptions(at("12:17:00"), "c2c2c2c2-c2c2-4c2c-8c2c-c2c2c2c2c2c2"),
      writer: WRITER_1_4_8,
    };
    const accepted = await IMPLEMENTATION_REVIEW_DECISION_TOOL.run(
      CODEX_TEST_HOST_RUNTIME,
      request,
      options,
    );
    equal(accepted.status, "committed");
    deepEqual(plain(accepted.acceptance), {
      anchors: [
        {
          anchorId: "planning-commit",
          criterion: "ac-1",
          conclusion: "unknown",
          basis: "none",
          grounds: [],
        },
      ],
      attention: {
        summary:
          "This accept leaves 1 thing in the record that needs the user's attention; completion lists those the Demand's outcome rests on:",
        lines: [
          "ac-1 (anchor `planning-commit`): counted as covered, but nothing checked it: the target reported it as not run, and no check of the Controller names it.",
        ],
        omitted: 0,
      },
    });
    const replay = await IMPLEMENTATION_REVIEW_DECISION_TOOL.run(
      CODEX_TEST_HOST_RUNTIME,
      request,
      options,
    );
    equal(replay.status, "idempotent");
    deepEqual(plain(replay.acceptance), plain(accepted.acceptance));
  } finally {
    await cleanupDeliveryWorkspaceFixture(fixture);
  }
});

test("1.4.8：搁置着等使用者的结果带着回答与交出去的条目接受——两项依据记在锚点上，没跑的锚点不再列给使用者", async () => {
  const { fixture, imported, inspection } = await notRunReviewFixture({
    requirementMarkdown: `${FIXTURE_REQUIREMENT_MARKDOWN}
## 可由 Controller 直接决定的事项

- 两个等价的参数名保留哪一个。
`,
  });
  try {
    const parked = await IMPLEMENTATION_REVIEW_DECISION_TOOL.run(
      CODEX_TEST_HOST_RUNTIME,
      {
        ...fixtureImplementationDecisionRequest(
          fixture,
          inspection,
          imported.event.streamRevision,
          "blocked",
          "fixture-not-run-park",
        ),
        waitingOn: { party: "user", question: "这个锚点不跑也接受吗？" },
      },
      decisionOptions(at("12:15:00"), "c3c3c3c3-c3c3-4c3c-8c3c-c3c3c3c3c3c3"),
    );
    const waiting = await inspectFixtureReview(fixture, fixture.targetTaskId, {
      clock: () => at("12:16:00"),
    });
    const accepted = await IMPLEMENTATION_REVIEW_DECISION_TOOL.run(
      CODEX_TEST_HOST_RUNTIME,
      {
        ...fixtureImplementationDecisionRequest(
          fixture,
          waiting,
          parked.event.streamRevision,
          "accept",
          "fixture-not-run-answered",
        ),
        resumption: {
          previousDecisionId: parked.decision.targetReviewDecisionId,
          basis: { kind: "condition-cleared", userAnswer: "接受，这次不跑。" },
          summary: "使用者已经回答。",
        },
        delegatedItems: ["cd-1"],
      },
      decisionOptions(at("12:17:00"), "c4c4c4c4-c4c4-4c4c-8c4c-c4c4c4c4c4c4"),
    );
    deepEqual(plain(accepted.acceptance), {
      anchors: [
        {
          anchorId: "planning-commit",
          criterion: "ac-1",
          conclusion: "unknown",
          basis: "none",
          grounds: ["cd-1", "user-answer"],
        },
      ],
      attention: {
        summary: "This accept leaves nothing in the record that needs the user's attention.",
        lines: [],
        omitted: 0,
      },
    });
  } finally {
    await cleanupDeliveryWorkspaceFixture(fixture);
  }
});

test("ADR-0029 决定 3：检查之后记下的证据不让决定作废——不带流修订的决定凭评审单元摘要按当前修订落账；给了过期修订仍被拒", async (t) => {
  const fixture = await createControllerImplementationReviewDecisionServiceFixture();
  try {
    // 检查之后 Controller 又记了一条自己的核对输出：流前进了，整条 Demand 的快照摘要变了，评审单元一个字没变。
    await recordFixtureEvidence(
      fixture,
      "artifacts/review/controller-check.txt",
      "controller check passed\n",
    );
    const after = await inspectFixtureReview(fixture, fixture.targetTaskId);
    equal(after.reviewUnit.reviewUnitDigest, fixture.inspection.reviewUnit.reviewUnitDigest);
    equal(after.snapshotDigest === fixture.inspection.snapshotDigest, false);
    ok(after.eventStream.streamRevision > fixture.inspection.eventStream.streamRevision);

    // 夹具里的请求带着记证据之前的流修订：给了修订就照旧核对。
    await rejects(
      decideFixtureImplementation(fixture, { idempotencyKey: "fixture-decision-stale-revision" }),
      rejectedWith("stream-revision", "concurrency-conflict"),
    );
    // 不带流修订：凭第一次检查时的评审单元摘要直接落账，不必再检查一遍。
    const { expectedStreamRevision: _observed, ...request } = fixture.decisionRequest;
    // Wakeflow 自己合成的那部分决定记录坏了（注入的 UUID 源交回的不是 UUIDv4）：不是 Controller 写的成员，
    // 是记录的前置条件，路径是指向那份状态的 $request.targetResultId，原因是读 UUID 源那一层的。
    await rejects(
      IMPLEMENTATION_REVIEW_DECISION_TOOL.run(
        CODEX_TEST_HOST_RUNTIME,
        { ...request, idempotencyKey: "fixture-decision-bad-uuid-source" },
        {
          ...decisionOptions(at("12:14:00"), "c5c5c5c5-c5c5-4c5c-8c5c-c5c5c5c5c5c5"),
          uuidFactory: () => "not-a-uuid",
        },
      ),
      refusedAs("precondition-failed", "record", "$request.targetResultId", "factory-result"),
    );
    const accepted = await IMPLEMENTATION_REVIEW_DECISION_TOOL.run(
      CODEX_TEST_HOST_RUNTIME,
      { ...request, idempotencyKey: "fixture-decision-after-evidence" },
      decisionOptions(at("12:15:00"), "c4c4c4c4-c4c4-4c4c-8c4c-c4c4c4c4c4c4"),
    );
    equal(accepted.status, "committed");
    equal(accepted.target.phase, "accepted");
    equal(accepted.event.streamRevision, after.eventStream.streamRevision + 1);
    // 结果里的 next 带着后续调用要用的标识（ADR-0029 决定 6）：不必为了它们再读一遍 status。
    deepEqual(plain(accepted.next.subject), {
      demandId: fixture.demandId,
      streamRevision: accepted.event.streamRevision,
    });
    // 同一个键与同一份请求体重放得到同一条记录。
    const replay = await IMPLEMENTATION_REVIEW_DECISION_TOOL.run(
      CODEX_TEST_HOST_RUNTIME,
      { ...request, idempotencyKey: "fixture-decision-after-evidence" },
      decisionOptions(at("12:15:00"), "c4c4c4c4-c4c4-4c4c-8c4c-c4c4c4c4c4c4"),
    );
    equal(replay.status, "idempotent");
    equal(replay.decision.targetReviewDecisionId, accepted.decision.targetReviewDecisionId);

    // Demand 上下文打不开时五个出口共用一张表（RC6a）：检查读到的 Config 不是规范字节是
    // config-authority 于 $config；Demand 自己的目录换成符号链接是 root-invalid/demand-root。
    const configPath = path.join(fixture.workspacePath, "wakeflow.config.json");
    const configText = readFileSync(configPath, "utf8");
    writeFileSync(configPath, `${configText}\n`);
    await rejects(
      inspectFixtureReview(fixture, fixture.targetTaskId),
      refusedAs("precondition-failed", "config-authority", "$config", "config"),
    );
    writeFileSync(configPath, configText);
    const demandRoot = path.join(
      fixture.workspacePath,
      ".wakeflow-active",
      "current",
      fixture.demandId,
    );
    renameSync(demandRoot, `${demandRoot}.aside`);
    symlinkSync(`${demandRoot}.aside`, demandRoot);
    await rejects(
      inspectFixtureReview(fixture, fixture.targetTaskId),
      refusedAs("root-invalid", "demand-root", "$request.demandId", "root"),
    );
    unlinkSync(demandRoot);
    renameSync(`${demandRoot}.aside`, demandRoot);

    // Ledger 根经各工具共用的打开法（主题 C 批 W，X6）：放置不在是 ledger-root-missing，打不开是
    // ledger-root（打开的错误在 causeReason），都在 $request.root——不再把 Agent 引去查 Demand 目录。
    const ledgerPath = path.join(fixture.fixtureRoot, "wakeflow-ledger");
    renameSync(ledgerPath, `${ledgerPath}.aside`);
    await rejects(inspectFixtureReview(fixture, fixture.targetTaskId), (error: unknown) => {
      if (!isWakeflowError(error)) return false;
      equal(
        `${error.code}/${error.reason}/${error.path}`,
        "precondition-failed/ledger-root-missing/$request.root",
      );
      return true;
    });
    renameSync(`${ledgerPath}.aside`, ledgerPath);
    // 配置快照读到的是目录；打开 Ledger 根之前它被换成了符号链接（两步之间没有别的文件操作，
    // 所以由打开它的那一次 `RootedDirectory.open` 之前的改名造出来）。
    const open = RootedDirectory.open;
    let armed = true;
    t.mock.method(RootedDirectory, "open", async (...args: Parameters<typeof open>) => {
      if (armed && args[1] === "$ledgerRoot") {
        armed = false;
        renameSync(ledgerPath, `${ledgerPath}.aside`);
        symlinkSync(`${ledgerPath}.aside`, ledgerPath);
      }
      return open.apply(RootedDirectory, args);
    });
    await rejects(
      inspectFixtureReview(fixture, fixture.targetTaskId),
      refusedAs("precondition-failed", "ledger-root", "$request.root", "root-symlink"),
    );
  } finally {
    await cleanupControllerImplementationReviewDecisionServiceFixture(fixture);
  }
});

test("rework 之后再投递、再导入形成新的评审单元并保留历史；escalate 附带升级事件，用户回答前不能续审", async () => {
  const fixture = await createControllerImplementationReviewDecisionServiceFixture();
  try {
    // 全部 passed 的 rework 在记录时就被拒：没有 failed 检查就没有整改项，投递投影也不会接受它（§13.119）。
    const passedOnly = implementationReviewJudgmentWire("rework");
    await rejects(
      decideFixtureImplementation(fixture, {
        ...passedOnly,
        independentChecks: [{ ...passedOnly.independentChecks[0], outcome: "passed" as const }],
        idempotencyKey: "fixture-decision-rework-passed-only",
      }),
      rejectedWith("rework-checks"),
    );
    // rework 不带 blockingReasons（那是 blocked 的字段）：Controller 自己写的决定成员错了是 invalid-request，
    // 路径就是请求里的那个字段（open-items G13；W，层次计划 §10.2），记录的规则在 causeReason。
    await rejects(
      decideFixtureImplementation(fixture, {
        ...implementationReviewJudgmentWire("rework"),
        blockingReasons: ["the environment is down"],
        idempotencyKey: "fixture-decision-rework-with-blocking-reasons",
      }),
      (error: unknown) => {
        if (!isWakeflowError(error)) return false;
        equal(error.code, "invalid-request");
        equal(error.reason, "review-decision");
        equal(error.path, "$request/blockingReasons");
        equal(error.toPublicDetails().causeReason, "schema");
        return true;
      },
    );
    const rework = await decideFixtureImplementation(fixture, {
      ...implementationReviewJudgmentWire("rework"),
      idempotencyKey: "fixture-decision-rework",
    });
    equal(rework.status, "committed");
    equal(rework.target.phase, "rework-requested");
    equal(Object.hasOwn(rework, "acceptance"), false);
    equal(rework.decision.callbackLanding, "unlanded");
    equal(rework.next.frontier, "implementation-delivery-planning");

    const redelivered = await deliverFixtureTarget(
      fixture,
      { idempotencyKey: "fixture-prepare-2", expectedStreamRevision: rework.event.streamRevision },
      2,
    );
    equal(redelivered.recorded.outcome.disposition, "accepted");
    // 返工投递已准备、目标已前进之后，重放同一决定仍回到第一次的结果与相位。
    const reworkReplay = await decideFixtureImplementation(fixture, {
      ...implementationReviewJudgmentWire("rework"),
      idempotencyKey: "fixture-decision-rework",
    });
    equal(reworkReplay.status, "idempotent");
    equal(reworkReplay.target.phase, "rework-requested");
    equal(reworkReplay.event.eventId, rework.event.eventId);
    // 导入前窗口声明已易主（例如被更高代际重取）：结果事件照常提交，清理既不否定它也不动别人的声明。
    const heldBefore = (await inspectWorkClaim(fixture.workspaceRoot, fixture.route.windowId))
      .claim;
    if (heldBefore === null) throw new Error("a delivered target must hold the window claim");
    await releaseWorkClaim(fixture.workspaceRoot, heldBefore);
    const foreign = createWorkClaim({
      claimId: createWakeflowDurableId("work-claim"),
      hostId: heldBefore.hostId,
      windowId: heldBefore.windowId,
      bindingId: heldBefore.bindingId,
      holder: { ...heldBefore.holder, generation: heldBefore.holder.generation + 1 },
      claimedAt: at("12:19:00"),
    });
    await takeWorkClaim(fixture.workspaceRoot, foreign);
    const reimported = await importFixtureImplementationResult(fixture, redelivered, {
      idempotencyKey: "fixture-import-2",
      evidence: fixture.evidence,
      reportedAt: at("12:20:00"),
    });
    equal(reimported.status, "committed");
    equal(
      (await inspectWorkClaim(fixture.workspaceRoot, fixture.route.windowId)).claim?.claimId,
      foreign.claimId,
      "a foreign claim survives the import cleanup",
    );
    equal(reimported.callback.permit.generation, 1);
    equal(reimported.callback.callbackId === fixture.imported.callback.callbackId, false);
    const before = await inspectFixtureReview(fixture, fixture.targetTaskId, {
      clock: () => at("12:20:30"),
    });
    equal(before.reviewUnit.status, "reported");
    equal(
      before.reviewUnit.targetCompletion.status,
      "pending",
      "the Stop record of the first result does not count for the second",
    );
    equal(before.reviewUnit.priorReviewHistory.length, 1);
    equal(before.reviewUnit.priorReviewHistory[0]?.decision.decision, "rework");
    equal(allows(before.reviewUnit, "accept"), false);
    await landFixtureTargetCompletion(fixture, fixture.route, at("12:21:00"), "turn-complete");
    const inspection = await inspectFixtureReview(fixture, fixture.targetTaskId, {
      clock: () => at("12:22:00"),
    });
    const completion = inspection.reviewUnit.targetCompletion;
    equal(completion.status, "confirmed");
    if (completion.status === "confirmed") equal(completion.event, "turn-complete");
    equal(allows(inspection.reviewUnit, "accept"), true);

    // 升级是 Controller 写的决定成员：写坏了（这里是不规范的 NFC 文本）与别的成员一样是
    // invalid-request/review-decision，路径是请求里的那个字段，规则在 causeReason。
    const malformed = fixtureImplementationDecisionRequest(
      fixture,
      inspection,
      reimported.event.streamRevision,
      "escalate",
      "fixture-decision-escalate-malformed",
    );
    if (malformed.escalation === undefined) throw new Error("escalate carries an escalation");
    await rejects(
      IMPLEMENTATION_REVIEW_DECISION_TOOL.run(
        CODEX_TEST_HOST_RUNTIME,
        { ...malformed, escalation: { ...malformed.escalation, issue: "Café checkout" } },
        decisionOptions(at("12:22:30"), "e3e3e3e3-e3e3-4e3e-8e3e-e3e3e3e3e3e3"),
      ),
      (error: unknown) => {
        if (!isWakeflowError(error)) return false;
        equal(error.code, "invalid-request");
        equal(error.reason, "review-decision");
        equal(error.path, "$request/escalation/issue");
        equal(error.toPublicDetails().causeReason, "text");
        return true;
      },
    );

    const escalated = await IMPLEMENTATION_REVIEW_DECISION_TOOL.run(
      CODEX_TEST_HOST_RUNTIME,
      fixtureImplementationDecisionRequest(
        fixture,
        inspection,
        reimported.event.streamRevision,
        "escalate",
        "fixture-decision-escalate",
      ),
      decisionOptions(at("12:23:00"), "e2e2e2e2-e2e2-4e2e-8e2e-e2e2e2e2e2e2"),
    );
    equal(escalated.status, "committed");
    equal(escalated.target.phase, "escalated");
    equal(escalated.next.owner, "user");
    const escalationEventId = escalated.attached.escalationEventId;
    if (escalationEventId === null) throw new Error("escalate must attach the escalation event");
    const awaiting = await inspectFixtureReview(fixture, fixture.targetTaskId, {
      clock: () => at("12:24:00"),
    });
    equal(awaiting.reviewUnit.status, "escalated");
    deepEqual(plain(awaiting.reviewUnit.resumptionBasis), {
      kind: "decision-recorded",
      escalationEventId,
      answered: false,
    });
    deepEqual(plain(awaiting.reviewUnit.allowedDecisions), []);
    await rejects(
      IMPLEMENTATION_REVIEW_DECISION_TOOL.run(
        CODEX_TEST_HOST_RUNTIME,
        {
          ...fixtureImplementationDecisionRequest(
            fixture,
            awaiting,
            await currentFixtureStreamRevision(fixture),
            "accept",
            "fixture-decision-after-escalate",
          ),
          resumption: {
            previousDecisionId: escalated.decision.targetReviewDecisionId,
            basis: { kind: "decision-recorded", escalationEventId },
            summary: "用户尚未回答。",
          },
        },
        decisionOptions(at("12:25:00"), "e3e3e3e3-e3e3-4e3e-8e3e-e3e3e3e3e3e3"),
      ),
      rejectedWith("awaiting-decision"),
    );
    await withFixtureDemandRoot(fixture, async (root) => {
      const { aggregate } = await new DemandEventSourcingRepository(root).audit();
      equal(aggregate.state.awaitingDecision?.escalationEventId, escalationEventId);
      const target = aggregate.state.targetTasks.find(
        (entry) => entry.targetTaskId === fixture.targetTaskId,
      );
      equal(target?.phase, "escalated");
      equal(aggregate.streamRevision, escalated.event.streamRevision + 1, "decided + escalation");
    });
  } finally {
    await cleanupControllerImplementationReviewDecisionServiceFixture(fixture);
  }
});

test("needs-review 结果在 Controller 把每个锚点绑到本 Demand 托管证据后可直接 accept；绑定缺失或锚点不在包内被拒（§13.121 D7）", async () => {
  const workspace = await createDeliveryWorkspaceFixture();
  try {
    const controllerRoute = await registerFixtureControllerWindow(workspace);
    const delivered = await deliverFixtureTarget(workspace);
    const evidence = await recordFixtureEvidence(workspace);
    const taskPackage = await loadFixtureTaskPackage(
      workspace,
      delivered.envelope.target.taskPackageId,
    );
    const anchorIds = taskPackage.acceptanceAnchors.map((anchor) => anchor.anchorId);
    const needsReview = {
      ...createImplementationTargetResultReportContentFixture(taskPackage, evidence),
      outcome: "needs-review" as const,
      anchorEvidence: [],
      evidenceLocators: [],
    };
    const imported = await importFixtureImplementationResult(workspace, delivered, {
      evidence,
      content: needsReview,
    });
    await landFixtureTargetCompletion(workspace, workspace.route);
    const inspection = await inspectFixtureReview(workspace, workspace.targetTaskId);
    // 本 Demand 已有托管证据：评审单元把 accept 列进允许集，绑定在记录时核对。
    deepEqual(inspection.reviewUnit.allowedDecisions, ["accept", "rework", "blocked", "escalate"]);
    const fixture = Object.freeze({
      ...workspace,
      controllerRoute,
      delivered,
      envelope: delivered.envelope,
      evidence,
      imported,
      inspection,
      reviewSnapshot: await readControllerImplementationReviewDecisionServiceSnapshot(workspace),
      decisionRequest: fixtureImplementationDecisionRequest(
        workspace,
        inspection,
        imported.event.streamRevision,
      ),
    });
    await rejects(
      decideFixtureImplementation(fixture, {
        idempotencyKey: "fixture-accept-needs-review-unbound",
      }),
      rejectedWith("anchor-evidence"),
    );
    await rejects(
      decideFixtureImplementation(fixture, {
        idempotencyKey: "fixture-accept-needs-review-wrong-anchor",
        anchorEvidence: [{ anchorId: "ac-not-in-package", evidenceIds: [evidence.evidenceId] }],
      }),
      rejectedWith("anchor-evidence"),
    );
    const [firstAnchor, ...restAnchors] = anchorIds;
    if (firstAnchor === undefined) throw new Error("fixture task package has no anchors");
    const accepted = await decideFixtureImplementation(fixture, {
      idempotencyKey: "fixture-accept-needs-review-bound",
      anchorEvidence: [
        { anchorId: firstAnchor, evidenceIds: [evidence.evidenceId] },
        ...restAnchors.map((anchorId) => ({
          anchorId,
          evidenceIds: [evidence.evidenceId] as [typeof evidence.evidenceId],
        })),
      ],
    });
    equal(accepted.status, "committed");
    equal(accepted.decision.decision, "accept");
    equal(accepted.target.phase, "accepted");
  } finally {
    await cleanupDeliveryWorkspaceFixture(workspace);
  }
});

/** summary 档的任务包；拿到 full 档说明服务没有按 `detail` 换包。 */
function summaryTaskPackage(result: Readonly<TargetResultReviewInspectionResult>) {
  const taskPackage = result.reviewUnit.taskPackage;
  if (!("detail" in taskPackage)) {
    throw new Error("expected a summary task package");
  }
  return taskPackage;
}

/** full 档测试任务包的合同步骤 id；summary 的 `testStepIds` 必须与之一致。 */
function fullTestStepIds(result: Readonly<TargetResultReviewInspectionResult>): readonly string[] {
  const taskPackage = result.reviewUnit.taskPackage;
  if (!("testContract" in taskPackage)) {
    throw new Error("expected a full test task package");
  }
  return taskPackage.testContract.steps.map((step) => step.stepId);
}

/** 去掉随 `detail` 变化的两处（顶层 `detail` 与任务包）后的结果，用来证明其余字段逐字相同。 */
function detailInvariantPart(result: Readonly<TargetResultReviewInspectionResult>) {
  const { detail: _detail, reviewUnit, ...rest } = result;
  const { taskPackage: _taskPackage, ...unit } = reviewUnit;
  return plain({ ...rest, reviewUnit: unit });
}

test("inspect detail=summary：实现目标的任务包收成身份、目标与锚点，digest 与其余字段同 full，体积更小", async () => {
  const fixture = await createControllerImplementationReviewDecisionServiceFixture();
  try {
    const full = fixture.inspection;
    equal(full.detail, "full");
    equal("detail" in full.reviewUnit.taskPackage, false);
    const summary = await inspectFixtureReview(
      fixture,
      fixture.targetTaskId,
      { clock: () => REVIEW_INSPECTED_AT },
      { detail: "summary" },
    );
    equal(summary.detail, "summary");
    const fullPackage = full.reviewUnit.taskPackage;
    deepEqual(plain(summaryTaskPackage(summary)), {
      detail: "summary",
      taskPackageId: fullPackage.taskPackageId,
      workType: "implementation",
      objective: fullPackage.objective,
      acceptanceAnchors: fullPackage.acceptanceAnchors.map(({ anchorId, claim }) => ({
        anchorId,
        claim,
      })),
      testStepIds: null,
    });
    equal(summary.snapshotDigest, full.snapshotDigest);
    equal(summary.reviewUnit.reviewUnitDigest, full.reviewUnit.reviewUnitDigest);
    deepEqual(detailInvariantPart(summary), detailInvariantPart(full));
    ok(JSON.stringify(summary).length < JSON.stringify(full).length);
    const explicitFull = await inspectFixtureReview(
      fixture,
      fixture.targetTaskId,
      { clock: () => REVIEW_INSPECTED_AT },
      { detail: "full" },
    );
    deepEqual(plain(explicitFull), plain(full));
  } finally {
    await cleanupDeliveryWorkspaceFixture(fixture);
  }
});

test("inspect detail=summary：测试目标的任务包带合同步骤 id，逐步表与允许集合不变", async () => {
  const fixture = await createControllerTestReviewDecisionServiceFixture();
  try {
    const full = fixture.testInspection;
    const summary = await inspectFixtureReview(
      fixture,
      fixture.testTargetTaskId,
      { clock: () => TEST_REVIEW_INSPECTED_AT },
      { detail: "summary" },
    );
    const taskPackage = summaryTaskPackage(summary);
    equal(taskPackage.workType, "test");
    deepEqual(taskPackage.testStepIds, fullTestStepIds(full));
    ok(taskPackage.testStepIds !== null && taskPackage.testStepIds.length > 0);
    deepEqual(detailInvariantPart(summary), detailInvariantPart(full));
    ok(JSON.stringify(summary).length < JSON.stringify(full).length);
  } finally {
    await cleanupDeliveryWorkspaceFixture(fixture);
  }
});
