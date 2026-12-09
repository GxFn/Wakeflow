import { deepEqual } from "node:assert/strict";
import { test } from "node:test";

import {
  callerNextFromActions,
  deriveNextActions,
  type NextActionInput,
  nextFromActions,
} from "../../../src/capabilities/observation/decide.js";
import { NO_NEXT } from "../../../src/kernel/next-projection.js";

/**
 * 级别 0（纯逻辑）：认出的 Controller 的 status（1.4.12 批 E3a，ADR-0010 D3）。`callerPodId` 给出时，它自己 pod 的
 * 恢复与 Demand 前沿排在别的 pod 的之前，一条都不少；`next` 是它自己 pod 的第一项——别的 pod 的前沿、决定、恢复与
 * 并入别的 pod 已归档 Demand 的 supplement 包不作头，需求包的认领只在 `claimablePodIds` 有它的 pod 时作头，pod 不知道的
 * 事与不属于哪个 pod 的动作（窗口路线、维护、起草……）照旧；没有这样一项时是 `NO_NEXT`。`callerPodId` 省略或为 null
 * 时动作与头与此前相同。
 */

const POD_MAIN = "pod_99999999-9999-4999-8999-999999999999";
const POD_FEATURE = "pod_88888888-8888-4888-8888-888888888888";
const DEMAND_MAIN = "demand_bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const DEMAND_FEATURE = "demand_aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const DEMAND_UNKNOWN = "demand_00000000-0000-4000-8000-000000000000";
const PACKAGE = "requirement_cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const SUPPLEMENT = "requirement_dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const DEMAND_ARCHIVED = "demand_eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
const WINDOW = "window_11111111-1111-4111-8111-111111111111";

