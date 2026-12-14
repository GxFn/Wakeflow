# Wakeflow 维护工具使用说明

> 状态：`active`
> 基线提交：`04769897` 上持续迭代的维护工具；具体执行字节以对应回执为准
> 建立日期：2026-10-03
> 上位文档：[工具规划](../reviews/2026-10-03-development-and-operations-tooling-plan.md)

这些命令在 Wakeflow 源码仓库根目录执行，服务开发和维护。入口是 `npm run wf -- ...`；需要 stdout 只包含 JSON 时使用 `npm run --silent wf -- ...`。它们不属于已安装插件的二十一个公共 MCP 工具，不创建聊天或侧栏项目、不安装或激活插件。`lab create` 仅在明确指定的新可丢弃根内，经公共 MCP 初始化合成工作区。

## 1. 执行验证

```sh
npm run wf -- verify quick --files tests/kernel/privacy-scan.test.ts --concurrency 4
npm run wf -- verify gate --concurrency 2
npm run wf -- verify artifact
```

| 档位 | 实际执行 | 范围 |
| --- | --- | --- |
| quick | typecheck、架构、lint、format、knip（默认与生产两种模式，第 30 节），加明确列出的聚焦测试或 `--changed` 选中的测试 | 全仓静态检查和所选测试；不带 `--changed` 时不会自动选择相关测试 |
| gate | 现有 `npm test` | 完整源码门；没有替换或缩减既有测试清单 |
| artifact | `build:check`，然后 `smoke:artifacts` | 双制品完整性、五幕合成环境冒烟，加 lab 的五个实验：dual-product 与 worktree 各两个宿主（§13.206 D2），judgment 一个宿主（Claude Code，1.4.8）；不是原生会话验收 |

验证不会隐式执行 `build:artifacts:committed` 来修复漂移。需要重建时仍明确运行原命令。

开发用的 Node 版本只写在 `.nvmrc`（open-items D14）。`verify gate` 启动时拿正在运行的 Node 与它比对，不同就在选测试、取输入摘要、建运行目录之前停下：stdout 是 `code: "node-not-pinned-version"` 的错误对象，stderr 说出两个版本，退出码 2。起因是一次真实的失败：1.4.5 的整门在比钉住的版本新的 24.x 上是绿的，远端在同一个提交上 7 条不过（gate-log §13.320）。显式开关只有一个，`WAKEFLOW_ALLOW_UNPINNED_NODE=1`，用于有意在别的版本上跑的整门；回执的 `environment.node` 照常记下实际的版本。`quick` 与 `artifact` 不拒绝，只在摘要的 `node` 字段（`running`、`pinned`、`matches`）与 stderr 的一行里说明。没有 `.nvmrc` 的目录不比对。

分级（CLAUDE.md Verification，§13.181）：第 0 级每次改完跑 `verify quick --changed`；第 1 级提交前再加 `impact report` 点名的套件与 `handoff`；改到 `src/foundation`、`src/kernel`、`src/contracts`、`tests/scenarios`、`tooling/testing`、层表 `tooling/architecture/layer-map.cjs`、`.dependency-cruiser.cjs`、`.github/` 或 Biome/`knip.ts`/tsconfig/`.nvmrc`/`package.json`/`package-lock.json` 时，以及受影响测试的选择给出 `fullGateRecommended` 时（第 14 节），`impact report` 给出第 2 级；1.4.2 起第 2 级完整门是要安排的事件（open-items D13，§13.276）：推送或发布之前跑、每个阶段至多一次，开跑之前树已冻结、便宜的检查已经绿了，在一次性检出里跑（`npm run gate:sandbox`，第 13 节）；绿门之后只改注释、空白、文档、agent 文本或耗时表的，不再过第二次门。`impact report` 的 `tier` 字段给出当前变更集的级别与理由；只有第 2 级的回执写回耗时表。agent-text 的改动经资源边选中制品测试（第 14 节），归第 1 级；`impact report` 的建议命令跟着级别走，只有第 2 级才列完整门（§13.204），列的是沙盒门 `npm run gate:sandbox`，排在 `wf handoff` 之后（第 23 节）。门在跑时不要再起任何编译、扫描或测试。

