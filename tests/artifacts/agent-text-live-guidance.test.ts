import { deepEqual, equal, ok } from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";

import {
  STALE_WINDOW_RELAUNCH,
  STALE_WINDOW_RESUME,
} from "../../src/capabilities/observation/decide.js";
import {
  analyzePackageDocuments,
  summaryWithDefaultsAndAssumptions,
} from "../../src/capabilities/requirement/decide.js";
import {
  deriveDelegatedItemBlockers,
  deriveImplementationDecisionBlockers,
  deriveResumptionBlockers,
  deriveTestDecisionBlockers,
  planEvidenceLocator,
} from "../../src/capabilities/result-review/decide.js";
import { WAKEFLOW_DEMAND_COMPLETION_RESULT_SCHEMA } from "../../src/contracts/generated/entrypoints/wakeflow-demand-completion-result.generated.js";
import { WAKEFLOW_IMPLEMENTATION_REVIEW_DECISION_REQUEST_SCHEMA } from "../../src/contracts/generated/entrypoints/wakeflow-implementation-review-decision-request.generated.js";
import { WAKEFLOW_IMPLEMENTATION_REVIEW_DECISION_RESULT_SCHEMA } from "../../src/contracts/generated/entrypoints/wakeflow-implementation-review-decision-result.generated.js";
import { WAKEFLOW_RECORD_EVIDENCE_RESULT_SCHEMA } from "../../src/contracts/generated/entrypoints/wakeflow-record-evidence-result.generated.js";
import { WAKEFLOW_TEST_REVIEW_DECISION_REQUEST_SCHEMA } from "../../src/contracts/generated/entrypoints/wakeflow-test-review-decision-request.generated.js";
import { resolveRequirementSectionAnchor } from "../../src/contracts/vocabulary/requirement-sections.js";
import {
  TEST_CONTRACT_KEEP_OPTION,
  TEST_CONTRACT_REPLACEMENT_OPTION,
} from "../../src/contracts/vocabulary/wakeflow-target-phases.js";
import { computeSha256Digest } from "../../src/foundation/crypto/sha256.js";
import { parsePortableResourcePath } from "../../src/foundation/filesystem/portable-resource-path.js";
import { encodeUtf8 } from "../../src/foundation/text/utf8.js";
import {
  CLAUDE_CODE_AGENT_TEXT_PLACEHOLDERS,
  renderClaudeCodeAgentText,
} from "../../src/hosts/claude-code/claude-code-agent-text-profile.js";
import {
  CLAUDE_CODE_DESKTOP_ASSET_COMMAND,
  CLAUDE_CODE_DESKTOP_ASSET_CONTENT,
} from "../../src/hosts/claude-code/claude-code-desktop-asset.js";
import {
  CLAUDE_CODE_TMUX_ASSET_COMMAND,
  CLAUDE_CODE_TMUX_ASSET_CONTENT,
} from "../../src/hosts/claude-code/claude-code-tmux-asset.js";
import {
  CODEX_AGENT_TEXT_PLACEHOLDERS,
  renderCodexAgentText,
} from "../../src/hosts/codex/codex-agent-text-profile.js";
import { deriveNextProjection } from "../../src/kernel/next-projection.js";

/**
 * 级别 5（制品与发布）：出厂文本的现场指引钉子。
 *
 * 默认安装现场（gate-log §13.133）暴露的出厂文本缺口的回归（§13.134）。
 *
 * 现场里被引导的 Agent 四次不得不去读插件实现或让用户动手：Controller 为 `server-outdated`
 * 翻插件目录、用带变量的 shell 循环批量调用助手（C16）；Controller 自己的窗口只能靠用户
 * `/mcp` 或手敲 tmux 换代（C8）；引导会话关早后 tmux 里的 Controller 接不回其他窗口（I6）；
 * Test 窗口不知道证据引用的形式、第一次导入被拒（I8）。另有两条说明：权限模式缺省 auto
 * （用户裁决 Q4），证据的 `recordedBy` 是登记权威而不是采集窗口（F10）。
 *
 * 换代顺序是 Controller 先、其他窗口后（主会话裁决）：过期服务 inspect 给出的启动意图来自旧代码，
 * 维护也不能从它跑，所以本窗口先就地重启、verify、必要时对账，才轮到其他窗口。
 *
 * 这里按两个宿主各渲染一遍源文本，断言那几句关键指令还在、顺序还对；证据引用的例子交给
 * 导入路径真正用的定位符解析器去解析，文字与代码一旦分叉就是红灯。纯文件读取加渲染，
 * 不跑构建。
 */

const AGENT_TEXT_ROOT = path.join(process.cwd(), "assets", "agent-text");

const CONTROLLER = "skills/wakeflow-controller/SKILL.md";
const MAINTENANCE = "skills/wakeflow-controller/references/workspace-maintenance.md";
const WINDOWS = "skills/wakeflow-controller/references/windows-and-pods.md";
const EVIDENCE = "skills/wakeflow-controller/references/evidence.md";
const FIRST_RUN = "skills/wakeflow-controller/references/first-run.md";
const DELIVERY = "skills/wakeflow-controller/references/planning-and-delivery.md";
const REVIEW = "skills/wakeflow-controller/references/review-and-completion.md";
const DESKTOP = "skills/wakeflow-controller/references/desktop-transport.md";
const DESKTOP_FLOW = "skills/wakeflow-controller/references/desktop-flow.md";
const TARGET = "skills/wakeflow-target/SKILL.md";
const TEST = "skills/wakeflow-test/SKILL.md";
const TEST_EXECUTION = "skills/wakeflow-test/references/test-execution.md";

const PLUGIN_UPDATE_HEADING = "## After a plugin update";
const CITATION_FORM = "artifacts/managed-evidence/<evidenceId>/payload/content";
const SAMPLE_EVIDENCE_ID = "evidence_00000000-0000-4000-8000-000000000000";

function source(relative: string): string {
  return readFileSync(path.join(AGENT_TEXT_ROOT, relative), "utf8");
}

/** 渲染后按空白归一：断言只看句子，不受换行落在哪里影响。 */
function flat(text: string): string {
  return text.replace(/\s+/gu, " ");
}

function claude(relative: string, language: "en" | "zh" = "en"): string {
  return flat(renderClaudeCodeAgentText(source(relative), language));
}

function codex(relative: string): string {
  return flat(renderCodexAgentText(source(relative), "en"));
}

/**
 * 1.4 把三份顶格的参考各拆成两份（gate-log §13.262）。原来对一整份参考下的断言，关心的是那句话还在
 * Controller 的这一组参考里，不是它落在哪一半：这类断言把两半合起来看。
 */
const WORKSPACE_REFERENCES = [MAINTENANCE, WINDOWS] as const;
const DELIVERY_REFERENCES = [DELIVERY, REVIEW] as const;
const DESKTOP_REFERENCES = [DESKTOP, DESKTOP_FLOW] as const;

function claudeAll(files: readonly string[]): string {
  return files.map((file) => claude(file)).join(" ");
}

function sourceAll(files: readonly string[]): string {
  return files.map(source).join("\n");
}

/** 源目录里的全部出厂文本（与构建器同一条规则：隐藏项不算），路径相对源根。 */
function shippedSources(directory = ""): readonly string[] {
  const found: string[] = [];
  for (const entry of readdirSync(path.join(AGENT_TEXT_ROOT, directory), { withFileTypes: true })) {
    if (entry.name.startsWith(".")) continue;
    const relative = directory === "" ? entry.name : `${directory}/${entry.name}`;
    if (entry.isDirectory()) found.push(...shippedSources(relative));
    else found.push(relative);
  }
  return found;
}

/** 一份源文本按两个宿主渲染；中文 README 按中文面渲染。 */
function renderedForBothHosts(relative: string): readonly string[] {
  const language = relative.endsWith(".zh-CN.md") ? "zh" : "en";
  return [
    flat(renderClaudeCodeAgentText(source(relative), language)),
    flat(renderCodexAgentText(source(relative), language)),
  ];
}

/** 从一个二级标题取到下一个二级标题之前的正文。 */
function section(text: string, heading: string): string {
  const start = text.indexOf(heading);
  ok(start >= 0, `missing section: ${heading}`);
  const end = text.indexOf(" ## ", start + heading.length);
  return end < 0 ? text.slice(start) : text.slice(start, end);
}

function includesAll(text: string, phrases: readonly string[], label: string): void {
  for (const phrase of phrases) ok(text.includes(phrase), `${label} lacks: ${phrase}`);
}

function indexOfRequired(text: string, phrase: string): number {
  const index = text.indexOf(phrase);
  ok(index >= 0, `missing: ${phrase}`);
  return index;
}

test("Codex 项目创建合同：一个外层项目、明确执行目录、项目回读与失败处理", () => {
  const windows = codex(WINDOWS);
  includesAll(
    windows,
    [
      "list_projects",
      "target.type project",
      "environment.type local for every role",
      "Never register role directories as projects",
      "codex exec sessions",
      "clientThreadId is not a binding handle",
      "cwd and title alone do not prove project membership",
      "Do not retry creation after an ambiguous result",
      "Keep requested role chats visible",
      "worktree.executionRoot",
      "git worktree add",
      "source-maintenance chat in another project",
    ],
    WINDOWS,
  );
  equal(claude(WINDOWS).includes("target.type project"), false);
  equal(windows.includes("create_thread using a worktree environment"), false);
});

test("C16：Controller 技能把 server-outdated 与 windows-stale 直接路由到更新一节，不读插件实现", () => {
  for (const rendered of [claude(CONTROLLER), codex(CONTROLLER)]) {
    includesAll(
      rendered,
      [
        "`server-outdated` (`runtime-artifact-outdated` in `next`)",
        "`window-runtime-unverified:<n>` means peer runtime evidence is missing",
        'Follow "After a plugin update" in `references/windows-and-pods.md`',
        "do not loop restarts or read plugin implementation",
      ],
      CONTROLLER,
    );
  }
  ok(source(WINDOWS).includes(`\n${PLUGIN_UPDATE_HEADING}\n`));
});

test("现场 L21：目标窗格不在空输入框时，技能、参考与助手提示给同一个做法——用户处理后重发同一个 permit，三种 observed 都列出", () => {
  const reference = flat(source(DELIVERY));
  includesAll(
    reference,
    [
      "`menu-cursor`, `input-box-unseen` or `input-not-empty`",
      "or that box holds typed text - a draft on any of its lines",
      "then send the same permit again",
      "Record a refusal and re-arm only when the window cannot be brought back to its prompt",
    ],
    "delivery reference",
  );
  equal(reference.includes("then record the outcome as reported and re-arm the delivery"), false);
  const action = flat(CLAUDE_CODE_AGENT_TEXT_PLACEHOLDERS.deliveryAction.en);
  ok(
    action.includes(
      "or that box holds typed text (nothing was sent: the user answers or clears it in that window, then you send the same permit again",
    ),
  );
  ok(
    CLAUDE_CODE_TMUX_ASSET_CONTENT.includes(
      "have the user answer or clear it in that window, then send the same permit again",
    ),
  );
  equal(CLAUDE_CODE_TMUX_ASSET_CONTENT.includes("then rearm"), false);
});

