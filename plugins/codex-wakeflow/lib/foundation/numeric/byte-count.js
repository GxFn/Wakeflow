import { failWith, ModuleError } from "../error/module-error.js";
/** `ByteCount` 可表达的最大值；它不是 Wakeflow 的领域容量默认值。 */
export const MAX_SAFE_BYTE_COUNT = Number.MAX_SAFE_INTEGER;
/**
 * 字节数准入或运算失败时返回的稳定错误。
 *
 * 错误只暴露能力代码、失败分类和调用方路径，不回显输入数量、文件大小、累计值
 * 或领域容量，避免诊断文本意外携带敏感结构信息。
 */
export class ByteCountError extends ModuleError {
    static code = "wakeflow-byte-count";
}
function normalizeErrorPath(path) {
    return typeof path === "string" && path.length > 0 ? path : "$";
}
const fail = failWith(ByteCountError);
function parseNumberByteCount(value, path) {
    if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 0) {
        fail("number-range", path);
    }
    return value;
}
/**
 * 从未知值严格解析字节数，不接受 `bigint`、字符串或数值强制转换。
 *
 * `Number.MAX_SAFE_INTEGER` 是合法值；具体文件或目录树通常应由领域职责所有者
 * 使用更小的上限。
 */
export function parseByteCount(value, errorPath) {
    return parseNumberByteCount(value, normalizeErrorPath(errorPath));
}
/**
 * 把 Node.js `bigint` Stats 等来源转换为可安全使用的 `number` 字节数。
 *
 * 只有非负且不超过 `Number.MAX_SAFE_INTEGER` 的 `bigint` 才会转换，因此不会丢失
 * 整数精度。`number` 输入必须显式使用 `parseByteCount`，避免混淆数据来源。
 */
export function byteCountFromBigInt(value, errorPath) {
    const path = normalizeErrorPath(errorPath);
    if (typeof value !== "bigint" || value < 0n || value > BigInt(Number.MAX_SAFE_INTEGER)) {
        fail("bigint-range", path);
    }
    return Number(value);
}
/**
 * 精确相加两个字节数；品牌就是准入的证明，输入不再复验。
 *
 * 溢出在执行加法前判断，不允许超过安全整数范围的近似 Number 进入结果。
 */
export function addByteCounts(left, right, errorPath) {
    if (right > MAX_SAFE_BYTE_COUNT - left) {
        fail("addition-overflow", normalizeErrorPath(errorPath));
    }
    return (left + right);
}
