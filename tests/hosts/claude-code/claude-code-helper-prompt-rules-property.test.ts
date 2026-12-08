import { deepEqual, equal, ok } from "node:assert/strict";
import { test } from "node:test";
import fc from "fast-check";

import { Utf8Error } from "../../../src/foundation/text/utf8.js";
import {
  promptDigestOf,
  promptPermitIdsOf,
} from "../../../src/hosts/claude-code/assets/shared/prompt-rules.mjs";
import {
  computePromptDigest,
  DELIVERY_PROMPT_MAXIMUM_CHARACTERS,
  extractPromptPermitIds,
} from "../../../src/kernel/prompt-digest.js";
import { assertProperty } from "../../support/property.js";

/**
 * 级别 0（纯逻辑；`tests/hosts` 的缺省是 2 级）：助手片段的 prompt 规则对拍内核（1.4.12 T0a，调研 s8 #2）。生成的
 * prompt 含任意字素、全角 ＠ 与各种空白、孤立的代理项和真假许可身份行（合格的标识五个，多于两边的上限 4）。许可标识
 * 两边处处相同；摘要在定义域里相同：去首尾空白、折回 ＠ 之后非空、不超过 65,536 个字符、结构完整。定义域之外各有一条
 * 认可的差别，每个 prompt 恰好落在一条里，每条至少命中一次：
 *
 * - 空或超过上限：内核给 null（它写明的定义域，`src/kernel/prompt-digest.ts:6-11`，§13.97 D3），助手照算；
 * - 结构不完整（孤立的代理项）：内核拒绝编码，助手把每个孤立的代理项按 U+FFFD 算。这一条只靠助手的严格解码成立
 *   （两个助手的 `readPermitPrompt` 与 `stdin.mjs` 的 `readStdinText` 按严格 UTF-8 读，读出的文本结构总是完整），
 *   内核与登记簿都没有写它，维护者随 #3 的缺陷一并登记。
 */

const VALID_IDS = [
  "target-delivery_11111111-1111-4111-8111-111111111111",
  "target-delivery_22222222-2222-4222-9222-222222222222",
  "target-delivery_55555555-5555-4555-8555-555555555555",
  "target-delivery_66666666-6666-4666-a666-666666666666",
  "target-delivery_77777777-7777-4777-b777-777777777777",
] as const;
const IDS = [
  ...VALID_IDS,
  // 版本位不是 4、大写：两条都不是许可标识。
  "target-delivery_33333333-3333-1333-a333-333333333333",
  "target-delivery_44444444-4444-4444-B444-444444444444",
] as const;
const unit = fc.oneof(
  { arbitrary: fc.string({ unit: "grapheme", minLength: 1, maxLength: 1 }), weight: 7 },
  { arbitrary: fc.constantFrom("＠", "@", " ", "\t", "\n", "\r\n", "　", "﻿"), weight: 3 },
);
const text = fc.string({ unit, maxLength: 80 });
const surrogate = fc.integer({ min: 0xd800, max: 0xdfff }).map((c) => String.fromCharCode(c));
const permitLine = fc
  .record({ id: fc.constantFrom(...IDS), pad: fc.constantFrom("", " ", "\t", "　") })
  .map(({ id, pad }) => `${pad}- permitId: ${id}${pad}`);
const line = fc.oneof(
  { arbitrary: text, weight: 6 },
  { arbitrary: permitLine, weight: 3 },
  { arbitrary: fc.tuple(text, surrogate, text).map((parts) => parts.join("")), weight: 1 },
);
const prompt = fc.array(line, { maxLength: 8 }).map((lines) => lines.join("\n"));

type Kernel = { readonly value: string | null } | { readonly threw: unknown };

function kernelDigest(text: string): Kernel {
  try {
    return { value: computePromptDigest(text) };
  } catch (error: unknown) {
    return { threw: error };
  }
}

const APPROVED = [
  {
    id: "empty-or-over-limit",
    matches: (digested: string, kernel: Kernel) =>
      (digested.length === 0 || digested.length > DELIVERY_PROMPT_MAXIMUM_CHARACTERS) &&
      "value" in kernel &&
      kernel.value === null,
  },
  {
    id: "ill-formed",
    matches: (digested: string, kernel: Kernel, helper: string, original: string) =>
      !digested.isWellFormed() &&
      "threw" in kernel &&
      kernel.threw instanceof Utf8Error &&
      kernel.threw.reason === "ill-formed-text" &&
      helper === computePromptDigest(original.toWellFormed()),
  },
] as const;

test("prompt 规则：许可标识两边处处相同，摘要在许可的定义域里相同，定义域之外只有认可的两条差别且每条都命中", async (t) => {
  const hits = new Map<string, number>(APPROVED.map((approval) => [approval.id, 0]));
  await assertProperty(
    t,
    "helper-prompt-rules",
    fc.property(prompt, (value) => {
      deepEqual(promptPermitIdsOf(value), [...extractPromptPermitIds(value)]);
      const helper = promptDigestOf(value);
      const kernel = kernelDigest(value);
      const digested = value.trim().replace(/＠/gu, "@");
      const inDomain =
        digested.length > 0 &&
        digested.length <= DELIVERY_PROMPT_MAXIMUM_CHARACTERS &&
        digested.isWellFormed();
      if (inDomain) return deepEqual(kernel, { value: helper });
      const matched = APPROVED.filter((approval) =>
        approval.matches(digested, kernel, helper, value),
      );
      equal(matched.length, 1, `unapproved difference: ${JSON.stringify(kernel)}`);
      const id = (matched[0] as (typeof APPROVED)[number]).id;
      hits.set(id, (hits.get(id) ?? 0) + 1);
    }),
    500,
    [
      [""],
      ["  \n"],
      ["a".repeat(DELIVERY_PROMPT_MAXIMUM_CHARACTERS)],
      [` ${"a".repeat(DELIVERY_PROMPT_MAXIMUM_CHARACTERS + 1)}`],
      ["Read ＠docs/plan.md then continue"],
      [`x\ud800\n- permitId: ${IDS[0]}`],
      // 五个不同的合格标识：两边都只取前四个。
      [VALID_IDS.map((id) => `- permitId: ${id}`).join("\n")],
    ],
  );
  t.diagnostic(JSON.stringify(Object.fromEntries(hits)));
  for (const [id, count] of hits) ok(count > 0, `approval ${id} was never hit`);
});