test("W41：更新一节按 status 的逐窗口路线处理过期窗口——从未对话的直接重开、不先试 resume，码与观察切片同一份", () => {
  for (const rendered of [claude(WINDOWS), codex(WINDOWS)]) {
    includesAll(
      section(rendered, PLUGIN_UPDATE_HEADING),
      [
        "Status `nextActions` routes each stale window, so do not probe them:",
        `\`${STALE_WINDOW_RESUME}\` (its session holds a prompt record: restart it in place)`,
        `\`${STALE_WINDOW_RELAUNCH}\` (it never conversed: a fresh window replaces it); that window's inspect gives the steps`,
        "Where the host restarts a session on its next turn they are `windows-refresh-pending:<n>` on a passing gate.",
      ],
      "plugin-update section",
    );
  }
});

test("C16：Claude 的助手调用每次独占一条 Bash 命令、参数是字面值；Codex 的取值不提助手", () => {
  const rule =
    "Make every helper call its own Bash command with literal arguments - no shell loop, " +
    "variable or chain of helper calls: only such a plain call matches the helper's allow rule";
  ok(claude(CONTROLLER).includes(rule), "the Controller skill must carry the one-call rule");
  ok(claude(WINDOWS).includes(rule), "the windows reference must carry the one-call rule");
  ok(claude(WINDOWS).includes("one helper call per Bash command"));
  for (const value of Object.values(CODEX_AGENT_TEXT_PLACEHOLDERS)) {
    equal(value.en.includes("Bash"), false, "a Codex value must not teach the Claude helper");
  }
});

test("C8：更新后先告诉用户再就地重启 Controller 自己，verify 与对账之后才逐个就地重启其他过期窗口", () => {
  const update = section(claude(WINDOWS), PLUGIN_UPDATE_HEADING);
  includesAll(
    update,
    [
      "MCP server serving this call",
      "SessionStart can occur on resume or compaction",
      "`windows-stale:<n>`",
      "Restart the stale windows with the host's procedure",
      "preview and apply reconcile for repairable workspace gates",
      "resume --window <windowId> --in-place`",
      "each only while it sits idle at an empty prompt",
      "`window-busy`",
      "`--force` does not override it",
      "`resume-exited`",
      "register it with `replace`",
      "`self: true`, `scheduled: true`",
      "no `/mcp` reconnect is needed",
      "call `wakeflow_verify`",
    ],
    "Claude plugin-update section",
  );
  const tell = indexOfRequired(update, "tell the user in one sentence");
  const self = indexOfRequired(update, "resume --window <this windowId> --in-place`");
  const others = indexOfRequired(update, "take the `stale-window-resume` ones one at a time");
  const othersRestart = indexOfRequired(update, "`resume --window <windowId> --in-place`");
  ok(
    tell < self && self < others && others < othersRestart,
    "tell the user, restart this window, and only then restart the other windows",
  );
  // 1.3.0 终验（open-items Z1）：已发布的宿主资产待修时，reconcile 排在同伴窗口的重启之前——窗口是助手开的，
  // 上一版助手重启出来的窗口没有带上写拒绝规则。两个宿主的渲染都带这一句顺序。
  for (const rendered of [update, section(codex(WINDOWS), PLUGIN_UPDATE_HEADING)]) {
    const repairFirst = indexOfRequired(
      rendered,
      "preview and apply reconcile before you restart or launch any peer",
    );
    ok(
      rendered.includes("verify fails `host-settings-assets`") &&
        repairFirst <
          indexOfRequired(rendered, "Restart the stale windows with the host's procedure"),
      "host assets are repaired before the peer windows restart",
    );
  }
  // 本窗口的重启是完整的一条助手调用；其他窗口沿用同一前缀。
  ok(
    update.includes(
      `\`${CLAUDE_CODE_TMUX_ASSET_COMMAND} resume --window <this windowId> --in-place\``,
    ),
  );
  // 用户的 `/mcp` 重连只剩一种情形：工作区里还是就地重启之前的旧助手（`argument-unknown`）。
  const reconnect = update.split("reconnect `wakeflow`");
  equal(reconnect.length - 1, 1, "the user is sent to /mcp at most once");
  ok(
    (reconnect[0] ?? "").endsWith(
      "`argument-unknown`: then ask the user to run `/mcp` in this window and ",
    ),
  );
  ok(update.includes("run a reconcile as in step 0, which installs the current helper"));

  const codexUpdate = section(codex(WINDOWS), PLUGIN_UPDATE_HEADING);
  includesAll(
    codexUpdate,
    [
      "MCP server serving this call",
      "ask the user to restart the Codex app",
      "resumes that existing chat through the host",
      "user authorizes a replacement chat",
    ],
    "Codex plugin-update section",
  );
  ok(
    indexOfRequired(codexUpdate, "when this serving MCP is outdated") <
      indexOfRequired(codexUpdate, "Replace its binding only"),
    "on Codex too this thread is refreshed before the other windows",
  );
  equal(codexUpdate.includes("--in-place"), false);
  equal(codexUpdate.includes("tmux"), false);
  // §13.161 B6-1：只有重启 Codex 应用才会重载 MCP；resume/continue 不会。
  ok(codexUpdate.includes("only an app restart reloads Wakeflow's MCP server"));
  equal(codexUpdate.includes("reload its Wakeflow server"), false);

  // windowResume 只服务这一节；窗格没了的续接（新窗格加 relocate）留在 windowLaunch。
  equal(source(WINDOWS).split("{{windowResume}}").length - 1, 1);
  ok(claude(WINDOWS).includes("`locator-live`; a live window on an older plugin is restarted"));
  ok(codex(WINDOWS).includes("relocate does not apply on this host"));
});

test("I6：tmux 里的 Controller 用 launch 收编引导会话没登记的窗口；收编被拒就按 hint 引导用户，不开第二个窗口", () => {
  const bootstrap = flat(CLAUDE_CODE_AGENT_TEXT_PLACEHOLDERS.windowBootstrap.en);
  includesAll(
    bootstrap,
    [
      "register it with `self`",
      "the helper adopts it instead of opening a second one (`adopted: true`)",
      "run `mark --all` once every window is registered",
      "`adopt-unproven`, `window-ambiguous`, `window-present-not-claude`",
      "never open a second window and never `teardown` from inside tmux",
      // 与助手拒绝里的 hint 一致：让用户在多出来或无从证明的窗口里退出 claude，再 launch。
      "what the refusal's `hint` asks of them - exit `claude` there with `/exit`",
      "`launch` again once they have",
      "to keep this session open until you have registered the windows",
    ],
    "windowBootstrap",
  );
  // §13.188：引导会话靠 sessionProven 判定，不靠 insideTmux；先讲两条分支，再讲收养。
  includesAll(
    bootstrap,
    [
      "read `sessionProven` and `insideTmux`",
      "`sessionProven: true` means this session's own session-start record exists",
      "`sessionProven: false` or `null` means this session started before the workspace's hooks existed",
      "it only bootstraps and must never register itself or mark its pane",
      "`attach` when they are outside tmux, `switch` when this session already runs inside it",
      "show the handover card from `references/first-run.md`",
      "close this session with `/exit`",
    ],
    "windowBootstrap",
  );
  ok(
    indexOfRequired(bootstrap, "`sessionProven: true`") <
      indexOfRequired(bootstrap, "`sessionProven: false`") &&
      indexOfRequired(bootstrap, "`sessionProven: false`") <
        indexOfRequired(bootstrap, "`adopted: true`"),
    "the proven branch, the bootstrap branch, then adoption",
  );
  equal(
    bootstrap.includes("When `insideTmux` is false"),
    false,
    "insideTmux no longer decides who bootstraps",
  );
});

test("§13.188 首次引导与日常使用分开：first-run 参考只在新工作区读，交接卡来自宿主占位符，README 分成首次与日常，status 对空闲工作区只说一句", () => {
  const controller = claude(CONTROLLER);
  ok(controller.includes("`references/first-run.md` - a fresh workspace only"));
  ok(controller.includes("never in daily use"));
  const firstRun = flat(claude("skills/wakeflow-controller/references/first-run.md"));
  includesAll(
    firstRun,
    [
      "It never becomes the Controller window",
      "A setup session cannot prove itself, whether or not it runs inside the container already",
      "do not start the workspace conversation until the preflight is clean",
      "Recommend `owner-managed`",
      "show one card and nothing else",
      "`/wakeflow:status` in the Controller answers",
      "This file is not read again",
    ],
    "first-run reference (Claude)",
  );
  ok(firstRun.includes("`Ctrl-b n` next window"), "the Claude handover card teaches the keys once");
  const codexFirstRun = flat(codex("skills/wakeflow-controller/references/first-run.md"));
  ok(codexFirstRun.includes("the workspace project in the Codex app and its threads"));
  equal(codexFirstRun.includes("Ctrl-b"), false, "Codex gets no tmux keys");
  // R3（W18）：Codex 不发 slash 命令，交接卡让用户用人话问 Controller，而不是教他敲 `/wakeflow:status`。
  ok(codexFirstRun.includes('ask the Controller thread "what is next" in plain words'));
  equal(codexFirstRun.includes("/wakeflow:"), false, "the Codex card names no slash command");
  for (const readme of [claude("README.md"), codex("README.md")]) {
    ok(readme.includes("## First run") && readme.includes("## Daily use"));
    ok(
      flat(readme).includes(
        "an idle workspace answers with the Design window and a new requirement",
      ),
    );
  }
  ok(
    flat(claude("README.zh-CN.md", "zh")).includes("## 第一次使用") &&
      flat(claude("README.zh-CN.md", "zh")).includes("## 日常使用"),
  );
  ok(
    flat(source("commands/init.md")).includes(
      "the session you are in only bootstraps and never becomes the Controller",
    ),
  );
  ok(
    flat(source("commands/status.md")).includes(
      "names `requirement-authoring` with the user as owner",
    ),
  );
  // X31（§13.258 现场）：插件更新之后，长寿会话上下文里的技能是旧的；桌面上没有就地重启来提示重读，
  // 所以三条命令都写明"status 报出本会话没见过的制品版本时重新加载技能"。
  for (const command of ["commands/next.md", "commands/pod.md", "commands/status.md"]) {
    const text = flat(source(command));
    ok(text.includes("a `runtime.artifactVersion` new to this session"), command);
    ok(
      /the cop(?:y|ies) in your context predates? it|your copy predates the update/u.test(text),
      command,
    );
  }
  // 1.4 第 6 段现场：就地重启之后 Controller 只重读了技能，更新前读过的 reference 仍留在上下文里，
  // 改过的参考文本到不了它；`/next` 写明参考也要重读（tmux 助手的重启提示同样写了）。
  ok(
    flat(source("commands/next.md")).includes(
      "the references too, so read them again before you use them",
    ),
  );
  // 连续 `/next`（V3，§13.208；I21，2026-11-09 用户裁决）：owner 是 Controller 就连续；停点只剩 owner 变化
  // 且无自有工作、用户决定点、阻塞；记录决定与投递结局是步骤边界不是停点。旧的"一步即停"与"每次决定停一次"
  // 的措辞都不再出现。
  const next = flat(source("commands/next.md"));
  ok(next.includes("Keep going while the owner of `next` is the Controller"));
  ok(next.includes("the owner changes and nothing you own is ready"));
  ok(next.includes("is a step boundary, not a stop"));
  ok(next.includes("asks for the user's confirmation or decision"));
  equal(next.includes("do that one step, and stop"), false);
  equal(next.includes("you recorded a review decision"), false);
  // 技能正文宿主中立（R3，W18）：停点那句不点名 `/wakeflow:next`，两个宿主渲染出同一句。
  ok(
    flat(source("skills/wakeflow-controller/SKILL.md")).includes(
      "A recorded decision is a step boundary, not a stop: go on from its `next` while it names you",
    ),
  );
  // Agent 侧的四条引导：临时文件、逐条列出用例、环境前置、Controller 核对文件的位置。
  ok(flat(source(TARGET)).includes("never write into the workspace root or another repository"));
  ok(flat(source(TEST_EXECUTION)).includes("names each case in the output"));
  ok(
    flat(source(DELIVERY)).includes(
      "an environment prerequisite the checkout cannot satisfy alone",
    ),
  );
  ok(flat(source(EVIDENCE)).includes("`controller-checks/<demandId>/`"));
  ok(flat(source(WINDOWS)).includes("cannot resolve it inside a worktree"));
});

