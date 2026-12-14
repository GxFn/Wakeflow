import { deepEqual, equal } from "node:assert/strict";
import { test } from "node:test";

import { WINDOW_BINDING_TOOL } from "../../../src/capabilities/endpoint/tool.js";
import { WINDOW_LAUNCH } from "../../../src/capabilities/observation/decide.js";
import { useDisposableDurability } from "../../support/disposable-durability.js";
import {
  ASK_ROUTE,
  CLAUDE,
  clockAt,
  closedLiveness,
  DESKTOP_RELAUNCH,
  recordOutcome,
  relaunchAndPrepare,
  stopAt,
} from "./checkout-missing-delivery.fixture.js";
import { briefOf } from "./claude-window-delivery.fixture.js";
import {
  awaitingPrepare,
  delivered,
  preparedAgain,
  rearmRefused,
  releaseWalk,
} from "./release-claim-cut.fixture.js";

useDisposableDurability();

/**
 * 级别 2（能力）：桌面上步骤在每一步之后截断，再判断一次（1.4.12 E3c，H40；复审 S1、S2）。与 tmux 那一份同一件事
 * （`release-claim-cut-tmux.test.ts` 的头注释）：换绑之后、重新准备之前的每一站，inspect、status 给这个窗口的路线
 * 与带 demandId 的 status 的 `next` 都点名重新准备那个目标，准备收下它。
 *
 * 三遍：放掉认领再重开，投递落地了（已接受）与没落地（已准备）；撤回的桌面形式（记下发送前被拒、请使用者、归档、
 * 照不在场的窗口重开），在换绑之后截断。桌面上关掉窗口是使用者同意之后的归档，关掉之后的观察是这个窗口那一行带
 * `archived: true`；app 的工具由夹具代替。
 */

test("放掉认领再重开，投递落地了（已接受）：每一步之后再判断；换绑之后、设模式、强度与标题之后只差重新准备（不补设强度），inspect、status 与带 demandId 的 status 点名同一步，准备收下", {
  timeout: 90_000,
}, async (t) => {
  const { delivery, revision } = await delivered(t, "desktop", true);
  const asked = await stopAt(delivery, 6);
  deepEqual(asked.judgment, ["checkout-missing", "ask-user", "checkout-missing-holding-work"]);
  deepEqual(asked.routes, ASK_ROUTE);
  const { cuts, releasedRoutes, rebound } = await releaseWalk(delivery, revision);
  deepEqual(cuts, [
    ["registration:release-claim", "absent-not-resumable", "launch-and-bind", null, 5],
    // 开出来之后、换绑之前：重建的检出让归档的旧会话看着能恢复，判断是把它找回来，不是换绑（不是 H40；
    // 维护者在 X 节登记：那样窗口旁边会多一个没人登记的新会话）。
    ["helper:launch", "absent-resumable", "recover-session", null, 1],
  ]);
  // 放掉之后 status 只凭记录：status 看不见归档，仍是请使用者同意关掉那一站，路线引向带观察的 inspect。
  deepEqual(releasedRoutes, ASK_ROUTE);
  // 换绑之后、设模式、强度与标题之后，不带 demandId 的列表头一条是这个窗口的准备，旧投递的导入不再列出：这个 Demand 不出一条（1.4.13 N，H59 ①）。
  const prepare = [WINDOW_LAUNCH, "controller", "wakeflow_prepare_delivery", delivery.windowId];
  deepEqual(rebound, Array(4).fill({ head: prepare, demandRows: [] }));
});

test("放掉认领再重开，投递已准备而没落地：先请使用者同意关掉（checkout-missing-window-open），归档之后放掉、重开；换绑之后只差重新准备，带 demandId 的 status 不再点名旧投递的结局", {
  timeout: 90_000,
}, async (t) => {
  const { delivery, revision } = await delivered(t, "desktop", false);
  const asked = await stopAt(delivery, 6);
  deepEqual(asked.judgment, ["checkout-missing", "ask-user", "checkout-missing-window-open"]);
  deepEqual(asked.routes, ASK_ROUTE);
  const { cuts, releasedRoutes } = await releaseWalk(delivery, revision);
  deepEqual(cuts, [
    ["registration:release-claim", "absent-not-resumable", "launch-and-bind", null, 5],
    ["helper:launch", "absent-resumable", "recover-session", null, 1],
  ]);
  deepEqual(releasedRoutes, ASK_ROUTE);
});

test("撤回的桌面形式（记下发送前被拒、请使用者、归档、照不在场的窗口重开），在换绑之后截断：三者都是重新准备，重签拒绝 binding-changed，准备收下", {
  timeout: 90_000,
}, async (t) => {
  const { delivery } = await delivered(t, "desktop", false);
  const rejected = await recordOutcome(delivery, 6, "failed-before-send");
  equal(rejected.outcome.disposition, "rejected-before-send");
  const revision = rejected.next.subject?.streamRevision ?? -1;
  const asked = await stopAt(delivery, 7);
  deepEqual(asked.judgment, ["checkout-missing", "ask-user", "checkout-missing-window-open"]);
  // 使用者同意、Controller 归档：带归档那一行的 inspect 判为不在场而不能恢复，照没有认领时重开。
  const archived = await WINDOW_BINDING_TOOL.run(
    CLAUDE,
    {
      root: delivery.root,
      operation: "inspect",
      windowId: delivery.windowId,
      liveness: closedLiveness(delivery),
    },
    clockAt(8),
  );
  if (archived.kind !== "WakeflowWindowBindingInspection") throw new Error("Expected inspect.");
  deepEqual(
    [archived.judgment.condition, archived.judgment.action, archived.judgment.reason],
    ["absent-not-resumable", "launch-and-bind", null],
  );
  const steps = archived.judgment.steps.map(briefOf);
  deepEqual(steps, DESKTOP_RELAUNCH);
  let replaced = false;
  await relaunchAndPrepare(
    delivery,
    archived,
    [...steps, "tool:wakeflow_prepare_delivery"],
    9,
    async (step) => {
      if (step === "tool:wakeflow_prepare_delivery") return await preparedAgain(delivery, 10);
      if (step === "registration:replace") {
        replaced = true;
        await rearmRefused(delivery, 9);
      }
      if (replaced) await awaitingPrepare(delivery, revision, 9, step);
    },
  );
  equal(replaced, true);
});
