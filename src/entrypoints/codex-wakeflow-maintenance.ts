import {
  executeWakeflowMaintenancePublicRequest,
  type WakeflowMaintenanceHostRuntime,
  type WakeflowMaintenancePublicRequestOptions,
} from "../capabilities/workspace/maintain-workspace.js";
import { CLAUDE_CODE_HOST_DATA } from "../hosts/claude-code/claude-code-host-data.js";
import { CODEX_HOST } from "../hosts/codex/codex-host.js";
import {
  executeCodexMaintenanceExecution,
  previewCodexMaintenanceExecution,
  recoverCodexMaintenanceExecution,
} from "../hosts/codex/codex-maintenance-execution.js";
import type { WakeflowMaintenancePublicHostFacade } from "../workspace/maintenance/wakeflow-maintenance-public-host-facade.js";
import { resolveWakeflowArtifactRoot } from "./wakeflow-artifact-identity.js";

/**
 * Wakeflow Entrypoint / Codex：Codex 制品的公共 Maintenance composition root。
 *
 * 当前宿主、对端宿主的数据与三项执行能力都在模块装载时固定；公共请求没有 capability
 * 名称、host selector 或 handler registry，因而不能把 Claude 行为注入 Codex 制品。
 */
const CODEX_MAINTENANCE_HOST_RUNTIME = Object.freeze({
  current: CODEX_HOST,
  peers: Object.freeze([CLAUDE_CODE_HOST_DATA]),
  // 制品根：lib/entrypoints/<this>.js 的上两级；测试构建里是 .build。
  artifactRoot: resolveWakeflowArtifactRoot(import.meta.url),
}) satisfies WakeflowMaintenanceHostRuntime;

const CODEX_MAINTENANCE_EXECUTION = Object.freeze({
  preview: previewCodexMaintenanceExecution,
  apply: executeCodexMaintenanceExecution,
  recover: recoverCodexMaintenanceExecution,
}) satisfies Readonly<WakeflowMaintenancePublicHostFacade>;

/** 执行一个经过公共合同准入的 Codex workspace Maintenance 请求；`options.writer` 是执行上下文带来的本进程写者戳（C11）。 */
export async function executeCodexWakeflowMaintenance(
  value: unknown,
  options: WakeflowMaintenancePublicRequestOptions = {},
) {
  return executeWakeflowMaintenancePublicRequest(
    CODEX_MAINTENANCE_HOST_RUNTIME,
    CODEX_MAINTENANCE_EXECUTION,
    value,
    options,
  );
}
