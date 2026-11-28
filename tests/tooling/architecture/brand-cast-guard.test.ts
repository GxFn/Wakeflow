import { deepEqual, equal, ok } from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { parseSync } from "@swc/core";

/**
 * 级别 4（tooling 目录的缺省级别；做的事是 0 级的纯静态扫描：用 swc 在内存里解析 `src/` 的 `.ts`，
 * 不写盘、不起子进程）：品牌值只由它的所有者造出（open-items L22，裁定 4、9、10）。
 *
 * 规则：Schema 校验本身就是完整证明的词法品牌（前缀 UUID、UUID、SHA-256 摘要）由生成类型带着，校验之下
 * 没有人再解析或强转它们；其余品牌（时刻、路径、字节数、放置……）由各自的解析器或构造器授予。所以
 * `as` / `<T>` 的目标里点名一个品牌（或它的别名）只允许出现在：
 * 1. 声明这个品牌（`declare const X: unique symbol` 加上带 `[X]` 键的类型）的模块：构造器本身；
 * 2. `src/contracts/generated/**`：Schema 与类型从同一份 JSON 配对（`as RuntimeJsonSchema<…>`）；
 *    运行时校验器 `foundation/schema/runtime-json-schema.ts` 声明 `RuntimeJsonSchema`，按第 1 条就是它的所有者。
 * 别名（`WakeflowDurableId<K> = PrefixedUuidV4<K>`、生成的 `DemandId`、经 `export … from` 的转出）追到
 * 它最终指向的品牌，按那个品牌的所有者判；在别处另起一个本地别名不会让那里的强转变成"所有者"。另外
 * `createRuntimeJsonSchemaValidator` 不许带显式类型参数：值的类型只从 Schema 常量推出。
 *
 * 分区批次要删掉的强转先登记在 `ALLOWED` 里（键是文件、所在函数与目标类型的源码，不含行号）；键与
 * 次数都要和扫描结果完全相同，删掉一处而不删登记，本测试失败。收尾那一步把它清空。
 *
 * 看不见的（评审者自己看）：
 * - 目标是含品牌字段的聚合类型（`as unknown as Journal`——B19，生命周期日志没有 Schema；
 *   `wakeflow-config.ts` 的 `as unknown as WakeflowConfigModel`——配置编解码器在放置品牌的所有者模块里
 *   组装模型）：它们不点名品牌本身，这里不判；
 * - 展开一个生成的 Schema 常量再改它（`{ ...SCHEMA, $ref }`），类型里还带着原来的配对；
 * - 经改名导入以外的间接方式（命名空间导入、`typeof`）得到的品牌类型；
 * - 测试代码：测试可以为反例伪造品牌（裁定 9），合法值走 `tests/support/typed-fixture-values.ts`。
 */

interface AstNode {
  readonly type: string;
  readonly [key: string]: unknown;
}

const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const isNode = (value: unknown): value is AstNode =>
  isRecord(value) && typeof value.type === "string";

function child(node: AstNode | null | undefined, name: string): AstNode | null {
  const value = node?.[name];
  return isNode(value) ? value : null;
}

function nodes(node: AstNode | null | undefined, name: string): readonly AstNode[] {
  const value = node?.[name];
  return Array.isArray(value) ? value.filter(isNode) : [];
}

function identifierName(node: AstNode | null): string | null {
  return node?.type === "Identifier" && typeof node.value === "string" ? node.value : null;
}

/** 子节点：每个字段里的节点，穿过不带 `type` 的包装（调用实参 `{ spread, expression }`）。 */
function children(node: AstNode): readonly AstNode[] {
  const out: AstNode[] = [];
  const collect = (value: unknown): void => {
    if (Array.isArray(value)) {
      for (const entry of value) collect(entry);
    } else if (isNode(value)) {
      out.push(value);
    } else if (isRecord(value)) {
      for (const [key, inner] of Object.entries(value)) if (key !== "span") collect(inner);
    }
  };
  for (const [key, value] of Object.entries(node)) if (key !== "span") collect(value);
  return out;
}

function spanOf(node: AstNode): Readonly<{ start: number; end: number }> {
  const span = node.span;
  return isRecord(span) && typeof span.start === "number" && typeof span.end === "number"
    ? { start: span.start, end: span.end }
    : { start: 0, end: 0 };
}

