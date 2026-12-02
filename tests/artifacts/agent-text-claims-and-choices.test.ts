import { ok } from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";

import { WORK_CLAIM_RECOVERY } from "../../src/capabilities/observation/decide.js";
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
      // 完成会跑同一批门：不再让 Controller 在完成之前先跑一次 verify。
      "A completion runs the same gates itself.",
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
        "A window's model, permission mode or other launch value differing from the configured one (`launchIntent` `drifted`) is the user's choice in that session: do not report it unless they ask.",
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
        "A window status does not name was not looked at: say that no other window is named, not that the others are fine.",
      ),
    );
  }
  // 状态命令之外的流程也读得到：这一句在 Controller 技能的正文里（1.4.9 的 tmux 现场一轮：走 quick 流程的 Controller
  // 没有读状态命令，主动提了一句某个窗口的权限模式与配置不同）。
  for (const rendered of bothHosts(CONTROLLER_SKILL)) {
    ok(
      rendered.includes(
        // 1.4.10 的 tmux 现场一轮：一个会话在 `/wakeflow:next` 的汇报里主动提了两个窗口的启动取值漂移，这里一并说上。
        "A window's model, permission mode or `launchIntent` drift is the user's choice in that session: never set it back, and do not mention it unless they ask.",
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
