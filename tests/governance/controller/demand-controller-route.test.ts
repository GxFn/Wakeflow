import { deepEqual, equal, rejects } from "node:assert/strict";
import path from "node:path";
import { test } from "node:test";
import { parseWakeflowDurableIdOfKind } from "../../../src/contracts/identity/wakeflow-durable-id.js";
import { computeCanonicalJsonSha256Digest } from "../../../src/foundation/crypto/canonical-json-sha256.js";
import { RootedDirectory } from "../../../src/foundation/filesystem/rooted-directory.js";
import { parseUtcInstant } from "../../../src/foundation/time/utc-instant.js";
import {
  buildDemandControllerRoute,
  type DemandControllerImplementationTargetReference,
  type DemandControllerRoute,
  type DemandControllerRouteFrontier,
  deriveDemandRouteNext,
  readDemandControllerRoute,
} from "../../../src/governance/controller/demand-controller-route.js";
import { readDemandPlanningFacts } from "../../../src/governance/demand/demand-planning-facts.js";
import {
  closeDemandOperationAuthorityContext,
  openDemandOperationAuthorityContext,
} from "../../../src/governance/demand/demand-operation-authority-context.js";
import { executeDemandEventSourcingCommand } from "../../../src/governance/demand/event-sourcing/demand-event-sourcing-command-handler.js";
import { DemandEventSourcingRepository } from "../../../src/governance/demand/event-sourcing/demand-event-sourcing-repository.js";
import { isWakeflowError } from "../../../src/kernel/error.js";
import { demandFinalRootRef } from "../../../src/kernel/layout.js";
import { deriveNextProjection } from "../../../src/kernel/next-projection.js";
import {
  readDemandResultReviewSnapshot,
  readDemandResultReviewSources,
} from "../../../src/governance/demand/demand-result-review-snapshot.js";
import { useDisposableDurability } from "../../support/disposable-durability.js";
import { disposableRoot } from "../../support/temp-root.js";
import {
  cleanupDeliveryWorkspaceFixture,
  createDeliveryWorkspaceFixture,
  landFixturePrompt,
  prepareFixtureDelivery,
  recordFixtureDeliveryOutcome,
} from "../delivery/delivery-workspace.fixture.js";
import {
  cleanupTestDeliveryWorkspaceFixture,
  createTestDeliveryWorkspaceFixture,
} from "../delivery/test-delivery-workspace.fixture.js";
import { implementationReviewJudgmentWire } from "../review/controller-implementation-review-decision.fixture.js";
import {
  cleanupControllerImplementationReviewDecisionServiceFixture,
  createControllerImplementationReviewDecisionServiceFixture,
  decideFixtureImplementation,
  inspectFixtureReview,
} from "../review/controller-implementation-review-decision-service.fixture.js";
import {
  cleanupTargetTaskPlanningWorkspaceFixture,
  createTargetTaskPlanningWorkspaceFixture,
  planFixtureTargetTask,
} from "../tasking/target-task-planning-service.fixture.js";
import {
  cleanupTestTaskPlanningWorkspaceFixture,
  createTestTaskPlanningWorkspaceFixture,
  planFixtureTestTask,
} from "../tasking/test-task-planning.fixture.js";

/**
 * 级别 1（组件）：Controller 路由从已验证的 Authority 与结果审查快照组合当前责任前沿；
 * `deriveDemandRouteNext` 是工具的 `next` 从路由来的唯一写法（主题 C 批 N）。搁置的评审写明在等谁时，
 * 外部条件阻塞项带上 `waitingOn`（1.4.8）；没写时阻塞项与路由同此前一样。讲完成、搁置与升级、H15 与测试规划的几条
 * 用覆盖全部验收条目的包（`coverAllCriteria`）：没有规划缺口，路由的前沿列表只有它们讲的那一件（1.4.12 批 N1；缺口
 * 本身见 `demand-controller-route-planning.test.ts`）。写明等使用者的那一条用缺省的包（ac-2 没锚到）：缺口只列出，
 * 搁置着等使用者时路由照旧 blocked、下一步归使用者。
 */

