import { deepEqual, equal, ok } from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { parseSync } from "@swc/core";

/**
 * 级别 4（tooling 目录的缺省级别；做的事是 0 级的纯静态扫描：用 swc 在内存里解析 `src/` 的 `.ts`，
 * 不写盘、不起子进程，约 1 秒）：翻译带着它捕到的错误（1.4.5 层次计划第 9 节第 5 条，r5 R5-7；
 * open-items G3 的余项"规则没有静态检查守住"）。
 *
 * 规则：处理一个捕到的错误时造出的另一个错误，把捕到的那个作为 `cause` 传下去——公共信封的
 * `causeCode` / `causeReason` 与事故记录的每一层都从这条链上读。本测试在语法上判得出的四种形状里找
 * "造了别的错误却没提到捕到的那个值"的地方：
 *
 * 1. `catch`：`catch (e)`（含 `catch {}` 与 `.catch((e) => …)` 回调）的块体里——不进嵌套函数，也不进
 *    嵌套的 catch 子句（它们各自检查）——每个"产出"都要把 `e`（或 `const x = e` 的别名）作为值提到。
 * 2. `error-parameter`：一个函数的必填参数就是它要翻译的错误（类型是 `…Error` 类、它们的联合或
 *    `Readonly<…Error>`，或名为 `error` / `cause` / `caught` / `failure` 的 `unknown`）；函数体里的每个产出
 *    都要提到这个参数。
 * 3. `callback`：一个函数在 catch 里把捕到的值交给自己的某个参数（`translate(error)`、`refuse(error)`、
 *    `describe(error)`）就是转交帮手；按名字找到它的每个调用点，那个位置上的回调按第 2 条检查，第一个
 *    参数就是错误；没有参数的回调提不到它。`.catch(cb)` 也是这种帮手。
 * 4. `stored-failure`：catch 把它的绑定赋给块外的变量（`failure = error`、`failure ??= error`），catch
 *    之后在同一函数里、测试条件提到这个变量的分支中造出的产出，要提到条件里的那个变量。
 *
 * "产出"是：`throw` 一个不是捕到的值本身的东西（原样重抛不算）、`new …Error(…)`、调用名为
 * `fail…` / `throw…` / `reject…`（后跟大写字母或就是这几个词）的函数。"提到"是作为值出现（实参、
 * `{ cause: e }`、简写 `{ cause }`），`e.reason` 这种成员访问的对象不算。测试条件证明错误不存在的分支
 * （`p === undefined ? … :`、`if (p === undefined)`）不检查：转交帮手在那里不带错误调用回调。
 *
 * 有意不传 cause 的地方列在 `ALLOWED` 里，每条一句理由，键是文件、所在函数、形状与产出（不含行号，
 * 行号会漂）；键与次数都要和扫描结果完全相同，所以一条不再匹配任何地方的登记会让本测试失败。
 *
 * 看不见的（新代码若走这些路，评审者自己看）：
 * - 错误先放进对象字段、数组或闭包，之后在别处翻译；`switch` 或提前 `return` 里根据存下的错误做的翻译；
 * - 产出不是上面那三种写法：例如一个本地帮手返回一个错误值、或名字不以 fail/throw/reject 开头的
 *   抛出函数（`assertNotAborted`）；`failure(...)` 这类返回结果值的函数本来就不是错误；
 * - 转交帮手的调用经改名导入、`.call` / `.apply`、展开实参或函数值间接进行；转交帮手把错误存起来
 *   以后再交给回调，或经选项对象而不是自己的参数交出去；
 * - 第 2 条只认得类型或名字像错误的参数：一个参数名叫别的、类型是 `unknown` 的翻译函数看不见；
 * - 它判断不了"该不该传"：有意截断的地方由 `ALLOWED` 的理由说明，新加的截断要在评审里说服人；
 * - `src/hosts/claude-code/assets/` 下发布进工作区的独立脚本不在扫描里（它们是另外的进程，不在
 *   `WakeflowError` 的链上）。
 */

type Shape = "catch" | "error-parameter" | "callback" | "stored-failure";

interface Allowed {
  readonly file: string;
  readonly scope: string;
  readonly shape: Shape;
  readonly producer: string;
  readonly count?: number;
  /** 一句话：为什么这里的链必须在这里断。 */
  readonly reason: string;
}

