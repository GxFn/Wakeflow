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
import { CLAUDE_CODE_HOST_DATA } from "../hosts/claude-code/claude-code-host-data.js";
import { CODEX_HOST } from "../hosts/codex/codex-host.js";
import {
  resolveWakeflowHostView,
  type WakeflowHostRuntime,
} from "../workspace/host/wakeflow-host.js";
import { compileWakeflowWindowLaunchIntents } from "../workspace/window-runtime/wakeflow-window-launch-intent.js";
import { executeCodexWakeflowMaintenance } from "./codex-wakeflow-maintenance.js";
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
 * Wakeflow Entrypoint / Codex：Codex 制品的 MCP composition root。
 *
 * 宿主运行时在模块装载时固定：本宿主的值、对端 Claude Code 的数据值（两种窗口传输的纯数据 profile；对端的
 * 端口与资产是另一份制品的执行内容，不进 Codex 制品）与本进程的制品身份。需要宿主的工具在这里绑定运行时，
 * 其余复用与宿主无关的 executor。公共目录由登记表生成，本文件不选择业务步骤，也不执行宿主效果。
 */

const CODEX_WAKEFLOW_MCP_SERVER_NAME = "wakeflow-codex" as const;

/** 本进程启动时固定的制品身份（§13.127；版本轴 §3.6 C6）。 */
const CODEX_ARTIFACT = resolveWakeflowArtifactIdentity(import.meta.url);

/** 本宿主、对端宿主（只有数据，§13.94 D1）与本进程的制品。 */
const CODEX_HOST_RUNTIME: Readonly<WakeflowHostRuntime> = Object.freeze({
  current: CODEX_HOST,
  peers: Object.freeze([CLAUDE_CODE_HOST_DATA]),
  artifact: CODEX_ARTIFACT,
  artifactRoot: CODEX_ARTIFACT.root,
});

/** 这份配置里每个窗口的角色与执行根：Codex 的窗口都从项目根启动，所以每个窗口的执行根都是根。 */
function codexWindowExecutionRoots(
  model: Readonly<WakeflowConfigModel>,
): readonly Readonly<WakeflowWindowExecutionRoot>[] {
  const { current } = CODEX_HOST_RUNTIME;
  return compileWakeflowWindowLaunchIntents(
    model,
    resolveWakeflowHostView(current, model).resourceProfile,
  ).intents.map((intent) => ({ role: intent.role, placement: current.executionPlacement(intent) }));
}

/**
 * 创建 Codex MCP server。`listedRole` 是启动时认出的窗口角色（ADR-0029）：给了就只发布归属表里它用得到的
 * 工具，缺省发布全部。Codex 的窗口都从项目根启动，所以实际运行里它总是认不出、发布全部。
 */
export function createCodexWakeflowMcpServer(
  serverVersion: string,
  listedRole: WakeflowNarrowedWindowRole | null = null,
): McpServer {
  const host = CODEX_HOST_RUNTIME;
  return createWakeflowPublicMcpServer({
    serverName: CODEX_WAKEFLOW_MCP_SERVER_NAME,
    serverVersion,
    listedRole,
    beforeMutation: CODEX_ARTIFACT.assertUnchanged,
    // ADR-0020 决定 3（F1）：同一道门；Codex 的窗口都从项目根启动，所以它在这里认不出角色、不收窄。
    authorizeCall: createWakeflowCallerRoleGate({
      cwd: process.cwd(),
      executionRoots: codexWindowExecutionRoots,
    }),
    // C11：每次调用的执行上下文带本进程的写者戳；没有 manifest 的构建为 null。
    writer: wakeflowArtifactWriterOf(CODEX_ARTIFACT),
    ...WAKEFLOW_SHARED_PUBLIC_EXECUTORS,
    executeMaintenance: executeCodexWakeflowMaintenance,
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

/** 通过官方 stdio transport 运行 Codex MCP composition root。 */
export function runCodexWakeflowMcpStdio(serverVersion: string): StdioServerHandle {
  // 两个宿主同一条规则；Codex 的窗口执行根都是项目根，所以这里总是 null。
  const listedRole = resolveWakeflowListedRole({
    cwd: process.cwd(),
    env: process.env,
    executionRoots: codexWindowExecutionRoots,
  });
  return runWakeflowMcpStdio(async () =>
    createCodexWakeflowMcpServer(serverVersion, await listedRole),
  );
}
