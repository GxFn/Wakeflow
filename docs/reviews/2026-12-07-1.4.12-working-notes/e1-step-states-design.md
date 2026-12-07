# 1.4.12 第 E1 批设计：测试步骤的三种状态（H29）与同一原因的停止规则（H30）

基线：`dev/1.4.12` 工作树（`63807aed`，工作区另有 `AGENTS.md`、`CLAUDE.md` 的未提交改动，与本题无关）。只读：没有改代码、没有构建、没有跑测试。代码事实都带 `file:line`，路径相对仓库根。

规则一句话：每一步只有三种状态——有效通过、失败、未决。一步在本次尝试有记录，就按记录；没有记录时，同一个测试目标更早尝试里最近的那条记录是通过才算有效通过；再往前，只有前一代的实现基线与这一代相同、这一步逐字没变、它在前一代本身是有效通过时才沿用（可以一代代传下去）；其余都是未决。接受、重跑范围、导入的覆盖、投递的“只跑”、判断与归档页都读这一份。H30 只动文字：同一个原因接连挡住两步就停，后面没开始的步骤不记录（于是是未决），在覆盖那一段里点名。

## 1. 规则读的事实

### 1.1 “被测的产品没变”：比较两份测试包的实现基线

- 每份测试包都记 `implementationBaselines`：每个在用的实现目标一项，九个字段——目标、任务包身份与摘要、仓库、窗口、已接受结果的身份与摘要、评审决定的身份与摘要（`src/governance/tasking/task-package.ts:114-125`）。
- 这份列表由 Wakeflow 从聚合派生，Controller 不写（`src/governance/tasking/task-package.ts:114` 的注释；派生在 `src/capabilities/tasking/decide.ts:482-506`，取每个非 test、已接受目标的 `currentDelivery` 的结果与决定）。
- 规划测试目标时归约器核对：基线与全部在用的实现目标一一对应，每个都已接受，结果与评审决定就是基线里记的那一份，九个字段逐项相等，否则拒绝这次转换（`src/governance/demand/model/demand-aggregate-state-lifecycle.ts:336-378`）。所以两份包的基线就是两次规划那一刻被测的落地，不是 Controller 的陈述。
- 产品缺陷之后的复测：修复授权至少点名一个实现目标（`src/contracts/schemas/governance/review/controller-product-defect-remediation-authorization.schema.json:47-50`，`minItems: 1`），归约把它们打回 `product-defect-rework-requested`（`src/governance/demand/model/demand-aggregate-state-review.ts:268-286`）。返工是一次新投递，导入产生新的结果身份，接受之后 `currentDelivery` 换成新结果与新决定。复测包的基线因此至少有一项与前一代不同。
- 合同替换之后的复测：待复测存在时不接受新的实现规划（`test-retest-pending`），当前代际有测试目标时也不接受（`test-target-present`）（`src/capabilities/tasking/decide.ts:456-466`）；被换掉的那一代收尾到新一代规划之间，没有写入能改动一个已接受的实现目标。两份包的基线因此逐项相同。
- 续接（补充包并入）之后的测试规划：当前代际没有测试目标时谱系必须是 `null`，否则 `lineage-unexpected`（`src/capabilities/tasking/decide.ts:384-387`）。新一代从头算，不沿用任何东西。

结论（H29 的未核实一项）：能直接比。两份包的 `implementationBaselines` 按 `targetTaskId` 成集合、每项九个字段逐项相等，就是“被测的产品没变”。不需要新事件、新持久事实，也不动任何存储摘要或事件版本。

两处边界，都如实写进注释：

- 在 Wakeflow 之外改了产品分支（R33 那一类），基线看不见。今天没有任何规则看得见，这条规则不比今天更弱。
- 返工什么都没改、照样被接受，也算“变了”（结果身份不同）。偏严，代价是多跑一轮，不会把没观察过的东西算成通过。

与谱系种类的关系：在今天能走到的路上，`retest` 谱系总是基线不同，`contract-replacement` 谱系总是基线相同。仍然读基线、不读种类：基线说的是事实，种类说的是走了哪条路；以后多一条路线时（例如不经修复的复测）不用加分支。代价两者一样（第 8 节末尾的小点）。

### 1.2 “步骤没变”：同一条验收标准、given/when/then 逐字相同