const ABORT_FIRST =
  "中止优先：signal 已触发时以不带 cause 的 OperationAbortedError 取代这次 I/O 失败（中止没有更深的原因可报，边界也不带 cause）";
const INJECTED =
  '注入的回调抛出的东西不进错误（模块文档；测试钉住 `"cause" in error === false`）：外来的自由文本消息事故记录的脱敏认不出';

const ALLOWED: readonly Allowed[] = [
  {
    file: "src/entrypoints/wakeflow-mcp-stdio.ts",
    scope: "runWakeflowMcpStdio>close",
    shape: "callback",
    producer: 'throw new Error("Wakeflow MCP stdio shutdown failed.") via catch',
    reason:
      "stderr 只写稳定摘要（模块文档）；带 cause 的错误成了未处理的拒绝时 Node 会把原始消息与栈打到 stderr",
  },
  {
    file: "src/kernel/error.ts",
    scope: "toWakeflowError",
    shape: "error-parameter",
    producer: 'new WakeflowError("io-failure")',
    reason:
      "边界上的中止翻译不带 cause：没有更深的原因可报，公开细节与内核预检相同（测试钉住 `failure.cause === undefined`）",
  },
  {
    file: "src/governance/evidence-publication/managed-evidence-publication-application-service.ts",
    scope: "contextualizeFailure",
    shape: "error-parameter",
    producer: "new ManagedEvidencePublicationApplicationServiceError(…)",
    reason:
      "不是翻译：同一层的错误重建一次以带上发布效果的权威，沿用原来那个错误的 cause（`mapped.cause`）",
  },
  {
    file: "src/foundation/crypto/sha256-hasher.ts",
    scope: "Sha256Hasher.constructor",
    shape: "catch",
    producer: 'fail("initialization-failure")',
    reason:
      "node:crypto 的外来异常（OpenSSL 消息不进错误，模块文档）；ERR_* 不是 errno，也没有 reason，传了也投影不出东西",
  },
  {
    file: "src/foundation/crypto/sha256-hasher.ts",
    scope: "Sha256Hasher.update",
    shape: "catch",
    producer: 'fail("update-failure")',
    reason: "同上：Hash.update 的外来异常",
  },
  {
    file: "src/foundation/crypto/sha256-hasher.ts",
    scope: "Sha256Hasher.digest",
    shape: "catch",
    producer: 'fail("digest-failure")',
    reason: "同上：Hash.digest 的外来异常",
  },
  {
    file: "src/foundation/crypto/sha256.ts",
    scope: "computeSha256Hex",
    shape: "catch",
    producer: 'fail("hash-failure")',
    reason: "同上：一次性摘要的外来异常（模块文档：不回显 Node/OpenSSL 消息或底层原因）",
  },
  {
    file: "src/foundation/data/canonical-json.ts",
    scope: "canonicalizeAdmittedValue",
    shape: "catch",
    producer: 'fail("canonicalizer-failure")',
    reason:
      "第三方 canonicalize 的异常统一映射，不暴露依赖的消息与原因链（模块文档）；已准入的 JSON 走不到",
  },
  {
    file: "src/foundation/data/deterministic-json-document.ts",
    scope: "renderAdmitted",
    shape: "catch",
    producer: 'fail("render-failure")',
    reason: "JSON.stringify 的 TypeError 会引用成员名（循环结构）：不可信数据的片段",
  },
  {
    file: "src/foundation/data/deterministic-json-document.ts",
    scope: "parseDeterministicJsonDocument",
    shape: "catch",
    producer: 'fail("json-syntax")',
    reason:
      "JSON.parse 的 SyntaxError 引用文件文本的片段；它没有 reason 也没有 errno，传了公开结果不变",
  },
  {
    file: "src/foundation/data/json-value.ts",
    scope: "parseValue",
    shape: "catch",
    producer: 'fail("proxy")',
    reason: "只有已撤销的 Proxy 会在这里失败：不得读取代理目标或向外暴露原始异常（代码注释）",
  },
  {
    file: "src/foundation/identity/uuid-v4.ts",
    scope: "createUuidV4",
    shape: "catch",
    producer: 'fail("factory-failure")',
    reason: INJECTED,
  },
  {
    file: "src/foundation/time/monotonic-clock.ts",
    scope: "readMonotonicClock",
    shape: "catch",
    producer: 'fail("clock-failure")',
    reason: INJECTED,
  },
  {
    file: "src/foundation/time/wall-clock.ts",
    scope: "readUtcWallClock",
    shape: "catch",
    producer: 'fail("clock-failure")',
    reason: INJECTED,
  },
  {
    file: "src/foundation/time/wall-clock.ts",
    scope: "readUtcWallClock",
    shape: "catch",
    producer: 'fail("clock-result")',
    reason: "注入时钟的返回值不进错误（模块文档；测试钉住 resultError 没有 cause）",
  },
  {
    file: "src/foundation/text/utf8.ts",
    scope: "decodeUtf8",
    shape: "catch",
    producer: 'fail("decode-failure")',
    reason:
      "不可信字节的解码失败（测试钉住没有 cause）；TextDecoder 的消息固定，传了也投影不出东西",
  },
  {
    file: "src/foundation/text/utf8.ts",
    scope: "encodeUtf8",
    shape: "catch",
    producer: 'fail("encode-failure")',
    reason: "TextEncoder 对字符串不抛；与解码同一个模块约定（1.3.0 §13.243）",
  },
  {
    file: "src/foundation/filesystem/durable-atomic-file-stage-io.ts",
    scope: "writeExactBytes",
    shape: "catch",
    producer: "throwIfAborted(signal)",
    reason: ABORT_FIRST,
  },
  {
    file: "src/foundation/filesystem/durable-file-candidate.ts",
    scope: "writeAll",
    shape: "catch",
    producer: "throwIfAborted(signal)",
    reason: ABORT_FIRST,
  },
  {
    file: "src/foundation/filesystem/durable-file-candidate.ts",
    scope: "verifyBytes",
    shape: "catch",
    producer: "throwIfAborted(signal)",
    reason: ABORT_FIRST,
  },
  {
    file: "src/foundation/filesystem/durable-file-copy-candidate.ts",
    scope: "writeChunk",
    shape: "catch",
    producer: "throwIfAborted(signal)",
    reason: ABORT_FIRST,
  },
  {
    file: "src/foundation/filesystem/durable-file-copy-candidate.ts",
    scope: "copySourceBytes",
    shape: "catch",
    producer: "throwIfAborted(signal)",
    count: 2,
    reason: ABORT_FIRST,
  },
  {
    file: "src/foundation/filesystem/durable-file-copy-candidate.ts",
    scope: "verifyCandidate",
    shape: "catch",
    producer: "throwIfAborted(signal)",
    count: 2,
    reason: ABORT_FIRST,
  },
  {
    file: "src/foundation/filesystem/stable-directory-read.ts",
    scope: "enumerateNames",
    shape: "catch",
    producer: "throwIfAborted(signal)",
    reason: ABORT_FIRST,
  },
  {
    file: "src/foundation/filesystem/stable-file-read.ts",
    scope: "readExactFile",
    shape: "catch",
    producer: "throwIfAborted(signal)",
    count: 2,
    reason: ABORT_FIRST,
  },
  {
    file: "src/workspace/maintenance/wakeflow-maintenance-execution-preview.ts",
    scope: "previewWakeflowMaintenanceExecution",
    shape: "catch",
    producer: "throwIfAborted(…)",
    reason: ABORT_FIRST,
  },
];

