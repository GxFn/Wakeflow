import {
  executeWakeflowMaintenancePublicRequest,
  type WakeflowMaintenanceHostRuntime,
  type WakeflowMaintenancePublicRequestOptions,
} from "../capabilities/workspace/maintain-workspace.js";
import { CLAUDE_CODE_HOST } from "../hosts/claude-code/claude-code-host.js";
import {
  executeClaudeCodeMaintenanceExecution,
  previewClaudeCodeMaintenanceExecution,
  recoverClaudeCodeMaintenanceExecution,
} from "../hosts/claude-code/claude-code-maintenance-execution.js";
import { CODEX_HOST_DATA } from "../hosts/codex/codex-host-data.js";
import type { WakeflowMaintenancePublicHostFacade } from "../workspace/maintenance/wakeflow-maintenance-public-host-facade.js";
import { resolveWakeflowArtifactRoot } from "./wakeflow-artifact-identity.js";

/**
 * Wakeflow Entrypoint / Claude Code：Claude Code 制品的公共 Maintenance composition root。
 *
 * 本入口固定组合 Claude portable settings capability；共享协调器只看单宿主端口，
 * 不知道 `.claude` 文件、权限规则或宿主 operation 的含义。本宿主的值带两种窗口传输（ADR-0025 D1）：
 * 协调器按请求对应的配置解析出一种，缺省 tmux。
 */
const CLAUDE_CODE_MAINTENANCE_HOST_RUNTIME = Object.freeze({
  current: CLAUDE_CODE_HOST,
  peers: Object.freeze([CODEX_HOST_DATA]),
  // 制品根：lib/entrypoints/<this>.js 的上两级；测试构建里是 .build。
  artifactRoot: resolveWakeflowArtifactRoot(import.meta.url),
}) satisfies WakeflowMaintenanceHostRuntime;

const CLAUDE_CODE_MAINTENANCE_EXECUTION = Object.freeze({
  preview: previewClaudeCodeMaintenanceExecution,
  apply: executeClaudeCodeMaintenanceExecution,
  recover: recoverClaudeCodeMaintenanceExecution,
}) satisfies Readonly<WakeflowMaintenancePublicHostFacade>;

/** 执行一个经过公共合同准入的 Claude Code workspace Maintenance 请求；`options.writer` 是执行上下文带来的本进程写者戳（C11）。 */
export async function executeClaudeCodeWakeflowMaintenance(
  value: unknown,
  options: WakeflowMaintenancePublicRequestOptions = {},
) {
  return executeWakeflowMaintenancePublicRequest(
    CLAUDE_CODE_MAINTENANCE_HOST_RUNTIME,
    CLAUDE_CODE_MAINTENANCE_EXECUTION,
    value,
    options,
  );
}
