import { deepEqual, equal, rejects } from "node:assert/strict";
import { test } from "node:test";

import {
  defineOperationTool,
  defineReadTool,
  defineTool,
  type ReadToolSpec,
} from "../../../src/application/command/tool-definition.js";
import {
  WAKEFLOW_STATUS_REQUEST_SCHEMA,
  type WakeflowStatusRequestV1,
} from "../../../src/contracts/generated/entrypoints/wakeflow-status-request.generated.js";
import { fail, isWakeflowError } from "../../../src/kernel/error.js";
import { wakeflowToolContract } from "../../../src/kernel/tool-registry.js";
import { useDisposableDurability } from "../../support/disposable-durability.js";
import { CODEX_TEST_HOST_RUNTIME } from "../../support/host-runtimes.js";
import { disposableRoot } from "../../support/temp-root.js";

useDisposableDurability();

/**
 * 1 级：把工具的合同与运行绑在一起的工厂（主题 C 批 R，ADR-0013 决定 B、C）。在一次性根上用假规格验证：读工具
 * 在外壳里跑合同唯一一次请求解析、对主体交回的值跑唯一一次结果准入、从不过过期制品守卫；操作工具按请求选范围，
 * 变更的请求在打开上下文之前过守卫、进工作区范围；`defineTool` 只把合同与一个现成的运行放在一起。变更之后的
 * 投影刷新要一个已初始化的工作区，由登记操作工具的切片（endpoint）的 2 级测试覆盖。
 */

/** 用 `wakeflow_status` 的请求 Schema 同时当请求与结果 Schema：形状小，结果里没有私有路径。 */
const CONTRACT = wakeflowToolContract({
  name: "wakeflow_status",
  title: "Example",
  description: "Echo one example.",
  shape: "read",
  destructive: false,
  requestSchema: WAKEFLOW_STATUS_REQUEST_SCHEMA,
  resultSchema: WAKEFLOW_STATUS_REQUEST_SCHEMA,
});

interface Context {
  readonly trace: string[];
}

function echoSpec(
  trace: string[],
  body: ReadToolSpec<WakeflowStatusRequestV1, Context>["body"] = async (_context, request) => {
    trace.push("body");
    return { root: "echo", detail: request.detail ?? "full" };
  },
): ReadToolSpec<WakeflowStatusRequestV1, Context> {
  return {
    open: async (_root, request, host, execution) => {
      trace.push(`open:${request.detail ?? "full"}`);
      equal(host, CODEX_TEST_HOST_RUNTIME);
      equal(execution.durability, "none");
      return { trace };
    },
    close: async () => {
      trace.push("close");
    },
    privateValues: () => ["secret-handle-9"],
    body,
  };
}

function outdated(trace: string[]) {
  return () => {
    trace.push("guard");
    fail("precondition-failed", "runtime-artifact-outdated", "$runtime");
  };
}

test("读工具解析一次、打开、组装、准入并关闭；结果是准入过的值，过期守卫从不被调用", async (t) => {
  const root = disposableRoot(t, "wakeflow-tool-read-");
  const trace: string[] = [];
  const tool = defineReadTool(CONTRACT, echoSpec(trace));
  equal(tool.name, "wakeflow_status");
  equal(tool.parseRequest, CONTRACT.parseRequest);
  const result = await tool.run(
    CODEX_TEST_HOST_RUNTIME,
    { root, detail: "summary" },
    { durability: "none", beforeMutation: outdated(trace) },
  );
  // 准入交回的是被动 JSON 解析出的值（无原型对象）；比的是成员。
  deepEqual({ ...result }, { root: "echo", detail: "summary" });
  deepEqual(trace, ["open:summary", "body", "close"]);
});