test("F-L1-9：权限显式——只预放行自己的工具与助手，信任对话框只列这些；仓库根带 broad-permission 残留时先让用户删再开窗（§13.183）", () => {
  // 现场：五个产品克隆带着 0.9.x 写进去的 Bash(git *)/Bash(node *)/Bash(tmux *) 与 `..`，信任对话框要把它们一并生效。
  const windows = flat(claude(WINDOWS));
  includesAll(
    windows,
    [
      "Permissions are explicit: Wakeflow pre-approves only its own tools, per role, and its helper",
      "never a shell-wide rule or a parent-directory grant",
      "Do not launch into a root that `legacyResidue` lists with `broad-permission` or `additional-directories` until the user has deleted those entries or chosen to keep them",
      "The window starts with `--allowedTools` for its role's Wakeflow tools and the helper",
      "a product repository's `.claude/settings.json` is never written",
      "so a trust dialog for a Wakeflow-written root lists only those rules",
      "so the user deletes or confirms them before you launch, never you",
    ],
    "windows reference",
  );
  // 规则在开窗步骤之前，Controller 读到它时还没有调用助手。
  ok(
    indexOfRequired(windows, "Permissions are explicit") <
      indexOfRequired(windows, "Launching and registering:"),
  );
  const readme = flat(claude("README.md"));
  includesAll(
    readme,
    [
      "nothing broader such as `Bash(tmux *)` is written",
      "A trust dialog for a root Wakeflow wrote therefore lists only those rules",
      "delete or review it before accepting, because accepting activates it",
      "they are deleted before a window is launched there",
    ],
    "README",
  );
  includesAll(
    flat(claude("README.zh-CN.md", "zh")),
    [
      "不会写 `Bash(tmux *)` 之类更宽的规则",
      "其信任对话框只会列出这几条",
      "往那里开窗口之前先删掉",
    ],
    "README.zh-CN",
  );
  ok(
    flat(source("commands/init.md")).includes(
      "Residue listed under a repository root is removed by the user before a window is launched there",
    ),
  );
  // Codex 没有 settings.json 与信任对话框：它的窗口文本不提 --allowedTools。
  equal(codex(WINDOWS).includes("--allowedTools"), false);
  // 任何一面的文本都不得把三条宽规则说成 Wakeflow 现在写的东西（否定句"不会写"、"is never written"是在陈述现状）。
  for (const relative of shippedSources()) {
    for (const text of renderedForBothHosts(relative)) {
      equal(
        /(?:\bwrites?\b|(?<![不没])(?:写入|写进|会写))[^.。\n]{0,80}`Bash\((git|node|tmux) \*\)`/u.test(
          flat(text),
        ),
        false,
        `${relative} claims Wakeflow writes a broad rule`,
      );
    }
  }
});

test("Q4：窗口缺省以 auto 权限模式启动；没有 auto 的账号经维护改成 acceptEdits——已经开着、跑在更紧模式下的窗口保持它，直到在那个窗口里改（1.4.11）", () => {
  includesAll(
    claude("README.md"),
    [
      "runs in Claude Code's `auto` permission mode",
      "a one-time question the first time",
      "the Controller tells you which window is asking",
      "set `hosts.claude-code.launch.permissionMode` to `acceptEdits` through maintenance",
      "a window that already runs in a tighter mode keeps it until you change it there",
      // 推理强度只在 tmux 上随重开保留（1.4.11，登记簿 X40）；重开时说出的是来源不是 configured 的每一项。
      "under the tmux transport its mode and reasoning effort also come back when it is resumed",
      "under desktop sessions a relaunch uses the configured effort for now",
      "the Controller tells you each value it kept from that window, tightened to the config or could not keep",
    ],
    "Claude README",
  );
  includesAll(
    claude("README.zh-CN.md", "zh"),
    [
      "`auto` 权限模式",
      "一次性的问题",
      "`hosts.claude-code.launch.permissionMode` 设为 `acceptEdits`",
      "已经跑在更紧的模式下的窗口一直保持它，直到你在那个窗口里改",
      "桌面会话传输下重开暂时用配置的强度",
      "会说出哪些取值是从那个窗口保留的、被收紧到配置的或没能保留的",
    ],
    "Claude README.zh-CN",
  );
  // 一个取值不再"传到每个窗口"：配置放宽之后，开着的窗口在重开时保持它更紧的模式（维护者接受的代价）。
  includesAll(
    claudeAll(WORKSPACE_REFERENCES),
    [
      "launch in Claude Code's `auto` permission mode by default",
      "sets it for every window Wakeflow launches",
      "a looser value reaches an open window only once the user changes the mode there",
      "tell the user which window is asking",
      "set that value to `acceptEdits` with a reconfigure",
      "an open window keeps its tighter mode until it is changed there",
    ],
    WORKSPACE_REFERENCES.join(" + "),
  );
  for (const stale of ["covers every window", "the next launch intents carry it"]) {
    equal(claudeAll(WORKSPACE_REFERENCES).includes(stale), false, stale);
  }
  const defaultAcceptEdits = /acceptEdits`? (?:is|as) (?:the )?default|default[^.]*`acceptEdits`/iu;
  for (const text of [claude("README.md"), claudeAll(WORKSPACE_REFERENCES), claude(CONTROLLER)]) {
    equal(defaultAcceptEdits.test(text), false, "no shipped text may call acceptEdits the default");
  }
});

test("I8：技能写明的证据引用形式正是导入路径解析的定位符", () => {
  for (const relative of [TARGET, TEST_EXECUTION, EVIDENCE]) {
    ok(claude(relative).includes(CITATION_FORM), `${relative} must state ${CITATION_FORM}`);
  }
  deepEqual(planEvidenceLocator(CITATION_FORM.replace("<evidenceId>", SAMPLE_EVIDENCE_ID)), {
    evidenceId: SAMPLE_EVIDENCE_ID,
    member: "payload",
    memberRef: "content",
  });

  const testSkill = claude(TEST);
  const example = /"ref": "(artifacts\/managed-evidence\/evidence_<uuid>\/payload\/content)"/u.exec(
    testSkill,
  );
  ok(example !== null, "the Test skill must show one citation example");
  const plan = planEvidenceLocator(
    (example?.[1] ?? "").replace("evidence_<uuid>", SAMPLE_EVIDENCE_ID),
  );
  deepEqual(plan, { evidenceId: SAMPLE_EVIDENCE_ID, member: "payload", memberRef: "content" });
  includesAll(
    testSkill,
    [
      '"digest": "sha256:<64 lowercase hex of the saved file>"',
      "`payloadArtifactDigest` and `manifestDigest` are not what you cite",
      'list it once more in `evidenceLocators` with `"kind": "test-output"`',
    ],
    TEST,
  );
  ok(claude(TARGET).includes("List each pair once in `evidenceLocators` with the record's kind"));
  // 导入拒绝点名第一条解析不了的引用与原因类；退役的 `evidence-unresolved` 不再出现在出厂文本里。
  ok(
    claude(TARGET).includes(
      "An evidence refusal's `path` points at the first citation it could not resolve, its " +
        "`reason` says why (for example `evidence-digest-mismatch`), and " +
        "`details.unresolvedCitations` counts them all.",
    ),
  );
  for (const relative of shippedSources()) {
    for (const rendered of renderedForBothHosts(relative)) {
      equal(rendered.includes("evidence-unresolved"), false, `${relative} names a retired reason`);
    }
  }

  // 1.4.11 起 record_evidence 的结果给出报告引用的那几对（open-items I23 ②）：Test 与目标技能、Test 的执行参考都叫
  // 窗口照抄结果里的这一项，不再自己算；实现目标自己不记录，Controller 的证据参考叫它把这几对交过去，并说清列表
  // 被截断时怎么办。文字写的成员名必须是结果 Schema 里真有的那个成员。
  for (const relative of [TARGET, TEST, TEST_EXECUTION, EVIDENCE]) {
    ok(claude(relative).includes("`publication.evidenceRefs`"), `${relative} names the pairs`);
  }
  ok(claude(TEST).includes("Cite the pair the result returned in `publication.evidenceRefs`"));
  ok(claude(TARGET).includes("Cite the pairs you were handed, or for a record you made the pairs"));
  ok(
    claude(EVIDENCE).includes(
      "when `evidenceRefsTruncated` is true, a file past the first 32 is cited the same way",
    ),
  );
  const publication = schemaNode(
    WAKEFLOW_RECORD_EVIDENCE_RESULT_SCHEMA,
    "$defs",
    "publication",
    "properties",
  ) as Readonly<Record<string, unknown>>;
  for (const member of ["evidenceRefs", "evidenceRefsTruncated"]) {
    ok(member in publication, `the record-evidence result has no publication.${member}`);
  }
  // 参考里写的"前 32 个"就是结果 Schema 的上限。
  equal((publication.evidenceRefs as { readonly maxItems?: number }).maxItems, 32);
});

test("G12：证据种类与来源的配对与 kind-source-mismatch 写在 Controller 的证据参考里", () => {
  includesAll(
    claude(EVIDENCE),
    [
      "a file or tree is `test-output`, `diff` or `document`",
      "a hook observation is `hook-observation`, or `transcript` when that record carries a transcript",
      "a link is `link`; a commit is `commit`",
      "refused as `kind-source-mismatch`",
    ],
    EVIDENCE,
  );
});

test("被引导的用户：出厂文本只让用户按键、回答对话框或用斜杠命令，从不让他敲 shell 命令", () => {
  // `ask the user to run` 之后只能是 Claude Code 的斜杠命令（如 `/mcp`）；`git init` 由 Agent 征得同意后自己跑。
  const shellAsk = /ask (?:the user|them) to run `(?!\/)/u;
  for (const relative of shippedSources()) {
    for (const rendered of renderedForBothHosts(relative)) {
      equal(shellAsk.test(rendered), false, `${relative} asks the user to type a command`);
    }
  }
  ok(claude("commands/init.md").includes("run `git init` there yourself once they agree"));
});

