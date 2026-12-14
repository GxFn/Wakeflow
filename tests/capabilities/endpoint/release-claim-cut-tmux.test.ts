import { deepEqual, equal } from "node:assert/strict";
import { test } from "node:test";

import { WINDOW_LAUNCH } from "../../../src/capabilities/observation/decide.js";
import { useDisposableDurability } from "../../support/disposable-durability.js";
import {
  inspectAt,
  LAUNCH_ROUTE,
  recordOutcome,
  relaunchAndPrepare,
  stopAt,
  WITHDRAW,
  WITHDRAW_ROUTE,
} from "./checkout-missing-delivery.fixture.js";
import {
  awaitingPrepare,
  briefNext,
  delivered,
  preparedAgain,
  REARM_NEXT,
  rearmAt,
  rearmRefused,
  releaseWalk,
  scopedNextAt,
} from "./release-claim-cut.fixture.js";

useDisposableDurability();

/**
 * 级别 2（能力）：tmux 上步骤在每一步之后截断，再判断一次（1.4.12 E3c，H40；复审 S1、S2）。此前步骤在换绑之后、
 * 重新准备之前停下时，目标留在投递已准备、已接受或说不定（放掉认领再重开），或发送前被拒（撤回再开）的阶段：路由
 * 点名旧投递的导入、结局或重签，对新窗口的 inspect 读不到认领而判为 `nominal`、不给步骤——一条死路。现在判断读
 * "这个窗口的目标有一份签发给先前绑定、准备换得掉的投递"（与准备的准入同一个判断），给 `prepare-delivery`；inspect
 * 的 `next`、status 给这个窗口的路线与带 demandId 的 status 的 `next` 都点名重新准备那个目标，准备收下它。
 *
 * 四遍：放掉认领再重开，投递没落地（已准备）与落地了（已接受）；撤回再开，每一步之后截断；撤回之后、换绑之前带
 * demandId 点名的重签由重签工具收下。窗口经公共工具登记与换绑，记录经真实的观察器写下；助手的子命令由夹具代替。
 */

test("放掉认领再重开，投递已准备而没落地：换绑之前照不在场的窗口重开；换绑之后与打标识之后只差重新准备，inspect、status 与带 demandId 的 status 点名同一步，准备收下", {
  timeout: 90_000,
}, async (t) => {
  const { delivery, revision } = await delivered(t, "tmux", false);
  const asked = await stopAt(delivery, 6);
  deepEqual(asked.judgment, ["checkout-missing", "withdraw-delivery-and-launch", null]);
  const { cuts, releasedRoutes } = await releaseWalk(delivery, revision);
  deepEqual(cuts, [
    ["registration:release-claim", "absent-not-resumable", "launch-and-bind", null, 4],
    ["helper:close", "absent-not-resumable", "launch-and-bind", null, 4],
    ["helper:launch", "absent-not-resumable", "launch-and-bind", null, 4],
  ]);
  // 放掉之后 status 只凭记录：检出没了、没有认领，助手关得掉窗口——开窗口的路线。
  deepEqual(releasedRoutes, LAUNCH_ROUTE);
});

test("放掉认领再重开，投递落地了（已接受）：先请使用者，关掉之后放掉、重开；换绑之后只差重新准备，带 demandId 的 status 不再点名旧投递的导入", {
  timeout: 90_000,
}, async (t) => {
  const { delivery, revision } = await delivered(t, "tmux", true);
  const asked = await stopAt(delivery, 7);
  deepEqual(asked.judgment, ["checkout-missing", "ask-user", "checkout-missing-holding-work"]);
  const { cuts, releasedRoutes, rebound } = await releaseWalk(delivery, revision);
  deepEqual(cuts, [
    ["registration:release-claim", "absent-not-resumable", "launch-and-bind", null, 4],
    ["helper:close", "absent-not-resumable", "launch-and-bind", null, 4],
    // 开出来之后、换绑之前：旧会话对话过，重建的检出让它看着能恢复，判断是把它找回来（与桌面上同一站一样，复审
    // 裁定 (b)；这里多出的是新开的那个窗格）。
    ["helper:launch", "absent-resumable", "recover-session", null, 3],
  ]);
  deepEqual(releasedRoutes, LAUNCH_ROUTE);
  // 换绑之后与打标识之后，不带 demandId 的列表头一条是这个窗口的准备，旧投递的导入不再列出：这个 Demand 不出一条（1.4.13 N，H59 ①）。
  const prepare = [WINDOW_LAUNCH, "controller", "wakeflow_prepare_delivery", delivery.windowId];
  deepEqual(rebound, Array(2).fill({ head: prepare, demandRows: [] }));
});

