import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import nodePath from "node:path";
import { parseSync } from "@swc/core";

/**
 * 执行 Wakeflow 新项目的 `dependency-cruiser` 架构边界检查。
 *
 * TypeScript 7.0 尚未公开编译器 API，因此 `dependency-cruiser` 显式使用 SWC 解析器。
 * 本入口不仅检查规则违例，还要求实际扫描到非零 TypeScript 模块和依赖，防止缺少
 * 兼容解析器时把“0 个模块”误报为成功。只禁运行时依赖的规则（`RUNTIME_ONLY_RULES`）对只引类型的边的
 * 放行由本入口落实（`typeOnlyEdge`），不交给 dependency-cruiser 的 `dependencyTypesNot: ["type-only"]`：
 * 18.3.0 起它给 SWC 解析出的导入标 `type-only` 时把 `import { type A }` 也算进去，而
 * `verbatimModuleSyntax` 下那种写法编译后留下一条运行时的 `import {} from`。
 */

interface DependencyCruiseSummary {
  readonly totalCruised: number;
  readonly totalDependenciesCruised: number;
  readonly violations: readonly unknown[];
  readonly optionsUsed: Readonly<Record<string, unknown>>;
}

interface DependencyCruiseDependency {
  /** 源文件里写的说明符。 */
  readonly module: string;
  readonly resolved: string;
  readonly dynamic: boolean;
}

interface DependencyCruiseModule {
  readonly source: string;
  readonly dependents: readonly string[];
  readonly dependencies: readonly DependencyCruiseDependency[];
}

interface DependencyCruiseReport {
  readonly modules: readonly DependencyCruiseModule[];
  readonly summary: DependencyCruiseSummary;
}

/**
 * 没有其他生产模块导入、但作为显式库入口或进程入口保留的源码。
 *
 * 新的仅测试可达模块必须先证明独立入口职责并加入此表；表中成员一旦获得生产
 * consumer，也必须从这里删除，避免测试把遗留实现伪装成运行时骨干。
 */
const ADMITTED_PRODUCTION_ROOTS: ReadonlySet<string> = new Set([
  "src/entrypoints/claude-code-wakeflow-mcp.ts",
  "src/entrypoints/codex-wakeflow-mcp.ts",
  "src/entrypoints/wakeflow-hook-observer.ts",
  // 宿主脚本的源文件：三个入口（tmux 助手、桌面助手、状态栏脚本）由 tooling/codegen/helper-assets.ts 装配成
  // 自包含脚本，运行时读的是生成模块；两份 .d.ts 是只给 checkJs 看的环境声明。
  "src/hosts/claude-code/assets/build-values.d.ts",
  "src/hosts/claude-code/assets/desktop.mjs",
  "src/hosts/claude-code/assets/helper-types.d.ts",
  "src/hosts/claude-code/assets/statusline.mjs",
  "src/hosts/claude-code/assets/tmux.mjs",
  "src/hosts/claude-code/claude-code-agent-text-profile.ts",
  "src/hosts/claude-code/claude-code-hook-fragment.ts",
  // 两个宿主的 hook 观察 profile：制品的 hook launcher 加载它们并交给观察器，没有源码导入（主题 C 批 K2）。
  "src/hosts/claude-code/claude-code-hook-observation.ts",
  // 制品构建器动态读取的宿主 MCP 配置；不是运行时内部依赖。
  "src/hosts/claude-code/claude-code-mcp-configuration.ts",
  "src/hosts/codex/codex-agent-text-profile.ts",
  "src/hosts/codex/codex-hook-fragment.ts",
  "src/hosts/codex/codex-hook-observation.ts",
]);

function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readNonNegativeInteger(record: Readonly<Record<string, unknown>>, field: string): number {
  const value = record[field];
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 0) {
    throw new Error(`dependency-cruiser summary field ${field} is invalid`);
  }
  return value;
}

function parseDependency(value: unknown): DependencyCruiseDependency {
  if (
    !isRecord(value) ||
    typeof value.module !== "string" ||
    typeof value.resolved !== "string" ||
    typeof value.dynamic !== "boolean"
  ) {
    throw new Error("dependency-cruiser returned an invalid dependency");
  }
  return { module: value.module, resolved: value.resolved, dynamic: value.dynamic };
}

