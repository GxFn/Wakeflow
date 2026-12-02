/**
 * 级别 0（纯逻辑）：用量记录的操作表与 21 份请求、结果 Schema 的清点（ADR-0034）。
 *
 * 操作表是手写的封闭表，Schema 才是请求的权威，所以这里把两边对起来：每个工具请求里带字符串枚举的成员——
 * 请求自己的成员与它直接子对象的成员，不穿过数组——要么在操作表里且取值逐一相同，要么在下面的"不记"清单
 * 里。Schema 多出一个取值（一种新的 mode）、多出一个带枚举的成员，或者清单里的成员从 Schema 里消失，这份
 * 测试都会失败，于是"记不记它"是一次有意的决定。更深的成员与数组里的成员是请求的内容而不是调用的形状，
 * 不在清点范围内。结果顶层 `status` 的取值同样与封闭表对起来。Schema 取自工具登记的常量，也就是运行时用的
 * 那一份。
 */
import { deepEqual, equal, ok } from "node:assert/strict";
import { test } from "node:test";

import type { WakeflowToolName } from "../../src/contracts/vocabulary/wakeflow-tool-names.js";
import { WAKEFLOW_PUBLIC_TOOLS } from "../../src/entrypoints/wakeflow-public-mcp-catalog.js";
import {
  TOOL_USAGE_OPERATIONS,
  TOOL_USAGE_RESULT_STATUSES,
} from "../../src/entrypoints/wakeflow-tool-usage-record.js";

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

test("then 只属于实现评审决定：它的两个成员在请求 Schema 里，别的工具没有", () => {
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
});