// ---- 语法树 ----------------------------------------------------------------------

interface AstNode {
  readonly type: string;
  readonly [field: string]: unknown;
}

function isNode(value: unknown): value is AstNode {
  return (
    typeof value === "object" && value !== null && "type" in value && typeof value.type === "string"
  );
}

function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === "object" && value !== null;
}

function field(node: AstNode | null | undefined, name: string): AstNode | null {
  const value = node?.[name];
  return isNode(value) ? value : null;
}

function nodes(node: AstNode | null | undefined, name: string): readonly AstNode[] {
  const value = node?.[name];
  return Array.isArray(value) ? value.filter(isNode) : [];
}

function stringField(node: AstNode | null | undefined, name: string): string | null {
  const value = node?.[name];
  return typeof value === "string" ? value : null;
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

/** 调用的实参表达式（swc 把它们包在 `{ spread, expression }` 里）。 */
function argumentsOf(call: AstNode): readonly AstNode[] {
  const value = call.arguments;
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry: unknown) => {
    if (!isRecord(entry)) return [];
    const expression = entry.expression;
    return isNode(expression) ? [expression] : [];
  });
}

function spanStart(node: AstNode): number {
  const span = node.span;
  return isRecord(span) && typeof span.start === "number" ? span.start : 0;
}

