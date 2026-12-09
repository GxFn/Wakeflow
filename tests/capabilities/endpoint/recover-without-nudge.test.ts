import { deepEqual, equal, notEqual, ok } from "node:assert/strict";
import { test } from "node:test";

import { RECORD_DELIVERY_OUTCOME_TOOL } from "../../../src/capabilities/delivery/tool.js";
import { WINDOW_BINDING_TOOL } from "../../../src/capabilities/endpoint/tool.js";
import {
  STALE_WINDOW_RESUME,
  WORK_CLAIM_RECOVERY,
} from "../../../src/capabilities/observation/decide.js";
import { STATUS_TOOL } from "../../../src/capabilities/observation/tool.js";
import { observeClaudeHook } from "../../support/claude-hook-observer.js";
import { useDisposableDurability } from "../../support/disposable-durability.js";
import {
  at,
  briefOf,
  type ClaudeWindowDelivery,
  cleanupClaudeWindowDelivery,
  clockAt,
  NEW_PROCESS,
  OLD_PROCESS,
  OLD_SESSION,
  prepareClaudeWindowDelivery,
  TMUX_NEW,
} from "./claude-window-delivery.fixture.js";

useDisposableDurability();

/**
 * 级别 2（能力）：持有认领的窗口没了而会话恢复得了（1.4.12 E3b）。继续的那一句只给已落地而结果没导入的投递：手里的
 * 投递还没落地时恢复会话、不推那一句，准备好的投递在恢复了的会话里照常送达、落地；已落地的投递恢复之后推那一句。
 * 两种情形判断都不放认领，所以端点的 `next` 不指向认领恢复，status 给这个窗口的路线与 inspect 的动作一致（就地
 * 恢复）。步骤照 inspect 给的走：助手的子命令由会话的记录代替（经真实的观察器写下），登记工具的操作经公共工具。
 */

const RECOVERED = Object.freeze(["helper:resume", "registration:relocate", "helper:mark"]);

async function inspectAt(delivery: ClaudeWindowDelivery, minute: number) {
  const inspected = await WINDOW_BINDING_TOOL.run(
    delivery.runtime,
    { root: delivery.root, operation: "inspect", windowId: delivery.windowId },
    clockAt(minute),
  );
  if (inspected.kind !== "WakeflowWindowBindingInspection") throw new Error("Expected inspect.");
  return inspected;
}

async function routesAt(delivery: ClaudeWindowDelivery, minute: number) {
  const status = await STATUS_TOOL.run(delivery.runtime, { root: delivery.root }, clockAt(minute));
  return status.nextActions
    .filter((action) => action.subject === delivery.windowId)
    .map((action) => [action.reason, action.owner]);
}

/** 会话对话过一轮（才恢复得了），然后窗口被关掉：记录说窗口不在。 */
async function conversedThenClosed(cwd: string, closedAt: string) {
  await observeClaudeHook({
    event: "UserPromptSubmit",
    sessionId: OLD_SESSION,
    cwd,
    at: "2026-08-29T12:03:30.000Z",
    hostProcessId: OLD_PROCESS,
    prompt: "Read the repository layout first.",
  });
  await observeClaudeHook({
    event: "SessionEnd",
    sessionId: OLD_SESSION,
    cwd,
    at: closedAt,
    hostProcessId: OLD_PROCESS,
    reason: "prompt_input_exit",
  });
}

/** Controller 把准备好的 prompt 送进恢复了的会话：落地由那个会话的记录证明，结局是 accepted。 */
async function landInRecoveredSession(delivery: ClaudeWindowDelivery, minute: number) {
  const landed = await observeClaudeHook({
    event: "UserPromptSubmit",
    sessionId: OLD_SESSION,
    cwd: delivery.cwd,
    at: at(minute),
    hostProcessId: NEW_PROCESS,
    prompt: delivery.prepared.permit.prompt,
  });
  equal(landed.written.length, 1, "the observer wrote the landing");
  const accepted = await RECORD_DELIVERY_OUTCOME_TOOL.run(
    delivery.runtime,
    {
      root: delivery.root,
      demandId: delivery.demandId,
      idempotencyKey: `recover-outcome-${minute}`,
      deliveryId: delivery.prepared.delivery.deliveryId,
      claimDigest: delivery.prepared.permit.fence.claimDigest,
      attempt: { status: "sent" },
      readback: { status: "pending" },
      observedAt: at(minute + 1),
    },
    clockAt(minute + 1),
  );
  equal(accepted.outcome.disposition, "accepted");
  equal(accepted.outcome.hookRecordId, landed.written[0]?.recordId);
}

/** 照 inspect 的步骤恢复：助手的 resume 起新进程接着原来的会话，relocate 记下新窗格，mark 是宿主的事。 */
async function recover(
  delivery: ClaudeWindowDelivery,
  inspected: Awaited<ReturnType<typeof inspectAt>>,
  minute: number,
) {
  if (inspected.binding.status !== "registered") throw new Error("Expected a binding.");
  for (const step of inspected.judgment.steps.map(briefOf)) {
    if (step === "helper:resume") {
      const resumed = await observeClaudeHook({
        event: "SessionStart",
        sessionId: OLD_SESSION,
        cwd: delivery.cwd,
        at: at(minute),
        hostProcessId: NEW_PROCESS,
        source: "resume",
      });
      equal(resumed.written.length, 1, "the observer wrote the resumed start");
    } else if (step === "registration:relocate") {
      const relocated = await WINDOW_BINDING_TOOL.run(
        delivery.runtime,
        {
          root: delivery.root,
          operation: "relocate",
          windowId: delivery.windowId,
          observation: {
            handle: { kind: "claude-session", value: OLD_SESSION },
            launchIntentDigest: inspected.launchIntent.intentDigest,
            observedAt: at(minute),
            tmux: TMUX_NEW,
          },
          expectedBindingId: inspected.binding.bindingId,
          expectedBindingDigest: inspected.binding.bindingDigest,
        },
        clockAt(minute),
      );
      if (relocated.kind !== "WakeflowWindowBindingMutation") throw new Error("Expected relocate.");
      equal(relocated.disposition, "relocated");
    } else {
      ok(step.startsWith("helper:"), step);
    }
  }
}

