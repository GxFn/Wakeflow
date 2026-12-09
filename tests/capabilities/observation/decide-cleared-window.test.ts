import { deepEqual, equal } from "node:assert/strict";
import { test } from "node:test";

import {
  deriveNextActions,
  type NextActionInput,
  nextFromActions,
  STALE_WINDOW_RESUME,
  WINDOW_SESSION_CLEARED,
  type WindowRouteInput,
} from "../../../src/capabilities/observation/decide.js";
import { NEXT_FRONTIER_TABLE } from "../../../src/kernel/next-projection.js";

/**
 * 级别 0（纯逻辑）：被清空的窗口的路线（open-items Y22）。绑定会话被 `/clear` 换掉的窗口各出一条
 * `window-session-cleared`，紧跟在过期窗口的路线之后、维护与 Demand 前沿之前——否则下一次投递会落进一个证明不了
 * 落地的窗口；窗口持有工作认领时路线不带工具（`replace` 会以 `claim-held` 拒绝）。没有别的事可做时它就是 `next`。
 * 过期与权限模式的路线由 service 对这些窗口去掉，这里只看排序与工具。1.4.12 批 E2a 起路线跟随判断的动作：
 * 不持有认领的认下接替的会话（`adopt-session`），持有认领的回到原来的对话（`return-to-session`，不带工具）。
 */

function cleared(windowId: string, claimHeld: boolean): WindowRouteInput {
  return {
    windowId,
    condition: "cleared",
    action: claimHeld ? "return-to-session" : "adopt-session",
    artifactStale: false,
    claimHeld,
  };
}

const DEMAND = "demand_aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const WINDOW_A = "window_11111111-1111-4111-8111-111111111111";
const WINDOW_B = "window_22222222-2222-4222-8222-222222222222";
const WINDOW_C = "window_33333333-3333-4333-8333-333333333333";

function nextInput(overrides: Partial<NextActionInput> = {}): NextActionInput {
  return {
    maintenance: false,
    unregisteredWindows: [],
    demands: [],
    pendingPackages: [],
    artifactServerOutdated: false,
    artifactServerSupersededBy: null,
    artifactServerRefreshOwner: "user",
    artifactServerUnavailable: false,
    ...overrides,
  };
}

function rows(input: NextActionInput) {
  return deriveNextActions(input).map((action) => [
    action.owner,
    action.tool,
    action.reason,
    action.subject,
  ]);
}

test("被清空的窗口按 windowId 各出一条路线，紧跟过期窗口之后、维护与 Demand 前沿之前；持有认领的不带工具", () => {
  deepEqual(
    rows(
      nextInput({
        maintenance: true,
        windowRoutes: [
          {
            windowId: WINDOW_A,
            condition: "stale",
            action: "restart-in-place",
            artifactStale: true,
            claimHeld: false,
          },
          cleared(WINDOW_C, true),
          cleared(WINDOW_B, false),
        ],
        demands: [
          {
            demandId: DEMAND,
            placement: "primary",
            disposition: "active",
            frontier: "implementation-delivery-planning",
            owner: "controller",
            suggestedTool: "wakeflow_prepare_delivery",
          },
        ],
      }),
    ),
    [
      ["controller", null, "window-artifact-stale", null],
      ["controller", null, STALE_WINDOW_RESUME, WINDOW_A],
      ["controller", "wakeflow_register_window_binding", WINDOW_SESSION_CLEARED, WINDOW_B],
      ["controller", null, WINDOW_SESSION_CLEARED, WINDOW_C],
      ["controller", "wakeflow_maintain_workspace", "workspace-maintenance", null],
      ["controller", "wakeflow_prepare_delivery", "implementation-delivery-planning", DEMAND],
    ],
  );
});

test("没有别的事时被清空的窗口就是 next：Controller 清空自己之后的新会话第一步读到的就是它；前沿表里的工具与路线一致", () => {
  const actions = deriveNextActions(nextInput({ windowRoutes: [cleared(WINDOW_A, false)] }));
  deepEqual(nextFromActions(actions), {
    frontier: WINDOW_SESSION_CLEARED,
    owner: "controller",
    suggestedTool: "wakeflow_register_window_binding",
    blockers: [],
  });
  deepEqual(NEXT_FRONTIER_TABLE[WINDOW_SESSION_CLEARED], {
    owner: "controller",
    tool: "wakeflow_register_window_binding",
  });
  equal(WINDOW_SESSION_CLEARED, "window-session-cleared");
  // 已发布的助手待修时维护在前：`rebind` 是这一版助手才有的子命令。
  deepEqual(
    deriveNextActions(
      nextInput({
        hostAssetsNeedRepair: true,
        windowRoutes: [cleared(WINDOW_A, false)],
      }),
    ).map((action) => action.reason),
    ["workspace-maintenance", WINDOW_SESSION_CLEARED],
  );
  // 没给这一项（旧调用方）与空表都不产生条目。
  for (const input of [nextInput(), nextInput({ windowRoutes: [] })]) {
    equal(
      deriveNextActions(input).some((action) => action.reason === WINDOW_SESSION_CLEARED),
      false,
    );
  }
});
