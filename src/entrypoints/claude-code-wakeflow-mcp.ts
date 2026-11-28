import type { McpServer } from "@modelcontextprotocol/server";
import type { StdioServerHandle } from "@modelcontextprotocol/server/stdio";
import {
  executePrepareDeliveryRequest,
  executeRearmDeliveryRequest,
  executeRecordDeliveryOutcomeRequest,
} from "../capabilities/delivery/service.js";
import { executeWindowBindingRequest } from "../capabilities/endpoint/service.js";
import { executeStatusRequest, executeVerifyRequest } from "../capabilities/observation/service.js";
import { executePodRequest } from "../capabilities/pod/service.js";
import {
  executeImplementationReviewDecisionRequest,
  executeTargetResultImportRequest,
  executeTestReviewDecisionRequest,
} from "../capabilities/result-review/service.js";
import { INSPECT_TARGET_RESULT_REVIEW_TOOL } from "../capabilities/result-review/tool.js";
import type { WakeflowConfigModel } from "../configuration/wakeflow-config.js";
import type { WakeflowNarrowedWindowRole } from "../contracts/vocabulary/wakeflow-role-tool-access.js";
import { CLAUDE_CODE_HOST } from "../hosts/claude-code/claude-code-host.js";
import { CODEX_HOST_DATA } from "../hosts/codex/codex-host-data.js";
import {
  resolveWakeflowHostView,
  type WakeflowHostRuntime,
} from "../workspace/host/wakeflow-host.js";
import { compileWakeflowWindowLaunchIntents } from "../workspace/window-runtime/wakeflow-window-launch-intent.js";
import { executeClaudeCodeWakeflowMaintenance } from "./claude-code-wakeflow-maintenance.js";
import {
  resolveWakeflowArtifactIdentity,
  wakeflowArtifactWriterOf,
} from "./wakeflow-artifact-identity.js";
import {
  createWakeflowCallerRoleGate,
  resolveWakeflowListedRole,
  type WakeflowWindowExecutionRoot,
} from "./wakeflow-caller-role-gate.js";
import { runWakeflowMcpStdio } from "./wakeflow-mcp-stdio.js";
import { createWakeflowPublicMcpServer } from "./wakeflow-public-mcp-server.js";
import { withFollowUp } from "./wakeflow-public-mcp-follow-up.js";
import { createQuickDemandExecutor } from "./wakeflow-public-mcp-quick-demand.js";
import { WAKEFLOW_SHARED_PUBLIC_EXECUTORS } from "./wakeflow-public-mcp-shared-executors.js";

/**
 * Wakeflow Entrypoint / Claude Code：Claude Code 制品的 MCP composition root。
 *
 * 宿主运行时在模块装载时固定：本宿主的值（tmux 与桌面两种传输一起，`hosts/claude-code/claude-code-host.ts`）、
 * 对端 Codex 的数据值与本进程的制品身份。需要宿主的工具在这里绑定运行时，其余复用与宿主无关的 executor。
 * 公共目录由登记表生成，本文件不选择业务步骤，也不执行宿主效果。
 */

const CLAUDE_CODE_WAKEFLOW_MCP_SERVER_NAME = "wakeflow-claude-code" as const;

/**
 * 本进程启动时固定的制品身份（§13.127；版本轴 §3.6 C6）：status / verify 用它判断服务进程是否过期，
 * 并只对本宿主的窗口比摘要（R-ROOT-04）。
 */
const CLAUDE_CODE_ARTIFACT = resolveWakeflowArtifactIdentity(import.meta.url);

/** 本宿主、对端宿主（只有数据，制品固定携带两份 profile，§13.94 D1）与本进程的制品。 */
const CLAUDE_CODE_HOST_RUNTIME: Readonly<WakeflowHostRuntime> = Object.freeze({
  current: CLAUDE_CODE_HOST,
  peers: Object.freeze([CODEX_HOST_DATA]),
  artifact: CLAUDE_CODE_ARTIFACT,
  artifactRoot: CLAUDE_CODE_ARTIFACT.root,
});

/** 这份配置里每个窗口的角色与执行根：调用时的门与启动时的工具子集认的是同一份。 */
function claudeCodeWindowExecutionRoots(
  model: Readonly<WakeflowConfigModel>,
): readonly Readonly<WakeflowWindowExecutionRoot>[] {
  const { current } = CLAUDE_CODE_HOST_RUNTIME;
  return compileWakeflowWindowLaunchIntents(
    model,
    resolveWakeflowHostView(current, model).resourceProfile,
  ).intents.map((intent) => ({
    role: intent.role,
    placement: current.executionPlacement(intent),
  }));
}

