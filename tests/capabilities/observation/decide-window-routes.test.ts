import { deepEqual } from "node:assert/strict";
import { test } from "node:test";

import {
  deriveNextActions,
  type NextActionInput,
  STALE_WINDOW_RELAUNCH,
  STALE_WINDOW_RESUME,
  WINDOW_LAUNCH,
  WINDOW_SESSION_CLEARED,
} from "../../../src/capabilities/observation/decide.js";

/**
 * 级别 0（纯逻辑）：status 的窗口路线在 1.4.10 批 1 多出的两样（open-items Y26、故障表 R1）。记录说明已经不在的
 * 窗口走已有的逐窗口过期路线，版本不旧时不出汇总项 `window-artifact-stale`；检出被删掉的 pod 产品窗口各出一条
 * `window-launch`，subject 是窗口，排在被清空的窗口之后、维护与投递之前。路线的名字都是已有的。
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
