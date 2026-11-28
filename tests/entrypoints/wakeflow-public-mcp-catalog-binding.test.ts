import { deepEqual, equal } from "node:assert/strict";
import { test } from "node:test";

import { type CallToolResult, McpServer } from "@modelcontextprotocol/server";

import type { WakeflowTool } from "../../src/application/command/tool-definition.js";
import { WAKEFLOW_PUBLIC_TOOLS } from "../../src/entrypoints/wakeflow-public-mcp-catalog.js";
import { registerWakeflowPublicMcpCatalog } from "../../src/entrypoints/wakeflow-public-mcp-tool.js";
import { useDisposableDurability } from "../support/disposable-durability.js";
import { CODEX_TEST_HOST_RUNTIME } from "../support/host-runtimes.js";

useDisposableDurability();

type CapturedHandler = (request: unknown) => Promise<CallToolResult>;

interface CapturedRegistration {
  readonly handler: CapturedHandler;
  readonly configuration: Readonly<Record<string, unknown>>;
}

test("目录把二十一个工具各登记一次，只公开请求Schema；每次调用以组合根的宿主运行时、取消信号与写者戳跑同名工具", async () => {
  const signal = new AbortController().signal;
  const captured = new Map<string, CapturedRegistration>();
  const server = new McpServer({ name: "catalog-binding-test", version: "1" });
  server.registerTool = ((
    name: string,
    configuration: Readonly<Record<string, unknown>>,
    callback: (request: never, context: never) => CallToolResult | Promise<CallToolResult>,
  ) => {
    captured.set(name, {
      configuration,
      handler: async (request: unknown) =>
        callback(request as never, { mcpReq: { signal } } as never) as Promise<CallToolResult>,
    });
    return Object.freeze({}) as never;
  }) as typeof server.registerTool;

  const calls: Array<Readonly<{ name: string; request: unknown }>> = [];
  const tools: readonly WakeflowTool[] = WAKEFLOW_PUBLIC_TOOLS.map((tool) =>
    Object.freeze({
      ...tool,
      run: async (host: unknown, request: unknown, execution: unknown): Promise<never> => {
        equal(host, CODEX_TEST_HOST_RUNTIME);
        // 没有制品身份的运行时：写者戳固定为 null（C11），也不给过期制品守卫。
        deepEqual(execution, { signal, writer: null });
        calls.push(Object.freeze({ name: tool.name, request }));
        throw new Error(`sentinel:${tool.name}`);
      },
    }),
  );
  registerWakeflowPublicMcpCatalog(server, tools, CODEX_TEST_HOST_RUNTIME, { listedTools: null });

  equal(WAKEFLOW_PUBLIC_TOOLS.length, 21);
  deepEqual(
    [...captured.keys()],
    WAKEFLOW_PUBLIC_TOOLS.map((tool) => tool.name),
  );
  for (const tool of WAKEFLOW_PUBLIC_TOOLS) {
    const registration = captured.get(tool.name);
    if (registration === undefined) throw new Error(`Missing ${tool.name}.`);
    equal(registration.configuration.title, tool.title);
    equal(registration.configuration.description, tool.description);
    equal(Object.hasOwn(registration.configuration, "outputSchema"), false);
    equal(typeof registration.configuration.inputSchema, "object");
    const request = Object.freeze({ tool: tool.name });
    const result = await registration.handler(request);
    equal(result.isError, true);
    deepEqual(calls.at(-1), { name: tool.name, request });
    const envelope = JSON.parse((result.content[0] as { readonly text: string }).text) as {
      readonly error: { readonly code: string };
    };
    equal(envelope.error.code, "unexpected");
  }
  equal(calls.length, WAKEFLOW_PUBLIC_TOOLS.length);
});
