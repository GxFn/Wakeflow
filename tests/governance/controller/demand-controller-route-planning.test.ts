import { deepEqual, equal } from "node:assert/strict";
import path from "node:path";
import { test } from "node:test";
import {
  parseWakeflowDurableIdOfKind,
  type WakeflowDurableId,
} from "../../../src/contracts/identity/wakeflow-durable-id.js";
import { RootedDirectory } from "../../../src/foundation/filesystem/rooted-directory.js";
import { parseUtcInstant } from "../../../src/foundation/time/utc-instant.js";
import {
  type DemandControllerRoute,
  readDemandControllerRoute,
} from "../../../src/governance/controller/demand-controller-route.js";
import {
  closeDemandOperationAuthorityContext,
  openDemandOperationAuthorityContext,
} from "../../../src/governance/demand/demand-operation-authority-context.js";
import { buildDemandPostAcceptanceRoute } from "../../../src/governance/demand/demand-post-acceptance-route.js";
import { readDemandResultReviewSnapshot } from "../../../src/governance/demand/demand-result-review-snapshot.js";
import { executeDemandEventSourcingCommand } from "../../../src/governance/demand/event-sourcing/demand-event-sourcing-command-handler.js";
import { DemandEventSourcingRepository } from "../../../src/governance/demand/event-sourcing/demand-event-sourcing-repository.js";
import { demandFinalRootRef } from "../../../src/kernel/layout.js";
import { deriveNextProjection, type NextProjection } from "../../../src/kernel/next-projection.js";
import { useDisposableDurability } from "../../support/disposable-durability.js";
import {
  cleanupDeliveryWorkspaceFixture,
  createDeliveryWorkspaceFixture,
  landFixturePrompt,
  prepareFixtureDelivery,
  recordFixtureDeliveryOutcome,
} from "../delivery/delivery-workspace.fixture.js";
import {
  cleanupAcceptedDemandCompletionWorkspaceFixture,
  createAcceptedDemandCompletionWorkspaceFixture,
} from "../lifecycle/demand-completion-service.fixture.js";
import { implementationReviewJudgmentWire } from "../review/controller-implementation-review-decision.fixture.js";
import {
  cleanupControllerImplementationReviewDecisionServiceFixture,
  createControllerImplementationReviewDecisionServiceFixture,
  decideFixtureImplementation,
} from "../review/controller-implementation-review-decision-service.fixture.js";
import {
  cleanupTargetTaskPlanningWorkspaceFixture,
  createTargetTaskPlanningWorkspaceFixture,
  planFixtureTargetTask,
  type TargetTaskPlanningWorkspaceFixture,
} from "../tasking/target-task-planning-service.fixture.js";
import {
  cleanupTestTaskPlanningWorkspaceFixture,
  createTestTaskPlanningWorkspaceFixture,
  planFixtureTestTask,
} from "../tasking/test-task-planning.fixture.js";

/**
 * 级别 2（能力；目录缺省是 1，这里的状态经规划、投递、导入与评审工具的登记运行在预备工作区上造出）：Controller 路由
 * 的规划缺口与 `next` 的责任方选择（1.4.12 批 N1，open-items K29）。状态全部来自真实的写入方（工具运行与取消的命令），
 * 再读路由。夹具的需求有 ac-1、ac-2 两条，缺省的包只锚 ac-1。
 *
 * - 缺口：已有实现目标之后，验收全集里没有被未被取代的实现包锚到的条目；列在目标前沿之后，从不被阻塞项点名。
 * - `next`：能动的目标前沿里先取责任方是 Controller 的那个，没有就取第一个；缺口只在没有目标前沿时被选中（目标还开着
 *   时它只列出：窗口在做时 `next` 是导入，搁置的评审照旧让 Demand 停住）。规则的表在 `tests/kernel/next-projection.test.ts`，
 *   经公共工具走一遍各个状态在 `tests/capabilities/observation/status-planning-gap.test.ts`。
 * - controller-only 全部接受之后缺口取代完成前的门；真实环境里缺口排在测试规划之前；测试一旦规划就不再列缺口。
 * - 完成后的路线与它的摘要不动：下面两个摘要是在基线提交 861919b6 上对同一夹具状态算出的值。
 * - 依赖了被取代目标的投递规划带一条 `dependency-superseded` 阻塞项，取代它之后消失。
 */

