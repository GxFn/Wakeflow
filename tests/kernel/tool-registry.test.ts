import { deepEqual, equal, throws } from "node:assert/strict";
import { test } from "node:test";

import { WAKEFLOW_STATUS_REQUEST_SCHEMA } from "../../src/contracts/generated/entrypoints/wakeflow-status-request.generated.js";
import { WAKEFLOW_VERIFY_REQUEST_SCHEMA } from "../../src/contracts/generated/entrypoints/wakeflow-verify-request.generated.js";
import { isWakeflowError } from "../../src/kernel/error.js";
import {
  annotationsOf,
  createWakeflowToolCatalog,
  publicToolDefinition,
  WAKEFLOW_TOOL_DESCRIPTION_MAXIMUM_BYTES,
  type WakeflowToolCatalogEntry,
  wakeflowToolContract,
} from "../../src/kernel/tool-registry.js";

/**
 * 0 级：工具的记录（ADR-0013 决定 C，主题 C 批 R）。合同由生成的带类型 Schema 常量建出，请求解析与结果准入
 * 各一次、各一个固定的公共原因；MCP 注解由合同推出。旧登记表的准入在批 R 的收尾随它一起删除。
 */

/** 用 `wakeflow_status` 的请求 Schema 同时当请求与结果 Schema：形状小，失败的位置好断言。 */
function statusShapedContract(fields: { readonly destructive?: boolean } = {}) {
  return wakeflowToolContract({
    name: "wakeflow_status",
    title: "Example",
    description: "Read one example.",
    shape: "read",
    destructive: fields.destructive ?? false,
    requestSchema: WAKEFLOW_STATUS_REQUEST_SCHEMA,
    resultSchema: WAKEFLOW_STATUS_REQUEST_SCHEMA,
  });
}

test("合同按请求 Schema 解析一次：通过的值原样交回，失败是 invalid-request/schema，路径指到成员并带规则", () => {
  const contract = statusShapedContract();
  deepEqual(contract.parseRequest({ root: "/workspace", detail: "summary" }), {
    root: "/workspace",
    detail: "summary",
  });
  throws(
    () => contract.parseRequest({ root: "/workspace", extra: true }),
    (error: unknown) =>
      isWakeflowError(error) &&
      error.code === "invalid-request" &&
      error.reason === "schema" &&
      error.path === "$request" &&
      error.details?.schema === "additional:extra",
  );
  throws(
    () => contract.parseRequest({ root: "/workspace", detail: "loud" }),
    (error: unknown) =>
      isWakeflowError(error) &&
      error.code === "invalid-request" &&
      error.path === "$request/detail" &&
      typeof error.details?.schema === "string",
  );
});

test("合同按结果 Schema 准入一次：不合 Schema 是 output-boundary/result-schema，路径在 $result 下", () => {
  const contract = statusShapedContract();
  // 准入交回的是被动 JSON 解析出的值（无原型对象）；比的是成员。
  deepEqual({ ...contract.admitResult({ root: "echo" }) }, { root: "echo" });
  throws(
    () => contract.admitResult({ root: "" }),
    (error: unknown) =>
      isWakeflowError(error) &&
      error.code === "output-boundary" &&
      error.reason === "result-schema" &&
      error.path === "$result/root",
  );
});

test("合同带着名字、文本、形状与两份 Schema，幂等缺省为真，只有声明 false 的工具不幂等", () => {
  const contract = statusShapedContract();
  equal(contract.name, "wakeflow_status");
  equal(contract.requestSchema, WAKEFLOW_STATUS_REQUEST_SCHEMA);
  equal(contract.idempotent, true);
  equal(Object.isFrozen(contract), true);
  const once = wakeflowToolContract({
    name: "wakeflow_verify",
    title: "Example",
    description: "Apply one example.",
    shape: "effect",
    destructive: true,
    idempotent: false,
    requestSchema: WAKEFLOW_VERIFY_REQUEST_SCHEMA,
    resultSchema: WAKEFLOW_VERIFY_REQUEST_SCHEMA,
  });
  equal(once.idempotent, false);
});

