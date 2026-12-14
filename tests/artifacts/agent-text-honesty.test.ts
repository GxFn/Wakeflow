import { deepEqual, equal, ok } from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";

import { DELIVERY_REQUIRED_SKILLS } from "../../src/capabilities/delivery/decide.js";
import { WAKEFLOW_ROLE_TOOL_ACCESS } from "../../src/contracts/vocabulary/wakeflow-role-tool-access.js";
import { WAKEFLOW_PUBLIC_TOOLS } from "../../src/entrypoints/wakeflow-public-mcp-catalog.js";
import {
  CLAUDE_CODE_AGENT_TEXT_PLACEHOLDERS,
  renderClaudeCodeAgentText,
} from "../../src/hosts/claude-code/claude-code-agent-text-profile.js";
import { CLAUDE_CODE_DESKTOP_ASSET_CONTENT } from "../../src/hosts/claude-code/claude-code-desktop-asset.js";
import { CLAUDE_CODE_TMUX_ASSET_CONTENT } from "../../src/hosts/claude-code/claude-code-tmux-asset.js";
import {
  CODEX_AGENT_TEXT_COMMANDS_INCLUDED,
  CODEX_AGENT_TEXT_PLACEHOLDERS,
  renderCodexAgentText,
} from "../../src/hosts/codex/codex-agent-text-profile.js";

/**
 * 级别 5（制品与发布）：agent 面文本的诚实性门（gate-log §13.99 D4、D5、D7）。
 *
 * 文本是唯一没有编译器的公共面：工具一改名它就静默说谎，重写前 31 个记号里有 22 个点名的
 * 工具已经不存在。本文件把说谎变成红灯——正向白名单、反向覆盖、退役词汇、技能路径闭合、
 * 命令闭合五条（D4），主流程每一步的唯一归属（D5），以及体积上限（D7）。
 *
 * 纯文件读取加两个常量导入：没有夹具、没有网络、不跑构建。宿主取值表也一并纳入前两条
 * 检查——占位符渲染出来的句子同样是出厂文本，里面点名假工具一样是说谎。R3（W18）再加一条：
 * Codex 不发 slash 命令，它渲染出的文本与取值表不得点名 `/wakeflow:…`。
 */

const AGENT_TEXT_ROOT = path.join(process.cwd(), "assets", "agent-text");
/** 代码里点名技能名的另一处入口表（Design 与 Test 的支撑面记忆）。 */
const SUPPORT_MEMORY_AUTHORITY_SOURCE = path.join(
  process.cwd(),
  "src",
  "workspace",
  "support",
  "wakeflow-support-memory-authority.ts",
);

const SKILLS_PREFIX = "skills/";
const COMMANDS_PREFIX = "commands/";

/** 最长记号匹配：`wakeflow_pod_open` 整体被取出，不会被 `wakeflow_pod` 放行。 */
const TOOL_TOKEN_PATTERN = /wakeflow_[a-z_]+/gu;
const SKILL_NAME_PATTERN = /`wakeflow-([a-z]+)`/gu;

/**
 * 退役词汇（D4 c）：只收已经消失的工具名、对象名与操作词。仍在册的操作词一律不进表——
 * `inspect` 是 `wakeflow_register_window_binding` 与 `wakeflow_pod` 今天的操作，列进去会与
 * "每个工具都要被教到"直接相撞。匹配带字母边界，`review pack` 因此不会误伤 `review package`。
 */
const RETIRED_VOCABULARY: readonly string[] = Object.freeze([
  "operation=group",
  "operation=target-preview",
  "dispatch group",
  "review pack",
  "TODO row",
  "window lease",
  "next work",
  "keep-live",
  "unattended",
]);