useDisposableDurability();

/** 基线提交 861919b6 上算出的完成后路线摘要（controller-only、只锚 ac-1、accept 之后）。 */
const CONTROLLER_ONLY_POST_ACCEPTANCE_DIGEST =
  "sha256:c0236d97997d1480b88273f77f39f837a907e715cb0081b0229a710e9e4354dd";
/** 同上，真实环境、只锚 ac-1、accept 之后（下一段是第一次测试规划）。 */
const REAL_ENVIRONMENT_POST_ACCEPTANCE_DIGEST =
  "sha256:1b96098d637c806175d7f9a92955f42cd99ff04cdcf908b36252a87956f7a488";

const GAP_AC_2 = Object.freeze({
  scope: "demand",
  kind: "implementation-task-planning",
  owner: "target-task-planning",
  uncovered: ["ac-2"],
});

interface ReadRoute {
  readonly route: Readonly<DemandControllerRoute>;
  readonly next: Readonly<NextProjection>;
  readonly postAcceptance: Readonly<{ routeDigest: string; status: string }>;
}

async function readRoute(workspaceRoot: RootedDirectory, demandId: string): Promise<ReadRoute> {
  const context = await openDemandOperationAuthorityContext(
    workspaceRoot,
    parseWakeflowDurableIdOfKind(demandId, "demand"),
    undefined,
  );
  try {
    const { route, next } = await readDemandControllerRoute(
      context.demandRoot,
      context.ledgerRoot,
      context.loaded,
      { errorPath: "$demandRoot" },
    );
    const postAcceptance = buildDemandPostAcceptanceRoute(
      context.loaded,
      await readDemandResultReviewSnapshot(context.demandRoot),
    );
    return {
      route,
      next,
      postAcceptance: {
        routeDigest: postAcceptance.routeDigest,
        status: postAcceptance.nextStage.status,
      },
    };
  } finally {
    await closeDemandOperationAuthorityContext(context);
  }
}

function kinds(route: Readonly<DemandControllerRoute>): readonly string[] {
  return route.frontiers.map((frontier) =>
    frontier.scope === "target" ? `${frontier.kind}@target` : frontier.kind,
  );
}

/** 夹具的缺省草稿是实现包：收窄之后才能换锚点、谱系与依赖。 */
function implementationDraft(fixture: Readonly<TargetTaskPlanningWorkspaceFixture>) {
  const draft = fixture.request.taskPackage;
  if (draft.workType !== "implementation") throw new Error("Expected an implementation draft.");
  return draft;
}

function anchorFor(fixture: Readonly<TargetTaskPlanningWorkspaceFixture>, itemId: string) {
  return {
    anchorId: `anchor-${itemId}`,
    claim: `${itemId} 成立`,
    probe: "核对该条标准",
    expected: `${itemId} 成立`,
    requirementRef: {
      recordDigest: fixture.recordDigest,
      sectionAnchor: "acceptance-criteria",
      itemId,
    },
  };
}