const SOURCE_ROOT = path.join(process.cwd(), "src");
const GENERATED_PREFIX = "src/contracts/generated/";

function sourceFiles(directory: string): string[] {
  const files: string[] = [];
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const absolute = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      // 发布进工作区的独立脚本是另外的进程，不在 Wakeflow 的类型里。
      const published =
        entry.name === "assets" && directory.endsWith(path.join("hosts", "claude-code"));
      if (!published) files.push(...sourceFiles(absolute));
    } else if (entry.name.endsWith(".ts") && !entry.name.endsWith(".d.ts")) {
      files.push(absolute);
    }
  }
  return files;
}

interface ParsedFile {
  readonly file: string;
  readonly ast: AstNode;
  readonly text: (node: AstNode) => string;
}

function parseFile(absolute: string): ParsedFile {
  // 句首放一个哨兵语句：swc 的位置在多次解析之间累加，哨兵的起点就是这个文件的第 0 个字节。
  const source = `0;\n${readFileSync(absolute, "utf8")}`;
  const parsed: unknown = parseSync(source, { syntax: "typescript", target: "es2024" });
  if (!isNode(parsed)) throw new Error(`swc returned no module for ${absolute}`);
  const first = nodes(parsed, "body")[0];
  const base = first === undefined ? 0 : spanOf(first).start;
  const bytes = Buffer.from(source, "utf8");
  return {
    file: path.relative(process.cwd(), absolute).split(path.sep).join("/"),
    ast: parsed,
    text: (node) => {
      const { start, end } = spanOf(node);
      return bytes.subarray(start - base, end - base).toString("utf8");
    },
  };
}

/** 一个类型在仓库里的身份：声明它的文件与名字。 */
type TypeKey = `${string}#${string}`;
const keyOf = (file: string, name: string): TypeKey => `${file}#${name}`;
const fileOfKey = (key: TypeKey): string => key.slice(0, key.lastIndexOf("#"));

function resolveModule(fromFile: string, specifier: string): string | null {
  if (!specifier.startsWith(".")) return null;
  return path.posix.join(path.posix.dirname(fromFile), specifier).replace(/\.js$/u, ".ts");
}

/** 一个文件里类型名字的去处：本地声明，或导入/转出指向的另一个文件里的名字。 */
interface FileScope {
  readonly bindings: ReadonlyMap<string, TypeKey>;
  /** 本文件转出的名字指向哪里（`export { A as B } from`、`export type { A }`）。 */
  readonly reexports: ReadonlyMap<TypeKey, TypeKey>;
  /** 本文件的类型别名：名字到右侧类型。 */
  readonly aliases: ReadonlyMap<string, AstNode>;
  /** 本文件声明的品牌：带 `[unique symbol]` 键的类型。 */
  readonly brands: ReadonlySet<string>;
}

function topLevelDeclarations(ast: AstNode): readonly AstNode[] {
  return nodes(ast, "body").map((statement) =>
    statement.type === "ExportDeclaration"
      ? (child(statement, "declaration") ?? statement)
      : statement,
  );
}

function uniqueSymbols(declarations: readonly AstNode[]): ReadonlySet<string> {
  const symbols = new Set<string>();
  for (const declaration of declarations) {
    if (declaration.type !== "VariableDeclaration" || declaration.declare !== true) continue;
    for (const declarator of nodes(declaration, "declarations")) {
      const id = child(declarator, "id");
      const annotation = child(child(id, "typeAnnotation"), "typeAnnotation");
      if (annotation?.type === "TsTypeOperator" && annotation.op === "unique") {
        const name = identifierName(id);
        if (name !== null) symbols.add(name);
      }
    }
  }
  return symbols;
}

function hasComputedKeyOf(node: AstNode, symbols: ReadonlySet<string>): boolean {
  if (node.type === "TsPropertySignature" && node.computed === true) {
    const name = identifierName(child(node, "key"));
    if (name !== null && symbols.has(name)) return true;
  }
  return children(node).some((inner) => hasComputedKeyOf(inner, symbols));
}

