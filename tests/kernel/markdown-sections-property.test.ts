import { deepEqual } from "node:assert/strict";
import { test } from "node:test";
import fc from "fast-check";

import {
  parseMarkdownListItems,
  parseMarkdownSections,
} from "../../src/kernel/markdown-sections.js";
import { assertProperty } from "../support/property.js";

/**
 * 级别 0（纯逻辑）：需求包章节与列表项的往返（1.4.12 T0a，调研 s8 #9）。从一个文档模型渲染出 Markdown，再解析，
 * 得到的就是模型里的标题、行号与正文（锚点另钉几个字面值，不拿被测的函数算期望）。章节之间可有 H1：它结束前一章，
 * 它与下一个 H2 之间的行不属于任何一章。列表项：顶层条目的序号、行号与并入续行和子项之后的文字。生成的文本只取
 * 规则写明的那一面：标题不以 `#` 结尾、续行与子项的文字以字母开头（不会被读成另一个标记或围栏）。
 */

const LETTERS = [..."abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ需求验收标准章节"];
const INNER = [...LETTERS, ..."0123456789·()/:.,!?'-#*_ "];
const word = fc
  .tuple(fc.constantFrom(...LETTERS), fc.string({ unit: fc.constantFrom(...INNER), maxLength: 7 }))
  .map(([first, rest]) => `${first}${rest}`.trimEnd());
const phrase = fc.array(word, { minLength: 1, maxLength: 4 }).map((words) => words.join(" "));
const heading = phrase.filter((text) => !text.endsWith("#"));

const fenceBlock = fc
  .record({
    char: fc.constantFrom("`", "~"),
    length: fc.integer({ min: 3, max: 5 }),
    info: fc.constantFrom("", "md", " text"),
    indent: fc.constantFrom("", "  "),
    inner: fc.array(
      fc.constantFrom("phrase", "## 假标题", "# fake", "- 假条目", "other", "shorter"),
      {
        maxLength: 3,
      },
    ),
    longer: fc.nat({ max: 2 }),
  })
  .map(({ char, length, info, indent, inner, longer }) => [
    `${indent}${char.repeat(length)}${info}`,
    ...inner.map((kind) =>
      kind === "other"
        ? (char === "`" ? "~" : "`").repeat(3)
        : kind === "shorter"
          ? char.repeat(length - 1)
          : kind === "phrase"
            ? "plain text"
            : kind,
    ),
    `${indent}${char.repeat(length + longer)}`,
  ]);

const bodyChunk = fc.oneof(
  phrase.map((text) => [text]),
  fc.constantFrom([""], ["   "]),
  fc
    .tuple(fc.integer({ min: 3, max: 6 }), phrase)
    .map(([depth, text]) => [`${"#".repeat(depth)} ${text}`]),
  fc
    .tuple(fc.constantFrom("#", "##"), word)
    .map(([hashes, text]) => [`${hashes}${text.replace(/ /gu, "")}`]),
  fenceBlock,
);
const section = fc.record({
  before: fc.constantFrom([], ["# 第二部分"], ["# 第二部分", "不属于任何一章"]),
  heading,
  decoration: fc.constantFrom("", " ##", "  ", " #  "),
  body: fc.array(bodyChunk, { maxLength: 5 }).map((chunks) => chunks.flat()),
});
const documentModel = fc.record({
  preamble: fc.constantFrom([], ["# 需求"], ["intro", "### early"], ["# 需求", ""]),
  sections: fc.array(section, { maxLength: 4 }),
  newline: fc.constantFrom("\n", "\r\n"),
  trailing: fc.boolean(),
});

function trimBlankLines(lines: readonly string[]): string {
  const blank = (line: string | undefined) => line !== undefined && line.trim() === "";
  const kept = [...lines];
  while (blank(kept[0])) kept.shift();
  while (blank(kept.at(-1))) kept.pop();
  return kept.join("\n");
}

test("章节往返：渲染出的文档解析回模型里的标题、行号与正文", async (t) => {
  const property = fc.property(documentModel, ({ preamble, sections, newline, trailing }) => {
    const lines: string[] = [...preamble];
    const expected = sections.map((model) => {
      lines.push(...model.before, `## ${model.heading}${model.decoration}`, ...model.body);
      return {
        heading: model.heading,
        line: lines.length - model.body.length,
        body: trimBlankLines(model.body),
      };
    });
    const text = lines.join(newline) + (trailing ? newline : "");
    const parsed = parseMarkdownSections(text).map(({ heading, line, body }) => ({
      heading,
      line,
      body,
    }));
    deepEqual(parsed, expected);
  });
  await assertProperty(t, "markdown-sections-round-trip", property, 300, [
    [
      {
        preamble: [],
        sections: [{ before: [], heading: "C# basics", decoration: "", body: [] }],
        newline: "\n",
        trailing: false,
      },
    ],
  ]);
});

test("锚点：几个写成字面值的标题", () => {
  const text = [
    "# 需求",
    "## C# basics",
    "## 验收标准（V2）",
    "## Ａｃｃｅｐｔａｎｃｅ_Criteria -- 1 ##",
    "## !!!",
  ].join("\n");
  deepEqual(
    parseMarkdownSections(text).map((section) => section.anchor),
    ["c-basics", "验收标准v2", "acceptance-criteria-1", null],
  );
});

const extra = fc.record({
  child: fc.boolean(),
  marker: fc.constantFrom("-", "*", "1."),
  pad: fc.nat({ max: 4 }),
  whitespace: fc.constantFrom(" ", "\t"),
  text: phrase,
});
const listItem = fc.record({
  indent: fc.nat({ max: 3 }),
  marker: fc.constantFrom("-", "*", "+", "1.", "2)", "10.", "999)"),
  gap: fc.constantFrom(" ", "  ", "\t"),
  text: phrase,
  trailing: fc.constantFrom("", "  "),
  extras: fc.array(extra, { maxLength: 3 }),
  noise: fc.array(fc.oneof(fc.constantFrom([""], ["   "], ["paragraph"]), fenceBlock), {
    maxLength: 2,
  }),
});

test("列表项往返：顶层条目的序号、行号与并入续行和子项之后的文字", async (t) => {
  const property = fc.property(
    fc.array(listItem, { maxLength: 5 }),
    fc.constantFrom("item", "ac"),
    fc.constantFrom([], ["intro"], ["", "  indented before any item"]),
    (items, prefix, before) => {
      const lines: string[] = [...before];
      let contentColumn = 4;
      const expected = items.map((item, index) => {
        const indent = Math.min(item.indent, contentColumn - 1);
        lines.push(`${" ".repeat(indent)}${item.marker}${item.gap}${item.text}${item.trailing}`);
        const line = lines.length;
        contentColumn = indent + item.marker.length + item.gap.length;
        const parts = [item.text];
        for (const { child, marker, pad, whitespace, text } of item.extras) {
          const content = child ? `${marker} ${text}` : text;
          lines.push(
            child
              ? `${" ".repeat(contentColumn + pad)}${content}`
              : `${whitespace}${" ".repeat(pad)}${content}`,
          );
          parts.push(content);
        }
        lines.push(...item.noise.flat());
        return {
          itemId: `${prefix}-${index + 1}`,
          ordinal: index + 1,
          line,
          text: parts.join(" "),
        };
      });
      deepEqual(parseMarkdownListItems(lines.join("\n"), prefix), expected);
    },
  );
  await assertProperty(t, "markdown-list-items-round-trip", property, 300);
});