test("读工具对主体交回的值做结果准入与脱敏：不合结果 Schema 或带私有值都是 output-boundary，上下文照样关闭", async (t) => {
  const root = disposableRoot(t, "wakeflow-tool-admit-");
  const trace: string[] = [];
  const invalid = defineReadTool(
    CONTRACT,
    echoSpec(trace, async () => ({ root: "" })),
  );
  await rejects(
    invalid.run(CODEX_TEST_HOST_RUNTIME, { root }, { durability: "none" }),
    (error: unknown) =>
      isWakeflowError(error) &&
      error.code === "output-boundary" &&
      error.reason === "result-schema" &&
      error.path === "$result/root",
  );
  deepEqual(trace, ["open:full", "close"]);
  const leaking = defineReadTool(
    CONTRACT,
    echoSpec([], async () => ({ root: "secret-handle-9" })),
  );
  await rejects(
    leaking.run(CODEX_TEST_HOST_RUNTIME, { root }, { durability: "none" }),
    (error: unknown) =>
      isWakeflowError(error) &&
      error.code === "output-boundary" &&
      error.reason !== "result-schema",
  );
});

test("请求在打开之前按合同准入：不合请求 Schema 是 invalid-request/schema 并带规则，规格一步都不走", async (t) => {
  const root = disposableRoot(t, "wakeflow-tool-request-");
  const trace: string[] = [];
  const tool = defineReadTool(CONTRACT, echoSpec(trace));
  await rejects(
    tool.run(CODEX_TEST_HOST_RUNTIME, { root, unknown: 1 }, { durability: "none" }),
    (error: unknown) =>
      isWakeflowError(error) &&
      error.code === "invalid-request" &&
      error.reason === "schema" &&
      error.details?.schema === "additional:unknown",
  );
  deepEqual(trace, []);
});

test("操作工具按请求选范围：只读的请求不过守卫，变更的请求在打开上下文之前过守卫并进工作区范围", async (t) => {
  const root = disposableRoot(t, "wakeflow-tool-operation-");
  const trace: string[] = [];
  const tool = defineOperationTool(CONTRACT, {
    ...echoSpec(trace),
    scope: (request) => (request.detail === "summary" ? "read" : "shared"),
  });
  deepEqual(
    {
      ...(await tool.run(
        CODEX_TEST_HOST_RUNTIME,
        { root, detail: "summary" },
        { durability: "none", beforeMutation: outdated(trace) },
      )),
    },
    { root: "echo", detail: "summary" },
  );
  deepEqual(trace.splice(0), ["open:summary", "body", "close"]);
  // 守卫的拒绝原样上抛，上下文没有打开。
  await rejects(
    tool.run(
      CODEX_TEST_HOST_RUNTIME,
      { root, detail: "full" },
      { durability: "none", beforeMutation: outdated(trace) },
    ),
    (error: unknown) =>
      isWakeflowError(error) &&
      error.code === "precondition-failed" &&
      error.reason === "runtime-artifact-outdated",
  );
  deepEqual(trace.splice(0), ["guard"]);
  // 守卫放行时，变更先进工作区的共享范围：这个根不是工作区，范围在打开上下文之前就拒绝。
  await rejects(
    tool.run(CODEX_TEST_HOST_RUNTIME, { root, detail: "full" }, { durability: "none" }),
    (error: unknown) => isWakeflowError(error) && error.code === "precondition-failed",
  );
  deepEqual(trace, []);
});

test("defineTool 把合同与现成的运行放在一起：运行收到同一个宿主、请求值与执行选项", async () => {
  const calls: unknown[][] = [];
  const tool = defineTool(CONTRACT, async (host, value, execution) => {
    calls.push([host, value, execution]);
    return { root: "x" };
  });
  equal(tool.title, CONTRACT.title);
  equal(tool.admitResult, CONTRACT.admitResult);
  equal(Object.isFrozen(tool), true);
  const execution = Object.freeze({ durability: "none" as const });
  deepEqual(await tool.run(CODEX_TEST_HOST_RUNTIME, { root: "r" }, execution), { root: "x" });
  deepEqual(calls, [[CODEX_TEST_HOST_RUNTIME, { root: "r" }, execution]]);
});