test("注解由合同推出：读工具只读不破坏且幂等，其余照合同的破坏性与幂等，从不只读，封闭世界", () => {
  deepEqual(annotationsOf({ shape: "read", destructive: false, idempotent: true }), {
    readOnlyHint: true,
    destructiveHint: false,
    idempotentHint: true,
    openWorldHint: false,
  });
  deepEqual(annotationsOf({ shape: "append", destructive: false, idempotent: true }), {
    readOnlyHint: false,
    destructiveHint: false,
    idempotentHint: true,
    openWorldHint: false,
  });
  deepEqual(annotationsOf({ shape: "effect", destructive: true, idempotent: true }), {
    readOnlyHint: false,
    destructiveHint: true,
    idempotentHint: true,
    openWorldHint: false,
  });
  deepEqual(annotationsOf({ shape: "effect", destructive: true, idempotent: false }), {
    readOnlyHint: false,
    destructiveHint: true,
    idempotentHint: false,
    openWorldHint: false,
  });
});

// ---- 旧登记表（批 R 的收尾删除） ------------------------------------------------------------

function schema(stem: string, kind: "request" | "result") {
  return Object.freeze({
    $schema: "https://json-schema.org/draft/2020-12/schema",
    $id: `urn:wakeflow:entrypoints:${stem}-${kind}:v1`,
    type: "object",
    additionalProperties: false,
    properties: { root: { type: "string" } },
  });
}

function registration(overrides: Partial<WakeflowToolCatalogEntry> = {}): WakeflowToolCatalogEntry {
  return {
    name: "wakeflow_example_tool",
    slice: "example",
    shape: "append",
    executor: "exampleExecutor",
    title: "Example",
    description: "Append one example record.",
    requestSchema: schema("example", "request"),
    resultSchema: schema("example", "result"),
    annotations: {
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
    ...overrides,
  };
}

function rejects(value: readonly WakeflowToolCatalogEntry[], reason: string): void {
  throws(
    () => createWakeflowToolCatalog(value),
    (error: unknown) =>
      isWakeflowError(error) && error.code === "unexpected" && error.reason === reason,
  );
}

test("tool catalog 准入唯一名字、绑定名与 Schema 身份，并按形状约束注解", () => {
  const catalog = createWakeflowToolCatalog([
    registration(),
    registration({
      name: "wakeflow_example_read",
      executor: "exampleRead",
      shape: "read",
      requestSchema: schema("example-read", "request"),
      resultSchema: schema("example-read", "result"),
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    }),
  ]);
  equal(catalog.tools.length, 2);
  equal(Object.isFrozen(catalog.tools), true);

  const first = catalog.tools[0];
  if (first === undefined) throw new Error("catalog must keep its first tool");
  const definition = publicToolDefinition(first);
  deepEqual(Object.keys(definition).sort(), [
    "annotations",
    "description",
    "inputSchema",
    "name",
    "title",
  ]);

  rejects([registration(), registration({ executor: "other" })], "tool-catalog-duplicate-name");
  rejects(
    [registration(), registration({ name: "wakeflow_other" })],
    "tool-catalog-duplicate-executor",
  );
  rejects([registration({ name: "not_wakeflow" })], "tool-catalog-registration");
  rejects(
    [registration({ description: "x".repeat(WAKEFLOW_TOOL_DESCRIPTION_MAXIMUM_BYTES + 1) })],
    "tool-catalog-registration",
  );
  rejects([registration({ resultSchema: schema("other", "result") })], "tool-catalog-schema-stem");
  rejects(
    [registration({ requestSchema: schema("example", "result") })],
    "tool-catalog-request-schema",
  );
  rejects(
    [
      registration({
        shape: "read",
        annotations: {
          readOnlyHint: false,
          destructiveHint: false,
          idempotentHint: true,
          openWorldHint: false,
        },
      }),
    ],
    "tool-catalog-shape",
  );
  rejects(
    [
      registration({
        shape: "append",
        annotations: {
          readOnlyHint: false,
          destructiveHint: false,
          idempotentHint: false,
          openWorldHint: false,
        },
      }),
    ],
    "tool-catalog-shape",
  );
});