- 两份包都在审计历史里（`AuditedDemandTargetResultHistory.taskPackages`，`src/governance/demand/event-sourcing/demand-event-sourcing-repository.ts:160-171`；步骤视图今天就从这里读包，`src/governance/demand/demand-test-step-views.ts:24-38`）。
- 合同对每条验收标准恰好一步（`assets/agent-text/skills/wakeflow-controller/references/planning-and-delivery.md:83-89`，H25），一步的键是记录摘要加条目（`testCriterionKey`，`src/governance/result/test-step-view.ts:54-58`）。键在一份合同里唯一，跨代稳定。
- “没变”就是：新包里同键的那一步，given、when、then 与旧包的逐字相同。替换合同的守卫已经在用这同一个比较（`itemKeyOf` 加逐字比较，`src/capabilities/tasking/decide.ts:392-432`）。实现时把它提成一个函数，守卫与本规则共用：替换路的“没点名的步骤逐字不动”从此是“步骤没变”这条通用定义的一个用处，不再是这条路自己的规则（H24 ③）。
- 不算进“步骤”的：合同的其余成员（environment、setup、allowedSkills、question、objectBoundary、stopConditions）。理由与另一面见第 8 节 P3。
- 键里的记录摘要也挡住了需求本身变了的情形：需求记录不同，键不同，不沿用。

## 2. 一个定义，所有读者都是它的投影

### 2.1 定义

`stepState(R, s)`：R 是测试目标 T 的一份有效结果（没被后一份 `supersedes` 取代，与今天相同，`src/governance/demand/demand-test-step-views.ts:64-71`），P 是 T 的包，s 是 P 的一步。

1. R 在本次尝试的范围内记了 s：`pass` 是有效通过（来源 R），其余是失败（带 Test 的分类）。
2. 否则，看 T 更早的、记了 s 的最近一份有效结果：`pass` 是有效通过（来源那一份）；不是 `pass` 是未决。
3. 否则，若 P 的谱系不是 `null`：T′ 是 `lineage.retestsTargetTaskId`，P′ 是它的包，R′ 是它最近一份有效结果。P 与 P′ 的实现基线相等（1.1）、P′ 里同键的那一步 s′ 与 s 逐字相同（1.2）、并且 `stepState(R′, s′)` 是有效通过时，s 是有效通过，来源沿用那一个（最初观察到通过的那份结果）。
4. 否则是未决。

与今天的差别：

- 第 2 条：今天同目标的更早尝试里跳过不通过的记录、继续找更早的通过（`passedStep` 的 `continue`，`src/governance/result/test-step-view.ts:60-77`），找不到再落到前一代（`:122-129`）。新规则以最近一份记录为准。
- 第 3 条：今天只要同键的一步在前一代通过过就沿用（`src/governance/result/test-step-view.ts:122-129`），不看产品、不看措辞，只看一代（`:9-13`）。新规则加两个条件，并且递归（第 4 节）。
- 同一目标更早尝试的通过照旧有效：同一份包，同一组基线；同一代里实现规划被挡（`src/capabilities/tasking/decide.ts:456-466`）。

读代码时多查出一处：H29 的死路不只在复测的第一轮。复测这一代第 1 次尝试里 s 记为可重跑的失败，第 2 次尝试的范围含 s、报告却漏了 s：今天第 2 条跳过那条失败，落到前一代的通过，s 有基线，于是不在重跑范围里，而接受又因 `step-unreported:s` 被挡（`src/capabilities/result-review/decide.ts:572-576`、`:716-723`）。B7b 评审 N1 说“只在复测第一轮遇到”不完全对。新规则的第 2 条让 s 成为未决，重跑点名它。

### 2.2 表示：不加字段

三种状态用 `StepView` 已有的字段就能读出（`src/governance/result/test-step-view.ts:30-40`）：

| 状态 | `verdict` | `baseline` |
| --- | --- | --- |
| 有效通过 | `pass`，或 `null` | `null`，或来源 |
| 失败 | `fail` / `blocked` / `cannot-conclude` | `null` |
| 未决 | `null` | `null` |

`baseline` 就是来源（目标与尝试序号）。并集判定的公式不变（`src/governance/result/test-step-view.ts:137-145`）：有失败记录按记录，有未决是 `cannot-conclude`，否则 `pass`。

