import { deepEqual, equal, rejects } from "node:assert/strict";
import { test } from "node:test";
import {
  COMPLETE_DEMAND_TOOL,
  CONTINUE_DEMAND_TOOL,
} from "../../../src/capabilities/demand/tool.js";
import { REARM_DELIVERY_TOOL } from "../../../src/capabilities/delivery/tool.js";
import { IMPLEMENTATION_REVIEW_DECISION_TOOL } from "../../../src/capabilities/result-review/tool.js";
import { PLAN_TARGET_TASK_TOOL } from "../../../src/capabilities/tasking/tool.js";
import { parseWakeflowDurableIdOfKind } from "../../../src/contracts/identity/wakeflow-durable-id.js";
import type { RootedDirectory } from "../../../src/foundation/filesystem/rooted-directory.js";
import { parseUtcInstant, type UtcInstant } from "../../../src/foundation/time/utc-instant.js";
import { readDemandControllerRoute } from "../../../src/governance/controller/demand-controller-route.js";
import {
  closeDemandOperationAuthorityContext,
  openDemandOperationAuthorityContext,
} from "../../../src/governance/demand/demand-operation-authority-context.js";
import { isWakeflowError } from "../../../src/kernel/error.js";
import { useDisposableDurability } from "../../support/disposable-durability.js";
import { CODEX_TEST_HOST_RUNTIME } from "../../support/host-runtimes.js";
import { DISPOSABLE_WORKSPACE_DURABILITY } from "../../support/prepared-workspace.js";
import {
  cleanupDeliveryWorkspaceFixture,
  createDeliveryWorkspaceFixture,
  type DeliveryWorkspaceFixture,
  deliverFixtureTarget,
  landFixturePrompt,
  loadFixtureDeliveryEnvelope,
  prepareFixtureDelivery,
  recordFixtureDeliveryOutcome,
} from "../delivery/delivery-workspace.fixture.js";
import {
  addFixtureRepository,
  registerFixtureRepositoryWindow,
} from "../delivery/second-repository.fixture.js";
import {
  currentFixtureStreamRevision,
  fixtureImplementationDecisionRequest,
  importFixtureImplementationResult,
  inspectFixtureReview,
  landFixtureTargetCompletion,
  recordFixtureEvidence,
  registerFixtureControllerWindow,
} from "../review/controller-implementation-review-decision-service.fixture.js";
import { planFixtureTargetTask } from "../tasking/target-task-planning-service.fixture.js";
import { createTestTaskPackageRequestFixture } from "../tasking/test-task-planning.fixture.js";

/**
 * 级别 2（能力；目录缺省是 1，状态经规划、投递、导入与评审工具的登记运行造出）：升级只停它自己那一条线（1.4.12
 * 批 N2，路线图裁决第 3 项 d）。三个仓库：A 的目标 T1 升级；B 的 T2 不沾它；C 的 T3 依赖它。先证明两条排除：
 * 对 T1 的准备与重发被它的阶段拒绝，对 T3 的准备被拒 `dependency-pending`。然后在回答之前把 T2 走完——列出、
 * `next` 点名、被接纳的准备，一次发送前被拒与它的重发，落地、导入、接受——每一步断言路由列出什么、`next` 选什么；
 * 决定一直列在第一个，处置一直是 `awaiting-decision`，T1 从不列出，T3 一直带着点名 T1 的阻塞项。
 * 第二条：T1 的升级已回答、T2 的升级在等时，T1 的再决定照常（检查提供它的决定，接受被接纳），之后 Demand 仍等
 * T2 的回答（第二次复审 F1）。
 * 选法的表在 `tests/kernel/next-projection.test.ts`，经公共工具一遍在 `tests/entrypoints/wakeflow-public-mcp-route-escalation.test.ts`。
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
    const { route, next } = await readDemandControllerRoute(
      context.demandRoot,
      context.ledgerRoot,
      context.loaded,
      { errorPath: "$demandRoot" },
    );
    equal(route.disposition, "awaiting-decision");
    return {
      listed: route.frontiers.map((frontier) => [
        frontier.kind,
        frontier.scope === "target" ? frontier.target.targetTaskId : null,
      ]),
      blockers: route.blockers.map((blocker) => [
        blocker.kind,
        "targetTaskId" in blocker ? blocker.targetTaskId : null,
      ]),
      next: [next.frontier, next.owner, next.suggestedTool, next.subject?.targetTaskId ?? null],
    };
  } finally {
    await closeDemandOperationAuthorityContext(context);
  }
}

async function decide(
  fixture: Readonly<DeliveryWorkspaceFixture>,
  targetTaskId: string,
  decision: "accept" | "escalate",
  time: string,
  uuid: string,
) {
  const inspection = await inspectFixtureReview(fixture, targetTaskId, { clock: () => at(time) });
  return IMPLEMENTATION_REVIEW_DECISION_TOOL.run(
    CODEX_TEST_HOST_RUNTIME,
    fixtureImplementationDecisionRequest(
      fixture,
      inspection,
      await currentFixtureStreamRevision(fixture),
      decision,
      `n2-${decision}-${time}`,
    ),
    { clock: () => at(time), uuidFactory: () => uuid, durability: DISPOSABLE_WORKSPACE_DURABILITY },
  );
}

/** 以阻塞项拒绝，`details.blocker` 是完整的阻塞项。 */
const refusedAs = (blocker: string) => (error: unknown) =>
  isWakeflowError(error) && error.toPublicDetails().details?.blocker === blocker;

