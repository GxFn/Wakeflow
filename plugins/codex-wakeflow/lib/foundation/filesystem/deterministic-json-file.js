import { parseDeterministicJsonDocument } from "../data/deterministic-json-document.js";
import { readStrictTextFile, readStrictTextFileOrNull, } from "./strict-text-file.js";
/** 稳定读取一个确定性 pretty JSON 文件。 */
export async function readDeterministicJsonFile(root, resourcePath, options) {
    return deterministicJsonResult(await readStrictTextFile(root, resourcePath, options));
}
/**
 * 与 `readDeterministicJsonFile` 相同的读取，只是目标不在时返回 `null`（1.4.5）："不在"恰好是稳定读取
 * 抛出 `not-found` 的情形；其余失败，包括文本与 JSON 形态失败，照旧抛出同样的错误。
 */
export async function readDeterministicJsonFileOrNull(root, resourcePath, options) {
    const strict = await readStrictTextFileOrNull(root, resourcePath, options);
    return strict === null ? null : deterministicJsonResult(strict);
}
function deterministicJsonResult(strict) {
    const value = parseDeterministicJsonDocument(strict.text, "$document");
    return Object.freeze({
        resourcePath: strict.resourcePath,
        node: strict.node,
        byteCount: strict.byteCount,
        digest: strict.digest,
        text: strict.text,
        value,
    });
}
