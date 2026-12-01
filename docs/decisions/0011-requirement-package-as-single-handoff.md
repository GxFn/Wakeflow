# ADR-0011 需求包作为唯一交接物

> 状态：`accepted`
> 提出日期：2026-09-04
> 裁决日期：2026-09-04。用户指出需求入口不顺畅，并确认：取消确认记录与 TODO 摄入，需求包成为唯一交接物；两份文档加必需章节取代六个角色文件；任务清单默认由 Controller 自主。用户同时纠正两点：pod 不进入需求入口的词汇，pod 只是用户要求开启的一套并行开发环境；同一子窗口接受多个任务沿用任务包逻辑
> 基线提交：`c0098e2`
> 相关：[能力卡 3](../requirements/capabilities/03-requirement-entry-and-todo.md)、[能力卡 4](../requirements/capabilities/04-demand-lifecycle.md)、[能力卡 5](../requirements/capabilities/05-task-planning.md)、[ADR-0010](./0010-worktree-isolated-execution-and-converged-flow.md)、[功能与场景总览](../requirements/wakeflow-functions-and-scenarios.md)
> 落地记录：2026-09-04 L1 requirement 切片落地 D1 到 D5 与 D7 的入口侧：`wakeflow_publish_requirement`（publish、activate、withdraw；两段 preview 承担确认点 1）、`wakeflow_inspect_board`、内核看板 `src/kernel/requirement-board.ts`（1.4.5 起在 `src/governance/ledger/requirement-board.ts`）；`publish_confirmation`、`intake_todo`、`inspect_todo` 与 confirmation family 删除；`create_demand(requirementId)` 以最小适配接入，`taskPlanReview` 进记录头部，任务包引用改为记录摘要加章节锚点留给 tasking 切片（进度日志 13.78）

## 背景

开工前有三件交接物叠在一起：ledger 需求记录、TODO 摄入行、确认记录，然后才是 Demand。它们来自旧版本不同时期：需求记录是权威载体，TODO 行是认领队列，确认记录为隔离执行位置授权。ADR-0010 之后确认记录的授权用途消失，并发由 pod 承担，"总控领取一组任务"的前提也不成立。用户的原始设计是"TODO 列多个任务，总控领取一组"，实际经验是总控在自动化执行中一次只处理一项才可控。

## 研究复核

| 来源 | 结论 | 影响 |
| --- | --- | --- |
| GitHub Spec Kit | specify 写 what 与 why，plan 写 how，tasks 由工具生成，人的检查点在任务生成后；需求不写技术栈 | 需求包分成"需求"与"落地"两份文档；任务由 Controller 拆 |
| Amazon Kiro specs | requirements.md、design.md、tasks.md 三件；按阶段推进；任务按依赖分波执行 | 同上；任务依赖已在任务包的 `dependsOnTargetTaskIds` |
| Anthropic《Building effective agents》 | 明确任务用固定工作流，一次一个；在检查点暂停等人 | 一个总控一次一个 Demand；两个确认点 |

## 决定

### D1 需求包是唯一交接物

需求包 = ledger 里一条不可变记录（`requirement.md`、`landing.md`、可选附件）加板上一行认领状态。`publish_requirement` 一次调用完成记录写入与上板；板是"已发布未认领需求包"的投影加认领状态，状态词汇 `pending | parked | claimed | withdrawn | archived`。

### D2 取消确认记录与 TODO 摄入

ledger 的 confirmation family 删除；`publish_confirmation` 与 `intake_todo` 删除；`inspect_todo` 改为列出待认领需求包的只读查询（名称在 L1 定）。执行中途的目标变更走补充需求，即带 `supersedes` 的新需求包。

### D3 两份文档加必需章节

| demandType | requirement.md 必需章节 | landing.md 必需章节 |
| --- | --- | --- |
| requirement | 目标、完成定义、非目标、验收标准、用户确认 | 已核实的代码事实、落地方案与影响范围、测试决策 |
| bug | 复现、范围、非目标、用户确认 | 代码事实、修复方案、测试决策 |
| supplement | 需求增量、完成定义、用户确认 | 代码事实、落地方案、测试决策 |
| research | 研究问题、边界、用户确认 | 已知事实、方法 |

