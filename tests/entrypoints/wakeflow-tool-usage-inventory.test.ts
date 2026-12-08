/**
 * 级别 0（纯逻辑）：用量记录的操作表与 21 份请求、结果 Schema 的清点（ADR-0034）。
 *
 * 操作表是手写的封闭表，Schema 才是请求的权威，所以这里把两边对起来：每个工具请求里带字符串枚举的成员——
 * 请求自己的成员与它直接子对象的成员，不穿过数组——要么在操作表里且取值逐一相同，要么在下面的"不记"清单
 * 里。Schema 多出一个取值（一种新的 mode）、多出一个带枚举的成员，或者清单里的成员从 Schema 里消失，这份
 * 测试都会失败，于是"记不记它"是一次有意的决定。更深的成员与数组里的成员是请求的内容而不是调用的形状，
 * 不在清点范围内。结果顶层 `status` 的取值同样与封闭表对起来。Schema 取自工具登记的常量，也就是运行时用的
 * 那一份。
 *
 * 1.4.12 从结果里抄的四样也在这里对（ADR-0034 的 2026-12-07 补记）：`next.owner` 的枚举之并就是记录器的责任方表；
 * status 路线里的前沿种类都在内核的前沿表里（记录器只认那张表，路线多一种前沿而表没跟上，行里就会丢掉它）；窗口
 * inspect 的判断三个成员的枚举与记录器认的三个集合逐一相同；导入结果的 `commitRecording` 的成员与上限就是记录器的
 * 计数表。
 */
import { deepEqual, equal, ok } from "node:assert/strict";
import { test } from "node:test";

import type { WakeflowToolName } from "../../src/contracts/vocabulary/wakeflow-tool-names.js";
import { WAKEFLOW_PUBLIC_TOOLS } from "../../src/entrypoints/wakeflow-public-mcp-catalog.js";
import {
  TOOL_USAGE_COMMIT_COUNTS,
  TOOL_USAGE_NEXT_OWNERS,
  TOOL_USAGE_OPERATIONS,
  TOOL_USAGE_RESULT_STATUSES,
  TOOL_USAGE_WINDOW_JUDGMENT,
} from "../../src/entrypoints/wakeflow-tool-usage-record.js";
import { NEXT_FRONTIER_TABLE } from "../../src/kernel/next-projection.js";

type Schema = Readonly<Record<string, unknown>>;

/** 清点的深度：请求自己的成员（1）与它直接子对象的成员（2）。 */
const INVENTORY_DEPTH = 2;

/**
 * 带枚举、但有意不记的成员，每个一句理由。它们是这次调用带来的内容的属性，不是调用走的是哪条路。续接的
 * `continuation.kind` 与发布的 `package.demandType` 原先也在这里，1.4.8 起记下：质量护栏的数（归档之后查实的
 * 缺陷）只能从它们数出来（ADR-0034 的 2026-11-30 补记）。
 */
const NOT_RECORDED: Readonly<Partial<Record<WakeflowToolName, Readonly<Record<string, string>>>>> =
  {
    wakeflow_prepare_delivery: {
      language: "the prompt language, a presentation choice",
    },
    wakeflow_record_delivery_outcome: {
      "readback.status":
        "an observation the outcome carries; attempt and resolution name the ending",
    },
    wakeflow_record_evidence: {
      "selection.contentReview": "a review flag on the selected content",
    },
    wakeflow_publish_requirement: {
      "package.priority": "a property of the requirement package",
      "package.taskPlanReview": "a property of the requirement package",
    },
    wakeflow_plan_target_task: {
      "taskPackage.commitExpectation": "a property of the task package",
    },
    wakeflow_record_implementation_review_decision: {
      "assessment.requirementAlignment":
        "the decision is recorded; its assessment is in the archive",
      "assessment.implementationQuality":
        "the decision is recorded; its assessment is in the archive",
    },
    wakeflow_record_test_review_decision: {
      "assessment.conclusion": "the decision is recorded; its assessment is in the archive",
      "assessment.evidenceSufficiency":
        "the decision is recorded; its assessment is in the archive",
      "escalation.classification": "the decision is recorded; its escalation is in the archive",
    },
    // 1.4.10 批 2：inspect 带的存活观察是观察的内容，不是调用走的哪条路（与 readback.status 同一个理由）。
    wakeflow_register_window_binding: {
      "liveness.kind": "an observation the inspect carries; the operation names the call",
      "liveness.source": "an observation the inspect carries; the operation names the call",
      "liveness.status": "an observation the inspect carries; the operation names the call",
    },
  };