useDisposableDurability();

async function readControllerRoute(
  workspaceRoot: RootedDirectory,
  demandId: string,
): Promise<Readonly<DemandControllerRoute>> {
  const context = await openDemandOperationAuthorityContext(
    workspaceRoot,
    parseWakeflowDurableIdOfKind(demandId, "demand"),
    undefined,
  );
  try {
    return (
      await readDemandControllerRoute(context.demandRoot, context.ledgerRoot, context.loaded, {
        errorPath: "$demandRoot",
      })
    ).route;
  } finally {
    await closeDemandOperationAuthorityContext(context);
  }
}

test("Controller Route从空Demand进入Task Planning并跟随planned Target", async () => {
  const fixture = await createTargetTaskPlanningWorkspaceFixture();
  try {
    const initial = await readControllerRoute(fixture.workspaceRoot, fixture.request.demandId);
    equal(initial.disposition, "work-available");
    equal(initial.frontiers[0]?.kind, "implementation-task-planning");
    equal(initial.frontiers[0]?.owner, "target-task-planning");
    equal(initial.blockers.length, 0);
    equal(Object.hasOwn(initial, "postAcceptanceRouteDigest"), false);
    equal(Object.isFrozen(initial), true);
    equal(Object.isFrozen(initial.frontiers), true);
    const { routeDigest, ...basis } = initial;
    equal(routeDigest, computeCanonicalJsonSha256Digest(basis));

    const plannedTask = await planFixtureTargetTask(fixture);
    const planned = await readControllerRoute(fixture.workspaceRoot, fixture.request.demandId);
    equal(planned.frontiers[0]?.kind, "implementation-delivery-planning");
    const plannedFrontier = planned.frontiers[0];
    if (plannedFrontier?.scope !== "target") {
      throw new Error("Expected target-scoped Controller frontier.");
    }
    equal(plannedFrontier.target.workType, "implementation");
    equal(plannedFrontier.target.phase, "planned");
    equal(plannedFrontier.target.targetTaskId, plannedTask.targetTask.targetTaskId);

    const demandRoot = await RootedDirectory.open(
      path.join(fixture.workspacePath, ...demandFinalRootRef(fixture.request.demandId).split("/")),
    );
    try {
      const repository = new DemandEventSourcingRepository(demandRoot);
      const current = await repository.audit();
      await executeDemandEventSourcingCommand(
        repository,
        {
          commandType: "lifecycle.cancel-demand",
          commandVersion: 1,
          demandId: fixture.request.demandId,
          eventId: parseWakeflowDurableIdOfKind(
            "demand-event_31313131-3131-4131-8131-313131313131",
            "demand-event",
          ),
          recordedAt: parseUtcInstant("2026-08-29T12:02:00.000Z"),
          reason: "验证Controller Route终态",
        },
        {
          commitId: parseWakeflowDurableIdOfKind(
            "demand-event-commit_32323232-3232-4232-8232-323232323232",
            "demand-event-commit",
          ),
          expectedStreamRevision: current.aggregate.streamRevision,
        },
      );
    } finally {
      await demandRoot.close();
    }
    const terminal = await readControllerRoute(fixture.workspaceRoot, fixture.request.demandId);
    equal(terminal.disposition, "terminal");
    deepEqual(terminal.frontiers, []);
    deepEqual(terminal.blockers, []);
  } finally {
    await cleanupTargetTaskPlanningWorkspaceFixture(fixture);
  }
});

