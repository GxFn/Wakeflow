import { spawnSync } from "node:child_process";

import type {
  HostHookEvent,
  HostHookObservationProfile,
  HostHookWindowStateInput,
} from "../../kernel/hook-observations.js";

/**
 * Wakeflow Host / Claude Code：钩子观察器的 Claude Code 一份（主题 C 批 K2）——prompt 的宿主外壳与 tmux 窗口状态。
 *
 * 观察器两宿主共用（`src/entrypoints/wakeflow-hook-observer.ts`），制品的 launcher 把这一份交给它。本模块在每个
 * hook 上加载，只引 `node:` 模块与内核的类型（依赖规则 `host-hook-observation-stays-in-kernel`）：观察器的闭包
 * 只到 foundation、contracts 与 kernel，加上本宿主的这一个模块（gate-log §13.97 D1）。两种窗口传输用同一份：
 * tmux 窗口在 tmux 里，投影写窗口选项；桌面会话不在 tmux 里，投影什么也不做。
 */

/**
 * Claude Code 把粘贴进来的 prompt 包成 `<pasted_content id="…">…</pasted_content id="…">`（闭合标签
 * 重复属性）、把跨会话消息包成
 * `<cross-session-message …>…</cross-session-message>` 再交给 hook（2026-09-24 真实宿主实测，
 * gate-log §13.119）。落地判定比的是信封 prompt 的摘要，所以先剥掉宿主的传输外壳再算；外壳只是
 * 宿主怎么送进来的痕迹，不是用户或 Controller 写的字。
 *
 * 2026-11-09（Claude.app 4.23118.0 / Claude Code 2.1.303，正式工作区的第一个 Demand）：会话记录里跨会话
 * 外壳的标签之外还有宿主的框架文字——前面一行 "Another Claude session sent a message:"，后面一段
 * "这是同伴会话发来的、不代表用户授权"的说明；那一轮 hook 拿到的 prompt 没有带上它（不含 `@` 的投递
 * 摘要相符），但为防它哪天进入 hook 的 prompt，跨会话外壳不再锚定整条消息：取第一个
 * `<cross-session-message>` 块的内容，标签之外的宿主文字一律丢弃。粘贴块仍要求整条消息就是那个块。
 * 同一现场真正让摘要对不上的是宿主把 `@` 折成全角 `＠`（X27），由内核 `computePromptDigest` 折回。
 */
const PROMPT_WRAPPERS: readonly RegExp[] = [
  /^<pasted_content\b[^>\n]*>\n?([\s\S]*?)\n?<\/pasted_content\b[^>\n]*>$/u,
  /<cross-session-message\b[^>\n]*>\n?([\s\S]*?)\n?<\/cross-session-message\b[^>\n]*>/u,
];

/**
 * 桌面 app 在会话被它接手后的第一回合，把一段 `<system-reminder>…</system-reminder>` 拼在同一条用户消息
 * 的最前面（现场 L18：投递落在那一回合，hook 的 prompt 因此多了这段前缀，摘要对不上 permit）。它是宿主
 * 注入的引导文字，不是投递正文：先剥掉首尾的 reminder 块再剥传输外壳。
 */
const LEADING_SYSTEM_REMINDERS =
  /^(?:\s*<system-reminder\b[^>\n]*>[\s\S]*?<\/system-reminder\s*>\s*)+/u;
const TRAILING_SYSTEM_REMINDERS =
  /(?:\s*<system-reminder\b[^>\n]*>[\s\S]*?<\/system-reminder\s*>\s*)+$/u;

function unwrapPrompt(prompt: string): string {
  let text = prompt
    .replace(LEADING_SYSTEM_REMINDERS, "")
    .replace(TRAILING_SYSTEM_REMINDERS, "")
    .trim();
  for (let depth = 0; depth < 2; depth += 1) {
    const match = PROMPT_WRAPPERS.map((pattern) => pattern.exec(text)).find(
      (entry) => entry !== null,
    );
    if (match === undefined || match === null) break;
    text = (match[1] ?? "").trim();
  }
  return text;
}

// ---- tmux 窗口状态（ADR-0023） ----------------------------------------------------

/**
 * ADR-0023：记录之外唯一允许的宿主写效果——对已绑定会话按事件把 `@wakeflow_state` 写到 pane 所在的 tmux 窗口
 * 选项上。只是 UI 投影（状态行同类），不是状态权威，Wakeflow 从不读回；写失败静默，永不影响记录写入。
 */
type WindowState = "working" | "idle" | "attention";

const TMUX_PANE_ID_PATTERN = /^%\d{1,9}$/u;
const WINDOW_STATE_OPTION = "@wakeflow_state";
const WINDOW_STATE_TIMEOUT_MILLISECONDS = 1000;

/** 事件到状态的封闭映射；null 即清除（session-end），undefined 即不写（其他类型的 Notification）。 */
function windowStateFor(
  event: HostHookEvent,
  notificationType: string | null,
): WindowState | null | undefined {
  switch (event) {
    case "session-start":
      return "idle";
    case "user-prompt-submit":
      return "working";
    case "stop":
      return "idle";
    case "session-end":
      return null;
    case "notification":
      if (notificationType === "permission_prompt") return "attention";
      if (notificationType === "idle_prompt") return "idle";
      return undefined;
    default:
      return undefined;
  }
}

/**
 * 一次投影的 tmux 参数：hook 进程继承了 pane 里 claude 的环境，`TMUX`（第一段是服务器的 socket 路径）与
 * `TMUX_PANE`（`%N`，选项写在它所在的窗口上）同时在场才说明它在 tmux 里。不在 tmux 里、或这个事件不改状态时为
 * null。导出供回归测试核对映射。
 */
export function claudeCodeWindowStateCommand(
  input: Readonly<HostHookWindowStateInput>,
): readonly string[] | null {
  const state = windowStateFor(input.event, input.notificationType);
  if (state === undefined) return null;
  const socketPath = typeof input.env.TMUX === "string" ? (input.env.TMUX.split(",")[0] ?? "") : "";
  const paneId = input.env.TMUX_PANE;
  if (
    !socketPath.startsWith("/") ||
    typeof paneId !== "string" ||
    !TMUX_PANE_ID_PATTERN.test(paneId)
  ) {
    return null;
  }
  return Object.freeze([
    "-S",
    socketPath,
    "set-option",
    "-w",
    "-t",
    paneId,
    ...(state === null ? ["-u", WINDOW_STATE_OPTION] : [WINDOW_STATE_OPTION, state]),
  ]);
}

/** 一次有界的 tmux 客户端，不重试、不抛、不读回。 */
function projectWindowState(input: Readonly<HostHookWindowStateInput>): void {
  const command = claudeCodeWindowStateCommand(input);
  if (command === null) return;
  try {
    spawnSync("tmux", command, { stdio: "ignore", timeout: WINDOW_STATE_TIMEOUT_MILLISECONDS });
  } catch {
    // UI 投影失败静默：记录已经写下，落地与验收永不看这个选项。
  }
}

export const CLAUDE_CODE_HOOK_OBSERVATION: Readonly<HostHookObservationProfile> = Object.freeze({
  hostId: "claude-code",
  unwrapPrompt,
  projectWindowState,
});
