import { deepEqual, equal, throws } from "node:assert/strict";
import { test } from "node:test";

import { WAKEFLOW_STATUS_REQUEST_SCHEMA } from "../../src/contracts/generated/entrypoints/wakeflow-status-request.generated.js";
import { WAKEFLOW_VERIFY_REQUEST_SCHEMA } from "../../src/contracts/generated/entrypoints/wakeflow-verify-request.generated.js";
import { isWakeflowError } from "../../src/kernel/error.js";
import {
  annotationsOf,
  publicToolDefinition,
  wakeflowToolContract,
} from "../../src/kernel/tool-registry.js";

/**
 * 0 级：工具的记录（ADR-0013 决定 C，主题 C 批 R）。合同由生成的带类型 Schema 常量建出，请求解析与结果准入
 * 各一次、各一个固定的公共原因；MCP 注解与 `tools/list` 的公开投影由合同推出。目录的结构事实（名字、Schema
 * 身份、描述与容量）由目录测试对全部公共工具断言。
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

test("公开投影只带请求 Schema：键与次序固定，根上的描述、$comment 与导出标记不发布，注解由合同推出", () => {
  const contract = statusShapedContract({ destructive: false });
  const definition = publicToolDefinition(contract);
  deepEqual(Object.keys(definition), [
    "name",
    "title",
    "description",
    "inputSchema",
    "annotations",
  ]);
  equal(definition.name, "wakeflow_status");
  equal(definition.title, "Example");
  equal(definition.description, "Read one example.");
  deepEqual(definition.annotations, annotationsOf(contract));
  equal(Object.isFrozen(definition), true);
  const {
    description: _description,
    $comment: _comment,
    "x-wakeflow-runtime-export": _runtimeExport,
    ...published
  } = WAKEFLOW_STATUS_REQUEST_SCHEMA;
  deepEqual(definition.inputSchema, published);
  for (const member of ["description", "$comment", "x-wakeflow-runtime-export"]) {
    equal(Object.hasOwn(definition.inputSchema, member), false, member);
  }
  equal(Object.hasOwn(WAKEFLOW_STATUS_REQUEST_SCHEMA, "description"), true);
});
