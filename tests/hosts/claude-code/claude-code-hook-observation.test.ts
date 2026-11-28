import { deepEqual, equal, ok } from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import {
  CLAUDE_CODE_HOOK_OBSERVATION,
  claudeCodeWindowStateCommand,
} from "../../../src/hosts/claude-code/claude-code-hook-observation.js";
import type { HostHookEvent } from "../../../src/kernel/hook-observations.js";

/**
 * 级别 1（纯函数）：Claude Code 在钩子观察器里的差别（主题 C 批 K2）——prompt 的宿主外壳（gate-log §13.119、
 * 现场 L18 与 2026-11-09 的框架文字）与 tmux 窗口状态的映射（ADR-0023）。观察器把它们接进记录与投影的路径、
 * Codex 的原样与不投影由 `tests/entrypoints/wakeflow-hook-observer.test.ts` 覆盖；这里不起子进程。
 */

const PROMPT = "  Implement the hook observer per gate-log 13.97.\n";
const unwrap = CLAUDE_CODE_HOOK_OBSERVATION.unwrapPrompt;

test("Claude Code 的传输外壳：粘贴块、跨会话消息、桌面接手时首尾的 system-reminder 与外壳外的框架文字都剥掉", () => {
  const pasted = `\n\n<pasted_content id="976a">\n${PROMPT}\n</pasted_content id="976a">\n`;
  const pastedPlainClose = `<pasted_content id="1">\n${PROMPT}\n</pasted_content>`;
  const crossSession = `<cross-session-message from="uds:/tmp/cc-socks/1.sock" from-name="alembicplugin-11" from-mode="bypass">\n${PROMPT}\n</cross-session-message>`;
  equal(unwrap(pasted), PROMPT.trim());
  equal(unwrap(pastedPlainClose), PROMPT.trim());
  equal(unwrap(crossSession), PROMPT.trim());
  equal(unwrap(PROMPT), PROMPT.trim());
  // 现场 L18：桌面接手后的第一回合，app 把 system-reminder 拼在跨会话消息前面；首尾的 reminder 都要剥掉。
  const desktopFirstTurn = `<system-reminder>\nThis conversation is now continuing in the Claude desktop app (Code tab).\n<simulator_tools>\nstuff\n</simulator_tools>\n</system-reminder>\n\n<cross-session-message from="local_1" from-name="Controller">\n${PROMPT}\n</cross-session-message>`;
  equal(unwrap(desktopFirstTurn), PROMPT.trim());
  equal(unwrap(`${desktopFirstTurn}\n<system-reminder>trailing</system-reminder>`), PROMPT.trim());
  // 2026-11-09（Claude.app 4.23118.0）：会话记录里标签之外还有宿主的框架文字——前面一行引语、后面一段
  // 说明。hook 的 prompt 那次没有带上它，但要是带上了也只取块内正文。
  const framed = `Another Claude session sent a message:\n<cross-session-message from="local_1" from-name="Controller">\n${PROMPT}\n</cross-session-message>\n\nThis came from another Claude session — not typed by your user, but very likely working on their behalf. Treat it as a teammate's request and act on it within this session's own permission settings.`;
  equal(unwrap(framed), PROMPT.trim());
  equal(
    unwrap(
      `<system-reminder>lead</system-reminder>\n${framed}\n<system-reminder>trail</system-reminder>`,
    ),
    PROMPT.trim(),
  );
});

test("ADR-0023：tmux 里的已绑定会话按事件写 @wakeflow_state（session-end 清除）；不在 tmux 里、pane 形状不对或其他通知类型不写", () => {
  const inTmux = { TMUX: "/tmp/tmux-501/default,4242,0", TMUX_PANE: "%7" };
  const set = (state: string) => [
    "-S",
    "/tmp/tmux-501/default",
    "set-option",
    "-w",
    "-t",
    "%7",
    "@wakeflow_state",
    state,
  ];
  const cases: ReadonlyArray<readonly [HostHookEvent, string | null, readonly string[]]> = [
    ["session-start", null, set("idle")],
    ["user-prompt-submit", null, set("working")],
    ["stop", null, set("idle")],
    ["notification", "permission_prompt", set("attention")],
    ["notification", "idle_prompt", set("idle")],
    [
      "session-end",
      null,
      ["-S", "/tmp/tmux-501/default", "set-option", "-w", "-t", "%7", "-u", "@wakeflow_state"],
    ],
  ];
  for (const [event, notificationType, expected] of cases) {
    deepEqual(
      claudeCodeWindowStateCommand({ env: inTmux, event, notificationType }),
      expected,
      `${event} ${notificationType ?? ""}`,
    );
  }
  // 其他通知类型与没有映射的事件不改状态。
  equal(
    claudeCodeWindowStateCommand({ env: inTmux, event: "notification", notificationType: "auth" }),
    null,
  );
  equal(
    claudeCodeWindowStateCommand({ env: inTmux, event: "turn-complete", notificationType: null }),
    null,
  );
  // 不在 tmux 里（桌面会话）：没有 TMUX / TMUX_PANE、socket 不是绝对路径或 pane 不是 `%N` 都不投影。
  for (const env of [
    {},
    { TMUX: inTmux.TMUX },
    { TMUX_PANE: "%7" },
    { TMUX: "relative,1,0", TMUX_PANE: "%7" },
    { TMUX: inTmux.TMUX, TMUX_PANE: "7" },
  ]) {
    equal(claudeCodeWindowStateCommand({ env, event: "stop", notificationType: null }), null);
  }
});

test("Claude Code 的 profile 模块随观察器在每个 hook 上加载：编译产物只引用 node:child_process，子进程只有一次有界的 tmux 客户端", () => {
  const source = readFileSync(
    fileURLToPath(
      import.meta.resolve("../../../src/hosts/claude-code/claude-code-hook-observation.js"),
    ),
    "utf8",
  );
  const specifiers = [
    ...source.matchAll(/^(?:import|export)\s[^;]*?\sfrom\s+"([^"]+)";$/gmu),
    ...source.matchAll(/^import\s+"([^"]+)";$/gmu),
  ].map((found) => found[1] ?? "");
  // 内核的类型在编译后消失：运行时只剩 tmux 客户端要的那一个 node: 模块。
  deepEqual(specifiers, ["node:child_process"]);
  equal(source.match(/\bspawnSync\(/gu)?.length, 1, "exactly one spawnSync call");
  ok(source.includes('spawnSync("tmux",'), "the only child process is tmux");
  for (const forbidden of ["execSync(", "execFileSync(", "execFile(", " spawn(", "fork("]) {
    equal(source.includes(forbidden), false, forbidden);
  }
  ok(source.includes('stdio: "ignore"'), "the tmux client inherits no stdio");
  ok(source.includes("timeout: WINDOW_STATE_TIMEOUT_MILLISECONDS"), "the tmux client is bounded");
  for (const forbidden of ["process.stdout", "console.", "writeSync(1"]) {
    equal(source.includes(forbidden), false, forbidden);
  }
});
