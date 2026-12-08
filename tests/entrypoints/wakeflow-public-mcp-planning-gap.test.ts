import { deepEqual, equal, ok } from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { PREPARE_DELIVERY_CONTRACT } from "../../src/capabilities/delivery/contract.js";
import { STATUS_CONTRACT } from "../../src/capabilities/observation/contract.js";
import { IMPLEMENTATION_REVIEW_DECISION_CONTRACT } from "../../src/capabilities/result-review/contract.js";
import { PLAN_TARGET_TASK_CONTRACT } from "../../src/capabilities/tasking/contract.js";
import { createCodexWakeflowMcpServer } from "../../src/entrypoints/codex-wakeflow-mcp.js";
import {
  cleanupDeliveryWorkspaceFixture,
  createDeliveryWorkspaceFixture,
  DELIVERY_AUTHORED,
} from "../governance/delivery/delivery-workspace.fixture.js";
import { FIXTURE_REQUIREMENT_MARKDOWN } from "../governance/ledger/requirement-package.fixture.js";
import {
  cleanupControllerImplementationReviewDecisionServiceFixture,
  createControllerImplementationReviewDecisionServiceFixture,
} from "../governance/review/controller-implementation-review-decision-service.fixture.js";
import {
  cleanupTargetTaskPlanningWorkspaceFixture,
  createTargetTaskPlanningWorkspaceFixture,
  PLANNING_POD_ID,
  planFixtureTargetTask,
} from "../governance/tasking/target-task-planning-service.fixture.js";
import { useDisposableDurability } from "../support/disposable-durability.js";
import {
  connectWakeflowMcpServerForTest,
  wakeflowMcpTextContent as textContent,
} from "./wakeflow-public-mcp-server.fixture.js";

useDisposableDurability();

/**
 * 级别 3（公共工具）：官方 Client 经公共工具看到规划缺口与依赖阻塞项（1.4.12 批 N1，open-items K29）。
 *
 * 一条：controller-only 的 Demand 里只锚 ac-1 的目标被接受后，接受结果的 `next` 是实现任务规划，status 路线的规划
 * 前沿列出 `uncovered: ["ac-2"]`；规划锚 ac-2 的续接包之后缺口消失。另一条：第二个仓库里的 T2 依赖 T1，T1 还没接受
 * 时 T2 带 `dependency-pending`（批 N2），T3 取代 T1 之后，T2 在 status 里带点名 T3 的 `dependency-superseded` 阻塞项，`next` 取能动的 T3，`prepare_delivery` 拒绝
 * T2；再取代 T2 之后阻塞项消失。还有一条：21 条没锚到的条目时规划前沿按全集顺序列出前 20 条，status 的结果照样被
 * 结果 Schema 接纳（上限 20）。路线、前沿与投影各自的状态表在 `tests/governance/controller/demand-controller-route-planning.test.ts`，
 * 经工具走一遍各个状态在 `tests/capabilities/observation/status-planning-gap.test.ts`。
 */

interface NextShape {
  readonly frontier: string | null;
  readonly owner: string;
  readonly suggestedTool: string | null;
  readonly blockers: readonly string[];
  readonly subject?: { readonly targetTaskId?: string };
}

interface StatusRouteShape {
  readonly route: {
    readonly disposition: string;
    readonly frontiers: readonly Readonly<Record<string, unknown>>[];
    readonly blockers: readonly Readonly<Record<string, unknown>>[];
  };
}

