import { failWith, ModuleError } from "../error/module-error.js";
import { decodeUtf8, Utf8Error } from "../text/utf8.js";
import { readStableFile, readStableFileOrNull, } from "./stable-file-read.js";
/** 严格文本编码或固定文本形态失败时返回的稳定、脱敏错误。 */
export class StrictTextFileError extends ModuleError {
    static code = "wakeflow-strict-text-file";
}
const fail = failWith(StrictTextFileError);
function decodeStrictUtf8(bytes) {
    try {
        return decodeUtf8(bytes, "$text");
    }
    catch (error) {
        if (error instanceof Utf8Error)
            fail("utf8", "$text", error);
        throw error;
    }
}
/**
 * 同一套严格文本规则用在已经在内存里的文本上（不经文件的生成文档）：非空、无 BOM、只有 LF、
 * 以换行结尾、已是 NFC。不合规则抛出与读文件相同的错误类。
 */
export function assertStrictTextContent(text) {
    assertStrictText(text);
}
function assertStrictText(text) {
    if (text.length === 0)
        fail("empty", "$text");
    if (text.startsWith("\ufeff"))
        fail("bom", "$text");
    if (text.includes("\r"))
        fail("line-endings", "$text");
    if (!text.endsWith("\n") || text.endsWith("\n\n")) {
        fail("final-newline", "$text");
    }
    if (text.length === 1)
        fail("empty", "$text");
    if (text.normalize("NFC") !== text) {
        fail("unicode-normalization", "$text");
    }
}
/** 稳定读取并验证一种固定的 Wakeflow 文本格式。 */
export async function readStrictTextFile(root, resourcePath, options) {
    return strictTextResult(await readStableFile(root, resourcePath, options));
}
/**
 * 与 `readStrictTextFile` 相同的读取，只是目标不在时返回 `null`（1.4.5）："不在"恰好是稳定读取抛出
 * `not-found` 的情形；其余失败，包括文本形态失败，照旧抛出同样的错误。
 */
export async function readStrictTextFileOrNull(root, resourcePath, options) {
    const stable = await readStableFileOrNull(root, resourcePath, options);
    return stable === null ? null : strictTextResult(stable);
}
function strictTextResult(stable) {
    const text = decodeStrictUtf8(stable.bytes);
    assertStrictText(text);
    return Object.freeze({
        resourcePath: stable.resourcePath,
        node: stable.node,
        byteCount: stable.byteCount,
        digest: stable.digest,
        text,
    });
}