/** 语句引用的模块在仓库里的文件；包名与没有来源的语句为 null。 */
function sourceModule(parsed: ParsedFile, statement: AstNode): string | null {
  const source = child(statement, "source");
  return typeof source?.value === "string" ? resolveModule(parsed.file, source.value) : null;
}

/** 本文件声明的类型别名与接口，以及其中的品牌。 */
function declaredTypes(parsed: ParsedFile, scope: MutableScope): void {
  const declarations = topLevelDeclarations(parsed.ast);
  const symbols = uniqueSymbols(declarations);
  for (const declaration of declarations) {
    const name = identifierName(child(declaration, "id"));
    const isAlias = declaration.type === "TsTypeAliasDeclaration";
    if (name === null || (!isAlias && declaration.type !== "TsInterfaceDeclaration")) continue;
    scope.bindings.set(name, keyOf(parsed.file, name));
    const body = isAlias ? child(declaration, "typeAnnotation") : null;
    if (body !== null) scope.aliases.set(name, body);
    if (symbols.size > 0 && hasComputedKeyOf(declaration, symbols)) scope.brands.add(name);
  }
}

/** 具名导入：本地名指向来源文件里的名字。 */
function importedTypes(parsed: ParsedFile, scope: MutableScope): void {
  for (const statement of nodes(parsed.ast, "body")) {
    const target = sourceModule(parsed, statement);
    if (statement.type !== "ImportDeclaration" || target === null) continue;
    for (const specifier of nodes(statement, "specifiers")) {
      if (specifier.type !== "ImportSpecifier") continue;
      const local = identifierName(child(specifier, "local"));
      const imported = identifierName(child(specifier, "imported")) ?? local;
      if (local !== null && imported !== null) scope.bindings.set(local, keyOf(target, imported));
    }
  }
}

/** 转出：`export { A as B } from` 指向来源文件，`export type { A }` 指向本文件里 A 的去处。 */
function reexportedTypes(parsed: ParsedFile, scope: MutableScope): void {
  for (const statement of nodes(parsed.ast, "body")) {
    if (statement.type !== "ExportNamedDeclaration") continue;
    const target = sourceModule(parsed, statement);
    for (const specifier of nodes(statement, "specifiers")) {
      const orig = identifierName(child(specifier, "orig"));
      const exported = identifierName(child(specifier, "exported")) ?? orig;
      if (orig === null || exported === null) continue;
      const pointee = target === null ? scope.bindings.get(orig) : keyOf(target, orig);
      if (pointee !== undefined) scope.reexports.set(keyOf(parsed.file, exported), pointee);
    }
  }
}

interface MutableScope {
  readonly bindings: Map<string, TypeKey>;
  readonly reexports: Map<TypeKey, TypeKey>;
  readonly aliases: Map<string, AstNode>;
  readonly brands: Set<string>;
}

function scopeOf(parsed: ParsedFile): FileScope {
  const scope: MutableScope = {
    bindings: new Map(),
    reexports: new Map(),
    aliases: new Map(),
    brands: new Set(),
  };
  declaredTypes(parsed, scope);
  importedTypes(parsed, scope);
  reexportedTypes(parsed, scope);
  return scope;
}

/** 一个类型表达式里点名的类型（`TsTypeReference` 的名字），不进类型参数的约束。 */
function referencedNames(node: AstNode): readonly string[] {
  const names: string[] = [];
  const visit = (current: AstNode): void => {
    if (current.type === "TsTypeReference") {
      const name = identifierName(child(current, "typeName"));
      if (name !== null) names.push(name);
    }
    for (const inner of children(current)) visit(inner);
  };
  visit(node);
  return names;
}

/** 别名的右侧在顶层（括号、联合、交叉之内）直接点名的类型：这些名字决定它是不是品牌的别名。 */
function aliasTargets(node: AstNode): readonly string[] {
  if (node.type === "TsParenthesizedType") {
    const inner = child(node, "typeAnnotation");
    return inner === null ? [] : aliasTargets(inner);
  }
  if (node.type === "TsUnionType" || node.type === "TsIntersectionType") {
    return nodes(node, "types").flatMap(aliasTargets);
  }
  if (node.type === "TsTypeReference") {
    const name = identifierName(child(node, "typeName"));
    return name === null ? [] : [name];
  }
  return [];
}

