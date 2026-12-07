# 退场条件：替今天的模型与宿主做的事，各自什么时候可以删

> 状态：`active`（1.4.8 起，登记 K25；设计见 [1.4.8 设计](../reviews/2026-11-30-1.4.8-design.md) 第 7 节）
> 权威：本表是维护做法的一部分，不是运行时规则。一行说的机制是否还在，以它链接的入口模块为准。

Wakeflow 里有两类东西。一类是判断：什么算完成、证据有多硬、谁拍板、范围有没有偏。另一类是补丁：因为今天的宿主或模型做不到某件事，Wakeflow 替它做了。补丁在它补的那个缺口消失之后就是纯成本，所以每一项在这里写明一个可以去查的条件。

**怎么用。**

- 加一个补丁类的机制时，同一批在这里加一行。写不出条件的，先想清楚它是不是判断。
- 每个版本收尾、现场一轮之后，读一遍宿主自上次以来的发布说明，对照"退场条件"一列；结论（没有变化，或哪一行的条件出现了）记进当版的 gate-log。读的范围除了下面各行，还有 [ADR-0035](../decisions/0035-layers-and-responsibilities.md) 列的以后的路线与窗口操作里标为“宿主缺口”的步骤，两个宿主都读；起点是上一次记录的版本，没有起点的宿主第一次读时写明读了哪一段、读到哪个版本（ADR-0035 第 13 条）。版本收尾那一批的任务书列这一行。
- 条件出现之后先核实（"怎么查"一列），再排进下一个版本去删；删的那一批把这一行一起删掉。
- 入口模块被删或改名时，交接检查会指出这一行的链接断了：改链接，或者这一行已经该删了。
- 不写行数，不写"上次检查"的日期：前者每一批都变，后者属于 gate-log。
- 代码里有、使用者却走不到的产品开关也记在这里（路线图裁决 7）。它补的不是宿主或模型的缺口，但一样要一个可以去查的条件：有人要就补上入口，没人要就删。

## 补丁类的机制

