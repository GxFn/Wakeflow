# B4 设计说明：写错的测试步骤的出路，与摘要上限

- 状态：草稿，待挑错。依据：[1.4.11 计划](docs/reviews/2026-12-02-1.4.11-plan.md) 第 4 节 B4 与第 7–9 节；[Design/Test 设计](docs/reviews/2026-12-02-design-test-roles-design.md)
  3.5 与第 5 节；计划挑错 S8、S12、M2；门日志 §13.338。代码读自 `dev/1.4.11` 的 `a3f73faa`；`路径:行` 是读到的，"（推）"是推断；第二阶段不设计。

## 0. 结论

1. **出路用"第二种待复测"。** Controller 记 `escalate{classification: "harness-defect", stepIds}`（分类词沿用 Test 已有的
   "步骤本身错了"），服务给定两个选项 `replace-test-contract` / `keep-test-contract`；使用者答复记下 `replace-test-contract` 时，
   决定记录事件的归约把旧测试目标收成一代历史，并写下一份 `kind: "test-contract-replacement"` 的待复测；之后的测试规划照今天
   的复测走。不加事件种类、不升事件版本、续行请求与规划请求不变。
2. **动到 4 个封闭面**（公开请求 1 个，持久化 3 个）加 4 个结果 Schema；目录多 114 B（余量 904 → 790）。
3. **摘要：每节 8,000 码点，总量 12,000 码点**（各节正文加测试决策摘要）。超了照旧截断并带"…"，同时给阻塞项，预览拿不到
   `planDigest`，确认不了。实测一份 20 条的需求包：最大一节 3,853，总量 6,263。
4. 大小（推）：约 1,500 至 1,900 行（运行时 700–900，其中 Schema 约 180；测试 700–900；摘要上限约 150），比计划的 700–1,100 大。

## 1. 今天：写错的步骤为什么只能取消

- Test 把"步骤本身错了（测错了东西、基线过时、准备不全）"归为 `harness-defect`（`assets/agent-text/skills/wakeflow-test/references/test-execution.md:66-69`），
  它可以再跑（`src/contracts/vocabulary/test-step-vocabulary.ts:40-41`），但再跑用的是同一份冻结合同（`src/governance/testing/test-execution-attempt.ts:54-70`），
  写错的步骤每次照样失败，直到 `attempt-capacity`（`src/capabilities/result-review/decide.ts:571`）。
- 升级只有 `product-defect` / `needs-decision`（`src/contracts/schemas/entrypoints/wakeflow-test-review-decision-request.schema.json:422`）；
  `needs-decision` 答复之后只能再决定 accept / 再跑 / blocked / escalate（`src/capabilities/result-review/service.ts:1082-1087,1292-1307`）。
- 新合同只在待复测存在时放行（`src/capabilities/tasking/decide.ts:362-384`，没有时 `test-retest-not-authorized` 在 `:378-379`），
  而待复测只由产品缺陷授权写下（`src/governance/demand/model/demand-aggregate-state-review.ts:248-265`，形状 `demand-aggregate-state-model.ts:451-466`）。
- 状态里没有升级分类，分类靠阶段区分（`demand-aggregate-state-wire.ts:268-289`），仓库审计对照事件（`demand-event-sourcing-repository.ts:731-734`）；
  `chosenOption` 是自由文本，没人核对它是不是选项之一（`src/capabilities/demand/lifecycle.ts:1850-1890`，`demand/decide.ts:373-381`）。

## 2. 三种机制

