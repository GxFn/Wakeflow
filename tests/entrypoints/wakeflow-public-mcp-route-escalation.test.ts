import { deepEqual, equal } from "node:assert/strict";
import { test } from "node:test";
import { PREPARE_DELIVERY_CONTRACT } from "../../src/capabilities/delivery/contract.js";
import { IMPLEMENTATION_REVIEW_DECISION_CONTRACT } from "../../src/capabilities/result-review/contract.js";
import { parseUtcInstant } from "../../src/foundation/time/utc-instant.js";
import {
  cleanupDeliveryWorkspaceFixture,
  createDeliveryWorkspaceFixture,
  DELIVERY_AUTHORED,
  deliverFixtureTarget,
} from "../governance/delivery/delivery-workspace.fixture.js";
import {
  addFixtureRepository,
  registerFixtureRepositoryWindow,
} from "../governance/delivery/second-repository.fixture.js";
import {
  currentFixtureStreamRevision,
  fixtureImplementationDecisionRequest,
  importFixtureImplementationResult,
  inspectFixtureReview,
  landFixtureTargetCompletion,
  recordFixtureEvidence,
  registerFixtureControllerWindow,
} from "../governance/review/controller-implementation-review-decision-service.fixture.js";
import { planFixtureTargetTask } from "../governance/tasking/target-task-planning-service.fixture.js";
import { useDisposableDurability } from "../support/disposable-durability.js";
import {
  connectCodexWakeflowCaller,
  type WakeflowMcpNextShape as NextShape,
} from "./wakeflow-public-mcp-server.fixture.js";

useDisposableDurability();

/**
 * 级别 3（公共工具）：升级只停它自己那一条线（1.4.12 批 N2，裁决第 3 项 d），官方 Client 经公共工具看到的那一面。
 * A 的目标 T1 升级时，B 的目标 T2 刚规划好：升级结果的 `next` 是 T2 的准备（Controller 的）；status 的路由在决定之后
 * 列出 T2 的投递规划，`next` 同样是它，动作里这个 Demand 有两条——先是这一步，紧跟着使用者欠的回答；经公共工具准备
 * T2 的投递被接纳。之后的重发、落地、导入与接受在 `tests/governance/controller/demand-controller-route-escalation.test.ts`。
 */

const at = (time: string) => parseUtcInstant(`2026-08-29T${time}.000Z`);

const view = (next: NextShape) => [next.frontier, next.owner, next.subject?.targetTaskId ?? null];

test("升级等回答、另一个仓库的目标刚规划：升级结果与 status 的 next 是它的准备，动作里紧跟着使用者的决定；准备经公共工具被接纳", async () => {
  const fixture = await createDeliveryWorkspaceFixture({ coverAllCriteria: true });
  const { call, status, close } = await connectCodexWakeflowCaller(fixture);
  try {
    await registerFixtureControllerWindow(fixture);
    const delivered = await deliverFixtureTarget(fixture);
    const draft = fixture.request.taskPackage;
    if (draft.workType !== "implementation") throw new Error("Expected an implementation draft.");
    const assignment = addFixtureRepository(fixture, "B");
    await registerFixtureRepositoryWindow(fixture, "B");
    const t2 = (
      await planFixtureTargetTask(
        fixture,
        {
          idempotencyKey: "mcp-n2-escalation-b",
          expectedStreamRevision: null,
          taskPackage: { ...draft, assignment },
        },
        { clock: () => at("12:07:00") },
      )
    ).targetTask.targetTaskId;
    await importFixtureImplementationResult(fixture, delivered, {
      evidence: await recordFixtureEvidence(fixture),
    });
    await landFixtureTargetCompletion(fixture, fixture.route);
    const escalated = await call<{ next: NextShape }>(
      IMPLEMENTATION_REVIEW_DECISION_CONTRACT.name,
      fixtureImplementationDecisionRequest(
        fixture,
        await inspectFixtureReview(fixture, fixture.targetTaskId),
        await currentFixtureStreamRevision(fixture),
        "escalate",
        "mcp-n2-escalate",
      ),
    );
    const prepareT2 = ["implementation-delivery-planning", "controller", t2];
    deepEqual(view(escalated.next), prepareT2);

    const awaiting = await status();
    equal(awaiting.route.disposition, "awaiting-decision");
    deepEqual(
      awaiting.route.frontiers.map((frontier) => frontier.kind),
      ["decision-required", "implementation-delivery-planning"],
    );
    deepEqual(view(awaiting.next), prepareT2);
    deepEqual(
      awaiting.nextActions
        .filter((action) => action.subject === fixture.demandId)
        .map((action) => [action.reason, action.owner, action.tool]),
      [
        ["implementation-delivery-planning", "controller", PREPARE_DELIVERY_CONTRACT.name],
        ["decision-required", "user", "wakeflow_continue_demand"],
      ],
    );

    const prepared = await call<{ status: string; next: NextShape }>(
      PREPARE_DELIVERY_CONTRACT.name,
      {
        root: fixture.workspacePath,
        demandId: fixture.demandId,
        idempotencyKey: "mcp-n2-prepare-b",
        targetTaskId: t2,
        authored: DELIVERY_AUTHORED,
        language: "zh-Hans",
      },
    );
    equal(prepared.status, "committed");
    deepEqual(view(prepared.next), ["implementation-host-effect-execution", "controller", t2]);
  } finally {
    await close();
    await cleanupDeliveryWorkspaceFixture(fixture);
  }
});