test("缺口：没有目标时的规划前沿不带 uncovered；只锚 ac-1 的目标之后列出 ac-2，排在目标前沿之后；被取代的包的锚点不算；锚全了没有缺口", async () => {
  const fixture = await createTargetTaskPlanningWorkspaceFixture();
  try {
    const initial = await readRoute(fixture.workspaceRoot, fixture.request.demandId);
    deepEqual(initial.route.frontiers, [
      { scope: "demand", kind: "implementation-task-planning", owner: "target-task-planning" },
    ]);
    // 还没有目标：没有目标前沿可取，work-available，next 是规划。
    equal(initial.route.disposition, "work-available");
    equal(initial.next.frontier, "implementation-task-planning");

    const first = await planFixtureTargetTask(fixture);
    const planned = await readRoute(fixture.workspaceRoot, fixture.request.demandId);
    deepEqual(kinds(planned.route), [
      "implementation-delivery-planning@target",
      "implementation-task-planning",
    ]);
    deepEqual(planned.route.frontiers[1], GAP_AC_2);
    equal(planned.route.disposition, "work-available");
    // 目标还开着：next 是它的投递规划，缺口只列出。
    equal(planned.next.frontier, "implementation-delivery-planning");
    equal(planned.next.subject?.targetTaskId, first.targetTask.targetTaskId);

    // 取代 T1 的包只锚 ac-2：被取代的 T1 的 ac-1 不再算覆盖。
    const replacement = await planFixtureTargetTask(fixture, {
      idempotencyKey: "fixture-plan-replacement",
      expectedStreamRevision: null,
      taskPackage: {
        ...implementationDraft(fixture),
        acceptanceAnchors: [anchorFor(fixture, "ac-2")],
        lineage: { kind: "replacement", replacesTargetTaskId: first.targetTask.targetTaskId },
      },
    });
    const replaced = await readRoute(fixture.workspaceRoot, fixture.request.demandId);
    deepEqual(kinds(replaced.route), [
      "implementation-delivery-planning@target",
      "implementation-task-planning",
    ]);
    deepEqual(replaced.route.frontiers[1], { ...GAP_AC_2, uncovered: ["ac-1"] });
    equal(
      replaced.route.frontiers[0]?.scope === "target"
        ? replaced.route.frontiers[0].target.targetTaskId
        : null,
      replacement.targetTask.targetTaskId,
    );
  } finally {
    await cleanupTargetTaskPlanningWorkspaceFixture(fixture);
  }

  const covered = await createTargetTaskPlanningWorkspaceFixture({ coverAllCriteria: true });
  try {
    await planFixtureTargetTask(covered);
    const route = (await readRoute(covered.workspaceRoot, covered.request.demandId)).route;
    deepEqual(kinds(route), ["implementation-delivery-planning@target"]);
  } finally {
    await cleanupTargetTaskPlanningWorkspaceFixture(covered);
  }
});

test("目标还开着时缺口只列出：投递准备好时 next 是记结局（Controller 的）；窗口在做时 next 是导入（归目标），缺口照样列着；结果回来时 next 是评审", async () => {
  const fixture = await createDeliveryWorkspaceFixture();
  try {
    const prepared = await prepareFixtureDelivery(fixture);
    const atHost = await readRoute(fixture.workspaceRoot, fixture.demandId);
    deepEqual(kinds(atHost.route), [
      "implementation-host-effect-execution@target",
      "implementation-task-planning",
    ]);
    equal(atHost.next.frontier, "implementation-host-effect-execution");

    await landFixturePrompt(fixture, fixture.route, prepared.permit.prompt);
    await recordFixtureDeliveryOutcome(fixture, prepared);
    const atWindow = await readRoute(fixture.workspaceRoot, fixture.demandId);
    deepEqual(kinds(atWindow.route), [
      "implementation-target-result-import@target",
      "implementation-task-planning",
    ]);
    deepEqual(atWindow.route.frontiers[1], GAP_AC_2);
    equal(atWindow.route.disposition, "work-available");
    deepEqual(atWindow.next, {
      frontier: "implementation-target-result-import",
      owner: "target",
      suggestedTool: "wakeflow_import_target_result",
      blockers: [],
      subject: {
        demandId: fixture.demandId,
        streamRevision: atWindow.route.observedEventStream.streamRevision,
        targetTaskId: fixture.targetTaskId,
      },
    });
  } finally {
    await cleanupDeliveryWorkspaceFixture(fixture);
  }

  const reviewing = await createControllerImplementationReviewDecisionServiceFixture();
  try {
    const { route, next } = await readRoute(reviewing.workspaceRoot, reviewing.demandId);
    deepEqual(kinds(route), [
      "implementation-result-review@target",
      "implementation-task-planning",
    ]);
    equal(next.frontier, "implementation-result-review");
    equal(next.subject?.targetTaskId, reviewing.targetTaskId);
  } finally {
    await cleanupControllerImplementationReviewDecisionServiceFixture(reviewing);
  }
});

