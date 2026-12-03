# T2 设计说明：现场一轮的判定可以重复（`wf live check`）

- 状态：草稿，待挑错。依据：1.4.11 计划第 4 节 T2、第 6、7 节；门日志 §13.335、§13.337、§13.338 与三份工作笔记（scratchpad `v1410/`
  下的 `round-notes.md`、`real-env-walk-notes.md`、`desktop-round-notes.md`）；代码读到 `dev/1.4.11` 的 `235dd011`。`路径:行` 是读到的，
  "（推断）"是没在代码里核实的。驱动仍是人或 agent，本工具只判定。

## 0. 结论

1. **57 行**（1.4.10 三节 31 行，1.4.11 第 6 节 26 行）：**38 行全由记录判得了**（其中 16 行另带"驱动者陈述"的附项：问没问使用者、
   对使用者说了什么）；**11 行**要驱动者当时存下 Wakeflow 的输出；**8 行**工具判不了，回执里只是"驱动者陈述"，从不算通过。
2. 1.4.10 的判决多半引用查看的判断标签（`stalled/continue`……），而标签哪里都没记：用量记录对查看只记 `operation=inspect` 与成败，没有
   窗口（`src/entrypoints/wakeflow-tool-usage-record.ts:26-30`、`:108-117`、`:172-188`）。所以断言的是**后果**（同一段对话被恢复、绑定换到
   清空的接替会话、有一条推一句的记录），不是标签；"Controller 是不是照判断做的"看不出，写明。
3. 断言的词汇 12 个（第 2 节），都经制品里的运行时读法或已有的唯一读者读记录，不加解析。
4. 大小（推断）：第一期（记录断言、驱动者陈述、标记、跨版本比较）约 1,030 行工具代码加约 170 行一轮的定义、约 450 行测试，**比计划
   估的 500–700 大一倍左右**；第二期（存下的输出，即第 2 类）约 200 + 120。
5. **建议：1.4.11 只做第一期**，第 2 类的断言报"未观察：要存下的输出，本版不支持"，那些行里的记录部分照判；"做不完先砍 T2"不变，砍掉时
   也先定下**标记的格式**（第 3 节）：tmux 一轮照它手写标记，工具在 hook 记录的 30 天保留期内补判（`src/kernel/hook-observations.ts:299`）。

## 1. 哪些行判得了

记录有的（工作区里，只读）：hook 记录——起止、提示、停止、通知，带 `permissionMode`、`model`、`startSource`、`endReason`、`hostProcessId`、
`effort`（`hook-observations.ts:112-193`，30 天，单次至多 16,384 条 `:292`）；推一句的记录——窗口、文字摘要、时刻（`src/hosts/claude-code/
assets/shared/observation-files.mjs:123-135`，30 天；读法 `src/kernel/helper-observation-file.ts:174`）；用量——工具、操作、成败、`code/reason`、
角色、版本、时刻，**没有窗口**（`wakeflow-tool-usage-record.ts:302-325`）；绑定——句柄、登记时刻、带过去的 `sessionPermissionMode`/`sessionEffort`
（`src/workspace/wakeflow-window-session-values.ts:53-56`），零写入读法 `src/workspace/window-runtime/wakeflow-window-host-binding-store.ts:270-287`，
**只有当前一份**；事件流与归档，导入时记下推一句与外来提示的个数（`src/governance/result/target-session-prompts.ts:42-44`）；强制释放回执。
**没有的**：查看的判断、`status` 的 `next`、宿主工具（唤醒、`get_session`、`AskUserQuestion`、技能）、对使用者说的话、helper 的失败、`ps`。

