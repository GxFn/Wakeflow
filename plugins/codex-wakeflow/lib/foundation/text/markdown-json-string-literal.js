import { ModuleError } from "../error/module-error.js";
/** Markdown JSON 数据字面量准入失败的稳定、脱敏错误。 */
export class MarkdownJsonStringLiteralError extends ModuleError {
    static code = "wakeflow-markdown-json-string-literal";
}
/** `JSON.stringify` 已处理 C0、引号和反斜杠；这里只补充 Markdown 与显示边界。 */
const MARKDOWN_LITERAL_ESCAPE_PATTERN = /[\u007f-\u009f\u061c\u200e\u200f\u2028-\u202e\u2066-\u2069&<>`|]/gu;
function normalizedPath(value) {
    return typeof value === "string" && value.length > 0 ? value : "$";
}
function escapeBmpCodeUnit(character) {
    return `\\u${character.charCodeAt(0).toString(16).padStart(4, "0")}`;
}
/** 把一个严格 Unicode 字符串渲染为不会改变 Markdown 结构的内联 JSON 数据。 */
export function renderMarkdownJsonStringLiteral(value, errorPath) {
    const path = normalizedPath(errorPath);
    if (!value.isWellFormed() || value.normalize("NFC") !== value) {
        throw new MarkdownJsonStringLiteralError("unicode", path);
    }
    const literal = JSON.stringify(value).replace(MARKDOWN_LITERAL_ESCAPE_PATTERN, escapeBmpCodeUnit);
    return `\`${literal}\``;
}