/** 每个品牌或别名的身份到它最终指向的品牌（根）的集合；不是品牌也不是别名的不在表里。 */
function brandRoots(
  scopes: ReadonlyMap<string, FileScope>,
): ReadonlyMap<TypeKey, ReadonlySet<TypeKey>> {
  const roots = new Map<TypeKey, Set<TypeKey>>();
  for (const [file, scope] of scopes) {
    for (const brand of scope.brands) roots.set(keyOf(file, brand), new Set([keyOf(file, brand)]));
  }
  let changed = true;
  while (changed) {
    changed = false;
    const absorb = (key: TypeKey, from: ReadonlySet<TypeKey> | undefined): void => {
      if (from === undefined) return;
      const into = roots.get(key) ?? new Set<TypeKey>();
      for (const root of from) {
        if (!into.has(root)) {
          into.add(root);
          changed = true;
        }
      }
      if (into.size > 0) roots.set(key, into);
    };
    for (const [file, scope] of scopes) {
      for (const [exported, pointee] of scope.reexports) absorb(exported, roots.get(pointee));
      for (const [name, body] of scope.aliases) {
        // 自己带 unique symbol 的是品牌本身（例如 `PortableResourcePath & { [X]: … }` 的子品牌），不是别名。
        if (scope.brands.has(name)) continue;
        for (const target of aliasTargets(body)) {
          const key = scope.bindings.get(target);
          if (key !== undefined) absorb(keyOf(file, name), roots.get(key));
        }
      }
    }
  }
  return roots;
}

interface Finding {
  readonly file: string;
  readonly scope: string;
  readonly target: string;
  readonly line: number;
}

/** 所在函数：具名函数、赋给变量的函数、类方法；都不是时为 `(module)`。 */
function scopeName(node: AstNode, outer: string): string {
  if (node.type === "FunctionDeclaration")
    return identifierName(child(node, "identifier")) ?? outer;
  if (node.type === "VariableDeclarator") {
    const init = child(node, "init");
    if (init?.type === "ArrowFunctionExpression" || init?.type === "FunctionExpression") {
      return identifierName(child(node, "id")) ?? outer;
    }
  }
  if (node.type === "ClassMethod" || node.type === "MethodProperty") {
    return identifierName(child(node, "key")) ?? outer;
  }
  return outer;
}

interface Analysis {
  readonly parsed: readonly ParsedFile[];
  readonly scopes: ReadonlyMap<string, FileScope>;
  readonly roots: ReadonlyMap<TypeKey, ReadonlySet<TypeKey>>;
}

let analysisCache: Analysis | null = null;

/** 两个用例共用一次解析。 */
function analysis(): Analysis {
  if (analysisCache === null) {
    const parsed = sourceFiles(SOURCE_ROOT).map(parseFile);
    const scopes = new Map(parsed.map((file) => [file.file, scopeOf(file)] as const));
    analysisCache = { parsed, scopes, roots: brandRoots(scopes) };
  }
  return analysisCache;
}

function scan(): Readonly<{ casts: readonly Finding[]; typeArguments: readonly Finding[] }> {
  const { parsed, scopes, roots } = analysis();
  const casts: Finding[] = [];
  const typeArguments: Finding[] = [];
  for (const file of parsed) {
    if (file.file.startsWith(GENERATED_PREFIX)) continue;
    const scope = scopes.get(file.file);
    if (scope === undefined) continue;
    const source = readFileSync(path.join(process.cwd(), file.file), "utf8");
    const lineOf = (needle: string): number =>
      source.slice(0, Math.max(0, source.indexOf(needle))).split("\n").length;
    const visit = (node: AstNode, enclosing: string): void => {
      const here = scopeName(node, enclosing);
      if (node.type === "TsAsExpression" || node.type === "TsTypeAssertion") {
        const annotation = child(node, "typeAnnotation");
        const brandRootsHere = (annotation === null ? [] : referencedNames(annotation)).flatMap(
          (name) => {
            const key = scope.bindings.get(name);
            return key === undefined ? [] : [...(roots.get(key) ?? [])];
          },
        );
        if (brandRootsHere.some((root) => fileOfKey(root) !== file.file) && annotation !== null) {
          const target = file.text(annotation);
          casts.push({ file: file.file, scope: here, target, line: lineOf(file.text(node)) });
        }
      }
      if (node.type === "CallExpression") {
        const callee = identifierName(child(node, "callee"));
        if (
          callee === "createRuntimeJsonSchemaValidator" &&
          child(node, "typeArguments") !== null
        ) {
          typeArguments.push({
            file: file.file,
            scope: here,
            target: file.text(node).slice(0, 80),
            line: lineOf(file.text(node)),
          });
        }
      }
      for (const inner of children(node)) visit(inner, here);
    };
    visit(file.ast, "(module)");
  }
  return { casts, typeArguments };
}

