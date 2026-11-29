import { deepEqual, equal, rejects } from "node:assert/strict";
import path from "node:path";
import { test } from "node:test";
import { parseWakeflowDurableIdOfKind } from "../../../src/contracts/identity/wakeflow-durable-id.js";
import { computeCanonicalJsonSha256Digest } from "../../../src/foundation/crypto/canonical-json-sha256.js";
import { parseSha256Digest } from "../../../src/foundation/crypto/sha256.js";
import { RootedDirectory } from "../../../src/foundation/filesystem/rooted-directory.js";
import { executeDemandEventSourcingCommand } from "../../../src/governance/demand/event-sourcing/demand-event-sourcing-command-handler.js";
import { DemandEventSourcingRepository } from "../../../src/governance/demand/event-sourcing/demand-event-sourcing-repository.js";
import { inspectDemandEventSourcingRootInventory } from "../../../src/governance/demand/event-sourcing/demand-event-sourcing-root-inventory.js";
import { demandFinalRootRef } from "../../../src/kernel/layout.js";
import { TaskPackageProjectionStore } from "../../../src/governance/demand/task-package-projection-store.js";
import { isWakeflowError } from "../../../src/kernel/error.js";
import { deriveDemandCommitId, deriveDurableId } from "../../../src/kernel/ids.js";
import {
  cleanupTargetTaskPlanningWorkspaceFixture,
  createTargetTaskPlanningWorkspaceFixture,
  PLANNING_RECORDED_AT,
  PLANNING_REPOSITORY_ID,
  PLANNING_WINDOW_ID,
  planFixtureTargetTask,
  type TargetTaskPlanningWorkspaceFixture,
} from "../../governance/tasking/target-task-planning-service.fixture.js";
import {
  cleanupTestTaskPlanningWorkspaceFixture,
  createTestTaskPackageRequestFixture,
  createTestTaskPlanningWorkspaceFixture,
  planFixtureTestTask,
} from "../../governance/tasking/test-task-planning.fixture.js";
import { useDisposableDurability } from "../../support/disposable-durability.js";
import { damageCommitAfterNextAppend } from "../demand/commit-damage.fixture.js";

useDisposableDurability();

/**
 * tasking 切片效果：一次追加、同键重放、同键异请求、过期修订、私有路径、非法键；提交之后快照重建不出
 * 时的公开回答（G17）；
 * 发明的锚点、错误的记录摘要、未知章节锚点与错误拓扑被拒；replacement 让旧目标
 * superseded；需求包要求用户审阅时缺确认被拒、带确认写入包；test 任务包由测试合同
 * 与派生的窗口、环境、基线构成，第二个未终结测试目标与错误谱系被拒。
 */

async function withDemandRoot<Result>(
  fixture: Readonly<TargetTaskPlanningWorkspaceFixture>,
  use: (root: RootedDirectory) => Promise<Result>,
): Promise<Result> {
  const root = await RootedDirectory.open(
    path.join(fixture.workspacePath, ...demandFinalRootRef(fixture.request.demandId).split("/")),
  );
  try {
    return await use(root);
  } finally {
    await root.close();
  }
}

async function commitCount(fixture: Readonly<TargetTaskPlanningWorkspaceFixture>): Promise<number> {
  return withDemandRoot(
    fixture,
    async (root) => (await inspectDemandEventSourcingRootInventory(root)).commitCount,
  );
}

function implementationDraft(fixture: Readonly<TargetTaskPlanningWorkspaceFixture>) {
  const taskPackage = fixture.request.taskPackage;
  if (taskPackage.workType !== "implementation")
    throw new Error("Expected an implementation draft.");
  return taskPackage;
}

function rejectedWith(reason: string, code = "precondition-failed") {
  return (error: unknown) =>
    isWakeflowError(error) && error.code === code && error.reason === reason;
}

async function loadPackage(
  fixture: Readonly<TargetTaskPlanningWorkspaceFixture>,
  taskPackageId: string,
  digest: string,
) {
  return withDemandRoot(
    fixture,
    async (root) =>
      (
        await new TaskPackageProjectionStore(root).load(
          parseWakeflowDurableIdOfKind(taskPackageId, "task-package"),
          { expectedTaskPackageDigest: parseSha256Digest(digest) },
        )
      ).taskPackage,
  );
}

