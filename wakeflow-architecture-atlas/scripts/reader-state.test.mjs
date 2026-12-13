import {test} from "node:test";
import {readContracts, filterTools, contractNames, flowBase, flowEntries, flowIndex, readFlow, readRoutes, traceState, paneIndex, schemaGroups, toolPanes} from "../src/guide-data.ts";
import {deepEqual, equal} from "node:assert/strict";
import {bookmarkIds, directoryTopics, rankedMatches, guideSteps, containsEdge, readingFrame, readingCases, caseAnchor, readRelations} from "../src/reader-state.ts";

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
  deepEqual(cases[0].links,[{label:"依据",href:"unrelated.md"}]);
  equal(cases[0].topicKey,"example/1");
  equal(cases[2].topicKey,"example/2");
  equal(cases[1].conclusion,"`accepted`");
  equal(rankedMatches(cases,"unrelated").length,0);
  deepEqual(rankedMatches(cases,"换了会话 ACCEPTED").map(row => row.anchor), [caseAnchor(2,"已核对")]);
  deepEqual(readingCases("other",table.replace("对照情境","来源")),[]);
  deepEqual(readingCases("other","```text\n"+table+"\n```"),[]);
});

test("同页不同图重复使用节点编号，情境仍读到自己那一对节点和断言", () => {
  const diagram = (type,source,id,test) => [
    "```mermaid",type,"```","",
    "| 节点 | 文件与符号 | 图中含义 | 输入、输出与效果 |",
    "| --- | --- | --- | --- |",
    "| A | `src/start.ts#read` | " + source + " | 读取 |",
    "| B | `src/sink.ts#write` | 记录 | 写入 |","",
    "| 编号 | 起点 → 终点 | 关系 | 代码依据 | 测试与断言 |",
    "| --- | --- | --- | --- | --- |",
    "| `" + id + "` | A → B | 提交 | 核对 | " + test + " |",
  ].join("\n");
  const index = readRelations([
    diagram("sequenceDiagram","控制窗口","E-AAA-01","间接覆盖：经入口"),
    diagram("flowchart TB","解析结果","E-BBB-01","`tests/test.ts#read`"),
    diagram("flowchart TB","外部输入","E-CCC-01","未覆盖：人工确认"),
  ].join("\n\n"));
  deepEqual([...index.values()].map(r => [r.sequence,r.from.name,r.coverage]), [
    [true,"控制窗口","间接覆盖"],[false,"解析结果","直接锚点"],[false,"外部输入","未覆盖"],
  ]);
  equal(index.get("E-BBB-01").to.ref,"src/sink.ts#write");
});

test("情境保留两个不同的佐证入口，原图路径不混入搜索正文", () => {
  const [item] = readingCases("topic",[
    "## 在哪一步",
    "| 对照情境 | 已知事实 | 可以确定什么 | 继续查证 |",
    "| --- | --- | --- | --- |",
    "| 情况甲 | 完成 | **待审** | [第一步](one.md#E-A-01) · [第二步](two.md#E-B-02) |",
    "| 情况乙 | 成立 | 已完成 | [全文](read.md) |",
  ].join("\n"));
  deepEqual(item.links.map(link => link.href),["one.md#E-A-01","two.md#E-B-02"]);
  equal(item.searchText.includes("two.md"),false);
});

const contractFixture = [
  "| 目录角色 | 可见工具 |",
  "| --- | --- |",
  "| 控制 | 全部 |",
  "| 产品 | `wakeflow_one` |",
  "",
  "| 工具与下钻 | 声明形状 | 登记合同 | Schema 词干 |",
  "| --- | --- | --- | --- |",
  "| [`wakeflow_one`](one.md) | `append` | `a.ts#ONE` | `project-one` |",
  "| [`wakeflow_two`](two.md) | `read` | `b.ts#TWO` | `project-two` |",
  "",
  "| 工具名 | 用途 | 操作或视角 | 核对输入 | 读取结果 | 相关依据 |",
  "| --- | --- | --- | --- | --- | --- |",
  "| `wakeflow_one` | 绑定 | inspect | 读窗口 | 读出绑定 | [查看](one.md#E-X-01) |",
  "| `wakeflow_one` | 绑定 | replace | 摘要 | 已更换 | [替换](one.md#E-X-02) |",
  "| `wakeflow_two` | 查看 | test | 条件 | 结果 | [测试](two.md#test) |",
].join("\n");

test("角色目录与搜索取交集，同一工具的不同操作保留各自的依据", () => {
  const {roles,entries} = readContracts(contractFixture);
  deepEqual(contractNames(contractFixture),["wakeflow_one","wakeflow_two"]);
  deepEqual(entries.map(item=>item.branches.length),[2,1]);
  equal(entries[0].branches[1].reference,"one.md#E-X-02");
  equal(filterTools(entries,roles[0].tools,"").length,2);
  equal(filterTools(entries,roles[1].tools,"查看").length,0);
  equal(filterTools(entries,roles[1].tools,"绑定 replace")[0].contract,"a.ts#ONE");
  equal(filterTools(entries,null,"lease",new Map([["wakeflow_two","LeaseKey"]]))[0].id,"wakeflow_two");
});