// 1.4 第 4 段（gate-log §13.266，用户 2026-11-18：预算可以酌情放宽，不为压行数损害语义）：200 → 210。
// Controller 技能点名快速 Demand 的两行放不进 200 行。
// 1.4.11 批 B7b（2026-12-06，同一条裁决，维护者 2026-12-05 批的一步）：210 → 220。B7a 之后 Controller 技能正好
// 210 行，故障规则为挤进去被折成约 105 字符一行、参考文件名去了 `references/` 前缀；这一批把那一段折回约 78
// 字符、补回前缀（多 3 行），并加了中途严格校验报出的是未完成的门、不是故障（多 4 行）与工具服务起不来时去哪里
// 看 Node 那一行（多 2 行），实测 220 行。
const MAXIMUM_SKILL_LINES = 220;
// 1.4.9（2026-12-01，同一条裁决：按一步放宽）：12 KiB → 12.5 KiB。Controller 技能原来是 12,269 字节；现场一轮里
// Controller 主动提了一句某个窗口的权限模式与配置不同，"那是使用者的选择、不改回去、不主动提"这一句只有写在
// 每个流程都读的技能正文里才管用，放不进剩下的 19 字节。
// 1.4.11 批 B7b（2026-12-06，同一条裁决，维护者 2026-12-05 批的一步）：12.5 KiB → 13 KiB。Controller 技能原来是
// 12,798 字节（离上限 2 字节）；补回故障规则里的前缀与折行、未完成的门那两句、工具服务起不来时看 Node 的那一句，
// 实测 13,293 字节。
// 1.4.12 批 E3a（2026-12-08，同一条裁决：用户 2026-11-18，按一步放宽，不为压字数损害语义）：13 KiB → 13,568
// 字节，一步 256 字节。Controller 技能原来是 13,312 字节（正在上限上）；认领那一步改说预览只在非主 pod 时说出
// pod（主 pod 与认不出调用者的宿主上预览不带 pod），并补回 `on it`，实测 13,328 字节。
// 1.4.13 批 N 修正轮（2026-12-14，同一条裁决：按一步放宽）：13,568 → 13,824 字节，一步 256 字节。Controller 技能原来
// 是 13,419 字节；归档是停点（Step 11 的末句只在 Demand 没归档时接着走、Step 12 的一句连 thenComplete 的归档也停）
// 必须写在共用的技能里，因为 Codex 的制品不带命令，实测 13,597 字节。
const MAXIMUM_SKILL_BYTES = 13 * 1024 + 512;
const MAXIMUM_DESCRIPTION_CHARACTERS = 1024;
// 1.4.8 第 4 批（2026-11-30，同一条裁决：按一步放宽，不为压行数损害语义）：400 → 450。评审参考在第 4 批
// 前一半之后是 399 行；后一半加了收尾汇报怎样列出"需要你看的"、那一句收尾的询问、读仓库的 REVIEW.md 与
// "不是这次改动引入的问题不作为返工理由"，实测 440 行。
// 1.4.11 批 B4（2026-12-02，计划第 4 节批过的那一步）：450 → 470。评审参考原来是 449 行；写错的测试步骤的出路
// （escalate{harness-defect}、两个记号、替换合同的规则）是 Controller 用上它的最少一段，加了 13 行，实测 462 行。
// 1.4.11 批 B7b（2026-12-06，同一条裁决：按一步放宽）：470 → 480。评审参考原来正好 470 行；接受不看结果的标签、
// 范围内每一步都要有记录，复测第一轮每一步都跑，合同替换能点名的步骤多了 out-of-scope 与连续第二次的 flaky，归档
// 汇报按仓库点名分支与提交、说明什么都没推送，实测 475 行。
// 1.4.12 批 E1b（2026-12-07，维护者决定 19 批的一步）：480 → 490。评审参考原来是 475 行；一步的三种状态与一次尝试
// 的工作集（各状态由哪个调用接着走，预算用尽而有未决的步骤时使用者只能取消）、产品缺陷之后的复测什么都不沿用、
// 只有 harness-defect 的升级带 stepIds（escalation-steps-unexpected）、选项照单元给出的交给使用者与对不上选项的
// 回答再问一次，实测 490 行（换合同那一段重复三种状态的半句删掉了，上限不再放宽）。
const MAXIMUM_REFERENCE_LINES = 490;
// 1.4.9（2026-12-01，同一条裁决：按一步放宽）：40 → 45。状态命令原来正好 40 行；这一版让它点名搁置的需求包与
// 各自的触发条件，并写明窗口的模型与权限模式与配置不同是使用者的选择、不汇报，实测 43 行。
// 1.4.13 N（同一条裁决，一步）：45 → 50。状态命令与 `next` 命令都正好 45 行；状态命令写明动作列表说的是整个工作区、
// 建与关工作树 pod 的 Controller 步骤归主 pod 的 Controller（H64），实测 48 行；`next` 命令的停点加归档之后的 `next`（H62）。
const MAXIMUM_COMMAND_LINES = 50;

interface SourceFile {
  readonly path: string;
  readonly text: string;
}

function collectSources(root: string): readonly Readonly<SourceFile>[] {
  const files: SourceFile[] = [];
  const pending: string[] = [""];
  while (pending.length > 0) {
    const directory = pending.pop() ?? "";
    for (const entry of readdirSync(path.join(root, directory), { withFileTypes: true })) {
      // 与构建器同一条规则：隐藏项不是出厂文本，不进检查面。
      if (entry.name.startsWith(".")) continue;
      const relative = directory === "" ? entry.name : `${directory}/${entry.name}`;
      if (entry.isDirectory()) {
        pending.push(relative);
        continue;
      }
      files.push({ path: relative, text: readFileSync(path.join(root, relative), "utf8") });
    }
  }
  files.sort((left, right) => (left.path < right.path ? -1 : left.path > right.path ? 1 : 0));
  return Object.freeze(files);
}

const SOURCES = collectSources(AGENT_TEXT_ROOT);

/** 两个宿主取值表里的全部文本：渲染后它们就是出厂文本的一部分。 */
const HOST_VALUE_TEXTS: readonly string[] = Object.freeze(
  [
    ...Object.values(CODEX_AGENT_TEXT_PLACEHOLDERS),
    ...Object.values(CLAUDE_CODE_AGENT_TEXT_PLACEHOLDERS),
  ].flatMap((value) => (value.zh === undefined ? [value.en] : [value.en, value.zh])),
);

const CATALOG_TOOL_NAMES: readonly string[] = Object.freeze(
  WAKEFLOW_PUBLIC_TOOLS.map((tool) => tool.name),
);

function toolTokens(text: string): readonly string[] {
  return [...text.matchAll(TOOL_TOKEN_PATTERN)].map((match) => match[0]);
}