test("F10：recordedBy 是登记权威（Controller 窗口与配置），不是采集来源的窗口", () => {
  includesAll(
    claude(EVIDENCE),
    [
      // 1.4.9：记录人一律是工作区的主 Controller 窗口，pod 里的 Demand 也是（协同调研 A3a，文字与代码对上）。
      "`recordedBy` names the workspace's main Controller window and the config digest",
      "not the window that captured the source",
      "and so do the records of a pod's Demand",
    ],
    EVIDENCE,
  );
  includesAll(
    claude(TEST),
    [
      "`recordedBy` names the Controller window and config under which Wakeflow admitted it",
      "your report is what says which window captured it",
    ],
    TEST,
  );
});

test("§13.190 I12/I13：引导会话先登记、按 hook-evidence-missing 判断谁在等对话框；selection 只从工具 Schema 构造，不读别的工作区", () => {
  const bootstrap = flat(CLAUDE_CODE_AGENT_TEXT_PLACEHOLDERS.windowBootstrap.en);
  includesAll(
    bootstrap,
    [
      "register each window from the observation you kept, in launch order, without waiting for the user",
      "A registration refused `hook-evidence-missing` means that window has not started",
      "A trusted directory shows no dialog",
      "ask them to accept the dialog where one is shown",
      "register those windows again when they say so",
    ],
    "windowBootstrap",
  );
  equal(
    bootstrap.includes("accept the trust dialog in every window"),
    false,
    "the trust dialog is no longer a step every window goes through",
  );
  ok(
    indexOfRequired(bootstrap, "without waiting for the user") <
      indexOfRequired(bootstrap, "`hook-evidence-missing`"),
    "register first; the refusal names who is waiting",
  );
  // 共享的 bootstrap 一节是宿主中立的：launch、信任对话框、mark 只在 Claude 的占位符里；两个宿主渲染出同一段。
  const firstRun = flat(claude("skills/wakeflow-controller/references/first-run.md"));
  const codexFirstRunBootstrap = flat(codex("skills/wakeflow-controller/references/first-run.md"));
  for (const [rendered, label] of [
    [firstRun, "first-run reference (Claude)"],
    [codexFirstRunBootstrap, "first-run reference (Codex)"],
  ] as const) {
    includesAll(
      rendered,
      [
        "register each window from the observation you kept as soon as the host has started it",
        "answer a host prompt where one is shown",
        "Only a window whose registration is refused for a missing record is waiting",
        "finish the host procedure's last step before the card",
        "`hosts.claude-code.tmux.sessionName`",
        "never from another workspace's config or from plugin files",
      ],
      label,
    );
    for (const claudeOnly of [
      "accept each window's trust dialog",
      "exactly two things",
      "trust dialog",
      "launch has returned",
      "Mark the windows",
      "with the one command",
    ]) {
      equal(rendered.includes(claudeOnly), false, `${label} must not say "${claudeOnly}"`);
    }
  }
  ok(
    claudeAll(WORKSPACE_REFERENCES).includes(
      "never from plugin files on disk or another workspace's config",
    ),
    "the daily reference forbids reading another workspace's config too",
  );
});

test("ADR-0023：交接卡与 windows 参考把窗口列表标记说成提示、从不是证据；Codex 不提标记；两家都提醒长跑前保持机器不睡眠", () => {
  const claudeCard = flat(CLAUDE_CODE_AGENT_TEXT_PLACEHOLDERS.firstRunHandover.en);
  const codexCard = flat(CODEX_AGENT_TEXT_PLACEHOLDERS.firstRunHandover.en);
  const keepAwake = "keep the machine awake yourself, Wakeflow runs no background process";
  includesAll(
    claudeCard,
    [
      "a green `+` after a window name means it is working, a red `?` means it is waiting for you, nothing means idle",
      "the hooks write them, a hint and never evidence",
      keepAwake,
    ],
    "Claude handover card",
  );
  ok(codexCard.includes(keepAwake), "the Codex card carries the same host-neutral advice");
  for (const claudeOnly of ["`+`", "`?`", "hooks", "tmux"]) {
    equal(codexCard.includes(claudeOnly), false, `Codex card must not say "${claudeOnly}"`);
  }
  includesAll(
    claude(WINDOWS),
    [
      "other than an idle prompt",
      "green `+` working, red `?` waiting for you, nothing when idle",
      "a hint, never evidence",
      "their action there clears it, no tool does",
    ],
    "windows reference",
  );
  // 更新一节在 Codex 渲染里仍不提 tmux：标记那句不点名宿主工具。
  equal(section(codex(WINDOWS), PLUGIN_UPDATE_HEADING).includes("tmux"), false);
});

/**
 * ADR-0025 D4、D5、D7 与双传输规划原则 1：Claude 宿主的两种窗口传输（tmux、桌面会话）在每个触及窗口层的
 * 取值里各有一段，顺序是配置缺省的 tmux 在前；桌面的分步在新参考 `desktop-transport.md` 里，共享参考只指
 * 路；README 两种语言、init 命令与 first-run 参考说清传输怎样选（引导会话按环境提议，用户可改）；投递参考
 * 对两种传输用同一个 sendReturn 措辞；Target 技能不再把跨会话消息工具一概排除——桌面上的回调正是它。
 */