test("deriveDemandRouteNext 读快照、建路由、投影；快照读不出时是 io-failure/result-review-snapshot，位置是调用方给的 errorPath（G17）", async (t) => {
  const fixture = await createTargetTaskPlanningWorkspaceFixture();
  try {
    const context = await openDemandOperationAuthorityContext(
      fixture.workspaceRoot,
      parseWakeflowDurableIdOfKind(fixture.request.demandId, "demand"),
      undefined,
    );
    const empty = await RootedDirectory.open(disposableRoot(t, "wakeflow-route-next-empty-"));
    try {
      const next = await deriveDemandRouteNext(
        context.demandRoot,
        context.ledgerRoot,
        context.loaded,
        { errorPath: "$request.demandId" },
      );
      // 读路由 = 同一次审计出的快照与已规划包、由它们推出的规划事实、建路由。
      const { history, snapshot } = await readDemandResultReviewSources(context.demandRoot);
      const planning = await readDemandPlanningFacts(
        context.ledgerRoot,
        context.loaded,
        history.taskPackages.map((source) => source.taskPackage),
      );
      deepEqual(snapshot, await readDemandResultReviewSnapshot(context.demandRoot));
      deepEqual(
        next,
        deriveNextProjection(buildDemandControllerRoute(context.loaded, snapshot, planning)),
      );
      equal(next.suggestedTool, "wakeflow_plan_target_task");
      // 同一份 Authority 配一个没有事件流的根：快照读不出，路径照调用方给的报。
      for (const errorPath of ["$request.demandId", "$demandRoot"]) {
        await rejects(
          deriveDemandRouteNext(empty, context.ledgerRoot, context.loaded, { errorPath }),
          (error: unknown) =>
            isWakeflowError(error) &&
            error.code === "io-failure" &&
            error.reason === "result-review-snapshot" &&
            error.path === errorPath,
        );
      }
    } finally {
      await empty.close();
      await closeDemandOperationAuthorityContext(context);
    }
  } finally {
    await cleanupTargetTaskPlanningWorkspaceFixture(fixture);
  }
});

test("Controller Route保持投递准备、Agent宿主效果与Result Import边界", async () => {
  const fixture = await createDeliveryWorkspaceFixture();
  try {
    const planningReady = await readControllerRoute(fixture.workspaceRoot, fixture.demandId);
    equal(planningReady.frontiers[0]?.kind, "implementation-delivery-planning");
    equal(planningReady.frontiers[0]?.owner, "target-delivery-preparation");

    const prepared = await prepareFixtureDelivery(fixture);
    const hostEffect = await readControllerRoute(fixture.workspaceRoot, fixture.demandId);
    equal(hostEffect.frontiers[0]?.kind, "implementation-host-effect-execution");
    equal(hostEffect.frontiers[0]?.owner, "agent-host");

    await landFixturePrompt(fixture, fixture.route, prepared.permit.prompt);
    const recorded = await recordFixtureDeliveryOutcome(fixture, prepared);
    equal(recorded.outcome.disposition, "accepted");
    const resultImport = await readControllerRoute(fixture.workspaceRoot, fixture.demandId);
    equal(resultImport.frontiers[0]?.kind, "implementation-target-result-import");
    equal(resultImport.frontiers[0]?.owner, "target-result-import");
  } finally {
    await cleanupDeliveryWorkspaceFixture(fixture);
  }
});

test("rearm 前沿带着要重签的那份投递的标识——接手的 Controller 不必去活动目录里搜；别的前沿不带（open-items Z15，1.3.0 终验的桌面一轮）", async () => {
  const fixture = await createDeliveryWorkspaceFixture();
  try {
    const planningReady = await readControllerRoute(fixture.workspaceRoot, fixture.demandId);
    equal("deliveryId" in (planningReady.frontiers[0] ?? {}), false);

    const prepared = await prepareFixtureDelivery(fixture);
    const hostEffect = await readControllerRoute(fixture.workspaceRoot, fixture.demandId);
    equal(hostEffect.frontiers[0]?.kind, "implementation-host-effect-execution");
    equal("deliveryId" in (hostEffect.frontiers[0] ?? {}), false);

    const rejected = await recordFixtureDeliveryOutcome(fixture, prepared, {
      attempt: { status: "failed-before-send" },
      readback: { status: "unavailable" },
    });
    equal(rejected.outcome.disposition, "rejected-before-send");
    const rearm = await readControllerRoute(fixture.workspaceRoot, fixture.demandId);
    const frontier = rearm.frontiers[0];
    equal(frontier?.kind, "implementation-host-effect-rearm");
    equal(frontier?.owner, "target-host-effect-rearm");
    // 被拒投递的声明已经释放，status 的 claims 里没有它：路线是唯一说得出这个标识的地方。
    equal(
      frontier !== undefined && "deliveryId" in frontier ? frontier.deliveryId : null,
      prepared.delivery.deliveryId,
    );
  } finally {
    await cleanupDeliveryWorkspaceFixture(fixture);
  }
});