实现上 `deriveStepViews` 保持纯函数，第四个参数从“前一代的结果”改为“这一代开始时沿用的来源（按 stepId）”；递归要读包与基线，放在 `demandTestStepViews` 里（`src/governance/demand/demand-test-step-views.ts:59-95`），它已经拿着审计历史。较大的另一做法是给检查结果的步骤加一个显式的 `state` 字段：检查结果的步骤 Schema 是封闭的，要动 Schema 与 `schema:build`，而三种状态已经能从现有字段读出，所以不做。

### 2.3 读者

| 读者 | 今天 | 新规则下 |
| --- | --- | --- |
| accept（`src/capabilities/result-review/decide.ts:716-723`） | 并集判定加 `step-unreported:<id>`，后者是范围内没记录的步骤（`src/capabilities/result-review/service.ts:1224-1228` 调 `src/governance/result/test-target-result.ts:58-70`） | 并集判定照旧；`step-unreported:<id>` 改为点名每个未决的步骤（不再只限范围）。拒绝原因的字符串不变 |
| 重跑范围（`src/capabilities/result-review/decide.ts:572-620`） | 未决 = 有失败记录的加没记录也没基线的 | 同一个公式读新视图，就是失败加未决。`step-scope`、`step-uncovered`、`no-pending-step` 不变 |
| 分类规则、可点名、缺陷映射、blocked 的依据（`src/capabilities/result-review/decide.ts:564-566`、`:623-700`、`:726-730`） | 读本次结果的失败记录 | 不变：它们读的就是第 1 条的“失败” |
| “照旧”选项里还能不能重跑（`src/capabilities/result-review/service.ts:2076-2080`） | 调重跑的阻塞项 | 自动随之投影 |
| 检查结果的允许集与 `testSteps`（`src/capabilities/result-review/service.ts:1518-1526`） | 读同一份视图 | 同上，字段不变 |
| `completed` 导入的覆盖（`src/governance/result/test-target-result.ts:76-99`，调用在 `:123`） | 范围内每一步都有记录 | 范围内每一个不由第 3 条沿用的步骤都有记录。沿用的集合只在“谱系不为 `null` 的包的首次尝试”里可能非空：重跑范围恰为失败加未决，从不含沿用的步骤。导入（`src/capabilities/result-review/service.ts:956-1013`）只在这种情形读一次审计历史 |
| 投递 prompt 的“只跑”（`src/capabilities/delivery/service.ts:642-667`，`src/capabilities/delivery/prompt.ts:454-477`） | 只有重跑尝试有 | 谱系不为 `null` 的首次尝试、沿用集合非空时，也写“只跑”，列出未决的步骤（第 8 节 P1）。产品缺陷之后的复测没有沿用，prompt 与今天相同 |
| 判断记录（`src/governance/observation/demand-judgment-records.ts:269-301`；`src/governance/observation/demand-judgment.ts:349-355`，沿用即 met） | `carried` 来自视图的 `baseline` | 自动随之投影 |
| 归档页的步骤与“取自”（`src/governance/observation/demand-archive-page.ts:1191-1209`、`:1512-1527`） | 读判断 | 自动随之投影 |
| `next` 与路线（`src/kernel/next-projection.ts:115-122`，`src/governance/controller/demand-controller-route.ts:271-283`） | 只说阶段与工具，不点名步骤 | 不变。步骤由检查结果与拒绝点名 |

留在自己规则上的读者，各有理由：

- 报告级的判定 `deriveTestVerdict`（`src/governance/result/test-target-result-report.ts:170-175`）：持久在结果里，属于结果的摘要，是报告对自己那几条记录的陈述，不是步骤的状态。回调摘要读它（`src/capabilities/result-review/decide.ts:918-932`），同理。
- 完成门的覆盖（`src/governance/demand/demand-acceptance-coverage.ts:175-191`）：问的是已接受的合同有没有覆盖全部验收标准，是合同层面的，不读步骤状态。
- 归档页的“还剩什么”（`src/governance/observation/demand-archive-page.ts:1835-1860`）：目标层面（归档时没被接受的目标），不读步骤。
- 事件流审计（`src/governance/demand/event-sourcing/demand-event-sourcing-repository.ts:218-238`、`:245-280`）：读被评审那份结果自己的记录（连续 flaky、harness-defect 点名），不涉及沿用。重放不重算覆盖：`createTestTargetResult` 只在导入时调用（`src/capabilities/result-review/service.ts:645`）。
- 测试规划的覆盖（`src/capabilities/tasking/decide.ts:312-317`）：复测合同仍列全每条标准，不变；只改注释里“第一轮每一步都要跑”那半句（`:315`）。