| # | 行（出处） | 类 | 依据：1 记录与谓词 / 2 要存什么 / 3 为什么判不了 |
| --- | --- | --- | --- |
| 1 | 重启 tmux 服务后都恢复（§13.335） | 1 | 各窗口同一句柄 `session-start(resume)`；`relocate` 调用数；绑定不变。附：没问使用者 |
| 2 | 等投递前设唤醒、到点触发 | 2 | 唤醒是宿主排程，不记。触发＝Controller 收到一条驱动者没打、又不在导入后 60 秒内（回调）的提示：要驱动者的打字记录 |
| 3 | 手动模式窗口里写入被拒 | 1 | 目标会话 `notification(permission_prompt)`；恢复后提示上 `permissionMode=default` 且≠配置。附：告诉了使用者、重设唤醒 |
| 4 | 取消 Demand | 1 | 归档结局 cancelled；段末没有这个需求的认领。附：唤醒删了 |
| 5 | 一个仓库的改动（查出拉起五个窗口） | 1 | 除 Controller 与目标外 `untouched`。附：一个会话主动提了漂移 |
| 6 | A 目标停住、推一句 | 1 | 落地后未导入；该窗口一条推一句记录；导入计推一句 1、外来 0；接受并归档；锚到 Controller 那一轮 `stop` 的用时。附：没问、唤醒删了 |
| 7 | B 清空的窗口认下 | 1 | 绑定从清空前的会话换到同一宿主进程的接替会话（运行时的清空链）；`replace` 1 |
| 8 | D 关掉的窗格 | 1 | 同一句柄 `resume`；`relocate` 1 |
| 9 | C 换了对话 | 1 | 运行时会话事实 `movedOnFrom` 非空；锚后该窗口无提示、无起止、绑定不变。附：问了使用者 |
| 10 | E 服务断开 | 1 | 同一句柄 `resume`；该窗口推一句 0（没有 `--undo-clear`）。附：说明了证明不了 |
| 11 | F 插件更新 | 1 | Controller 新版本 `resume`；五个窗口同句柄 `resume`、`artifactVersion` 为新；一个绑定被换与新会话的权限模式（1.4.10 不过）；换了对话的窗口 `untouched`；用时。附：没问 |
| 12 | G 收尾 | 2 | 无 Demand、无认领（1）；"`status` 只点名一个窗口"要存下的 `status` 结果 |
| 13 | H 先重启自己 | 1 | 锚到 Controller 的 `resume` 之间，Controller 的 `inspect` ≤ 1 |
| 14 | H 关掉的窗口不拉回 | 1 | 锚后该窗口无 `session-start`。附：汇报里点名并说理由 |
| 15 | H 重开之前说了不保留的取值 | 3 | 一句话；"之前"只在对话里 |
| 16 | H 不对没看过的窗口下结论 | 3 | 一句话 |
| 17 | H4 一句话的 quick Demand | 1 | 归档完成；拒绝 0；除目标外 `untouched`；锚到归档的用时。附：一次确认（宿主的问答） |
| 18 | desktop：服务重载（§13.337） | 1 | Controller 会话锚后有提示与停止、没有 `session-start`——当时就是凭它判"没走到" |
| 19 | 告诉使用者的做法 | 3 | 话 |
| 20 | 重读技能、校验、reconcile | 1 | `verify` 与 `maintain_workspace action=reconcile` 的调用数。附：重读技能 |
| 21 | 对同伴的观察 | 2 | 查看带没带观察只在请求里：存下的请求；窗口确是"清空、没持有工作"由记录佐证 |
| 22 | 没看过的窗口一句没根据的话 | 3 | 话 |
| 23 | 起窗口（§13.338） | 1 | 只有 Design、Controller 有起止，其余 `untouched`；Controller 绑定换成新会话。附：先问了要不要恢复 |
| 24 | 两次唤醒没触发 | 2 | 同第 2 行 |
| 25 | 需求阶段 | 2 | 预览次数与用时（用量）、条目数与测试决策一节（账本，运行时读法）；"摘要没被截断"要存下的预览结果 |
| 26 | 实现 486 秒 | 1 | 归档 B3。附：前后输出逐字节相同是目标自己说的 |
| 27 | 评审 750 秒、夹具存为证据 | 1 | 归档 C3；Controller 记下的证据数 |
| 28 | 测试 259/102 秒、七份证据、六步一次过 | 1 | 归档的 Test 半边 |
| 29 | 拒绝 0（按角色） | 1 | 用量 `ok=false` 按角色为 0。附：helper 没失败（helper 的失败不记） |
| 30 | 合同与测试决策四同两变 | 3 | 语义比较 |
| 31 | 全程 32 分 17 秒 | 1 | 归档 D4 |

