# ADR-0034 本机用量记录：每次公共工具调用追加一行，只有维护者命令读它

> 状态：`accepted`
> 提出日期：2026-11-29
> 裁决：使用者 2026-11-29 对设计研究第 4.5 节的十项逐条裁定，另加"写入方保持简单"一条；裁定的内容就是下面的"决定"
> 基线提交：`b660d46e`（`dev/1.4.6`）
> 相关：ADR-0020（威胁模型）、ADR-0029（调用形状与每个 Demand 的调用数）、ADR-0031（防御的留存标准要现场记录）、ADR-0032（落盘的档）；设计研究的原件在 `.build/research/reports/2026-11-29-usage/`，不入库

## 背景

- Demand 自己的事实（打回几次、从发布到归档多久、目标干活与评审各多久）本来就在归档的事件流里，`wf metrics archive` 一次能量一个归档。
- 调用这一侧的事实在工作区里没有任何记录：只读的调用（`status`、`verify`、两个检查、每一次预览）、被拒绝的调用、一次调用走的是哪条路（预览还是应用、对账还是退出、登记还是查看）、服务端的耗时、成功的恢复。它们只在宿主的会话记录里：那是宿主的私有格式，两个宿主各不相同，宿主缺省 30 天就删，而且为了数几次调用要打开整段产品对话。
- 两处已经在等这些数：ADR-0029 的每个 Demand 的调用数一直靠人挑一段会话记录、框一个时间窗来数；ADR-0031 决定 1 要"在现场里拦对过"的记录，才能决定一项防御留不留，而一次被拒绝的调用今天在工作区里什么都不留下。
- 这个版本之后的第一个真实的多仓库 Demand 要靠它观察，而且只有那一个 Demand，所以报告对一个 Demand 也得有用。

## 问题

调用一侧的数怎么得到：只从已有的来源推，还是记下来；记的话记什么、放在哪里、谁能读、会不会变成新的状态权威。

## 决定

1. **每次公共工具调用记一行；Demand 层面的数仍然从归档推。** 两边各管各的，没有一件事记两遍。
2. **带类型的 Demand id 在这份私有记录里；报告的任何输出都不打印它。** 报告按 Demand 第一次出现的次序给它编号。没有它，"一个 Demand 花了多少次调用"只能按时间窗猜，两个 Demand 同时开着（pod）就猜不对。
3. **对每个人都开着：没有配置字段，没有开关。** 四份 README 各有一句话：工具调用的本机日志记在 `.wakeflow-local` 下，不离开这台机器。
4. **按月分文件，留最新的六份，一份至多 8 MiB，一行至多 512 字节。**
5. **数只经维护者命令 `wf metrics usage` 出来。** 没有 `wakeflow_status` 的新段落，没有新页面，公共目录不变：`tools/list` 的字节与目录摘要都不动。
6. **记窗口角色与嵌套的操作成员**（下面的操作表）：它们是封闭词汇，Test 这条路、pod、少见的投递结局有没有人用，靠的就是它们。
7. **不拿会话记录做交叉核对。** 已有的 `wf metrics transcript` 留着，不扩展。
8. **写入方保持简单**（"不为还没有出现的需要预先修防护"）。追加的原语不写的情形恰好四种：目标是符号链接（打开时不跟随）、不是普通文件、追加之后超过上限、打开或写入失败。不核对属主与硬链接数。不写从不拒绝调用、从不打印，只让本进程的 `dropped` 加一。
9. **它不是状态权威，也成不了输入。** 写入方在 `src/entrypoints/`，最上面的一层，下面每一层都不能引用它；`src` 里没有读这份文件的代码；唯一的读者在 `tooling/`，不进制品。

## 一行里有什么

文件：`.wakeflow-local/runtime/hosts/<host>/observations/usage/calls-<YYYY-MM>.jsonl`，目录 0700，文件 0600。

```json
{"v":1,"at":"2026-12-01T09:15:27.123Z","ms":412,"tool":"wakeflow_status","op":"detail=summary","ok":true,"version":"1.4.6"}
{"v":1,"at":"2026-12-01T09:16:02.871Z","ms":96,"tool":"wakeflow_prepare_delivery","ok":false,"code":"precondition-failed","reason":"hook-evidence-missing","demand":"demand_<uuid>","version":"1.4.6"}
```

