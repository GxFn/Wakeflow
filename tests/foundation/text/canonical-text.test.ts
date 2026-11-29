/**
 * 第 0 级纯逻辑测试：控制字符集与规范文本的判断（1.4.5 主题 D 批 3 把十几份拷贝并成这一处）。
 *
 * 并之前的拷贝有两种写法：`/\r|[…]/u` 与不带 `\r|` 的字符类。U+000D 在 `\u000b-\u001f` 之内，两者是同一个
 * 集合；这里在整个 BMP 与几个增补平面的码点上逐个核对，证明合并没有改变接受的集合。
 */
import { equal } from "node:assert/strict";
import { test } from "node:test";

import {
  CONTROL_EXCEPT_LF_PATTERN,
  CONTROL_PATTERN,
  isCanonicalHumanText,
  isCanonicalRecordText,
  isControlCodePoint,
} from "../../../src/foundation/text/canonical-text.js";

/** 合并之前的两种拼写，原样抄下作为对照。 */
// biome-ignore lint/suspicious/noControlCharactersInRegex: the pre-merge spelling, kept as the oracle
const SPELLED_WITH_CR = /\r|[\u0000-\u0009\u000b-\u001f\u007f-\u009f]/u;
// biome-ignore lint/suspicious/noControlCharactersInRegex: the pre-merge spelling, kept as the oracle
const SPELLED_WITHOUT_CR = /[\u0000-\u0009\u000b-\u001f\u007f-\u009f]/u;

function* codePoints(): Generator<number> {
  for (let codePoint = 0; codePoint <= 0xffff; codePoint += 1) {
    if (codePoint < 0xd800 || codePoint > 0xdfff) yield codePoint;
  }
  yield* [0x10000, 0x1f600, 0xe0001, 0x10ffff];
}

test("两种拼写与 CONTROL_EXCEPT_LF_PATTERN 在每个码点上判断相同；它就是 CONTROL_PATTERN 去掉 LF", () => {
  let checked = 0;
  for (const codePoint of codePoints()) {
    const character = String.fromCodePoint(codePoint);
    const shared = CONTROL_EXCEPT_LF_PATTERN.test(character);
    equal(SPELLED_WITH_CR.test(character), shared, `U+${codePoint.toString(16)}`);
    equal(SPELLED_WITHOUT_CR.test(character), shared, `U+${codePoint.toString(16)}`);
    equal(
      shared,
      codePoint !== 0x0a && CONTROL_PATTERN.test(character),
      `U+${codePoint.toString(16)}`,
    );
    checked += 1;
  }
  equal(checked, 0x10000 - 0x800 + 4);
  // 边界：C0 的两端、LF 与 CR、DEL、C1 的两端，以及紧挨着的非控制字符。
  for (const [codePoint, control] of [
    [0x00, true],
    [0x1f, true],
    [0x20, false],
    [0x7e, false],
    [0x7f, true],
    [0x9f, true],
    [0xa0, false],
  ] as const) {
    equal(CONTROL_PATTERN.test(String.fromCodePoint(codePoint)), control, `U+${codePoint}`);
  }
  equal(CONTROL_PATTERN.test("\n"), true);
  equal(CONTROL_EXCEPT_LF_PATTERN.test("\n"), false);
  equal(CONTROL_EXCEPT_LF_PATTERN.test("\r"), true);
});

test("isControlCodePoint 是 CONTROL_PATTERN 加上 U+2028 与 U+2029", () => {
  for (const codePoint of codePoints()) {
    equal(
      isControlCodePoint(codePoint),
      CONTROL_PATTERN.test(String.fromCodePoint(codePoint)) ||
        codePoint === 0x2028 ||
        codePoint === 0x2029,
      `U+${codePoint.toString(16)}`,
    );
  }
});

test("规范记录文本：良构、NFC、除 LF 外没有控制字符；空串与两端空白都可以", () => {
  equal(isCanonicalRecordText(""), true);
  equal(isCanonicalRecordText(" 两端有空白 "), true);
  equal(isCanonicalRecordText("第一行\n第二行"), true);
  equal(isCanonicalRecordText("Café"), true);
  equal(isCanonicalRecordText("Café"), false, "NFD");
  equal(isCanonicalRecordText("一行\r\n"), false, "CR");
  equal(isCanonicalRecordText("制表\t符"), false, "TAB");
  equal(isCanonicalRecordText("下一行\u0085"), false, "U+0085 是 C1");
  equal(isCanonicalRecordText("孤立\ud800代理"), false, "不良构");
});

test("人写的规范文本：非空字符串、两端没有空白、规范记录文本；上限按码点计", () => {
  equal(isCanonicalHumanText(undefined), false);
  equal(isCanonicalHumanText(42), false);
  equal(isCanonicalHumanText(""), false);
  equal(isCanonicalHumanText("文"), true);
  equal(isCanonicalHumanText(" 前导空白"), false);
  equal(isCanonicalHumanText("尾随换行\n"), false);
  equal(isCanonicalHumanText("第一行\n第二行"), true);
  equal(isCanonicalHumanText("Café"), false, "NFD");
  equal(isCanonicalHumanText("回车\r换行"), false, "CR");
  equal(isCanonicalHumanText("中间\u0085的 C1"), false, "U+0085");
  equal(isCanonicalHumanText("孤立\udc00代理"), false, "不良构");

  equal(isCanonicalHumanText("a".repeat(8192), 8192), true);
  equal(isCanonicalHumanText("a".repeat(8193), 8192), false);
  equal(isCanonicalHumanText("a".repeat(8193)), true, "不给上限就不限长度");
  // 增补平面的字符一个码点、两个 UTF-16 码元：码点上限放行，按 `value.length` 计的上限（审阅决定的
  // `reviewText`）会拒绝同一串。
  const emoji = "😀".repeat(8192);
  equal(Array.from(emoji).length, 8192);
  equal(emoji.length, 16384);
  equal(isCanonicalHumanText(emoji, 8192), true);
  equal(isCanonicalHumanText(`${emoji}😀`, 8192), false);
});
