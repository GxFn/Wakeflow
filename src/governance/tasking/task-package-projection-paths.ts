import {
  parseWakeflowDurableIdOfKind,
  type WakeflowDurableId,
} from "../../contracts/identity/wakeflow-durable-id.js";
import { type Fail, failWith, ModuleError } from "../../foundation/error/module-error.js";
import {
  type PortableResourcePath,
  parsePortableResourcePath,
} from "../../foundation/filesystem/portable-resource-path.js";
import { UUID_V4_PATTERN_BODY } from "../../foundation/identity/uuid-v4.js";

/**
 * Wakeflow Governance / Tasking：TaskPackage 可重建文件投影的路径词汇。
 *
 * 每个持久 `taskPackageId` 在一个 Demand 根内只对应
 * `artifacts/task-packages/<taskPackageId>.json`。路径函数不探测文件、不读取事件，
 * 也不把投影存在性提升为任务规划权威。
 */

export const TASK_PACKAGE_PROJECTIONS_ROOT_REF =
  parsePortableResourcePath("artifacts/task-packages");

const TASK_PACKAGE_PROJECTION_FILE_PATTERN = new RegExp(
  `^(?<taskPackageId>task-package_${UUID_V4_PATTERN_BODY})\\.json$`,
  "u",
);

export interface TaskPackageProjectionAddress {
  readonly taskPackageId: WakeflowDurableId<"task-package">;
  readonly fileName: string;
  readonly resourcePath: PortableResourcePath;
}

export type TaskPackageProjectionPathErrorReason = "file-name";

export class TaskPackageProjectionPathError extends ModuleError<TaskPackageProjectionPathErrorReason> {
  static override readonly code = "wakeflow-task-package-projection-path";
}

const fail: Fail<TaskPackageProjectionPathErrorReason> = failWith(TaskPackageProjectionPathError);

/** 从 TaskPackage 身份派生唯一投影引用。 */
export function taskPackageProjectionRef(
  taskPackageId: WakeflowDurableId<"task-package">,
): PortableResourcePath {
  return parsePortableResourcePath(`${TASK_PACKAGE_PROJECTIONS_ROOT_REF}/${taskPackageId}.json`);
}

/** 从严格文件名恢复 TaskPackage 身份与完整投影引用。 */
export function parseTaskPackageProjectionFileName(
  value: unknown,
): Readonly<TaskPackageProjectionAddress> {
  if (typeof value !== "string") fail("file-name", "$fileName");
  const taskPackageIdText = TASK_PACKAGE_PROJECTION_FILE_PATTERN.exec(value)?.groups?.taskPackageId;
  if (taskPackageIdText === undefined) fail("file-name", "$fileName");
  const taskPackageId = parseWakeflowDurableIdOfKind(
    taskPackageIdText,
    "task-package",
    "$fileName",
  );
  const fileName = `${taskPackageId}.json`;
  if (fileName !== value) fail("file-name", "$fileName");
  return Object.freeze({
    taskPackageId,
    fileName,
    resourcePath: taskPackageProjectionRef(taskPackageId),
  });
}