test("tmux：准备好的投递还没送出去窗口就被关了——恢复会话、不推继续的话，next 不指向认领恢复、status 说就地恢复；恢复之后投递照常落地", {
  timeout: 60_000,
}, async () => {
  const delivery = await prepareClaudeWindowDelivery("tmux");
  try {
    await conversedThenClosed(delivery.cwd, at(6));
    const gone = await inspectAt(delivery, 7);
    deepEqual(
      [gone.judgment.condition, gone.judgment.action, gone.judgment.reason],
      ["absent-resumable", "recover-session", null],
    );
    deepEqual(gone.judgment.steps.map(briefOf), RECOVERED);
    equal(gone.claim.status, "held");
    notEqual(gone.next.frontier, WORK_CLAIM_RECOVERY);
    deepEqual(await routesAt(delivery, 7), [[STALE_WINDOW_RESUME, "controller"]]);

    await recover(delivery, gone, 8);
    const back = await inspectAt(delivery, 9);
    equal(back.judgment.condition, "nominal");
    deepEqual(await routesAt(delivery, 9), []);
    await landInRecoveredSession(delivery, 10);
  } finally {
    await cleanupClaudeWindowDelivery(delivery);
  }
});

test("tmux：已落地而结果没导入的投递，窗口被关了——恢复会话之后推继续的那一句；判断不放认领，next 不指向认领恢复", {
  timeout: 60_000,
}, async () => {
  const delivery = await prepareClaudeWindowDelivery("tmux");
  try {
    const landed = await observeClaudeHook({
      event: "UserPromptSubmit",
      sessionId: OLD_SESSION,
      cwd: delivery.cwd,
      at: at(5),
      hostProcessId: OLD_PROCESS,
      prompt: delivery.prepared.permit.prompt,
    });
    equal(landed.written.length, 1);
    const accepted = await RECORD_DELIVERY_OUTCOME_TOOL.run(
      delivery.runtime,
      {
        root: delivery.root,
        demandId: delivery.demandId,
        idempotencyKey: "recover-landed-outcome",
        deliveryId: delivery.prepared.delivery.deliveryId,
        claimDigest: delivery.prepared.permit.fence.claimDigest,
        attempt: { status: "sent" },
        readback: { status: "pending" },
        observedAt: at(6),
      },
      clockAt(6),
    );
    equal(accepted.outcome.disposition, "accepted");
    await observeClaudeHook({
      event: "SessionEnd",
      sessionId: OLD_SESSION,
      cwd: delivery.cwd,
      at: at(7),
      hostProcessId: OLD_PROCESS,
      reason: "prompt_input_exit",
    });
    const gone = await inspectAt(delivery, 8);
    deepEqual(
      [gone.judgment.condition, gone.judgment.action, gone.judgment.reason],
      ["absent-resumable", "recover-session-and-continue", null],
    );
    deepEqual(gone.judgment.steps.map(briefOf), [...RECOVERED, "helper:nudge"]);
    notEqual(gone.next.frontier, WORK_CLAIM_RECOVERY);
    deepEqual(await routesAt(delivery, 8), [[STALE_WINDOW_RESUME, "controller"]]);
  } finally {
    await cleanupClaudeWindowDelivery(delivery);
  }
});

// 准备投递不拒绝记录说已经不在的窗口（登记簿 H44）：它什么也不送，取了认领之后 status 把这个窗口的恢复排在发送之前，
// 判断的步骤不放认领，准备好的 prompt 在恢复了的会话里落地。拒绝它反而要 status 在认领之前就把不在场的目标窗口排到
// Demand 前沿前面——否则 status 点名的准备会被拒。
test("tmux：会话先结束、再准备投递——准备照常签发；status 的 next 先是这个窗口的就地恢复，再是发送；恢复之后投递落地", {
  timeout: 60_000,
}, async () => {
  const delivery = await prepareClaudeWindowDelivery("tmux", (cwd) =>
    conversedThenClosed(cwd, "2026-08-29T12:03:45.000Z"),
  );
  try {
    equal(delivery.prepared.status, "committed");
    const status = await STATUS_TOOL.run(delivery.runtime, { root: delivery.root }, clockAt(6));
    deepEqual(
      [status.next.frontier, status.nextActions[0]?.subject],
      [STALE_WINDOW_RESUME, delivery.windowId],
    );
    const sendAt = status.nextActions.findIndex(
      (action) => action.reason === "implementation-host-effect-execution",
    );
    ok(sendAt > 0, "the send comes after the window's recovery");
    const gone = await inspectAt(delivery, 7);
    deepEqual(
      [gone.judgment.condition, gone.judgment.action],
      ["absent-resumable", "recover-session"],
    );
    await recover(delivery, gone, 8);
    await landInRecoveredSession(delivery, 10);
  } finally {
    await cleanupClaudeWindowDelivery(delivery);
  }
});