function parseModule(value: unknown): DependencyCruiseModule {
  if (
    !isRecord(value) ||
    typeof value.source !== "string" ||
    !Array.isArray(value.dependents) ||
    !Array.isArray(value.dependencies)
  ) {
    throw new Error("dependency-cruiser returned an invalid module");
  }
  const dependents = value.dependents.map((entry) => {
    if (typeof entry !== "string") throw new Error("dependency-cruiser returned an invalid module");
    return entry;
  });
  return {
    source: value.source,
    dependents,
    dependencies: value.dependencies.map(parseDependency),
  };
}

function parseReport(value: unknown): DependencyCruiseReport {
  if (!isRecord(value) || !Array.isArray(value.modules) || !isRecord(value.summary)) {
    throw new Error("dependency-cruiser returned an invalid report envelope");
  }
  const summary = value.summary;
  if (!Array.isArray(summary.violations) || !isRecord(summary.optionsUsed)) {
    throw new Error("dependency-cruiser returned an invalid summary");
  }
  return {
    modules: value.modules.map(parseModule),
    summary: {
      totalCruised: readNonNegativeInteger(summary, "totalCruised"),
      totalDependenciesCruised: readNonNegativeInteger(summary, "totalDependenciesCruised"),
      violations: summary.violations,
      optionsUsed: summary.optionsUsed,
    },
  };
}

function admittedProductionRootCount(modules: readonly DependencyCruiseModule[]): number {
  const roots = modules
    .filter((module) => module.source.startsWith("src/"))
    .filter((module) => !module.dependents.some((dependent) => dependent.startsWith("src/")))
    .map((module) => module.source)
    .sort();
  const unadmitted = roots.filter((source) => !ADMITTED_PRODUCTION_ROOTS.has(source));
  if (unadmitted.length > 0) {
    fail(`unadmitted production roots: ${unadmitted.join(", ")}`);
  }
  const current = new Set(roots);
  const staleAdmissions = [...ADMITTED_PRODUCTION_ROOTS]
    .filter((source) => !current.has(source))
    .sort();
  if (staleAdmissions.length > 0) {
    fail(`stale production root admissions: ${staleAdmissions.join(", ")}`);
  }
  return roots.length;
}

interface LayerMap {
  readonly LAYER_IMPORTS: Readonly<Record<string, readonly string[] | null>>;
  readonly SLICE_LEVELS: Readonly<Record<string, readonly (readonly string[])[]>>;
}

/**
 * 层表与层级表必须与 `src/` 的实际目录一一对应（ADR-0013 补记二）：新的层或切片目录先进
 * `tooling/architecture/layer-map.cjs` 才能通过，表里点名的目录不存在同样失败。否则一个新切片
 * 不受任何层级规则约束，一条过期的表项也不会被发现（旧的放行清单就有两条指向不存在的文件）。
 */
function layerMapCoverage(repositoryRoot: string): number {
  const require = createRequire(import.meta.url);
  const map = require(
    nodePath.join(repositoryRoot, "tooling", "architecture", "layer-map.cjs"),
  ) as LayerMap;
  const entriesOf = (relative: string) =>
    readdirSync(nodePath.join(repositoryRoot, relative), { withFileTypes: true });
  const holdsSource = (relative: string): boolean =>
    entriesOf(relative).some((entry) =>
      entry.isDirectory()
        ? holdsSource(nodePath.join(relative, entry.name))
        : /\.(?:ts|mjs)$/u.test(entry.name),
    );
  const problems: string[] = [];
  const layers = entriesOf("src")
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();
  const declaredLayers = Object.keys(map.LAYER_IMPORTS).sort();
  if (layers.join(",") !== declaredLayers.join(",")) {
    problems.push(
      `layers on disk [${layers.join(", ")}] differ from LAYER_IMPORTS [${declaredLayers.join(", ")}]`,
    );
  }
  let slices = 0;
  for (const [layer, levels] of Object.entries(map.SLICE_LEVELS)) {
    const entries = entriesOf(nodePath.join("src", layer));
    const onDisk = entries
      .filter(
        (entry) => entry.isDirectory() && holdsSource(nodePath.join("src", layer, entry.name)),
      )
      .map((entry) => entry.name)
      .concat(
        entries.some((entry) => entry.isFile() && entry.name.endsWith(".ts")) ? ["(root)"] : [],
      )
      .sort();
    const declared = levels.flat().slice().sort();
    if (new Set(declared).size !== declared.length)
      problems.push(`${layer}: a slice is listed twice`);
    if (onDisk.join(",") !== declared.join(",")) {
      problems.push(
        `${layer}: slices on disk [${onDisk.join(", ")}] differ from SLICE_LEVELS [${declared.join(", ")}]`,
      );
    }
    slices += declared.length;
  }
  if (problems.length > 0) fail(`layer map out of date: ${problems.join("; ")}`);
  return slices;
}