interface Allowed {
  readonly file: string;
  readonly scope: string;
  readonly target: string;
  readonly count?: number;
  /** 哪个分区删掉它，删法一句话。 */
  readonly removal: string;
}

const P1 = "P1 delivery + result-review + tasking";
const P2 = "P2 demand + evidence + requirement";
const P3 = "P3 endpoint + observation + pod + workspace";
const P4 = "P4 everything else";

const DELIVERY = "src/capabilities/delivery/service.ts";
const RESULT_REVIEW = "src/capabilities/result-review/service.ts";
const TASKING = "src/capabilities/tasking/service.ts";
const LIFECYCLE = "src/capabilities/demand/lifecycle.ts";
const REQUIREMENT = "src/capabilities/requirement/service.ts";
const POD = "src/capabilities/pod/service.ts";
const ENVELOPE_DEMAND = 'the append envelope\'s demandId is WakeflowDurableId<"demand"> (kernel)';
const REQUEST_FIELD = "the request field is already branded by the generated type";

const ALLOWED: readonly Allowed[] = [
  // P1 delivery + result-review + tasking
  {
    file: DELIVERY,
    scope: "openContext",
    target: 'WakeflowDurableId<"demand">',
    removal: `${P1}: drop the cast; ${ENVELOPE_DEMAND}`,
  },
  {
    file: DELIVERY,
    scope: "outcomeDraft",
    target: "Sha256Digest | null",
    count: 2,
    removal: `${P1}: drop both casts; ${REQUEST_FIELD} (inline or outcome file)`,
  },
  {
    file: DELIVERY,
    scope: "decideOutcome",
    target: "Sha256Digest | null",
    count: 2,
    removal: `${P1}: drop both casts; ${REQUEST_FIELD}`,
  },
  {
    file: RESULT_REVIEW,
    scope: "openContext",
    target: 'WakeflowDurableId<"demand">',
    removal: `${P1}: type the demandId parameter WakeflowDurableId<"demand">; drop the cast`,
  },
  {
    file: RESULT_REVIEW,
    scope: "anchorEvidenceInputOf",
    target: 'WakeflowDurableId<"evidence">',
    removal: `${P1}: drop the cast; ${REQUEST_FIELD}`,
  },
  {
    file: RESULT_REVIEW,
    scope: "reviewedOf",
    target: "Sha256Digest",
    removal: `${P1}: type DecisionBaseline.reviewUnitDigest Sha256Digest; drop the cast`,
  },
  {
    file: RESULT_REVIEW,
    scope: "executeImplementationDecision",
    target: 'WakeflowDurableId<"demand">',
    removal: `${P1}: drop the cast; ${REQUEST_FIELD}`,
  },
  {
    file: RESULT_REVIEW,
    scope: "executeTestDecision",
    target: 'WakeflowDurableId<"demand">',
    removal: `${P1}: drop the cast; ${REQUEST_FIELD}`,
  },
  {
    file: TASKING,
    scope: "testLineageOf",
    target: 'WakeflowDurableId<"target-task">',
    removal: `${P1}: drop the cast; ${REQUEST_FIELD}`,
  },
  {
    file: TASKING,
    scope: "assembleResult",
    target: 'WakeflowDurableId<"demand">',
    removal: `${P1}: drop the cast; ${ENVELOPE_DEMAND}`,
  },
  {
    file: TASKING,
    scope: "executeTargetTaskPlanningPublicRequest",
    target: 'WakeflowDurableId<"demand">',
    removal: `${P1}: drop the cast in open; ${ENVELOPE_DEMAND}`,
  },
  // P2 demand + evidence + requirement
  {
    file: "src/capabilities/demand/context.ts",
    scope: "publicationEnvelope",
    target: "Sha256Digest | null",
    removal: `${P2}: type the planDigest parameter Sha256Digest; drop the cast`,
  },
  {
    file: LIFECYCLE,
    scope: "completionCommand",
    target: 'WakeflowDurableId<"demand-event">',
    removal: `${P2}: LifecycleIds.eventId and TerminalPlan.eventId take the deriveDurableId brand`,
  },
  {
    file: LIFECYCLE,
    scope: "cancellationCommand",
    target: 'WakeflowDurableId<"demand">',
    removal: `${P2}: TerminalPlan.demandId takes the parseDemandId brand`,
  },
  {
    file: LIFECYCLE,
    scope: "cancellationCommand",
    target: 'WakeflowDurableId<"demand-event">',
    removal: `${P2}: as completionCommand`,
  },
  {
    file: LIFECYCLE,
    scope: "configuredPod",
    target: 'WakeflowDurableId<"pod">',
    removal: `${P2}: drop the cast; the archive manifest podId is branded by the generated type`,
  },
  {
    file: LIFECYCLE,
    scope: "applyContinueLocked",
    target: 'WakeflowDurableId<"demand-event">',
    removal: `${P2}: ContinuePlan.eventId takes the deriveDurableId brand`,
  },
  {
    file: LIFECYCLE,
    scope: "applyDecision",
    target: 'WakeflowDurableId<"demand-event">',
    removal: `${P2}: DecisionPlan.eventId takes the deriveDurableId brand`,
  },
  {
    file: "src/capabilities/demand/service.ts",
    scope: "requestedPod",
    target: 'WakeflowDurableId<"pod">',
    removal: `${P2}: type the podId parameter WakeflowDurableId<"pod">; drop the cast`,
  },
  {
    file: REQUIREMENT,
    scope: "assertOriginWindow",
    target: 'WakeflowDurableId<"window">',
    removal: `${P2}: drop the cast; ${REQUEST_FIELD}`,
  },
  {
    file: REQUIREMENT,
    scope: "recordDraft",
    target: 'WakeflowDurableId<"window">',
    removal: `${P2}: drop the cast; ${REQUEST_FIELD}`,
  },
  {
    file: REQUIREMENT,
    scope: "recordDraft",
    target: 'WakeflowDurableId<"requirement"> | null',
    removal: `${P2}: drop the cast; ${REQUEST_FIELD}`,
  },
  {
    file: REQUIREMENT,
    scope: "recordDraft",
    target: 'WakeflowDurableId<"requirement">',
    removal: `${P2}: drop the cast; ${REQUEST_FIELD}`,
  },
  {
    file: REQUIREMENT,
    scope: "candidateRecord",
    target: 'WakeflowDurableId<"requirement">',
    removal: `${P2}: deriveRequirementId returns WakeflowDurableId<"requirement">; PublishPlan/ClaimPlan carry it`,
  },
  {
    file: REQUIREMENT,
    scope: "planClaimTransition",
    target: "Sha256Digest",
    removal: `${P2}: drop the cast; ${REQUEST_FIELD}`,
  },
  {
    file: REQUIREMENT,
    scope: "executeRequirementPublicationRequest",
    target: "Sha256Digest | null",
    removal: `${P2}: drop the cast in parseRequest; ${REQUEST_FIELD}`,
  },
  // P3 endpoint + observation + pod + workspace
  {
    file: "src/capabilities/endpoint/service.ts",
    scope: "applyRegister",
    target: "Sha256Digest",
    removal: `${P3}: drop the cast; ${REQUEST_FIELD} (inline or helper file)`,
  },
  {
    file: "src/capabilities/endpoint/service.ts",
    scope: "applyReplace",
    target: "Sha256Digest",
    removal: `${P3}: as applyRegister`,
  },
  {
    file: POD,
    scope: "podOf",
    target: 'WakeflowDurableId<"pod">',
    removal: `${P3}: type the podId parameter WakeflowDurableId<"pod">; drop the cast`,
  },
  {
    file: POD,
    scope: "podWindowIds",
    target: 'WakeflowDurableId<"pod">',
    removal: `${P3}: as podOf`,
  },
  {
    file: POD,
    scope: "recoverPod",
    target: 'WakeflowDurableId<"pod">',
    removal: `${P3}: give the pod spec OperationId = WakeflowDurableId<"pod"> (kernel publication transaction); drop the cast`,
  },
  {
    file: "src/capabilities/workspace/maintain-workspace.ts",
    scope: "parseRequest",
    target: "Sha256Digest",
    removal: `${P3}: drop the cast; ${REQUEST_FIELD}`,
  },
  // P4 everything else: the two casts unrelated to Schemas (ruling 10)
  {
    file: "src/configuration/wakeflow-config-root-placement.ts",
    scope: "asPlacement",
    target: "WakeflowConfigPlacement",
    removal: `${P4}: build the two constants with parseWakeflowConfigPlacement (the owner's parser)`,
  },
  {
    file: "src/foundation/time/monotonic-deadline.ts",
    scope: "monotonicDeadlineRemaining",
    target: "MonotonicDuration",
    removal: `${P4}: move the subtraction into a constructor in monotonic-duration.ts (the owner)`,
  },
];