章节缺失在 preview 报出。Demand 权威与任务包引用改为"记录摘要加章节锚点"；记录不可变，所以够用。intake 字段（类型、优先级、测试决策、来源窗口）进入记录的头部元数据。

### D4 两个确认点

- 确认点 1：发布前 preview 给用户一页摘要（目标、完成定义、非目标、测试决策、范围），用户确认后 apply；确认内容与时间写进 requirement.md 的用户确认节，发布计划带其摘要。
- 确认点 2：任务包清单默认由 Controller 自主；需求包头部可标 `taskPlanReview: user`，此时 Controller 在投递前把任务清单交用户过目。

### D5 一个总控一次只推进一个 Demand

取消"领取一组"与 `autoClaim`。板按优先级排序供 Controller 挑选；Controller 空闲时 route 提示待认领数量。并行由用户要求开启 pod（ADR-0010），pod 是一套完整的并行开发环境，不进入需求入口的词汇；Demand 身份仍记执行环境以定位 worktree 与投递目标。

### D6 同一子窗口的多个任务沿用任务包逻辑

一个 Demand 由 Controller 拆成多个任务包：同一产品窗口的多个任务按谱系串行，即继续或替换（能力卡 5）；不同窗口的任务用派发组并行。不引入需求级的任务组。

### D7 认领即创建

`create_demand(requirementId)`：根先建后认领，权威从需求包单源收敛；总控已有活动 Demand 时拒绝。

## 后果

- 能力卡 3：Q1 改为"Design 调 `publish_requirement`，无确认记录"；Q2 作废；Q4 状态词汇保留但主体改为需求包；3.1 到 3.3 的角色文件表由 D3 取代。
- 能力卡 4：创建输入改为 `{requirementId, demand}`。
- 能力卡 5：任务包 `selectedAuthorityMemberRefs` 改为记录摘要加章节锚点；`confirmedContext` 引用 landing.md 章节。
- 能力映射矩阵：`wakeflow_next_work` 与 `wakeflow_claim_next` 行改指向板查询与 `create_demand`；TS 现有 `intake_todo`、`publish_confirmation` 在 L1 删除重写。
- 场景验收：`card-04/create-demand` 在 L1 按需求包重塑；现有骨架按当前 TS 代码运行到重塑为止。
- 功能与场景总览 §2、§3、§4 F4、§7 同步。

## 2026-11-10 补记：supplement 包声明父需求并并入原 Demand（Q7 裁决，1.3.0 批 4，gate-log §13.241）

D7 的"一个需求包认领成一个 Demand"对 supplement 类型有一处修订。此前后续工作有两个各缺一半的出口：`wakeflow_continue_demand` 保留历史却带不进新的验收标准，supplement 包能带新标准却被认领成一个与原工作无关的新 Demand（open-items H2、H10）。用户裁决（2026-11-09）：补充需求挂在原 Demand 上。

- **包声明父需求。** supplement 包的头部多一项 `supplements`（父需求的 `requirementId`），发布时必填，进记录与标识。父需求必须是 Demand 的源需求——不能是另一个 supplement，也不能是没有实现的 research；测试模式随父需求，因为并入的 Demand 的测试决策在创建时已经冻结。
- **不单独认领，由续接并入。** 带父需求的包被 `wakeflow_create_demand` 拒绝；`wakeflow_continue_demand` 的 requirement-supplement 续接引用它，续接事件记下它的谱系，包由原 Demand 认领。requirement-supplement 续接必须带包：新的验收标准只从冻结的、用户确认过的包进入 Demand，不从一句续接摘要进入。
- **一个 Demand 可以有多份需求包。** Demand 的身份与权威关系（`identity.source`、`authority.json`）不变，仍只指源需求；并入的包记在聚合状态的 `supplements` 里，按并入顺序。任务包的验收锚点、测试合同步骤与权威成员按记录摘要认包，条目在各自的包里从 `ac-1` 编号；完成门的验收全集是各包条目之和。终态时各包一起归档或撤回，归档清单列出它们；再续接一起带回。
- **没有做的。** 补充包不并入还在进行的 Demand：那里改需求仍是记录用户的回答，或取消后认领修正的包。1.3.0 之前发布的没有父需求的 supplement 包照旧可以单独认领；更早的 requirement-supplement 续接事件没有包，重放保持当时的状态。带 `supplements` 的记录、看板状态与续接事件，更早的制品读不了（与 ADR-0027 的可选键同一处理：不支持降级）。