test("ADR-0025：两种传输并列——取值表各写 tmux 与桌面两段，桌面参考齐全，README、init 与 first-run 说清选择方式", () => {
  const launch = flat(CLAUDE_CODE_AGENT_TEXT_PLACEHOLDERS.windowLaunch.en);
  includesAll(
    launch,
    [
      `\`${CLAUDE_CODE_TMUX_ASSET_COMMAND} launch --window <windowId>\` under the tmux transport`,
      `\`${CLAUDE_CODE_DESKTOP_ASSET_COMMAND} launch --window <windowId>\` under desktop sessions`,
      "The workspace's transport is `hosts.claude-code.windowTransport`",
      "Under the tmux transport the helper opens the window in the tmux session the intent names",
      "Under desktop sessions the helper starts the session in the background with `claude --bg`",
      "prints the observation with `desktop.sessionId`",
      "`--wait-session-start <seconds>` (default 30)",
      "After each registration set the session's permission mode with the desktop `set_session_permission_mode` tool to the `value` that step of the window's inspect carries",
      "the user approves its card once per folder",
      "a configured `bypassPermissions` is set as `auto` there, which you tell the user in plain words",
      "and its title with the desktop `set_session_title` tool",
      "The observation of one window for inspect's `liveness` comes from the desktop `get_session` tool",
      "the helper's `sessions` (the process view) show that a session is present, never that it is gone",
      "`not-trusted` for a folder without Claude Code's trust record",
      "the refusal's `trustRoot` is the folder that needs it: collect the distinct ones, ask the user once, and with their agreement run `trust --window <windowId> --user-agreed` once per `trustRoot` and `launch` the refused windows again",
      "closed with the desktop `archive_session` tool only on the user's authorization - never with `claude rm`",
      "so relocate does not apply",
      "`references/desktop-transport.md`",
    ],
    "windowLaunch",
  );
  ok(
    indexOfRequired(launch, "Under the tmux transport the helper") <
      indexOfRequired(launch, "Under desktop sessions the helper"),
    "the configured default transport is described first",
  );

  const bootstrap = flat(CLAUDE_CODE_AGENT_TEXT_PLACEHOLDERS.windowBootstrap.en);
  includesAll(
    bootstrap,
    [
      `\`${CLAUDE_CODE_TMUX_ASSET_COMMAND} preflight\` under the tmux transport, \`${CLAUDE_CODE_DESKTOP_ASSET_COMMAND} preflight\` under desktop sessions`,
      "Under desktop sessions `preflight` reports `desktop.appRunning`",
      "`script.available`",
      "the same `sessionProven`",
      "`not-trusted` means Claude Code has no trust record for that window's `trustRoot`",
      "opens each folder in the desktop app (a new session there) or runs `claude` in a terminal there and accepts the trust dialog",
      "the workspace root, whose record covers the surfaces inside it, or a product repository; opening a folder in the desktop app does not always write it, so the root can be among them",
      "Do not stop there: launch the remaining windows, then name every distinct `trustRoot` to the user in one question",
      "After their yes run `trust --window <windowId> --user-agreed` once per `trustRoot`",
      "Never pass `--user-agreed` without their word",
      "set its permission mode with the desktop `set_session_permission_mode` tool to the `value` its inspect step carries",
      "`auto` where it says `bypassPermissions` - tell the user so",
      "never try to work around a classifier refusal - start a new session in the workspace root (with `start_session` when the host offers it, otherwise ask the user to open one)",
      "file the sessions into one sidebar group named after the program with the desktop `create_group` and `move_sessions` tools",
      "There is no adoption on this transport",
      "continue in the Controller session in the sidebar and to archive this one",
    ],
    "windowBootstrap",
  );

  const resume = flat(CLAUDE_CODE_AGENT_TEXT_PLACEHOLDERS.windowResume.en);
  includesAll(
    resume,
    [
      "under the tmux transport, if this serving MCP is outdated",
      "`close --window <windowId>` (the binding stays; this is not a decommission), `launch --window <windowId> --wait 60`",
      'with `operation: "replace"`',
      "Under desktop sessions nothing restarts in place",
      "an outdated server refuses writes (`runtime-artifact-outdated`), and the desktop app reloads the MCP server on its own within a few turns",
      "check `wakeflow_status` on your next turns until it shows the runtime artifact current, then call `wakeflow_verify` and preview and apply reconcile",
      "if it has not reloaded after a few turns, ask the user to archive and unarchive this Controller session and message it",
      "relocate does not apply on this transport",
    ],
    "windowResume",
  );

  const delivery = flat(CLAUDE_CODE_AGENT_TEXT_PLACEHOLDERS.deliveryAction.en);
  includesAll(
    delivery,
    [
      `\`${CLAUDE_CODE_TMUX_ASSET_COMMAND} deliver --window <windowId> --handle-digest <the permit's handleDigest> --prompt-ref <the permit's promptRef> --prompt-digest <the permit's promptDigest>\``,
      "landing is proven by the hook record alone",
      // 许可自己说走哪条路、发给谁（X29，1.3.0 批 2）：不再从 launch 的输出或 prompt 的回传段里找。
      "follow the permit's `hostAction.transport`. `tmux-session`: run the helper from the workspace root",
      "`desktop-session`: send the `promptRef` file's text, unchanged and once, with the desktop `send_message` tool to the permit's `hostAction.desktopSessionId`",
      "a callback goes with `SendMessage`",
      "keep the tool's return unchanged as `attempt.sendReturn`",
      '`"failed-before-send"` when nothing was sent',
      "before recording the outcome",
      `\`${CLAUDE_CODE_DESKTOP_ASSET_COMMAND} landing --window <windowId> --prompt-ref <the permit's promptRef>\``,
      "only the target's `user-prompt-submit` record proves landing",
    ],
    "deliveryAction",
  );

  const worktree = flat(CLAUDE_CODE_AGENT_TEXT_PLACEHOLDERS.worktreeLaunch.en);
  includesAll(
    worktree,
    [
      "under the tmux transport in a tmux session named `<configured session>-<pod name>`",
      "under desktop sessions as further sessions in the app's sidebar",
      "under desktop sessions it starts with the checkout as its working directory and never with `--worktree`",
    ],
    "worktreeLaunch",
  );

  const card = flat(CLAUDE_CODE_AGENT_TEXT_PLACEHOLDERS.firstRunHandover.en);
  includesAll(
    card,
    [
      "for the transport this workspace uses",
      "Under the tmux transport:",
      "Under desktop sessions:",
      "click a session in the sidebar",
      "filed in one group named after the program (a worktree pod gets its own group, `<program> · <pod>`)",
      "no Wakeflow mark is added",
      "On either transport:",
    ],
    "firstRunHandover",
  );
  includesAll(
    flat(CLAUDE_CODE_AGENT_TEXT_PLACEHOLDERS.resendGuard.en),
    ["refuses with `already-landed`", "under desktop sessions run the helper's `landing` first"],
    "resendGuard",
  );
  includesAll(
    flat(CLAUDE_CODE_AGENT_TEXT_PLACEHOLDERS.hostEffectRule.en),
    [
      "`tmux.mjs` under the tmux transport, `desktop.mjs` under desktop sessions",
      "its `launch` prints the observation you register",
    ],
    "hostEffectRule",
  );

  const trust = CLAUDE_CODE_AGENT_TEXT_PLACEHOLDERS.hostTrustSteps;
  includesAll(
    flat(trust.en),
    [
      "`hosts.claude-code.windowTransport` - one transport per workspace",
      "proposes the transport its surroundings support (desktop sessions when it runs in the desktop app and has the app's session tools, tmux otherwise), you may choose the other one",
      "sign in to the desktop app with your Claude subscription",
      "decide once about the folders Claude Code does not trust yet - the workspace root, whose trust also covers the Design and Test surfaces inside it, and each product repository",
      "the setup session lists them, says what trusting them means and, with your agreement, opens each in the desktop app",
      "nothing is trusted without your word",
      "approve the one card per folder the app may show when the Controller switches a window there to its permission mode (`auto` by default",
      "Under desktop sessions no status line is written",
    ],
    "hostTrustSteps (en)",
  );
  includesAll(
    flat(trust.zh ?? ""),
    [
      "`hosts.claude-code.windowTransport`",
      "时是桌面会话，否则是 tmux），你可以选另一种",
      "用 Claude 订阅登录桌面 app",
      "对 Claude Code 还不信任的目录只需决定一次——工作区根（它的信任同时覆盖工作区内的 Design、Test 面）与每个产品仓库",
      "引导会话把它们列出来、说明信任意味着什么",
      "你同意后由它在桌面 app 里逐个打开，app 随即记下信任（当前版本不再弹窗）",
      "没有你的同意，不会信任任何目录",
      "app 可能每个目录弹一次确认卡",
    ],
    "hostTrustSteps (zh)",
  );
  const update = CLAUDE_CODE_AGENT_TEXT_PLACEHOLDERS.pluginUpdateSteps;
  ok(
    flat(update.en).includes(
      "under desktop sessions the desktop app reloads each session's Wakeflow server on its own within a few turns - if the Controller's does not, archive and unarchive it and " +
        "message it, which restarts its process on the current artifact -",
    ),
  );
  ok(flat(update.zh ?? "").includes("桌面 app 会在几个回合内自行重载各会话的 Wakeflow 服务"));
  for (const text of [flat(update.en), flat(resume), flat(sourceAll(DESKTOP_REFERENCES))]) {
    equal(
      text.includes("quit and reopen"),
      false,
      "X20: the desktop app reloads the server itself",
    );
  }

  includesAll(
    claude("README.md"),
    [
      "the windows live in tmux panes or as sessions in the desktop app's Code tab - one window transport per workspace, chosen on the first run",
      "`tmux.mjs` under the tmux transport, `desktop.mjs` under desktop sessions",
      "under desktop sessions the folders to open once so Claude Code trusts them and the one card per folder that confirms a window's permission mode (`auto` by default)",
      "either `tmux` or the Claude desktop app signed in with a subscription",
    ],
    "README",
  );
  includesAll(
    claude("README.zh-CN.md", "zh"),
    ["tmux 窗格里，或是桌面 app Code 标签里的会话", "`tmux.mjs`，桌面会话传输下是 `desktop.mjs`"],
    "README.zh-CN",
  );

  includesAll(
    flat(source("commands/init.md")),
    [
      "`hosts.claude-code.windowTransport` is the window transport",
      "propose the one this session's surroundings support (desktop when it has the desktop app's session tools, tmux otherwise)",
      "let the user pick the other one if they prefer; one transport per workspace",
      "A later `reconfigure` can switch the transport when no Demand is active and no worktree pod is open; afterwards you relaunch and register every window with the new transport's helper",
    ],
    "init.md",
  );
  for (const rendered of [claude(FIRST_RUN), codex(FIRST_RUN)]) {
    ok(rendered.includes("`hosts.claude-code.windowTransport` is the window transport"));
    ok(rendered.includes("the desktop app running and signed in for desktop sessions"));
    includesAll(
      flat(rendered),
      [
        "On Claude Code under desktop sessions, right after apply this session's permission classifier may refuse the helper",
        "Never try to work around a classifier refusal",
        "with `start_session` when the host offers it, otherwise ask the user to open one there",
      ],
      FIRST_RUN,
    );
  }

  includesAll(
    claudeAll(WORKSPACE_REFERENCES),
    [
      "the steps below name both, and `references/desktop-transport.md` details desktop sessions",
      "on Claude Code also `windowTransport`, `tmux` or `desktop`",
      "a later `reconfigure` can switch the transport when no Demand is active and no worktree pod is open",
      "`tmux.mjs` or `desktop.mjs`, and under tmux the status line",
      "the desktop helper returns once the session has started",
    ],
    WORKSPACE_REFERENCES.join(" + "),
  );
  // 四步换代序列从共享参考移进 tmux 取值：共享源里不再有它，Codex 渲染也就不再读到 tmux 的分步。
  equal(source(WINDOWS).includes("the complete sequence on Claude Code is four calls"), false);
  equal(codex(WINDOWS).includes("--wait 60"), false);

  const desktop = sourceAll(DESKTOP_REFERENCES);
  for (const heading of [
    "## What the transport is",
    "## One-time prerequisites (the user's)",
    "## The helper and its seven subcommands",
    "## Refusals and what to tell the user",
    "## Step 1 on this transport",
    "## Step 8 - delivering on this transport",
    "## The callback",
    "## Marking, closing and replacing a window",
    "## Pods",
    "## After a plugin update",
    "## What this transport does not have",
  ]) {
    ok(desktop.includes(`\n${heading}\n`), `desktop reference lacks the section ${heading}`);
  }
  includesAll(
    flat(desktop),
    [
      "never runs `claude rm`",
      "It never starts with `--worktree`",
      "**Close** is `archive_session`, only when the user authorizes retiring that window",
      "`relocate` does not apply on this transport",
      "with the `SendMessage` tool, once",
      // X15（1.4 第 3 段）：回调的去处在回调许可里，投递 prompt 随 Demand 归档、不带会话 id。
      "That id is the callback permit's `hostAction.desktopSessionId`",
      "The delivery prompt carries no desktop id - it is archived with the Demand",
      "Liveness is a `desktop-sessions` observation you build from the desktop app's session tools",
      "take it with `get_session` and that window's desktop id",
      "A session whose process ended after its turn is still in the sidebar and still present",
      "The helper's `sessions` is only the process view",
      // 1.4.11（H18、L36）：设的是 inspect 步骤带的取值——配置的模式或重开的会话保留下来的更紧的模式；配置的
      // bypassPermissions 在桌面上设 auto 并告诉使用者；没有设推理强度的步骤。
      "Right after each registration call the desktop `set_session_permission_mode` tool with the window's `desktop.sessionId` and the `value` its inspect step carries",
      "a configured `bypassPermissions` is set as `auto` here, which you tell the user in plain words",
      "right after registration you set the mode the inspect step carries (Step 1)",
      "on this transport you never set another session to `bypassPermissions`",
      "Nothing sets reasoning effort after the takeover",
      // 使用者 2026-12-01：使用者在窗口里主动改的东西（模型、权限模式）不影响任何事，只更新记录，非必要不提醒。
      // 启动时设一次；之后的不同是使用者的选择，不设回去，也不单独汇报；窗口真的停下来要权限时才是"需要注意"。
      "after step 3 of Step 1 those are the user's to change in that session",
      "Do not set it back and do not report it on its own",
      "If the window then stops at a permission prompt, the host says so (`attention: needed`) and item 4 applies",
      "once, after a registration; a title the user changed later is theirs",
      // 使用者 2026-12-01 的裁决：会话已经不在了，把它带回来不必再问（没有毁掉任何东西）；归档一个还在的会话照旧先问。
      // desktop 现场一轮（同日）：归档的会话能原样恢复、绑定不动，删除的才重开并换绑——两种写在一句里时，Controller
      // 面对一个能恢复的会话停下来让使用者二选一。
      // 1.4.10 批 5：怎么带回来由 inspect 的步骤给出，文字只说两种情形各是什么。
      "**Bring back** a session that is gone yourself, without asking - nothing is destroyed either way - and say in one sentence what you did",
      "An archived one is restored with `unarchive_session` and its desktop id",
      "`unarchive_session` restores an archived session; its binding stays",
      "One that no longer exists is **replaced** by a fresh launch",
      // 同一轮的观察（X37）：清空之后侧栏里的会话保留它的桌面标识，里面的会话标识换了。
      "keeps its desktop id while the conversation inside it gets a new session id the binding does not name",
      "Opening a folder in the desktop app does not always write the record, so the root can lack it too",
      "collect the refusals, ask the user once about each distinct `trustRoot`, and with their agreement record the trust with `trust` (below)",
      "never open one with `claude --desktop` yourself and never pass `--user-agreed` without their word",
      "Without `--user-agreed` it refuses `consent-required`",
      "Never work around a classifier refusal",
      "`<program>` for the primary pod, `<program> · <pod>` for a worktree pod",
      "after a reconcile you recreate a missing group the same way",
      "the desktop app reloads the MCP server on its own within a few turns",
      "archive and unarchive this Controller session, then message it: that message",
      "`wakeflow_verify` reports them as `windows-refresh-pending:<n>` on a passing gate",
      "Restart none of them and send none a message to clear the state",
      "A `reconfigure` can switch the transport when no Demand is active and no worktree pod is open",
      // 1.4.10 批 4、5：桌面会话的标识由 inspect 给出（`locator.sessionId`），不再按标题去清单里找。
      "the same `local_` id that window's inspect returns as `locator.sessionId`",
      "Never look a session up by its title.",
      '`attempt: { status: "sent", sendReturn: <the return, unchanged> }`',
      "Right after the send returns, before any other step, run `landing --window",
      "the outcome carries no `readback`",
      "`closeResult.status` is `closed` when the archive tool reported success",
      "the two transports are equals",
      "asks the session to load nothing and reply only `ok`; the first real prompt is yours, sent later",
    ],
    DESKTOP_REFERENCES.join(" + "),
  );
  // 每个子命令一节，标题即用法：子命令名与旗标逐字对齐 desktop.mjs 的解析器（ADR-0025 D4）。
  for (const usage of [
    "### `preflight`",
    "### `launch --window <windowId> [--wait <seconds>] [--wait-session-start <seconds>] [--force]`",
    "### `sessions`",
    "### `landing --window <windowId> --prompt-ref <promptRef> [--wait-landing <seconds>]`",
    "### `rebind --window <windowId>`",
    "### `nudge --window <windowId> [--text <phrase>]`",
  ]) {
    ok(desktop.includes(`\n${usage}\n`), `desktop reference lacks the usage heading ${usage}`);
  }
  ok(
    desktop.includes("| `reason` | What it means | What you do |"),
    "refusals are keyed by `reason`",
  );
  for (const code of [
    "desktop-session-required",
    "locator-kind-mismatch",
    "relocate-not-applicable",
  ]) {
    ok(desktop.includes(`\`${code}\``), `desktop reference lacks the registration refusal ${code}`);
  }
  for (const code of [
    "not-trusted",
    "consent-required",
    "trust-open-failed",
    "desktop-unavailable",
    "script-unavailable",
    "launch-first-turn-timeout",
    "launch-first-turn-failed",
    "desktop-resume-refused",
    "desktop-session-start-missing",
    "locator-live",
    "worktree-cwd-mismatch",
    "intent-invalid",
    "prompt-position",
  ]) {
    ok(desktop.includes(`| \`${code}\` |`), `desktop reference lacks the refusal row ${code}`);
  }
  // Q13（ADR-0025 D11）：助手的 not-trusted 提示与参考同一做法——不打断这一轮，把被拒的目录收齐后只问用户一次，
  // 同意后 trust --user-agreed 再 launch，不同意则由用户自己打开；没有同意标志时 trust 拒绝。
  ok(
    CLAUDE_CODE_DESKTOP_ASSET_CONTENT.includes(
      "go on launching the other windows, then name every distinct trustRoot to the user in one question and say what trusting it means; with their agreement run trust --window <windowId> --user-agreed once per trustRoot and launch the refused windows again, otherwise they open that folder in the Claude desktop app or run claude in a terminal there and accept the trust dialog",
    ),
    "the helper's not-trusted hint names the one-question trust flow",
  );
  ok(
    CLAUDE_CODE_DESKTOP_ASSET_CONTENT.includes(
      "pass --user-agreed only after the user agrees to that list",
    ),
    "the helper's consent-required hint ties the flag to the user's agreement",
  );
  equal(
    desktop.includes("{{"),
    false,
    "the desktop reference is literal host text and needs no placeholder",
  );

  includesAll(
    claudeAll(DELIVERY_REFERENCES),
    [
      "Under the tmux transport on Claude Code the helper's `deliver` output carries that lookup",
      "Under desktop sessions the send is your own `send_message` call: its return value is `attempt.sendReturn`",
      // X15（1.4 第 3 段）：三段文字不带会话 id，回调的去处由导入结果返回的许可给出。
      "the target takes the callback's destination from the callback permit its import returns, not from the prompt",
      "the helper's landing lookup and `panes` or `sessions`",
      // 1.4.10 批 5：该不该让它继续由 inspect 判断，两种传输同一条规则；一次性的唤醒只设在自己的会话里。
      "The judgment answers `continue` (condition `stalled`) only when the landing was observed, no result was imported, nobody else has prompted that session since, and it has sat idle for ten minutes",
      "never push text at such a window",
      "arm it before you end a turn that waits on a delivery",
      "Arm it only in your own session, never in a target's",
    ],
    DELIVERY_REFERENCES.join(" + "),
  );
  ok(
    flat(source(TARGET)).includes("not a messaging tool the permit's host action did not name"),
    "the Target skill admits the messaging route the permit names (the desktop callback)",
  );
  equal(flat(source(TARGET)).includes("not a cross-session messaging tool"), false);
});

