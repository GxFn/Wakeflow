import { parseSha256Digest } from "../../foundation/crypto/sha256.js";
import { parsePlainRecord } from "../../foundation/data/passive-own-data.js";
import { ModuleError } from "../../foundation/error/module-error.js";
/**
 * 写者戳准入失败的稳定、脱敏错误。意图的完整读取由意图 Schema 证明戳的文法，不经过这里；只读戳的 store
 * 把任何失败当作没有戳。
 */
class WakeflowMaintenanceWriterError extends ModuleError {
    static code = "wakeflow-maintenance-writer";
    constructor(path) {
        super("input", path);
    }
}
const VERSION_PATTERN = /^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)(?:-[0-9A-Za-z][0-9A-Za-z.-]*)?$/u;
const VERSION_MAXIMUM_LENGTH = 64;
/** `undefined` 与 `null` 都表示没有戳，返回 `null`；其余必须恰好是 `{version, manifestDigest}`。 */
export function parseWakeflowMaintenanceWriter(value, path = "$writer") {
    if (value === undefined || value === null)
        return null;
    const record = parsePlainRecord(value, path);
    const keys = Object.keys(record).sort();
    if (keys.length !== 2 ||
        keys[0] !== "manifestDigest" ||
        keys[1] !== "version" ||
        typeof record.version !== "string" ||
        record.version.length > VERSION_MAXIMUM_LENGTH ||
        !VERSION_PATTERN.test(record.version)) {
        throw new WakeflowMaintenanceWriterError(path);
    }
    const manifestDigest = parseSha256Digest(record.manifestDigest, `${path}.manifestDigest`);
    return Object.freeze({ version: record.version, manifestDigest });
}
