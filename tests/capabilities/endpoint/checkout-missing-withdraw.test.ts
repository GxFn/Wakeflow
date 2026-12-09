import { deepEqual, equal, notEqual } from "node:assert/strict";
import { test } from "node:test";

import { WORK_CLAIM_RECOVERY } from "../../../src/capabilities/observation/decide.js";
import { useDisposableDurability } from "../../support/disposable-durability.js";
import {
  ASK_ROUTE,
  closeReleaseAndRelaunch,
  LAUNCH_ROUTE,
  preparePodDelivery,
  RELAUNCH,
  recordOutcome,
  relaunchAndPrepare,
  stopAt,
  WITHDRAW,
  WITHDRAW_ROUTE,
} from "./checkout-missing-delivery.fixture.js";

useDisposableDurability();

/**
 * 级别 2（能力）：worktree pod 的产品窗口持有一份没记下发送的投递，它的检出与分支都被删掉（1.4.12 E3b）。判断是
 * `withdraw-delivery-and-launch`：先记下那次投递的结局。发送前就失败的记成被拒，认领随之放掉，再照没有认领时重开并
 * 换绑、重新准备，新投递由新会话的记录证明落地。发出去了的是 indeterminate、认领还在，步骤到此为止：发送证明不了
 * 落地，没有记录也证明不了没落地，再 inspect 就请使用者（`checkout-missing-holding-work`），不把它记成发送前被拒；
 * 使用者关掉窗口之后，不在场那一行的释放与换绑之后的重新准备接手。每一站 status 给这个窗口的路线与 inspect 一致。
 */

test("没落地（发送前就失败）：记下被拒、认领随之放掉，照没有认领时重开、换绑、重新准备，新投递落地；每一站 status 与 inspect 一致", {
  timeout: 90_000,
}, async (t) => {
  const delivery = await preparePodDelivery(t);
  const first = await stopAt(delivery, 6);
  deepEqual(first.judgment, ["checkout-missing", "withdraw-delivery-and-launch", null]);
  deepEqual(first.steps, WITHDRAW);
  deepEqual(first.routes, WITHDRAW_ROUTE);
  notEqual(first.inspected.next.frontier, WORK_CLAIM_RECOVERY);

  const rejected = await recordOutcome(delivery, 7, "failed-before-send");
  equal(rejected.outcome.disposition, "rejected-before-send");
  // 认领放掉了：同一个窗口现在照没有认领判断，status 跟着换成登记工具。
  const released = await stopAt(delivery, 8);
  equal(released.inspected.claim.status, "absent");
  deepEqual(released.judgment, ["checkout-missing", "launch-and-bind", null]);
  deepEqual(released.steps, RELAUNCH);
  deepEqual(released.routes, LAUNCH_ROUTE);
  await relaunchAndPrepare(delivery, released.inspected, WITHDRAW.slice(1), 9);
});

test("发出去了、没有落地记录：结局是 indeterminate、认领还在，步骤到此为止；再 inspect 说不出落没落地，请使用者而不记成发送前被拒；使用者关掉窗口之后释放、重开、换绑、准备", {
  timeout: 90_000,
}, async (t) => {
  const delivery = await preparePodDelivery(t);
  const first = await stopAt(delivery, 6);
  deepEqual(first.steps, WITHDRAW);
  const silent = await recordOutcome(delivery, 7, "sent");
  equal(silent.outcome.disposition, "indeterminate");
  equal(silent.outcome.claimHandling, "retain");
  const asked = await stopAt(delivery, 8);
  equal(asked.inspected.claim.status, "held");
  deepEqual(asked.judgment, ["checkout-missing", "ask-user", "checkout-missing-holding-work"]);
  deepEqual(asked.steps, ["ask-user:checkout-missing-holding-work"]);
  deepEqual(asked.routes, ASK_ROUTE);
  notEqual(asked.inspected.next.frontier, WORK_CLAIM_RECOVERY);
  await closeReleaseAndRelaunch(delivery, asked, 9);
});
