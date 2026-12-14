import { equal, ok } from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";

import { WINDOW_CONDITIONS } from "../../src/application/observation/window-judgment.js";
import {
  WINDOW_SESSION_CLEARED,
  WINDOW_SESSION_SWITCHED,
} from "../../src/capabilities/observation/decide.js";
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
const TARGET = "skills/wakeflow-target/SKILL.md";
const DELIVERY = "skills/wakeflow-controller/references/planning-and-delivery.md";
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
      "the helper's printed observation (`helper-output`) or the liveness you gave this inspect (`inspect-liveness`, as `evidence.liveness`)",
      "`ask-user`: nothing to run - tell the user which window and the `reason`",
      // 被清空：没有活认下接替的会话；有活回到原来的对话（宿主做不到时请使用者）；Controller 自己的窗口；之后仍判过期。
      // 1.4.12 E3b：继续的那一句只给已落地而结果没导入的投递，屏幕等着使用者时先请使用者。
      "`adopt-session`; holding work, where the host can go back to the bound conversation, `return-to-session` (with the continue phrase) for a landed delivery whose result is not in, `return-to-session-quietly` otherwise, `wait-for-turn` while it works, `ask-user` for a dialog, menu or typed input; `ask-user` where it cannot go back",
      "Going back to a bound conversation undoes the user's `/clear` in that window - tell them",
      "It may be this window: a fresh session here after a clear meets its own window as `cleared` first",
      "After an adoption a window whose process started under an older plugin still reads `stale`.",
      // tmux 现场一轮（1.4.10）：认下之后从未对话过的窗口在插件更新时被重开，使用者设的手动权限模式回到了配置的
      // 取值（open-items L36）。1.4.11 起重开在配置的限度内保留会话的权限模式与推理强度（inspect 的 `launchValues`）；
      // 来源不是 configured 的每一项、与仍不保留的手设模型，都在投递之前说出来（挑错 B3；评审 M1：按来源说，不按
      // `used` 与 `configured` 是否不同——收紧与不带用的都是配置的取值；1.4.13 起桌面开窗的步骤带解析出的模式与强度），
      // 两个宿主都读得通。
      // 1.4.13 第 S 批（H19）：重开传的是配置的模型，不是"用"。
      "starts a fresh session and passes the configured model, so a model the user set there by hand is not kept",
      // 1.4.12 E3b：要说的取值由登记与换绑的结果带出来（只在重开时），不只写在参考里。
      "After a relaunch the `register` or `replace` result lists in `launchValuesNotConfigured` every value whose `source` is not `configured`",
      "`tightened` or `not-kept` (the session's value is not kept; the configured one is used)",
      // 1.4.13 第 S 批修正轮（复审 1）：`session` 不只是更紧的模式，也可以是宿主支持的强度。
      "`session` (the session's value is kept: a tighter permission mode, or an effort the host supports)",
      // 1.4.11 tmux 一轮（批 B8）：回去的办法对说出的每一项都给，不只是模型。恢复不应用这些取值：tmux 上恢复与原地重启
      // 不带模型与权限模式，桌面上恢复（发一条消息或 unarchive）三项都不带；所以只在重开之后说出（B8 评审 M1、S1）。
      // 复审 1：回去的办法是改了之后做完一轮；第一条报告没有可比的那几种段里，强度要在第一轮做完之后改。
      "Before anything is delivered to that window, name it, each of them and that a hand-set model is not kept, in one sentence; for each, the way back: change it in that window and finish a turn there; a model is selected again there.",
      "A relaunch applies them. A resume does not: on Claude Code under tmux a resume or an in-place restart passes neither model nor permission mode, so the session keeps its own and only the effort applies; under desktop sessions a resume passes none of the three.",
      // 1.4.11 desktop 一轮（批 B9）：桌面上重开带的推理强度活不过 app 的接管——接管的会话按 app 自己的强度跑（启动时
      // 要的是 high，投递那一回合的停止记录是 medium；登记簿 X40），Controller 却照配置对使用者说"强度是 high"。
      // 1.4.13 第 S 批（X40）：步骤在模式之后、标题之前设一次；在用的强度只照 `get_session` 说。
      "Under desktop sessions the app drops the launch's effort when it takes the session over, so you set it once after the permission mode and before the title (`references/desktop-flow.md`); say the effort a session runs at only from what `get_session` returns.",
      // 1.4.13 第 S 批（H22、H20 ③）：第一轮之前改的强度认得出的情形与认不出的情形，按传输与段的来源说。
      "a change made after its last turn or in a cleared session before it was adopted is not seen.",
      "An effort changed before a session's first finished turn is seen only on Claude Code under tmux after a launch or a relaunch; after a resume, an in-place restart or a desktop takeover it is seen once two turns there report different levels, so there the way back for an effort is to change it after a first finished turn.",
      "Where `launchValues` is null, the fresh session starts at the configured values",
      // 同一轮：只凭 status 两次对使用者说"8 个窗口全部正常"，其中一个换了对话、一个的服务已断开。
      "It reads records, not screens",
      "Say that status names no other window, never that the others are fine.",
      // 同一轮：换了对话的窗口在 status 里是 Controller 的过期路线，只有使用者解得开（open-items L37，1.4.11）。现在
      // status 给它归使用者的路线：文字说不往它送、不重启它（版本旧了也不；1.4.12 批 E2a 起 verify 也不算它过期），说是
      // 哪个窗口、在跑另一段对话、选择归使用者，不替使用者换回去；它不挡别的事。记录认不出的与服务断开的窗口仍说成没看过。
      `\`${WINDOW_SESSION_SWITCHED}\``,
      "Deliver nothing to it and do not restart, resume or relaunch it - not even when it also reads `stale`, and verify does not count it in `windows-stale:<n>` - until the user has answered",
      "Tell the user which window it is, that it is running another conversation, and that the choice is theirs; do not switch it back on your own",
      "It holds up nothing else: go on with what you own.",
      // 准备投递与重新武装照同一条记录拒绝（评审 1.4.11 B3 第 2 条）；使用者回答之后各有哪条路，按代码里真有的写。
      "`wakeflow_prepare_delivery` and a re-arm for that window are then refused with the same reason",
      // 评审 2：自己的窗口用不了助手的原地重启；关掉之后按不在场的窗口处理；那段对话结束或窗口关了时带观察查看。
      "not for your own window, where only the user can `/resume`",
      "it is then judged gone like any closed window - brought back on its bound conversation when that conversation has had a turn, launched afresh otherwise",
      // 整版评审 M1：观察器为没有绑定的会话也写结束，退出那段对话之后 status 就不再点名；记录没写到结束时仍有带观察的出路。
      "The other conversation is over, or the window was closed: once the host records that conversation's end, status stops naming the window as switched.",
      "The records may still say switched when no end was recorded (a pane killed outright) or a new process took over the old process id.",
      "Either way, inspect that window with a fresh observation and follow the judgment - a window that is gone is judged absent, and its steps bring it back, after which status no longer names it.",
      "Back to the bound conversation: they `/resume` it in that window, or, on Claude Code under tmux and when they ask you to, you pipe that window's inspect result into the helper's `resume --window <windowId> --in-place` once it is idle",
      "under tmux your own Controller window can bind it - the helper's `self` (your own inspect result piped in) prints its observation and `replace` registers it",
      "No other window can bind it, and under desktop sessions not even yours: such a window takes no deliveries until it is registered again",
      // 记录认不出的换对话只有带观察的 inspect 看得见；服务断开的窗口连 inspect 也看不见（评审第 5 条）。
      "a session started under a much older plugin cannot, and then only an inspect with an observation shows it",
      "A window whose Wakeflow server is disconnected leaves no record of that, and inspect does not see it either",
      "A stale window that runs another conversation is routed `window-session-switched` instead",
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
    // 那一句是工作区语言的、说明是 Controller 发的（open-items L38，1.4.11）：`--text` 只是换掉它；没落地的投递
    // 不带那一句回去（1.4.12 E3b）。
    "(in the workspace's language, saying it comes from you and is not the user's; `--text <phrase>` replaces it, `--no-continue` leaves it out for a delivery that has not landed)",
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
  ok(CLAUDE_CODE_TMUX_ASSET_CONTENT.includes('argument === "--no-continue"'));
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

