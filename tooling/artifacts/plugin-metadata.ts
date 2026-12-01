import { lstatSync, readFileSync } from "node:fs";
import path from "node:path";

/**
 * Wakeflow Tooling / Artifacts：插件制品的元数据（gate-log §13.101 D3、D4、D6）。
 *
 * 版本只有一个输入：`assets/release/version.json`。构建器把它盖进两个插件的 `package.json` 与
 * 插件清单，`release:check` 再核对这四处加 Claude marketplace 条目五源一致（能力卡 10 Q5–Q7）。
 * 插件名沿用 `wakeflow`，两个宿主的清单差异是宿主平台的事实：Codex 声明 `skills` 路径、
 * `mcpServers` 路径与 `interface` 段，Claude Code 靠目录发现技能、命令与 hook，只声明
 * `mcpServers`。这里的文本是清单与 marketplace 的描述，不是 agent 面文本；agent 面文本在
 * `assets/agent-text/`。
 */

const RELEASE_VERSION_SOURCE = "assets/release/version.json";
export const PLUGIN_NAME = "wakeflow";
const PLUGIN_LICENSE = "MIT";

/**
 * Node 引擎范围（open-items A6，§13.167）。tooling 有自己的编译根，不能 import src，所以范围在三处各声明
 * 一次：根 `package.json` 的 `engines.node`、contracts 的 `WAKEFLOW_NODE_ENGINES`（Claude 助手的
 * preflight 读它）与这里（两个插件的 `package.json` 与两个 launcher 顶部的守卫读它）；制品测试核对三处
 * 逐字相同。范围是几段 `>=A.B.C <D` 用 ` || ` 连起来，25 不在内。26 那一段是开发与门所在的版本；24 那一段
 * 只为 Codex 桌面应用留着——它用自带的 Node 启动插件，下界就是它今天带的 24.22.3（1.4.7，open-items E6）。
 */
export const PLUGIN_ENGINES_NODE = ">=24.22.3 <25 || >=26.13.1 <27";
const ENGINES_PART_PATTERN = /^>=(\d+)\.(\d+)\.(\d+) <(\d+)$/u;

/** 范围里的一段。 */
export interface PluginNodeEngineBounds {
  readonly minimum: readonly [number, number, number];
  /** 不含的上界主版本号。 */
  readonly exclusiveMajor: number;
}

/** 解析范围，每段一项，按书写顺序；launcher 守卫与 release:check 据此做纯数字比较，不依赖 semver。 */
export function parsePluginNodeEngineBounds(
  range: string = PLUGIN_ENGINES_NODE,
): readonly Readonly<PluginNodeEngineBounds>[] {
  return Object.freeze(
    range.split(" || ").map((part) => {
      const match = ENGINES_PART_PATTERN.exec(part);
      if (match === null) fail("wakeflow-release-engines", "the plugin engines range is malformed");
      return Object.freeze({
        minimum: Object.freeze([Number(match[1]), Number(match[2]), Number(match[3])]) as readonly [
          number,
          number,
          number,
        ],
        exclusiveMajor: Number(match[4]),
      });
    }),
  );
}

/** `version`（`A.B.C` 开头）是否落在范围的某一段里；读不出三段数字即否。 */
export function nodeVersionInEngineBounds(
  version: string,
  bounds: readonly Readonly<PluginNodeEngineBounds>[] = parsePluginNodeEngineBounds(),
): boolean {
  const parts = /^v?(\d+)\.(\d+)\.(\d+)/u.exec(version);
  if (parts === null) return false;
  const [major, minor, patch] = [Number(parts[1]), Number(parts[2]), Number(parts[3])];
  return bounds.some(({ minimum: [minimumMajor, minimumMinor, minimumPatch], exclusiveMajor }) => {
    if (major >= exclusiveMajor) return false;
    if (major !== minimumMajor) return major > minimumMajor;
    if (minor !== minimumMinor) return minor > minimumMinor;
    return patch >= minimumPatch;
  });
}
const PLUGIN_HOMEPAGE = "https://github.com/GxFn/Wakeflow#readme";
const PLUGIN_REPOSITORY = "https://github.com/GxFn/Wakeflow";
const PLUGIN_AUTHOR = Object.freeze({
  name: "gaoxuefeng",
  url: "https://github.com/GxFn",
});
const PLUGIN_KEYWORDS: readonly string[] = Object.freeze([
  "agent-workflow",
  "control-plane",
  "multi-window",
  "local-first",
  "evidence-review",
  "mcp",
]);

