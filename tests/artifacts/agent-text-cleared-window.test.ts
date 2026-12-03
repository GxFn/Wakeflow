import { equal, ok } from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";

import { WINDOW_CONDITIONS } from "../../src/application/observation/window-judgment.js";
import { WINDOW_SESSION_CLEARED } from "../../src/capabilities/observation/decide.js";
import { WAKEFLOW_WINDOW_HOST_BINDING_REGISTRATION_RESULT_SCHEMA } from "../../src/contracts/generated/entrypoints/wakeflow-window-host-binding-registration-result.generated.js";
import {
  WAKEFLOW_WINDOW_ACTIONS,
  WAKEFLOW_WINDOW_ASK_REASONS,
} from "../../src/contracts/vocabulary/wakeflow-window-judgment.js";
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
 * 级别 5（制品与发布）：窗口判断与被清空的窗口重新接上的文字（open-items Y22、X37；1.4.10 批 5）。inspect 的判断
 * 给出状况、唯一的动作与步骤，文字不再逐种情形教哪个子命令：状况与动作的闭合集、status 的路线码、助手的子命令与
 * 拒绝码，各在出厂文本里说一次，并且与代码同一个词——从词汇与观察切片的常量取，拒绝码要在助手的字节里真有。
 * 纯文件读取加渲染，不跑构建。
 */

const AGENT_TEXT_ROOT = path.join(process.cwd(), "assets", "agent-text");

/** inspect 结果里 `launchValues` 每一项的来源词汇（结果 Schema 的 `resolvedLaunchValue.source`）。 */
const LAUNCH_VALUE_SOURCES: readonly string[] = (() => {
  const schema = WAKEFLOW_WINDOW_HOST_BINDING_REGISTRATION_RESULT_SCHEMA as unknown as {
    readonly $defs: {
      readonly resolvedLaunchValue: {
        readonly properties: { readonly source: { readonly enum: readonly string[] } };
      };
    };
  };
  return schema.$defs.resolvedLaunchValue.properties.source.enum;
})();
const WINDOWS = "skills/wakeflow-controller/references/windows-and-pods.md";
const DESKTOP_FLOW = "skills/wakeflow-controller/references/desktop-flow.md";
const DESKTOP_TRANSPORT = "skills/wakeflow-controller/references/desktop-transport.md";

function flat(text: string): string {
  return text.replace(/\s+/gu, " ");
}

function source(relative: string): string {
  return readFileSync(path.join(AGENT_TEXT_ROOT, relative), "utf8");
}

test("共享的窗口参考按两个宿主说同一件事：inspect 的判断给出状况、唯一的动作与步骤；闭合的状况与动作逐个点名，与代码同一份词汇", () => {
  for (const rendered of [
    flat(renderClaudeCodeAgentText(source(WINDOWS), "en")),
    flat(renderCodexAgentText(source(WINDOWS), "en")),
  ]) {
    for (const condition of WINDOW_CONDITIONS) {
      ok(rendered.includes(`\`${condition}\``), `windows reference lacks condition ${condition}`);
    }
    for (const action of WAKEFLOW_WINDOW_ACTIONS) {
      ok(rendered.includes(`\`${action}\``), `windows reference lacks action ${action}`);
    }
    for (const phrase of [
      "Do not work out from memory which helper command fits a window's state.",
      // tmux 现场一轮（1.4.10）：Controller 接到只动一个仓库的小需求，先把五个不在场的窗口逐个带了回来。
      "A window route says what is open, not what is due.",
      "the user may have closed the others on purpose, so leave them and name them in your report",
      "`judgment.action` is the one thing to do, and `judgment.steps` are the calls that do it on this host, in order",
      // status 点名的路线码与观察切片同一个常量。
      `\`${WINDOW_SESSION_CLEARED}\``,
      "Give inspect a fresh observation of that window as `liveness`",
      "is judged `unobservable`, never guessed around",
      // 步骤的五种，各说怎么做。
      "pipe this inspect result into it when `input` is `inspect-result`",
      "the helper's printed observation (`helper-output`) or the liveness you gave this inspect (`inspect-liveness`)",
      "`ask-user`: nothing to run - tell the user which window and the `reason`",
      // 被清空：没有活认下接替的会话；有活回到原来的对话（宿主做不到时请使用者）；Controller 自己的窗口；之后仍判过期。
      "`adopt-session`; holding work, `return-to-session` where the host can go back to the bound conversation, `ask-user` where it cannot",
      "Going back to a bound conversation undoes the user's `/clear` in that window - tell them",
      "It may be this window: a fresh session here after a clear meets its own window as `cleared` first",
      "After an adoption a window whose process started under an older plugin still reads `stale`.",
      // tmux 现场一轮（1.4.10）：认下之后从未对话过的窗口在插件更新时被重开，使用者设的手动权限模式回到了配置的
      // 取值（open-items L36）。1.4.11 起重开在配置的限度内保留会话的权限模式与推理强度（inspect 的 `launchValues`）；
      // 来源不是 configured 的每一项、与仍不保留的手设模型，都在投递之前说出来（挑错 B3；评审 M1：按来源说，不按
      // `used` 与 `configured` 是否不同——收紧、不带与桌面上的强度用的都是配置的取值），两个宿主都读得通。
      "starts a fresh session, and a model the user set there by hand is not kept",
      "name it and, in one sentence, every value whose `source` is not `configured`",
      "`tightened` or `not-kept` (the session's value is not kept; the configured one is used)",
      "and that a hand-set model is not kept, with the way back: change it in that window, and one turn there makes it count",
      "a change made after its last turn, in a cleared session before it was adopted, or to the effort before the first turn after a restart is not seen",
      "Where `launchValues` is null, the fresh session starts at the configured values",
      // 同一轮：只凭 status 两次对使用者说"8 个窗口全部正常"，其中一个换了对话、一个的服务已断开。
      "It reads records, not screens",
      "Say that status names no other window, never that the others are fine.",
      // 保留对话的动作归 Controller，不问；只有 ask-user 问使用者（协同调研的停止线）。
      "What keeps a conversation is yours to do without asking; say in one sentence what you did.",
      "The user is asked only where the action is `ask-user`.",
      // 释放认领的观察要覆盖这个窗口（1.4.10 批 3、4：被截过的清单、为别的窗口取的清单证明不了）。
      "one cut short, or taken for another window, proves nothing (`presence: unknown`)",
    ]) {
      ok(rendered.includes(phrase), `windows reference lacks: ${phrase}`);
    }
    // 重开时点名的规则按 `launchValues` 的来源词汇钉：结果 Schema 里 configured 之外的每一种来源都写在那一句里，
    // 加一种来源而文字没跟上即失败；按 `used` 与 `configured` 比较的旧说法不得回来。
    for (const source of LAUNCH_VALUE_SOURCES.filter((entry) => entry !== "configured")) {
      ok(
        rendered.includes(`\`${source}\``),
        `windows reference does not name the source ${source}`,
      );
    }
    equal(rendered.includes("whose `used` differs from its `configured`"), false);
  }
});

