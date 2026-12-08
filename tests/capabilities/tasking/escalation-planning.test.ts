import { deepEqual, equal, rejects } from "node:assert/strict";
import { test } from "node:test";
import { CONTINUE_DEMAND_TOOL } from "../../../src/capabilities/demand/tool.js";
import { IMPLEMENTATION_REVIEW_DECISION_TOOL } from "../../../src/capabilities/result-review/tool.js";
import { parseWakeflowDurableIdOfKind } from "../../../src/contracts/identity/wakeflow-durable-id.js";
import { parseUtcInstant, type UtcInstant } from "../../../src/foundation/time/utc-instant.js";
import { readDemandControllerRoute } from "../../../src/governance/controller/demand-controller-route.js";
import {
  closeDemandOperationAuthorityContext,
  openDemandOperationAuthorityContext,
} from "../../../src/governance/demand/demand-operation-authority-context.js";
import { isWakeflowError } from "../../../src/kernel/error.js";
import {
  cleanupDeliveryWorkspaceFixture,
  createDeliveryWorkspaceFixture,
  type DeliveryWorkspaceFixture,
  deliverFixtureTarget,
} from "../../governance/delivery/delivery-workspace.fixture.js";
import { addFixtureRepository } from "../../governance/delivery/second-repository.fixture.js";
import {
  currentFixtureStreamRevision,
  fixtureImplementationDecisionRequest,
  importFixtureImplementationResult,
  inspectFixtureReview,
  landFixtureTargetCompletion,
  recordFixtureEvidence,
  registerFixtureControllerWindow,
} from "../../governance/review/controller-implementation-review-decision-service.fixture.js";
import { planFixtureTargetTask } from "../../governance/tasking/target-task-planning-service.fixture.js";
import { useDisposableDurability } from "../../support/disposable-durability.js";
import { CODEX_TEST_HOST_RUNTIME } from "../../support/host-runtimes.js";
import { DISPOSABLE_WORKSPACE_DURABILITY } from "../../support/prepared-workspace.js";

/**
 * 级别 2（能力；规划、投递、导入、评审与记录回答都经各自工具的登记运行）：升级等使用者回答时的实现规划（1.4.12 批
 * N2，路线图裁决第 3 项 d）。A 的目标 T1 只锚 ac-1，升级之后：取代 T1 的包与依赖 T1 的包都被拒 `awaiting-decision`；
 * 另一个仓库里两样都不沾的包被接纳；路由在决定之后列出规划缺口（ac-2），`next` 是使用者的决定；T2 规划之后它的投递
 * 规划列在决定与缺口之间，`next` 是它（升级只停 T1 那一条线）；记下回答之后取代 T1 被接纳。经公共工具一遍在
 * `tests/entrypoints/wakeflow-public-mcp-escalation-planning.test.ts`。
 */

useDisposableDurability();

const at = (time: string): UtcInstant => parseUtcInstant(`2026-08-29T${time}.000Z`);

type PlannedPackage = NonNullable<
  NonNullable<Parameters<typeof planFixtureTargetTask>[1]>["taskPackage"]
>;

const refusedFor = (reason: string) => (error: unknown) =>
  isWakeflowError(error) && error.reason === reason;

async function readRoute(fixture: Readonly<DeliveryWorkspaceFixture>) {
  const context = await openDemandOperationAuthorityContext(
    fixture.workspaceRoot,
    parseWakeflowDurableIdOfKind(fixture.demandId, "demand"),
    undefined,
  );
  try {
    const { route, next } = await readDemandControllerRoute(
      context.demandRoot,
      context.ledgerRoot,
      context.loaded,
      { errorPath: "$demandRoot" },
    );
    return {
      disposition: route.disposition,
      listed: route.frontiers.map((frontier) =>
        frontier.scope === "demand" && "uncovered" in frontier
          ? [frontier.kind, frontier.uncovered]
          : [frontier.kind],
      ),
      next: [next.frontier, next.owner, next.suggestedTool],
    };
  } finally {
    await closeDemandOperationAuthorityContext(context);
  }
}