export type PluginHostId = "codex" | "claude-code";

/** 新版本序列从 `1.0.0` 起（ADR-0008 决定 6，能力卡 10 Q5）；主版本号为 0 的版本永不可发布。 */
const RELEASE_SERIES_MINIMUM_MAJOR = 1;
const SEMVER_PATTERN = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-[0-9A-Za-z][0-9A-Za-z.-]*)?$/u;
const MAXIMUM_VERSION_FILE_BYTES = 4096;

export interface ReleaseVersion {
  readonly version: string;
  /** 版本属于新序列（主版本号不低于 1）；`releaseEligible` 的第一个条件。 */
  readonly releaseSeries: boolean;
}

/** 元数据输入不满足约束时返回的稳定工具错误；调用方与测试按 `name` 与 `code` 断言。 */
class PluginMetadataError extends Error {
  override readonly name = "PluginMetadataError";
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.code = code;
  }
}

function fail(code: string, message: string): never {
  throw new PluginMetadataError(code, message);
}

type JsonRecord = Readonly<Record<string, unknown>>;

function isPlainRecord(value: unknown): value is JsonRecord {
  return (
    value !== null &&
    typeof value === "object" &&
    !Array.isArray(value) &&
    Object.getPrototypeOf(value) === Object.prototype
  );
}

/** 解析一个 semver 文本；形状不对即失败。导出供 `release:check` 复用同一条规则。 */
export function parseSemanticVersion(value: unknown, label: string): string {
  if (typeof value !== "string" || !SEMVER_PATTERN.test(value)) {
    fail("wakeflow-release-version", `${label} is not one semantic version`);
  }
  return value;
}

export function isReleaseSeries(version: string): boolean {
  const major = Number.parseInt(version.split(".")[0] ?? "", 10);
  return Number.isInteger(major) && major >= RELEASE_SERIES_MINIMUM_MAJOR;
}

/** 读取唯一的版本输入；文件形状、版本形状与序列都在这里核对。 */
export function readReleaseVersion(repositoryRoot: string): Readonly<ReleaseVersion> {
  const file = path.join(repositoryRoot, RELEASE_VERSION_SOURCE);
  const stat = lstatSync(file, { throwIfNoEntry: false });
  if (
    stat === undefined ||
    stat.isSymbolicLink() ||
    !stat.isFile() ||
    stat.size > MAXIMUM_VERSION_FILE_BYTES
  ) {
    fail("wakeflow-release-version", `${RELEASE_VERSION_SOURCE} must be one small regular file`);
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(readFileSync(file, "utf8"));
  } catch {
    fail("wakeflow-release-version", `${RELEASE_VERSION_SOURCE} is not valid JSON`);
  }
  if (
    !isPlainRecord(parsed) ||
    parsed.kind !== "WakeflowReleaseVersion" ||
    parsed.schemaVersion !== 1
  ) {
    fail("wakeflow-release-version", `${RELEASE_VERSION_SOURCE} is not one release version record`);
  }
  const version = parseSemanticVersion(parsed.version, RELEASE_VERSION_SOURCE);
  return Object.freeze({ version, releaseSeries: isReleaseSeries(version) });
}

export function pluginPackageName(hostId: PluginHostId): string {
  return hostId === "codex" ? "wakeflow" : "claude-code-wakeflow";
}

export function pluginDirectoryName(
  hostId: PluginHostId,
): "codex-wakeflow" | "claude-code-wakeflow" {
  return hostId === "codex" ? "codex-wakeflow" : "claude-code-wakeflow";
}

export function pluginManifestPath(hostId: PluginHostId): string {
  return hostId === "codex" ? ".codex-plugin/plugin.json" : ".claude-plugin/plugin.json";
}

/** 清单与 marketplace 共用的一句描述：按宿主点名它的窗口机制，不承诺已放弃的 unattended。 */
function pluginDescription(hostId: PluginHostId): string {
  const windows =
    hostId === "codex"
      ? "a fleet of Codex threads"
      : "a tmux-resident fleet of Claude Code sessions";
  // Q11（2026-10-18）：只支持 macOS 本地文件系统；Q1/E1：Codex 版标为 preview，直到真实 Codex 会话跑通原生创建入口。
  const scope =
    hostId === "codex"
      ? " Codex edition: preview - the native project-creation entry has not been exercised in a real Codex session yet. Supports macOS only (local file system); Linux and Windows are not supported."
      : " Supports macOS only (local file system); Linux and Windows are not supported.";
  return (
    `A disciplined control loop for multi-window agent work across ${windows}: ` +
    "a Controller window claims requirement packages, plans task packages, prepares deliveries, " +
    "imports immutable target results, obtains independent Test validation and reviews the " +
    "evidence before completing and archiving a Demand. Explicit on-disk state roots keep every " +
    "step auditable; Agents perform the host actions, Wakeflow owns the content and the verification." +
    scope
  );
}

