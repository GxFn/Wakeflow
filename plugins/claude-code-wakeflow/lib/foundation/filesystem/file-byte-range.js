import { failWith, ModuleError } from "../error/module-error.js";
import { MAX_SAFE_BYTE_COUNT } from "../numeric/byte-count.js";
/**
 * 文件字节区间的稳定错误。
 *
 * 错误只暴露分类与结构路径，不回显偏移量、长度或结束位置。
 */
export class FileByteRangeError extends ModuleError {
    static code = "wakeflow-file-byte-range";
}
function normalizeErrorPath(value, fallback) {
    return typeof value === "string" && value.length > 0 ? value : fallback;
}
const fail = failWith(FileByteRangeError);
function parseOffset(value, path) {
    if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 0) {
        fail("offset-range", path);
    }
    return value;
}
function rangeEnd(offset, length, path) {
    if (length > MAX_SAFE_BYTE_COUNT - offset) {
        fail("end-overflow", path);
    }
    return (offset + length);
}
/** 严格解析文件绝对字节偏移量。 */
export function parseFileByteOffset(value, errorPath) {
    return parseOffset(value, normalizeErrorPath(errorPath, "$offset"));
}
/**
 * 从已声明语义的偏移量与长度创建半开区间。两个品牌就是准入的证明（各自的构造器检查过），
 * 这里只判断结束位置不越过安全整数。
 */
export function createFileByteRange(offset, length, errorPath) {
    const endExclusive = rangeEnd(offset, length, normalizeErrorPath(errorPath, "$range"));
    return Object.freeze({ offset, length, endExclusive });
}