没有新增特例：替换合同的逐字守卫折进了“步骤没变”的定义（1.2）；导入覆盖里的“沿用集合”是通用定义的结果，在别的情形下为空，不是另一条规则。

## 3. 每种状态的出路

| 状态 | 谁 | 调用 | 结果点名什么 |
| --- | --- | --- | --- |
| 有效通过 | Controller | 全部有效通过且目标完成已确认时 `wakeflow_record_test_review_decision{accept}` | 不点名这一步；重跑点名它被拒 `step-scope:<id>` |
| 失败：flaky（第一次）、missing-evidence、harness-defect（同一份合同改正后能过） | Controller，然后 Test | `request-another-attempt`，`stepIds` 恰为失败加未决；`wakeflow_prepare_delivery`；Test 导入 | prompt 的“只跑”；拒绝 `step-uncovered:<id>`、`classification:<id>:<分类>`、`attempt-capacity:<n>` |
| 失败：连续第二次 flaky、needs-decision、out-of-scope、步骤本身写错的 harness-defect | Controller，使用者 | `escalate{harness-defect, stepIds}`；使用者选 `replace-test-contract` 或 `keep-test-contract`；换合同时规划替换合同 | 换：新一代里点名的步骤未决、没点名且有效的沿用，首次投递“只跑”列出未决的；照旧：`decision-recorded` 之后还能重跑就重跑，不能时只剩再次上报或取消——这是使用者选了照旧之后的处境，属于使用者 |
| 失败：environment | Controller，使用者，Test | 记 `blocked`；使用者清除条件（单元恢复）；`request-another-attempt` | 恢复之后 environment 可重跑（`src/capabilities/result-review/service.ts:1238-1240`，`decide.ts:584-597`）；范围要覆盖全部失败与未决 |
| 失败：product-defect | Controller，实现窗口，Test | `escalate{product-defect}` 带修复映射；返工、接受；规划复测 | 复测的基线不同，没有沿用，每一步未决，首次尝试全跑 |
| 未决 | Controller，然后 Test | `request-another-attempt` 点名它（与失败的一起）；同一结果里有别的失败而走别的路时，它跟着那条路：换合同之后在新一代仍未决（没有有效通过可沿用），复测与恢复之后的重跑都点名它 | `step-unreported:<id>`（accept）、`step-uncovered:<id>`（范围漏了它）、prompt 的“只跑” |
| 未决，且尝试用尽 | Controller，使用者 | `escalate{needs-decision}` | 预算是冻结在合同里的上限，用尽之后要不要另起一个 Demand 是使用者的事，与 D4（`card-07/bug-attempt-capacity`）接受的那条路相同 |

没有一种状态停在“只剩上报或取消”，除了两处本来就属于使用者的：选了照旧而不能再跑，与预算用尽。

## 4. 代际

决定：有效性一代代传下去。第 3 条的两个条件都可传递——每一环基线相等，首尾就相等；每一环逐字相同，首尾就逐字相同；每一环的前代本身是有效通过（递归）。只看一代时，第一行的情形里第三代会是未决，而什么都没变，这正是 H29 那种死路的形状。B4 挑错 M2 选一代，是因为当时的沿用条件只有“同一条标准”，往回看越远越不可信；有了产品与措辞两个条件，这个理由不在了。

| 情形 | 第 1 代 | 第 2 代 | 第 3 代 |
| --- | --- | --- | --- |
| 换合同、再换合同，这一步两次都没点名 | 通过 | 沿用（来源第 1 代） | 沿用（来源仍是第 1 代那份结果） |
| 换合同，之后产品缺陷修复再复测 | 通过 | 沿用 | 基线不同，未决，重跑 |
| 产品缺陷修复，之后换合同 | 通过 | 基线不同，未决，第 2 代跑过并通过 | 沿用第 2 代的通过 |
| 第 2 代换合同时点名了这一步（改或不改） | 失败 | 前代是失败，未决；第 2 代跑过并通过 | 沿用第 2 代的通过 |
| 同一目标的多次尝试 | 第 1 次通过 | 第 2 条，照旧 | — |
| 被 `supersedes` 取代的结果 | 不当来源（`src/governance/demand/demand-test-step-views.ts:64-71`） | | |
| 续接之后的新一代 | | 谱系为 `null`，什么都不沿用 | |