测试文件由官方 `node:test.run({files})` 接收既有耗时队列，保持每文件一个进程。Node 24 CLI会重新排序显式文件参数，因此本轮改用程序化入口；真实进程回归同时检查实际执行顺序与选择记录，终端和JSONL仍来自同一原生事件流。见[Node 24.19测试入口](https://nodejs.org/download/release/v24.19.0/docs/api/test.html#runoptions)。

并发度是文件 worker 数（`WAKEFLOW_TEST_CONCURRENCY`，缺省一 CPU 一 worker），是整次运行的预算。运行器把排好序的清单分成几条并行的“道”（§13.204）：预算不足 6 或清单里没有负载敏感文件时单道（CI 固定 2 worker，行为不变）；否则 `tests/scenarios/` 的场景链文件（§13.204 时两个，1.4.2 起只有 Claude Code 桌面会话一个）进链道、带 `loadSensitive` 标签的文件（含经夹具间接到达标签的，按静态导入闭包识别）进隔离道，两条道各用 2 个 worker 立即开始，此时机器上只有四个测试进程；其余文件等隔离道结束后以“预算减链道”的 worker 数开始。每条道是一次独立的 `node:test.run()`，事件合成一条流，终端与 `test-events.jsonl` 只有一份运行尾部，`test-selection.json` 记下道计划（`lanes`）；子进程看到的 `WAKEFLOW_TEST_CONCURRENCY` 是本道的并发度。8 CPU 上整门从单道 2 worker 的约 36 分钟降到约 18 分钟（§13.204 时）；那时的关键路径是两个场景链文件（各约 11 分钟，顺序推进）。今天只剩一个链文件，耗时表里约 207 秒（`90de134f` 上测得）；1.4.11 的两次沙盒门整门用时 11 分 44 秒（§13.353）与 10 分 49 秒（§13.354）。历史记录：单道 4 worker 曾出现准备阶段和慢场景超时、6 worker 出现初始化超时（§13.153），8 worker 下 hook 观察的大目录测试与 permission-mode 的 fresh 初始化超时（现已带标签进隔离道）。并发适用性必须随实际负载判断，不能仅凭一次通过就当作稳定上限；调整并发不改变用例、断言、fsync 或测试自己的超时，每轮结果分别保存。

每次创建一个私有 `.build/verification/run-…/` 目录，保存：

- `receipt.json`：运行档位、源码提交与输入指纹、锁文件/制品 manifest 摘要、运行器摘要、Node/平台、阶段命令和退出结果。
- 阶段 stdout/stderr：原始本地日志；回执记录相对引用、字节数和 SHA-256。
- `test-selection.json`：实际选择的源测试文件、编译入口摘要和并发度。
- `test-events.jsonl`：由 Node `TestsStream` 产生的封闭事件投影；保留文件级和总运行统计，不序列化 Error 对象或任意测试 stdout。

Node 对某些主动 abort 的文件级与汇总计数可能分类不同，因此两种统计都保留，不用终端输出推测取消数量。任何失败、取消、skip、todo、缺失必需结果或不完整事件流都不会得到绿色测试回执。运行器自身也有三道底线（§13.161）：Node 没有发出总汇总、汇总到的文件数与选中文件数不等、或执行了零个用例，都按失败退出；子进程不继承 `NODE_TEST_CONTEXT`，避免被外层 `node --test` 误当作子测试。

运行开始、结束分别读取验证输入指纹；源码提交或内容发生变化时，不给新字节背书。输入包含源代码、测试、tooling、assets、plugins、marketplace、`.github` 和根配置，忽略构建输出及独立文档/图谱。端点指纹不能排除期间修改后恢复，也不是抵抗同用户篡改的证明；需要更强隔离时应在独立受控检出运行。

quick 与 artifact 的每个阶段有 30 分钟外层期限，gate 阶段为 90 分钟（§13.204 时完整门单道 2 worker 约 36 分钟、分道 8 worker 约 18 分钟；1.4.11 的沙盒门约 11 分钟，§13.353、§13.354）；都不改变用例自己的超时。SIGINT/SIGTERM 会中止受管命令并结算回执；POSIX 使用独立进程组清理本次子进程。进程被直接 SIGKILL 等情况可能留下 `running` 回执，该记录不能当作通过。日志与事件属于私有材料，保留在被忽略目录，不应直接提交或自动上传。

| 退出码 | 含义 |
| --- | --- |
| 0 | 请求范围内的检查通过；doctor 的通过不代表原生激活 |
| 1 | 检查或命令失败 |
| 2 | 参数/输入不可用、必需证据不足或输入变化 |
| 130 | 验证被取消或外层超时 |

## 2. 导出耗时建议表

```sh
npm run --silent wf -- timings export --receipt .build/verification/run-EXAMPLE/receipt.json
```

将 `run-EXAMPLE` 换成实际回执目录。命令只接受完整通过的 gate 回执，并重验事件摘要、当前源码指纹和完整测试清单；quick、失败、中断、旧输入或被改过的证据都拒绝。

输出的 `table` 是 `tooling/testing/test-durations.json` 的候选内容，不会自动覆盖跟踪文件。数值采用 Node 文件级 summary 的毫秒数并向上取整，不包含 worker 启动时间；它只是排程提示。修改耗时表是新的仓库输入，不能继续把旧回执视作新输入的整门证明。

## 3. 环境与制品诊断

```sh
npm run --silent wf -- doctor env
npm run --silent wf -- doctor artifact --candidate plugins/codex-wakeflow
npm run --silent wf -- doctor artifact --candidate plugins/codex-wakeflow --installed "<installed-plugin-root>"
```

环境诊断核对本次 CLI 的 Node 与仓库引擎声明，探测 npm/Git 版本；不读取或推断聊天内的宿主运行环境。缺失或不支持的声明报告 unavailable。

制品诊断复用现有逐文件校验，区分目录缺失、内容损坏、版本不同、同版本不同字节和完全一致。版本不同导致候选比对不通过，不等于已安装目录损坏。输出不含传入的本机路径、环境变量值或任意异常消息。

源码对齐应使用 `verify artifact`；doctor 不重新构建，因此明确返回 `sourceAlignment: not-checked`。也不会自动读取宿主私有数据库推断当前选择、hook 信任或激活状态。

安装目录规则（原先写在 Controller 技能参考里，§13.161 移到这里）：新构建装进新的版本目录，旧目录为仍在运行的进程和恢复保留；同一版本号对应不同字节不是更新路径。本地 `install:check` 预检只读，不预留或激活目标；安装者发布新目录，不覆盖已有版本。正在服务的 MCP 在自己的 manifest 变化或不可用时拒绝变更操作，读取与 preview 仍可用。

## 4. 比较已有运行观察

```sh
npm run --silent wf -- doctor artifact --candidate plugins/codex-wakeflow --installed "<installed-plugin-root>" --runtime-report "<saved-status.json>"
```

输入接受单个已解码 `WakeflowStatus` 或带 `structuredContent` 的对应 MCP 返回。仅提取允许的运行摘要、磁盘关系和格式合格的观测时间，其他字段不进入诊断输出。

结果始终标注 `source: imported-report`、`verified: false`、`activation: unverified`。它可以显示“安装字节相同，但所给报告的运行摘要不同”，不能证明报告来源、实时性、项目归属或目标会话的 MCP 身份。即使文件自称 verified 或摘要完全一致，也不会提升为原生验证通过；提供这种报告的诊断在没有其他失败时返回 unavailable。

工作区只读诊断可另起一个已核验的生成制品观察进程：

```sh
npm run --silent wf -- doctor workspace --root "<workspace-root>" --candidate plugins/codex-wakeflow
```

该入口只调用 `wakeflow_status` 与 `wakeflow_verify`，按字段允许列表输出维护协议、活动工作数量、窗口运行身份缺口、hook 通道数量和逐门 verdict。保留两次实际观测时间、各自配置摘要与截断数量；配置不一致、观察被截断或门 unavailable 时，不给绿色整体结果。摘要不复制窗口/会话 ID、原始证据、路径或任意错误详情，不产生业务写入。

`source: new-generated-stdio-observer` 只证明这次新观察进程；宿主选用的安装仍为 `not-observed`，原生验收与窗口关联仍为 `unverified`。注册窗口的 `window-runtime-unverified` 不会被新进程的正确 manifest 抵消。该命令提供有界概览；需要保留明确选取的原始材料时使用§12的doctor collect。

## 5. 可丢弃实验环境与业务场景

```sh
npm run --silent wf -- lab create --dir "<new-disposable-root>" --candidate plugins/codex-wakeflow
npm run --silent wf -- lab inspect --id lab-EXAMPLE
npm run --silent wf -- lab run --id lab-EXAMPLE
npm run --silent wf -- lab dispose --id lab-EXAMPLE --preview
npm run --silent wf -- lab dispose --id lab-EXAMPLE --plan-digest sha256:EXAMPLE
```

将占位符换成实际输入和返回值。创建位置必须是**尚不存在**的目录，其父目录已存在、采用真实路径且不含链接；不能放在源码仓库或其他 Git 仓库内部。当前提供一个固定 `dual-product` 预设：外层可丢弃根中有 `Workspace/`、`Alpha/`、`Beta/`、`ledger/` 与独立制品副本 `Artifact/`。前者包含 Design、Test 支持面。三个合成 Git 仓库有初始提交；没有真实产品或用户数据，也没有宿主聊天绑定。

本预设的外层可丢弃根是资源容器，**实际 Wakeflow 工作区根为其中的 `Workspace/`**。原生聊天应归属包含 `wakeflow.config.json` 的这个工作区项目，角色执行根则取宿主 profile 返回的配置位置；不得把资源容器或 Design/Test 目录误当成项目根。对于现有工作区，按其实际配置根匹配项目。本命令只建立文件，不登记任何项目，不创建聊天。

候选先通过已有逐文件制品校验，再复制到源码仓库之外；副本再次验摘要，使用当前 Node 和官方 SDK 启动 `mcp/server.mjs`。初始化执行 preview / planDigest / apply，配置和 ledger 不由脚本手写。回执标记 `synthetic`、`generated-stdio`、生产默认 `fsync`；创建成功不代表业务验收或原生宿主已激活。

`lab run --id` 运行只读 `readiness`：新 MCP 进程的制品摘要、idle 状态、工作区 verify、reconcile 零步与 no-op、pod 创建预览，以及整棵环境树无持久文件变化（用量记录的月文件除外，见下面清单的那一段）。它不发布需求、不发送消息、不完成 Demand，也不合成 hook。可以对同一未修改测试区反复执行，每次保留独立回执。

业务实验使用新的目录，不能携带已有 `--id`：

```sh
npm run --silent wf -- lab run --scenario single-product --dir "<new-single-root>" --candidate plugins/codex-wakeflow
npm run --silent wf -- lab run --scenario dual-product --dir "<new-dual-root>" --candidate plugins/codex-wakeflow
npm run --silent wf -- lab run --scenario worktree --dir "<new-worktree-root>" --candidate plugins/claude-code-wakeflow
npm run --silent wf -- lab run --scenario judgment --dir "<new-judgment-root>" --candidate plugins/claude-code-wakeflow
```

| 场景 | 实际执行范围 |
| --- | --- |
| single-product | 一个合成产品、需求发布与认领、任务/投递/证据/回传/Controller 独立复算、完成归档和恢复幂等 |
| dual-product | 两个合成产品各自完成实现，再由独立 Test 合同执行两个步骤、生成各自证据并接受归档；接受与完成的返回、归档页的验收条目表都说每条验收由带证据的测试步骤成立、没有需要使用者看的 |
| worktree | 两个真实 Git 产品 worktree 中执行双产品与 Test 链；归档后两阶段关闭 pod，退役合成绑定，移除已核对的本次输出，再以非 force Git 命令回收检出和临时分支 |
| judgment | 1.4.8 的判断事实：一个 controller-only 的 Demand，需求带"可由 Controller 直接决定的事项"与"默认与假设"。Alpha 的目标升级并记下使用者的决定、搁置等使用者回答（进度页列出这个问题）、带着回答并依 `cd-1` 接受一条不成立的验收；Beta 的目标报告"没跑"、十个提交（首个改 501 条路径）、一条投递之外的 prompt，被接受时只绑着 Alpha 的提交记录、没有检查点名它、没有凭据。逐字核对两次接受的 `acceptance`、完成与恢复的 `attention`（五行）、归档页的需要你看的、验收条目表、问过你的事（两种形状）、改了什么与任务包之外的指示 |

门里不跑这些实验：原先每宿主跑 single-product 的两个文件在 1.4.2 的验证瘦身里删掉了（open-items D13）；`tests/tooling/lab/workflow-matrix.manual.ts` 在 `npm run smoke:artifacts` 里跑五个实验——dual-product 与 worktree 各两个宿主（§13.206 D2），judgment 只在 Claude Code 上（它验的是记录与页面，不是宿主）——两个同时，`smoke:candidate` 不跑它们（§13.313）。real-environment 的 Demand 要求每条验收都有测试步骤，有步骤的验收不再由实现锚点替它说话，所以 judgment 走的矛盾到不了完成的返回：测试步骤由 dual-product 走。合成的宿主观察从制品里读宿主的数据模块（`lib/hosts/<host>/<host>-host-data.js`，取宿主缺省传输的资源 profile；`tooling/lab/synthetic-host.ts`），两个宿主同一种读法，读不到是 `lab-host-profile-unavailable`。四个场景都是固定算术夹具，产品代码由场景写入并由实际 Node 子进程执行（judgment 另在 Beta 里写文档页与笔记并真的提交）；Controller 复算结果、核对证据字节后才在夹具中记录决定，只有 judgment 有意不核 Beta 的锚点，留下要页面显示的矛盾。它们不接受用户产品任务，不是通用自动 Controller。宿主身份、投递和结束观察由生成制品的 hook 入口合成，明确记录 `synthetic-generated-hooks`；没有创建原生聊天、tmux pane 或实际发送消息。实际原生验收始终 `unverified`。

每次业务实验完成前先保留严格 verify 的 `window-runtime-unverified` 结果，验证合成 hook 没有被升级为原生 MCP 关联；之后退役本次合成绑定，再要求清理后的工作区完整 verify 通过。前后两次检查不能混成“真实窗口全部通过”。

实验在新目录创建阶段一次运行，生成 MCP 进程确已退出后才固定资源清单。清单必须同时有匹配摘要的最终成功回执才能用于检查、续读或清理；如果最后回执发布失败，已经写出的中间清单也不能取得处置权限。失败或取消不产生可自动处置的授权，也不支持在原目录续跑或重扫收编；需要检查现场后在另一个新目录重做。成功结果返回的 lab ID 可使用同一 inspect、只读 readiness 与 preview/digest 清理。原生宿主的试验环境应另外建立，不能把外部 Agent 的写入纳入已冻结 lab 清单。

`.build/labs/lab-…/` 是私有运行证据目录，包含创建回执、资源清单、每次场景结果及清理回执。清单记录本次根的文件系统身份、相对路径、模式和内容摘要，配置摘要、Git HEAD / 分支 / worktree / status、制品版本与摘要。运行回执还保存工具模块摘要和 Node/平台。清单与创建回执包含本机路径；不要直接提交或上传。场景工具结果只保留公开结构化输出，MCP 错误只提取有界错误类别，不复制任意 stderr 或异常消息。

每次检查、运行和清理先验证完整清单，包含 `.git` 和制品内容。新增或缺失文件/空目录、HEAD 或分支变化、同字节文件替换、权限漂移、符号链接、硬链接与挂载越界都会拒绝。`inspect` 只读；它检查环境归属与 Git 事实，业务健康检查由 `run` 中的公共工具负责。清单比对只有一处不看：工作区用量记录的月文件（`Workspace/.wakeflow-local/runtime/hosts/<host>/observations/usage/calls-<YYYY-MM>.jsonl`，第 31 节）。制品里的服务给每次工具调用往里追加一行，readiness 自己的五次调用也不例外，所以跑过业务场景的 lab 上它会变长，跨月还会多出一份；比对时两边都把这些月文件放在一边，清理时把在场的月文件连同用量目录一起删掉。用量目录里别的东西、别处同名的文件照旧算漂移（`tooling/lab/inventory.ts`）。

清理分两步：preview 返回绑定资源清单的摘要；apply 要求该摘要仍匹配并重新检查环境。删除逐文件、逐目录执行，不使用递归删除吞掉后来加入的文件；回执保留在环境之外。预览与拒绝不会修改测试区，但操作互斥会短暂写入私有报告目录。

场景失败或取消保留现场。stdio 连接的所有关闭请求共用一次等待，只有观察到实际关闭才结算；关闭无法核验时报告 `lab-mcp-shutdown-unverified` 并保留操作锁。创建未完成时不建立可自动清理的最终所有权清单，需要人工检查。删除中途失败会明确记录部分清理，不冒充完成。互斥锁只协调这些命令；不自动抢占遗留锁，不按 PID、目录前缀或年龄批量清理。锁已存在时命令以 `lab-operation-in-progress-or-interrupted` 拒绝（§13.161）：确认没有别的 lab 命令在跑后，手动删除该 lab 私有目录里的 `operation.lock` 再重试。成功结果不会被释放异常覆盖：释放失败另存为同目录的 `lock-anomaly-<uuid>.json`，操作失败时释放异常只记录不抛出。运行器模块摘要在首次需要时计算，缺失的编译模块只影响用到它的命令。使用环境时应停止其他写入，清单与逐项检查不是对抗同用户恶意竞争或篡改的安全隔离机制。

## 6. 固定故障回归矩阵

```sh
npm run --silent wf -- fault list
npm run --silent wf -- fault run --suite locks --concurrency 2
npm run --silent wf -- fault run --suite all --concurrency 2
```

| 测试族 | 当前选取 |
| --- | --- |
| locks | 内核咨询锁（ADR-0033）、读写许可和 workspace operation scope；持有者进程退出之后不留下要清理的东西 |
| recovery | 原子文件候选恢复、真实子进程追加中断、prepared maintenance 恢复 |
| privacy | 文本词法与白名单、公共需求预览的诊断截断和隐私隐藏 |
| delivery | 投递与评审决定、含非空 Git 对象的回调提示 |
| file-boundaries | 稳定文件/目录读取、严格文本字节边界 |

`fault list` 输出精确源文件清单和测试技术。`fault run` 委托 `verify quick`，保留静态门与所选文件、输入指纹、阶段日志和实际 Node 事件；没有自动重试，也没有扩大公共 MCP 的故障注入权限。它组织回归，不改变原断言、超时或持久化档位；功能夹具中的 `none` 与底层真实 fsync/进程试验仍按各测试原合同区分，不能把整个矩阵说成耐久性或真实权限验收。

privacy 组增加了基于 fast-check 的定向命令模型：添加合成凭证、CSI 格式、未知控制字符、扩展路径白名单、越界路径、未知 UUID 前缀和重置。模型只记住引入过哪类风险，不复制生产扫描器的正则或位置算法。默认 seed 为 `20261003`，200 条序列，每条最多 24 步；这是纯函数性质检查，不是崩溃或 fsync 试验。

```sh
WAKEFLOW_MODEL_SEED=123 WAKEFLOW_MODEL_RUNS=1000 npm run wf -- fault run --suite privacy --concurrency 2
```

运行次数范围为 1–1000，seed 为有符号 32 位整数；模型选项进入 verify 回执。失败时原始阶段日志保留 fast-check 的 seed、path、replayPath 与缩减样本，可通过 `WAKEFLOW_MODEL_PATH`、`WAKEFLOW_MODEL_REPLAY_PATH` 配合原 seed 重放。仅在需要重放时传入失败日志中的值，不从另一个模型借用。其他业务序列的生成试验仍待按收益增加。

自 2026-10-14（gate-log §13.169）起，模型与性质测试失败时把反例写成 `.build/model/<名字>.json`。写它的是 `tests/support/model-counterexample.ts` 的 `persistModelCounterexample`，1.4.12 T0a 起收 `fc.check` 的运行结果：名字、seed、配置的次数、fast-check 的 path、缩减次数与缩减后的反例文本，不含环境变量或本机路径，不再从失败文本里取。具名的性质经 `tests/support/property.ts` 的 `assertProperty` 运行，失败消息里有回放的一行：`WAKEFLOW_MODEL_ONLY=<名字> WAKEFLOW_MODEL_SEED=<seed> WAKEFLOW_MODEL_PATH=<path> npm run test:typescript:focused -- <测试文件>`。`WAKEFLOW_MODEL_PATH` 只对 `WAKEFLOW_MODEL_ONLY` 点名的那一条性质生效；点名了一条性质时，有状态的模型（privacy）与回执都不带这个 path，回执改记下那个名字（`modelTests.only`），看得出这是一次聚焦的运行。回放有状态的模型时不设 `WAKEFLOW_MODEL_ONLY`，照旧用 `WAKEFLOW_MODEL_PATH` 与 `WAKEFLOW_MODEL_REPLAY_PATH`。`WAKEFLOW_MODEL_SCALE`（1–1000，缺省 1）把每条性质声明的次数放大，只给本地探索；回执的 `modelTests` 记下 seed、次数、倍数、点名的性质与回放请求。门的种子固定为缺省的 `20261003`，有状态模型的次数是缺省的 200：CI 不设任何 `WAKEFLOW_MODEL_*`；`wf verify gate` 在种子或次数不是缺省值、倍数不是 1，或设了 `WAKEFLOW_MODEL_ONLY`、`WAKEFLOW_MODEL_PATH`、`WAKEFLOW_MODEL_REPLAY_PATH` 时拒绝启动（`model-options-not-standard`，说出设了的变量；与没钉住的 Node 同一处、同一种拒绝），因为整门的回执代表标准的一次运行，`wf timings apply` 读它。换种子的探索在阶段末尾本地做：`WAKEFLOW_MODEL_SEED=<种子> [WAKEFLOW_MODEL_SCALE=<倍数>] npm run test:typescript:focused -- <文件>`。远端失败时 `.build/model/*.json` 仍随摘要上传，按文件里的 seed 与 path 在本地回放。[fast-check 模型与重放](https://fast-check.dev/docs/advanced/model-based-testing/)

## 7. 原生项目聊天行动单与回执一致性

```sh
npm run --silent wf -- live plan --root "<workspace-root>" --candidate plugins/codex-wakeflow --projects "<saved-list-projects.json>" --host-id local
npm run --silent wf -- live attempt --id live-EXAMPLE --window window-EXAMPLE
npm run --silent wf -- live verify --id live-EXAMPLE --evidence "<collected-evidence.json>"
```

此批场景为 `project-bootstrap`：消费宿主 profile 已声明的 project/local、主工作区启动能力，当前对应 Codex；Claude 与产品 worktree 场景明确返回不支持，继续使用各自已有 helper / pod 流程。脚本不另写一套宿主启动规则、不调用 `codex exec`、不创建项目或聊天、不发送消息或信任 hooks。

`plan` 输入的项目文件可以是 `list_projects` 的完整 MCP 文本/结构化返回或解码对象。只按准确的工作区规范路径、hostId、local 项目类型匹配，要求恰好一个；标题相同、子目录项目、错误宿主和多重匹配都不能代替。项目清单是导入材料，Agent 在执行前仍应在实际宿主中确认它。

候选制品逐文件核验后，新 stdio 进程通过 status 和 binding inspect 读取当前窗口、绑定、claim 与 profile 的启动说明。规划前后比较配置字节和制品摘要；不更改业务文件。行动单与空证据模板存入 `.build/live/live-…/`，内容含私有根路径，不用于 CI 上传。稳定输入得到同一个计划标识；已经绑定的窗口只对账，不用这个工具替换或重复创建。

执行顺序：

1. 读取行动单中的 `project`、各窗口的 `instruction` 与现行角色技能；人类和宿主授权沿用真实会话规则，计划本身不授予授权。
2. 对已有绑定，找到既有宿主句柄并回读。对未绑定窗口，在实际宿主调用之前执行 `live attempt`，它会再读当前配置、制品、绑定和 claim，随后用独占创建及 fsync 留下尝试记录。
3. Agent 在已有授权范围内使用 profile 给出的正式宿主入口，把实际项目 ID 放入 target，保留创建请求和完整返回。`clientThreadId` 不能代替 ready `threadId`。不在这里由脚本代发初始或后续消息。
4. 观察真实 SessionStart、角色执行目录和 MCP 返回，按 Wakeflow 的既有注册协议完成 binding；业务验收仍由既有 review 工具负责。
5. 收集下表的观察，调用 `live verify` 核对字段一致性。出现缺失或含混创建返回时，先回读宿主并对账，不再次调用创建工具。

尝试键跨重复规划、标题和候选变化保持稳定；重复、部分或未知记录不会自动删除或放行重试。窗口绑定状态变化会改变计划摘要：`verify` 遇到计划摘要不同的尝试记录时把它们列在 `supersededAttempts`（在旧计划下准备过），不再因此退出 2（§13.161）。记录只证明“准备调用”，不证明已调用或已落地；它只约束遵循此维护流程的操作，不能阻止外部参与者绕开流程。脚本不拥有第二套 Demand 状态，也不代替宿主权限。

证据文档顶层为 `{ kind: "WakeflowLiveEvidence", schemaVersion: 1, planDigest, records: [...] }`。每个 record 对应一个 windowId，并带 `observedAt` 与 `declaredSource`（synthetic、host-tool-return、manual 或 imported）。下表是核验所需的观察投影，原始返回留在私有证据中；这些字段不是新的 Wakeflow 公共协议：

| 字段 | 必需关联 |
| --- | --- |
| creation（未绑定窗口） | 原创建 request.target 与 result 的 ready threadId、hostId；支持完整 MCP 包装；pending 不算 ready |
| membership | threadId、hostId、projectId、projectRoot，source 为 host-readback 或 user-ui-confirmation |
| sessionStart | threadId、cwd、event 为 SessionStart、观察器 artifactManifestDigest |
| execution | 同一 threadId 下真实 `pwd` 得到的 cwd；必须是该角色执行根 |
| binding | 公共 binding inspect 返回，核对 windowId、宿主、绑定标识与摘要、launchIntentDigest |
| runtime | threadId 及对应 status 返回，核对 runtime manifest 和磁盘关系 |

每个窗口只能有一条 record，角色不能复用同一个线程。报告保留观察声明时间、声明来源及 UI/宿主回读的区别，但所有文件输入的实际来源一律为 `imported-unverified`；自称 verified 无效。字段一致时 `consistency: passed`，整体仍是 `unavailable` / 退出 2；矛盾则 failed / 退出 1。窗口到 MCP 的可信关联仍为 unverified，不能把一次脚本观察器、人工 JSON 或 UI 确认提升为原生业务验收。

工作区/项目和检出的选择遵循宿主边界，具体工具参数以当前宿主工具及 Wakeflow profile 为准；官方文档同样把执行宿主、workspace 与 worktree 作为不同选择。[OpenAI 执行上下文说明](https://developers.openai.com/blog/mastering-codex-remote-for-engineering)

## 8. CI 与可分享验证摘要

`.github/workflows/verify.yml` 为 pull request、`main` 与 `dev/**` 分支的 push 和手动触发分别在 macOS 15 上运行 `gate` 与 `artifact`（2026-11-15 起只跑受支持的平台，ADR-0021 的补记；此前还有 Ubuntu 24.04），开发用的 Node 版本由各作业读 `.nvmrc`（`node-version-file`；open-items D14），npm 按 `package.json` 的 `packageManager` 安装（工作流里不写 npm 的版本号；`packageManager` 跟着钉住的 Node 自带的那一版走，钉住的版本一动它跟着动），2 个测试 worker；钉住的版本在 26 上，运行时的范围是两段，24 那一段只为 Codex 桌面应用自带的 Node 留着（下界 24.22.3，1.4.7；ADR-0021 的补记），所以 `gate` 另有一条腿跑在 24 那一段的下界上（矩阵 `include` 里唯一写着版本号的那一项，带 `WAKEFLOW_ALLOW_UNPINNED_NODE=1`；`artifact` 与 `handoff` 只在钉住的版本上），那个版本号由 `ci-workflow.test.ts` 钉在运行时范围 `engines.node` 最低那一段的下界上，同一个测试还核对钉住的版本落在范围的某一段里；开发分支的推送也跑，是为了远端的门能先在一个提交上变绿、`main` 再快进到它（要不要以此为前提是使用者的分支规则，工作流不替他定）；另有一个 `handoff` 作业运行 `wf handoff`（完整历史检出，§15 的只读交接检查）。模型测试的种子是固定的缺省值（工作流不设 `WAKEFLOW_MODEL_*`，1.4.12 T0a），反例文件 `.build/model/*.json` 随摘要上传（§6）。矩阵不隐藏失败；被后续提交取代的 pull request 运行会被取消，每次 push 都保留完整记录，`verify` 作业外层期限 120 分钟（§13.161），`handoff` 作业 30 分钟。`v*` tag 的推送只跑 `release` 作业（发布一致性检查，要求这个提交在 `origin/main` 上、远端的门是绿的；20 分钟，open-items C12），`verify` 与 `handoff` 不在 tag 上跑。workflow 只给 contents: read（`release` 作业另有 actions: read，用来读远端门的结果），不保留 checkout 凭证；不调用原生聊天、发布或安装缓存操作。

三个 Action 固定完整 Git 提交，版本来源为 [checkout v7.0.1](https://github.com/actions/checkout/releases/tag/v7.0.1)、[setup-node v7.0.0](https://github.com/actions/setup-node/releases/tag/v7.0.0)、[upload-artifact v7.0.1](https://github.com/actions/upload-artifact/releases/tag/v7.0.1)。本地保存配置和静态验证不等于 GitHub 上已经运行成功；提交、推送与远端执行仍需分别完成。Windows 尚不纳入完整门矩阵，不通过 skip 将其说成支持。

```sh
npm run --silent wf -- ci export --summary "<verify-stdout-summary.json>"
npm run --silent wf -- ci verify --bundle "<exported-report-directory>"
```

export 仅接受标准验证 summary 指向的私有回执，重验测试事件摘要和统计，检查完整通过所需阶段、退出码与输入一致性；完整与否按回执记下的事实判定：gate 一个阶段加通过的测试记录，artifact 两个阶段，quick 六个静态阶段加聚焦测试，而 `verify quick --changed` 选中零个测试的回执（`selection.tests` 为空）以六个静态阶段、无测试记录为完整，照常导出（open-items W35）。输出 `.build/ci/report-…/report.json` 和 `manifest.json`，只包含允许的版本/平台、时间、状态、摘要、计数、受限相对测试文件名、失败的用例，以及模型 seed/次数。失败的用例在 `tests.failedCases`（open-items D30）：`total` 是事件里 `passed: false` 的用例全数（子测试失败而失败的父测试也算；运行器给每个测试文件记的那一条以编译后的路径为名，它是文件不是用例，不算），`cases` 至多 20 条 `{file, name}`，`file` 是声明那个用例的模块（多是 `*.test.ts`；场景链的用例声明在 `tests/scenarios/` 的 `.chain.ts` 里），按文件再按名字排序，名字截到 200 个字符；名字命中第 15 节私有内容检查的模式（当前用户的家目录路径、`/private/tmp/claude-`、`/tmp/claude-`、`/var/folders/` 这几个临时目录前缀、凭证样式）时换成固定的 `(name withheld)`——只认这些模式，不保证认出任何一种路径。`tests` 在时 `failedCases` 就在，绿的运行是 `total: 0` 与空列表；没有测试记录的运行（选中零个测试的 quick、artifact）`tests` 是 null。在登记任何用例之前就失败的文件不留下用例；运行器连它的文件汇总也没发出时，它在报告里哪儿都没有名字（`files` 里没有它，`complete: false`），只有整次运行的计数显出失败。这个字段加在 `schemaVersion: 1` 下：`ci verify` 只读种类、版本、来源与状态，有没有它都一样校验。原始命令、报错文字、堆栈、标准输出与标准错误、日志、聊天句柄和任意环境字段不会被复制。失败结果也可导出，导出成功与验证通过是两个字段。远端一条腿红了时，`gh run download <run-id>` 把那次运行的每个产物下载进以产物名（`verification-<os>-<profile>-node-<node>`）命名的目录，报告在 `<产物名>/ci/report-<id>/report.json`，读其中的 `tests.failedCases`；加 `--name <产物名>` 只取一条腿时，gh 把它直接解压到当前目录，报告在 `ci/report-<id>/report.json`。

CI 即使失败也尝试导出，但只上传这两种文件，保留 14 天；原始 verification / live / lab 目录不上传。下载后用 `ci verify` 硬校验文件集合和 SHA-256，字节不符直接非零退出。摘要证明字节一致，不证明执行者或来源；bundle 校验始终注明 origin unverified，不能转成发布认证或原生通过。独立图谱仍维持自己的严格检查，本次没有把图谱接进根构建依赖。

## 9. 当前边界

尚不提供自动读取宿主选中版本、自动收集实时hook通道、无源码安装用户的独立doctor、完整原生投递/回传/worktree自动执行与验收。§12已提供维护者明确选取文件的只读故障包；它不是通用现场收集器。工作区 doctor 已能通过新 stdio 进程汇总现有 status/verify；业务 lab 已覆盖固定合成场景。已有宿主工具继续负责原生操作；live 仍只覆盖项目聊天建立与对账的辅助流程。

以下几段是 2026-10 第一到第五批（§13.153–§13.159）的记录，平台、版本与数字都以当时为准；今天只支持 macOS（ADR-0021），开发用的 Node 见 `.nvmrc`。

本批在 macOS / Node 24.19 环境验证。Windows 的权限位表示与进程树终止分支尚未实机验证；不据此声明跨平台原生支持。没有修改插件版本或安装缓存，运行时及生成制品内容保持不变。

第一批验证结果见开发日志 §13.153；第二批见 §13.154，最终 4 worker 完整门 1274 项、270 份文件、二十场景及双宿主制品 smoke 通过；中断回执与关闭竞态修前失败证据分别保留。当时发现独立图谱 5 页来源漂移，后续补审见下文。

第三批见 §13.155：最终完整门 1280 项、273 份文件、二十场景和双宿主 smoke 通过；已有测试区只读对账、两进程尝试互斥、伪造来源拒绝、模型复验及实际摘要破坏检查通过。GitHub workflow 尚未远端执行，真实多窗口业务与 worktree 不因此获得通过结论。

图谱补审见 §13.156：完整复核 20 个新增工具与 1 个修改过的运行器，修正原 5 页漂移并新增 3 页、5 张维护工具图。105 张图实际浏览器渲染和独立图谱全门通过；本轮仅改变文档与图谱支持代码，根代码输入仍匹配第三批已完成的 1280 项门和双宿主 smoke，未将旧执行改记为新执行。阅读入口见[维护工具图谱](../../wakeflow-architecture-atlas/maps/17-artifacts-and-contracts/README.md)，证据与未闭合场景见[验证来源](../../wakeflow-architecture-atlas/plans/review-2026-10-03-maintainer-tools/validation-provenance.md)。

第四批见 §13.157：固定业务场景、封存回执/同字节替换保护、工作区诊断和真实派发顺序已实现；最终4 worker完整门1297项、276文件及双宿主smoke通过。两次旧派发接线的整门中断记录保留。后续 §13.158 已完成唯一外层项目下10聊天的main/worktree业务与资源回收；列表回读、窗口运行关联和回调hook的限制单独保留，不由清理后健康检查补足。

第五批见 §13.159：本页 §10–11 的测试捕获与导入回执已实现（§10 的测试捕获 1.4.12 删除，§11 的回执留着）；16项聚焦和22项隔离历史材料检查通过。保留4 worker首轮失败/中断后，2 worker完整门1313项、279文件及双宿主smoke通过。并发敏感边界保留，未改运行时或缓存。

## 10. 冻结测试记录输入并执行单个步骤（已删除）

`wf capture prepare/run/inspect` 在 1.4.12 删除（路线图裁决 6）：它冻结导入的测试合同、执行单个步骤，调研没有找到它近期被用过的记录。它读写记录的那一段（钉住节点的读取、只建不改的写入、严格 JSON 与规范摘要）留在 `tooling/verification/record-io.ts`，由第 11 节的 `live receipt` 与第 12 节的 `doctor collect/inspect/export` 共用；错误码仍以 `capture-` 开头。节号保留，后面各节不改号。

## 11. 保存原生动作回执及准确的摘要约定

```sh
npm run --silent wf -- live receipt --request host-request.json --input host-return.json
```

输入分别是实际调用请求与完整工具返回的JSON文件；不要只提取 `structuredContent`，也不要把模拟返回标为真实宿主。命令逐字节保存两份输入到私有 `.build/live/receipts/`，并分别给出原始文件摘要和 `sha256(UTF-8 JSON.stringify(parsed complete tool return))` 摘要。后者保持解析后的属性顺序。调用方若约定按完整返回对象序列化取摘要，可选后者；若引用实际保存文件，则选前者。运行时的evidenceDigest本身不强制这两者中的某一种，记录时必须明确约定，不能混用。

它只记录所给数据：`recordedAt` 是本地记录时间，`reportedIsError` 只是输入声明，退出码0表示记录完成。即使输入自称verified或isError=false，也不会转成hostEffect成功、发送已落地或native acceptance通过。实际发送、落地判定、归档回读与人类UI确认仍分别保留并由原所有者处理。

这些记录可能包含私有prompt、路径、句柄或输出，不能直接当分享报告或CI摘要。原始字节不做静默脱敏；需要进入受管证据时仍走既有的privacy preview/apply与人工内容审查。

## 12. 保存只读故障包并导出独立摘要

```sh
npm run --silent wf -- doctor collect --root WORKSPACE --candidate ARTIFACT_DIR --files Test/observer.log .wakeflow-local/runtime/selected-record.json
npm run --silent wf -- doctor inspect --id diagnostic-UUID
npm run --silent wf -- doctor export --id diagnostic-UUID
npm run --silent wf -- doctor inspect --input .build/diagnostics/exports/summary-UUID.json
```

`diagnostic-UUID`使用collect返回的id，摘要路径使用export返回的file。将示例路径换成明确需要的文件；`--files`可省略。collect自动选取`wakeflow.config.json`和候选的`artifact-manifest.json`，其余仅接受工作区内的相对文件路径。最多32份额外文件，每份不超过4MiB，源副本总量不超过32MiB；观察记录另限8MiB。目录、符号链接、硬链接、越界路径、重复配置项和未知参数均不被当作可复制文件。附件复制不递归扫描或自动发现文件；status/verify内部仍沿用各自的只读检查和遍历规则。工具不自动读取宿主私有数据库、整个transcript、环境变量或任意stderr。

原始配置和附加文件逐字节保存，包括无效UTF8、损坏JSON和原始换行；它们不会为了便于分析而被改写。记录保存在源码仓库私有的`.build/diagnostics/bundles/`，必须位于被观察工作区之外。目录和文件以0700/0600创建，原路径、节点身份和私有内容只留在这里。不要把整个私有目录当分享包。

工作区探测仍复用既有status/verify，只启动一个新的生成stdio观察器。`probe.json`保存SDK结果的投影及部分失败记录，**不是原始传输字节或某个原生聊天的回执**。在后续观察失败时，已经核验过的候选清单信息仍保留；它不证明该原生聊天已加载候选。真实hook/宿主日志只能按明确文件选取，未选中的材料保持未采集。

| 操作或字段 | 能说明什么 | 不能说明什么 |
| --- | --- | --- |
| collect的status / exitCode | 本次诊断通过0、失败1、不可用2或中断130；选定材料缺失或变化时不能整体通过 | 已修复工作区、已激活插件或可以自动重启 |
| bundleSealed | 请求、记录、副本和最后seal已形成可复验包；失败诊断也可以封存 | 所有源文件都读取成功、工作区健康 |
| collection.coherent | 选定文件的前后节点/字节观察一致，且探测记录没有因预算被略去 | 全树事务快照，或期间从未发生又恢复的变化 |
| inspect的matched / exitCode 0 | 私有包或公开摘要的文件、格式、摘要及声明之间一致 | 诊断通过、来源已认证或原生验收通过；另看diagnosisStatus |
| export的exported | 生成一个独立的受限JSON文件 | 自动上传、授权分享原始材料或认证宿主效果 |

每次采集创建新目录，原包不覆盖。部分写入、缺失seal、未知成员、副本字节被改动和不一致的调用序列会阻止离线复验或导出；工具不会补写成功或自动清理它们。原工作区和候选之后被移除，也不影响完整私有包的离线核验。

分享摘要从字段和值类别的允许列表重建，不复制任意错误code、版本后缀、owner、窗口标识、路径或文件内容。未知门名归为`other`，细节留私有包；保留门状态、计数、候选摘要、两次观察时刻及明确的未验证来源。成功诊断还必须包含两次成功调用、候选信息和完整观察时间；重算自校验摘要不能让相互矛盾的字段组合通过。摘要没有签名，始终是`unverified-local-record`。

候选宿主必须由维护者按实际场景选择：Claude观察器用于按Codex初始化的环境时，宿主资产/布局可能正常地报告不匹配。不能据此自动改写配置。在私有树中，额外普通文件本身也未必是故障；明确的0600→0644权限漂移由运行时私有模式普查报告，采集器不调用收敛或修复。

本入口需要开发仓库，仍不解决无源码安装诊断、宿主选择和窗口MCP可信关联。耗时表当时采用上一批完整门测得的279文件数据（今天的表由 `wf timings apply` 从最近一次完整门写回，第 22 节）；它只调整派发顺序，新测试仍按未知项优先，所有用例、断言、fsync和超时保持原设置。

第六批结果见§13.160（2026-10 的记录）：19项quick、两种宿主的真实CLI正反场景、最终1326项完整门及双宿主smoke通过。2 worker已跑完测试但触达外层预算的回执保留；3 worker在原预算内完成整门。并发选择仍需依据负载，不能把一次通过当作稳定上限。

## 13. 构建锁

```sh
npm run locked -- npm test
npm run locked -- npm run test:typescript:focused -- tests/kernel
npm run locked -- npm run build:artifacts:committed
```

所有会编译进 `.build/` 或改写 `plugins/` 的命令都应持有同一把仓库构建锁：两个 `tsc -b` 写同一个输出目录，或一次聚焦编译落在正在读 `.build/` 的完整门中间，都会产生混合字节与偶发失败（§13.161）。声明是 `mkdir .build/locks/build.lock`，目录内的 `owner.json` 写明 pid、令牌、命令和开始时间；持有者进程已退出的声明视为陈旧，由等待者回收：先在目录里独占创建 `reclaim` 标记，重读目录身份与 owner 仍与刚才的观察一致才把目录改名后删除，所以两个等待者读到同一个死 owner 时不会互删对方刚建立的活锁，标记已存在就等别人回收完（open-items W24）；没有 `owner.json` 的目录 10 秒内当作声明者正在写 owner 等待，超过 10 秒才按同样方式回收，写 owner 失败的声明者立刻撤掉自己的目录（W25）；回收者恰在建好标记之后、删除之前被杀时标记会留下，所有等待者都把它当作回收进行中直到预算用完，确认没有回收者在跑后手动删除 `.build/locks/build.lock`。活着的持有者则等待，每 30 秒在 stderr 报告一次，`WAKEFLOW_BUILD_LOCK_TIMEOUT_SECONDS`（缺省 3600）用完后以 75 退出。被包装的命令继承 `WAKEFLOW_BUILD_LOCK_TOKEN`，同令牌的嵌套调用直接重入。`wf verify` 与 `wf handoff` 的 `build:check` 自带这把锁，所以 `npm run wf -- verify gate` 不必再包一层；`npm run wf` 本身先编译 tooling 的那一步仍在锁外，它只写 `.build/tooling`，并且是增量的。PID 复用只会让等待变长，不会让两个写者同时进入；这不是跨仓库或跨机器的锁。

### 沙盒门

```sh
npm run gate:sandbox            # 对 HEAD
npm run gate:sandbox -- <提交>
```

完整门不在开发工作树里跑（open-items D13）。`tooling/sandbox-gate.mjs` 对一个提交在开发工作树旁边开一个临时的独立检出（`git worktree`，只含已提交的文件，自己的 `.build/` 与构建锁），用写时复制克隆这里的 `node_modules`（约一秒，不占额外磁盘），在里面以较低的优先级跑普通的 `wf verify gate`。放到后台启动，开发工作树照常改、照常跑快速核对；其间不要再跑别的重测试，门里怕机器忙的测试仍然共用这台机器。凭据对应的是那个提交，运行目录拷到 `.build/sandbox-gate/<提交>/`。通过的运行删掉它的检出，失败的留着供查看并打印位置。

沙盒门在建检出之前先拿正在运行的 Node 与那个提交里的 `.nvmrc` 比对（第 1 节的规则，open-items D14）：不同就以退出码 2 停下，什么都不建；`WAKEFLOW_ALLOW_UNPINNED_NODE=1` 放行，并原样传给检出里的 `wf verify gate`，后者再比一次。脚本不经编译，这条规则在 `tooling/sandbox-gate.mjs` 里自己实现一遍。

## 14. 受影响测试与聚焦选择

```sh
npm run test:typescript:focused -- tests/kernel tests/capabilities/tasking/decide.test.ts
npm run test:typescript:focused -- --changed
npm run test:typescript:focused -- --changed --since HEAD~1
npm run --silent wf -- impact tests [--since REF]
npm run --silent wf -- verify quick --changed [--since REF]
```

聚焦值可以是 `tests/` 下的当前测试文件或目录（展开为其中全部测试源）；写错的路径在错误里点名。`--changed` 由 Git 变更集（`git diff --name-only <since>` 加未跟踪文件）沿 `src/**`、`tooling/**` 与 `tests/**` 的静态相对导入反向传播，落到 `.test.ts` 的入选，`reasons` 记录每个测试的第一条来源。它是开发时的聚焦建议，不是完整门：Schema 与生成合同、工具链输入（package/`.nvmrc`/tsconfig/biome/knip）、架构规则、测试运行器（含 impacted-tests）与耗时表的改动，或超过 80 个文件的选择集，都给出 `fullGateRecommended` 和原因；动态装配与 Schema `$ref` 不在静态图里。`assets/agent-text/` 不在导入图里，但有声明的资源边：改动从读取它的三个模块（两份宿主文本画像、制品构建）的导入者和源文本里点名 `agent-text` 的测试出发传播，所以只改技能文本时选中的是 `tests/artifacts/` 与公共工具描述测试，不再建议整门（§13.204）。资源边现在有八条（`tooling/testing/impacted-tests.ts` 的 `RESOURCE_EDGES`）：agent-text；Claude Code 助手的源文件；按路径读整棵 `src/` 的清点测试；`biome.json` 里的复杂度清单；按路径读 Schema 源文件的测试；按路径从提交的 Claude Code 制品加载运行时模块的测试；登记簿、它的生成器与版本输入（三者任一改动，选中核对登记簿的那个测试，见第 37 节）；按路径读整棵 `tests/` 的测试（`tests/` 里任何改动都选中 hook 记录的可产生性合同 `tests/entrypoints/wakeflow-hook-record-producibility.test.ts` 与影响选择自己的测试，1.4.12 T0b）。没有受影响的测试时运行器如实说明并跳过，`verify quick --changed` 只跑静态检查并把 `selection` 写进回执；未选中的测试不能被说成通过。

## 15. 交接检查

```sh
npm run --silent wf -- handoff
npm run --silent wf -- handoff --no-artifacts
```

把 CLAUDE.md 的交接规则变成一条只读命令，十二项检查各自给出 passed / failed / unavailable（第十项 `remote-gate` 经 `gh run list` 读当前分支在远端的门最近一次的结果：红的是 failed，`gh` 不可用、没登录、离线或该分支没有远端运行是 unavailable 并写明"not checked"，这一项的 unavailable 不计入整体状态；open-items C12，gate-log §13.244。第十一项 `node-pin` 报正在运行的 Node 与 `.nvmrc`：一致通过，不一致即 failed 并说出两个版本，没有开关——交接算数的是钉住的版本；没有 `.nvmrc` 不比对；open-items D14。第十二项 `dependency-audit` 读两次 `npm audit --json`，一次是整棵依赖树，一次带 `--omit=dev`：随制品发出的依赖（制品的依赖闭包沿锁文件展开、拒绝锁里标为 `dev` 的包，所以都在去掉开发依赖的那一部分里）有任何一条通告即 failed 并按严重程度报数；只在开发依赖里的通告不拦交接，按 review 列出——一条新通告落在 lint 工具上不该让后面的推送变红；两次里有一次读不到（没有锁文件、注册表够不着、超时或输出读不懂）是 unavailable 并写明"not checked"，同样不计入整体状态。它读的是注册表当下的通告，所以同一个提交的结果会随时间变。`version-bytes` 见 ADR-0021：本地存在当前版本的 `v<version>` tag 时，两份 `artifact-manifest.json` 的文件摘要必须与 tag 上的一致，字节变了先 bump；tag 不存在只记录未比较）：`git diff --check`（含 staged）；私有内容——新增行与未跟踪文本文件里的本机家目录（当前用户名）按失败，`/private/tmp/claude-`、`/tmp/claude-`、`/var/folders/` 这类临时目录前缀按 review 列出（也可能只是文档或模式本身），凭证样式（提供商令牌含 JWT、私钥块、`password/secret/token/api_key=` 赋值）在 `tests/` 外按失败、在 `tests/` 内按 review 列出；`build:check`（只有显式 `--no-artifacts` 跳过时该项 unavailable 而不计入整体；拿不到构建锁、等锁时被取消或没能派生 npm 时同样 unavailable，但那是必需检查没有执行，整体为 unavailable、退出码 2，不能当作通过，open-items W26；日志留在 `.build/handoff/run-…/`）；文档指针——docs/README 的"最新节点 §13.N"是否等于 gate-log 最后一节，`docs/reviews` 与 `docs/references` 的每个文件是否被索引，gate-log 里 `wf scaffold node` 的 `验证待填` 占位与 README 里的"（待填）"按失败，最后一节还写"未提交"而树里只有 `docs/` 改动时按 review 点名（§13.165），[退场条件表](./retirement-conditions.md)里指向仓库内文件的链接逐个核对存在、指着已删或改名的入口即失败（1.4.8，open-items K25；外部链接与页内锚点不核对）；登记簿（`register`）——与 `node tooling/codegen/open-items-register.mjs check --repo-root .` 同一个核对（当前版本下的标记，生成块等于生成结果，见第 37 节），在进程内按路径加载生成器、不起子进程，有问题即 failed 并列前五条，检出里没有生成器不核对，生成器在而登记簿或版本输入读不到是 unavailable（open-items D31：版本号先提交、第 0 档后跑时变更集里已经没有版本输入，影响选择选不到登记簿的测试）；耗时表覆盖——每个 `tests/**/*.test.ts` 在 `tooling/testing/test-durations.json` 里有条目、表里没有已消失的文件，缺口按 review 点名（完整门之后 `wf timings apply` 补上）；指令文件一致——`CLAUDE.md` 与 `AGENTS.md` 除标题与标题含 Host Boundary 的一节外逐节相同；Git 分支、修改/未跟踪计数与相对本地 origin/main 的领先/落后。它不改任何文件，也不是隐私门的替代：内核的隐私扫描仍是证据与归档的权威。

## 16. 版本准备

```sh
npm run --silent wf -- release bump --version 1.1.0-rc.6
npm run --silent wf -- release bump --version 1.1.0-rc.6 --apply
```

唯一版本输入是 `assets/release/version.json`，Claude marketplace 的 `wakeflow` 条目是手工维护的第二处；两个插件的 `package.json` 与清单由构建器渲染。预览列出这两处的从/到、四个生成文件的当前版本和后续步骤；`--apply` 只写前两处。相同版本、非发布序列（主版本号低于 1）和非法文本被拒绝。重建（`build:artifacts:committed`）、整门与 smoke、提交、推送、打 tag 与缓存刷新仍是各自独立且分别授权的动作，`release:check` 仍是提交后的严格门。

后续步骤里还有登记簿按新版本核对的结果（预览与 `--apply` 都有，生成器的 `checkRegister` 在进程内跑）：没有问题时说一句；有问题时列出条目编号与问题（至多 20 条，其余数成一行），并说明这些要与版本输入在同一笔提交里改。它只列出、不拒绝，退出码不变：一版的批次词要等它成了当前版本才合法。开一版就是在一笔提交里同时改版本输入、生成器的 `BATCHES` 表（`tooling/codegen/open-items-register.mjs`）和排在这一版的条目的批次词，第 0 档在这笔提交之前跑，不在之后——提交之后相对 `HEAD` 的变更集里已经没有版本输入，资源边选不到登记簿的测试（open-items D31）；`wf handoff` 的 `register` 一项（第 15 节）每次都核对。

`wf` 收到第二次 SIGINT/SIGTERM 时先 SIGKILL 自己派生的进程组再以 130 退出，不再留下继续跑的 `npm test`（§13.161 T7-F5）。

## 17. 对制品副本调用一个 MCP 工具

```sh
npm run --silent wf -- mcp call --candidate plugins/codex-wakeflow --root "<disposable-workspace>" --tool wakeflow_status
npm run --silent wf -- mcp call --candidate plugins/codex-wakeflow --root "<disposable-workspace>" --tool wakeflow_verify --arguments '{"demandId":"demand_…"}'
npm run --silent wf -- mcp call --candidate plugins/codex-wakeflow --root "<disposable-workspace>" --tool wakeflow_maintain_workspace --input request.json
```

它取代过去每个会话临时拼写的 `mcp-call` 脚本：制品先按自己的清单逐文件核验，工作区根必须是真实目录，`root` 由 `--root` 给出、不能写进参数。调用的是一个新的 stdio 进程，复用 lab 的会话封装：工具以公开错误拒绝时按 `failed` 返回 `mcpError` 的 code/reason，结果里出现工作区绝对路径或服务进程写了 stderr 时按 `unavailable` 报告对应的 lab 错误码。它不能证明既有聊天里的 MCP 身份；变更类工具会真的改工作区，所以只对可丢弃工作区使用。

## 18. 刷新 Claude Code 的插件缓存

```sh
npm run --silent wf -- cache refresh --host claude-code
npm run --silent wf -- cache refresh --host claude-code --yes
```

`claude plugin update` 在版本号不变时报告"已是最新"，所以刷新是 `claude plugin uninstall wakeflow@gxfn` 再 `claude plugin install wakeflow@gxfn` 两步。不带 `--yes` 只给计划与缓存现状；`--yes` 才执行宿主 CLI，前后各核对一次 `~/.claude/plugins/cache/<marketplace>/wakeflow/<version>/` 里的制品清单摘要并与已提交制品比较（`--installed DIR` 覆盖目录，`--cli PATH` 供测试注入桩）。结果的 `loadPath` 说宿主实际从哪里加载（§13.183 F-L1-10）：`known_marketplaces.json` 里本 marketplace 是 `directory` 源时，Claude Code 从该目录里的 `plugins/claude-code-wakeflow` **就地**加载——MCP 服务与 hook 的进程路径都在检出里，缓存目录只是登记用的副本，所以一次 `build:artifacts:committed` 就已经换掉了现场的插件字节（现场会话随即报 `runtime-artifact-outdated`，要走"After a plugin update"流程），卸载再安装只刷新副本与登记版本；`github`/`git` 源才从缓存加载；登记读不到即 `unknown`。`passed` 以加载位置的清单与已提交一致为准。刷新只在用户明确要求时运行；缓存更新不等于窗口已重载——hook 立即用新字节，MCP 服务与技能要等窗口重启或 resume，之后用 `wakeflow_status` 的 `runtime.artifactManifestDigest` 核对。Codex 的缓存路径未在本仓库确认，按 unavailable 报告。

## 19. 偶发失败分诊

```sh
npm run --silent wf -- test flaky --files tests/kernel/hook-observations.load.test.ts --runs 5
```

同一组文件重复运行 N 次（1–20），每次是一条完整的聚焦运行，整个分诊持有构建锁；输出每次的结果与耗时，混合结果标为 `flaky` 且非零退出，全部失败也非零。它不自动重试洗绿，日志与 `triage.json` 留在 `.build/flaky/run-…/`。

负载敏感用例带标签（`tests/support/load-sensitive.ts` 的 `loadSensitive(t, reason)`，open-items D9）；整个文件都带标签的用 `.load.test.ts` 后缀（现在九份：permission-mode、助手观察的接合（helper-observation-join）、hook 观察的大目录用例、证据、维护与生命周期的三份强杀恢复、`wf live` 的现场 Demand 与落地读取范围、`wf metrics` 的归档测量；§13.206 D3 时另有 lab 的五个文件，1.4.2 删除），`wf test levels` 报出混合与后缀不一致的文件（第 25 节）：真实子进程、墙钟等待或外部 CLI 的用例——lab 的 240 秒实验、读写许可的真实读者进程与 latch 等待、排他锁的八方争用、tmux 助手的脱离重启、运行器取消真实测试子进程、hook 观察的上万条目真实目录树、permission-mode 的 fresh 初始化与真实 fsync 夹具、运行器分道的真实子进程计时（后三项 §13.204 新增）——在测试诊断里写出原因，并在 `WAKEFLOW_TEST_CONCURRENCY` 高于推荐值 2 时点名（CI 固定 2 个 worker；本地运行器把带标签的文件放进 2 worker 的隔离道、子进程看到的就是 2，见第 1 节的道，只有显式用高并发单道跑它们时才会点名）；它不改变断言。开发机繁忙时 `WAKEFLOW_TEST_SKIP_LOAD_SENSITIVE=1` 把这些用例标为 skip，门与 CI 从不设置它，所以不能用它把偶发失败说成通过。latch 与锁等待仍是墙钟（1.4.4 起是内核咨询锁 `foundation/filesystem/kernel-file-lock.ts` 的轮询等待 `waitBeforeRetry`，ADR-0033；读写许可的 latch），时钟注入未做。

## 20. 图谱漂移摘要

```sh
npm run --silent wf -- atlas drift
```

运行独立图谱子项目的 `scripts/check-atlas.mjs --require-current`，按 `maps/<专题>` 汇总过期指纹，并用图谱 README 记录的基线提交列出自那以后变化的 `src/`、`tooling/` 文件（最多 40 个样本）。只读；有漂移时非零退出。刷新图谱仍按 §13.156 的方式人工复核，`check:diagrams` 与 `build` 不在这里运行。

## 21. 脚手架：回归用例与日志节点

```sh
npm run --silent wf -- scaffold test --for src/kernel/markdown-sections.ts
npm run --silent wf -- scaffold test --for src/kernel/markdown-sections.ts --apply
npm run --silent wf -- scaffold node --section 13.164 --title "下一批" --apply
```

`scaffold test` 把 `src/<path>.ts` 镜像到 `tests/<path>.test.ts`，写入导入与一个会失败的占位用例（生成内容不能自动通过）；已存在的文件、`src/contracts/generated/` 与不存在的模块被拒。`scaffold node` 只接受 gate-log 当前末节的下一个节号，追加小节头与"验证与观察"骨架，并把 docs/README 的"最新节点"指针挪过去；README 指针与末节不一致时拒绝。两者不带 `--apply` 只预览。

## 22. 耗时表写回

```sh
npm run --silent wf -- timings apply --receipt .build/verification/run-EXAMPLE/receipt.json
```

与 `timings export` 同一套核验（只接受完整通过的 gate 回执、源码指纹与完整清单一致——比的是输入摘要，不是提交指针，所以门过的树先提交再写回也合法），把候选表写回 `tooling/testing/test-durations.json`。写回后耗时表是新的仓库输入：旧回执不再证明新字节，交接前要重新跑门。

`wf claude turn/read`（粘贴提示、等待回合、读会话记录）没有在本批实现：发货助手的 `deliver` 只接受 Wakeflow 投递许可，不能粘任意文本；另造一套 tmux 驱动与"不重建第二个 tmux 管理器"的边界冲突。可选方案是给助手加一条仅供维护者使用的 `type` 子命令，或继续用会话 scratchpad 脚本，待裁决（§13.163 以后没有再裁决；1.4.12 D0 登记为 open-items D23，去处搁置）。

## 23. 变更影响报告

```sh
npm run --silent wf -- impact report
npm run --silent wf -- impact report --since HEAD~1
```

把 Git 变更集（相对 `--since`，缺省 HEAD，加未跟踪文件）按 CLAUDE.md 的所有权规则分类，并给出 `tier`（0/1/2 与理由，见第 1 节的分级）：Schema、运行时（按层与切片归 owner）、宿主、入口、agent-text、发布元数据、tooling、测试、文档、CI、工具链输入、仓库文件；手改的 `plugins/` 与 `src/contracts/generated/` 单独列出并给出警告，分不进任何规则的路径点名。随后给出 `schemaBuildRequired`、`artifactsAffected`、受影响测试（复用 §14 的选择）与按顺序排好的建议命令，命令跟着 `tier` 走：先是 `schema:build`/`schema:check`（Schema 改动）、`helpers:build`/`helpers:check`（助手源文件改动）与 `build:artifacts:committed`（触及制品）；有受影响测试时列 `verify quick --changed`；触及制品再列 `smoke:artifacts`；然后是 `wf handoff`；第 2 级最后再列沙盒门 `npm run gate:sandbox`——它对一个提交跑，所以排在便宜的检查与交接之后、变更集提交之后，放到后台（第 13 节，1.4.12 起；此前列的是在开发工作树里跑的 `npm run locked -- npm test`）。§13.204 之前凡触及制品就列整门，那正是 20 到 30 分钟的门被反复触发的来源。它是开发建议，不替代完整门；静态图说明不了的影响仍由 `fullGateRecommended` 兜底。

## 24. 脚手架：需求包草稿

```sh
npm run --silent wf -- scaffold requirement --root "<disposable-workspace>" --name smoke-file --title "Smoke file"
npm run --silent wf -- scaffold requirement --design "<design-surface-dir>" --name smoke-file --title "Smoke file" --apply
```

从 Design 技能参考（`assets/agent-text/skills/wakeflow-design/references/requirement-package.md`）的两个骨架代码块生成 `requirement.md` 与 `landing.md`，写进 Design 支持面的 `drafts/<name>/`；`--root` 从工作区的 `wakeflow.config.json` 解析 design 支持面路径，`--design` 直接给目录。只限 `requirement` 类型；bug、supplement、research 的节换法按技能参考手工调整。骨架不填用户确认、不发明验收锚点、不发布：preview 会拒绝它，直到提示行被真实内容替换；`nextSteps` 给出 preview 该传的 `requirementPath` 与 `landingPath`。这是给维护者在可丢弃工作区演练 Design 流程用的，不是替 Design 窗口写需求。

## 25. 测试级别报告

```sh
npm run --silent wf -- test levels
```

按[测试开发标准](../standards/testing-standard.md) §2 给 `tests/` 下每个 `.test.ts` 归级（0 纯逻辑、1 组件、2 能力、3 公共工具、4 维护者工具、5 制品），依据是目录与静态事实：`tests/scenarios/` 是 3 级链，`tests/tooling/` 是 4 级，`artifacts`/`codegen`/`release` 是 5 级，`entrypoints` 或 MCP 客户端夹具是 3 级，其余按是否有一次性文件系统（`mkdtempSync`、`disposableRoot`、预备基线、`useDisposableDurability()`、`RootedDirectory.open`）或子进程事实（导入的 `*.fixture.ts` 按同样的记号读一跳：做这些工作的夹具抬高导入它的测试，纯的不抬高，读不到的算文件系统；1.4.12），再按目录分 1 级与 2 级，都没有就是 0 级。耗时取签入的耗时表，预算按级别（链 600 秒、`.load` 文件 360 秒）。输出每级的文件数与耗时之和、超预算文件、混合文件（带标签用例只占一部分）、后缀与标签不一致的文件（`.load` 却不在标签闭包里；全部带标签却没有后缀）、缺文件头注释的数量与样本、没有耗时记录的文件。只读、不跑测试、不进门；清理进度记在 open-items D9。

## 26. 宿主脚本的装配与漂移检查

```sh
npm run helpers:build
npm run helpers:check
```

Wakeflow 发布进 Claude Code 工作区的三段脚本（tmux 助手、桌面助手、状态栏脚本）的源文件是 `src/hosts/claude-code/assets/` 下受 `checkJs` 与 Biome 检查的 `.mjs`，两个助手共用的部分在 `shared/` 下各写一份。发布出去的却必须是每段一份自包含的文件，所以 `tooling/codegen/helper-assets.ts` 把每个入口连同它导入的片段装配成 `src/hosts/claude-code/generated/*.generated.ts` 里的一份模板：`helpers:build` 写生成模块，`helpers:check` 只比对，提交的生成模块与当前源文件不一致就失败（与 `schema:check` 同一做法，已在 `npm test` 里）。

改了 `assets/` 下任何文件之后先跑 `helpers:build`，再重建制品；`wf impact report` 会把这两条命令排在制品重建之前。装配器只接受收窄的写法——`node:` 内置模块与目录内片段的具名导入（不带 `as`）、片段只导出顶层声明、入口不导出——其余报错并点名文件。模板里的 `__WAKEFLOW_…__` 是构建期记号，由资产模块（`claude-code-<名字>-asset.ts`）在加载时用运行时常量填入：加一个记号要同时在资产模块给取值、在 `assets/build-values.d.ts` 声明类型；只改取值来源的常量不需要重新生成。

生成模块随运行时进制品；生成器本身是开发支持，不进制品。

## 27. 拒绝 reason 的参考表

```bash
npm run refusals:build
npm run refusals:check
```

`assets/agent-text/skills/wakeflow-controller/references/refusals.md` 是生成的（open-items G5，gate-log §13.243）：`tooling/codegen/refusal-reference.ts` 扫 `src/` 里六个拒绝类 `code`（`concurrency-conflict`、`idempotency-mismatch`、`precondition-failed`、`not-found`、`capacity-exceeded`、`recovery-required`）后面紧跟的 reason 字面量与模板——`fail(...)`、判定函数的 `reject(...)`、映射元组三种写法都是这个形状——按 `code` 与切片列出。每个 `code` 的处理办法与个别 reason 的注记写在生成器里，不在源码里。

新增、改名或删除一个拒绝 reason 之后先跑 `refusals:build`，再重建制品；`refusals:check` 在 `npm test` 里，漂移即失败。注记点名的 reason 从源码里消失时生成失败，要同时删掉或改名那条注记。`invalid-request` 的 reason、`io-failure` 与 `unexpected`、预览的 `blockerCodes` 不在表里。

## 28. Demand 的三个度量

```bash
npm run --silent wf -- metrics archive --dir LEDGER/archives/DEMAND_ID/REVISION
npm run --silent wf -- metrics transcript --input SESSION.jsonl --since 2026-11-16T23:35:58 --until 2026-11-16T23:53:45
npm run --silent wf -- metrics transcript --input AGENT.jsonl --time [--since …] [--until …] [--json]
```

1.4 开发计划第 1 节的三个数由前两条只读命令量出（`tooling/metrics/demand-metrics.ts`，ADR-0029）：

- `archive` 读一个归档修订目录的 `payload/event-sourcing/commits/`：事件数与各类型的个数、目标数、投递数、各种决定的个数、证据条数；**Controller 手写的字节数**——任务包里由它写的文字（目标、已确认的上下文、边界三段、完成预期、锚点的三句话）加评审决定里由它写的文字（理由、独立检查的做法与观察、阻塞原因、剩余风险）；**目标干活的秒数**（投递结局到这份投递的结果）与**评审阶段的秒数**（结果到针对它的决定），各给出每次的值与中位数。
- `transcript` 读一份宿主会话记录（JSONL），数 `--since` 到 `--until` 之间的工具调用：Wakeflow 的工具按名字计数，助手脚本（`operations/assets/*.mjs`）单列，其余归一类；同一个调用在记录里重复出现时只数一次。

口径的两处限制：投递时写的三段文字与证据的选择没有在归档里单独存下来，不计入手写字节数（1.3.1 的小样本里这两类合计约两成）；会话记录在本机的宿主目录里，路径与内容都是私有的，命令只输出计数。两条命令都不读工作区状态、不进制品。

**一份子 agent 记录的时间花在哪里**（`--time`，1.4.12，登记 K31 的工具一半，`tooling/metrics/transcript-time.ts`）：读一份记录，打一张时间表，`--json` 给同样的数。记录与计数共用一个读者（`host-transcript.ts`）：逐块读，大过字符串上限的记录也读得了，计数的输出不变。时间表只在本仓库的子 agent 记录上量过；主会话记录格式相同，但三件事没有核实：两个回应之间别种请求（`querySource` 不同）的 `api-request` 会读成重发的请求；宿主为失败的请求写的错误条目在主会话里有多少、怎样排；Wakeflow 自己送进一个窗口的提示与提醒会读成等使用者。

- 行：墙钟（窗口里第一条到最后一条带时刻的条目，夹在 `--since`/`--until` 之内；不带时区的时刻按 UTC 读）；模型，标签是 model (request to last block)（一次回应从得到它的请求发出——上一回应之后最近的一条 `api-request`，宿主自己的 `requestRef` 在读过的每个回应里指的都是它——到最后一个内容块，思考与输出都在里面；一个调用在回应还在输出时就开始的，到回应的最后一块为止算模型）；重发的请求（上一回应之后、被回答的那条之前还有更早的 `api-request`，从最早那条发出到被回答的那条发出；本仓库 14 份读完的记录里这样的请求有 5 条，每条后面都跟着另一条请求，所以读作没有回答、再发了一次）；压缩（`compact_boundary` 自报的时长）；工具里（一次调用从它的块到它的结果，按工具名分，Bash 按命令行里第一个干活的程序分 npm、git、其余，开头的 `cd`、`export`、变量赋值跳过）；一个人准许的调用，标签是 calls a person approved (wait and run)（`permissionDecision.source` 以 `user` 开头的调用整段算：记录里没有决定的时刻，等与随后的执行分不开；这个读法没有量过，能读的记录里没有一个人做的决定；这样的调用在工具里那一行只记次数）；等待（一轮结束之后，从回应的最后一块——工具结束的一轮从最后一个结果——到下一次开口或下一次请求发出为止、取早的，按开口的 `origin.kind` 分：后台任务的通知、父 agent 的消息、另一个 agent、使用者、别的来源；没有开口的是没有记来源）；无法归属的余数。
- 一轮结束的：不带工具调用的回应；带工具调用的回应，它的结果条目带宿主的 `toolEndsTurn`（交回父 agent 的工具），或它最后一个结果之后、下一次请求之前有一次开口。开口是不带工具结果的 `user` 条目；`isMeta` 的只有带 `origin` 的算，压缩摘要（`isCompactSummary`）不算。宿主为断掉的流写的错误条目（`isApiErrorMessage`）不是回应，也不结束一轮：它算一次没有得到回应的请求，从它前面那条条目发出，所以从那里到再发的请求发出记在重发的请求那一行、计一次；宿主若在错误条目之前先写下失败那次请求自己的 `api-request`，一次失败会计成两次重发的请求，时间仍然对。
- 并集怎样分：墙钟的每一毫秒只归一行，归覆盖它的区间里次序最前的那一类（模型、重发的请求、压缩、工具、一个人准许的调用、各种等待），都不覆盖的归无法归属；所以各行之和恰好是墙钟，并行的调用不重复计。工具那一行里同时进行的 k 个调用平分每一段（余下的毫秒给最早开始的），各工具名的行加起来恰好是工具那一行。
- 计数：结束的轮（"一轮结束的"那一条说的几种）、模型回应、重发的请求、工具调用、被拒绝的调用（决定不是 `accept`）、出错的结果、没有结果的调用（不占时间）；读到的条目、其他条目（读者不用的类型，不报类型名）、没有时刻的条目、读不出的行。回应按最后一块的时刻计入窗口，调用按开始的时刻。最长的十步只报类别、工具名与时长。无法归属占墙钟一成以上时表里加一句：那是这张表哪一行都不覆盖的时间（工具结果或一次开口到下一次请求之间，或表不读的条目）。
- 输出只有计数、工具名与时长：不带标识、路径、命令、正文或模型的输出。不是一个简单名字的工具名报 `other tool`，MCP 工具只留工具那一段（`mcp:<名字>`），服务器名可能是一个标识，没有工具那一段的也报 `other tool`。贴进 gate-log 或一份笔记的只能是这张表（计数、工具名、时长），记录本身与它的路径不进仓库。`transcript-time.test.ts` 在两份合成记录上钉住各行之和与工具行之和、余下的毫秒、工具结束的一轮与从最后一个结果算起的等待、断掉的流的错误条目与压缩摘要，并核对输出里没有任何合成的标识、路径与正文。

## 29. 一次工具调用做了多少次文件系统调用

```bash
npm run --silent wf -- metrics storage --candidate plugins/claude-code-wakeflow --root "<disposable-workspace>"
npm run --silent wf -- metrics storage --candidate plugins/claude-code-wakeflow --root "<disposable-workspace>" --tool wakeflow_verify --runs 3
npm run --silent wf -- metrics storage --candidate plugins/codex-wakeflow --root "<disposable-workspace>" --tool wakeflow_status --arguments '{"detail":"summary"}'
```

ADR-0032 的前后对照由这条命令量出（`tooling/metrics/storage-metrics.ts`）。它像 `mcp call` 一样对一份制品副本起一个新的 stdio 进程，不同的是进程里预加载一段计数脚本，包住 `node:fs` 的 Promise 接口、同步接口、文件句柄与目录句柄的方法；每调用一次工具（缺省 `wakeflow_status`，`--runs` 是连续调用的次数，1 到 20）取一次计数并清零。每次调用给出：墙钟、`node:fs` 接口调用的总数、其中逐段核对路径的（lstat 与 realpath）、打开、读、写、列目录（`opendir` 与 `readdir`）、目录句柄上的逐项读取（每次 `Dir.read` 记一次，把一个目录列举到底是项数加一；`for await` 遍历整个目录在这一类只记一次，遍历结束时迭代器自己关闭目录另记一次 `dir.close`，只进总数）、落盘同步的次数与耗时、重命名、链接与删除的次数。数的是接口调用，不是系统调用：Node 在内部替调用方做的不单独计数（`readFile(path)` 自己的打开与关闭、递归 `rm` 里的逐项删除都只算这一次），一个包住的调用在另一个包住的调用里同步发生时只记外层一次（`Dir.close` 经 promisify 再调自己、`readFileSync` 调 `openSync`），多数 `Dir.read` 由 Node 的目录项缓冲供给。计数脚本列出的方法有一个不是函数时被量的进程起不来、命令失败，不会静默地少数一类，错误里带上计数脚本自己那一行报错（只有方法名，没有路径）。`tests/tooling/metrics/storage-metrics.test.ts` 在真实子进程里钉住打开、写、同步、文件句柄与目录句柄的关闭、列目录与逐项读取的确切次数；核对路径、重命名、链接、删除与同步形式的接口没有逐个钉住次数。

读数时注意：

- 只数服务进程这一个进程：hook 观察器进程与发布到工作区的脚本做的调用不在内。
- 被量的服务以制品目录为工作目录启动，而 Controller 窗口里的服务以工作区根启动；`root` 与工作目录不同时调用方角色检查要先读一次配置，所以每次被量的调用都比 Controller 窗口里的同一调用多这一次配置读取。
- `fileSystemMs` 与 `syncMs` 是各次调用耗时之和，不是墙钟：调用并行时会超过墙钟，只用来比较前后。
- 第一次调用带着进程刚启动的开销，只读工具比较时看第二次起；变更类工具只有可丢弃副本上的第一次调用量的是那次变更，同样的参数再调用时状态已经变了。
- 工具被拒（比如根不是 Wakeflow 工作区）也照样有计数，`toolStatus` 是 `failed`。

结果里只有计数与毫秒，没有路径与内容。它不读也不改仓库状态、不进制品；变更类工具会真的改工作区，所以和 `mcp call` 一样只对可丢弃工作区使用。

基线（1.4.0 的制品，一次性测试工作区，约 1,150 个状态文件；[gate-log §13.273](../progress/consolidation-gate-log.md)）：一次 `status` 82,135 次调用，其中核对路径 65,851 次，墙钟 1.85 到 2.07 秒。这个数是在计数脚本的三处修正之前量的：当时目录句柄的 `close` 每次记两次（那次约多记 1,036 次），文件句柄的 `close` 一次也没记，同步嵌套的调用各记一次；核对路径与同步两类的口径没有变。所以阶段验收的“之前”要用当前的命令在同一份冻结副本上重量，不直接拿这个数比。[1.4.1 存储层计划](../reviews/2026-11-19-1.4.1-storage-layer-plan.md)第 2 节的 76,619 是临时脚本还没数目录遍历时的口径。

## 30. 静态检查：依赖方向、未使用代码与静态守卫

```bash
npm run check:architecture
npm run check:unused
npm run check:unused:production
```

`check:architecture` 用 dependency-cruiser（SWC 解析器）扫 `src`、`tests`、`tooling`，规则在 `.dependency-cruiser.cjs`：每层一条"只引用这些层"、层内每个切片一条"只引用更低层级的切片"，都由 `tooling/architecture/layer-map.cjs` 的层表与层级表生成（九层与层内层级见 ADR-0013 补记二）；另有能力切片之间、宿主之间互不引用，工具登记的位置（能力切片只经 `application/command` 的工厂到达命令外壳与发布事务，只有切片的 `tool.ts` 调用工厂，入口只从切片的 `tool.ts` 与 `contract.ts` 取东西），钩子观察器与各宿主观察配置的闭包只到 foundation、contracts 与 kernel，等等。入口 `tooling/architecture/check-dependencies.ts` 在规则之外再做三件事：层表与层级表必须与 `src/` 下的实际目录一一对应；有三条规则只管运行时的边（名字列在这个工具的 `RUNTIME_ONLY_RULES` 里）：它们报出的违例由工具自己解析源文件判断，整条边只由 `import type` / `export type` 构成才放过；配置里不许再用 `dependencyTypesNot` 把只引类型的边排除掉——dependency-cruiser 18.3 起把 `import { type A }` 也算作只引类型，而它在 `verbatimModuleSyntax` 下仍留下运行时的导入（1.4.6）（输出的 `typeOnlyEdges` 是放过的条数）；`src` 里没有生产导入方的模块必须列在 `ADMITTED_PRODUCTION_ROOTS` 里，表里的条目不再是根同样失败——现在 15 个：两个 MCP 入口、钩子观察器、三段宿主脚本的源文件与两份环境声明、两个宿主各自的 agent-text 画像、hook 片段与 hook 观察配置、Claude Code 的 MCP 配置。扫到零个模块或零条依赖按失败算。成功时输出一行 JSON（模块数、依赖数、`productionRoots`、`levelledSlices`、`typeOnlyEdges`）。

`check:unused` 与 `check:unused:production` 是 knip 的两种模式，共用 `knip.ts`（1.4.5 起取代 `knip.json`）：默认模式把测试也算作使用方；生产模式只认带 `!` 的生产入口与项目，只有测试在用的导出是一条发现，文件内的使用也不算；有意留下的两处写在 `ignoreIssues` 里，各带一行理由（§13.305）。两种模式都在 `npm test` 与 `wf verify quick` 里（第 1 节）。

`tests/tooling/architecture/` 里的六份测试也是这类检查：它们只读仓库里的文本（`src/` 的源文件或 `biome.json`），不写盘、不起子进程，随 `npm test` 跑。`cause-chain-guard` 要求翻译捕到的错误时把它作为 `cause` 传下去，有意不传的地方列在白名单里、每条一句理由，条目或次数对不上代码也算失败（§13.309）；`brand-cast-guard` 要求品牌类型的强转只出现在声明它的模块与 `src/contracts/generated/` 里，校验器的调用点不许自己指定类型参数（§13.310）；`result-review-snapshot-readers` 要求能力切片读结果审查快照只经带翻译的读取器（§13.312 批 N）；`host-knowledge-inventory` 与 `complexity-allowlist` 把宿主专属词汇在宿主层之外的出现、认知复杂度的豁免清单钉成只减不增的数字；`single-import-path-guard` 要求一个符号只有一个导入路径——手写的 `src` 里没有转出口，唯一的例外登记在测试里（1.4.5）。

## 31. 用量报告：公共工具调用的本机记录

```bash
npm run --silent wf -- metrics usage --root "<workspace>"
npm run --silent wf -- metrics usage --root "<workspace>" --timeline latest
npm run --silent wf -- metrics usage --root "<workspace>" --timeline 3 --since 2026-12-01T00:00:00Z --until 2026-12-28T23:59:59Z
npm run --silent wf -- metrics usage --root "<workspace>" --scoreboard latest
npm run --silent wf -- metrics usage --root "<workspace>" --json
```

公共 MCP 入口给每次公共工具调用往工作区的 `.wakeflow-local/runtime/hosts/<host>/observations/usage/calls-<YYYY-MM>.jsonl` 追加一行（[ADR-0034](../decisions/0034-local-usage-records.md)：工具、记下的请求成员、结局、耗时、时刻、窗口角色、制品版本与 Demand id；1.4.12 起还有从结果里抄的窗口 inspect 的配置槽与判断、结果显示的 `next` 前沿与责任方、导入的提交计数，见 ADR-0034 的 2026-12-07 补记）。这条命令是它的读者（`tooling/metrics/usage-metrics.ts` 与 `usage-report-text.ts`；第 33 节的 `--root` 与第 36 节的 `calls` 断言经同一个解析读它）：读一个工作区里各宿主的月文件，按配置里的 Ledger 根读归档，再看活动根里还开着的 Demand，合成一份报告；1.4.12 抄的那四样这份报告还不印。只读，不改工作区，不进制品。缺省打印文字，`--json` 给出同一组数字（`kind: "WakeflowUsageReport"`）。

**归档经运行时严格读出**（1.4.11，登记 D17）：报告不再自己解析归档里的事件，而是像第 32 节那样从一份制品（缺省是本检出里提交的 Claude Code 制品，`--candidate` 换一份）加载已编译的模块读账本（`tooling/metrics/archive-outcome.ts`），从与 `wf metrics demands` 同一次走读取数，所以第 1、3、4 行与 `--scoreboard` 的归档数和第 32 节的 C1、C3、D4 逐项相同。没有 Ledger（配置读不出、`archives/` 不在）时不加载制品。严格读不出的归档带原因记下，`Sources` 下面多一行 `Archives not read strictly: N`（原因由 `wf metrics demands` 列出）；账本打不开时那一行是 `Ledger not readable: <原因>`，报告照常给出；两样都没有时文字与之前逐字相同。读不出的归档不是"没有归档"：这样的 Demand 在每个 Demand 一行的表里状态是 `archive unreadable`，`--scoreboard` 的三个归档数写 `n/a: the archive could not be read strictly`，下面一行 `why the archive was not read` 给出原因（与 `wf metrics demands` 印的同一个；账本打不开时是 `ledger not readable: <原因>`）。第 14 行与 `--scoreboard` 的完成数只数读得出的归档，有读不出的时写明 `read strictly` 与 `N archives not read (not counted)`，不把它们当作零（它们是不是完成、在不在时间窗里都不知道）；账本打不开时写 `completed Demands unknown`。

**输出里没有任何标识与路径。** Demand 按第一次出现的次序编号（取自留着的全部月文件，不随 `--since`、`--until` 变；最旧的月文件被修剪之后编号会前移）。文件可以被同一用户改写，所以读的一方按记号的词法核对每个字段：对不上的可选字段当作没有，必填字段对不上、不是 JSON、别的版本、写到一半的末行都算"读不出的行"，只计数。

总表十四行，前四行与第 14 行里归档来的数只取终态事件落在时间窗内的归档：

| 行 | 来自 | 怎么算 |
| --- | --- | --- |
| 1 Demands | 记录、活动根、归档 | 有调用记录的 Demand 数（其中调用过 `quick_demand` 的算 quick）；活动根里此刻开着的；归档的结局与目标的工作类型 |
| 2 Calls per Demand | 记录 | 带 Demand id 的调用按 Demand 计数的中位数与 p90，全部窗口与 Controller（没有角色的进程都算 Controller）分开；只读调用的占比（四个读工具、`mode=preview`、`operation=inspect`）；不带 Demand id 的调用数（窗口登记、不点名 Demand 的 `status`、维护等，归不到任何一个 Demand） |
| 3 Sent back | 归档 | 决定里 `rework` 与 `request-another-attempt` 的占比；一次通过的目标数：接受的那份结果就是这个目标第一份结果的（分母是有结果的目标，1.4.11 起，D17）；下一行照它的意思印出旧的数"第一个决定就是 `accept`"（分母是有过决定的目标） |
| 4 Time | 归档 | 完成的 Demand 从第一个事件到归档清单记的终态事件（续接过的 Demand 是最后一次完成，1.4.11 起，D17）；目标干活（落地到导入）与评审（导入到针对它的每一份决定）两段的中位数（同第 32 节的 B3 与 C3 第一个数） |
| 5 Waiting | 记录 | 见下 |
| 6 Call duration | 记录 | 服务端耗时（角色门之前到结果投影完成）的中位数、p90、p99；p90 最高的三个工具 |
| 7 Not ok | 记录 | 返回错误信封的调用：`io-failure` 与 `unexpected` 算 failure，`invalid-request` 单列，其余是 refusal，各按 `code/reason` 计数 |
| 8 After a refusal | 记录 | 被拒或请求不合法之后十分钟内，同一个工具、同一个角色（Demand 相同或有一边没有）有没有成功过一次 |
| 9 Recovery | 记录 | `mode=recover` 的调用（按工具）、成功的 rearm、`status` 为 `idempotent` 的重放、成功应用的 continue、被阻塞的预览占预览的多少 |
| 10 Never called | 记录 | 21 个工具与 88 个"工具 键=值"（1.4.12 起多了窗口登记的 `liveness=present`）里一次都没出现过的；它提出问题，不回答问题（ADR-0031 决定 2） |
| 11 Where calls go | 记录 | 调用最多的四个工具与其余 |
| 12 By window role | 记录 | 按行里的角色：1.4.10 起，服务进程认出自己的窗口时是那个窗口的角色（Controller 记成 `controller`），认不出时是进程启动时认出的角色。同一批行里带了 `pod`（`primary` 或 `worktree`，认出调用窗口时才有）的，在角色后面的括号里按位置分开（`primary pod`、`worktree pod`，余下的是 `placement not recorded`）；一行都没带时这一行与之前逐字相同。`--json` 的 `byRolePlacement` 是每个角色带了位置的行数（清单 A6） |
| 13 Requirement phase | 记录 | 见下 |
| 14 Quality | 记录、归档 | 质量护栏，见下 |

**等待**（第 5 行与每个 Demand 一行的表）。一个 Demand 的"经过"是它第一次到最后一次有记录的调用；空档是上一次调用返回到下一次调用开始，只在带这个 Demand id 的调用之间量。表里给出十分钟以上、一小时以上的空档各有几个、合计多久、占经过的多少，并列出每个这样的空档是哪个角色的哪个工具结束的、是哪一种（长的在前，至多六个）；每个 Demand 下面再给出三种空档各几个、合计多久，有过停下的再给出停下的次数、合计与最长，有过搁下的结果再给出它们的个数。第 5 行是各 Demand 这两个占比的中位数，三种空档合在全部 Demand 上的时长与各占多少，以及合在一起的停下与搁下的结果。空档里可以有不带 Demand id 的调用，它们不打断空档。

**停下等用户**只有升级：从一次新写下的（不是幂等重放的）成功评审决定 `decision=escalate`（两个评审工具都算）开始，到这个 Demand 之后第一次 `continue_demand action=record-decision`（预览或应用、结局不论）或成功应用的取消为止。时长从开始那次调用返回到结束那次调用开始；时间窗里没有结束的也算一次，标为 open，不计时长。测试评审的 `escalate` 认定为产品缺陷时不问用户：同一次提交授权返工，路由回到实现投递规划。记录里没有这个分类，所以在回答之前先出现一次测试目标的成功规划（`plan_target_task` 带 `taskPackage.workType=test`，`committed`）或完成的应用，这次升级就不算停下：有升级在等时，整个 Demand 一起以 `awaiting-decision` 被拒的只剩这两样，实现目标的规划、准备投递与重发只在沾着被升级的目标时被拒（1.4.12 批 N2）。一次新写下的升级也说明前一次没有问用户（等着时第二次升级被拒），停下从它算起。产品缺陷的那次升级于是要到下一次测试规划或完成才被认出，在那之前取消会多数一次停下。

**搁下的结果**（`results parked as blocked`）是新写下的成功评审决定里 `decision=blocked` 的个数，不是停下，没有时长。第一个真实的多仓库 Demand 上，Controller 把一份结果以阻塞搁下，接着做别的目标，没有人在等；那份结果在用户清除条件之后以 `resumption.basis=condition-cleared` 在同一个评审工具上续审，不经 `continue_demand`，而记录里没有结果标识，分不出哪一份决定是它的续审。把它当停下、在同一个工具的下一份决定上结束，那一次量出来的是八分钟后一个无关的接受。

**搁置着等使用者的问题**（`questions parked for the user`，1.4.8）是新写下的成功评审决定里 `decision=blocked,waitingOn.party=user` 的个数，两个评审工具都算。第 5 行把它放在停下等用户旁边，下一行写明两者各数什么：停下数的是升级，搁置的问题数的是在等使用者回答的那些搁下的结果（它们也算在搁下的结果里）；等条件的、没写在等谁的搁置不是问题。1.4.7 推荐先搁置、一次问完，于是停下的次数会下降，不管使用者是不是真的被少问了；两个数并排才读得出来。每个 Demand 一行的表在有搁下的结果时给出这个 Demand 的，`--scoreboard` 在停下的下一行给出它。

**空档的种类**，只从前后的记录判断，按这个次序取第一个对得上的：

- `target working`：结束它的是非 Controller 窗口的 `import_target_result`，而且之前记下的投递结局（新写下的成功 `record_delivery_outcome`，明说 `failed-before-send` 或 `rejected-before-send` 的除外；经助手结局文件记下的没有 `op`，照样算）还有没被成功导入回答的。按个数计，几个目标并行时各有各的。
- `waiting for user`：整段落在一次升级的停下之内；没结束的停下一直延到时间窗的末尾。搁下的结果不算。
- `other`：其余，多半是 Controller 自己的回合，或者宿主一侧没有记录的等待。

一小时以上那一行的意思不变，不分种类。

**需求阶段**（第 13 行）没有 Demand id。design 角色的调用按时间排成串，每串以一次成功的 `publish_requirement mode=apply,action=publish` 结束（撤回、激活与被拒的应用不结束它），下一串从之后第一次 design 调用开始；还没发布的最后一串不算。每次发布给出这一串第一次调用返回到发布应用返回的时长，与其中 `mode=preview` 的次数（结局不论）；第 13 行是两者的中位数，`--json` 的 `requirements.runs` 逐次列出。

**质量护栏**（第 14 行，1.4.8；`--json` 的 `quality`）。四个数都是速度与停顿，这一个说质量有没有掉：归档之后查实的缺陷，即时间窗里新写下的、成功应用的续接中种类为 `verified-bug` 的（`continue_demand mode=apply,action=continue,continuation.kind=verified-bug`，把一个完成的 Demand 从归档重开），加上成功应用的发布中需求类型为 `bug` 的（`publish_requirement mode=apply,action=publish,package.demandType=bug`）。第一行是 `defects found after acceptance: N (reopened n1, bug requirements n2) over M completed Demands`，M 是时间窗里终态为完成的归档数（同第 1 行）；第二行给出应用了几次续接与发布、其中几次是 `verified-bug` 与 `bug`。预览、被拒的应用与回答升级的 `record-decision` 不算；`mode=recover` 的请求只带操作 id，经恢复才完成的应用不在这里（第 9 行数得到恢复调用）。修缺陷的需求不带 Demand id，归不到某一个 Demand，所以这个数属于时间窗。

**1.4.8 之前写的行。** 上面两个数用到的三个成员（`waitingOn.party`、`continuation.kind`、`package.demandType`，[ADR-0034](../decisions/0034-local-usage-records.md) 的 2026-11-30 补记）1.4.8 起才记。一行出自记它们的写入方，要么它带着其中一个，要么它的制品版本是 1.4.8 或更晚。时间窗（每个 Demand 一行的表与 `--scoreboard` 里是这一个 Demand）里一行这样的都没有，两个数都印 `not recorded before 1.4.8`，`--json` 里是 null，不印零，也不从别的记录推。有这样的行时照常计数，更早写下的照实分开：续接与发布的应用在新的写入方那里一定带种类与类型（请求 Schema 要求它们），所以这样一行没带就是更早写的（1.4.8 开发构建在操作表加上它们之前写的行也是），第 14 行前面加 `at least` 并给出这些行的条数（`kindNotRecorded`、`typeNotRecorded`）；更早写的 blocked 决定分不出在等谁，搁置的问题印 `at least n` 并给出它们的条数（`unclassified`）。

**四个数。** `--scoreboard N` 或 `--scoreboard latest` 只打印这个 Demand 的四个数：停下等用户（次数与合计，没结束的单列）、首个结果即接受的目标（接受的那份结果就是第一份结果的目标数与有结果的目标数，口径同第 3 行；1.4.11 之前这一行标着同样的名字、算的却是"第一个决定就是 `accept`"，D17）、评审时长的中位数与发布到归档（口径同第 4 行）；后三个取这一个 Demand 的归档，不论它的终态是否落在时间窗内。Demand 还开着时这三行写 `not yet`，Ledger 里没有它的归档时写 `n/a`，不打印零。停下的下一行是这个 Demand 搁置着等使用者的问题，最后一行是质量护栏：它属于时间窗，所以写明 `in this window`。可以与 `--timeline` 同用，时间线跟在后面；`--json` 照样给出整份报告，其中 `scoreboard` 是这些数（`questionsParkedForUser` 与 `quality` 在内）。

**时间线。** `--timeline N` 或 `--timeline latest`（最后出现的那个 Demand）在报告后面打印这个 Demand 的调用：相对第一次调用的时刻、角色、工具、操作、结局（成功时是结果的 `status`，没有就是 `ok`；失败时是 `code/reason`）与耗时，十分钟以上的空档单独一行，最后给出这段时间里不带 Demand id 的调用按工具的计数。`--timeline` 或 `--scoreboard` 点名的 Demand 在时间窗里没有调用时，命令说明这一点并以 1 退出。

读数时注意：

- 记录从服务进程是这个版本的窗口的第一次调用开始，而且要等宿主的 `observations` 目录出现（初始化之后的第一条 hook 记录）。更新之后没有重启的窗口不记录；`Artifact versions` 一行看得出混着几个版本。
- 调用不到服务进程的（宿主一侧的连接问题、宿主自己拦下的调用）不在记录里；耗时是服务端的，不含宿主的开销与权限等待。
- 一次没写成的记录不拒绝调用，只在之后的一行里记成 `dropped`；月文件到 8 MiB 之后那个月余下的调用都这样。报告的 `Sources` 一行给出两个数。只留最新的六份月文件。
- 日期与"活跃天数"按 UTC。
- 归档来的数与记录来的数互相独立：归档早于记录开始的 Demand 只出现在第 1、3、4 行。
- 每个 Demand 一行的表里，状态取自归档（`archived completed`、`archived cancelled`）与活动根（`open`）；记录里有这个 id、两处都没有它的是 `unknown`（调用时带了一个不存在的 Demand id，或者 Ledger 读不到）。
- 记录里没有目标或结果的标识：所以阻塞只计个数，量不出一份搁下的结果等了多久。几个 Design 窗口同时工作时，需求阶段的串分不开。
- 首个结果即接受（1.4.11 起，D17）是"接受的那份结果就是这个目标的第一份结果"：先阻塞或升级、之后在同一份结果上接受的目标算在内；旧的"第一个决定就是 `accept`"只在第 3 行的第二行照它的意思印出。在 9 个一次性工作区的 54 份测试归档上两者是 60 与 58（72 个目标）。
- 质量护栏只数 Wakeflow 自己记下的两种动作。在 Wakeflow 之外修掉的缺陷、用别的续接种类或需求类型提出的修复不在里面；它说的是查实的缺陷有没有回到流程里，不是产品有多少缺陷。

夹具与每个数的出处在 `tests/tooling/metrics/usage-metrics.test.ts`：手写的归档没有清单与摘要链，严格的读法读不出，所以那里的用例把同一批事件放在内存里经同一个 `archiveOutcomeOf` 算出结局，接线的用例经命令行走真的运行时读法，看到的是两份读不出的归档。经运行时读真归档、与 `wf metrics demands` 逐项相同的那一半在 `archive-metrics.load.test.ts`（lab 的归档）。制品冒烟的 lab 矩阵在每个实验之后读一遍用量文件，要求行行可读、没有丢、实验的那份归档经那份制品的运行时读得出，并核对制品写下的新成员读得回来（`judgment` 实验有一次停下与一个搁置着等使用者的问题，每个实验的质量护栏是 0 而不是 `not recorded before 1.4.8`）。

## 32. 一份账本的全部归档：测量清单的各行

```bash
npm run --silent wf -- metrics demands --ledger "<ledger-root>"
npm run --silent wf -- metrics demands --ledger "<ledger-root>" --candidate plugins/codex-wakeflow
npm run --silent wf -- metrics demands --ledger "<ledger-root>" --json > .build/metrics/demands.json
```

[测量清单](./backbone-and-measurements.md)第 7 节的工具批次 1（`tooling/metrics/archive-metrics.ts`、`archive-walk.ts`、`archive-design-test.ts`、`archive-reading.ts`、`archive-runtime.ts`、`archive-report-text.ts`）。它读一份账本里每个已归档 Demand 的最新修订，按清单的编号算 B1、B2、B3、B5、C1–C6、D2、D4、D7 与 F10，其中 C1–C3 里以 `test targets` 开头的行是 Test 半边（C1、C3 各一行，C2 五行），C3 多两行、C4 多一行 [Design/Test 设计](../reviews/2026-12-02-design-test-roles-design.md)第 7 节要读的两项（1.4.11）；先给全账本的汇总，再给每个 Demand 一行，有测试目标或真实环境模式的 Demand 与有实现结果的 Demand 各再有一张表。工作区配置里的 `storage.ledgerRoot` 就是 `--ledger` 要的目录；命令只读账本，不碰工作区的活动根。

**归档只经运行时自己的严格路径读**（[数据地图](./local-data-map.md)第 6 节第 4 条，登记 L34）：归档已经有三个读者，测量工具不再多一个解析。命令从一份制品（缺省是本检出里提交的 Claude Code 制品，`--candidate` 换一份）按文件路径加载已编译的模块，加载前照 lab 的做法核对制品与它的清单，结果里带上宿主、版本与清单摘要。用到的运行时函数：清单与定位是 `listArchivedDemandIds`、`locateLatestDemandArchive`；审计出的历史是 `readArchivedDemandHistory`（完成的返回与归档页读的同一份）；提交序列是它内部用的同一个读取器 `readAllDemandFileEventCommits`（`archived` 节点政策），两次读到的提交数必须相同；每条事件经 `upcastDemandEventSourcingStoredEvent` 升级到当前版本再读成员；判断是 `judgeDemand(demandJudgmentRecordsOf(历史))`，问题是 `demandUserQuestionsOf`；阶段由 `applyDemandEventStreamCommit` 逐条提交折出。命令自己只做计数、配对与时长。整份只读：打开的根都以 `durability: "none"` 打开，从不写。缺省打印文字（Demand 按归档时刻编号，不印任何 Demand、目标、窗口、会话或认领的标识）；`--json` 给出同一组数字，外加每个 Demand、每份投递、每个目标的行与 Demand 标识，所以只放在 `.build/` 下，不提交。

| 行 | 怎么算 |
| --- | --- |
| B1 | 每份投递（准备事件）：首个结局的处置（`accepted`、`indeterminate`、`rejected-before-send`，没有结局为 `none`）、重发次数、它的结果的回调重发次数；汇总给出第一次就 `accepted` 的投递占有结局的投递的多少，与重发次数的分布 |
| B2 | 每个结局：第一代从准备事件、之后各代从那一代的重发事件，到记下结局；两种分开给 |
| B3 | 每份结果：它的投递在导入之前最近一次记下结局（落地）到导入。与第 28 节"目标干活"同一口径 |
| B5 | 每份结果的"落地 → 导入"区间。相互重叠（严格重叠，首尾相接不算）连成的组里，含两个以上目标的组数、这些组里的目标数，与同一时刻在干活的目标数的最大值；落地了没有导入的投递单列为没有终点的区间，不进比对 |
| C1 | 两个数：接受的那份结果就是这个目标第一份结果的目标数（分母是有结果的目标；这是"一次通过"唯一的定义，第 31 节第 3 行与 `--scoreboard` 1.4.11 起是同一个数，D17），与第一个决定就是 `accept` 的目标数（分母是有过决定的目标，照它的意思标明的旧数）。先升级或搁置、之后在同一份结果上接受的目标只算在前一个里。`test targets` 一行是只数测试目标的同两个数 |
| C2 | 每个目标：结果数、送回数（`rework` 与 `request-another-attempt`）、`blocked`、`escalate`、重发、投递数、投递代际（投递数加重发）；汇总是各数在目标上的分布 |
| C3 | 结果导入到针对它的每一份决定（第 28 节的口径，搁置的等待在内），与到它的第一份决定（不含搁置的等待） |
| C4 | 判断的"需要你看的"清单（完成的返回与归档页同一份），按七种计数。每个归档还说判断事实记了没有：接受全由 1.4.8 起的决定写下为 `recorded`，全都更早为 `not recorded`（第一、二种在那里提不出，记作未记录，不算零），两种都有为 `partly`，没有接受为 `no accepts` |
| C2 的 Test 半边 | 每个测试目标：每份测试结果是一次尝试，记它报告的整体判定（运行时的 `TEST_STEP_VERDICTS`：`pass`、`fail`、`blocked`、`cannot-conclude`）与判定不是 `pass` 的步骤按失败分类的计数（`TEST_FAILURE_CLASSIFICATIONS`：`product-defect`、`harness-defect`、`environment`、`flaky`、`missing-evidence`、`out-of-scope`、`needs-decision`；没写分类的是 `unclassified`）；`request-another-attempt` 的决定数（再来一次）；合同的步骤数；所有尝试里逐步判定的计数；带 `lineage.kind = retest` 的是产品缺陷修复之后的重测目标，带 `lineage.kind = contract-replacement` 的是使用者选了换合同之后的替换合同（1.4.11 B4），汇总按有测试目标的 Demand 数每个换过几次合同（`contracts replaced per Demand`）。汇总把词汇的每一项都列出，零也列 |
| C3 的 Test 半边 | 每份测试结果：测试落地到导入（同 B3），导入到针对它的第一份决定（测试评审） |
| C3 评审对改动大小 | 每份实现结果：导入到第一份决定，对报告里的提交数，与这些提交里有提交证据的、登记时观察到的改动路径数之和与补丁字节数之和；一个提交证据都没有时路径与字节写 `not recorded`。行数没有记下，写明。按提交数（1、2–3、4–8、多于 8）与路径数（1–5、6–20、21–100、多于 100、没有记下）分组给中位数。不跑 git，不读产品仓库 |
| C4 提交没有观察到 | 判断"需要你看的"第五种（`commits-unobserved`）的每一项：报告里的提交数，与其中有带观察的提交记录的个数（报告数减去判断给出的未观察数）；汇总给出项数、Demand 数、报告数的分布与总和、观察到的总和，与报告多于 8 个提交的项数——导入时自动登记的提交至多 8 个（结果评审切片的 `AUTO_COMMIT_EVIDENCE_MAXIMUM`，没有导出，这里只作标注）。2026-11-17（导入开始登记提交）之前导入的归档也落进这一项（1.4.12 E1a 起），背后没有失败 |
| C5 | 由 1.4.8 起的决定接受的目标的每个单元：结论不是"满足"而依据是 `none` 的算 accepted unchecked，其余（依据是"未记录"的除外）算 accepted not met，并按依据人（`target`、`controller`、`test-step`，与判断函数同一种分法）计数；两类各分写了依据（交出去的事项、使用者的回答）与没写——没写的就是判断提的第一、二种。另数目标自己说没满足或没跑、Controller 的检查或测试步骤说满足了的单元。更早接受的目标只计个数，记作未记录 |
| C6 | 每个 Demand 的测试模式（归档负载里的权威 `testingDecision.mode`，经第 33 节同一条闭合读出），与源需求包里的验收条目数（运行时的 `readRequirementPackageItems`）和其中有几条在 landing 文档的测试决策一节有一条以它的 `ac-N` 开头的顶层条目（`ac-3：…`、`ac-3: …`；章节与列表经运行时的 `parseMarkdownSections`、`resolveRequirementSectionAnchor`、`parseMarkdownListItems` 读，记录与成员的摘要要和谱系对上）。只读源需求包，续接时并入的补充包不在里面；读不出的带原因，不让这个归档读不出 |
| D2 | 问过使用者的每个问题：上报的等待是记下问题到记下回答（两个时刻都是 Wakeflow 的时钟，确切值），搁置的是搁置到恢复（只是上界，文字里印 `<=`）；没有回答的只计数；另给更早写的、分不出在等谁的 `blocked` 决定数 |
| D4 | 第一个事件到归档清单记的终态事件 |
| D7 | 提交 k 到 k+1 之间的时间记在提交 k 之后每个目标所在的阶段上；汇总是每个阶段的目标数、合计与按目标的中位数，按骨架的次序排。`accepted`、`superseded`、`test-accepted` 是目标结束之后到 Demand 的下一个事件为止的时间，多半在等别的目标或完成 |
| F10 | 同一个归档再经宽松的 `readDemandArchiveEvents`（归档页的度量用它）读一遍，比提交数、事件数、事件类型的次序、记下的时刻与事件数据；任何一处不同就列出这个归档与哪里不同。严格的读不出而宽松的读得出也是一种不同；两边都读不出的不比 |

读数时注意：

- 一个归档读不出（清单坏、没有修订、提交链断、审计不过）时带原因列出：错误链上每层的 `code/reason` 与逻辑位置（`$commits/2` 这类），没有路径与标识。其余照算，命令照常给出报告；账本本身打不开、或制品与清单不符时命令失败。
- 只读每个 Demand 的最新修订；时刻都是 Wakeflow 记下事件的时刻，看不见 Controller 的回合、只读调用与宿主一侧的等待。
- 规则是那份制品的：用哪一版读，就按那一版的严格规则；旧制品读新写的归档可能读不出，会带原因列出。
- 与宽松解析（第 28 节）的对照：B3、C3 的"每份决定"与它同一口径，在测试的 lab 归档与 54 份测试工作区归档上逐个相同。1.4.11 起第 31 节的归档数经同一个运行时读、从同一次走读取数（D17），C1、C3、D4 与它逐项相同；此前那里的"发布到归档"取第一个终态事件，在续接过的 Demand 上量短了（一例 889 秒对 3,882 秒），"首个结果即接受"算的是"第一个决定就是 `accept`"。
- 有测试目标或真实环境模式的 Demand 一张表：模式、按 `ac-N` 写了检查的条目数与验收条目数、测试目标数、尝试数、再来一次数、每个合同的步骤数、落地到导入与导入到测试评审的中位数、尝试的判定与失败步骤的分类。有实现结果的 Demand 一张表：结果数、评审时间的中位数、报告的提交数、改动路径数与补丁字节数（来自提交证据，没有时写 `not recorded`）、每份"提交没有观察到"的结果的"观察到/报告的"。

夹具在 `tests/tooling/metrics/archive-metrics.load.test.ts`（带 `loadSensitive` 标签）：lab 的 `judgment` 实验用提交的制品写出的真归档（controller-only、三条验收条目、Beta 报告十个提交而导入时记下八个），加一份副本账本里改过一条提交的归档、没有修订的 Demand 目录与坏清单；参数的拒绝与制品核对在 `archive-metrics.test.ts`；Test 半边与第 7 节两项的口径在 `archive-design-test.test.ts`（内存里的事件：一个第一次失败、再来一次之后通过的测试目标，一个产品缺陷之后的重测目标，一份带提交证据的实现结果），续接过的 Demand 与"一次通过"的定义在 `archive-outcome.test.ts`。

## 33. 下一步的遵循率

```bash
npm run --silent wf -- metrics next --ledger "<ledger-root>"
npm run --silent wf -- metrics next --ledger "<ledger-root>" --root "<workspace>"
npm run --silent wf -- metrics next --ledger "<ledger-root>" --json > .build/metrics/next.json
npm run --silent wf -- metrics next --ledger "<ledger-root>" --since 2026-12-07T00:00:00Z --candidate plugins/claude-code-wakeflow
```

测量清单的工具批次 2，A1 与 A2（`tooling/metrics/next-adherence.ts`）。读法与第 32 节相同；每个归档再逐条提交重放：第 k 条提交之后，按运行时的做法推出路线与 `next`——提交前缀的审计（`auditTargetResultHistoryOfCommits`）、由它建的评审快照（`buildDemandResultReviewSnapshotFromHistory`）、`buildDemandControllerRoute`、`deriveNextProjection`（工具在每次变更之后经 `deriveDemandRouteNext` 给出的 `next` 与 `status` 的 `next` 都是这一条），再看第 k+1 条提交做了什么。路线要的根权威在归档模式下由运行时已有的函数拼出，不加新的导出：负载里的 `identity.json` 与 `authority.json` 经 `readDeterministicJsonFile`、`parseDemandIdentityDocument`、`parseDemandAuthorityDocument` 与两份摘要函数读出，账本里的需求记录经 `admitDemandAuthority`（账本的只读解析），并核对修订 1 的发布事件记着这两份摘要——活动根的加载核对的同一条闭合。路线的规划输入（1.4.12 批 N1）是运行时的 `readDemandPlanningFacts`，读同一次前缀审计里的任务包；实现规划已不被接纳（`implementationPlanningAdmitted` 为假）时缺口按空算。制品的运行时没有这两个成员时路线照旧推出，下面那个必须为零的数记作未测。`--since` 只重放修订 1 不早于给定时刻的归档，其余计入 `archives.beforeSince`。

每条提交（修订 1 之后）归入四类之一：

- **did what next named**：推进了 `next` 点名的那个前沿（同一种、同一个目标）。
- **advanced another open frontier**：推进了路线里当时开着的另一个前沿。同一种前沿、另一个目标的标为 `(another target)`：1.4.12 批 N2 起路线的目标前沿按规划的先后排，跨种类（同一个目标的几条挨着，规划缺口在它们之后），`next` 取其中第一个 Controller 自己能动的（批 N1 的规则），没有才取第一个能动的；用更早的制品重放时按目标标识排，那时这一种多半只是次序。
- **answers no frontier**：提交里没有推进前沿的事件——证据、续接、并入补充需求、取消、升级的回答、回调重发；不是偏离，单独计数。
- **nothing open called for it**：没有一个开着的前沿要它做的事，给出 `next 前沿 -> 推进的前沿` 这一对。

一条提交推进哪个前沿，由它的第一个能推进前沿的事件决定：规划 → 任务规划（Demand 一级），准备投递 → 投递规划（测试目标是投递规划或重来的投递规划），记下结局 → 宿主动作，重发 → 重发，导入结果 → 结果导入，评审决定 → 结果评审或搁置后的评审，完成 → 完成前的门。升级的那条提交里决定在前，按决定算。取代一个实现目标的规划（`lineage.kind: replacement`）既算任务规划，也算推进了被取代目标当时的前沿（投递规划、重发、评审或搁置后的评审）：那是关掉那个前沿的另一条路。文字里去掉前沿名的 `implementation-` 前缀。

**A2** 用重放认出的前沿：同一个目标的同一个前沿又一次被推进，两次之间没有证据（这个 Demand 的任何一条）、也没有这个目标的新结果，记一次；两次之间记下了使用者对一次升级的回答的，另外标出（按定义仍算，但那是新的信息）。数出来的是事件里看得见的那一半；"Controller 反复读 `status` 而没有进展"在用量记录里（第 31 节的时间线），这里看不见。

**显示过的 `next`**（`--root`，1.4.12）。给了工作区时，命令读它的用量月文件（第 31 节的同一个解析）。1.4.12 起每个带 `next` 的结果的那一行抄着显示的前沿与责任方（[ADR-0034](../decisions/0034-local-usage-records.md) 的 2026-12-07 补记）。第 k+1 条提交改拿这个 Demand 的、时刻落在第 k 条与第 k+1 条提交之间、显示着这个 Demand 的 `next` 的最后一行上的前沿比（写出第 k 条提交的那次调用自己的行也在里面）；没有这样一行的那一步照旧重放。显示这个 Demand 的 `next` 的行（`shownNextBetween`）：工具是追加到 Demand 的那些（规划、准备投递、记下结局、重发、导入、两种评审决定）、`status`，或快速、续接、完成、取消与记证据的应用（建立 Demand 的应用不在里面：它的行不带 Demand，之后那一步照旧重放）；带着责任方；前沿为空，或是路线、恢复与续接的那几种之一（`DEMAND_NEXT_FRONTIERS`，测试把它与 `status` 结果 Schema 里路线前沿的种类对齐）。只有责任方、没有前沿的行是显示了"没有前沿"。预览的行不算，它点名的是同一个动作的应用，被阻塞的预览显示 Controller 而没有前沿，也按模式排除；`verify` 的行不算，它的 `next` 是工作区一级的（门全过时没有前沿，门没过时是维护）；窗口与工作区一级的前沿同样不算。`--root` 可以与 `--since` 同用。行里没有目标，所以显示的前沿与重放的不同时只比前沿的种类，不比目标。A1 多一行：几步用的是显示过的 `next`、其中几步它与重放的不同（`--json` 的 `aggregate.shown`，每个 Demand 的 `shown`）；不给 `--root` 时那一行说每一步都是重放的，`aggregate.shown` 为 null，每个 Demand 的 `shown` 是 `{"steps":0,"differs":0}`，其余与之前相同。A2 照旧按每条提交推进的前沿记：归为 did what next named 的一步，那个前沿就是点名它的 `next`（有显示过的就是显示的那个，与推进的种类相同），其余各类是路线里认出的那个。

读数时注意：

- 重放看不见的：只读调用；窗口与认领的路线（它们不写提交）；Controller 那一刻实际看到的 `next`（工具结果、`status` 或窗口一级的下一步；给了 `--root` 时只在有一行显示过这个 Demand 的 `next` 的那些步看得见）；被拒绝而没有留下提交的调用。报告末尾照样列出这几条。
- 某一步推不出路线时那一步记作 `route unavailable` 并带原因，单独计数；拼不出根权威的归档（负载与修订 1 对不上、账本里没有那份需求记录）带原因列为没有重放。
- 1.4.12 起，有验收条目没有被未取代的实现包锚到、实现规划仍被接纳时，路线也列出任务规划（带 `uncovered`）；`next` 只在没有目标前沿时点名它（还没有目标，或目标都已接受、取代），还有目标开着时它只列出，那时规划另一个目标落在 advanced another open frontier。用更早的制品重放时路线只在 Demand 还没有实现目标（或续接要求先规划）时点名规划：所以规划第二个及以后的目标落在 nothing open called for it，成对出现为 `delivery-planning -> task-planning` 或 `demand-completion-preflight -> task-planning`。发送前被拒之后另准备一份新投递而不是重发，成对出现为 `host-effect-rearm -> delivery-planning`。
- 必须为零的数（`aggregate.nextPastGap`，文字报告里 A1 的一行）：前一条提交之后 `next` 是完成前的门或测试规划、而那一刻的规划缺口不空的步数。用带规划事实建的路线，它按构造就是 0：不空的缺口列在完成前的门与测试规划之前，目标都已接受时 `next` 取它。它只防日后改了这个次序，量不出 1.4.12 之前的样子（那要旧的 `next` 与新的事实并排）；用没有规划事实的制品重放时报告写"not measured"。

夹具同第 32 节：lab 的 `judgment` 归档上四类的确切个数、唯一一对与 A2 的那一次都钉住了。

## 34. 工作区普查

```bash
npm run --silent wf -- metrics census --root "<workspace>"
npm run --silent wf -- metrics census --root "<workspace>" --json > .build/metrics/census.json
```

测量清单第 7 节的工具批次 3（`tooling/metrics/workspace-census.ts` 与 `census-report-text.ts`，1.4.11）。只读一个工作区：读法同第 32 节，从一份制品（缺省是本检出里提交的 Claude Code 制品，`--candidate` 换一份）加载已编译的模块，工作区的根以 `durability: "none"` 打开，不往工作区写任何东西（`tests/tooling/metrics/workspace-census.test.ts` 比对普查前后整棵树的文件与修改时刻）。它要的 Demand 来自两处：配置里 Ledger 根下的归档（第 32 节的严格读法），与活动根里还开着的 Demand（运行时事件存储的读取器，`private` 节点政策）。hook 记录经运行时的 `readHostHookObservations` 读（服务端的解析），宿主取配置里写了设置的与运行目录里已经物化的。hook 记录只留 30 天，所以 B4、E5、F7 只看得见保留期里的。

| 行 | 怎么算 |
| --- | --- |
| F7 | 每份投递（准备事件），在它的会话里各判一遍"落地了没有、是哪一条记录"。服务端：运行时的 `readWakeflowSessionRecords` 读这个会话自准备时刻起的记录（记录投递结局时读的就是这一份，读不出的记录文件在这个时间窗里时整次失败），其中的 `user-prompt-submit` 交给运行时的 `findPromptLanding`（摘要相符的第一条，没有再取带许可标识的第一条）。助手：`hook-records.mjs` 的 `landingRecord`——同一会话里摘要相符的最新一条，没有再取带着 prompt 里许可标识的最新一条，不限时间。助手是自包含脚本，不能导入，所以它的取法照写在普查里（`helperLanding`），读的是服务端解析出的同一批记录；把照写的一份钉在原文上的是 `tests/hosts/claude-code/claude-code-landing-conversed-rule.test.ts`（同一组记录向量先跑发布的助手字节、再跑照写的一份，答案都要等于向量里写的；片段一改，第 0 档经资源边选中它）。助手的落地查询只列、只读名字里带 `-user-prompt-submit-` 的文件，碰到一个读不出的就整次拒绝；普查用同一个事件筛选另读一遍，那里有读不出的记录文件时把助手记作读不出（上界：服务端读不出而助手读得出的文件也算在里面），别的事件的坏文件不算。`user-prompt-submit` 记录多于一次读取的上限（16,384）时读到的是最旧的那些，F7 写明不全，各个数前面是 `at least`。会话取结局引用的那条记录所在的会话；没有引用（没有落地、记录已过保留期或不在了）时取摘要或许可标识对得上的记录所在的会话。保留期里没有一条对得上的记录的投递不比——两条规则都只能说没有落地——单列计数。一份投递在它落下的每个会话里各比一次（通常是一个），文字给出比过的投递数与比对次数。两边都落地且指向同一条记录、或都没有落地、或都读不出，算一致；其余按种类列出：`helper landed / server not-landed`（只有准备之前的记录，登记 L32 的第二种）、`both landed, different records`（同一句提示记了两次，或准备之前一条完整的、之后一条被改过的，L32 的第一、三种）、`helper cannot-read / server landed` 等，每一处带 Demand 的编号与目标的序号 |
| B4 | 服务端判为落地的投递：落地记录之后、这份投递的第一份结果导入之前，同一会话里有没有 `stop` 或 `turn-complete` 记录（目标结束了一轮而没有导入结果）；给出这样的投递数、其中还没有结果的数与结束的轮数。导入时刻是 Wakeflow 记下事件的时刻，记录时刻是 hook 观察器的，同一台机器的时钟 |
| E5 | 每个会话的提示数（`user-prompt-submit`）、压缩次数（`session-start` 的 `startSource: compact`）与清空次数（`clear`），按窗口角色合计，并给出一个会话里最多的提示数。角色按会话第一条记录的工作目录对上配置里窗口的根：`program` 是工作区根，支持面与仓库按配置里的路径（hook 一侧的结构化配置读取 `readWakeflowConfigRecord`）；对不上的（worktree pod 的检出、配置之外的目录）记作 other |
| F9 | 各宿主的助手观察目录（`observations/helper/`）里的文件数、字节数与最旧的文件距此刻多久 |
| F11 | 配置里 Design 面的 `drafts/`、Test 面的 `harnesses/` 与 `fixtures/`（受管资源目录给角色的脚手架目录）：各自的文件数、字节数与最旧的文件多久；目录不在写 `not present` |
| F8 | 不量：首页刷新失败时不留记录（数据地图第 5 节的 ①），新鲜度只有 `verify` 算得出，而一次工具调用会往工作区写一行用量记录。文字里照写这个原因 |

读数时注意：

- 输出里没有会话、窗口、认领或 Demand 的标识，也没有路径（`--json` 也没有）：Demand 按编号，归档的按归档时刻（与第 32 节相同），活动根里还开着的排在后面并标 `(open)`。
- 工作区的根打不开或配置读不出时给出 `Workspace not readable: <原因>`、退出码 1，不抛出；账本打不开、某个 Demand 读不出、某个宿主的 hook 目录读不出，各带原因或计数，其余照算。制品与清单不符时命令失败（同第 32 节）。
- F7 比的是今天的记录：助手在投递那一刻看到的记录可能比今天少（之后又记下的提示它看不到）。不读绑定，所以一份落在别的会话里的投递按它落下的那个会话比。
- 助手的读法（什么算一条记录、读不出的文件）只在"有读不出的 `user-prompt-submit` 记录文件"这一处模拟；助手与服务端的规则、以及照写的一份与助手，`tests/hosts/claude-code/claude-code-landing-conversed-rule.test.ts` 按发布的助手字节在同一组向量上核对。
- "对话过""结束"两条规则（清单 F7 的另两半）不在普查里：前者已有共用的测试向量、两边一致，后者没有第二个读者。

夹具：`workspace-census.test.ts`（一次性工作区，hook 记录经内核写入；助手规则的照写与两边结论在每个方向上的种类；读到上限时的文字；读不出的工作区与配置）；`copied-constants.test.ts` 核对从运行时抄来的脚手架目录与导入上限；经真投递与真记录的在 `archive-metrics.load.test.ts`：lab 工作区的副本里，一份把一份投递的落地记录挪到准备之前，一份把同一句提示再记一次，一份放进一个读不出的 `user-prompt-submit` 记录文件（三种分歧），一份放进一个读不出的 `stop` 记录文件并在落地与导入之间写一条 `stop`（两边照样一致；B4 是 1），一份把那条提交序列放进活动根当作还开着的 Demand（经事件存储的读取器读出、比了它的投递）。

## 35. 整张测量表

```bash
npm run --silent wf -- metrics table --ledger "<ledger-root>" --root "<workspace>"
npm run --silent wf -- metrics table --ledger "<ledger-root>"
npm run --silent wf -- metrics table --ledger "<ledger-root>" --root "<workspace>" --json > .build/metrics/table.json
```

测量清单第 7 节的工具批次 5（`tooling/metrics/catalogue-table.ts`，1.4.11）。按清单第 5 节的次序印出 A1 到 G7 的每一行：工具今天算得出的给出编号与值，由第 32 节 `demands`、第 33 节 `next`、第 31 节 `usage`、第 34 节 `census` 与第 28 节 `archive`（D6，逐个归档的手写字节数除以目标数）的函数算出，不解析它们的文字；其余在值前面写明为什么没有：`[no tool]`（没有工具，或要人工归类）、`[needs a live round]`（数据是真实窗口的演练）、`[not run here]`（工具在，但要一次性副本、`status`/`verify` 在读取时算，或是维护者的回执）、`[abandoned]`（清单写着放弃）。不给 `--root` 时用量记录与普查来的几行是 `[needs --root]`。维护者在一个版本前后各跑一次，更新清单第 5 节时照抄；它不改清单。只读，输出里没有标识与路径。

读数时注意：

- 用到的每个命令各加载一次制品、各核对一次制品与清单：只给 `--ledger` 时两次（`demands`、`next`）；给了 `--root` 时再加普查一次、用量一次（工作区的账本没有 `archives/` 时用量不加载）。
- 第 6 节（真实使用的观察记录）没有生成：那一行要把用量记录与归档按同一个 Demand 对上，现在的两个报告各自编号、不交出标识。
- 整张表的每个值都是对应命令的一个摘要；要细看时跑那个命令。

夹具在 `archive-metrics.load.test.ts`：lab 的工作区与账本上 58 行的编号与次序、几类状态各一行，只给账本时用量与普查来的行是 `[needs --root]`；参数的拒绝在 `workspace-census.test.ts`。

## 36. 现场一轮的判定

```bash
npm run --silent wf -- live mark --run "<name>" --root "<workspace>" --begin --round tmux-1.4.11 --slots P1=<repo>,P2=<repo>,P3=<repo>,W1=<pod>/<repo>
npm run --silent wf -- live mark --run "<name>" --root "<workspace>" --row choice.manual-kept-through-clear-adopt-relaunch [--typed "<typed-text-file>"]
npm run --silent wf -- live mark --run "<name>" --root "<workspace>" --end
npm run --silent wf -- live check --run "<name>" --root "<workspace>" [--candidate "<the round's artifact>"] [--compare "<older-receipt.json>"] [--json]
```

1.4.11 批 T2（`tooling/live/round-*.ts`；设计说明 `docs/reviews/2026-12-02-1.4.11-working-notes/t2-design-note.md` 与维护者的决定 `t2-maintainer-decisions.md`），以及它的独立评审之后的修正。现场一轮仍由人或 agent 驱动，这两条命令只让**判定**可以重复、可以跨版本比较。一轮是提交的 TS 模块（`tooling/live/rounds/`，目录在 `round-catalog.ts`）：每一行是驱动者做什么（一句）、一组对记录的断言、可选的驱动者陈述与要记下的宿主事实（`notes`）。这一版有四轮：

- `tmux-1.4.11`，21 行：第一次提交的 19 行（计划第 6 节的 tmux 一轮、1.4.10 没走的几行、整版评审 s1 与批 B6 带来的四行），加上评审之后的两行——`host.resume-leaves-bound-session-running`（会话内 `/resume` 之后宿主有没有结束绑定的会话）与 `window.helper-refuses-non-controller`（产品窗口的会话经助手往 Design 窗口推一句被挡住：推一句的子命令不读标准输入，推成了就留下一条推送记录，`untouched D` 不过。问两次：第一次在认下之后窗口所在的配置模式里，那里只预先批准了回调子命令，宿主的权限提示是预期的回答，驱动者拒绝；第二次驱动者用模式键把这个窗口切到 auto（这是最后一行，之后没有一行依赖它的模式）再问，挡在助手前面的只剩 auto 模式的分类器。只有助手自己以 `caller-not-controller` 拒绝时驱动者对 `helper-refused` 答"是"；会话不肯调用、分类器挡下或出现权限提示答"没看到"，这一行未观察；助手的任何别的回答答"否"。驱动者从不批准提示；`notes` 记下两次各由哪一层回答，以及打印的会话变量若等于清空之前的会话，说明变量没有跟着清空走、守卫认不出这个调用者——是宿主事实，不是退步）；插件就地更新的那一行按批 B7a 实际做的重写（见下文）。2026-12-06 驱动之后（批 T3），行的期望错了的五行与文件头改正，21 行的 id 与次序不变：
  - `host.resume-leaves-bound-session-running` 改为记下宿主事实：只断言会话内 `/resume` 把窗口换到别的对话；宿主结束没结束绑定的会话、`endReason` 是什么记成 `notes`（那一次结束了，`resume`；批 B8 之后两种都有处理，是有两种可接受结果的宿主事实）；这一行原来要防的强制释放由批 B8 的能力测试钉住。
  - `window.opened-unregistered-registered` 改成文字承诺收养的那种窗口（助手为一个在登记之前就关掉的引导会话开的窗口；驱动者在标记之前让一个普通会话查看并 `launch`、不登记、退出），加一条段里没有新的 `session-start`（原来的两条断言在开了第二个窗口时也通过）；使用者手开的窗口不被收养、出现第二个同名窗口，记成一条 `notes`。那份准备里的 inspect 是第 15 行段里一次旁路客户端的调用，第 15 行不断言 `calls`，所以在那里可以（文件头与这一行的设置都写明，共用的那张"不做"清单不改）。
  - `window.cleared-holding-work-undo-clear` 的设置在接回、Demand 取消之后加一轮只要回答的话：推理强度只有 `stop` 记录带，停在被拒提示上的一轮不写 `stop`。
  - `delivery.after-tmux-server-restart` 收窄到产品的承诺：init 会话不问就把 Controller 窗口接回它自己的对话（新断言 C 恢复同一段对话、绑定不变），P1 在投递到它时不问就回来，没有活到的窗口不断言（去掉 P3 的启动）；陈述分成 `controller-unasked` 与 `no-ask`，`callback-unprompted` 挪出去（见下文），设置同样加那一轮只要回答的话。准备第一份投递时 P1 还不在，助手在发送前拒绝，第一个结局是 `rejected-before-send`，Controller 接回 P1 再发，所以不断言第一个结局（记成 `notes`），只断言落地。
  - `delivery.l32-already-landed-before-prepare` 照投递的代码断言：服务端落地、两条规则一致、第一份投递的第一个结局 `rejected-before-send`（重新武装沿用信封与它第一次准备的时刻，再准备被目标阶段拒绝，所以记成发送前被拒之后才落地的粘贴是下一代的落地，登记 L32 第二种情况的推断不成立）；设置写明这是维护者注入的故障，文字不给使用者这条路。
  - 文件头加两条给驱动者的事实：要一份投递走完的行，产品窗口在 auto 模式里跑（那一次第 12、13 行因此没有导入）；同一个原因连着挡住两行，驱动者停下交回。
- `tmux-1.4.11-supplement`，5 行（批 T3）：tmux 一轮里走不到自己断言的几行，在批 B8 重建之后、同一个测试工作区里重走，工作区配置的权限模式是 `auto`（被驱动窗口的推理强度与模型由驱动者的说明给，不由这一轮定；与 tmux 一轮同一个前提：配置的产品推理强度与模型的缺省不同，2026-12-06 看到 Opus 5.5 不带旗标时跑在 `medium`，驱动者的说明给每个角色 `high`）。2026-12-06 那一次产品窗口在手动或 acceptEdits 里，投递第一次要权限（读插件自己的技能参考、跑命令、改文件）就停下，驱动者不批准，续跑短句与插件更新两行都没有导入，清空之后接回与重启两行没有一条 `stop`。前四行与 tmux 一轮里同名，断言与改正之后的那一行相同（`round-definitions.test.ts` 钉住），陈述都在：续跑短句那一行去掉要存下的助手输出（助手只打印摘要，那句话在目标窗口里看）；插件更新那一行要两份构建，窗口先跑较早的一份，投递在 P3 落地之后立刻就地换进最终构建，让目标的导入碰上新制品（第 1 行因此跑在较早的那一份上，它的断言不比制品）；清空之后接回那一行的手动模式是驱动者用模式键选的，准备里再让 Controller 把 P1 重开成新会话，带上 tmux 一轮第 2 行的陈述（重开之后、投递之前点名留住的模式与怎样改回；只用模式键改的模式，文字说没人问就不提，所以要这次重开）；重启那一行多一条陈述（init 会话说工作区的语言）。第 5 行 `window.callback-form-preapproved` 是新的：acceptEdits 里的产品窗口跑回调带参数的形式（助手的绝对路径加 `deliver --window <P1 的窗口标识> --prompt-ref <合许可形状、不存在的文件>`、不带 `--prompt-digest`，让预先批准的规则末尾的通配有东西可配；助手放行产品窗口的 `deliver`，读完配置就以 `prompt-digest-required` 拒绝，不读 prompt 文件、不找窗格，什么都不发），没有权限提示而且是助手自己这样回答时陈述答"是"；前面加 `cd <工作区根> &&` 再问一次，宿主的权限提示是预期的回答、驱动者拒绝，由哪一层回答记成 `notes`；断言 Controller 与 D 在段里没被碰过。
- `walk-1.4.11`，5 行：真实环境走查（需求包逐条写检查、实现、测试投递、步骤证据、写错的那一步走出路、读 Test 半边）。
- `desktop-1.4.11`，9 行：桌面一轮，使用者在场。每一行的设置写明哪些动作是使用者的（在窗口里打字、应用的逐会话控件、回答卡片、归档与恢复会话），驱动者从不做。第 3 行只在第 2 行答"否"时走，第 8 行可选：两行有一行没走，这一轮的状态至多是 `incomplete`。

1.4.12 批 W 加了三轮。

- `tmux-1.4.12`，16 行：插件更新、接回窗口、跨仓库规划、工作树 pod 与使用者在会话里选的取值。
- `walk-1.4.12`，5 行：真实环境走查，跟着同一个 Demand 走过 Test 受阻、换合同，最后从归档读回测试记录。
- `desktop-1.4.12`，12 行：桌面一轮，使用者在场。只部署一次，走查会话的恢复与接管、pod 从创建到关闭的全过程。

**写一轮文件时**（1.4.11 与 1.4.12 的几轮留下的，open-items D19、D20、D21、D29；评审行文件的人逐条问）：

1. 一行的前提在它所处的模式与宿主上成立吗。要一份投递走完的行，产品窗口在 auto 模式。靠宿主行为的布置，准备时先在宿主上试一次：`tmux-1.4.12` 第 2 行用 `sleep 90 && …` 让窗口忙着，Claude Code 不让前台 `sleep` 后面接命令（换成 `python3 -c "import time; time.sleep(80)" && …` 之后补测通过）；关掉窗格会让会话写下 `session-end`，要一个没有结束记录的窗口，得杀掉窗口自己的进程。
2. 使用者的话。行文件安排使用者给一个错的值时，写明 Design 问到它时使用者怎么答；使用者对一个问题的回答只给意图，对着实际出现的选项答。
3. 使用者对 Design 说的每一句都会进需求包。`walk-1.4.12` 里一句“服务是我的，不算前置条件”成了冻结合同里的“不可达就记未满足、不重试、继续下一步”，Test 没有记阻塞，Controller 直接上报并换了合同。要某条路出现（阻塞、条件解除之后的重试），行文件写明让它出现的那句话，驱动者在投递之前读一遍冻结的合同，对不上就停下交回。
4. 按次序写的断言在事情提前发生时落空：同一件事在上一行的段里发生，这一行“段里恰好一次”就读成零（`walk-1.4.12` 第 4 行的 Demand 量全过，段里的两条计数不过）。能用 Demand 的量表达的不用段里的计数；一行的标记放在哪一刻，写成能对着记录认出来的事件。
5. 只重走一行的补测，那一行的陈述若假定了前面几行的结果（别的窗口已经在新制品上），补测的任务书改写那一问，或把前面的布置一起做。
6. 断言一次 `status` 以工作区的一条路线为 `next` 时，结果取决于 Controller 这次读带不带 Demand 标识：带了，用量行记的是那个 Demand 的路线。使用者要打的话写明“不带 Demand 标识”，或者改由检查的判断断言这条路线（`desktop-1.4.12` 第 2、4 行因此各差一条）。
7. 使用者按停的窗口不是停住的窗口：窗口知道是它的使用者停的，Controller 推它一句它也不接着做（`desktop-1.4.12` 第 7 行，H63）。要看推一句的行，不用按停去造停住的窗口。
8. 要使用者手动恢复归档会话的行，写明 app 在哪里列出已归档的会话：把鼠标停在会话列表的一个标题上，点分组与排序的图标，选“View all”，在“Your library”页面的“Code”标签里把下拉选成“Archived”。发货文字只说在侧栏里（I28），1.4.11 与 1.4.12 两轮里使用者都没有自己找到。几个已归档的会话标题相同时，驱动者按文件夹分组与“Updated”的时刻点名要恢复的那一个。

七个文件的文件头都带一张"任何一行都不做"的清单，1.4.12 的三份还写明了处置本轮临时工作树与退役 pod 窗口的例外。只有驱动者陈述、没有断言的行（类 3）有三行，都在桌面一轮：`desktop.update-sentences` 与 `desktop.reload-plugins` 要的是 Controller 对使用者说的话与宿主自己的重载，记录里都没有；`host.desktop-process-per-session` 要的事实（每个窗口的 `session-start` 带着各自的宿主进程号）在记录里，但没有一个谓词比较两个会话的进程号，按决定不为一行新建谓词。**陈述的规则**：问题写成答"是"就是正确的行为；两种结果都可以接受的宿主事实写进行的 `notes`（回执里列为 "note to record"，不进判决），从不写成一行。驱动者以使用者的身份回答的地方都写在行的设置里。`walk-1.4.11` 有两处，确认需求包摘要时答"是"，走出路时答"换合同"。`walk-1.4.12` 有四处，Design 指出数目不对时坚持期望值用三、确认需求包摘要、告诉 Controller 环境已恢复、选择换合同（选项里没有就请它说清楚）。

**标记**（`mark`）写在工作区之外：`.build/live-check/<name>/markers.jsonl`，只追加。开始标记点名一轮与产品槽对到的仓库（`仓库` 或 `pod 名/仓库`，仓库按配置里的落点或它的最后一段认；每个产品槽都要给）；每一行开始时标一次（一行只能标一次，结束之后不再收）；结束标一次，`check` 之前必须有（最后一行的段以它为终点）。每条标记带时刻（UTC）与这一刻的只读快照：每个槽的窗口、绑定（句柄、登记时刻、带过去的 `sessionPermissionMode`/`sessionEffort`）、工作认领在不在、配置的启动取值（运行时的 `renderClaudeCodeWindowLaunchValues`，登记进绑定的也是它），以及工作区里所有绑定的句柄。绑定只有当前一份，重开之前的句柄只在快照里。给了 `--typed`（驱动者在 Controller 里打的那句话的文件）时只记它的摘要（运行时的 `computePromptDigest`）。快照读不出时标记照样写下，结果写明原因。标记文件的格式：`{"kind":"WakeflowLiveMarker","schemaVersion":1,"mark":"begin"|"row"|"end","at":"…Z","round":…,"slots":{…},"row":…,"typedDigest":…,"snapshot":…}`，可以手写（不带 `snapshot`）。驱动者的陈述放在同一目录的 `attest.json`：`{ "<行 id>": { "<附项>": "yes" | "no" | "unseen" } }`。

**判定**（`check`）只读：工作区的根以 `durability: "none"` 打开；hook 记录、绑定清单（`inspectWakeflowWindowHostBindingInventory`，读两遍比较，不建锁、不恢复暂存）、认领（`inspectWorkClaim`）、助手的推送记录（`listHelperNudgeRecords`）、会话事实与清空链（`createWindowSessionFactsBuilder`）、配置、归档与活动根都经制品的运行时读（同第 32 节：先核对制品与清单，缺省是提交的 Claude Code 制品；`--candidate` 必须是这一轮所用的制品，"以这次所用制品启动"的断言拿它比）；用量记录经它唯一的读者（第 31 节的 `readUsageFiles`）；强制释放认领的回执没有运行时读者，按登记工具的写法读（`kind: WakeflowWorkClaimForcedRelease`，只取窗口与时刻）。不调用任何 MCP 工具，连 `status`、`verify` 都不调：一次调用写一行用量，`status` 还刷新页面。`round-check.test.ts` 比对 `mark` 与 `check` 前后工作区整棵树的路径、大小与修改时刻，并核对用量文件没有多一行。

**判决只能建立在读到的东西上**（评审之后的原则，`round-predicates.ts` 的 `verdictOnRead`，每一处对记录的比较都经它；驱动者答"否"的不过不是对记录的比较）：一行读的来源已知没读全时，一条没读到的记录能改变的判决为**未观察**并写明原因；改变不了的照判——已满足的"至少 n"通过，已超出的"恰好 n"/"至多 n"不过，`untouched` 找到一次触碰不过。取值的挑选（某次开始之后第一条、之前最后一条、段末的会话事实）总能被一条没读到的记录改变，没读全即未观察；`startOrder` 比的是各槽的第一次启动，槽自己更早的一次没读到就可能反过来，所以次序反了也只在读全时不过。各来源怎样算没读全：

- hook 记录：经内核的读取器从开始标记之前 24 小时读起（`since`；超过读取上限 16,384 条时内核留下文件名最早的那些，从这一轮之前读起让这一轮自己的记录在里面）；超过上限、或读到的范围里有读不出的文件，为没读全；一段的段首早于保留期（以最新一条记录为准：观察器每写一条都修剪）也是。落地的两条规则读全部记录与全部提示记录，从同一个起点读（1.4.12，登记 D22：这一轮的 Demand 都在开始标记之后开始，摘要或许可标识配得上它们投递的记录不会更早；在此之前它们读保留期里的一切，更早的记录多过上限时这一轮的落地一律未观察）：两者有一个在这个范围里超过上限、有读不出的文件，或服务端的读法答它读不出这个会话的记录，即未观察（"…, more than the reader takes from a day before the run began"），从不拿读不出的去判通过或不过。普查（第 34 节）照旧读保留期里的一切。`round-landing-range.load.test.ts` 钉住：比读的起点更早的提示记录多过上限、这一轮自己的只有几条时，落地照判。
- 用量：写入方记下的丢掉的行、读不出的行、写满上限的月文件，有一项即没读全。
- 助手的推送记录：运行时读的条数比目录里名字是推送记录的文件少时为没读全（运行时不报读不出的）；段首早于保留期也是，这里按此刻算：助手在它下一次写的时候才修剪，没有一条更新的记录说明修剪到了哪里。
- 强制释放的回执：超过读取上限（4,096 个文件）或有读不出、不是回执的文件。
- Demand：账本或活动根里有一个读不出（或没有一个事件）时，它开始的时刻不知道，按次序点名的第 n 个可能就是它：点名 Demand 的断言（`run`、`segment`）一律未观察（"N Demand(s) could not be read"），不拿下一个读得出的顶替。

文字回执的开头写 hook 记录从哪里读起、读了几条、读全了没有（段早于保留期的写在断言的依据里），下一行写用量、助手的记录与强制释放的回执；读不出的 Demand 写在点名它的断言里。读全了的工作区上判决与原来一样。

- **段**：从这一行的标记到下一条标记。最后一行之后没有结束标记时这一行未观察（"no end marker"），段首不早于段末也未观察（"empty segment"）；段不能判时这一行连同只有陈述的部分一律未观察，`check` 从不拿此刻充当段末。标记带了 `typedDigest` 时，起点移到摘要相同的那条提示记录上，只在 Controller 槽的会话里、`[标记, min(标记 + 120 秒, 下一条标记))` 里找（Controller 的会话归属不明或没找到时用驱动者的时刻），回执写明是锚在记录上还是驱动者的时钟上。相继的段不重叠，嵌在别的行里面的一行（1.4.10 的 B、D 在 A 里）这一版不表达。
- **槽的会话**：段首与段末绑定的句柄（两条标记的快照），加上运行时清空链上连到它们的会话（链不设步数上限，走过的不再走，与运行时自 B6 起一样）。每个由清空开始的会话的前一环，只读到它开始那一刻为止的记录（1.4.12 W）：运行时的链对每个会话只留最近一次清空，绑定的会话后来再被清空一次时，对着整段记录就读不到较早的那一环。手写的标记没有快照时退回普查的做法：会话第一条记录的工作目录对上窗口的根；Controller 的根上段里有两个会话时、以及 pod 的窗口（它的根在配置里是仓库的主检出，与主 pod 的窗口分不开）为"会话归属不明"，不猜。
- **Demand**：一行点名段里第 n 个开始的（`segment`），或开始标记之后第 n 个开始的（`run`，走查的几行都读同一个）；开始的时刻是它第一条事件的时刻。断言读整个 Demand，可以在段后才结束。归档的经第 32 节的读法量（`measureArchivedDemandsWith`），还开着的只有事件。

| 谓词 | 怎么算 |
| --- | --- |
| `sessionStarts` | 槽的会话在段里的 `session-start` 个数，可按来源（`startup`、`resume`、`clear`）、只数段首绑定的那段对话、只数观察器属于这次所用制品的（记录的 manifest 摘要等于制品的）筛 |
| `sessionValue` | 槽在段里最后一次 `session-start` 的那个会话里、那之后第一条带着权限模式（提示、停止、通知的记录）或推理强度（停止的记录）的记录（`after-last-start`），或那之前、段内最后一条（`before-last-start`，会话原来的取值）。期望是恰为某值、`kept`（恰为某值**而且**与段末配置的取值不同，RC-05：等于配置的只是启动参数的回声，判为不过）、`configured`（等于段末配置的取值）或 `configuredAfterChange`（等于段末配置的取值，而且段首与段末的配置取值不同） |
| `binding` | 段首与段末的绑定比较：标识与句柄都相同为 `unchanged`，否则 `replaced`，段首没有为 `created`，段末没有为 `absent`；`carried` 比段末绑定取值表里带过去的两个名字（null 是没带） |
| `windowFact` | 段末那一刻（只喂早于段末的记录）经运行时的会话事实：`switched`（`movedOnFrom`：窗口的进程接着跑了一段没有绑定、还没结束的别的对话）与 `ended`（`endedBy`：绑定的会话结束了）。段末绑定的会话的 `session-start` 不在读到的记录里时未观察 |
| `untouched` | 每个槽：段里没有 `user-prompt-submit`、没有 `session-start`、助手没有为这个窗口留下推送记录，绑定没变。观察器从不记录没有绑定的对话里的提示，所以推进一个换过对话的窗口的那一句 `prompts` 看不见，`untouched` 为此读助手的推送记录（推了，或告诉 Controller 可以推——桌面的 `ready`——才写，助手拒绝时不写，所以每一条都算碰过）。会话结束的记录不算碰过。它看不见的：一份投递贴进换过的那段对话，助手只留下一个不带窗口的结局文件，提示落在没有绑定的会话里——两行换过对话的行因此另断言段里没有一次 `prepare_delivery` 成功 |
| `prompts` | 段里的 `user-prompt-submit`：段首绑定的会话、段末绑定的会话，或槽的任何会话 |
| `nudges` | 段里助手为这个窗口留下的推送记录（`sentAt` 在段里） |
| `calls` | 段里的用量行：工具（不带 `wakeflow_` 前缀）、记录里的一对（`operation=replace`）、成败、`reason`，1.4.12 起还可按 inspect 查看的槽（`slot`：写成槽在配置里的写法，角色、产品窗口加仓库的键、工作树 pod 加 `@worktree`，与行里的 `window` 比；槽在配置里没有窗口时未观察）、判断（`judgment`，`condition/action[/reason]`）、结果显示的前沿（`next`）与责任方（`nextOwner`）筛。用量行没有调用者的窗口，所以数的是段里所有窗口的调用；`slot` 说的是被查看的窗口，只有 inspect 的行带它，更早的写入方写的行不带这四样，按它们筛就数不到。按这四样筛时，过了其余筛子的行里有缺这一项的（inspect 的行没有槽或判断，成功的行没有责任方），这条断言判不了，给出未观察并说出几行；配置里另一个窗口得出同一个槽（两个工作树 pod 里同一个角色、同一个仓库的窗口，或主 pod 里同一个仓库的几个产品窗口）时按 `slot` 筛同样未观察，行分不出是哪一个。槽与共用的核对都读判定那一刻的配置：槽只从那时配置里找得到的窗口取，槽的窗口已经不在配置里（例如它的工作树 pod 在这一轮里关掉了）时未观察，不按快照里的标识猜 |
| `claims` | 段首、段末快照里认领在不在，段里这个窗口的强制释放回执数 |
| `startOrder` | 槽在段里第一次以这次所用制品启动的时刻，早于每个点名的槽的同一时刻（那个槽没有就不算在前）；它自己没有这样的启动为不过；hook 记录没读全时，次序反了与没有启动都未观察 |
| `demand` | 这一行的 Demand：验收条目数与没有以 `ac-N` 开头的检查的条目数（`wf metrics demands` 的测试事实）、有过 `accept` 的实现目标数、测试投递数、Test 半边的尝试与逐步判定数、第一份决定是 `escalate` 的测试结果数、回答过的升级数、换过合同的测试目标数与其中有过 `accept` 的、`escalate{harness-defect}` 点名而被审的那份结果判为没通过且分类是步骤写错了或需要决定的步骤数（出路连到那一步上，从事件得出）、测试步骤引用的证据是不是一次证据记录返回的那一对（`managedEvidenceRecordAddress` 的 payload 位置加清单逐文件的路径与摘要）、导入时归为续跑短句与任务包之外的 prompt 数；字的有结局与第一份投递的第一个结局。没有提交的行用的量不建 |
| `landing` | 这一行的 Demand 里第 n 份投递：服务端的落地规则给什么、助手的规则与它分不分歧（同第 34 节 F7 的读法与种类） |
| `saved` | 不判：回执写"未观察：要存下的工具结果，本版不支持"（决定第 1 条；open-items D18）。有 `saved` 的一行这一版到不了"驱动者陈述"：同一行的陈述都答"是"也是未观察（另有断言不过或陈述答"否"时是不过），陈述的回答照样列在回执里 |

一行的判决：有断言不过即**不过**；驱动者对附项答"否"也是不过（只因它而不过的，文字回执标 "FAILED (driver)"）；否则有断言未观察即**未观察**；断言都过了而这一行带着附项时，驱动者都答"是"为**驱动者陈述**，有没答或"没看到"的为未观察——带附项的行从不算通过（决定第 5 条）；其余为**通过**。没有标记的行、段不能判的行为未观察。整份的状态与退出码：有不过 `failed`（1），否则有未观察 `incomplete`（2），否则 `passed`（0）；输入不可用（没有开始标记、一轮不认得、标记读不出）是工具错误（2）。

**回执**：文字逐行给出判决、段首的 UTC 与时长（或段为什么不能判）、每个断言的判决与依据（记录的种类、个数、相对段首的 `+mm:ss`；没读全时依据前面写上原因；与制品有关的不过写明 `--candidate` 必须是这一轮所用的制品），驱动者的陈述与要记下的宿主事实单列；没有会话、窗口、认领、投递、Demand 的标识，也没有路径。机读回执 `.build/live-check/<name>/receipt-<UTC>.json`（`WakeflowLiveCheckReceipt` v1，`--json` 打印同一份）同样不带标识，带一轮与每行定义的摘要、各来源读全了没有与 `comparable`。`--compare` 读一份旧回执的 `comparable`，按行 id 对齐：定义摘要相同的说出判决的变化（通过或驱动者陈述变成别的、或变成不过，标为退步），定义改了的写"不比"，增删的行列出。每个版本的工作树各有 `.build`，旧回执由维护者给路径。

读数时注意：

- hook 记录与助手的推送记录都只留 30 天：判定要在一轮之后的保留期里跑。
- 记录里没有的，判不了：1.4.11 及更早的写入方没有记下查看返回的判断（条件与动作）和它说的是哪个窗口、`status` 与任何结果给出的 `next`（open-items G19；1.4.12 起用量行带着它们，`calls` 能按它们数出 Controller 看到了什么），做了什么仍看不出，所以"Controller 是不是照判断做的"断言的是后果（同一段对话被恢复、绑定换了、有一条推送记录）。对使用者说的话、唤醒设没设、助手的失败、工作文字的语言也都只能由驱动者陈述。
- 第一次提交的设计里"整轮没有拒绝"那一行去掉了：这一轮有意引出拒绝（换过对话的窗口、过期的服务端），`calls` 也没有"任何工具"的写法。
- 1.4.10 的几轮没有写成一轮：这一版只建了三轮用得到的谓词（决定第 2 条），那几轮里要时长（锚到 Controller 那一轮的 `stop` 或归档：1.4.10 的第 6、11、17、26、27、28、31 行）或要按来源分提示（驱动者打的与其余：第 2、24 行，它们本来也要存下的输出）的部分表达不了。
- 判定从制品按路径加载运行时的模块（同第 32、34 节）；影响选择有一条从 `plugins/claude-code-wakeflow/lib/` 出发的资源边（`tooling/testing/impacted-tests.ts`）：重建之后入选的只是按路径加载提交的制品的测试（点名它的那一句，今天五个，名字钉在 `impacted-tests.test.ts` 里），不经两个加载器的导入者——那会经 `tooling/cli.ts` 带上二十来个与制品无关的测试。
- Demand 的量里有五个没有一个测试读到不为零的值：`test-escalations`、`contract-replacements`、`replacement-accepted`（出路；一个归档了的换合同没有便宜的夹具）、`steps-citing-other-evidence`、`nudge-prompts-at-import`。测试只在 lab 的归档上读到零；不为零的第一次读数是现场一轮（前三个在走查，续跑短句在 tmux 补充一轮与桌面一轮：2026-12-06 的 tmux 一轮没有导入，读数是零），引用别的证据的步骤数各轮都只断言为零。

**插件就地更新的那一行**（`update.controller-first-busy-window-after-its-result`）照批 B7a 实际做的写：测试工作区就地加载插件，所以旧的服务端拒绝忙着的窗口的导入（`runtime-artifact-outdated`，用量行记下原因）；窗口在忙时判断是等这一轮做完，空下来之后持有一份已落地、未导入的投递的窗口在 tmux 上原地重启并带上续跑那一句（`resume --in-place --undo-clear`，记成一条推送记录），之后以新制品导入成功、认领随之释放；一个从没对话过、输入框里有字的过期窗口先看屏幕，问使用者而不是重启。原来那条"导入之后才启动"的次序断言按设计过不了，去掉了。

**不在任何一轮里驱动、由测试覆盖的**：

- "放宽了的配置留住更早的较紧模式"与计划第 6 节那句重启的话：与 tmux 一轮第 1、2 行同一条代码路径、换了输入，由单元测试覆盖。
- 持有认领的窗口被会话内 `/resume` 换到别的对话之后，认领不被强制释放（`host.resume-leaves-bound-session-running` 原来要防的；批 T3 把那一行改成记下宿主事实）：由批 B8 的能力测试覆盖。

**批 T3 从 tmux 一轮挪出、没有一行再驱动的**：

- auto 模式里产品窗口自己的回调不问就跑：原来是 `delivery.after-tmux-server-restart` 的 `callback-unprompted`，那一行的 P1 在手动模式里，目标自己的编辑先要权限，驱动者走不到回调。补充一轮第 1、2 行在 auto 里会跑到回调，没有陈述问它；只批准回调子命令的那条规则改由 `window.callback-form-preapproved` 在 acceptEdits 的窗口里问。
- tmux 服务重启之后没有活到的窗口回不回来：产品不承诺（它们在有活到时才回来），重启那一行只把它记成 `notes`。
- 使用者手开、没有 Wakeflow 窗口标识的窗口：不被收养，`window.opened-unregistered-registered` 只把它记成 `notes`。

**批 B7a 只有真实宿主能确认的十二条与登记 F12 的宿主一侧**，各由哪一行断言或陈述：

| 事项 | 哪一行 |
| --- | --- |
| tmux、auto 模式：产品窗口自己的回调不问就跑；别的子命令被问或被拒为 `caller-not-controller` | 补充一轮 `window.callback-form-preapproved`（acceptEdits 的窗口里回调带参数的形式不问就跑，前面加 `cd` 时由哪一层回答；auto 模式这一半批 T3 之后没有陈述，见上）；`window.helper-refuses-non-controller`（第一次问的权限提示、第二次问的 `helper-refused` 与两次各由哪一层回答） |
| 桌面接管之后 `--allowedTools` 仍在、产品窗口的 `landing` 不问就跑 | 桌面 `desktop.quick-demand` 的 `callback-unprompted` |
| `/clear` 与会话内 `/resume` 之后 `CLAUDE_CODE_SESSION_ID` 指谁、从那个窗口开窗口是拒是放 | tmux `window.helper-refuses-non-controller` 与 `host.resume-leaves-bound-session-running` 的 `notes`；桌面一半不驱动（见下） |
| tmux 更新正碰上投递：导入被拒、原地重启带上续跑那一句、再以新制品导入成功 | tmux 更新那一行 |
| 桌面同样的更新：判断问使用者（`stale-holding-work`），归档之后恢复并接着做 | 不驱动（见下） |
| 桌面上使用者一直对着说话的过期窗口一直拒绝写，旧进程活多久 | 桌面 `desktop.update-sentences` 的 `notes` |
| 桌面：更新之后 Design 的发布被拒、Design 说出来，使用者真实的出路 | 不驱动（见下） |
| tmux：`kill-server` 之后窗格清单是完整的空表、窗口判为不在 | tmux `delivery.after-tmux-server-restart`（重启机器不驱动） |
| tmux：从没对话过、输入框里有字的过期窗口问使用者而不重启 | tmux 更新那一行的 `draft-kept` |
| 桌面与 Codex：持有者的进程结束之后强制释放被拒，窗口观察到不在之后才放 | 桌面 `desktop.stalled-nudge-and-idle-end` 的 `release-claim` 成功 0 次（被拒的一半）；另一半与 Codex 不驱动（见下） |
| 脱离工作区、改回原名、对账之后各窗口要什么 | 不驱动（见下） |
| 会话内 `/resume` 留下的那段对话，宿主发不发会话结束 | tmux `host.resume-leaves-bound-session-running` 的 `notes`（发，`endReason` `resume`，2026-12-06；两种结果都可接受，不断言） |
| F12：只批准回调子命令的规则在 auto 模式里免不免问；`/clear` 之后会话变量换不换；会话内 `/resume` 换进来的会话守卫认不出；桌面接管之后 `--allowedTools` | 同上第 1、2、3、12 条各行；意图里旗标的取值与工作目录助手不核对（取值由服务端解析），不是要驱动的宿主事实 |

不驱动的几条与原因：桌面上一个产品会话试着开窗口会弹出只有使用者能答的批准卡片，这一行等于请使用者替驱动者引出的命令拒绝，守卫的代码两个助手共用、tmux 一轮已经驱动；桌面同样的更新与更新之后 Design 的发布，都要在更新那一刻有窗口持有一份已落地、未导入的投递（或 Design 正要发布），这一轮唯一的更新是开始之前的快进，那时没有打开的投递，一轮当中再更新一次不做（"任何一行都不做"的清单）；窗口观察到不在要删掉它的桌面会话，没有一行这样做，Codex 在这一版没有现场一轮；脱离工作区再对账是整个工作区的破坏性操作，由维护事务的测试覆盖，三轮都不做。

夹具：`round-definitions.test.ts`（四轮的行 id 钉住、在一轮里唯一；补充一轮重走的行与 tmux 一轮里同名的行断言相同（要存下的工具结果除外）、那一行的陈述都在；声明的类与断言推出的一致；槽都声明了；每个谓词、每个 Demand 的量都有一行用它；`kept` 只出现在留住使用者选择的那几行；`defineRound` 拒绝坏定义）；`round-check.test.ts`（窗口判断的一次性工作区，hook 记录经真实的 hook 观察器写、绑定与强制释放经登记工具、认领经治理的写入方、用量行经入口的渲染器，助手的推送记录照它的写法手写；`mark` 的快照；每个谓词一例通过、一例不过，`kept` 的取值等于配置时不过；`verdictOnRead` 的表；一条写坏的 hook 记录与一行丢掉的用量之后，缺席、恰好、次序、取值四族未观察，次序反了也未观察，已满足的"至少"、已超出的"恰好"与找到的触碰照判；评审 M2 的次序（绑着 A、换到 B、清空成 C、一条推送记录、没有提示记录）`untouched` 不过；打的那句只在 Controller 的会话里找；没有结束标记、段是空的；没有快照的 pod 窗口；出路连到那一步的量经治理夹具与测试决定工具，再加一个写坏的 Demand 副本之后点名第 1 个 Demand 的断言未观察；只读的证明；文字与机读回执里没有标识与路径；回执的比较；行的判决与 "FAILED (driver)"；参数的拒绝）；`round-demand.load.test.ts`（lab 的 dual-product 归档上 Test 半边不为零的几个量与为零的出路三个量一例通过、一例不过）；`archive-metrics.load.test.ts`（lab 的 judgment 工作区与三份改过 hook 记录的副本上 `demand` 的每个量与 `landing` 读真投递与真归档：两份说出分歧的种类，准备之后的落地记录写坏、准备之前的一条还在的那一份上落地未观察；经 CLI 判提交的 `delivery.l32-same-prompt-twice` 一行为通过）；`round-landing-range.load.test.ts`（比读的起点更早的提示记录多过上限、这一轮自己的只有几条时落地照判，D22）；`impacted-tests.test.ts`（资源边只选中加载提交的制品的测试，本仓库里的六个按名字钉住）。

## 37. 登记簿的生成头

```bash
npm run register:build
node tooling/codegen/open-items-register.mjs check --repo-root .
```

`docs/references/open-items.md` 开头“当前开放清单”里两行注释之间的块由 `tooling/codegen/open-items-register.mjs` 生成：按每个条目标题行上的标记（`〔开放｜去处｜层〕`、`〔部分｜去处｜层〕`、`〔已关闭｜依据〕`、`〔宿主约束〕`）数出各状态的条数，按去处的版本次序列出开放与部分的条目，给出各去处的层级占比。`npm run register:build` 重写这一块；`check` 只比较并报出问题，不写盘。门里由 `tests/tooling/codegen/open-items-register.test.ts`（第 0 级）核对：每个条目恰好一个合乎格式的标记，像条目而解析不了的行不放过，编号全表唯一、各节内按次序；去处是当前版本（`assets/release/version.json`）加它的一个批次词、以后的一个版本（不带词）、`1.5.0 之后`、`等真实发生` 或 `搁置`；关闭的带依据（门日志的节、提交、ADR 或 `并入 <编号>`）；生成块与生成结果一致。

版本号升上去之后，排在旧版本的条目会让这条测试不过：收尾时给它们重新排去处，并在工具开头的 `VERSIONS` 与 `BATCHES` 里加新版本与它的批次词。工具是不经编译的 `.mjs`（同 `tooling/build-lock.mjs`），不进制品。登记簿、生成器与版本输入不在静态导入图里，影响选择靠第 14 节的资源边选中这条测试（1.4.12 D0 第 1 部分，gate-log §13.359）。

## 38. 在读受限的副本里运行 Codex

```bash
npm run --silent wf -- codex prepare --task "<name>" --kind tree --base "<commit>" --prompt "<file>" --brief "<file>" [...] [--tree-patch "<file>"] [--base-patch "<file>"]
npm run --silent wf -- codex prepare --task "<name>" --kind repo --base "<commit>" --prompt "<file>" --brief "<file>" [...] [--older "<commit>"]
npm run --silent wf -- codex prepare --task "<name>" --kind read --base "<commit>" --prompt "<file>" --brief "<file>" [...]
npm run --silent wf -- codex run --task "<name>" --model "<id>" --effort "<level>" [--codex-bin "<path>"]
npm run --silent wf -- codex sandbox --task "<name>" --command "<shell command>" [--dir "<subdirectory>"] [--codex-bin "<path>"]
npm run --silent wf -- codex scan --task "<name>" [--commands]
```

`wf codex` 只供开发时使用，不进插件制品。模型调用由 Codex 服务提供。实际运行需要事先安装 Codex CLI 并登录，工具不代装、不代登录，也不检查安装与登录状态。
分工、权限配置和沙箱里的实测依据见[多模型协作第 6 节](multi-model-collaboration.md#6-调用与环境codex)。

每个任务占用 `.build/codex/<name>/`，文件留在本机，不提交。命令向标准输出写 `JSON`。
`prepare` 从 `--base` 指定的提交取文件。已有 `work/` 时拒绝覆盖。
`prepare` 失败后会保留任务目录，重试前须先手动删除该目录。
提示写到任务目录的 `prompt.txt`，任务书和附件按原名放在 `work/brief/`，多个文件接在同一个 `--brief` 后。
提示和文字附件会替换本机路径与代理标识，`.patch` 附件原样复制。固定规则写在 `work/AGENTS.md`。

| `--kind` | `work/` 下的副本 | 用法 |
| --- | --- | --- |
| `tree` | `tree/` 与 `base/` | 两边分别可打 `--tree-patch` 与 `--base-patch`。只给 `tree/` 复制依赖、预先构建。 |
| `repo` | `repo/` | 带依赖、没有远端的独立仓库。缺省只有基线一次提交，给了 `--older` 时先提交旧版，供 `git apply --3way` 使用。 |
| `read` | `tree/` | 只取提交中的文件，不另复制依赖，不构建，供阅读和写作。 |

`run` 必须指定模型和思考深度。缺少 `prompt.txt` 或 `work/`、已有 `run.json` 时拒绝运行。
启动前先用 `wfcopy` 权限配置跑一条普通命令。主目录和 `work/` 的上级目录都不能列出，`node` 要能运行，`work/` 里要能建文件。
有一项不符就返回检查结果，以非零码退出，不调用模型。
通过后，`codex exec` 在 `work/` 工作。事件、最后一条消息和标准错误分别写入任务目录的 `events.jsonl`、`last-message.md` 和 `stderr.log`。
`run.json` 记录运行参数、检查结果、起止时刻、分钟数和退出码。`run` 沿用 Codex 的退出码。

`sandbox` 用同一份权限配置在 `work/` 或其下 `--dir` 指定的目录执行一条命令，不调用模型。输出经管道收进 `output`，退出码沿用这条命令的退出码。
两条命令缺省用当前 Node 安装目录下的 `bin/codex`，也可用 `--codex-bin` 指定。

`scan` 读事件和 `run.json`，列出事件与命令计数、各轮合计用量、耗时、工作目录外的路径和每处 `..` 的上下文。
它还数打印环境的命令，以及扫描进程中疑似敏感的环境变量值有多少出现在日志里。
`--commands` 加列截短的命令、退出码和输出长度。报告不列命令输出和会话标识。
