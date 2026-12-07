# 架构决策记录索引

> 状态：`active`
> 建立日期：2026-09-03
> 上位文档：[docs/README.md](../README.md)

每个影响阶段边界、已确认约束、公共合同形状、层边界或旧能力取舍的决定，都在本目录留一份编号记录。记录的目的不是审批流程，而是让后来的维护者能回答"为什么是这样"。

## 1. 流程

1. 起草者按 [0000-template.md](./0000-template.md) 新建 `NNNN-主题.md`，状态 `proposed`，写明背景、选项、建议和后果。
2. 用户裁决后，状态改为 `accepted` 或 `rejected`，记录裁决日期。`accepted` 的决定回写到开发计划的约束表或阶段表，并在相关标准中落地。
3. 决定被新决定取代时，旧记录状态改为 `superseded`，头部指向新记录；不删除旧记录。
4. 进度日志只引用 ADR 编号，不重复其内容。

## 2. 状态词汇

| 状态 | 含义 |
| --- | --- |
| `proposed` | 已成文，等待用户裁决 |
| `accepted` | 用户已确认，进入执行 |
| `rejected` | 用户否决，保留理由 |
| `superseded` | 已被后续记录取代 |

## 3. 索引

| 编号 | 主题 | 状态 | 日期 | 影响 |
| --- | --- | --- | --- | --- |
| [0001](./0001-documentation-system.md) | 开发文档系统与权威顺序 | `accepted` | 2026-09-03 | `docs/` 结构、`CLAUDE.md` 与 `AGENTS.md` 的文档条款 |
| [0002](./0002-public-tool-surface.md) | 公共工具面：31 名称兼容还是重切后的新面 | `accepted` | 2026-09-03 | 计划约束 TSD-03 修订、E3 对比面改为能力映射矩阵 |
| [0003](./0003-host-effect-layer-ownership.md) | 宿主效果层归属：TS 内建还是交给 agent | `accepted`，同日修订为选项 D | 2026-09-03 | TSD-12：Agent 执行宿主写效果，Wakeflow 内建内容与验证；不建进程端口 |
| [0004](./0004-mcp-tool-catalog-size.md) | MCP 工具目录体积策略 | `accepted` | 2026-09-03 | 新增 TSD-13；Schema 组织、apply 请求形状、codegen 在 P1 落地 |
| [0005](./0005-demand-event-stream-read-path.md) | Demand 事件流读路径与快照策略 | `accepted` | 2026-09-03 | 新增 TSD-14；事件溯源仓储、authority context 在 P2 落地 |
| [0006](./0006-legacy-capability-retention.md) | 旧能力取舍：Pod、legacy 迁移、view、verify、窗口替换与租约 | `accepted` | 2026-09-03 | 新增 TSD-15；E3 对比范围与 L1 工作量 |
| [0007](./0007-rebuild-mandate-and-bottom-up-flow.md) | 架构重建授权、Agent 与 Wakeflow 职责边界、自底向上流程、债务删除守门、测试轻量 | `accepted` | 2026-09-03 | ADR-0003 修订；plan §8.1 分层、§11、§12 |
| [0008](./0008-discard-legacy-and-new-version-series.md) | 丢弃历史版本、新版本序列、E3 改为能力覆盖与场景验收、旧门退出 `npm test`、配置从 v1 起版 | `accepted` | 2026-09-03 | TSD-03 与 TSD-11 改写，新增 TSD-16；plan §9 整节；`package.json` 与 `CLAUDE.md`、`AGENTS.md` 验证条款 |
| [0009](./0009-execution-endpoint-and-host-effect-handshake.md) | 执行端点与宿主效果握手的统一模型：Wakeflow 定位、窗口管理三层拆分、工作声明与围栏令牌、宿主 hook 证据通道 | `accepted`，两处调整于同日确认 | 2026-09-04 | L1 切片顺序；宿主 profile 增加证据策略与 hook 声明；信封与结果 schema 增加围栏令牌；E4 产物新增 hooks |
| [0010](./0010-worktree-isolated-execution-and-converged-flow.md) | Pod 隔离执行与流程收敛：main 是 `primary` 的 pod、一 pod 一时一 Demand、worktree 归产品窗口并由宿主原生能力创建、合并在 Wakeflow 之外、只有 main 开关 pod、一条直线的流程 | `accepted`，首版任务粒度的 D1 到 D3 被用户的 pod 模型取代；未决三项于 2026-09-18 关闭（gate-log §13.92 D6、§13.94 D2） | 2026-09-04 | 配置 `pods[]`、Demand 身份 `podId`、窗口绑定、投递目标、结果 schema、状态投影、TSD-15、L1 切片 |
| [0011](./0011-requirement-package-as-single-handoff.md) | 需求包作为唯一交接物：取消确认记录与 TODO 摄入、两份文档加必需章节、两个确认点、一个总控一次一个 Demand、同窗口多任务沿用任务包 | `accepted` | 2026-09-04 | 能力卡 3、4、5；`publish_confirmation` 与 `intake_todo` 删除；能力映射矩阵；场景 `card-04` 重塑 |
| [0012](./0012-flow-convergence-callback-calls-testing-redesign.md) | 流程收敛：回传固定效果、三种调用形状、完成即归档、测试记录对比与失败分类、删除 redesign 改为 escalate | `accepted` | 2026-09-04 | 能力卡 4、5、6、7；能力映射矩阵；总览 F5 到 F9（已回写） |
| [0013](./0013-target-architecture-and-slice-plan.md) | 目标架构六层（补记二改为九层）、切片解剖、三种调用形状的内核实现、单一错误模型、foundation 收敛、20 个公共工具、L1 切片顺序 | `accepted` | 2026-09-04 | 计划 §8.1 L0 与 L1、§11；能力映射矩阵 §1.1 新工具清单；dependency-cruiser 规则 |
| [0014](./0014-runtime-recovery-and-completion-coverage.md) | 取消与提交边界、公开候选恢复、pod 临界区、验收全集及历史格式保持 | `accepted` | 2026-10-02 | 修复设计前四批；Q3/Q6/Q8 推荐默认值；运行时、Schema、skills 和进程回归 |
| [0015](./0015-hook-history-and-read-completeness.md) | hook 历史容量、读取完整性和损坏隔离 | `accepted` | 2026-10-02 | 分片与旧目录共读、有界查询、缺失制品诊断 |
| [0016](./0016-window-projection-publication-boundary.md) | 窗口绑定与投影发布的并发边界 | `accepted` | 2026-10-02 | 维护与注册共用绑定锁、目录补齐只创建、保留配置并发未决范围 |
| [0017](./0017-operation-scope-and-runtime-evidence.md) | 工作区操作作用域与运行证据主体 | `accepted` | 2026-10-02 | 共享/独占准入、当前配置与维护目标分离、运行身份拆分及版本化启用 |
| [0018](./0018-current-workspace-baseline.md) | 当前工作区结构作为首个支持基线；新建测试环境，不实现旧本地格式迁移 | `accepted` | 2026-10-02 | 取代 ADR-0017 的旧工作区迁移部分；保留并发、证据和同格式恢复 |
| [0019](./0019-codex-project-chats-and-execution-roots.md) | Codex 外层项目聊天、宿主启动根与角色执行根分离 | `accepted` | 2026-10-03 | 项目创建/回读、绑定准入、独立 Git worktree 与技能 |
| [0020](./0020-threat-model-and-trust-boundaries.md) | 威胁模型与信任边界：三类对手的立场、证据分级、状态转移归属表、ledger 禁入内容与已接受残余风险 | `accepted` | 2026-10-18 | Q5 的建议裁决；批次 3 的 F1/F2/F4/E2 按它落地，`--add-dir` 收窄、角色令牌、hook 记录链式摘要、工具子集待裁决 |
| [0021](./0021-release-model-and-platform-scope.md) | 发布模型与平台范围：正式版本号、一版本一字节、tag 打在 bump 提交上；只支持 macOS；Codex 版为 preview | `accepted` | 2026-10-18 | Q2/Q11/Q1 的裁决；`wf handoff` 新增 version-bytes 检查，制品 `package.json` 声明 `os: ["darwin"]`，三处描述与两份 README 写明范围 |
| [0022](./0022-first-run-guidance-separate-from-daily-use.md) | 首次引导与日常使用分开：引导会话只引导（`sessionProven`）、Controller 由助手开进配置的会话；教学只在 first-run 参考与 README"第一次使用"发生一次，日常只读 SKILL 与 status；空闲工作区 next 为 requirement-authoring | `accepted` | 2026-10-19 | F-L1-7、I1、I2、I5 的修复（§13.188） |
| [0023](./0023-hook-driven-window-activity-marks.md) | hook 驱动的窗口活动标记：观察器在已绑定会话按事件写 `@wakeflow_state`，助手 `mark` 设每窗口格式；UI 投影而非状态权威，不回轮询 | `accepted` | 2026-10-20 | 旧版复审 R1（§13.194）；落地见 1.1.1 批 1 |
| [0024](./0024-detach-repository-and-workspace.md) | 退出路径：`detach-repository` 与 `detach-workspace` 两个维护动作各有 preview/apply，走同一事务；五种只做删除的步骤按受管文本的精确准入判断能不能删；终态把 `wakeflow.config.json` 改名为 `wakeflow.detached.json`，账本、支撑面、检出、分支、插件 hooks 不碰并列出 | `accepted` | 2026-10-26 | Codex 审阅修复计划 §4 批 E、测试门与 1.2 计划 §3.7（open-items V7）；落地见 §13.217 |
| [0025](./0025-claude-code-window-transports.md) | Claude Code 宿主的两种窗口传输：tmux 与桌面会话并列一等；配置 `hosts.claude-code.windowTransport` 选传输、宿主提供传输表、共享层在门面准入时选 profile；启动模板加 `desktop-session`，`tmuxAsset` 改为中立的 `helperAsset`；登记观察加 `desktop { sessionId }` 与 `desktop-sessions` 存活观察；助手 `desktop.mjs` 三步开窗（`--bg` → `stop` → 伪终端 `--desktop --resume`）；投递用 `send_message` 返回值作 sendReturn、落地规则不变；维护按传输发布资产；场景链桌面驱动再跑一遍；不依赖 `start_session` | `accepted` | 2026-10-30 | 双传输规划 §4 批 K1、桌面适配方案 §2–§9（open-items X、Y）；落地见 §13.222（K1） |
| [0026](./0026-iteration-cadence-with-a-live-checkout.md) | 迭代节奏：开发检出直接作为插件来源时的部署、版本、tag 与现场——主干开发、派生分支即删；一个阶段一道门一次部署，重建前确认正式工作区空闲；`plugins/` 字节变化先 bump 补丁号，新能力推进小版本；每阶段 bump 提交推送后打轻量 tag 并真跑 `release:check`；小版本 tag 前两传输各一次现场，补丁 tag 只做触及的传输；正式工作区是受监督的桌面现场，不做试验 | `accepted` | 2026-11-08 | ADR-0021、规划 §3、CLAUDE.md Scope And Safety；gate-log §13.230 |
| [0027](./0027-landing-by-permit-identity.md) | 落地按许可身份判定：投递与回调 prompt 的最后一行带 `permitId`，观察器记进 hook 记录；摘要相符为 `hook-record`（文本完整），否则带身份为 `hook-record-identity`（文本被宿主改动），两者同样推进状态；完整性是事实不是门；回调同一规则；两个助手同一判定 | `accepted` | 2026-11-09 | ADR-0012、ADR-0025；open-items A3、X25、X27；gate-log §13.235 |
| [0028](./0028-read-only-git-commit-observation.md) | Wakeflow 只读地观察提交：`foundation/git` 的封闭只读能力（存在性、父提交、改动路径、补丁摘要、祖先判断）；目标导入结果时当场核对并记成提交证据，补丁正文在上限内随证据保存；提交号不存在则拒绝，其余不一致照实记录，拿不到结论记为未观察、不制造死路 | `accepted` | 2026-11-17 | ADR-0003、ADR-0009、ADR-0012；open-items K9；1.4 开发计划第 1 段 |
| [0029](./0029-call-shapes-and-confirmation-points-realigned.md) | 调用形状与确认点回到原来的决定：能由代码决定的下一步由代码走完；认领与引用类证据一次调用；评审与证据解耦；结局按文件引用交回；`next` 带标识、不每步重读 status；确认点仍是两个，完成不是确认点；快速 Demand（服务端的宏，接受即归档）；便宜的续接；拒绝可操作；按角色的工具目录 | `accepted` | 2026-11-17 | ADR-0011 D4、ADR-0012 D2；open-items K9；1.4 开发计划第 2、4 段 |
| [0030](./0030-result-report-event-upgrade.md) | 结果报告的事件形状升级一次：实现报告加逐条锚点的结论（通过、失败、受阻、未运行），两种报告加任务包之外收到的指示；旧事件经登记的升级步骤读入并记为"未记录"；这是升级器机制的第一次真实使用 | `accepted` | 2026-11-17 | ADR-0012 D5、ADR-0014；open-items H13、I22；1.4 开发计划第 3、4 段 |
| [0031](./0031-defense-retention-rule.md) | 防御的留存标准与减法的做法：留下的理由只能是"现场里拦对过"或"便宜且外部有先例"；与并发有关的防御等并发粒度的结论；四条保证不动；先调用路径后底层，底层按类别单独过门；每一类开工前给使用者清单并等点头，删了什么入册 | `accepted` | 2026-11-17 | ADR-0014、ADR-0017、ADR-0020；1.4 开发计划第 5 段 |
| [0032](./0032-storage-admission-and-durability-classes.md) | 存储：一次准入、按性质落盘、一个端口——私有区域在一次操作开始时准入一次，之后按句柄读；新建与替换各同步两次；权威记录同步、派生物与锁不同步；上层只经一个存储端口（1.4.2）；小版本之内不删公共请求的成员。两条补记修订：新建 3 次同步；只降七类锁，并且只降获取、释放与清理照常同步；派生页不降档；读与私有区域判定移到 1.4.2 | `accepted` | 2026-11-19 | ADR-0017、ADR-0020、ADR-0031；1.4.1 存储层计划 |
| [0033](./0033-kernel-advisory-locks.md) | 互斥交给内核：锁是在一个常驻文件上持有的内核咨询锁，持有者死掉就没有锁——属主记录、查看、退役、读者租约、锁的落盘档位全部删掉；锁名是封闭的十二个，放在一个私有目录里；按名字分的四类合并成每类一把；维护的门也换（"没做完"的记号是事务目录） | `accepted` | 2026-11-25 | ADR-0014、ADR-0017、ADR-0026、ADR-0032；1.4.4 计划 |
| [0034](./0034-local-usage-records.md) | 本机用量记录：公共 MCP 入口给每次公共工具调用往 `.wakeflow-local/runtime/hosts/<host>/observations/usage/` 的月文件追加一行（封闭词汇的记号、耗时、时刻、窗口角色、制品版本与 Demand id）；写入尽力而为，从不改变调用的结果；`src` 里没有读者，数只经维护者命令 `wf metrics usage` 出来；公共目录不变 | `accepted` | 2026-11-29 | ADR-0029、ADR-0031、ADR-0032；落盘归档表多一行；维护工具说明第 31 节 |
| [0035](./0035-layers-and-responsibilities.md) | 层级与责任：常驻窗口与执行者是两条轴；`src` 按放置表分核心（事实）、执行组（核心一侧的接口）、宿主会话层（只做适配），另有混合（pod）与层外；核心向执行者要四项必须一项方便（读得到任务包、带着证据导入结果、落地可证明、身份在许可之前定下、叫得回 Controller），窗口才有的东西只经路线的事实问；今天的三条路线与以后的三条（只写文字），一条路线的机制不进另一条；新机制先看宿主，每版收尾读宿主，换用宿主能力排在 1.5.0 之后；一个窗口操作的每一步归“宿主缺口”或“Wakeflow 自己的次序”，改步数要在任务书里写出前后。不搬代码，不加运行时守卫或依赖规则 | `accepted` | 2026-12-07 | ADR-0003、ADR-0009、ADR-0010、ADR-0025、ADR-0031；退场条件表的用法；此后每份批次任务书必读；登记簿 K30、L6 与“后果”各条由 1.4.12 的 D0 登记 |

