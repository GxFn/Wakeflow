import { McpServer } from "@modelcontextprotocol/server";
import type { StdioServerHandle } from "@modelcontextprotocol/server/stdio";

import type { WakeflowTool } from "../application/command/tool-definition.js";
import { STATUS_TOOL } from "../capabilities/observation/tool.js";
import type { WakeflowConfigModel } from "../configuration/wakeflow-config.js";
import {
  type WakeflowNarrowedWindowRole,
  wakeflowRoleToolAccess,
} from "../contracts/vocabulary/wakeflow-role-tool-access.js";
import {
  resolveWakeflowHostView,
  type WakeflowHostRuntime,
} from "../workspace/host/wakeflow-host.js";
import { compileWakeflowWindowLaunchIntents } from "../workspace/window-runtime/wakeflow-window-launch-intent.js";
import {
  createWakeflowCallerRoleGate,
  resolveWakeflowListedRole,
  type WakeflowWindowExecutionRoot,
} from "./wakeflow-caller-role-gate.js";
import {
  createWakeflowCallerWindowResolver,
  type WakeflowCallerWindowResolver,
} from "./wakeflow-caller-window.js";
import { runWakeflowMcpStdio } from "./wakeflow-mcp-stdio.js";
import { WAKEFLOW_PUBLIC_TOOLS } from "./wakeflow-public-mcp-catalog.js";
import { registerWakeflowPublicMcpCatalog } from "./wakeflow-public-mcp-tool.js";

/**
 * Wakeflow公共MCP的唯一服务体：两个宿主的组合根各给一个宿主运行时，其余都在这里。
 *
 * 官方SDK拥有协议和工具调用生命周期；请求准入归 Wakeflow 自己（SDK 校验器放行，见
 * `wakeflow-public-mcp-tool.ts`）。目录就是切片登记的工具，每次调用拿到同一个宿主运行时。
 * 本文件不保存动态registry、不选择下一业务步骤，也不执行宿主效果。
 */

/**
 * 这份配置里每个窗口的角色与执行根：调用时的角色门与启动时的工具子集认的是同一份。执行根由宿主给出（Codex 的
 * 窗口都从项目根启动；Claude Code 的产品窗口在各自的执行根，两种窗口传输同一条规则）。
 */
function windowExecutionRoots(
  runtime: Readonly<WakeflowHostRuntime>,
): (model: Readonly<WakeflowConfigModel>) => readonly Readonly<WakeflowWindowExecutionRoot>[] {
  const { current } = runtime;
  return (model) =>
    compileWakeflowWindowLaunchIntents(
      model,
      resolveWakeflowHostView(current, model).resourceProfile,
    ).intents.map((intent) => ({
      role: intent.role,
      placement: current.executionPlacement(intent),
    }));
}

/**
 * 创建一个宿主的 MCP server（名字 `wakeflow-<hostId>`）。`listedRole` 是启动时认出的窗口角色（ADR-0029）：
 * 给了就只发布归属表里它用得到的工具，缺省发布全部。`tools` 是测试接缝：夹具按名字换上替身的运行，生产
 * 总是全部公共工具。每次调用之前过按窗口角色的门（ADR-0020 决定 3，F1）：服务进程的工作目录是某一种角色的
 * 窗口的执行根时，归属表之外的工具被拒绝。
 */
export function createWakeflowMcpServer(
  runtime: Readonly<WakeflowHostRuntime>,
  serverVersion: string,
  listedRole: WakeflowNarrowedWindowRole | null = null,
  tools: readonly WakeflowTool[] = WAKEFLOW_PUBLIC_TOOLS,
  callerWindows: WakeflowCallerWindowResolver | null = null,
): McpServer {
  const server = new McpServer(
    {
      name: `wakeflow-${runtime.current.hostId}`,
      version: serverVersion,
    },
    {
      instructions: [
        "Wakeflow exposes local, closed-world workflow tools and never performs Agent host effects.",
        "For preview/apply capabilities, obtain a preview first and apply only with the exact plan or planDigest that preview returned; use recover only with the exact evidence that tool requires.",
        `Call ${STATUS_TOOL.name} (with demandId for one Demand's route) to identify the next owner; every mutation result also carries next.`,
        "Inspection results and TargetResults are evidence, not mutation authority or Controller acceptance.",
        "Each tool description and Schema defines its exact input, effect, recovery, and disclosure boundary.",
      ].join(" "),
    },
  );
  registerWakeflowPublicMcpCatalog(server, tools, runtime, {
    authorizeCall: createWakeflowCallerRoleGate({
      cwd: process.cwd(),
      executionRoots: windowExecutionRoots(runtime),
    }),
    listedTools: listedRole === null ? null : wakeflowRoleToolAccess(listedRole),
    callerRole: listedRole,
    callerWindows,
  });
  return server;
}

/**
 * 通过官方 stdio transport 运行一个宿主的 MCP server。角色在进程的一生里不变：认一次，每个连接的工具目录都
 * 按它列（Codex 的窗口执行根都是项目根，所以那里总是 null）。
 */
export function runWakeflowMcp(
  runtime: Readonly<WakeflowHostRuntime>,
  serverVersion: string,
): StdioServerHandle {
  const listedRole = resolveWakeflowListedRole({
    cwd: process.cwd(),
    env: process.env,
    executionRoots: windowExecutionRoots(runtime),
  });
  // 1.4.10：这个服务进程属于哪个窗口，按工作区根记住，每次调用拿当前配置核对（认不出的下次再试）。父进程号与启动
  // 时刻在这里读。
  const callerWindows = createWakeflowCallerWindowResolver({
    hostId: runtime.current.hostId,
    enabled: runtime.current.callerResolution === "server-parent-process",
    parentPid: process.ppid,
    startedAt: performance.timeOrigin,
  });
  return runWakeflowMcpStdio(async () =>
    createWakeflowMcpServer(
      runtime,
      serverVersion,
      await listedRole,
      WAKEFLOW_PUBLIC_TOOLS,
      callerWindows,
    ),
  );
}