递归深度等于代数；谱系总指向更早规划的目标，没有环。钉住只看一代的测试（`tests/governance/result/test-step-view.test.ts:162-219`）翻过来：第三代沿用第一代、并集通过；另加一个产品变了的对照。

一个小处，不在本批改：归档页的“沿用自第 N 次尝试”只写序号（`src/governance/observation/demand-archive-page.ts:726`、`:903`），传了两代以后这个序号属于更早一代的目标，页面不说是哪一代。今天传一代时也一样不说。登记为备注即可。

## 5. 对已有账本的影响

### 5.1 重算之后会变的判断

只有今天沿用了前一代、而前一代与这一代之间产品变了或措辞变了的步骤。在被接受的结果里，这只能经 L09 C1 那条路出现：复测这一代第 1 次尝试是 `needs-review`、漏了 s，同一份结果里另有可重跑的失败，重跑范围按前一代的通过排除了 s，重跑那一轮全过，被接受。1.4.11 B7b 前后都走得到（B7b 只管首次尝试的覆盖）。这些单元从“met（沿用）”变成“unknown”，所属标准的结论可能随之变成 unknown。合同替换的代际（1.4.11 起）里 Test 都跑了全部步骤，有记录，不受影响。没被接受、已经收尾的代际在页面上本来就标“没被接受”。

### 5.2 存储的页面与摘要

- 没有新事件，没有存储摘要变化；判断在读的时候算，不存储。
- 归档页的标记是渲染器版本、语言与归档清单摘要（`src/governance/observation/demand-archive-page.ts:1894-1898`），只在标记不同时重写（`src/governance/observation/ledger-reading-pages.ts:430-451`）。不加版本号时，现存的页面保留旧的判断，直到因别的原因（换语言）重新渲染。建议不加：渲染器本身的字节没变（版本号的注释说“改渲染就加一”，`src/governance/observation/demand-archive-page.ts:71`），受影响的归档很少；另一做法是加到 4，现存页面在刷新上限之内各重写一次，全部按新规则说话。这一点可以由维护者顺手裁。

### 5.3 更新那一刻正在复测的 Demand

1. 正卡在 H29 死路上的：产品缺陷之后的复测，漏报的那一步变成未决，重跑点名它被接受；合同替换之后的复测，漏报的那一步若没点名、逐字没变，就沿用，接受被接受。两种都有了出路。
2. 正走 L09 C1 那条路的（重跑的结果等着评审，s 排除在范围外，沿用来自产品变过的前一代）：接受被拒（`verdict:cannot-conclude`、`step-unreported:s`），还有预算就重跑点名 s；没有预算就是 D4 那条路。这是可见的变化，方向是如实；只碰这条路产生的结果。
3. 替换合同已经规划、还没准备投递的：首次准备写“只跑”。已经准备或发出的：重放与重新武装取回存下的 prompt（`src/capabilities/delivery/service.ts:768-797`），仍是全部步骤；Test 全跑，记录优先，结果照旧正确。
4. 已经记下的上报，换合同那一项的影响说明写着“新合同从头跑”（`src/capabilities/result-review/decide.ts:843`、`:851`），持久、不变；更新之后规划的替换合同会沿用。使用者看到的说法比实际多跑了一些，方向无害（少跑的是在同一产品上、逐字没变、已经通过的步骤）。在门日志里写明。
5. 窗口仍跑旧服务读到新流（H26 那一类）：重放不重算覆盖，读得了；旧服务的评审对沿用的结果会以 `step-unreported` 拒绝接受，直到窗口重启到新版本。与 B7b 评审 S2 同一类。

### 5.4 controller-only 与快速 Demand

不受影响。测试规划要求 real-environment（`src/capabilities/tasking/decide.ts:475`），快速 Demand 是 controller-only（`src/entrypoints/wakeflow-public-mcp-quick-demand.ts:75-77`），都没有测试目标。