| 机制 | 入口 | 补的是什么 | 退场条件 | 怎么查 |
| --- | --- | --- | --- | --- |
| 桌面传输的三步启动（后台起会话、停掉、再由应用接管） | [desktop.mjs](../../src/hosts/claude-code/assets/desktop.mjs) | 宿主开会话的接口在自动回合里用不了：受服务端开关控制、每次都要确认、会唤醒父会话（ADR-0025 D9，登记 X3） | 宿主提供在自动回合里不经确认就能开一个会话、并返回它的标识的接口 | 宿主的发布说明；在一次性工作区里由 Controller 会话调用一次 |
| 插件更新之后的"窗口过期"路线与原地重启 | [wakeflow-artifact-identity.ts](../../src/kernel/wakeflow-artifact-identity.ts) | 运行中的会话保留它更新之前加载的工具定义，重新加载也换不掉（登记 Y19、X35） | 宿主在运行中的会话里换上新的工具定义，或者按会话报出它加载的插件版本 | 更新之后让一个没有重启的长寿会话说出某个工具的新成员 |
| 清空过的窗口重新接上（链接规则、`rebind`、`--undo-clear`） | [cleared-session-link.ts](../../src/application/observation/cleared-session-link.ts) | `/clear` 在同一个进程里换了一个会话标识，宿主不说新旧两个会话是什么关系（登记 Y22） | 宿主在 `/clear` 之后保留会话标识，或者在会话开始的 hook 里直接给出前一个会话的标识 | hook 载荷的字段；宿主的发布说明 |
| `nudge`：窗口停在 API 报错上时推一句"继续" | [tmux.mjs](../../src/hosts/claude-code/assets/tmux.mjs) | 被连接错误切断的回合不会自己接着做（gate-log §13.130） | 宿主自己重试被切断的回合；或者私有记录里连续三个月没有一条推送记录 | 宿主的发布说明；工作区私有观察目录里带 `-nudge-` 的记录 |
| 提示文本的解包与 `＠` 折回 | [prompt-digest.ts](../../src/kernel/prompt-digest.ts) | 宿主在提交的提示前后加自己的包装，并把 `@` 改写成全角（ADR-0027，登记 L18、X27） | 提交提示的 hook 收到的文本与粘贴进去的逐字节相同 | 现场一轮里对一条带 `@` 的许可文本比两边的摘要 |
| 运行时范围里 Node 24 的那一段 | [wakeflow-runtime-engines.ts](../../src/contracts/vocabulary/wakeflow-runtime-engines.ts) | Codex 桌面应用用它自带的 Node 24 启动插件，配置改不了（登记 E6） | Codex 应用自带 Node 26 | 应用自带的那个 `node` 的版本 |
| Codex 启动命令里的运行时变量 | [codex-process-launch-profile.ts](../../src/hosts/codex/codex-process-launch-profile.ts) | Codex 桌面进程不继承登录 shell 的 `PATH`（登记 E5） | Codex 给插件进程一个写在文档里的运行时，或者继承登录环境 | Codex 的文档；在应用里启动一次 |
| 启动指令里"从未对话过的会话"的分支（关掉、重开、替换） | [claude-code-window-launch-instructions.ts](../../src/hosts/claude-code/claude-code-window-launch-instructions.ts) | 从没有过对话的会话不能 `--resume`（登记 Y11） | 宿主能恢复一个没有对话记录的会话 | 新开一个会话、不说话、退出，再 `--resume` 它 |
| 上报之后"记录决定"的文字以使用者的原话开头（文字约定，没有字段） | [review-and-completion.md](../../assets/agent-text/skills/wakeflow-controller/references/review-and-completion.md) | 向使用者提问有两条形状不同的路：搁置那一条有字段记回答（1.4.8），上报这一条的回答仍是 Controller 写的一段文字 | 两条路并成一条、回答在两边是同一个字段（后续版本计划第 7.3 节，流程对照表的第一行） | 评审决定与"记录决定"的 Schema |
| 收尾时问一次"其中有没有以后都照此办的"，并把原话追加到工作区的指令文件 | [review-and-completion.md](../../assets/agent-text/skills/wakeflow-controller/references/review-and-completion.md) | 宿主的项目记忆不跨窗口：Controller 记住的约定，Design 与产品窗口读不到（登记 K24） | 宿主让同一个工作区里不同工作目录的会话共用一份由使用者管理的记忆 | 宿主的发布说明；在两个不同目录的会话里各读一次 |
| 提示词的固定结构与读取顺序 | [prompt.ts](../../src/capabilities/delivery/prompt.ts) | 模型拿到一份任务包时不一定先读该读的 | 同一个场景带它与不带它各跑几次，结果没有差别 | 真实模型评测那条线（还没有）；在那之前不动 |
| 技能里逐步的流程文字 | [SKILL.md](../../assets/agent-text/skills/wakeflow-controller/SKILL.md) | 模型不一定自己走对多步的流程；2026-11-30 那条真实 Demand 里并行派发与自动推进没有任何文字教它 | 同上，按段落：走到那段文字的场景带它与不带它各跑几次，结果没有差别 | 同上 |
| 需求包要求使用者再确认一次任务计划的开关（发布请求的 `taskPlanReview: user`） | [decide.ts](../../src/capabilities/tasking/decide.ts)（`derivePlanReview`） | 不是宿主的缺口：开关与规划时的阻塞都在，但没有文字让 Design 把它打开，使用者走不到；自述文件里的承诺 1.4.12 删掉（路线图裁决 7） | 真实 Demand 里有人要它时补上入口（等真实发生才做，最早 1.5.1）；按真实用量裁剪时仍没有人要，就删掉开关（使用者 2026-12-07 确认） | 发布的需求包里有没有带 `taskPlanReview: user` 的；Design 技能的文字有没有提到它 |

## 不按补丁处理的

这些看上去像"替宿主做的事"，但它们是判断或边界，宿主变强也不会让它们多余。

| 机制 | 入口 | 为什么留 |
| --- | --- | --- |
| 投递的落地证明（hook 记录、提示摘要、许可标识） | [hook-observations.ts](../../src/kernel/hook-observations.ts) | 它回答"这条投递到底有没有到"，是证据，不是便利；ADR-0031 决定 3 把它列为不动的四项之一 |
| 角色门与受管路径的写守卫 | [wakeflow-caller-role-gate.ts](../../src/entrypoints/wakeflow-caller-role-gate.ts)、[wakeflow-hook-write-guard.ts](../../src/entrypoints/wakeflow-hook-write-guard.ts) | 信任边界：降低被仓库内容牵着走的 Agent 的误用（ADR-0020） |
| 每个窗口的信任对话只能由使用者回答 | [claude-code-window-launch-instructions.ts](../../src/hosts/claude-code/claude-code-window-launch-instructions.ts) | 不替使用者授权，这不是缺口 |

## 产品裁决，不在这张表里定

两种窗口传输（tmux 与桌面会话）各自留不留，是使用者的裁决，不由宿主的某项能力自动决定。事实是：tmux 传输带着窗格标记与状态栏脚本（[statusline.mjs](../../src/hosts/claude-code/assets/statusline.mjs)）这两个只在它那里有的显示，桌面传输没有对应物；两种传输今天都是一等的，改动同批落在两边（`CLAUDE.md` 的窗口传输规则）。
