/**
 * 第 5 级（artifact）：双宿主插件制品的一次新构建——闭合文件清单、两个 launcher、宿主配置、元数据、出厂
 * 文本、依赖闭包，以及把构建出来的 launcher 当真实进程跑：MCP 入口经官方 stdio Client，hook 入口吃宿主
 * 的 payload，两者顶部的 Node 版本守卫在范围每一段的两侧各跑一遍。
 */
import { deepEqual, doesNotMatch, equal, match, ok, throws } from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import type { Dirent } from "node:fs";
import {
  cpSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  opendirSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, type TestContext, test } from "node:test";
import { pathToFileURL } from "node:url";

import { Client } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";
import { parseWakeflowConfig } from "../../src/configuration/wakeflow-config.js";
import { renderWakeflowConfig } from "../../src/configuration/wakeflow-config-document.js";
import {
  WAKEFLOW_HOOK_HOST_ARGUMENT,
  WAKEFLOW_HOOK_OBSERVER_MARKER,
} from "../../src/contracts/vocabulary/wakeflow-hook-protocol.js";
import { WAKEFLOW_NODE_ENGINES } from "../../src/contracts/vocabulary/wakeflow-runtime-engines.js";
import { WAKEFLOW_PUBLIC_TOOLS } from "../../src/entrypoints/wakeflow-public-mcp-catalog.js";
import {
  CLAUDE_CODE_HOOK_FRAGMENT_DIGEST,
  renderClaudeCodeHooksJson,
} from "../../src/hosts/claude-code/claude-code-hook-fragment.js";
import {
  CODEX_HOOK_FRAGMENT_DIGEST,
  renderCodexHooksJson,
} from "../../src/hosts/codex/codex-hook-fragment.js";
import { hostHookObservationsRootRef } from "../../src/kernel/layout.js";
import {
  assertRenderedHookFragmentDigest,
  assertSharedClosure,
  buildWakeflowPluginArtifacts,
  type CandidateHostIsolationRule,
  PluginArtifactBuildError,
  parseAgentTextHostMarker,
} from "../../tooling/artifacts/build-plugin-artifacts.js";
import { resolveRuntimeDependencyClosure } from "../../tooling/artifacts/plugin-dependency-closure.js";
import {
  nodeVersionInEngineBounds,
  PLUGIN_ENGINES_NODE,
  parsePluginNodeEngineBounds,
  pluginManifestPath,
  readReleaseVersion,
} from "../../tooling/artifacts/plugin-metadata.js";
import { createMinimalWakeflowConfig } from "../configuration/wakeflow-config.fixture.js";