function input(overrides: Partial<NextActionInput> = {}): NextActionInput {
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

function frontier(demandId: string, podId: string, placement: "primary" | "worktree") {
  return {
    demandId,
    podId,
    placement,
    disposition: "work-available",
    frontier: "implementation-task-planning",
    owner: "controller" as const,
    suggestedTool: "wakeflow_plan_target_task" as const,
  };
}

const TWO_DEMANDS = input({
  demands: [
    frontier(DEMAND_FEATURE, POD_FEATURE, "worktree"),
    frontier(DEMAND_MAIN, POD_MAIN, "primary"),
  ],
  pendingPackages: [{ requirementId: PACKAGE }],
  claimablePodIds: [],
});

function rows(scoped: NextActionInput) {
  return deriveNextActions(scoped).map((action) => [action.reason, action.subject]);
}

function head(scoped: NextActionInput) {
  return callerNextFromActions(scoped, deriveNextActions(scoped));
}

test("没有认出的 Controller：callerPodId 为 null 与省略时动作与头逐项相同，头是第一项（primary 的前沿先）", () => {
  const unscoped = deriveNextActions(TWO_DEMANDS);
  deepEqual(deriveNextActions({ ...TWO_DEMANDS, callerPodId: null }), unscoped);
  deepEqual(
    callerNextFromActions({ ...TWO_DEMANDS, callerPodId: null }, unscoped),
    nextFromActions(unscoped),
  );
  deepEqual(rows(TWO_DEMANDS), [
    ["implementation-task-planning", DEMAND_MAIN],
    ["implementation-task-planning", DEMAND_FEATURE],
  ]);
});

test("工作树 pod 的 Controller：两个前沿都在、它自己 pod 的在前，头是它自己的；主 pod 的 Controller 的次序与此前相同", () => {
  const feature = { ...TWO_DEMANDS, callerPodId: POD_FEATURE };
  deepEqual(rows(feature), [
    ["implementation-task-planning", DEMAND_FEATURE],
    ["implementation-task-planning", DEMAND_MAIN],
  ]);
  deepEqual(head(feature).frontier, "implementation-task-planning");
  const main = { ...TWO_DEMANDS, callerPodId: POD_MAIN };
  deepEqual(rows(main), rows(TWO_DEMANDS));
  deepEqual(head(main), nextFromActions(deriveNextActions(TWO_DEMANDS)));
});

test("自己的 pod 没有 Demand：别的 pod 的前沿与决定照列不作头；它的 pod 能认领时头是认领，不能时是 NO_NEXT", () => {
  const awaiting = {
    ...frontier(DEMAND_MAIN, POD_MAIN, "primary"),
    disposition: "awaiting-decision",
  };
  const scoped = input({
    demands: [awaiting],
    pendingPackages: [{ requirementId: PACKAGE }],
    claimablePodIds: [POD_FEATURE],
  });
  deepEqual(rows({ ...scoped, callerPodId: POD_FEATURE }), [
    ["implementation-task-planning", DEMAND_MAIN],
    ["decision-required", DEMAND_MAIN],
    ["requirement-claim", PACKAGE],
  ]);
  deepEqual(head({ ...scoped, callerPodId: POD_FEATURE }), {
    frontier: "requirement-claim",
    owner: "controller",
    suggestedTool: "wakeflow_create_demand",
    blockers: [],
  });
  // 能认领的 pod 里没有它的：认领照列，不作它的头。
  deepEqual(head({ ...scoped, claimablePodIds: [POD_MAIN], callerPodId: POD_FEATURE }), NO_NEXT);
  // 名单读不出（null）：不知道，认领照旧可以作头。
  deepEqual(
    head({ ...scoped, claimablePodIds: null, callerPodId: POD_FEATURE }).frontier,
    "requirement-claim",
  );
});

test("恢复：别的 pod 的恢复照列不作头，自己 pod 的排在前面；pod 不知道的恢复（根读不出）对谁都算自己的", () => {
  const scoped = input({
    recoveries: [
      { demandId: DEMAND_MAIN, tool: "wakeflow_continue_demand", podId: POD_MAIN },
      { demandId: DEMAND_FEATURE, tool: "wakeflow_complete_demand", podId: POD_FEATURE },
    ],
  });
  const feature = { ...scoped, callerPodId: POD_FEATURE };
  deepEqual(rows(feature), [
    ["demand-recovery", DEMAND_FEATURE],
    ["demand-recovery", DEMAND_MAIN],
  ]);
  deepEqual(head(feature).suggestedTool, "wakeflow_complete_demand");
  const otherOnly = input({
    recoveries: [{ demandId: DEMAND_MAIN, tool: "wakeflow_continue_demand", podId: POD_MAIN }],
  });
  deepEqual(head({ ...otherOnly, callerPodId: POD_FEATURE }), NO_NEXT);
  const unknown = input({
    recoveries: [
      { demandId: DEMAND_MAIN, tool: "wakeflow_continue_demand", podId: POD_MAIN },
      { demandId: DEMAND_UNKNOWN, tool: "wakeflow_create_demand", podId: null },
    ],
  });
  deepEqual(head({ ...unknown, callerPodId: POD_FEATURE }).suggestedTool, "wakeflow_create_demand");
});

test("不属于哪个 pod 的动作照旧作头：别的 pod 的窗口路线排在前沿之前，仍是 pod 的 Controller 的头（U8 的情形，此前的行为）", () => {
  const scoped = input({
    windowRoutes: [
      {
        windowId: WINDOW,
        condition: "stale",
        action: "restart-in-place",
        artifactStale: true,
        claimHeld: false,
      },
    ],
    demands: [frontier(DEMAND_FEATURE, POD_FEATURE, "worktree")],
    callerPodId: POD_FEATURE,
  });
  deepEqual(head(scoped).frontier, "window-artifact-stale");
});

test("supplement 包属于它并入的已归档 Demand 的 pod：那个 pod 忙着时别的 pod 的 Controller 的头不是 supplement-attach；pod 不知道时照旧", () => {
  const supplement = { requirementId: SUPPLEMENT, attachToDemandId: DEMAND_ARCHIVED };
  const scoped = input({
    demands: [frontier(DEMAND_MAIN, POD_MAIN, "primary")],
    pendingPackages: [{ ...supplement, podId: POD_MAIN }],
    claimablePodIds: [POD_FEATURE],
  });
  const planning = ["implementation-task-planning", DEMAND_MAIN];
  deepEqual(rows(scoped), [planning, ["supplement-attach", SUPPLEMENT]]);
  deepEqual(rows({ ...scoped, callerPodId: POD_FEATURE }), rows(scoped));
  deepEqual(head(scoped).frontier, "implementation-task-planning");
  deepEqual(head({ ...scoped, callerPodId: POD_MAIN }).frontier, "implementation-task-planning");
  deepEqual(head({ ...scoped, callerPodId: POD_FEATURE }), NO_NEXT);
  // 并入的是它自己 pod 的 Demand：照旧作它的头。
  const own = { ...scoped, pendingPackages: [{ ...supplement, podId: POD_FEATURE }] };
  deepEqual(head({ ...own, callerPodId: POD_FEATURE }).frontier, "supplement-attach");
  // 归档观察没读到它的清单：pod 不知道，对谁都可以作头（此前的行为）。
  const unknown = { ...scoped, pendingPackages: [supplement] };
  deepEqual(head({ ...unknown, callerPodId: POD_FEATURE }).frontier, "supplement-attach");
});