test("plan_target_task 一次调用追加规划事件并返回 next；重放、异请求、过期修订、隐私各有结局", async () => {
  const fixture = await createTargetTaskPlanningWorkspaceFixture();
  try {
    const before = await commitCount(fixture);
    await rejects(
      planFixtureTargetTask(fixture, {
        idempotencyKey: "plan-stale",
        // 给了就照旧核对：不是当前修订即拒绝。
        expectedStreamRevision: before + 1,
      }),
      (error: unknown) =>
        isWakeflowError(error) &&
        error.code === "concurrency-conflict" &&
        error.path === "$request.expectedStreamRevision",
    );
    const committed = await planFixtureTargetTask(fixture);
    equal(committed.status, "committed");
    equal(committed.event.streamRevision, before + 1);
    equal(committed.targetTask.phase, "planned");
    if (committed.targetTask.workType !== "implementation")
      throw new Error("expected implementation");
    equal(committed.targetTask.lineage, null);
    equal(committed.taskPackageProjection.disposition, "created");
    equal(committed.next.frontier, "implementation-delivery-planning");
    equal(committed.next.suggestedTool, "wakeflow_prepare_delivery");
    equal(JSON.stringify(committed).includes(fixture.workspacePath), false);
    equal(await commitCount(fixture), before + 1);

    const replayed = await planFixtureTargetTask(fixture);
    equal(replayed.status, "idempotent");
    equal(replayed.event.eventId, committed.event.eventId);
    equal(replayed.taskPackageProjection.disposition, "current");

    const draft = implementationDraft(fixture);
    await rejects(
      planFixtureTargetTask(fixture, { taskPackage: { ...draft, objective: "改了目标" } }),
      rejectedWith("request-digest", "idempotency-mismatch"),
    );
    await rejects(
      planFixtureTargetTask(fixture, {
        idempotencyKey: "plan-private",
        expectedStreamRevision: before + 1,
        taskPackage: { ...draft, objective: `见 ${fixture.workspacePath}/notes.md` },
      }),
      (error: unknown) => isWakeflowError(error) && error.code === "privacy-violation",
    );
    await rejects(
      planFixtureTargetTask(fixture, { idempotencyKey: "bad key!" }),
      (error: unknown) => isWakeflowError(error) && error.code === "invalid-request",
    );
    // 任务包内部对不上的地方连同它在包里的位置一起交回（1.4.3 的 tmux 一轮）。
    const firstAnchor = draft.acceptanceAnchors[0];
    if (firstAnchor === undefined) throw new Error("the fixture draft has no anchor");
    // 给当前修订：过期修订先于任务包校验被拒（A1）。
    await rejects(
      planFixtureTargetTask(fixture, {
        idempotencyKey: "plan-duplicate-anchor",
        expectedStreamRevision: before + 1,
        taskPackage: { ...draft, acceptanceAnchors: [firstAnchor, firstAnchor] },
      }),
      (error: unknown) =>
        isWakeflowError(error) &&
        error.code === "invalid-request" &&
        error.reason === "task-package" &&
        error.path === "$request.taskPackage/acceptanceAnchors/1/anchorId",
    );
    equal(await commitCount(fixture), before + 1);
  } finally {
    await cleanupTargetTaskPlanningWorkspaceFixture(fixture);
  }
});

