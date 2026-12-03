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
} from "../../../src/capabilities/observation/decide.js";
import { NEXT_FRONTIER_TABLE } from "../../../src/kernel/next-projection.js";

/**
 * 级别 0（纯逻辑）：status 的窗口路线在 1.4.10 批 1 多出的两样（open-items Y26、故障表 R1）。记录说明已经不在的
 * 窗口走已有的逐窗口过期路线，版本不旧时不出汇总项 `window-artifact-stale`；检出被删掉的 pod 产品窗口各出一条
 * `window-launch`，subject 是窗口，排在被清空的窗口之后、维护与投递之前。路线的名字都是已有的。
 *
 * 1.4.11（open-items L37）：换成了别的对话的窗口各出一条 `window-session-switched`，归使用者、不带工具，排在窗口
 * 路线的最后、维护与投递之前；只有它要做时它就是 `next`。这是一个新名字（结果 Schema 里前沿是自由的字符串）。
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
  staleWindows: [],
});

function rows(input: Partial<NextActionInput>) {
  return deriveNextActions({ ...BASE, ...input }).map((action) => [action.reason, action.subject]);
}

test("只因为不在了才走过期路线的窗口不出汇总项；有一个版本旧了的就出，次序照旧按 windowId", () => {
  deepEqual(
    rows({
      staleWindows: [
        { windowId: "window-b", conversed: false, artifactStale: false },
        { windowId: "window-a", conversed: true, artifactStale: false },
      ],
    }),
    [
      [STALE_WINDOW_RESUME, "window-a"],
      [STALE_WINDOW_RELAUNCH, "window-b"],
      ["implementation-task-planning", "demand-1"],
    ],
  );
  deepEqual(
    rows({
      staleWindows: [
        { windowId: "window-b", conversed: false, artifactStale: false },
        { windowId: "window-a", conversed: true },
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
  const actions = deriveNextActions({
    ...BASE,
    maintenance: true,
    clearedWindows: [{ windowId: "window-c", claimHeld: false }],
    windowCheckoutsMissing: ["window-z", "window-y"],
  });
  deepEqual(
    actions.map((action) => [action.owner, action.tool, action.reason, action.subject]),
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
  const actions = deriveNextActions({
    ...BASE,
    maintenance: true,
    staleWindows: [{ windowId: "window-a", conversed: true }],
    clearedWindows: [{ windowId: "window-c", claimHeld: false }],
    windowCheckoutsMissing: ["window-y"],
    switchedWindows: ["window-s2", "window-s1"],
  });
  deepEqual(
    actions.map((action) => [action.owner, action.tool, action.reason, action.subject]),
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
  const only = deriveNextActions({ ...BASE, demands: [], switchedWindows: ["window-s1"] });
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
  for (const input of [BASE, { ...BASE, switchedWindows: [] }]) {
    equal(
      deriveNextActions(input).some((action) => action.reason === WINDOW_SESSION_SWITCHED),
      false,
    );
  }
});