/**
 * 1.4.7 批 2（open-items K23）：基线与相对验收只改了文字，没有哪个工具替这三份技能对账，所以它们必须说同一件
 * 事。Design 把检查类的验收写成相对基线，两种形式都给出，基线要么有出处要么写"没量过"；目标改之前先量、
 * 提交之后用同样的命令再量、按名字比较，并按固定的三行上报；Controller 把这一对运行当证据来权衡而不是一律
 * 重跑，依据的条件清单在评审参考里，读 diff 不可省，跨仓库的检查只在收尾跑一次；没有哪句话让 Controller
 * 规划一个只做测量的任务。"可由 Controller 直接决定的事项"一节在各处用同一个标题，而且正是词汇表认的
 * 那个标题（ADR-0011 的 2026-11-30 补记）。
 */
const DESIGN = "skills/wakeflow-design/SKILL.md";
const REQUIREMENT_PACKAGE = "skills/wakeflow-design/references/requirement-package.md";
const CRAFT = "skills/wakeflow-target/references/craft.md";
const DELEGATED_HEADING = "Decisions the Controller may take";

test("K23：基线运行与相对验收在三份技能里是同一套说法，那一节的标题就是代码认的标题", () => {
  for (const file of [DESIGN, REQUIREMENT_PACKAGE, TARGET, CRAFT, CONTROLLER, DELIVERY, REVIEW]) {
    ok(flat(source(file)).includes("baseline"), `${file} never speaks of the baseline run`);
  }

  includesAll(
    flat(source(REQUIREMENT_PACKAGE)),
    [
      'an item never says that a check "passes" on your word',
      "reports no new failures: every check failing after the change was already failing in the baseline run",
      "every check failing in the baseline run of `<command>`",
      "The report names every check fixed, every check still failing with its cause, and every check newly failing",
      "In the second form a check left failing means the item is not met",
      '"Baseline: not measured."',
      "its run stands and its report says so",
      "they count only because the user confirms the summary that shows them",
    ],
    "design reference",
  );
  ok(flat(source(DESIGN)).includes('Never write that a check "passes"'));

  includesAll(
    flat(source(TARGET)),
    [
      "make the baseline run before your first edit",
      "A red baseline is a finding to report, not a reason to stop; a failure the package does not ask you to fix is not yours to fix",
      "After your last commit run the same commands again",
      "newly failing, fixed, still failing",
      "a red baseline alone never stops you",
    ],
    "target skill",
  );
  includesAll(
    flat(source(CRAFT)),
    [
      "baseline | <command> | <revision> | <runtime; sibling state> | <n> passed, <n> failed | failing: <names>",
      "after | <command> | <revision> | <runtime; sibling state> | <n> passed, <n> failed | failing: <names>",
      "compared | newly failing: <names, or none> | fixed: <names, or none> | still failing: <names with cause>",
      "Compare by name, never by count",
      "never install or build in another repository to make one go away",
      "Still-failing checks are named one by one with their cause when making them pass is the task",
    ],
    "craft reference",
  );
  // 逐条锚点的状态词与报告合同一致（此前这一节写的是 satisfied / not satisfied）。
  for (const status of ["`passed`", "`failed`", "`blocked`", "`not-run`"]) {
    ok(source(CRAFT).includes(`- **${status}**`), `craft reference lacks the status ${status}`);
  }
  equal(source(CRAFT).includes("satisfied"), false);

  const bodyClause =
    "a report's baseline and after runs are evidence to weigh, not a run to repeat by default";
  for (const rendered of [claude(CONTROLLER), codex(CONTROLLER)]) {
    ok(rendered.includes(bodyClause), "the Controller skill body carries the reliance clause");
  }
  const review = flat(source(REVIEW));
  includesAll(
    review,
    [
      "Reading the diff stays mandatory",
      "nothing in the tool checks it",
      "both runs are named: the command, the two revisions, the failing checks by name",
      "the after set is inside the before set",
      "touch no test, check configuration or lockfile the task did not ask for",
      "`sessionPrompts` shows nothing the report did not declare",
      "it is not a rework of this same check",
      'the criterion is absolute ("all pass") rather than relative',
      "Run that check once, near the end of a Demand that touches more than one repository",
      "fixed, still failing with its cause, newly failing",
      // 1.4.8：条目写进字段，不再是理由的第一句（下面"判断的事实"一组钉住新的写法）。
      "Name the item in the decision's `delegatedItems`",
      "Do not escalate and answer yourself",
      "No such section, or no item that fits, means nothing was delegated: ask",
    ],
    "review reference",
  );
  includesAll(
    flat(source(DELIVERY)),
    [
      "you never plan a task whose only purpose is to measure",
      "A question from one target does not stop the others",
      "ask the user once",
      "`controller-decisions`",
      "reports no new failures against the run made on the unchanged checkout before the first edit",
    ],
    "delivery reference",
  );

  equal(resolveRequirementSectionAnchor(DELEGATED_HEADING), "controller-decisions");
  for (const file of [DESIGN, REQUIREMENT_PACKAGE, TARGET, CRAFT, DELIVERY, REVIEW]) {
    ok(
      flat(source(file)).includes(`"${DELEGATED_HEADING}"`),
      `${file} names the section by another heading`,
    );
  }
  // 骨架里没有这一节：交出决定是使用者说了才写的，不是模板里现成的一格。
  const skeletons = source(REQUIREMENT_PACKAGE).slice(
    source(REQUIREMENT_PACKAGE).indexOf("## Skeletons"),
  );
  equal(skeletons.includes(`\n## ${DELEGATED_HEADING}\n`), false);
  ok(review.includes("`cd-1`") && flat(source(REQUIREMENT_PACKAGE)).includes("`cd-1`"));
});

/**
 * 1.4.8 批 4 前半（设计 docs/reviews/2026-11-30-1.4.8-design.md 第 3 节）：批 1 把五个判断的事实做成评审决定上的
 * 可选成员，又认了需求里"默认与假设"一节；教窗口用它们的只有文字。下面四组各钉一组规则，并把文字点名的字面值交给
 * 合同核对：取值与上限从两份请求 Schema 读，阻塞码与"下一步归谁"由评审切片和内核的纯判定给出，章节标题与缺席时
 * 的那一行由词汇表和发布预览的函数给出。成员改名、取值增减或阻塞码改写时，文字与代码一分叉就是红灯。
 *
 * 搁置、一次问完与带回答的续接是一个步骤，整段写在规划参考里（1.4.7 的"搁置、一次问完"原本就在那里），评审参考
 * 只指过去：评审参考的行数预算放不下它，一条规则也不写两遍。
 */
const PARKED_TITLE = "Parked results and questions for the user";
const DEFAULTS_HEADING = "Defaults and assumptions";
const IMPLEMENTATION_DECISION_SCHEMA: unknown =
  WAKEFLOW_IMPLEMENTATION_REVIEW_DECISION_REQUEST_SCHEMA;
const TEST_DECISION_SCHEMA: unknown = WAKEFLOW_TEST_REVIEW_DECISION_REQUEST_SCHEMA;
const JUDGMENT_MEMBERS = [
  "anchorIds",
  "stepIds",
  "establishedBy",
  "waitingOn",
  "userAnswer",
  "delegatedItems",
] as const;