const FUNCTION_TYPES = new Set([
  "FunctionDeclaration",
  "FunctionExpression",
  "ArrowFunctionExpression",
]);
const isFunction = (node: AstNode | null): boolean =>
  node !== null && FUNCTION_TYPES.has(node.type);
const PRODUCER_CALL = /^(?:fail|throw|reject)(?:[A-Z0-9][A-Za-z0-9]*)?$/u;
const ERROR_PARAMETER_NAMES = new Set(["error", "cause", "caught", "failure"]);

function calleeName(call: AstNode): string | null {
  const callee = field(call, "callee");
  if (callee?.type === "Identifier") return stringField(callee, "value");
  if (callee?.type === "MemberExpression") return stringField(field(callee, "property"), "value");
  return null;
}

function identifierName(node: AstNode | null): string | null {
  return node?.type === "Identifier" ? stringField(node, "value") : null;
}

/** 一个参数（`Parameter` 或箭头函数的裸模式）的标识符；解构、可选与带缺省值的参数为 null。 */
function requiredParameter(parameter: AstNode | undefined): AstNode | null {
  const pattern = parameter?.type === "Parameter" ? field(parameter, "pat") : (parameter ?? null);
  if (pattern?.type !== "Identifier" || pattern.optional === true) return null;
  return pattern;
}

function parametersOf(fn: AstNode): readonly AstNode[] {
  return nodes(fn, "params");
}

/** `name` 作为值出现（不是成员访问的对象或属性，不是对象字面量的键）。 */
function mentions(node: AstNode | null, names: ReadonlySet<string>): boolean {
  if (node === null || names.size === 0) return false;
  const visit = (current: AstNode, parent: AstNode | null, key: string): boolean => {
    if (current.type === "Identifier") {
      const name = stringField(current, "value");
      if (name === null || !names.has(name)) return false;
      const memberSide = parent?.type === "MemberExpression";
      const propertyKey = parent?.type === "KeyValueProperty" && key === "key";
      return !memberSide && !propertyKey;
    }
    for (const [childKey, value] of Object.entries(current)) {
      if (childKey === "span") continue;
      for (const child of childNodes(value)) if (visit(child, current, childKey)) return true;
    }
    return false;
  };
  return visit(node, null, "");
}

/** 一个字段值里的节点（穿过不带 `type` 的包装），给 `mentions` 带着父节点与字段名往下走。 */
function childNodes(value: unknown): readonly AstNode[] {
  if (Array.isArray(value)) return value.flatMap((entry: unknown) => childNodes(entry));
  if (isNode(value)) return [value];
  if (isRecord(value))
    return Object.entries(value).flatMap(([key, inner]) =>
      key === "span" ? [] : childNodes(inner),
    );
  return [];
}

function literalLabel(node: AstNode | undefined): string {
  if (node === undefined) return "";
  if (node.type === "StringLiteral") return JSON.stringify(stringField(node, "value"));
  if (node.type === "Identifier") return stringField(node, "value") ?? "…";
  return "…";
}

interface Producer {
  readonly node: AstNode;
  /** 要检查的表达式：调用或构造本身，或 `throw` 的实参。 */
  readonly subject: AstNode | null;
  readonly label: string;
}

/** 测试条件里 `name === undefined`（或 `== null`）一类的比较：返回被证明不存在的那一侧。 */
function undefinedBranch(
  test: AstNode | null,
  names: ReadonlySet<string>,
): "consequent" | "alternate" | null {
  if (test?.type !== "BinaryExpression") return null;
  const operator = stringField(test, "operator");
  const left = field(test, "left");
  const right = field(test, "right");
  const isAbsent = (node: AstNode | null) =>
    node?.type === "NullLiteral" || identifierName(node) === "undefined";
  const isSubject = (node: AstNode | null) => {
    const name = identifierName(node);
    return name !== null && names.has(name);
  };
  if (!((isSubject(left) && isAbsent(right)) || (isSubject(right) && isAbsent(left)))) return null;
  if (operator === "===" || operator === "==") return "consequent";
  if (operator === "!==" || operator === "!=") return "alternate";
  return null;
}