/**
 * 只禁运行时依赖的规则：它们报出的边若只由 `import type` / `export type` 构成，就不算违例（`typeOnlyEdge`）。
 *
 * 表在这里而不在 `.dependency-cruiser.cjs` 的规则上：dependency-cruiser 的配置 Schema 不收额外的键，而它自己的
 * `dependencyTypesNot: ["type-only"]` 会先按它的定义把边滤掉（`import { type A }` 也算只引类型），本入口就
 * 看不到那些边了。表与配置一一核对：表里的名字在配置里必须有同名规则，配置里不得再出现 `type-only` 的排除。
 */
const RUNTIME_ONLY_RULES: ReadonlySet<string> = new Set([
  "capabilities-use-application-tool-shells",
  "no-runtime-dev-dependency",
  "registration-lives-in-tool-file",
]);

/** 核对 `RUNTIME_ONLY_RULES` 与配置：没有过期的名字，配置里没有交给 dependency-cruiser 的 `type-only` 排除。 */
function runtimeOnlyRuleNames(repositoryRoot: string): ReadonlySet<string> {
  const require = createRequire(import.meta.url);
  const config: unknown = require(nodePath.join(repositoryRoot, ".dependency-cruiser.cjs"));
  if (!isRecord(config) || !Array.isArray(config.forbidden)) {
    fail(".dependency-cruiser.cjs has no forbidden rules");
  }
  const declared = new Set<string>();
  const delegated: string[] = [];
  for (const rule of config.forbidden) {
    if (!isRecord(rule) || typeof rule.name !== "string") continue;
    declared.add(rule.name);
    const excluded = isRecord(rule.to) ? rule.to.dependencyTypesNot : undefined;
    if (Array.isArray(excluded) && excluded.includes("type-only")) delegated.push(rule.name);
  }
  if (delegated.length > 0) {
    fail(
      `rules leave the type-only exemption to dependency-cruiser; list them in RUNTIME_ONLY_RULES instead: ${delegated.sort().join(", ")}`,
    );
  }
  const stale = [...RUNTIME_ONLY_RULES].filter((name) => !declared.has(name)).sort();
  if (stale.length > 0) fail(`stale runtime-only rule names: ${stale.join(", ")}`);
  return RUNTIME_ONLY_RULES;
}

/** 源模块里引入 `specifiers` 的每一处：静态导入与再导出带着是否 `type` 声明，`import()` 与 `require()` 总是运行时。 */
function importSitesOf(
  ast: unknown,
  specifiers: ReadonlySet<string>,
): readonly Readonly<{ typeOnly: boolean }>[] {
  const sites: Readonly<{ typeOnly: boolean }>[] = [];
  const stringArgument = (call: Readonly<Record<string, unknown>>): string | null => {
    const first = Array.isArray(call.arguments) ? call.arguments[0] : undefined;
    const expression = isRecord(first) ? first.expression : undefined;
    return isRecord(expression) &&
      expression.type === "StringLiteral" &&
      typeof expression.value === "string"
      ? expression.value
      : null;
  };
  const visit = (node: unknown): void => {
    if (Array.isArray(node)) {
      for (const entry of node) visit(entry);
      return;
    }
    if (!isRecord(node)) return;
    const source = isRecord(node.source) ? node.source.value : undefined;
    if (
      (node.type === "ImportDeclaration" ||
        node.type === "ExportNamedDeclaration" ||
        node.type === "ExportAllDeclaration") &&
      typeof source === "string" &&
      specifiers.has(source)
    ) {
      sites.push({ typeOnly: node.typeOnly === true });
    }
    if (node.type === "CallExpression" && isRecord(node.callee)) {
      const callee = node.callee;
      const dynamicImport = callee.type === "Import";
      const required = callee.type === "Identifier" && callee.value === "require";
      const argument = stringArgument(node);
      if ((dynamicImport || required) && argument !== null && specifiers.has(argument)) {
        sites.push({ typeOnly: false });
      }
    }
    for (const [key, value] of Object.entries(node)) if (key !== "span") visit(value);
  };
  visit(ast);
  return sites;
}

/**
 * 一条边只由 `import type` / `export type` 构成：`verbatimModuleSyntax` 下只有这两种声明在编译后消失
 * （`import { type A }` 仍留下一条 `import {} from`）。至少要找到一处，找不到就按运行时依赖算。
 */