function sourcesUnder(prefix: string): readonly Readonly<SourceFile>[] {
  return SOURCES.filter((source) => source.path.startsWith(prefix));
}

function skillDirectoryOf(relative: string): string {
  return relative.slice(SKILLS_PREFIX.length).split("/")[0] ?? "";
}

function skillNames(): readonly string[] {
  return [...new Set(sourcesUnder(SKILLS_PREFIX).map((source) => skillDirectoryOf(source.path)))]
    .sort()
    .filter((name) => name.length > 0);
}

/** 一份技能教到的工具：它的 `SKILL.md` 与它的 references 正文的并集。 */
function skillTokens(skill: string): ReadonlySet<string> {
  const tokens = new Set<string>();
  for (const source of sourcesUnder(`${SKILLS_PREFIX}${skill}/`)) {
    for (const token of toolTokens(source.text)) tokens.add(token);
  }
  return tokens;
}

function lineCount(text: string): number {
  const lines = text.split("\n");
  return text.endsWith("\n") ? lines.length - 1 : lines.length;
}

function frontmatterDescription(text: string): string {
  const match = /^---\n([\s\S]*?)\n---\n/u.exec(text);
  ok(match !== null, "SKILL.md must open with one frontmatter block");
  return /\ndescription:([^\n]*)/u.exec(`\n${match?.[1] ?? ""}`)?.[1]?.trim() ?? "";
}

test("源目录与宿主取值表点名的每个工具都在公共目录里（D4 a：最长记号匹配的正向白名单）", () => {
  const admitted = new Set(CATALOG_TOOL_NAMES);
  for (const source of SOURCES) {
    for (const token of toolTokens(source.text)) {
      ok(admitted.has(token), `${source.path} names a tool that does not exist: ${token}`);
    }
  }
  for (const value of HOST_VALUE_TEXTS) {
    for (const token of toolTokens(value)) {
      ok(admitted.has(token), `a host value names a tool that does not exist: ${token}`);
    }
  }
});

test("公共目录的 21 个工具每一个都至少被一份技能教到（D4 b：反向覆盖，无人教的工具清零）", () => {
  const taught = new Set<string>();
  for (const source of sourcesUnder(SKILLS_PREFIX)) {
    for (const token of toolTokens(source.text)) taught.add(token);
  }
  equal(CATALOG_TOOL_NAMES.length, 21);
  deepEqual([...taught].sort(), [...CATALOG_TOOL_NAMES].sort());
});

test("退役词汇不出现在任何源文件或宿主取值里（D4 c：黑名单只收已消失的词）", () => {
  for (const phrase of RETIRED_VOCABULARY) {
    const pattern = new RegExp(
      `(?<![A-Za-z])${phrase.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&")}(?![A-Za-z])`,
      "iu",
    );
    for (const source of SOURCES) {
      equal(pattern.test(source.text), false, `${source.path} keeps retired vocabulary: ${phrase}`);
    }
    for (const value of HOST_VALUE_TEXTS) {
      equal(pattern.test(value), false, `a host value keeps retired vocabulary: ${phrase}`);
    }
  }
});

/**
 * R3（W18）：Codex 不随制品发货命令（`CODEX_AGENT_TEXT_COMMANDS_INCLUDED` 为假），教用户敲
 * `/wakeflow:status` 或 `/wakeflow:next` 就是教一条不存在的命令。按 Codex 渲染每一份出厂文本，
 * 连同它的取值表，都不得出现 `/wakeflow:`；commands/ 目录只在宿主发货命令时才进检查面。
 */
test("Codex 渲染出的全部出厂文本与取值表都不含 `/wakeflow:`（R3，W18：该宿主不发 slash 命令）", () => {
  const slashCommand = /\/wakeflow:/u;
  for (const source of SOURCES) {
    if (!CODEX_AGENT_TEXT_COMMANDS_INCLUDED && source.path.startsWith(COMMANDS_PREFIX)) continue;
    const language = source.path.endsWith(".zh-CN.md") ? "zh" : "en";
    equal(
      slashCommand.test(renderCodexAgentText(source.text, language)),
      false,
      `${source.path} rendered for Codex names a slash command`,
    );
  }
  for (const [key, value] of Object.entries(CODEX_AGENT_TEXT_PLACEHOLDERS)) {
    for (const text of value.zh === undefined ? [value.en] : [value.en, value.zh]) {
      equal(slashCommand.test(text), false, `Codex host value ${key} names a slash command`);
    }
  }
});

/**
 * M3：评审决定的名字是封闭的——实现决定 accept、rework、blocked、escalate，测试决定 accept、
 * request-another-attempt、escalate。需求总览与发货的参考曾经写过一个不存在的 `redesign` 决定，
 * 真实的 Controller 照着去找，工具当然拒绝。发货文本里不得再出现它（或别的像决定名的旧词）。
 */
const RETIRED_DECISION_NAMES: readonly string[] = Object.freeze(["redesign", "re-design"]);

test("发货文本与宿主取值里没有不存在的评审决定名（open-items M3）", () => {
  for (const source of SOURCES) {
    for (const name of RETIRED_DECISION_NAMES) {
      equal(
        source.text.toLowerCase().includes(name),
        false,
        `${source.path} names the decision ${name}, which no review schema admits`,
      );
    }
  }
});