test("升级只停它自己那一条线：对被升级目标的准备与重发被阶段拒绝，依赖它的被拒 dependency-pending；别的仓库的目标在回答之前准备、重发、落地、导入、接受，决定一直列在第一个", async () => {
  const fixture = await createDeliveryWorkspaceFixture({ coverAllCriteria: true });
  try {
    await registerFixtureControllerWindow(fixture);
    const delivered = await deliverFixtureTarget(fixture);
    const t1 = fixture.targetTaskId;
    const draft = fixture.request.taskPackage;
    if (draft.workType !== "implementation") throw new Error("Expected an implementation draft.");
    const assignmentB = addFixtureRepository(fixture, "B");
    const routeB = await registerFixtureRepositoryWindow(fixture, "B");
    const assignmentC = addFixtureRepository(fixture, "C");
    const plan = async (key: string, taskPackage: typeof draft, time: string) =>
      (
        await planFixtureTargetTask(
          fixture,
          { idempotencyKey: key, expectedStreamRevision: null, taskPackage },
          { clock: () => at(time) },
        )
      ).targetTask.targetTaskId;
    const t2 = await plan("n2-plan-b", { ...draft, assignment: assignmentB }, "12:07:00");
    const t3 = await plan(
      "n2-plan-c",
      { ...draft, assignment: assignmentC, dependsOn: [t1] },
      "12:07:05",
    );
    const evidence = await recordFixtureEvidence(fixture);
    await importFixtureImplementationResult(fixture, delivered, { evidence });
    await landFixtureTargetCompletion(fixture, fixture.route);
    await decide(fixture, t1, "escalate", "12:15:00", "5e5e5e5e-5e5e-4e5e-8e5e-5e5e5e5e5e5e");

    // 两条排除：对 T1 的准备与重发按它的阶段被拒，依赖 T1 的 T3 被拒 dependency-pending。
    await rejects(
      prepareFixtureDelivery(
        fixture,
        { targetTaskId: t1, idempotencyKey: "n2-prepare-t1", expectedStreamRevision: null },
        { clock: () => at("12:15:10") },
      ),
      refusedAs("target-phase:escalated"),
    );
    await rejects(
      REARM_DELIVERY_TOOL.run(
        CODEX_TEST_HOST_RUNTIME,
        {
          root: fixture.workspacePath,
          demandId: fixture.demandId,
          idempotencyKey: "n2-rearm-t1",
          deliveryId: delivered.prepared.delivery.deliveryId,
        },
        { clock: () => at("12:15:15"), durability: DISPOSABLE_WORKSPACE_DURABILITY },
      ),
      refusedAs("target-phase:escalated"),
    );
    await rejects(
      prepareFixtureDelivery(
        fixture,
        { targetTaskId: t3, idempotencyKey: "n2-prepare-t3", expectedStreamRevision: null },
        { clock: () => at("12:15:20") },
      ),
      refusedAs(`dependency-pending:${t1}`),
    );

    const waiting = ["awaiting-decision", null];
    const t3Waits = ["dependency-pending", t3];
    deepEqual(await readRoute(fixture.workspaceRoot, fixture.demandId), {
      listed: [
        ["decision-required", null],
        ["implementation-delivery-planning", t2],
        ["implementation-delivery-planning", t3],
      ],
      blockers: [waiting, t3Waits],
      next: ["implementation-delivery-planning", "controller", "wakeflow_prepare_delivery", t2],
    });
    const preparedB = await prepareFixtureDelivery(
      fixture,
      { targetTaskId: t2, idempotencyKey: "n2-prepare-b", expectedStreamRevision: null },
      { clock: () => at("12:16:00") },
    );
    deepEqual((await readRoute(fixture.workspaceRoot, fixture.demandId)).next, [
      "implementation-host-effect-execution",
      "controller",
      "wakeflow_record_delivery_outcome",
      t2,
    ]);

    // 一次发送前被拒：重发列出、被点名、被接纳。
    const rejected = await recordFixtureDeliveryOutcome(
      fixture,
      preparedB,
      {
        idempotencyKey: "n2-outcome-b-rejected",
        expectedStreamRevision: null,
        attempt: {
          status: "failed-before-send",
          failure: { code: "session-absent", summary: "the bound session no longer exists" },
        },
        readback: { status: "unavailable" },
        observedAt: at("12:16:30"),
      },
      { clock: () => at("12:16:30") },
    );
    equal(rejected.outcome.disposition, "rejected-before-send");
    deepEqual(await readRoute(fixture.workspaceRoot, fixture.demandId), {
      listed: [
        ["decision-required", null],
        ["implementation-host-effect-rearm", t2],
        ["implementation-delivery-planning", t3],
      ],
      blockers: [waiting, t3Waits],
      next: ["implementation-host-effect-rearm", "controller", "wakeflow_rearm_delivery", t2],
    });
    const rearmed = await REARM_DELIVERY_TOOL.run(
      CODEX_TEST_HOST_RUNTIME,
      {
        root: fixture.workspacePath,
        demandId: fixture.demandId,
        idempotencyKey: "n2-rearm-b",
        deliveryId: preparedB.delivery.deliveryId,
      },
      { clock: () => at("12:17:00"), durability: DISPOSABLE_WORKSPACE_DURABILITY },
    );
    equal(rearmed.status, "rearmed");
    const fence = rearmed.permit.fence;
    if (fence === null) throw new Error("Expected a target rearm fence.");

    // 落地、记结局：导入归窗口，T3 被点名，next 是使用者的决定。
    const landed = await landFixturePrompt(
      fixture,
      routeB,
      preparedB.permit.prompt,
      at("12:17:30"),
    );
    const recorded = await recordFixtureDeliveryOutcome(
      fixture,
      {
        ...preparedB,
        permit: { ...rearmed.permit, fence },
        event: rearmed.event,
        delivery: { ...preparedB.delivery, generation: rearmed.delivery.generation },
      },
      { idempotencyKey: "n2-outcome-b", expectedStreamRevision: null, observedAt: at("12:18:00") },
      { clock: () => at("12:18:00") },
    );
    equal(recorded.outcome.disposition, "accepted");
    deepEqual(await readRoute(fixture.workspaceRoot, fixture.demandId), {
      listed: [
        ["decision-required", null],
        ["implementation-target-result-import", t2],
        ["implementation-delivery-planning", t3],
      ],
      blockers: [waiting, t3Waits],
      next: ["decision-required", "user", "wakeflow_continue_demand", null],
    });

    // 结果回来：评审是 Controller 的一步，检查不提供第二次升级（它会被拒），接受被接纳。
    await importFixtureImplementationResult(
      fixture,
      {
        prepared: preparedB,
        landed,
        recorded,
        envelope: await loadFixtureDeliveryEnvelope(fixture, preparedB.delivery.deliveryId),
      },
      { idempotencyKey: "n2-import-b", evidence, reportedAt: at("12:19:00") },
    );
    await landFixtureTargetCompletion(fixture, routeB, at("12:19:30"));
    deepEqual((await readRoute(fixture.workspaceRoot, fixture.demandId)).next, [
      "implementation-result-review",
      "controller",
      "wakeflow_record_implementation_review_decision",
      t2,
    ]);
    const inspection = await inspectFixtureReview(fixture, t2, { clock: () => at("12:20:00") });
    deepEqual([...inspection.reviewUnit.allowedDecisions], ["accept", "rework", "blocked"]);
    await rejects(
      decide(fixture, t2, "escalate", "12:20:10", "5f5f5f5f-5f5f-4f5f-8f5f-5f5f5f5f5f5f"),
      (error: unknown) => isWakeflowError(error) && error.reason === "decision-rejected",
    );
    await decide(fixture, t2, "accept", "12:21:00", "6a6a6a6a-6a6a-4a6a-8a6a-6a6a6a6a6a6a");
    deepEqual(await readRoute(fixture.workspaceRoot, fixture.demandId), {
      listed: [
        ["decision-required", null],
        ["implementation-delivery-planning", t3],
      ],
      blockers: [waiting, t3Waits],
      next: ["decision-required", "user", "wakeflow_continue_demand", null],
    });
  } finally {
    await cleanupDeliveryWorkspaceFixture(fixture);
  }
});

