import {
  WAKEFLOW_ACTIVE_ROOT,
  WAKEFLOW_LOCAL_ROOT,
  type WakeflowPresentationLanguage,
} from "../../configuration/wakeflow-config.js";
import { WAKEFLOW_CONFIG_FILE_REF } from "../../configuration/wakeflow-config-authority-snapshot.js";
import { WAKEFLOW_CONFIG_SCHEMA_VERSION } from "../../contracts/vocabulary/wakeflow-config-identity.js";
import { WAKEFLOW_WINDOW_ROLES } from "../../contracts/vocabulary/wakeflow-role-tool-access.js";
import {
  parseWakeflowNodeEngineBounds,
  WAKEFLOW_NODE_ENGINES,
} from "../../contracts/vocabulary/wakeflow-runtime-engines.js";
import { computeSha256Digest, type Sha256Digest } from "../../foundation/crypto/sha256.js";
import {
  type PortableResourcePath,
  parsePortableResourcePath,
} from "../../foundation/filesystem/portable-resource-path.js";
import { encodeUtf8 } from "../../foundation/text/utf8.js";
import { hostRuntimeRootRef } from "../../kernel/layout.js";
import { claudeCodeMcpPermissionRulesFor } from "./claude-code-mcp-permission-rules.js";
import { CLAUDE_CODE_POD_WINDOW_TITLE_SEPARATOR } from "./claude-code-window-launch-instructions.js";

/**
 * Wakeflow Host / Claude Code：把生成的助手模板装配成发布字节。
 *
 * 助手（tmux、桌面）的源文件在 `assets/` 下，`npm run helpers:build` 把每个入口连同它导入的片段装配成
 * `generated/` 里的一份模板：自包含的脚本，只剩构建期记号（`__WAKEFLOW_…__`）没有填。记号的取值是
 * 运行时自己的常量，在模块加载时填入，所以改许可规则或 Node 引擎范围不需要重新生成，发布字节与摘要
 * 随常量变化。每个取值都是一段 JavaScript 字面量的源文本。三份发布资产（两个助手与状态栏脚本）的
 * 引用与摘要也只在这里推导（`claudeCodePublishedAsset`）。
 */

/** 三份资产所在的私有运行时目录（0700）：维护操作在这里建目录、写 0600 文件。 */
export const CLAUDE_CODE_ASSETS_DIRECTORY_REF: PortableResourcePath = parsePortableResourcePath(
  `${hostRuntimeRootRef("claude-code")}/operations/assets`,
  "$asset",
);

/** 一份发布资产：资产目录里的文件名与引用、精确字节与摘要。 */
export interface ClaudeCodePublishedAsset<FileName extends string = string> {
  readonly fileName: FileName;
  readonly ref: PortableResourcePath;
  /** 资产的精确字节：维护事务写入的就是这一份，verify 按它核对。 */
  readonly content: string;
  readonly digest: Sha256Digest;
}

/** 资产目录里一份资产的引用与摘要，由文件名与装配好的字节推导。 */
export function claudeCodePublishedAsset<const FileName extends string>(
  fileName: FileName,
  content: string,
): Readonly<ClaudeCodePublishedAsset<FileName>> {
  return Object.freeze({
    fileName,
    ref: parsePortableResourcePath(`${CLAUDE_CODE_ASSETS_DIRECTORY_REF}/${fileName}`, "$asset"),
    content,
    digest: computeSha256Digest(encodeUtf8(content, "$asset"), "$asset"),
  });
}

/**
 * 受管路径的写拒绝（ADR-0020 决定 6，open-items F1）：Controller 之外每个角色的会话在启动与续上时带的 deny
 * 规则指向这些路径（相对工作区根；账本根在配置里，助手自己读）。目录整棵拒绝，文件按名字拒绝：两份 settings
 * 是放行助手免提示运行的地方，`.claude/` 下的其余内容（worktree 检出）不在其列。
 */
export const CLAUDE_CODE_MANAGED_WRITE_DENY = Object.freeze({
  roles: Object.freeze(WAKEFLOW_WINDOW_ROLES.filter((role) => role !== "controller")),
  directories: Object.freeze([WAKEFLOW_LOCAL_ROOT, WAKEFLOW_ACTIVE_ROOT]),
  files: Object.freeze([
    String(WAKEFLOW_CONFIG_FILE_REF),
    ".claude/settings.json",
    ".claude/settings.local.json",
  ]),
});

