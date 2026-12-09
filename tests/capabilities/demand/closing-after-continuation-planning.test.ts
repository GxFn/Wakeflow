import { deepEqual, equal } from "node:assert/strict";
import { chmodSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { test } from "node:test";

import { COMPLETE_DEMAND_TOOL } from "../../../src/capabilities/demand/tool.js";
import { STATUS_TOOL } from "../../../src/capabilities/observation/tool.js";
import { IMPLEMENTATION_REVIEW_DECISION_TOOL } from "../../../src/capabilities/result-review/tool.js";
import { PLAN_TARGET_TASK_TOOL } from "../../../src/capabilities/tasking/tool.js";
import { renderDeterministicJsonDocument } from "../../../src/foundation/data/deterministic-json-document.js";
import { parseUtcInstant, type UtcInstant } from "../../../src/foundation/time/utc-instant.js";
import { deliverFixtureTarget } from "../../governance/delivery/delivery-workspace.fixture.js";
import {
  cleanupAcceptedDemandCompletionWorkspaceFixture,
  createAcceptedDemandCompletionWorkspaceFixture,
} from "../../governance/lifecycle/demand-completion-service.fixture.js";
import {
  currentFixtureStreamRevision,
  fixtureImplementationDecisionRequest,
  importFixtureImplementationResult,
  inspectFixtureReview,
  landFixtureTargetCompletion,
} from "../../governance/review/controller-implementation-review-decision-service.fixture.js";
import {
  PLANNING_REPOSITORY_ID,
  PLANNING_REQUIREMENT_ID,
  PLANNING_WINDOW_ID,
} from "../../governance/tasking/target-task-planning-service.fixture.js";
import { useDisposableDurability } from "../../support/disposable-durability.js";
import { CODEX_TEST_HOST_RUNTIME } from "../../support/host-runtimes.js";
import {
  cancel,
  complete,
  continueDemand,
  type Fixture,
  manifestFile,
  previewCancel,
} from "./closing-after-continuation.fixture.js";

useDisposableDurability();

/**
 * 2 级（能力）：续接过的 Demand 再收尾之前先要规划（1.4.12 批 E2a，L10 G1、D1、DE2）。每件事都经公共工具：
 *
 * - 续接之后 `next` 点名实现任务的规划，完成的预览与一次调用的应用都以 `route:implementation-task-planning` 挡住，
 *   预览的 `next` 点名那个前沿；规划、投递、接受之后完成成立。
 * - 上一份归档清单坏了（Schema 不对、读不完的 JSON、摘要不对）：完成与取消的预览报出那一份与原因，完成与取消照样成立。
 * - 续接之后那一轮的结果先搁置等使用者、再带着回答接受：第二次完成数到这个回答，下一次续接后的取消不再数它。
 *
 * 与 `closing-after-continuation.test.ts` 分开放，是为了两个文件各自留在 2 级的单文件预算里。
 */

type Damage = "schema" | "digest" | "truncated";

/**
 * 改写一份归档清单（清单是确定性 JSON；文件可能是只读的，写完放回原来的权限位）：Schema 不对、摘要不对，或截断成
 * 读不完的 JSON。
 */
function damageManifest(
  fixture: Fixture,
  archiveRef: string,
  damage: Damage,
  original: Readonly<Record<string, unknown>>,
): void {
  const file = manifestFile(fixture, archiveRef);
  const mode = statSync(file).mode & 0o777;
  const damaged =
    damage === "truncated"
      ? '{"kind":'
      : renderDeterministicJsonDocument(
          damage === "schema"
            ? { ...original, schemaVersion: 99 }
            : { ...original, manifestDigest: `sha256:${"0".repeat(64)}` },
          "$manifest",
        );
  chmodSync(file, 0o600);
  writeFileSync(file, damaged);
  chmodSync(file, mode);
}

function manifestOf(fixture: Fixture, archiveRef: string): Readonly<Record<string, unknown>> {
  return JSON.parse(readFileSync(manifestFile(fixture, archiveRef), "utf8")) as Readonly<
    Record<string, unknown>
  >;
}

function at(time: string): UtcInstant {
  return parseUtcInstant(`2026-08-29T${time}.000Z`);
}

/**
 * 续接之后的一轮（与 `service.test.ts` 和场景链同一种写法）：规划新的实现目标、投递、导入、目标会话结束本轮，结果先
 * 搁置等使用者回答，再带着回答接受。
 */
async function planDeliverAccept(fixture: Fixture): Promise<void> {
  const planned = await PLAN_TARGET_TASK_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
    root: fixture.workspacePath,
    demandId: fixture.demandId,
    idempotencyKey: "closing-continuation-plan",
    expectedStreamRevision: await currentFixtureStreamRevision(fixture),
    taskPackage: {
      assignment: { repositoryId: PLANNING_REPOSITORY_ID, windowId: PLANNING_WINDOW_ID },
      workType: "implementation",
      objective: "Tighten the focused checks.",
      confirmedContext: ["The Demand was reopened from its archive."],
      selectedAuthorityMemberRefs: [
        `requirements/${PLANNING_REQUIREMENT_ID}/requirement.md`,
        `requirements/${PLANNING_REQUIREMENT_ID}/landing.md`,
      ],
      boundaries: { inScope: ["checks"], outOfScope: ["delivery"], forbidden: ["host sends"] },
      completionExpectations: ["The focused checks pass."],
      commitExpectation: "leave-uncommitted",
      acceptanceAnchors: [
        {
          anchorId: "tightened",
          claim: "The focused checks are tighter.",
          probe: "Run the focused checks.",
          expected: "They pass.",
          requirementRef: {
            recordDigest: fixture.recordDigest,
            sectionAnchor: "acceptance-criteria",
            itemId: "ac-1",
          },
        },
      ],
      lineage: { kind: "continuation", continuesTargetTaskId: fixture.targetTaskId },
      sectionAnchors: [],
    },
  });
  if (planned.status !== "committed") throw new Error(planned.status);
  const targetTaskId = planned.targetTask.targetTaskId;
  const delivered = await deliverFixtureTarget(
    fixture,
    {
      idempotencyKey: "closing-continuation-prepare",
      expectedStreamRevision: await currentFixtureStreamRevision(fixture),
      targetTaskId,
    },
    2,
  );
  const imported = await importFixtureImplementationResult(fixture, delivered, {
    idempotencyKey: "closing-continuation-import",
    evidence: fixture.evidence,
    reportedAt: at("12:40:00"),
  });
  await landFixtureTargetCompletion(fixture, fixture.route, at("12:41:00"));
  const inspection = await inspectFixtureReview(fixture, targetTaskId, {
    clock: () => at("12:42:00"),
  });
  const parked = await IMPLEMENTATION_REVIEW_DECISION_TOOL.run(
    CODEX_TEST_HOST_RUNTIME,
    {
      ...fixtureImplementationDecisionRequest(
        fixture,
        inspection,
        imported.event.streamRevision,
        "blocked",
        "closing-continuation-park",
      ),
      waitingOn: { party: "user", question: "Ship the tighter checks now?" },
    },
    { clock: () => at("12:43:00"), uuidFactory: () => "c3c3c3c3-c3c3-4c3c-8c3c-c3c3c3c3c3c3" },
  );
  const waiting = await inspectFixtureReview(fixture, targetTaskId, {
    clock: () => at("12:44:00"),
  });
  const accepted = await IMPLEMENTATION_REVIEW_DECISION_TOOL.run(
    CODEX_TEST_HOST_RUNTIME,
    {
      ...fixtureImplementationDecisionRequest(
        fixture,
        waiting,
        parked.event.streamRevision,
        "accept",
        "closing-continuation-accept",
      ),
      resumption: {
        previousDecisionId: parked.decision.targetReviewDecisionId,
        basis: { kind: "condition-cleared", userAnswer: "Yes, ship them." },
        summary: "The user answered.",
      },
    },
    { clock: () => at("12:45:00"), uuidFactory: () => "c4c4c4c4-c4c4-4c4c-8c4c-c4c4c4c4c4c4" },
  );
  equal(accepted.target.phase, "accepted");
}

