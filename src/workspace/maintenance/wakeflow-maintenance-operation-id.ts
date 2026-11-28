import { WAKEFLOW_MAINTENANCE_OPERATION_ID_PREFIX } from "../../contracts/identity/wakeflow-typed-id-prefixes.js";
import { type Fail, failWith, ModuleError } from "../../foundation/error/module-error.js";
import {
  type PortableResourcePath,
  parsePortableResourcePath,
} from "../../foundation/filesystem/portable-resource-path.js";
import {
  createUuidV4,
  type PrefixedUuidV4,
  parseUuidV4,
  prefixUuidV4,
  type UuidV4Factory,
} from "../../foundation/identity/uuid-v4.js";
import { WAKEFLOW_MAINTENANCE_TRANSACTIONS_ROOT_REF } from "../wakeflow-maintenance-resource-catalog.js";

/**
 * Wakeflow Workspace / Maintenance：单次 maintenance operation 的短生命周期身份。
 *
 * 该身份只关联 gate、intent（含做到第几步的计数）与显式恢复，不是业务实体，
 * 也不进入全局 durable ID kind。规范文本由固定前缀和小写 UUIDv4 组成，不从路径、
 * 时间或计划摘要派生。
 */

/**
 * `maintenance_operation_<uuid v4>`：foundation 前缀 UUID 品牌族的成员（open-items L22），Schema 的同一条
 * pattern 推出同一个类型。
 */
export type WakeflowMaintenanceOperationId = PrefixedUuidV4<
  typeof WAKEFLOW_MAINTENANCE_OPERATION_ID_PREFIX
>;

const OPERATION_ID_HEAD = `${WAKEFLOW_MAINTENANCE_OPERATION_ID_PREFIX}_`;

export type WakeflowMaintenanceOperationIdErrorReason = "format";

/** Maintenance operation ID 解析或创建失败的稳定、脱敏错误。 */
export class WakeflowMaintenanceOperationIdError extends ModuleError<WakeflowMaintenanceOperationIdErrorReason> {
  static override readonly code = "wakeflow-maintenance-operation-id";
}

const fail: Fail<WakeflowMaintenanceOperationIdErrorReason> = failWith(
  WakeflowMaintenanceOperationIdError,
);

/** 严格解析一个 maintenance operation ID。 */
export function parseWakeflowMaintenanceOperationId(
  value: unknown,
  errorPath = "$operationId",
): WakeflowMaintenanceOperationId {
  if (typeof value !== "string" || !value.startsWith(OPERATION_ID_HEAD)) {
    fail("format", errorPath);
  }
  // UUID 部分的失败是 UUID 解析器自己的错误，原样穿出（它带着同一个位置）。
  return prefixUuidV4(
    WAKEFLOW_MAINTENANCE_OPERATION_ID_PREFIX,
    parseUuidV4(value.slice(OPERATION_ID_HEAD.length), errorPath),
  );
}

/** 使用密码学 UUIDv4 源创建一个 maintenance operation ID；UUID 源的失败原样穿出。 */
export function createWakeflowMaintenanceOperationId(
  uuidFactory?: UuidV4Factory,
): WakeflowMaintenanceOperationId {
  const uuid = uuidFactory === undefined ? createUuidV4() : createUuidV4(uuidFactory);
  return parseWakeflowMaintenanceOperationId(`${OPERATION_ID_HEAD}${uuid}`, "$uuidFactory");
}

/** 从operation ID派生这次维护唯一的事务文件（intent）的引用。 */
export function wakeflowMaintenanceIntentRef(
  operationId: WakeflowMaintenanceOperationId,
): PortableResourcePath {
  return parsePortableResourcePath(
    `${WAKEFLOW_MAINTENANCE_TRANSACTIONS_ROOT_REF}/${operationId}.intent.json`,
  );
}