/** 沿键路径取 Schema 里的一个节点；中途不是对象就是路径写错了。 */
function schemaNode(schema: unknown, ...keys: readonly string[]): unknown {
  let node = schema;
  for (const key of keys) {
    ok(node !== null && typeof node === "object", `schema path breaks before ${key}`);
    node = (node as Readonly<Record<string, unknown>>)[key];
  }
  return node;
}

/** 续接依据的两支之一，按 `kind` 的常量找。 */
function resumptionBasisBranch(schema: unknown, kind: string): unknown {
  const branches = schemaNode(schema, "$defs", "resumption", "properties", "basis", "oneOf");
  const found = (Array.isArray(branches) ? (branches as readonly unknown[]) : []).find(
    (branch) => schemaNode(branch, "properties", "kind", "const") === kind,
  );
  ok(found !== undefined, `the resumption basis has no ${kind} branch`);
  return found;
}

test("1.4.8：评审参考教一条检查点名它核的条目、写明怎么得出的，取值就是两份请求 Schema 的取值；method 的两种固定说法不再出现", () => {
  const review = flat(source(REVIEW));
  includesAll(
    review,
    [
      "A check can also record which criteria it settled and how you established it",
      "Both members are optional; write them whenever they apply",
      "`anchorIds` on an implementation check, `stepIds` on a test check",
      "the task package's `anchorId` values as the unit lists them (the tokens chosen at planning, not the requirement's `ac-N`), or contract steps `ts-N`",
      'Several checks may name one anchor; a check that belongs to no criterion ("nothing was pushed") carries neither',
      "A test check's `stepIds` is not the decision's own `stepIds`, which is the rerun scope",
      "`establishedBy` - `own-run`: you ran it; `reported-runs`: the report's named baseline and after runs (implementation checks only); `reading`: you read the change or the evidence",
      "`method` stays plain words",
      // 依据报告的前后两次运行还是自己跑的，写在 establishedBy 里；"依赖报告"一节只指过来。
      "a check's `establishedBy` (step 11) is `reported-runs` when it rests on that pair and `own-run` when you ran the check",
    ],
    "review reference",
  );
  // 1.4.7 让 method 只用两种固定说法；那是一个写成文字的枚举，现在是字段。
  equal(review.includes("A check's `method` is either"), false);
  equal(review.includes('"ran `<command>` at `<commit>`"'), false);

  const implementationCheck = schemaNode(
    IMPLEMENTATION_DECISION_SCHEMA,
    "$defs",
    "independentCheck",
    "properties",
  );
  const testCheck = schemaNode(TEST_DECISION_SCHEMA, "$defs", "independentCheck", "properties");
  deepEqual(schemaNode(implementationCheck, "establishedBy", "enum"), [
    "own-run",
    "reported-runs",
    "reading",
  ]);
  // 测试结果的报告没有前后两次运行：测试检查没有 reported-runs，文字写的是"只属于实现检查"。
  deepEqual(schemaNode(testCheck, "establishedBy", "enum"), ["own-run", "reading"]);
  // 实现检查点名锚点、测试检查点名步骤，各只有自己的那个成员。
  ok(schemaNode(implementationCheck, "anchorIds") !== undefined);
  equal(schemaNode(implementationCheck, "stepIds"), undefined);
  ok(schemaNode(testCheck, "stepIds") !== undefined);
  equal(schemaNode(testCheck, "anchorIds"), undefined);
  // 测试决定顶层的 stepIds 是重跑范围，另一个成员。
  ok(schemaNode(TEST_DECISION_SCHEMA, "properties", "stepIds") !== undefined);
});

test("1.4.11 B4：写错的测试步骤的出路——两份制品的评审参考点名的分类、成员与两个记号就是代码里的那些，选项留给 Wakeflow 填与判定一致", () => {
  for (const review of [claude(REVIEW), codex(REVIEW)]) {
    for (const token of [TEST_CONTRACT_REPLACEMENT_OPTION, TEST_CONTRACT_KEEP_OPTION]) {
      ok(review.includes(`\`${token}\``), `the review reference names ${token}`);
    }
    includesAll(
      review,
      [
        "record `escalate` with classification `harness-defect` and `stepIds` naming the failed steps Test classed `harness-defect` or `needs-decision`",
        "Leave `userDecision.options` out: Wakeflow writes",
        "record the answer's `chosenOption` as the exact token",
        "named steps may change, every other step stays word for word",
      ],
      "review reference",
    );
  }
  // 分类与成员真在请求 Schema 里；选项不再必填。
  deepEqual(
    schemaNode(
      TEST_DECISION_SCHEMA,
      "$defs",
      "testEscalation",
      "properties",
      "classification",
      "enum",
    ),
    ["product-defect", "needs-decision", "harness-defect"],
  );
  ok(
    schemaNode(TEST_DECISION_SCHEMA, "$defs", "testEscalation", "properties", "stepIds") !==
      undefined,
  );
  equal(
    (
      schemaNode(TEST_DECISION_SCHEMA, "$defs", "escalation", "required") as readonly string[]
    ).includes("options"),
    false,
  );
  // "选项留着不写"是判定的规则：带了就被拒。
  const view = {
    outcome: "completed" as const,
    targetCompletion: { status: "pending" as const },
    steps: [],
    attemptCount: 1,
    maxAttempts: 2,
    previouslyFlakyStepIds: [],
    resumed: false,
  };
  deepEqual(
    deriveTestDecisionBlockers(
      {
        decision: "escalate",
        escalation: {
          classification: "harness-defect",
          stepIds: [],
          userDecision: { options: [] },
        },
      },
      view,
    ),
    ["escalation-options-fixed", "harness-steps-missing"],
  );
});

test("1.4.8：依交出去的一项做的决定把条目写进 delegatedItems；三条不认识的标识的拒绝写在一处，码就是判定给出的那三个；旧工具定义的会话去掉被拒的成员再记", () => {
  const review = flat(source(REVIEW));
  includesAll(
    review,
    [
      'Name the item in the decision\'s `delegatedItems` (`["cd-1"]`)',
      "The `rationale` then gives the facts you applied it to, and what stays unresolved goes into `residualRisks`",
      "The member exists on implementation decisions and takes items of the Demand's source requirement only",
      "an item of an attached supplement package is named in the rationale instead - in the member it would be read as the source requirement's item of that number",
      // 规划时依的一项没有决定可以带它：写在那份任务包的确认上下文里。
      "has no decision to carry it: name it in words where you act on it, in that task package's confirmed context",
      "A decision that names an id Wakeflow cannot resolve is refused as `precondition-failed`",
      "`details.blocker` names the id: take anchors and steps from the unit and items from the requirement's section, and record again",
      "when a call carrying one it lacks is refused as `invalid-request` at that member, record the decision without it and say in its text what the member held",
    ],
    "review reference",
  );
  // 1.4.7 的文字约定（理由的第一句点名条目）由字段取代。
  equal(review.includes("Open the `rationale` with the item"), false);
  equal(review.includes("Under cd-1"), false);

  // delegatedItems 只在实现决定的请求上：测试评审没有这个成员（ADR-0011 的 1.4.8 补记）。
  ok(schemaNode(IMPLEMENTATION_DECISION_SCHEMA, "properties", "delegatedItems") !== undefined);
  equal(schemaNode(TEST_DECISION_SCHEMA, "properties", "delegatedItems"), undefined);

  const blockers = [
    ...deriveImplementationDecisionBlockers(
      "blocked",
      {
        outcome: "completed",
        targetCompletion: { status: "pending" },
        acceptanceAnchorIds: ["known-anchor"],
        managedEvidenceIds: [],
        reworkCount: 0,
        escalationAnswered: false,
      },
      [{ outcome: "passed", anchorIds: ["known-anchor", "ac-9"] }],
    ),
    ...deriveTestDecisionBlockers(
      { decision: "blocked", independentChecks: [{ stepIds: ["ts-9"] }] },
      {
        outcome: "blocked",
        targetCompletion: { status: "pending" },
        steps: [],
        attemptCount: 1,
        maxAttempts: 2,
        previouslyFlakyStepIds: [],
        resumed: false,
      },
    ),
    ...deriveDelegatedItemBlockers([], ["cd-1"]),
  ];
  deepEqual(blockers, [
    "check-anchors:unknown-anchor:ac-9",
    "check-steps:unknown-step:ts-9",
    "delegated-items:unknown-item:cd-1",
  ]);
  // 拒绝的 reason 是阻塞项第一个冒号之前的那一段：文字点名的正是这三个，各说它指的是哪一种标识。
  for (const [blocker, meaning] of [
    [blockers[0], "for an anchor the task package does not have"],
    [blockers[1], "for a step the test contract does not have"],
    [blockers[2], "for an item the source requirement does not list"],
  ] as const) {
    ok(review.includes(`\`${blocker?.split(":")[0]}\` ${meaning}`), `${blocker}: ${meaning}`);
  }

  // 旧工具定义的那一句点名了 1.4.8 的全部六个成员，而且它们都真在请求 Schema 里。
  const catalog = `${JSON.stringify(IMPLEMENTATION_DECISION_SCHEMA)}${JSON.stringify(TEST_DECISION_SCHEMA)}`;
  ok(
    review.includes(
      `the members added in 1.4.8 (${JUDGMENT_MEMBERS.map((member) => `\`${member}\``).join(", ")})`,
    ),
  );
  for (const member of JUDGMENT_MEMBERS) {
    ok(catalog.includes(`"${member}":`), `no request Schema carries ${member}`);
  }
});

test("1.4.8：搁置、一次问完与带回答的续接是规划参考里的一个步骤，评审参考指过去；等谁的取值、回答的上限、缺回答的拒绝与下一步归使用者都与合同一致", () => {
  const parked = section(flat(source(DELIVERY)), `## ${PARKED_TITLE}`);
  includesAll(
    parked,
    [
      "A question from one target does not stop the others",
      "ask the user once",
      "A parked decision records what it waits for in `waitingOn`, which only `blocked` carries",
      '`{ "party": "user", "question": ... }` when the user must answer something',
      "It goes here, not into `blockingReasons` as prose - those still name the fact that blocks",
      "With this party the question is required: the published schema lists it as optional, the server refuses its absence",
      '`{ "party": "condition" }`, with no question, when the result waits for something else',
      "Once every target still open has its result parked and one of them waits on the user, the decision's `next` and `wakeflow_status` give the next step to the user, with no tool",
      // 路线只看已规划的目标：还有没规划、不等回答的工作时先做完，这与命令的停点规则是同一句话。
      "When nothing of yours is left to plan or deliver either, stop there and make the open questions your report; when they were already asked, say what is waiting and wait",
      "reads each question from the parked result's review unit, at `currentDecision.decision.waitingOn.question`",
      "The user's reply moves nothing in Wakeflow by itself",
      "adds `userAnswer` to the resumption's `condition-cleared` basis",
      "the user's own words, only the sentence or two that decide the question, at most 1,024 characters",
      "never include a third party's name, a credential or a path: the answer is archived with the Demand",
      "Without `userAnswer` that decision is refused (`resumption-user-answer-missing`)",
      "never write an answer for them",
      "Parking again or escalating needs none",
      "recorded by parking again with party `condition`, then deciding",
    ],
    "planning reference",
  );
  // 问题写在 waitingOn 里：1.4.7 的"搁置时写明需要什么"这句散文约定不再出现。
  equal(parked.includes("naming what is needed"), false);
  // 这一节由第 11 步指过来读，规划参考的开头照实说。
  ok(
    flat(source(DELIVERY)).includes(
      "and its section on parked results when step 11 sends you here",
    ),
  );

  for (const schema of [IMPLEMENTATION_DECISION_SCHEMA, TEST_DECISION_SCHEMA]) {
    deepEqual(schemaNode(schema, "$defs", "waitingOn", "properties", "party", "enum"), [
      "user",
      "condition",
    ]);
    // 公布的 Schema 里问题是可选的（请求的形状是平的），"等使用者必带问题"由记录把关：文字照实说。
    deepEqual(schemaNode(schema, "$defs", "waitingOn", "required"), ["party"]);
    ok(schemaNode(schema, "$defs", "waitingOn", "properties", "question") !== undefined);
    equal(
      schemaNode(
        resumptionBasisBranch(schema, "condition-cleared"),
        "properties",
        "userAnswer",
        "maxLength",
      ),
      1024,
    );
    // 升级之后的续接没有这个成员：使用者的回答在记录决定里。
    equal(
      schemaNode(resumptionBasisBranch(schema, "decision-recorded"), "properties", "userAnswer"),
      undefined,
    );
  }

  // 结束等待的三种决定缺回答被拒，再搁置与升级不要求，带了回答就放行。
  const waiting = {
    status: "review-blocked",
    currentDecisionId: "decision",
    escalationEventId: null,
    escalationAnswered: false,
    waitingOnUser: true,
  } as const;
  const unanswered = {
    previousDecisionId: "decision",
    basis: { kind: "condition-cleared" },
  } as const;
  for (const decision of ["accept", "rework", "request-another-attempt"] as const) {
    deepEqual(deriveResumptionBlockers(waiting, unanswered, decision), [
      "resumption-user-answer-missing",
    ]);
    ok(parked.includes(`\`${decision}\``), `the passage does not name ${decision}`);
  }
  for (const decision of ["blocked", "escalate"] as const) {
    deepEqual(deriveResumptionBlockers(waiting, unanswered, decision), []);
  }
  deepEqual(
    deriveResumptionBlockers(
      waiting,
      {
        previousDecisionId: "decision",
        basis: { kind: "condition-cleared", userAnswer: "Leave those two red." },
      },
      "accept",
    ),
    [],
  );

  // "下一步归使用者、没有工具"是内核投影给的：没有前沿能动、其中一份搁置在等使用者。
  const blockedRoute = {
    disposition: "blocked",
    frontiers: [{ kind: "implementation-review-blocked" }],
  } as const;
  const waitingOnUser = deriveNextProjection({
    ...blockedRoute,
    blockers: [{ kind: "external-condition", waitingOn: "user" }],
  });
  equal(waitingOnUser.owner, "user");
  equal(waitingOnUser.suggestedTool, null);
  equal(
    deriveNextProjection({
      ...blockedRoute,
      blockers: [{ kind: "external-condition", waitingOn: "condition" }],
    }).owner,
    "controller",
  );

  const review = flat(source(REVIEW));
  includesAll(
    review,
    [
      "A decision on a parked or escalated result carries the resumption the unit gave you; without it the call is refused rather than silently overwriting the earlier decision",
      "(`userAnswer`, refused as `resumption-user-answer-missing` without it)",
      // 指过去的名字就是那一节的标题。
      `read "${PARKED_TITLE}" in \`references/planning-and-delivery.md\` before you record \`blocked\` or decide a parked result again`,
      // 升级之后：记录决定以使用者的原话开头，Controller 的理解写在随后的评审决定里（文字约定，没有东西解析它）。
      "Open its `text` with the user's own words in quotation marks - the sentence or two that decide it",
      "your reading of them belongs in the review decision that follows",
    ],
    "review reference",
  );
  // 一条规则只写一处：waitingOn 的形状与回答的上限不在评审参考里再说一遍。
  equal(review.includes('"party"'), false);
  equal(review.includes("1,024"), false);
  // 命令的停点规则原样适用（owner 变了且没有自己的事可做），两条命令的文字不为此改动。
  ok(flat(source("commands/next.md")).includes("the owner changes and nothing you own is ready"));
});

