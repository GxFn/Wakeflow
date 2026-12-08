import { deepEqual, equal, ok, rejects } from "node:assert/strict";
import { test } from "node:test";
import { IMPLEMENTATION_REVIEW_DECISION_TOOL } from "../../../src/capabilities/result-review/tool.js";
import { parseWakeflowDurableIdOfKind } from "../../../src/contracts/identity/wakeflow-durable-id.js";
import type { RootedDirectory } from "../../../src/foundation/filesystem/rooted-directory.js";
import { parseUtcInstant, type UtcInstant } from "../../../src/foundation/time/utc-instant.js";
import { readDemandControllerRoute } from "../../../src/governance/controller/demand-controller-route.js";
import {
  closeDemandOperationAuthorityContext,
  openDemandOperationAuthorityContext,
} from "../../../src/governance/demand/demand-operation-authority-context.js";
import { readDemandResultReviewSources } from "../../../src/governance/demand/demand-result-review-snapshot.js";
import { isWakeflowError } from "../../../src/kernel/error.js";
import { useDisposableDurability } from "../../support/disposable-durability.js";
import { CODEX_TEST_HOST_RUNTIME } from "../../support/host-runtimes.js";
import { DISPOSABLE_WORKSPACE_DURABILITY } from "../../support/prepared-workspace.js";
import {
  cleanupDeliveryWorkspaceFixture,
  createDeliveryWorkspaceFixture,
  deliverFixtureTarget,
  prepareFixtureDelivery,
} from "../delivery/delivery-workspace.fixture.js";
import { addFixtureRepository } from "../delivery/second-repository.fixture.js";
import {
  currentFixtureStreamRevision,
  fixtureImplementationDecisionRequest,
  importFixtureImplementationResult,
  inspectFixtureReview,
  landFixtureTargetCompletion,
  recordFixtureEvidence,
  registerFixtureControllerWindow,
} from "../review/controller-implementation-review-decision-service.fixture.js";
import {
  cleanupTargetTaskPlanningWorkspaceFixture,
  createTargetTaskPlanningWorkspaceFixture,
  planFixtureTargetTask,
  type TargetTaskPlanningWorkspaceFixture,
} from "../tasking/target-task-planning-service.fixture.js";

/**
 * 级别 2（能力；目录缺省是 1，状态经规划、投递、导入与评审工具的登记运行造出）：Controller 路由的两条规则（1.4.12
 * 批 N2）。包都锚全了验收条目，没有规划缺口。
 *
 * - 依赖还没被接受：投递规划带一条点名依赖的 `dependency-pending`（与 `prepare_delivery` 的拒绝同一判定），`next`
 *   跳过它；依赖被接受之后它不在了。被取代的依赖是 `dependency-superseded`（N1，`demand-controller-route-planning.test.ts`）。
 * - 同一种前沿按规划的先后排（已规划事件在审计里的次序，归档页编号读同一份），不按目标标识；`next` 跟着这个次序。
 *   目标标识由规划的幂等键确定，下面的键选得让标识的次序与规划的先后不同。
 * 选法的表在 `tests/kernel/next-projection.test.ts`，经公共工具一遍在 `tests/entrypoints/wakeflow-public-mcp-route-rules.test.ts`。
 */

useDisposableDurability();

const at = (time: string): UtcInstant => parseUtcInstant(`2026-08-29T${time}.000Z`);

async function readRoute(workspaceRoot: RootedDirectory, demandId: string) {
  const context = await openDemandOperationAuthorityContext(
    workspaceRoot,
    parseWakeflowDurableIdOfKind(demandId, "demand"),
    undefined,
  );
  try {
    const reading = await readDemandControllerRoute(
      context.demandRoot,
      context.ledgerRoot,
      context.loaded,
      { errorPath: "$demandRoot" },
    );
    const { history } = await readDemandResultReviewSources(context.demandRoot);
    return {
      ...reading,
      planned: history.taskPackages.map((source) => source.taskPackage.targetTaskId),
    };
  } finally {
    await closeDemandOperationAuthorityContext(context);
  }
}

/** 前沿写作 [种类, 目标]；Demand 一级的前沿没有目标。 */
function listed(route: Awaited<ReturnType<typeof readRoute>>["route"]) {
  return route.frontiers.map((frontier) => [
    frontier.kind,
    frontier.scope === "target" ? frontier.target.targetTaskId : null,
  ]);
}

function implementationDraft(fixture: Readonly<TargetTaskPlanningWorkspaceFixture>) {
  const draft = fixture.request.taskPackage;
  if (draft.workType !== "implementation") throw new Error("Expected an implementation draft.");
  return draft;
}

