import { WAKEFLOW_WINDOW_HOST_BINDING_ID_PREFIX } from "./wakeflow-typed-id-prefixes.js";
import { failWith, ModuleError } from "../../foundation/error/module-error.js";
import { createUuidV4, parseUuidV4, UuidV4Error, } from "../../foundation/identity/uuid-v4.js";
/** Binding ID 解析或创建失败的稳定、脱敏错误。 */
export class WakeflowWindowHostBindingIdError extends ModuleError {
    static code = "wakeflow-window-host-binding-id";
}
const fail = failWith(WakeflowWindowHostBindingIdError);
/** 严格解析一个 Window Host Binding 代际 ID。 */
export function parseWakeflowWindowHostBindingId(value, path = "$bindingId") {
    if (typeof value !== "string" || !value.startsWith(WAKEFLOW_WINDOW_HOST_BINDING_ID_PREFIX)) {
        fail("format", path);
    }
    try {
        parseUuidV4(value.slice(WAKEFLOW_WINDOW_HOST_BINDING_ID_PREFIX.length), path);
    }
    catch (error) {
        if (error instanceof UuidV4Error)
            fail("format", path, error);
        throw error;
    }
    return value;
}
/** 使用密码学 UUIDv4 源创建新的 Binding 代际 ID。 */
export function createWakeflowWindowHostBindingId(uuidFactory) {
    try {
        const uuid = uuidFactory === undefined ? createUuidV4() : createUuidV4(uuidFactory);
        return parseWakeflowWindowHostBindingId(`${WAKEFLOW_WINDOW_HOST_BINDING_ID_PREFIX}${uuid}`);
    }
    catch (error) {
        if (error instanceof UuidV4Error || error instanceof WakeflowWindowHostBindingIdError) {
            fail("factory", "$uuidFactory", error);
        }
        throw error;
    }
}