/** 一个节点本身是不是产出（`names` 是捕到的值的名字：原样重抛它们不算）。 */
function asProducer(node: AstNode, names: ReadonlySet<string>): Producer | null {
  if (node.type === "ThrowStatement") {
    const argument = field(node, "argument");
    const thrown = identifierName(argument);
    if (thrown !== null && names.has(thrown)) return null;
    return { node, subject: argument, label: `throw ${describe(argument)}` };
  }
  if (node.type === "NewExpression") {
    const callee = identifierName(field(node, "callee"));
    if (callee === null || !/Error$/u.test(callee)) return null;
    return { node, subject: node, label: `new ${callee}(${literalLabel(argumentsOf(node)[0])})` };
  }
  if (node.type === "CallExpression") {
    const name = calleeName(node);
    if (name === null || !PRODUCER_CALL.test(name)) return null;
    return { node, subject: node, label: `${name}(${literalLabel(argumentsOf(node)[0])})` };
  }
  return null;
}

/** `body` 里的产出：不进嵌套函数与嵌套的 catch 子句；`names` 被证明不存在的分支跳过。 */
function producersIn(body: AstNode | null, names: ReadonlySet<string>): readonly Producer[] {
  const out: Producer[] = [];
  const visit = (node: AstNode, depth: number): void => {
    if (depth > 0 && (isFunction(node) || node.type === "CatchClause")) return;
    if (node.type === "IfStatement" || node.type === "ConditionalExpression") {
      const test = field(node, "test");
      const skip = undefinedBranch(test, names);
      const consequent = field(node, "consequent");
      const alternate = field(node, "alternate");
      if (test !== null) visit(test, depth + 1);
      if (consequent !== null && skip !== "consequent") visit(consequent, depth + 1);
      if (alternate !== null && skip !== "alternate") visit(alternate, depth + 1);
      return;
    }
    const producer = asProducer(node, names);
    if (producer !== null) {
      out.push(producer);
      return;
    }
    for (const child of children(node)) visit(child, depth + 1);
  };
  if (body !== null) visit(body, 0);
  return out;
}

function describe(node: AstNode | null): string {
  if (node === null) return "?";
  if (node.type === "Identifier") return stringField(node, "value") ?? "?";
  if (node.type === "NewExpression") {
    return `new ${identifierName(field(node, "callee")) ?? "?"}(${literalLabel(argumentsOf(node)[0])})`;
  }
  if (node.type === "CallExpression") return `${calleeName(node) ?? "?"}(…)`;
  return node.type;
}

/** 一个参数是不是它要翻译的错误：必填，类型是 `…Error`（含联合与 `Readonly<>`），或错误名的 `unknown`。 */
function isErrorParameter(identifier: AstNode | null): boolean {
  if (identifier === null) return false;
  const annotation = field(field(identifier, "typeAnnotation"), "typeAnnotation");
  const name = stringField(identifier, "value") ?? "";
  if (annotation === null) return false;
  if (annotation.type === "TsKeywordType") {
    return stringField(annotation, "kind") === "unknown" && ERROR_PARAMETER_NAMES.has(name);
  }
  return errorTypeReference(annotation);
}

function errorTypeReference(type: AstNode): boolean {
  if (type.type === "TsUnionType") return nodes(type, "types").every(errorTypeReference);
  if (type.type !== "TsTypeReference") return false;
  const name = identifierName(field(type, "typeName")) ?? "";
  if (name === "Readonly") {
    const argument = nodes(field(type, "typeParams"), "params")[0];
    return argument !== undefined && errorTypeReference(argument);
  }
  return /Error$/u.test(name);
}

// ---- 扫描 ------------------------------------------------------------------------

interface Finding {
  readonly file: string;
  readonly line: number;
  readonly scope: string;
  readonly shape: Shape;
  readonly producer: string;
}