test("依赖还没被接受：投递规划带点名依赖的 dependency-pending，next 跳过它（prepare 照样拒绝）；依赖被接受之后阻塞项消失，next 是它的投递准备", async () => {
  const fixture = await createDeliveryWorkspaceFixture({ coverAllCriteria: true });
  try {
    await registerFixtureControllerWindow(fixture);
    const delivered = await deliverFixtureTarget(fixture);
    const t1 = fixture.targetTaskId;
    const planned = await planFixtureTargetTask(
      fixture,
      {
        idempotencyKey: "n2-dependent-b",
        expectedStreamRevision: null,
        taskPackage: {
          ...implementationDraft(fixture),
          assignment: addFixtureRepository(fixture, "B"),
          dependsOn: [t1],
        },
      },
      { clock: () => at("12:07:00") },
    );
    const t2 = planned.targetTask.targetTaskId;
    const pending = {
      kind: "dependency-pending",
      owner: "target-delivery-preparation",
      targetTaskId: t2,
      dependsOnTargetTaskId: t1,
    };
    // T1 在窗口里（导入归窗口），T2 是 Controller 的准备：没有这条阻塞项时 next 会是 T2。
    const atWindow = await readRoute(fixture.workspaceRoot, fixture.demandId);
    deepEqual(listed(atWindow.route), [
      ["implementation-target-result-import", t1],
      ["implementation-delivery-planning", t2],
    ]);
    deepEqual(atWindow.route.blockers, [pending]);
    equal(atWindow.route.disposition, "work-available");
    deepEqual(
      [atWindow.next.frontier, atWindow.next.owner, atWindow.next.subject?.targetTaskId],
      ["implementation-target-result-import", "target", t1],
    );
    deepEqual(atWindow.next.blockers, ["dependency-pending"]);
    await rejects(
      prepareFixtureDelivery(
        fixture,
        { targetTaskId: t2, idempotencyKey: "n2-prepare-b", expectedStreamRevision: null },
        { clock: () => at("12:07:10") },
      ),
      (error: unknown) => isWakeflowError(error) && error.reason === "dependency-pending",
    );

    const evidence = await recordFixtureEvidence(fixture);
    await importFixtureImplementationResult(fixture, delivered, { evidence });
    await landFixtureTargetCompletion(fixture, fixture.route);
    const reviewing = await readRoute(fixture.workspaceRoot, fixture.demandId);
    deepEqual(listed(reviewing.route), [
      ["implementation-result-review", t1],
      ["implementation-delivery-planning", t2],
    ]);
    deepEqual(reviewing.route.blockers, [pending]);
    equal(reviewing.next.subject?.targetTaskId, t1);

    const inspection = await inspectFixtureReview(fixture, t1);
    await IMPLEMENTATION_REVIEW_DECISION_TOOL.run(
      CODEX_TEST_HOST_RUNTIME,
      fixtureImplementationDecisionRequest(
        fixture,
        inspection,
        await currentFixtureStreamRevision(fixture),
      ),
      {
        clock: () => at("12:15:00"),
        uuidFactory: () => "4e4e4e4e-4e4e-4e4e-8e4e-4e4e4e4e4e4e",
        durability: DISPOSABLE_WORKSPACE_DURABILITY,
      },
    );
    const freed = await readRoute(fixture.workspaceRoot, fixture.demandId);
    deepEqual(listed(freed.route), [["implementation-delivery-planning", t2]]);
    deepEqual(freed.route.blockers, []);
    deepEqual(
      [freed.next.frontier, freed.next.subject?.targetTaskId],
      ["implementation-delivery-planning", t2],
    );
  } finally {
    await cleanupDeliveryWorkspaceFixture(fixture);
  }
});

test("两个、三个目标按规划的先后列出，不按标识，阻塞项也是；next 取规划在先的那个", async () => {
  const fixture = await createTargetTaskPlanningWorkspaceFixture({ coverAllCriteria: true });
  try {
    const plan = async (
      idempotencyKey: string,
      assignment?: ReturnType<typeof addFixtureRepository>,
      dependsOn?: ReturnType<typeof implementationDraft>["dependsOn"],
    ) =>
      (
        await planFixtureTargetTask(fixture, {
          idempotencyKey,
          expectedStreamRevision: null,
          taskPackage: {
            ...implementationDraft(fixture),
            ...(assignment ? { assignment } : {}),
            ...(dependsOn ? { dependsOn: [...dependsOn] } : {}),
          },
        })
      ).targetTask.targetTaskId;
    const first = await plan("n2-first");
    const second = await plan("n2-second", addFixtureRepository(fixture, "B"), [first]);
    // 前提：标识的次序与规划的先后相反（第二个的标识更小）。
    ok(second < first);
    const two = await readRoute(fixture.workspaceRoot, fixture.request.demandId);
    deepEqual(two.planned, [first, second]);
    deepEqual(listed(two.route), [
      ["implementation-delivery-planning", first],
      ["implementation-delivery-planning", second],
    ]);
    equal(two.next.subject?.targetTaskId, first);

    // 键选得让第三个的标识最小：标识的次序与规划的先后整个相反，两条阻塞项也就分得出按哪个排（评审 N5）。
    const third = await plan("n2-after-6", addFixtureRepository(fixture, "C"), [first]);
    ok(third < second && second < first);
    const three = await readRoute(fixture.workspaceRoot, fixture.request.demandId);
    deepEqual(three.planned, [first, second, third]);
    deepEqual(
      listed(three.route).map(([, targetTaskId]) => targetTaskId),
      [first, second, third],
    );
    deepEqual(
      three.route.blockers.map((blocker) =>
        "dependsOnTargetTaskId" in blocker
          ? [blocker.kind, blocker.targetTaskId, blocker.dependsOnTargetTaskId]
          : [blocker.kind],
      ),
      [
        ["dependency-pending", second, first],
        ["dependency-pending", third, first],
      ],
    );
    equal(three.next.frontier, "implementation-delivery-planning");
    equal(three.next.subject?.targetTaskId, first);
  } finally {
    await cleanupTargetTaskPlanningWorkspaceFixture(fixture);
  }
});