/** 记下使用者对等待中那次升级的回答（预览、应用）。 */
async function recordAnswer(fixture: Readonly<DeliveryWorkspaceFixture>, time: string) {
  const decision = { text: "“Go on with the current result.”", chosenOption: null };
  const options = { clock: () => at(time), durability: DISPOSABLE_WORKSPACE_DURABILITY };
  const preview = await CONTINUE_DEMAND_TOOL.run(
    CODEX_TEST_HOST_RUNTIME,
    {
      root: fixture.workspacePath,
      mode: "preview",
      demandId: fixture.demandId,
      action: "record-decision",
      decision,
    },
    options,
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
    options,
  );
  if (recorded.kind !== "WakeflowDemandContinuationMutation")
    throw new Error("Expected a mutation.");
  equal(recorded.disposition, "decision-recorded");
}

/** 升级之后的再决定：带指向那次升级的 `decision-recorded` 恢复依据。 */
async function redecide(
  fixture: Readonly<DeliveryWorkspaceFixture>,
  escalated: Awaited<ReturnType<typeof decide>>,
  time: string,
  uuid: string,
) {
  const escalationEventId = escalated.attached.escalationEventId;
  if (escalationEventId === null) throw new Error("Expected an escalation event.");
  const inspection = await inspectFixtureReview(fixture, escalated.target.targetTaskId, {
    clock: () => at(time),
  });
  return IMPLEMENTATION_REVIEW_DECISION_TOOL.run(
    CODEX_TEST_HOST_RUNTIME,
    {
      ...fixtureImplementationDecisionRequest(
        fixture,
        inspection,
        await currentFixtureStreamRevision(fixture),
        "accept",
        `f1-redecide-${time}`,
      ),
      resumption: {
        previousDecisionId: escalated.decision.targetReviewDecisionId,
        basis: { kind: "decision-recorded", escalationEventId },
        summary: "The user answered: go on with the current result.",
      },
    },
    { clock: () => at(time), uuidFactory: () => uuid, durability: DISPOSABLE_WORKSPACE_DURABILITY },
  );
}

