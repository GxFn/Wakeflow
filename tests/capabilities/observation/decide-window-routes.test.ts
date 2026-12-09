import { deepEqual, equal } from "node:assert/strict";
import { test } from "node:test";

import {
  deriveNextActions,
  type NextActionInput,
  nextFromActions,
  STALE_WINDOW_RELAUNCH,
  STALE_WINDOW_RESUME,
  WINDOW_LAUNCH,
  WINDOW_SESSION_CLEARED,
  WINDOW_SESSION_SWITCHED,
  WORK_CLAIM_RECOVERY,
  type WindowRouteInput,
} from "../../../src/capabilities/observation/decide.js";
import { WAKEFLOW_WINDOW_ACTIONS } from "../../../src/contracts/vocabulary/wakeflow-window-judgment.js";
import { NEXT_FRONTIER_TABLE } from "../../../src/kernel/next-projection.js";

/**
 * 级别 0（纯逻辑）：status 的窗口路线在 1.4.10 批 1 多出的两样（open-items Y26、故障表 R1）。记录说明已经不在的
 * 窗口走已有的逐窗口过期路线，版本不旧时不出汇总项 `window-artifact-stale`；检出被删掉的 pod 产品窗口各出一条
 * `window-launch`，subject 是窗口，排在被清空的窗口之后、维护与投递之前。路线的名字都是已有的。
 *
 * 1.4.11（open-items L37）：换成了别的对话的窗口各出一条 `window-session-switched`，归使用者、不带工具，排在窗口
 * 路线的最后、维护与投递之前；只有它要做时它就是 `next`。这是一个新名字（结果 Schema 里前沿是自由的字符串）。
 *
 * 1.4.12 批 E2a（G20 即 L12 D4，L12 E1）：路线跟随判断的动作，每种动作一行——请使用者的归使用者、不带工具，要先
 * 放掉认领的是认领恢复；不在场的窗口没有在跑的服务，不出汇总项，不持有认领时排在 Demand 前沿之后。
 */

const BASE: NextActionInput = Object.freeze<NextActionInput>({
  maintenance: false,
  unregisteredWindows: [],
  demands: [
    {
      demandId: "demand-1",
      placement: "primary",
      disposition: "work-available",
      frontier: "implementation-task-planning",
      owner: "controller",
      suggestedTool: "wakeflow_plan_target_task",
    },
  ],
  pendingPackages: [],
  artifactServerOutdated: false,
  artifactServerSupersededBy: null,
  artifactServerRefreshOwner: "controller",
  artifactServerUnavailable: false,
});

function route(
  windowId: string,
  condition: WindowRouteInput["condition"],
  action: WindowRouteInput["action"],
  extra: Partial<WindowRouteInput> = {},
): WindowRouteInput {
  return {
    windowId,
    condition,
    action,
    artifactStale: condition === "stale",
    claimHeld: false,
    ...extra,
  };
}

function rows(input: Partial<NextActionInput>) {
  return deriveNextActions({ ...BASE, ...input }).map((action) => [action.reason, action.subject]);
}

function full(input: Partial<NextActionInput>) {
  return deriveNextActions({ ...BASE, ...input }).map((action) => [
    action.owner,
    action.tool,
    action.reason,
    action.subject,
  ]);
}

test("不在场的窗口不出汇总项：持有认领的在投递之前，不持有的排在 Demand 前沿之后；有一个版本旧了的就出汇总项", () => {
  deepEqual(
    rows({
      windowRoutes: [
        route("window-b", "absent", "launch-and-bind"),
        route("window-a", "absent", "recover-session-and-continue", { claimHeld: true }),
      ],
    }),
    [
      [STALE_WINDOW_RESUME, "window-a"],
      ["implementation-task-planning", "demand-1"],
      [STALE_WINDOW_RELAUNCH, "window-b"],
    ],
  );
  deepEqual(
    rows({
      windowRoutes: [
        route("window-b", "absent", "launch-and-bind", { claimHeld: true }),
        route("window-a", "stale", "restart-in-place"),
      ],
    }),
    [
      ["window-artifact-stale", null],
      [STALE_WINDOW_RESUME, "window-a"],
      [STALE_WINDOW_RELAUNCH, "window-b"],
      ["implementation-task-planning", "demand-1"],
    ],
  );
});

test("检出没了的窗口各出一条 window-launch（登记工具、Controller），排在被清空的窗口之后、维护与 Demand 前沿之前", () => {
  deepEqual(
    full({
      maintenance: true,
      windowRoutes: [
        route("window-c", "cleared", "adopt-session"),
        route("window-z", "checkout-missing", "launch-and-bind"),
        route("window-y", "checkout-missing", "launch-and-bind"),
      ],
    }),
    [
      ["controller", "wakeflow_register_window_binding", WINDOW_SESSION_CLEARED, "window-c"],
      ["controller", "wakeflow_register_window_binding", WINDOW_LAUNCH, "window-y"],
      ["controller", "wakeflow_register_window_binding", WINDOW_LAUNCH, "window-z"],
      ["controller", "wakeflow_maintain_workspace", "workspace-maintenance", null],
      ["controller", "wakeflow_plan_target_task", "implementation-task-planning", "demand-1"],
    ],
  );
});