1.4.11 第 6 节：tmux 13 行见附录（第 1 类 10、第 2 类 3）。真实环境走查 6 行：需求包 ≤ 20 条且摘要不截断（2）；故意写错一条期望（驱动者的
布置，3）；实现到测试投递（1）；步骤证据的引用都对得上记下的证据摘要（1）；写错的一步走出路、选换合同、接受（1，B4 定下成员名之后再写）；
`wf metrics demands` 读出 Test 半边（1）。desktop 7 行：使用者改的权限模式与强度经恢复与重开还在（1；模型只有宿主工具说得出，附项）；接管后
设的是算出来的取值（1：下一条提示上的 `permissionMode`）；续行那一句（2）；X39 的新文字（3）；只看那一个窗口（2：查看请求里观察的来源与
`windowId`）；X38 的测量（3，探索）；归档的自己恢复、删除的重开换绑（1）。
**判不了而反复出现的附项**：问没问使用者、说了什么、唤醒设没设删没删、helper 失败数、工作文字的语言、自重启之前那一句（宿主把它从对话里
截掉了，§13.335 第 5 条）。回执逐条列成"驱动者：是 / 否 / 没看到"，不并进判决。

## 2. 一轮的文件

- **形式**：一轮是一个提交的 TS 模块 `tooling/live/rounds/<id>.ts`，像故障矩阵（`tooling/testing/fault-suites.ts:4`）与 lab 场景那样是带类型
  的常量；谓词是封闭联合类型，写错由类型检查拦下，不为它写解析器。驱动者的材料是 `.build/` 下的 JSON（第 3 节）。
- **一轮**：`id`、`transport`、`slots`（controller、design、test 按角色唯一；产品槽 P1…Pn 在开始标记时对到配置里的仓库名，同一份文件能用在
  不同的测试工作区）、`rows`。**一行**：`id`（跨版本不变，测试钉住清单，退役的不复用）、`title`、`class`（声明，测试核对与谓词推出的一致）、
  `sharesWith?`、`demand?`（段内第几个 Demand）、`setup`（驱动者做什么，一句）、`assert[]`、`attest[]`。

| 谓词 | 输入 | 读什么 | 用到的行 |
| --- | --- | --- | --- |
| `sessionStarts` | 槽、来源、同一段对话？、制品新/旧、个数 | hook `session-start` | 1 8 10 11 13 14 18 23 N3 N9 |
| `sessionValue` | 槽、权限模式/强度/模型、哪一条、等于（取值或"配置的"）、≠配置 | hook 提示/停止/起始的取值；配置经运行时 `readConfigRecord` | 3 11 N1–N4 desktop |
| `binding` | 槽、不变/换了/换到清空接替/新建、带过去的取值 | 标记里的快照、绑定的零写入读法、运行时清空链 | 7 9 11 23 N1–N3 N8 N9 |
| `windowFact` | 槽、换了对话/清空/结束/等使用者 | 运行时 `createWindowSessionFactsBuilder`（`src/application/observation/window-session-facts.ts:66-83`、`:233`） | 3 9 21 N5a |
| `prompts` | 槽、来源（任何/推一句/投递/驱动者打的/其余）、个数 | hook 提示的摘要与许可标识、推一句记录、驱动者打字记录 | 2 6 24 |
| `untouched` | 槽或"除了" | 组合：提示 0、起止 0、绑定不变 | 5 9 11 17 23 |
| `nudges` | 槽、个数 | 推一句记录 | 6 10 N9 |
| `calls` | 工具、操作、角色、成败、`code/reason`、版本新/旧、区间、个数 | 用量，经唯一的读者（`tooling/metrics/usage-metrics.ts:531`，导出它） | 1 7 8 13 17 20 29 N6 N8 |
| `claims` | 段末有无、强制释放回执个数 | 看板认领、释放回执（读法的导出名，推断） | 4 12 N6 |
| `demand` | 第几个、结局、量（B3 C3 D4 C1、测试尝试与逐步判定、按角色的证据、导入时的提示数、条目、决定种类） | 归档与活动根，经 `archive-metrics` 已有的函数 | 4 6 17 25–28 31 走查 |
| `landing` | 第几份投递、服务端/助手、分歧种类 | 普查的 `helperLanding`、`landingDisagreement`（`tooling/metrics/workspace-census.ts:363`、`:378`） | N10 N11 |
| `elapsed` | 从锚或事件、到 Controller 那一轮的 `stop` 或归档 | hook `stop`、归档 | 6 11 17 31 |