| | (a) 第二种待复测（推荐） | (b) 取代测试目标 | (c) 新的授权事件 |
| --- | --- | --- | --- |
| 做法 | 答复"换"时归约写 `pendingTestRetest{kind: test-contract-replacement}`，旧目标进收尾阶段；规划照复测 | 新包带 `lineage{kind: replacement}`，旧测试目标标 `superseded` | 记答复的同一提交追加 `review.test-contract-replacement-authorized` |
| "使用者选了换"记在哪 | 待复测（状态） | 仍要一个阶段或记录记住，归约才能核对 | 新事件 |
| 动的封闭面 | 请求、决定记录、状态、任务包谱系 | 同 (a)，另加测试的 `superseded` 变体、`supersededByTargetTaskId`、规划请求的谱系分支（目录字节） | 同 (a)，另加一个事件家族：兼容摘要变，全部旧快照回落到完整重放（`demand-event-sourcing-version-compatibility.ts:19-31`） |
| 借到的现成路 | 路由的 `closedTestStage` 已经把待复测交给测试规划（`demand-post-acceptance-route.ts:387-399`）；规划服务按待复测填谱系（`tasking/service.ts:372-381`）；基线按条目沿用上一代（`demand-test-step-views.ts:72-80`，`test-step-view.ts:102-109`）；判断不计被复测的那一代（`demand-judgment-records.ts:373-389`） | `superseded` 只属于实现目标（`model.ts:205-209`，`lifecycle.ts:175` 对测试直接失败）；测试的"历史一代"是另一套（`test-product-defect` 与续接历史） | 与 (a) 同，多一个事件 |
| 结论 | 动得最少，每处都有先例 | 多一套"关掉的测试目标"含义，反而散 | 多一个家族换不来任何 (a) 做不到的事 |

(a) 里"选了哪个"不用新成员：选项的 `option` 是固定记号，归约直接比对 `chosenOption`，决定记录事件的 Schema 不动；
`impact` 由服务按工作区语言写，带上点名的步骤。

## 3. 推荐的机制

### 3.1 每一步：记录、状态、`next`、归谁

| 步 | 调用 | 记录 | 旧目标 T1 | `next`（不加新前沿） |
| --- | --- | --- | --- | --- |
| 1 | `record_test_review_decision` `escalate{harness-defect, stepIds, userDecision 不带 options}` | 决定事件 + 升级事件（选项由服务填，`decider.ts:784-827` 把 harness-defect 也走 `userDecision`） | `test-harness-defect`（新，开着） | `decision-required`，使用者，`wakeflow_continue_demand`（`demand-controller-route.ts:517-537`，`next-projection.ts:136`） |
| 2a | `continue_demand` record-decision，`chosenOption: "replace-test-contract"` | 决定记录事件（Schema 不变） | → `test-contract-replaced`（新，收尾）；写待复测 | `test-task-planning`，Controller，`wakeflow_plan_target_task` |
| 2b | 同上，`"keep-test-contract"` | 同上 | 仍 `test-harness-defect`，可续评 | `test-result-review`，Controller，带 `decision-recorded` 续接 |
| 3 | `plan_target_task`，`lineage{kind: "retest", retestsTargetTaskId: T1}`（请求不变） | 规划事件，包的谱系由服务按待复测写成 `contract-replacement` | 不变；待复测清除 | 与今天的首轮测试投递相同 |

### 3.2 确切形状

- 公开请求 `testEscalation`：`classification` 加 `"harness-defect"`；加可选 `stepIds`（同顶层 `stepId` 定义，1–20 个、不重复）；
  `userDecision.options` 改为可选（`:237` 的 required 去掉它），规则放切片：needs-decision 必带，harness-defect 不许带（1.4.8 让请求保持平、
  由记录把关的先例，`tests/entrypoints/wakeflow-public-mcp-catalog.test.ts:179-184`）。
- 决定记录（`controller-test-review-decision.schema.json:586-631`）：分类加 `harness-defect`；`stepIds` 只与它同在且必有；`userDecision.options`
  是服务的两项 `[{option:"replace-test-contract", impact}, {option:"keep-test-contract", impact}]`，进决定摘要。关系规则：harness-defect 的结论
  不能是 satisfied（同 needs-decision，`controller-test-review-decision.ts:260-262`）。
- 状态：两个阶段，形状同 `test-escalated`；`pendingTestRetest` 成两支：
  `{kind:"test-contract-replacement", previousTestTarget{targetTaskId, taskPackageId, taskPackageDigest}, testReviewDecision{targetReviewDecisionId, decisionDigest}, userDecision{escalationEventId, decisionEventId}}`。
- 任务包 `testLineage`（`task-package.schema.json:549-578`）加一支 `{kind:"contract-replacement", retestsTargetTaskId, escalationEventId, decisionEventId}`；
  成员名沿用 `retestsTargetTaskId`，步骤视图与判断两处读者不用改（推：TypeScript 在两支上都认得这个成员）。