interface ParsedFile {
  readonly file: string;
  readonly ast: AstNode;
  readonly lineOf: (offset: number) => number;
}

function sourceFiles(directory: string): string[] {
  const files: string[] = [];
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const absolute = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      const published =
        entry.name === "assets" && directory.endsWith(path.join("hosts", "claude-code"));
      if (entry.name !== "generated" && !published) files.push(...sourceFiles(absolute));
    } else if (entry.name.endsWith(".ts") && !entry.name.endsWith(".d.ts")) files.push(absolute);
  }
  return files;
}

function parseFile(absolute: string): ParsedFile {
  // 句首放一个哨兵语句：swc 的位置在多次解析之间累加，哨兵的起点就是这个文件的第 0 个字节。
  const text = `0;\n${readFileSync(absolute, "utf8")}`;
  const parsed: unknown = parseSync(text, { syntax: "typescript", target: "es2024" });
  if (!isNode(parsed)) throw new Error(`swc returned no module for ${absolute}`);
  const base = spanStart(nodes(parsed, "body")[0] ?? parsed);
  const bytes = Buffer.from(text, "utf8");
  const newlines: number[] = [];
  for (let index = 0; index < bytes.length; index += 1)
    if (bytes[index] === 10) newlines.push(index);
  const lineOf = (offset: number): number => {
    const target = offset - base;
    let count = 0;
    for (const at of newlines) {
      if (at >= target) break;
      count += 1;
    }
    return count;
  };
  return {
    file: path.relative(process.cwd(), absolute).split(path.sep).join("/"),
    ast: parsed,
    lineOf,
  };
}

/** 转交帮手：在 catch 里把捕到的值交给自己某个参数的具名函数；值是那个参数的位置。 */
function forwardingHelpers(files: readonly ParsedFile[]): ReadonlyMap<string, number> {
  const helpers = new Map<string, number>([["catch", 0]]);
  const visit = (
    node: AstNode,
    owner: { readonly name: string; readonly fn: AstNode } | null,
  ): void => {
    let current = owner;
    if (node.type === "FunctionDeclaration") {
      const name = identifierName(field(node, "identifier"));
      if (name !== null) current = { name, fn: node };
    }
    if (node.type === "VariableDeclarator" && isFunction(field(node, "init"))) {
      const name = identifierName(field(node, "id"));
      const init = field(node, "init");
      if (name !== null && init !== null) current = { name, fn: init };
    }
    if (node.type === "CatchClause" && current !== null) {
      const caught = identifierName(field(node, "param"));
      const parameterNames = parametersOf(current.fn).map((parameter) =>
        stringField(requiredParameter(parameter) ?? field(parameter, "pat"), "value"),
      );
      if (caught !== null) {
        const calls = (inner: AstNode): void => {
          if (inner.type === "CallExpression") {
            const callee = identifierName(field(inner, "callee"));
            const index = callee === null ? -1 : parameterNames.indexOf(callee);
            const handsOver = argumentsOf(inner).some(
              (argument) => identifierName(argument) === caught,
            );
            if (index >= 0 && handsOver) helpers.set(current.name, index);
          }
          for (const child of children(inner)) calls(child);
        };
        calls(field(node, "body") ?? node);
      }
    }
    for (const child of children(node)) visit(child, current);
  };
  for (const { ast } of files) visit(ast, null);
  return helpers;
}

/** 一个文件里的报告与检查：检查一段代码里的产出，没提到 `names` 的记一条。 */
interface FileChecker {
  readonly report: (
    shape: Shape,
    scope: readonly string[],
    producer: Producer,
    suffix?: string,
  ) => void;
  readonly check: (
    shape: Shape,
    scope: readonly string[],
    body: AstNode | null,
    names: ReadonlySet<string>,
    suffix?: string,
  ) => void;
}

function fileChecker(
  file: string,
  lineOf: (offset: number) => number,
  findings: Finding[],
): FileChecker {
  const report: FileChecker["report"] = (shape, scope, producer, suffix = "") =>
    findings.push({
      file,
      line: lineOf(spanStart(producer.node)),
      scope: scope.join(">") || "<module>",
      shape,
      producer: `${producer.label}${suffix}`,
    });
  const check: FileChecker["check"] = (shape, scope, body, names, suffix = "") => {
    for (const producer of producersIn(body, names)) {
      if (names.size === 0 || !mentions(producer.subject, names))
        report(shape, scope, producer, suffix);
    }
  };
  return { report, check };
}