| 成员 | 取值 | 来自 | 为什么可以写 |
| --- | --- | --- | --- |
| `v` | 1 | 常量 | |
| `at` | 调用返回的 UTC 时刻 | 墙钟 | 活动的时刻，与同一目录下的 hook 记录同一类 |
| `ms` | 整毫秒，从角色门之前到结果投影完成 | 单调时钟 | |
| `tool` | 21 个工具名之一 | 登记的工具，不是请求 | 封闭 |
| `op` | `键=值` 以逗号相连，次序固定 | 请求里操作表点名的成员 | 取值不在表里就丢掉 |
| `ok` | 布尔 | 返回的是结果还是错误信封 | |
| `status` | 结果顶层的 `status` | 结果 | 只认封闭表里的 12 个取值 |
| `code`、`reason` | 错误信封里的两个记号 | 错误信封 | 只认封闭的错误码与短的 kebab-case 记号；带一段不带前缀的 UUID 的不写 |
| `demand` | 带类型的 Demand id | 请求顶层的 `demandId`，没有就取结果的 | 只认 Demand id 的词法；报告不打印 |
| `role` | `design`、`product`、`test` | 进程启动时认出的窗口角色 | 封闭；Controller 与认不出的进程不带 |
| `version` | 制品版本或 null | 进程的制品身份 | |
| `dropped` | 正整数 | 本进程在上一条写成的行之后没能写下的条数 | 为零不带 |

不进这一行的：请求本身与它的成员名、错误的 `path` 与 `details`（事故 id 在里面）、被阻塞预览的阻塞码、会话与窗口标识、工作目录、任何自由文本。

**操作表**（`TOOL_USAGE_OPERATIONS`，每个工具记哪些请求成员）：`mode`、`action`、`operation`、`decision`、`view`、`detail`、`intent.kind`、`taskPackage.workType`、`report.workType`、`attempt.status`、`resolution.disposition`、`selection.kind`，以及实现评审决定的 `then=plan` 或 `then=complete`（只看 `thenPlan`、`thenComplete` 哪一个在，不读内容）。21 个工具合计 76 个 `键=值`。表是手写的，Schema 才是请求的权威：清点测试把每个工具请求 Schema 里带字符串枚举的成员（请求自己的与直接子对象的，不穿过数组）与表对起来，不在表里的 13 个列在"不记"清单里各带一句理由，Schema 多一个取值或一个成员测试就失败。

## 放在哪里，为什么只能在那里

维护计划的摘要盖住 `.wakeflow-local/runtime` 自己与它每个直接子节点的修改时间。逐次调用的记录落在那一层，预览之后的应用就会以 `plan-drift` 被拒，而预览自己的那一行恰好在应用之前落盘。`hosts/<host>/observations/usage/` 在摘要盖住的那一层之下。

写入方只在 `hosts/<host>/observations` 已经存在时才建 `usage`，从不建 `observations`：首次初始化要求 `hosts/<host>` 之下没有多余的东西。`observations` 由初始化之后的第一条 hook 记录或助手观察建出。代价是初始化到第一个窗口启动之间的几次调用没有记录。

## 写入的规则

- 入口（`registerWakeflowPublicMcpCatalog`）是唯一恰好看见每次公共调用一次的地方：命令外壳还会跑快速 Demand 与续接一步的内层调用，又看不见被角色门拒绝的调用。结果或错误信封建好之后才写，等这一次写完再返回，返回的结果与没有记录时逐字节相同。写不用这次调用的取消信号，被取消的调用照样记下。
- 一次写是：打开工作区根，不跟随符号链接地追加打开（文件不在就以 0600 建出），一次 `fstat`，一次 `write`，关闭。不同步、不取锁、不暂存。几个进程往同一份文件写靠 `O_APPEND`：定位到末尾与写入由内核一步完成。
- 工作区根打不开、`observations` 不在：不写，也不计数。其余写不成的情形只让本进程的 `dropped` 加一，随下一条写成的行带出去。计数是按进程的，不按工作区。
- 进程第一次写进一个月份时，把最新六份之外的月文件删掉（删除照缺省的档同步一次父目录）。
- 落盘的档：记录本身属于"现状不变"一类，与事故记录相同：不同步，读者容忍损坏，丢了只少统计。`usage` 目录新建时照常同步一次父目录。

## 不再成立的一件事

只读的工具与预览从此会写一行：窗口启动过的工作区里，`status`、`verify` 与每一次预览之后，`usage` 下的月文件长一行。它们对工作区状态仍然零写；按整棵树的字节比较"零写"的检查要把这个目录排除在外。场景链的快照已经这样做。

lab 的清单比对同样不看它（使用者 2026-11-29 裁定：跑过业务场景的 lab 上 `lab run --id`、`inspect` 与清理都要照常能用，不拒绝）。不改的话，对这样一个 lab 再跑只读 readiness，五次工具调用都通过，随后的清单比对以 `lab-resource-drift` 失败，之后的 `inspect` 与清理也被同一个原因拒绝；量过一次，1,505 个清单条目里对不上的只有用量的月文件这一个。现在 `tooling/lab/inventory.ts` 的比对把两边的月文件都放在一边，清理时把在场的月文件连同用量目录一起删掉；只认宿主用量目录里直接放着的、名字是 `calls-<YYYY-MM>.jsonl` 的普通文件，目录里别的东西与别处同名的文件照旧算漂移。封存的清单本身不变，仍然记下封存那一刻的月文件。

## 报告

`npm run wf -- metrics usage --root WORKSPACE [--since ISO] [--until ISO] [--timeline N|latest] [--json]`，用法在 [maintainer-tools.md 第 31 节](../references/maintainer-tools.md)。除了设计研究第 5 节的十二行，这一批加了两样，因为第一次要看的是单独一个 Demand：