test("续接之后先要规划：next 点名规划，完成被 route:implementation-task-planning 挡住；上一份归档清单坏了（三种损坏，读不完的 JSON 算 Schema 不对）预览报出它；规划、投递、搁置等使用者、带着回答接受之后完成照样成立并数到那个回答，再续接一次取消也成立、不再数它，各报出坏的那一份", async (t) => {
  const fixture = await createAcceptedDemandCompletionWorkspaceFixture();
  t.after(() => cleanupAcceptedDemandCompletionWorkspaceFixture(fixture));
  const root = fixture.workspacePath;
  const demandId = fixture.demandId;
  const issue = (damage: Damage) =>
    `archive-manifest-${damage === "truncated" ? "schema" : damage}`;
  const planning = ["route:implementation-task-planning"];

  const first = await complete(fixture);
  const firstRef = first.archive.archiveRef;
  const firstManifest = manifestOf(fixture, firstRef);
  const continued = await continueDemand(fixture);
  equal(continued.next.frontier, "implementation-task-planning");
  const status = await STATUS_TOOL.run(CODEX_TEST_HOST_RUNTIME, { root, demandId });
  equal(status.next.frontier, "implementation-task-planning");

  for (const damage of ["schema", "truncated", "digest"] as const) {
    damageManifest(fixture, firstRef, damage, firstManifest);
    const preview = await COMPLETE_DEMAND_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
      root,
      mode: "preview",
      demandId,
    });
    if (preview.kind !== "WakeflowDemandCompletionPreview") throw new Error(preview.kind);
    deepEqual(
      [preview.status, [...preview.blockers], preview.planDigest],
      ["blocked", planning, null],
    );
    // 只被路由挡下的预览点名那个前沿：此刻要做的一步就是它。
    deepEqual(
      [preview.next.frontier, preview.next.owner, preview.next.suggestedTool],
      ["implementation-task-planning", "controller", "wakeflow_plan_target_task"],
    );
    deepEqual({ ...preview.earlierArchive }, { archiveRef: firstRef, issue: issue(damage) });
    const cancelPreview = await previewCancel(fixture);
    deepEqual([cancelPreview.status, [...cancelPreview.blockers]], ["ready", []], damage);
    deepEqual({ ...cancelPreview.earlierArchive }, { archiveRef: firstRef, issue: issue(damage) });
  }
  // 一次调用的应用交回同一个阻塞项，不再被聚合以 decision-rejected 拒绝。
  const oneCall = await COMPLETE_DEMAND_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
    root,
    mode: "apply",
    demandId,
  });
  if (oneCall.kind !== "WakeflowDemandCompletionPreview") throw new Error(oneCall.kind);
  deepEqual([...oneCall.blockers], planning);

  await planDeliverAccept(fixture);
  const second = await complete(fixture);
  equal(second.disposition, "completed");
  deepEqual({ ...second.earlierArchive }, { archiveRef: firstRef, issue: issue("digest") });
  // 搁置时等的是使用者，接受带着他的回答：这一次收尾数到它。
  equal(second.attention.answersRecorded, 1);

  // 再续接一次，这次坏的是刚才那一份：取消照样成立并报出它；上一次收尾报过的回答不再算。
  const secondManifest = manifestOf(fixture, second.archive.archiveRef);
  await continueDemand(fixture);
  damageManifest(fixture, second.archive.archiveRef, "schema", secondManifest);
  const cancelled = await cancel(fixture);
  equal(cancelled.disposition, "cancelled");
  deepEqual(
    { ...cancelled.earlierArchive },
    { archiveRef: second.archive.archiveRef, issue: issue("schema") },
  );
  equal(cancelled.attention.answersRecorded, 0);
});