/** 所在函数的名字：具名函数、赋给变量的函数、`类.方法`、构造器、对象字面量的方法；不是这些为 null。 */
function scopeName(node: AstNode, className: string | null): string | null {
  switch (node.type) {
    case "FunctionDeclaration":
      return identifierName(field(node, "identifier"));
    case "VariableDeclarator":
      return isFunction(field(node, "init")) ? identifierName(field(node, "id")) : null;
    case "ClassMethod":
      return `${className ?? "?"}.${identifierName(field(node, "key")) ?? "?"}`;
    case "Constructor":
      return `${className ?? "?"}.constructor`;
    case "KeyValueProperty":
      return isFunction(field(node, "value")) ? identifierName(field(node, "key")) : null;
    case "MethodProperty":
      return identifierName(field(node, "key"));
    default:
      return null;
  }
}

/** 形状 1：catch 子句的块体，捕到的值与它的 `const x = e` 别名。 */
function checkCatch(node: AstNode, scope: readonly string[], checker: FileChecker): void {
  const bound = identifierName(field(node, "param"));
  const names = new Set<string>(bound === null ? [] : [bound]);
  const aliases = (inner: AstNode, depth: number): void => {
    if (depth > 0 && isFunction(inner)) return;
    if (inner.type === "VariableDeclarator") {
      const from = identifierName(field(inner, "init"));
      const to = identifierName(field(inner, "id"));
      if (from !== null && to !== null && names.has(from)) names.add(to);
    }
    for (const child of children(inner)) aliases(child, depth + 1);
  };
  aliases(field(node, "body") ?? node, 0);
  checker.check("catch", scope, field(node, "body"), names);
}

/** 函数本身（类方法与对象方法的函数在 `function` 字段里，swc 的写法）；不是函数为 null。 */
function functionOf(node: AstNode): AstNode | null {
  if (node.type === "ClassMethod" || node.type === "MethodProperty")
    return field(node, "function") ?? node;
  return isFunction(node) ? node : null;
}

/** 形状 2：参数就是要翻译的错误。 */
function checkErrorParameters(fn: AstNode, scope: readonly string[], checker: FileChecker): void {
  const errorParameters = parametersOf(fn)
    .map(requiredParameter)
    .filter(isErrorParameter)
    .flatMap((identifier) => stringField(identifier, "value") ?? []);
  if (errorParameters.length > 0) {
    checker.check("error-parameter", scope, field(fn, "body"), new Set(errorParameters));
  }
}

/** 形状 3：交给转交帮手的回调，第一个参数是错误。 */
function checkCallback(
  call: AstNode,
  helpers: ReadonlyMap<string, number>,
  scope: readonly string[],
  checker: FileChecker,
): void {
  const helper = calleeName(call);
  const index = helper === null ? undefined : helpers.get(helper);
  const callback = index === undefined ? undefined : argumentsOf(call)[index];
  if (callback === undefined || !isFunction(callback)) return;
  const parameter = parametersOf(callback)[0];
  const first = requiredParameter(parameter) ?? field(parameter, "pat");
  const name = identifierName(first);
  checker.check(
    "callback",
    scope,
    field(callback, "body"),
    new Set(name === null ? [] : [name]),
    ` via ${helper}`,
  );
}

function scan(): readonly Finding[] {
  const files = sourceFiles(path.join(process.cwd(), "src")).map(parseFile);
  const helpers = forwardingHelpers(files);
  const findings: Finding[] = [];
  for (const { file, ast, lineOf } of files) {
    const checker = fileChecker(file, lineOf, findings);
    const visit = (node: AstNode, scope: readonly string[], owner: string | null): void => {
      const className =
        node.type === "ClassDeclaration" ? identifierName(field(node, "identifier")) : owner;
      const name = scopeName(node, className);
      const nested = name === null ? scope : [...scope, name];
      if (node.type === "CatchClause") checkCatch(node, nested, checker);
      if (node.type === "CallExpression") checkCallback(node, helpers, nested, checker);
      const fn = functionOf(node);
      if (fn !== null) checkErrorParameters(fn, nested, checker);
      if (fn !== null || node.type === "Constructor")
        storedFailures(fn ?? node, nested, checker.report);
      for (const child of children(node)) visit(child, nested, className);
    };
    visit(ast, [], null);
  }
  return findings;
}

