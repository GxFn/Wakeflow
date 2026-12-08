import { equal, rejects } from "node:assert/strict";
import { test } from "node:test";

import { IMPLEMENTATION_REVIEW_DECISION_TOOL } from "../../../src/capabilities/result-review/tool.js";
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
import {
  fixtureImplementationDecisionRequest,
  importFixtureImplementationResult,
  inspectFixtureReview,
  landFixtureTargetCompletion,
  recordFixtureEvidence,
  registerFixtureControllerWindow,
} from "../../governance/review/controller-implementation-review-decision-service.fixture.js";
import { useDisposableDurability } from "../../support/disposable-durability.js";
import { CODEX_TEST_HOST_RUNTIME } from "../../support/host-runtimes.js";
import { allows, at, decisionOptions, rejectedWith } from "./service.fixture.js";

useDisposableDurability();

/**
 * 级别 2（能力）：目标的完成证据只读投递落地的那个会话（1.4.12 批 E1a，L08 DE1；改正轮）。导入之后、决定之前产品
 * 窗口换了绑定（会话没了、重开的窗口换绑进来）：旧会话在导入之后留下的 Stop 让 accept 照常被接受；没有这条 Stop 时，
 * 新会话里的一轮结束不算数，完成证据是 `session-replaced`（每次读时推出，不存）——那条记录再也来不了，accept 被拒，
 * 出路是返工：同一个任务交给窗口现在的会话，它的报告与它自己的一轮结束让 accept 可达。结局没点名落地记录（发出去
 * 落没落地说不准就导入了）时，绑定换过同样不读新会话。记录都经真实的观察器写下。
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

test("导入之后换了绑定、旧会话没有 Stop：新会话的一轮结束不算数，完成证据是 session-replaced，accept 被拒；返工之后新会话报告并停下，accept 可达", {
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