test("撤回再开（withdraw-delivery-and-launch），每一步之后截断：换绑之前照没有认领时重开，带 demandId 的是重签；换绑之后三者都是重新准备，重签拒绝 binding-changed，准备收下", {
  timeout: 90_000,
}, async (t) => {
  const { delivery } = await delivered(t, "tmux", false);
  const first = await stopAt(delivery, 6);
  deepEqual(first.judgment, ["checkout-missing", "withdraw-delivery-and-launch", null]);
  deepEqual(first.steps, WITHDRAW);
  deepEqual(first.routes, WITHDRAW_ROUTE);
  const cuts: (readonly unknown[])[] = [];
  const cut = async (step: string, minute: number) => {
    const stop = await stopAt(delivery, minute);
    cuts.push([
      step,
      ...stop.judgment,
      stop.routes,
      briefNext(await scopedNextAt(delivery, minute)),
    ]);
  };
  const rejected = await recordOutcome(delivery, 7, "failed-before-send");
  equal(rejected.outcome.disposition, "rejected-before-send");
  const revision = rejected.next.subject?.streamRevision ?? -1;
  await cut("tool:wakeflow_record_delivery_outcome", 8);
  let replaced = false;
  await relaunchAndPrepare(
    delivery,
    await inspectAt(delivery, 8),
    WITHDRAW.slice(1),
    9,
    async (step) => {
      if (step === "tool:wakeflow_prepare_delivery") return await preparedAgain(delivery, 10);
      if (step === "registration:replace") {
        replaced = true;
        await rearmRefused(delivery, 9);
      }
      if (!replaced) return await cut(step, 9);
      await awaitingPrepare(delivery, revision, 9, step);
    },
  );
  deepEqual(cuts, [
    [
      "tool:wakeflow_record_delivery_outcome",
      "checkout-missing",
      "launch-and-bind",
      null,
      LAUNCH_ROUTE,
      REARM_NEXT,
    ],
    ["helper:close", "checkout-missing", "launch-and-bind", null, LAUNCH_ROUTE, REARM_NEXT],
    // 开出来之后、换绑之前：重建的检出在，只凭记录旧会话看着在（带窗格观察时是不在场而重开，见上面两遍）。
    ["helper:launch", "nominal", "none", null, [], REARM_NEXT],
  ]);
});

/** 在开出来之后停下步骤（截断）。 */
class CutAfterLaunch extends Error {}

test("撤回之后、换绑之前带 demandId 的 status 点名的重签：在开出来之后截断，重签工具收下（绑定还是原来那个）", {
  timeout: 90_000,
}, async (t) => {
  const { delivery } = await delivered(t, "tmux", false);
  equal(
    (await recordOutcome(delivery, 7, "failed-before-send")).outcome.disposition,
    "rejected-before-send",
  );
  let rearmed = false;
  await relaunchAndPrepare(
    delivery,
    await inspectAt(delivery, 8),
    WITHDRAW.slice(1),
    9,
    async (step) => {
      if (step !== "helper:launch") return;
      deepEqual(briefNext(await scopedNextAt(delivery, 9)), REARM_NEXT);
      equal((await rearmAt(delivery, 9)).status, "rearmed");
      rearmed = true;
      throw new CutAfterLaunch();
    },
  ).catch((error: unknown) => {
    if (!(error instanceof CutAfterLaunch)) throw error;
  });
  equal(rearmed, true);
});