function typeOnlyEdge(
  repositoryRoot: string,
  modules: ReadonlyMap<string, DependencyCruiseModule>,
  from: string,
  to: string,
): boolean {
  const edges = (modules.get(from)?.dependencies ?? []).filter((edge) => edge.resolved === to);
  if (edges.length === 0 || edges.some((edge) => edge.dynamic)) return false;
  const text = readFileSync(nodePath.join(repositoryRoot, from), "utf8");
  const ast: unknown = parseSync(text, { syntax: "typescript", target: "es2024" });
  const sites = importSitesOf(ast, new Set(edges.map((edge) => edge.module)));
  return sites.length > 0 && sites.every((site) => site.typeOnly);
}

/** 去掉只禁运行时依赖的规则对只引类型的边报出的违例；其余违例原样留下。 */
function enforcedViolations(
  repositoryRoot: string,
  report: DependencyCruiseReport,
): Readonly<{ violations: readonly unknown[]; typeOnlyEdges: number }> {
  const runtimeOnly = runtimeOnlyRuleNames(repositoryRoot);
  const modules = new Map(report.modules.map((module) => [module.source, module]));
  let typeOnlyEdges = 0;
  const violations = report.summary.violations.filter((violation) => {
    if (
      !isRecord(violation) ||
      violation.type !== "dependency" ||
      typeof violation.from !== "string" ||
      typeof violation.to !== "string" ||
      !isRecord(violation.rule) ||
      typeof violation.rule.name !== "string" ||
      !runtimeOnly.has(violation.rule.name)
    ) {
      return true;
    }
    if (!typeOnlyEdge(repositoryRoot, modules, violation.from, violation.to)) return true;
    typeOnlyEdges += 1;
    return false;
  });
  return { violations, typeOnlyEdges };
}

function fail(message: string): never {
  throw new Error(`Wakeflow dependency architecture check failed: ${message}`);
}

function run(): void {
  const repositoryRoot = process.cwd();
  const cli = nodePath.join(
    repositoryRoot,
    "node_modules",
    "dependency-cruiser",
    "bin",
    "dependency-cruiser.mjs",
  );
  // 18.3.0 把入口文件从 `dependency-cruise.mjs` 改名为 `dependency-cruiser.mjs`。入口不在时在这里说明，
  // 否则 Node 的 MODULE_NOT_FOUND 会变成下面那句“没有返回 JSON”。
  if (!existsSync(cli)) fail("the dependency-cruiser CLI entry is missing from node_modules");
  const result = spawnSync(
    process.execPath,
    [
      cli,
      "--config",
      ".dependency-cruiser.cjs",
      "--output-type",
      "json",
      "src",
      "tests",
      "tooling",
    ],
    {
      cwd: repositoryRoot,
      encoding: "utf8",
      maxBuffer: 16 * 1024 * 1024,
      shell: false,
      windowsHide: true,
    },
  );

  if (result.error !== undefined) fail("dependency-cruiser could not start");
  let decoded: unknown;
  try {
    decoded = JSON.parse(result.stdout) as unknown;
  } catch {
    fail("dependency-cruiser did not return JSON");
  }
  const report = parseReport(decoded);
  if (report.summary.optionsUsed.parser !== "swc") {
    fail("the configured parser is not SWC");
  }
  if (
    report.modules.length === 0 ||
    report.summary.totalCruised === 0 ||
    report.summary.totalDependenciesCruised === 0
  ) {
    fail("no TypeScript modules or dependencies were actually scanned");
  }
  const { violations, typeOnlyEdges } = enforcedViolations(repositoryRoot, report);
  if (result.status !== 0 || violations.length > 0) {
    const named = violations
      .slice(0, 20)
      .map((violation) =>
        isRecord(violation) && isRecord(violation.rule)
          ? `${String(violation.rule.name)}: ${String(violation.from)} -> ${String(violation.to)}`
          : "unreadable violation",
      );
    const listed = named.length > 0 ? `: ${named.join("; ")}` : "";
    fail(`one or more dependency rules were violated${listed}`);
  }
  const productionRoots = admittedProductionRootCount(report.modules);
  const levelledSlices = layerMapCoverage(repositoryRoot);

  process.stdout.write(
    `${JSON.stringify({
      ok: true,
      parser: "swc",
      modules: report.summary.totalCruised,
      dependencies: report.summary.totalDependenciesCruised,
      productionRoots,
      levelledSlices,
      typeOnlyEdges,
    })}\n`,
  );
}

run();