test("controller-only：只锚 ac-1 的目标被接受后，next 是实现任务规划，status 的规划前沿列出 ac-2；规划 ac-2 之后缺口消失", async () => {
  const fixture = await createControllerImplementationReviewDecisionServiceFixture();
  const { client, close } = await connectWakeflowMcpServerForTest(
    createCodexWakeflowMcpServer("1.0.0-test"),
  );
  const status = async (): Promise<StatusRouteShape> => {
    const result = await client.callTool({
      name: STATUS_CONTRACT.name,
      arguments: { root: fixture.workspacePath, demandId: fixture.demandId },
    });
    equal(result.isError, undefined, textContent(result));
    return result.structuredContent as unknown as StatusRouteShape;
  };
  try {
    const accepted = await client.callTool({
      name: IMPLEMENTATION_REVIEW_DECISION_CONTRACT.name,
      arguments: fixture.decisionRequest,
    });
    equal(accepted.isError, undefined, textContent(accepted));
    const acceptedNext = (accepted.structuredContent as { next: NextShape }).next;
    equal(acceptedNext.frontier, "implementation-task-planning");
    equal(acceptedNext.suggestedTool, "wakeflow_plan_target_task");
    equal(acceptedNext.owner, "controller");

    deepEqual((await status()).route.frontiers, [
      {
        scope: "demand",
        kind: "implementation-task-planning",
        owner: "target-task-planning",
        uncovered: ["ac-2"],
      },
    ]);

    const draft = fixture.request.taskPackage;
    if (draft.workType !== "implementation") throw new Error("Expected an implementation draft.");
    const planned = await client.callTool({
      name: PLAN_TARGET_TASK_CONTRACT.name,
      arguments: {
        root: fixture.workspacePath,
        demandId: fixture.demandId,
        idempotencyKey: "mcp-plan-gap-ac-2",
        taskPackage: {
          ...draft,
          acceptanceAnchors: [
            {
              anchorId: "criterion-ac-2",
              claim: "ac-2 成立",
              probe: "核对 ac-2",
              expected: "ac-2 成立",
              requirementRef: {
                recordDigest: fixture.recordDigest,
                sectionAnchor: "acceptance-criteria",
                itemId: "ac-2",
              },
            },
          ],
          lineage: { kind: "continuation", continuesTargetTaskId: fixture.targetTaskId },
        },
      },
    });
    equal(planned.isError, undefined, textContent(planned));
    const plannedResult = planned.structuredContent as {
      readonly next: NextShape;
      readonly targetTask: { readonly targetTaskId: string };
    };
    equal(plannedResult.next.frontier, "implementation-delivery-planning");
    equal(plannedResult.next.subject?.targetTaskId, plannedResult.targetTask.targetTaskId);
    deepEqual(
      (await status()).route.frontiers.map((frontier) => frontier.kind),
      ["implementation-delivery-planning"],
    );
  } finally {
    await close();
    await cleanupControllerImplementationReviewDecisionServiceFixture(fixture);
  }
});

