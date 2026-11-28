import type { RootedDirectory } from "../../foundation/filesystem/rooted-directory.js";
import type { WakeflowMaintenanceExecutionPlan } from "./wakeflow-maintenance-execution-plan.js";
import type { WakeflowMaintenanceExecutionTransactionReceipt } from "./wakeflow-maintenance-execution-transaction.js";
import type { WakeflowMaintenanceOperationId } from "./wakeflow-maintenance-operation-id.js";
import type { WakeflowArtifactWriterStamp } from "../../kernel/wakeflow-artifact-identity.js";
import type { WakeflowStaticMaterializationPreviewRequest } from "./wakeflow-static-materialization-preview-contract.js";

/** 协调器交给 apply 与 recover 的执行选项：取消信号与本进程的写者戳（C11）。 */
export interface WakeflowMaintenancePublicHostExecutionOptions {
  readonly signal?: AbortSignal;
  readonly writer?: Readonly<WakeflowArtifactWriterStamp> | null;
}

/**
 * Wakeflow Workspace / Maintenance：公共协调器使用的单宿主固定维护执行。
 *
 * 该端口不是 action registry，也不是运行时可发现的插件系统。每个发布制品只在自己的
 * entrypoint 组装一个实现；共享协调器因此既不导入具体宿主，也不能按请求切换能力。宿主是谁、它与对端宿主
 * 的 profile、制品根与私有资产操作种类都来自协调器的另一个参数——组合根固定的宿主运行时
 * （`workspace/host`），这里只剩三项执行。
 */
export interface WakeflowMaintenancePublicHostFacade {
  readonly preview: (
    root: RootedDirectory,
    request: WakeflowStaticMaterializationPreviewRequest,
  ) => Promise<Readonly<WakeflowMaintenanceExecutionPlan>>;
  readonly apply: (
    root: RootedDirectory,
    plan: Readonly<WakeflowMaintenanceExecutionPlan>,
    request: WakeflowStaticMaterializationPreviewRequest,
    options?: Readonly<WakeflowMaintenancePublicHostExecutionOptions>,
  ) => Promise<Readonly<WakeflowMaintenanceExecutionTransactionReceipt>>;
  readonly recover: (
    root: RootedDirectory,
    operationId: WakeflowMaintenanceOperationId,
    options?: Readonly<WakeflowMaintenancePublicHostExecutionOptions>,
  ) => Promise<Readonly<WakeflowMaintenanceExecutionTransactionReceipt>>;
}