/** 绕过工具直接追加一次升级：它推进事件流，也可以把一个幂等键绑在一条不是规划的提交上。 */
async function escalateBehind(
  fixture: Readonly<TargetTaskPlanningWorkspaceFixture>,
  targetTaskId: string,
  idempotency: Readonly<{ key: string; request: Readonly<Record<string, unknown>> }>,
): Promise<void> {
  const demandId = fixture.request.demandId;
  await withDemandRoot(fixture, async (root) => {
    const repository = new DemandEventSourcingRepository(root);
    const loaded = await repository.load();
    if (loaded === null) throw new Error("Expected a loaded aggregate.");
    await executeDemandEventSourcingCommand(
      repository,
      {
        commandType: "lifecycle.escalate-demand",
        commandVersion: 1,
        demandId,
        eventId: deriveDurableId("demand-event", "tasking-test-escalation", demandId),
        recordedAt: PLANNING_RECORDED_AT,
        escalation: {
          issue: "The planned target leaves an open question.",
          requirementRefs: [],
          evidence: [],
          options: [
            { option: "Plan it as is", impact: "One target." },
            { option: "Split it", impact: "Two targets." },
          ],
          recommendation: "Plan it as is.",
          source: {
            kind: "review-decision",
            targetTaskId: parseWakeflowDurableIdOfKind(targetTaskId, "target-task"),
            targetReviewDecisionId: parseWakeflowDurableIdOfKind(
              `target-review-decision_${"1".repeat(8)}-1111-4111-8111-${"1".repeat(12)}`,
              "target-review-decision",
            ),
            decisionDigest: parseSha256Digest(`sha256:${"1".repeat(64)}`),
          },
        },
      },
      {
        commitId: deriveDemandCommitId(demandId, idempotency.key),
        expectedStreamRevision: loaded.aggregate.streamRevision,
        idempotency: {
          key: idempotency.key,
          requestDigest: computeCanonicalJsonSha256Digest(idempotency.request),
        },
      },
    );
  });
}

test("追加外壳（主题 C 批 A）：过期修订先于任务包校验、说出观察到的修订（A1）；流前进之后的重放报被重放提交的状态摘要（A2）；键绑在别种提交上是 commit-kind（A3）", async () => {
  const fixture = await createTargetTaskPlanningWorkspaceFixture();
  try {
    const draft = implementationDraft(fixture);
    const firstAnchor = draft.acceptanceAnchors[0];
    if (firstAnchor === undefined) throw new Error("the fixture draft has no anchor");
    // A1：任务包本身也不合法，回答的仍是过期修订；它来自外壳的核对，不是命令处理器（没有 causeReason）。
    await rejects(
      planFixtureTargetTask(fixture, {
        idempotencyKey: "plan-stale-invalid",
        expectedStreamRevision: 2,
        taskPackage: { ...draft, acceptanceAnchors: [firstAnchor, firstAnchor] },
      }),
      (error: unknown) => {
        if (!isWakeflowError(error)) return false;
        const details = error.toPublicDetails();
        equal(
          `${details.code}/${details.reason}/${details.path}`,
          "concurrency-conflict/stream-revision/$request.expectedStreamRevision",
        );
        deepEqual(details.details, { observed: "1" });
        equal(details.causeReason, undefined);
        return true;
      },
    );

    const committed = await planFixtureTargetTask(fixture);
    // A3 的请求：同一个键与同一份请求体（不带修订），键下却是一条升级提交。
    const boundElsewhere = {
      demandId: fixture.request.demandId,
      idempotencyKey: "plan-bound-elsewhere",
      taskPackage: fixture.request.taskPackage,
    };
    await escalateBehind(fixture, committed.targetTask.targetTaskId, {
      key: boundElsewhere.idempotencyKey,
      request: boundElsewhere,
    });
    // A2：流已经前进；重放的状态摘要仍是规划那次提交的，不是当前聚合的。
    const replayed = await planFixtureTargetTask(fixture);
    equal(replayed.status, "idempotent");
    deepEqual(replayed.commit, committed.commit);
    equal(replayed.stateDigest, committed.stateDigest);
    await rejects(
      planFixtureTargetTask(fixture, {
        idempotencyKey: boundElsewhere.idempotencyKey,
        expectedStreamRevision: null,
      }),
      (error: unknown) =>
        isWakeflowError(error) &&
        `${error.code}/${error.reason}/${error.path}` ===
          "precondition-failed/commit-kind/$request.idempotencyKey",
    );
  } finally {
    await cleanupTargetTaskPlanningWorkspaceFixture(fixture);
  }
});