test("目标技能说清 Controller 推的续行那一句不是使用者的指示（open-items L38，1.4.11）：两个宿主渲染出同一句", () => {
  // 1.4.10 的 tmux 一轮：一个目标把 Controller 推的 "Continue." 写进了报告的"任务包之外收到的指示"。那一句现在
  // 说明是 Wakeflow 的 Controller 发的；目标技能说它不改任务、不进那张清单——只认只求继续的那一句，别的仍是指示。
  const sentence =
    "A line that only asks you to continue and says it comes from the Wakeflow Controller is not the user's instruction and changes nothing about the task: carry on, and leave it out of that list.";
  ok(flat(renderClaudeCodeAgentText(source(TARGET), "en")).includes(sentence));
  ok(flat(renderCodexAgentText(source(TARGET), "en")).includes(sentence));
});

test("投递参考说清换了对话的窗口由准备投递按记录拒绝，Controller 仍不先去看窗口（评审 1.4.11 B3 第 2 条）：两个宿主渲染出同一句", () => {
  const sentence =
    "Do not probe windows before preparing: a session that is gone refuses the send, nothing was sent, and you restore the window then; a window whose hook records show it running another conversation is refused by prepare itself (`window-session-switched`, the user's to resolve - `references/windows-and-pods.md`), since Wakeflow reads the records for you";
  ok(flat(renderClaudeCodeAgentText(source(DELIVERY), "en")).includes(sentence));
  ok(flat(renderCodexAgentText(source(DELIVERY), "en")).includes(sentence));
});

test("next 命令在调用被拒、下一步归别人时停下（评审 1.4.11 B3 第二次第 3 条）：换了对话的窗口问使用者，不重试", () => {
  const rendered = flat(renderClaudeCodeAgentText(source("commands/next.md"), "en"));
  ok(
    rendered.includes(
      "a call is refused with a `details.nextOwner` other than you (`window-session-switched`: ask the user about that window, do not retry the call)",
    ),
  );
});