- 归约 `recordDecisionInDemandAggregateState(current, decision, eventId)`（今天只收升级事件标识，`lifecycle.ts:55-69`，`decider.ts:912-917`）：
  升级来源是 `test-harness-defect` 且当前决定就是来源决定时，`chosenOption` 必须是两个记号之一，否则 `transition` 失败；换 → 收尾加待复测；
  照旧 → 只清等待。其余升级照旧。`planTestTargetTask` 的 `lineageCloses`（`lifecycle.ts:258-266`）按两种 kind 各对一支。
- "收尾的一代"（`test-product-defect`、`test-contract-replaced`）在阶段词表里写一次（`wakeflow-target-phases.ts:30-42,202`），替换 5 处
  `phase !== "test-product-defect"` 过滤（`tasking/decide.ts:369`、`lifecycle.ts:269,387`、`wire.ts:991`、`demand-post-acceptance-route.ts:341`）；
  另 5 处阶段清单加新阶段（`wire.ts:961` 按 kind、`:1114` 续接历史、`demand-result-review-snapshot.ts:51,65,311`、仓库审计 `:668-680,890`）。

### 3.3 不让出路躲开真的产品缺陷

1. **使用者的选择是唯一的钥匙**：待复测只由带 `replace-test-contract` 的决定记录写下，归约核对（记答复的仍是 Controller，与今天每次升级一样）。
2. **点名的步骤要是 Test 自己判的 `harness-defect`**：本次结果里未通过且分类是 harness-defect，否则 `harness-step:<stepId>`（照 `remediation-step` 的
   写法，`result-review/decide.ts:607-633`）。Controller 点不了通过的步骤，也点不了产品缺陷的步骤。
3. **同一结果里有产品缺陷就先走产品缺陷**：`harness-product-defect:<stepId>`。那条路的复测本来就是一份新合同，写错的步骤可以在那里一起改。
4. **替换合同只能改点名的步骤**：按条目对照旧包（一条标准恰好一步，`task-package.ts:374-384` 加覆盖规则）：点名的那几步 given/when/then 必须变
   （`contract-step-unchanged:<旧 stepId>`），没点名的必须逐字相同（`contract-step-changed:<旧 stepId>`）。这也是沿用旧一代通过记录当基线的前提：
   基线按条目取（`test-step-view.ts:102-109`），步骤变了就不该沿用；点名的步骤在本代没有通过记录（再跑只覆盖未决步骤，`decide.ts:592-605`）。
5. 留下的口子（推）：Test 把真缺陷误判成 harness-defect、Controller 与使用者都同意。新步骤与 Design 测试决策的出入由 Test 在风险栏列出（设计 4.2），
   这是唯一的复核；不再加审批。

### 3.4 旧服务、重放、幂等

- 1.4.10 读到用过出路的流：决定记录 Schema 拒绝 `harness-defect`，那条 Demand 读不出；快照里有新阶段时状态 Schema 拒绝、回落重放、同样失败（推）。
  按 Demand 一个根，别的 Demand 不受影响；重启到 1.4.11 消失；把 `main` 退回 1.4.10 时那条 Demand 读不出，直到再升级。照 1.4.8、Q7 在 v1 内追加的先例
  不升版本，所以兼容摘要不变、旧快照不失效。
- 重放：归约只看状态与事件里的记号，次次相同。决定按幂等键重放取已记的那份（选项文字不随语言配置变）；记录答复的计划带 `chosenOption`，
  按流修订派生标识（`demand/lifecycle.ts:1870-1874`）；规划按幂等键重放。
- 仓库审计（`repository.ts:874-925` 今天假定谱系都是缺陷修复，遇到新谱系会判流损坏）：按 kind 分支；每份"换"的答复至多被一个包消费、
  消费在答复之后、旧目标是 `test-contract-replaced`；待复测对上唯一未消费的那一份；阶段与分类互相对上（`:731-734` 扩到两个新阶段）。

### 3.5 归档页、判断、完成覆盖