test("不给流修订就按当前修订追加，原样重放命中同一条提交（1.4 第 5 段 5b，ADR-0031）", async () => {
  const fixture = await createTargetTaskPlanningWorkspaceFixture();
  try {
    const before = await commitCount(fixture);
    const unobserved = { idempotencyKey: "plan-unobserved", expectedStreamRevision: null };
    const committed = await planFixtureTargetTask(fixture, unobserved);
    equal(committed.status, "committed");
    equal(committed.event.streamRevision, before + 1);
    // 重放时流已经往前走了一步；请求里仍然没有修订，命中的是幂等键下的那一条提交。
    const replayed = await planFixtureTargetTask(fixture, unobserved);
    equal(replayed.status, "idempotent");
    equal(replayed.event.eventId, committed.event.eventId);
    equal(await commitCount(fixture), before + 1);
    // 0 不是一次真实的观察（已发布的 Demand 从修订 1 起），请求 Schema 不收。
    await rejects(
      planFixtureTargetTask(fixture, { idempotencyKey: "plan-zero", expectedStreamRevision: 0 }),
      (error: unknown) => isWakeflowError(error) && error.code === "invalid-request",
    );
  } finally {
    await cleanupTargetTaskPlanningWorkspaceFixture(fixture);
  }
});

test("提交之后结果审查快照重建不出：plan_target_task 以 io-failure/result-review-snapshot 于 $request.demandId 拒绝、快照的原因在 causeReason，提交已经落下，原样重放命中它（G17，主题 C 批 N）", async (t) => {
  const fixture = await createTargetTaskPlanningWorkspaceFixture();
  try {
    const before = await commitCount(fixture);
    // 规划的提交链接进流之后第 1 条提交坏了：追加与它的回读都已过去，`next` 从第 1 条起重读快照。
    const restore = damageCommitAfterNextAppend(t, 1);
    await rejects(planFixtureTargetTask(fixture), (error: unknown) => {
      if (!isWakeflowError(error)) return false;
      equal(
        `${error.code}/${error.reason}/${error.path}`,
        "io-failure/result-review-snapshot/$request.demandId",
      );
      equal(error.toPublicDetails().causeReason, "stream");
      return true;
    });
    restore();
    t.mock.restoreAll();
    equal(await commitCount(fixture), before + 1);
    const replayed = await planFixtureTargetTask(fixture);
    equal(replayed.status, "idempotent");
    equal(replayed.event.streamRevision, before + 1);
  } finally {
    await cleanupTargetTaskPlanningWorkspaceFixture(fixture);
  }
});

test("发明的锚点、错误的记录摘要、未知章节锚点、错误拓扑与多余的审阅确认都在追加前被拒", async () => {
  const fixture = await createTargetTaskPlanningWorkspaceFixture();
  try {
    const draft = implementationDraft(fixture);
    const [first] = draft.acceptanceAnchors;
    if (first === undefined) throw new Error("expected an anchor");
    const before = await commitCount(fixture);
    await rejects(
      planFixtureTargetTask(fixture, {
        taskPackage: {
          ...draft,
          acceptanceAnchors: [
            { ...first, requirementRef: { ...first.requirementRef, itemId: "ac-9" } },
          ],
        },
      }),
      rejectedWith("anchor-item-unknown"),
    );
    await rejects(
      planFixtureTargetTask(fixture, {
        taskPackage: {
          ...draft,
          acceptanceAnchors: [
            {
              ...first,
              requirementRef: {
                ...first.requirementRef,
                recordDigest: parseSha256Digest(`sha256:${"f".repeat(64)}`),
              },
            },
          ],
        },
      }),
      rejectedWith("anchor-record-drift"),
    );
    await rejects(
      planFixtureTargetTask(fixture, {
        taskPackage: { ...draft, sectionAnchors: ["goal", "missing-section"] },
      }),
      rejectedWith("section-anchor-unknown"),
    );
    await rejects(
      planFixtureTargetTask(fixture, {
        taskPackage: {
          ...draft,
          assignment: {
            ...draft.assignment,
            windowId: parseWakeflowDurableIdOfKind(
              "window_00000000-0000-4000-8000-000000000000",
              "window",
            ),
          },
        },
      }),
      rejectedWith("window-unknown"),
    );
    // 不点名窗口时由仓库推出（ADR-0029 决定 5）；配置里没有的仓库推不出窗口。
    await rejects(
      planFixtureTargetTask(fixture, {
        taskPackage: {
          ...draft,
          assignment: {
            repositoryId: parseWakeflowDurableIdOfKind(
              "repository_00000000-0000-4000-8000-000000000000",
              "repository",
            ),
          },
        },
      }),
      rejectedWith("repository-unknown"),
    );
    await rejects(
      planFixtureTargetTask(fixture, { planReview: { confirmedAt: "2026-09-09T10:00:00.000Z" } }),
      rejectedWith("task-plan-review-not-requested"),
    );
    equal(await commitCount(fixture), before);
  } finally {
    await cleanupTargetTaskPlanningWorkspaceFixture(fixture);
  }
});

