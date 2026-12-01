/**
 * 级别 0（纯逻辑）：需求正文里两个可引用章节的条目（1.4.8 批 1）。
 *
 * `parseControllerDecisionItems` 读"可由 Controller 直接决定的事项"一节的 `cd-N`：评审决定的
 * `delegatedItems` 只能点名这里有的条目，所以它必须与确认摘要里列出的那一份是同一份解析——按标题别名
 * 认，认不出再按标题派生锚点，只数顶层列表项。`parseAcceptanceCriteria` 与它共用章节查找，行为不变：
 * 只认别名，发布、规划与完成的覆盖都靠它。
 */
import { deepEqual } from "node:assert/strict";
import { test } from "node:test";

import {
  parseAcceptanceCriteria,
  parseControllerDecisionItems,
} from "../../../src/governance/ledger/requirement-acceptance.js";

function requirement(heading: string, body: string): string {
  return [
    "# Requirement",
    "",
    "## Goal",
    "",
    "Ship the smallest change.",
    "",
    "## Acceptance criteria",
    "",
    "- The command prints the version.",
    "- The command exits zero.",
    "",
    `## ${heading}`,
    "",
    body,
    "",
    "## User confirmation",
    "",
    "Confirmed.",
    "",
  ].join("\n");
}

const TWO_ITEMS = [
  "- Which of two equivalent flag names to keep.",
  "  The older one wins when both are in use.",
  "  - a nested note that belongs to the first item",
  "2. Whether a cosmetic warning may stay.",
].join("\n");

test("按每个标题别名找到那一节，只数顶层条目，续行与嵌套子项并入前一条", () => {
  for (const heading of [
    "可由 Controller 直接决定的事项",
    "可由Controller直接决定的事项",
    "Decisions the Controller may take",
    "Controller decisions",
    "  controller   DECISIONS ",
  ]) {
    deepEqual(
      parseControllerDecisionItems(requirement(heading, TWO_ITEMS)),
      [
        {
          itemId: "cd-1",
          text: "Which of two equivalent flag names to keep. The older one wins when both are in use. - a nested note that belongs to the first item",
        },
        { itemId: "cd-2", text: "Whether a cosmetic warning may stay." },
      ],
      heading,
    );
  }
});

test("认不出别名的标题按派生的锚点认：与发布时切章、确认摘要里列 cd-N 是同一条规则", () => {
  deepEqual(
    parseControllerDecisionItems(requirement("Controller-Decisions", TWO_ITEMS)).map(
      (item) => item.itemId,
    ),
    ["cd-1", "cd-2"],
  );
  // 第一节为准（重复的章节在发布时就是阻塞项）。
  const twice = `${requirement("Controller decisions", "- first")}\n## Controller decisions\n\n- second\n- third\n`;
  deepEqual(parseControllerDecisionItems(twice), [{ itemId: "cd-1", text: "first" }]);
});

test("没有这一节、这一节没有写成列表、或标题不在二级：一条都没有", () => {
  deepEqual(parseControllerDecisionItems(requirement("Open questions", TWO_ITEMS)), []);
  deepEqual(
    parseControllerDecisionItems(
      requirement("Controller decisions", "The Controller may pick the flag name."),
    ),
    [],
  );
  deepEqual(
    parseControllerDecisionItems(requirement("Notes", `### Controller decisions\n\n${TWO_ITEMS}`)),
    [],
  );
  // 围栏代码块里的列表不是条目。
  deepEqual(
    parseControllerDecisionItems(
      requirement("Controller decisions", ["```", "- not an item", "```"].join("\n")),
    ),
    [],
  );
});

test("验收标准的解析不因共用章节查找而改变：只认别名，条目与此前相同", () => {
  const text = requirement("Controller decisions", TWO_ITEMS);
  deepEqual(parseAcceptanceCriteria(text), [
    { itemId: "ac-1", text: "The command prints the version." },
    { itemId: "ac-2", text: "The command exits zero." },
  ]);
  deepEqual(
    parseAcceptanceCriteria(text.replace("## Acceptance criteria", "## 验收标准")).map(
      (item) => item.itemId,
    ),
    ["ac-1", "ac-2"],
  );
  // 派生锚点相同、但不是别名的标题：验收标准不认（发布以 acceptance-criteria-empty 拒绝这样的包）。
  deepEqual(
    parseAcceptanceCriteria(text.replace("## Acceptance criteria", "## Acceptance-Criteria")),
    [],
  );
  deepEqual(parseAcceptanceCriteria("# Requirement\n\n## Goal\n\nNothing else.\n"), []);
});