test("别的目标的升级在等时，此前回答过升级的目标照常再决定：检查提供它的决定，接受被接纳；之后 Demand 仍等那次回答，那个目标的再决定、完成与测试规划仍被拒 awaiting-decision", async () => {
  const fixture = await createDeliveryWorkspaceFixture({
    coverAllCriteria: true,
    testingMode: "real-environment",
  });
  try {
    await registerFixtureControllerWindow(fixture);
    const delivered = await deliverFixtureTarget(fixture);
    const t1 = fixture.targetTaskId;
    const draft = fixture.request.taskPackage;
    if (draft.workType !== "implementation") throw new Error("Expected an implementation draft.");
    const assignmentB = addFixtureRepository(fixture, "B");
    const routeB = await registerFixtureRepositoryWindow(fixture, "B");
    const t2 = (
      await planFixtureTargetTask(
        fixture,
        {
          idempotencyKey: "f1-plan-b",
          expectedStreamRevision: null,
          taskPackage: { ...draft, assignment: assignmentB },
        },
        { clock: () => at("12:07:00") },
      )
    ).targetTask.targetTaskId;
    const evidence = await recordFixtureEvidence(fixture);
    await importFixtureImplementationResult(fixture, delivered, { evidence });
    await landFixtureTargetCompletion(fixture, fixture.route);
    const preparedB = await prepareFixtureDelivery(
      fixture,
      { targetTaskId: t2, idempotencyKey: "f1-prepare-b", expectedStreamRevision: null },
      { clock: () => at("12:16:00") },
    );
    const landed = await landFixturePrompt(
      fixture,
      routeB,
      preparedB.permit.prompt,
      at("12:16:30"),
    );
    const recorded = await recordFixtureDeliveryOutcome(
      fixture,
      preparedB,
      { idempotencyKey: "f1-outcome-b", expectedStreamRevision: null, observedAt: at("12:17:00") },
      { clock: () => at("12:17:00") },
    );
    await importFixtureImplementationResult(
      fixture,
      {
        prepared: preparedB,
        landed,
        recorded,
        envelope: await loadFixtureDeliveryEnvelope(fixture, preparedB.delivery.deliveryId),
      },
      { idempotencyKey: "f1-import-b", evidence, reportedAt: at("12:19:00") },
    );
    await landFixtureTargetCompletion(fixture, routeB, at("12:19:30"));

    // T1 升级并被回答；T2 升级，在等。
    const escalatedT1 = await decide(
      fixture,
      t1,
      "escalate",
      "12:20:00",
      "7b7b7b7b-7b7b-4b7b-8b7b-7b7b7b7b7b7b",
    );
    await recordAnswer(fixture, "12:20:30");
    const escalatedT2 = await decide(
      fixture,
      t2,
      "escalate",
      "12:21:00",
      "7c7c7c7c-7c7c-4c7c-8c7c-7c7c7c7c7c7c",
    );
    const waiting = ["awaiting-decision", null];

    // T1 的检查提供它的决定（第二次升级除外），路由列出它的评审，next 是它；接受被接纳。
    const inspection = await inspectFixtureReview(fixture, t1, { clock: () => at("12:21:30") });
    deepEqual([...inspection.reviewUnit.allowedDecisions], ["accept", "rework", "blocked"]);
    deepEqual(
      { ...inspection.reviewUnit.resumptionBasis },
      {
        kind: "decision-recorded",
        escalationEventId: escalatedT1.attached.escalationEventId,
        answered: true,
      },
    );
    deepEqual(await readRoute(fixture.workspaceRoot, fixture.demandId), {
      listed: [
        ["decision-required", null],
        ["implementation-result-review", t1],
      ],
      blockers: [waiting],
      next: [
        "implementation-result-review",
        "controller",
        "wakeflow_record_implementation_review_decision",
        t1,
      ],
    });
    const accepted = await redecide(
      fixture,
      escalatedT1,
      "12:22:00",
      "7d7d7d7d-7d7d-4d7d-8d7d-7d7d7d7d7d7d",
    );
    equal(accepted.target.phase, "accepted");

    // 之后 Demand 仍等 T2 的回答：决定仍归使用者；T2 的再决定、完成与测试规划仍被拒。
    deepEqual(await readRoute(fixture.workspaceRoot, fixture.demandId), {
      listed: [["decision-required", null]],
      blockers: [waiting],
      next: ["decision-required", "user", "wakeflow_continue_demand", null],
    });
    await rejects(
      redecide(fixture, escalatedT2, "12:22:30", "7e7e7e7e-7e7e-4e7e-8e7e-7e7e7e7e7e7e"),
      refusedAs("awaiting-decision"),
    );
    const completion = await COMPLETE_DEMAND_TOOL.run(
      CODEX_TEST_HOST_RUNTIME,
      { root: fixture.workspacePath, mode: "preview", demandId: fixture.demandId },
      { clock: () => at("12:23:00"), durability: DISPOSABLE_WORKSPACE_DURABILITY },
    );
    if (completion.kind !== "WakeflowDemandCompletionPreview")
      throw new Error("Expected a preview.");
    equal(completion.status, "blocked");
    equal(completion.blockers.includes("awaiting-decision"), true);
    await rejects(
      PLAN_TARGET_TASK_TOOL.run(
        CODEX_TEST_HOST_RUNTIME,
        {
          root: fixture.workspacePath,
          demandId: fixture.demandId,
          idempotencyKey: "f1-plan-test",
          expectedStreamRevision: await currentFixtureStreamRevision(fixture),
          taskPackage: createTestTaskPackageRequestFixture(fixture),
        },
        { clock: () => at("12:23:30"), durability: DISPOSABLE_WORKSPACE_DURABILITY },
      ),
      refusedAs("awaiting-decision"),
    );
  } finally {
    await cleanupDeliveryWorkspaceFixture(fixture);
  }
});