- 完成覆盖只数当前一代里 `test-accepted` 的测试目标（`demand-acceptance-coverage.ts:175-181`），T1 不算，T2 本来就要覆盖全部条目：覆盖代码不改。
- 判断：T2 的谱系指着 T1，`countedTestTargetIdsOf` 不计 T1（`demand-judgment-records.ts:373-389`）。
- 归档页：阶段原样印（`demand-archive-page.ts:1086,1417`），T1 显示 `test-contract-replaced`；使用者的问题、两个选项与影响、所选记号与原话
  照升级的读法列出（`demand-user-questions.ts:90-112`，`demand-archive-page.ts:1313-1318`）。"未接受"一栏会列出 T1，与今天的 `test-product-defect` 一样。

### 3.6 要改的文件

- Schema（`schema:build` 再生成）：上面四个封闭面；结果：测试决定结果的 `phase` 加 `test-harness-defect`（`:80-88`）、状态结果两个阶段（`:1993-2004`）、
  评审查看结果的分类/`stepIds`/谱系（`:2083-2100,2344`）、规划结果的谱系（`:257-277`）。
- `src/contracts/vocabulary/wakeflow-target-phases.ts`（两个阶段：`test-harness-defect` 的 stage 是 `test-review-escalated`，`test-contract-replaced` 是 null；收尾判定；两个记号）。
- `src/governance/review/`：`controller-review-decision-contract.ts:150-159,347-389` 第三支、`controller-test-review-decision.ts` 关系；`src/governance/tasking/task-package.ts` 谱系。
- `src/governance/demand/model/` 的 model、wire、lifecycle、review（`:67-71`）；`event-sourcing/` 的 decider 与 repository；`demand-post-acceptance-route.ts:182,341,520`、
  `demand-result-review-snapshot.ts:51,65,311`。
- `src/capabilities/`：result-review 的 decide（阻塞码、`testPhaseForDecision`、按语言写影响）与 service（`RESUMABLE_PHASES`、建决定前填选项）；demand 的
  decide 与 lifecycle（记号核对）；tasking 的 decide 与 service（谱系按 kind、从历史读旧包与点名步骤、步骤对照）。
- 目录测试的摘要常量与注释；场景清单与 `docs/references/scenario-acceptance.md`（31 → 32；`CLAUDE.md` 的场景数随之改）。

### 3.7 目录字节与阻塞码

- 目录（紧凑 JSON 计，`catalog.test.ts:234`）：分类 +17、`stepIds` +107、`options` 出 required −10，共 +114 B，不加说明；请求根上的 `$comment` 不发布，规则写那里。
- 新阻塞码（都经 `failWithBlockers`，原因是阻塞码，`kernel/error.ts:252-280`）：评审 `harness-steps-missing`、`harness-step:<id>`、`harness-product-defect:<id>`、
  `escalation-options-fixed`、`escalation-options-missing`、`escalation-steps-unexpected`；答复预览 `decision-option-missing`、`decision-option-unknown`；
  规划 `contract-step-unchanged:<id>`、`contract-step-changed:<id>`。参考表只收 `fail(码, 字面量)`，这些不进它；读不到旧包或点名决定是流不一致，
  用 `unexpected`，也不进参考。实现时若新增了拒绝码的字面原因，就要 `refusals:build` 并在 `tooling/codegen/refusal-reference.ts` 写注记。

### 3.8 测试与场景链

- 0 纯：`tests/capabilities/result-review/decide.test.ts`（六个阻塞码、允许集不变）、`tasking/decide.test.ts`（收尾判定、步骤对照按条目）、
  `demand/decide.test.ts`（记号）、`tests/contracts/vocabulary/wakeflow-target-phases.test.ts`。
- 1 组件：`tests/governance/demand/demand-aggregate-state.test.ts`（换/照旧/认不出的记号、规划消费、完成、续接历史、wire 关系）、
  `demand-event-sourcing-repository.test.ts`（消费一次、待复测对账、阶段对分类）、`tests/governance/review/controller-test-review-decision.test.ts`。
