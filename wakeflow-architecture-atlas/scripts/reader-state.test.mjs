import {test} from "node:test";
import {deepEqual, equal} from "node:assert/strict";
import {bookmarkIds, directoryTopics, rankedMatches} from "../src/reader-state.ts";

test("阅读器从专题行读取名称、位置和计数，忽略普通 Markdown 链接", () => {
  const index = [
    "[说明](README.md)",
    "| [01 入口](01-overall/README.md) | 怎样进入 | 3 | 4 |",
    "| [08 合同](./08-test/README.md) | 从何读取 | 2 | 1 |",
  ].join("\n");
  deepEqual(directoryTopics(index), [
    {id: "01-overall/README", number: "01", title: "入口", question: "怎样进入", pages: 3, diagrams: 4},
    {id: "08-test/README", number: "08", title: "合同", question: "从何读取", pages: 2, diagrams: 1},
  ]);
});

test("搜索优先返回画出该边的页面，其次才是台账和历史记录", () => {
  const doc = {group: "01", id: "01-overall/README", title: "入口", searchText: 'a -->|"e-0101-01 调用"| b'};
  const ledger = {group: "根目录", id: "ledger", title: "台账", searchText: "e-0101-01"};
  const old = {...doc, group: "review-history", id: "plans/previous"};
  deepEqual(rankedMatches([old, ledger, doc], "  E-0101-01  "), [doc, ledger, old]);
  deepEqual(rankedMatches([doc,ledger], "OVERALL 调用"), [doc]);
  deepEqual(rankedMatches([doc,ledger], "入口 不存在"), []);
});

test("收藏只保留当前可打开的文档，忽略重复条目和损坏的偏好", () => {
  const known = new Map([["READ", true],["DOC", true]]);
  deepEqual([...bookmarkIds('["DOC","DOC",false,"gone","READ"]', known)], ["DOC","READ"]);
  for (const value of [null, "{}", "broken"]) equal(bookmarkIds(value, known).size, 0);
});