## 2026-11-30 补记：可选的一节"可由 Controller 直接决定的事项"（1.4.7 批 2，open-items K23）

D3 与 D4 各有一处补充。1.4.6 上第一条真实的跨仓库 Demand 两次停下来等使用者，原因都是需求没有写到的情形要由人裁决（[后续版本计划](../reviews/2026-11-30-next-versions-plan.md) 第 1 节）。使用者裁决（2026-11-30）：需求包可以带一节，写明哪些情形 Controller 可以直接决定；按它做的决定要点名它。

- **多一个识别的章节，不进任何必需表。** 锚点 `controller-decisions`，标题"可由 Controller 直接决定的事项"或 "Decisions the Controller may take"，另认不带空格的中文写法与 "Controller decisions"。四种 demandType 的必需章节表（D3）都不含它：没带这一节的包与此前完全一样，没有阻塞项、没有拒绝原因、没有提示；没带的意思是什么都没有交出去，Controller 照旧去问。
- **带了就进确认点 1 的摘要（D4）。** 这一节是需求包里唯一改变"谁来决定"的内容，所以使用者确认的那一页里必须看得见它。条目按顶层列表的次序显示成 `cd-1`、`cd-2`……，与验收标准的 `ac-N` 同一套解析；没有写成列表的正文原样显示。Design 可以提出条目，但它们只因为使用者确认了显示着它们的摘要才算数。
- **合同上动了什么。** 请求 Schema、工具描述与 `tools/list` 的字节不变；章节锚点在记录与结果的 Schema 里本来就是自由字符串。唯一的改动是预览结果里摘要章节的上限：它等于两份文档乘以摘要锚点数，从 20 到 22，生成的类型因此从元组并集变成带上限说明的数组。
- **按它做的决定怎么留下。** 用今天的评审决定，不加字段：决定是普通的接受、打回或搁置，理由的第一句点名条目（"Under cd-1 …"），没解决的写进残余风险，归档页照原样显示。不走"升级再由 Controller 自己回答"——升级是给使用者的问题，随后的记录决定装的是使用者的回答。任务包可以把这一节列进 `sectionAnchors` 让目标读到，没有条目覆盖的情形在升级的 `requirementRefs` 里引用它。
- **没有做的。** 没有任何检查要求这一节存在，也没有任何检查核对一个决定是否落在条目的字面之内：那是 Controller 的判断，凭据是使用者确认过的摘要与归档里的理由。决定记录里没有"按委托做出"的标记，等到有东西要数它的时候再加。更早的制品把这个标题记成由标题文字派生的锚点，不进摘要；发布它的窗口重启之后即按新规则。

## 来源

- GitHub Spec Kit. https://github.com/github/spec-kit
- Kiro Specs. https://kiro.dev/docs/specs/
- Anthropic, Building effective agents. https://www.anthropic.com/engineering/building-effective-agents

## 2026-11-30 补记：可选的一节"默认与假设"，以及评审决定上的 `delegatedItems`（1.4.8 批 1）

D3 与 D4 再各有一处补充，上一条补记（"可由 Controller 直接决定的事项"）里"按它做的决定怎么留下"一段由字段取代。依据是 [1.4.8 设计](../reviews/2026-11-30-1.4.8-design.md) 第 3 节与使用者 2026-11-30 的裁决。