- **等待。** 每个 Demand：从第一次到最后一次有记录的调用经过了多久，其中十分钟以上、一小时以上的空档各占多少，每个这样的空档是谁的哪个调用结束的。总表给出各 Demand 这个占比的中位数。空档只在带这个 Demand id 的调用之间量。
- **时间线。** `--timeline` 点名一个 Demand，按次序打印它的调用：相对第一次调用的时刻、角色、工具、操作、结局（`ok`、结果的 `status`，或 `code/reason`）、耗时。没有标识，没有路径。

## 核实过的事实（Node 26.13.1、APFS 本地卷，2026-11-29，本批的工作树）

- 位置：fresh-initialize 之后的预备工作区上，建 `observations`、建 `usage`、建月文件、追加，核心布局检查的摘要都不变，私有模式普查是 `current`；在 `runtime/` 下直接建一个目录，摘要就变。经真实入口先预览 reconcile（它自己的那一行随即落盘）再应用，应用 `completed`。`verify` 的各道门在有没有这份文件时逐一相同。（`tests/entrypoints/wakeflow-public-mcp-usage-neutrality.test.ts`）
- 首次初始化：`hosts/<host>` 之下在预览之前多一个目录，预览 `blocked`（`fresh-local-not-bootstrap-prefix`）；在预览与应用之间多出来，应用以 `precondition-failed/plan-blocked` 被拒。（临时脚本，各一次）写入方从不在 `hosts/<host>` 下直接建东西，`observations` 不在时宿主目录原样（测试钉住）。
- 成本：在一份用过的测试工作区的副本上，一次记录中位 0.24 毫秒、p99 0.6 到 0.9 毫秒（两轮，各 2,000 次），其中打开工作区根 0.15 毫秒。一个进程的第一次记录 0.8 毫秒（多一次列目录）；工作区里的第一次记录要建 `usage` 并同步父目录，13 到 23 毫秒，只有一次。
- 大小：一行 110 到 250 字节；按每个工具最长的取值拼出来的一行不到 448 字节（测试钉住）。
- 并发：四个进程各经真正的记录器追加 5,000 行，两轮都是 20,000 行、没有一行读不出、`dropped` 为零（临时脚本，不入门）。
- 读：20,000 行加 5 个归档，一份报告约 56 毫秒。
- 操作表与生成的 Schema 常量一致；结果顶层 `status` 的取值之并是 12 个。（`tests/entrypoints/wakeflow-tool-usage-inventory.test.ts`）
- 生产模式的未用代码检查接受一个在 `src` 里没有读者的写入方。
- 制品冒烟：两个宿主的 dual-product 与 worktree 实验之后，用量文件在、行行可读、没有丢，读取方把这些调用与归档对到同一个 Demand 上。合成的 hook 让 Codex 一侧同样建出了 `observations`。

## 没有核实的与留下的

- 没有起真实的宿主会话：Codex 与 Claude Code 在日常使用里各自什么时候建出 `observations`，只有合成 hook 这条路的证据。
- 时钟回拨、跨时区的机器：月文件名与报告里的日期都按 UTC，没有别的处理。
- 同一用户可以改写这份文件；读取方按记号的词法核对每个字段，对不上的字段当作没有，但数字本身它无从核对。没有任何判断依赖它。
- 拒绝的 `reason` 没有封闭表可核对，只按词法认；`reason` 本来就是公开的错误信封的一部分。

## 后果

- 代码：`src/foundation/filesystem/private-file-append.ts`（追加的原语）与接缝的 `openAppend`；`src/kernel/layout.ts` 的两个路径；`src/entrypoints/wakeflow-tool-usage-record.ts`（那一行、操作表、记录器）；`src/entrypoints/wakeflow-public-mcp-tool.ts` 与 `wakeflow-public-mcp-server.ts`（计时、一次调用、把启动时的角色交下来）；`tooling/metrics/usage-metrics.ts`、`usage-report-text.ts`、`demand-metrics.ts` 的归档结局、`tooling/cli.ts`；`tooling/lab/inventory.ts` 的比对与清理。
- 测试：追加原语、那一行、清点、记录器、入口、中立性、读取与报告各一份；制品冒烟的 lab 矩阵多一段断言，并在每个业务实验之后跑一次只读 readiness 再检查、清理；lab 清单的测试多一条月文件的规则；场景链的整树快照排除用量目录；过期制品守卫的测试把"外壳开了几次根"与"记录开了几次根"分开数。
- 文档：[落盘归档表](../reviews/2026-11-19-1.4.1-record-kind-table.md)多一行；维护工具说明第 31 节；四份 README 各一句。
- 没有：新的拒绝原因、新的门、配置字段、Schema 或公共目录的变化、迁移。1.4.5 的工作区更新之后只多出一个私有目录；还在跑旧服务的窗口不记录，直到重启；删掉这个目录只丢统计。