function storedFailures(
  fn: AstNode,
  scope: readonly string[],
  report: (shape: Shape, scope: readonly string[], producer: Producer) => void,
): void {
  const body = field(fn, "body");
  if (body === null) return;
  const stored = new Set<string>();
  const stores = (node: AstNode, depth: number): void => {
    if (depth > 0 && isFunction(node)) return;
    if (node.type === "CatchClause") {
      const caught = identifierName(field(node, "param"));
      const assignments = (inner: AstNode): void => {
        if (isFunction(inner)) return;
        if (
          inner.type === "AssignmentExpression" &&
          identifierName(field(inner, "right")) === caught
        ) {
          const target = identifierName(field(inner, "left"));
          if (target !== null && caught !== null) stored.add(target);
        }
        for (const child of children(inner)) assignments(child);
      };
      assignments(field(node, "body") ?? node);
    }
    for (const child of children(node)) stores(child, depth + 1);
  };
  stores(body, 0);
  if (stored.size === 0) return;
  const walk = (node: AstNode, guards: ReadonlySet<string>, depth: number): void => {
    if (depth > 0 && (isFunction(node) || node.type === "CatchClause")) return;
    if (node.type === "IfStatement" || node.type === "ConditionalExpression") {
      const test = field(node, "test");
      const named = new Set(guards);
      for (const name of stored) if (mentionsAnywhere(test, name)) named.add(name);
      const consequent = field(node, "consequent");
      const alternate = field(node, "alternate");
      if (consequent !== null) walk(consequent, named, depth + 1);
      if (alternate !== null) walk(alternate, guards, depth + 1);
      return;
    }
    const producer = guards.size > 0 ? asProducer(node, guards) : null;
    if (producer !== null) {
      if (!mentions(producer.subject, guards)) report("stored-failure", scope, producer);
      return;
    }
    for (const child of children(node)) walk(child, guards, depth + 1);
  };
  walk(body, new Set(), 0);
}

function mentionsAnywhere(node: AstNode | null, name: string): boolean {
  if (node === null) return false;
  if (node.type === "Identifier" && stringField(node, "value") === name) return true;
  return children(node).some((child) => mentionsAnywhere(child, name));
}

// ---- 断言 ------------------------------------------------------------------------

const keyOf = (entry: {
  readonly file: string;
  readonly scope: string;
  readonly shape: Shape;
  readonly producer: string;
}) => `${entry.file} | ${entry.scope} | ${entry.shape} | ${entry.producer}`;

test("翻译带着它捕到的错误：四种形状里没有登记之外的截断，登记表里没有失效的条目（r5 R5-7）", () => {
  const findings = scan();
  ok(findings.length >= ALLOWED.length, "the scan reached the allowlisted sites");
  const found = new Map<string, Finding[]>();
  for (const finding of findings) {
    const key = keyOf(finding);
    found.set(key, [...(found.get(key) ?? []), finding]);
  }
  const allowed = new Map(ALLOWED.map((entry) => [keyOf(entry), entry]));
  deepEqual(
    findings
      .filter((finding) => !allowed.has(keyOf(finding)))
      .map(
        (finding) =>
          `${finding.file}:${finding.line} ${finding.scope} [${finding.shape}] ${finding.producer} - pass the caught error as cause, or allowlist it with a reason`,
      ),
    [],
    "translations that drop the error they caught",
  );
  deepEqual(
    ALLOWED.flatMap((entry) => {
      const matches = found.get(keyOf(entry))?.length ?? 0;
      const expected = entry.count ?? 1;
      return matches === expected
        ? []
        : [`${keyOf(entry)}: expected ${expected}, found ${matches}`];
    }),
    [],
    "allowlist entries that no longer match exactly",
  );
  equal(new Set(ALLOWED.map(keyOf)).size, ALLOWED.length);
});
