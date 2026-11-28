import { WAKEFLOW_MAINTENANCE_OPERATION_ID_PREFIX } from "../../contracts/identity/wakeflow-typed-id-prefixes.js";
import { failWith, ModuleError } from "../../foundation/error/module-error.js";
import { parsePortableResourcePath, } from "../../foundation/filesystem/portable-resource-path.js";
import { createUuidV4, parseUuidV4, prefixUuidV4, } from "../../foundation/identity/uuid-v4.js";
import { WAKEFLOW_MAINTENANCE_TRANSACTIONS_ROOT_REF } from "../wakeflow-maintenance-resource-catalog.js";
const OPERATION_ID_HEAD = `${WAKEFLOW_MAINTENANCE_OPERATION_ID_PREFIX}_`;
/** Maintenance operation ID 解析或创建失败的稳定、脱敏错误。 */
export class WakeflowMaintenanceOperationIdError extends ModuleError {
    static code = "wakeflow-maintenance-operation-id";
}
const fail = failWith(WakeflowMaintenanceOperationIdError);
/** 严格解析一个 maintenance operation ID。 */
export function parseWakeflowMaintenanceOperationId(value, errorPath = "$operationId") {
    if (typeof value !== "string" || !value.startsWith(OPERATION_ID_HEAD)) {
        fail("format", errorPath);
    }
    // UUID 部分的失败是 UUID 解析器自己的错误，原样穿出（它带着同一个位置）。
    return prefixUuidV4(WAKEFLOW_MAINTENANCE_OPERATION_ID_PREFIX, parseUuidV4(value.slice(OPERATION_ID_HEAD.length), errorPath));
}
/** 使用密码学 UUIDv4 源创建一个 maintenance operation ID；UUID 源的失败原样穿出。 */
export function createWakeflowMaintenanceOperationId(uuidFactory) {
    const uuid = uuidFactory === undefined ? createUuidV4() : createUuidV4(uuidFactory);
    return parseWakeflowMaintenanceOperationId(`${OPERATION_ID_HEAD}${uuid}`, "$uuidFactory");
}
/** 从operation ID派生这次维护唯一的事务文件（intent）的引用。 */
export function wakeflowMaintenanceIntentRef(operationId) {
    return parsePortableResourcePath(`${WAKEFLOW_MAINTENANCE_TRANSACTIONS_ROOT_REF}/${operationId}.intent.json`);
}