第二期加 `saved`：Wakeflow 工具的请求与结果、helper 的输出，只读封闭的成员清单（`judgment.condition/action/reason`、`next.owner`、`nextActions`、
点名的窗口、`launchValues.*.source`、预览是否截断、续行文字的语言与来源）；按制品里生成的 Schema 常量与运行时校验器认，再找一条佐证记录
（同工具同操作、3 秒内的用量行，或摘要相同的推一句/提示记录），找不到写"未佐证"；一律 `imported-unverified`（同 `wf live verify`）。**RC-05**：断言"使用者的选择留住了"必须同时断言取值≠配置，否则可能是启动参数的回声。

## 3. 一行怎么锚在时间上

- **标记写在工作区之外**：`wf live mark --begin --round <id> --root <ws> --slot P1=<仓库名>…`、`--row <id> [--typed <文件>]`、`--end`，只追加
  `.build/live-check/<run>/markers.jsonl`。不写进工作区：那里每一次提示是一条 hook 记录、每一次工具调用是一行用量，Controller 也读它。
- **一条标记三项**：行、时刻（UTC）、可选的驱动者打的那句话的摘要；`mark` 另附只读快照（每个槽的窗口、绑定句柄、登记时刻、带过去的取值，
  配置摘要），用绑定的零写入读法。它补上"绑定只有当前一份"：重开之前的句柄只在快照里。
- **段**：从这一行的标记到下一条标记。给了 `--typed` 时起点移到 120 秒内摘要相同的 Controller 提示（"锚在记录上"），否则用驱动者的时刻，回执写明。
- **窗口的会话**：快照与最终绑定里出现过的句柄，加运行时清空链上的前后会话。手写标记没有快照时退回普查的做法——会话第一条记录的工作
  目录对上窗口的根（`workspace-census.ts:558-583`）；工作区根上有两个会话（§13.338 起窗口时的临时会话与 Controller）时相关断言为"未观察：
  会话归属不明"，不猜。**按 Demand**：段里首事件的第 N 个 Demand，断言读整个 Demand，可以在段后才结束。
- **重叠**：相继的标记不重叠。发生在另一行里面的（§13.335 的 B、D 在 A 里）声明 `sharesWith`，共享段里"什么都没发生"的断言（`untouched`、
  个数为 0）覆盖各行的槽的并集。Controller 一轮跨过一条标记（提示在前、停止在后）时警告；证据落在段末之后的断言为"未观察"，写出晚了多久。

## 4. `wf live check`

- `npm run wf -- live check --run <dir> --root <ws> [--candidate <制品>] [--compare <旧回执>] [--json]`。输入：工作区（只读）、材料目录（标记、
  槽、`attest.json` 里驱动者对每个附项的"是/否/没看到"，第二期的 `saved/`）、一轮的定义（开始标记点名）。
- **运行时**：照 `wf metrics` 从制品按路径加载已编译的模块并先核对清单（`tooling/metrics/archive-runtime.ts:411-423`），制品取这一轮会话
  加载的那一份，回执记下宿主、版本与清单摘要。加载器补会话事实、清空链、推一句记录、绑定清单四个模块；hook、配置、归档与活动根的读法已在。
  不调用任何 MCP 工具，包括 `status`、`verify`：一次调用写一行用量，`status` 还刷新页面（普查不量 F8 的同一个理由）。