test("Controller Route组合Review Snapshot并在accept后委托Completion Route", async () => {
  const fixture = await createControllerImplementationReviewDecisionServiceFixture({
    coverAllCriteria: true,
  });
  try {
    const review = await readControllerRoute(fixture.workspaceRoot, fixture.demandId);
    equal(review.frontiers[0]?.kind, "implementation-result-review");
    equal(review.frontiers[0]?.owner, "controller-implementation-review");
    equal(Object.hasOwn(review, "postAcceptanceRouteDigest"), false);

    await decideFixtureImplementation(fixture);
    const completion = await readControllerRoute(fixture.workspaceRoot, fixture.demandId);
    equal(completion.frontiers[0]?.kind, "demand-completion-preflight");
    equal(completion.frontiers[0]?.owner, "demand-completion");
    equal(Object.hasOwn(completion, "postAcceptanceRouteDigest"), true);
    equal(completion.blockers.length, 0);
  } finally {
    await cleanupControllerImplementationReviewDecisionServiceFixture(fixture);
  }
});

test("Controller Route把blocked评审暴露为外部条件阻塞，把escalate交给Demand的awaiting-decision前沿", async () => {
  const fixture = await createControllerImplementationReviewDecisionServiceFixture({
    coverAllCriteria: true,
  });
  try {
    const blocked = await decideFixtureImplementation(
      fixture,
      {
        ...implementationReviewJudgmentWire("blocked"),
        idempotencyKey: "fixture-decision-blocked",
      },
      {
        clock: () => parseUtcInstant("2026-08-29T12:16:00.000Z"),
        uuidFactory: () => "34343434-3434-4434-8434-343434343434",
      },
    );
    equal(blocked.target.phase, "review-blocked");
    const blockedRoute = await readControllerRoute(fixture.workspaceRoot, fixture.demandId);
    equal(blockedRoute.disposition, "blocked");
    equal(blockedRoute.frontiers[0]?.kind, "implementation-review-blocked");
    equal(blockedRoute.frontiers[0]?.owner, "controller-implementation-review");
    equal(blockedRoute.blockers[0]?.kind, "external-condition");
    // 没写 waitingOn 的 blocked 决定：阻塞项只有此前的五个键，路由摘要的依据因此与 1.4.8 之前相同。
    deepEqual(Object.keys(blockedRoute.blockers[0] ?? {}), [
      "kind",
      "owner",
      "targetTaskId",
      "targetReviewDecisionId",
      "decisionDigest",
    ]);
    equal(deriveNextProjection(blockedRoute).owner, "controller");
    equal(Object.hasOwn(blockedRoute, "postAcceptanceRouteDigest"), false);
  } finally {
    await cleanupControllerImplementationReviewDecisionServiceFixture(fixture);
  }
  const escalating = await createControllerImplementationReviewDecisionServiceFixture();
  try {
    const escalated = await decideFixtureImplementation(
      escalating,
      {
        ...implementationReviewJudgmentWire("escalate"),
        idempotencyKey: "fixture-decision-escalate",
      },
      {
        clock: () => parseUtcInstant("2026-08-29T12:16:00.000Z"),
        uuidFactory: () => "35353535-3535-4535-8535-353535353535",
      },
    );
    equal(escalated.target.phase, "escalated");
    equal(typeof escalated.attached.escalationEventId, "string");
    const route = await readControllerRoute(escalating.workspaceRoot, escalating.demandId);
    equal(route.disposition, "awaiting-decision");
    equal(route.frontiers[0]?.kind, "decision-required");
    equal(route.blockers[0]?.kind, "awaiting-decision");
  } finally {
    await cleanupControllerImplementationReviewDecisionServiceFixture(escalating);
  }
});