test("实现任务的窗口由仓库推出（ADR-0029 决定 5）：请求只给仓库，任务包的指派是本 pod 里根为该仓库的 product 窗口；next 带上新目标的标识", async () => {
  const fixture = await createTargetTaskPlanningWorkspaceFixture();
  try {
    const draft = fixture.request.taskPackage;
    if (draft.workType !== "implementation") throw new Error("Expected an implementation draft.");
    const planned = await planFixtureTargetTask(fixture, {
      taskPackage: { ...draft, assignment: { repositoryId: draft.assignment.repositoryId } },
    });
    equal(planned.status, "committed");
    if (planned.targetTask.workType !== "implementation")
      throw new Error("Expected implementation.");
    equal(planned.targetTask.repositoryId, PLANNING_REPOSITORY_ID);
    equal(planned.targetTask.windowId, PLANNING_WINDOW_ID);
    // 规划的结果直接给出下一步要用的标识：准备投递不必先读一遍 status。
    equal(planned.next.suggestedTool, "wakeflow_prepare_delivery");
    equal(planned.next.subject?.targetTaskId, planned.targetTask.targetTaskId);
    equal(planned.next.subject?.streamRevision, planned.event.streamRevision);
  } finally {
    await cleanupTargetTaskPlanningWorkspaceFixture(fixture);
  }
});

test("Unicode 章节锚点（如 性能约束）通过请求 Schema，由需求包记录的 sections 判定，记录里没有时以 section-anchor-unknown 拒绝", async () => {
  const fixture = await createTargetTaskPlanningWorkspaceFixture();
  try {
    const draft = implementationDraft(fixture);
    const before = await commitCount(fixture);
    await rejects(
      planFixtureTargetTask(fixture, { taskPackage: { ...draft, sectionAnchors: ["性能约束"] } }),
      rejectedWith("section-anchor-unknown"),
    );
    equal(await commitCount(fixture), before);
  } finally {
    await cleanupTargetTaskPlanningWorkspaceFixture(fixture);
  }
});