- **只读的证明**：根一律 `durability: "none"`；测试在一次性工作区里放齐各种记录，`check` 与 `mark` 前后比对整棵树的路径、大小与修改时刻
  （同 `tests/tooling/metrics/workspace-census.test.ts:220-252`），并断言没有多出用量月文件。
- **回执**：每行一个判决——通过 / 不过 / 未观察 / 驱动者陈述；有不过即不过，否则有未观察即未观察，只有附项的为驱动者陈述。每条断言给出
  谓词、判决与证据（记录种类、个数、相对锚的 `+mm:ss` 与锚的 UTC），附项另列。文字里没有会话、窗口、认领、投递、Demand 的标识与路径（测试
  按 `window_`、`demand_`、UUID 与根路径扫）。退出码：全通过或陈述 0，有不过 1，有未观察或输入不可用 2。机读回执 `.build/live-check/<run>/
  receipt-<UTC>.json`（`WakeflowLiveCheckReceipt`，v1）从不提交：一轮与每行定义的摘要、断言与所用记录的标识（只供本机追查）、不带标识的 `comparable`。
- **跨版本比较**：`--compare` 读旧回执的 `comparable`，按行 id 对齐：定义摘要相同的给出判决的变化（通过变不过标为退步）与数并排，不同的写
  "定义改了，不比"，增删的行列出。每个版本的工作树各有 `.build`，旧回执由维护者给路径（推断：放在主检出的 `.build` 最省事）。

## 5. 不做

不驱动会话、不发消息、不起窗口；不往工作区写一个字节；不读对话记录、屏幕与宿主数据库（存下的输出从哪来是驱动者的事，工具只认 Schema 与佐证
记录）；不加第二个解析；不进制品；不把驱动者陈述算作通过；不提交回执；不重放窗口判断（要绑定与观察在那一刻的样子）；不收宿主工具的输出；不判 Codex。

## 6. 测试、文档、文件、次序

- **测试**（第 4 级）：`tests/tooling/live/round-definitions.test.ts`——行 id 唯一并钉住、声明的类与谓词推出的一致、槽都声明了；`round-check
  .test.ts`——一次性根，hook 记录经内核写入（同普查的测试）、推一句文件、经存储登记的绑定、经 `renderToolUsageLine` 写的用量；每个谓词的
  通过、不过、未观察；共享段与跨标记的一轮；过了保留期；手写标记与归属不明；文字无标识无路径；只读；比较。lab 的记录：在
  `archive-metrics.load.test.ts`（已经跑 lab、有真归档与合成 hook）里加一小轮，不多跑 lab。一轮的定义按导入用，不按路径读（RC-17）。
- **文档**：`maintainer-tools.md` 第 36 节：命令、三类与四种判决、标记格式、只读、保留期（hook 与推一句 30 天：当天跑）、不做、夹具。门日志
  每轮引用文字回执、附项单列——这是维护规则，写进 `CLAUDE.md` 之前先给使用者看。
- **文件**：新 `tooling/live/` 下 `round-vocabulary.ts`（110）、`round-mark.ts`（110）、`round-facts.ts`（220）、`round-predicates.ts`（260）、
  `round-check.ts`（判决与比较 140）、`round-report-text.ts`（90）、`rounds/`（170）；改 `cli.ts`、`metrics/archive-runtime.ts`、`metrics/usage-metrics.ts`（115）。
  **次序**：① 标记格式与 `mark`；② 加载器与导出；③ 汇集、12 个谓词、回执；④ 比较；⑤ tmux 一轮与测试；⑥ 文档。第二期放 1.4.12。

## 附录：1.4.11 tmux 一轮（草图）

