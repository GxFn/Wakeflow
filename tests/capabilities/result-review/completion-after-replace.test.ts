import { deepEqual, equal, rejects } from "node:assert/strict";
import { realpathSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";

import { RECORD_DELIVERY_OUTCOME_TOOL } from "../../../src/capabilities/delivery/tool.js";
import { WINDOW_BINDING_TOOL } from "../../../src/capabilities/endpoint/tool.js";
import {
  IMPLEMENTATION_REVIEW_DECISION_TOOL,
  IMPORT_TARGET_RESULT_TOOL,
  INSPECT_TARGET_RESULT_REVIEW_TOOL,
} from "../../../src/capabilities/result-review/tool.js";
import type { WakeflowDurableId } from "../../../src/contracts/identity/wakeflow-durable-id.js";
import {
  cleanupDeliveryWorkspaceFixture,
  createDeliveryWorkspaceFixture,
  type DeliveryWorkspaceFixture,
  deliverFixtureTarget,
  landFixturePrompt,
  loadFixtureDeliveryEnvelope,
  prepareFixtureDelivery,
  recordFixtureDeliveryOutcome,
  replaceFixtureWindowRoute,
} from "../../governance/delivery/delivery-workspace.fixture.js";
import { createImplementationTargetResultReportContentFixture } from "../../governance/result/implementation-target-result-report.fixture.js";
import {
  fixtureImplementationDecisionRequest,
  importFixtureImplementationResult,
  inspectFixtureReview,
  landFixtureTargetCompletion,
  loadFixtureTaskPackage,
  readControllerImplementationReviewDecisionServiceSnapshot,
  recordFixtureEvidence,
  registerFixtureControllerWindow,
} from "../../governance/review/controller-implementation-review-decision-service.fixture.js";
import { observeClaudeHook } from "../../support/claude-hook-observer.js";
import { useDisposableDurability } from "../../support/disposable-durability.js";
import { CODEX_TEST_HOST_RUNTIME } from "../../support/host-runtimes.js";
import { writeObservedHookRecord } from "../../support/observed-hook-record.js";
import {
  type ClaudeWindowDelivery,
  cleanupClaudeWindowDelivery,
  clockAt,
  locatorOf,
  at as minute,
  NEW_SESSION,
  OLD_PROCESS,
  OLD_SESSION,
  prepareClaudeWindowDelivery,
  TMUX_NEW,
} from "../endpoint/claude-window-delivery.fixture.js";
import { allows, at, decisionOptions, plain, rejectedWith } from "./service.fixture.js";

useDisposableDurability();

/**
 * 级别 2（能力）：目标的完成证据只读投递落地的那个会话（1.4.12 批 E1a，L08 DE1；改正轮）。导入之后、决定之前产品
 * 窗口换了绑定（会话没了、重开的窗口换绑进来）：旧会话在导入之后留下的 Stop 让 accept 照常被接受；没有这条 Stop 时，
 * 新会话里的一轮结束不算数，完成证据是 `session-replaced`（每次读时推出，不存）——那条记录再也来不了，accept 被拒，
 * 出路是返工：同一个任务交给窗口现在的会话，它的报告与它自己的一轮结束让 accept 可达。结局没点名落地记录（发出去
 * 落没落地说不准就导入了）时，绑定换过同样不读新会话。记录都经真实的观察器写下。
 *
 * 会话自己的结束也是完成证据（1.4.12 批 E1c，登记 H41）：旧会话没留下一轮结束、却留下了它的结束（关窗、退出，
 * 或在 Claude Code 上被清空），那条结束确认完成，accept 记下它，事件是 `session-end`；连结束也没有时照旧是
 * `session-replaced`，出路是返工（上面第二个用例）。
 */

async function importedThenReplaced(oldSessionStops: boolean) {
  const fixture = await createDeliveryWorkspaceFixture();
  await registerFixtureControllerWindow(fixture);
  const delivered = await deliverFixtureTarget(fixture);
  const evidence = await recordFixtureEvidence(fixture);
  const imported = await importFixtureImplementationResult(fixture, delivered, { evidence });
  if (oldSessionStops) await landFixtureTargetCompletion(fixture, fixture.route, at("12:11:00"));
  const replaced = await replaceWindow(fixture);
  return { fixture, evidence, imported, replaced };
}

async function replaceWindow(fixture: Readonly<DeliveryWorkspaceFixture>) {
  const replacement = await replaceFixtureWindowRoute(fixture, fixture.route.windowId, {
    value: "codex-host-thread:completion-replacement",
    uuid: "c4c4c4c4-c4c4-44c4-84c4-c4c4c4c4c4c4",
    observedAt: at("12:11:30"),
    registeredAt: at("12:11:40"),
  });
  return Object.freeze({
    ...fixture.route,
    rawHandle: replacement.rawHandle,
    bindingId: replacement.bindingId,
  });
}

test("导入之后换了绑定：旧会话导入之后的 Stop 让 accept 被接受", { timeout: 60_000 }, async () => {
  const { fixture, imported } = await importedThenReplaced(true);
  try {
    const inspection = await inspectFixtureReview(fixture, fixture.targetTaskId, {
      clock: () => at("12:13:00"),
    });
    equal(inspection.reviewUnit.targetCompletion.status, "confirmed");
    equal(allows(inspection.reviewUnit, "accept"), true);
    const accepted = await IMPLEMENTATION_REVIEW_DECISION_TOOL.run(
      CODEX_TEST_HOST_RUNTIME,
      fixtureImplementationDecisionRequest(fixture, inspection, imported.event.streamRevision),
      decisionOptions(at("12:15:00"), "c5c5c5c5-c5c5-45c5-85c5-c5c5c5c5c5c5"),
    );
    equal(accepted.decision.decision, "accept");
  } finally {
    await cleanupDeliveryWorkspaceFixture(fixture);
  }
});

test("导入之后换了绑定、旧会话没有 Stop 也没有结束：新会话的一轮结束不算数，完成证据是 session-replaced，accept 被拒；返工之后新会话报告并停下，accept 可达", {
  timeout: 60_000,
}, async () => {
  const { fixture, evidence, imported, replaced } = await importedThenReplaced(false);
  try {
    await landFixtureTargetCompletion(fixture, replaced, at("12:12:00"));
    const inspection = await inspectFixtureReview(fixture, fixture.targetTaskId, {
      clock: () => at("12:13:00"),
    });
    equal(inspection.reviewUnit.targetCompletion.status, "session-replaced");
    equal(allows(inspection.reviewUnit, "accept"), false);
    equal(allows(inspection.reviewUnit, "rework"), true);
    await rejects(
      IMPLEMENTATION_REVIEW_DECISION_TOOL.run(
        CODEX_TEST_HOST_RUNTIME,
        fixtureImplementationDecisionRequest(fixture, inspection, imported.event.streamRevision),
        decisionOptions(at("12:15:00"), "c6c6c6c6-c6c6-46c6-86c6-c6c6c6c6c6c6"),
      ),
      rejectedWith("target-completion-pending"),
    );
    const reworkRequest = fixtureImplementationDecisionRequest(
      fixture,
      inspection,
      imported.event.streamRevision,
      "rework",
      "fixture-decision-rework",
    );
    const rework = await IMPLEMENTATION_REVIEW_DECISION_TOOL.run(
      CODEX_TEST_HOST_RUNTIME,
      reworkRequest,
      decisionOptions(at("12:16:00"), "c7c7c7c7-c7c7-47c7-87c7-c7c7c7c7c7c7"),
    );
    equal(rework.target.phase, "rework-requested");
    // 回执说决定记下时推出的状态；记录只存确认了的完成记录，所以同一个幂等键的重放说 pending。
    equal(rework.decision.targetCompletion, "session-replaced");
    const replayed = await IMPLEMENTATION_REVIEW_DECISION_TOOL.run(
      CODEX_TEST_HOST_RUNTIME,
      reworkRequest,
      decisionOptions(at("12:16:30"), "c9c9c9c9-c9c9-49c9-89c9-c9c9c9c9c9c9"),
    );
    equal(replayed.status, "idempotent");
    equal(replayed.decision.targetCompletion, "pending");

    // 同一个任务交给窗口现在的会话：它收到、报告、停下。
    const prepared = await prepareFixtureDelivery(
      fixture,
      {
        idempotencyKey: "fixture-prepare-rework",
        expectedStreamRevision: rework.event.streamRevision,
      },
      { clock: () => at("12:17:00") },
    );
    await landFixturePrompt(fixture, replaced, prepared.permit.prompt, at("12:17:30"));
    const recorded = await recordFixtureDeliveryOutcome(
      fixture,
      prepared,
      { idempotencyKey: "fixture-outcome-rework", observedAt: at("12:18:00") },
      { clock: () => at("12:18:00") },
    );
    equal(recorded.outcome.disposition, "accepted");
    const envelope = await loadFixtureDeliveryEnvelope(fixture, prepared.delivery.deliveryId);
    const reimported = await importFixtureImplementationResult(
      fixture,
      { prepared, envelope },
      { idempotencyKey: "fixture-import-rework", evidence, reportedAt: at("12:20:00") },
    );
    await landFixtureTargetCompletion(fixture, replaced, at("12:21:00"));
    const again = await inspectFixtureReview(fixture, fixture.targetTaskId, {
      clock: () => at("12:22:00"),
    });
    equal(again.reviewUnit.targetCompletion.status, "confirmed");
    const accepted = await IMPLEMENTATION_REVIEW_DECISION_TOOL.run(
      CODEX_TEST_HOST_RUNTIME,
      fixtureImplementationDecisionRequest(
        fixture,
        again,
        reimported.event.streamRevision,
        "accept",
        "fixture-decision-after-rework",
      ),
      decisionOptions(at("12:23:00"), "c8c8c8c8-c8c8-48c8-88c8-c8c8c8c8c8c8"),
    );
    equal(accepted.decision.decision, "accept");
  } finally {
    await cleanupDeliveryWorkspaceFixture(fixture);
  }
});

test("结局没点名落地记录（indeterminate 之后导入），之后换了绑定：新会话的一轮结束不算数，完成证据是 session-replaced", {
  timeout: 60_000,
}, async () => {
  const fixture = await createDeliveryWorkspaceFixture();
  try {
    await registerFixtureControllerWindow(fixture);
    const prepared = await prepareFixtureDelivery(fixture);
    const recorded = await recordFixtureDeliveryOutcome(fixture, prepared);
    equal(recorded.outcome.disposition, "indeterminate");
    equal(recorded.outcome.hookRecordId, null);
    const envelope = await loadFixtureDeliveryEnvelope(fixture, prepared.delivery.deliveryId);
    const imported = await importFixtureImplementationResult(fixture, { prepared, envelope });
    equal(imported.status, "committed");
    const replaced = await replaceWindow(fixture);
    await landFixtureTargetCompletion(fixture, replaced, at("12:12:00"));
    const inspection = await inspectFixtureReview(fixture, fixture.targetTaskId, {
      clock: () => at("12:13:00"),
    });
    equal(inspection.reviewUnit.targetCompletion.status, "session-replaced");
    equal(allows(inspection.reviewUnit, "accept"), false);
  } finally {
    await cleanupDeliveryWorkspaceFixture(fixture);
  }
});

/** 决定事件里存下的完成记录（从事件流重建的审查读模型）。 */
async function storedCompletion(
  fixture: Readonly<{ workspacePath: string; demandId: WakeflowDurableId<"demand"> }>,
  targetTaskId: string,
) {
  const snapshot = await readControllerImplementationReviewDecisionServiceSnapshot(fixture);
  const target = snapshot.targets.find((entry) => entry.targetTaskId === targetTaskId);
  if (target?.status !== "review-decided") throw new Error("Expected a decided target.");
  return plain(target.reviewDecision.targetCompletion);
}

test("导入之后旧会话没有一轮结束、会话自己结束了，之后换了绑定：它的结束确认完成，accept 记下这条结束记录（E1c）", {
  timeout: 60_000,
}, async () => {
  const fixture = await createDeliveryWorkspaceFixture();
  try {
    await registerFixtureControllerWindow(fixture);
    const delivered = await deliverFixtureTarget(fixture);
    const evidence = await recordFixtureEvidence(fixture);
    const imported = await importFixtureImplementationResult(fixture, delivered, { evidence });
    const ended = await writeObservedHookRecord(fixture.workspaceRoot, {
      hostId: "codex",
      event: "session-end",
      sessionId: fixture.route.rawHandle,
      cwd: fixture.route.windowPath,
      at: at("12:11:00"),
    });
    await replaceWindow(fixture);
    const record = {
      recordId: ended.record.recordId,
      event: "session-end",
      observedAt: at("12:11:00"),
    };
    const inspection = await inspectFixtureReview(fixture, fixture.targetTaskId, {
      clock: () => at("12:13:00"),
    });
    deepEqual(plain(inspection.reviewUnit.targetCompletion), { status: "confirmed", ...record });
    equal(allows(inspection.reviewUnit, "accept"), true);
    const accepted = await IMPLEMENTATION_REVIEW_DECISION_TOOL.run(
      CODEX_TEST_HOST_RUNTIME,
      fixtureImplementationDecisionRequest(fixture, inspection, imported.event.streamRevision),
      decisionOptions(at("12:15:00"), "cacacaca-caca-4aca-8aca-cacacacacaca"),
    );
    equal(accepted.status, "committed");
    equal(accepted.decision.targetCompletion, "confirmed");
    deepEqual(await storedCompletion(fixture, fixture.targetTaskId), record);
  } finally {
    await cleanupDeliveryWorkspaceFixture(fixture);
  }
});

const CLAUDE_CONTROLLER_WINDOW_ID = "window_55555555-5555-4555-8555-555555555555";
const CLAUDE_CONTROLLER_SESSION = "d0d0d0d0-0000-4000-8000-0000000000d0";

/** Claude Code 桌面上的一份已导入的实现结果：投递落在旧会话、结局 accepted、Controller 窗口登记、导入在第 10 分钟。 */
async function claudeImported(delivery: Readonly<ClaudeWindowDelivery>) {
  const { runtime, root, windowId, cwd, prepared } = delivery;
  const demand = { workspacePath: root, demandId: delivery.fixture.request.demandId };
  await observeClaudeHook({
    event: "UserPromptSubmit",
    sessionId: OLD_SESSION,
    cwd,
    at: minute(5),
    hostProcessId: OLD_PROCESS,
    prompt: prepared.permit.prompt,
  });
  const recorded = await RECORD_DELIVERY_OUTCOME_TOOL.run(
    runtime,
    {
      root,
      demandId: demand.demandId,
      idempotencyKey: "claude-completion-outcome",
      deliveryId: prepared.delivery.deliveryId,
      claimDigest: prepared.permit.fence.claimDigest,
      attempt: { status: "sent" },
      readback: { status: "pending" },
      observedAt: minute(6),
    },
    clockAt(6),
  );
  equal(recorded.outcome.disposition, "accepted");
  const controller = await WINDOW_BINDING_TOOL.run(
    runtime,
    { root, operation: "inspect", windowId: CLAUDE_CONTROLLER_WINDOW_ID },
    clockAt(7),
  );
  if (controller.kind !== "WakeflowWindowBindingInspection") throw new Error("Expected inspect.");
  await observeClaudeHook({
    event: "SessionStart",
    sessionId: CLAUDE_CONTROLLER_SESSION,
    cwd: realpathSync(path.resolve(root, controller.launchIntent.root.configuredPlacement)),
    at: minute(7),
    hostProcessId: 9300,
    source: "startup",
  });
  await WINDOW_BINDING_TOOL.run(
    runtime,
    {
      root,
      operation: "register",
      windowId: CLAUDE_CONTROLLER_WINDOW_ID,
      observation: {
        handle: { kind: "claude-session", value: CLAUDE_CONTROLLER_SESSION },
        launchIntentDigest: controller.launchIntent.intentDigest,
        observedAt: minute(7),
        ...locatorOf("desktop", CLAUDE_CONTROLLER_SESSION, TMUX_NEW),
      },
    },
    clockAt(7),
  );
  const evidence = await recordFixtureEvidence({
    ...demand,
    fixtureRoot: delivery.fixture.fixtureRoot,
  });
  const envelope = await loadFixtureDeliveryEnvelope(demand, prepared.delivery.deliveryId);
  const taskPackage = await loadFixtureTaskPackage(demand, envelope.target.taskPackageId);
  const imported = await IMPORT_TARGET_RESULT_TOOL.run(
    runtime,
    {
      root,
      demandId: demand.demandId,
      idempotencyKey: "claude-completion-import",
      deliveryId: prepared.delivery.deliveryId,
      claimDigest: prepared.permit.fence.claimDigest,
      report: {
        workType: "implementation",
        content: createImplementationTargetResultReportContentFixture(taskPackage, evidence),
      },
    },
    clockAt(10),
  );
  equal(imported.status, "committed");
  return { demand, windowId, imported };
}

test("Claude Code 桌面：一轮被打断、窗口被清空、认下接替的会话——清空写下的那条结束确认完成，accept 记下它（E1c）", {
  timeout: 60_000,
}, async () => {
  const delivery = await prepareClaudeWindowDelivery("desktop");
  try {
    const { runtime, root, cwd } = delivery;
    const { demand, windowId, imported } = await claudeImported(delivery);
    // 一轮被打断，没有 Stop；使用者清空了窗口：旧会话以 clear 结束，接替的会话以 clear 开始，同一个进程。
    const cleared = await observeClaudeHook({
      event: "SessionEnd",
      sessionId: OLD_SESSION,
      cwd,
      at: minute(11),
      hostProcessId: OLD_PROCESS,
      reason: "clear",
    });
    const endRecordId = cleared.written[0]?.recordId;
    if (endRecordId === undefined) throw new Error("The observer wrote no session end.");
    await observeClaudeHook({
      event: "SessionStart",
      sessionId: NEW_SESSION,
      cwd,
      at: minute(12),
      hostProcessId: OLD_PROCESS,
      source: "clear",
    });
    // 认下接替的会话（判断给的就是这一步）。
    const inspected = await WINDOW_BINDING_TOOL.run(
      runtime,
      { root, operation: "inspect", windowId },
      clockAt(13),
    );
    if (inspected.kind !== "WakeflowWindowBindingInspection") throw new Error("Expected inspect.");
    equal(inspected.judgment.action, "adopt-session");
    if (inspected.binding.status !== "registered") throw new Error("Expected a binding.");
    await WINDOW_BINDING_TOOL.run(
      runtime,
      {
        root,
        operation: "replace",
        windowId,
        observation: {
          handle: { kind: "claude-session", value: NEW_SESSION },
          launchIntentDigest: inspected.launchIntent.intentDigest,
          observedAt: minute(12),
          ...locatorOf("desktop", NEW_SESSION, TMUX_NEW),
        },
        expectedBindingId: inspected.binding.bindingId,
        expectedBindingDigest: inspected.binding.bindingDigest,
      },
      clockAt(13),
    );
    const record = { recordId: endRecordId, event: "session-end", observedAt: minute(11) };
    const inspection = await INSPECT_TARGET_RESULT_REVIEW_TOOL.run(
      runtime,
      { root, demandId: demand.demandId, targetTaskId: delivery.targetTaskId },
      clockAt(14),
    );
    deepEqual(plain(inspection.reviewUnit.targetCompletion), { status: "confirmed", ...record });
    const accepted = await IMPLEMENTATION_REVIEW_DECISION_TOOL.run(
      runtime,
      fixtureImplementationDecisionRequest(demand, inspection, imported.event.streamRevision),
      { ...clockAt(15), uuidFactory: () => "cbcbcbcb-cbcb-4bcb-8bcb-cbcbcbcbcbcb" },
    );
    equal(accepted.status, "committed");
    deepEqual(await storedCompletion(demand, delivery.targetTaskId), record);
  } finally {
    await cleanupClaudeWindowDelivery(delivery);
  }
});
