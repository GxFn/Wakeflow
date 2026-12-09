import { deepEqual, equal, ok } from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";

import { SHA256_DIGEST_PATTERN_SOURCE } from "../../src/contracts/generated/foundation/sha256-digest.generated.js";
import { UUID_V4_PATTERN_SOURCE } from "../../src/contracts/generated/foundation/uuid-v4.generated.js";
import {
  parseWakeflowDurableIdOfKind,
  WAKEFLOW_DURABLE_ID_KINDS,
} from "../../src/contracts/identity/wakeflow-durable-id.js";
import { parseWakeflowWindowHostBindingId } from "../../src/contracts/identity/wakeflow-window-host-binding-id.js";
import { parseSha256Digest } from "../../src/foundation/crypto/sha256.js";
import { parseUuidV4 } from "../../src/foundation/identity/uuid-v4.js";
import { parseWakeflowMaintenanceOperationId } from "../../src/workspace/maintenance/wakeflow-maintenance-operation-id.js";

/**
 * 0 级（纯逻辑）：每一份 Schema（请求、结果、持久文档）里每一条标识与摘要形状的 `pattern` 都是一条规范的
 * 词法规则，并与代码信赖的领域解析器逐字一致（open-items L22，裁定 3、5、8）。
 *
 * Schema 生成器凭这几条规则给类型加品牌：`^<prefix>_<uuid v4>$` 是 `PrefixedUuidV4<"prefix">`，
 * `^<uuid v4>$` 是 `UuidV4`，摘要规则是 `Sha256Digest`。入口的一次 Schema 运行因此就是这些值唯一的
 * 词法检查，下游不再解析、也不强转。一条形状像标识、却不是规范规则的 pattern 会被生成器静默地留成
 * `string`；本测试让它失败。前缀要么有领域解析器（在一组边界样本上与 Schema 判定相同），要么登记为
 * 宿主文本（规则就是前缀加 UUID v4，品牌照给，服务端只转交不解析）。哪些前缀有解析器是运行时知识，
 * 所以这张表在这里，不在生成器里。
 */

const SCHEMA_ROOT = path.join(process.cwd(), "src/contracts/schemas");
const UUID_V4_CORE = UUID_V4_PATTERN_SOURCE.slice(1, -1);
const UUID_SAMPLE = "0f8fad5b-d9cb-469f-a165-70867728950e";

type DomainParser = (value: string) => unknown;

/** 有领域解析器的前缀（不含 `_`）；空串是不带前缀的 UUID。 */
const DOMAIN_RULES: ReadonlyMap<string, DomainParser> = new Map<string, DomainParser>([
  ...WAKEFLOW_DURABLE_ID_KINDS.map(
    (kind) => [kind, (value: string) => parseWakeflowDurableIdOfKind(value, kind)] as const,
  ),
  ["maintenance_operation", (value) => parseWakeflowMaintenanceOperationId(value)],
  ["window_binding", (value) => parseWakeflowWindowHostBindingId(value)],
  ["", (value) => parseUuidV4(value)],
]);

/**
 * 宿主文本前缀：Claude 桌面会话 id `local_<uuid v4>`（定位子载荷，`claude-code-window-transport-ports.ts`）。
 * 服务端只转交，不解析；它的规则就是前缀加 UUID v4，样本按这条规则比。
 */
const HOST_TEXT_PREFIXES: ReadonlySet<string> = new Set(["local"]);

function hostTextRule(prefix: string): DomainParser {
  return (value) => {
    if (!value.startsWith(`${prefix}_`)) throw new Error("prefix");
    return parseUuidV4(value.slice(prefix.length + 1));
  };
}

/**
 * 带着标识的标签：整条不是标识，生成器照旧留成 `string`，这是对的——它不是谁的品牌。这样的规则逐字登记在这里，
 * 嵌着的那一段必须是有领域解析器的 `<prefix>_<UUID v4>`，并在同一组边界样本上与解析器判定相同。Schema 里出现
 * 没登记的写法时测试失败：加一条登记，不放宽下面的规则。
 *
 * 验收条目的标签（`demandFrontier.uncovered`，1.4.12 N1）：源需求的写 `ac-N`，supplement 包的写
 * `<requirementId>/ac-N`（`demand-acceptance-coverage.ts`）。
 */