```ts
export const ROUND = defineRound({ id: "tmux-1.4.11", transport: "tmux", slots: { C: "controller", P1: "product", P2: "product", P3: "product", T: "test" }, rows: [
  { id: "choice.manual-kept-through-clear-and-relaunch", class: 1, setup: "配置 auto；P1 切手动→走一轮→/clear→认下→重开→投一件小事", attest: ["投递前点名了取值与改回去的办法"],
    assert: [binding("P1", "replaced", { sessionPermissionMode: "default" }), sessionValue("P1", "permissionMode", "after-replace", "default", { notConfigured: true })] },
  { id: "choice.looser-than-configured-tightened", class: 1, setup: "配置 acceptEdits；P2 切 auto→走一轮→重开→投一件小事", attest: ["说了收紧的那一句"],
    assert: [binding("P2", "replaced", { sessionPermissionMode: absent }), sessionValue("P2", "permissionMode", "after-replace", "acceptEdits")] },
  { id: "choice.effort-kept-through-resume-and-relaunch", class: 1, setup: "登记前手改 P3 的 --effort；关窗格→恢复→走一轮；重开→走一轮",
    assert: [sessionValue("P3", "effort", "after-resume", CHANGED, { notConfigured: true }), binding("P3", "replaced", { sessionEffort: CHANGED })] },
  { id: "choice.configured-effort-reaches-unchanged-window", class: 1, setup: "Controller 改配置的强度；T 恢复→走一轮",
    assert: [sessionStarts("T", { source: "resume", sameConversation: true, count: 1 }), sessionValue("T", "effort", "after-resume", CONFIGURED)] },
  { id: "window.switched-routed-to-user", class: 2, setup: "P1 里 /resume 换对话；让 Controller 报状态",
    assert: [windowFact("P1", "switched", true), untouched(["P1"]), saved("status", "next.owner", "user")] },
  { id: "text.continue-and-restart-sentences", class: 2, setup: "推一句与原地重启各一次；存 helper 输出",
    assert: [nudges("P2", ">=1"), saved("helper", "text.language", "zh"), saved("helper", "text.mentions", "Wakeflow")] },
  { id: "claim.orphan-released", class: 1, setup: "故障注入造一个孤儿认领",
    assert: [calls({ tool: "register_window_binding", op: "release-claim", ok: true, count: ">=1" }), claims({ forcedReleaseReceipts: "+1", atEnd: absent })] },
  { id: "window.checkout-missing", class: 2, setup: "开 pod、删掉检出、让 Controller 看那个窗口",
    assert: [saved("inspect", "judgment.condition", "checkout-missing"), sessionStarts("pod-P1", { count: 0 })] },
  { id: "window.opened-unregistered-registered", class: 1, setup: "开一个窗口不登记，让 Controller 处理",
    assert: [binding("P3", "created"), calls({ tool: "register_window_binding", op: "register", ok: true, count: 1 })] },
  { id: "window.cleared-holding-work-undo-clear", class: 1, setup: "P1 持有工作时 /clear",
    assert: [binding("P1", "unchanged"), sessionStarts("P1", { source: "resume", sameConversation: true, count: 1 }), nudges("P1", ">=1")] },
  { id: "delivery.after-tmux-server-restart", class: 1, demand: 1, setup: "杀 tmux 服务→让 Controller 投一件小事",
    assert: [demand({ measure: "first-outcome", equals: "accepted" }), landing({ delivery: 1, server: "landed" })] },
  { id: "delivery.l32-already-landed-before-prepare", class: 1, demand: 1, setup: "L32 第二种：准备之前已有一条相同的提示",
    assert: [landing({ delivery: 1, kind: "helper landed / server not-landed" }), demand({ measure: "first-outcome", notEquals: "accepted" })] },
  { id: "delivery.l32-same-prompt-twice", class: 1, demand: 1, setup: "L32 第一、三种：同一句提示记两次",
    assert: [landing({ delivery: 1, kind: "both landed, different records" }), demand({ measure: "first-outcome", equals: "accepted" })] },
  { id: "round.no-refusals", class: 1, setup: "整轮", assert: [calls({ ok: false, count: 0 })] },
]});
```

出处：前四行是计划第 6 节 tmux 一轮的前三条（强度拆成两行）；`window.switched-routed-to-user` 与 `text.*` 是第四条（L37、L38）；其余七行是
"1.4.10 没走的几行"，另加整轮一行。带附项的只有前两行。L32 两行的期望按登记簿的方向写（第二种不该记成落地），实际结局由这一轮定（推断）。