// 1.4.12 批 N2（第二次复审 N-a）：等回答时路由按等待中那次升级的来源挡目标。旧的 rework 刹车升级（Schema 仍接纳，
// 1.4.x 的历史里可能有）把来源留在 `rework-requested`，阶段表允许准备；路由传错标识时它的投递规划会列出来。
test("等回答的升级来自旧的 rework 刹车、来源停在 rework-requested：路由不列它的投递规划，next 是使用者的决定", async () => {
  const fixture = await createControllerImplementationReviewDecisionServiceFixture({
    coverAllCriteria: true,
  });
  try {
    const rework = await decideFixtureImplementation(
      fixture,
      { ...implementationReviewJudgmentWire("rework"), idempotencyKey: "fixture-decision-rework" },
      {
        clock: () => parseUtcInstant("2026-08-29T12:16:00.000Z"),
        uuidFactory: () => "36363636-3636-4636-8636-363636363636",
      },
    );
    equal(rework.target.phase, "rework-requested");
    const demandRoot = await RootedDirectory.open(
      path.join(fixture.workspacePath, ...demandFinalRootRef(fixture.demandId).split("/")),
    );
    try {
      const repository = new DemandEventSourcingRepository(demandRoot);
      const current = await repository.audit();
      await executeDemandEventSourcingCommand(
        repository,
        {
          commandType: "lifecycle.escalate-demand",
          commandVersion: 1,
          demandId: fixture.demandId,
          eventId: parseWakeflowDurableIdOfKind(
            "demand-event_37373737-3737-4737-8737-373737373737",
            "demand-event",
          ),
          recordedAt: parseUtcInstant("2026-08-29T12:17:00.000Z"),
          escalation: {
            issue: "同一目标的返工次数达到阈值。",
            requirementRefs: [],
            evidence: [],
            options: [{ option: "继续返工。", impact: "再进入一轮返工。" }],
            recommendation: "由用户决定是否继续返工。",
            source: { kind: "rework-brake", targetTaskId: fixture.targetTaskId, reworkCount: 3 },
          },
        },
        {
          commitId: parseWakeflowDurableIdOfKind(
            "demand-event-commit_38383838-3838-4838-8838-383838383838",
            "demand-event-commit",
          ),
          expectedStreamRevision: current.aggregate.streamRevision,
        },
      );
    } finally {
      await demandRoot.close();
    }
    const route = await readControllerRoute(fixture.workspaceRoot, fixture.demandId);
    equal(route.disposition, "awaiting-decision");
    deepEqual(
      route.frontiers.map((frontier) => frontier.kind),
      ["decision-required"],
    );
    equal(deriveNextProjection(route).owner, "user");
  } finally {
    await cleanupControllerImplementationReviewDecisionServiceFixture(fixture);
  }
});