/**
 * 创建 Claude Code MCP server。`listedRole` 是启动时认出的窗口角色（ADR-0029）：给了就只发布归属表里它
 * 用得到的工具，缺省发布全部。
 */
export function createClaudeCodeWakeflowMcpServer(
  serverVersion: string,
  listedRole: WakeflowNarrowedWindowRole | null = null,
): McpServer {
  const host = CLAUDE_CODE_HOST_RUNTIME;
  return createWakeflowPublicMcpServer({
    serverName: CLAUDE_CODE_WAKEFLOW_MCP_SERVER_NAME,
    serverVersion,
    listedRole,
    beforeMutation: CLAUDE_CODE_ARTIFACT.assertUnchanged,
    // ADR-0020 决定 3（F1）：服务进程的工作目录是某一种角色的窗口的执行根时，归属表之外的工具被拒绝。
    authorizeCall: createWakeflowCallerRoleGate({
      cwd: process.cwd(),
      executionRoots: claudeCodeWindowExecutionRoots,
    }),
    // C11：每次调用的执行上下文带本进程的写者戳；没有 manifest 的构建为 null。
    writer: wakeflowArtifactWriterOf(CLAUDE_CODE_ARTIFACT),
    ...WAKEFLOW_SHARED_PUBLIC_EXECUTORS,
    executeMaintenance: executeClaudeCodeWakeflowMaintenance,
    registerWindowHostBinding: (value, options) =>
      executeWindowBindingRequest(host, value, options),
    managePod: (value, options) => executePodRequest(host, value, options),
    inspectStatus: (value, options) => executeStatusRequest(host, value, options),
    verifyWorkspace: (value, options) => executeVerifyRequest(host, value, options),
    prepareDelivery: (value, options) => executePrepareDeliveryRequest(host, value, options),
    // 快速 Demand（ADR-0029 决定 9）：发布、认领、规划、准备投递，服务端按顺序走完。
    quickDemand: createQuickDemandExecutor({
      inspectBoard: WAKEFLOW_SHARED_PUBLIC_EXECUTORS.inspectBoard,
      createDemand: WAKEFLOW_SHARED_PUBLIC_EXECUTORS.createDemand,
      planTargetTask: WAKEFLOW_SHARED_PUBLIC_EXECUTORS.planTargetTask,
      prepareDelivery: (value, options) => executePrepareDeliveryRequest(host, value, options),
    }),
    recordDeliveryOutcome: (value, options) =>
      executeRecordDeliveryOutcomeRequest(host, value, options),
    rearmDelivery: (value, options) => executeRearmDeliveryRequest(host, value, options),
    importTargetResult: (value, options) => executeTargetResultImportRequest(host, value, options),
    inspectTargetResultReview: (value, options) =>
      INSPECT_TARGET_RESULT_REVIEW_TOOL.run(host, value, options),
    // 接受之后紧接着的一步（ADR-0029 决定 9、10）：accept 带着 thenPlan 就接着规划下一份，带着
    // thenComplete 就接着完成并归档。
    recordImplementationReviewDecision: withFollowUp(
      (value, options) => executeImplementationReviewDecisionRequest(host, value, options),
      {
        plan: WAKEFLOW_SHARED_PUBLIC_EXECUTORS.planTargetTask,
        complete: WAKEFLOW_SHARED_PUBLIC_EXECUTORS.completeDemand,
      },
    ),
    recordTestReviewDecision: (value, options) =>
      executeTestReviewDecisionRequest(host, value, options),
  });
}

/** 通过官方 stdio transport 运行 Claude Code MCP composition root。 */
export function runClaudeCodeWakeflowMcpStdio(serverVersion: string): StdioServerHandle {
  // 角色在进程的一生里不变：认一次，每个连接的工具目录都按它列。
  const listedRole = resolveWakeflowListedRole({
    cwd: process.cwd(),
    env: process.env,
    executionRoots: claudeCodeWindowExecutionRoots,
  });
  return runWakeflowMcpStdio(async () =>
    createClaudeCodeWakeflowMcpServer(serverVersion, await listedRole),
  );
}
