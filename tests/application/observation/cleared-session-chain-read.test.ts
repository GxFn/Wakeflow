import { deepEqual } from "node:assert/strict";
import { mkdirSync, readdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { type TestContext, test } from "node:test";

import { readClearedChainBack } from "../../../src/application/observation/cleared-session-chain-read.js";
import { parseWakeflowConfig } from "../../../src/configuration/wakeflow-config.js";
import { renderWakeflowConfig } from "../../../src/configuration/wakeflow-config-document.js";
import { RootedDirectory } from "../../../src/foundation/filesystem/rooted-directory.js";
import { hostHookObservationsRootRef } from "../../../src/kernel/layout.js";
import { createMinimalWakeflowConfig } from "../../configuration/wakeflow-config.fixture.js";
import { useDisposableDurability } from "../../support/disposable-durability.js";
import { writeObservedHookRecord } from "../../support/observed-hook-record.js";
import { DISPOSABLE_ROOT_OPTIONS } from "../../support/prepared-workspace.js";
import { disposableRoot } from "../../support/temp-root.js";

useDisposableDurability();

/**
 * 级别 1（组件）：完成证据沿清空链往回读到落地的会话（1.4.12 E1a，L08 DE1；改正轮，评审 B 的 S1）。一次性根上只有
 * 配置的工作区，Claude Code 的开始与结束记录经真实的观察器写下（未绑定的会话也写）：落地的会话 L 以 `clear` 结束、
 * 同一个宿主进程里接着由 `clear` 开始的会话 S——从 S 往回读到 L，读到的是 S 与 L；另一个进程里不经清空开始的
 * 会话 X 不在链上；记录的位置上多出一个读不了的条目时说不出（unknown），不当成不在链上。同一个进程里清空了九次，
 * 从最后一个会话往回读到 L，九次清空之前的 L 也在链上（改正轮第三步，评审 B 的 B2：走法不设步数上限）。
 */

const PROCESS = 4242;
const OTHER_PROCESS = 5151;
const LANDING = "aaaaaaaa-1111-4111-8111-111111111111";
const SUCCESSOR = "bbbbbbbb-2222-4222-8222-222222222222";
const UNRELATED = "cccccccc-3333-4333-8333-333333333333";

async function recordsWorkspace(t: TestContext) {
  const workspace = path.join(disposableRoot(t, "wakeflow-cleared-chain-"), "Wakeflow");
  for (const surface of ["Design", "Test"]) {
    mkdirSync(path.join(workspace, surface), { recursive: true });
  }
  writeFileSync(
    path.join(workspace, "wakeflow.config.json"),
    renderWakeflowConfig(parseWakeflowConfig(createMinimalWakeflowConfig())),
    { mode: 0o644 },
  );
  const root = await RootedDirectory.open(workspace, "$workspace", DISPOSABLE_ROOT_OPTIONS);
  t.after(() => root.close());
  const record = (
    sessionId: string,
    event: "session-start" | "session-end",
    second: number,
    hostProcessId: number,
    reason: Readonly<{ startSource?: string; endReason?: string }>,
  ) =>
    writeObservedHookRecord(root, {
      hostId: "claude-code",
      event,
      sessionId,
      cwd: workspace,
      at: new Date(Date.UTC(2026, 11, 7, 9, 0, second)).toISOString(),
      hostProcessId,
      ...reason,
    });
  return { workspace, root, record };
}

test("从清空接替的会话往回读到落地的会话：链上的会话读到、别的会话不在链上、读不全说不出", async (t) => {
  const { workspace, root, record } = await recordsWorkspace(t);
  await record(LANDING, "session-start", 0, PROCESS, { startSource: "startup" });
  await record(LANDING, "session-end", 20, PROCESS, { endReason: "clear" });
  await record(SUCCESSOR, "session-start", 21, PROCESS, { startSource: "clear" });
  await record(UNRELATED, "session-start", 30, OTHER_PROCESS, { startSource: "startup" });

  deepEqual(await readClearedChainBack(root, "claude-code", SUCCESSOR, LANDING, undefined), {
    kind: "chain",
    sessions: [SUCCESSOR, LANDING],
  });
  deepEqual(await readClearedChainBack(root, "claude-code", UNRELATED, LANDING, undefined), {
    kind: "off-chain",
  });

  // 记录的位置上是个目录：可能藏着记录，链说不出。
  const hooks = path.join(workspace, ...hostHookObservationsRootRef("claude-code").split("/"));
  const located = readdirSync(hooks, { recursive: true, encoding: "utf8" }).find((name) =>
    name.endsWith(".json"),
  );
  if (located === undefined) throw new Error("Expected a record file.");
  mkdirSync(path.join(hooks, path.dirname(located), "unreadable-entry"));
  deepEqual(await readClearedChainBack(root, "claude-code", UNRELATED, LANDING, undefined), {
    kind: "unknown",
  });
});

test("清空了九次：从最后一个会话往回读，九次之前落地的会话仍在链上", async (t) => {
  const { root, record } = await recordsWorkspace(t);
  const cleared = Array.from({ length: 9 }, (_, index) => {
    const digit = String(index + 1);
    return `d${digit}d${digit}d${digit}d${digit}-0000-4000-8000-00000000000${digit}`;
  });
  await record(LANDING, "session-start", 0, PROCESS, { startSource: "startup" });
  let previous = LANDING;
  for (const [index, session] of cleared.entries()) {
    await record(previous, "session-end", 10 * (index + 1), PROCESS, { endReason: "clear" });
    await record(session, "session-start", 10 * (index + 1) + 1, PROCESS, { startSource: "clear" });
    previous = session;
  }
  deepEqual(await readClearedChainBack(root, "claude-code", previous, LANDING, undefined), {
    kind: "chain",
    sessions: [...cleared].reverse().concat(LANDING),
  });
});
