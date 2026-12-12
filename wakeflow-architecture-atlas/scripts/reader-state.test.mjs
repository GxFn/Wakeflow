import {test} from "node:test";
import {deepEqual, equal} from "node:assert/strict";
import {bookmarkIds, directoryTopics, rankedMatches, guideSteps, containsEdge, readingFrame, readingCases, caseAnchor} from "../src/reader-state.ts";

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

test("入门路线保留目录给出的顺序，跨专题入口与普通索引分开", () => {
  const index = [
    "## 第一次读 Wakeflow",
    "| [起点](00-start.md) | 如何开始 |",
    "| [接力](10-business/README.md) | 谁执行 |",
    "## 查证",
    "| [证据](other.md) | 在哪里 |",
  ].join("\n");
  deepEqual(guideSteps(index).map(row => row.id), ["00-start", "10-business/README"]);
  deepEqual(guideSteps(""), []);
});

test("时序图、状态图的证据能直达源页，优先于索引与表格", () => {
  for (const text of ["A->>B: E-TEST-01 导入", "A --> B: E-TEST-01 提交"]) {
    const source = {id:"example", group:"10", title:"业务", searchText:text.toLowerCase()};
    const index = {...source, id:"ledger", searchText:"| `e-test-01` |"};
    equal(containsEdge(text,"e-test-01"),true);
    equal(containsEdge(index.searchText,"E-TEST-01"),false);
    deepEqual(rankedMatches([index,source],"E-TEST-01"),[source,index]);
  }
});

test("阅读画布随长图向下展开，窄屏保留字号下限", () => {
  const frame = readingFrame(800,1200,905);
  equal(frame.height >= 1200*frame.scale + 32, true);
  equal(frame.compact, false);
  equal(readingFrame(900,600,360).scale,.82);
  equal(readingFrame(900,600,360).compact,true);
  equal(readingFrame(1100,300,850).compact,true);
  equal(readingFrame(340,600,360).compact,false);
});

test("情境定位保留所在问题，搜索结论不会命中无关链接或普通表格", () => {
  const table = [
    "| 对照情境 | 已知事实 | 可以确定什么 | 继续查证 |",
    "| --- | --- | --- | --- |",
    "| 只有返回 | 发出了 | 尚待确认 | [依据](unrelated.md) |",
    "| 已核对 | 匹配 | `accepted` | [记录](evidence.md) |",
  ].join("\n");
  const body = ["## 1　收到了吗",table, "## 换了会话",table].join("\n\n");
  const cases = readingCases("example",body);
  equal(cases.length,4);
  equal(cases[0].context,"收到了吗");
  equal(rankedMatches(cases,"unrelated").length,0);
  deepEqual(rankedMatches(cases,"换了会话 ACCEPTED").map(row => row.anchor), [caseAnchor(2,"已核对")]);
  deepEqual(readingCases("other",table.replace("对照情境","来源")),[]);
  deepEqual(readingCases("other","```text\n"+table+"\n```"),[]);
});