test("同仓库第二个包必须声明 replacement：旧目标进入 superseded，路由只剩新目标", async () => {
  const fixture = await createTargetTaskPlanningWorkspaceFixture();
  try {
    const first = await planFixtureTargetTask(fixture);
    const draft = implementationDraft(fixture);
    await rejects(
      planFixtureTargetTask(fixture, {
        idempotencyKey: "plan-2",
        expectedStreamRevision: first.event.streamRevision,
        taskPackage: { ...draft, objective: "换一个更小的切片" },
      }),
      rejectedWith("lineage-replacement-required"),
    );
    const replacement = await planFixtureTargetTask(fixture, {
      idempotencyKey: "plan-2",
      expectedStreamRevision: first.event.streamRevision,
      taskPackage: {
        ...draft,
        objective: "换一个更小的切片",
        lineage: { kind: "replacement", replacesTargetTaskId: first.targetTask.targetTaskId },
      },
    });
    equal(replacement.status, "committed");
    if (replacement.targetTask.workType !== "implementation")
      throw new Error("expected implementation");
    deepEqual(
      { ...replacement.targetTask.lineage },
      {
        kind: "replacement",
        replacesTargetTaskId: first.targetTask.targetTaskId,
      },
    );
    equal(replacement.next.frontier, "implementation-delivery-planning");
    const targets = await withDemandRoot(fixture, async (root) => {
      const loaded = await new DemandEventSourcingRepository(root).load();
      if (loaded === null) throw new Error("expected an aggregate");
      return loaded.aggregate.state.targetTasks;
    });
    const superseded = targets.find(
      (target) => target.targetTaskId === first.targetTask.targetTaskId,
    );
    equal(superseded?.phase, "superseded");
    equal(
      superseded?.phase === "superseded" ? superseded.supersededByTargetTaskId : null,
      replacement.targetTask.targetTaskId,
    );
    equal(
      targets.find((target) => target.targetTaskId === replacement.targetTask.targetTaskId)?.phase,
      "planned",
    );
    const taskPackage = await loadPackage(
      fixture,
      replacement.targetTask.taskPackageId,
      replacement.taskPackageProjection.taskPackageDigest,
    );
    if (taskPackage.workType !== "implementation")
      throw new Error("expected implementation package");
    deepEqual(taskPackage.planReview, { reviewer: "controller" });
    equal(taskPackage.acceptanceAnchors[0]?.requirementRef.itemId, "ac-1");
  } finally {
    await cleanupTargetTaskPlanningWorkspaceFixture(fixture);
  }
});

test("需求包要求用户审阅任务清单时：缺确认被拒，带确认写入任务包", async () => {
  const fixture = await createTargetTaskPlanningWorkspaceFixture({ taskPlanReview: "user" });
  try {
    await rejects(planFixtureTargetTask(fixture), rejectedWith("task-plan-review-required"));
    const reviewed = await planFixtureTargetTask(fixture, {
      planReview: { confirmedAt: PLANNING_RECORDED_AT },
    });
    equal(reviewed.status, "committed");
    const taskPackage = await loadPackage(
      fixture,
      reviewed.targetTask.taskPackageId,
      reviewed.taskPackageProjection.taskPackageDigest,
    );
    if (taskPackage.workType !== "implementation")
      throw new Error("expected implementation package");
    deepEqual(taskPackage.planReview, { reviewer: "user", confirmedAt: PLANNING_RECORDED_AT });
  } finally {
    await cleanupTargetTaskPlanningWorkspaceFixture(fixture);
  }
});

test("test 任务包：合同步骤引用验收标准，窗口、环境与基线由 Wakeflow 派生，第二个未终结测试目标被拒", async () => {
  const fixture = await createTestTaskPlanningWorkspaceFixture();
  try {
    const contract = fixture.testTaskRequest.taskPackage.testContract;
    const firstStep = contract.steps[0];
    await rejects(
      planFixtureTestTask(fixture, 7, {
        idempotencyKey: "test-plan-invented",
        taskPackage: {
          testContract: {
            ...contract,
            steps: [
              { ...firstStep, requirementRef: { ...firstStep.requirementRef, itemId: "ac-9" } },
            ],
          },
        },
      }),
      rejectedWith("step-item-unknown"),
    );
    await rejects(
      planFixtureTestTask(fixture, 7, {
        idempotencyKey: "test-plan-retest",
        taskPackage: { lineage: { kind: "retest", retestsTargetTaskId: fixture.targetTaskId } },
      }),
      rejectedWith("lineage-unexpected"),
    );
    const planned = await planFixtureTestTask(fixture, 7);
    equal(planned.status, "committed");
    equal(planned.event.streamRevision, 8);
    if (planned.targetTask.workType !== "test") throw new Error("Expected a Test target.");
    equal(planned.targetTask.phase, "planned");
    equal(planned.targetTask.lineage, null);
    equal(planned.targetTask.testContract.stepCount, 2);
    equal(planned.targetTask.testContract.maxAttempts, 1);
    equal(planned.targetTask.testContract.environmentMemberRef.endsWith("landing.md"), true);
    equal(planned.next.frontier, "test-delivery-planning");
    const taskPackage = await loadPackage(
      fixture,
      planned.targetTask.taskPackageId,
      planned.taskPackageProjection.taskPackageDigest,
    );
    if (taskPackage.workType !== "test") throw new Error("Expected a Test TaskPackage.");
    deepEqual(
      taskPackage.testContract.steps.map((step) => step.stepId),
      ["ts-1", "ts-2"],
    );
    equal(taskPackage.testContract.environment.role, "landing");
    equal(taskPackage.assignment.windowId, "window_77777777-7777-4777-8777-777777777777");
    deepEqual(taskPackage.acceptanceAnchors, []);
    equal(taskPackage.implementationBaselines.length, 1);
    equal(taskPackage.implementationBaselines[0]?.targetTaskId, fixture.targetTaskId);
    equal(taskPackage.implementationBaselines[0]?.taskPackageId, fixture.taskPackageId);
    const replayed = await planFixtureTestTask(fixture, 7);
    equal(replayed.status, "idempotent");
    equal(replayed.targetTask.targetTaskId, planned.targetTask.targetTaskId);
    await rejects(
      planFixtureTestTask(fixture, 8, { idempotencyKey: "test-plan-second" }),
      rejectedWith("test-target-open"),
    );
  } finally {
    await cleanupTestTaskPlanningWorkspaceFixture(fixture);
  }
});