test("真实的搁置阻塞项点名它的目标：一个目标搁置、另一个还能动（work-available）时 next 跳过搁置的那个，不论它排在前还是后（open-items H15）", async () => {
  const fixture = await createControllerImplementationReviewDecisionServiceFixture({
    coverAllCriteria: true,
  });
  try {
    await decideFixtureImplementation(
      fixture,
      {
        ...implementationReviewJudgmentWire("blocked"),
        idempotencyKey: "fixture-decision-blocked-sibling",
      },
      {
        clock: () => parseUtcInstant("2026-08-29T12:16:00.000Z"),
        uuidFactory: () => "38383838-3838-4838-8838-383838383838",
      },
    );
    const blockedRoute = await readControllerRoute(fixture.workspaceRoot, fixture.demandId);
    const blockedFrontier = blockedRoute.frontiers[0];
    if (blockedFrontier?.scope !== "target" || blockedFrontier.target.workType !== "implementation")
      throw new Error("Expected the blocked implementation frontier.");
    equal(
      blockedRoute.blockers[0]?.kind === "external-condition"
        ? blockedRoute.blockers[0].targetTaskId
        : null,
      fixture.targetTaskId,
    );
    // 同一个 Demand 里另一个仓库的目标还在规划投递（这个夹具只有一个仓库，那个前沿按路由的形状补上）；路由
    // 按规划的先后排（1.4.12 批 N2），被点名的目标可能在前也可能在后，所以两种位置各放一次。
    const blockedTarget: Readonly<DemandControllerImplementationTargetReference> =
      blockedFrontier.target;
    const sibling = (targetTaskId: string): Readonly<DemandControllerRouteFrontier> =>
      Object.freeze({
        scope: "target" as const,
        kind: "implementation-delivery-planning" as const,
        owner: "target-delivery-preparation" as const,
        target: Object.freeze({
          ...blockedTarget,
          targetTaskId: parseWakeflowDurableIdOfKind(targetTaskId, "target-task"),
          phase: "planned" as const,
        }),
      });
    const sortKey = (frontier: Readonly<DemandControllerRouteFrontier>) =>
      frontier.scope === "target" ? frontier.target.targetTaskId : "";
    for (const siblingId of [
      "target-task_00000000-0000-4000-8000-000000000000",
      "target-task_ffffffff-ffff-4fff-bfff-ffffffffffff",
    ]) {
      const frontiers = [blockedFrontier, sibling(siblingId)].sort((left, right) =>
        sortKey(left) < sortKey(right) ? -1 : 1,
      );
      const route: Readonly<DemandControllerRoute> = {
        ...blockedRoute,
        disposition: "work-available",
        frontiers,
      };
      deepEqual(deriveNextProjection(route), {
        frontier: "implementation-delivery-planning",
        owner: "controller",
        suggestedTool: "wakeflow_prepare_delivery",
        blockers: ["external-condition"],
        subject: {
          demandId: fixture.demandId,
          streamRevision: blockedRoute.observedEventStream.streamRevision,
          targetTaskId: siblingId,
        },
      });
    }
    // 只有搁置的那一个（路由是 blocked）：与此前相同，前沿是它，不建议工具。
    equal(deriveNextProjection(blockedRoute).frontier, "implementation-review-blocked");
    equal(deriveNextProjection(blockedRoute).suggestedTool, null);
  } finally {
    await cleanupControllerImplementationReviewDecisionServiceFixture(fixture);
  }
});

test("blocked 评审写明在等谁时阻塞项带上 waitingOn、问题原文不进路由；没写时阻塞项的键与此前一样（1.4.8）", async () => {
  const QUESTION = "Keep the old default, or change it as the requirement says?";
  const fixture = await createControllerImplementationReviewDecisionServiceFixture();
  try {
    const parked = await decideFixtureImplementation(
      fixture,
      {
        ...implementationReviewJudgmentWire("blocked"),
        idempotencyKey: "fixture-decision-parked-user",
        waitingOn: { party: "user", question: QUESTION },
      },
      {
        clock: () => parseUtcInstant("2026-08-29T12:16:00.000Z"),
        uuidFactory: () => "36363636-3636-4636-8636-363636363636",
      },
    );
    const route = await readControllerRoute(fixture.workspaceRoot, fixture.demandId);
    equal(route.disposition, "blocked");
    equal(route.frontiers[0]?.kind, "implementation-review-blocked");
    deepEqual(route.blockers, [
      {
        kind: "external-condition",
        owner: "controller-implementation-review",
        targetTaskId: fixture.targetTaskId,
        targetReviewDecisionId: parked.decision.targetReviewDecisionId,
        decisionDigest: parked.decision.decisionDigest,
        waitingOn: "user",
      },
    ]);
    equal(JSON.stringify(route).includes(QUESTION), false);
    const { routeDigest, ...basis } = route;
    equal(routeDigest, computeCanonicalJsonSha256Digest(basis));
    // 没有别的前沿能动，这一个在等使用者：下一步是使用者的，前沿照旧，不建议工具。
    deepEqual(deriveNextProjection(route), {
      frontier: "implementation-review-blocked",
      owner: "user",
      suggestedTool: null,
      blockers: ["external-condition"],
      subject: {
        demandId: fixture.demandId,
        streamRevision: route.observedEventStream.streamRevision,
        targetTaskId: fixture.targetTaskId,
      },
    });

    // 再搁置一次，改为等别的条件：阻塞项跟着当前这份决定走，下一步回到 Controller。
    const waiting = await inspectFixtureReview(fixture, fixture.targetTaskId);
    await decideFixtureImplementation(
      fixture,
      {
        ...implementationReviewJudgmentWire("blocked"),
        idempotencyKey: "fixture-decision-parked-condition",
        expectedStreamRevision: parked.event.streamRevision,
        reviewUnitDigest: waiting.reviewUnit.reviewUnitDigest,
        resumption: {
          previousDecisionId: parked.decision.targetReviewDecisionId,
          basis: { kind: "condition-cleared" },
          summary: "The user answered; a sibling result is still missing.",
        },
        waitingOn: { party: "condition" },
      },
      {
        clock: () => parseUtcInstant("2026-08-29T12:18:00.000Z"),
        uuidFactory: () => "37373737-3737-4737-8737-373737373737",
      },
    );
    const conditional = await readControllerRoute(fixture.workspaceRoot, fixture.demandId);
    equal(
      conditional.blockers[0]?.kind === "external-condition"
        ? conditional.blockers[0].waitingOn
        : null,
      "condition",
    );
    equal(deriveNextProjection(conditional).owner, "controller");
  } finally {
    await cleanupControllerImplementationReviewDecisionServiceFixture(fixture);
  }
});