/**
 * E4：Codex 制品里的 Claude 专属词汇。两个宿主共用同一份源文本，Claude Code 才有的东西——tmux 会话与 pane、
 * 助手脚本、`.claude/` 下的设置与 worktree、状态栏、`/login`、`claude --…` 命令行——只要出现在 Codex 渲染
 * 出的文本里，所在的那一段就必须点名 Claude Code：读的人（Codex 的 Controller，或 Codex 的用户）要能看出
 * 这一段说的不是自己的宿主。登记时 README 里有一句不带限定的 "attach to tmux" 原样进了 Codex 制品；
 * 那之后逐处补了限定，这里把它变成门，新写的段落漏了限定就失败。段落按空行分。
 */
const CLAUDE_ONLY_VOCABULARY =
  /tmux|\bpanes?\b|\/login\b|status-?line|desktop\.mjs|\.claude\/|claude --|--resume\b/iu;
const NAMES_CLAUDE_CODE = /Claude\s+Code|claude-code/u;

test("Codex 渲染出的文本里，带 Claude 专属词汇的每一段都点名 Claude Code（open-items E4）", () => {
  let paragraphsWithVocabulary = 0;
  const unqualified: string[] = [];
  for (const source of SOURCES) {
    if (!CODEX_AGENT_TEXT_COMMANDS_INCLUDED && source.path.startsWith(COMMANDS_PREFIX)) continue;
    // 第一行标了只随别的宿主发出的文件（桌面传输的参考）不进 Codex 制品。
    const hosts = /^<!-- wakeflow-hosts: ([^>]*?) -->/u.exec(source.text)?.[1];
    if (hosts !== undefined && !hosts.split(", ").includes("codex")) continue;
    const language = source.path.endsWith(".zh-CN.md") ? "zh" : "en";
    for (const paragraph of renderCodexAgentText(source.text, language).split(/\n[ \t]*\n/u)) {
      if (!CLAUDE_ONLY_VOCABULARY.test(paragraph)) continue;
      paragraphsWithVocabulary += 1;
      if (NAMES_CLAUDE_CODE.test(paragraph)) continue;
      const line = paragraph.split("\n").find((entry) => CLAUDE_ONLY_VOCABULARY.test(entry)) ?? "";
      unqualified.push(`${source.path}: ${line.trim().slice(0, 120)}`);
    }
  }
  // 扫描确实看到了这些段落（源文本改了写法、正则不再命中时这里会先失败）。
  ok(
    paragraphsWithVocabulary >= 10,
    `paragraphs with Claude-only vocabulary: ${paragraphsWithVocabulary}`,
  );
  deepEqual(unqualified, []);
});

/**
 * 项目专有词（复审 M5，旧 validate.mjs 的 project-token 扫描）：发货文本是通用产品文本，不能带测试程序、
 * 测试工作区或本机目录的名字。只收已经在现场出现过的词。
 */
const PROJECT_SPECIFIC_TOKENS: readonly string[] = Object.freeze([
  "Alembic",
  "AFAPI",
  "WakeflowTestWorkspace",
  "WakeWorkspace",
  "CodexPlugin",
]);

test("发货文本与宿主取值里没有项目专有词（M5：旧版 project-token 扫描的对应物）", () => {
  for (const token of PROJECT_SPECIFIC_TOKENS) {
    const pattern = new RegExp(`(?<![A-Za-z])${token}`, "u");
    for (const source of SOURCES) {
      equal(
        pattern.test(source.text),
        false,
        `${source.path} names a project-specific token: ${token}`,
      );
    }
    for (const value of HOST_VALUE_TEXTS) {
      equal(pattern.test(value), false, `a host value names a project-specific token: ${token}`);
    }
  }
});

test("代码点名的技能路径都存在，源目录里也没有孤儿技能（D4 d：技能路径闭合）", () => {
  const present = new Set(SOURCES.map((source) => source.path));
  const referenced = new Set<string>();
  for (const paths of Object.values(DELIVERY_REQUIRED_SKILLS)) {
    for (const relative of paths) {
      ok(present.has(relative), `code names a skill path that does not exist: ${relative}`);
      referenced.add(skillDirectoryOf(relative));
    }
  }
  const entryTexts = [
    readFileSync(SUPPORT_MEMORY_AUTHORITY_SOURCE, "utf8"),
    ...sourcesUnder(COMMANDS_PREFIX).map((source) => source.text),
  ];
  for (const text of entryTexts) {
    for (const match of text.matchAll(SKILL_NAME_PATTERN)) referenced.add(`wakeflow-${match[1]}`);
  }
  for (const skill of referenced) {
    ok(present.has(`${SKILLS_PREFIX}${skill}/SKILL.md`), `entry names a missing skill: ${skill}`);
  }
  deepEqual(
    skillNames().filter((skill) => !referenced.has(skill)),
    [],
  );
});

test("命令不引入它所指技能之外的工具（D4 e：命令闭合）", () => {
  const commands = sourcesUnder(COMMANDS_PREFIX);
  equal(commands.length, 5);
  for (const command of commands) {
    const skill = /Load the `wakeflow-([a-z]+)` skill/u.exec(command.text)?.[1];
    ok(skill !== undefined, `${command.path} must name the skill it points at`);
    const taught = skillTokens(`wakeflow-${skill ?? ""}`);
    for (const token of toolTokens(command.text)) {
      ok(taught.has(token), `${command.path} names ${token}, which its skill does not teach`);
    }
  }
});

