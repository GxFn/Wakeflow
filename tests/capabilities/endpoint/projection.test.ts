import { deepEqual } from "node:assert/strict";
import { test } from "node:test";

import {
  deriveEndpointNext,
  type EndpointNextInput,
} from "../../../src/capabilities/endpoint/projection.js";

/**
 * 端点的 `next`（第 0 级，纯逻辑；研究 6.1 第 3 条，使用者裁决 2026-12-01 第 4 条）：先登记本窗口，再恢复工作认领，
 * 最后登记 pod 内其余窗口。认领恢复只在判断的动作以释放认领开头、或认领是会被放行的孤儿时指出（1.4.12 E3b）：
 * 过期或持有会话已结束本身不再指向释放——判断要找回那个会话时，`next` 跟着判断。
 */

const OTHER_WINDOW = "window_66666666-6666-4666-8666-666666666666";

function input(overrides: Partial<EndpointNextInput> = {}): EndpointNextInput {
  return {
    registered: true,
    claimHeld: false,
    claimOrphan: false,
    judgmentReleasesClaim: false,
    unregisteredWindowIds: [],
    ...overrides,
  };
}

const RECOVERY = {
  frontier: "work-claim-recovery",
  owner: "controller",
  suggestedTool: "wakeflow_register_window_binding",
  blockers: [],
};

test("deriveEndpointNext：认领是孤儿或判断以释放认领开头时指向认领恢复；别的认领不指，照判断的步骤做", () => {
  deepEqual(deriveEndpointNext(input({ claimHeld: true, claimOrphan: true })), RECOVERY);
  deepEqual(deriveEndpointNext(input({ claimHeld: true, judgmentReleasesClaim: true })), RECOVERY);
  deepEqual(deriveEndpointNext(input({ claimHeld: true })), {
    frontier: null,
    owner: "none",
    suggestedTool: null,
    blockers: [],
  });
  // 没有认领时两项事实不起作用（释放之后的结果就是这样传的）。
  deepEqual(deriveEndpointNext(input({ claimOrphan: true, judgmentReleasesClaim: true })), {
    frontier: null,
    owner: "none",
    suggestedTool: null,
    blockers: [],
  });
});

test("deriveEndpointNext：本窗口未登记先登记；认领恢复先于登记 pod 内其余窗口", () => {
  deepEqual(deriveEndpointNext(input({ registered: false, claimHeld: true, claimOrphan: true })), {
    frontier: "window-registration",
    owner: "controller",
    suggestedTool: "wakeflow_register_window_binding",
    blockers: [],
  });
  deepEqual(
    deriveEndpointNext(
      input({ claimHeld: true, claimOrphan: true, unregisteredWindowIds: [OTHER_WINDOW] }),
    ),
    RECOVERY,
  );
  deepEqual(deriveEndpointNext(input({ unregisteredWindowIds: [OTHER_WINDOW] })), {
    frontier: "window-registration",
    owner: "controller",
    suggestedTool: "wakeflow_register_window_binding",
    blockers: [OTHER_WINDOW],
  });
});
