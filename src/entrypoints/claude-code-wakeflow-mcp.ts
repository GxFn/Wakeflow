import type { WakeflowNarrowedWindowRole } from "../contracts/vocabulary/wakeflow-role-tool-access.js";
import { CLAUDE_CODE_HOST } from "../hosts/claude-code/claude-code-host.js";
import { CODEX_HOST_DATA } from "../hosts/codex/codex-host-data.js";
import { wakeflowHostRuntimeAt } from "./wakeflow-artifact-identity.js";
import { createWakeflowMcpServer, runWakeflowMcp } from "./wakeflow-public-mcp-server.js";

/**
 * Wakeflow Entrypoint / Claude Code：Claude Code 制品的 MCP composition root。
 *
 * 宿主运行时在模块装载时固定：本宿主的值（tmux 与桌面两种传输一起，`hosts/claude-code/claude-code-host.ts`）、
 * 对端 Codex 的数据值（制品固定携带两份 profile，§13.94 D1）与本进程的制品身份——status / verify 用它判断
 * 服务进程是否过期，并只对本宿主的窗口比摘要（R-ROOT-04）。工具、目录与角色门都在共享的服务体里；本文件
 * 不选择业务步骤，也不执行宿主效果。
 */
export const CLAUDE_CODE_HOST_RUNTIME = wakeflowHostRuntimeAt(import.meta.url, CLAUDE_CODE_HOST, [
  CODEX_HOST_DATA,
]);

/**
 * 创建 Claude Code MCP server。`listedRole` 是启动时认出的窗口角色（ADR-0029）：给了就只发布归属表里它
 * 用得到的工具，缺省发布全部。
 */
export const createClaudeCodeWakeflowMcpServer = (
  serverVersion: string,
  listedRole: WakeflowNarrowedWindowRole | null = null,
) => createWakeflowMcpServer(CLAUDE_CODE_HOST_RUNTIME, serverVersion, listedRole);

/** 通过官方 stdio transport 运行 Claude Code MCP composition root。 */
export const runClaudeCodeWakeflowMcpStdio = (serverVersion: string) =>
  runWakeflowMcp(CLAUDE_CODE_HOST_RUNTIME, serverVersion);
