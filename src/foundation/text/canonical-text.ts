/**
 * Wakeflow Foundation / Text：控制字符与规范文本的判断，各写一次（1.4.5 主题 D 批 3）。
 *
 * 两个控制字符集：`CONTROL_PATTERN` 是 C0、DEL 与 C1，路径、配置与画像里的单行文本一个都不许有；
 * `CONTROL_EXCEPT_LF_PATTERN` 是同一集合去掉 LF，记录正文可以分行（CR 仍在集合里，行尾只能是 LF）。
 * 规范记录文本是良构、NFC、除 LF 外没有控制字符的文本；人写的规范文本另外非空、两端没有空白，可以再给一个
 * 码点上限。这里只回答是或否：拒绝时报哪个原因、哪条路径，仍由调用方用自己的错误说。
 *
 * 本模块不导入任何模块：它在钩子观察器的闭包里（`rooted-directory.ts` 引用它），那个闭包只收这样的模块。
 */

// biome-ignore lint/suspicious/noControlCharactersInRegex: the pattern exists to reject control characters
export const CONTROL_PATTERN = /[\u0000-\u001f\u007f-\u009f]/u;
// biome-ignore lint/suspicious/noControlCharactersInRegex: the pattern exists to reject control characters other than LF
export const CONTROL_EXCEPT_LF_PATTERN = /[\u0000-\u0009\u000b-\u001f\u007f-\u009f]/u;

/** 控制字符、删除符、C1 控制符与两个 Unicode 行终止符（U+2028、U+2029）：一行文字里都不能有。 */
export function isControlCodePoint(codePoint: number): boolean {
  return (
    codePoint < 0x20 ||
    (codePoint >= 0x7f && codePoint <= 0x9f) ||
    codePoint === 0x2028 ||
    codePoint === 0x2029
  );
}

/** 规范记录文本：良构、NFC、除 LF 外没有控制字符。空串也是；要不要非空由调用方或 Schema 说。 */
export function isCanonicalRecordText(value: string): boolean {
  return (
    value.isWellFormed() &&
    value.normalize("NFC") === value &&
    !CONTROL_EXCEPT_LF_PATTERN.test(value)
  );
}

/** 人写的规范文本：非空字符串、两端没有空白、规范记录文本；给了上限时码点数不超过它。 */
export function isCanonicalHumanText(value: unknown, maximumCodePoints?: number): value is string {
  return (
    typeof value === "string" &&
    value.length > 0 &&
    value.trim() === value &&
    isCanonicalRecordText(value) &&
    (maximumCodePoints === undefined || Array.from(value).length <= maximumCodePoints)
  );
}