- 2 能力：`service-test-review.test.ts`（选项进决定与升级事件、重放相同）、`demand/service.test.ts`（答复）、`tasking/service.test.ts`（谱系、两种拒绝、重放）。
- 3 公共工具：目录预算与摘要；场景 `card-07/test-contract-replacement`，排在 `product-defect-remediation` 之后：一步判 harness-defect → 再跑仍是同一合同
  → escalate 点名、升级带两个记号、路由归使用者 → 选项外的回答被拒 → 选"换" → T1 `test-contract-replaced`、`next` 是测试规划 → 不带谱系、改了未点名步骤、
  没改点名步骤的三份合同各被拒 → 替换合同通过接受、判断只算新一代 → 完成归档。"照旧"一支放在 2 级，不进链。
- 5 制品：新句子的诚实钉子。

### 3.9 B5 要加的文字

- `references/review-and-completion.md`（449 → 约 462，预算 470），接在 `:194-202` 产品缺陷那段之后，约 12 行：步骤本身错了、再跑也改不了时，
  记 `escalate`，分类 `harness-defect`，`stepIds` 写 Test 判成 harness-defect 的那几步，不写 options（Wakeflow 给两个）；把两个选项用自己的话讲给使用者；
  答复的 `chosenOption` 照原样写 `replace-test-contract` 或 `keep-test-contract`；换：用 `{kind:"retest", retestsTargetTaskId}` 规划替换合同，只改点名的步骤、
  其余逐字不动；照旧：带 `decision-recorded` 续评；同一结果里有产品缺陷时先走产品缺陷；点名阻塞码一句。
- `wakeflow-test/references/test-execution.md:66-69`：harness-defect 要写出错在哪一部分（期望值、命令、准备）以及改正后的步骤应是什么，1–2 行。
- Controller `SKILL.md` 已到 210 行上限，不加。

### 3.10 实现次序

1. 阶段词表、记号常量、收尾判定，换掉 5 处过滤（行为不变，跑一次第 0 档）。 2. 四个封闭面与四个结果 Schema，`schema:build`/`schema:check`。
3. 决定记录与升级合同的第三支；评审阻塞码与填选项；`decider` 让 harness-defect 走 `userDecision`。 4. 状态两阶段、待复测两支、wire 关系；答复、规划、完成三个归约。
5. 仓库审计三处。 6. 答复预览的记号核对；规划服务的谱系与步骤对照。 7. 路由与快照的 case、`RESUMABLE_PHASES`。
8. 0–2 级测试、目录摘要、场景一行与文档清单。 9. 摘要上限（第 4 节，可单独提交）。文字留给 B5。

## 4. 摘要上限

### 4.1 实测（读代码后用 Python 照写同一算法，没有跑 Wakeflow）

- 草稿在 `scratchpad/v1411/b4-measure/`（`requirement.md`、`landing.md`、`measure.py`）：真实环境、20 条验收标准、测试决策按 `ac-N` 各一条
  （观察什么、怎么观察、对照什么），ac-17、ac-18 是度量检查，另有环境、重置、独占资源、允许命令、每步用时、失败归类、基线来源。
- 算法：H2 切节、去首尾空行（`markdown-sections.ts:41-46,77-96`）；验收标准等三节按条目渲染成 `ac-N: …` 用换行连接，续行以空格并入
  （`requirement/decide.ts:172-188`，`markdown-sections.ts:115-141`）；测试决策原文；按码点截断（`decide.ts:128-131`，`bounded-text.ts:16-28`）。

| 节 | 码点 | 其中中文 | UTF-8 字节 |
| --- | --- | --- | --- |
| 目标 / 完成定义 / 非目标 | 187 / 200 / 200 | 181 / 151 / 153 | 549 / 502 / 506 |
| 验收标准（20 条） | 1,531 | 952 | 3,435 |
| 可由 Controller 决定 / 默认与假设 | 131 / 161 | 84 / 99 | 299 / 359 |
| 测试决策（前言 804 + 20 条，每条 87–223，平均 149） | **3,853** | 1,945 | 7,743 |
| 合计（7 节） | **6,263** | 3,565 | — |

- 测试决策已到今天上限 4,000 的 96%。§13.338 的走查 6 条就有 2,405 字符（约 270/条另加前言）；照那个写法 20 条约 6,200（推），今天必被截。

### 4.2 宿主的上限（Claude Code 文档 *MCP output limits and warnings*）

