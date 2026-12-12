import { ok } from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";

import { WORK_CLAIM_RECOVERY } from "../../src/capabilities/observation/decide.js";
import {
  WAKEFLOW_WINDOW_ACTIONS,
  WAKEFLOW_WINDOW_ASK_REASONS,
  type WakeflowWindowAction,
  type WakeflowWindowAskReason,
} from "../../src/contracts/vocabulary/wakeflow-window-judgment.js";
import {
  CLAUDE_CODE_AGENT_TEXT_PLACEHOLDERS,
  renderClaudeCodeAgentText,
} from "../../src/hosts/claude-code/claude-code-agent-text-profile.js";
import { renderCodexAgentText } from "../../src/hosts/codex/codex-agent-text-profile.js";

/**
 * 级别 5（制品与发布）：1.4.9 改对的几处指路在出厂文本里各说一次，并且与代码同一个词——强制释放认领的四种情形与
 * status 给孤儿认领的那条路（路线码从观察切片的常量取）、关闭 pod 时"仍然列着"是什么意思、谁的核验算数、搁置的
 * 需求包怎样汇报，以及使用者在窗口里主动改的东西（模型、权限模式）不汇报、不改回去（使用者 2026-12-01）。
 * 纯文件读取加渲染，不跑构建。
 */

const AGENT_TEXT_ROOT = path.join(process.cwd(), "assets", "agent-text");
const WINDOWS = "skills/wakeflow-controller/references/windows-and-pods.md";
const REVIEW = "skills/wakeflow-controller/references/review-and-completion.md";
const REFUSALS = "skills/wakeflow-controller/references/refusals.md";
const STATUS_COMMAND = "commands/status.md";
const CONTROLLER_SKILL = "skills/wakeflow-controller/SKILL.md";

function flat(text: string): string {
  return text.replace(/\s+/gu, " ");
}

function source(relative: string): string {
  return readFileSync(path.join(AGENT_TEXT_ROOT, relative), "utf8");
}

function bothHosts(relative: string): readonly string[] {
  return [
    flat(renderClaudeCodeAgentText(source(relative), "en")),
    flat(renderCodexAgentText(source(relative), "en")),
  ];
}

test("强制释放认领：四种放行的情形、孤儿认领的路线码与拒绝时的说明，两个宿主说同一件事", () => {
  for (const rendered of bothHosts(WINDOWS)) {
    for (const phrase of [
      "**release-claim** force-releases a work claim that no longer protects anything",
      "the claim is orphaned (its Demand is no longer active, or the window was bound again since - also on a live window",
      `\`wakeflow_status\` names \`${WORK_CLAIM_RECOVERY}\` for that window`,
      "the holding session ended other than by a `/clear`",
      "older than two hours and the window is not observed alive",
      "refused `claim-active`, its `details` saying what was seen",
    ]) {
      ok(rendered.includes(phrase), `windows reference lacks: ${phrase}`);
    }
  }
  const refusals = flat(source(REFUSALS));
  ok(refusals.includes("`claim-active` - the claim still protects work"));
  ok(refusals.includes("`orphan`, `expired`, `sessionEnded`, `endedByClear`, and `presence`"));
});

test("关闭 pod：status 仍然列着的分支证明不了什么，只认快进与删除，其余自己核对祖先关系", () => {
  for (const rendered of bothHosts(WINDOWS)) {
    for (const phrase of [
      "A branch status still lists as unmerged proves nothing either way",
      "it recognises only a fast-forward or a deleted branch",
      "`git merge-base --is-ancestor <commit> <branch>`",
      "a squash leaves no ancestor to find, so ask the user",
      // 完成自己跑 Demand 的门：不再让 Controller 在完成之前先跑一次 verify（1.4.11 B7b：跑的只是 Demand 的门，
      // 不是工作区的门）。
      "A completion runs only the Demand's own gates - verify's `demand` section, given a Demand id.",
    ]) {
      ok(rendered.includes(phrase), `windows reference lacks: ${phrase}`);
    }
    ok(!rendered.includes("Run it before completing a Demand"));
  }
});