test("仅从合同表识别工具，忽略示例及未知视图", () => {
  deepEqual(contractNames("```md\n"+contractFixture+"\n```"),[]);
  equal(paneIndex(toolPanes,"tests"),4);
  equal(paneIndex(toolPanes,"unknown"),0);
});

const routesFixture = [
  "| 路线 | 投递情境 | 这次读到什么 | 依次判定 | 投递结局 | 依据种类 | 目标阶段 | 声明处置 | 可以确认的最后一步 |",
  "| --- | --- | --- | --- | --- | --- | --- | --- | --- |",
  "| a | 甲 | 第一项 | E-X-01 E-X-02 | 有结果 | 回执 | 已报告 | 保留 | 已有报告 |",
  "| b | 乙 | 第二项 | E-X-03 | 无结果 | 无 | 未报告 | 不变 | 等待 |",
  "| c | 丙 | 第三项 | E-X-01 E-X-04 | 无结果 | 无 | 未报告 | 保留 | 读取失败 |",
].join("\n");

test("投递入口只取当前条件的有序步骤，链接恢复选中步骤、另一列与断言视图", () => {
  const scenes = readRoutes(routesFixture);
  const route = traceState(scenes,"#/delivery/c/E-X-04?against=b&proof=test");
  deepEqual(route.active.steps,["E-X-01","E-X-04"]);
  equal(route.step,"E-X-04");
  equal(route.comparison.id,"b");
  equal(route.pane,1);
  deepEqual(route.active.fields,["无结果","无","未报告","保留"]);
});

test("未知路线和重复比较对象回到合法选项", () => {
  const scenes=readRoutes(routesFixture);
  const selection=traceState(scenes,"#/delivery/missing?against=a&proof=invalid");
  equal(selection.active.id,"a");
  equal(selection.comparison.id,"b");
  equal(selection.pane,0);
});

test("流程索引按正文顺序关联原文与工具，保留投递旧链接", () => {
  const index=[
    "| 推演键 | 流程与原文 | 关联工具 | 操作或视角 | 条件选段 | 结果选段 |",
    "| --- | --- | --- | --- | --- | --- |",
    "| demo | [对照](01-start/first.md) | `wakeflow_one` | `apply`、`retry` | 查重 | 回执 |",
    "| delivery | [投递](02-send/second.md) | `wakeflow_two` | 首次 | 声明 | 结果 |",
  ].join("\n");
  const flows=flowIndex(index);
  deepEqual(flows[0],{key:"demo",label:"对照",pageId:"01-start/first",tool:"wakeflow_one",operations:["apply","retry"],condition:"查重",result:"回执"});
  deepEqual(flows.map(x=>flowBase(x.key)),["#/flows/demo","#/delivery"]);
  deepEqual(flowIndex("```md\n"+index+"\n```"),[]);
});

test("同一关系可随情境有不同说明，切换情境不会借用其他路线的步骤", () => {
  const body=[
    "## 推演 · 如何对照？","","固定 `a`。","",
    "| 路线 | 推演情境 | 已知条件 | 依次判定 | 结果 | 次数 | 修订 | 范围 | 最后确认 |",
    "| --- | --- | --- | --- | --- | --- | --- | --- | --- |",
    "| first | 首次 | 首次提交 | E-X-01·没有记录 E-X-02·保存 | 成功 | 1 | 1 | 单仓 | 写入 |",
    "| again | 重放 | 同键提交 | E-X-01·找到记录 | 重放 | 0 | 1 | 单仓 | 沿用 |",
  ].join("\n");
  const {title,introduction,fields,items}=readFlow(body);
  equal(title,"如何对照？");
  equal(introduction,"固定 a。");
  deepEqual(fields,["结果","次数","修订","范围"]);
  const route=traceState(items,"#/flows/demo/again/E-X-02?against=first&proof=result");
  equal(route.step,"E-X-01");
  equal(route.active.labels[route.step],"找到记录");
  equal(route.comparison.labels[route.step],"没有记录");
  equal(route.pane,3);
  equal(traceState(items,"#/flows/demo/first/E-X-01?against=again&proof=claim").step,"E-X-01");
  const entries=flowEntries({key:"demo",label:"查重",tool:"wakeflow_one",pageId:"demo",operations:["apply"],condition:"检查",result:"结果"},body);
  equal(rankedMatches(entries,"查重 找到记录")[0].flowUrl,"#/flows/demo/again");
  deepEqual(rankedMatches(entries,"E-X-02").map(s=>s.title),["查重 · 首次"]);
});

test("按明确的操作值选择合同分支，不凭名称相似或读者标签猜测", () => {
  const variants=[
    {name:"inspectRequest",match:["inspect"]},
    {name:"replaceRequest",match:["replace"]},
    {name:"registerRequest",match:["register","replace"]},
    {name:"inspectResult"},
  ];
  const {selected,others}=schemaGroups(variants,"replace");
  deepEqual(selected,variants.slice(1,3));
  deepEqual(others,[variants[0],variants[3]]);
  deepEqual(schemaGroups(variants,"查看").others,variants);
  equal(schemaGroups(variants,"inspect").selected.length,1);
});
