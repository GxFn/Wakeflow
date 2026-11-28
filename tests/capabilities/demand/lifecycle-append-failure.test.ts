import { equal, rejects } from "node:assert/strict";
import { test } from "node:test";

import { CANCEL_DEMAND_TOOL } from "../../../src/capabilities/demand/tool.js";
import { filesystemMutation } from "../../../src/foundation/filesystem/filesystem-mutation.js";
import { isWakeflowError } from "../../../src/kernel/error.js";
import {
  cleanupAcceptedDemandCompletionWorkspaceFixture,
  createAcceptedDemandCompletionWorkspaceFixture,
} from "../../governance/lifecycle/demand-completion-service.fixture.js";
import { useDisposableDurability } from "../../support/disposable-durability.js";
import { CODEX_TEST_HOST_RUNTIME } from "../../support/host-runtimes.js";

useDisposableDurability();

/**
 * 2 级（能力）：生命周期命令追加终态事件时事件流写不进去，公开回答与别的切片相同：
 * `io-failure/event-stream` 于 `$demandRoot`（层次计划 §10.6，RC6b），命令处理的原因是 `causeReason`。
 * 写失败经文件系统变更的测试缝注入（`filesystemMutation.link`，提交文件的链接一步）。
 */

test("取消的终态事件写不进事件流：io-failure/event-stream 于 $demandRoot，causeReason 是命令处理的 stream", async (t) => {
  const fixture = await createAcceptedDemandCompletionWorkspaceFixture();
  try {
    const request = {
      root: fixture.workspacePath,
      demandId: fixture.demandId,
      reason: "Append failure.",
    };
    const preview = await CANCEL_DEMAND_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
      ...request,
      mode: "preview",
    });
    if (!("planDigest" in preview) || preview.planDigest === null) {
      throw new Error("Expected a cancellation plan.");
    }
    const original = filesystemMutation.link;
    t.mock.method(filesystemMutation, "link", async (existing: string, target: string) => {
      if (target.includes("/event-sourcing/commits/")) {
        throw Object.assign(new Error("injected commit link failure"), { code: "EIO" });
      }
      return original.call(filesystemMutation, existing, target);
    });
    await rejects(
      CANCEL_DEMAND_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
        ...request,
        mode: "apply",
        planDigest: preview.planDigest,
      }),
      (error: unknown) => {
        if (!isWakeflowError(error)) return false;
        equal(
          `${error.code}/${error.reason}/${error.path}/${error.toPublicDetails().causeReason}`,
          "io-failure/event-stream/$demandRoot/stream",
        );
        return true;
      },
    );
  } finally {
    await cleanupAcceptedDemandCompletionWorkspaceFixture(fixture);
  }
});