test("谁的核验算数：三种 Demand 各一行，写在评审参考里一处", () => {
  for (const rendered of bothHosts(REVIEW)) {
    for (const phrase of [
      "## Whose check counts",
      "accept does not read it, and the closing report shows where you went against it",
      "a passing step cannot be sent back and a failing one cannot be accepted - disagree with `escalate`",
      "nobody else checks that the document answers the question",
    ]) {
      ok(rendered.includes(phrase), `review reference lacks: ${phrase}`);
    }
  }
});

test("汇报状态：搁置的需求包带触发条件点名；窗口的模型与权限模式与配置不同是使用者的选择，不汇报", () => {
  for (const rendered of bothHosts(STATUS_COMMAND)) {
    ok(
      rendered.includes(
        "when `board.counts.parked` is not zero, read `wakeflow_inspect_board` and name each parked package with its trigger",
      ),
    );
    ok(
      rendered.includes(
        "A window's `launchIntent` `drifted` (its registered launch values differ from the configuration now) and the model or permission mode its `session` shows are information, not faults: do not report them unless they ask.",
      ),
    );
    ok(!rendered.includes("`session.permissionMode.status` is `mismatch`"));
    // 1.4.10 的 tmux 现场一轮：服务过期时 Controller 先在旧服务上把八个窗口逐个看了一遍（约四分钟），重启后又看
    // 一遍；并且只凭 status 说其余窗口都正常。
    ok(
      rendered.includes(
        "When `runtime-artifact-outdated` is yours, do that first: what an outdated server judged about a window is taken again after the restart.",
      ),
    );
    ok(
      rendered.includes(
        "A window status does not name was judged from its records only, not inspected: say that no other window is named, not that the others are fine.",
      ),
    );
  }
  // 状态命令之外的流程也读得到：这一句在 Controller 技能的正文里（1.4.9 的 tmux 现场一轮：走 quick 流程的 Controller
  // 没有读状态命令，主动提了一句某个窗口的权限模式与配置不同）。
  for (const rendered of bothHosts(CONTROLLER_SKILL)) {
    ok(
      rendered.includes(
        // 1.4.10 的 tmux 现场一轮：一个会话在 `/wakeflow:next` 的汇报里主动提了两个窗口的启动取值漂移，这里一并说上。
        "A window's `launchIntent` drift (registered values differ from config) and `session` model or permission mode are information, not faults: never set them back, and mention them only when the user asks.",
      ),
    );
  }
});

test("tmux 的重启取值：同伴窗口的服务断开时由 Controller 原地重启，不让使用者去重连", () => {
  const resume = flat(CLAUDE_CODE_AGENT_TEXT_PLACEHOLDERS.windowResume.en);
  ok(resume.includes("A peer window whose Wakeflow server is disconnected"));
  ok(resume.includes("the restart starts a fresh server, so nobody runs `/mcp` there"));
  ok(
    resume.includes(
      "which restarts the bound session with a continue phrase whether or not it was cleared",
    ),
  );
});

const DESKTOP_FLOW = "skills/wakeflow-controller/references/desktop-flow.md";
const NEXT_COMMAND = "commands/next.md";
const ROLE_SKILLS = [
  "skills/wakeflow-target/SKILL.md",
  "skills/wakeflow-test/SKILL.md",
  "skills/wakeflow-design/SKILL.md",
];

/**
 * 句子里点名的代码值从代码的闭合集里取（B7a 评审 N5）：动作、请使用者的原因改了名字，类型检查就在这里断，不靠
 * 子串碰巧还在。返回带反引号的写法，与出厂文本一致。
 */
function named<Value extends string>(values: readonly Value[], value: Value): string {
  ok(values.includes(value), value);
  return `\`${value}\``;
}

