import { failWith, ModuleError } from "../../foundation/error/module-error.js";
import { createUuidV4, parseUuidV4, prefixUuidV4, UuidV4Error, } from "../../foundation/identity/uuid-v4.js";
// biome-ignore-start lint/style/noExportedImports: 手写 src 里唯一的转出口——生成的标识种类表只经本模块对外（没有别的模块读那份生成文件，foundation 也不得读 contracts/generated/identity），本模块不另存第二份清单。
import { WAKEFLOW_DURABLE_ID_KINDS, } from "../generated/identity/wakeflow-durable-id-kind.generated.js";
export { WAKEFLOW_DURABLE_ID_KINDS };
const WAKEFLOW_DURABLE_ID_KIND_SET = new Set(WAKEFLOW_DURABLE_ID_KINDS);
/**
 * Wakeflow 持久身份词法失败的稳定错误。
 *
 * 错误不回显 ID、UUID 或未知类别。底层随机源失败仍保持 `UuidV4Error`，不会被
 * 伪装成本层的格式错误。
 */
export class WakeflowDurableIdError extends ModuleError {
    static code = "wakeflow-durable-id";
}
const fail = failWith(WakeflowDurableIdError);
function normalizeErrorPath(path) {
    return typeof path === "string" && path.length > 0 ? path : "$";
}
function isWakeflowDurableIdKind(value) {
    return typeof value === "string" && WAKEFLOW_DURABLE_ID_KIND_SET.has(value);
}
function parseWakeflowDurableIdKind(value, path) {
    if (!isWakeflowDurableIdKind(value))
        fail("kind-unknown", path);
    return value;
}
function parseUuidComponent(value, path) {
    try {
        return parseUuidV4(value, path);
    }
    catch (error) {
        if (error instanceof UuidV4Error)
            fail("uuid-format", path, error);
        throw error;
    }
}
function parseDurableId(value, path) {
    if (typeof value !== "string")
        fail("format", path);
    const separatorIndex = value.indexOf("_");
    if (separatorIndex <= 0 || separatorIndex !== value.lastIndexOf("_")) {
        fail("format", path);
    }
    const kind = parseWakeflowDurableIdKind(value.slice(0, separatorIndex), path);
    const uuid = parseUuidComponent(value.slice(separatorIndex + 1), path);
    // 记录只携带已验证的字符串事实；冻结后调用方无法改写 kind 与 value 的关联。
    return Object.freeze({
        kind,
        uuid,
        value: prefixUuidV4(kind, uuid),
    });
}
/**
 * 创建指定类别的 Wakeflow 持久标识。
 *
 * 函数在生成随机数前复验标识类别。省略 `uuid` 时使用 `uuid-v4` 的 Node.js 随机源；
 * 确定性调用应显式传入已经由 `createUuidV4` 或 `parseUuidV4` 授予品牌类型的
 * `UuidV4`，本层不重复暴露 UUID 工厂。
 */
export function createWakeflowDurableId(kind, uuid) {
    parseWakeflowDurableIdKind(kind, "$kind");
    const admittedUuid = uuid === undefined ? createUuidV4() : parseUuidComponent(uuid, "$uuid");
    return prefixUuidV4(kind, admittedUuid);
}
/**
 * 解析任意已知类别的 Wakeflow 持久标识，返回冻结的判别词法事实。
 *
 * 本函数不执行字符串强制转换，也不会把绑定、租约或操作 ID 当作
 * 未知持久标识类别的兼容别名。
 */
export function parseWakeflowDurableId(value, errorPath) {
    return parseDurableId(value, normalizeErrorPath(errorPath));
}
/**
 * 解析并收窄为调用方要求的唯一类别，直接返回对应的品牌字符串。
 *
 * 这是记录解析器最常用的入口；`kind` 不一致时不会返回宽泛 ID，也不查找
 * 目标实体是否存在。
 */
export function parseWakeflowDurableIdOfKind(value, expectedKind, errorPath) {
    const path = normalizeErrorPath(errorPath);
    const admittedExpectedKind = parseWakeflowDurableIdKind(expectedKind, "$expectedKind");
    const parsed = parseDurableId(value, path);
    if (parsed.kind !== admittedExpectedKind)
        fail("kind-mismatch", path);
    return prefixUuidV4(expectedKind, parsed.uuid);
}
/**
 * 同 `parseWakeflowDurableIdOfKind`，词法不合时返回 null 而不是抛出。给没有 Schema 证明、杂项本应跳过的
 * 来源：目录名、文件名、逐项手读的清单字段。品牌在这一次解析处取得，之后的路径与比较都收带品牌的值（L22）。
 */
export function parseWakeflowDurableIdOfKindOrNull(value, expectedKind) {
    try {
        return parseWakeflowDurableIdOfKind(value, expectedKind);
    }
    catch (error) {
        if (error instanceof WakeflowDurableIdError)
            return null;
        throw error;
    }
}
