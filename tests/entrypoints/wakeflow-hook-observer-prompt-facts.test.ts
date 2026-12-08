import { deepEqual, equal } from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";

import { parseWakeflowConfig } from "../../src/configuration/wakeflow-config.js";
import { renderWakeflowConfig } from "../../src/configuration/wakeflow-config-document.js";
import { RootedDirectory } from "../../src/foundation/filesystem/rooted-directory.js";
import { claudeCodeWorkspaceHostResourceProfile } from "../../src/hosts/claude-code/wakeflow-workspace-host-resource-profile.js";
import { readHostHookObservations } from "../../src/kernel/hook-observations.js";
import { DELIVERY_PROMPT_MAXIMUM_CHARACTERS } from "../../src/kernel/prompt-digest.js";
import { wakeflowWindowHostBindingRootRef } from "../../src/workspace/wakeflow-window-runtime-paths.js";
import { createMinimalWakeflowConfig } from "../configuration/wakeflow-config.fixture.js";
import { observeClaudeHook } from "../support/claude-hook-observer.js";
import { useDisposableDurability } from "../support/disposable-durability.js";
import { disposableRoot } from "../support/temp-root.js";

useDisposableDurability();

/**
 * 级别 1（组件；`tests/entrypoints` 的缺省是 3 级）：进程内经真实的观察器写一条提示记录，不起子进程（1.4.12 T0a，
 * 调研 s8 #3）。观察器的 `promptFacts` 写明身份与摘要各算各的：摘要算不出时许可标识照样记（ADR-0027 决定 2）。这里
 * 钉住写明的那一种——文本超过上限、摘要为 null 时标识仍在记录里。调研推断的另一种（文本里有孤立的代理项，编码
 * 失败）今天三件事实一起丢掉、标识读成 null，与写明的规则不符：那是一处缺陷，留给修它的批次，这里不钉。
 */

const SESSION = "c1a0de00-1111-4222-8333-444455556666";
const PERMIT_ID = "target-delivery_00000000-0000-4000-8000-0000000000d1";

test("摘要算不出（文本超过上限）时，观察器照样把许可标识记进提示记录", async (t) => {
  const workspace = disposableRoot(t, "wakeflow-prompt-facts-");
  mkdirSync(path.join(workspace, "Design"));
  mkdirSync(path.join(workspace, "Test"));
  writeFileSync(
    path.join(workspace, "wakeflow.config.json"),
    renderWakeflowConfig(parseWakeflowConfig(createMinimalWakeflowConfig())),
  );
  const bindings = path.join(
    workspace,
    ...wakeflowWindowHostBindingRootRef(claudeCodeWorkspaceHostResourceProfile).split("/"),
  );
  mkdirSync(bindings, { recursive: true, mode: 0o700 });
  // 观察器的绑定门只认句柄的会话（`sessionBoundWindowIds`）；其余成员照绑定存储的形状写。
  const windowId = "window_88888888-8888-4888-8888-888888888888";
  writeFileSync(
    path.join(bindings, `${windowId}.json`),
    JSON.stringify({
      kind: "WakeflowWindowHostBinding",
      schemaVersion: 1,
      programId: "program_11111111-1111-4111-8111-111111111111",
      hostId: "claude-code",
      windowId,
      bindingId: "window_binding_a1a1a1a1-a1a1-4a1a-8a1a-a1a1a1a1a1a1",
      handle: { kind: "claude-session", value: SESSION },
      source: {
        kind: "agent-host-create-result",
        launchIntentDigest: `sha256:${"1".repeat(64)}`,
        observedAt: "2026-12-07T07:59:00.000Z",
      },
      registeredAt: "2026-12-07T07:59:01.000Z",
    }),
    { mode: 0o600 },
  );
  const prompt = `${"a".repeat(DELIVERY_PROMPT_MAXIMUM_CHARACTERS)}\n- permitId: ${PERMIT_ID}`;
  const outcome = await observeClaudeHook({
    event: "UserPromptSubmit",
    sessionId: SESSION,
    cwd: workspace,
    at: "2026-12-07T08:00:00.000Z",
    hostProcessId: 4242,
    prompt,
  });
  deepEqual([outcome.code, outcome.written.length], [null, 1]);
  const root = await RootedDirectory.open(workspace);
  t.after(() => root.close());
  const [record] = (await readHostHookObservations(root, "claude-code")).records;
  equal(record?.event, "user-prompt-submit");
  deepEqual(
    [record?.promptDigest, record?.promptCharacters, record?.promptPermitIds],
    [null, null, [PERMIT_ID]],
  );
});
