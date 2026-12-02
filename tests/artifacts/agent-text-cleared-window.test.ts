import { equal, ok } from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";

import { WINDOW_SESSION_CLEARED } from "../../src/capabilities/observation/decide.js";
import {
  CLAUDE_CODE_AGENT_TEXT_PLACEHOLDERS,
  renderClaudeCodeAgentText,
} from "../../src/hosts/claude-code/claude-code-agent-text-profile.js";
import { CLAUDE_CODE_DESKTOP_ASSET_CONTENT } from "../../src/hosts/claude-code/claude-code-desktop-asset.js";
import { CLAUDE_CODE_TMUX_ASSET_CONTENT } from "../../src/hosts/claude-code/claude-code-tmux-asset.js";
import {
  CODEX_AGENT_TEXT_PLACEHOLDERS,
  renderCodexAgentText,
} from "../../src/hosts/codex/codex-agent-text-profile.js";

/**
 * 级别 5（制品与发布）：被清空的窗口重新接上的文字（open-items Y22）。status 的路线码、tmux 助手的子命令与拒绝码、
 * Controller 参考里的三步与它自己的窗口、桌面的缺口，各在出厂文本里说一次，并且与代码同一个词：路线码从观察切片的
 * 常量取，拒绝码要在助手的字节里真有。纯文件读取加渲染，不跑构建。
 */

const AGENT_TEXT_ROOT = path.join(process.cwd(), "assets", "agent-text");
const WINDOWS = "skills/wakeflow-controller/references/windows-and-pods.md";
const DESKTOP_FLOW = "skills/wakeflow-controller/references/desktop-flow.md";
const DESKTOP_TRANSPORT = "skills/wakeflow-controller/references/desktop-transport.md";

function flat(text: string): string {
  return text.replace(/\s+/gu, " ");
}

function source(relative: string): string {
  return readFileSync(path.join(AGENT_TEXT_ROOT, relative), "utf8");
}

test("共享的窗口参考按两个宿主说同一件事：路线码、它替代的过期条目、三步、Controller 自己的窗口、认领下不带工具、换绑之后仍判过期", () => {
  for (const rendered of [
    flat(renderClaudeCodeAgentText(source(WINDOWS), "en")),
    flat(renderCodexAgentText(source(WINDOWS), "en")),
  ]) {
    for (const phrase of [
      `\`wakeflow_status\` names \`${WINDOW_SESSION_CLEARED}\` for the window in \`nextActions\``,
      "in place of that window's own stale-window entry",
      "Bind it again in three calls",
      "It may be this window: a fresh session here after a clear meets its own window under that route first",
      "the route carries no tool, because `replace` refuses `claim-held`",
      // 认领之下 Controller 自己把被清空留下的会话换回来，不把使用者支去手动恢复（1.4.7 的 tmux 现场一轮）。
      "Bring that session back in the same window yourself (the launch step names how; it also sets the work going again)",
      "Do not send the user to resume it by hand.",
      "still reads `stale`, and its stale-window route returns",
      "Use replace only when the session itself is gone, or was cleared in place (below).",
    ]) {
      ok(rendered.includes(phrase), `windows reference lacks: ${phrase}`);
    }
  }
});

test("Claude 的启动取值教 rebind 与它的拒绝码，助手里真有这些拒绝；Codex 的取值不提它", () => {
  const launch = flat(CLAUDE_CODE_AGENT_TEXT_PLACEHOLDERS.windowLaunch.en);
  ok(launch.includes("pipe that window's inspect result into `rebind --window <windowId>`"));
  ok(launch.includes('register it with `operation: "replace"`'));
  ok(launch.includes("for your own window too, from this pane; nothing restarts"));
  // 持有认领的被清空窗口：启动取值给出换回旧会话的那条命令，助手真的认这个开关。
  ok(launch.includes("`resume --window <windowId> --in-place --undo-clear`"));
  // 续行的那一句随重启一起给：nudge 只管停在 API 报错上的窗口（现场两次 not-needed）。
  ok(launch.includes("with the continue phrase as its next prompt"));
  ok(launch.includes("no `nudge`, which only acts on a window stopped at an API error"));
  ok(CLAUDE_CODE_TMUX_ASSET_CONTENT.includes('argument === "--undo-clear"'));
  const resume = flat(CLAUDE_CODE_AGENT_TEXT_PLACEHOLDERS.windowResume.en);
  ok(resume.includes("`session-cleared` means that window's conversation was cleared"));
  for (const code of [
    "session-not-cleared",
    "clear-process-mismatch",
    "session-cleared",
    "adopt-session-cleared",
  ]) {
    ok(launch.includes(`\`${code}\``), `the launch value must name ${code}`);
    ok(
      CLAUDE_CODE_TMUX_ASSET_CONTENT.includes(`refuse("${code}"`),
      `tmux.mjs must refuse with ${code}`,
    );
  }
  ok(CLAUDE_CODE_TMUX_ASSET_CONTENT.includes('case "rebind":'));
  // 1.4.10 批 4：桌面助手也有 rebind（X37，清空之后的同一条规则）；教它的文本是批 5 的事。
  ok(CLAUDE_CODE_DESKTOP_ASSET_CONTENT.includes('case "rebind":'));
  for (const value of Object.values(CODEX_AGENT_TEXT_PLACEHOLDERS)) {
    equal(value.en.includes("`rebind"), false, "a Codex value must not teach the tmux helper");
  }
});

// 1.4.10 批 4 之后这里钉的是旧话：桌面助手已有 rebind、status 也给 window-session-cleared。文本由批 5 改写，那时
// 这条测试一并换成新的说法。
test("桌面参考把清空登记为还没观察过的缺口：status 不给路线、助手没有 rebind，用户说清空过的窗口按缺席的会话替换", () => {
  const flow = flat(renderClaudeCodeAgentText(source(DESKTOP_FLOW), "en"));
  ok(flow.includes("status names no `window-session-cleared` here and the helper has no `rebind`"));
  ok(flow.includes("replace it as an absent session with their authorization"));
  const transport = flat(source(DESKTOP_TRANSPORT));
  ok(transport.includes("One is a gap still open: no `rebind`"));
});
