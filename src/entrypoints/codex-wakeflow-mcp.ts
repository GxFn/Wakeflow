import type { WakeflowNarrowedWindowRole } from "../contracts/vocabulary/wakeflow-role-tool-access.js";
import { CLAUDE_CODE_HOST_DATA } from "../hosts/claude-code/claude-code-host-data.js";
import { CODEX_HOST } from "../hosts/codex/codex-host.js";
import { wakeflowHostRuntimeAt } from "./wakeflow-artifact-identity.js";
import { createWakeflowMcpServer, runWakeflowMcp } from "./wakeflow-public-mcp-server.js";

/**
 * Wakeflow Entrypoint / Codex：Codex 制品的 MCP composition root。
 *
 * 宿主运行时在模块装载时固定：本宿主的值、对端 Claude Code 的数据值（两种窗口传输的纯数据 profile；对端的
 * 端口与资产是另一份制品的执行内容，不进 Codex 制品）与本进程的制品身份。工具、目录与角色门都在共享的服务体
 * 里；本文件不选择业务步骤，也不执行宿主效果。
 */
export const CODEX_HOST_RUNTIME = wakeflowHostRuntimeAt(import.meta.url, CODEX_HOST, [
  CLAUDE_CODE_HOST_DATA,
]);

/** 创建 Codex MCP server；Codex 的窗口都从项目根启动，所以实际运行里认不出角色、发布全部工具。 */
export const createCodexWakeflowMcpServer = (
  serverVersion: string,
  listedRole: WakeflowNarrowedWindowRole | null = null,
) => createWakeflowMcpServer(CODEX_HOST_RUNTIME, serverVersion, listedRole);

/** 通过官方 stdio transport 运行 Codex MCP composition root。 */
export const runCodexWakeflowMcpStdio = (serverVersion: string) =>
  runWakeflowMcp(CODEX_HOST_RUNTIME, serverVersion);