const EMBEDDED_ID_LABELS: ReadonlyMap<
  string,
  Readonly<{ prefix: string; plain: string; around: (id: string) => string }>
> = new Map([
  [
    `^(requirement_${UUID_V4_CORE}/)?ac-[1-9][0-9]{0,2}$`,
    { prefix: "requirement", plain: "ac-1", around: (id: string) => `${id}/ac-1` },
  ],
]);

/** 生成器的推断不进这些关键字（数据或只做判定的子树）；这里收集的范围与它相同。 */
const SKIPPED_KEYWORDS: ReadonlySet<string> = new Set([
  "const",
  "default",
  "enum",
  "examples",
  "if",
  "not",
]);

interface PatternSite {
  readonly where: string;
  readonly pattern: string;
  readonly type: unknown;
}

function collectPatterns(node: unknown, where: string, into: PatternSite[]): void {
  if (Array.isArray(node)) {
    node.forEach((entry, index) => {
      collectPatterns(entry, `${where}/${index}`, into);
    });
    return;
  }
  if (node === null || typeof node !== "object") return;
  const record = node as Readonly<Record<string, unknown>>;
  if (typeof record.pattern === "string") {
    into.push({ where, pattern: record.pattern, type: record.type });
  }
  for (const [key, value] of Object.entries(record)) {
    if (key !== "pattern" && !SKIPPED_KEYWORDS.has(key)) {
      collectPatterns(value, `${where}/${key}`, into);
    }
  }
}

function schemaFiles(directory: string): readonly string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const absolute = path.join(directory, entry.name);
    if (entry.isDirectory()) return schemaFiles(absolute);
    return entry.name.endsWith(".schema.json") ? [absolute] : [];
  });
}

const SCHEMA_COUNT = schemaFiles(SCHEMA_ROOT).length;

const SITES: readonly PatternSite[] = (() => {
  const sites: PatternSite[] = [];
  for (const file of schemaFiles(SCHEMA_ROOT)) {
    const relative = path.relative(SCHEMA_ROOT, file).split(path.sep).join("/");
    collectPatterns(JSON.parse(readFileSync(file, "utf8")), relative, sites);
  }
  return Object.freeze(sites);
})();

/** Ajv 用 `u` 标志编译 `pattern`。 */
function schemaAccepts(pattern: string, value: string): boolean {
  return new RegExp(pattern, "u").test(value);
}

function domainAccepts(parse: DomainParser, value: string): boolean {
  try {
    parse(value);
    return true;
  } catch {
    return false;
  }
}

/** 一个前缀的边界样本：合法值，以及大小写、版本、变体、前缀、首尾与长度各错一处的值。 */
function idSamples(prefix: string): readonly string[] {
  const head = prefix === "" ? "" : `${prefix}_`;
  return [
    `${head}${UUID_SAMPLE}`,
    `${head}${UUID_SAMPLE.toUpperCase()}`,
    `${head}0f8fad5b-d9cb-169f-a165-70867728950e`,
    `${head}0f8fad5b-d9cb-469f-c165-70867728950e`,
    `${head}0f8fad5b-d9cb-469f-a165-70867728950`,
    `${head}${UUID_SAMPLE}0`,
    `${head}${UUID_SAMPLE}\n`,
    ` ${head}${UUID_SAMPLE}`,
    `${head}${head}${UUID_SAMPLE}`,
    `other_${UUID_SAMPLE}`,
    UUID_SAMPLE,
    head,
    "",
  ];
}

test("the walk covers every Schema in the catalog, requests, results and persisted documents alike", () => {
  ok(SCHEMA_COUNT > 90);
  const directories = new Set(SITES.map((site) => site.where.split("/")[0]));
  for (const directory of ["entrypoints", "governance", "workspace", "foundation"]) {
    ok(directories.has(directory), `${directory} carries pattern sites`);
  }
});