- 超过 10,000 token 只在记录查看器里警告；默认上限 25,000 token（`MAX_MCP_OUTPUT_TOKENS`），超了存成文件、对话里换成路径；未声明 `anthropic/maxResultSizeChars` 的工具文本过 50,000 字符也存文件。
- 折算（推，官方没有中文比例）：中文按每码点至多 1.5 token、ASCII 的 JSON 骨架按 0.5 计。Wakeflow 的结果同时放 `content` 文本与
  `structuredContent`（`src/entrypoints/wakeflow-public-mcp-tool.ts:197-216`），宿主算一份还是两份没有核实。
- 实测这份 20 条的预览：摘要约 6,300 码点加骨架与 `next` 约 3,000 字符，约 5,000–8,000 token，低于警告线；算两份也低于 25,000。

### 4.3 提议

- **每节 8,000 码点**（实测最大节的两倍，计划第 2 节"留一倍余量"；走查写法的估计占 78%）；结果 Schema `sections[].text.maxLength` 4096 → 8192，
  照今天代码比 Schema 低一点的做法（`decide.ts:75` 对 `requirement-publication-result.schema.json:186-191`）。
- **总量 12,000 码点**，计入各节正文、Wakeflow 补的"未列出"一行与 `testingDecision.summary`（使用者确认的就是这一整页）。最坏的结果约 12,000 码点
  加 3,400 字符骨架，按上面的保守折算约 19,700 token、约 16,000 字符，低于 25,000 token 与 50,000 字符。实测占 52%。
- **超了怎么办**：按文档顺序分配，每节取 min（原长，8,000，剩余总量），被截的一节照旧以"…"结尾、结果仍合 Schema；每截一节给
  `summary-section-truncated:<path>#<anchor>`，总量用完再给一次 `summary-total-exceeded`。阻塞让预览是 `blocked`、没有 `planDigest`（`requirement/service.ts:579-581`），
  带不带确认时间都过不去，apply 无从谈起——"截过的一节不能确认"由代码挡住，不再只靠 Design 的文字。隐私命中时整份摘要照旧不回显。
- 实现：`summaryOf` 不再截断，新增纯函数按两个上限截并给阻塞项；`planPublish` 先补"未列出"一行、再截、再把阻塞项并进评估（今天评估在摘要组装之前，
  `service.ts:537-581`，次序要调）。快速 Demand 也过这一步，文档短，不受影响（推）。摘要不进计划摘要值、不落记录（`service.ts:518-522`），别处不动。
- 测试：0 级 `tests/capabilities/requirement/decide.test.ts`（8,000 不截、8,001 截并给阻塞、总量 12,001 时后面的节被截、表情按一个码点、"未列出"一行计入）；
  2 级 `service.test.ts`（超长包预览 blocked、无 `planDigest`、摘要带"…"；带确认时间仍 blocked）。结果 Schema 不进 `tools/list`，目录 0 字节。

## 5. 不做

- 不把"取消"做成选项（已有取消 Demand 的工具）；不加事件种类、决定种类、事件或状态模型版本；续行请求、规划请求、升级与答复事件的 Schema 不动。
- 不让 `needs-decision` 的步骤走这条路：那是标准本身含糊，标准确认过、改不了，换步骤解决不了。controller-only 没有测试目标，也没有这条路。
- 只对照步骤：合同的其余成员（问题、对象边界、技能、准备方式、尝试次数、停止条件）与任何一次复测一样由 Controller 写，留在不可变的包里。
- 不核对新步骤是否"同样严"；不设替换次数上限（每次都要使用者回答）；不给记号做归档页的语言渲染（选项的影响已按语言写）。
- 不在 `wf metrics demands` 里加"换过几次合同"（T1 可顺手加）；不动第二阶段的四项；摘要不加 `anthropic/maxResultSizeChars`，条数上限 24 不改。

## 6. 还没定、要维护者定的

1. 替换合同"没点名的步骤必须逐字相同"是不是太严。建议严：使用者的授权恰好等于被换的东西，也是沿用旧基线的前提；放宽就要在沿用基线时另加对照。
2. 大小：B4 约 1,500–1,900 行，超出计划估计。要压就先拿掉步骤对照（约 100 行，连测试），代价是 3.3 第 4 条的保证没有了。