test("1.4.11 批 B7a：过期而持有已落地投递的窗口、强制释放与会话结束、投递前查过期、保留另一段对话之后 mark、pod 自己的 Demand、桌面的模式步骤与 unconfirmed，各说一次且与代码一致", () => {
  const action = (value: WakeflowWindowAction) => named(WAKEFLOW_WINDOW_ACTIONS, value);
  const askReason = (value: WakeflowWindowAskReason) => named(WAKEFLOW_WINDOW_ASK_REASONS, value);
  const staleHoldingWork = `${action("ask-user")} (${askReason("stale-holding-work")})`;
  for (const rendered of bothHosts(WINDOWS)) {
    for (const phrase of [
      // 会话结束只在关掉窗口的传输上说明窗口没了（endpoint 判定读传输的 sessionEndMeansGone）。
      "where a session end closes the window (tmux; under desktop sessions and Codex a session end alone never counts)",
      // 判断表的 stale 一行（window-judgment.ts 的 restartByHelper 与 staleAction）。
      `${action("return-to-session")} when it holds a landed delivery whose result is not in (its outdated server refuses that import, so the continue phrase goes with the restart), ${action("wait-for-turn")} while it works`,
      `${action("launch-and-bind")} when it never held a conversation (${action("wait-for-turn")} while it holds a claim)`,
      `${action("ask-user")} for a dialog, menu or typed input`,
      // 1.4.12 E3b：宿主自己换代的传输上，只有持有这样的投递时这一行才成立；否则与不过期的窗口一样判断。
      `only while it holds such a delivery: ${action("wait-for-turn")} while it works, ${action("ask-user")} for a dialog, menu or typed input, otherwise ${staleHoldingWork}; without one it is judged as if it were current`,
      // 1.4.12 E3b：检出没了而持有认领，先看投递；没记下发送才撤回，发出去了、落地了或读不出请使用者，说明出路。
      `${action("withdraw-delivery-and-launch")} when no send of its delivery is recorded - record the attempt as it went (\`failed-before-send\` comes back \`rejected-before-send\`; \`sent\` comes back \`indeterminate\` and keeps the claim)`,
      `${action("ask-user")} (${askReason("checkout-missing-holding-work")}) when it was sent, landed or cannot be read - the work may live in that session, so the user cancels the Demand or lets you close the window; then inspect it with a fresh observation, and it is judged gone`,
      // 1.4.12 E3c（决定 4）：只有使用者同意才关得掉还在的窗口的传输上，重开与撤回换成请使用者；复审 N11：知道
      // prompt 没发出去时先记下发送前被拒（桌面撤回那一遍的路）。
      `Where only the user can agree to close a window that is still open, its relaunch or withdrawal is ${action("ask-user")} (${askReason("checkout-missing-window-open")}) instead: when you know its prompt was never sent, record \`failed-before-send\` first; close it once they agree, then inspect it with a fresh observation`,
      "a recorded outcome that keeps the claim ends the steps there: inspect the window again",
      // 1.4.12 E3c（H40）：步骤停在换绑之后、重新准备之前，判断给重新准备；没有认领时目标由 inspect 的 next 点名。
      `${action("none")}; ${action("prepare-delivery")} when it holds no claim and its target still waits on a delivery issued to the window's earlier binding - steps that stopped after the window was replaced`,
      // 复审 N7：与 `binding-changed` 的指引一致——不是照判断的步骤换绑、而投递落地了或说不定时，先问使用者。
      "when it was replaced other than by the steps an inspection gave and that delivery landed or stayed indeterminate, ask the user first whether the earlier conversation is gone",
      "or for the target inspect's `next.subject` names when there is no claim",
      // 准备投递只拒绝换了对话的窗口，不看过期（V7 L12 G1）。
      "`wakeflow_prepare_delivery` does not check this: look for the target's `windowId` among the stale windows of the status you read for that step",
      // self 与 replace 之后的定位器还是旧标识（V2 L03 C2）。
      "then `mark --window <yours>`, as callbacks into your window are refused until the new binding's marks are written",
      // 认领的预览不说 pod 就是主 pod，显式的 `podId` 选别的 pod——两个宿主上都对（Codex 认不出调用者）；status 带
      // 自己的 `demandId`（V7 L12 E2，V4 L06 G1，V1 L11 G2；1.4.12 批 E3a）。
      "claims its own package from the shared board and passes its own `demandId` to status. A claim whose preview names no pod opens in the primary pod; passing the pod's `podId` chooses another",
    ]) {
      ok(rendered.includes(phrase), `windows reference lacks: ${phrase}`);
    }
  }
  const resume = flat(CLAUDE_CODE_AGENT_TEXT_PLACEHOLDERS.windowResume.en);
  ok(
    resume.includes(
      "with `--undo-clear` when it holds a landed delivery whose result is not in, which its outdated server refuses to import",
    ),
  );
  ok(resume.includes("before a delivery to one, and for one holding a landed delivery"));
  const desktop = flat(source(DESKTOP_FLOW));
  for (const phrase of [
    "When the tool refuses or the user declines the card, do not retry: name the window and the mode it should have",
    "`unconfirmed` means the session has not started on it yet but still may",
    "so record it as sent, run `landing` with `--wait-landing`, and never send it again for that",
    // status 为这种窗口读投递事实并给出路线（1.4.12 批 E3d，H48；`status-stale-delivery-route.test.ts`）。
    "When the judgment is `stale`, status names it `stale-window-resume` for the user, and its outdated server refuses that import",
    `so the inspect you run when its delivery stays silent judges it ${staleHoldingWork} unless it is working`,
    "it gets the installed plugin once its session is archived and restored - by the user in the sidebar, or archived by you on their word and inspected again - and an archived window holding work is restored with its continue phrase",
    "and one whose outdated server refuses a write reports that and stops",
    "While the user keeps talking to it instead, each message reaches the old process",
  ]) {
    ok(desktop.includes(phrase), `desktop flow lacks: ${phrase}`);
  }
  ok(
    flat(source(NEXT_COMMAND)).includes(
      "in a worktree pod's Controller, that pod's own Demand unless they named another",
    ),
  );
  // 故障之后 verify 的 local-layout 门点名对账步骤时去对账，按预览的 next 应用：短名单之外的步骤由使用者确认
  // （N7：1.4.10 的分离留下的登记文件让每次登记读取都失败；B7a 第二轮 R1）。
  for (const rendered of bothHosts(CONTROLLER_SKILL)) {
    ok(
      flat(rendered).includes(
        "When its `local-layout` gate names a `step:`, preview `reconcile` and apply it as its `next` says (the user confirms a plan with a step outside the short list in `references/workspace-maintenance.md`), then call again; otherwise stop",
      ),
    );
  }
  // Design 不许诺这种传输做不到的重启（S3）；产品窗口导入的拒绝里这一条例外（N2）。
  ok(
    flat(source("skills/wakeflow-design/SKILL.md")).includes(
      "tell the user in one sentence that this window is running an outdated plugin, then stop",
    ),
  );
  ok(
    flat(source("skills/wakeflow-target/SKILL.md")).includes(
      "it is not a reason to stop working (except `runtime-artifact-outdated`, above: that one ends your turn)",
    ),
  );
  // Test 技能里拒绝原因不加反引号：它反引号里的词都要是报告 Schema 的枚举（公共工具描述的测试）。
  for (const skill of ROLE_SKILLS) {
    const text = flat(source(skill)).replaceAll("`", "");
    ok(
      text.includes(
        "A refusal whose reason is runtime-artifact-outdated means this window's Wakeflow server predates the installed plugin.",
      ),
      `${skill} lacks the outdated-server refusal`,
    );
  }
  ok(
    flat(source(REFUSALS)).includes(
      "Under desktop sessions and Codex a session end alone never releases the claim, because it does not close the window; a window observed absent does, and so does a claim older than two hours whose window is not observed alive. An orphan claim is released on every transport.",
    ),
  );
});
