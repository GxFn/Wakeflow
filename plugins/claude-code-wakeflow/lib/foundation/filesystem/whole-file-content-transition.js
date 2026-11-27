import { computeSha256Digest } from "../crypto/sha256.js";
import { failWith, ModuleError } from "../error/module-error.js";
import { parseByteCount } from "../numeric/byte-count.js";
/** 整文件字节转换准入失败的稳定、脱敏错误。 */
export class WholeFileContentTransitionError extends ModuleError {
    static code = "wakeflow-whole-file-content-transition";
}
const MAXIMUM_ADMITTED_CURRENT_CONTENTS = 8;
const fail = failWith(WholeFileContentTransitionError);
/** 私有副本、长度与摘要：先复制，调用方之后改它自己的数组不影响比较。字节类型由签名保证。 */
function snapshotBytes(value, path) {
    const bytes = Buffer.from(value);
    return Object.freeze({
        bytes,
        byteCount: parseByteCount(bytes.byteLength, path),
        digest: computeSha256Digest(bytes, path),
    });
}
function sameContent(left, right) {
    return (left.byteCount === right.byteCount &&
        left.digest === right.digest &&
        left.bytes.equals(right.bytes));
}
/** 被接受的当前内容两两不同：第一份与前面某份相同的内容即失败。 */
function assertDistinctCurrentContents(current) {
    for (let index = 0; index < current.length; index += 1) {
        const entry = current[index];
        if (entry === undefined)
            continue;
        for (let priorIndex = 0; priorIndex < index; priorIndex += 1) {
            const prior = current[priorIndex];
            if (prior !== undefined && sameContent(prior, entry)) {
                fail("duplicate-current", `$request.currentContents/${index}`);
            }
        }
    }
}
/**
 * 请求与内容都是类型化的，每份内容只经 `snapshotBytes` 复制。当前内容的份数上限与两两不同是
 * 类型表达不了的规则，留着。
 */
function snapshotRequest(request) {
    if (request.currentContents.length > MAXIMUM_ADMITTED_CURRENT_CONTENTS) {
        fail("input", "$request.currentContents");
    }
    const desired = snapshotBytes(request.desiredContent, "$request.desiredContent");
    const current = Object.freeze(request.currentContents.map((content, index) => snapshotBytes(content, `$request.currentContents/${index}`)));
    assertDistinctCurrentContents(current);
    return Object.freeze({ current, desired });
}
/** 计划一份 absent/current/replace 的整文件字节转换，不执行任何 I/O。 */
export function planWholeFileContentTransition(sourceValue, requestValue) {
    const request = snapshotRequest(requestValue);
    const source = sourceValue === null ? null : snapshotBytes(sourceValue, "$source");
    if (source === null) {
        return Object.freeze({
            disposition: "create-required",
            sourceAuthority: "absent",
            desiredByteCount: request.desired.byteCount,
            desiredDigest: request.desired.digest,
            desiredBytes: Buffer.from(request.desired.bytes),
        });
    }
    if (sameContent(source, request.desired)) {
        return Object.freeze({
            disposition: "current",
            sourceAuthority: "desired",
            desiredByteCount: request.desired.byteCount,
            desiredDigest: request.desired.digest,
            desiredBytes: Buffer.from(request.desired.bytes),
        });
    }
    const isAdmittedCurrent = request.current.some((content) => sameContent(source, content));
    if (!isAdmittedCurrent)
        fail("unadmitted-source", "$source");
    return Object.freeze({
        disposition: "replace-required",
        sourceAuthority: "admitted-current",
        desiredByteCount: request.desired.byteCount,
        desiredDigest: request.desired.digest,
        desiredBytes: Buffer.from(request.desired.bytes),
    });
}
