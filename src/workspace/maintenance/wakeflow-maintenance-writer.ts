import { parseSha256Digest, type Sha256Digest } from "../../foundation/crypto/sha256.js";
import { parsePlainRecord } from "../../foundation/data/passive-own-data.js";
import { ModuleError } from "../../foundation/error/module-error.js";

/**
 * Wakeflow Workspace / Maintenance：维护意图与日志的可选写者戳（C11，计划 §3.6）。
 *
 * 戳是写出记录的构建在制品清单里的发布版本与清单字节摘要，由组合根从本进程的制品身份注入并
 * 随记录持久化；盖戳之前写出的记录与没有 manifest 的测试构建都没有它，读回按 `null` 处理。
 * 它不是签名，也不授权任何执行。
 */

export interface WakeflowMaintenanceWriter {
  readonly version: string;
  readonly manifestDigest: Sha256Digest;
}

/**
 * 写者戳准入失败的稳定、脱敏错误。意图的完整读取由意图 Schema 证明戳的文法，不经过这里；只读戳的 store
 * 把任何失败当作没有戳。
 */
class WakeflowMaintenanceWriterError extends ModuleError<"input"> {
  static override readonly code = "wakeflow-maintenance-writer";

  constructor(path: string) {
    super("input", path);
  }
}

const VERSION_PATTERN =
  /^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)(?:-[0-9A-Za-z][0-9A-Za-z.-]*)?$/u;
const VERSION_MAXIMUM_LENGTH = 64;

/** `undefined` 与 `null` 都表示没有戳，返回 `null`；其余必须恰好是 `{version, manifestDigest}`。 */
export function parseWakeflowMaintenanceWriter(
  value: unknown,
  path = "$writer",
): Readonly<WakeflowMaintenanceWriter> | null {
  if (value === undefined || value === null) return null;
  const record = parsePlainRecord(value, path);
  const keys = Object.keys(record).sort();
  if (
    keys.length !== 2 ||
    keys[0] !== "manifestDigest" ||
    keys[1] !== "version" ||
    typeof record.version !== "string" ||
    record.version.length > VERSION_MAXIMUM_LENGTH ||
    !VERSION_PATTERN.test(record.version)
  ) {
    throw new WakeflowMaintenanceWriterError(path);
  }
  const manifestDigest = parseSha256Digest(record.manifestDigest, `${path}.manifestDigest`);
  return Object.freeze({ version: record.version, manifestDigest });
}
