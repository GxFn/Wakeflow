import { deepEqual, equal } from "node:assert/strict";
import { test } from "node:test";
import { CONTINUE_DEMAND_CONTRACT } from "../../src/capabilities/demand/contract.js";
import { IMPLEMENTATION_REVIEW_DECISION_TOOL } from "../../src/capabilities/result-review/tool.js";
import { PLAN_TARGET_TASK_CONTRACT } from "../../src/capabilities/tasking/contract.js";
import {
  cleanupDeliveryWorkspaceFixture,
  createDeliveryWorkspaceFixture,
  deliverFixtureTarget,
} from "../governance/delivery/delivery-workspace.fixture.js";
import { addFixtureRepository } from "../governance/delivery/second-repository.fixture.js";
import {
  currentFixtureStreamRevision,
  fixtureImplementationDecisionRequest,
  importFixtureImplementationResult,
  inspectFixtureReview,
  landFixtureTargetCompletion,
  recordFixtureEvidence,
  registerFixtureControllerWindow,
} from "../governance/review/controller-implementation-review-decision-service.fixture.js";
import { useDisposableDurability } from "../support/disposable-durability.js";
import { CODEX_TEST_HOST_RUNTIME } from "../support/host-runtimes.js";
import { DISPOSABLE_WORKSPACE_DURABILITY } from "../support/prepared-workspace.js";
import { connectCodexWakeflowCaller } from "./wakeflow-public-mcp-server.fixture.js";

useDisposableDurability();

/**
 * 级别 3（公共工具）：升级等使用者回答时，官方 Client 经 `wakeflow_plan_target_task` 看到裁决第 3 项 d 的拒绝
 * （1.4.12 批 N2）：取代被升级的目标、依赖它的包都被拒 `precondition-failed/awaiting-decision`；另一个仓库里两样都
 * 不沾的包被接纳，它的投递准备是 `next`；status 在决定之后列出它与规划缺口；经 `wakeflow_continue_demand` 记下回答
 * 之后取代被接纳。能力级的同一张表在 `tests/capabilities/tasking/escalation-planning.test.ts`。
 */

test("升级等回答时经公共工具：取代与依赖被升级的目标被拒 awaiting-decision，别的仓库的规划被接纳、next 是它的投递准备，缺口列出；回答之后取代被接纳", async () => {
  const fixture = await createDeliveryWorkspaceFixture();
  const { call, refusal, status, close } = await connectCodexWakeflowCaller(fixture);
  try {
    await registerFixtureControllerWindow(fixture);
    const delivered = await deliverFixtureTarget(fixture);
    await importFixtureImplementationResult(fixture, delivered, {
      evidence: await recordFixtureEvidence(fixture),
    });
    await landFixtureTargetCompletion(fixture, fixture.route);
    await IMPLEMENTATION_REVIEW_DECISION_TOOL.run(
      CODEX_TEST_HOST_RUNTIME,
      fixtureImplementationDecisionRequest(
        fixture,
        await inspectFixtureReview(fixture, fixture.targetTaskId),
        await currentFixtureStreamRevision(fixture),
        "escalate",
        "mcp-n2-escalate-t1",
      ),
      { durability: DISPOSABLE_WORKSPACE_DURABILITY },
    );
    const t1 = fixture.targetTaskId;
    const draft = fixture.request.taskPackage;
    const assignment = addFixtureRepository(fixture, "B");
    const plan = (idempotencyKey: string, taskPackage: Readonly<Record<string, unknown>>) => ({
      root: fixture.workspacePath,
      demandId: fixture.demandId,
      idempotencyKey,
      taskPackage: { ...draft, ...taskPackage },
    });
    const replacingT1 = { lineage: { kind: "replacement", replacesTargetTaskId: t1 } };

    equal(
      await refusal(PLAN_TARGET_TASK_CONTRACT.name, plan("mcp-n2-replace-t1", replacingT1)),
      "precondition-failed/awaiting-decision",
    );
    equal(
      await refusal(
        PLAN_TARGET_TASK_CONTRACT.name,
        plan("mcp-n2-depends-on-t1", { assignment, dependsOn: [t1] }),
      ),
      "precondition-failed/awaiting-decision",
    );
    const other = await call<{ status: string; next: { frontier: string; owner: string } }>(
      PLAN_TARGET_TASK_CONTRACT.name,
      plan("mcp-n2-other-repository", { assignment }),
    );
    equal(other.status, "committed");
    // 新目标不等回答：它的投递准备是 Controller 的下一步，排在决定之后、缺口之前。
    deepEqual(
      [other.next.frontier, other.next.owner],
      ["implementation-delivery-planning", "controller"],
    );
    const awaiting = await status();
    equal(awaiting.route.disposition, "awaiting-decision");
    deepEqual(
      awaiting.route.frontiers.map((frontier) => frontier.kind),
      ["decision-required", "implementation-delivery-planning", "implementation-task-planning"],
    );
    equal(awaiting.next.frontier, "implementation-delivery-planning");

    const decision = { text: "“Replace it.”", chosenOption: null };
    const preview = await call<{ planDigest: string }>(CONTINUE_DEMAND_CONTRACT.name, {
      root: fixture.workspacePath,
      mode: "preview",
      demandId: fixture.demandId,
      action: "record-decision",
      decision,
    });
    await call(CONTINUE_DEMAND_CONTRACT.name, {
      root: fixture.workspacePath,
      mode: "apply",
      demandId: fixture.demandId,
      action: "record-decision",
      decision,
      planDigest: preview.planDigest,
    });
    const replaced = await call<{ status: string; targetTask: { lineage: unknown } }>(
      PLAN_TARGET_TASK_CONTRACT.name,
      plan("mcp-n2-replace-t1-answered", replacingT1),
    );
    equal(replaced.status, "committed");
    deepEqual(replaced.targetTask.lineage, { kind: "replacement", replacesTargetTaskId: t1 });
  } finally {
    await close();
    await cleanupDeliveryWorkspaceFixture(fixture);
  }
});