## 6. H30：同一个原因接连挡住步骤时停下

### 6.1 规则的措辞

放进 Test 技能的 Stop conditions（`assets/agent-text/skills/wakeflow-test/SKILL.md:160-165`），英文原文提案：

> Also stop when two steps in a row could not run for the same cause: the same classification and the same obstruction - the same failing setup step, the same missing access, the same unreachable service. When in doubt, it is not the same. Record those two steps as `blocked` as usual, start no further step, leave the steps you did not start out of the records, and name each of them, with that cause, in the paragraph on what the run does not cover.

- 同一个原因：分类相同，并且挡住的是同一处（同一个失败的设置步骤、同一个缺的权限、同一个连不上的服务）。拿不准就不算同一个。不要求 `recommendedAction` 的字面相同，那是 Test 自己写的字。
- 几步：两步。一步被挡可能是这一步自己的问题；第二步被同一处挡住，说明是共用的东西坏了；第三步不再增加信息，只花时间（H30 的现场粗估 30 至 40 分钟）。
- 连续：按这次尝试里实际跑的先后。中间有一步通过、或因别的原因失败，就重新数。
- 只数跑不了的（`blocked`）。判为产品缺陷的失败不数：产品没挡住测试，每一个失败都是修复要的信息，而修复之后的复测本来就全跑。

### 6.2 没跑的步骤怎么记

不记录。没有记录、也没有有效的更早通过，按第 2 节它们是未决；未决在重跑范围里，下一轮必须点名（`step-uncovered`）。

这要改一句现行文字：`references/test-execution.md:234` 说没跑的步骤记 `blocked` 并写原因、不省略。改成：试过而跑不了的记 `blocked`；因为停下而没开始的不记录，在覆盖那一段（`SKILL.md:156-158`）点名并写原因。所有的停止都用这一条（合同冻结的停止条件 `references/test-execution.md:160-168`、预算用完、环境起不来）。这与 `references/test-execution.md:77-79` 一致：不报没跑的步骤，不从相邻步骤推断结果。一条 `blocked` 记录要带它自己的证据（报告 Schema 要求每步有证据），给没开始的步骤记一条，等于借用别一步的证据当它的观察。Schema 允许：只有 `completed` 要求至少一步（`src/contracts/schemas/governance/result/test-target-result-report-v2.schema.json:86-100`），`blocked` 的报告可以只有那两步，环境起不来时也可以一步都没有。

### 6.3 报告的标签

没有步骤失败时导入 `blocked`；之前已有一步失败时导入 `needs-review`（`blocked` 的报告不能含 `fail`，同一 Schema `:106` 起）。

### 6.4 Controller 的评审能给什么

- 原因是 environment：记 `blocked`（依据是报告 `blocked` 或有 environment 分类，`src/capabilities/result-review/decide.ts:726-730`）；使用者修好环境、单元恢复之后，`request-another-attempt` 点名那两步与没跑的步骤（范围要恰为失败加未决，`decide.ts:607-620`）。
- 原因是 harness-defect：同一份合同改正后能过时直接重跑（harness-defect 可重跑，`src/contracts/vocabulary/test-step-vocabulary.ts:43-44`），点名同样的范围；合同的设置本身要改时 `escalate{harness-defect}` 点名那两步，使用者选换合同；新一代里没跑的那些步骤没有有效通过，是未决，首次投递“只跑”列出它们。
- 留下的一个角落：共用的毛病如果写在每一步自己的 given 里，没跑的步骤在这次替换里改不了（没点名的逐字不动；没有记录就点不了名，`decide.ts:636-661`），要等它们在新一代失败之后再换一次。今天这类毛病多在合同的 setup 里，setup 可以随替换改。见第 8 节 P2。
- 有未决的步骤时 accept 一律被拒，不会把没跑的算成过。

### 6.5 只动文字，不加默认的停止条件

- 这条规则说的是 Test 怎样执行任何一份合同，不是某一份合同的性质。放进 `testContract.stopConditions` 的默认值，就要规划时往每份包里写一句、Controller 可以删掉它，而删掉它没有任何正当的用处。
- 架构决定 0031：不为还没出现的需要加策略字段；合同的停止条件是 Controller 逐份写的自由文字（`src/governance/tasking/task-package.ts:110-111`），留给它写合同自己的条件。
- 只动文字的代价：某个 Test 窗口没照做，花的是时间；每一步的记录仍然如实，结论不会错（H30 的“代价”一栏）。

