import { deepEqual, ok } from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { parseSync } from "@swc/core";

/**
 * 级别 4（tooling 目录的缺省级别；做的事是 0 级的纯静态扫描：用 swc 在内存里解析 `src/` 的源文件，
 * 不写盘、不起子进程）：一个符号只有一个导入路径（1.4.5 主题 D 批 1，层次计划第 17 节）。
 *
 * 规则：符号从声明它的模块导入。手写的 `src` 里没有转出口——既没有 `export … from`（含 `export type … from`、
 * `export * from`），也没有先导入再导出（`import { x } …; export { x }`、`export default x`），也没有给导入的
 * 符号起一个导出的别名（`export const y = x;`，`export type Y = X;`）：别名是同一个符号的第二个地址。
 * 不算别名的：带类型注解的常量、实例化泛型的类型（`export type Y = X<Z>;`）与自带类型参数的类型——
 * 它们收窄或改写了导入的那个符号，是这个模块自己的声明。
 *
 * Biome 的 `performance/noBarrelFile` 与 `style/noExportedImports` 在编辑时就报出值的转出与先导入再导出，
 * 但 `noBarrelFile` 不看只有类型的 `export … from`。这里把两种形式都扫一遍，规则的完整陈述只在这一处，
 * 不随 Biome 版本对这两条规则的取舍而出现空档。
 *
 * 唯一的例外登记在下面：生成的标识种类表在 `contracts/identity` 的那一面（理由写在该处的
 * `biome-ignore-start`）。例外不再存在时这里同样失败，登记随之删除。
 */

interface AstNode {
  readonly type: string;
  readonly [key: string]: unknown;
}

const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const isNode = (value: unknown): value is AstNode =>
  isRecord(value) && typeof value.type === "string";

function nodes(node: AstNode, name: string): readonly AstNode[] {
  const value = node[name];
  return Array.isArray(value) ? value.filter(isNode) : [];
}

function identifierName(value: unknown): string | null {
  return isNode(value) && value.type === "Identifier" && typeof value.value === "string"
    ? value.value
    : null;
}

/** 唯一保留的转出口：文件到它的转出（形式与名字，不含行号）。 */
const ADMITTED: Readonly<Record<string, readonly string[]>> = Object.freeze({
  "src/contracts/identity/wakeflow-durable-id.ts": [
    "imported then exported WAKEFLOW_DURABLE_ID_KINDS",
    "imported then exported WakeflowDurableIdKind",
  ],
});

const GENERATED = ["src/contracts/generated/", "src/hosts/claude-code/generated/"];

function sourceFiles(directory: string, out: string[] = []): string[] {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const absolute = path.join(directory, entry.name);
    if (entry.isDirectory()) sourceFiles(absolute, out);
    else if (/\.(?:ts|mts|mjs)$/u.test(entry.name)) out.push(absolute);
  }
  return out;
}

/** 导出声明里给导入符号起的别名：`export const y = x;` 与不带类型参数的 `export type Y = X;`。 */
function aliasesOf(declaration: AstNode, imported: ReadonlySet<string>): readonly string[] {
  const aliases: string[] = [];
  if (declaration.type === "VariableDeclaration") {
    for (const declarator of nodes(declaration, "declarations")) {
      const id = declarator.id;
      const target = identifierName(declarator.init);
      if (!isNode(id) || id.typeAnnotation !== null || target === null) continue;
      if (imported.has(target)) aliases.push(`aliased export ${identifierName(id)} = ${target}`);
    }
  } else if (declaration.type === "TsTypeAliasDeclaration" && declaration.typeParams === null) {
    const reference = declaration.typeAnnotation;
    if (
      isNode(reference) &&
      reference.type === "TsTypeReference" &&
      reference.typeParams === null
    ) {
      const target = identifierName(reference.typeName);
      if (target !== null && imported.has(target)) {
        aliases.push(`aliased type export ${identifierName(declaration.id)} = ${target}`);
      }
    }
  }
  return aliases;
}

/** 一个文件里的转出口：每条是 `行号 形式 名字`。 */
function reexportsOf(source: string): readonly string[] {
  // 句首放一个哨兵语句：swc 的位置在多次解析之间累加，哨兵的起点就是这个文件的第 0 个字节。
  const text = `0;\n${source.startsWith("#!") ? `//${source.slice(2)}` : source}`;
  const parsed: unknown = parseSync(text, { syntax: "typescript", target: "es2024" });
  if (!isNode(parsed)) throw new Error("swc returned no module");
  const body = nodes(parsed, "body");
  const base = isRecord(body[0]?.span) ? Number(body[0].span.start) : 0;
  const bytes = Buffer.from(text, "utf8");
  const lineOf = (node: AstNode): number => {
    const start = isRecord(node.span) ? Number(node.span.start) : base;
    return (
      bytes
        .subarray(0, start - base)
        .toString("utf8")
        .split("\n").length - 1
    );
  };
  const imported = new Set<string>();
  for (const statement of body) {
    if (statement.type !== "ImportDeclaration") continue;
    for (const specifier of nodes(statement, "specifiers")) {
      const local = identifierName(specifier.local);
      if (local !== null) imported.add(local);
    }
  }
  const found: string[] = [];
  for (const statement of body) {
    if (statement.type === "ExportDeclaration" && isNode(statement.declaration)) {
      for (const alias of aliasesOf(statement.declaration, imported)) {
        found.push(`${lineOf(statement)} ${alias}`);
      }
      continue;
    }
    const fromSource = isNode(statement.source);
    if (statement.type === "ExportAllDeclaration" && fromSource) {
      found.push(`${lineOf(statement)} export * from`);
    } else if (statement.type === "ExportNamedDeclaration") {
      for (const specifier of nodes(statement, "specifiers")) {
        const name = identifierName(specifier.orig) ?? identifierName(specifier.name) ?? "*";
        if (fromSource) found.push(`${lineOf(statement)} export … from ${name}`);
        else if (imported.has(name))
          found.push(`${lineOf(statement)} imported then exported ${name}`);
      }
    } else if (statement.type === "ExportDefaultExpression") {
      const name = identifierName(statement.expression);
      if (name !== null && imported.has(name)) {
        found.push(`${lineOf(statement)} imported then exported ${name}`);
      }
    }
  }
  return found;
}

test("一个符号只有一个导入路径：手写的 src 里没有转出口，登记的例外之外一处也不许有（1.4.5 主题 D 批 1）", () => {
  const root = path.join(process.cwd(), "src");
  const findings: Record<string, readonly string[]> = {};
  let scanned = 0;
  for (const file of sourceFiles(root).sort()) {
    const relative = path.relative(process.cwd(), file).split(path.sep).join("/");
    if (GENERATED.some((prefix) => relative.startsWith(prefix))) continue;
    scanned += 1;
    const found = reexportsOf(readFileSync(file, "utf8"));
    if (found.length > 0) findings[relative] = found;
  }
  ok(scanned > 0, "the scan read the hand-written sources");
  const admitted = Object.fromEntries(
    Object.entries(findings)
      .filter(([file]) => file in ADMITTED)
      .map(([file, found]) => [file, found.map((entry) => entry.replace(/^\d+ /u, "")).sort()]),
  );
  deepEqual(
    Object.fromEntries(Object.entries(findings).filter(([file]) => !(file in ADMITTED))),
    {},
    "import the symbol from the module that declares it; do not re-export it",
  );
  deepEqual(
    admitted,
    Object.fromEntries(Object.entries(ADMITTED).map(([file, names]) => [file, [...names].sort()])),
    "the admitted re-export changed: update or remove its entry",
  );
});
