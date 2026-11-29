import { equal, rejects } from "node:assert/strict";
import { test } from "node:test";

import { CANCEL_DEMAND_TOOL } from "../../../src/capabilities/demand/tool.js";
import { STATUS_TOOL } from "../../../src/capabilities/observation/tool.js";
import { WakeflowError } from "../../../src/kernel/error.js";
import { useDisposableDurability } from "../../support/disposable-durability.js";
import { CODEX_TEST_HOST_RUNTIME } from "../../support/host-runtimes.js";
import { lifecycleOrderCase } from "./lifecycle-order.fixture.js";

useDisposableDurability();

/**
 * 2 级（能力）：取消原因不是规范文本时的公共回答（open-items L27）。
 *
 * 请求的 Schema 只管长度与两端空白，说不出 NFC 与控制字符；这两条是取消命令自己的规则。命令处理程序以前在
 * 解析命令时查它，现在命令是带类型的值、不再解析，同一条规则由命令的关系检查在读流之前查。公共回答不变：
 * `precondition-failed` / `command`，位置 `$demandRoot`，`causeReason` 是 `input`；Demand 仍然活动。
 */

test("取消原因通过请求 Schema 但不是规范文本：apply 以 precondition-failed/command 拒绝，Demand 不动", {
  timeout: 60_000,
}, async (t) => {
  const scenario = await lifecycleOrderCase(t);
  for (const reason of ["The cafe\u0301 is closed.", "Bell\u0007 inside the reason."]) {
    const request = { root: scenario.root, demandId: scenario.demandId, reason };
    const preview = await CANCEL_DEMAND_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
      ...request,
      mode: "preview",
    });
    if (preview.kind !== "WakeflowDemandCancellationPreview")
      throw new Error("Expected a preview.");
    if (preview.planDigest === null) throw new Error(preview.blockers.join(","));
    await rejects(
      CANCEL_DEMAND_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
        ...request,
        mode: "apply",
        planDigest: preview.planDigest,
      }),
      (error: unknown) => {
        if (!(error instanceof WakeflowError)) return false;
        const details = error.toPublicDetails();
        equal(details.code, "precondition-failed");
        equal(details.reason, "command");
        equal(details.path, "$demandRoot");
        equal(details.causeReason, "input");
        return true;
      },
    );
  }
  const status = await STATUS_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
    root: scenario.root,
    demandId: scenario.demandId,
  });
  equal(JSON.stringify(status).includes('"cancelled"'), false);
});