/**
 * 让它继续的那一句，按工作区的展示语言（open-items L38）：两个助手的 `nudge`（tmux 粘贴它，桌面印出来交给 Controller
 * 用 `send_message` 发），tmux 的 `resume --in-place --undo-clear` 随重启带上它。开头说明是 Wakeflow 的 Controller
 * 发的、不是使用者的指示——1.4.10 的现场一轮里一个目标把英文的 "Continue." 当成了使用者的指示。一行、不带引号、
 * 不以斜杠或感叹号开头（宿主把那样的输入当命令），也不带全角 ＠（hook 记录的 prompt 摘要把它折回 @，nudge 记录的
 * 摘要按原文算，两边会对不上）。助手读
 * 配置的 `presentation.language`，认不出取英文；`--text` 仍然换掉它。服务端只按 nudge 记录里的摘要认这一句、不看
 * 文字，所以还没重装的助手发的 "Continue." 照样被认出。
 */
const CLAUDE_CODE_CONTINUE_PHRASES: Readonly<Record<WakeflowPresentationLanguage, string>> =
  Object.freeze({
    en: "Wakeflow Controller: please continue with your current task. This is not an instruction from the user.",
    "zh-Hans": "Wakeflow Controller：请继续当前任务。这句话不是用户的指示。",
  });

/**
 * 两个助手共用的构建期取值。记号名与 `assets/build-values.d.ts` 里给 `checkJs` 看的环境声明一一对应：
 * 加一个记号要同时加这里的取值与那里的声明。
 */
export const CLAUDE_CODE_HELPER_BUILD_VALUES = Object.freeze({
  /** 让它继续的那一句，按展示语言（L38）：两个助手的 nudge 与 tmux 的 `--undo-clear`。 */
  __WAKEFLOW_CONTINUE_PHRASES__: JSON.stringify(CLAUDE_CODE_CONTINUE_PHRASES),
  /** 配置文件的 schemaVersion：助手读配置时核对。 */
  __WAKEFLOW_CONFIG_SCHEMA_VERSION__: String(WAKEFLOW_CONFIG_SCHEMA_VERSION),
  /** Node 引擎范围的原文与解析后的边界（A6，§13.167）：preflight 用它核对当前 node。 */
  __WAKEFLOW_NODE_ENGINES__: JSON.stringify(WAKEFLOW_NODE_ENGINES),
  __WAKEFLOW_NODE_ENGINE_BOUNDS__: JSON.stringify(
    parseWakeflowNodeEngineBounds(WAKEFLOW_NODE_ENGINES),
  ),
  /** 受管路径的写拒绝表：launch 与 resume 的 `--disallowedTools`。 */
  __WAKEFLOW_MANAGED_WRITE_DENY__: JSON.stringify(CLAUDE_CODE_MANAGED_WRITE_DENY),
  /** pod 窗口显示名里 pod 名与标题之间的分隔（open-items W28）：tmux 助手的 mark 据此算窗口名。 */
  __WAKEFLOW_POD_WINDOW_TITLE_SEPARATOR__: JSON.stringify(CLAUDE_CODE_POD_WINDOW_TITLE_SEPARATOR),
  /** 按角色的 MCP 允许规则（ADR-0020 决定 3，F2，§13.168）：launch 与 resume 的 `--allowedTools`。 */
  __WAKEFLOW_ROLE_MCP_PERMISSION_RULES__: JSON.stringify(
    Object.fromEntries(
      WAKEFLOW_WINDOW_ROLES.map((role) => [role, claudeCodeMcpPermissionRulesFor(role)]),
    ),
  ),
});

const BUILD_TOKEN = /__WAKEFLOW_[A-Z0-9_]+__/gu;

/**
 * 把模板里的每个记号换成它的取值。
 *
 * `tokens` 是生成模块导出的记号清单（模板里出现的全部记号），`values` 按它定型：少给一个取值过不了
 * 类型检查。发布字节以换行结尾。
 */
export function renderClaudeCodeHelperAsset<const Tokens extends readonly string[]>(
  template: string,
  tokens: Tokens,
  values: Readonly<Record<Tokens[number], string>>,
): string {
  const lookup = new Map<string, string>();
  for (const token of tokens as readonly Tokens[number][]) lookup.set(token, values[token]);
  const rendered = template.replace(BUILD_TOKEN, (token) => lookup.get(token) ?? token);
  return rendered.endsWith("\n") ? rendered : `${rendered}\n`;
}
