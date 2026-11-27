import { computeSha256Digest, Sha256Error } from "../crypto/sha256.js";
import { failWith, ModuleError } from "../error/module-error.js";
import { parseByteCount } from "../numeric/byte-count.js";
/** 耐久原子文件写入的公共合同、输入快照和稳定错误。 */
export const DURABLE_ATOMIC_FILE_MAXIMUM_BYTES = parseByteCount(64 * 1024 * 1024, "$durableAtomicFile.maximumBytes");
/** 耐久单文件写入的稳定、脱敏错误。 */
export class DurableAtomicFileWriteError extends ModuleError {
    static code = "wakeflow-durable-atomic-file-write";
    /**
     * 结果不确定的失败：目标可能已经发布，也可能没有，调用方不能读作“没写”。
     * `stage-recovery-required` 报在写入开始之前，不在其列。
     */
    commitUncertain;
    constructor(reason, path, options) {
        super(reason, path, options);
        this.commitUncertain =
            reason === "commit-uncertain" ||
                reason === "durability-failure" ||
                reason === "stage-cleanup-failure" ||
                reason === "close-failure";
    }
}
export const failDurableAtomicFileWrite = failWith(DurableAtomicFileWriteError);
/**
 * 字节的私有副本、容量与摘要：先复制再算摘要，调用方之后改它自己的数组不影响写下的内容。
 * 字节类型由签名保证，不再复验。
 */
export function snapshotDurableAtomicFileInputBytes(value) {
    const byteCount = parseByteCount(value.byteLength, "$bytes");
    if (byteCount > DURABLE_ATOMIC_FILE_MAXIMUM_BYTES) {
        failDurableAtomicFileWrite("capacity", "$bytes");
    }
    let bytes;
    try {
        bytes = Buffer.from(value);
    }
    catch (cause) {
        failDurableAtomicFileWrite("capacity", "$bytes", cause);
    }
    let digest;
    try {
        digest = computeSha256Digest(bytes, "$bytes");
    }
    catch (error) {
        if (error instanceof Sha256Error) {
            failDurableAtomicFileWrite("hash-failure", "$bytes", error);
        }
        throw error;
    }
    return Object.freeze({ bytes, byteCount, digest });
}
