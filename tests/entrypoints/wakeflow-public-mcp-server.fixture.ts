import type { TestContext } from "node:test";

import { type CallToolResult, Client, InMemoryTransport } from "@modelcontextprotocol/client";
import { McpServer } from "@modelcontextprotocol/server";

import type { WakeflowTool } from "../../src/application/command/tool-definition.js";
import { STATUS_CONTRACT } from "../../src/capabilities/observation/contract.js";
import { createCodexWakeflowMcpServer } from "../../src/entrypoints/codex-wakeflow-mcp.js";
import type { WakeflowToolName } from "../../src/contracts/vocabulary/wakeflow-tool-names.js";
import type { WakeflowCallAuthorizer } from "../../src/entrypoints/wakeflow-caller-role-gate.js";
import { WAKEFLOW_PUBLIC_TOOLS } from "../../src/entrypoints/wakeflow-public-mcp-catalog.js";
import { createWakeflowMcpServer } from "../../src/entrypoints/wakeflow-public-mcp-server.js";
import { registerWakeflowPublicMcpCatalog } from "../../src/entrypoints/wakeflow-public-mcp-tool.js";
import type { WakeflowHostRuntime } from "../../src/workspace/host/wakeflow-host.js";
import { CODEX_TEST_HOST_RUNTIME } from "../support/host-runtimes.js";

/** 按工具名换上的运行；没有换的工具一律拒绝执行。 */
export type WakeflowMcpRunOverrides = Readonly<
  Partial<Record<WakeflowToolName, WakeflowTool["run"]>>
>;

export interface ConnectedWakeflowMcpTestClient {
  readonly client: Client;
  readonly close: () => Promise<void>;
}

/** 测试连接的选项：宿主运行时（缺省 Codex 测试宿主）与替换角色门的调用方校验。 */
export interface WakeflowMcpTestServerOptions {
  readonly runtime?: Readonly<WakeflowHostRuntime>;
  readonly authorizeCall?: WakeflowCallAuthorizer;
}

function unexpectedRun(name: WakeflowToolName): WakeflowTool["run"] {
  return async () => {
    throw new Error(`${name} was not expected to run in this test.`);
  };
}

/**
 * 全部公共工具，合同与目录原样，只有运行按名字换掉：测试显式覆盖准备调用的工具，意外跨工具调用立即失败。
 * 目录、请求 Schema 与注解都是真的，所以 `tools/list` 与生产一致。
 */
function wakeflowToolsWithRuns(overrides: WakeflowMcpRunOverrides = {}): readonly WakeflowTool[] {
  return Object.freeze(
    WAKEFLOW_PUBLIC_TOOLS.map((tool) =>
      Object.freeze({ ...tool, run: overrides[tool.name] ?? unexpectedRun(tool.name) }),
    ),
  );
}

/** 使用官方内存Transport连接一个已装配的Wakeflow MCP server。 */
export async function connectWakeflowMcpServerForTest(
  server: McpServer,
): Promise<Readonly<ConnectedWakeflowMcpTestClient>> {
  const client = new Client({
    name: "wakeflow-mcp-focused-client",
    version: "1.0.0-test",
  });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  const close = async (): Promise<void> => {
    await Promise.allSettled([client.close(), server.close()]);
  };

  try {
    await server.connect(serverTransport);
    await client.connect(clientTransport);
  } catch (error: unknown) {
    await close();
    throw error;
  }

  return Object.freeze({
    client,
    close,
  });
}

/**
 * 创建只覆盖当前用例目标工具的共享MCP测试连接，并交由node:test清理。缺省是生产的服务体（含按工作目录认角色
 * 的门）；给了 `authorizeCall` 就直接登记目录、换上这道门（角色门测试用）。
 */
export async function connectWakeflowMcpTestClient(
  t: TestContext,
  overrides: WakeflowMcpRunOverrides = {},
  options: Readonly<WakeflowMcpTestServerOptions> = {},
): Promise<Client> {
  const runtime = options.runtime ?? CODEX_TEST_HOST_RUNTIME;
  const tools = wakeflowToolsWithRuns(overrides);
  let server: McpServer;
  if (options.authorizeCall === undefined) {
    server = createWakeflowMcpServer(runtime, "1.0.0-test", null, tools);
  } else {
    server = new McpServer({ name: "wakeflow-mcp-focused-test", version: "1.0.0-test" });
    registerWakeflowPublicMcpCatalog(server, tools, runtime, {
      authorizeCall: options.authorizeCall,
      listedTools: null,
    });
  }
  const connection = await connectWakeflowMcpServerForTest(server);
  t.after(connection.close);
  return connection.client;
}

/** 结果里 `next` 的几个成员（路由规则的公共工具测试读它们）。 */
export interface WakeflowMcpNextShape {
  readonly frontier: string | null;
  readonly owner: string;
  readonly subject?: { readonly targetTaskId?: string };
}

/** status 带 `demandId` 时的 `next`、动作与路由。 */
export interface WakeflowMcpDemandStatusShape {
  readonly next: WakeflowMcpNextShape;
  readonly nextActions: readonly Readonly<{
    owner: string;
    tool: string | null;
    reason: string;
    subject: string | null;
  }>[];
  readonly route: {
    readonly disposition: string;
    readonly frontiers: readonly Readonly<{ kind: string; target?: { targetTaskId: string } }>[];
    readonly blockers: readonly Readonly<Record<string, unknown>>[];
  };
}

/**
 * 生产的 Codex 服务体经官方 Client：`call` 调一个工具并要求它成功，`refusal` 要求它被拒并给出 `code/reason`，`status`
 * 读这个 Demand 的路由。调用方负责 `close`。
 */
export async function connectCodexWakeflowCaller(
  fixture: Readonly<{ workspacePath: string; demandId: string }>,
) {
  const { client, close } = await connectWakeflowMcpServerForTest(
    createCodexWakeflowMcpServer("1.0.0-test"),
  );
  const call = async <Result>(name: string, args: Readonly<Record<string, unknown>>) => {
    const result = await client.callTool({ name, arguments: args });
    if (result.isError === true) throw new Error(wakeflowMcpTextContent(result));
    return result.structuredContent as Result;
  };
  const refusal = async (name: string, args: Readonly<Record<string, unknown>>) => {
    const result = await client.callTool({ name, arguments: args });
    if (result.isError !== true) throw new Error(`${name} was not refused`);
    const { code, reason } = JSON.parse(wakeflowMcpTextContent(result)).error;
    return `${code}/${reason}`;
  };
  const status = () =>
    call<WakeflowMcpDemandStatusShape>(STATUS_CONTRACT.name, {
      root: fixture.workspacePath,
      demandId: fixture.demandId,
    });
  return Object.freeze({ call, refusal, status, close });
}

/** 读取Wakeflow公共工具返回的唯一文本内容块。 */
export function wakeflowMcpTextContent(result: CallToolResult): string {
  const first = result.content[0];
  if (result.content.length !== 1 || first?.type !== "text") {
    throw new Error("Expected one MCP text content block.");
  }
  return first.text;
}