function isSchema(value: unknown): value is Schema {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** 解析根内的 `$ref`；别的形状原样返回。 */
function resolve(root: Schema, node: unknown): Schema | null {
  let current = node;
  for (let hops = 0; hops < 8 && isSchema(current) && typeof current.$ref === "string"; hops += 1) {
    const reference = current.$ref;
    ok(reference.startsWith("#/"), `only local references are expected: ${reference}`);
    current = reference
      .slice(2)
      .split("/")
      .reduce<unknown>((value, key) => (isSchema(value) ? value[key] : undefined), root);
  }
  return isSchema(current) ? current : null;
}

/** 一个节点连同它的组合子（oneOf/anyOf/allOf、if/then/else）展开成的各个分支。 */
function branches(root: Schema, node: unknown, depth = 0): readonly Schema[] {
  const resolved = resolve(root, node);
  if (resolved === null || depth > 6) return [];
  const nested = ["oneOf", "anyOf", "allOf"].flatMap((key) =>
    Array.isArray(resolved[key]) ? (resolved[key] as readonly unknown[]) : [],
  );
  for (const key of ["if", "then", "else"]) if (key in resolved) nested.push(resolved[key]);
  return [resolved, ...nested.flatMap((entry) => branches(root, entry, depth + 1))];
}

function stringValues(node: Schema): readonly string[] {
  const values = Array.isArray(node.enum) ? node.enum : "const" in node ? [node.const] : [];
  return values.filter((value): value is string => typeof value === "string");
}

/** 成员路径到它枚举的取值之并，到 `INVENTORY_DEPTH` 层为止，不穿过数组。 */
function enumeratedMembers(root: Schema): ReadonlyMap<string, ReadonlySet<string>> {
  const found = new Map<string, Set<string>>();
  const visit = (node: unknown, path: readonly string[]): void => {
    for (const branch of branches(root, node)) {
      if (path.length > 0) {
        const values = stringValues(branch);
        if (values.length > 0) {
          const key = path.join(".");
          const known = found.get(key) ?? new Set<string>();
          for (const value of values) known.add(value);
          found.set(key, known);
        }
      }
      if (path.length >= INVENTORY_DEPTH || !isSchema(branch.properties)) continue;
      for (const [name, member] of Object.entries(branch.properties))
        visit(member, [...path, name]);
    }
  };
  visit(root, []);
  return found;
}

function topLevelProperties(root: Schema): ReadonlySet<string> {
  return new Set(
    branches(root, root).flatMap((branch) =>
      isSchema(branch.properties) ? Object.keys(branch.properties) : [],
    ),
  );
}

const sorted = (values: Iterable<string>): readonly string[] => [...values].sort();

test("操作表恰好覆盖 21 个公共工具", () => {
  deepEqual(
    sorted(Object.keys(TOOL_USAGE_OPERATIONS)),
    sorted(WAKEFLOW_PUBLIC_TOOLS.map((tool) => tool.name)),
  );
  equal(WAKEFLOW_PUBLIC_TOOLS.length, 21);
});

test("请求里带枚举的成员要么在操作表里且取值逐一相同，要么在不记清单里", () => {
  for (const tool of WAKEFLOW_PUBLIC_TOOLS) {
    const schema = enumeratedMembers(tool.requestSchema);
    const recorded = new Map(
      TOOL_USAGE_OPERATIONS[tool.name].flatMap((entry) =>
        "path" in entry ? [[entry.path.join("."), entry] as const] : [],
      ),
    );
    const notRecorded = NOT_RECORDED[tool.name] ?? {};
    for (const [path, entry] of recorded) {
      equal(entry.key, path, `${tool.name}: a member's key is its path`);
      deepEqual(
        sorted(entry.values),
        sorted(schema.get(path) ?? []),
        `${tool.name} ${path}: the table and the request Schema enumerate the same values`,
      );
    }
    deepEqual(
      sorted([...schema.keys()].filter((path) => !recorded.has(path))),
      sorted(Object.keys(notRecorded)),
      `${tool.name}: every other enumerated member is listed as not recorded, and the list has no stale entry`,
    );
  }
});

test("只看在不在的成员：then 属于实现评审决定，liveness 属于窗口登记；它们都在请求 Schema 的顶层，别的工具没有", () => {
  for (const tool of WAKEFLOW_PUBLIC_TOOLS) {
    const presence = TOOL_USAGE_OPERATIONS[tool.name].flatMap((entry) =>
      "present" in entry ? [entry] : [],
    );
    const properties = topLevelProperties(tool.requestSchema);
    const followUps = sorted([...properties].filter((name) => /^then[A-Z]/u.test(name)));
    if (tool.name === "wakeflow_record_implementation_review_decision") {
      equal(presence.length, 1);
      deepEqual(presence[0]?.present, { plan: "thenPlan", complete: "thenComplete" });
      deepEqual(followUps, ["thenComplete", "thenPlan"]);
    } else if (tool.name === "wakeflow_register_window_binding") {
      // 1.4.12：inspect 带没带存活观察；release-claim 的存活观察在 `evidence` 里，不在顶层，不算。
      equal(presence.length, 1);
      deepEqual(presence[0]?.present, { present: "liveness" });
      ok(properties.has("liveness"));
      deepEqual(followUps, [], tool.name);
    } else {
      deepEqual(presence, [], tool.name);
      deepEqual(followUps, [], tool.name);
    }
  }
});

test("结果顶层 status 的取值之并就是封闭表", () => {
  const statuses = new Set<string>();
  for (const tool of WAKEFLOW_PUBLIC_TOOLS) {
    for (const branch of branches(tool.resultSchema, tool.resultSchema)) {
      if (!isSchema(branch.properties) || !("status" in branch.properties)) continue;
      const values = branches(tool.resultSchema, branch.properties.status).flatMap(stringValues);
      ok(values.length > 0, `${tool.name}: a top-level status is enumerated`);
      for (const value of values) statuses.add(value);
    }
  }
  deepEqual(sorted(statuses), sorted(TOOL_USAGE_RESULT_STATUSES));
});

test("结果的 next.owner 的枚举之并就是责任方表；20 个工具的结果带 next，只有评审单元的读取不带", () => {
  const owners = new Set<string>();
  const withNext: string[] = [];
  for (const tool of WAKEFLOW_PUBLIC_TOOLS) {
    const values = enumeratedMembers(tool.resultSchema).get("next.owner");
    if (values === undefined) continue;
    withNext.push(tool.name);
    for (const value of values) owners.add(value);
  }
  deepEqual(
    sorted(owners),
    sorted(TOOL_USAGE_NEXT_OWNERS),
    "next.owner differs from the recorder's owner table: change the kernel's NextOwner (the table lists it) and NEXT_OWNERS in tooling/metrics/usage-metrics.ts",
  );
  equal(
    withNext.length,
    20,
    "a tool's result gained or lost next: say in ADR-0034 which lines carry next, then change this count",
  );
  equal(
    withNext.includes("wakeflow_inspect_target_result_review"),
    false,
    "the review unit's read now carries next: the live check's calls predicate counts a successful line without next as lacking it, so check that rule",
  );
});

test("status 路线里的每一种前沿都在内核的前沿表里：行里的 next 只认那张表", () => {
  const status = WAKEFLOW_PUBLIC_TOOLS.find((tool) => tool.name === "wakeflow_status");
  ok(status !== undefined);
  const kinds = branches(status.resultSchema, { $ref: "#/$defs/frontier" }).flatMap((branch) =>
    isSchema(branch.properties) && "kind" in branch.properties
      ? branches(status.resultSchema, branch.properties.kind).flatMap(stringValues)
      : [],
  );
  equal(
    kinds.length,
    18,
    "the status route kinds changed: put each new kind in NEXT_FRONTIER_TABLE and in DEMAND_NEXT_FRONTIERS (tooling/metrics/next-adherence.ts), then change this count",
  );
  for (const kind of kinds) {
    ok(
      Object.hasOwn(NEXT_FRONTIER_TABLE, kind),
      `${kind}: a route kind outside the kernel's frontier table is never written as next; add it to NEXT_FRONTIER_TABLE`,
    );
  }
});

test("窗口 inspect 的判断：三个成员的枚举与记录器认的三个集合逐一相同", () => {
  const binding = WAKEFLOW_PUBLIC_TOOLS.find(
    (tool) => tool.name === "wakeflow_register_window_binding",
  );
  ok(binding !== undefined);
  const schema = enumeratedMembers(binding.resultSchema);
  for (const member of ["condition", "action", "reason"] as const) {
    deepEqual(
      sorted(schema.get(`judgment.${member}`) ?? []),
      sorted(TOOL_USAGE_WINDOW_JUDGMENT[member]),
      `judgment.${member} differs from the recorder's set: the recorder reads the window-judgment vocabulary, so change the value there rather than the schema alone, and widen JUDGMENT_PATTERN in tooling/metrics/usage-metrics.ts if a token passes 40 characters`,
    );
  }
});

test("导入结果的 commitRecording：成员与上限就是记录器的计数表", () => {
  const imported = WAKEFLOW_PUBLIC_TOOLS.find(
    (tool) => tool.name === "wakeflow_import_target_result",
  );
  ok(imported !== undefined);
  const root = imported.resultSchema;
  const properties = isSchema(root.properties) ? root.properties : {};
  const objects = branches(root, properties.commitRecording).filter((branch) =>
    isSchema(branch.properties),
  );
  equal(objects.length, 1, "commitRecording is null or one object of counts");
  const counts = objects[0]?.properties as Schema;
  deepEqual(
    Object.keys(counts),
    [...TOOL_USAGE_COMMIT_COUNTS],
    "commitRecording's members differ from the recorder's count table: change TOOL_USAGE_COMMIT_COUNTS and COMMIT_PAIR_PATTERN in tooling/metrics/usage-metrics.ts with the schema",
  );
  for (const key of TOOL_USAGE_COMMIT_COUNTS) {
    const count = resolve(root, counts[key]);
    deepEqual(
      [count?.type, count?.minimum, count?.maximum],
      ["integer", 0, 64],
      `${key}: a count is an integer from 0 to 64 (a report names at most 64 commits); a new bound changes COMMIT_COUNT_MAXIMUM in the recorder and the size pin`,
    );
  }
});

test("表里的每个记号都是可以原样进行的短记号", () => {
  const token = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/u;
  for (const [tool, members] of Object.entries(TOOL_USAGE_OPERATIONS)) {
    for (const entry of members) {
      ok(/^[A-Za-z][A-Za-z.]*$/u.test(entry.key), `${tool} ${entry.key}`);
      const values = "path" in entry ? entry.values : Object.keys(entry.present);
      for (const value of values) ok(token.test(value), `${tool} ${entry.key}=${value}`);
    }
  }
  for (const status of TOOL_USAGE_RESULT_STATUSES) ok(token.test(status), status);
  // 1.4.12 从结果里抄的记号：前沿、责任方与判断的三个集合同样是短记号，计数的键是成员名。
  const shortToken = (value: string) =>
    `${value}: a token copied onto the line is lower-case kebab-case; rename it, or the parser drops it`;
  for (const frontier of Object.keys(NEXT_FRONTIER_TABLE)) {
    ok(token.test(frontier), shortToken(frontier));
  }
  for (const owner of TOOL_USAGE_NEXT_OWNERS) ok(token.test(owner), shortToken(owner));
  for (const values of Object.values(TOOL_USAGE_WINDOW_JUDGMENT)) {
    for (const value of values) ok(token.test(value), shortToken(value));
  }
  for (const key of TOOL_USAGE_COMMIT_COUNTS) {
    ok(/^[a-z][A-Za-z]*$/u.test(key), `${key}: a count key is the result member's camelCase name`);
  }
});
