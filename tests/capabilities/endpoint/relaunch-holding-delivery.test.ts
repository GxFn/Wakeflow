import { deepEqual, equal, notEqual, ok, rejects } from "node:assert/strict";
import { test } from "node:test";

import type { PrepareDeliveryResult } from "../../../src/capabilities/delivery/contract.js";
import {
  PREPARE_DELIVERY_TOOL,
  RECORD_DELIVERY_OUTCOME_TOOL,
} from "../../../src/capabilities/delivery/tool.js";
import { WINDOW_BINDING_TOOL } from "../../../src/capabilities/endpoint/tool.js";
import { WINDOW_LAUNCH } from "../../../src/capabilities/observation/decide.js";
import { STATUS_TOOL } from "../../../src/capabilities/observation/tool.js";
import { parseUtcInstant } from "../../../src/foundation/time/utc-instant.js";
import { DELIVERY_PROMPT_EARLIER_SESSION } from "../../../src/governance/delivery/delivery-prompt-capacity.js";
import { isWakeflowError } from "../../../src/kernel/error.js";
import {
  DELIVERY_AUTHORED,
  landFixturePrompt,
  loadFixtureDeliveryEnvelope,
  prepareFixtureDelivery,
  recordFixtureDeliveryOutcome,
  replaceFixtureWindowRoute,
} from "../../governance/delivery/delivery-workspace.fixture.js";
import {
  cleanupTestDeliveryWorkspaceFixture,
  createTestDeliveryWorkspaceFixture,
  deliverFixtureTestTarget,
} from "../../governance/delivery/test-delivery-workspace.fixture.js";
import { importFixtureTestResult } from "../../governance/review/controller-test-review-decision-service.fixture.js";
import { observeClaudeHook } from "../../support/claude-hook-observer.js";
import { useDisposableDurability } from "../../support/disposable-durability.js";
import { CODEX_TEST_HOST_RUNTIME } from "../../support/host-runtimes.js";
import {
  at,
  briefOf,
  type ClaudeTransport,
  cleanupClaudeWindowDelivery,
  clockAt,
  locatorOf,
  NEW_PROCESS,
  NEW_SESSION,
  OLD_PROCESS,
  OLD_SESSION,
  prepareClaudeWindowDelivery,
  TMUX_NEW,
} from "./claude-window-delivery.fixture.js";

useDisposableDurability();

/**
 * 级别 2（能力）：持有投递的窗口没了、会话也恢复不了，判断给出 `release-claim-and-launch`，它点名的每一步都被工具接受
 * （1.4.12 批 E1a，L07 DE1 与登记簿 H36）。两种传输各走一遍判断的步骤表，hook 记录都经真实的观察器写下：
 *
 * - 桌面，DE1：投递落地、结局 accepted，之后会话被删除（app 的会话清单为这个窗口查无此会话）。
 * - 桌面与 tmux，H36：prompt 发出去了却没有落地记录，结局记为 indeterminate，之后会话没了——桌面是删除，tmux 是从未
 *   对话过的会话结束了（记录说窗口不在，对话过才能恢复）。
 *
 * 步骤是：凭 inspect 的存活观察释放认领、重开并换绑、重新准备投递；不再有"记下结局"那一步（已落地的记录会被拒，
 * 落没落地无从断定的不该断定）。窗口换过绑之后准备换掉在飞的那份信封：新信封绑新绑定、取新认领与新围栏，旧投递
 * 不再是当前投递（它的结局与导入都是 `delivery-unknown`）；新信封的落地只由新会话的记录证明，它的 prompt 多一节，
 * 说本窗口先前的会话可能收到过同一个任务（准备时就定下，改正轮）。投递规则不认宿主：
 * 测试目标的同一条路用 Codex 的夹具走（已落地的测试投递换绑之后重发同一次尝试，不消耗尝试次数）；换绑之后、重新准备
 * 之前，不带 demandId 的列表不再列旧投递的导入，新投递落地之后又列（1.4.13 N，H59 ①）。
 */

type Transport = ClaudeTransport;
type Landing = "landed" | "never-landed";

function refusedAs(reason: string) {
  return (error: unknown) => isWakeflowError(error) && error.reason === reason;
}

/** prompt 里有"先前的会话"那一节（任一种语言）。 */
function hasEarlierSession(prompt: string): boolean {
  return Object.values(DELIVERY_PROMPT_EARLIER_SESSION).some(([title]) =>
    prompt.includes(`\n\n${title}:\n`),
  );
}