/**
 * 主流程 0 到 13 步的唯一归属（D5），表取自需求总览 §3 的那张表。第 6 步只点名
 * `wakeflow_plan_target_task`：实现任务包与测试任务包由同一件工具追加，§3 旧行里的
 * `plan_test_card` 不在公共目录里。第 9 步是唯一被两份技能共同拥有的一步。
 */
const STEP_OWNERSHIP: readonly Readonly<{
  step: number;
  skills: readonly string[];
  tools: readonly string[];
}>[] = Object.freeze([
  { step: 0, skills: ["wakeflow-controller"], tools: ["wakeflow_maintain_workspace"] },
  { step: 1, skills: ["wakeflow-controller"], tools: ["wakeflow_register_window_binding"] },
  { step: 2, skills: ["wakeflow-design"], tools: [] },
  { step: 3, skills: ["wakeflow-design"], tools: ["wakeflow_publish_requirement"] },
  { step: 4, skills: ["wakeflow-design"], tools: ["wakeflow_publish_requirement"] },
  {
    step: 5,
    skills: ["wakeflow-controller"],
    tools: ["wakeflow_inspect_board", "wakeflow_create_demand"],
  },
  { step: 6, skills: ["wakeflow-controller"], tools: ["wakeflow_plan_target_task"] },
  { step: 7, skills: ["wakeflow-controller"], tools: ["wakeflow_prepare_delivery"] },
  { step: 8, skills: ["wakeflow-controller"], tools: ["wakeflow_record_delivery_outcome"] },
  {
    step: 9,
    skills: ["wakeflow-target", "wakeflow-test"],
    tools: ["wakeflow_import_target_result"],
  },
  { step: 10, skills: ["wakeflow-controller"], tools: ["wakeflow_inspect_target_result_review"] },
  {
    step: 11,
    skills: ["wakeflow-controller"],
    tools: [
      "wakeflow_record_implementation_review_decision",
      "wakeflow_record_test_review_decision",
    ],
  },
  { step: 12, skills: ["wakeflow-controller"], tools: ["wakeflow_complete_demand"] },
  { step: 13, skills: ["wakeflow-controller"], tools: ["wakeflow_pod"] },
]);

test("主流程每一步都有唯一 owner 技能，且该技能点名该步的工具（D5：步到工具的归属表）", () => {
  deepEqual(
    STEP_OWNERSHIP.map((entry) => entry.step),
    Array.from({ length: 14 }, (_value, index) => index),
  );
  const owned = new Map<string, number[]>();
  for (const entry of STEP_OWNERSHIP) {
    for (const skill of entry.skills) {
      owned.set(skill, [...(owned.get(skill) ?? []), entry.step]);
      const taught = skillTokens(skill);
      for (const tool of entry.tools) {
        ok(taught.has(tool), `${skill} owns step ${entry.step} but never names ${tool}`);
      }
    }
  }
  deepEqual(Object.fromEntries(owned), {
    "wakeflow-controller": [0, 1, 5, 6, 7, 8, 10, 11, 12, 13],
    "wakeflow-design": [2, 3, 4],
    "wakeflow-target": [9],
    "wakeflow-test": [9],
  });
});

test("每份技能、reference 与命令都在行数、字节与 description 上限内（D7：体积与优先级预算）", () => {
  for (const source of SOURCES) {
    const lines = lineCount(source.text);
    const bytes = Buffer.byteLength(source.text, "utf8");
    if (source.path.endsWith("/SKILL.md")) {
      ok(lines <= MAXIMUM_SKILL_LINES, `${source.path} has ${lines} lines`);
      ok(bytes <= MAXIMUM_SKILL_BYTES, `${source.path} has ${bytes} bytes`);
      const description = frontmatterDescription(source.text);
      ok(description.length > 0, `${source.path} must carry one description`);
      ok(
        description.length <= MAXIMUM_DESCRIPTION_CHARACTERS,
        `${source.path} description has ${description.length} characters`,
      );
      continue;
    }
    if (source.path.includes("/references/")) {
      ok(lines <= MAXIMUM_REFERENCE_LINES, `${source.path} has ${lines} lines`);
      continue;
    }
    if (source.path.startsWith(COMMANDS_PREFIX)) {
      ok(lines <= MAXIMUM_COMMAND_LINES, `${source.path} has ${lines} lines`);
    }
  }
});

/**
 * 技能面闭合（§13.126，对齐第五轮移植自旧实现的 skill-surface 测试）：frontmatter 只有 name 与
 * description，每份 reference 都被自己的 SKILL.md 点名，技能文本点名的每份 reference 都存在。
 * 一份没人读的 reference 与一句指向不存在文件的话，都是文本在说谎。
 */
const REFERENCE_MENTION_PATTERN = /`references\/([a-z0-9-]+\.md)`/gu;

