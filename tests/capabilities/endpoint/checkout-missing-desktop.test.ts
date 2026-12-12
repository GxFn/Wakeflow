import { deepEqual, equal, notEqual } from "node:assert/strict";
import { test } from "node:test";

import { WINDOW_BINDING_TOOL } from "../../../src/capabilities/endpoint/tool.js";
import { WORK_CLAIM_RECOVERY } from "../../../src/capabilities/observation/decide.js";
import { useDisposableDurability } from "../../support/disposable-durability.js";
import { briefOf } from "./claude-window-delivery.fixture.js";
import {
  ASK_ROUTE,
  CLAUDE,
  clockAt,
  closedLiveness,
  closeReleaseAndRelaunch,
  DESKTOP_RELAUNCH,
  openDesktopLiveness,
  type PodDelivery,
  preparePodDelivery,
  recordOutcome,
  relaunchAndPrepare,
  stopAt,
} from "./checkout-missing-delivery.fixture.js";

useDisposableDurability();

/**
 * 级别 2（能力）：桌面上 worktree pod 的产品窗口，它的检出与分支都被删掉，而会话还在侧栏里（1.4.12 E3c，决定 4；
 * L04 C1、L11 A1）。桌面自己关不掉还在的窗口：归档要使用者同意（传输事实 `windowClose`），所以判断先请使用者
 * （`checkout-missing-window-open`），不在一个没人关掉的会话旁边再开一个。tmux 上同一行照旧关掉再开（E3b 的
 * `checkout-missing-withdraw.test.ts` 与 `checkout-missing-holding-work.test.ts`）。每一站 status 与不带观察的
 * inspect 一致，带着还在的那一行的 inspect 也一样；使用者同意、归档之后记录说不出什么，status 仍在请使用者那一站，
 * 带归档那一行的 inspect 判为不在场而不能恢复，接着照不在场那几行重开、登记，走到准备与落地。
 */

/** 请使用者那一站：status、不带观察的 inspect 与带着还在的那一行的 inspect 说的一样。 */
async function askedToClose(delivery: PodDelivery, minute: number) {
  const asked = await stopAt(delivery, minute);
  deepEqual(asked.judgment, ["checkout-missing", "ask-user", "checkout-missing-window-open"]);
  deepEqual(asked.steps, ["ask-user:checkout-missing-window-open"]);
  deepEqual(asked.routes, ASK_ROUTE);
  notEqual(asked.inspected.next.frontier, WORK_CLAIM_RECOVERY);
  const observed = await WINDOW_BINDING_TOOL.run(
    CLAUDE,
    {
      root: delivery.root,
      operation: "inspect",
      windowId: delivery.windowId,
      liveness: openDesktopLiveness(delivery),
    },
    clockAt(minute),
  );
  if (observed.kind !== "WakeflowWindowBindingInspection") throw new Error("Expected inspect.");
  deepEqual(
    [observed.judgment.condition, observed.judgment.action, observed.judgment.reason],
    asked.judgment,
  );
  return asked;
}

test("没有认领：先请使用者同意关掉（不是关掉再开），归档之后照不在场的窗口重开、换绑、设模式与标题，再准备、落地；每一站 status 与 inspect 一致", {
  timeout: 90_000,
}, async (t) => {
  const delivery = await preparePodDelivery(t, false, "desktop");
  // 放掉认领：没发送的投递记成发送前被拒（E3b 的撤回在 tmux 上走的那一步）。
  const rejected = await recordOutcome(delivery, 6, "failed-before-send");
  equal(rejected.outcome.disposition, "rejected-before-send");
  const asked = await askedToClose(delivery, 7);
  equal(asked.inspected.claim.status, "absent");

  // 使用者同意、Controller 归档；之后没有记录到来：记录说不出它不在，status 与不带观察的 inspect 仍在请使用者那一站。
  const recordsOnly = await stopAt(delivery, 8);
  deepEqual(recordsOnly.judgment, asked.judgment);
  deepEqual(recordsOnly.routes, asked.routes);
  const archived = await WINDOW_BINDING_TOOL.run(
    CLAUDE,
    {
      root: delivery.root,
      operation: "inspect",
      windowId: delivery.windowId,
      liveness: closedLiveness(delivery),
    },
    clockAt(9),
  );
  if (archived.kind !== "WakeflowWindowBindingInspection") throw new Error("Expected inspect.");
  deepEqual(
    [archived.judgment.condition, archived.judgment.action, archived.judgment.reason],
    ["absent-not-resumable", "launch-and-bind", null],
  );
  const steps = archived.judgment.steps.map(briefOf);
  deepEqual(steps, DESKTOP_RELAUNCH);
  // 换绑之后 Demand 的下一步是准备那个目标；新投递只由新会话的记录证明落地。
  await relaunchAndPrepare(delivery, archived, [...steps, "tool:wakeflow_prepare_delivery"], 10);
});

test("持有没落地的投递：桌面上不撤回再开，先请使用者同意关掉；归档之后不在场那一行放掉认领、重开、换绑、重新准备，新投递落地", {
  timeout: 90_000,
}, async (t) => {
  const delivery = await preparePodDelivery(t, false, "desktop");
  const asked = await askedToClose(delivery, 6);
  equal(asked.inspected.claim.status, "held");
  await closeReleaseAndRelaunch(delivery, asked, 7);
});

test("持有落地了的投递：桌面上与 tmux 一样请使用者（checkout-missing-holding-work），使用者同意关掉之后放掉认领、重开、换绑、准备，之后这个窗口不用动", {
  timeout: 90_000,
}, async (t) => {
  const delivery = await preparePodDelivery(t, true, "desktop");
  equal((await recordOutcome(delivery, 7, "sent")).outcome.disposition, "accepted");
  const landed = await stopAt(delivery, 8);
  deepEqual(landed.judgment, ["checkout-missing", "ask-user", "checkout-missing-holding-work"]);
  deepEqual(landed.routes, ASK_ROUTE);
  await closeReleaseAndRelaunch(delivery, landed, 9);
  // 换绑之后的窗口检出在、新投递落地了：这一行不再成立，status 不再为这个窗口给出重开。
  const after = await stopAt(delivery, 20);
  deepEqual(after.judgment, ["nominal", "none", null]);
  deepEqual(after.routes, []);
});