test("升级等回答：取代被升级的目标、依赖它的包被拒 awaiting-decision，另一个仓库里两样都不沾的被接纳；缺口列在决定之后，next 仍是决定；回答之后取代被接纳", async () => {
  const fixture = await createDeliveryWorkspaceFixture();
  try {
    await registerFixtureControllerWindow(fixture);
    const delivered = await deliverFixtureTarget(fixture);
    const t1 = parseWakeflowDurableIdOfKind(fixture.targetTaskId, "target-task");
    await importFixtureImplementationResult(fixture, delivered, {
      evidence: await recordFixtureEvidence(fixture),
    });
    await landFixtureTargetCompletion(fixture, fixture.route);
    await IMPLEMENTATION_REVIEW_DECISION_TOOL.run(
      CODEX_TEST_HOST_RUNTIME,
      fixtureImplementationDecisionRequest(
        fixture,
        await inspectFixtureReview(fixture, t1, { clock: () => at("12:15:00") }),
        await currentFixtureStreamRevision(fixture),
        "escalate",
        "n2-escalate-t1",
      ),
      {
        clock: () => at("12:15:00"),
        uuidFactory: () => "7a7a7a7a-7a7a-4a7a-8a7a-7a7a7a7a7a7a",
        durability: DISPOSABLE_WORKSPACE_DURABILITY,
      },
    );
    const draft = fixture.request.taskPackage;
    if (draft.workType !== "implementation") throw new Error("Expected an implementation draft.");
    const assignment = addFixtureRepository(fixture, "B");
    const plan = (idempotencyKey: string, taskPackage: PlannedPackage, time: string) =>
      planFixtureTargetTask(
        fixture,
        { idempotencyKey, expectedStreamRevision: null, taskPackage },
        { clock: () => at(time) },
      );
    const replacingT1 = {
      ...draft,
      lineage: { kind: "replacement" as const, replacesTargetTaskId: t1 },
    };

    // 缺口照样列出（实现规划仍被接纳），排在决定之后；被升级的目标开着，next 不选它。
    const awaiting = await readRoute(fixture);
    deepEqual(awaiting, {
      disposition: "awaiting-decision",
      listed: [["decision-required"], ["implementation-task-planning", ["ac-2"]]],
      next: ["decision-required", "user", "wakeflow_continue_demand"],
    });

    await rejects(plan("n2-replace-t1", replacingT1, "12:16:00"), refusedFor("awaiting-decision"));
    await rejects(
      plan("n2-depends-on-t1", { ...draft, assignment, dependsOn: [t1] }, "12:16:10"),
      refusedFor("awaiting-decision"),
    );
    const other = await plan("n2-other-repository", { ...draft, assignment }, "12:16:20");
    equal(other.status, "committed");
    // T2 只锚 ac-1：缺口照旧；T2 的投递规划列在决定之后、缺口之前，next 是它（Controller 的，不等回答）。
    deepEqual(await readRoute(fixture), {
      disposition: "awaiting-decision",
      listed: [
        ["decision-required"],
        ["implementation-delivery-planning"],
        ["implementation-task-planning", ["ac-2"]],
      ],
      next: ["implementation-delivery-planning", "controller", "wakeflow_prepare_delivery"],
    });

    const decision = { text: "“Replace it.”", chosenOption: null };
    const preview = await CONTINUE_DEMAND_TOOL.run(
      CODEX_TEST_HOST_RUNTIME,
      {
        root: fixture.workspacePath,
        mode: "preview",
        demandId: fixture.demandId,
        action: "record-decision",
        decision,
      },
      { clock: () => at("12:20:00"), durability: DISPOSABLE_WORKSPACE_DURABILITY },
    );
    if (preview.kind !== "WakeflowDemandContinuationPreview" || preview.planDigest === null) {
      throw new Error("Expected a ready decision plan.");
    }
    const recorded = await CONTINUE_DEMAND_TOOL.run(
      CODEX_TEST_HOST_RUNTIME,
      {
        root: fixture.workspacePath,
        mode: "apply",
        demandId: fixture.demandId,
        action: "record-decision",
        decision,
        planDigest: preview.planDigest,
      },
      { clock: () => at("12:20:00"), durability: DISPOSABLE_WORKSPACE_DURABILITY },
    );
    if (recorded.kind !== "WakeflowDemandContinuationMutation")
      throw new Error("Expected a mutation.");
    equal(recorded.disposition, "decision-recorded");

    // 回答之后 T1 停在 escalated，仍可取代：取代被接纳，T1 被取代。
    const replaced = await plan("n2-replace-t1-answered", replacingT1, "12:21:00");
    equal(replaced.status, "committed");
    deepEqual(
      { ...replaced.targetTask.lineage },
      { kind: "replacement", replacesTargetTaskId: t1 },
    );
  } finally {
    await cleanupDeliveryWorkspaceFixture(fixture);
  }
});
