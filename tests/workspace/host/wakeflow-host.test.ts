import { deepEqual, equal, throws } from "node:assert/strict";
import { test } from "node:test";

import { CLAUDE_CODE_HOST } from "../../../src/hosts/claude-code/claude-code-host.js";
import { CLAUDE_CODE_HOST_DATA } from "../../../src/hosts/claude-code/claude-code-host-data.js";
import {
  claudeCodeDesktopWorkspaceHostResourceProfile,
  claudeCodeWorkspaceHostResourceProfile,
} from "../../../src/hosts/claude-code/wakeflow-workspace-host-resource-profile.js";
import { CODEX_HOST } from "../../../src/hosts/codex/codex-host.js";
import { CODEX_HOST_DATA } from "../../../src/hosts/codex/codex-host-data.js";
import { codexWorkspaceHostResourceProfile } from "../../../src/hosts/codex/wakeflow-workspace-host-resource-profile.js";
import { WakeflowError } from "../../../src/kernel/error.js";
import {
  byHostIdOrder,
  resolveWakeflowHostView,
  resolveWakeflowHostViews,
} from "../../../src/workspace/host/wakeflow-host.js";

/**
 * 0 级（纯逻辑）：一个工作区对一个宿主的看法（ADR-0013 决定 C；ADR-0025 D1）。配置 `hosts.<host>.windowTransport`
 * 选传输键，未声明时取宿主的缺省键；别的宿主的键与不是对象或字符串的值都视为未声明；键不在宿主的传输表里是
 * 合同违背。运行时的看法本宿主在首位，维护按 `WAKEFLOW_HOST_IDS` 的固定次序排宿主。
 */

const DESKTOP = { hosts: { "claude-code": { windowTransport: "desktop" } } } as const;

test("配置未声明 windowTransport 时取宿主的缺省传输；声明了就按键取，视图带着那种传输的 profile", () => {
  for (const model of [{}, { hosts: {} }, { hosts: { "claude-code": {} } }]) {
    const view = resolveWakeflowHostView(CLAUDE_CODE_HOST_DATA, model);
    equal(view.transportKey, "tmux");
    equal(view.resourceProfile, claudeCodeWorkspaceHostResourceProfile);
    equal(view.transport, CLAUDE_CODE_HOST_DATA.transports.tmux);
  }
  const desktop = resolveWakeflowHostView(CLAUDE_CODE_HOST, DESKTOP);
  equal(desktop.transportKey, "desktop");
  equal(desktop.resourceProfile, claudeCodeDesktopWorkspaceHostResourceProfile);
  equal(desktop.transport, CLAUDE_CODE_HOST.transports.desktop);
  equal(desktop.transport.port.provider, "desktop");
  equal(desktop.identityProfile, CLAUDE_CODE_HOST.identityProfile);
  equal(desktop.hostId, "claude-code");
});

test("别的宿主的 windowTransport 不影响本宿主；配置里不是对象或不是字符串的值视为未声明；Codex 总是它唯一的键", () => {
  equal(
    resolveWakeflowHostView(CLAUDE_CODE_HOST_DATA, { hosts: { codex: { windowTransport: "x" } } })
      .transportKey,
    "tmux",
  );
  equal(resolveWakeflowHostView(CLAUDE_CODE_HOST_DATA, { hosts: "nope" }).transportKey, "tmux");
  equal(
    resolveWakeflowHostView(CLAUDE_CODE_HOST_DATA, {
      hosts: { "claude-code": { windowTransport: 7 } },
    }).transportKey,
    "tmux",
  );
  const codex = resolveWakeflowHostView(CODEX_HOST, DESKTOP);
  equal(codex.transportKey, "project-thread");
  equal(codex.resourceProfile, codexWorkspaceHostResourceProfile);
  equal(codex.transport.port.hasLocator, false);
});

test("传输表里没有的键是合同违背：unexpected/host-transport 指向该宿主的配置键", () => {
  throws(
    () =>
      resolveWakeflowHostView(CLAUDE_CODE_HOST_DATA, {
        hosts: { "claude-code": { windowTransport: "screen" } },
      }),
    (error: unknown) =>
      error instanceof WakeflowError &&
      error.code === "unexpected" &&
      error.reason === "host-transport" &&
      error.path === "$config.hosts.claude-code.windowTransport",
  );
});

test("运行时的看法：本宿主在首位，其后是对端宿主按组合根给出的次序，都按同一份配置解析；维护按宿主标识的固定次序排", () => {
  const claudeRuntime = { current: CLAUDE_CODE_HOST, peers: [CODEX_HOST_DATA] };
  const claude = resolveWakeflowHostViews(claudeRuntime, DESKTOP);
  equal(claude.current.transport, CLAUDE_CODE_HOST.transports.desktop);
  deepEqual(
    claude.all.map((view) => view.hostId),
    ["claude-code", "codex"],
  );
  equal(claude.all[0], claude.current);
  const codex = resolveWakeflowHostViews(
    { current: CODEX_HOST, peers: [CLAUDE_CODE_HOST_DATA] },
    DESKTOP,
  );
  deepEqual(
    codex.all.map((view) => [view.hostId, view.transportKey]),
    [
      ["codex", "project-thread"],
      ["claude-code", "desktop"],
    ],
  );
  deepEqual(
    byHostIdOrder(claude.all).map((view) => view.hostId),
    ["codex", "claude-code"],
  );
  deepEqual(
    byHostIdOrder(codex.all).map((view) => view.hostId),
    ["codex", "claude-code"],
  );
});