test("controller-only 的 Demand 不能规划 test 任务包（testing-mode）", async () => {
  const fixture = await createTargetTaskPlanningWorkspaceFixture();
  try {
    await rejects(
      planFixtureTestTask(
        {
          workspacePath: fixture.workspacePath,
          testTaskRequest: {
            demandId: fixture.request.demandId,
            taskPackage: createTestTaskPackageRequestFixture(fixture),
          },
        },
        1,
        { idempotencyKey: "test-plan-mode" },
      ),
      rejectedWith("testing-mode"),
    );
    equal(await commitCount(fixture), 1);
  } finally {
    await cleanupTargetTaskPlanningWorkspaceFixture(fixture);
  }
});

test("任务包的具名位置（`$clock`）不接在请求路径后面：拒绝落在 $request.taskPackage 本身", async () => {
  const fixture = await createTargetTaskPlanningWorkspaceFixture();
  try {
    await rejects(
      planFixtureTargetTask(
        fixture,
        {},
        {
          clock: () => {
            throw new Error("clock unavailable");
          },
        },
      ),
      (error: unknown) =>
        isWakeflowError(error) &&
        error.code === "invalid-request" &&
        error.reason === "task-package" &&
        error.path === "$request.taskPackage",
    );
    equal(await commitCount(fixture), 1);
  } finally {
    await cleanupTargetTaskPlanningWorkspaceFixture(fixture);
  }
});

test("plan_target_task 把注入的写者戳盖在规划提交上（C11）：audit().writers 按提交序列给出戳，夹具的发布提交没有戳；省略即不盖", async () => {
  const fixture = await createTargetTaskPlanningWorkspaceFixture();
  try {
    const writer = Object.freeze({
      version: "1.2.0",
      manifestDigest: parseSha256Digest(`sha256:${"c".repeat(64)}`),
    });
    const stamped = await planFixtureTargetTask(
      fixture,
      {},
      {
        clock: () => PLANNING_RECORDED_AT,
        writer,
      },
    );
    equal(stamped.status, "committed");
    const writers = await withDemandRoot(fixture, (root) =>
      new DemandEventSourcingRepository(root).audit().then((audited) => audited.writers),
    );
    deepEqual(writers, [null, writer]);
    // 同键重放返回首次提交的戳，不改写；再规划一个不带戳的提交，戳缺席而不是沿用。
    const replayed = await planFixtureTargetTask(
      fixture,
      {},
      {
        clock: () => PLANNING_RECORDED_AT,
        writer: null,
      },
    );
    equal(replayed.status, "idempotent");
    deepEqual(
      await withDemandRoot(fixture, (root) =>
        new DemandEventSourcingRepository(root).readWriters(),
      ),
      [null, writer],
    );
  } finally {
    await cleanupTargetTaskPlanningWorkspaceFixture(fixture);
  }
});