### 6.6 文字预算

- Test 技能：165 行、10,004 字节，上限 220 行、13 KiB（`tests/artifacts/agent-text-honesty.test.ts:73`、`:80`）。H30 加约 5 行，H29 改写 `SKILL.md:136-141` 约持平。够。
- Test 的执行参考：239 行，参考上限 480 行（同文件 `:90`）。改一条、加两三行。够。
- Controller 的评审参考：475 行，离上限 5 行。H29 改三处（`references/review-and-completion.md:185-192` 的重跑与接受、`:197-202` 产品缺陷之后的复测、`:220-224` 换合同），H30 加一句没跑的步骤怎么走，净增约 6 行。按一步放宽到 490 行（已有的放宽惯例），或在同一文件里压掉 6 行；建议放宽，理由写在测试的注释里。
- Controller 的规划参考：391 行，至多加两行（换合同之后的首次投递只跑未决的）。
- Controller 技能正文：220 行顶格，不动。

## 7. 改动面、规模与次序

### 7.1 文件与行数（方案 B，见第 8 节 P1）

| 文件 | 改什么 | 运行时行数 |
| --- | --- | --- |
| `src/governance/result/test-step-view.ts` | 第 2 条以最近记录为准；第四个参数改为沿用的来源 | 约 20 |
| `src/governance/demand/demand-test-step-views.ts` | 第 3 条：基线相等、步骤相同、递归 | 约 45 |
| `src/capabilities/tasking/decide.ts` | 提出“步骤相同”的比较，守卫改用它；`:315` 注释 | 约 5 |
| `src/capabilities/result-review/service.ts` | 准入的 `unreportedStepIds` 改读未决；导入在谱系首次尝试时读历史、给出沿用集合 | 约 20 |
| `src/governance/result/test-target-result.ts` | `completed` 的覆盖去掉沿用集合 | 约 8 |
| `src/capabilities/delivery/service.ts`、`prompt.ts` | 谱系首次尝试的“只跑” | 约 20 |
| `src/capabilities/result-review/decide.ts` | 换合同那一项的影响说明（英、中各一句）、注释 | 约 5 |

合计约 110 至 130 行，略高于路线图的约 100 行。方案 A 约 60 至 70 行（没有导入与 prompt 两项，影响说明不改）。H30 运行时 0 行（路线图 0 至 30）。

文字：`assets/agent-text/skills/wakeflow-test/SKILL.md`、`references/test-execution.md`、Controller 的 `references/review-and-completion.md` 与 `references/planning-and-delivery.md`；放宽评审参考的上限时连同 `tests/artifacts/agent-text-honesty.test.ts`。

### 7.2 测试（约 250 至 300 行，路线图估 150）

- 纯函数级（`tests/governance/result/test-step-view.test.ts`）：翻转只看一代的那一条；产品变了不沿用；措辞变了不沿用；连传两代；第 1 次失败、第 2 次漏报是未决。约 80 行。
- 评审决定（`tests/capabilities/result-review/decide.test.ts`）：十几处 `deriveStepViews` 的夹具换第四个参数（机械）；H29 的准入两条。约 40 行。`tests/capabilities/result-review/mixed-failure-remediation.test.ts:302-324` 同样换参数。
- 新的能力级文件（例如 `tests/capabilities/result-review/test-step-states.test.ts`），经公开工具、记录都由真实的写入者产生：
  1. 产品缺陷之后的复测，首次尝试漏报第 1 代通过过的一步：accept 被拒 `step-unreported`，重跑点名它被接受，准备投递的 prompt 只跑它，导入、接受。这是 H29 死路的进与出。
  2. 合同替换：首次准备的 prompt 写“只跑”点名的那一步；只导入那一步的 `completed` 被接受；accept 被接受；判断里另一步 `carried` 指向第 1 代。
  3. H30 的形状：`blocked` 报告只记两步 environment，其余不记；`blocked` 决定；恢复之后范围漏了没跑的步骤被拒 `step-uncovered`，点全了被接受。
  按测试标准的能力级预算，超了就拆成两份。约 150 至 180 行。