const CODEX_INTERFACE = Object.freeze({
  displayName: "Wakeflow",
  shortDescription: "Dual-host control loops for agent work",
  longDescription:
    "Wakeflow ships Codex and Claude Code editions of the same local-first control model. " +
    "This Codex edition packages the controller state roots, requirement board, Demand event " +
    "stream, task packages, delivery envelopes with hook-observed landing evidence, immutable " +
    "target results, review decisions, managed evidence, pods with worktree execution, status " +
    "and verify projections, and the Controller, Design, Target and Test skills for Codex " +
    "workspaces. It never sends prompts or performs host actions by itself.",
  developerName: "GxFn",
  category: "Productivity",
  capabilities: Object.freeze(["Interactive", "Read", "Write"]),
  websiteURL: PLUGIN_HOMEPAGE,
  defaultPrompt: Object.freeze([
    "Initialize this directory as a Wakeflow controller workspace",
    "Show the Wakeflow workspace status",
    "Claim the next requirement package and create a Demand",
  ]),
  brandColor: "#0F766E",
  composerIcon: "./assets/wakeflow-mark.svg",
  logo: "./assets/wakeflow-logo.svg",
});

/** 插件清单：键序固定，宿主差异只在这里。 */
export function renderPluginManifest(hostId: PluginHostId, version: string): JsonRecord {
  const shared = {
    name: PLUGIN_NAME,
    version,
    description: pluginDescription(hostId),
  };
  if (hostId === "codex") {
    return {
      ...shared,
      category: "workflow",
      author: PLUGIN_AUTHOR,
      homepage: PLUGIN_HOMEPAGE,
      repository: PLUGIN_REPOSITORY,
      license: PLUGIN_LICENSE,
      keywords: PLUGIN_KEYWORDS,
      skills: "./skills/",
      mcpServers: "./.mcp.json",
      interface: CODEX_INTERFACE,
    };
  }
  return {
    ...shared,
    author: PLUGIN_AUTHOR,
    homepage: PLUGIN_HOMEPAGE,
    repository: PLUGIN_REPOSITORY,
    license: PLUGIN_LICENSE,
    keywords: PLUGIN_KEYWORDS,
    mcpServers: "./.mcp.json",
  };
}

/** 制品的 `package.json`：运行时依赖按锁文件的精确版本声明，制品自带它们的闭包。 */
export function renderPackageJson(
  hostId: PluginHostId,
  version: string,
  dependencies: Readonly<Record<string, string>>,
): JsonRecord {
  return {
    name: pluginPackageName(hostId),
    version,
    type: "module",
    description: pluginDescription(hostId),
    license: PLUGIN_LICENSE,
    homepage: PLUGIN_HOMEPAGE,
    repository: { type: "git", url: `${PLUGIN_REPOSITORY}.git` },
    keywords: PLUGIN_KEYWORDS,
    bin: { "wakeflow-mcp": "./mcp/server.mjs" },
    scripts: { mcp: "node ./mcp/server.mjs" },
    engines: { node: PLUGIN_ENGINES_NODE },
    os: ["darwin"],
    dependencies,
  };
}

/** Claude marketplace 里唯一的 `wakeflow` 条目应有的形状；`release:check` 与制品校验按它核对。 */
export function expectedClaudeMarketplaceEntry(version: string): JsonRecord {
  return {
    name: PLUGIN_NAME,
    source: `./plugins/${pluginDirectoryName("claude-code")}`,
    description: pluginDescription("claude-code"),
    version,
    author: PLUGIN_AUTHOR,
    homepage: PLUGIN_HOMEPAGE,
    license: PLUGIN_LICENSE,
    keywords: PLUGIN_KEYWORDS,
    category: "productivity",
  };
}

/** Codex marketplace 条目无版本字段（能力卡 10 Q6）；名称、来源路径、policy 与类别按结构核对。 */
export function expectedCodexMarketplaceEntry(): JsonRecord {
  return {
    name: PLUGIN_NAME,
    source: { source: "local", path: `./plugins/${pluginDirectoryName("codex")}` },
    policy: { installation: "AVAILABLE", authentication: "ON_INSTALL" },
    category: "Productivity",
  };
}
