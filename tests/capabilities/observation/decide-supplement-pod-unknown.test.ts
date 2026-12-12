import { deepEqual } from "node:assert/strict";
import { test } from "node:test";

import {
  callerNextFromActions,
  deriveNextActions,
  type NextActionInput,
} from "../../../src/capabilities/observation/decide.js";

/**
 * 级别 0（纯逻辑）：pending 的 supplement 包的两条死路互不遮盖（1.4.12 批 E3d，L11 E1，决定 15）。父需求撤回了的
 * （`stranded`，批 E2b）没有要并入的 Demand，下一步是 Design 的 `supplement-stranded`；要并入的已归档 Demand 的 pod
 * 已不在配置里的（`podUnknown`）有要并入的 Demand，下一步是归使用者、不点名工具的 `pod-unknown`。同一份看板上两种
 * 包各出自己的一条；普通的并入照旧是 Controller 的续接。`pod-unknown` 的包不属于任何活着的 pod：认出的 Controller
 * 也以它作头。
 */

const POD_MAIN = "pod_99999999-9999-4999-8999-999999999999";
const POD_GONE = "pod_88888888-8888-4888-8888-888888888888";
const STRANDED = "requirement_aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const UNKNOWN = "requirement_bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const ATTACH = "requirement_cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const ARCHIVED_GONE = "demand_dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const ARCHIVED_MAIN = "demand_eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";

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

const BOARD = input({
  pendingPackages: [
    { requirementId: STRANDED, attachToDemandId: null, stranded: true },
    { requirementId: UNKNOWN, attachToDemandId: ARCHIVED_GONE, podId: POD_GONE, podUnknown: true },
    { requirementId: ATTACH, attachToDemandId: ARCHIVED_MAIN, podId: POD_MAIN },
  ],
});

test("撤回了父需求的与 pod 已不在的 supplement 包各出自己的一条，普通的并入照旧", () => {
  deepEqual(
    deriveNextActions(BOARD).map((action) => [
      action.reason,
      action.owner,
      action.tool,
      action.subject,
    ]),
    [
      ["supplement-stranded", "user", "wakeflow_publish_requirement", STRANDED],
      ["pod-unknown", "user", null, UNKNOWN],
      ["supplement-attach", "controller", "wakeflow_continue_demand", ATTACH],
    ],
  );
});

test("pod 已不在的 supplement 包对认出的 Controller 也作头：它不属于任何活着的 pod", () => {
  const scoped = input({
    pendingPackages: [
      {
        requirementId: UNKNOWN,
        attachToDemandId: ARCHIVED_GONE,
        podId: POD_GONE,
        podUnknown: true,
      },
    ],
    callerPodId: POD_MAIN,
    primaryPodId: POD_MAIN,
  });
  deepEqual(callerNextFromActions(scoped, deriveNextActions(scoped)), {
    frontier: "pod-unknown",
    owner: "user",
    suggestedTool: null,
    blockers: [],
  });
});