- 产物测试里钉住的句子随文字改动更新。

规模高于路线图，原因是要求的三条死路都经公开工具走进走出；运行时逻辑本身接近估计。

### 7.3 场景链

- `card-07/test-contract-replacement`（`docs/references/scenario-acceptance.md:40`，`tests/scenarios/wakeflow-scenario-acceptance.chain.ts` 的 `scenarioTestContractReplacement`，约 `:6114` 起）：新规则下照原样仍会通过（新一代两步都导入，记录优先）。建议改为证明沿用：prompt 含“只跑 `ts-2`”，只导入 `ts-2` 的 `completed`，accept 被接受，检查结果里 `ts-1` 的 verdict 为 `null`、`baseline` 指向第 1 代。行文随之改；场景数仍是 32。
- `card-07/product-defect-remediation`（`:39`）：复测两步都导入，不受影响。

### 7.4 拒绝原因与 Schema

- 没有新增或改名的拒绝原因（`step-unreported`、`step-uncovered`、`step-scope`、`no-pending-step` 照旧；拒绝参考里也没有它们的条目），不需要 `refusals:build`。
- 没有 Schema 枚举或结构变化，不需要 `schema:build`。决定请求 Schema 里 `stepIds` 的说明写着“没有 approved baseline”（`src/contracts/schemas/entrypoints/wakeflow-test-review-decision-request.schema.json:77`）：基线就是有效的更早通过，这句仍然成立，建议不改；要改就得 `schema:build` 并重建产物。

### 7.5 次序

一、定义与纯函数测试；二、读者（准入、导入、prompt、影响说明）；三、能力级测试；四、文字与预算；五、场景行；产物重建、第 1 层验证。整批只在第 W 批的那一次门里过第 2 层。

## 8. 没能核实的，与可以走另一边的地方

没能核实：

- 什么都没跑，规模与测试行数是读代码的估计。
- 现存账本里有没有经 L09 C1 那条路被接受的结果（第 5.1 节的变化落在哪些归档上）。对使用者的账本做一次只读的计数就能定，本任务不许碰那些目录。
- Test 窗口在首次尝试看到“只跑”时是否照做、是否照样标 `completed`；H30 的规则在默认推理强度上是否被遵守。都要在本版的现场一轮里看。
- H23 留给 E1 的三项（needs-decision 怎样直接落到换合同这一问、`escalation-steps-unexpected` 的指路、回答对不上选项时的规则）不在本设计里。

待维护者裁决：

- **P1 沿用怎样生效。** B（建议）：谱系首次尝试的投递写“只跑”未决的步骤，`completed` 的覆盖去掉沿用的步骤，换合同的影响说明改为“没点名的步骤沿用之前的通过”。A：Test 照旧在复测首次尝试跑全部步骤，沿用只在漏报时补位；导入、prompt、影响说明都不动，运行时少一半。A 也解掉 H29 的死路，但裁决说的“换掉写错的步骤之后的复测沿用”在 A 下几乎不会发生（文字让 Test 全跑），省下的时间也拿不到。B 的另一个更大的做法是让首次尝试本身带范围：要改尝试记录的形状、动事件与 Schema，超出本版的限度，不做。
- **P2 H30 里没跑的步骤。** 不记录（建议）：它们是未决，下一轮点名；不借别一步的证据。另一边：各记一条 `blocked`，分类与证据取那个原因的。好处是它们成了失败，可以在 harness-defect 的上报里点名，换合同时一次改完（第 6.4 节的那个角落就没有了）；代价是一条没有自己观察的记录，与“不从相邻步骤推断”相抵。
- **P3 “步骤没变”含不含合同的其余成员。** 只看 given/when/then 与标准（建议）：B4 的维护者决定允许问题出在合同的别的成员里、随替换改；通过的步骤当时观察到的是产品的行为，换掉坏的 setup 不让它失效。另一边：把 `environment.memberRef`（以及 setup）也算进去，环境一换就不沿用。更严，但恰好在毛病出在 setup 的那种替换里让沿用落空。这两个值都在存下的包里，加进比较只要几行。

小点，建议按括号里的处理：比较基线还是看谱系种类（比较基线，1.1）；归档页版本号加不加（不加，5.2）；未决而预算用尽算使用者的处境（是，与 D4 相同，第 3 节）。