async function walk(transport: Transport, landing: Landing): Promise<void> {
  const delivery = await prepareClaudeWindowDelivery(transport);
  try {
    const { runtime, root, demandId, windowId, cwd } = delivery;
    const first = delivery.prepared;
    if (landing === "landed") {
      const landed = await observeClaudeHook({
        event: "UserPromptSubmit",
        sessionId: OLD_SESSION,
        cwd,
        at: at(5),
        hostProcessId: OLD_PROCESS,
        prompt: first.permit.prompt,
      });
      equal(landed.written.length, 1, "the observer wrote the landing");
    }
    const recorded = await RECORD_DELIVERY_OUTCOME_TOOL.run(
      runtime,
      {
        root,
        demandId,
        idempotencyKey: "relaunch-outcome-1",
        deliveryId: first.delivery.deliveryId,
        claimDigest: first.permit.fence.claimDigest,
        attempt: { status: "sent" },
        readback: { status: "pending" },
        observedAt: at(6),
      },
      clockAt(6),
    );
    equal(recorded.outcome.disposition, landing === "landed" ? "accepted" : "indeterminate");

    // 会话没了，恢复不了：桌面的会话清单为这个窗口查无此会话（删除）；tmux 上从未对话过的会话结束了。
    let liveness: Readonly<Record<string, unknown>>;
    if (transport === "desktop") {
      liveness = { kind: "desktop-sessions", source: "session-list", windowId, sessions: [] };
    } else {
      await observeClaudeHook({
        event: "SessionEnd",
        sessionId: OLD_SESSION,
        cwd,
        at: at(8),
        hostProcessId: OLD_PROCESS,
        reason: "prompt_input_exit",
      });
      liveness = { kind: "unobserved" };
    }
    const inspected = await WINDOW_BINDING_TOOL.run(
      runtime,
      {
        root,
        operation: "inspect",
        windowId,
        ...(transport === "desktop" ? { liveness } : {}),
      },
      clockAt(10),
    );
    if (inspected.kind !== "WakeflowWindowBindingInspection") throw new Error("Expected inspect.");
    deepEqual(
      [inspected.judgment.condition, inspected.judgment.action],
      ["absent-not-resumable", "release-claim-and-launch"],
    );
    const steps = inspected.judgment.steps.map(briefOf);
    deepEqual(
      steps,
      transport === "desktop"
        ? [
            "registration:release-claim",
            "helper:launch",
            "registration:replace",
            "host-tool:set_session_permission_mode",
            "host-tool:set_session_effort",
            "host-tool:set_session_title",
            "tool:wakeflow_prepare_delivery",
          ]
        : [
            "registration:release-claim",
            "helper:close",
            "helper:launch",
            "registration:replace",
            "helper:mark",
            "tool:wakeflow_prepare_delivery",
          ],
    );
    if (inspected.binding.status !== "registered") throw new Error("Expected a binding.");
    const oldBinding = inspected.binding;
    const claim = inspected.claim;
    if (claim.status !== "held") throw new Error("Expected the delivery's claim.");

    // 照步骤走：每一个 Wakeflow 调用都被接受；助手的子命令与 app 的工具是宿主的事，这里由会话的记录代替。
    let second: PrepareDeliveryResult | null = null;
    for (const step of steps) {
      switch (step) {
        case "registration:release-claim": {
          const released = await WINDOW_BINDING_TOOL.run(
            runtime,
            {
              root,
              operation: "release-claim",
              windowId,
              expectedClaimDigest: claim.claimDigest,
              evidence: { liveness },
            },
            clockAt(11),
          );
          if (released.kind !== "WakeflowWindowBindingMutation")
            throw new Error("Expected release.");
          equal(released.disposition, "claim-released");
          break;
        }
        case "helper:launch": {
          const started = await observeClaudeHook({
            event: "SessionStart",
            sessionId: NEW_SESSION,
            cwd,
            at: at(12),
            hostProcessId: NEW_PROCESS,
            source: "startup",
          });
          equal(started.written.length, 1, "the observer wrote the new session's start");
          break;
        }
        case "registration:replace": {
          const replaced = await WINDOW_BINDING_TOOL.run(
            runtime,
            {
              root,
              operation: "replace",
              windowId,
              observation: {
                handle: { kind: "claude-session", value: NEW_SESSION },
                launchIntentDigest: inspected.launchIntent.intentDigest,
                observedAt: at(13),
                ...locatorOf(transport, NEW_SESSION, TMUX_NEW),
              },
              expectedBindingId: oldBinding.bindingId,
              expectedBindingDigest: oldBinding.bindingDigest,
            },
            clockAt(13),
          );
          if (replaced.kind !== "WakeflowWindowBindingMutation" || replaced.binding === null)
            throw new Error("Expected replace.");
          notEqual(replaced.binding.bindingId, oldBinding.bindingId);
          break;
        }
        case "tool:wakeflow_prepare_delivery":
          second = await PREPARE_DELIVERY_TOOL.run(
            runtime,
            {
              root,
              demandId,
              idempotencyKey: "relaunch-prepare-2",
              targetTaskId: delivery.targetTaskId,
              authored: DELIVERY_AUTHORED,
              language: "en",
            },
            clockAt(14),
          );
          break;
        default:
          // close、mark 与 app 的两个设置：宿主的动作，Wakeflow 不经手。
          ok(step.startsWith("helper:") || step.startsWith("host-tool:"), step);
      }
    }
    if (second === null) throw new Error("The steps did not end in a prepare.");
    equal(second.status, "committed");
    notEqual(second.delivery.deliveryId, first.delivery.deliveryId);
    equal(second.delivery.phase, "delivery-prepared");
    equal(second.delivery.generation, 1);
    notEqual(second.permit.fence.claimDigest, first.permit.fence.claimDigest);
    notEqual(second.permit.hostAction.bindingId, oldBinding.bindingId);
    ok(hasEarlierSession(second.permit.prompt), "the new prompt says an earlier session got it");
    ok(!hasEarlierSession(first.permit.prompt));

    // 旧投递不再是当前投递：它的结局记不了，旧围栏随之作废。
    await rejects(
      RECORD_DELIVERY_OUTCOME_TOOL.run(
        runtime,
        {
          root,
          demandId,
          idempotencyKey: "relaunch-outcome-old",
          deliveryId: first.delivery.deliveryId,
          claimDigest: first.permit.fence.claimDigest,
          attempt: { status: "sent" },
          readback: { status: "pending" },
          observedAt: at(15),
        },
        clockAt(15),
      ),
      refusedAs("delivery-unknown"),
    );
    // 新信封的落地只由新会话的记录证明。
    const landedAgain = await observeClaudeHook({
      event: "UserPromptSubmit",
      sessionId: NEW_SESSION,
      cwd,
      at: at(16),
      hostProcessId: NEW_PROCESS,
      prompt: second.permit.prompt,
    });
    equal(landedAgain.written.length, 1, "the observer wrote the new landing");
    const accepted = await RECORD_DELIVERY_OUTCOME_TOOL.run(
      runtime,
      {
        root,
        demandId,
        idempotencyKey: "relaunch-outcome-2",
        deliveryId: second.delivery.deliveryId,
        claimDigest: second.permit.fence.claimDigest,
        attempt: { status: "sent" },
        readback: { status: "pending" },
        observedAt: at(17),
      },
      clockAt(17),
    );
    equal(accepted.outcome.disposition, "accepted");
    equal(accepted.outcome.hookRecordId, landedAgain.written[0]?.recordId);
  } finally {
    await cleanupClaudeWindowDelivery(delivery);
  }
}

