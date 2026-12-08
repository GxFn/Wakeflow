import { deepEqual, equal, ok } from "node:assert/strict";
import { test } from "node:test";
import { PLAN_TARGET_TASK_CONTRACT } from "../../src/capabilities/tasking/contract.js";
import {
  cleanupDeliveryWorkspaceFixture,
  createDeliveryWorkspaceFixture,
  deliverFixtureTarget,
} from "../governance/delivery/delivery-workspace.fixture.js";
import { addFixtureRepository } from "../governance/delivery/second-repository.fixture.js";
import {
  cleanupTargetTaskPlanningWorkspaceFixture,
  createTargetTaskPlanningWorkspaceFixture,
} from "../governance/tasking/target-task-planning-service.fixture.js";
import { useDisposableDurability } from "../support/disposable-durability.js";
import {
  connectCodexWakeflowCaller,
  type WakeflowMcpNextShape as NextShape,
} from "./wakeflow-public-mcp-server.fixture.js";

useDisposableDurability();

/**
 * 级别 3（公共工具）：官方 Client 经公共工具看到 Controller 路由的两条规则（1.4.12 批 N2），每条一个用例；第三条
 * （升级等回答时列出仍接纳的工作）在 `wakeflow-public-mcp-route-escalation.test.ts`。
 *
 * - 依赖还没被接受：规划结果与 status 的 `next` 跳过等依赖的目标，status 列出 `dependency-pending`（接受依赖之后
 *   它不在了，见下面的路线状态表）。
 * - 三个目标按规划的先后列出（标识的次序不同），`next` 取规划在先的那个。
 * 路线与投影的状态表在 `tests/governance/controller/demand-controller-route-dependency-order.test.ts`。
 */

type Planned = Readonly<{ next: NextShape; targetTask: { targetTaskId: string } }>;

test("依赖还没被接受：规划结果与 status 的 next 跳过等依赖的目标，status 列出 dependency-pending", async () => {
  const fixture = await createDeliveryWorkspaceFixture({ coverAllCriteria: true });
  const { call, status, close } = await connectCodexWakeflowCaller(fixture);
  try {
    await deliverFixtureTarget(fixture);
    const t1 = fixture.targetTaskId;
    const planned = await call<Planned>(PLAN_TARGET_TASK_CONTRACT.name, {
      root: fixture.workspacePath,
      demandId: fixture.demandId,
      idempotencyKey: "mcp-n2-dependent-b",
      taskPackage: {
        ...fixture.request.taskPackage,
        assignment: addFixtureRepository(fixture, "B"),
        dependsOn: [t1],
      },
    });
    const t2 = planned.targetTask.targetTaskId;
    // T1 在窗口里（导入归窗口）：没有这条阻塞项时 next 会是 T2 的投递准备（Controller 的）。
    deepEqual(
      [planned.next.frontier, planned.next.subject?.targetTaskId],
      ["implementation-target-result-import", t1],
    );
    const waiting = await status();
    deepEqual(waiting.route.blockers, [
      {
        kind: "dependency-pending",
        owner: "target-delivery-preparation",
        targetTaskId: t2,
        dependsOnTargetTaskId: t1,
      },
    ]);
    equal(waiting.next.subject?.targetTaskId, t1);
  } finally {
    await close();
    await cleanupDeliveryWorkspaceFixture(fixture);
  }
});

test("三个目标按规划的先后列出、不按标识，next 取规划在先的那个", async () => {
  const fixture = await createTargetTaskPlanningWorkspaceFixture({ coverAllCriteria: true });
  const demandId = fixture.request.demandId;
  const { call, status, close } = await connectCodexWakeflowCaller({ ...fixture, demandId });
  try {
    const plan = async (idempotencyKey: string, assignment?: Readonly<Record<string, string>>) =>
      call<Planned>(PLAN_TARGET_TASK_CONTRACT.name, {
        root: fixture.workspacePath,
        demandId,
        idempotencyKey,
        taskPackage: { ...fixture.request.taskPackage, ...(assignment ? { assignment } : {}) },
      });
    const first = (await plan("mcp-order-first")).targetTask.targetTaskId;
    const second = (await plan("mcp-order-second", addFixtureRepository(fixture, "B"))).targetTask
      .targetTaskId;
    const third = await plan("mcp-order-third", addFixtureRepository(fixture, "C"));
    // 前提：按标识排是 third、first、second。
    ok(third.targetTask.targetTaskId < first && first < second);
    equal(third.next.subject?.targetTaskId, first);
    const listed = await status();
    deepEqual(
      listed.route.frontiers.map((frontier) => frontier.target?.targetTaskId),
      [first, second, third.targetTask.targetTaskId],
    );
    equal(listed.next.subject?.targetTaskId, first);
  } finally {
    await close();
    await cleanupTargetTaskPlanningWorkspaceFixture(fixture);
  }
});