test("every UUID-shaped pattern in every Schema is <prefix>_<UUID v4> or the bare UUID v4 rule, its prefix has a domain rule or is declared host text, and the two agree on boundary samples", () => {
  const uuidSites = SITES.filter((site) => site.pattern.includes("[0-9a-f]{8}-"));
  ok(uuidSites.length > 0);
  const prefixes = new Set<string>();
  const labels = new Set<string>();
  for (const site of uuidSites) {
    const label = EMBEDDED_ID_LABELS.get(site.pattern);
    if (label !== undefined) {
      labels.add(site.pattern);
      equal(site.type, "string", `${site.where}: a label pattern sits on a string node`);
      const parseEmbedded = DOMAIN_RULES.get(label.prefix);
      ok(parseEmbedded !== undefined, `${site.where}: no domain rule for "${label.prefix}"`);
      ok(schemaAccepts(site.pattern, label.plain), `${site.where}: ${label.plain}`);
      for (const sample of idSamples(label.prefix)) {
        equal(
          schemaAccepts(site.pattern, label.around(sample)),
          domainAccepts(parseEmbedded, sample),
          `${site.where}: ${JSON.stringify(label.around(sample))}`,
        );
      }
      continue;
    }
    const match = /^\^(?:([a-z][a-z-]*(?:_[a-z][a-z-]*)*)_)?(.*)\$$/u.exec(site.pattern);
    equal(match?.[2], UUID_V4_CORE, `${site.where}: the UUID part is the lowercase UUID v4 rule`);
    // 只有 pattern 的节点也接受非字符串；生成器给品牌要求 `type: "string"`。
    equal(site.type, "string", `${site.where}: a branded pattern sits on a string node`);
    const prefix = match?.[1] ?? "";
    prefixes.add(prefix);
    const parse = HOST_TEXT_PREFIXES.has(prefix) ? hostTextRule(prefix) : DOMAIN_RULES.get(prefix);
    ok(parse !== undefined, `${site.where}: no domain rule registered for prefix "${prefix}"`);
    equal(site.pattern, `^${prefix === "" ? "" : `${prefix}_`}${UUID_V4_CORE}$`, site.where);
    for (const sample of idSamples(prefix)) {
      equal(
        schemaAccepts(site.pattern, sample),
        domainAccepts(parse, sample),
        `${site.where}: ${JSON.stringify(sample)}`,
      );
    }
  }
  // 宿主文本前缀与有解析器的前缀都真的出现在 Schema 里：表里不留死条目。
  for (const prefix of HOST_TEXT_PREFIXES) ok(prefixes.has(prefix), `Schemas carry ${prefix}_ ids`);
  for (const prefix of ["", "maintenance_operation", "window_binding"]) {
    ok(prefixes.has(prefix), `Schemas carry "${prefix}" ids`);
  }
  for (const pattern of EMBEDDED_ID_LABELS.keys()) {
    ok(labels.has(pattern), `Schemas carry the label rule ${pattern}`);
  }
});

test("every digest-shaped pattern in every Schema is the sha256 digest rule and agrees with parseSha256Digest", () => {
  const digestSites = SITES.filter((site) => site.pattern.includes("sha256"));
  ok(digestSites.length > 0);
  const hex = "0123456789abcdef".repeat(4);
  const samples = [
    `sha256:${hex}`,
    `sha256:${hex.toUpperCase()}`,
    `sha256:${hex.slice(1)}`,
    `sha256:${hex}0`,
    `SHA256:${hex}`,
    `sha256:${hex}\n`,
    hex,
    "sha256:",
    "",
  ];
  for (const site of digestSites) {
    equal(site.pattern, SHA256_DIGEST_PATTERN_SOURCE, site.where);
    equal(site.type, "string", `${site.where}: a branded pattern sits on a string node`);
    deepEqual(
      samples.map((sample) => schemaAccepts(site.pattern, sample)),
      samples.map((sample) => domainAccepts(parseSha256Digest, sample)),
      site.where,
    );
  }
});