test("每份 SKILL.md 的 frontmatter 恰好是 name 与 description，且 name 等于目录名", () => {
  for (const skill of skillNames()) {
    const source = SOURCES.find((entry) => entry.path === `${SKILLS_PREFIX}${skill}/SKILL.md`);
    ok(source !== undefined, `${skill} must carry a SKILL.md`);
    const match = /^---\n([\s\S]*?)\n---\n/u.exec(source?.text ?? "");
    ok(match !== null, `${skill}/SKILL.md must open with one frontmatter block`);
    const keys = (match?.[1] ?? "")
      .split("\n")
      .filter((line) => line.trim().length > 0)
      .map((line) => line.slice(0, line.indexOf(":")).trim());
    deepEqual([...keys].sort(), ["description", "name"], `${skill}/SKILL.md frontmatter keys`);
    equal(/^name:\s*(.*)$/mu.exec(match?.[1] ?? "")?.[1]?.trim(), skill);
  }
});

test("每份 reference 都被自己的 SKILL.md 点名，技能文本点名的 reference 都存在（链接闭合，无孤儿）", () => {
  for (const skill of skillNames()) {
    const prefix = `${SKILLS_PREFIX}${skill}/`;
    const files = sourcesUnder(prefix);
    const references = files
      .filter((source) => source.path.startsWith(`${prefix}references/`))
      .map((source) => source.path.slice(`${prefix}references/`.length));
    const present = new Set(references);
    const entry = files.find((source) => source.path === `${prefix}SKILL.md`);
    const mentionedByEntry = new Set(
      [...(entry?.text ?? "").matchAll(REFERENCE_MENTION_PATTERN)].map((match) => match[1] ?? ""),
    );
    for (const reference of references) {
      ok(mentionedByEntry.has(reference), `${skill}/SKILL.md never names references/${reference}`);
    }
    for (const source of files) {
      for (const match of source.text.matchAll(REFERENCE_MENTION_PATTERN)) {
        ok(present.has(match[1] ?? ""), `${source.path} names a missing reference: ${match[0]}`);
      }
    }
  }
});

/**
 * 1.4.13 V1：Controller 在测试步骤的 `when` 里写验证形式参考的完整路径（`skills/<技能>/references/<文件>.md`），
 * Test 照它去读。上面的链接闭合只认相对本技能写的 `references/…`，看不到完整路径；这里要求文字里每个反引号内的
 * 完整技能路径都是源目录里真有的文件。
 */
const FULL_SKILL_PATH_PATTERN =
  /`(skills\/[a-z0-9-]+\/(?:SKILL\.md|references\/[a-z0-9-]+\.md))`/gu;

test("文字点名的完整技能路径都存在（1.4.13 V1：步骤点名的验证形式参考）", () => {
  const present = new Set(SOURCES.map((source) => source.path));
  const named: string[] = [];
  for (const source of SOURCES) {
    for (const match of source.text.matchAll(FULL_SKILL_PATH_PATTERN)) {
      const relative = match[1] ?? "";
      named.push(relative);
      ok(present.has(relative), `${source.path} names a missing skill path: ${relative}`);
    }
  }
  // 扫描确实看到了规划参考点名的两份形式参考（写法改了、正则不再命中时这里先失败）。
  for (const form of ["differential-check.md", "measured-check.md"]) {
    ok(named.includes(`skills/wakeflow-test/references/${form}`), form);
  }
});

test("源目录恰好是四份技能、五个命令与两份 README，且只有中文 README 用中文（D3、D6）", () => {
  deepEqual(skillNames(), [
    "wakeflow-controller",
    "wakeflow-design",
    "wakeflow-target",
    "wakeflow-test",
  ]);
  deepEqual(
    sourcesUnder(COMMANDS_PREFIX).map((source) => source.path),
    [
      "commands/init.md",
      "commands/next.md",
      "commands/pod.md",
      "commands/quick.md",
      "commands/status.md",
    ],
  );
  for (const source of SOURCES) {
    if (source.path === "README.zh-CN.md") continue;
    equal(/[一-鿿]/u.test(source.text), false, `${source.path} must be English only (D6)`);
  }
});

test("角色工具归属表与技能正文点名的工具逐一相同，且每个名字都在公共目录里（ADR-0020 决定 3，F2，§13.168）", () => {
  // Design 技能 ↔ design 角色，Target 技能 ↔ 产品窗口，Test 技能 ↔ test 角色；Controller 不收窄，不在表里。
  const skillOfRole = {
    design: "wakeflow-design",
    product: "wakeflow-target",
    test: "wakeflow-test",
  } as const;
  for (const [role, skill] of Object.entries(skillOfRole) as readonly (readonly [
    keyof typeof skillOfRole,
    string,
  ])[]) {
    const expected = [...skillTokens(skill)].sort();
    deepEqual([...WAKEFLOW_ROLE_TOOL_ACCESS[role]].sort(), expected, `${role} ↔ ${skill}`);
    for (const tool of WAKEFLOW_ROLE_TOOL_ACCESS[role]) ok(CATALOG_TOOL_NAMES.includes(tool), tool);
  }
});