test("Claude 的启动取值教为一个窗口取观察、rebind 与它的拒绝码、换回被清空会话与让它继续，助手里真有这些；Codex 的取值不提它", () => {
  const launch = flat(CLAUDE_CODE_AGENT_TEXT_PLACEHOLDERS.windowLaunch.en);
  for (const phrase of [
    "`panes --window <windowId>` prints the observation of that one window for inspect's `liveness`",
    "such a list proves nothing about a window it does not show",
    "it passes neither model nor permission mode, the host keeps what the session had",
    "prints its creation observation for `replace`; nothing restarts, and it works for your own window from this pane",
    // 持有认领的被清空窗口：换回旧会话的那条命令，助手真的认这个开关；续行的那一句随重启一起给。
    "`resume --window <windowId> --in-place --undo-clear`",
    "with the continue phrase as its next prompt",
    // 让它继续：该不该推由 inspect 判断，助手只守屏幕（设计 4.3；此前只认 API 报错）。
    "`nudge --window <windowId>` sends the continue phrase into an idle, empty input box (`nudged`)",
    "inspect decides when a window is to continue, the helper only guards the screen",
    // 桌面：一个窗口的观察按会话标识查，不按标题；两种清单只说明在场。
    "comes from the desktop `get_session` tool, called with the desktop id in that window's inspect `locator.sessionId`",
    "show that a session is present, never that it is gone",
  ]) {
    ok(launch.includes(phrase), `windowLaunch lacks: ${phrase}`);
  }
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
  for (const verb of ["rebind", "nudge"]) {
    ok(CLAUDE_CODE_TMUX_ASSET_CONTENT.includes(`case "${verb}":`));
    ok(CLAUDE_CODE_DESKTOP_ASSET_CONTENT.includes(`case "${verb}":`));
  }
  for (const value of Object.values(CODEX_AGENT_TEXT_PLACEHOLDERS)) {
    equal(value.en.includes("`rebind"), false, "a Codex value must not teach the tmux helper");
  }
});

test("桌面参考（X37，1.4.10）：一个窗口的观察按会话标识查并写明来源与窗口；清空认得出，没活认下接替的会话，有活请使用者并登记为缺口；rebind 与 nudge 各有一节", () => {
  const flow = flat(renderClaudeCodeAgentText(source(DESKTOP_FLOW), "en"));
  for (const phrase of [
    "Call the desktop `get_session` tool with the window's desktop id (its inspect `locator.sessionId`)",
    'source: "session-list"',
    "neither proves anything but presence",
    `\`wakeflow_status\` names \`${WINDOW_SESSION_CLEARED}\` for it`,
    "without work, `rebind` and `replace` adopt the new session",
    "(`cleared-holding-work`): no way back to the bound conversation is known on this transport",
    "do not adopt the new session, release the claim or send the delivery again on your own",
    // 让它继续：助手不发，只留记录并给出要发的那一句；没有记录它会被算成别人插的话。
    "`nudge --window <windowId>`, then `send_message`: the helper sends nothing",
    "Never look a session up by its title.",
  ]) {
    ok(flow.includes(phrase), `desktop flow lacks: ${phrase}`);
  }
  ok(WAKEFLOW_WINDOW_ASK_REASONS.some((reason) => reason === "cleared-holding-work"));
  const transport = flat(source(DESKTOP_TRANSPORT));
  for (const phrase of [
    "### `rebind --window <windowId>`",
    "### `nudge --window <windowId> [--text <phrase>]`",
    "only that says a session is gone",
    "One is a gap still open: a cleared session that holds work has no known way back",
  ]) {
    ok(transport.includes(phrase), `desktop transport lacks: ${phrase}`);
  }
  for (const reason of ["binding-missing", "locator-missing", "session-not-cleared"]) {
    ok(transport.includes(`\`${reason}\``), `desktop transport must name ${reason}`);
    ok(
      CLAUDE_CODE_DESKTOP_ASSET_CONTENT.includes(`"${reason}"`),
      `desktop.mjs must refuse with ${reason}`,
    );
  }
});