- **多一个识别的章节，不进任何必需表。** 锚点 `defaults-and-assumptions`，标题"默认与假设"或 "Defaults and assumptions"，另认"默认和假设"与 "Assumptions and defaults"。它写的是 Design 替使用者定下、而使用者没有明说的事，逐条写，每条带另一个选择或核实的办法；依某条长期约定定的，注明出处。四种 demandType 的必需章节表都不含它，没带不阻塞。
- **带了就进确认点 1 的摘要，没带也看得见。** 条目按顶层列表的次序显示成 `da-1`、`da-2`……，与 `ac-N`、`cd-N` 同一套解析；没有写成列表的正文原样显示。`da-N` 没有任何记录引用，编号只是让使用者在确认时说得出哪一条不对。两份文档都没有这一节时，发布预览的摘要里由 Wakeflow 自己补一行"未列出默认与假设。"（英文工作区是 "None listed."），排在 requirement 文档的章节之后：这一行不是 Design 写的，所以拿着旧技能文字的 Design 会话也印得出来，Design 把这一节写在认不出的标题下面时使用者在确认之前就看见"未列出"。它只在交给使用者的那份摘要里，记录的 `sections` 来自文档、从不含它。快速 Demand 不印这一行：它的两份文档是按固定章节生成的，预览给的是它自己的摘要。
- **合同上动了什么。** 请求 Schema、工具描述与 `tools/list` 的字节不因这一节而变。预览结果里摘要章节的上限从 22 到 24（两份文档乘以十二个摘要锚点）；补的那一行站在缺席的那一节本该在的位置，不多占条数。计划摘要不覆盖预览的摘要，所以补不补这一行都不改变 `planDigest` 与 `requirementId`。
- **按交出去的一项做的决定留在字段里。** 实现评审决定多一个可选成员 `delegatedItems`（`cd-N` 的列表，至多 16 项，不重复）。记录时核对：每一项都必须是 Demand 的源需求里那一节的条目（从账本里已核对摘要的需求正文读出，标题的认法与发布时切章相同，所以就是确认摘要里列出的那一份），不认识的以 `precondition-failed` / `delegated-items` 拒绝，`details.blocker` 是 `delegated-items:unknown-item:<cd-N>`；需求没有那一节时每一项都不认识。请求没带这个成员时什么都不读。上一条补记里"理由的第一句点名条目"的文字约定随 1.4.8 批 4 的技能文字一并改掉：条目写进字段，理由写的是把它用在了哪些事实上，没解决的照旧进残余风险。
- **没有做的，与两个边界。** 仍然没有任何检查核对一个决定是否落在条目的字面之内，那是 Controller 的判断。`delegatedItems` 只认源需求的条目：并入的 supplement 包各自从 `cd-1` 编号，而请求 Schema 里凡是带 UUID 的模式都必须恰好是 `<前缀>_<uuid>`，一个字符串里放不下"哪个包的哪一条"；依 supplement 包里的一项做的决定照 1.4.7 的写法留在理由里（open-items K27），以后的加法形式是字符串旁边再收一个 `{recordDigest, itemId}` 对象。测试评审决定没有这个成员：测试的接受不能接受一步没通过的结果，那里没有读它的人。核对读的是今天的标题别名表，证明不了发布这个包的那一版制品在摘要里显示过这一节（1.4.7 之前在 "Controller decisions" 标题下发布的包，记录里的锚点相同；没有发现这样的包）。
- **不支持降级。** 带 `delegatedItems`（以及同一批的 `waitingOn`、`userAnswer`、检查上的 `anchorIds` / `stepIds` / `establishedBy`）的决定记录，1.4.7 及更早的制品读不了：记录 Schema 是封闭的。与 ADR-0027 的可选键、上一条补记的 `supplements` 同一处理；verify 的 `artifact-older-than-stream` 门已经点名这种情形。没写这些成员的决定，摘要、评审单元摘要与快照摘要都与此前逐字节相同（五份 golden 语料的快照摘要在改动之前钉住，改动之后不变）。