/** I4：渲染后的 Controller 技能按宿主各有预算——宿主取值表的膨胀在这里被抓住，源预算（D7）管不到它。 */
// 1.4 第 4 段（同上）：14 KiB → 15 KiB；实测 Claude Code 渲染后 14,571 字节。词数上限不动。
// 1.4.1 段 1b：2,200 → 2,300 词。"被打断的 Demand 事务怎么找到出口"那一段进了技能正文之后，Claude Code
// 渲染实测 2,215 词；按 2026-11-18 的裁决以一个写明的步长放宽，不为凑数删掉指路的话（清单 8.3 第十一件）。
// 1.4.10 批 5：15 KiB → 15.5 KiB。技能正文多了两句——等投递时给自己设一次性的唤醒、窗口出了状况就带观察去 inspect
// 并照返回的步骤做——Claude Code 渲染实测 15,472 字节；按 2026-11-18 的裁决以一个写明的步长放宽。
// 1.4.11 批 B7a（评审 N7）：2,300 → 2,350 词。故障规则多了一句——verify 的 local-layout 门点名对账步骤时去对账，不停在
// 故障上（分离仓库留下的登记文件让每次读登记都失败，出路只在这里）——Claude Code 渲染实测 2,312 词；按 2026-11-18 的
// 裁决以一个写明的步长放宽。
// 1.4.11 批 B7b（2026-12-06，同一条裁决，与源预算同一批的一步）：15.5 KiB → 16 KiB，2,350 → 2,450 词。补回故障规则
// 里的前缀、未完成的门那两句、工具服务起不来时看 Node 的那一句，Claude Code 渲染从 15,646 字节、2,331 词到实测
// 16,141 字节、2,411 词（Codex 14,082 字节、2,151 词）。
// 1.4.13 批 N 修正轮（2026-12-14，同一条裁决，与源预算同一批的一步）：16 KiB → 16.5 KiB，2,450 → 2,500 词。归档是
// 停点的两句（同上），Claude Code 渲染从 16,382 字节、2,447 词到实测 16,560 字节、2,481 词（Codex 14,386 字节、
// 2,199 词）。
const MAXIMUM_RENDERED_CONTROLLER_SKILL_BYTES = 16 * 1024 + 512;
const MAXIMUM_RENDERED_CONTROLLER_SKILL_WORDS = 2_500;

test("渲染后的 Controller SKILL.md 每宿主不超过 2,500 词与 16.5 KiB，且不剩占位符（I4：渲染预算）", () => {
  const source = SOURCES.find((entry) => entry.path === "skills/wakeflow-controller/SKILL.md");
  ok(source !== undefined, "Controller SKILL.md source missing");
  for (const [host, rendered] of [
    ["claude-code", renderClaudeCodeAgentText(source.text, "en")],
    ["codex", renderCodexAgentText(source.text, "en")],
  ] as const) {
    const bytes = Buffer.byteLength(rendered, "utf8");
    const words = rendered.split(/\s+/u).filter((word) => word.length > 0).length;
    ok(
      bytes <= MAXIMUM_RENDERED_CONTROLLER_SKILL_BYTES,
      `${host} rendered SKILL.md has ${bytes} bytes`,
    );
    ok(
      words <= MAXIMUM_RENDERED_CONTROLLER_SKILL_WORDS,
      `${host} rendered SKILL.md has ${words} words`,
    );
    ok(!rendered.includes("{{"), `${host} rendered SKILL.md still carries a placeholder`);
  }
});

/**
 * ADR-0025（双传输规划原则 1、第 3 节"文本"）：tmux 与桌面会话是 Claude 宿主并列一等的两种窗口传输。
 * 两份助手脚本各自的 `case "<name>":` 分派是子命令的唯一来源：出厂文本点名的每个 `tmux.mjs <x>` /
 * `desktop.mjs <x>` 都必须是那份助手真有的子命令，两份助手的每个子命令又都至少被 Controller 的文本
 * （取值表或参考）教到，桌面参考的"没有的东西"一节恰好列出 tmux 独有的子命令——助手一改名文本就说谎。
 */
const DESKTOP_REFERENCE = "skills/wakeflow-controller/references/desktop-transport.md";
const DESKTOP_ABSENT_HEADING = "## What this transport does not have";

function helperSubcommands(script: string): readonly string[] {
  return [
    ...new Set([...script.matchAll(/^\s*case "([a-z-]+)":/gmu)].map((match) => match[1] ?? "")),
  ].sort();
}

const TMUX_SUBCOMMANDS = helperSubcommands(CLAUDE_CODE_TMUX_ASSET_CONTENT);
const DESKTOP_SUBCOMMANDS = helperSubcommands(CLAUDE_CODE_DESKTOP_ASSET_CONTENT);

/** Controller 面的全部文本：技能、它的参考与 Claude 取值表（Codex 没有助手）。 */
function controllerCorpus(): string {
  return [
    ...sourcesUnder("skills/wakeflow-controller/").map((source) => source.text),
    ...Object.values(CLAUDE_CODE_AGENT_TEXT_PLACEHOLDERS).map((value) => value.en),
  ].join("\n");
}