test("换成了别的对话的窗口各出一条 window-session-switched（使用者、没有工具），按 windowId，排在检出没了的窗口之后、维护与 Demand 前沿之前；只有它时它就是 next", () => {
  deepEqual(NEXT_FRONTIER_TABLE[WINDOW_SESSION_SWITCHED], { owner: "user", tool: null });
  equal(WINDOW_SESSION_SWITCHED, "window-session-switched");
  deepEqual(
    full({
      maintenance: true,
      windowRoutes: [
        route("window-a", "stale", "restart-in-place"),
        route("window-c", "cleared", "adopt-session"),
        route("window-y", "checkout-missing", "launch-and-bind"),
        route("window-s2", "switched", "ask-user"),
        route("window-s1", "switched", "ask-user"),
      ],
    }),
    [
      ["controller", null, "window-artifact-stale", null],
      ["controller", null, STALE_WINDOW_RESUME, "window-a"],
      ["controller", "wakeflow_register_window_binding", WINDOW_SESSION_CLEARED, "window-c"],
      ["controller", "wakeflow_register_window_binding", WINDOW_LAUNCH, "window-y"],
      ["user", null, WINDOW_SESSION_SWITCHED, "window-s1"],
      ["user", null, WINDOW_SESSION_SWITCHED, "window-s2"],
      ["controller", "wakeflow_maintain_workspace", "workspace-maintenance", null],
      ["controller", "wakeflow_plan_target_task", "implementation-task-planning", "demand-1"],
    ],
  );
  // 只有它要做（没有 Demand、没有别的窗口路线）：next 归使用者、不建议工具，也不再出空闲时的起草需求。
  const only = deriveNextActions({
    ...BASE,
    demands: [],
    windowRoutes: [route("window-s1", "switched", "ask-user")],
  });
  deepEqual(nextFromActions(only), {
    frontier: WINDOW_SESSION_SWITCHED,
    owner: "user",
    suggestedTool: null,
    blockers: [],
  });
  deepEqual(
    only.map((action) => action.reason),
    [WINDOW_SESSION_SWITCHED],
  );
  // 没给这一项（旧调用方）与空表都不产生条目。
  for (const input of [BASE, { ...BASE, windowRoutes: [] }]) {
    equal(
      deriveNextActions(input).some((action) => action.reason === WINDOW_SESSION_SWITCHED),
      false,
    );
  }
});

test("路线跟随判断的动作，每种动作一行：请使用者的归使用者、不点名工具，要先放掉认领的是认领恢复（G20）", () => {
  const owners = (windowRoutes: WindowRouteInput[]) =>
    deriveNextActions({ ...BASE, demands: [], windowRoutes }).map((action) => [
      action.owner,
      action.tool,
      action.reason,
    ]);
  // 检出没了而分支还在（`checkout-branch-exists`）、桌面上持有工作的被清空（`cleared-holding-work`）、版本旧了而
  // 屏幕在等使用者：都归使用者、不带工具。
  deepEqual(owners([route("w", "checkout-missing", "ask-user")]), [["user", null, WINDOW_LAUNCH]]);
  deepEqual(owners([route("w", "absent", "ask-user", { claimHeld: true })]), [
    ["user", null, STALE_WINDOW_RELAUNCH],
  ]);
  deepEqual(owners([route("w", "cleared", "ask-user", { claimHeld: true })]), [
    ["user", null, WINDOW_SESSION_CLEARED],
  ]);
  // 只有归使用者的那一条时不出汇总项（汇总项是 Controller 的重启）。
  deepEqual(owners([route("w", "stale", "ask-user")]), [["user", null, STALE_WINDOW_RESUME]]);
  // 持有认领而要重开的窗口：status 与 inspect 说同一步，先放掉认领（登记工具的 release-claim）。
  deepEqual(owners([route("w", "checkout-missing", "release-claim-and-launch")]), [
    ["controller", "wakeflow_register_window_binding", WORK_CLAIM_RECOVERY],
  ]);
  deepEqual(owners([route("w", "absent", "release-claim-and-launch", { claimHeld: true })]), [
    ["controller", "wakeflow_register_window_binding", WORK_CLAIM_RECOVERY],
  ]);
  // 检出没了而投递没落地：先记下投递结果（认领放掉之前登记工具不收重开），仍是开窗口的路线。
  deepEqual(
    owners([route("w", "checkout-missing", "withdraw-delivery-and-launch", { claimHeld: true })]),
    [["controller", "wakeflow_record_delivery_outcome", WINDOW_LAUNCH]],
  );
  // 回到原来的对话（带不带继续的那一句）：Controller 的事，不带工具。
  for (const action of ["return-to-session", "return-to-session-quietly"] as const) {
    deepEqual(owners([route("w", "cleared", action, { claimHeld: true })]), [
      ["controller", null, WINDOW_SESSION_CLEARED],
    ]);
  }
  // 等这一轮结束、不用动、接着做：没有路线（等这一轮没有哪个工具收，也不出汇总项）。
  for (const action of ["wait-for-turn", "none", "continue"] as const) {
    deepEqual(owners([route("w", "stale", action)]), [["user", null, "requirement-authoring"]]);
  }
  // 每种动作都有一行（表是闭合的）：新动作不加一行就过不了类型检查，这里只确认行数。
  equal(WAKEFLOW_WINDOW_ACTIONS.length, 13);
});