## 4. 已在其他文档中确认、尚未转为 ADR 的决定

以下决定在建立本目录之前已经由用户确认并写入现行文档。它们继续以原文档为权威，不补写 ADR；后续若被修改，再以新 ADR 记录。

| 决定 | 权威位置 |
| --- | --- |
| TSD-01 到 TSD-11 开发约束 | [plan/typescript-reimplementation-plan.md §3](../plan/typescript-reimplementation-plan.md) |
| 资源处理归一标准 RH-1 到 RH-6 | [standards/resource-handling-standard.md](../standards/resource-handling-standard.md) |
| Demand 是唯一的事件溯源聚合；不保留 JSONL、双 authority、stream lock | [plan §13 E2 行](../plan/typescript-reimplementation-plan.md) 与 [progress/consolidation-gate-log.md §13](../progress/consolidation-gate-log.md) |
| 独占锁不自动打破失效锁，残留由 owner 显式退休（2026-11-25 起由 ADR-0033 取代：锁是内核咨询锁，持有者死掉就没有锁，没有残留可退休） | [ADR-0033](./0033-kernel-advisory-locks.md)；原先的 `src/foundation/filesystem/rooted-exclusive-file-lock.ts` 已删除 |
| foundation 禁止无 consumer 横向扩张 | [progress/consolidation-gate-log.md §6、§13.4](../progress/consolidation-gate-log.md) |
| 公共入口按四组拆分，保留单一组合根（1.4.5 主题 C 起不再分组：每个工具在所属切片的 `tool.ts` 里登记一次，目录按工具名收集，两个宿主的 MCP 入口共用一个服务体，gate-log §13.312） | [progress/consolidation-gate-log.md §13.64](../progress/consolidation-gate-log.md) |