test("测试投递发送前被拒：test-host-effect-rearm 前沿同样带着要重签的投递标识（open-items Z15）", async () => {
  const fixture = await createTestDeliveryWorkspaceFixture();
  try {
    const target = {
      workspacePath: fixture.workspacePath,
      demandId: fixture.demandId,
      targetTaskId: fixture.testTargetTaskId,
    };
    const prepared = await prepareFixtureDelivery(target, {
      expectedStreamRevision: 8,
      idempotencyKey: "fixture-route-test-prepare-1",
    });
    const rejected = await recordFixtureDeliveryOutcome(fixture, prepared, {
      attempt: { status: "failed-before-send" },
      readback: { status: "unavailable" },
      idempotencyKey: "fixture-route-test-outcome-1",
    });
    equal(rejected.target.phase, "test-host-effect-rejected");
    const route = await readControllerRoute(fixture.workspaceRoot, fixture.demandId);
    const frontier = route.frontiers[0];
    equal(frontier?.kind, "test-host-effect-rearm");
    equal(
      frontier !== undefined && "deliveryId" in frontier ? frontier.deliveryId : null,
      prepared.delivery.deliveryId,
    );
  } finally {
    await cleanupTestDeliveryWorkspaceFixture(fixture);
  }
});

test("Controller Route只映射Post-Acceptance Test责任而不复制其领域来源", async () => {
  const fixture = await createTestTaskPlanningWorkspaceFixture({ coverAllCriteria: true });
  try {
    const testTaskPlanning = await readControllerRoute(fixture.workspaceRoot, fixture.demandId);
    equal(testTaskPlanning.frontiers[0]?.kind, "test-task-planning");
    equal(testTaskPlanning.frontiers[0]?.owner, "test-task-planning");
    equal(Object.hasOwn(testTaskPlanning.frontiers[0] ?? {}, "source"), false);
    equal(Object.hasOwn(testTaskPlanning, "postAcceptanceRouteDigest"), true);
    equal(JSON.stringify(testTaskPlanning).includes("landing.md"), false);

    const planned = await planFixtureTestTask(fixture, 7);
    if (planned.targetTask.workType !== "test") {
      throw new Error("Expected a Test target task.");
    }
    equal(planned.targetTask.testContract.environmentMemberRef.endsWith("landing.md"), true);
    const testDeliveryPlanning = await readControllerRoute(fixture.workspaceRoot, fixture.demandId);
    equal(testDeliveryPlanning.frontiers[0]?.kind, "test-delivery-planning");
    equal(testDeliveryPlanning.frontiers[0]?.owner, "test-delivery-preparation");
    equal(JSON.stringify(testDeliveryPlanning).includes("landing.md"), false);
  } finally {
    await cleanupTestTaskPlanningWorkspaceFixture(fixture);
  }
});