test("桌面，DE1：已落地的投递，会话被删除——释放认领、重开换绑、重新准备，每一步都被接受", {
  timeout: 60_000,
}, async () => {
  await walk("desktop", "landed");
});

test("桌面，H36：发出去却没有落地记录（indeterminate），会话被删除——同一组步骤走得通，旧投递不记成发送前被拒", {
  timeout: 60_000,
}, async () => {
  await walk("desktop", "never-landed");
});

test("tmux，H36：从未对话过的会话结束了（记录说窗口不在、恢复不了）——同一组步骤走得通", {
  timeout: 60_000,
}, async () => {
  await walk("tmux", "never-landed");
});

test("测试目标：已落地的测试投递，持有它的线程归档、窗口换绑之后重新准备——同一次尝试换一份新信封（投递规则不认宿主）", {
  timeout: 60_000,
}, async () => {
  const fixture = await createTestDeliveryWorkspaceFixture();
  try {
    const delivered = await deliverFixtureTestTarget(fixture);
    equal(delivered.recorded.target.phase, "test-host-effect-accepted");
    const subject = {
      workspacePath: fixture.workspacePath,
      demandId: fixture.demandId,
      targetTaskId: fixture.testTargetTaskId,
    };
    const revision = delivered.recorded.event.streamRevision;
    // 不带 demandId 的列表里这个 Demand 与测试窗口的条目（1.4.13 N，H59 ①）。
    const listed = async (minute: number) =>
      (
        await STATUS_TOOL.run(
          CODEX_TEST_HOST_RUNTIME,
          { root: fixture.workspacePath },
          clockAt(minute),
        )
      ).nextActions
        .filter(
          (action) =>
            action.subject === fixture.demandId || action.subject === fixture.testRoute.windowId,
        )
        .map((action) => [action.reason, action.owner, action.tool, action.subject]);
    const awaitingImport = [
      "test-target-result-import",
      "test",
      "wakeflow_import_target_result",
      fixture.demandId,
    ];
    deepEqual(await listed(39), [awaitingImport]);
    // 窗口没换绑：照旧不准备。
    await rejects(
      prepareFixtureDelivery(subject, {
        idempotencyKey: "fixture-test-prepare-same-binding",
        expectedStreamRevision: revision,
      }),
      refusedAs("target-phase"),
    );
    const released = await WINDOW_BINDING_TOOL.run(
      CODEX_TEST_HOST_RUNTIME,
      {
        root: fixture.workspacePath,
        operation: "release-claim",
        windowId: fixture.testRoute.windowId,
        expectedClaimDigest: delivered.prepared.permit.fence.claimDigest,
        evidence: { liveness: { kind: "codex-thread", status: "archived" } },
      },
      clockAt(40),
    );
    if (released.kind !== "WakeflowWindowBindingMutation") throw new Error("Expected release.");
    equal(released.disposition, "claim-released");
    const replacement = await replaceFixtureWindowRoute(fixture, fixture.testRoute.windowId, {
      value: "codex-host-thread:test-delivery-replacement",
      uuid: "b5b5b5b5-b5b5-45b5-85b5-b5b5b5b5b5b5",
      observedAt: parseUtcInstant(at(41)),
      registeredAt: parseUtcInstant(at(42)),
    });
    // 换绑之后、重新准备之前：列表只说重新准备这个窗口的目标，旧投递的导入不再列出（Codex 上同一条规则）。
    deepEqual(await listed(42), [
      [WINDOW_LAUNCH, "controller", "wakeflow_prepare_delivery", fixture.testRoute.windowId],
    ]);
    const again = await prepareFixtureDelivery(subject, {
      idempotencyKey: "fixture-test-prepare-after-replace",
      expectedStreamRevision: revision,
    });
    equal(again.status, "committed");
    equal(again.delivery.phase, "test-delivery-prepared");
    notEqual(again.delivery.deliveryId, delivered.prepared.delivery.deliveryId);
    const before = delivered.envelope;
    const after = await loadFixtureDeliveryEnvelope(fixture, again.delivery.deliveryId);
    if (before.workType !== "test" || after.workType !== "test") throw new Error("Expected tests.");
    deepEqual(after.attempt, before.attempt, "the same attempt is sent again");
    ok(hasEarlierSession(again.permit.prompt), "the new prompt says an earlier session got it");
    ok(!hasEarlierSession(delivered.prepared.permit.prompt));
    // 旧线程若回来（归档的会话能恢复），它的结果导入不了：所以重新准备只跟在判断给的步骤后面，别的换绑先问使用者。
    await rejects(
      importFixtureTestResult(fixture, delivered, { idempotencyKey: "fixture-test-import-old" }),
      refusedAs("delivery-unknown"),
    );
    // 新信封落进新线程、结局已接受：列表又说等导入，这回是新投递的。
    const newRoute = { ...fixture.testRoute, ...replacement };
    await landFixturePrompt(fixture, newRoute, again.permit.prompt, parseUtcInstant(at(43)));
    const accepted = await recordFixtureDeliveryOutcome(
      fixture,
      again,
      { idempotencyKey: "fixture-test-outcome-after-replace", observedAt: parseUtcInstant(at(44)) },
      clockAt(44),
    );
    equal(accepted.outcome.disposition, "accepted");
    deepEqual(await listed(45), [awaitingImport]);
  } finally {
    await cleanupTestDeliveryWorkspaceFixture(fixture);
  }
});