test("1.4.8：默认与假设在 Design 的两份文字里是同一节，标题是词汇表认的标题，例子解析成 da-N，缺席时的那一行与发布预览给的是同一句", () => {
  equal(resolveRequirementSectionAnchor(DEFAULTS_HEADING), "defaults-and-assumptions");
  for (const file of [DESIGN, REQUIREMENT_PACKAGE]) {
    ok(
      flat(source(file)).includes(`"${DEFAULTS_HEADING}"`),
      `${file} names the section by another heading`,
    );
  }
  const reference = flat(source(REQUIREMENT_PACKAGE));
  includesAll(
    reference,
    [
      "Two sections are optional in every type and required in none",
      "What you decided or assumed that the user did not say",
      "this section is where that page shows them the forks you took on their behalf",
      "One numbered item each, with the alternative you did not take or the way to verify it",
      "when a default follows a standing rule in the workspace `{{instructionFile}}`, cite that rule",
      "Preview shows the section in the summary as `da-1`, `da-2`",
      "nothing else refers to those ids",
      "It is no place for a requirement",
      'is still a question to ask ("Before you write"), not a default to list',
      "the defaults and assumptions or the line that none are listed",
      "the skeleton leaves both out on purpose",
      'Everything you settled that the user did not say listed under "Defaults and assumptions"',
      // 1.4.7 的"检查类验收相对基线写"原样保留。
      'an item never says that a check "passes" on your word',
    ],
    "design reference",
  );
  ok(
    flat(source(DESIGN)).includes(
      "What you decided or assumed that the user did not say goes into the other optional section",
    ),
  );

  // 缺席时摘要里的那一行是 Wakeflow 自己说的（Design 把摘要原样给使用者）；文字引用的就是那一句。
  const requirementPath = parsePortableResourcePath("requirement.md");
  const notice = summaryWithDefaultsAndAssumptions([], requirementPath, "en")[0];
  equal(notice?.heading, DEFAULTS_HEADING);
  ok(reference.includes(`shows Wakeflow's own line "${notice?.text}" in its place`));

  // 文字里的例子交给发布预览用的同一个解析：三条成为 da-1 到 da-3，写了这一节就不再补"未列出"。
  for (const rendered of [
    renderClaudeCodeAgentText(source(REQUIREMENT_PACKAGE), "en"),
    renderCodexAgentText(source(REQUIREMENT_PACKAGE), "en"),
  ]) {
    const example = /```markdown\n(## Defaults and assumptions\n[\s\S]*?)```/u.exec(rendered)?.[1];
    ok(example !== undefined, "the reference shows the section as a fenced example");
    const text = `# Example\n\n## Goal\n\nOne goal.\n\n${example}`;
    const analysis = analyzePackageDocuments("requirement", "Example", [
      {
        role: "requirement",
        path: requirementPath,
        text,
        digest: computeSha256Digest(encodeUtf8(text)),
      },
    ]);
    const listed = analysis.summary.find((entry) => entry.anchor === "defaults-and-assumptions");
    deepEqual(
      listed?.text.split("\n").map((line) => line.slice(0, line.indexOf(":"))),
      ["da-1", "da-2", "da-3"],
    );
    equal(
      summaryWithDefaultsAndAssumptions(analysis.summary, requirementPath, "en"),
      analysis.summary,
    );
  }

  // 骨架里没有这一节：它是 Design 替使用者定了什么才写的，不是模板里现成的一格。
  const skeletons = source(REQUIREMENT_PACKAGE).slice(
    source(REQUIREMENT_PACKAGE).indexOf("## Skeletons"),
  );
  equal(skeletons.includes(`\n## ${DEFAULTS_HEADING}\n`), false);
});

test("1.4.8：收尾汇报原样列出完成结果里需要使用者看的那几行、再报页面，记下过回答时问一次；接受的返回说这次接受留下了什么；成员名就是两份结果 Schema 的成员名", () => {
  const review = flat(source(REVIEW));
  includesAll(
    review,
    [
      "repeat the result's `attention.summary` and every entry of `attention.lines` word for word",
      "then name the page (`attention.page`, under the ledger root)",
      "When `attention.omitted` is not zero, say how many more the page lists",
      "when `attention.state` is `unavailable`, say the list was not computed and name the page",
      // 行里的"目标 N"按规划的先后编号；使用者认的是仓库，所以说一次哪个编号是哪个仓库。
      "The lines number the targets in the order you planned them: say once which repository each number is",
      "When `attention.answersRecorded` is not zero, end that report with one question, once per Demand",
      "append their own words and the date to the workspace `{{instructionFile}}`, after everything else and outside the managed block",
      "so offer that form, but write what they say",
      "Wakeflow's own procedures never go into the host's memory or into that file",
      "An accept's result carries `acceptance`",
      "the lines the Demand's outcome rests on come back at completion",
      "report it as step 12 says - its `attention` lines, then the page",
    ],
    "review reference",
  );
  // 被取代的那一句不再出现：页面不是唯一的出口。
  equal(review.includes("name that page instead of retelling it"), false);

  // 文字点名的成员就是结果 Schema 里的成员；`state` 的取值含文字说的 unavailable。
  const completionAttention = schemaNode(
    WAKEFLOW_DEMAND_COMPLETION_RESULT_SCHEMA,
    "$defs",
    "attention",
    "properties",
  ) as Readonly<Record<string, { readonly enum?: readonly string[] }>>;
  for (const member of ["state", "summary", "lines", "omitted", "page", "answersRecorded"]) {
    ok(member in completionAttention, `the completion result has no attention.${member}`);
  }
  deepEqual(completionAttention.state?.enum, ["listed", "none", "unavailable"]);
  const acceptance = schemaNode(
    WAKEFLOW_IMPLEMENTATION_REVIEW_DECISION_RESULT_SCHEMA,
    "properties",
    "acceptance",
    "properties",
  ) as Readonly<Record<string, unknown>>;
  ok("anchors" in acceptance && "attention" in acceptance);
});

test("1.4.8：评审之前读仓库的 REVIEW.md，Design 写验收时也读；不是这次改动引入的问题不作为返工理由", () => {
  includesAll(
    flat(source(REVIEW)),
    [
      "When the repository the result comes from has a `REVIEW.md` at its root, read it before you judge",
      "Follow it as you follow the workspace `{{instructionFile}}`",
      "Where it and the task package disagree, the package was confirmed for this Demand",
      "A problem this change did not introduce - one already in the baseline, or in code the diff does not touch - is neither: it is not a rework reason",
      "Name it in `residualRisks` so the user sees it, and judge the result on what it changed",
    ],
    "review reference",
  );
  ok(
    flat(source(REQUIREMENT_PACKAGE)).includes(
      "When a repository you are writing criteria for has a `REVIEW.md` at its root, read it",
    ),
  );
});