test("第二个仓库里的 T2 依赖 T1，T3 取代 T1：T2 带点名 T3 的 dependency-superseded 阻塞项，next 取能动的 T3，prepare_delivery 拒绝 T2；再取代 T2，阻塞项消失", async () => {
  const fixture = await createDeliveryWorkspaceFixture({ coverAllCriteria: true });
  const { client, close } = await connectWakeflowMcpServerForTest(
    createCodexWakeflowMcpServer("1.0.0-test"),
  );
  const status = async (): Promise<StatusRouteShape & { readonly next: NextShape }> => {
    const result = await client.callTool({
      name: STATUS_CONTRACT.name,
      arguments: { root: fixture.workspacePath, demandId: fixture.demandId },
    });
    equal(result.isError, undefined, textContent(result));
    return result.structuredContent as unknown as StatusRouteShape & { readonly next: NextShape };
  };
  const draft = fixture.request.taskPackage;
  if (draft.workType !== "implementation") throw new Error("Expected an implementation draft.");
  const plan = async (idempotencyKey: string, taskPackage: Readonly<Record<string, unknown>>) => {
    const result = await client.callTool({
      name: PLAN_TARGET_TASK_CONTRACT.name,
      arguments: {
        root: fixture.workspacePath,
        demandId: fixture.demandId,
        idempotencyKey,
        taskPackage: { ...draft, ...taskPackage },
      },
    });
    equal(result.isError, undefined, textContent(result));
    return result.structuredContent as {
      readonly next: NextShape;
      readonly targetTask: { readonly targetTaskId: string };
    };
  };
  try {
    // 第二个产品仓库与它的窗口（同一个 pod）。
    const repositoryB = "repository_bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
    const windowB = "window_dddddddd-dddd-4ddd-8ddd-dddddddddddd";
    const configPath = path.join(fixture.workspacePath, "wakeflow.config.json");
    const config = JSON.parse(readFileSync(configPath, "utf8"));
    mkdirSync(path.join(fixture.fixtureRoot, "ProductB"), { recursive: true, mode: 0o755 });
    config.topology.repositories.push({
      repositoryId: repositoryB,
      path: "../ProductB",
      displayName: "Product B",
      instructionManagement: "owner-managed",
    });
    config.topology.windows.push({
      windowId: windowB,
      podId: PLANNING_POD_ID,
      role: "product",
      displayName: "Product B",
      root: { kind: "repository", repositoryId: repositoryB },
    });
    writeFileSync(configPath, `${JSON.stringify(config, null, 2)}\n`, { mode: 0o644 });

    const t1 = fixture.targetTaskId;
    const dependent = await plan("mcp-plan-dependent-b", {
      assignment: { repositoryId: repositoryB, windowId: windowB },
      dependsOn: [t1],
    });
    const t2 = dependent.targetTask.targetTaskId;
    // T1 还没接受：T2 带点名 T1 的 `dependency-pending`（1.4.12 批 N2；此前没有阻塞项）。
    deepEqual((await status()).route.blockers, [
      {
        kind: "dependency-pending",
        owner: "target-delivery-preparation",
        targetTaskId: t2,
        dependsOnTargetTaskId: t1,
      },
    ]);

    const replacing = await plan("mcp-plan-replacing-t1", {
      lineage: { kind: "replacement", replacesTargetTaskId: t1 },
    });
    const t3 = replacing.targetTask.targetTaskId;
    const blocked = await status();
    equal(blocked.route.disposition, "work-available");
    deepEqual(blocked.route.blockers, [
      {
        kind: "dependency-superseded",
        owner: "target-task-planning",
        targetTaskId: t2,
        dependsOnTargetTaskId: t1,
        supersededByTargetTaskId: t3,
      },
    ]);
    // T2 被点名不算能动：next 是 T3 的投递准备。
    equal(blocked.next.frontier, "implementation-delivery-planning");
    equal(blocked.next.subject?.targetTaskId, t3);
    deepEqual(blocked.next.blockers, ["dependency-superseded"]);

    const refused = await client.callTool({
      name: PREPARE_DELIVERY_CONTRACT.name,
      arguments: {
        root: fixture.workspacePath,
        demandId: fixture.demandId,
        idempotencyKey: "mcp-prepare-dependent",
        targetTaskId: t2,
        authored: DELIVERY_AUTHORED,
        language: "en",
      },
    });
    equal(refused.isError, true);
    ok(textContent(refused).includes(`dependency-pending:${t1}`), textContent(refused));

    await plan("mcp-plan-freed", {
      assignment: { repositoryId: repositoryB, windowId: windowB },
      lineage: { kind: "replacement", replacesTargetTaskId: t2 },
    });
    const route = (await status()).route;
    equal(route.disposition, "work-available");
    deepEqual(route.blockers, []);
  } finally {
    await close();
    await cleanupDeliveryWorkspaceFixture(fixture);
  }
});

test("21 条没锚到的条目：status 的规划前沿按全集顺序列出前 20 条，结果照样被结果 Schema 接纳", async () => {
  // 22 条标准，包只锚 ac-1：没锚到的是 ac-2…ac-22，按全集顺序（ac-10 在 ac-9 之后）列出前 20 条，ac-22 不列。
  const requirementMarkdown = FIXTURE_REQUIREMENT_MARKDOWN.replace(
    /^- AC-2.*$/mu,
    Array.from(
      { length: 21 },
      (_, index) => `- AC-${index + 2} Independent criterion ${index + 2}.`,
    ).join("\n"),
  );
  const fixture = await createTargetTaskPlanningWorkspaceFixture({ requirementMarkdown });
  const { client, close } = await connectWakeflowMcpServerForTest(
    createCodexWakeflowMcpServer("1.0.0-test"),
  );
  try {
    await planFixtureTargetTask(fixture);
    const result = await client.callTool({
      name: STATUS_CONTRACT.name,
      arguments: { root: fixture.workspacePath, demandId: fixture.request.demandId },
    });
    equal(result.isError, undefined, textContent(result));
    const route = (result.structuredContent as unknown as StatusRouteShape).route;
    deepEqual(route.frontiers.at(-1), {
      scope: "demand",
      kind: "implementation-task-planning",
      owner: "target-task-planning",
      uncovered: Array.from({ length: 20 }, (_, index) => `ac-${index + 2}`),
    });
  } finally {
    await close();
    await cleanupTargetTaskPlanningWorkspaceFixture(fixture);
  }
});
