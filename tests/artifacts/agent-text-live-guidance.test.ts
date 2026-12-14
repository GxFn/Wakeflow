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
  boundSummarySections,
  SUMMARY_SECTION_MAXIMUM,
  SUMMARY_TOTAL_MAXIMUM,
  summaryWithDefaultsAndAssumptions,
} from "../../src/capabilities/requirement/decide.js";
import {
  deriveDelegatedItemBlockers,
  deriveImplementationDecisionBlockers,
  deriveResumptionBlockers,
  deriveTestDecisionBlockers,
  planEvidenceLocator,
  testContractDecisionOptions,
} from "../../src/capabilities/result-review/decide.js";
import { deriveContractReplacementStepBlockers } from "../../src/capabilities/tasking/decide.js";
import { WAKEFLOW_DEMAND_COMPLETION_RESULT_SCHEMA } from "../../src/contracts/generated/entrypoints/wakeflow-demand-completion-result.generated.js";
import { WAKEFLOW_IMPLEMENTATION_REVIEW_DECISION_REQUEST_SCHEMA } from "../../src/contracts/generated/entrypoints/wakeflow-implementation-review-decision-request.generated.js";
import { WAKEFLOW_IMPLEMENTATION_REVIEW_DECISION_RESULT_SCHEMA } from "../../src/contracts/generated/entrypoints/wakeflow-implementation-review-decision-result.generated.js";
import { WAKEFLOW_RECORD_EVIDENCE_RESULT_SCHEMA } from "../../src/contracts/generated/entrypoints/wakeflow-record-evidence-result.generated.js";
import { WAKEFLOW_REQUIREMENT_PUBLICATION_REQUEST_SCHEMA } from "../../src/contracts/generated/entrypoints/wakeflow-requirement-publication-request.generated.js";
import { WAKEFLOW_TARGET_RESULT_IMPORT_REQUEST_SCHEMA } from "../../src/contracts/generated/entrypoints/wakeflow-target-result-import-request.generated.js";
import { WAKEFLOW_TARGET_TASK_PLANNING_REQUEST_SCHEMA } from "../../src/contracts/generated/entrypoints/wakeflow-target-task-planning-request.generated.js";
import { WAKEFLOW_TEST_REVIEW_DECISION_REQUEST_SCHEMA } from "../../src/contracts/generated/entrypoints/wakeflow-test-review-decision-request.generated.js";
import { resolveRequirementSectionAnchor } from "../../src/contracts/vocabulary/requirement-sections.js";
import { REQUIRED_REQUIREMENT_SECTIONS } from "../../src/contracts/vocabulary/requirement-sections.js";
import {
  RERUNNABLE_TEST_FAILURE_CLASSIFICATIONS,
  realEnvironmentCriteriaBlockers,
  TEST_CONTRACT_STEP_MAXIMUM,
} from "../../src/contracts/vocabulary/test-step-vocabulary.js";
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
import { parseMarkdownListItems } from "../../src/kernel/markdown-sections.js";
import { deriveNextProjection } from "../../src/kernel/next-projection.js";
import { acceptanceCriterionLabel } from "../../src/governance/ledger/requirement-acceptance.js";
import { parseWakeflowConfig } from "../../src/configuration/wakeflow-config.js";
import { claudeCodeWorkspaceHostResourceProfile } from "../../src/hosts/claude-code/wakeflow-workspace-host-resource-profile.js";
import { createWakeflowSupportMemoryAuthority } from "../../src/workspace/support/wakeflow-support-memory-authority.js";
import { createMinimalWakeflowConfig } from "../configuration/wakeflow-config.fixture.js";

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
const DIFFERENTIAL = "skills/wakeflow-test/references/differential-check.md";
const MEASURED = "skills/wakeflow-test/references/measured-check.md";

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
    // 1.4.13 J1 修正轮（独立评审 SHOULD-FIX 1）：服务已经是当前的 Controller 照这一段先 verify、对账；重新加载技能、
    // 从盘上重读参考排在它之前，两个宿主的渲染都一样。
    ok(
      indexOfRequired(
        rendered,
        "Order: this server first; once it is current, load the `wakeflow-controller` skill again and read again from disk the references you use, before you verify or write; then the published host assets, then the peer windows.",
      ) < repairFirst,
      "the reload comes before the reconcile",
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
  // 1.4.13 J1（H61）：续接的线程拿着更新前读的技能与参考，verify 之前先重新加载、重读。
  ok(
    indexOfRequired(
      codexUpdate,
      "Once status in the resumed chat shows the runtime artifact current, load the skill again and read the references you use again from disk",
    ) < indexOfRequired(codexUpdate, "then call `wakeflow_verify`"),
  );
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
      "inspect result to `self` only with `sessionProven: true`",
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
  // §13.188：引导会话靠 sessionProven 判定；1.4.13 批 T（H57 ②）：`self` 要证明、在 tmux 里、socket 相符三样
  // 同时成立（助手的 `self` 在外面拒 not-in-tmux、换 socket 拒 socket-mismatch），否则只引导。先讲两条分支，再讲收养。
  includesAll(
    bootstrap,
    [
      "read `sessionProven` and `insideTmux`",
      "`sessionProven: true` means this session's own session-start record exists",
      "Pipe your Controller window's inspect result to `self` only with `sessionProven: true`, `insideTmux: true` and matching `currentSocketName` and `session.socketName` (treat null as `default`)",
      "Otherwise, including `sessionProven: false` or `null`, this session only bootstraps and must never register itself or mark its pane",
      // 1.4.13 批 T 修正轮：助手只在里面新建会话时印 `switch`，不看 socket；别的 socket 上的客户端要用 attach。
      "give the user the exact command the helper printed - the helper's `switch` where it printed one and the user is inside tmux on the configured socket, otherwise preflight's `session.attach`, run in a terminal outside tmux -",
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
    "insideTmux alone does not decide who bootstraps",
  );
  ok(
    indexOfRequired(bootstrap, "to `self` only with") <
      indexOfRequired(bootstrap, "In that case `launch` the Controller window's own intent"),
    "the conditions for `self` come before the launch that replaces it",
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
      "do not start the workspace conversation until they are all there",
      // 1.4.11 B7b：助手只由 fresh-initialize 的 apply 写下，它的 preflight 在 apply 之后、开窗之前跑。
      "it runs a helper that only the fresh-initialize apply writes, so it runs after apply, at the start of the bootstrap",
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
  // 1.4.13 N（H64）：建与关工作树 pod 的 Controller 步骤归主 pod 的 Controller，写在 status 命令里，不在技能正文。
  ok(
    flat(source("commands/status.md")).includes(
      "Attribute Controller steps for creating or closing a worktree pod to the primary pod's Controller",
    ),
  );
  equal(
    flat(source("skills/wakeflow-controller/SKILL.md")).includes(
      "Attribute Controller steps for creating or closing a worktree pod",
    ),
    false,
  );
  // X31（§13.258 现场）：插件更新之后，长寿会话上下文里的技能是旧的；桌面上没有就地重启来提示重读，
  // 所以三条命令都写明"status 报出本会话没见过的制品版本时重新加载技能"。1.4.13 J1（H61）：同一版本号重建的制品只换
  // 了清单摘要，条件放宽到"版本号或清单摘要是新的"。
  for (const command of ["commands/next.md", "commands/pod.md", "commands/status.md"]) {
    const text = flat(source(command));
    ok(
      text.includes(
        "a `runtime.artifactVersion` or `runtime.artifactManifestDigest` new to this session",
      ),
      command,
    );
    ok(
      /the cop(?:y|ies) in your context predates? it|your copy predates the update/u.test(text),
      command,
    );
  }
  // 1.4.13 J1 修正轮（独立评审 SHOULD-FIX 3）：pod 命令的重读条件读 status，所以它也从 status 开始，不再先预览。
  const pod = flat(source("commands/pod.md"));
  ok(
    pod.includes(
      "Start with `wakeflow_status`, then call `wakeflow_pod` in preview, for the create or close intent the user asked for.",
    ),
  );
  equal(pod.includes("First tool call: `wakeflow_pod`"), false);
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
  // 1.4.13 N（H62，使用者裁决甲）：归档之后结果的 `next` 是工作区的下一步；归档仍是停点，汇报它、不去做。
  ok(
    next.includes(
      "a completion or cancellation was applied, by its own call or by a decision's `thenComplete`: report the `next` its result names and whose step it is, and do not start it",
    ),
  );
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
      // 预先批准的助手按角色收窄（V7 L14 F1；B7a 评审 M2）。
      "The window starts with `--allowedTools` for its role's Wakeflow tools and its part of the helper (all of it for the Controller, only the callback subcommand - `deliver` under tmux, `landing` under desktop sessions - for a Test or product window, none for Design)",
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
      // 推理强度随重开保留（1.4.11 在 tmux 上；重开时说出的是来源不是 configured 的每一项）。
      "under the tmux transport its mode and reasoning effort also come back when it is resumed",
      // 1.4.11 desktop 一轮（批 B9）量到了：启动时要的强度活不过 app 的接管（要的是 high，跑的是 medium）；1.4.13 第 S 批
      // （X40）起 Controller 在接管之后请 app 给它开出的会话设一次。不许诺保留、不说设过的一直有效；接管之后第一轮做完
      // 之前改的强度看不出来（修正轮，复审 2）。
      "Under desktop sessions the app drops the effort a launch passes, so after it takes a new session over the Controller asks the app once to set the effort chosen for that launch; an effort you change there before the session's first finished turn is not seen.",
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
      "桌面会话传输下 app 接管会话时会丢掉启动传的强度，所以 Controller 在接管之后请 app 给它开出的每个会话设一次这次启动选定的强度；你在那个会话做完第一轮之前改的强度，Wakeflow 看不出来。",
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
      "a green `+` after a window name means it is working, a red `?` means it stopped at a permission prompt (a question asked in the conversation shows no mark), nothing means idle",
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
      // 复审 S4 在取值表里的那一句（第二眼）：没有步骤时取启动印出的，更新之前的助手不印时取 inspect 的。
      "or the `afterTakeover.permissionMode` the launch printed where no step launched it, the inspect's `launchValues.permissionMode.used` when a helper from before the update printed none",
      "the user approves its card once per folder",
      "a configured `bypassPermissions` is set as `auto` there, which you tell the user in plain words",
      // 1.4.13 第 S 批（X40）：接管之后在模式与标题之间设一次强度；没有步骤时取印出的，再不然取同一次 inspect 的。
      "then its reasoning effort with the desktop `set_session_effort` tool to the `value` of the effort step, or the `afterTakeover.effort` the launch printed where no step launched it, else the same inspect's `launchValues.effort.used`",
      "this is done once, for a session you just launched and registered, never after a restore or an adoption",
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
      "its reasoning effort with the desktop `set_session_effort` tool to the `value` its effort step carries, and its title",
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
      // 1.4.11 B5（X39，门日志 §13.337）：宿主的时机不写成事实；下一轮服务仍然过期就请使用者归档、恢复再发消息。
      "an outdated server refuses writes (`runtime-artifact-outdated`), and a session's process may keep the old server for hours",
      "read `wakeflow_status` again on your next turn; when it still shows the runtime artifact outdated, ask the user in one sentence to archive this Controller session, restore it and message it",
      // 1.4.13 J1（H61）：恢复之后的 Controller 照这一句从"当前"直接走到 verify；中间先重新加载技能、重读参考。
      "Once status shows the runtime artifact current, load the skill again and read the references you use again from disk, then call `wakeflow_verify` and preview and apply reconcile",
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
      // 1.4.11 tmux 一轮（批 B8）：产品窗口只预先批准 `node <绝对路径> deliver *`（桌面是 `landing *`），
      // `cd <根> && node …` 的 `cd` 那段对不上规则；两种传输的助手调用都是一条命令、绝对路径、不 cd，从窗口所在的
      // 目录调用，规则在两段之前说一次（B8 评审 S2：桌面的 `landing` 同一个缺口）。
      "follow the permit's `hostAction.transport`. Either helper runs as one command, without `cd` or `&&`: in the Controller window, at the workspace root, as written; in a product or surface window, from where it is, with the path made absolute - the `--add-dir` workspace root joined to it. `tmux-session`: ",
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
      "the one command to get there (the helper's `switch` where it printed one and the user is inside tmux on the configured socket, otherwise preflight's `session.attach`, run in a terminal outside tmux)",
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
      "under desktop sessions a session's process may keep the old Wakeflow server for hours - when the Controller says its own is still outdated, archive the Controller session, restore it and send it a message, which restarts its process on the current artifact -",
    ),
  );
  ok(
    flat(update.zh ?? "").includes(
      "一个会话的进程可能几个小时都跑着旧的 Wakeflow 服务——Controller 说它自己的服务仍然过期时，把 Controller 会话归档、恢复，再给它发一条消息",
    ),
  );
  for (const text of [flat(update.en), flat(resume), flat(sourceAll(DESKTOP_REFERENCES))]) {
    equal(
      text.includes("quit and reopen"),
      false,
      "X20, X39: no step asks the user to quit and reopen the desktop app",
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
      "`hostAssets` reports, per host, whether the files Wakeflow published (on Claude Code the window helper of the workspace's transport and, under tmux, the status line) still have the artifact's bytes: `status`, `settings`, and in `companion` the helper that does not.",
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
      // 1.4.12 E3c（决定 16）：行带 app 的 state；needs_input 也许也包括侧边聊天里的提问——这是对宿主说明的读法，
      // 不是观察，桌面一轮之前写"也许"（复审 N9）；这一点 Wakeflow 的工具读不到。
      "and its `state` when the tool reports one (`needs_input` may also cover a question waiting in that session's side chat)",
      "The helper's `sessions` is only the process view",
      // 1.4.11（H18、L36）：设的是 inspect 步骤带的取值——配置的模式或重开的会话保留下来的更紧的模式；配置的
      // bypassPermissions 在桌面上设 auto 并告诉使用者。1.4.13 第 S 批（X40）：之后设一次强度，再设标题。
      "Right after each registration call the desktop `set_session_permission_mode` tool with the window's `desktop.sessionId` and the `value` its inspect step carries",
      "a configured `bypassPermissions` is set as `auto` here, which you tell the user in plain words",
      "right after registration you set the mode the inspect step carries (Step 1)",
      "on this transport you never set another session to `bypassPermissions`",
      "after the mode you set the effort the inspect step carries, once, with `set_session_effort` (Step 1), then the title",
      // X40：只对刚开出来、刚登记的会话做一次，交给使用者之前；恢复、认下、应用自己重启与重放的登记都不设；被打断的不补；
      // 应用没执行就说，不挡投递。
      "Next call the desktop `set_session_effort` tool with the same id and the `value` of the effort step - where no step launched it, the `afterTakeover.effort` that `launch` printed, else that inspect result's `launchValues.effort.used`",
      "Do it once, here, before the window is the user's: never after a restore, an adoption, the app's own restart or a `replayed` registration, and never later - a launch cut off before this call is not made up for.",
      "When the app does not perform it, say so and go on; it holds up no delivery.",
      "Say the effort a session runs at only from what `get_session` returns; naming the launch values that are not the configured ones is a separate sentence",
      // 1.4.11 desktop 一轮（批 B9）：使用者要求给一个正常的窗口换新会话时，判断是 none、没有步骤，也就没有那个
      // `value`；Controller 退回去设了配置的 auto，使用者选的手动模式没有保留（inspect 的 `launchValues` 写的是
      // 保留）。没有步骤时取 `launchValues.permissionMode.used`，更紧的模式不被配置的取值顶掉。接管之后的强度量到了：
      // app 不保留启动时要的那个（X40）。
      // 1.4.12 E3c（X41）：那个取值由助手从交给它的 inspect 结果里取出、印在启动结果里，参考说用印出的那一个。
      "Where the launch was not a step of the judgment - the user asked for a fresh session in a window that was fine, so inspect carries no step - the value is the `afterTakeover.permissionMode` that `launch` printed from the inspect result you piped into it;",
      // 复审 S4：更新之前的助手不印 `afterTakeover`；那时取 inspect 结果的 `launchValues.permissionMode.used`（保留
      // 更紧的模式，H21），不是配置的模式。
      "when `launch` printed no `afterTakeover` (a helper from before the update), the inspect result's `launchValues.permissionMode.used`. That value is the configured mode",
      "`afterTakeover.permissionMode` and `afterTakeover.effort` (the mode and the effort to set once the app took the session over, from the inspect result piped in)",
      // 1.4.12 E3c（L04 G1）：宿主工具出错或被拒不是"没有这个会话"——错误在宿主工具的结果里，Wakeflow 看不到，
      // 只有文字能说：不传 liveness，否则一次失败的调用被分成 absent，接着重开第二个会话、提前释放。
      "the tool errors or the host refuses it: no `liveness` at all, never `sessions: []` - without a session list nothing can call the session gone.",
      // 1.4.12 E3c（X32）：auto 模式下归档 / 恢复的第一次回答可能是"带上它引的标签再发一次"（§13.354），照做一次；
      // 不重试的只是拒绝。答复是 app 的，Wakeflow 的工具结果带不了它。
      // 1.4.13 批 T 修正轮：被拒的恢复不是被拒的归档——各自的出路分开说。
      "when it asks to be sent again with a label it quotes, send it once more that way. When the host refuses either call, do not retry it or look for another way. For a refused archive, ask the user to archive the session in the sidebar.",
      // 1.4.12 E3c（L04 C1）：助手的守卫只看得见在跑的进程，不是侧栏。
      "refuses `locator-live` while a process of the window's recorded desktop session still runs",
      "A refusal while the helper waits for the first turn carries `background` with whether it stopped that session; one after that stop (`desktop-resume-refused`, `desktop-session-start-missing`) carries the `handle` instead.",
      // 复审 N3：没停掉时那个后台会话可能还在跑——告诉使用者，不在它上面再开一个；结果与拒绝都一样（第二眼）。
      "When `background.stopped` is false, in the result as in a refusal, that session may still be running in the background: tell the user, who can stop or archive it in the app, and do not `launch` the window again on top of it.",
      // 1.4.12 E3c（决定 4）："开着的 pod 里不归档它的窗口"唯一的例外：检出已经没了，使用者同意过。复审 S3：两个
      // 请使用者的理由都算（持有落地工作的那一个在桌面上也是使用者同意之后关掉）。
      "The one exception is a window inspect judges `checkout-missing` with `ask-user` (`checkout-missing-window-open` or `checkout-missing-holding-work`): its checkout is already gone, so once the user agreed you archive it, inspect it with its observation and do the steps, which relaunch it.",
      "set it as it stands, never the configured mode in its place and never a mode you work out yourself",
      // 评审 S1：持有认领的窗口也是"正常的窗口"，`replace` 会被 `claim-held` 拒绝——先归档再启动就收不了场。
      "A fresh session the user asks for in a window that is fine and holds no claim (inspect's `claim`) takes the same five after they agree and you have archived the old one (`archive_session`); no step carries the mode or the effort then",
      "While the window holds a claim, `replace` is refused `claim-held`: tell the user it has work in progress and archive nothing.",
      "The app does not keep the reasoning effort the background session started with",
      // 评审 S2：Controller 读不到停止记录里的强度；它能读的是 app 的 `get_session`（没设过时不报这一项）。1.4.13 X40
      // 修正轮（复审 3）：与设的相同时也照 `get_session` 说；status 里没有强度。
      "Say the effort a session runs at only from what `get_session` reports for it, also when that matches what you set; where it reports none, say the app reported none.",
      "`wakeflow_status` keeps the configured and the reported model and permission mode side by side under the window's `session`; it holds no effort.",
      // 使用者 2026-12-01：使用者在窗口里主动改的东西（模型、权限模式）不影响任何事，只更新记录，非必要不提醒。
      // 启动时设一次；之后的不同是使用者的选择，不设回去，也不单独汇报；窗口真的停下来要权限时才是"需要注意"。
      "after step 3 of Step 1 those are the user's to change in that session",
      "Do not set it back and do not report it on its own",
      "If the window then stops at a permission prompt, the host says so (`attention: needed`) and item 4 applies",
      "**Mark** is `set_session_title` with the launch result's `window.name`, once, after a registration or a replace; a title the user changed later is theirs",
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
      "On this transport a session's process may keep the old server for hours, so do not wait for it to change",
      "When it still shows the runtime artifact outdated, ask the user, in one sentence, to archive this Controller session, restore it and then send it a message: that message restarts its process on the current artifact",
      "`wakeflow_verify` reports them as `windows-refresh-pending:<n>` on a passing gate",
      "You restart none of them and send none a message to clear the state",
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
      // 1.4.13 J1（H54）：`none` 的原因之一是落地之后有不是 Controller 发的提示；inspect 结果给出条数，问使用者时说出来。
      // 修正轮（独立评审 SHOULD-FIX 2）：只凭发送返回接受的落地、落地记录过期清掉时没有这个成员，有数才说数。
      "a prompt that was not yours reached that session since the landing: where the inspect result carries `sinceLanding.outsidePrompts`, it counts those and cannot say who sent one",
      "ask the user whether they spoke in that window, with the count when you have one",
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
      // 1.4.13 J1（X46 ④）：导入数到报告的 `reportedAt` 为止；宿主在后台命令结束之后自己开的一轮也算外来；
      // `unobserved` 的三种原因（没有落地记录、落地记录读不到、记录读不全）都是这一段没数到。
      "prompts submitted in the target session from the delivery's landing to the report",
      // 修正轮（独立评审 NIT 1）：推送按这个窗口记下的短句认，桌面助手 `ready` 时记下、不一定发了；时刻只列最早 16 个。
      "`nudgePrompts` matched a continue phrase recorded for this window, `outsidePrompts` are the rest (the host's own turn after a background command ended counts here too), with the times of the earliest 16; no content.",
      "`unobserved` means that stretch could not be counted, not zero",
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
        "Record `escalate` with classification `harness-defect` and `stepIds` naming those steps",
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
    attemptStepIds: null,
    completionQuiet: false,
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

/**
 * 1.4.11 B5（Design/Test 设计第 3、4 节与第 5 节，计划第 11、12 节，门日志 §13.338 的走查）：怎样检查在工作开始之前写进
 * 使用者确认的那一页。Design 在测试决策里给每条验收标准一条检查、按 `ac-N` 列出；Controller 照它写合同，出入写进
 * 包的上下文；Test 列出出入、记下环境与每步的耗时与次数，留一份查法清单；写错的一步的出路写全。下面各组钉的是规则：
 * 文字点名的数、成员、取值与拒绝码由代码给出（解析器、两份请求 Schema、摘要与评审的判定、替换合同的比较、选项的文字）。
 */
const TEST_PLANNING_SCHEMA: unknown = WAKEFLOW_TARGET_TASK_PLANNING_REQUEST_SCHEMA;
const IMPORT_REQUEST_SCHEMA: unknown = WAKEFLOW_TARGET_RESULT_IMPORT_REQUEST_SCHEMA;
const HARNESS_INVENTORY = "harnesses/inventory.md";
/** 最小配置里的 Test 面（`topology.supportSurfaces` 里 capability 为 test 的那一项）。 */
function minimalTestSurface() {
  const config = parseWakeflowConfig(createMinimalWakeflowConfig());
  const surface = config.topology.supportSurfaces.find((entry) => entry.capability === "test");
  if (surface === undefined) throw new Error("the minimal config has no Test surface");
  return { config, surface };
}

type AdmissionStep = Parameters<typeof deriveTestDecisionBlockers>[1]["steps"][number];

function admissionStep(
  stepId: string,
  verdict: "pass" | "fail",
  classification: "harness-defect" | "needs-decision" | "product-defect" | null,
): AdmissionStep {
  return {
    stepId,
    given: "given",
    when: "when",
    expected: "expected",
    observed: "observed",
    evidence: null,
    verdict,
    failure:
      classification === null
        ? null
        : { classification, likelyOwner: "test", recommendedAction: "Expect three rows." },
    baseline: null,
  };
}

function contractStep(stepId: string, given: string) {
  return {
    stepId,
    given,
    when: "when",
    // biome-ignore lint/suspicious/noThenProperty: Given/When/Then 合同步骤字段（§13.85 D1）
    then: "then",
    requirementRef: { recordDigest: "sha256:record", itemId: `ac-${stepId.slice(3)}` },
  };
}

test("1.4.11 B5：Design 把每条标准的检查写在测试决策里、按 ac-N 列出而不写在标准下面，度量检查事先写明次数与判法，真实环境写明环境；20 条与摘要的两个上限取自代码；大的结果排成一串包", () => {
  const reference = flat(source(REQUIREMENT_PACKAGE));
  includesAll(
    reference,
    [
      "Give every acceptance criterion one check, as a top-level item of this section that starts with the criterion's `ac-N`",
      "what is observed, how (the command or the action, taken from the code facts you read) and against what",
      "Write the checks here and never under the criterion: a line indented under a criterion becomes part of that criterion's text (a bullet from the content column on - three spaces under `1. `, two under `- `; indented less it is a criterion of its own), which the user confirms and nobody may change afterwards",
      "the check states, before anything is run, what is measured and how, how many runs are taken and how the verdict is read from them",
      "A miss is a miss: it is not washed out by running again until a run passes",
      "where the steps run, and whether the dependencies are installed there and who installs them",
      "how data is prepared, and what is reset between attempts and how",
      "what else uses the same checkout or resource while the steps run",
      "about how long each step takes",
      "Write each check so Test can follow it as given / when / then",
      `holds \`${HARNESS_INVENTORY}\`, read it first`,
      "the Test surface - the entry of `topology.supportSurfaces` in `wakeflow.config.json` whose `capability` is `test`, its `path` relative to the workspace root",
      "the Controller hands it to the target as the anchor's probe, and the target runs what its checkout can run before its first edit and after its last commit",
      "A supplement numbers its criteria from `ac-1` again and writes their checks in its own testing decision",
      "Recommend `real-environment` when the change has runtime behavior or behavior across repositories",
      "stage it as a chain: the package for now, and the later ones published parked with their triggers",
      "How large the result is, the user decides; do not enlarge a requirement on your own",
    ],
    "design reference",
  );
  // 文字列出的三种模式就是发布请求认的那三种。
  const modes = schemaNode(
    WAKEFLOW_REQUIREMENT_PUBLICATION_REQUEST_SCHEMA,
    "$defs",
    "testingDecision",
    "properties",
    "mode",
    "enum",
  ) as readonly string[];
  deepEqual(modes, ["controller-only", "real-environment", "not-applicable"]);
  ok(
    reference.includes(
      `**Testing decision.** The mode - \`${modes[0]}\` or \`${modes[1]}\` (\`${modes[2]}\` is the research package's mode and no other type's) - and how each criterion is checked.`,
    ),
  );

  // 缩进在标准下面的行并进那一条：发布与规划读标准用的是同一个解析器。
  const criteria = parseMarkdownListItems(
    "1. The export lists every row.\n   - check: run the export and count the rows\n2. A viewer sees no download button.",
    "ac",
  );
  deepEqual(
    criteria.map((item) => item.itemId),
    ["ac-1", "ac-2"],
  );
  ok(criteria[0]?.text.includes("check: run the export and count the rows"));
  // 文字里的例子：测试决策一节的每个顶层条目都以它的 ac-N 开头（度量工具按这个开头数检查）。
  for (const rendered of [
    renderClaudeCodeAgentText(source(REQUIREMENT_PACKAGE), "en"),
    renderCodexAgentText(source(REQUIREMENT_PACKAGE), "en"),
  ]) {
    const example = /```text\n(## Testing decision\n[\s\S]*?)```/u.exec(rendered)?.[1];
    ok(example !== undefined, "the reference shows a testing decision with its checks");
    const checks = parseMarkdownListItems(example ?? "", "item");
    deepEqual(
      checks.map((check) => /^(ac-[1-9][0-9]*):/u.exec(check.text)?.[1]),
      ["ac-1", "ac-2"],
    );
  }

  // 20 条：一条标准恰好一步，步骤至多这么多（规划请求的 Schema）。
  const maximumSteps = schemaNode(
    TEST_PLANNING_SCHEMA,
    "$defs",
    "testContractRequest",
    "properties",
    "steps",
    "maxItems",
  );
  equal(maximumSteps, TEST_CONTRACT_STEP_MAXIMUM);
  // 超了的包在预览就被挡住（1.4.11 的代码改动），阻塞项就是发布预览与续接共用的那一个。
  equal(
    realEnvironmentCriteriaBlockers(TEST_CONTRACT_STEP_MAXIMUM + 1)[0],
    `real-environment-criteria-exceeded:${TEST_CONTRACT_STEP_MAXIMUM + 1}:${TEST_CONTRACT_STEP_MAXIMUM}`,
  );
  includesAll(
    reference,
    [
      `A real-environment package holds at most ${maximumSteps} acceptance criteria: its test contract carries exactly one step per criterion and at most ${maximumSteps} steps, so preview blocks a larger one (\`real-environment-criteria-exceeded:<count>:${maximumSteps}\`) and it cannot be confirmed`,
      "Split the result into a chain of packages, or choose `controller-only`",
      `A supplement's criteria join its Demand's: when they would take the Demand past ${maximumSteps}, the continuation that attaches the supplement is refused with the same reason, and preview cannot see that total`,
      "publish that work as a requirement of its own, parked until the Demand completes",
    ],
    "design reference",
  );
  // 补充包的 landing 文档必须有测试决策：它的标准的检查写在那里。
  ok(REQUIRED_REQUIREMENT_SECTIONS.supplement.landing.includes("testing-decision"));
  // 文字指的配置项真在配置里：Test 面是 capability 为 test 的支撑面，带相对路径。
  equal(typeof minimalTestSurface().surface.path, "string");

  // 摘要的两个上限与两个阻塞码：截过的一节与超了的合计都挡住预览。
  ok(
    reference.includes(
      `Each section of the summary holds at most ${SUMMARY_SECTION_MAXIMUM.toLocaleString("en-US")} code points, and the whole summary at most ${SUMMARY_TOTAL_MAXIMUM.toLocaleString("en-US")}`,
    ),
  );
  const requirementPath = parsePortableResourcePath("requirement.md");
  const summarySection = (anchor: string, length: number) => ({
    path: requirementPath,
    anchor,
    heading: anchor,
    text: "x".repeat(length),
  });
  const cut = boundSummarySections([summarySection("goal", SUMMARY_SECTION_MAXIMUM + 1)], "");
  deepEqual(cut.blockers, [`summary-section-truncated:${requirementPath}#goal`]);
  ok(cut.sections[0]?.text.endsWith("…"));
  const sectionCount = Math.floor(SUMMARY_TOTAL_MAXIMUM / SUMMARY_SECTION_MAXIMUM) + 1;
  const over = boundSummarySections(
    Array.from({ length: sectionCount }, (_value, index) =>
      summarySection(`s${index}`, SUMMARY_SECTION_MAXIMUM),
    ),
    "",
  );
  deepEqual(over.blockers, ["summary-total-exceeded"]);
  ok(
    reference.includes(
      'A longer section is cut and ends with "…" (`summary-section-truncated:<path>#<anchor>`), and a longer whole is `summary-total-exceeded`: either one blocks the preview, which then returns no `planDigest`, so nothing can be confirmed or published until you shorten the package or split it',
    ),
  );

  const design = flat(source(DESIGN));
  includesAll(
    design,
    [
      "the testing decision gives every criterion one check under its `ac-N`",
      "A summary section cut short, or a summary over its total, is such a blocker: shorten the package or split it - a cut page is never confirmed",
      "A result larger than one package is not a stop: stage it as a chain - the package for now, the later ones published parked with their triggers",
      `So is a real-environment package with more than ${TEST_CONTRACT_STEP_MAXIMUM} acceptance criteria: split the result into a chain of packages`,
    ],
    DESIGN,
  );
  // 被取代的停点：范围超出一个包不再是停下来的理由。
  equal(design.includes("when the scope would need more than one package"), false);
});

test("1.4.11 B5：Controller 照使用者确认的测试决策写合同——每一步引用它的检查、出入写进 confirmedContext 由 Test 列出，度量检查的次数与判法不动；探针引用而不抄写；成员与取值在规划请求里", () => {
  for (const rendered of [claude(DELIVERY), codex(DELIVERY)]) {
    includesAll(
      rendered,
      [
        "Write the steps from the testing decisions the user confirmed: each step is the check its criterion has under the same `ac-N` in the testing decision of the criterion's own package",
        "or for a supplement's criterion (`<requirementId>/ac-N`) that supplement's landing document, which you then select in `selectedAuthorityMemberRefs` beside the requirement's so Test's reading order lists both",
        "Say so in its `given`",
        "put the command into the anchor's probe, or the citation of the testing decision's check when it lists one",
        "a measured check keeps its number of runs and its verdict rule",
        "`setupPolicy: fresh-per-attempt` when each attempt starts from a reset",
        "put the target's run before its first edit, as its report gives it, into the `confirmedContext`",
        "write the step as it has to be and put each departure with its reason into the `confirmedContext`",
        "Test compares the contract with the testing decision and lists every departure it finds in its report's `risks`",
        "the probe cites it (\"the testing decision's check for ac-3\", naming the package for a supplement's criterion) instead of copying it",
        "Re-testing after remediation, or after the user chose to replace the test contract: a retest package",
      ],
      DELIVERY,
    );
  }
  ok(
    schemaNode(
      TEST_PLANNING_SCHEMA,
      "$defs",
      "testTaskPackageRequest",
      "properties",
      "confirmedContext",
    ) !== undefined,
  );
  ok(
    (
      schemaNode(
        TEST_PLANNING_SCHEMA,
        "$defs",
        "testContractRequest",
        "properties",
        "setupPolicy",
        "enum",
      ) as readonly string[]
    ).includes("fresh-per-attempt"),
  );
  ok(
    schemaNode(TEST_PLANNING_SCHEMA, "$defs", "testContractStepRequest", "properties", "given") !==
      undefined,
  );
  ok(
    schemaNode(
      TEST_PLANNING_SCHEMA,
      "$defs",
      "testTaskPackageRequest",
      "properties",
      "selectedAuthorityMemberRefs",
    ) !== undefined,
  );
  // 一个补充包的标准在合同与覆盖里写作 `<requirementId>/ac-N`，与文字一致。
  equal(
    acceptanceCriterionLabel("requirement_22222222-2222-4222-8222-222222222222", "ac-1"),
    "requirement_22222222-2222-4222-8222-222222222222/ac-1",
  );
  // 目标那一侧：探针也可以是测试决策里那条检查的引用，目标照着它跑。
  ok(
    flat(source(CRAFT)).includes(
      "an anchor's probe is the command, or names the testing decision's check for its criterion, which you then run as far as your checkout can",
    ),
  );
});

test("1.4.11 B5：评审参考把出路写全——再跑还是走出路、needs-decision 也走、使用者看到什么、没有尝试时照旧意味着什么、替换只改点名的步骤；码与说法取自判定、替换合同的比较与选项的文字", () => {
  for (const review of [claude(REVIEW), codex(REVIEW)]) {
    includesAll(
      review,
      [
        "escalate with `product-defect`, which authorizes remediation on the affected implementation targets in the same commit, with `needs-decision` for what only the user can settle, or with `harness-defect` for a step that is itself wrong",
        "When a step or the harness that ran it is wrong - the step's expected value, method or setup contradicts the criterion or the code facts, or Test's own harness failed it",
        "another attempt when a corrected run of the same frozen step could pass, the way out when the step's text must change, as for every other failed step no rerun settles: one Test classed `needs-decision` or `out-of-scope`, and one `flaky` a second attempt in a row (its rerun is refused as `flaky-repeat:<id>`)",
        "writes `replace-test-contract`, whose `impact` gives Test's recommended action for each named step (one line each, cut when long), and `keep-test-contract`, whose `impact` says whether a rerun remains",
        "Put both options to the user with their `impact`, as the unit shows them, and record the answer's `chosenOption` as the exact token",
        "an answer without one is refused",
        "every other step stays word for word (`contract-step-changed:<id>`)",
        "with no rerun left, the only ways on are another escalation or cancelling the Demand",
        // 1.4.11 的代码改动：续接并入补充包时数总条目。
        `as is one taking a real-environment Demand past ${TEST_CONTRACT_STEP_MAXIMUM} criteria (\`real-environment-criteria-exceeded\`)`,
      ],
      "review reference",
    );
    // 评审 M8：升级只说产品缺陷一种的旧句子不再出现。
    equal(review.includes("escalate with a product defect, which authorizes"), false);
  }
  const review = claude(REVIEW);
  // needs-decision 再跑不了，却能点名；通过的步骤点不了；同一结果里有产品缺陷先走缺陷修复。
  equal(RERUNNABLE_TEST_FAILURE_CLASSIFICATIONS.includes("needs-decision"), false);
  ok(RERUNNABLE_TEST_FAILURE_CLASSIFICATIONS.includes("harness-defect"));
  const view = (steps: readonly AdmissionStep[]) => ({
    outcome: "completed" as const,
    targetCompletion: { status: "pending" as const },
    steps,
    attemptStepIds: null,
    completionQuiet: false,
    attemptCount: 1,
    maxAttempts: 2,
    previouslyFlakyStepIds: [],
    resumed: false,
  });
  const escalate = (stepIds: readonly string[]) => ({
    decision: "escalate" as const,
    escalation: { classification: "harness-defect" as const, stepIds, userDecision: {} },
  });
  deepEqual(
    deriveTestDecisionBlockers(
      escalate(["ts-1"]),
      view([admissionStep("ts-1", "fail", "needs-decision")]),
    ),
    [],
  );
  const blockers = deriveTestDecisionBlockers(
    escalate(["ts-2"]),
    view([admissionStep("ts-1", "fail", "product-defect"), admissionStep("ts-2", "pass", null)]),
  );
  deepEqual(blockers, ["harness-step:ts-2", "harness-product-defect:ts-1"]);
  for (const blocker of blockers) {
    ok(review.includes(`\`${blocker.replace(/ts-[0-9]+$/u, "<id>")}\``), blocker);
  }
  // 替换合同：没点名的一步改了被拒，点名的一步可以改。
  deepEqual(
    deriveContractReplacementStepBlockers(
      [contractStep("ts-1", "a"), contractStep("ts-2", "b")],
      [contractStep("ts-1", "changed"), contractStep("ts-2", "changed")],
      ["ts-1"],
    ),
    ["contract-step-changed:ts-2"],
  );
  // "照旧"在没有尝试时说的就是 Wakeflow 写进选项里的那句；换合同的选项一行一条 Test 的原话。
  const [replace, keep] = testContractDecisionOptions({
    language: "en",
    namedSteps: [{ stepId: "ts-1", criterion: "ac-1", recommendedAction: "Expect three rows." }],
    rerunAdmissible: false,
    attemptCount: 2,
    maxAttempts: 2,
  });
  ok(keep.impact.includes("the only ways on are another escalation or cancelling the Demand"));
  ok(replace.impact.includes("ts-1 (ac-1): Expect three rows."));
  // "一行一条、长了就截"：建议动作里的换行并成一行，过长的以省略号截断（Test 的文字因此叫它把改正后的步骤写在前面）。
  const [long] = testContractDecisionOptions({
    language: "en",
    namedSteps: [
      { stepId: "ts-1", criterion: "ac-1", recommendedAction: `Fix it.\n${"x".repeat(5_000)}` },
    ],
    rerunAdmissible: true,
    attemptCount: 1,
    maxAttempts: 2,
  });
  const line = long.impact.split("\n").find((entry) => entry.startsWith("ts-1 (ac-1): ")) ?? "";
  ok(line.startsWith("ts-1 (ac-1): Fix it. x"), line.slice(0, 40));
  ok(line.endsWith("…") && line.length < 5_000);
});

test("1.4.11 B5：Test 列出合同与确认过的检查的出入、记下环境事实与每步的耗时与次数，度量步骤不靠重跑，查不出差别的步骤照实报通过；harness-defect 以标准为准；查法清单在 harnesses/ 下，Design 读同一份", () => {
  for (const skill of [claude(TEST), codex(TEST)]) {
    includesAll(
      skill,
      [
        "Find that check by the step's criterion - its requirement and its `ac-N` (`references/test-execution.md`) - whether the step cites it or not",
        "list in the report's risks every place where a step differs from its confirmed check, or that its criterion has none",
        "with the wall time and the number of runs",
        "A measured step takes the number of runs and the verdict rule its check states; never run it again to turn a miss into a pass",
        `and the inventory \`${HARNESS_INVENTORY}\` of the harnesses you keep there`,
        "every step that would also pass on the code before the change",
      ],
      TEST,
    );
  }
  for (const execution of [claude(TEST_EXECUTION), codex(TEST_EXECUTION)]) {
    includesAll(
      execution,
      [
        "Every difference - another command, another expected value, a setup the check does not name, a part of the check the step leaves out - goes into the report's risks",
        "Write down the environment facts as you find them: which environment, how it was reset, which commit each repository stands at, whether its dependencies are installed and by whom, what else uses the same checkout or resource while you run, and what is real and what is a stand-in",
        "Write the wall time and the number of runs into the step's observation",
        "Never run it again to turn a miss into a pass, and never report the best run alone",
        "Report it as passed when it passed",
        "add a line to the risks saying that the step does not tell the change apart",
        "the step, or the harness or setup you ran it with, is wrong: the step's expected value, method or setup contradicts its criterion or the code facts (the criterion is the authority, not the step), or your own harness or setup did not do what the step says",
        "Say in `recommendedAction` which part is wrong and what the corrected step or harness should be",
        // 补充包的标准：检查按需求与 ac-N 一起认，写在补充包自己的 landing 里；没有检查时照实说。
        "A check is identified by the step's criterion - its requirement and its `ac-N`, both in the step's `requirementRef`",
        "A supplement package numbers its criteria afresh from ac-1: for one of them (`<requirementId>/ac-N`; the step's `requirementRef` carries that package's record digest) the check is in the testing decision of the supplement's own landing document, which the task package selects as an authority member beside the requirement's",
        "one that cites nothing is compared with the check under its criterion just the same",
        "when the testing decision has no check under that criterion, say that the step had no confirmed check to compare against",
        // 评审 M2 的四条与 S3：做不了的一步、没写次数的度量、改动前的版本、需要决定的一步。
        "is reported with that step as `blocked`, never worked around: `harness-defect` when the contract's own setup forbids what the step needs (its text has to change), `environment` when someone outside the contract must provide it",
        "When the check states neither, say so in the risks, with how many runs you took and how you read them",
        "Run the code before the change yourself only when the contract says how to bring that revision up in the environment and a step names it",
        "Say in `recommendedAction` what the decision is and how the step would read after it",
        "A failed `harness-defect` step whose text must change, or any failed `needs-decision` step, is not rerun",
        "who reads your `recommendedAction` for each named step - joined into one line and shortened when long, so put the corrected step first - and may replace the contract",
        "another attempt when a corrected run of this same step could pass",
        "the criterion is ambiguous, or two instructions conflict",
        `Keep \`${HARNESS_INVENTORY}\` under the Test surface`,
        "It is not state - Wakeflow neither reads nor checks it",
      ],
      TEST_EXECUTION,
    );
    // 旧的 harness-defect 定义（"测错了东西、基线过期"）被以标准为准的那一条取代。
    equal(execution.includes("it tests the wrong thing, its baseline is stale"), false);
  }
  // 文字点名的成员真在导入请求里。
  ok(
    schemaNode(IMPORT_REQUEST_SCHEMA, "$defs", "testReportContent", "properties", "risks") !==
      undefined,
  );
  ok(schemaNode(IMPORT_REQUEST_SCHEMA, "$defs", "step", "properties", "observed") !== undefined);
  deepEqual(schemaNode(IMPORT_REQUEST_SCHEMA, "$defs", "failure", "required"), [
    "classification",
    "likelyOwner",
    "recommendedAction",
  ]);
  // 步骤引用的验收条目带记录摘要与条目号：文字说的"按需求与 ac-N 一起认"就是这两个成员。
  deepEqual(schemaNode(TEST_PLANNING_SCHEMA, "$defs", "requirementRef", "required"), [
    "recordDigest",
    "sectionAnchor",
    "itemId",
  ]);
  // Test 自己的 harness 资源是支撑面记忆允许写的（照代码渲染出的 Test 面记忆）；Design 读同一份清单。
  const { config, surface } = minimalTestSurface();
  ok(
    createWakeflowSupportMemoryAuthority(
      config,
      claudeCodeWorkspaceHostResourceProfile,
      surface.surfaceId,
    ).body.includes("explicitly Test-owned harness or fixture assets"),
  );
  ok(flat(source(REQUIREMENT_PACKAGE)).includes(`\`${HARNESS_INVENTORY}\``));
});

test("1.4.11 B5（X39）：desktop 上更新之后不把宿主的时机写成事实——下一轮仍过期就请使用者归档、恢复再发消息，投递时看同伴的规则不动；看一个窗口只读那一个会话；tmux 服务没了时 README 指回 init", () => {
  const flow = claude(DESKTOP_FLOW);
  includesAll(
    section(flow, PLUGIN_UPDATE_HEADING),
    [
      "a session's process may keep the old server for hours",
      "read `wakeflow_status` again on your next turn",
      "ask the user, in one sentence, to archive this Controller session, restore it and then send it a message",
      "that process may live for hours",
      "If status still shows it outdated after that message, tell the user and write nothing until it changes",
      // 1.4.13 J1（H61）：恢复的 Controller 从"当前"直接走到了 verify；中间先重新加载技能、从盘上重读参考。
      "Once status shows the runtime artifact current, load the `wakeflow-controller` skill again and read again from disk the references you are about to use - the copies in your context predate the update - then call `wakeflow_verify`",
      // 同伴窗口在投递时才看的那条规则原样留着。
      "Only when it is there, run `sessions`: when its process is still listed, tell the user and, with their authorization, archive and unarchive that session so the delivery starts a fresh process",
    ],
    DESKTOP_FLOW,
  );
  const update = CLAUDE_CODE_AGENT_TEXT_PLACEHOLDERS.pluginUpdateSteps;
  for (const text of [
    flat(sourceAll(DESKTOP_REFERENCES)),
    flat(CLAUDE_CODE_AGENT_TEXT_PLACEHOLDERS.windowResume.en),
    flat(update.en),
    flat(update.zh ?? ""),
  ]) {
    for (const stale of ["few turns", "half an hour", "几个回合"]) {
      equal(text.includes(stale), false, `a host timing stated as fact: ${stale}`);
    }
  }
  ok(
    flow.includes(
      "A listing of the whole sidebar also shows sessions that are not this workspace's: to look at one window, read that one session by its desktop id and never take the whole listing",
    ),
  );
  // 服务过期时 `next` 归使用者的那一种宿主，说的是使用者重启什么。
  for (const rendered of [claude(WINDOWS), codex(WINDOWS)]) {
    ok(
      rendered.includes(
        "`user` where only the user can restart it - the application on Codex, the session (archived and restored) on Claude Code under desktop sessions",
      ),
    );
  }
  ok(
    claude("commands/status.md").includes(
      "`user` under desktop sessions, where the user archives and restores the Controller session",
    ),
  );
  ok(
    flat(CLAUDE_CODE_AGENT_TEXT_PLACEHOLDERS.windowResume.en).includes(
      "still outdated after that, tell the user and write nothing until it changes",
    ),
  );

  const trust = CLAUDE_CODE_AGENT_TEXT_PLACEHOLDERS.hostTrustSteps;
  ok(
    flat(trust.en).includes(
      "When it is gone - after a restart of the machine, say - start `claude` in the workspace directory and run `/wakeflow:init`: that session checks the workspace and brings the windows back on their own conversations",
    ),
  );
  ok(
    flat(trust.zh ?? "").includes(
      "执行 `/wakeflow:init`：这个会话检查工作区，把窗口在它们各自原来的对话上接回来",
    ),
  );
  // "attach 命令与以前相同"：助手的 resume 新建 tmux 会话时打印的就是那一条。
  ok(
    /resumed: true,[\s\S]*?\.\.\.\(opened\.exists \? \{\} : sessionHandover\(context, opened\.sessionName\)\)/u.test(
      CLAUDE_CODE_TMUX_ASSET_CONTENT,
    ),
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
      {
        decision: "blocked",
        independentChecks: [{ outcome: "passed", stepIds: ["ts-9"] }],
      },
      {
        outcome: "blocked",
        targetCompletion: { status: "pending" },
        steps: [],
        attemptStepIds: null,
        completionQuiet: false,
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
      // 续接过的 Demand 每次收尾只数上一次收尾之后的回答（1.4.12 批 E2a），问题也按收尾问。
      "When `attention.answersRecorded` is not zero, end that report with one question, once per closing, about the answers recorded since the last closing",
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

/**
 * 1.4.13 V1（设计说明 v1-forms-decisions.md 第 2 节；补充裁决 2026-12-14：形式是 Test 技能的参考文件）：两种验证
 * 形式由步骤点名、Test 照参考去读；允许的技能在第一步之前读，读不到的记 blocked / environment，清单之外的写进风险；
 * 克隆产品仓库是读不是写；连续两步同因就停让位于合同（H59 ④）；相对度量的分母是 Test 自己交替跑出的基线。
 */
test("1.4.13 V1：验证形式是 Test 技能的参考、由步骤点名而不进 allowedSkills；允许的技能先读、读不到记 environment；克隆是读；合同的停止条件盖过连续两步同因；相对度量以 Test 自己的基线为准", () => {
  const forms = "`references/differential-check.md` or `references/measured-check.md`";
  for (const skill of [claude(TEST), codex(TEST)]) {
    includesAll(
      skill,
      [
        `for a step that names a verification form, that form's reference - ${forms}`,
        "Cloning a product repository into `fixtures/` reads it and changes nothing under it; never add a worktree to one",
        "Stopping after two steps in a row with the same cause is the default for a contract that says nothing about it",
        "follow the contract, and say so in the risks",
      ],
      TEST,
    );
  }
  for (const execution of [claude(TEST_EXECUTION), codex(TEST_EXECUTION)]) {
    includesAll(
      execution,
      [
        "Read first, before the setup: every skill the contract's allowed skills name",
        `that form's reference (${forms})`,
        "is reported with every step that uses it as `blocked`, class `environment`",
        "A skill the contract does not list is not forbidden; when a step needs one, say so in the risks",
        "the source being Wakeflow, plugin, Test surface or workspace - never a path",
        "A step that names the measured check follows `references/measured-check.md` instead",
      ],
      TEST_EXECUTION,
    );
  }
  for (const rendered of [claude(DELIVERY), codex(DELIVERY)]) {
    includesAll(
      rendered,
      [
        "`skills/wakeflow-test/references/differential-check.md` or `skills/wakeflow-test/references/measured-check.md`",
        "it never goes into `allowedSkills`",
        "every commit of the work under test - the accepted implementation results the package is tested against list them",
        "as `delivery-prompt-capacity` with the measured length and the limit in `details.blocker`",
      ],
      DELIVERY,
    );
  }
  // 文字说形式不进 allowedSkills：那一项只收技能入口的路径，参考的路径本来就过不了 Schema。
  const skillPath = new RegExp(
    String(schemaNode(TEST_PLANNING_SCHEMA, "$defs", "skillPath", "pattern")),
    "u",
  );
  ok(skillPath.test("skills/wakeflow-test/SKILL.md"));
  equal(skillPath.test("skills/wakeflow-test/references/differential-check.md"), false);
  const design = flat(source(REQUIREMENT_PACKAGE));
  includesAll(
    design,
    [
      "With real-environment testing, a check whose threshold is relative to the code before the change names the measured check below, and its base is Test's own runs of the code before the change, alternating with the landing's",
      "*Verification forms* (real-environment)",
      "which Test reads at the code before the change",
    ],
    REQUIREMENT_PACKAGE,
  );
  // 被取代的口径只在 controller-only 下还成立：真实环境里相对度量不再以目标自己改动之前的测量为准。
  equal(
    design.split("the target's own measurement in the same session before its first edit").length,
    2,
  );
  ok(
    design.includes(
      "With `controller-only` testing, the code before the change is the target's own measurement in the same session before its first edit",
    ),
  );
});

/**
 * 1.4.13 V1 修正轮（v1-fix-brief.md 十项）：提交清单短了基线就晚了——产品窗口列全部提交、规划按
 * `commitExpectation` 要求提交并补齐早轮的提交与基线运行的版本、Test 拿基线运行的版本核对基线；基线取“清单外、
 * 是某个清单内提交父提交的那一个”（合并的两个父提交都在清单里时也对）；`file://` 只拿到所克隆检出的引用够得着的；
 * 克隆里约束 Test 的是基线克隆的说明文件，度量也从基线克隆取验证入口；读不到的形式记名字；原始输出按摘要绑到
 * 记录；Design 的相对度量分两种测试模式说。
 */
test("1.4.13 V1 修正轮：短提交清单由基线运行的版本拦下；基线按父提交取；克隆、说明文件、验证入口、原始输出与测试模式各说到位", () => {
  includesAll(
    flat(source(CRAFT)),
    [
      "The result's `commits` lists every commit of this task's work that is in the landing, not the tip alone",
      "a rework's result lists the earlier rounds' commits with its own",
    ],
    CRAFT,
  );
  for (const rendered of [claude(DELIVERY), codex(DELIVERY)]) {
    includesAll(
      rendered,
      [
        "For a differential step, and for a measured one whose rule is relative to the code before the change, Test runs that code itself",
        "when a reworked target's last result leaves its earlier rounds out, add them from the earlier result",
        "the revision its baseline run was taken at, which Test checks the base against",
        "plan the implementation packages with `commitExpectation` `commit`",
      ],
      DELIVERY,
    );
  }
  // 文字点名的字段与取值是规划请求里真有的。
  deepEqual(
    schemaNode(
      TEST_PLANNING_SCHEMA,
      "$defs",
      "implementationTaskPackageRequest",
      "properties",
      "commitExpectation",
      "enum",
    ),
    ["commit", "leave-uncommitted"],
  );
  const differential = flat(source(DIFFERENTIAL));
  includesAll(
    differential,
    [
      "copies only what the refs of the checkout you name reach - its branches, tags and its own `HEAD`",
      "the base is the one commit outside the list that is a parent of a listed commit",
      "the context has to change when a commit is missing from it, or the check has to when the history holds no such range",
      "A baseline revision the context gives never chooses the base, but each must be the base or one of the listed commits",
      "Unless the context says whose they are, record the step `blocked`, class `harness-defect`, naming the revision, the base and those commits",
      "The two lists are the step's rule, and this form reads them one way",
      "inputs: <count>, their digests in <file> sha256:<digest of that file>",
      "give each raw output file's name with its sha256 in the step's file",
    ],
    DIFFERENTIAL,
  );
  equal(
    differential.includes("neither does the revision a target's own baseline run names"),
    false,
  );
  equal(differential.includes("- **The rule.**"), false);
  ok(
    flat(source(MEASURED)).includes(
      "the entry comes from the base clone for every side, the landing's included",
    ),
  );
  for (const skill of [claude(TEST), codex(TEST)]) {
    ok(skill.includes("the repository's file that binds you is the base clone's"), TEST);
  }
  ok(
    flat(source(TEST_EXECUTION)).includes(
      "for one you could not read, its name and that it could not be read",
    ),
  );
  const design = flat(source(REQUIREMENT_PACKAGE));
  ok(design.includes("an absolute measured check runs where the check says"));
  equal(design.includes("Both run in Test's own clones"), false);
});

test("1.4.13 批 T：初始化选目录、报告文字、工作区语言、桌面标题与找回归档会话、空闲进程与检出的那几句在出厂文本里", () => {
  // H56（使用者裁决 2）：首次选目录时就照配置收的范围选，走不到两种初始化拒绝。
  ok(
    claude(FIRST_RUN).includes(
      "For either owner, allow at most one leading `../` and include `instructionManagement` (`owner-managed` or `managed-block`) exactly when ownership is `external-owned`. Write `Design` or `../Design`, without a leading `./` or a trailing slash.",
    ),
  );
  // H58（使用者裁决 4）：验证条目与导入请求共用文字定义的同一条规则。
  for (const rendered of renderedForBothHosts(CRAFT)) {
    ok(
      rendered.includes(
        "No leading or trailing whitespace and no control characters except line feeds inside the text: when you quote tab-separated output, put spaces for the tabs.",
      ),
    );
  }
  // H59 ②（使用者裁决 5）：Controller 与产品窗口（Test 窗口必读这份技能）对使用者说工作区的语言。
  const language =
    "Reply to the user in the workspace language (`config.language` in `wakeflow_status`) until they write in another.";
  for (const file of [CONTROLLER, TARGET]) {
    for (const rendered of renderedForBothHosts(file)) ok(rendered.includes(language), file);
  }
  ok(section(claude(CONTROLLER), "## What you must return to the user").includes(language));
  ok(source(TEST).includes("Read the target skill first."));
  // H65 ①（修正轮）：标题是启动步骤的最后一步，照步骤设一次，侧栏看着对也设；工作树段同一个名词。
  includesAll(
    claude(DESKTOP_FLOW),
    [
      "Then the title: after `launch` and either `register` or `replace`, the last step sets it once to the launch result's `window.name` (no pod prefix) with `set_session_title` - do it also when the sidebar already looks right.",
    ],
    "desktop flow",
  );
  ok(
    flat(CLAUDE_CODE_AGENT_TEXT_PLACEHOLDERS.worktreeLaunch.en).includes(
      "titled with the launch result's `window.name`",
    ),
  );
  // I28 ①：归档的会话从 Your library 的 Code 标签、下拉选 Archived 找回；路线在流程的更新段与两份 README 各写一次。
  const flow = claude(DESKTOP_FLOW);
  includesAll(
    flow,
    [
      // 修正轮：重启时被拒的恢复单独一句（T17 的找回句单独也满足上一条，所以这一条要整句）。
      'For a restart, have them restore the archived session from Your library → Code → Archived (see "After a plugin update" below), then continue from the observation.',
      'restore it from Your library → Code → Archived (see "After a plugin update" below)',
      "To restore a session, hover over a heading in the session list, click the group and sort icon and choose View all. On Your library, open Code, select Archived from the drop-down and restore the session.",
    ],
    "desktop flow",
  );
  ok(section(flow, PLUGIN_UPDATE_HEADING).includes("select Archived from the drop-down"));
  equal(flow.includes("archived list"), false);
  equal(flow.includes("compare the sidebar title"), false);
  ok(
    claude("README.md").includes(
      "To restart it, hover over a session list heading, click the group and sort icon, choose View all, then select Archived from the drop-down on the Code tab of Your library and restore the session.",
    ),
  );
  ok(
    flat(claude("README.zh-CN.md", "zh")).includes(
      "要再打开它：把鼠标停在会话列表的一个标题上，点分组与排序的图标，选“View all”，在“Your library”页面的“Code”标签里把下拉选成“Archived”，从那里恢复。",
    ),
  );
  equal(flat(claude("README.zh-CN.md", "zh")).includes("（并恢复）"), false);
  // X46 ①至③：空闲进程成批结束、归档可能不再留结束记录、pod 的检出由关闭 pod 的步骤删。
  includesAll(
    claude(DESKTOP),
    [
      "the app can end idle processes in batches (`session-end` with reason `other`) while sessions stay in the sidebar and can resume when opened (even without a prompt) or on the next message.",
      "If the process has already ended, `archive_session` may produce no new `session-end` record.",
      "The app lists a pod checkout as the session's own worktree (`worktreeName` and `worktreePath` in `get_session`); archiving the session did not remove the checkout where this was observed, so the pod's close steps still remove it.",
    ],
    "desktop transport",
  );
});
