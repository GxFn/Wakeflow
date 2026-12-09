import { deepEqual, equal, notEqual } from "node:assert/strict";
import { test } from "node:test";

import { CANCEL_DEMAND_TOOL } from "../../../src/capabilities/demand/tool.js";
import { WORK_CLAIM_RECOVERY } from "../../../src/capabilities/observation/decide.js";
import { useDisposableDurability } from "../../support/disposable-durability.js";
import {
  ASK_ROUTE,
  CLAUDE,
  clockAt,
  closeReleaseAndRelaunch,
  LAUNCH_ROUTE,
  preparePodDelivery,
  recordOutcome,
  stopAt,
} from "./checkout-missing-delivery.fixture.js";

useDisposableDurability();

/**
 * 级别 2（能力）：worktree pod 的产品窗口持有一份落地了的投递，它的检出与分支都被删掉（1.4.12 E3b）。落地的记录到了
 * 而结局还没记时，判断只认记下了的落地，第一步记下的是 accepted、认领还在，步骤到此为止；再看就请使用者
 * （`checkout-missing-holding-work`）。两个出口都走得通：使用者同意关掉窗口（关掉之后没有记录到来的那种情形：带新的
 * 观察 inspect，判为不在场，释放认领、重开、换绑、准备）；取消 Demand（认领随之放掉，窗口照没有认领重开）。每一站
 * status 与不带观察的 inspect 一致。
 */

test("落地的记录到了、结局还没记：第一步记下 accepted、认领还在，步骤到此为止；再看就请使用者（checkout-missing-holding-work），使用者同意关掉窗口、之后没有记录到来，带新的观察释放、重开、换绑、准备", {
  timeout: 90_000,
}, async (t) => {
  const delivery = await preparePodDelivery(t, true);
  // 判断只认记下了的落地：记录到了、结局没记时它说没落地，第一步去记结局。
  const unrecorded = await stopAt(delivery, 7);
  deepEqual(unrecorded.judgment, ["checkout-missing", "withdraw-delivery-and-launch", null]);
  const accepted = await recordOutcome(delivery, 8, "sent");
  equal(accepted.outcome.disposition, "accepted");
  equal(accepted.outcome.claimHandling, "retain");

  const landed = await stopAt(delivery, 9);
  deepEqual(landed.judgment, ["checkout-missing", "ask-user", "checkout-missing-holding-work"]);
  deepEqual(landed.steps, ["ask-user:checkout-missing-holding-work"]);
  deepEqual(landed.routes, ASK_ROUTE);
  notEqual(landed.inspected.next.frontier, WORK_CLAIM_RECOVERY);
  await closeReleaseAndRelaunch(delivery, landed, 10);
});

test("落地了而使用者取消 Demand：认领随取消放掉，窗口照没有认领重开（另一个出口）", {
  timeout: 90_000,
}, async (t) => {
  const delivery = await preparePodDelivery(t, true);
  equal((await recordOutcome(delivery, 7, "sent")).outcome.disposition, "accepted");
  const landed = await stopAt(delivery, 8);
  deepEqual(landed.judgment, ["checkout-missing", "ask-user", "checkout-missing-holding-work"]);
  const reason = "The pod's checkout was removed; the user cancels the Demand.";
  const cancel = { root: delivery.root, demandId: delivery.demandId, reason };
  const preview = await CANCEL_DEMAND_TOOL.run(CLAUDE, { ...cancel, mode: "preview" }, clockAt(9));
  if (preview.kind !== "WakeflowDemandCancellationPreview" || preview.planDigest === null)
    throw new Error(`Expected a ready cancel plan: ${JSON.stringify(preview)}`);
  await CANCEL_DEMAND_TOOL.run(
    CLAUDE,
    { ...cancel, mode: "apply", planDigest: preview.planDigest },
    clockAt(9),
  );
  const cancelled = await stopAt(delivery, 10);
  equal(cancelled.inspected.claim.status, "absent");
  deepEqual(cancelled.judgment, ["checkout-missing", "launch-and-bind", null]);
  deepEqual(cancelled.routes, LAUNCH_ROUTE);
});