const allowedKey = (entry: Pick<Allowed, "file" | "scope" | "target">): string =>
  `${entry.file} ${entry.scope} as ${entry.target}`;

test("品牌值只由它的所有者造出：所有者模块与生成代码之外没有登记之外的品牌强转，登记表里没有失效的条目（L22）", () => {
  const { casts, typeArguments } = scan();
  deepEqual(
    typeArguments.map(
      (finding) =>
        `${finding.file}:${finding.line} ${finding.target} - the value type comes from the Schema constant`,
    ),
    [],
    "explicit type arguments to createRuntimeJsonSchemaValidator",
  );
  const found = new Map<string, Finding[]>();
  for (const finding of casts) {
    const key = allowedKey(finding);
    found.set(key, [...(found.get(key) ?? []), finding]);
  }
  const allowed = new Map(ALLOWED.map((entry) => [allowedKey(entry), entry]));
  deepEqual(
    casts
      .filter((finding) => !allowed.has(allowedKey(finding)))
      .map(
        (finding) =>
          `${finding.file}:${finding.line} ${finding.scope} as ${finding.target} - take the brand from the generated type or the owner's constructor`,
      ),
    [],
    "brand casts outside the owning modules",
  );
  deepEqual(
    ALLOWED.flatMap((entry) => {
      const matches = found.get(allowedKey(entry))?.length ?? 0;
      const expected = entry.count ?? 1;
      return matches === expected
        ? []
        : [`${allowedKey(entry)}: expected ${expected}, found ${matches}`];
    }),
    [],
    "allowlist entries that no longer match exactly",
  );
  equal(new Set(ALLOWED.map(allowedKey)).size, ALLOWED.length);
  ok(ALLOWED.every((entry) => [P1, P2, P3, P4].some((part) => entry.removal.startsWith(part))));
});

test("the guard sees through aliases: the durable id, the generated id types and the runtime Schema pair resolve to their foundation brands", () => {
  const { roots } = analysis();
  const rootsOf = (key: TypeKey): readonly string[] => [...(roots.get(key) ?? [])].sort();
  deepEqual(rootsOf("src/contracts/identity/wakeflow-durable-id.ts#WakeflowDurableId"), [
    "src/foundation/identity/uuid-v4.ts#PrefixedUuidV4",
  ]);
  deepEqual(
    rootsOf("src/contracts/generated/entrypoints/wakeflow-pod-request.generated.ts#Sha256Digest"),
    ["src/foundation/crypto/sha256.ts#Sha256Digest"],
  );
  deepEqual(rootsOf("src/foundation/schema/runtime-json-schema.ts#RuntimeJsonSchema"), [
    "src/foundation/schema/runtime-json-schema.ts#RuntimeJsonSchema",
  ]);
  // 时刻与路径照旧是品牌（由解析器授予），只是不从 Schema 推断。
  deepEqual(rootsOf("src/foundation/time/utc-instant.ts#UtcInstant"), [
    "src/foundation/time/utc-instant.ts#UtcInstant",
  ]);
});
