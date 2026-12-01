import { deepEqual } from "node:assert/strict";
import { test } from "node:test";

import {
  deriveEndpointNext,
  type EndpointNextInput,
} from "../../../src/capabilities/endpoint/projection.js";

/**
 * 端点的 `next`（第 0 级，纯逻辑；研究 6.1 第 3 条，使用者裁决 2026-12-01 第 4 条）：先登记本窗口，再恢复工作认领，
 * 最后登记 pod 内其余窗口。认领恢复只在 release-claim 可能放行时指出——认领是孤儿、已过期，或持有会话以清空以外的
 * 方式结束；过期的那一种要在释放时没有观察到窗口活着，存活由释放请求带来，这里不知道。
 */

const OTHER_WINDOW = "window_66666666-6666-4666-8666-666666666666";

function input(overrides: Partial<EndpointNextInput> = {}): EndpointNextInput {
  return {
    registered: true,
    claimHeld: false,
    claimExpired: false,
    claimOrphan: false,
    claimHolderEnded: false,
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

test("deriveEndpointNext：认领是孤儿、已过期或持有会话以清空以外的方式结束时指向认领恢复；年轻、不是孤儿、持有会话没结束（含被清空）的认领不指", () => {
  deepEqual(deriveEndpointNext(input({ claimHeld: true, claimOrphan: true })), RECOVERY);
  deepEqual(deriveEndpointNext(input({ claimHeld: true, claimExpired: true })), RECOVERY);
  deepEqual(deriveEndpointNext(input({ claimHeld: true, claimHolderEnded: true })), RECOVERY);
  deepEqual(deriveEndpointNext(input({ claimHeld: true })), {
    frontier: null,
    owner: "none",
    suggestedTool: null,
    blockers: [],
  });
  // 没有认领时三项事实不起作用（释放之后的结果就是这样传的）。
  deepEqual(
    deriveEndpointNext(input({ claimOrphan: true, claimExpired: true, claimHolderEnded: true })),
    { frontier: null, owner: "none", suggestedTool: null, blockers: [] },
  );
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
