import { deepEqual } from "node:assert/strict";
import { mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { type TestContext, test } from "node:test";
import { pathToFileURL } from "node:url";

import { STATUS_TOOL, VERIFY_TOOL } from "../../../src/capabilities/observation/tool.js";
import { wakeflowHostRuntimeAt } from "../../../src/entrypoints/wakeflow-artifact-identity.js";
import { WAKEFLOW_ARTIFACT_MANIFEST_FILE_NAME } from "../../../src/kernel/wakeflow-artifact-identity.js";
import { useDisposableDurability } from "../../support/disposable-durability.js";
import { CLAUDE_CODE_TEST_HOST_RUNTIME } from "../../support/host-runtimes.js";
import { createJudgmentWorkspace, JUDGMENT_CLOCK } from "./window-judgment-workspace.fixture.js";

useDisposableDurability();

/**
 * 级别 2（能力）：制品在运行中的服务脚下没了，status 与 verify 说的 `runtime-artifact-unavailable` 归谁（1.4.12 批 E3d，
 * L02 G1）。与 `runtime-artifact-outdated` 同一个责任方，取自宿主画像的 `surfaces.runtimeRefresh`：Claude Code 的 tmux
 * 传输是 Controller 就地重启，桌面会话是使用者。服务从一份带 manifest 的制品根启动（经组合根读制品身份的同一个函数），
 * manifest 随后被删掉；放回去之后这一步不再出现。没有窗口记录。
 */

const CLAUDE = CLAUDE_CODE_TEST_HOST_RUNTIME;

/** 一个从临时制品根启动的服务：根下有 manifest，入口在 `lib/entrypoints/` 下。返回运行时与 manifest 的路径。 */
function servingRuntime(t: TestContext) {
  const root = realpathSync(mkdtempSync(path.join(os.tmpdir(), "wakeflow-artifact-root-")));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const manifest = path.join(root, WAKEFLOW_ARTIFACT_MANIFEST_FILE_NAME);
  writeFileSync(manifest, '{"version":"1.4.12"}\n');
  const runtime = wakeflowHostRuntimeAt(
    pathToFileURL(path.join(root, "lib", "entrypoints", "claude-code-wakeflow-mcp.js")).href,
    CLAUDE.current,
    CLAUDE.peers,
  );
  return { runtime, manifest };
}

for (const [transport, hosts, owner] of [
  ["tmux", undefined, "controller"],
  ["desktop", { "claude-code": { windowTransport: "desktop" } }, "user"],
] as const) {
  test(`${transport} 传输：制品 manifest 没了时 status 与 verify 的 runtime-artifact-unavailable 归 ${owner}，放回去之后不再出现`, {
    timeout: 60_000,
  }, async (t) => {
    const workspace = await createJudgmentWorkspace(t, CLAUDE, hosts, { pod: false });
    const { runtime, manifest } = servingRuntime(t);
    const unavailable = async () => {
      const status = await STATUS_TOOL.run(runtime, { root: workspace.root }, JUDGMENT_CLOCK);
      const verify = await VERIFY_TOOL.run(runtime, { root: workspace.root }, JUDGMENT_CLOCK);
      return {
        status: status.nextActions
          .filter((action) => action.reason === "runtime-artifact-unavailable")
          .map((action) => [action.owner, action.tool]),
        verify:
          verify.next.frontier === "runtime-artifact-unavailable"
            ? [verify.next.owner, verify.next.suggestedTool]
            : null,
      };
    };
    deepEqual(await unavailable(), { status: [], verify: null });
    rmSync(manifest);
    deepEqual(await unavailable(), { status: [[owner, null]], verify: [owner, null] });
    writeFileSync(manifest, '{"version":"1.4.12"}\n');
    deepEqual(await unavailable(), { status: [], verify: null });
  });
}