const OUTPUT_RELATIVE = ".build/test-artifacts/plugin-artifacts";
const HOOK_OBSERVER_LAUNCHER = "hooks/observe.mjs";
const HOOKS_JSON = "hooks/hooks.json";
const MCP_LAUNCHER = "mcp/server.mjs";
const SESSION_IDS = Object.freeze({
  codex: "019924aa-0000-7000-8000-00000000c0de",
  "claude-code": "c1a0de00-1111-4222-8333-444455556666",
});
const RECORD_FILE_PATTERN =
  /^\d{8}T\d{9}Z-session-start-[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.json$/u;
/** 闭包范围：只有 `lib/` 下的编译文件才带这三个值之一。 */
const CLOSURE_SCOPES: readonly string[] = ["shared", "current-host", "peer-profile"];
/** `lib/` 之外的文件：两个 launcher、宿主配置与元数据、出厂文本、许可证、品牌资产、运行时依赖。 */
const GENERATED_SCOPES: readonly string[] = [
  "entrypoint",
  "metadata",
  "agent-text",
  "license",
  "brand",
  "dependency",
];
const FIXED_CODE_PREFIX = "wakeflow-hook-observer: ";
/** 只随 Claude 制品发出的参考（X16）：源文件第一行是 `<!-- wakeflow-hosts: claude-code -->`。 */
const DESKTOP_TRANSPORT_REFERENCES = [
  "skills/wakeflow-controller/references/desktop-transport.md",
  "skills/wakeflow-controller/references/desktop-flow.md",
] as const;
const REFERENCE_MENTION_PATTERN = /`references\/([a-z0-9-]+\.md)`/gu;
/**
 * 运行时依赖闭包：直接包加它们在锁文件里的传递依赖（§13.101 现状盘点实测）。`jsonc-parser`
 * 只被 Claude 的可移植设置模块引用，所以只进 Claude 制品——闭包按真实 import 求得，不按根
 * `package.json` 照抄。
 */
function expectedDependencyPackages(hostId: "codex" | "claude-code"): readonly string[] {
  return [
    "@modelcontextprotocol/core",
    "@modelcontextprotocol/server",
    "ajv",
    "canonicalize",
    "fast-deep-equal",
    "fast-uri",
    "json-schema-traverse",
    ...(hostId === "claude-code" ? ["jsonc-parser"] : []),
    "p-limit",
    "require-from-string",
    "yocto-queue",
    "zod",
  ];
}

/** 手搭的隔离规则：守卫只看这四项，测试因此不必复制候选定义的其余部分。 */
const CODEX_ISOLATION_RULE: Readonly<CandidateHostIsolationRule> = Object.freeze({
  hostId: "codex",
  currentHostDirectory: "hosts/codex/",
  peerHostDirectory: "hosts/claude-code/",
  admittedPeerModules: Object.freeze([
    "hosts/claude-code/wakeflow-workspace-host-resource-profile.js",
  ]),
  hookObservation: Object.freeze({
    module: "hosts/codex/codex-hook-observation.js",
    exportName: "CODEX_HOOK_OBSERVATION",
  }),
});

/** 每个制品的 hook launcher 加载并交给观察器的那一份宿主 profile：编译根下的模块与导出名（K2）。 */
const HOOK_OBSERVATION_PROFILES: Readonly<
  Record<"codex" | "claude-code", readonly [module: string, exportName: string]>
> = Object.freeze({
  codex: ["hosts/codex/codex-hook-observation.js", "CODEX_HOOK_OBSERVATION"],
  "claude-code": [
    "hosts/claude-code/claude-code-hook-observation.js",
    "CLAUDE_CODE_HOOK_OBSERVATION",
  ],
});

/** 稳定工具错误：只暴露 name 与 code，测试按 code 断言而不按消息。 */
function expectErrorCode(name: string, code: string): (error: unknown) => true {
  return (error: unknown): true => {
    ok(error instanceof Error, "抛出的必须是 Error");
    equal(error.name, name);
    equal((error as { readonly code?: unknown }).code, code);
    return true;
  };
}

const expectArtifactErrorCode = (code: string) => expectErrorCode("PluginArtifactBuildError", code);
const expectClosureErrorCode = (code: string) =>
  expectErrorCode("PluginDependencyClosureError", code);

interface ManifestFile {
  readonly path: string;
  readonly bytes: number;
  readonly sha256: string;
  readonly mode: "0644" | "0755";
  readonly scope: string;
}

/** 清单里出厂文本面的独立索引条目（§13.99 D9）。 */
interface ManifestAgentTextFile {
  readonly path: string;
  readonly bytes: number;
  readonly sha256: string;
}

interface ManifestRuntimeEntrypoint {
  readonly kind: "mcp" | "hook-observer";
  readonly runtimeEntrypoint: string;
  readonly sourceEntrypoint: string;
}

interface ManifestDependency {
  readonly name: string;
  readonly version: string;
  readonly integrity: string;
  readonly dependencies: readonly string[];
}

interface PluginManifest {
  readonly kind: "WakeflowPluginArtifactManifest";
  readonly schemaVersion: 1;
  readonly hostId: "codex" | "claude-code";
  readonly pluginName: string;
  readonly packageName: string;
  readonly version: string;
  readonly releaseEligible: boolean;
  readonly generator: string;
  readonly sourceEntrypoint: string;
  readonly runtimeEntrypoint: string;
  readonly runtimeEntrypoints: readonly ManifestRuntimeEntrypoint[];
  readonly externalPackages: readonly string[];
  readonly dependencies: readonly ManifestDependency[];
  readonly agentText: readonly ManifestAgentTextFile[];
  readonly files: readonly ManifestFile[];
}

function compareCodeUnits(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0;
}

function parseJsonFile<Value>(file: string): Value {
  return JSON.parse(readFileSync(file, "utf8")) as Value;
}

function collectFiles(root: string): readonly string[] {
  const result: string[] = [];
  function visit(directory: string): void {
    const entries: Dirent[] = [];
    const handle = opendirSync(directory);
    try {
      while (true) {
        const entry = handle.readSync();
        if (entry === null) break;
        entries.push(entry);
      }
    } finally {
      handle.closeSync();
    }
    entries.sort((left, right) => compareCodeUnits(left.name, right.name));
    for (const entry of entries) {
      const absolute = path.join(directory, entry.name);
      if (entry.isSymbolicLink()) {
        throw new Error("Plugin artifact cannot contain symbolic links.");
      }
      if (entry.isDirectory()) {
        visit(absolute);
      } else if (entry.isFile()) {
        result.push(path.relative(root, absolute).split(path.sep).join("/"));
      }
    }
  }
  visit(root);
  return Object.freeze(result.sort());
}

function digest(file: string): string {
  return `sha256:${createHash("sha256").update(readFileSync(file)).digest("hex")}`;
}

const OUTPUT_ROOT = path.join(process.cwd(), OUTPUT_RELATIVE);

async function buildCandidates() {
  return buildWakeflowPluginArtifacts(process.cwd(), { outputRoot: OUTPUT_RELATIVE });
}

/** 本文件的测试共用一次构建（确定性一条另建第二次）；输出目录在文件结束时删除。 */
let sharedCandidates: ReturnType<typeof buildCandidates> | undefined;
function sharedBuild(): ReturnType<typeof buildCandidates> {
  sharedCandidates ??= buildCandidates();
  return sharedCandidates;
}

after(() => {
  const stat = lstatSync(OUTPUT_ROOT, { throwIfNoEntry: false });
  if (stat !== undefined && !stat.isSymbolicLink() && stat.isDirectory()) {
    rmSync(OUTPUT_ROOT, { recursive: true, force: false });
  }
});

/** 手搭的最小工作区：配置由渲染器写出，两个支持面目录存在；仓库 `../ProductA` 缺席不影响根匹配。 */
function workspaceFixture(t: TestContext): string {
  const base = realpathSync(mkdtempSync(path.join(os.tmpdir(), "wakeflow-artifact-hook-")));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const workspace = path.join(base, "Wakeflow");
  mkdirSync(path.join(workspace, "Design"), { recursive: true });
  mkdirSync(path.join(workspace, "Test"), { recursive: true });
  writeFileSync(
    path.join(workspace, "wakeflow.config.json"),
    renderWakeflowConfig(parseWakeflowConfig(createMinimalWakeflowConfig())),
    { mode: 0o644 },
  );
  return workspace;
}

function observationsDirectory(workspace: string, hostId: "codex" | "claude-code"): string {
  return path.join(workspace, ...hostHookObservationsRootRef(hostId).split("/"));
}

interface SpawnedObserver {
  readonly status: number | null;
  readonly stdout: string;
  readonly stderr: string;
}

/** 以宿主 hook 的方式启动制品 launcher：固定 argv、payload 走 stdin、不继承本进程的 hook 环境。 */
function spawnHookObserver(
  launcher: string,
  hostId: "codex" | "claude-code",
  workspace: string,
): SpawnedObserver {
  const payload = JSON.stringify({
    session_id: SESSION_IDS[hostId],
    cwd: workspace,
    transcript_path: path.join(workspace, "transcript.jsonl"),
    hook_event_name: "SessionStart",
  });
  const result = spawnSync(
    process.execPath,
    [launcher, WAKEFLOW_HOOK_OBSERVER_MARKER, WAKEFLOW_HOOK_HOST_ARGUMENT, hostId],
    {
      cwd: workspace,
      input: payload,
      encoding: "utf8",
      env: { PATH: process.env.PATH ?? "" },
      shell: false,
      windowsHide: true,
      timeout: 20_000,
    },
  );
  if (result.error !== undefined) throw result.error;
  return Object.freeze({ status: result.status, stdout: result.stdout, stderr: result.stderr });
}

/**
 * 把制品的 launcher 原样搬进一个临时根，并在它期望的位置放一个"求值即抛出、但先排下一次
 * 稍后故障"的假入口：launcher 会先走 catch 打出 `launcher`，随后那次故障才发生。报告之后守卫
 * 仍在位，`reported` 标志压掉第二行 `internal`；若守卫被卸下，故障会落回 Node 默认处理器，
 * 打出带路径的堆栈并以 1 退出。
 * 真实制品的这条路径（模块缺失）之后没有任何待办，所以这个假入口只是把第二次故障做成可观察的。
 */
function launcherWithLateFaultFixture(t: TestContext, launcher: string): string {
  const root = realpathSync(mkdtempSync(path.join(os.tmpdir(), "wakeflow-artifact-guard-")));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(path.join(root, "hooks"), { recursive: true });
  mkdirSync(path.join(root, "lib", "entrypoints"), { recursive: true });
  writeFileSync(path.join(root, "package.json"), '{ "type": "module" }\n', { mode: 0o644 });
  writeFileSync(path.join(root, "hooks", "observe.mjs"), readFileSync(launcher), { mode: 0o755 });
  writeFileSync(
    path.join(root, "lib", "entrypoints", "wakeflow-hook-observer.js"),
    [
      "setTimeout(() => {",
      '  throw new Error("late fault");',
      "}, 25);",
      'throw new Error("module evaluation failed");',
      "",
    ].join("\n"),
    { mode: 0o644 },
  );
  return path.join(root, "hooks", "observe.mjs");
}

/** 制品在仓库之外的一份副本：Node 从这里向上找不到仓库根的 `node_modules/`，闭包必须自足。 */
function outsideRepositoryCopy(t: TestContext, artifactRoot: string): string {
  const base = realpathSync(mkdtempSync(path.join(os.tmpdir(), "wakeflow-artifact-install-")));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const copy = path.join(base, path.basename(artifactRoot));
  cpSync(artifactRoot, copy, { recursive: true, errorOnExist: true, force: false });
  equal(path.relative(process.cwd(), copy).startsWith(".."), true, "副本必须在仓库之外");
  return copy;
}

test("双宿主插件制品由确定性的闭合文件清单生成：编译闭包、两个 launcher、宿主配置、元数据、出厂文本、许可证、品牌资产与运行时依赖闭包", async () => {
  const output = OUTPUT_ROOT;
  const first = await sharedBuild();
  const second = await buildCandidates();
  // 两次构建字节相同——清单记录每个文件的 sha256，清单摘要相等即全部文件字节相等（D6）。
  deepEqual(second, first);
  const release = readReleaseVersion(process.cwd());
  equal(first.version, release.version);
  equal(first.releaseEligible, true);
  equal(first.artifacts.length, 2);
  const rootLicense = readFileSync(path.join(process.cwd(), "LICENSE"));

  for (const artifact of first.artifacts) {
    const artifactRoot = path.join(output, artifact.outputDirectory);
    const manifestPath = path.join(artifactRoot, "artifact-manifest.json");
    const manifest = parseJsonFile<PluginManifest>(manifestPath);
    equal(manifest.kind, "WakeflowPluginArtifactManifest");
    equal(manifest.schemaVersion, 1);
    equal(manifest.releaseEligible, true);
    equal(manifest.version, release.version);
    equal(manifest.pluginName, "wakeflow");
    equal(manifest.packageName, artifact.hostId === "codex" ? "wakeflow" : "claude-code-wakeflow");
    equal(manifest.hostId, artifact.hostId);
    equal(manifest.generator, "tooling/artifacts/build-plugin-artifacts.ts");
    equal(digest(manifestPath), artifact.manifestDigest);
    deepEqual(manifest.externalPackages, artifact.externalPackages);
    equal(manifest.dependencies.length, artifact.dependencyPackageCount);

    const expectedFiles = [
      ...manifest.files.map((file) => file.path),
      "artifact-manifest.json",
    ].sort();
    deepEqual(collectFiles(artifactRoot), expectedFiles);
    for (const file of manifest.files) {
      const absolute = path.join(artifactRoot, file.path);
      equal(readFileSync(absolute).byteLength, file.bytes);
      equal(digest(absolute), file.sha256);
      equal(lstatSync(absolute).mode & 0o777, file.mode === "0755" ? 0o755 : 0o644);
      equal(/\.(?:ts|cts|mts|map)$/u.test(file.path), false, file.path);
    }
    const byPath = new Map(manifest.files.map((file) => [file.path, file]));

    // 元数据（D3、D4）：`package.json` 不再是 private 的骨干候选，版本来自唯一输入，运行时依赖
    // 按锁文件精确版本声明；插件清单在宿主各自的位置，名字沿用 `wakeflow`。
    const packageDocument = parseJsonFile<{
      readonly name: string;
      readonly version: string;
      readonly private?: boolean;
      readonly engines: { readonly node: string };
      readonly dependencies: Readonly<Record<string, string>>;
    }>(path.join(artifactRoot, "package.json"));
    equal(packageDocument.private, undefined);
    equal(packageDocument.name, manifest.packageName);
    equal(packageDocument.version, release.version);
    equal(packageDocument.engines.node, ">=26.13.1 <27");
    deepEqual(
      Object.keys(packageDocument.dependencies).sort(),
      [...manifest.externalPackages].sort(),
    );
    equal(packageDocument.dependencies["@modelcontextprotocol/server"], "2.4.0");
    const manifestFile = pluginManifestPath(artifact.hostId);
    equal(byPath.get(manifestFile)?.scope, "metadata");
    const pluginManifest = parseJsonFile<{
      readonly name: string;
      readonly version: string;
      readonly mcpServers: string;
      readonly skills?: string;
      readonly interface?: { readonly defaultPrompt: readonly string[] };
    }>(path.join(artifactRoot, manifestFile));
    equal(pluginManifest.name, "wakeflow");
    equal(pluginManifest.version, release.version);
    equal(pluginManifest.mcpServers, "./.mcp.json");
    if (artifact.hostId === "codex") {
      equal(pluginManifest.skills, "./skills/");
      equal(pluginManifest.interface?.defaultPrompt.length, 3);
      ok(pluginManifest.interface?.defaultPrompt.every((prompt) => prompt.length <= 128));
    } else {
      equal(pluginManifest.skills, undefined);
      equal(pluginManifest.interface, undefined);
    }

    // 静态资产：LICENSE 与根文件逐字节相同，品牌 SVG 来自 `assets/brand/`。
    equal(byPath.get("LICENSE")?.scope, "license");
    ok(readFileSync(path.join(artifactRoot, "LICENSE")).equals(rootLicense));
    for (const name of ["wakeflow-logo.svg", "wakeflow-mark.svg"]) {
      equal(byPath.get(`assets/${name}`)?.scope, "brand", name);
      ok(
        readFileSync(path.join(artifactRoot, "assets", name)).equals(
          readFileSync(path.join(process.cwd(), "assets", "brand", name)),
        ),
        name,
      );
    }

    // D5：运行时依赖闭包随制品发出。闭包是闭合的（每个包声明的依赖都在闭包里），每个包的
    // `package.json` 在制品里且版本等于清单版本，完整性值来自锁文件；类型、source map 与
    // Markdown 不进制品。
    deepEqual(
      manifest.dependencies.map((entry) => entry.name),
      expectedDependencyPackages(artifact.hostId),
    );
    const dependencyNames = new Set(manifest.dependencies.map((entry) => entry.name));
    for (const entry of manifest.dependencies) {
      match(entry.integrity, /^sha512-/u);
      for (const dependency of entry.dependencies) ok(dependencyNames.has(dependency), dependency);
      const vendoredPackage = byPath.get(`node_modules/${entry.name}/package.json`);
      equal(vendoredPackage?.scope, "dependency", entry.name);
      equal(
        parseJsonFile<{ readonly version: string }>(
          path.join(artifactRoot, "node_modules", entry.name, "package.json"),
        ).version,
        entry.version,
        entry.name,
      );
    }
    for (const name of manifest.externalPackages) ok(dependencyNames.has(name), name);
    // C14：每个 vendored 包都带许可或声明文件（不论扩展名），其余 .md 与点开头的文件、目录不进制品。
    const licenseFilePattern = /^(?:licen[cs]e|notice|copying)(?:[.-][^/]*)?$/iu;
    for (const entry of manifest.dependencies) {
      ok(
        manifest.files.some(
          (file) =>
            file.path.startsWith(`node_modules/${entry.name}/`) &&
            licenseFilePattern.test(file.path.slice(`node_modules/${entry.name}/`.length)),
        ),
        `${entry.name} ships no license file`,
      );
    }
    for (const file of manifest.files) {
      if (!file.path.startsWith("node_modules/")) continue;
      equal(file.scope, "dependency", file.path);
      equal(file.mode, "0644", file.path);
      const basename = file.path.slice(file.path.lastIndexOf("/") + 1);
      if (!licenseFilePattern.test(basename)) doesNotMatch(file.path, /\.(?:md|markdown)$/u);
      equal(/\/\.[^/]+(?:\/|$)/u.test(file.path), false, file.path);
    }

    // D8：清单的 runtimeEntrypoint 仍指向 MCP，runtimeEntrypoints[] 列出两个 launcher（MCP 在前）。
    const mcpSource =
      artifact.hostId === "codex"
        ? "src/entrypoints/codex-wakeflow-mcp.ts"
        : "src/entrypoints/claude-code-wakeflow-mcp.ts";
    equal(manifest.runtimeEntrypoint, MCP_LAUNCHER);
    equal(manifest.sourceEntrypoint, mcpSource);
    deepEqual(manifest.runtimeEntrypoints, [
      { kind: "mcp", runtimeEntrypoint: MCP_LAUNCHER, sourceEntrypoint: mcpSource },
      {
        kind: "hook-observer",
        runtimeEntrypoint: HOOK_OBSERVER_LAUNCHER,
        sourceEntrypoint: "src/entrypoints/wakeflow-hook-observer.ts",
      },
    ]);
    // MCP launcher 把发布版本交给组合根，并带进程守卫：故障只打一行事故 id 与错误名（§13.166 G10）。
    const mcpLauncherText = readFileSync(path.join(artifactRoot, MCP_LAUNCHER), "utf8");
    ok(mcpLauncherText.includes(`(${JSON.stringify(release.version)});`));
    ok(mcpLauncherText.includes('process.on("uncaughtException"'));
    ok(mcpLauncherText.includes('process.on("unhandledRejection"'));
    ok(mcpLauncherText.includes("wakeflow: incident incident_"));
    equal(mcpLauncherText.includes("stack"), false);
    // A6：两个 launcher 在 import 任何业务模块之前核对 Node 版本范围（范围来自 contracts 的唯一输入）。
    ok(
      mcpLauncherText.includes(
        `const WAKEFLOW_NODE_ENGINES = ${JSON.stringify(PLUGIN_ENGINES_NODE)};`,
      ),
    );
    ok(mcpLauncherText.includes("is outside the supported range"));
    ok(
      mcpLauncherText.indexOf("wakeflowNodeSupported()") < mcpLauncherText.indexOf("await import("),
    );

    // D8：两个 hooks 文件在文件集合里，模式与范围固定；观察脚本的闭包根随并集进了 lib/。
    equal(byPath.get(MCP_LAUNCHER)?.mode, "0755");
    equal(byPath.get(MCP_LAUNCHER)?.scope, "entrypoint");
    equal(byPath.get(HOOK_OBSERVER_LAUNCHER)?.mode, "0755");
    equal(byPath.get(HOOK_OBSERVER_LAUNCHER)?.scope, "entrypoint");
    equal(byPath.get(HOOKS_JSON)?.mode, "0644");
    equal(byPath.get(HOOKS_JSON)?.scope, "metadata");
    equal(byPath.get("lib/entrypoints/wakeflow-hook-observer.js")?.scope, "shared");

    // 范围陈述文件在制品里的层次：`lib/` 下的编译文件带闭包范围，其余是生成文件、静态资产
    // 与依赖；两个 launcher 都是 `entrypoint`，所以按范围选 launcher 的消费者两个都看得见（D8）。
    for (const file of manifest.files) {
      const compiled = file.path.startsWith("lib/");
      equal(CLOSURE_SCOPES.includes(file.scope), compiled, file.path);
      if (!compiled) ok(GENERATED_SCOPES.includes(file.scope), file.path);
    }
    deepEqual(
      manifest.files
        .filter((file) => file.scope === "entrypoint")
        .map((file) => file.path)
        .sort(),
      [...manifest.runtimeEntrypoints.map((entry) => entry.runtimeEntrypoint)].sort(),
    );
    // 片段模块只在构建时动态 import，不进任何闭包（D8）。
    equal(byPath.has("lib/hosts/codex/codex-hook-fragment.js"), false);
    equal(byPath.has("lib/hosts/claude-code/claude-code-hook-fragment.js"), false);

    // D6：hooks.json 的字节就是该宿主片段模块渲染函数的输出，且等于片段自己导出的摘要——
    // 构建器在写出前核对了这一点，清单里的 sha256 是同一事实的第三方记录。
    equal(
      readFileSync(path.join(artifactRoot, HOOKS_JSON), "utf8"),
      artifact.hostId === "codex" ? renderCodexHooksJson() : renderClaudeCodeHooksJson(),
    );
    equal(
      byPath.get(HOOKS_JSON)?.sha256,
      artifact.hostId === "codex" ? CODEX_HOOK_FRAGMENT_DIGEST : CLAUDE_CODE_HOOK_FRAGMENT_DIGEST,
    );

    // D1：launcher 用动态 import 加 try/catch，登记两个进程守卫；不含静态 import。
    const launcherText = readFileSync(path.join(artifactRoot, HOOK_OBSERVER_LAUNCHER), "utf8");
    ok(launcherText.startsWith("#!/usr/bin/env node\n"));
    ok(launcherText.includes('await import("../lib/entrypoints/wakeflow-hook-observer.js")'));
    // K2：随后加载本宿主的 hook 观察 profile，把它交给 main；两个制品的 launcher 只在这里不同。
    const [profileModule, profileExport] = HOOK_OBSERVATION_PROFILES[artifact.hostId];
    ok(launcherText.includes(`await import("../lib/${profileModule}")`));
    ok(launcherText.includes(`await observer.main(host.${profileExport});`));
    ok(
      launcherText.indexOf("wakeflow-hook-observer.js") < launcherText.indexOf(profileModule),
      "the shared observer is imported first",
    );
    equal(byPath.get(`lib/${profileModule}`)?.scope, "current-host");
    ok(launcherText.includes('"uncaughtException"'));
    ok(launcherText.includes('"unhandledRejection"'));
    ok(launcherText.includes('reportFixedCode("node-version")'));
    ok(launcherText.indexOf("wakeflowNodeSupported()") < launcherText.indexOf("await import("));
    doesNotMatch(launcherText, /^import\s/mu);
    doesNotMatch(launcherText, /^export\s/mu);

    // 对端宿主目录只准入三份纯数据模块（资源 profile、窗口宿主身份 profile 与把两者收成对端宿主值的数据
    // 模块）；端口、状态栏资产、维护与设置等对端执行内容不得进入本宿主闭包（§13.94 D1 与制品隔离规则）。
    const peerDirectory =
      artifact.hostId === "codex" ? "lib/hosts/claude-code/" : "lib/hosts/codex/";
    const peerHostData =
      artifact.hostId === "codex"
        ? `${peerDirectory}claude-code-host-data.js`
        : `${peerDirectory}codex-host-data.js`;
    const peerIdentityProfile =
      artifact.hostId === "codex"
        ? `${peerDirectory}claude-code-window-host-identity-profile.js`
        : `${peerDirectory}codex-window-host-identity-profile.js`;
    const peerResourceProfile = `${peerDirectory}wakeflow-workspace-host-resource-profile.js`;
    const peerFiles = manifest.files.filter((file) => file.path.startsWith(peerDirectory));
    deepEqual(
      peerFiles.map((file) => file.path),
      [peerHostData, peerIdentityProfile, peerResourceProfile],
    );
    deepEqual(
      peerFiles.map((file) => file.scope),
      ["peer-profile", "peer-profile", "peer-profile"],
    );
    equal(
      manifest.files.some((file) => file.path.includes("statusline")),
      artifact.hostId === "claude-code",
    );

    // §13.99 D3、D9：整棵 `assets/agent-text/` 按该宿主的取值表渲染进制品。`agentText[]` 是
    // 这批文本的独立索引，与 `files` 里同名条目逐字节相等；渲染后不留占位符；`commands/`
    // 只进 Claude 制品（D2）；共享文本里只出现本宿主的指令文件名，不出现对端的。
    const agentTextPaths = manifest.agentText.map((file) => file.path);
    deepEqual([...agentTextPaths].sort(compareCodeUnits), agentTextPaths);
    for (const relative of [
      "README.md",
      "README.zh-CN.md",
      "skills/wakeflow-controller/SKILL.md",
    ]) {
      ok(agentTextPaths.includes(relative), relative);
    }
    for (const entry of manifest.agentText) {
      const listed = byPath.get(entry.path);
      equal(listed?.scope, "agent-text", entry.path);
      equal(listed?.mode, "0644", entry.path);
      equal(listed?.sha256, entry.sha256, entry.path);
      equal(listed?.bytes, entry.bytes, entry.path);
      const rendered = readFileSync(path.join(artifactRoot, entry.path), "utf8");
      equal(rendered.includes("{{"), false, entry.path);
      equal(Buffer.byteLength(rendered, "utf8"), entry.bytes, entry.path);
    }
    const agentTextCorpus = manifest.agentText
      .map((entry) => readFileSync(path.join(artifactRoot, entry.path), "utf8"))
      .join("\n");
    const isCodex = artifact.hostId === "codex";
    ok(agentTextCorpus.includes(isCodex ? "AGENTS.md" : "CLAUDE.md"));
    equal(agentTextCorpus.includes(isCodex ? "CLAUDE.md" : "AGENTS.md"), false);
    equal(
      agentTextPaths.some((file) => file.startsWith("commands/")),
      artifact.hostId === "claude-code",
    );
    // X16：第一行标了宿主的源文件只进它列出的宿主的制品，标记行不进出厂副本；技能文本点名的每份
    // reference 在本制品里都存在，除非那份 reference 的源标记把本宿主排除在外（链接闭合按宿主核对）。
    for (const reference of DESKTOP_TRANSPORT_REFERENCES) {
      equal(agentTextPaths.includes(reference), !isCodex, reference);
    }
    equal(agentTextCorpus.includes("wakeflow-hosts:"), false);
    for (const entry of manifest.agentText) {
      const skill = /^skills\/([a-z-]+)\//u.exec(entry.path)?.[1];
      if (skill === undefined) continue;
      const rendered = readFileSync(path.join(artifactRoot, entry.path), "utf8");
      for (const mention of rendered.matchAll(REFERENCE_MENTION_PATTERN)) {
        const reference: string = `skills/${skill}/references/${mention[1] ?? ""}`;
        if (agentTextPaths.includes(reference)) continue;
        const marker = parseAgentTextHostMarker(
          readFileSync(path.join(process.cwd(), "assets", "agent-text", reference), "utf8"),
          reference,
        );
        equal(
          marker.hosts.includes(artifact.hostId),
          false,
          `${entry.path} names ${reference}, which the ${artifact.hostId} artifact lacks`,
        );
      }
    }
    // 文本 profile 与 hook 片段同类：只在构建时动态 import，不进任何闭包。
    equal(byPath.has("lib/hosts/codex/codex-agent-text-profile.js"), false);
    equal(byPath.has("lib/hosts/claude-code/claude-code-agent-text-profile.js"), false);
  }
});

test("制品搬到仓库之外后，两个 MCP 入口仍经官方 stdio Client 发布公共目录的全部工具：依赖闭包自足（D5）", {
  timeout: 40_000,
}, async (t) => {
  const output = OUTPUT_ROOT;
  const built = await sharedBuild();
  const expectedTools = WAKEFLOW_PUBLIC_TOOLS.map((tool) => tool.name).sort();

  for (const artifact of built.artifacts) {
    const installed = outsideRepositoryCopy(t, path.join(output, artifact.outputDirectory));
    const mcp = parseJsonFile<{
      readonly mcpServers: {
        readonly wakeflow: {
          readonly command: string;
          readonly args: readonly string[];
          readonly cwd?: string;
          readonly env_vars?: readonly string[];
        };
      };
    }>(path.join(installed, ".mcp.json")).mcpServers.wakeflow;
    const codex = artifact.hostId === "codex";
    if (codex) {
      equal(mcp.command, "/bin/sh");
      equal(mcp.cwd, ".");
      deepEqual(mcp.env_vars, ["CODEX_MCP_NODE_PATH"]);
    }
    // Codex 以实际出厂配置连接，模拟 GUI 的 PATH 中根本没有 node；
    // 不能再由测试直接指定 process.execPath，掩盖宿主启动配置的缺陷。
    const transport = new StdioClientTransport({
      command: codex ? mcp.command : process.execPath,
      args: codex ? [...mcp.args] : [path.join(installed, MCP_LAUNCHER)],
      cwd: installed,
      env: codex
        ? { PATH: "", CODEX_MCP_NODE_PATH: process.execPath }
        : { PATH: process.env.PATH ?? "" },
      stderr: "pipe",
    });
    let stderr = "";
    transport.stderr?.on("data", (chunk: Buffer) => {
      stderr += chunk.toString("utf8");
    });
    const client = new Client({
      name: `wakeflow-${artifact.hostId}-artifact-test`,
      version: "1.0.0-test",
    });
    try {
      await client.connect(transport);
      const listed = await client.listTools();
      deepEqual(listed.tools.map((tool) => tool.name).sort(), expectedTools);
      equal(listed.tools.length, 21);
    } finally {
      await Promise.allSettled([client.close(), transport.close()]);
    }
    equal(stderr, "", artifact.hostId);
  }
});

test("两个制品的 hooks/observe.mjs 以宿主 SessionStart payload 把记录写进手搭工作区；观察目录被文件顶替时退出 0、stdout 空、stderr 恰好一行固定代码；报告固定代码后守卫仍在位，同一次运行的第二次故障既不追加第二行也不落到 Node 默认处理器", {
  timeout: 60_000,
}, async (t) => {
  const output = OUTPUT_ROOT;
  const built = await sharedBuild();

  for (const artifact of built.artifacts) {
    const launcher = path.join(output, artifact.outputDirectory, HOOK_OBSERVER_LAUNCHER);
    const workspace = workspaceFixture(t);
    const directory = observationsDirectory(workspace, artifact.hostId);

    // D4：成功路径退出 0、stdout 与 stderr 都为空；D8：记录落在该宿主的 hooks 观察目录。
    const landed = spawnHookObserver(launcher, artifact.hostId, workspace);
    equal(landed.status, 0, artifact.hostId);
    equal(landed.stdout, "", artifact.hostId);
    equal(landed.stderr, "", artifact.hostId);
    const records = (readdirSync(directory, { recursive: true }) as string[]).filter((name) =>
      name.endsWith(".json"),
    );
    equal(records.length, 1, artifact.hostId);
    match(path.basename(records[0] ?? ""), RECORD_FILE_PATTERN);

    // 观察目录的路径被普通文件顶替：内核的目录物化失败，launcher 仍退出 0、stdout 空，
    // stderr 恰好一行固定代码（D4、D8）——整行相等即证明不含根、cwd、句柄与 transcript 路径。
    rmSync(directory, { recursive: true, force: true });
    writeFileSync(directory, "not a directory\n", { mode: 0o600 });
    const failed = spawnHookObserver(launcher, artifact.hostId, workspace);
    equal(failed.status, 0, artifact.hostId);
    equal(failed.stdout, "", artifact.hostId);
    equal(failed.stderr, "wakeflow-hook-observer: write-failed\n", artifact.hostId);

    // D4：launcher 打出固定代码后仍留着自己的进程守卫，`reported` 压掉第二行——同一次运行里
    // 随后再发生一次故障既不追加第二行，也不落到 Node 默认处理器（堆栈、非 0 退出）。假入口先排一次稍后故障再在求值时抛出，故障必定发生在 catch
    // 打出 `launcher` 之后（微任务先于定时器），所以这里不依赖机器快慢。
    const isolated = launcherWithLateFaultFixture(t, launcher);
    const guarded = spawnHookObserver(isolated, artifact.hostId, workspace);
    equal(guarded.stdout, "", artifact.hostId);
    equal(guarded.status, 0, artifact.hostId);
    equal(guarded.stderr, `${FIXED_CODE_PREFIX}launcher\n`, artifact.hostId);
  }
});

/**
 * 范围每一段的两侧：下界本身与那一段里最高的主版本算数，下界的前一个版本与上界的主版本不算。从范围常量
 * 推出来，所以范围一动，这里跟着动。
 */
function versionsAroundEachEnginePart(): Readonly<{
  accepted: readonly string[];
  refused: readonly string[];
}> {
  const accepted: string[] = [];
  const refused: string[] = [];
  for (const { minimum, exclusiveMajor } of parsePluginNodeEngineBounds()) {
    const [major, minor, patch] = minimum;
    accepted.push(minimum.join("."), `${exclusiveMajor - 1}.999.0`);
    refused.push(
      patch > 0
        ? `${major}.${minor}.${patch - 1}`
        : minor > 0
          ? `${major}.${minor - 1}.999`
          : `${major - 1}.999.999`,
      `${exclusiveMajor}.0.0`,
    );
  }
  return { accepted, refused };
}

/**
 * 让 launcher 看到一个指定的 Node 版本：守卫读的是 `process.versions.node`，这个预加载模块在 launcher 之前
 * 把那一项换掉。跑的始终是本进程的这一个二进制，所以结果不取决于机器上装着哪些 Node、缺省是哪一个。
 */
function presentedNodePreload(t: TestContext): string {
  const root = realpathSync(mkdtempSync(path.join(os.tmpdir(), "wakeflow-artifact-node-")));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const file = path.join(root, "present-node.mjs");
  writeFileSync(
    file,
    [
      'Object.defineProperty(process, "versions", {',
      "  value: Object.freeze({ ...process.versions, node: process.env.WAKEFLOW_TEST_PRESENTED_NODE }),",
      "  enumerable: true,",
      "  configurable: true,",
      "});",
      "",
    ].join("\n"),
    { mode: 0o644 },
  );
  return pathToFileURL(file).href;
}

test("两个制品的两个 launcher 在 Node 范围每一段的两侧各跑一遍：范围内照常工作，范围外 hook 入口退出 0 只打固定代码 node-version、MCP 入口退出 1 并说出版本与范围（A6）", {
  timeout: 60_000,
}, async (t) => {
  const built = await sharedBuild();
  const preload = presentedNodePreload(t);
  const around = versionsAroundEachEnginePart();
  // 1.4.7 的范围只有 26 这一段：两个算数的、两个不算数的。
  deepEqual(around, { accepted: ["26.13.1", "26.999.0"], refused: ["26.13.0", "27.0.0"] });
  const { accepted } = around;
  // 1.4.6 那一版还接受的 24（它的下界与那个主版本里最高的版本）现在在拒绝的一侧，一直不在内的 25 也是：
  // 机器上最可能留着的旧版本，守卫对它们与对别的范围外版本一样。
  const refused = [...around.refused, "24.19.0", "24.999.0", "25.0.0"];
  type Launched = Readonly<{ status: number | null; stdout: string; stderr: string }>;
  const run = (
    launcher: string,
    version: string,
    options: Readonly<{ args: readonly string[]; cwd: string; input: string }>,
  ): Launched => {
    const result = spawnSync(process.execPath, ["--import", preload, launcher, ...options.args], {
      cwd: options.cwd,
      input: options.input,
      encoding: "utf8",
      env: { PATH: process.env.PATH ?? "", WAKEFLOW_TEST_PRESENTED_NODE: version },
      shell: false,
      windowsHide: true,
      timeout: 20_000,
    });
    if (result.error !== undefined) throw result.error;
    return { status: result.status, stdout: result.stdout, stderr: result.stderr };
  };

  for (const artifact of built.artifacts) {
    const artifactRoot = path.join(OUTPUT_ROOT, artifact.outputDirectory);
    const workspace = workspaceFixture(t);
    const hook = (version: string) =>
      run(path.join(artifactRoot, HOOK_OBSERVER_LAUNCHER), version, {
        args: [WAKEFLOW_HOOK_OBSERVER_MARKER, WAKEFLOW_HOOK_HOST_ARGUMENT, artifact.hostId],
        cwd: workspace,
        input: JSON.stringify({
          session_id: SESSION_IDS[artifact.hostId],
          cwd: workspace,
          transcript_path: path.join(workspace, "transcript.jsonl"),
          hook_event_name: "SessionStart",
        }),
      });
    // MCP 入口的 stdin 立刻结束：守卫放行时服务端起来、读到结束就安静地退出 0。
    const mcp = (version: string) =>
      run(path.join(artifactRoot, MCP_LAUNCHER), version, {
        args: [],
        cwd: artifactRoot,
        input: "",
      });

    const records = () =>
      (
        readdirSync(observationsDirectory(workspace, artifact.hostId), {
          recursive: true,
        }) as string[]
      ).filter((name) => name.endsWith(".json")).length;
    const quiet: Launched = { status: 0, stdout: "", stderr: "" };

    for (const version of accepted) {
      deepEqual(hook(version), quiet, `${artifact.hostId} hook ${version}`);
    }
    // 观察器真的跑了：放行的版本落下了记录。
    const landed = records();
    ok(landed >= 1, artifact.hostId);
    for (const version of refused) {
      const refusedHook: Launched = {
        status: 0,
        stdout: "",
        stderr: `${FIXED_CODE_PREFIX}node-version\n`,
      };
      const refusedMcp: Launched = {
        status: 1,
        stdout: "",
        stderr: `wakeflow: node ${version} is outside the supported range ${PLUGIN_ENGINES_NODE}\n`,
      };
      deepEqual(hook(version), refusedHook, `${artifact.hostId} hook ${version}`);
      deepEqual(mcp(version), refusedMcp, `${artifact.hostId} mcp ${version}`);
    }
    // 拒绝的版本没有落记录：守卫在任何业务代码之前。
    equal(records(), landed, artifact.hostId);
    // MCP 入口放行的一侧起的是整个服务端，每段只跑下界那一个版本。
    for (const version of accepted.filter((_, index) => index % 2 === 0)) {
      deepEqual(mcp(version), quiet, `${artifact.hostId} mcp ${version}`);
    }
  }
});

test("agent 面文本的宿主标记（X16）：只认第一行、去掉后发出；没有标记即两个宿主；未知宿主、重复宿主与写在别处的标记以稳定错误码失败", () => {
  deepEqual(parseAgentTextHostMarker("# Title\nbody\n", "a.md"), {
    hosts: ["codex", "claude-code"],
    text: "# Title\nbody\n",
  });
  deepEqual(parseAgentTextHostMarker("<!-- wakeflow-hosts: claude-code -->\n# Title\n", "a.md"), {
    hosts: ["claude-code"],
    text: "# Title\n",
  });
  deepEqual(
    parseAgentTextHostMarker("<!-- wakeflow-hosts: claude-code, codex -->\n# T\n", "a.md").hosts,
    ["codex", "claude-code"],
  );
  for (const text of [
    "<!-- wakeflow-hosts: cursor -->\n# T\n",
    "<!-- wakeflow-hosts: codex, codex -->\n# T\n",
    "# T\n<!-- wakeflow-hosts: codex -->\n",
    "<!-- wakeflow-hosts:claude-code -->\n# T\n",
  ]) {
    throws(
      () => parseAgentTextHostMarker(text, "a.md"),
      (error: unknown) =>
        error instanceof PluginArtifactBuildError && error.code === "wakeflow-artifact-agent-text",
      text,
    );
  }
  // 真实源：桌面传输的两份参考只随 Claude 发出，其余源文件都没有标记。
  for (const reference of DESKTOP_TRANSPORT_REFERENCES) {
    equal(
      parseAgentTextHostMarker(
        readFileSync(path.join(process.cwd(), "assets", "agent-text", reference), "utf8"),
        reference,
      ).hosts.join(","),
      "claude-code",
    );
  }
});

test("hooks.json 的渲染字节必须等于片段模块自己声明的摘要：不一致或缺席时构建器以稳定错误码失败", () => {
  // 生产路径：构建器写出 hooks.json 前调用的就是这一道核对，两宿主的片段各自自洽。
  assertRenderedHookFragmentDigest(renderCodexHooksJson(), CODEX_HOOK_FRAGMENT_DIGEST);
  assertRenderedHookFragmentDigest(renderClaudeCodeHooksJson(), CLAUDE_CODE_HOOK_FRAGMENT_DIGEST);

  // 摘要与渲染字节脱节（这里用另一宿主的摘要制造不一致）即失败，而不是把字节写进制品。
  throws(
    () =>
      assertRenderedHookFragmentDigest(renderCodexHooksJson(), CLAUDE_CODE_HOOK_FRAGMENT_DIGEST),
    expectArtifactErrorCode("wakeflow-artifact-hook-fragment-digest"),
  );
  throws(
    () => assertRenderedHookFragmentDigest(renderClaudeCodeHooksJson(), CODEX_HOOK_FRAGMENT_DIGEST),
    expectArtifactErrorCode("wakeflow-artifact-hook-fragment-digest"),
  );
  // 片段模块没有导出摘要：同一个错误码，不是 TypeError。
  throws(
    () => assertRenderedHookFragmentDigest(renderCodexHooksJson(), undefined),
    expectArtifactErrorCode("wakeflow-artifact-hook-fragment-digest"),
  );
});

test("宿主中立闭包守卫只准入本宿主的 hook 观察 profile：本宿主的其他模块、对端的 profile 与对端准入的数据模块都以稳定错误码失败，纯 foundation/kernel 闭包通过", () => {
  // D1/D8：观察脚本的闭包只许 foundation 与 kernel，加上 launcher 交给它的本宿主 profile（K2）。
  assertSharedClosure(CODEX_ISOLATION_RULE, [
    "entrypoints/wakeflow-hook-observer.js",
    "foundation/crypto/sha256.js",
    "hosts/codex/codex-hook-observation.js",
    "kernel/hook-observations.js",
    "kernel/layout.js",
  ]);
  // 对端宿主的 hook 观察 profile 不是本制品准入的那一个：先被隔离规则拦下。
  throws(
    () =>
      assertSharedClosure(CODEX_ISOLATION_RULE, [
        "hosts/claude-code/claude-code-hook-observation.js",
      ]),
    expectArtifactErrorCode("wakeflow-artifact-host-isolation"),
  );

  // 本宿主的实现模块混进来：一份宿主中立的脚本会带着宿主实现进制品。
  throws(
    () =>
      assertSharedClosure(CODEX_ISOLATION_RULE, [
        "kernel/layout.js",
        "hosts/codex/codex-hook-fragment.js",
      ]),
    expectArtifactErrorCode("wakeflow-artifact-hook-observer-scope"),
  );
  // 对端准入的纯数据 profile 是制品整体的准入，宿主中立的 launcher 仍然不许带上它。
  throws(
    () =>
      assertSharedClosure(CODEX_ISOLATION_RULE, [
        "hosts/claude-code/wakeflow-workspace-host-resource-profile.js",
      ]),
    expectArtifactErrorCode("wakeflow-artifact-hook-observer-scope"),
  );
  // 对端未准入的执行模块先被隔离规则拦下，错误码因此不同。
  throws(
    () => assertSharedClosure(CODEX_ISOLATION_RULE, ["hosts/claude-code/claude-code-host.js"]),
    expectArtifactErrorCode("wakeflow-artifact-host-isolation"),
  );
});

test("真实仓库的运行时依赖闭包：ajv 展开为它在锁文件里的四个传递依赖；未安装与开发依赖被拒绝（其余拒绝见 plugin-dependency-closure.test.ts）", () => {
  const closure = resolveRuntimeDependencyClosure(process.cwd(), ["ajv"]);
  deepEqual(
    closure.map((entry) => entry.name),
    ["ajv", "fast-deep-equal", "fast-uri", "json-schema-traverse", "require-from-string"],
  );
  const ajv = closure.find((entry) => entry.name === "ajv");
  equal(ajv?.version, "8.20.0");
  deepEqual(ajv?.dependencies, [
    "fast-deep-equal",
    "fast-uri",
    "json-schema-traverse",
    "require-from-string",
  ]);
  for (const entry of closure) match(entry.integrity, /^sha512-/u);

  // 锁文件里没有的包与只在开发时安装的包都不能成为运行时闭包。
  throws(
    () => resolveRuntimeDependencyClosure(process.cwd(), ["wakeflow-not-installed"]),
    expectClosureErrorCode("wakeflow-artifact-dependency-missing"),
  );
  throws(
    () => resolveRuntimeDependencyClosure(process.cwd(), ["typescript"]),
    expectClosureErrorCode("wakeflow-artifact-dependency-dev"),
  );
});

test("the Node engine range is declared identically by the root package.json, the contracts vocabulary and the plugin metadata（A6，§13.167）", () => {
  // tooling 不能 import src（各自的编译根），所以范围声明三次；这里核对三处逐字相同且可解析。
  const rootPackage = JSON.parse(
    readFileSync(path.join(process.cwd(), "package.json"), "utf8"),
  ) as {
    readonly engines?: { readonly node?: unknown };
  };
  equal(rootPackage.engines?.node, PLUGIN_ENGINES_NODE);
  equal(WAKEFLOW_NODE_ENGINES, PLUGIN_ENGINES_NODE);
  // 1.4.7 起只有 26 这一段，从整门实际跑过的版本起；24 与 25 都不在内。
  deepEqual(parsePluginNodeEngineBounds(PLUGIN_ENGINES_NODE), [
    { minimum: [26, 13, 1], exclusiveMajor: 27 },
  ]);
  for (const [version, inside] of [
    ["26.13.1", true],
    ["v26.20.0", true],
    ["26.13.0", false],
    ["27.0.0", false],
    ["24.19.0", false],
    ["24.22.3", false],
    ["25.0.0", false],
    ["22.12.0", false],
    ["26", false],
  ] as const)
    equal(nodeVersionInEngineBounds(version), inside, version);
  // 解析与判断仍按"几段"做：声明的值现在只有一段，几段的那条路由一个显式的范围守着（下一次换大版本
  // 时声明的值又会是两段）。每段的下界与段内的版本算数，下界之前、两段之间与上界之外不算。
  const twoParts = parsePluginNodeEngineBounds(">=30.2.1 <31 || >=32.5.0 <33");
  deepEqual(twoParts, [
    { minimum: [30, 2, 1], exclusiveMajor: 31 },
    { minimum: [32, 5, 0], exclusiveMajor: 33 },
  ]);
  for (const [version, inside] of [
    ["30.2.1", true],
    ["30.9.4", true],
    ["32.5.0", true],
    ["30.2.0", false],
    ["31.0.0", false],
    ["32.4.9", false],
    ["33.0.0", false],
  ] as const)
    equal(nodeVersionInEngineBounds(version, twoParts), inside, version);
});