test("搁置的评审照旧让 Demand 停住：缺口照样列着，处置是 blocked，next 是搁置的那一步、不建议工具；升级等使用者时缺口照样列在决定之后，next 仍是决定（批 N2）", async () => {
  const parked = await createControllerImplementationReviewDecisionServiceFixture();
  try {
    await decideFixtureImplementation(
      parked,
      { ...implementationReviewJudgmentWire("blocked"), idempotencyKey: "fixture-decision-parked" },
      {
        clock: () => parseUtcInstant("2026-08-29T12:16:00.000Z"),
        uuidFactory: () => "39393939-3939-4939-8939-393939393939",
      },
    );
    const { route, next } = await readRoute(parked.workspaceRoot, parked.demandId);
    equal(route.disposition, "blocked");
    deepEqual(kinds(route), [
      "implementation-review-blocked@target",
      "implementation-task-planning",
    ]);
    deepEqual(route.frontiers[1], GAP_AC_2);
    deepEqual(
      route.blockers.map((blocker) => blocker.kind),
      ["external-condition"],
    );
    equal(next.frontier, "implementation-review-blocked");
    equal(next.owner, "controller");
    equal(next.suggestedTool, null);
    deepEqual(next.blockers, ["external-condition"]);
  } finally {
    await cleanupControllerImplementationReviewDecisionServiceFixture(parked);
  }

  const escalating = await createControllerImplementationReviewDecisionServiceFixture();
  try {
    await decideFixtureImplementation(
      escalating,
      {
        ...implementationReviewJudgmentWire("escalate"),
        idempotencyKey: "fixture-decision-escalate",
      },
      {
        clock: () => parseUtcInstant("2026-08-29T12:16:00.000Z"),
        uuidFactory: () => "3a3a3a3a-3a3a-4a3a-8a3a-3a3a3a3a3a3a",
      },
    );
    const route = (await readRoute(escalating.workspaceRoot, escalating.demandId)).route;
    equal(route.disposition, "awaiting-decision");
    // 1.4.12 批 N2：实现规划等回答时仍被接纳，缺口照样列出（此前只有 decision-required）；被升级的目标开着，不被选中。
    deepEqual(route.frontiers, [route.frontiers[0], GAP_AC_2]);
    deepEqual(kinds(route), ["decision-required", "implementation-task-planning"]);
    const next = deriveNextProjection(route);
    deepEqual([next.frontier, next.owner], ["decision-required", "user"]);
  } finally {
    await cleanupControllerImplementationReviewDecisionServiceFixture(escalating);
  }
});

test("controller-only 全部接受之后缺口取代完成前的门；完成后的路线与它的摘要与基线提交上逐字节相同；取消之后没有前沿", async () => {
  const fixture = await createAcceptedDemandCompletionWorkspaceFixture({ coverAllCriteria: false });
  try {
    const { route, postAcceptance } = await readRoute(fixture.workspaceRoot, fixture.demandId);
    deepEqual(route.frontiers, [GAP_AC_2]);
    equal(route.disposition, "work-available");
    deepEqual(route.blockers, []);
    deepEqual(postAcceptance, {
      routeDigest: CONTROLLER_ONLY_POST_ACCEPTANCE_DIGEST,
      status: "completion-preflight",
    });
    equal(route.postAcceptanceRouteDigest, CONTROLLER_ONLY_POST_ACCEPTANCE_DIGEST);
    equal(deriveNextProjection(route).frontier, "implementation-task-planning");

    const demandRoot = await RootedDirectory.open(
      path.join(fixture.workspacePath, ...demandFinalRootRef(fixture.demandId).split("/")),
    );
    try {
      const repository = new DemandEventSourcingRepository(demandRoot);
      const current = await repository.audit();
      await executeDemandEventSourcingCommand(
        repository,
        {
          commandType: "lifecycle.cancel-demand",
          commandVersion: 1,
          demandId: fixture.demandId,
          eventId: parseWakeflowDurableIdOfKind(
            "demand-event_3b3b3b3b-3b3b-4b3b-8b3b-3b3b3b3b3b3b",
            "demand-event",
          ),
          recordedAt: parseUtcInstant("2026-08-29T12:30:00.000Z"),
          reason: "验证终态不列缺口",
        },
        {
          commitId: parseWakeflowDurableIdOfKind(
            "demand-event-commit_3c3c3c3c-3c3c-4c3c-8c3c-3c3c3c3c3c3c",
            "demand-event-commit",
          ),
          expectedStreamRevision: current.aggregate.streamRevision,
        },
      );
    } finally {
      await demandRoot.close();
    }
    const terminal = (await readRoute(fixture.workspaceRoot, fixture.demandId)).route;
    equal(terminal.disposition, "terminal");
    deepEqual(terminal.frontiers, []);
  } finally {
    await cleanupAcceptedDemandCompletionWorkspaceFixture(fixture);
  }
});