test("ADR-0025：文本点名的每个助手子命令都存在，两份助手的每个子命令都被 Controller 文本教到（双传输的命令表）", () => {
  deepEqual(TMUX_SUBCOMMANDS, [
    "close",
    "deliver",
    "launch",
    "mark",
    "nudge",
    "panes",
    "preflight",
    "rebind",
    "resume",
    "self",
    "teardown",
  ]);
  deepEqual(DESKTOP_SUBCOMMANDS, [
    "landing",
    "launch",
    "nudge",
    "preflight",
    "rebind",
    "sessions",
    "trust",
  ]);
  const corpus = controllerCorpus();
  for (const [helper, admitted] of [
    ["tmux.mjs", TMUX_SUBCOMMANDS],
    ["desktop.mjs", DESKTOP_SUBCOMMANDS],
  ] as const) {
    const invocation = new RegExp(`${helper.replace(".", "\\.")} ([a-z-]+)`, "gu");
    for (const match of corpus.matchAll(invocation)) {
      ok(
        admitted.includes(match[1] ?? ""),
        `${helper} is called with a subcommand it does not have: ${match[1]}`,
      );
    }
  }
  for (const name of new Set([...TMUX_SUBCOMMANDS, ...DESKTOP_SUBCOMMANDS])) {
    ok(
      new RegExp(`\`${name}( |\`)`, "u").test(corpus),
      `no Controller text teaches the helper subcommand ${name}`,
    );
  }
  const desktop = SOURCES.find((source) => source.path === DESKTOP_REFERENCE);
  ok(desktop !== undefined, "the desktop transport reference must exist");
  const desktopText = desktop?.text ?? "";
  const taught = DESKTOP_SUBCOMMANDS;
  for (const name of taught) {
    ok(desktopText.includes(`\n### \`${name}`), `desktop reference lacks a section for ${name}`);
  }
  const absentStart = desktopText.indexOf(`\n${DESKTOP_ABSENT_HEADING}\n`);
  ok(absentStart >= 0, "the desktop reference must say what the transport does not have");
  const absent = desktopText.slice(absentStart);
  for (const name of TMUX_SUBCOMMANDS.filter((entry) => !DESKTOP_SUBCOMMANDS.includes(entry))) {
    ok(absent.includes(`\`${name}\``), `the desktop reference must list ${name} as absent`);
  }
  for (const name of taught) {
    equal(absent.includes(`\`${name}\``), false, `${name} exists on desktop and is not absent`);
  }
});

/**
 * ADR-0025 D4：桌面参考的拒绝表以 `reason` 为键，表里每一行的码都必须是 `desktop.mjs` 真会以
 * `refuse("<code>")` 给出的拒绝——助手改码或删码时文本不能继续教一个不存在的拒绝。
 */
test("ADR-0025：桌面参考拒绝表的每个 reason 都是 desktop.mjs 真有的拒绝码", () => {
  const desktopText = SOURCES.find((source) => source.path === DESKTOP_REFERENCE)?.text ?? "";
  const refusals = new Set(
    [...CLAUDE_CODE_DESKTOP_ASSET_CONTENT.matchAll(/refuse\("([a-z-]+)"/gu)].map(
      (match) => match[1] ?? "",
    ),
  );
  const rows = [...desktopText.matchAll(/^\| `([a-z][a-z-]*)` \|/gmu)]
    .map((match) => match[1] ?? "")
    .filter((code) => code !== "reason");
  ok(rows.length >= 11, `expected the desktop refusal table, found ${rows.length} rows`);
  for (const code of rows) {
    ok(refusals.has(code), `desktop reference teaches a refusal desktop.mjs never gives: ${code}`);
  }
});

/**
 * 规划第 3 节"文本"：谈到某一种传输的句子只描述环境差异（有没有桌面 app、有没有 tmux），不说任一方是旧方式、
 * 预览、过渡或推荐。只看 Claude 取值与共享源文本——Codex 取值自称预览版说的是 Codex 宿主，不是窗口传输。
 */
const TRANSPORT_SENTENCE =
  /tmux transport|tmux panes|desktop sessions?|desktop transport|window transport|windowTransport|tmux 传输|桌面会话传输|窗口传输/iu;
const RANKING_TERMS =
  /\b(?:legacy|deprecated|preferred|recommended|fallback|second-class|transitional|old way|new way|is a preview|preview transport|transport preview)\b|旧方式|预览版|过渡|推荐|优于|更好/iu;

test("ADR-0025：提到窗口传输的句子里没有优劣词——两种传输只以环境差异区分（规划原则 1）", () => {
  const texts: readonly (readonly [string, string])[] = [
    ...SOURCES.map((source) => [source.path, source.text] as const),
    ...Object.entries(CLAUDE_CODE_AGENT_TEXT_PLACEHOLDERS).flatMap(([key, value]) =>
      value.zh === undefined
        ? [[`claude:${key}`, value.en] as const]
        : [[`claude:${key}`, value.en] as const, [`claude:${key}:zh`, value.zh] as const],
    ),
  ];
  let sentences = 0;
  for (const [label, text] of texts) {
    for (const sentence of text.replace(/\s+/gu, " ").split(/(?<=[.!?。！？])\s/u)) {
      if (!TRANSPORT_SENTENCE.test(sentence)) continue;
      sentences += 1;
      equal(
        RANKING_TERMS.test(sentence),
        false,
        `${label} ranks a transport: ${sentence.slice(0, 160)}`,
      );
    }
  }
  ok(
    sentences >= 40,
    `expected the texts to describe both transports, found ${sentences} sentences`,
  );
});