test("真实环境：接受之后缺口排在测试规划之前，测试规划照样列着；测试一旦规划就不再列缺口", async () => {
  const fixture = await createTestTaskPlanningWorkspaceFixture();
  try {
    const { route, postAcceptance } = await readRoute(fixture.workspaceRoot, fixture.demandId);
    deepEqual(route.frontiers, [
      GAP_AC_2,
      { scope: "demand", kind: "test-task-planning", owner: "test-task-planning" },
    ]);
    deepEqual(postAcceptance, {
      routeDigest: REAL_ENVIRONMENT_POST_ACCEPTANCE_DIGEST,
      status: "test-task-planning",
    });
    equal(route.postAcceptanceRouteDigest, REAL_ENVIRONMENT_POST_ACCEPTANCE_DIGEST);
    equal(deriveNextProjection(route).frontier, "implementation-task-planning");

    await planFixtureTestTask(fixture, 7);
    const testing = (await readRoute(fixture.workspaceRoot, fixture.demandId)).route;
    deepEqual(kinds(testing), ["test-delivery-planning@target"]);
  } finally {
    await cleanupTestTaskPlanningWorkspaceFixture(fixture);
  }
});

test("依赖了被取代目标的投递规划带一条点名的阻塞项（prepare 会永远拒绝它）；再取代这个目标，阻塞项消失", async () => {
  const fixture = await createTargetTaskPlanningWorkspaceFixture({ coverAllCriteria: true });
  try {
    const first = await planFixtureTargetTask(fixture);
    const t1 = first.targetTask.targetTaskId;
    // 单仓库夹具：依赖指向它取代的那个目标。真实使用里是另一个仓库的兄弟目标在一次升级后被取代。
    const dependent = await planFixtureTargetTask(fixture, {
      idempotencyKey: "fixture-plan-dependent",
      expectedStreamRevision: null,
      taskPackage: {
        ...implementationDraft(fixture),
        dependsOn: [t1],
        lineage: { kind: "replacement", replacesTargetTaskId: t1 },
      },
    });
    const t2: WakeflowDurableId<"target-task"> = dependent.targetTask.targetTaskId;
    const blocked = (await readRoute(fixture.workspaceRoot, fixture.request.demandId)).route;
    equal(blocked.disposition, "blocked");
    deepEqual(kinds(blocked), ["implementation-delivery-planning@target"]);
    deepEqual(blocked.blockers, [
      {
        kind: "dependency-superseded",
        owner: "target-task-planning",
        targetTaskId: t2,
        dependsOnTargetTaskId: t1,
        supersededByTargetTaskId: t2,
      },
    ]);
    const next = deriveNextProjection(blocked);
    equal(next.suggestedTool, null);
    deepEqual(next.blockers, ["dependency-superseded"]);

    const freed = await planFixtureTargetTask(fixture, {
      idempotencyKey: "fixture-plan-freed",
      expectedStreamRevision: null,
      taskPackage: {
        ...implementationDraft(fixture),
        lineage: { kind: "replacement", replacesTargetTaskId: t2 },
      },
    });
    const route = (await readRoute(fixture.workspaceRoot, fixture.request.demandId)).route;
    equal(route.disposition, "work-available");
    deepEqual(route.blockers, []);
    equal(deriveNextProjection(route).subject?.targetTaskId, freed.targetTask.targetTaskId);
  } finally {
    await cleanupTargetTaskPlanningWorkspaceFixture(fixture);
  }
});
