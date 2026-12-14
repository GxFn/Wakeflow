# 未决问题登记（open items）

> 2026-10-02 后续范围裁决：按 ADR-0018，当前结构为首个支持基线，旧开发版工作区不做兼容/迁移；§13.146 中有关 v1→v2 的实现已撤回。并发、投影、证据主体和当前格式恢复继续保留。以下旧迁移条目保留历史证据，不是当前待交付承诺。

状态：active。本表是项目未决问题、验证缺口与待裁决事项的唯一登记处；新发现追加到这里，关闭时写明提交与 gate-log 节。累计条目包含已解决项与历史证据，不等于当前未修复缺陷数。相关源码已纳入 `988a68ba`（基础原语）和 `6c57b134`（运行时与回归）；提交分批与验证见 §13.152。最新修复见 gate-log §13.161（Codex 阶段复审）与 §13.165–§13.168（技术债务批次 0–3）；2026-10-07 的[技术债务深挖](../reviews/2026-10-07-technical-debt-review.md)按当前代码逐条重判了本表的状态并排出处置批次，本表 2026-10-09 据此更正；深入反例与提案见 §13.145 / ADR-0017；前三批见 §13.141/142/143；深审复验见 §13.140 和 [可靠性与合同修复设计](../reviews/2026-10-02-reliability-and-contract-repair-design.md)；新复验优先于同条目内较早的“尚未测试”叙述。

来源：2026-09-26 只读深度分析（gate-log §13.132）。10 个分析角度各配独立复核，外加完整性检查补查的 3 个方向；134 条报告中 132 条经复核保留（95 条原样确认、37 条修正了表述或严重度），按同一根因合并为下列 13 个主题、106 项（§13.133 现场追加 8 项、§13.134 追加 3 项、§13.135 追加 6 项、§13.136 追加 1 项、§13.137 追加 1 项，§13.143 再追加 3 项，§13.144 追加 1 项，§13.150 追加 1 项、§13.151 追加 4 项，现为 134 项）。编号与分析报告页一致（问题 A1…O5，待裁决 Q1…Q12）；“计划阶段”指 §13.132 的路线图。严重度按用户影响计：高 / 中 / 低。

## 当前开放清单

每个条目的标题行在方括号之后带一个标记，四种写法：`〔开放｜去处｜层〕`；`〔部分｜去处｜层〕`（做了一部分，去处说的是余下的部分）；`〔已关闭｜依据〕`（依据是门日志的节、提交、ADR，或折叠进的条目 `并入 <编号>`）；`〔宿主约束〕`（宿主的性质，不是要修的缺陷）。去处是当前版本加它的一个批次词（1.4.12 的批次词由维护者 2026-12-07 定：`D0`、`T0a`、`T0b`、`N1`、`N2`、`R`、`T0c`、`E1`、`E2`、`E3`、`W`、`K30`、`工具`），或者以后的一个版本、不带批次词（`1.4.13`、`1.4.14`、`1.5.0`、`1.5.1`），或者 `1.5.0 之后`、`等真实发生`、`搁置` 之一；版本与批次词的清单写在生成器开头。一条开着的两半去处不同时，标记写早的那一半，另一半写在条目里。层是 ADR-0035 放置表的组：`核心`、`执行组`、`宿主会话层`、`层外`、`混合`；修改不落在 `src` 或随制品发布的文字里的写 `—`。条目里“状态：”一类的文字是历史，以标记为准。新条目加在所在节的末尾，编号接着排；改了标记之后跑 `npm run register:build`。

此前手写的清单（2026-11-09 收敛，止于 1.4.5）在 2026-12-07（1.4.12 D0）换成下面由标记生成的块，旧清单在 git 历史里（提交 `37a72ddc` 上的这一节）。

<!-- open-items:generated:start -->
本块由 `npm run register:build` 按各条目的标记生成，不要手改；`tests/tooling/codegen/open-items-register.test.ts` 核对它与生成结果一致。

按标记计数：开放 148，部分 76，已关闭 335，宿主约束 18，共 577 条。

| 去处 | 条目 | 状态 | 层 | 标题 |
| --- | --- | --- | --- | --- |
| 1.4.13 J | H63 | 开放 | 执行组 | 使用者有意停下的窗口被判为停住，推它一句也不会接着做 |
| 1.4.13 W | I28 | 部分 | 宿主会话层 | desktop 的文字两处与 app 不合 |
| 1.4.13 W | X40 | 部分 | 宿主会话层 | desktop 上接管之后的推理强度 |
| 1.4.13 工具 | D18 | 开放 | — | 现场一轮的判定还读不了驱动者存下的工具结果 |
| 1.4.13 工具 | D29 | 开放 | — | 1.4.12 的 desktop 一轮留给下一份行文件的四条 |
| 1.4.13 工具 | D31 | 部分 | — | 开一版时版本号、批次词表与条目的批次词没有在同一笔里改，登记簿的检查红了… |
| 1.4.13 讨论 | D27 | 开放 | — | 验证随规则一起长 |
| 1.4.14 | B15 | 部分 | 层外 | status 与 verify 每次把保留期内的 hook 观察记录全读… |
| 1.4.14 | B22 | 开放 | 核心 | 证据与创建 Demand 有同一类死路 |
| 1.4.14 | B27 | 开放 | 核心 | 取消 Demand 时原因不是规范文本，回答的是前置条件不满足而不是请求… |
| 1.4.14 | B30 | 开放 | 混合 | 换传输的维护中断之后，recover 的结果不带启动意图 |
| 1.4.14 | C6 | 部分 | 混合 | 插件更新检测只在同路径覆盖时有效 |
| 1.4.14 | C19 | 开放 | 核心 | 1.5.0 要写的三种新记录，读者要早一版发出去 |
| 1.4.14 | D24 | 开放 | — | 场景链的一条摘要字符串还写着 `hosts.codex model pr`… |
| 1.4.14 | E1 | 部分 | 宿主会话层 | Codex 闭环与 worktree 生命周期已验证，原生创建入口、平台… |
| 1.4.14 | E3 | 开放 | 宿主会话层 | 共享 reasoningEffort 的模型兼容性和根外 Codex w… |
| 1.4.14 | E4 | 部分 | 宿主会话层 | Codex 制品里混入 Claude 专属的操作文本，缺少对应的 Cod… |
| 1.4.14 | E6 | 部分 | 层外 | 1.4.7 起只接受 Node 26，而 Codex 桌面应用用它自带的… |
| 1.4.14 | E7 | 开放 | 宿主会话层 | Codex 对一次工具结果的大小上限没有核对 |
| 1.4.14 | E8 | 开放 | 宿主会话层 | Codex 上 pod 的产品检出没有定死的位置，依据的宿主调研停在 2… |
| 1.4.14 | F12 | 部分 | 宿主会话层 | 预先批准的助手是每个角色都能用的开窗口工具 |
| 1.4.14 | G21 | 开放 | 核心 | 被取消的 Demand，归档页写着“两道门未通过”，而它们是取消本身造成… |
| 1.4.14 | G22 | 开放 | 核心 | 拒绝参考不列由阻塞项带出的原因 |
| 1.4.14 | H19 | 部分 | 宿主会话层 | 重开时模型照配置，窗口里手设的模型不保留 |
| 1.4.14 | H25 | 部分 | 核心 | 真实环境测试的验收标准多于测试合同的步骤上限 |
| 1.4.14 | H26 | 部分 | 执行组 | 插件在原地更新时持有已落地投递的窗口停在认领上 |
| 1.4.14 | H46 | 开放 | 核心 | 续接之后再关闭时，回答的计数与归档页各缺一处 |
| 1.4.14 | I9 | 部分 | 宿主会话层 | 长寿会话按上下文里的旧技能文字行事 |
| 1.4.14 | I23 | 部分 | 核心 | 产品与 Test 窗口要读的东西只有文件一条路，几处路径重复或说法相反 |
| 1.4.14 | I25 | 开放 | 执行组 | 窗口把内部的标识打给使用者看 |
| 1.4.14 | J5 | 部分 | 层外 | 声明的宿主布局与实际存储不一致 |
| 1.4.14 | J6 | 部分 | 核心 | 分离仓库留下被分离窗口的登记文件，此后每一次读登记都失败 |
| 1.4.14 | K2 | 部分 | 宿主会话层 | 宿主观察经模型逐字转抄，pod create 和 close 每个窗口要… |
| 1.4.14 | K5 | 部分 | 核心 | 精简结果计划了三次都没实现 |
| 1.4.14 | K15 | 开放 | 核心 | 1.4 第 5 段前两类的余项 |
| 1.4.14 | K26 | 部分 | 宿主会话层 | 宿主的项目记忆里可以留下关于 Wakeflow 流程的笔记，插件更新之后… |
| 1.4.14 | L24 | 部分 | 核心 | 还有几类公开原因是“标签加内层原因”，两处同类失败的码不一致 |
| 1.4.14 | L31 | 部分 | 执行组 | 窗口绑定有三处写、五个读者四套规则，窗口定位有两处写、三个读者 |
| 1.4.14 | L32 | 开放 | 层外 | hook 记录有两套解析，"落地"与"对话过"各写了两遍 |
| 1.4.14 | L33 | 开放 | 层外 | 服务进程之外的读者各按自己的规则读配置 |
| 1.4.14 | L34 | 开放 | 核心 | 归档有三个读者、两处枚举 |
| 1.4.14 | L38 | 部分 | 核心 | 继续与重启时发出的那句话不说是谁发的，而且是英文 |
| 1.4.14 | L39 | 开放 | 执行组 | "会话最后的取值"有两份 |
| 1.4.14 | L42 | 开放 | 宿主会话层 | 随制品发布的文字与占位取值里两种传输混在一处 |
| 1.4.14 | M4 | 开放 | — | 生成产物的改动占据了提交历史的大半，架构图谱陈旧且不在 gate 内 |
| 1.4.14 | M6 | 开放 | — | 能力对照表与对齐台账落后于代码 |
| 1.4.14 | M8 | 开放 | — | 图谱重审时记下的 11 处注释、Schema 说明、用例标题和文档与实现… |
| 1.4.14 | U2 | 开放 | 层外 | 选择被拒时规则放在哪里 |
| 1.4.14 | U3 | 开放 | 层外 | 切换传输会退役包括 Controller 在内的全部绑定，之后谁在新传输… |
| 1.4.14 | U4 | 开放 | 层外 | reconfigure 要完整的 `desiredConfig`，参考却… |
| 1.4.14 | U5 | 开放 | 混合 | 运行中的服务在保留期内取所有会话里最新的 `sessionStartAr`… |
| 1.4.14 | U6 | 开放 | 宿主会话层 | 自述文件里插件更新的次序与 verify 的预期对 tmux 与 des… |
| 1.4.14 | U7 | 开放 | 宿主会话层 | tmux 更新加了启动规则时，Controller 自己的窗口仍用旧的启… |
| 1.4.14 | U8 | 开放 | 核心 | 过期的路线按整个工作区给出，照它做会去重启别的 pod 的窗口 |
| 1.4.14 | U11 | 开放 | 宿主会话层 | 开着的 worktree pod 的过期产品窗口在 desktop 参考… |
| 1.4.14 | U12 | 开放 | 层外 | 受管的 Design 指令禁止 Design 技能要求它做的事，死抠字面… |
| 1.4.14 | U13 | 开放 | 核心 | 需求包的大小上限预览时不查，apply 时账本容量不够被报成 I/O 失… |
| 1.4.14 | U14 | 开放 | 核心 | 需求包的记录编解码器只在带确认时间的第二次预览才跑，带控制字符或过长的章… |
| 1.4.14 | U17 | 开放 | 核心 | 规划的大多数阻塞码在参考里没有解释，`repository-window`… |
| 1.4.14 | U18 | 开放 | 核心 | controller-only 下一个仓库超过 32 条标准时，“一个包… |
| 1.4.14 | U19 | 开放 | 核心 | 没有文字说 `wakeflow_create_demand` 的标题、目… |
| 1.4.14 | U20 | 开放 | 核心 | 解决“静默投递”的参考说只有相符记录被漏看时才记 `accepted`，… |
| 1.4.14 | U21 | 开放 | 宿主会话层 | Controller 投递与目标回调共用一段发送文字，叫产品与 Test… |
| 1.4.14 | U22 | 开放 | 宿主会话层 | 静默回调的参考说“经助手发给自己的窗口”，desktop 助手没有 `d`… |
| 1.4.14 | U23 | 开放 | 核心 | 普通 prepare 的投递提示语言默认 `en`，中文工作区收到英文投… |
| 1.4.14 | U24 | 开放 | 宿主会话层 | desktop 的句子把发送返回叫作 `host-send-return`… |
| 1.4.14 | U25 | 开放 | 宿主会话层 | tmux 没有只读的落地查询 |
| 1.4.14 | U26 | 开放 | 核心 | 注释与参考说每条发许可的路径都受助手字节检查，导入发回调许可时不受，这个… |
| 1.4.14 | U27 | 开放 | 核心 | 回调落地与重发前的静默检查只读 Controller 窗口当前的绑定，C… |
| 1.4.14 | U28 | 开放 | 核心 | 返工更正的参考把没结论的检查也算进去 |
| 1.4.14 | U29 | 开放 | 核心 | 重放一次导入要同一个幂等键和同一份正文，目标技能只说同一份投递 |
| 1.4.14 | U30 | 开放 | 核心 | “原因在评审单元里”只列了两种原因，实际不止 |
| 1.4.14 | U31 | 开放 | 核心 | 接受时一条委托就让该目标每个锚点的前两种提醒都静音，参考没有说 |
| 1.4.14 | U32 | 开放 | 核心 | 参考依赖的改动路径列表在 50 条处截断，Controller 可能拿截… |
| 1.4.14 | U33 | 开放 | 核心 | 导入与决定会在被告知可以省略的成员上撞 `concurrency-con`… |
| 1.4.14 | U34 | 开放 | 核心 | 实现评审决定的两条规则只能靠被拒学到 |
| 1.4.14 | U35 | 开放 | 核心 | 产品缺陷修复授权之后 Demand 回到哪个阶段，参考说错，多一次被拒的… |
| 1.4.14 | U36 | 开放 | 核心 | `test-execution.md` 说只有工具缺陷、不稳定与缺证据能… |
| 1.4.14 | U37 | 开放 | 核心 | 参考让把使用者要定的结果挂成 `blocked`，测试结果没有环境步骤或… |
| 1.4.14 | U38 | 开放 | 核心 | 测试合同里的重置规则没有对应的指令词，Test 只能猜怎么重置 |
| 1.4.14 | U42 | 开放 | 核心 | `test-task-planning` 的 `next` 不点名要复测… |
| 1.4.14 | U43 | 开放 | 核心 | 续做先写日志再查归档载荷，载荷被改动或读不出时，归档的 Demand 续… |
| 1.4.14 | U44 | 开放 | 核心 | “接受之后一次调用”没说只有实现评审的决定工具带 `thenPlan` … |
| 1.4.14 | U45 | 开放 | 混合 | pod 关闭的参考说工具“认出快进”，同一段又说列表什么都不证明 |
| 1.4.14 | U46 | 开放 | 宿主会话层 | 共用的 pod 关闭文字写着 Claude 的分支名与拒绝名，Codex… |
| 1.4.14 | U47 | 开放 | 混合 | pod 关闭时记下的分支处置只活到关闭完成就随配置删掉，关闭预览也不显示… |
| 1.4.14 | U48 | 开放 | 混合 | 并行的 pod 共用 Design 与 Test 的 surface 和… |
| 1.4.14 | U50 | 开放 | 层外 | status 结果 Schema 里 `windowsQuiet` 的说… |
| 1.4.14 | U51 | 开放 | 核心 | 没了的 tmux 窗口走 `stale-window-resume` 与… |
| 1.4.14 | U52 | 开放 | 核心 | 参考说 status 会点名 `window-registration`… |
| 1.4.14 | U53 | 开放 | 核心 | Controller 技能说 `overall` 为 `maintena`… |
| 1.4.14 | U54 | 开放 | 核心 | status 命令说“任何不是 `current` 的 `hostAss`… |
| 1.4.14 | U55 | 开放 | 层外 | status 结果 Schema 里 `maintenance.resi`… |
| 1.4.14 | U57 | 开放 | 宿主会话层 | Codex 的回调那一步叫产品与 Test 线程记一个它们记不了的结局 |
| 1.4.14 | U58 | 开放 | 宿主会话层 | Codex 的自述文件与插件清单答应由 hook 证明落地，而 Code… |
| 1.4.14 | U59 | 开放 | 宿主会话层 | Codex 首跑可能停在 `claude` 上，角色说法前后矛盾 |
| 1.4.14 | U60 | 开放 | 宿主会话层 | Codex 文字里关于权限的那一句不准确 |
| 1.4.14 | U61 | 开放 | 宿主会话层 | 没有文字告诉 Codex 窗口回调发给哪个线程，两个线程同名时发错线程也… |
| 1.4.14 | U62 | 开放 | 层外 | `codex-thread` 这种存活观察的形状在登记请求的 Schem… |
| 1.4.14 | U63 | 开放 | 宿主会话层 | 更新之后 Codex 若重新要求信任 hook，Stop 记录会缺，目标… |
| 1.4.14 | U64 | 开放 | 宿主会话层 | Codex 发送遇到 16 KiB 的拒绝时没有写出路 |
| 1.4.14 | U65 | 开放 | 宿主会话层 | Codex 插件的自述文件没有安装命令 |
| 1.4.14 | U69 | 开放 | 层外 | `kernel/redaction.ts` 的注释说要遮掉所有登记过的宿… |
| 1.4.14 | U70 | 开放 | 核心 | `verified: false` 的原因列得不全，K10 第 ⑤ 点只… |
| 1.4.14 | X39 | 部分 | 宿主会话层 | 插件更新之后，desktop 上 Controller 的服务没有自己重… |
| 1.4.14 | X42 | 开放 | 宿主会话层 | Controller 把 `get_session` 那一行的 `cwd`… |
| 1.4.14 | X44 | 开放 | 宿主会话层 | desktop 上窗口还在、检出没了时，归档那一步由使用者同意之后 Co… |
| 1.4.14 | X45 | 开放 | 宿主会话层 | 重开的步骤在启动与替换之间被切断时，新开的会话没有登记，判断认不出它 |
| 1.4.14 | Y33 | 开放 | 宿主会话层 | Controller 直接用 tmux 读产品窗口的画面，文字没有说可不… |
| 1.4.14 | Y35 | 开放 | 宿主会话层 | 重开或找回留下多余窗格的几种情形 |
| 1.5.0 | C2 | 开放 | — | 持久数据没有 1.0 之后的兼容策略，v1 格式一直在原地修改 |
| 1.5.0 | H16 | 部分 | 核心 | 各个角色单独够用，合起来还不是一个职责分明、协同配合的整体 |
| 1.5.0 | H17 | 部分 | 核心 | 使用者在窗口里主动改的东西不影响任何事，只更新记录，非必要不提醒 |
| 1.5.0 | K10 | 部分 | 核心 | 提交证据只做到"核实并记下事实"，ADR-0028 写了的几处没有做 |
| 1.5.0 | K12 | 部分 | 核心 | 1.4 第 3 段前一半的余项 |
| 1.5.0 | K18 | 开放 | 核心 | 1.4 第 6 段 tmux 一轮的余项 |
| 1.5.0 | K31 | 部分 | 核心 | 评审与归档时看不到每个目标的过程 |
| 1.5.0 | L30 | 开放 | 核心 | `lifecycle.escalate-demand` 这个命令在 `s`… |
| 1.5.0 | L41 | 开放 | 核心 | `nudgePrompts` 是持久事件的成员，名字带着窗口的做法 |
| 1.5.0 | V6 | 部分 | — | C6/C11：制品身份加版本轴，比较规则分"服务器旧"与"窗口旧"，维护… |
| 1.5.0 | X33 | 部分 | 混合 | 现场：桌面应用把以 pod 检出为工作目录的会话认作"worktree … |
| 1.5.1 | U9 | 开放 | 执行组 | 查看结果里的认领没有 `deliveryId`，Controller 要… |
| 1.5.1 | U56 | 开放 | 核心 | 不带 Demand 标识的 status，`next` 里没有 `sub`… |
| 1.5.0 之后 | D5 | 部分 | — | Claude 投递路径依赖一段约 1,240 行、没有类型的 JS 字符… |
| 1.5.0 之后 | H7 | 开放 | 混合 | 每个并行 Demand 都需要一个满配 pod，用完还必须关闭，并行工作… |
| 1.5.0 之后 | K21 | 开放 | 执行组 | 更换窗口的机制在，推荐不在 |
| 1.5.0 之后 | K33 | 开放 | 执行组 | 改掉“登记→打标识”的次序，或省掉操作外面的观察与再检查 |
| 1.5.0 之后 | K34 | 开放 | 执行组 | 一个工作区里两个宿主的窗口不能互相投递 |
| 1.5.0 之后 | L40 | 开放 | 核心 | 核心组里仍读窗口与传输的几处，以及核心与执行组之间的双向引用 |
| 1.5.0 之后 | L43 | 开放 | 执行组 | 共享的路由类型带 `transport` 与桌面专有的 `desktop`… |
| 1.5.0 之后 | L44 | 开放 | 宿主会话层 | Claude Code 的 hook 画像凭 `TMUX` 环境变量、不… |
| 1.5.0 之后 | L45 | 开放 | 执行组 | `clearedSessionRebind === "helper-ob`… |
| 1.5.0 之后 | L46 | 开放 | — | 宿主知识清点测试的词表看不到 `desktopSessionId`、`h`… |
| 1.5.0 之后 | L48 | 开放 | 核心 | Markdown 章节的解析有三处与写的人想的不同 |
| 等真实发生 | A3 | 部分 | 宿主会话层 | 不检测也不固定 Claude Code 版本，而 helper 的屏幕抓… |
| 等真实发生 | B3 | 部分 | 层外 | hook 观察目录的读取上限固定为 16384 条，保留期 30 天 |
| 等真实发生 | B7 | 部分 | 层外 | 锁 owner 的存活判断只用 kill(pid,0)，PID 复用或 … |
| 等真实发生 | B8 | 部分 | 层外 | 中断的维护事务在插件解析、矩阵或计划代码变更之后无法恢复 |
| 等真实发生 | B13 | 部分 | 层外 | hook 目录里任一形状不对的 `.wakeflow-atomic-*`… |
| 等真实发生 | B23 | 开放 | 核心 | 封存归档时崩溃留下的候选目录没有人清理 |
| 等真实发生 | B24 | 开放 | 核心 | 一次调用自己的写已经提交之后，再读认领状态时遇到持续的并发改写，整次调用… |
| 等真实发生 | B25 | 部分 | 执行组 | 窗口定位记录与窗口运行投影文档的读者遇到持续的并发改写，报的是 I/O … |
| 等真实发生 | B28 | 开放 | 层外 | 首次初始化在意图写下之后中断，下一次找不到它的操作标识 |
| 等真实发生 | B29 | 开放 | 混合 | 准备投递与退役或换绑窗口交错时，留下一个任何投递工具都拒绝的认领 |
| 等真实发生 | B31 | 开放 | 核心 | 发布中断之后的 recover 按当前看板做，不核对使用者确认过的处置 |
| 等真实发生 | D16 | 部分 | — | 测量清单里有十几项没有方法，数据已经在盘上 |
| 等真实发生 | D26 | 开放 | — | 崩溃恢复的负载测试在断言失败之后挂住 |
| 等真实发生 | G23 | 部分 | 层外 | 用量行里 1.4.12 起带着的判断与提交计数还没有报告读，建立 Dem… |
| 等真实发生 | G24 | 开放 | 核心 | E2a 之后 status 说不出、或与 verify 说得不一样的几处 |
| 等真实发生 | G25 | 开放 | 执行组 | 窗口的计数与路线里留下的三处 |
| 等真实发生 | H20 | 部分 | 宿主会话层 | 会话"最后的取值"从 hook 记录读出，有几处看不见 |
| 等真实发生 | H22 | 部分 | 宿主会话层 | 在源头记下每个进程段开始时的取值与 Wakeflow 启动时带了什么 |
| 等真实发生 | H23 | 部分 | 核心 | 测试合同里写错的一步只能取消 Demand |
| 等真实发生 | H37 | 部分 | 核心 | 父包被撤回之前发布的 supplement 一直挂在看板上，没有人被告知… |
| 等真实发生 | H38 | 开放 | 核心 | 更正的包可以在原 Demand 还没结束时被认领，只有文字说该等 |
| 等真实发生 | H39 | 开放 | 执行组 | 放掉认领的两个条件放得过一个还回得来的对话 |
| 等真实发生 | H41 | 部分 | 核心 | 完成记录再也到不了时，步骤全部通过的测试结果没有往下走的决定，实现目标要… |
| 等真实发生 | H42 | 开放 | 核心 | 导入或记结局在提交与放掉认领之间中断之后，认领留着而没有写明的出路 |
| 等真实发生 | H43 | 开放 | 核心 | 规划的提交与任务包投影写入之间中断时，提示指向一个不存在的任务包文件 |
| 等真实发生 | H45 | 部分 | 核心 | 能认领的 pod 只按 pod 的状态与活动根近似 |
| 等真实发生 | H47 | 开放 | 核心 | 关闭与记证据在提交之后或归档之后的三处 |
| 等真实发生 | H49 | 开放 | 执行组 | E3b 之后窗口判断里留下的几处 |
| 等真实发生 | H50 | 开放 | 核心 | E3a 之后调用者的 pod 留下的几处 |
| 等真实发生 | H52 | 开放 | 执行组 | E3c 之后助手与窗口判断里留下的几处 |
| 等真实发生 | H53 | 开放 | 核心 | E3d 之后 pod 的步骤与 status 里留下的几处 |
| 等真实发生 | H55 | 开放 | 核心 | 文字清查之后留在代码里的两处 |
| 等真实发生 | H59 | 部分 | 核心 | tmux 一轮与走查里四处材料不足，下一步都还落得对 |
| 等真实发生 | H60 | 部分 | 核心 | 完成记录缺着、窗口被接回同一段对话之后，“再做一遍”什么时候准入文字没有… |
| 等真实发生 | H61 | 部分 | 宿主会话层 | 更新之后恢复的 Controller 第一次写之前没有重读技能与参考 |
| 等真实发生 | H65 | 部分 | 核心 | desktop 一轮里五处材料不足，下一步都还落得对 |
| 等真实发生 | H66 | 开放 | 混合 | 验证形式不能按工作区替换或增删 |
| 等真实发生 | H67 | 开放 | 核心 | 只给一次尝试的测试合同，遇到 `environment` 阻塞或第一次 … |
| 等真实发生 | J2 | 部分 | 层外 | managed-block 会把绑定特定工作区的阻塞性指令写进团队共享的… |
| 等真实发生 | K22 | 部分 | 层外 | 使用记录已做：它不回答的几件事 |
| 等真实发生 | K23 | 部分 | 核心 | 没有人在动手之前量过原样的代码 |
| 等真实发生 | K27 | 开放 | 核心 | `delegatedItems` 只认 Demand 的源需求 |
| 等真实发生 | L10 | 部分 | 核心 | 进程死在某一步、或掉电之后，有几种盘面自己恢复不了 |
| 等真实发生 | L37 | 部分 | 执行组 | `status` 读记录、不读屏幕 |
| 等真实发生 | U10 | 开放 | 执行组 | 绑定写入与定位刷新之间崩溃没有写下的出路 |
| 等真实发生 | U15 | 开放 | 核心 | 测试决策里“每条标准一个以 `ac-N` 开头的检查”，以及章节写的模式… |
| 等真实发生 | U16 | 开放 | 核心 | `taskPlanReview: user` 时 Controller … |
| 等真实发生 | U39 | 开放 | 核心 | 选了补充需求的成员时投递提示丢掉源头成员，Controller 若没给源… |
| 等真实发生 | U41 | 开放 | 核心 | 测试步骤引用的证据只核存在、摘要和种类，不核是不是这一次尝试的，证据新不… |
| 等真实发生 | U49 | 开放 | 执行组 | Test 窗口先于产品窗口登记启动时缺 worktree 附加目录，执行… |
| 等真实发生 | U68 | 开放 | 层外 | desktop 上 `/clear` 之后的窗口没有编辑守卫，要到重新绑… |
| 等真实发生 | W36 | 开放 | 核心 | 新发现：apply 一条数千文件的受管证据记录耗时数分钟 |
| 等真实发生 | X13 | 开放 | 宿主会话层 | `set_session_title` 对 `--name` 给的标题是… |
| 搁置 | B9 | 部分 | — | 真实进程中断矩阵覆盖尚不完整 |
| 搁置 | B11 | 部分 | 层外 | 平台范围没有对用户声明，锁机制依赖 POSIX 的 pid、link 和… |
| 搁置 | B14 | 部分 | 层外 | 会话 hook 与运行身份混用 |
| 搁置 | B16 | 开放 | 层外 | 原子写在提交之后的两种失败按原因分不出"已落盘" |
| 搁置 | C12 | 部分 | — | 没有 CI，也没有 pre-push 守卫 |
| 搁置 | D3 | 部分 | — | 场景夹具把产品仓库放在工作区旁边，而真实布局把仓库嵌套在工作区根下面，这… |
| 搁置 | D23 | 开放 | — | `wf claude turn/read`从 §13.163 起没有裁决… |
| 搁置 | D25 | 开放 | — | 沙盒门在建好检出之后才因模型选项被拒 |
| 搁置 | F2 | 部分 | 层外 | 不校验是哪个窗口在调用工具，Controller 专属动作只受 skil… |
| 搁置 | F13 | 开放 | 层外 | 别的窗口当作指令读的文件不在写守卫之内 |
| 搁置 | G1 | 部分 | 层外 | 没有任何诊断落点 |
| 搁置 | G5 | 部分 | 层外 | 133 个业务拒绝 reason 里有 128 个没出现在任何 agen… |
| 搁置 | G8 | 部分 | 层外 | hook observer 的失败不可见 |
| 搁置 | G9 | 开放 | — | 没有故障注入，也没有“绝不出现 unexpected”的全量扫描 |
| 搁置 | H24 | 部分 | 核心 | 换合同这条路留下的口子与一条待裁决的规则 |
| 搁置 | H27 | 部分 | 执行组 | 持有会话结束就放掉认领，而这两种传输上会话结束不说明窗口没了 |
| 搁置 | H32 | 开放 | 核心 | `next` 与 status 的头一条点名的三处偏差 |
| 搁置 | I27 | 开放 | 核心 | 快速 Demand 的请求里被转义的围栏行显示不好 |
| 搁置 | K8 | 部分 | 层外 | 维护预览把计划步骤重复了一遍，而且经常被调用两次 |
| 搁置 | K13 | 部分 | 核心 | 1.4 第 3 段后一半的余项 |
| 搁置 | K14 | 部分 | 核心 | 1.4 第 4 段的余项 |
| 搁置 | K16 | 部分 | 核心 | 1.4 第 5 段 5a 的 A、B 两行的余项 |
| 搁置 | K17 | 部分 | 层外 | 1.4 第 5 段 5a 的 C 行第一步的余项 |
| 搁置 | K20 | 开放 | 核心 | 一次调用里重复的重放与解析 |
| 搁置 | K32 | 开放 | 宿主会话层 | 一个窗口操作里相邻、中间没有 Wakeflow 工具调用的步骤可以合成一… |
| 搁置 | L1 | 部分 | 核心 | Target 阶段转移规则至少写在四个地方，capability 一侧用… |
| 搁置 | L5 | 部分 | 核心 | 改动最频繁的维护文件和聚合文件是混合了多种动作的巨石 |
| 搁置 | L16 | 开放 | 层外 | 暂存残留的分类在基础层之上又写了三份 |
| 搁置 | L28 | 部分 | 核心 | Demand 聚合在每次转移之后把整份状态重新校验一遍 |
| 搁置 | L29 | 部分 | 核心 | 主题 D 做完之后的几处余项 |
| 搁置 | L47 | 开放 | — | 删掉 `wf capture` 之后，留下的读写模块里还是 captur… |
| 搁置 | M3 | 部分 | — | 需求总览和已发布的 Controller skill 描述了并不存在的行… |
| 搁置 | X34 | 开放 | 执行组 | 活动页上“每个目标到正在做它的会话”的可点链接没有做 |
| 搁置 | Y24 | 开放 | 层外 | 被取消的调用以 `io-failure/aborted` 结束，入口因此… |
| 搁置 | Y30 | 开放 | 宿主会话层 | 状态栏的角色标签有时不显示 |
| 搁置 | Y31 | 开放 | 宿主会话层 | 使用者自己开的窗口不被接管，结果是两个同名的窗口 |
| 搁置 | Z10 | 部分 | — | tmux 一轮没有触发、仍只有测试覆盖的 |

各去处的层级占比（开放与部分的条目数；百分比不计没有层的“—”）：

| 去处 | 核心 | 执行组 | 宿主会话层 | 层外 | 混合 | — | 合计 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1.4.13 | 0 | 1（33%） | 2（67%） | 0 | 0 | 4 | 7 |
| 1.4.14 | 43（43%） | 4（4%） | 33（33%） | 13（13%） | 6（6%） | 4 | 103 |
| 1.5.0 | 8（89%） | 0 | 0 | 0 | 1（11%） | 2 | 11 |
| 1.5.1 | 1（50%） | 1（50%） | 0 | 0 | 0 | 0 | 2 |
| 1.5.0 之后 | 2（22%） | 5（56%） | 1（11%） | 0 | 1（11%） | 2 | 11 |
| 等真实发生 | 27（53%） | 8（16%） | 5（10%） | 9（18%） | 2（4%） | 2 | 53 |
| 搁置 | 11（39%） | 2（7%） | 3（11%） | 12（43%） | 0 | 9 | 37 |
<!-- open-items:generated:end -->

## 待裁决（需要用户决定）

历史（2026-12-07，1.4.12 D0）：十六项都已裁决，各条的标记写明依据；本节作为历史证据保留，归档是以后的事。

- **Q1** 〔已关闭｜ADR-0021〕 Codex 的发布定位与支持范围：§13.138/139 已完成真实 main 与 Git/CLI worktree 会话闭环，原先“发布前至少跑通一次”的验证前提已满足。剩余是按明确的宿主、平台与入口覆盖选择正式或 preview 定位；不能把未测 Windows、App 原生 worktree 创建等写成已支持。（**已裁决 2026-10-18**，ADR-0021 决定 5：Codex 版标为 preview，直到原生项目创建入口在真实 Codex 会话里跑通一次。）
- **Q2** 〔已关闭｜ADR-0021〕 发布渠道和版本模型：只要 push 改动了 plugins/ 就 bump 补丁版本并打 tag；还是在开发分支上开发，main 只经过发布流程前进。另外，1.0.0 之前的构建是否改用 1.0.0-rc.N。（**事实状态 2026-10-09**：未正式裁决；§13.146 起版本输入按 1.1.0-rc.N 推进，当前 rc.5；没有任何 v1.x tag，`release:check` 的 Git 门从未通过，main 上同一 rc.5 对应多套制品字节。技术债务深挖第 9 节建议：接受 rc.N，“plugins/ 字节变了必须 bump”进门，tag 打在 rc 提交上。）（**已裁决**：版本模型 2026-10-18 由 ADR-0021 定——停用 rc、一版本一字节、tag 打在 bump 提交上、tag 后真跑 `release:check`，v1.1.0 / v1.1.1 / v1.1.2 / v1.2.0 均已按此打出；迭代节奏 2026-11-08 由 ADR-0026 定——主干开发、一个阶段一道门一次部署、`plugins/` 字节变化先 bump 补丁号、小版本 tag 前两传输各一次现场、补丁 tag 只做触及的传输。本条此前的"事实状态"段已过时。）
- **Q3** 〔已关闭｜ADR-0014〕 1.0 之后的持久格式策略：v1 冻结，改动一律靠新版本号加 upcaster；还是改变事件溯源的设计，不再持久化派生状态摘要，只校验事件摘要。前者要长期保留旧 reducer。（**已裁决 2026-10-02**：用户确认修复设计；保留摘要完整性校验，冻结 v1 语义；后续状态模型变化使用版本化验证与显式迁移，见 ADR-0014。兼容性工程仍分批实施。）
- **Q4** 〔已关闭｜§13.134〕 产品和 Test 窗口的权限怎么授予：启动时用 --allowedTools 或 --settings 注入；写进所有者管理的产品仓库；还是由 Controller 引导用户逐窗口批准一次。默认 permissionMode 是否作为 init 时的显式选择。（**已裁决 2026-09-26**：用 Claude Code 的 auto 权限模式——"就是用 auto 模式吧，不然很多权限需要人为确认"；配置的 permissionMode 增加 `auto` 并作为启动默认值。已实现于 §13.134：配置枚举为 auto | acceptEdits | bypassPermissions，Claude 宿主画像缺省 auto。）
- **Q5** 〔已关闭｜ADR-0020〕 威胁模型的范围：是否把“被仓库内容注入的产品 Agent”当作对手来防。这决定调用者身份检查、--add-dir 的收窄、helper 完整性校验、hook 记录认证是否要做，以及做到什么程度。（**已裁决 2026-10-18**，ADR-0020 `accepted`：B 类（被仓库内容牵引的产品或 Test Agent）为设计对手，C 类（同用户其他进程）只检测不防护；决定 6 排在第一轮现场之后的控制进 1.3.0 批 3。）
- **Q6** 〔已关闭｜ADR-0014〕 bug 和 supplement 需求包是否必须有验收标准（§13.131 待裁决），以及发布时是否强制至少有一个列表项。（**已裁决 2026-10-02**：用户确认修复设计；requirement、bug、supplement 新发布前必须有非空、可引用的验收列表；研究型保持独立语义，见 ADR-0014。）
- **Q7** 〔已关闭｜§13.241〕 后续工作由哪个机制负责：让 continue_demand 接受补充需求包；还是让 supplement 包带上父 Demand 或父需求的链接。升级后文档承诺的“补充包认领出口”是实现出来，还是改文档，说明实际路径是 record-decision 或取消后重新认领。（**事实状态 2026-10-09**：`wakeflow_continue_demand` 只接受 optimization、requirement-supplement、verified-bug 三种 kind 的续接；“补充包认领出口”未实现，§13.165 批次 0 已把升级选项文本与需求文档改为实际路径（record-decision，或取消后重新认领）；supplement 的父链接与归档写回归 H2/H10，仍待裁决。）（**2026-11-09**：仍待裁决，建议见 [1.3.0 收敛计划](../reviews/2026-11-09-1.3.0-consolidation-plan.md) 第 2 节裁决 2。）（**已裁决 2026-11-09**：supplement 包声明它补充的需求，`continue_demand` 的 requirement-supplement 续接引用这个包——历史留在原 Demand，新验收标准来自冻结的包，归档带上它；1.3.0 批 4。）（**已落地 1.3.0 批 4，§13.241**：见 H2、H10。）
- **Q8** 〔已关闭｜ADR-0014〕 Demand 完成时，未被任何任务或测试覆盖的验收标准怎么处理：阻断完成，还是由 Controller 逐条豁免并记入归档。（**已裁决 2026-10-02**：用户确认修复设计；缺项默认阻断，无隐式豁免；controller-only 由已接受实现锚点覆盖，real-environment 由当前已接受测试合同覆盖，见 ADR-0014。）
- **Q9** 〔已关闭｜ADR-0024〕 v1 是否需要退出路径：删除或改动仓库和窗口，把仓库切出 managed-block，分离整个工作区。另外，managed-block 的默认值是否改为 owner-managed，托管块能否不带工作区专属的 id。（**已落地 2026-10-28**，ADR-0024、§13.217：`detach-repository` 与 `detach-workspace`；引导文本推荐 owner-managed 并说明 managed-block 的后果。）
- **Q10** 〔已关闭｜§13.208〕 pod 能否只包含部分仓库，关闭后能否不拆除就认领下一个 Demand。/wakeflow:next 能否连续执行 Controller 自己负责的机械步骤。是否在 skill 里要求每个 Demand 使用一个新的 Controller 会话。（**事实状态 2026-10-09**：pod 仍是全仓库、关闭即拆除；`/wakeflow:next` 一步即停——2026-10-22 §13.208 改为连续执行 Controller 自有步骤、四类停点（V3）；§13.165 批次 0 在技能与命令里写明任何步骤边界换新 Controller 会话都安全并建议按 Demand 与 pod 开关换会话，未强制。）（**2026-11-09**：`/wakeflow:next` 的停点再收窄为 owner 变化且无自有工作、用户决定点、阻塞，见 V3 / I21。）（**已裁决 2026-11-09**：pod 的重新设计——检出按工作区布局成组摆放、只含部分仓库——放 1.4；1.3.0 批 4 只写明相对 `file:` 依赖的限制并在创建 pod 时提醒。）
- **Q11** 〔已关闭｜ADR-0021〕 平台范围怎么声明：仅支持 macOS 和 Linux 的本地文件系统，是否明确拒绝网络文件系统。Node 的 engines 范围是否放宽到 26。（**已裁决 2026-10-18**，ADR-0021 决定 4：只支持 macOS 的本地文件系统，两个制品的 `package.json` 声明 `os: ["darwin"]`；网络文件系统的预检阻塞仍待议。）
- **Q12** 〔已关闭｜§13.180〕 架构目标是重新定基线还是排期去做：ADR-0004 的 tools/list 小于 60 KB，ADR-0013 的 foundation 不超过 20 个文件和单一错误类型。约 2,100 行没有生产调用者的恢复模块，逐个决定接进恢复入口还是删除。（**已裁决 2026-10-18**，§13.180：按现状重定基线——领域层保留、foundation 规模按当前目录接受、tools/list 预算按实测重定、八个无调用者模块删除。）
- **Q13** 〔已关闭｜ADR-0025〕 桌面传输下产品仓库的信任由谁写（X19、X23，2026-11-05 提出）：Claude Code 的信任不跨 Git 仓库边界继承（探针 E9），N 个产品仓库就要 N 条信任记录。现行文本要求用户逐个在桌面 app 里打开仓库并接受弹窗；用户在 L18 表达过"由 Wakeflow 在桌面端新建会话、用户只点同意"的倾向。可选：(a) 维持现状；(b) 引导会话列出仓库清单并讲明含义，用户一次同意后由助手用 `claude --desktop <仓库>` 逐个打开（当前 app 版本直接写入信任记录、不再弹窗）；(c) 账号有 `start_session` 时逐仓库出确认卡，用户点卡后在弹出的信任框里再点一次。推荐 (b) 并保留 (a) 作为用户不同意时的路径。（**已裁决 2026-11-06**：用户"Q13 按你的推荐"——(b)，保留 (a)；落地为 ADR-0025 D11 与桌面助手的 `trust --window <windowId> --user-agreed`，§13.228。我的会话执行同一动作被 auto 分类器以"削弱安全"拒绝，只能由带着助手允许规则的引导会话在用户同意后执行。**现场 L23（§13.229）已验证**：全新工作区里 5 个窗口都被拒为 `not-trusted`，引导会话把目录收齐只问了用户一次，用户同意后 `trust` 逐个打开，五条信任记录写下，5 个窗口随后开出并登记。）
- **Q14** 〔已关闭｜§13.256〕 1.3.1 一次部署还是两次（2026-11-16 提出）：部署就是快进 `main`，正式工作区随之升级，测试工作区没法单独先拿到新版。(a) 一次：13 个提交一起上，现场里特意走一条带返工的完整 Demand 来压重构过的聚合与文件系统路径；五段各是独立提交，出问题容易定位。(b) 两次：先只上第一段（`b8f49d43`：写守卫、Z15、措辞），打 `v1.3.1`；第二到第五段（不改行为的重构与 L6）升 1.3.2 再上——每次暴露面小，但要两轮现场，用户要在场两次。**建议 (a)**（**已裁决 2026-11-16**：用户"按照你的建议来做"——(a) 一次部署。`main` 已快进到 `c77db1ed`；带返工的 Demand 在 tmux 现场走过，§13.256。）
- **Q15** 〔已关闭｜§13.256〕 复杂度允许清单余下的 68 个文件要不要继续专门清（2026-11-16 提出）：三段做下来 106 → 68，剩下的只超一点的已经不多，9 个只有一个超限函数的文件都在 27 以上。(a) 继续按段清；(b) 停在 68，以后改到哪个文件顺手清哪个，棘轮测试保证不回涨。**建议 (b)**（**已裁决 2026-11-16**：同上——(b) 停在 68，不再专门排段；以后改到清单上的文件顺手清，棘轮测试守住不回涨，见 L2。）
- **Q16** 〔已关闭｜§13.256〕 写守卫要不要看 Bash（2026-11-16 提出）：现在只拦编辑工具，桌面传输下用 shell 写受管路径没有任何拦截（X30 的余项）。命令文本判不准写的是哪里：拦宽了会挡住产品窗口正常读 `.wakeflow-active` 的命令，拦窄了形同虚设。**建议不看**，保持"降低误用、不是隔离"的定位；真要隔离是 F1 的方向（**已裁决 2026-11-16**：同上——不看 Bash。写守卫是"降低误用"的一层，不是隔离，见 X30、F1。）

## 路线图

历史（2026-12-07，1.4.12 D0）：各阶段都已完成，此后的安排见 [1.4.11 之后的路线图](../reviews/2026-12-05-roadmap-after-1.4.11.md)。本节作为历史证据保留，归档是以后的事。

> **完成情况（2026-11-09 收敛）**：阶段 0、1、3 已完成（登记、默认安装主流程与十余轮现场、格式基线与 v1.1.0 – v1.2.2）；阶段 2 余项 → 1.3.0 批 5；阶段 4 余项 → 批 6；阶段 5 余项 → 批 3；阶段 6（Codex）维持 preview，不进 1.3.0；阶段 7 余项 → 批 4；阶段 8 余项 → 批 2 与批 6；阶段 9 的退出路径已完成（ADR-0024），其余 → 批 1 与批 8。1.1.x 补齐、测试门清理与 1.2、Codex 审阅修复三份计划已执行完，余 W36、W40。

- **阶段 0**（S）阶段 0：先把基线立起来。新建 docs/references/open-items.md，把本次分析的全部条目登记进去。更正 §13.121 勘误和 §13.130 第 15 项。用脚本从当前产物刷新本地缓存，并核对 manifest 摘要。用 HEAD 对测试工作区的 7 份归档和活动根做一次只读回放，结果记入 gate-log。 理由：后续每一步都需要一个可追踪的清单，以及一个真实加载了当前代码的宿主。归档回放成本最低，又能直接回答当前 HEAD 还能不能读旧数据。
- **阶段 1**（M）阶段 1：修默认安装的主流程阻断。启动意图注入 --allowedTools 或 --settings；deliver 发送前检查对话框状态；只剔除会话级的 CLAUDE* 变量；preflight 报告 tmux、node、claude 的版本和路径。然后在 acceptEdits 下、产品仓库不带遗留内容的新工作区跑一次完整现场：包括一次 rework、一次 rearm、一次 blocked 后重新决策、continue 后再次完成、一个经 helper 创建并在锁定 checkout 下关闭的 pod。逐项核销 §13.130 的“未执行”清单。 理由：这是新用户第一次使用就会撞上的问题。当前的现场证据不能代表默认安装。
- **阶段 2**（M）阶段 2：处理崩溃与并发。已发布的 Demand 也要能从公开入口恢复残留的 append candidate；board 锁和 projector 锁在 owner 不活跃时自动退役；锁记录写入进程启动时间；把 MCP 的 abort 信号传到底层；SIGHUP 按 SIGTERM 处理；pod 加一把 pod 级锁；投影改为基于源 binding 做 CAS。再补一套子进程 SIGKILL 崩溃矩阵 harness，以及一个 hook 目录上限的回归测试，并改掉超出上限就整体失败的做法。 理由：这些残留一旦出现就会永久卡死 Demand，用户只能手动删文件。现有测试从来没有真正杀过进程。
- **阶段 3**（L）阶段 3：打 1.0 tag 前的格式和发布基线。写一份格式冻结和兼容策略的 ADR。golden 回放语料、托管文本历史渲染的摘要表、配置演进路径（upgrade 动作或类型化错误）都纳入 npm test。维护 intent 写入产物摘要。更新检测改为可比较先后的身份，并区分新旧方向。加 CI，按 macos 和 ubuntu 跑 npm test 和 smoke，打 tag 时跑 release:check。加入“产物字节变了，版本号必须变”的 gate。README 增加“更新”和“从 0.9.x 迁移”两节。修正许可文件和元数据。最后正式打 v1.0.x。 理由：发布之后，原地修改格式会让用户的数据变得不可读，并阻塞他们的工作区。版本号与字节脱钩会让用户停留在旧构建。这些必须在发布前解决。
- **阶段 4**（M）阶段 4：可诊断性。incident 记录加 incidentId；errno 投影到 causeCode；helper 的拒绝附带 stderr detail；把“无法检查”作为 unknown 这第三种状态；hook observer 失败时写下标记；Controller skill 写明遇到不透明失败时的规则，并附一张拒绝原因表；跑一遍“绝不出现 unexpected”的损坏输入扫描；MCP 启动器加进程守卫。 理由：阶段 1 到 3 的现场问题都要靠这些信息才能排查，也能让被引导的用户拿到一条可以转告的明确信息。
- **阶段 5**（M）阶段 5：安全边界。先写威胁模型 ADR。然后缩小 --add-dir 的范围；helper 运行前做摘要自检，或改为从插件缓存运行；回调文本标注为不可信，skill 里写明回调不能授权任何决策；非 Controller 的 binding 拒绝 Controller 专属工具；扩大凭证扫描范围，并在扫描前剥离 ANSI；status 和 verify 加入遗留内容观察；hook 记录改为链式或 HMAC。 理由：产品 Agent 会处理不受信任的仓库内容，而目前它能间接获得 Controller 的权限，还能伪造落地证明。
- **阶段 6**（M）阶段 6：Codex 版本。先在 README 和 marketplace 标注 experimental。准备好 codex CLI 后跑一次真实会话，把 hook payload 录成测试夹具。明确 host-send-return 摘要的定义，或者暂时禁用这条路径。加上 effort 映射。把 Claude 专属文本改成占位符，并加一个 gate 检查 Codex 产物里没有 Claude 词汇。 理由：产品的一半从来没有真实运行过，第一步就可能整体失败，而用户事先没有任何提示。
- **阶段 7**（M）阶段 7：补 Demand 流程的死角和引导体验。发布时要求至少一个验收标准列表项；确定后续工作由谁负责，并修正升级出口的文案或实现；完成时检查验收覆盖；补上 research 流程；在 skill 里教 indeterminate 的 resolution 出口；空闲状态引导用户去 Design 窗口；处理启动阶段的 tmux、git init 和已有会话；修正 target 与 test skill 之间的矛盾；指定证据存放位置。场景测试补齐失败修复闭环、嵌套仓库布局和 Claude 组合。 理由：这些都是用户照着文字操作时会走进的死路，或者是文档作出了承诺而代码没有实现的地方。
- **阶段 8**（M）阶段 8：运行成本。在 skill 里写入 Controller 会话轮换；inspect 和 status 改为默认只返回摘要；helper 按引用读取 prompt，并禁止读取事件文件；helper 支持批量操作，并按目标过滤观察结果；按角色只暴露对应的工具子集；实测 tools/list 大小，并收紧预算和结果上限。 理由：目前运行成本主要来自长期存在的 Controller 会话和被逐字转抄的观察结果，这直接影响每个 Demand 的耗时和费用。
- **阶段 9**（L）阶段 9：架构还债和退出路径。建一张统一的阶段转移表；按目录逐步解除 knip 和 Biome 的豁免；为无调用者的恢复模块决定接线还是删除；tmux helper 改成真实模块，并用 kernel writer 生成测试夹具；错误体系收敛到 ADR-0013 D；抽取共享的切片上下文；拆分巨石文件。按用户的决定实现 detach 或删除仓库和窗口；managed-block 的默认值和撤销；pod 关闭时清理分支；为 settings 规则记录所有权；统一 locator 布局。 理由：这些不会立刻阻断用户，但决定后续改动是否安全、能否被检查出来，也决定用户在停用时能否干净地退出。
- **1.1.x 补齐**（2026-10-20）：按[旧版复审](../reviews/2026-10-20-legacy-gap-review-and-1.1.1-plan.md)第 8 节的六批与第 11 节的版本表推进；每个版本先 bump 再改制品字节（ADR-0021 规则 2），每个版本一轮新工作区现场核对。
- **测试门清理与 1.2**（2026-10-22）：按[测试门与 1.2 计划](../reviews/2026-10-22-test-gate-and-1.2-plan.md)第 2 节的 T1–T3 先把门清到约 10 分钟（耐久性进 2–3 级、lab 矩阵归冒烟、`.load` 后缀、`wf test levels`），再按第 4 节批 0–E 推进 1.2（连续 `/next` 与描述减肥、G11、R4+R5、C6/C11、detach）；测试怎么写见[测试开发标准](../standards/testing-standard.md)。K4 的服务端裁剪在 Codex 提供按项目启用 MCP 之前不做。
- **Codex 审阅修复**（2026-10-22）：按[Codex 审阅的核实与修复计划](../reviews/2026-10-22-codex-review-response-and-replan.md)第 4 节 F → G → H → I → D′ → J → E 推进（F 先恢复验证可信，D′ 吸收 1.2 批 D，E 仍最后）；35 项登记在 W 节。

## A. 默认安装下 Claude Code 宿主运行姿态：现场测试没有覆盖新用户的真实环境

高。每次现场测试都用 bypassPermissions，产品仓库里还留着旧 JS 插件的宽泛允许规则，所以默认 acceptEdits 下的权限提示、投递时 pane 所处状态、环境变量、Claude Code 版本和安装形态这几件事都没在真实环境里验证过。其中有几项一旦出问题就会让全新用户的主流程直接停住，而且用户和 Controller 都看不到原因。

2026-10-09 核实：A1、A2、A4、A9、A10 已关闭（§13.132–§13.135），A3 部分；A5、A6、A7、A8 开放，归技术债务深挖批次 2。 2026-12-07（1.4.12 D0）更正：A5、A6、A7、A8 已在 §13.167 关闭；各条的状态以条目上的标记为准。

- **A1** [高 / 缺陷] 〔已关闭｜§13.132〕 产品窗口和 Test 窗口没有 Wakeflow MCP 和 helper 回调的允许规则。默认 acceptEdits 下，每次导入和回调都会停在一个没人看的权限提示上（计划阶段 1；状态：已关闭：§13.132 助手启动与 resume 的每个会话带 `--allowedTools`（Wakeflow MCP 与按绝对路径调用的助手），§13.133 起的现场在 auto 权限模式（Q4）下走完整轮）
  - 说明：target 和 test 的第 6 步要先调用 wakeflow_import_target_result，再用 helper deliver 回调 Controller。在全新工作区里，这两步在产品窗口都匹配不到允许规则，Test 窗口的 helper 调用也匹配不到。Claude Code 会在一个用户没盯着的 tmux 窗格里弹权限确认，Controller 只能看到回调迟迟不来。现场之所以从没遇到，主要是配置里设了 bypassPermissions，其次是遗留的宽规则。Claude Code 是否从 --add-dir 目录加载 settings 还没有实测，是推断。
  - 证据：src/hosts/claude-code/claude-code-portable-settings-transition.ts:46-56：helper 规则只写给 program 根，support surface 只拿到 MCP 规则；claude-code-portable-settings-composition.ts:244-256、:368-415：产品仓库根本不是 settings 管理根；claude-code-tmux-asset.ts:75-76：规则是相对路径 `Bash(node .wakeflow-local/.../tmux.mjs *)`；claude-code-agent-text-profile.ts:107-110 要求产品和 surface 窗口用绝对工作区根前缀调用，这条规则匹配不上；wakeflow-workspace-host-resource-profile.ts:43：默认 permissionMode acceptEdits；endpoint/service.ts:793-803 没有传 --allowedTools 或 --settings；WakeflowTestWorkspace/wakeflow.config.json:164：permissionMode bypassPermissions（现场没出现提示的主要原因）；5 个 Alembic*/.claude/settings.json 保留旧 JS 插件的 Bash(git|node|tmux *) 和 MCP 规则（次要原因）；shipped README 文本（agent-text-profile.ts:151-153）写 helper 运行“不会弹权限提示”，这只在根目录成立；gate-log §13.119 L3442 已登记此残留；§13.130 汇总表和 §13.131 都没有把它关闭
  - 建议：在启动意图里为 product、test、design 角色加上 `--allowedTools mcp__plugin_wakeflow_wakeflow "Bash(node <绝对工作区根>/.wakeflow-local/.../tmux.mjs *)"`（或等价的 --settings JSON），这样不用写进由所有者管理的仓库。然后在 acceptEdits、产品仓库没有 .claude/settings.json 的全新工作区里跑一遍现场循环，记下用户实际看到的每个提示，并把“产品仓库不带遗留规则”加进现场检查清单。另外改正 README 里“不会弹提示”的说法。
- **A2** [高 / 风险] 〔已关闭｜§13.133〕 helper deliver 不检查 pane 状态就粘贴并按 Enter，可能替用户批准一个挂着的权限对话框或选中菜单项（计划阶段 1；状态：阶段 1 已修（§13.132）：送前截屏，停在对话框或菜单时以 `target-not-at-prompt` 拒绝、什么都不发；现场补修（§13.133）：真实信任对话框的光标行 "❯ No, exit" 没有编号，输入框改为必须夹在两条边框线之间；输入框里已有文字也拒绝（`input-not-empty`），但 Claude Code 在回合结束后显示的暗色提示建议（SGR 2）不算，送前截屏带属性（`capture-pane -e`））
  - 说明：回调会在任意时刻打进 Controller，而 Controller 这时可能正停在自己的权限提示或 AskUserQuestion 上。遇到选择对话框时，粘贴的内容会被丢掉，随后的 Enter 会确认默认选项（通常是“Yes”）。helper 记录 attempt sent、landing pending，skill 又告诉 Controller pending 是窗口错了，于是真正的原因被误读，一次工具调用已经在用户不知情时被批准。这个机制是按 Claude Code 对话框的行为推断的，没有复现过，但代码路径是确定的。在默认 acceptEdits 下比现场的 bypass 配置更容易触发。
  - 证据：claude-code-tmux-asset.ts:1070-1101 commandDeliver：locateDeliveryPane 只核对进程、身份和 handle digest，粘贴之后（L1097）才 capture；claude-code-tmux-asset.ts:1028-1040：先 `paste-buffer -d -p`，紧接着无条件 `send-keys Enter`；同文件 nudge（L1155-1175）有忙碌和空输入框判断，deliver 没有；delivery-and-review.md:93-95 写着“回合进行中粘贴会被排队并立刻产生记录，所以 pending 通常说明窗口错了或死了”，gate-log 里没有任何现场证据支持这句话
  - 建议：粘贴前先 capture，只在 pane 尾部出现对话框或菜单形态时拒绝，报 `before-send: target-not-at-prompt`（failed-before-send，可以安全 re-arm）。不要拒绝忙碌状态，否则合法的回合中排队投递也会被挡掉。改正 skill 里关于 pending 的那句话。加一个 Notification hook（permission_prompt），把“等待用户”变成能观察到的状态。
- **A3** [高 / 风险] 〔部分｜等真实发生｜宿主会话层〕 不检测也不固定 Claude Code 版本，而 helper 的屏幕抓取和 hook observer 的 wrapper 剥离依赖未公开的 UI 文本和格式（计划阶段 1；状态：部分（§13.132）：preflight 报告 node / tmux / claude 版本；版本检测与固定仍开放）（**1.3 第一批，ADR-0027，§13.235**：落地判定不再只靠整段摘要——prompt 最后一行带许可标识，观察器记进 hook 记录，摘要不符但带着标识的记录按身份落地（`hook-record-identity`）；宿主今后以新的方式改动文本，投递与回调照常落地并如实标出。版本检测与屏幕抓取的依赖仍开放。）（**2026-11-09 收敛：1.3.0 批 2**——落地已不依赖整段摘要（ADR-0027）；余项：宿主版本进绑定与 status。屏幕抓取对 UI 文本的依赖是 tmux 传输的固有性质，助手类型化后以测试钉住）（**已做 1.3.0 批 2，§13.239**：握手时助手读出的宿主版本记进绑定，status 的 `launchIntent.hostVersion` 给出；`session.model` 给出宿主在 session-start 记录里报告的模型。**余项**：版本只记录不固定；屏幕抓取的依赖不变）
  - 说明：原生 Claude Code 会自动更新，同一批窗口可能跑着不同版本。屏幕抓取失败多数是安全失败（pending 或 busy）。wrapper 格式一变就不同了：所有 UserPromptSubmit 摘要都对不上，所有投递和回调都变成 indeterminate，而 observer 只存了剥离后的摘要，事后查不出原因。
  - 证据：claude-code-tmux-asset.ts:130-138：PASTED_TEXT_INDICATOR、API_ERROR_PATTERN、BUSY_PATTERNS、INPUT_LINE_PATTERN 等，版本只出现在注释里（2.1.282 在 L130，2.1.281 在 L580）；tmux-asset.ts:705-718：preflight 打印 `claude --version`，但不和任何范围比较；wakeflow-hook-observer.ts:252-268：用正则剥离 `<pasted_content>` 和 `<\cross-session-message>`，L340 只保存剥离后的摘要；启动依赖 --session-id、--resume、--worktree、--effort、--permission-mode 和 CLAUDE_CODE_SESSION_ID（tmux-asset:913），都没有版本检查；tests/hosts/claude-code/claude-code-tmux-asset.test.ts:906-956 用的是手写屏幕夹具；§13.130 列出 nudged 路径和折叠粘贴 readback 未执行
  - 建议：在 host profile 里写明经过测试的 Claude Code 版本范围。launch、resume、preflight 时记录 `claude --version`，超出范围就警告；status 和 verify 按窗口显示宿主版本。prompt 以 '<' 开头却没匹配到已知 wrapper 时，记录一条不敏感的诊断（比如标签名）。每个测过的版本保存一份真实屏幕作为 golden 夹具。
  - 2026-12-07（1.4.12 D0）：去处：等真实发生（维护者 2026-12-07）。宿主改了包装提示或屏幕文字的格式（Claude Code 自动更新就会带来，使用者什么都没做）：落地按许可标识认（ADR-0027），屏幕抓取与包装的剥离仍依赖未公开的格式。触发：ADR-0035 要求每一版收尾读一次宿主的发布说明，读到这类改动就做；在那之前不固定版本。
- **A4** [中 / 缺陷] 〔已关闭｜§13.132〕 helper 启动 tmux 前删掉了全部 CLAUDE* 环境变量，新窗口因此丢失 CLAUDE_CONFIG_DIR、Bedrock/Vertex 和 OAuth 配置（计划阶段 1；状态：阶段 1 已修（§13.132）：CLAUDE* 变量只放行用户配置白名单，宿主注入的一律剥掉）
  - 说明：原意是不让引导会话的 CLAUDECODE、CLAUDE_CODE_SESSION_ID 漏进子会话，但按前缀过滤把用户配置也一起删了。依赖 CLAUDE_CONFIG_DIR 或 CLAUDE_CODE_USE_BEDROCK/VERTEX、CLAUDE_CODE_OAUTH_TOKEN 的用户，子窗口会悄悄换成另一个配置目录或登录身份，可能根本没装 Wakeflow 插件，于是永远不会注册，launch 一直 pending。
  - 证据：claude-code-tmux-asset.ts:299-306 hostEnvironment：`name.startsWith("CLAUDE")` 一律跳过；tmux-asset.ts:308-315：所有 spawn（包括 tmux new-session）都用这个环境；L785-794 只用 -e 补回 PATH；03f8acec（§13.117）引入；由 helper 启动的 tmux server 会把过滤后的环境作为全局环境，后续 new-window 都继承它
  - 建议：只剔除会话级标记（CLAUDECODE、CLAUDE_CODE_SESSION_ID、CLAUDE_CODE_ENTRYPOINT 之类），其余全部透传。加一个 helper 测试，断言 CLAUDE_CONFIG_DIR 能传到 tmux 命令里。
- **A5** [中 / 风险] 〔已关闭｜§13.167〕 pane 进程检查只认 comm 名为 claude 的原生安装，hook 默认调用 PATH 上的 node 且不检查版本（计划阶段 1；状态：已修（§13.167 批次 2）：pane 进程或其两层内子进程里，comm 为 `claude` 的原生安装与 argv 第二个词指向 `@anthropic-ai/claude-code/` 或叫 `claude` 的 node 进程都算 claude（只对 node 进程读一次 `ps -o args=`）；preflight 的 `node` 报 `path`、`engines` 与 `supported`，`claude` 报安装形态 `install`（native / node / wrapper / unknown）；README 中英文列出支持的运行环境与两种安装形态。node 版本守卫见 A6）
  - 说明：用 npm 安装或包装过 claude 的用户，每次 deliver 都会因 wrong-process 被拒，尽管窗口是对的，对他们来说整个流程不可用。hook runner 看到的 node 如果缺失或版本太旧，hook 会静默失败，session-start 记录永远不会出现。
  - 证据：claude-code-tmux-asset.ts:593-609 claudeCommandFor 只认 ps comm basename 为 'claude'，退而求其次用 pane_current_command（L627），不符合就在 L1023 报 wrong-process；npm 安装和 node 包装脚本的 comm 是 'node'，只有 macOS 原生安装做过现场测试（§13.119 第 6 点）；hooks.json 直接调用 `node`，preflight（L705-718）不报告 node 的版本和路径；claudeBinary（L328-339）用启动时 PATH 上的 claude
  - 建议：preflight 报告 node 的版本和路径，并与 engines 范围比对。进程检查放宽为也接受命令行参数里带 Claude Code CLI 的 node 进程，或者改为依赖窗口选项加上绑定会话的 session-start 记录。README 列出支持的安装形态。
- **A6** [中 / 风险] 〔已关闭｜§13.167〕 运行时没有 Node 版本守卫：Node 22 下失败发生在错误处理路径深处，Node 26 不在声明范围内（计划阶段 1；状态：已修（§13.167 批次 2）：构建器在两个 launcher 顶部生成纯数字版本守卫——范围外时 MCP launcher 打一行 `wakeflow: node <v> is outside the supported range <range>` 以 1 退出，hook launcher 打固定码 `node-version`、退出 0、不 import 业务模块；范围 `>=24.19.0 <25` 在根 package.json、contracts `WAKEFLOW_NODE_ENGINES` 与 tooling `PLUGIN_ENGINES_NODE` 三处各声明一次，制品测试核对逐字相同（tooling 不能 import src）。是否放宽到 26 仍是 Q11；守卫未在范围外的 Node 上真实触发过）
  - 说明：PATH 上是 Node 22 的用户（nvm、从 GUI 启动的宿主）能启动 server，但第一次文件系统报错时就会在错误分类器里抛 TypeError，init 或维护会以一条误导性的消息失败。hook 按设计静默失败，所以落地证明的通道会直接消失。另一头，`<25` 把 Node 26 排除在外，却既没测过也没有明确拒绝。
  - 证据：src/foundation/node/node-system-error.ts:17-23,47 调用 `Error.isError`（Node 24 才提供），有 20 个 src 文件 import 它；plugins/*/.mcp.json 和 hooks.json 直接调用 `node`；grep 在 src 里找不到 process.versions 守卫；engines `>=24.19.0 <25`，宿主不强制执行；shipped README（assets/agent-text/README.md:54-59,79）只写“node 在 PATH 上”
  - 建议：在生成的 server.mjs 和 observe.mjs 开头加一段极小的版本检查，给出明确的“需要 Node >=24.19”提示后退出。shipped README 写明 Node 版本、git、tmux（Claude）和仅支持 POSIX。测试 Node 26 后决定是放宽范围还是明确钉住。
  - 2026-12-07（1.4.12 D0）：更正：运行时的 Node 范围今天写在 `src/contracts/vocabulary/wakeflow-runtime-engines.ts`，与上文的 `>=24.19.0 <25` 不同；Q11 已关闭（ADR-0021）。本条的关闭不变。
- **A7** [中 / 缺口] 〔已关闭｜§13.167〕 看不到宿主阻塞状态（登录过期、用量上限、API 错误、等待权限），而 UserPromptSubmit 落地并不代表提示已经被处理（计划阶段 1；状态：已修（§13.167 批次 2）：Claude hook 片段订阅 `Notification`（异步 5 秒），观察器映射为内核事件 `notification` 并只记 `notification_type`（消息文本从不进入记录），内核记录新增可选键 `notificationType`（旧记录读成 null），status 的窗口视图新增 `attention`（最近一条记录是 Notification 时 `needed` 带类型，之后任何记录清成 `none`），status 命令与窗口/投递参考教 Controller 点名"窗口 X 需要你"。API 错误没有 Notification，仍靠 nudge 的 pane 文本识别；未在真实会话中由真实 Notification 触发过）
  - 说明：UserPromptSubmit 在模型调用之前触发，所以向登录已过期或已到用量上限的窗口投递，也会记录为落地并被接受，但不会有任何工作发生，Demand 只能等一个永远不来的回调。status 分不清长回合和死回合，被引导的用户也不会被告知去某个窗口执行 /login 或点一下批准。
  - 证据：wakeflow-hook-observer.ts:120-125 HOST_EVENTS 只有 SessionStart、UserPromptSubmit、Stop、SessionEnd，没有 Notification hook；grep 在 src 里找不到 login 或 usage limit 的处理，只有 Controller SKILL.md:177-182 的描述；gate-log §13.128：pod Controller 在关闭中途遇到 'Login expired'，是维护者恰好在看才发现的；wakeflow-status-result.schema.json:805 的 lastObservation 只有 {event, recordedAt}；§13.130 第 14 行把 /login 本身判定为宿主边界，但这个判定不涉及让阻塞状态可观察
  - 建议：在 claude-code-hook-fragment.ts 订阅 Notification hook，记录只含类型、不含消息正文的 attention 观察。status 按窗口报告“等待用户：permission 或 idle-prompt”以及距上次观察的时长。Controller skill 教它把这些当作用户唯一要做的动作转告用户。
- **A8** [中 / 风险] 〔已关闭｜§13.167〕 worktree 启动后不核对 Claude Code 实际用的是不是 helper 准备好的 checkout（计划阶段 1；状态：已修（§13.167 批次 2）：`launch` 在准备了检出且拿到 session-start 记录时按 realpath 比较记录 cwd 与检出，不符拒绝 `worktree-cwd-mismatch`（带分支、相对仓库根的 observedCwd 与 hint，仍带 worktreePrepared/worktreeBranch）；Controller 文本列入该拒绝）
  - 说明：如果 Claude Code 更新后改了 worktree 目录或分支命名，就会再建一个基于远端默认分支的 checkout。receipt 照样接受会话报告的 cwd，产品工作悄悄从一个不同于 local-head 承诺的基线开始，唯一的症状是后来的合并出乎意料。
  - 证据：claude-code-tmux-asset.ts:25-29、522-568：预先创建 `<repo>/.claude/worktrees/<name>` 和分支 worktree-<name>，依赖 Claude Code 的内部命名约定；tmux-asset.ts:872-906：启动后观察 hook.record.cwd（L889），但不和准备好的 checkout 比较，照样报 worktreePrepared: created；gate-log §13.128：裸 `claude --worktree` 从 origin/main 建出 checkout，而本地 main 落后 12-38 个提交，是碰巧才发现的
  - 建议：在 launch 里，prepared 不为 null 且 hook 记录存在时，比较 realpath(hook.record.cwd) 和 realpath(checkout)，不一致就报 `worktree-cwd-mismatch` 并停止，不进入注册。
- **A9** [低 / 风险] 〔已关闭｜§13.135〕 助手的"工作中"识别与回读依赖 Claude Code 的屏幕文字：2.1.283 不再显示 "esc to interrupt"，回调的回读看不到折叠指示（计划阶段 1；状态：已修（§13.134、§13.135）：助手把 2.1.283 的计时行（"… (23s"）与 API 断连重试行（"Waiting for API response · will retry in …"，§13.135 现场）都认作工作中，nudge 与就地重启的闲置判断共用、扫整屏，加了真实屏幕回归；回调的屏幕回读仍只作参考（F13 未改））
  - 说明：2.1.283 的工作中状态是 "✢ Computing… (23s · ↓ 1.4k tokens · thinking with xhigh effort)"；助手 nudge 的 BUSY_PATTERNS 只认 "esc to interrupt"。nudge 仍安全只是因为 spinner 行成了最后一行对话。回调粘贴后 readback 一直 pending（hook 记录已证明落地）。
  - 证据：§13.133 现场（F3、F13）。
  - 建议：工作中识别改为"输入框上方最后一行含省略号的 spinner"这类结构判断，并在 preflight 报告 Claude Code 版本时提示未验证的版本；回读只作参考（已如此），但补一条 2.1.283 屏幕的回归。
- **A10** [中 / 缺陷] 〔已关闭｜§13.134〕 账本在工作区之外（缺省的 `../wakeflow-ledger`）时，所有窗口的允许目录都不含它，读需求包就要权限确认（计划阶段 1；状态：已修（§13.134）：Claude 启动意图在账本位于工作区之外时给每个窗口加 `--add-dir <workspace root>/<账本>`，端点测试覆盖内外两种位置）
  - 说明：§13.133 现场里 Controller 读 landing.md 就停在权限确认上；§13.134 起投递提示词的阅读顺序让产品与 Test 窗口也去读 requirement.md 与 landing.md，问题会扩大到每个窗口。
  - 证据：§13.133 现场 F11；`src/capabilities/endpoint/service.ts` 的 `claudeAddDirArguments` 原来只加工作区根与挂载的 worktree。
  - 建议：（已做）按账本位置加目录；Codex 的沙箱可写目录另行确认。

## B. 并发、崩溃与长期运行：已补主要恢复入口，其余边界仍开放

§13.141 已修复 B1、B2、B4、B5 的公开路径并纳入回归；B6 由 ADR-0016/0017 的实施关闭（§13.146、§13.161，原生会话未执行）；B12 已修（§13.134）。2026-10-09 核实仍开放：B3 的长期 soak、B7 的 stage/candidate owner、B8、B9 矩阵、B10、B11、B13、B14。B1 残留：inventory 的 `appendCandidateCount` 仍是字面量 0（demand-event-sourcing-root-inventory.ts），verify 的 `append-candidates-clear` 门因此恒过，候选残留只由 §13.141 的独立候选观察报告。以下“修复前说明”保留根因证据，不代表修复后的行为。 2026-12-07（1.4.12 D0）更正：Demand 级的 `append-candidates-clear` 门已在 §13.267 删掉（K11 第一点），上面“因此恒过”的那一句是当时的话。

- **B1** [高 / 缺陷] 〔已关闭｜§13.141〕 append 崩溃留下的 candidate 阻断正常 Demand 加载且没有公开恢复路径；SIGHUP（tmux kill-window）可中断写入中的 server（计划阶段 2；状态：已修，§13.141：公开 reconcile 预览/应用结算候选，SIGKILL 提交前后及半写候选均有回归）
  - 修复前说明：产品窗口导入结果时，如果 server 在 candidate 写入之后、retire 之前被关（decommission、为刷新产物而 relaunch、宿主退出），此后这个 Demand 的 status、plan、review、complete、cancel 全部失败，而且报出的不是专门的 candidate 码。恢复函数写了也测了，但没有接到已发布的 Demand 上。§13.140 证明维护者绕过公共入口调用内部恢复可以继续；手工删除并不是安全的通用恢复方式。崩溃窗口较短，但公开完成和取消会持续被阻塞。
  - 证据：demand-file-event-store.ts:622-654 写 candidate，:661 link，:711 retire；demand-event-sourcing-root-inventory.ts:368-373,426：append-candidates/ 非空就 assertEmpty 抛 tree-shape；appendCandidateCount 是字面量类型 0（:71,:561）；root-authority.ts:455-466 映射为 inventory；capabilities/demand/context.ts:219-231 让所有 Demand 命令以 precondition-failed/demand-authority-inventory 失败；recoverAppendCandidates 只有 publication-stage.ts:136（发布前）调用；observation decide.ts:435-437 的 'candidates:N' 永远到不了；wakeflow-mcp-stdio.ts:42-43 只处理 SIGINT 和 SIGTERM；helper close 用 kill-window（tmux-asset.ts:1238），会发 SIGHUP；跨进程 append 没有串行化（进程内队列 demand-file-event-store.ts:141-165），其他 server 在对端 create 到 retire 之间加载时会拿到不可重试的 precondition 错误
  - 建议：让已发布 Demand 也能走到残留 candidate 的恢复：加载时容忍并报告 candidate，owner 全部不活跃时在下一次 append 前执行 recoverAppendCandidates，或者在现有工具上加一个按 demandId 限定的 recover 模式。给 appendCandidateCount 一个真实类型，让 verify 码能触发。活进程持有的 candidate 改报可重试的 concurrency-conflict。SIGHUP 按 SIGTERM 处理。补一个回归测试：留下 candidate，要求有公开的恢复路径。
  - 2026-10-02 复验（§13.140）：公开 status、规划、完成、取消都被严格 inventory 准入拒绝；现有内部恢复对照可回滚未提交候选或结算已提交残留，提交文件摘要不变。只证明缺少公开可达路径，不把内部调用算作产品恢复通过。
  - 2026-10-02 修复（§13.141）：独立候选观察不放宽健康 inventory；维护复验 planDigest 与 owner/节点事实，已提交事件字节保持。未知文件及活动 owner 阻塞，原请求按原幂等键继续。

- **B2** [高 / 缺陷] 〔已关闭｜§13.141〕 requirement board claim 锁和 active projection 锁在崩溃后留下的残留没有退役路径（计划阶段 2；状态：已修锁恢复接线，§13.141；完整多步崩溃矩阵仍见 B9）
  - 修复前说明：持有需求 R 的 claim 锁的 server 如果死掉，之后 R 对应 Demand 的 complete、cancel 以及 Design 的 withdraw、activate 都会在 10 秒后以“可重试”冲突失败，而且永远不会恢复，Demand 无法归档。projector 锁残留则让每个窗口的每次变更都白等 10 秒，投影悄悄变旧，verify 指向维护，而 reconcile 的刷新又不做恢复，形成死循环。binding store 早就在入口处自动退役同类残留，这两把锁只是没接上。
  - 证据：rooted-exclusive-file-lock.ts:756-783 acquire 永远不打破锁（按设计，:76-81）；只有 retireRootedExclusiveFileLockResidue 的调用方能清理；该函数的调用方覆盖 config、gitignore、program instructions、binding store、maintenance、ledger、demand publication、projection，不包括 board/locks（requirement-board.ts:108-139，10 s 超时，retryable:true）；board 锁使用方：requirement/service.ts:717,740,798，demand/lifecycle.ts:779,1206（complete 和 cancel）；projector 锁：retireInactiveLock 只在 recovering===true 时运行（active-projection.ts:1368），唯一传 true 的是 fresh-initialize 恢复（step-executor.ts:507）；active-projection-refresh.ts:128-139 吞掉超时；maintain-workspace.ts:713 同样不带 recovering
  - 建议：两把锁都按 binding store 的方式处理：acquire 前检查锁，owner 不活跃就退役（同一父目录里做 stage 恢复），或者在 reconcile apply 中接入限定资源的恢复，并给 board 锁加一个恢复步骤；status 保持只读，只显示观察事实。在 status.maintenance 或 board-consistency gate 里显示被持有或 owner 不活跃的锁。owner 不活跃时的超时不再标记为 retryable。每把锁各写一个“死进程残留必须能经公开流程恢复”的测试。
  - 2026-10-02 复验（§13.140）：claim 锁死亡后连续两次公开撤回分别等待约 10 秒并报 retryable 超时；projector 锁死亡后权威规划成功、投影等待约 10 秒后仍未恢复。内部精确退役只作诊断对照。
  - 2026-10-02 修复（§13.141）：claim writer 与 projector 正常入口接入已证明失活的锁退役，projector 在退休死锁后结算所属暂存。新增真实子进程 claim 锁死亡回归；活动/未知 owner 仍保护。
  - 2026-12-07（1.4.12 D0）：更正：上文说的锁已随 ADR-0033 换成内核咨询锁，`lock-release` 在 `src` 与 `tests` 里都不再出现。本条的关闭不变。

- **B3** [高 / 风险] 〔部分｜等真实发生｜层外〕 hook 观察目录的读取上限固定为 16384 条，保留期 30 天；超过后 hook 读取失败，影响落地证明、窗口注册和状态中的宿主观察（计划阶段 2；状态：读取断点已修，§13.142 最终验收通过；长期 soak 与跨保留期活动证据策略仍待完成）
  - 说明：同一宿主的所有会话（主窗口加所有 pod）写同一个目录。30 天内平均每天超过约 546 条就会触顶：8 个主窗口加 8 窗口 pod 共 16 个会话，每个回合有 prompt 和 stop 记录，每次重启或 resume 还有 start 和 end 记录。一旦触顶，列目录在过滤之前就抛错，此后落地证明、注册、relocate、status 的 hook 域全部失效。记录都在保留期内，裁剪也救不回来。能否触发取决于持续使用的强度，目前还没有任何运行达到过。
  - 证据：src/kernel/hook-observations.ts:145 上限 16384，:151 保留 30 天；按年龄裁剪（:380-386），不按数量；hook-observations.ts:566-575 列目录时带上限，stable-directory-read.ts:458-459 超限抛 too-many-entries，不截断；同一上限也用在 endpoint/service.ts:491,502 和 workspace-observation.ts:260；WakeflowTestWorkspace 两天轻度测试产生 373 条（09-24 97 条，09-25 276 条）；验证者估算按当前速率 30 天约 5.6k 条，低于上限；上限和裁剪有单元测试（hook-observations.test.ts:242-273），但没有长期运行的实证
  - 建议：采用按查询范围分片和有界流式枚举，明确观察是否完整；不能截取最新 N 条后把遗漏的落地证据判成未发生。保留策略还应保护活动工作引用的证据。加一个超过 16384 条的回归测试，外加约 1 万条记录的 soak 测试，量注册、落地查找、裁剪和 helper 轮询的延迟。
  - 2026-10-02 复验（§13.140）：16384 条有效记录下 limit=1 可读；当前写入器成功新增第 16385 条后，即使指定 event/session/since/limit=1，读取仍因 observation-listing-too-many-entries 失败。种子为合成记录，不是 30 天宿主持续运行的实证。
  - 2026-10-05 后续（§13.161）：按龄退役改为从最新记录反向探测截止日，只进入截止日之前的日目录、根层旧平铺文件和本次写入的分片，空分片/日目录随之删除（不逐目录 fsync）；150 条/天×40 天的密集历史回归通过。投递、结果评审和端点读取改为带 limit 的有界查询；外来点文件不计 skipped，只有不可读条目（unreadable 单独计数）阻断证据判断。30 天宿主持续运行的 soak 仍未做。
  - 2026-12-07（1.4.12 D0）：去处：等真实发生。长期 soak 那一半已由 1.3.0 的计划拿掉；跨保留期的证据策略只在工作区接近读取上限时才要；D22 是同一件事在维护者工具上的一面（去处 1.4.12 的工具道）。去处由维护者 2026-12-07 定。
- **B4** [中 / 缺口] 〔已关闭｜§13.141〕 MCP 请求取消未接入已有 AbortSignal 管线（计划阶段 2；状态：已修，§13.141：两宿主、维护入口、真实取消协议与关闭信号通过）
  - 修复前说明：用户按 Esc 或宿主超时后，server 继续把维护 apply、10 秒锁等待、整份投影渲染跑完，这时 Agent 可能已经发出下一个调用，两者在同一个 server 里交错执行。幂等和 CAS 让结果大体安全，但设计以协作式 abort 为前提，测试验证的行为产品实际上从来不会发生。
  - 证据：wakeflow-public-mcp-tool.ts:228-233 handler 是 `async (request) => ...`，丢掉了 SDK 第二个参数上下文中的 AbortSignal（当前 v2 为 `ctx.mcpReq.signal`）；executor 签名是 (value: unknown) => Promise（:32），入口处从不传 options；grep 'signal' src/entrypoints 没有结果；数百个 aborted 分支（包括锁等待 rooted-exclusive-file-lock.ts:715-731）只有测试能走到；gate-log §13.128 多次记录 'Connection lost mid-response' 和用户中断
  - 建议：把当前 SDK v2 handler 的 `ctx.mcpReq.signal` 作为 options.signal 传给所有 executor，并保持提交前中止与提交后结算的区别。写一个入口测试：在慢锁等待期间发送 notifications/cancelled，期望得到 aborted 且没有写入。
  - 2026-10-02 复验（§13.140）：真实 notifications/cancelled 已发送，客户端结束后服务端仍把 pending 改为 withdrawn。仅在隔离 SDK 入口转发 ctx.mcpReq.signal，原领域执行器便中止并保持 revision 1；尚未修改正式执行器组合。
  - 2026-10-02 修复（§13.141）：内部执行上下文转发 SDK v2 的 ctx.mcpReq.signal；提交后投影中止保留已提交结果，结果后的条件化声明释放不受取消打断。SIGINT/SIGTERM/SIGHUP 均走 stdio close。

- **B5** [高 / 缺陷] 〔已关闭｜§13.141〕 “每个 pod 只有一个活动 Demand”是先查后做，没有 pod 级锁，也与 pod close 存在竞争（计划阶段 2；状态：已修公开入口，§13.141：同 pod 双创建、不同 pod 并行与创建/关闭交错通过）
  - 修复前说明：并行工具调用、响应丢失后的重试、两个会话同时充当 pod Controller，都可能让同一个 pod 出现两个活动 Demand（违反 ADR-0010 D3 和 ADR-0011 D7）。pod close 第一阶段也可能看到“没有活动 Demand”，把 pod 设为 closing，随后 Demand 仍然在这个 closing 的 pod 上发布。两种情况都能用 cancel_demand 收拾，但不变量本身没有被强制保证。
  - 证据：demand-event-sourcing-publication-service.ts:424-427 源码注释自己承认 apply 时的复查只是尽力而为，不是互斥，真正的保证需要 pod 级锁；demand-active-guard.ts:156 assertNoActiveDemand 不加锁扫描 board；发布按 demandId 加锁（:249-270），claim 锁按 requirement 加；create 用 command 打开时的配置快照读 pod.lifecycle（demand/service.ts:245-262）；pod close 在另一把锁下检查 activeDemandOnPod（pod/service.ts:310-321）；ADR 和 gate-log 残留都没有把它记为已接受的限制
  - 建议：加一把 pod 级锁（如 .wakeflow-active/pods/<podId>.lock），带 owner 不活跃自动退役，把 guard 加 claim 以及 pod close 第一阶段的检查加配置写入都包进去。用 worker threads 写一个双进程回归测试。
  - 2026-10-02 复验（§13.140）：两个不同需求包在同 pod 均通过守卫、各取得自己的 Demand 锁后暂停；A 完成后再恢复 B，两次创建均成功并留下两个同 pod 的 claimed Demand。create/close 的交错仍待单独复现。
  - 2026-10-02 修复（§13.141）：按 podId 的私有运行锁覆盖公开 create、continue、终态操作及关闭；锁内复验配置和关闭计划。未结发布意图/生命周期日志继续占用对应 pod，避免进程退出后被另一需求抢占。
  - 2026-12-07（1.4.12 D0）：更正：上文说的锁已随 ADR-0033 换成内核咨询锁，`lock-release` 在 `src` 与 `tests` 里都不再出现。本条的关闭不变。

- **B6** [中 / 风险] 〔已关闭｜§13.146〕 运行时变更和维护之间不串行；窗口投影从无锁读取渲染再写入，可能丢失更新（计划阶段 2；状态：已修：§13.144 / ADR-0016 绑定与投影发布共用现有锁、目录补齐 no-replace，§13.146 按 ADR-0017 实施共享/独占工作区作用域，§13.161 未知 owner 按活着等待；源码和生成进程验收，原生会话未执行）
  - 说明：pod create 或 reconcile 读到 binding B1 之后，窗口 W 在 binding 锁下注册成 B2 并写出投影 P2，维护刷新随后用基于 B1 的 P1 覆盖了 P2。status 报 stale，reconcile 能修好。许多窗口同时注册、而 Controller 又在跑 pod 或配置事务时（§13.128 用脚本重启了 16 个窗口）很可能发生。更一般地说，正确性完全依赖逐资源的锁和 CAS，而这一点既没写成文档也没有测试。
  - 证据：WAKEFLOW_MAINTENANCE_GATE_REF 只在 src/workspace/maintenance 内被引用；旧实现所有运行时服务都走 withWakeflowRuntimeMutation（legacy wakeflow-workspace-mutation.mjs:3997）；legacy-alignment-ledger.md:238 标为 recut 并引用 ADR-0013，但 ADR-0013 没有并发模型；refreshWakeflowWindowRuntimeProjections（projection-maintenance.ts:207-256，pod/service.ts:516 调用）从无锁的 binding inventory（inspection.ts:244-252）渲染；publishWakeflowWindowRuntimeProjectionDocument（document.ts:141-157）只对刚读到的投影文件做 CAS，不比对它渲染所依据的 binding
  - 建议：用 ADR 写明并发模型（维护独占，还是按资源加锁）。投影刷新要么在 binding-store 锁下完成读、渲染、发布，要么以源 binding 摘要做 CAS，源已变化就跳过。加一个注册与 pod-create 刷新交错执行的测试。
  - 2026-10-02 深入复验（§13.145）：公开 pod 创建完成后，旧配置刷新仍能把 4 个窗口投影回退；公开 reconfigure 完成后，锁外捕获旧配置的活动投影也能覆盖新页面。绑定锁修复不能关闭配置来源问题。ADR-0017 随后获用户确认；§13.146 实施共享运行准入/独占结构维护、publisher 内重读配置，并将 D1/D2 改为正向回归。
  - 2026-10-02 后续裁决（ADR-0018 / §13.147）：当前基线的作用域和投影来源修复保留；新环境验证见 §13.147，不再将旧工作区迁移作为启用条件。

- **B7** [中 / 风险] 〔部分｜等真实发生｜层外〕 锁 owner 的存活判断只用 kill(pid,0)，PID 复用或 EPERM 会让残留锁无法退役（计划阶段 2；状态：部分修复，§13.146 锁 v2 增加进程出生摘要与 registry；candidate/stage 和未知线程 owner 尚未通用化）（**2026-11-09 收敛：1.3.0 批 5**——锁 owner 存活判断推广到 candidate / stage 与未知线程 owner）（**已修 1.3.0 批 5，§13.242**：只有 pid 可看的残留（原子暂存、事件追加候选、活动守卫与 hook 目录的暂存）按三项证据判断属主——pid 不存在；pid 的持有者不是残留文件的属主用户；持有者的启动时间晚于残留的修改时间两秒以上。后两项读一次同步的 `ps`，只在 pid 发不了信号或残留已存在一分钟以上时才读，正常写入路径不付这个代价；证据不足仍是"说不清"，不删。**余项**：未知线程的属主（同进程、别的 worker 线程留下的残留）仍按原样判为说不清；判断依赖 macOS 的 `ps`，读不出时退回 `kill(pid, 0)`）
  - 说明：重启或断电后 PID 从小数开始重新分配，死掉的 server 的 pid 很容易落到一个活着的（常常是 root 的）进程上，结果读成 active 或 unknown，所有恢复路径都拒绝处理，用户只看到 owner-active，毫无线索。后果和“没有退役路径”一样，只是更少见。
  - 证据：rooted-exclusive-file-lock.ts:375-381 锁记录只有 pid、threadId、token，没有进程启动时间或 boot ID；observeOwnerState（:397-412）：kill 成功算 active，EPERM 算 unknown，退役要求 inactive（:566）；append candidate 用同一套逻辑（demand-file-event-store.ts:184-199）；维护 gate 残留 owner 为 unknown 时只报告、不可退役（core-layout-inspection.ts:402-409）
  - 建议：锁记录和 candidate、stage 名里加入 owner 进程启动时间（macOS 用 kern.proc sysctl，Linux 用 /proc/<pid>/stat）和 boot ID；pid 相同但启动时间不同就判为 inactive。遇到 EPERM 时比对记录的 uid 或启动时间，不直接返回 unknown。
  - 2026-10-02 实施（§13.146）：macOS/Linux 的出生事实可证明不同进程实例；缺失、EPERM、旧格式同 PID 和未知工作线程继续保护。真实子进程 SIGKILL 后的新许可回收通过，未声称所有平台及 candidate/stage owner 均已覆盖。
  - 2026-10-02 后续裁决（ADR-0018 / §13.147）：按 ADR-0018 移除锁 v1 解析；当前锁只使用含进程出生摘要和 registry 的 v2 形状，未知 owner 仍保护。
  - 2026-10-05 后续（§13.161）：owner 未知不再立即报 recovery-required——读写作用域与维护 gate 把未知 owner 当作活着等待，预算耗尽才请求恢复（gate 为可重试的 maintenance-owner-unknown）；进程出生证据读不到时不再缓存 null，kill(0) 成功后再确认一次 ESRCH；活写者在途的暂存不再被当作残留；共享模式积累到 64 个 reader 租约时顺手退役死 reader。PID 复用的 stage owner 判断仍只靠 kill(0)。
  - 2026-12-07（1.4.12 D0）：更正：上文说的锁属主、读者租约与锁上的 `kill(pid,0)` 已随 ADR-0033 删掉，锁换成了内核咨询锁。余下的是暂存：属主只记在名字里的 pid，由 `readDurableAtomicFileStageOwnerState`（`src/foundation/filesystem/durable-atomic-file-stage-address.ts`）判断，给了节点事实时用三项证据，否则是 `kill(pid, 0)`；同进程别的线程留下的仍判为说不清。只在崩溃时触发，等真实发生。去处由维护者 2026-12-07 定。
- **B8** [中 / 风险] 〔部分｜等真实发生｜层外〕 中断的维护事务在插件解析、矩阵或计划代码变更之后无法恢复（计划阶段 2；状态：开放）（**2026-11-09 收敛：1.3.0 批 5**——中断的维护事务在制品变更后的恢复：日志带制品身份，给出回滚或以新制品重放的出口）（**已做 1.3.0 批 5，§13.242**：恢复时意图读不进来、或读得进来却按它重算不出同一份计划，而它的写者戳不是本构建的，以 `recovery-required` / `maintenance-recovery-artifact-mismatch` 拒绝，`details.writerVersion` 说出写下它的那一版；Controller 参考写明由用户用那一版恢复一次、再更新，不删事务文件。写者戳相同或没有戳时仍是原来的失败。**余项**：只有识别与指引，没有"放弃这次事务"或"以新制品重放"的出口——放弃要退役一份本构建解析不了的意图，需要一条不经解析的退役路径和它的安全论证）
  - 说明：apply 被崩溃、断连或关窗口打断后，如果恢复前插件代码更新了，recover 会在解析或计划比对时失败。status 一直显示 recovery-required，skill 一直让 Controller 去 recover，唯一的出口是手工删事务文件，而这一点没有任何文字说明。这需要“中断”和“升级”两件事叠在一起，窗口较窄。
  - 证据：wakeflow-maintenance-execution-intent.ts:245-293：normalize() 用当前代码重跑 createWakeflowMaintenanceExecutionPlan，要求 planDigest 一致；0ef5defa 之后 parseSurfaces 调用 parseTmuxAsset(record.tmuxAsset)，遇到 undefined 失败，0ef5defa 之前写的 intent 已经无法解析；maintenance-execution-intent.schema.json 把 currentHostProfile 和 sharedPreview 只类型化为 object，schema:check 看不出漂移；SKILL.md:148-153 遇到 recovery-required 只让 Controller 去 recover；验证者更正：recovery 用的是 intent 内嵌的预览和 profile（recovery.ts:199-220），单纯的资产变更不会破坏恢复
  - 建议：让恢复不依赖当前代码：持久化已执行步骤和预期字节或摘要，前滚或回滚时不再重新推导；或者在 intent 里记录产物摘要，不一致时返回带引导放弃流程的类型化阻塞 `recovery-requires-original-artifact`。补一个用其他构建写的 intent 做恢复的回归测试。
  - 2026-10-02 实施（§13.146）：v1 desiredConfig 的 intent 和 v1 terminal journal 明确要求原构建；保留 v1 表示，禁止新构建继续旧业务效果。协议升级自身沿现有 intent/journal 恢复。跨任意旧构建的解析兼容和可获得的原制品仍未解决，不能将此项整体关闭。
  - 2026-10-02 后续裁决（ADR-0018 / §13.147）：既有开发构建的跨格式事务升级不纳入首基线支持范围；当前格式的 intent/journal 中断恢复保留。
  - 2026-12-07（1.4.12 D0）：去处：等真实发生，维护者 2026-12-07 定。

- **B9** [中 / 缺口] 〔部分｜搁置｜—〕 真实进程中断矩阵覆盖尚不完整（计划阶段 2；状态：部分，§13.141 已将两个真实 MCP SIGKILL、真实锁死亡、三类关闭信号及半写候选纳入持续测试；其余操作和位置未覆盖）（**2026-11-09 收敛：1.3.0 批 5**——真实进程中断矩阵补其余操作与位置）（**已做 1.3.0 批 5，§13.242**：维护 apply 的真实进程中断矩阵——真实 MCP 在维护门与事务目录的每一个落盘点被 SIGKILL（reconfigure 18 个点，其中 3 个再补"暂存已写好、尚未链接"的一半；首次初始化协议根未建好的 4 个点），之后只用公共工具收场并断言回到 idle、配置非旧即新、原请求可重做。矩阵第一次跑就找出三条没有公共出口的死路并已修：journal 的暂存挡住 intent 的恢复（一个操作的两个目标改为同一个闭合恢复集合）；门锁已拿、intent 未发布时没有 operation ID 可恢复（`reconcile` 新增第一份计划 `WakeflowMaintenanceGateResiduePlan`）；门锁自己的创建暂存还链接着时锁退役必然失败（foundation 的锁退役改为认得它，所有锁使用者受益）。**余项**：Demand 的创建、完成与归档，任务规划，证据登记，窗口绑定这些多步操作还没有同样的逐点矩阵（它们各有同进程注入的中断测试与 §13.141 的两个追加点）；屏障挂在父目录同步上，同一次同步之内的更细位置扫不到；掉电（页缓存丢失）不在范围内）
  - 说明：§13.140 已用实际生成的 Codex MCP stdio server 复现四个 append 中断及两类子进程锁残留，证实公开恢复不可达。binding、ledger 证据、维护、pod 等操作及其他写入位置仍未覆盖，也未做断电试验。§13.141 已把关键目标行为纳入 tests，原诊断脚本和输出仍保留；下列“没有杀进程”的检索是早期基线证据。
  - 证据：tests 里没有 SIGKILL、子进程 .kill() 或 Worker 构造；锁残留测试用同线程伪造（rooted-exclusive-file-lock.test.ts:239-292）；gate-log §13.131 L3861 明确推迟了故障注入 seam；§13.130 唯一的现场故障注入是伪造 intent 文件；上面三类没有公开恢复路径的残留，正是杀进程矩阵能发现的问题
  - 建议：建一个崩溃矩阵 harness：以子进程启动真实 MCP server，在注入点（环境变量控制的暂停标记，或轮询 stage/candidate 文件）SIGKILL，断言 status 能指出问题，并且一次有文档的公开调用就能恢复到 idle。覆盖 append、board claim、projection、binding、ledger 证据、demand 发布、维护 apply、pod 事务。
  - 2026-11-27（调研报告 `.build/research/reports/2026-11-27-layering/r5-journal-recovery.md`，不入库；按测试文件清点，没有运行）：四种带日志的多步操作里，有真实进程逐点强杀的只有维护（`maintenance-crash-recovery.load.test.ts`）与证据（`evidence-crash-recovery.load.test.ts`，§13.293），事件追加另有两个点；Demand 的创建与生命周期的三个工具（完成、取消、继续）没有——创建靠手搭的残留，生命周期靠 `lifecycle-order.fixture.ts` 在同一进程里逐点注入一次失败。1.4.1 的通用扫点在 1.4.2 删掉之后没有重建（D13 第一刀）。1.4.5 的计划不补：行为由现有的证据与维护扫点钉住，四套日志的编排与恢复不动（计划第 2、3 节）。
  - 2026-12-07（1.4.12 D0）：更正：逐点崩溃矩阵已覆盖完成、取消与继续（`tests/capabilities/demand/lifecycle-crash-recovery.load.test.ts`）以及证据的记录（§13.293）。还没有的是创建、规划、绑定与发布。去处由维护者 2026-12-07 定。
- **B10** [低 / 风险] 〔已关闭｜§13.167〕 锁释放失败时，已经成功提交的变更会被报成失败，锁也可能留在原地（计划阶段 2；状态：已修（§13.167 批次 2）：`withRootedExclusiveFileLock` 操作异常优先；操作成功后释放失败时，组合根登记了报告器就返回结果并写一条 `source: lock-release` 的事故记录（带锁路径，stderr 一行 `wakeflow: incident <id> (lock-release: <reason>)`），未登记时照旧抛出）
  - 说明：锁文件元数据漂移或瞬时 I/O 错误会让一次成功的 claim-state 写入以错误返回，Agent 重试时会碰到 CAS 失败或未释放的锁（board 锁本身又没有退役路径）。很少见，但违背了“要么有结果、要么什么都没发生”的约定。
  - 证据：withRootedExclusiveFileLock（:813-830）在 finally 里 release，没有 catch：release 抛错会丢掉成功结果，或者覆盖原本的操作错误；requirement-board.ts:132-137 把它映射成可重试的 concurrency-conflict
  - 建议：操作成功时照常返回结果，释放失败单独报告（警告加残留检查），或者至少标记为 committed-but-lock-residue，避免调用方盲目重试。
  - 2026-10-05 后续（§13.161）：pod 锁的失败映射改为只有 timeout / owner-active / residue-changed 可重试，不安全锁记录、父目录与根作用域问题和释放失败不再标成可重试；释放失败覆盖成功结果这一点本身仍开放。
  - 2026-12-07（1.4.12 D0）：更正：上文说的锁已随 ADR-0033 换成内核咨询锁，`lock-release` 在 `src` 与 `tests` 里都不再出现。本条的关闭不变。
- **B11** [低 / 待决] 〔部分｜搁置｜层外〕 平台范围（Windows、网络文件系统）没有对用户声明，锁机制依赖 POSIX 的 pid、link 和权限语义（计划阶段 2；状态：声明部分关闭 2026-10-18（ADR-0021：仅 macOS 本地文件系统，`package.json` 的 `os: ["darwin"]`、两份 README、仓库 README、插件描述与需求总览 §4 写明）；非本地文件系统的预检阻塞仍开放）（**2026-11-09 收敛：1.3.0 批 5**——非本地文件系统的预检阻塞（平台声明已在 ADR-0021））（**已做 1.3.0 批 5，§13.242**：维护预览对工作区根与账本根各读一次所在卷的类型（`df -P` 找挂载点、`mount` 读类型，路径还不存在时看最近的已存在祖先），不是 `apfs` / `hfs` 就以 `filesystem-unsupported:<类型>` / `ledger-filesystem-unsupported:<类型>` 阻塞，零写；Controller 参考写明让用户换本地路径。读不出类型不阻塞。**余项**：verify 自己不探测文件系统；只在维护预览时拦，已经在网络卷上运行的旧工作区要到下一次维护才被告知）
  - 说明：在 NFS/SMB 上，或者工作区跨机器、跨容器共享时，kill(pid,0) 查的是错误的 PID 命名空间，远端还活着的持锁者会被当作 inactive 退役，或者反过来。Windows 会被早早拒绝，但用户文档没有写。需求文档还声称已经声明过。
  - 证据：plugins/*/package.json 没有 "os" 字段；README 里没有平台说明；docs/requirements/README.md:37 声称“制品与 README 明确声明不支持 Windows”，但实际没有；验证者更正：至少十个 geteuid helper 在 win32 下以 unsupported-platform 失败，fresh-initialize 第一次写配置时就能早早拒绝 Windows；网络文件系统只在源码注释里排除（rooted-exclusive-file-lock.ts:79），没有 statfs 检查
  - 建议：确定并写明支持的平台（macOS/Linux、本地文件系统），在两份 README 和 package.json 的 os 字段里声明，并修正 requirements/README.md:37。fresh-initialize 预览在非本地文件系统上以明确的码阻塞。
  - 2026-12-07（1.4.12 D0）：去处：搁置，维护者 2026-12-07 定。
- **B12** [高 / 缺陷] 〔已关闭｜§13.134〕 关窗时 session-end hook 被杀在原子写中途，留下的 `.wakeflow-atomic-…tmp` 让 hook 通道门永久失败（计划阶段 2；状态：已修（§13.134）：读取方不再把写入器自己的暂存文件（create、0600、链接数 1–2 的普通文件）计入 skipped；写入新记录后，比新记录早 10 分钟以上且属主进程已退出的暂存由同一条修剪路径退役；verify 级回归已加；形状不对的暂存另登记 B13）
  - 说明：助手 `close`（tmux kill-window）结束会话时，Claude Code 的 session-end hook 进程在原子创建的中途被杀，`observations/hooks/` 里留下一个暂存文件（内容是一条完整的 session-end 记录）。读取方把它算作无法识别的条目，`hooks.skipped=1`，verify 的 `host-hook-channel` 以 `claude-code:skipped-1` 失败，整体变 `degraded`；对账与观察者都不清理它，Controller 也无从知道原因。
  - 证据：§13.133 现场（刷新窗口时关掉的 AlembicCore）；`src/kernel/hook-observations.ts` 的 `listed.unrecognized` 计入 `skipped`。
  - 建议：把 `.wakeflow-atomic-*` 暂存文件从"无法识别"里分出来：超过一段时间的暂存残留由观察者或对账退役（它是 Wakeflow 自有私有目录里的中间文件），读取方不计入 skipped；另测一次"关窗时 hook 被杀"的回归。
- **B13** [中 / 缺陷] 〔部分｜等真实发生｜层外〕 hook 目录里任一形状不对的 `.wakeflow-atomic-*` 条目会让之后所有 hook 写入失败（计划阶段 2；状态：部分修复，§13.142 分片隔离及核心/Claude 助手的新旧布局读取已验证；§13.167 批次 2：写前恢复对目标摘要集合之外的保留前缀条目只计数（回执 `unrecognizedEntryCount`）不失败，一个畸形条目不再让该宿主所有 hook 写入失败；reconcile 把它列为可退役项与 verify 点名仍开放）（**2026-11-09 收敛：1.3.0 批 5**——畸形原子暂存条目：reconcile 列为可退役项、verify 点名）（**已做 1.3.0 批 5，§13.242**：hook 目录扫描把暂存前缀的条目单独计数（`stageResidue`），verify 的 hook 证据门以 `<宿主>:stage-residue-<n>` 点名；`reconcile` 在布局维护之前返回 `WakeflowHookStageResiduePlan`，按宿主列出可退役与保留的条数，apply 按列出时的节点精确删除名字畸形的、或形状不对且属主确实不在的普通文件。**余项**：暂存命名的目录与链接只计数不删，留给用户；属主说不清的暂存不动）
  - 说明：写入器每次写前由基础层检查目标目录里全部暂存前缀条目；只要有一个是目录、符号链接、格式不对、权限位不对或属于别的用户，就以 `stage-recovery-required` 拒绝，hook 写入以 `io-failure/observation-write-stage-recovery-required` 失败，这个宿主的 hook 通道从此断掉，直到有人删掉那个条目。读取方会把它计入 skipped，verify 看得见，但没有恢复出口。
  - 证据：`src/foundation/filesystem/durable-atomic-file-stage-recovery.ts` 的 `collectStages` / `assertStageNode`；§13.134 B12 修复只豁免并退役写入器自己能留下的 create / 0600 暂存。
  - 建议：由基础层决定：hook 目录的写前恢复只看同一目标的暂存（记录名唯一），或由对账把形状不对的暂存列为可退役项并在 verify 里点名。
  - 2026-10-02 复验（§13.140）：普通的 .wakeflow-atomic-invalid 文件使下一次 hook 写入报 observation-write-stage-recovery-required；原文件保留。修复应限定影响范围并提供诊断，不能以任意删除未知暂存文件作为通过条件。
  - 2026-10-05 后续（§13.161）：Demand 发布意图与生命周期日志目录里 foundation 自己的暂存文件不再作为残留阻断全部 pod——活写者按可重试的 pod-publication-in-flight / pod-lifecycle-in-flight 拒绝，死写者的暂存跳过且不删除，所有者未知仍按残留保守拒绝。hook 目录的形状不对的暂存仍计 skipped、仍无公共恢复出口。
  - 2026-12-07（1.4.12 D0）：去处：等真实发生，维护者 2026-12-07 定。
- **B14** [高 / 缺陷及验证缺口] 〔部分｜搁置｜层外〕 会话 hook 与运行身份混用：缺失启动证据的原因不明，新的启动记录也可能误报运行就绪（状态：部分修复，§13.146 去除 hook 对 MCP 就绪的错误推断；原生事件缺失与可信实例关联仍未解决）。（**2026-11-09 收敛：1.3.0 批 5**——先复核剩余反例是否仍成立，再定修法）（**已做 1.3.0 批 5，§13.242**：复核后仍成立的反例是会话内的启动事件——`/clear` 与压缩都会触发 SessionStart，却发生在同一个进程里，不代表 MCP 与技能重新加载，此前会把一个陈旧窗口刷成"启动记录是新的"。hook 记录多一个可选的 `startSource`（宿主负载里的 `source`），判断窗口是否陈旧时跳过 `clear` 与 `compact` 的记录；没有来源的旧记录按原规则。**余项**：原生事件缺失（宿主根本没有触发 hook）的原因仍只能报 unverified；"启动记录新不等于已重载"不变，`current` 仍不被断言）
  - 实测：8 个既有测试聊天全部通过原生 status 确认新构建，均有真实 Stop；仅 6 个出现新 SessionStart。其余两个仍被 runtime-artifact 门判为 windows-stale，严格 verify 为 14/15。不能用新 Stop 的摘要冒充会话启动证据，也不能据工具调用成功将全工作区计作通过。
  - 同一安装制品的 8 个观察器子进程在独立工作区并发执行，合成 SessionStart 全部落盘，耗时 817–897ms，无超时或 stderr；该对照不能代替真实宿主触发，也未复现现场缺失。
  - 已检查当前日志与记录，尚不能区分宿主未触发、hook 超时或观察器写入失败；不将缺失原因归咎于未经复现的产品缺陷。保持原记录，后续需要带宿主 hook 结果的受控会话重载证据。
  - 2026-10-02 新反例（§13.145）：旧目标 MCP 保持运行，切换其目录到完整新制品并输入合成的 compact SessionStart 后，新 Controller 将其判为 current；目标自己仍报旧构建/磁盘 changed。两个真实生成 MCP 和观察器进程证明了证据主体错配，未声称已复现真实桌面 compact，也未定位上轮两个事件的遗漏原因。
  - 根因及建议见 ADR-0017：分别观察服务实例、安装目标、hook 生产者、会话活动及所需协议；无法关联目标实例时报告 unavailable，不将新 hook 当成 MCP 或技能已重载的证明。
  - 2026-12-07（1.4.12 D0）：去处：搁置，维护者 2026-12-07 定。

- **B15** [中 / 债务] 〔部分｜1.4.14｜层外〕 status 与 verify 每次把保留期内的 hook 观察记录全读一遍，成本随使用时间增长（2026-11-23，§13.281 的现场测量）
  - 事实：一个用了一个月的 tmux 测试工作区留着 618 条记录、501 个目录（保留期 30 天；按天、再按记录标识的两位前缀分片，平均每个分片目录 1.2 个文件）。1.4.2 上一次 status 是 19,164 次文件系统调用、773 毫秒，verify 是 30,874 次、1,115 毫秒；status 的 7,757 次路径核对里 85% 花在这次扫描上。空闲的实验室工作区同一个调用是 1,434 次，所以实验室的数字不代表用久了的工作区
  - 为什么全读：status 要每个绑定会话最近的一条记录、进程启动的那条 session-start、有没有对话过、最近的模型与权限模式；文件名里只有时刻、事件与记录标识，没有会话标识，按名字筛不出某个会话的记录
  - 状态：1.4.2 不改（用户定的原则是只删不加）。可走的方向：缩短保留期（一个常量，但长寿窗口的启动记录会被修剪掉）；每个会话留一份摘要（新的派生物）；分片目录太稀。正式工作区 2026-11-23 是 112 条记录，还没有到这个量级
  - **已裁决（用户 2026-11-25："两项裁决都按你的建议来"）**：排进下一版，只做两处减法。① 新记录不再写两位前缀那一层分片，直接写在日目录下；现存记录照旧读，30 天后自然没有，不迁移。② 扫描时在已经核对过的目录里按句柄读记录，不再逐条核对路径。保留期 30 天不动，不加每会话摘要。预计省一半左右，成本仍然随记录数增长；要变成常数得加摘要，那是新机制，这一次不做。动手之前照例先出短清单（不再保证什么）与测试工作区上的数字；没有分片之后按记录标识查单条要多列目录项，一并量
  - **已做（1.4.3，§13.284）**：两处减法按清单做完。测试工作区的克隆上（540 条记录），记录全部换到新布局之后 status 18,360 → 8,278 次文件系统调用、525 → 259 毫秒，verify 32,082 → 13,702 次；刚升级时没有变化，要等旧记录过期。**没有预见到的代价**：写入器每次要把当天的目录列一遍，hook 写入随当天记录数变贵（当天 150 条时 94 → 110 毫秒，1,000 条时 104 → 265 毫秒）；现在的真实用量是每天几十到一百多条。量再大时的改法是写入器只列名字。**余项**：成本仍随记录数增长（斜率减半）；列目录时每一项各取一次规范路径还可以减
  - **部署之后看到的又一个副作用（1.4.3 的桌面一轮，§13.288）**：hook 观察器每次事件都跑磁盘上的新制品，更新一落地就按新位置写；更新时进程还活着的老会话（MCP 服务仍是旧版）不认新位置，把这些记录算成"跳过"，重启之前看不到它们。现场被 `runtime-artifact-outdated` 先拦住，没有造成问题。以后再改记录的位置或形状，要么让旧读取方读得到新写的，要么分两版走（先读后写）。状态：开放，没有改代码
  - 2026-12-07（1.4.12 D0）：去处：1.4.14，维护者 2026-12-07 定。

- **B16** [低 / 待核实] 〔开放｜搁置｜层外〕 原子写在提交之后的两种失败按原因分不出"已落盘"（2026-11-26，1.4.5 批 5 读代码时看到，没有复现）
  - 事实：`DurableAtomicFileWriteError` 在链接或改名之后的复查里也会抛 `parent-changed` 与 `target-inspection-failure`，而这两个原因在提交之前同样会抛；基础层之上没有一处把它们算作"结果不确定"，所以提交之后的这两种失败会被报成一次确定的失败，尽管字节可能已经落盘。删除与改名这两个原语在同样的位置报的是 `commit-uncertain`。
  - 另一处不一致：`durable-directory-tree-publication.ts` 把改名错误的 `rename-failure` 读成"结果不确定"，治理层的改名调用点把它当成提交之前的失败。
  - 状态：只是按代码读出来的，没有测试能走到；1.4.5 新加的 `commitUncertain` 标志照今天各调用点的口径定，没有把这两个原因算进去。要动的话先写出能走到的用例。
  - 2026-12-07（1.4.12 D0）：去处：搁置，维护者 2026-12-07 定。

- **B17** [低 / 缺陷] 〔已关闭｜§13.312〕 看板索引的"安静刷新"有三份，吞掉的错误不一样（2026-11-27，调研报告 `.build/research/reports/2026-11-27-layering/r4-command-pattern.md`；三处代码在 `973ea6b6` 上核对过，没有运行）
  - 事实：需求与创建 Demand 两处只吞 `board-index-contended`（`capabilities/requirement/service.ts:829-840`、`capabilities/demand/service.ts:473-487`），别的 `WakeflowError` 照样抛出；两处的注释都说刷新时权威已经提交，所以这时报出的失败对应一次已经写下的变更。维护那一处吞掉任何 `WakeflowError` 与中止（`capabilities/workspace/maintain-workspace.ts:1652-1659`），写不动的索引留给 verify 报 `index-stale`。代码里没有说明两种口径为什么不同。
  - 状态：计划主题 C"其余四条小的"里收成一个函数（r4 第 10 条）；统一成哪个集合等用户（计划第 5 节第 3 项，建议较窄的那个）。
  - 2026-12-07（1.4.12 D0）：已关闭（§13.312）。三份安静刷新收成一个函数 `refreshRequirementBoardIndexQuietly`（`src/governance/ledger/requirement-board.ts`），只吞索引争用 `board-index-contended`，别的失败照常上抛。

- **B18** [低 / 缺口] 〔已关闭｜§13.312〕 维护只在物化计划之后刷新活动投影（2026-11-27，`.build/research/reports/2026-11-27-layering/r4-command-pattern.md`；物化那一支在 `973ea6b6` 上读过，没有运行）
  - 事实：`capabilities/workspace/maintain-workspace.ts` 的 apply 按计划种类分支，只有物化计划经 `afterMutationRefresh` 刷新活动投影（`:1730-1743`）；权限位收敛、门残留、hook 暂存残留与运行时恢复四种计划应用之后不刷新。它调用效果外壳时也不传执行选项（`:1764`）。
  - 没有核实：这四种计划里哪些会改动投影所依据的事实、投影因此会旧多久。
  - 状态：计划主题 C"其余四条小的"（刷新由外壳在命令之后做一次，r4 第 10 条）；"都刷新"是计划第 5 节第 3 项的建议，等用户。
  - 2026-12-07（1.4.12 D0）：已关闭（§13.312）。活动投影的刷新由命令外壳在每次应用与恢复之后做一次（`src/application/command/publication-tool.ts` 的 `afterMutationRefresh`），不再只跟着物化计划。

- **B19** [低 / 风险] 〔已关闭｜§13.311〕 Demand 生命周期日志读回时没有 JSON Schema，只查 `kind` 就强转（2026-11-27，`.build/research/reports/2026-11-27-layering/r5-journal-recovery.md`；代码在 `973ea6b6` 上核对过）
  - 事实：完成、取消、继续写的步骤日志 `.wakeflow-active/current/lifecycle/<demandId>.json` 由 `capabilities/demand/lifecycle.ts:308-326` 读回：顶层是对象且 `kind` 等于 `WakeflowDemandLifecycleJournal` 就 `value as unknown as Journal`（`:325`），否则 `recovery-required/journal-invalid`；`plan`、`planDigest`、`verify` 不校验。另外三种日志（证据、Demand 创建、维护）都有 JSON Schema。这份日志在三个工具的 recover 里被重放。
  - 没有核实：`kind` 对而内容残缺、或由别的构建写下的日志，recover 会走到哪里、报什么；没有测试走到。
  - 状态：不在 1.4.5 计划里（计划第 2 节：四套日志及其磁盘格式不动）。r5 的意见是只登记：补一份 Schema 是新行为，不顺手塞进别的批次。
  - 2026-11-28：改为在 1.4.5 里做，紧接着带品牌的请求类型（计划第 12 节第 6 条）：那一批之后它是唯一剩下的无校验读盘。条件是新的 Schema 接受 1.4.4 写下的日志。
  - 2026-11-28（§13.310）：代码位置现在是 `capabilities/demand/lifecycle.ts` 的 `readJournal`。它拦着的检查共七处调用：`context.ts` 的 `parseDemandId` 在日志重放路径上的三处，与 `commitIdOf` 的四处；补上 Schema 之后这七处与那一处强转一起去掉。日志里的 `demandId` 坏了时今天报的是 `invalid-request/demand-id`、路径指向请求，而那个值是从磁盘读的，一并改对。
  - 状态：已关闭（2026-11-28，§13.311，`66d82a23`）。日志有了 Schema 与三条关系检查，为它保留的七处检查删除；1.4.4 写下的日志原样读回。日志损坏时统一报 `recovery-required/journal-invalid`、路径指到日志里。留下的问题另见 B21。
- **B20** [中 / 已关闭] 〔已关闭｜e869785d〕 同一份需求包的两次应用同时到达时，一方读认领状态可能得到 `io-failure` 而不是可重试的冲突（2026-11-28，§13.309 执行中看到一次）
  - 事实：读认领状态不加锁是设计（ADR-0011 的乐观比较并交换，ADR-0033 的锁只围着写者）。读与另一方的原子创建重叠的那一小段里，稳定读取看到节点变了就报“读的过程中文件被换了”，上层把它报成 `io-failure/claim-state-read`。1.3.0 起就有；13 处读单个认领状态的地方与列看板目录的地方都有同样的窗口，后者的失败还被吞掉（状态降级、校验跳过、活动 Demand 的守卫在预览里可能漏掉 pod 正忙）。
  - 状态：已关闭（2026-11-29，`e869785d`，[计划](../reviews/2026-11-27-1.4.5-layering-plan.md)第 16 节）。没有钉住节点的稳定文件读取输掉竞争时从头重读、至多三次；稳定目录读取同一条规则，两次重读之前各等 10 与 40 毫秒（在有 40 与 200 个认领状态的看板上量过一次写的时序）；钉住节点的读不变。三次之后仍在变是可重试的 `concurrency-conflict/claim-state-changed`（`$claimState` 或 `$board`），守卫这时拒绝而不是放行。新加的确定性用例在未修的树上 4/4 失败（`io-failure/claim-state-read-source-changed`）、修后通过；原先那条并发用例在加压下 30/30。拒绝参考没有变（185 个原因）。
  - 余项：① 创建 Demand 的出口把看板的真实 I/O 失败也并进 `precondition-failed/publication`——随 L24 改为 `io-failure/publication`（`a252dc03`）；② 见 B24；③ 见 B25。看板列举里读单个条目时把中止也当作跳过，早于这次修改，没有动。
- **B21** [中 / 已关闭] 〔已关闭｜§13.314〕 生命周期日志不能用时没有工具出口，`wakeflow_status` 多数情形下不显示它（2026-11-28，§13.311）
  - 事实：完成、取消、继续的步骤日志损坏、属于别的 Demand 或别的计划时，读取与写入一律拒绝为 `recovery-required/journal-invalid`，绝不覆盖；参考里的注记是“停下来告诉用户，不要自己改或删”。日志记录的是做到一半的操作，自动丢弃可能留下不一致的状态，所以这是有意的保守。但没有任何工具能在核对之后清掉它，这个 Demand 从此不能完成、取消或继续。`wakeflow_status` 只在日志的 `kind`、Demand 标识与动作都还对的时候指向恢复调用（恢复随即回答 `journal-invalid`）；否则什么都不显示，`wakeflow_verify` 只对已经不活动的 Demand 列出 `journal:<demandId>`。
  - 状态：已关闭（2026-11-29，§13.314、§13.315；[ADR-0014](../decisions/0014-runtime-recovery-and-completion-coverage.md) 同日的补记）。主体 `70f5b454`：恢复在日志不能用或不在时按工作区把操作做完，status 与 verify 点名接手的调用。孤儿日志的对账计划 `9250d26b`。真实进程的强杀扫测 `2c3367b7`，`v1.4.4` 的真实制品上日志保留与日志删掉两条路的最终状态相同。扫测查出的更早的缺口（收尾阶段被杀之后页面停在旧内容）`3cbf5d63`：页面刷新挪到删日志之前，status 在页面陈旧时点名维护。
  - 余项：SIGKILL 不丢页缓存，扫测证明的是次序，不是掉电；1.4.4 的对照里工作区是当前构建的夹具搭的。同一类死路在证据与创建 Demand 上见 B22。
  - 2026-12-07（1.4.12 D0）：余项是说明（SIGKILL 不丢页缓存、夹具由当前构建搭），不是要修的缺陷；同类死路在 B22（1.4.14）。
- **B22** [中 / 缺口] 〔开放｜1.4.14｜核心〕 证据与创建 Demand 有同一类死路：状态指向一个会拒绝的恢复（2026-11-29，B21 的设计研究，读代码得出、没有运行）
  - 事实：证据发布的事务记录或创建 Demand 的标记损坏时，`wakeflow_status` 指向的恢复调用以前置条件不满足拒绝，没有别的出口；pod 守卫严格读取创建标记，一份损坏的标记可能让每个 pod 上的每次创建都失败。1.4.4 就是这样。
  - 状态：未开始；排在 1.4.11（使用者 2026-12-01）。原则与 B21 相同（恢复按工作区做完或撤销，记录只供参考）；先在一次性工作区里复现再设计。维护意图损坏仍是有意的拒绝：宿主效果无法从工作区重新推出。
  - 2026-12-05（1.4.11，只复现、不修；一次性的 lab 工作区的副本上，已提交的 Claude Code 制品，崩溃状态由在进程内中止真实工具得到，没有真的杀进程）：两条说法都成立，第二条比登记的宽。笔记在[工作笔记](../reviews/2026-12-02-1.4.11-working-notes/b22-reproduction.md)。
    - "状态指向一个会拒绝的恢复"：证据发布的事务记录在四种损坏（空文件、少一个必需成员、不是 JSON、属于别的 Demand 或别的证据）下都如此，创建标记在进了 Demand 根之后也如此——恢复每次以不可重试的前置条件拒绝，完成与取消又指回它。标记还在暂存根里时更糟：status 与 verify 什么都不说，status 还给出认领，而认领会被拒。
    - "一份损坏的标记让每个 pod 上的每次创建都失败"：成立，并且不止创建——任何 pod 上创建的预览与应用、快速 Demand 的预览、关闭非主 pod 都被拒；四种损坏里三种答的是没有翻译过的模块错误（`precondition-failed/conflict`）。建 pod、发布需求包、status 与 verify 不受影响。
    - 另外看到：完好的证据事务记录也让 Demand 根读不出，别的证据因此被拒，指路的那一条到不了；改名之后只手工删掉标记，会留下 verify 通过、而同一个 pod 上还能再建一个活动 Demand 的状态。
    - 修法要定的六个问题在笔记第 4 节；修法按已裁决的路线排在 1.4.14（恢复记录的读法，与归档读法同处）。
  - 2026-12-07（1.4.12 D0）：去处：1.4.14（路线图第 4 节）。上面“排在 1.4.11”是当时的话。
- **B23** [低 / 残留] 〔开放｜等真实发生｜核心〕 封存归档时崩溃留下的候选目录没有人清理（2026-11-29，B21 的设计研究）
  - 事实：归档的第二步中途崩溃会在账本的 `archives/<demandId>/` 下留下 `.candidate-<修订>-<uuid>/`；进程内的清理是尽力而为，之后没有任何路径删除它。账本是被跟踪的目录，候选目录可能被用户提交进去。它不挡任何操作。
  - 状态：未开始。
  - 2026-12-07（1.4.12 D0）：去处：等真实发生，维护者 2026-12-07 定。
- **B24** [低 / 缺口] 〔开放｜等真实发生｜核心〕 一次调用自己的写已经提交之后，再读认领状态时遇到持续的并发改写，整次调用以冲突结束（2026-11-29，B20 的修复里看到）
  - 事实：发布需求包、应用与生命周期的收尾在自己的写提交之后还要读一次认领状态或刷新待办。单次输掉的读现在由稳定读取重读（B20）；持续的改写仍让一次已经提交的调用以可重试的 `concurrency-conflict/claim-state-changed` 结束。重试是安全的（重放得到 `current`），但调用方看到的是失败。
  - 状态：未开始。要定的是提交之后的读失败该不该降成结果里的一条提示。
  - 2026-12-07（1.4.12 D0）：去处：等真实发生，维护者 2026-12-07 定。
- **B25** [低 / 缺口] 〔部分｜等真实发生｜执行组〕 窗口定位记录与窗口运行投影文档的读者遇到持续的并发改写，报的是 I/O 失败或 `unsafe`（2026-11-29，B20 的修复里看到）
  - 事实：单次输掉的读已由稳定读取重读（定位记录补了用例）。持续改写时，定位记录的读报 `io-failure`，投影文档的检查返回 `unsafe`、发布报 `io-failure`；把它们报成可重试的冲突需要新的原因或改已有原因族的码。
  - 同一类还有 13 处没有登记过的出口（2026-11-29，L26 的设计研究清点；经 `failIo` 把稳定读取的 `source-changed` / `expectation-changed` 报成 I/O 失败）：需求包应用、投递许可的 prompt 文件、归档定位（3 处）、认领状态的另一处读、账本阅读页、pod 的 worktree 回执（2 处）、hook 观察（2 处）、活动投影。做法是读取的错误类在构造时算一次 `sourceChanged`，公开边界读它。
  - 状态：大部分随 L24 关闭（2026-11-29，`a252dc03`）：经 `failIo` 的出口在读取持续变化时回答可重试的 `concurrency-conflict/read-changed`，定位记录与上面列的 13 处都在内。余下一处：窗口运行投影文档的检查仍把竞争报成 `unsafe`。
  - 2026-12-07（1.4.12 D0）：去处：等真实发生，维护者 2026-12-07 定。
- **B26** [低 / 已关闭] 〔已关闭｜§13.315〕 带冒号的原因在构造时就被内核拒绝，调用方看到的是 `unexpected/unhandled`（2026-11-29，B21 执行中查出）
  - 事实：内核的错误只接受 kebab-case 的原因。生命周期收尾里认领状态不对时写的是 `package-claim:<状态>`，带冒号，构造时抛出类型错误，公开边界把它兜成 `unexpected/unhandled`。1.4.4 里同样的还有 `archive-outcome:<结局>` 与 `journal-action:<动作>`，那两处随 B21 消失（前者改为 `archive-outcome` 加 `details.outcome`）。拒绝参考的生成器把这种模板当成合法的原因列了出来，所以 `refusals:check` 一直是绿的。
  - 状态：已关闭（2026-11-29，§13.315）。原因改为固定的 `package-claim`、状态在 `details`（`3cbf5d63`）；参考的生成器对不合内核文法的原因报错，在修复之前的代码上正好报出那一行（`bedf94b0`）。
- **B27** [低 / 缺陷] 〔开放｜1.4.14｜核心〕 取消 Demand 时原因不是规范文本，回答的是前置条件不满足而不是请求不合法（2026-11-29，L27 执行中查出）
  - 事实：`wakeflow_cancel_demand` 的原因通过了请求 Schema（长度、首尾无空白），却不是规范文本（非 NFC，或带控制字符）时，要到命令处理器才被拒绝：`precondition-failed/command`，位置是 `$demandRoot`，`causeReason` 是 `input`。Agent 照这个码会去查状态，而该做的是改请求。1.4.4 就是这样；L27 保持了这个回答并补了一条钉住它的用例。
  - 状态：未开始。改法是在请求进来的地方按规范文本检查原因，回答 `invalid-request` 并指向请求里的字段；这是公开回答的变化。
  - 2026-12-07（1.4.12 D0）：去处：1.4.14，维护者 2026-12-07 定。
- **B28** [中 / 死路，逐行复核 L01 F3，只登记] 〔开放｜等真实发生｜层外〕 首次初始化在意图写下之后中断，下一次找不到它的操作标识（2026-12-07，1.4.12 D0 登记）
  - 事实（读代码，没有运行）：首次初始化先写维护意图，最后一步才发布配置（执行意图在 `src/workspace/maintenance/wakeflow-maintenance-execution-transaction.ts` 里先发布）。设置会话的服务在这两步之间死掉，下一次没有配置：status 与 verify 拒绝为 `precondition-failed/config-authority`，读不到 `maintenance.residues`；首次初始化的预览被 `fresh-local-not-bootstrap-prefix` 等拦住，对账的预览被 `current-config-unavailable` 与 `maintenance-protocol-recovery-required` 拦住。没有一个公开结果带出操作标识，而 `recover` 要它；技能让 agent 去看 status。
  - 覆盖：崩溃矩阵只在意图之前的两个持久点上测首次初始化（`tests/capabilities/workspace/maintenance-crash-recovery.load.test.ts`）。与 B9 余下的情形同类。
  - 方向：任何维护预览把可恢复的残留列成拦截（`maintenance-recovery:<operationId>`），或者配置缺失而 `.wakeflow-local` 里有意图时，status 只答维护那一面；矩阵延伸到意图之后。
  - 排期：只在崩溃时触发，修法不止十行，按路线图第 3 节的规则只登记。
- **B29** [低 / 死路，竞态，1.4.12 T0c 的独立评审读代码得出，没有复现] 〔开放｜等真实发生｜混合〕 准备投递与退役或换绑窗口交错时，留下一个任何投递工具都拒绝的认领（2026-12-07）
  - 事实（读代码）：退役与换绑在绑定库的锁下检查认领（`src/capabilities/endpoint/decide.ts`、`src/capabilities/endpoint/service.ts`）；准备投递写认领、再读绑定，都在那把锁之外（`src/capabilities/delivery/service.ts`），`settleClaim` 放掉延后的孤儿认领之后、在追加之后才取新认领，不再读一次绑定。两次写之间来一次退役或换绑，它看不到认领。
  - 后果：退役留下一个没有登记的窗口握着已准备投递的认领；换绑留下一个登记着的窗口，认领却写着旧绑定。之后不会有落地（观察器只为绑定的会话写提示记录），记结局（`binding-missing` 或 `binding-changed`）、准备（`target-phase:delivery-prepared`）与重新武装（`binding-changed`）都被拒，没有一串步骤走得通。
  - 触发：要同一个工作区里两个调用者同时动同一个窗口；一个 Controller 按次序调用时不会发生。
  - 状态：只登记，等真实发生。改法是准备在绑定库的锁下取认领，或取了认领之后再核一次绑定。
- **B30** [低 / 缺口，逐行复核 L01 F8 的另一半] 〔开放｜1.4.14｜混合〕 换传输的维护中断之后，recover 的结果不带启动意图（2026-12-07，1.4.12 第 E2b 批）
  - 事实：E2b 让首次初始化中断后的 recover 返回启动意图、预览的 `launchSetDigest` 与指向开窗口的 `next`。换传输的那一次维护中断后，recover 的结果里没有这一份。今天的出路在：status 逐个窗口点名去登记（`pod-window-registration`），查看给出 `launch-and-bind` 与开窗口、登记、宿主工具的步骤，使用者被一个窗口一个窗口地带到（评审的探针 D）。
  - 方向：宿主给出标记换传输的操作种类（Claude Code 是 `window-transport-retirement`，Codex 是空表；与 `maintenance.privateAssetOperationKinds` 同一种做法），recover 读这张表，从恢复出的请求的目标配置编出启动意图。不需要新的意图成员，也不需要持久化事实——第一轮交回说“存下的意图分不出换传输”，评审核实不属实。
  - 排期：1.4.14（维护者 2026-12-07）；两种传输一起做。
- **B31** [低 / 缺口，1.4.12 第 E2b 批的复看读代码得出，没有运行] 〔开放｜等真实发生｜核心〕 发布中断之后的 recover 按当前看板做，不核对使用者确认过的处置（2026-12-07）
  - 事实：带 `supersedes` 的发布计划记下对被取代的包的处置，应用时处置变了就是 `plan-drift`。recover 不建计划（`recoverPublish`，`src/capabilities/requirement/service.ts`），照记录与当前看板做：只撤回 pending 或 parked 的目标。应用在记录写下之后中断、被取代的包在这当口被认领、然后 recover（操作标识就是需求标识）——那个包保持已认领，而使用者确认的是“撤回它”；recover 的结果里 `superseded.status` 是 `claimed`，看得见。Design 的文字指的那条路（同一个 `planDigest` 重放）得到 `plan-drift`，是对的。
  - 状态：只登记，等真实发生。让 recover 带上处置要把它写进记录，动持久的字节，这一版的硬限制不许。

## C. 持久格式演进、版本与发布：1.0.0 还没发布，但不兼容已经在累积

高。1.0.0 从未打 tag，GitHub main 却已经是安装渠道。“1.0.0”这个版本号底下已经有多份字节不同、格式互不兼容的构建。持久数据没有 1.0 之后的兼容策略，事件的状态摘要把全部历史绑死在当前 reducer 上，也没有 golden 回放语料。托管文本和配置一有改动，已有工作区就会被阻塞而无路可走。升级检测只在同路径覆盖时有效，也没有 CI 把关。

2026-10-09 核实：C4、C8、C10、C16 已关闭（§13.132–§13.136）；C6 的 stale 信号已恢复（§13.161），兄弟版本识别仍开放；C1、C2、C7 按 rc.5 与 ADR-0018 改写；C12 大部分已修；C13 部分、C14 已修（§13.165）；C3、C5、C9、C11、C15、C17、C18 开放。
  - 2026-10-02 实施（§13.146）：status/verify v2 将 observer 摘要与窗口 runtime 分开；后者缺少可信宿主关联时为 unverified，完整门报 unavailable，skills 不再据此循环重启或重建。生成 MCP 新旧并存复测单独记录，不冒充真实桌面事件证据。

- **C1** [高 / 缺陷] 〔已关闭｜§13.192〕 1.0.0 从未打 tag，却已作为 main 安装渠道持续变更；同一版本号对应多份不同字节，安装缓存按版本号键控（计划阶段 3；状态：已关闭 2026-10-20（§13.192：`v1.1.0` 打在 f4ac5576，`release:check` 首次真跑通过）；此前 2026-10-09 改写：版本输入已是 1.1.0-rc.5 且五个版本源一致，本地 `install:check` 拒绝同版本不同字节覆盖（§13.146）；仍没有 v1.x tag，`release:check` 的 Git 门从未通过，main 上同一 rc.5 对应多套制品字节，没有“字节变了版本必须变”的门；归 Q2 与技术债务批次 4）
  - 2026-10-18（ADR-0021）：停用 rc.N，版本输入改为 `1.1.0`；`wf handoff` 新增 `version-bytes`：当前版本的 tag 存在时制品字节必须与 tag 一致，否则先 bump。本项在 `v1.1.0` 打上之后关闭。
  - 2026-10-20：`v1.1.0` 已打（§13.192），本项关闭；此后 `plugins/` 的字节变化先 bump 到 `1.1.1`，`wf handoff` 的 `version-bytes` 开始真实比较。
  - 说明：每次 push 到 main 实际上都是一次发布，但版本号一直不动。Claude Code 按 <marketplace>/<plugin>/<version> 缓存插件，09-20 之后从 GitHub 安装的用户很可能停在他们最初拿到的那份 1.0.0 上，包括没有 387 项评审修复的构建，而且收不到任何信号（按版本号键控时的更新行为属于推断）。README 描述的发布流程在 TS 系列里从未真正执行过。
  - 证据：assets/release/version.json 为 1.0.0，最后一次修改在 629e79c5（2026-09-20）；此后 plugins/ 有 29 次提交；git tag 最新为 v0.9.4；check-release-consistency.ts:296-302 要求 v<version> 指向 HEAD，所以 release:check 现在无法通过；README.md:95-96 让用户从 GxFn/Wakeflow 安装；HEAD == origin/main == 0ef5defa；installed_plugins.json 中 wakeflow@gxfn 为 1.0.0，缓存在 cache/gxfn/wakeflow/1.0.0，manifest 166f580c，仓库是 2075d916，两者都叫 1.0.0；gate-log §13.113 在无 upcaster 的情况下删除了配置字段；§13.131 原地放宽 v1 事件数据；runtime-artifact gate（observation/decide.ts:622-631）只比较 manifest 摘要；没有“字节变了版本就必须变”的检查
  - 建议：先选定渠道模型：要么每次改动 plugins/ 的 push 都 bump 补丁版本并打 tag，要么在开发分支开发、main 只通过发布流程前进；tag 之前的构建可以用 1.0.0-rc.N。在 gate 中加一条检查：plugins/ 与最近 v* tag 不同时，version.json 也必须不同。真正发布一次 v1.0.x，并把 release:check 实际跑通。
  - 2026-10-02 实施（§13.146）：本地 `install:check` 验证完整制品并拒绝同版本不同字节覆盖；仅为只读预检，安装仍须 create-only。版本 bump、正式发布和宿主切换尚未执行。

- **C2** [高 / 待决] 〔开放｜1.5.0｜—〕 持久数据没有 1.0 之后的兼容策略，v1 格式一直在原地修改（计划阶段 3；状态：开放，2026-10-09 改写：Q3 已裁决冻结 v1 语义、后续以版本化验证与显式迁移演进（ADR-0014），ADR-0018 把当前结构定为首个支持基线、旧开发版不迁移；剩下的是“tag 之后格式冻结”的成文政策与按上一个 tag 做 diff 的门，归批次 4）
  - 说明：没有用户数据时，“直接改 v1”是合理的，但没有任何地方标明这条规则何时失效。所有持久读取器都是严格的（additionalProperties false、精确字段、const 1）。1.0.0 一旦发布，这个习惯会让真实用户的 Demand、配置和维护残留在升级后无法读取，而 ADR-0008 给出的唯一出路（重新初始化）会破坏正在进行的 Demand。作者确实有意识地保证旧形状事件能逐字节回放，但这份注意并没有写成政策。
  - 证据：ADR-0008 决定 1/5：配置从 v1 开始，不写 upcaster；卡片 01 第 93 行“不写任何旧版本读取器”；gate-log 2649/2669/2691“直接改 v1”；3295 删除配置字段后“只能重新初始化”；3856 原地放宽 lifecycle.demand-continued v1 数据；0ef5defa 给 host-profile surface 加了 tmuxAsset，并用 assertExactFields 解析；2457c961 把 managed-evidence manifest 读取路径的容量检查从 compact 改为 rendered 字节；01ecfcde..HEAD 期间真正收紧的持久 schema：target-result-recorded 的 bindingId pattern、两个 review decision 新增禁止控制字符（含 TAB）；只有 Demand 事件有 upcaster（demand-event-sourcing-upcaster.ts）；包含 schemaVersion const 1 的 schema 文件有 56 个；docs/decisions 里没有冻结或向后兼容的政策
  - 建议：在第一次打 tag 时生效一份 ADR：tag 之后 v1 线上格式冻结；增量改动要新的 eventVersion/schemaVersion 加 upcaster；删除字段要有能容忍旧字段的读取器；每种持久格式写明生产者和消费者，以及旧运行时能否读新数据。用一个 gate 把持久格式 schema 和手写的精确字段表与上一个发布 tag 做 diff 来执行。
  - 2026-12-07（1.4.12 D0）：去处：1.5.0。条目建议在第一次对外发布时生效一份兼容策略，1.5.0 是对外的那一版（路线图第 2 节）；原排的 1.3.0 批次已不存在。去处由维护者 2026-12-07 定。
- **C3** [高 / 风险] 〔已关闭｜§13.236〕 每个事件存储的 resultingStateDigest 把全部历史绑死在当前 reducer 上，却没有 golden 回放语料来发现漂移（计划阶段 3；状态：开放）（**1.3 第二批，§13.236**：`tests/governance/demand/event-sourcing/golden-replay/` 收五段以前的版本在一次性测试工作区写下的真实历史——升级取消、返工、实现加测试目标、回调重发、带 1.2.0 写者戳——用当前代码从提交 1 完整审计并钉住最终状态摘要；另用 1.3.0 制品一次性回放了磁盘上全部 23 个已归档 Demand 与正式工作区那一个，全部通过。语料只覆盖 tmux 传输与 1.2.0 及更早的写者，桌面投递的 prompt 带会话标识、不进语料。）（**2026-11-09 收敛：关闭**——§13.236：五段真实旧历史的 golden 回放进门，另一次性回放全部 24 个归档）
  - 说明：任何改变已有事件序列所产出状态的改动（evolve 的 bug 修复、新增派生字段、默认值或排序变化），都会让已有 Demand 流以 relation 或 transition 失败。唯一安全的做法是给事件加可选字段。失败还不一致：形状不变的漂移下，变更可以从快照继续走，全量回放却失败，于是 Demand 能推进却完成不了。§13.131 的残留说明 continue 还没在现场用过，受影响的流暂时不存在，但这个机制对以后任何 evolve 改动都成立。
  - 证据：demand-event-sourcing-stored-event.ts:166 持久化 resultingStateDigest；aggregate.ts:215-217、demand-event-stream-commit.ts:584-595、file-event-store.ts:371、reader.ts:562、snapshot.ts:218/292 回放时逐事件重算并比对；demand-event-sourcing-state-version.ts:1-11 只有 state model v1，注释承诺会有历史 validator/migrator，但没有实现；gate-log §13.131 L3856：第 2 轮 reducer 修复会让已持久化的 continue 流无法读取，是独立评审发现的，不是测试；第 3 轮靠可选事件字段 historicalTestTargetIds 绕过；2457c961（+118/-73）和 0ef5defa（+79/-13）在已有真实流之后改动了 demand-aggregate-state.ts；tests 下没有非 .ts 夹具，没有 Demand 状态摘要 golden；场景测试总是用当前 reducer 新建流；全量回放驱动 verify 审计（demand-verify-gates.ts:110-116）、root-authority.ts:532、归档封存和归档读取
  - 建议：从测试工作区的真实流（包括 continue 过的和已归档的 Demand）脱敏后冻结成 golden 语料放进 tests/，在 npm test 中用当前 reducer 回放并比对最终摘要，覆盖全部 11+ 种事件类型。同时在 ADR 里定下演进方式：要么不再持久化派生状态摘要、只校验事件摘要，要么实现 state-version.ts 已经承诺的 v2 validator/migrator（旧 reducer 作为 vN 校验器保留，或者引入重新证明事件）。
- **C4** [中 / 未验证] 〔已关闭｜§13.132〕 测试工作区里 7 份旧构建写的归档（95 个事件）从未被 HEAD 重放过（计划阶段 3；状态：已回放（§13.132）：发现 1 处不兼容（§13.121 D7 之前的评审决定使评审单元摘要不复现），已修；7 份归档 72/72 项通过）（**2026-11-09 收敛：关闭**——§13.132 已回放并修正；§13.236 用 1.3.0 再回放一遍）
  - 说明：两轮评审都在这些归档封存之后修改了聚合、decider 和事件解析。HEAD 能否逐字节重放它们目前未知。如果不能，continue_demand 会失败，主 pod 归档的问题要到 continue 或读取归档时才会暴露。这是现成、成本最低的真实数据兼容性检查。
  - 证据：只读扫描 WakeflowTestWorkspace/ledger/archives：7 份归档、95 个事件，全部是 (1,1,1)，覆盖 11 种事件类型；目录时间 09-24 至 09-25 01:43，早于 2457c961 和 0ef5defa；gate-log §13.131：本轮没有现场复验；归档读取经 demand-result-review-snapshot.ts:510-534 → repository.ts:482-486 → replayCommits 用当前 reducer 回放；验证者更正：读取失败不是静默的，archived-demand-observation 单独计为 unreadable，service.ts:798-805 显示为 archives:unreadable-N，但 status 只读 worktree-pod 的归档
  - 建议：下次现场之前，用 HEAD 对每份归档和活动根做一次只读回放（带 demandId 的 status 和 verify，或专门的回放脚本），结果记进 gate-log，随后把这些数据脱敏后作为上面提到的 golden 语料。
- **C5** [高 / 风险] 〔已关闭｜§13.167〕 托管正文输出变更缺少历史准入时，持有旧组件的工作区会被未知正文检查阻塞（计划阶段 3；状态：已修（§13.167 批次 2）：`wakeflow-managed-text-history.ts` 为五种托管正文各设一张历史渲染表（退役版本 + 用相同输入重算旧正文的函数，上限 7 项），五个生产者把历史正文作为额外 currentTargets / currentContents 传入，仓库 .gitignore 对历史正文走重组路径；黄金测试钉住 22 份当前渲染的摘要，改渲染器不登记旧渲染就红；CLAUDE.md/AGENTS.md 加同一条规则。表今天为空，第一条真实历史在下一次改渲染器时登记；§13.140 的转换合同对照仍有效）
  - 说明：工作区的 CLAUDE.md/AGENTS.md 块、.gitignore 块、Design/Test 记忆文件、产品仓库块都由 src 里的常量文本渲染。下一次发布若改变托管正文输出又没有准入旧 renderer，持有该旧组件的工作区在 reconcile 预览和 local-layout verify 中会被阻塞。skill 告诉 Controller 手改过的块永远不会被覆盖，所以用户只能手工删块，这恰恰是被引导的用户不应该需要做的事。测试用同一构建渲染再读回，发布前发现不了。
  - 证据：wakeflow-managed-text-authority-transition.ts:24-29、213-217：已有托管正文必须等于当前渲染，或等于传入的 currentTarget；各生产者只传当前构建的渲染：static-materialization-preview.ts:502、step-executor.ts:1068、program-instruction-inspection.ts:465、external-instruction-inspection.ts:336；support-memory-inspection.ts:74 同理；wakeflow-managed-text-envelope.ts:39：marker 摘要只证明自洽，不授予权限；gate-log §13.116 L3365 在现场遇到过（unknown-managed-body/unadmitted-source，阻塞归用户）；§13.120 D2 只修了跨宿主的情况；没有测试固定渲染摘要，CLAUDE.md 和发布规则里也没有保留旧渲染的要求
  - 建议：为每个托管组件维护一张带版本的历史渲染输出（或正文摘要）表，作为准入的 currentTargets 传入。加 golden 测试，固定每个渲染块在固定配置下的摘要，任何文本改动都要先把旧摘要加进准入集合才能通过。在 CLAUDE.md 的 Change Discipline 里写下这条规则。
  - 2026-10-02 复验（§13.140）：旧正文对“只有新 renderer 的 currentTargets”失败；明确准入旧正文后可转换，用户前缀字节不变。这是合同接缝验证，不是两个正式发布版本的完整升级。动态配置需可重算的历史 renderer，单个固定正文摘要不足以覆盖所有工作区。

- **C6** [高 / 风险] 〔部分｜1.4.14｜混合〕 插件更新检测只在同路径覆盖时有效：真正的版本升级后，server-outdated 不会触发，windows-stale 还会指错方向；维护也不检查产物是否最新（计划阶段 3；状态：部分修复，§13.146 按主体报告证据并在 MCP 变更分派前拒绝自身清单缺失/变化；兄弟版本目标识别仍开放）（**2026-11-09 收敛：只差终验**——V6 已实现版本轴与写者戳；真实版本升级后的更新检测等正式工作区走一次 1.2.0 → 1.3.0）
  - 说明：版本升级后新构建装进新目录。旧 Controller 读自己的旧根，要么结果“相同”，要么文件缺失读成 null 被放行，总之永远不知道自己过期了。它还用自己的旧摘要去比新启动的窗口，把新窗口标成 stale，让用户去 resume 本来是对的窗口，而它自己可能执行 reconcile，把旧的 helper、statusline、settings 资产写回去。目前一直原地覆盖 1.0.0，所以还没触发；一旦按上一条修好版本号，就会立刻生效。
  - 证据：wakeflow-artifact-identity.ts:18-24,46-52：从进程自己的根重读 manifest；observation/decide.ts:627-639：只有 onDiskDigest 非空且不同才报 server-outdated，为 null 时放行；observation/service.ts:416-429：窗口产物状态只按相等判断（current/stale），不分新旧；缓存路径按版本分目录（gate-log 3427）；§13.127 只验证过原地修改 manifest；maintain-workspace.ts 没有产物新鲜度检查；“不要从过期 server 运行维护”只写在 workspace-and-windows.md:166-169；gate-log 3667：现场的 Controller 差点从过期 server 执行 reconcile
  - 建议：将运行身份与宿主安装目标或工作区升级计划选定的构建分开。由 host adapter 或版本化维护回执提供明确目标；读不到时为 unknown，不能由摘要猜测新旧，也不能按目录 mtime 选“最新”。维护 apply 对选定目标和兼容条件进行复验，分别指出 server 与窗口的偏差。加一个新旧两个版本目录并存或旧目录被删的场景测试。
  - 2026-10-02 复验（§13.140）：同级新版本目录不改变旧进程的 readCurrentManifestDigest；旧 manifest 缺失返回 null，runtimeArtifactGate 不将它列为 server-outdated。尚未执行真实安装器的跨版本切换。
  - 2026-10-05 后续（§13.161）：恢复了可靠的 stale 信号并把它和 unverified 分开：宿主画像新增 surfaces.runtimeStaleness，Claude 为 session-start-observer-digest（最近 session-start 的观察器摘要 ≠ 已安装 manifest ⇒ stale，windows-stale:<n> 使 runtime-artifact 门失败，next 为 window-artifact-stale），Codex 为 unverified；window-runtime-unverified:<n> 只作为通过门上的信息，verify.ok 重新可为 true。这覆盖了 ADR-0017 §3 "unverified 即 unavailable" 的后果，用户 2026-10-06 裁决同意。兄弟版本目标识别仍开放。
  - 2026-12-07（1.4.12 D0）：部分，不再并入 V6：V6 做了版本轴，现场的版本升级一走在 V6（1.5.0）。本条余下的是保留旧目录的版本化安装下更新的说法误导、旧服务继续写（逐行复核 L02 C1，核实表 V2，规则④），去处 1.4.14；层随 U5 记混合。
  - 2026-12-07（1.4.12 D0）：Codex 上也一样（逐行复核 L13 C5，核实表 V3）：旧服务只读它自己的清单，自述文件点名的更新检查在使用者不重启、hook 不写新记录时会在旧服务上通过；这一句随 Codex 一轮（合并后的 1.4.14）。代码的一半随 L02 D2（U5）到 1.4.14。
- **C7** [中 / 风险] 〔已关闭｜ADR-0018〕 配置 schema 的任何改动都让工作区无路可走：reconcile/reconfigure 被阻塞，fresh-initialize 也被阻塞（计划阶段 3；状态：按 ADR-0018 收窄——旧格式不迁移、新环境 fresh-initialize；当前格式内仍缺类型化的 `config-version-unsupported` 与保留 ledger 的引导流程，开放）（**2026-11-09 收敛：1.3.0 批 5**——类型化的 `config-version-unsupported` 与保留账本的引导）（**已做 1.3.0 批 5，§13.242**：一份 Wakeflow 配置的 `schemaVersion` 是本构建不认识的整数时，读配置的公共工具以 `precondition-failed` / `config-version-unsupported` 拒绝，`details.found` / `details.supported` 带两个版本；维护预览在原有阻塞码之外列出 `config-version-unsupported:<found>`。Controller 参考写明两个出口：用写下它的那一版插件，或把那个根与账本留作历史、在别处以自己的账本根 fresh-initialize。**余项**：没有"保留旧账本的 fresh-initialize"——让新工作区接管别的格式写成的账本与 ADR-0018 决定 2 冲突，见该决定 2026-11-13 的补记）
  - 说明：官方给出的补救办法（重新初始化）被 fresh-initialize 自己的拒绝规则挡住，唯一的出路是手工删除配置、.wakeflow-active、.wakeflow-local 和 ledger 根（包括归档和需求），board、活动 Demand、绑定和 pod 回执都会丢失。没有任何文字引导这个过程，违背了“由插件引导用户”的原则。发布后，第一次配置改动就会影响每一个用户。
  - 证据：wakeflow-config.schema.json:32-34：schemaVersion const 1，additionalProperties false；static-materialization-preview.ts:1152：配置无法解析时报 current-config-unavailable（currentSnapshot 返回 null，158-172）；fresh 被 fresh-config-present、fresh-active-not-absent、fresh-local-not-bootstrap-prefix（1143-1149）和 fresh-ledger-root-present（409）阻塞；gate-log 3295“只能重新初始化”；3746 没有配置时报 precondition-failed/config-authority
  - 建议：给配置自己的演进路径：对已删除字段宽容的读取器，或者一个按当前版本模型重写配置的 upgrade 维护动作。最低限度也要加类型化的 `config-version-unsupported` 错误，并提供保留 ledger 和活动根的 Controller 流程。
  - 2026-10-02 实施（§13.146）：冻结当前 v1 读取合同并新增 v2；公开 reconfigure 可在无活动业务、无未结事务且操作者确认旧 writer 停止后升级，只改变协议身份字段。配置落盘后取消及公开 recover 已覆盖；更早已删除字段的格式和有活动 Demand 的迁移不在该路径内。
  - 2026-10-02 后续裁决（ADR-0018 / §13.147）：按用户裁决不提供旧本地格式升级；旧环境保留，新环境 fresh-initialize。本轮新增双版本 reader 和升级 API 已移除。
  - 2026-12-07（1.4.12 D0）：已关闭（ADR-0018 2026-11-13 的补记）。余下的“保留旧账本的 fresh-initialize”没有做，那条补记写明了原因（与决定 2 冲突）。

- **C8** [中 / 缺陷] 〔已关闭｜§13.136〕 插件更新后的窗口刷新流程走不通：resume 拒绝仍在运行的 pane（locator-live），/mcp 重连也不能让 Controller 自己变成 current（计划阶段 3；状态：已修并经现场（§13.134、§13.135、§13.136）：Controller 先就地自重启（同一 pane 与会话、新参数、固定 prompt 自己续上），verify 后对账装上新助手，再对有过对话的 4 个窗口 `resume --in-place`、对从未对话的 3 个窗口得到 `resume-never-conversed` 后 close、launch、replace、mark，verify 15/15，全程无需用户操作；旧助手以 `argument-unknown` 拒绝时回退为用户 /mcp 一次（§13.135 现场按此走））
  - 说明：每次插件更新后，Controller 照着参考文档操作，每个窗口都会得到 locator-live，文本里没有安全的顺序（等空闲、close、resume、relocate、mark）。--force 会在同一个会话上再起一个进程。Controller 自己的窗口走 /mcp 重连后永远清不掉 stale，verify 始终达不到全部通过。这些刷新路径都没有由 Agent 按 shipped 文本实际执行过。
  - 证据：workspace-and-windows.md:165 对每个 stale 窗口套用 {{windowResume}}（claude-code-agent-text-profile.ts:72-76，这段文字是为进程已退出的情况写的）；claude-code-tmux-asset.ts:721-734：pane 仍在运行时 resume/launch 报 locator-live，除非加 --force；agent 文本里没有出现 locator-live；observation/service.ts:418-429 按 session-start 记录判断产物，/mcp 重连不会重写这条记录，Controller 一直是 stale，verify 一直报 windows-stale；文本也提供了“或 resume 会话”这个可行的替代（w&w:166-167）；§13.127 残留说 /mcp 重连能否切换代码未经验证；§13.130 是用外部脚本 live-130.mjs 刷新窗口的
  - 建议：在 windowResume 和参考文档里写出明确的刷新顺序：确认空闲（没有持有的 claim、没有进行中的回合）→ close → resume → relocate → mark；点名 locator-live，禁止对活会话用 --force。对 Controller 自己的窗口，要么把“正在服务的 MCP server 产物相同”视为 current，要么只教 resume。然后按 skill 文本在现场跑一遍。
  - 2026-10-05 后续（§13.161）：技能文本按恢复的 stale 信号改写——只对 verify 报 stale 的同伴窗口执行宿主重启流程，unverified 的不动；Codex 文本改为只有重启 Codex 应用才重载 MCP（resume/continue 不会），引导测试固定这句；去掉 "inspect its diagnostics" 这类不存在的出口，指向拒绝里的 hint。
- **C9** [中 / 缺口] 〔已关闭｜§13.170〕 用户没有更新或升级流程，0.9.x 用户也不会被提前告知工作区会被拒绝（计划阶段 3；状态：已解决 2026-10-14，§13.170：两份插件 README 与仓库 README 各加"更新"一章，宿主命令经第十个占位符 `pluginUpdateSteps` 按宿主取值（Claude：`/plugin marketplace update` + `/plugin` Update now 或 `claude plugin update wakeflow@gxfn`、`/reload-plugins`；Codex：文档化的只有 marketplace upgrade 与 add/remove、重启应用、重新信任 hook），写明 Controller 接下来做什么与 verify 的预期；"从 0.9.x 过来"段落列出 `legacyResidue` 的全部标记并说明不迁移）
  - 说明：老用户需要一整套步骤：更新 marketplace、更新插件、重启或 resume 每个窗口、重连 Controller 的 server、跑 status/verify。这些都没有面向用户写出来。0.9.x 用户更新后会被硬拒绝，没有迁移指引。
  - 证据：README.md:74-136 和 assets/agent-text/README.md 只讲安装和一次性信任；agent 文本里没有 plugin update 或 marketplace update；窗口刷新只写在 Controller 参考文档里（workspace-and-windows.md:156-169），而且依赖未经验证的 /mcp 重连；ADR-0008 D1：fresh-initialize 拒绝带旧标记的工作区；v0.9.4 用的是同一个名字 wakeflow@gxfn；README.md:254 只把这一点当作原则提了一句
  - 建议：两份 README 都加“更新”一节，写明宿主命令、Controller 接下来会引导什么、预期的 verify 状态。加一段简短的“从 0.9.x 过来”：先归档或清理旧的根，再重新初始化。
- **C10** [中 / 缺陷] 〔已关闭｜§13.132〕 关于 Claude 插件从哪里运行的事实记录有误：server 跑在旧的版本化缓存里，最近两次评审提交从未在宿主中加载过（计划阶段 3；状态：已更正（§13.132）：三处 gate-log 原文加更正注；缓存随阶段 1 提交刷新）（**2026-11-09 收敛：关闭**——§13.132 已更正；§13.226 起插件直接从检出加载）
  - 说明：团队实际做法已经把缓存当作起作用的那一份（§13.129 刷新过，§13.131 也承认没有现场复验），但勘误和第 15 项的推理本身是错的且没有更正。这意味着 2457c961（751 个文件）和 0ef5defa（134 个文件）从未在真实宿主中运行，也没有脚本化的“刷新并核对摘要”步骤。
  - 证据：gate-log L3477（§13.121 勘误）称目录型 marketplace 的 ${CLAUDE_PLUGIN_ROOT} 解析到源目录，所以不需要刷新缓存；ps 显示 `node <插件安装缓存>/wakeflow/<版本>/mcp/server.mjs`（2 个进程）；缓存 manifest 166f580c 是 §13.129 的构建；仓库为 2075d916；§13.130 的现场用的是外部拷贝 d8e0f584；§13.131 L3861 把缓存误写成 §13.130 的产物；§13.130 第 15 项基于这条勘误判断“只是开发布局的限制”；§13.129 其实显式刷新过缓存
  - 建议：更正 gate-log 勘误和卡片 10.6。在维护者流程里加一个脚本化的“刷新本地安装”步骤（卸载再安装，或 bump 版本后 update），并核对已安装 manifest 摘要等于 plugins/…/artifact-manifest.json，下次现场之前执行。
- **C11** [中 / 风险] 〔已关闭｜§13.215〕 不同插件版本的窗口或克隆共享同一份严格存储，磁盘上不记录是哪个构建写的（计划阶段 3；状态：开放）（**2026-11-09 收敛：关闭**——§13.215：提交带写者戳，`artifact-older-than-stream` 门）
  - 说明：升级过程中，同一个事件存储、hook 目录和配置会被不同构建的窗口同时读写。旧窗口读到新数据只报通用错误，也不会提示去 resume；旧窗口写入时盖的是旧 reducer 算出的摘要，如果 reducer 不同，新构建就再也回放不了这条流，一个过期窗口能让一个 Demand 永久不可读。git 共享的 ledger 会把这种版本错位带到其他机器上。
  - 证据：每个会话的 MCP server 和 hook 从各自的插件根运行（workspace-and-windows.md:158-163）；target 窗口通过 import 追加事件；hook-observations.ts:157-172,288-295 要求精确字段集合，§13.127 手工放宽过一次；demand-event-stream-commit.ts:560-571：未知 eventType/version 会让整条流不可读；stored-event schema 只有 artifactKind，没有写入者版本或摘要字段；ledger 和 config 按设计由 git 跟踪（卡片 01 第 28 行），但测试工作区的 git 仓库还没有提交
  - 建议：每个 commit、归档 manifest、维护 intent 都盖上写入者的产物版本和摘要。比流中最新印记更旧的运行时拒绝写入（类型化错误 `artifact-older-than-stream`，owner 为 user，动作为 resume）；严格读取器遇到更新形状的数据时也映射成这个错误。README 写明支持哪些版本错位。
  - 2026-10-02 实施（§13.146）：v2 配置挡住不认识该版本的旧 writer，新 writer 在 v1 上拒绝普通变更；升级前必须排空已经取得旧快照的在途操作。此为本次协议边界，不是通用构建排序、跨机混用或事件演进协议。
  - 2026-10-02 后续裁决（ADR-0018 / §13.147）：新验证从空工作区开始，不共享旧开发版状态；保留严格格式边界和独立构建目录，不据此承诺任意两个构建可混写。

- **C12** [中 / 缺口] 〔部分｜搁置｜—〕 没有 CI，也没有 pre-push 守卫：公开的 main 分支（即安装渠道）完全靠本地自律（计划阶段 3；状态：大部分已修（§13.155）：`.github/workflows/verify.yml` 在 Ubuntu 与 macOS 跑 `wf verify gate|artifact` 并只上传有界的 `ci export` 报告；仍缺 v* tag 触发的 `release:check` 作业与 pre-push 守卫，远端运行需在 gate-log 记录）（**2026-11-10，§13.237**：远端 `gate` 作业自 2026-10-19 起连续 29 次失败而无人查看，`v1.1.0` – `v1.2.2` 六个 tag 打在远端为红的提交上；原因已修（未使用代码检查被主检出的旧编译产物遮住）。批 7 追加两项：`release:check --require-remote` 要求该提交的远端门为绿；`wf handoff` 增加只读的远端门状态，`gh` 不可用时标为未核对）（**2026-11-09 收敛：1.3.0 批 7**——tag 触发的 `release:check` 作业与 pre-push 守卫）（**已做 1.3.0 批 7，§13.244**：四件。`verify.yml` 对 `v*` tag 只跑新的 `release` 作业（门与交接作业在 tag 上不重跑）：核对 tag 所在提交在 `origin/main` 上，再跑 `release:check` 的版本源、制品、干净树、tag 指向与远端门各项。`release:check` 多一个 `--require-remote-gate`：经 `gh run list` 读这个提交由 main 的 push 触发的那次 verify 运行，必须是绿的；红、没跑完、没有运行与读不到同是 `wakeflow-release-remote-gate`。`wf handoff` 多第九项 `remote-gate`：当前分支在远端的门最近一次是红的即失败，读不到或该分支没有远端运行标为"not checked"且不拦交接。`tooling/git-hooks/pre-push` 是可选的守卫（推 main 或 `v*` tag 之前跑交接清单），装不装由用户决定。**余项**：守卫只跑交接清单，不核对有没有与当前树对应的完整门回执；远端门的结果仍要靠人在交接或发布时读到，没有主动通知；`npm audit` 与依赖更新没有接入）（**2026-11-15，§13.246**：`main` 回到远端全绿——`27cbe07c` 双平台五个作业成功，`177b8495` 起远端只跑 macOS（用户裁决，ADR-0021 补记）三个作业成功；`wf handoff` 在 `main` 上第一次读到真实的远端结果。tag 触发的 `release` 作业仍没有在真实 tag 上跑过）
  - 说明：没有任何机制阻止一次 plugins/ 与 src 不同步、跳过 gate 或 smoke 失败的 push 进入 main。测试从未在 Linux 或干净机器上跑过，也没有对 vendored 运行时依赖（ajv、MCP SDK、zod）做审计。
  - 证据：仓库里没有 .github 或任何 CI 配置（只有 vendored node_modules 里有）；.git/hooks 只有 sample；gate 在一台 macOS 机器上本地运行，约 336 秒（gate-log §13.120 L3454）；smoke 按设计不在 npm test 内；1.x 系列从未通过 release:check
  - 建议：加一个最小的 GitHub Actions：Node 24、npm ci、npm test、npm run smoke:artifacts，在 ubuntu 和 macos 上对 push 到 main 运行；v* tag 上运行 release:check。可以再加 npm audit --omit=dev 和 dependabot。
  - 2026-12-07（1.4.12 D0）：去处：搁置，维护者 2026-12-07 定。
- **C13** [低 / 债务] 〔已关闭｜§13.359〕 发布元数据漂移：README/AGENTS.md 写六个占位符（实际九个），marketplace 的 metadata.version 不在检查范围内，manifest 没有源提交（计划阶段 3；状态：部分（§13.165 批次 0）：两份 README 与 AGENTS.md 改为九个占位符；`release:check` 核对 Claude marketplace 的目录版本 `metadata.version` 为合法 semver，CLAUDE.md 写明它不是发布版本源；manifest 不记源提交——那会让 build:check 随每次提交漂移，追溯由 tag 承担）（**2026-11-09 收敛：关闭**——按设计接受：manifest 不记源提交，追溯由 tag 承担（§13.165））
  - 说明：都是小事，但会削弱发布纪律：第一次 bump 时目录版本会悄悄漂移，已安装的产物也无法追溯到提交。
  - 证据：README.md:206、AGENTS.md:41 写“six placeholders”；grep 得到 9 个；CLAUDE.md 写九个；marketplace.json metadata.version 1.0.0 不在 check-release-consistency.ts:163 的五个来源里；artifact-manifest.json 没有 source commit 字段；CLAUDE.md 要求核对宿主将加载的确切版本和提交
  - 建议：修正两份文档；由 builder 从 version.json 派生 metadata.version，或者把它加进 release:check；在 manifest 里记录源提交（或 src/assets/tooling 的 tree hash），并在 wakeflow_status.runtime 中显示。
  - 2026-12-07（1.4.12 D0）：重开之后关闭（§13.359）：根目录 `README.zh-CN.md` 又写回“九个占位符”，代码是十二个。两份根目录 README 里的占位符数与另外几处过时的数（公共工具 21 个、场景 32 个且只在一种宿主组合上、占位符 12 个），在落下本登记簿的那次提交里改正；§13.359 是那次提交的门日志节。
- **C14** [低 / 缺陷] 〔已关闭｜§13.165〕 vendored 依赖闭包删掉了 jsonc-parser 的 LICENSE.md，却带上了无关的 .github 文件（计划阶段 3；状态：已修（§13.165 批次 0）：闭包保留 LICENSE*/LICENCE*/NOTICE*/COPYING*（不论扩展名）、跳过点开头目录；闭包测试与制品测试断言每个 vendored 包带许可文件、没有点目录）
  - 说明：MIT 许可要求随再分发的副本附带版权和许可声明，当前一个制品缺了一份。影响小，但确实是合规缺陷。
  - 证据：tooling/artifacts/plugin-dependency-closure.ts:26-33 EXCLUDED_EXTENSIONS 包含 .md；:223-224 只跳过点开头的文件，点开头的目录照样遍历；plugins/claude-code-wakeflow/node_modules/jsonc-parser 只剩 lib 和 package.json（Codex 制品不 vendor jsonc-parser，其他包都带 LICENSE）；每个制品带 7 个 .github 文件（fast-uri、json-schema-traverse）
  - 建议：无论扩展名如何，都保留 LICENSE*/LICENCE*/NOTICE*/COPYING*，跳过点开头的目录；在制品检查里断言每个 vendored 包都带许可文件（或者生成 THIRD_PARTY_NOTICES），然后重建。
- **C15** [低 / 缺口] 〔已关闭｜§13.170〕 依赖字节直接从本地 node_modules 复制，没有按 lockfile 的 integrity 校验（计划阶段 3；状态：部分，§13.170：闭包解析要求 npm 的隐藏锁文件 `node_modules/.package-lock.json` 里同名条目的版本与 SRI 完整性等于根锁文件（`wakeflow-artifact-dependency-integrity`；隐藏锁文件缺失即 `wakeflow-artifact-dependency-installed`），把 npm 安装时对压缩包的核对接到制品上；安装后对文件的改动仍只有远端 artifact 档从干净 `npm ci` 重建的 build:check 能发现——本机 npm 缓存里没有这些压缩包，按缓存比对不可行）（**2026-11-09 收敛：关闭**——按设计接受：隐藏锁文件的完整性核对已接上，余下由远端 artifact 档覆盖（§13.170））
  - 说明：npm ci 之后被修改过的 node_modules（install script、本地调试时的改动）会原样进入提交的制品，build 和 build:check 都能通过。闭包很小且版本钉死，风险低，而且 integrity 数据已经现成。
  - 证据：plugin-dependency-closure.ts:183-190 只检查版本号和 sha512 字段是否存在，没有对字节做哈希校验；build:check 与同一份 node_modules 的新构建比较；只有 dev 依赖 @swc/core 带 install script；plugins/ 已提交，字节变化会出现在 git diff 里（部分缓解）
  - 建议：在 release:check 或 build:check 中按 lockfile 的 tarball integrity 校验每个复制的包（npm pack 重新取，或比对 cacache），或者在干净目录里用 npm ci --ignore-scripts 构建制品。
- **C16** [中 / 缺口] 〔已关闭｜§13.134〕 插件更新后刷新窗口时，Controller 用 shell 循环批量调用助手、读插件实现找 server-outdated 的处理办法（计划阶段 3；状态：已修（§13.134）：SKILL.md 把 server-outdated / windows-stale 直接指到 "After a plugin update"，并写明每次 Bash 只调一次助手、参数写死、不用循环与变量）
  - 说明：刷新 7 个窗口时 Controller 把 close / launch 写成带变量的 for 循环（不匹配精确的助手 allow 规则，acceptEdits 下要确认）；看到 server-outdated 时先去 grep 插件目录与运行时代码。SKILL.md 没有把 server-outdated / windows-stale 直接导向 "After a plugin update"。
  - 证据：§13.133 现场（F5、F8）。
  - 建议：SKILL.md 把这两个码直接指到那一节；技能要求一次 Bash 只调一次助手，或助手提供批量刷新命令。
- **C17** [低 / 缺口] 〔已关闭｜§13.170〕 `runtime-artifact-outdated` 的 next 仍固定 owner 为 `user`，而 Claude Code 上 Controller 已能就地自重启（计划阶段 3；状态：已解决 2026-10-14，§13.170：宿主画像新增 `surfaces.runtimeRefresh`（Claude `controller-in-place`、Codex `user-app-restart`），status 的 nextActions 与 verify 的 next 据此给 `runtime-artifact-outdated` 的 owner；status 命令与参考写明）
  - 说明：`observation/decide.ts` 的 `verifyNext` 与 status 的 nextActions 把 server-outdated 交给用户，注释也说只有用户能重连服务；§13.134 起 Claude 的 Controller 按技能用 `resume --in-place` 自己换代，只有旧助手时才需要用户 /mcp。技能文字已按宿主写对，next 的 owner 与注释是宿主中立代码里的过时说法。
  - 证据：`src/capabilities/observation/decide.ts` 的 `verifyNext`（`runtime-artifact-outdated` → owner `user`）。
  - 建议：owner 由宿主画像提供（Claude 为 controller，Codex 为 user），或改成中立的 owner 并把宿主差异只留在技能文字里。
- **C18** [低 / 缺口] 〔已关闭｜§13.170〕 relocate 接受当前意图摘要的观察，但绑定里记的仍是登记时的 `launchIntentDigest`（计划阶段 3；状态：已解决 2026-10-14，§13.170，取信息路线：status 的每个登记窗口带 `launchIntent{status: current|drifted, registeredDigest, currentDigest}`；relocate 不改绑定——投递路由钉住 bindingDigest（delivery/service.ts 的 binding-changed 复核），改写会让在飞投递失效——只有替换握手刷新登记摘要；不进任何门）
  - 说明：§13.134 把 Claude 画像的缺省权限模式改成 auto，画像摘要进了意图摘要，所有窗口的意图摘要都变了；窗口按新意图 resume、relocate 之后，绑定里的来源摘要仍是旧值（现场 Design 为 `9a49…`，当前意图 `683d…`）。没有门比较它，只是历史值与实际启动参数对不上，审阅时会误读。
  - 证据：§13.135 现场 Controller 报告；`endpoint/decide.ts` 的 relocate 只核对观察摘要等于当前意图，不改绑定的 `source.launchIntentDigest`。
  - 建议：relocate 时把绑定的来源摘要更新为观察里的摘要（绑定 CAS 已在），或在 status 里把"绑定意图与当前意图不同"作为信息显示。
- **C19** [中 / 缺口，s7 研究，此前没有登记] 〔开放｜1.4.14｜核心〕 1.5.0 要写的三种新记录，读者要早一版发出去（2026-12-07，1.4.12 D0 登记）
  - 事实：s7 研究（`docs/reviews/2026-12-03-studies/s7-own-observations.md` 第 3 节的表）排了三种 1.5.0 才写的记录：结果事件数据 v3（R6、R7）、决定记录的 `checkoutHead`（R6）、提交记录的 `caller`（R8）。三者的读法今天都是封闭的：只认 v2 的服务读到一条 v3 的结果事件，整条 Demand 的流都被拒（研究的推断，有先例）；决定记录与提交记录照精确的键收，多一个键也被拒（推断）。
  - 要做的：先发一个只读不写的版本，接受 v3、`checkoutHead` 与 `caller`，照旧写 v2；支持的版本集合变了，快照的兼容摘要跟着变，每条 Demand 完整重放一次。研究估每种约 100 行连测试。1.5.0 再写。
  - 排期：研究写的是 1.4.12，路线图的 1.4.12 批次表没有它（清点 `docs/reviews/2026-12-05-roadmap-notes/inventory-2026-12-07.md` 的 C.3 第 2 条）。读者至少要早写者一版；1.4.14 是“每种数据一个读法”，放在那里。没有它，回退一版的服务会拒绝 1.5.0 写下的整条流。去处由维护者 2026-12-07 定。

## D. 验证覆盖与现场证据的时效：gate 全绿证明的是源码，不是安装后的体验

高。§13.133–§13.136 已补 Claude 现场主流程及恢复分支，§13.137–§13.139 已补 Codex main 与真实 Git worktree pod 的需求到归档、退役和回收。自动化端到端仍只跑 Codex 组合；App 原生工作树创建入口、Claude 助手自准备与锁定关闭、部分评审分支仍有现场缺口。场景夹具布局、宿主夹具维护和 gate 时序问题也未因此关闭。以下早期证据按各项最新状态理解。

- **D1** [高 / 未验证] 〔已关闭｜§13.247〕 §13.130 和 §13.131 的热路径需要更新构建后的现场覆盖（计划阶段 1；状态：部分，§13.139 已补 Codex 的真实 worktree 关闭、锁定删除拒绝与解锁回收；原生创建入口和 Claude 助手的对应路径仍未验）（**2026-11-09 收敛：只差终验**——终验清单）
  - 说明：下一次真实 pod 会走一条从未遇到过真实 `claude --worktree` 会话的代码路径。rearm 路径到 §13.131 之前一直是坏的，说明没跑过的链路会把阻断流程的缺陷藏起来。已知限制：§13.131 之前写入的 continue 事件没有历史边界。
  - 证据：gate-log §13.131 L3861：本轮没有现场复验，窗口和缓存仍是旧产物（实际缓存是 §13.129 的 166f580c，仓库是 2075d916）；§13.131 改了热路径：prepare 在 claim 后重读 binding 并报 binding-changed、rearm→import 接受任意已记录的 claimDigest、三次 rearm 后重新 prepare、continue 检查 pod-unknown/pod-closing/research、helper close 无 marker 时 closeResult 为 unknown、historicalTestTargetIds；§13.130 L3830 未执行清单：nudge 的 nudged 路径、H1 折叠粘贴 readback、H4 worktree 自准备及其三种拒绝、O1 锁定 worktree 的建议、O2 已归档未合并分支、D9 现场加仓库、第 13 项（blocked 重新决策、continue_demand 重开、link/commit/observation 证据、controller-confirmed 评审）；§13.128 唯一一次真实 pod 用的是手工 `claude --worktree`；现在的 helper `launch --worktree` 只在桩 tmux/claude 加真实 git 下测过（claude-code-tmux-asset.test.ts:1004）；§13.131：continue 真实环境 Demand 之后永远无法再规划，这个问题直到评审才发现，1121 个测试都没拦住
  - 建议：刷新缓存、resume 或重启窗口，按固定清单跑一次脚本化现场：普通 Demand、一次故意的 rework、一次 rearm、一次 blocked 重新决策、complete→continue→再次 complete（真实环境类型）、一个 worktree pod 经 helper 创建并在 checkout 被锁定的情况下关闭。§13.130 未执行清单逐项标记为已验证或仍未验证；以后每次产物变更都带着 manifest 摘要记录一次现场。
  - 2026-12-07（1.4.12 D0）：已关闭（§13.247）。终验走过两个仓库的 Demand、经助手创建并关闭的 worktree pod 与回调没到之后的重新投递；blocked 之后的重新决策在 §13.329 走过。原生创建入口那一半见 E1。
- **D2** [中 / 缺口] 〔已关闭｜§13.169〕 自动化端到端只在 Codex 组合上运行，Claude 组合仍缺同等覆盖（计划阶段 1；状态：已解决 2026-10-14，§13.169：场景链按宿主驱动参数化，Codex 与 Claude Code 各跑 23 个场景；Claude 一侧用 `createClaudeCodeWakeflowMcpServer`、`claude-session` 句柄、tmux 坐标握手与 `tmux-panes` 活性退役；两侧都经 `wakeflow-hook-observer` 入口按各自宿主喂 hook；`<pasted_content>` 包装仍由 hook-observer 单测覆盖。§13.138 已补 Codex 真实主闭环）
  - 说明：真正没测到的是 Claude MCP 组合的端到端：投递时的 locator 检查、relocate、pod 中 tmux-session 的启动意图、Claude facade 下的评审和回调链路。这些分支里的回归能通过全部 gate，只会在下一次现场暴露。
  - 证据：tests/scenarios/wakeflow-scenario-acceptance.test.ts:39 只 import createCodexWakeflowMcpServer；delivery、result-review、evidence 的 service 测试里没有 Claude；claude-code-wakeflow-mcp.ts:94-124 的 Claude facade 只在 smoke（五个维护/观察动作）里端到端运行过；验证者更正：场景通过 hook 记录落地（test.ts:1264 断言 evidenceKind 'hook-record'），与 Claude 的机制相同；hook-observer 测试覆盖两个宿主，unwrapHostPrompt 有单测
  - 建议：让场景套件在两个宿主组合上参数化运行，至少 card-02、06、07、05/test-contract、10 两边都跑；Claude 一侧用 tmux locator 注册，并发送 Claude 形状、带 <pasted_content> 包装的 hook。在 scenario-acceptance.md 里写明每个场景验证的是哪个宿主。
  - 2026-12-07（1.4.12 D0）：更正：门里只剩 Claude Code desktop 一条链，32 个场景（`tests/scenarios/wakeflow-scenario-acceptance-claude-code-desktop.test.ts`）；Codex 与 tmux 两个组合在 1.4.2 离开门（D13）。本条的关闭不变。
- **D3** [中 / 缺口] 〔部分｜搁置｜—〕 场景夹具把产品仓库放在工作区旁边，而真实布局把仓库嵌套在工作区根下面，这一类 bug 只在现场被发现过（计划阶段 1；状态：部分，§13.169：Claude Code 组合的夹具把产品仓库嵌套在工作区根下（`Workspace/ProductA`，`ScenarioLayout = "nested"`），23 个场景在该布局上通过；多仓库 pod 与 `repo/.claude/worktrees` 位置的 worktree 变体仍未做）（**2026-11-09 收敛：1.3.0 批 4**——嵌套布局的多仓库 pod 与 `repo/.claude/worktrees` 变体进场景夹具）（**已做 1.3.0 批 4，§13.241**：Claude Code 场景链上 pod 产品窗口的检出改在仓库自己的 `.claude/worktrees/<名字>` 下、分支 `worktree-<名字>`——仓库又嵌套在工作区根里，是助手与 `claude --worktree` 实际产生的布局；两个 pod 场景（card-10、card-09 的观察 pod）都走它，投递 prompt 里工作区根相对检出是四层 `../`。**余项**：场景工作区只有一个产品仓库，多仓库 pod 仍只在现场（§13.185 五个仓库）与 lab 的双产品实验里走过，没有进场景链）
  - 说明：凡是对“仓库在根下”敏感的逻辑，比如路径隐私扫描、嵌套仓库的 .gitignore、hook observer 的放置位置、worktree 准入、5 个产品窗口的多仓库 pod，都只在用户不会用的布局下测过。发现的那一个 bug 修了，这一类问题没有覆盖。
  - 证据：wakeflow-scenario-acceptance.fixture.ts:171-182：Workspace 和 ProductA 是兄弟目录；真实测试工作区：5 个仓库嵌套在已 git 初始化的根下，worktree 位于 repo/.claude/worktrees/；gate-log §13.128 L3724：第一次真实 pod 的 5 个产品窗口全部注册失败，单元测试和场景测试都没发现；只补了 pod/service.test.ts:334-337 一个回归测试，而且放在 root/.wakeflow-test-worktrees；card-10 甚至断言投递 prompt 里是兄弟相对路径 `../Workspace/`
  - 建议：增加一个嵌套、多仓库的夹具变体（仓库在根下、worktree 在 repo/.claude/worktrees 下），至少让 pod、status/verify、delivery 场景在它上面运行。
  - 2026-12-07（1.4.12 D0）：去处：搁置，维护者 2026-12-07 定。
- **D4** [中 / 缺口] 〔已关闭｜§13.247〕 测试失败的修复闭环和多数评审分支从未通过公开工具端到端运行（计划阶段 1；状态：部分，§13.169 接线 rejected-before-send → rearm、rework 闭环、blocked → condition-cleared 三条；§13.175 接线 flaky → `request-another-attempt` → 子集重跑 → accept（`card-07/test-rerun`）与 product-defect → `escalate{product-defect}` 修复授权 → 实现返工（prompt 带修复依据）→ 带 retest 谱系的复测 → accept → 完成（`card-07/product-defect-remediation`），两个宿主各跑一遍；仍开放：bug 与 research 类型 Demand、超预算的 request-another-attempt（`attempt-capacity`）、多仓库 Demand 与 `commitExpectation: commit`——后两项需要现场） **现场 2026-10-19（§13.185）**：rerun-subset（测试工装问题 → `request-another-attempt` 只重跑一步）、flaky 判定（负载超时 → 等负载后第 3 次通过）、blocked → `condition-cleared` 三条在真实仓库上走通；product-defect → escalate → 返工闭环现场仍未触发（没有真实缺陷）。（**2026-11-09 收敛：1.3.0 批 4**——bug 与 research 类型、超预算的 another-attempt 进场景；多仓库与 commitExpectation 归终验）（**已做 1.3.0 批 4，§13.241**：场景 `card-07/bug-attempt-capacity`（bug 类型的包走完实现与测试投递，`maxAttempts: 1` 之后 flaky 步骤的重跑被 `attempt-capacity:1` 拒绝，升级后取消）与 `card-04/research-demand`。**余项**：多仓库 Demand 与 `commitExpectation: commit` 归终验）
  - 说明：真实环境测试窗口的价值在于发现缺陷并推动修复，但“测试失败 → escalate{product-defect} → 授权 → 重新实现投递 → import → 带基线重测 → 接受 → 完成”从未作为一条链运行过。测试目标的代际、重测谱系、continue 之后的 historicalTestTargetIds、路由前沿在事件交互上可能有错，而任何切片测试都不会失败。§13.131 的 continue 缺陷就是这一类。
  - 证据：scenario-acceptance.md card-05/test-contract 只覆盖全部通过加 accept；card-07 escalate 的是实现，不是测试失败；场景测试里 request-another-attempt、product-defect、rejected-before-send、bug、research、supplement、taskPlanReview user 都是 0 次命中；这些分支只有切片测试：result-review/service.test.ts:677（flaky）、:803（product-defect）、:229（blocked）；现场 Demand 都只改了很小的文件（§13.126 一个 44 字节文件、未跟踪的冒烟文件），没有 commitExpectation commit，也没有多仓库 Demand；验证者更正：窗口 decommission 已由 card-10 覆盖
  - 建议：新增场景：rework 到 accept、rework 刹车（escalate、record-decision、替换）、预算内和超预算的 request-another-attempt、product-defect 修复加重测、blocked 后恢复、rejected-before-send 后 rearm、一个 bug Demand 和一个 research Demand。下次现场发布一个第一次实现故意让某个真实环境步骤失败的需求，并跑一个 commitExpectation: commit 的多仓库 Demand。
  - 2026-12-07（1.4.12 D0）：已关闭（§13.247）。余项（多仓库 Demand 与 `commitExpectation: commit`）在终验与 §13.271 里走过。
  - 2026-12-07（1.4.12 D0）：逐行复核 L06 G4⑤（核实表 V4）：多仓库的 Demand 不在场景链里。本条按终验与 §13.271 的现场关闭；1.4.12 W 的 tmux 一轮“有依赖的两个仓库”那一行又是现场的部分覆盖，不是场景链。维护者 2026-12-07 定：不另起条目——多仓库的 Demand 由制品冒烟里 lab 的 `dual-product` 与 `worktree` 两行在两个制品上经公共工具走完（`tests/tooling/lab/workflow-matrix.manual.ts`，第 1 档），场景链不收它是 D13 的精简；带真实提交的导入经公共工具走一遍在 K10 第 ⑦ 点。
- **D5** [高 / 风险] 〔部分｜1.5.0 之后｜—〕 Claude 投递路径依赖一段约 1,240 行、没有类型的 JS 字符串（tmux helper），它游离在静态 gate 之外，还复制了四份文件契约；测试用手写 JSON 和桩（计划阶段 1；状态：开放）（**2026-11-09 收敛：1.3.0 批 1**——两个助手从字符串资产改为受类型检查与 lint 的源文件，规则只写一份）（**已修 1.3.0 批 1，§13.238**：三段宿主脚本——tmux 助手、桌面助手、状态栏脚本——成为 `src/hosts/claude-code/assets/` 下受 `checkJs` 与 Biome 检查的 `.mjs`，两个助手共用的 75 个顶层声明进 `shared/` 的八个片段，由 `helpers:build` 装配成自包含脚本，`helpers:check` 进门；prompt 规则与内核之间有同向量的合同测试。**余项**，由后面改到它们的批次顺手收敛，不单独排期：① 两个助手里 12 个同名而实现不同的函数（`claudeBinary`、`parseArguments`、`unwrapIntent`、`assertPreparedCheckoutCwd`、`creationObservation`、`readLocator`、`commandPreflight`、`assertLocatorNotLive`、`assertExecution`、`commandLaunch`、`readPermitPrompt`、`main`）；② 状态栏脚本的有界读取与标签规整仍是它自己的一份；③ 测试仍用手写 JSON 与桩，助手读写的四份文件契约没有与内核 writer 共享类型）
  - 说明：落地是由 helper 去匹配另一个进程写的 hook 记录来判定的。kernel 只要改了文件名、字段、摘要规范化或布局，helper 测试照样全绿，因为测试自己造的是旧形状，而真实投递会永远停在 pending 或 unavailable。改动最频繁的运行时代码，恰恰是静态检查最少的。
  - 现场实例（2026-10-19，gate-log §13.182 F-L1-8）：助手按意图里的 `role` 选 MCP 许可规则，而 inspect 结果的 `launchIntent` 不带 `role`（只在顶层），助手测试的夹具却带着——测试全绿，真实开窗被拒 `intent-invalid/role`。修法把 `role` 加进公共意图（Schema 必填）并让助手回退到顶层；夹具从此按公共 Schema 校验。这正是本条"夹具自造旧形状"风险的第一个现场样本。
  - 证据：claude-code-tmux-asset.ts:79-1316 是 String.raw 形式的脚本，typecheck、Biome、knip 看到的只是一个字符串；hosts/ 本来也免于复杂度和格式检查；它是 2026-09-20 以来改动第二频繁的源文件（39 次提交中 8 次）；硬编码了布局（:95-98）、WakeflowConfig kind/version（:283）、'-user-prompt-submit-' 文件名（:1107）、sessionId/promptDigest 字段（:1112），sha256(prompt.trim())（:1122）复制了 kernel/prompt-digest.ts，但没有其长度和空值规则；window-bindings 路径定义了 4 次：window-runtime-paths.ts:24、hook-observer.ts:143、tmux-asset.ts:97、statusline-asset.ts:47；hook observer（827 行）用原生 node:fs 自己实现了工作区发现（:505-660）；claude-code-tmux-asset.test.ts:54-111 为 tmux/claude/git/ps 打桩，:269-303、:742-753 手写 locator、binding、hook JSON；没有测试把 helper 的 deliver 输出按 record-delivery-outcome request schema 校验；hook 观察记录和 locator 记录没有可移植 schema
  - 建议：把 helper 源码迁成真正的 .ts/.mjs 模块，参与类型检查和 lint，构建时再打包进产物；布局常量、文件名模式和摘要规则在构建时从 kernel/layout.ts 和 kernel/prompt-digest.ts 渲染出来。为 hook 观察和 locator 记录补可移植 schema。测试夹具改用 writeHostHookObservation 和 binding/locator store 生成。加一个契约测试，按 request schema 校验 helper 的 deliver/launch JSON。
  - 2026-12-07（1.4.12 D0）：去处：1.4.12 T0b。T0b 把助手的输出原样喂进工具，正是这一段字符串的测试缺口。去处由维护者 2026-12-07 定。
  - 2026-12-07（1.4.12 T0b，门日志 §13.360）：余项 ③ 做了一部分。hook 记录这一份契约：读记录的每个模块列进一张读取表，表里声明的每一处读取都要是真实观察器在那个宿主、那个绑定状态下会写的记录（`tests/entrypoints/wakeflow-hook-record-producibility.test.ts`）；三个夹具（窗口判断、投递、实现评审决定）与十一个测试文件改成经观察器写记录（`tests/support/observed-hook-record.ts`），观察器写不出的记录要带一句原因；没有改用夹具的测试文件里直接调内核写函数的还有 18 处，钉在一个只许下降的数上。助手的输出进公共工具这一段：接上的只有 `rebind` → 取代（tmux 与 desktop）和 tmux 的 `panes` → 查看（`tests/capabilities/endpoint/helper-observation-join.load.test.ts`）；两种传输上 `launch` 的输出 → 登记、`close`/`teardown` 的收尾文件 → 退役都没有接（Z11 当年就是从 `launch` → 登记这条路漏出去的；`rebind` 与 `launch` 经同一个函数 `creationObservation` 打印，那个形状有一半被看住），desktop 上把助手的 `sessions` 内联进查看被拒 `privacy-violation` 的那条断言也不在了（已发布的文字不走那条路，同 X42）。去处改为 1.5.0 之后：余项 ①② 与没接上的两段都不挡 1.5.0，`launch` → 登记在每个现场轮次里两种传输都真走一遍。
- **D6** [低 / 缺口] 〔已关闭｜§13.206〕 artifact smoke 只覆盖五个维护/观察动作，Demand 链从未在构建后的产物上运行（计划阶段 1；状态：开放）（**2026-11-09 收敛：关闭**——§13.206 起冒烟在两个制品上跑 lab 的 Demand 链）
  - 说明：剩下的风险是 src 与构建后 lib/ 在运行时路径上的差异：投递和 hook 用到的 import.meta.url 产物身份、经产物启动器触发的 UserPromptSubmit、物化出来的 helper。
  - 证据：smoke-plugin-artifacts.ts:25-37、:365-520：工具列表、fresh-initialize、reconcile、status/verify、pod create 预览、一次 SessionStart hook；场景测试直接调用 src，不经过产物的 mcp/server.mjs；验证者更正：src 没有动态 import，工具列表已经会加载整个静态模块闭包；dependency-closure 测试另有校验
  - 建议：增加一个模式：通过 stdio 对每个构建产物的 MCP server 和 hook 启动器跑投递到完成的一个子集；在 smoke 里用假 tmux 运行 helper 的 preflight 和 panes。
- **D7** [低 / 已现场触发] 〔已关闭｜§13.185〕 与时间相关的行为只用注入时钟验证：回调静默后的 rearm 从未在现场触发（计划阶段 1；状态：**已现场触发 2026-10-19，§13.185 L7**——Controller 会话退出、回调发不出；静默窗口内 rearm 被拒 `callback-pending`；窗口一过 rearm 第二代许可、Controller 自投回调、hook 记录落地、accept。约 1 万条记录的 soak 测试仍未做）（**2026-11-09 收敛：关闭**——§13.185 L7 现场触发；万条记录 soak 不再排期）
  - 说明：对永远到不了的回调，基于静默的 rearm 是唯一的恢复手段，但它在现实中从未触发过；一个月、8 个窗口使用量下 helper 线性扫描的延迟也是推算出来的。
  - 证据：scenario-acceptance.md card-06/wake-controller：10 分钟静默后重发、三次上限、重放，只在 result-review/service.test.ts:143 用注入时钟测试；helper 每次轮询都要线性扫描并解析所有 user-prompt-submit 和 session-start 记录（tmux-asset.ts:465-481、:1105-1115）
  - 建议：下一次现场里故意让一次回调静默超过 10 分钟，然后做一次 rearm；配合上面提到的约 1 万条记录的 soak 测试。
- **D8** [低 / 债务] 〔已关闭｜§13.169〕 所谓 20 个端到端场景其实是一条链式脚本，验收文档也没写明它们验证的是哪个宿主（计划阶段 1；状态：已解决 2026-10-14，§13.169：每个场景一个 `test()`，前序失败后续以 `skip` 标出被谁挡住；验收文档写明两个宿主组合、各自布局与宿主差异的断言归属。场景仍在同一工作区上顺序推进，共享 builder 只做到评审分支的 Demand 一级）
  - 说明：前面一个场景失败会连锁掩盖后面所有场景，单个场景无法独立运行或推理。读者和 CLAUDE.md 所说的“二十个端到端场景”都会让人以为两个宿主都覆盖了。
  - 证据：test.ts:431-2600 里有大量“scenario ordering: X must run first”的抛错；card-09 在 card-10 之后的工作区上运行，card-08 依赖 card-05；scenario-acceptance.md 第 1-10 行只说“经公开 MCP 工具端到端”，没有提到 Codex 组合
  - 建议：在验收文档中写明宿主；在代价不大的地方，用共享 builder 让场景各自准备前置条件。
  - 2026-12-07（1.4.12 D0）：更正：门里只剩 Claude Code desktop 一条链，32 个场景（`tests/scenarios/wakeflow-scenario-acceptance-claude-code-desktop.test.ts`）；Codex 与 tmux 两个组合在 1.4.2 离开门（D13）。本条的关闭不变。
- **D9** [低 / 债务] 〔已关闭｜§13.206〕 验证 gate 慢、对时序敏感，时长提示也陈旧（计划阶段 1；状态：部分，见 2026-10-21 后续）（**2026-11-09 收敛：关闭**——§13.204 / §13.206：运行器分道与门清理，整门约 18 分钟）
  - 说明：5 到 11 分钟、带已知时序敏感用例的 gate 会促使大家只跑聚焦测试，而 continue 缺陷这类跨切面回归正是这样漏过去的。时长文件只是调度提示，不影响正确性。
  - 证据（2026-10-09 更新）：tooling/testing/test-durations.json 测于 2026-10-04（04769897），279 个条目合计 3,396 秒；294 个测试文件中有 15 个没有条目（多为 §13.162–§13.164 新增的 tooling 测试）；最慢的文件：lab workflow 655 秒、场景验收 278 秒、result-review service 217 秒、mixed-failure remediation 132 秒、maintenance transaction 128 秒，前 15 个文件占 66%；§13.121 残留：机器负载高时连续三次超时，endpoint register/decommission 单个就要 31 秒。原记录：2026-09-18 版 224 个条目合计 1364 秒
  - 建议：刷新时长文件，拆分或加速最慢的几个文件，把 endpoint 和 lock 测试里的墙钟等待改成注入时钟或显式的更长超时，并标注哪些测试对负载敏感。
  - 2026-10-05 后续（§13.161）：运行器在 Node 没有发出总汇总、汇总文件数≠选中文件数或执行了零用例时按失败退出，子进程不再继承 NODE_TEST_CONTEXT；wf verify 的 gate 阶段外层预算改为 90 分钟，CI 作业 120 分钟、只取消被取代的 PR 运行。时序敏感本身（3 worker 下 lab 双产品实验与 shared latch 用例偶发超时）仍在。
  - 2026-10-14 后续（§13.169）：lab 的宿主×场景矩阵拆成 `workflow-codex.test.ts` 与 `workflow-claude-code.test.ts`，场景链同样拆成 `wakeflow-scenario-acceptance-codex.test.ts` 与 `-claude-code.test.ts`（链在 `.chain.ts`；两个 worker 可并行安排，单文件双宿主 832 秒的关键路径消失，耗时表随本批绿门刷新）；`operation-scope.test.ts` 的五份真实 fsync 夹具准备预算 60 → 180 秒（门里与两个 lab 文件同跑时超时，各测试的操作期限不变）；负载敏感用例带 `loadSensitive(t, reason)` 标签（lab 240 秒实验、读写许可真实读者与 latch、排他锁八方争用、tmux 脱离重启、运行器取消真实子进程），诊断里点名高于推荐并发 2 的 `WAKEFLOW_TEST_CONCURRENCY`，`WAKEFLOW_TEST_SKIP_LOAD_SENSITIVE=1` 只给开发机；CI 加 `handoff` 作业。latch/锁等待的时钟注入未做（`waitForRetry` 仍是墙钟）。
  - 2026-10-09（§13.165）：`wf handoff` 新增耗时表覆盖检查；本批完整门后以 `wf timings apply` 把耗时表刷新为 294 条、合计 2,787 秒。同批在外部负载（均值 11–12）下 endpoint 的 register/decommission 用例 60 秒超时、test-recording 的取消用例读到半写记录，单独重跑通过——时序敏感的证据又添两条，归批次 5。
  - 2026-10-21 后续（§13.204，用户追加需求：完整门每次 20 到 30 分钟，要求优化）：运行器分道——两个场景链文件与带 `loadSensitive` 标签的文件各以 2 worker 立即开始，其余文件等隔离道结束后用剩余预算；标签文件按静态导入闭包识别（`testSourcesDependingOn`），hook 观察的三条大目录测试与 permission-mode 的两条 fresh 初始化测试补上标签（8 worker 下曾超时）；`assets/agent-text/` 的改动经声明的资源边选中制品测试而不是整门；`impact report` 的建议命令只在第 2 级列整门。8 CPU 上整门从单道 2 worker 的约 36 分钟（run-g8SYkE，2134 秒测试阶段）降到约 18 分钟（run-2t0hxo，1528 项）。实测分道：链 601/589 秒，隔离道 1170 秒之和两 worker 约 590 秒，其余道 2825 秒之和 6 worker 约 470 秒，墙钟 ≈ 600 + 470 秒。 2026-10-22 分析（计划 §1–2，§13.205）：门的六级构成与最重文件已量；并发下的 fsync 排队是 1–3 级耗时的第一来源（Codex 链单独跑 319 秒、把 `FileHandle.sync()` 换成空操作后 289 秒、门里与三个进程同跑 589 秒、旧 2 worker 门两链互跑 668 秒；8858 次 sync），lab 矩阵 644 秒与链重叠且占住隔离道；设计 D1 一次性耐久性进 2–3 级（测试支持模块包装 `RootedDirectory.open`，不改生产字节）、D2 lab 的 dual-product/worktree 四个实验归 `smoke:artifacts`、D3 `.load.test.ts` 后缀与混合文件拆分、D4 重文件拆分与基线复制、D6 `wf test levels`、D7 道再平衡；预期整门约 10 分钟；测试开发标准已建（`docs/standards/testing-standard.md`）。T1+T2 已执行（§13.206，run-9xr332）：整门 18.2 → 14.2 分钟；机器是 M1 四性能核加四效率核，其余道在 8 进程下 CPU 受限，D1 对链一成、对 lab 实验一半，D2 是大头；T3（D4、D7）的三个量化选项见计划 §2.2。下一步杠杆（等门时长再成为问题时再动）：隔离道并发 2 → 3，或链与隔离文件合成一条 4 worker 重道、其余道用全预算（约省 2 分钟）。未做：场景链拆分（phase 1 的下限是链各约 10 分钟，要先有工作区快照）、重服务测试的夹具模板克隆（result-review service 303 秒、observation service 164 秒）、latch/锁等待的时钟注入。
  - 2026-10-22 后续（§13.210）：1.2 批 B+C 的门跑在与用户交互会话共用的机器上（外部约 4 个核），8 worker 下中位放慢 1.87 倍、p90 3.1 倍，六条重用例被 120/240 秒预算取消而单独重跑 19/19 通过；这些用例在安静机器上已用掉预算的 40–60%，D4 的拆分同时是对外部负载的余量。同批以预算 6 重跑作为"预算 = 性能核数"的数据点。
  - 2026-10-26 后续（§13.212，D4 第一步）：最重的 `result-review/service.test.ts`（门内 448 秒）按合同拆成导入与回调、实现评审与检视、测试评审三份加共用夹具，只拆不改断言；三份门内折算约 156 / 151 / 140 秒，仍高于 2 级 90 秒的门内预算，D4 后续继续拆；图谱子项目 `maps/07`、`maps/10` 的 `testPaths` 仍引用旧文件名，下次刷新图谱时更新。耗时表删掉已不存在的旧条目后由绿门刷新。
- **D10** [低 / 风险] 〔已关闭｜§13.166〕 测试会继承开发者的全局和系统 git 配置（计划阶段 1；状态：已修（§13.166 批次 1）：测试运行器给每个测试子进程注入隔离的 git 环境（GIT_CONFIG_GLOBAL=/dev/null、GIT_CONFIG_NOSYSTEM=1、init.defaultBranch=main、夹具身份、无终端提示）；tests/support 新增 git-fixture、temp-root、write-tree、fake-cli 四个共享夹具，五个 git 助手副本、handoff 与 mcp call 的根夹具、tmux 桩改用共享实现；两个保留原始 stdout 的 git 助手与 148 处 mkdtemp 归批次 5）
  - 说明：在全局开启 commit.gpgsign 或 core.hooksPath 的机器上，临时仓库的提交会失败或弹出提示，pod 和场景测试会因与 Wakeflow 无关的原因失败，也会挡住以后接入 CI。
  - 证据：9 个测试文件设置了 GIT_AUTHOR_* 和 GIT_COMMITTER_*，但没有设置 GIT_CONFIG_GLOBAL/GIT_CONFIG_NOSYSTEM（例如 pod/service.test.ts:44、scenario test:2561）；只有 check-release-consistency.test.ts:54-55 和 tmux asset 测试做了隔离
  - 建议：集中一个测试用的 git 环境 helper（GIT_CONFIG_GLOBAL=/dev/null、GIT_CONFIG_NOSYSTEM=1、作者和提交者身份），所有需要 spawn git 的测试都用它。
- **D11** [低 / 噪音] 〔已关闭｜§13.225〕 新增或移除 pod 的配置事务让 main pod 的全部窗口显示 `launchIntent: drifted`（计划阶段 2；§13.185 观察 A）。成因：`intentDigest` 的基底含整份配置的 `configDigest`。已修 T1 §13.225：摘要改覆盖窗口自身基底加 `{hosts, storage.ledgerRoot}` 的规范摘要（两宿主渲染器只读这些），`configDigest` 字段仍在意图里、launch-set 摘要不变；此前登记的窗口会显示一次 `drifted` 直到下次 replace（仅信息，无门比较它）。状态：已修。
  - 说明：意图摘要把整份配置的变化都算了进去，而这些窗口的参数、启动目录、tmux 名称都没变；没有门因此失败，但 Design 与 Controller 都把它当成需要处理的事反复提及。
  - 建议：意图摘要只覆盖该窗口自己的启动参数与根，或在 status 里把"仅摘要变化"与"参数变化"分开标注。
- **D12** [中 / 缺口] 〔已关闭｜并入 H7〕 相对 `file:` 依赖在 `<repo>/.claude/worktrees/<name>` 布局下解析不到（计划阶段 2；状态：开放，§13.185 观察 B）（**2026-11-09 收敛并裁决**：1.3.0 批 4 写明限制并在创建 pod 时提醒；重新设计放 1.4）（**已做 1.3.0 批 4，§13.241**：`wakeflow_pod` 的 create 预览读每个仓库根的 `package.json`，四个依赖表里以相对路径指向仓库之外的（`file:../X`、`link:`、`portal:`、裸 `../X`）在结果的 `advisories` 里点名仓库与至多八个依赖名（`relative-path-dependency`），不拦、不改计划摘要；Controller 参考与 pod 命令写明这条限制并要求先读给用户。**余项**：只看根清单的 npm 依赖表，别的生态（Cargo、Go、Python 的相对路径依赖）与 workspace 子包不查；检出位置不可配置，重新设计在 1.4）（**1.4.3，§13.285**：正式工作区的五个产品仓库里三个带 `file:../X` 的相对依赖，在现在的检出位置是断的；镜像布局的设计见[三份设计结论](../reviews/2026-11-25-1.4.3-design-conclusions.md)第 3 节；**用户 2026-11-25 同意，单独成一版**）
  - 说明：AlembicAgent 的 `@alembic/core` 指向 `../AlembicCore`，在 worktree 里成了悬空链接，仓库自带的 `npm run test` 跑不起来；实现窗口只能用仓库外的临时别名验证。pod 文本没有提醒这类依赖，worktree 位置也不可配置。
  - 建议：pod 文本写明相对路径依赖在 worktree 里的解析方式；评估把 pod 的 worktree 放到与主检出并列的目录（保持 `../X` 关系），或在创建 pod 时对 `file:` 依赖发出预警。
  - 2026-12-07（1.4.12 D0）：已关闭，并入 H7：相对路径依赖的事随 pod 的重新设计。

- **D13** [高 / 债务] 〔已关闭｜§13.279〕 验证拖慢了周期：完整门 25 分钟、平铺全跑，门外的全量扫点每次 22 分钟（状态：排进 1.4.2 并作为第一项，用户 2026-11-23："可以，按这个顺序开始"；第一刀、规则与沙盒门已做（§13.276），第二刀已做（§13.279）。此前用户 2026-11-22："可以这样做，先记录下来，安排到 1.4 后续版本"）
  - 事实（run-wH8vZg，2026-11-22）：406 个文件、2,156 条测试，累计 120.6 分钟，墙钟 25 分钟（CLAUDE.md 写的"约 18 分钟"已过时）；测试 13.9 万行，源码 15.2 万行。累计时间里场景链三条 27.8 分钟（同一份脚本按宿主各跑一遍）、崩溃扫点 14.7 分钟、崩溃恢复与并发的定向测试 20.6 分钟、功能路径的重测试 44.0 分钟、维护者工具的测试 7.6 分钟，其余 269 个便宜的文件合计 3.6 分钟。按测试名粗分，约一半讲的是失败与防御路径。段 1b 收口那天约 4.4 小时在跑验证，其中全量扫点 6 次共 143 分钟；同一类"门通过之后交接清单查出编译产物里的行尾空白、凭据作废、重跑"已是第三次（§13.121、§13.241、§13.275）。
  - 用户定的三条原则：只删不加，不增加机制与复杂度；完整门是重要事项，尽量少跑、检查前置，不许因为一行空白之类的改动整门重跑；验证在独立的空间里跑，不阻塞开发。
  - 第一刀（整类删除）：三条场景链留一条（建议留 Claude Code 桌面那条，待定）；崩溃扫点全部，连同工具、自测与显式表（这几天的结论留在 gate-log 里作一次性审计）；lab 的 4 个真实进程测试（与制品冒烟重复）。合计去掉约 37 分钟累计时间，门的墙钟估计到 16 分钟左右。代价：不再有"每一步被杀都治得好"的自动证明，崩溃恢复只靠定向测试；另外两个宿主或传输只靠各自的便宜测试与冒烟。
  - 第二刀（逐切片）：能力层测试 76 个文件约 65 分钟，按切片列出要删的给用户看过再删，目标砍掉一半，门到 10 分钟左右。
  - 规则（写进 CLAUDE.md）：完整门只在推送或发布前跑，一个阶段最多一次；跑门之前树停手，交接清单、重建、`git diff --check` 与改到的测试先全绿；门通过之后只改注释、空白、文档、文字的改动不重跑门，补快速检查与交接清单并在 gate-log 写明。门启动时先过一遍交接清单（接线，待定）。
  - 沙盒：门不在开发工作树里跑；对一个提交，在独立的副本里后台跑，凭据对应提交号。用本地独立检出（`git worktree` 加写时复制的依赖），远端 `verify.yml` 照旧管推送。
  - 第一刀已做（2026-11-23，`dev/1.4.2`）：场景链留 Claude Code 桌面那条，删掉 Codex 与 tmux 两条的登记文件（链脚本里那两个组合的分支还在，没有清）；7 个扫点文件、5 个支撑文件与 2 个自测全删，故障套件里 `storage-sweep` 一组去掉、三个锁残留组合文件并进 `locks`；lab 的 4 个真实进程测试删掉（其中两个是各宿主的 `single-product`，它不再有地方跑；另两个测的是 lab 工具自己）。共 20 个文件、5,731 行，耗时表去掉 15 条，剩 391 个文件、累计 83.9 分钟（原 120.6）。CLAUDE.md 与 AGENTS.md 的验证一节按上面的规则改了；门启动时先过交接清单的接线没有做，只靠规则。
  - 第二刀已做（2026-11-23；用户："可以，按你的建议做，第一类也删"）：读路径那一项之后能力层测试的累计时间已经从约 65 分钟降到 29.7 分钟、完整门不到 10 分钟，所以这一刀不再为时间，只删守着伪需求的 21 条：掉电顺序 9 条（"同步丢了"与"沿用之前先落盘"的顺序用例；规则还在代码里，登记表 `sync-before-reuse-registry.test.ts` 仍列着调用点，但没有测试再钉先后）；损坏输入扫描 1 条；容量上限 4 条；权限位被改乱之后的收敛 2 条；混合失败分类的四个变体留一个、删 3 条；1.4.0 留下的残根 2 条。删测试不删代码。两个文件整个删掉（`evidence/service.load.test.ts`、`workspace/private-mode-reconcile.test.ts`）。
  - 2026-12-07（1.4.12 D0）：已关闭（§13.279）。1.4.2 的验证瘦身做完（§13.276、§13.279、§13.280）。上文“链脚本里那两个组合的分支还在”已不成立：`tests/scenarios/wakeflow-scenario-acceptance.chain.ts` 写明按宿主、按传输分叉的路已一并删掉。
- **D14** [中 / 缺口] 〔已关闭｜cfda2837〕 本机的整门可以跑在与仓库钉住的不同的 Node 上，没有任何东西拦（2026-11-29，§13.320）
  - 事实：`.nvmrc` 与 `verify.yml` 钉的是 24.19.0，`engines` 是 `>=24.19.0 <25`；这台机器的默认是更新的 24.x。1.4.5 的整门在 24.22.2 上是绿的，远端在同一个提交上 7 条失败——`fs.cp` 在两个小版本上对目录权限位的处理不同，一份夹具踩到了。版本号写在四处（`.nvmrc` 一处，工作流里三处）。
  - 状态：已关闭（2026-11-29，`cfda2837`，1.4.6 第 4 批）。`.nvmrc` 是版本号唯一写下的地方，工作流的三个作业读它；`wf verify gate` 与 `gate:sandbox` 在别的版本上拒绝启动（`node-not-pinned-version`，退出码 2，什么都不建），显式开关是 `WAKEFLOW_ALLOW_UNPINNED_NODE=1`；`quick` 与 `artifact` 只在摘要里说明；`wf handoff` 多两项（正在运行的 Node 与 `.nvmrc`、`npm audit`）；工作流在 `dev/**` 的推送上也跑。在 24.22.3 上两个门都以退出码 2 拒绝，核对过。没有在远端跑过：工作流的改动只做了语法与形状的检查。
  - 余项：运行时下限（24.19.0）与钉住的版本分开之后远端要跑两个版本，在第 5 批。
  - 2026-12-07（1.4.12 D0）：余项已做：远端在运行时范围 24 那一段的下界 24.22.3 上另跑一条门（`.github/workflows/verify.yml`）。
- **D15** [低 / 待决] 〔已关闭｜95371714〕 Node 的大版本：26 已是当前的长期支持版，运行时的范围写死在 `<25`（2026-11-29，使用者问到）
  - 事实：Node 24 已进入维护期，安全修复到 2028-04-30；Node 26 自 2026-10-28 起是 Active LTS。制品的 `package.json` 与 hook 启动器按 `>=24.19.0 <25` 检查，范围外的 Node 只打一行 `node-version` 就退出，所以机器先换到 26 的话 hook 不再记录、投递不会落地。没有在 26 上跑过任何东西。
  - 状态：使用者 2026-11-29 裁决：Wakeflow 最后要用 Node 26。1.4.6 第 5 批在 26 上试跑；干净就把开发与门钉到 26、运行时同时接受 24 与 26、远端多跑一条 24 下限的门，下一版去掉 24。此前的建议（留作记录）：建议的次序：先并排装一个 26、在沙箱里跑一遍整门看坏在哪里；过渡版本把范围放宽到两个大版本、远端两个都跑；机器换到 26；之后的版本再去掉 24。
  - 试验（2026-11-29，1.4.6 第 5 批）：在一次性检出里用 Node 26.13.1 跑了一遍整门（沙箱门，带显式开关，8 个工作进程）。测试之前的六个静态阶段全绿；测试 2,196 条，2,170 过，26 不过，分布在 11 个文件；`schema:check`、`helpers:check`、`refusals:check` 因为链在测试处断了没有轮到，单独在 26 上跑，三项都过；`build:check` 是预期中的制品漂移。
  - 26 条里 25 条只是范围把 26 拒了：21 条起的是已提交制品的 MCP 入口或 hook 入口，2 条是助手脚本 preflight 的 `supported: false`，2 条是发布检查的 `wakeflow-release-node`。
  - 1 条是真的不兼容，在测试里不在产品里：`demand-event-sourcing-golden-replay.test.ts` 打开 `RootedDirectory` 不关，句柄留给垃圾回收去关。Node 24 上这是 DEP0137 的告警（此前三次整门的日志里都有，也只有这一个文件），26 上成了错误。在试验检出里补上关闭之后，26 上连跑 3 次都过。`src/` 里每个打开句柄的文件都有关闭的路径（静态清点，不是证明）。
  - 范围放开之后（只在试验检出里改）：新构建的候选制品在 26 上跑通冒烟；`npm ci` 在 26 上装出的依赖树与 24 上逐字节相同。没有验证：那 21 条起已提交制品的测试在放开范围之后的结果（要先重建制品）；原生宿主在 26 上的实机会话。
  - 第 5 批前一半（已提交）：钉住的版本先到 24.22.3，远端另有一条在下限 24.19.0 上跑门。后一半（在做）：修那一个测试；范围从一段变两段（24 的下限不变，加上 26 的一段）；`.nvmrc` 与 `packageManager` 一起移到 26；重建之后在 26 上过整门。
  - 排期：1.4.7 第 1 批去掉 24（使用者 2026-11-30 同意的后续版本计划）。
  - 下一版去掉 24 时要动的：范围回到一段，两个解析器与入口守卫去掉第二段，README、agent 文本与 ADR 的补记跟着改；工作流去掉下限那一条、矩阵的 node 格、开关那一行与把字面量绑到范围上的测试；`@types/node` 24 到 26，`target` 与 `lib` 抬到 26 支持的；26 的下限上可以做的：用 Temporal 取代手写的日历校验，测试支撑里绕开 24.19 上 `fs.cp` 行为的目录权限辅助函数可以删。
  - 2026-12-07（1.4.12 D0）：上面“去掉 24”的那一步没有做：E6 的裁决把 24 那一段留到 Codex 应用自己带 26 为止，根 `package.json` 的范围仍是 `>=24.22.3 <25 || >=26.13.1 <27`。本条要定的大版本已定（开发与门钉在 26），关闭依据是 `95371714`；去掉 24 的事在 E6。
- **D16** [中 / 缺口] 〔部分｜等真实发生｜—〕 测量清单里有十几项没有方法，数据已经在盘上（2026-12-01，[骨架与测量](./backbone-and-measurements.md) 第 5、7 节）
  - 事实：下一步的遵循率、同一前沿重复、返工在各目标上的分布、落地质量、各阶段停留、验收与目标自己的结论相反的次数、跨 Demand 的判断汇总、各窗口的压缩次数等都没有工具；真实使用的数据只有一条 Demand。使用报告还不读 1.4.10 起记下的 pod 位置。
  - 排期（使用者 2026-12-01 同意）：维护者工具分五步建——跨归档的汇总、下一步的遵循率、工作区的普查、使用报告读 pod 位置、一条命令出整张表。工具读归档只走运行时已有的严格读法（见 L34）。"观察中"的各项以 5 条真实 Demand 为下结论的条件，另有写明的除外。
  - 2026-12-02（1.4.10）：前两步与第四步已建——`wf metrics demands`、`wf metrics next`、使用报告读 pod 位置（`maintainer-tools.md` 第 31 至 33 节）；在 9 个一次性工作区的 54 份归档上读过一遍，数记在清单里。工作区的普查与"一条命令出整张表"还没做；真实账本还没读。
  - 2026-12-02（1.4.11 T1）：第三步与第五步已建——`wf metrics census`（B4、E5、F7、F9、F11；F8 不量，原因写在 `maintainer-tools.md` 第 34 节）与 `wf metrics table`（清单第 5 节的 58 行按次序，算不出的写明为什么；第 6 节没有生成，第 35 节）。`wf metrics demands` 多了 Test 半边与 Design/Test 设计第 7 节的两项（C1–C4 各一行、新的 C6 行）。五步都建了；在两个一次性测试工作区上跑过一遍，数记在清单里。真实账本与正式工作区还没读：C 组、D 组的"5 条真实 Demand"与 F 组"用过的工作区量一次"的条件都还没到。
  - 2026-12-13（[1.4.13 的计划](../reviews/2026-12-13-1.4.13-plan.md)第 1 节，使用者同日裁决）：去处由“1.5.0 之后”改为“等真实发生”。五步工具都已建；余下的是在真实账本上读，以及“观察中”各项以 5 条真实 Demand 下结论。路线 2026-12-08 的移动表二已定为从第一条真实 Demand 起计、结论归到条件满足时开着的版本，标记当时没有跟上。
- **D17** [低 / 缺陷] 〔已关闭｜§13.340〕 记分板对"继续过的 Demand"量短了全程时间，"一次通过"有两种算法（2026-12-02，新旧两种读法在 54 份测试归档上的对照）
  - 事实：`measureArchivedDemandOutcome` 停在第一次完成上，继续之后再完成的 Demand 只量到第一次（一例：889 秒对 3,882 秒）。"一次通过"旧算法是"第一个决定就是接受"（72 个里 58），新命令另给"第一份结果被接受"（60）：差的是先搁置或上报、同一份结果随后被接受的目标。其余几项（目标工作时间、评审时间）两种读法逐项相同。
  - 排期：1.4.11 合并归档读法时（L34）让记分板改用严格读出的历史，并在两种"一次通过"里定一个写进清单。
  - 状态：已关闭（2026-12-02，1.4.11 T1）。`wf metrics usage`（第 1、3、4 行与 `--scoreboard`）不再自己读事件：归档经一份制品的运行时严格读出（`tooling/metrics/archive-outcome.ts`），与 `wf metrics demands` 从同一次走读取数（`archive-walk.ts`），`measureArchivedDemandOutcome` 删掉。终态是归档清单记的终态事件（续接过的取最后一次完成）；"一次通过"只有一个定义——接受的那份结果就是这个目标的第一份结果（分母是有结果的目标），写进了清单 C1；旧的"第一个决定就是接受"在用量报告里只在第 3 行的第二行照它的意思印出（`wf metrics demands` 与 `wf metrics table` 的 C1 也照它的意思印出它）。`--scoreboard` 的"accepted on their first result"此前名字对、算的是旧数，现在两者一致。用量报告随之要一份制品（`--candidate`，缺省是提交的 Claude Code 制品；没有 Ledger 时不加载），严格读不出的归档计数并在 `Sources` 下说出来；`--scoreboard` 对这样的 Demand 说归档读不出并给出原因（状态 `archive unreadable`），第 14 行与 `--scoreboard` 的完成数不把它们算进去也不当作零（独立复审 M1）。测试：`archive-outcome.test.ts`（续接过的 Demand、两种"一次通过"），`usage-metrics.test.ts` 的固定数随之挪动（文件头写明），`archive-metrics.load.test.ts` 核对 lab 归档上用量报告与 demands 逐项相同；制品冒烟的 lab 矩阵（两份制品五个实验）也经运行时读各自的归档。`metrics archive --dir`（一个修订目录的手写字节与两段时长）仍是宽松读法，没有动。
- **D18** [中 / 缺口] 〔开放｜1.4.13 工具｜—〕 现场一轮的判定还读不了驱动者存下的工具结果（2026-12-03，1.4.11 T2，维护者的决定第 1 条）
  - 事实：`wf live check`（`maintainer-tools.md` 第 36 节）这一版只判记录与驱动者陈述。要 Wakeflow 工具结果的断言——`status` 点名的窗口与 `next.owner`、查看的 `judgment.condition/action`、`launchValues.*.source`、预览有没有截断、助手印出的续跑那一句的语言与来源——写成 `saved`，回执一律"未观察：要存下的工具结果，本版不支持"，同一行里对记录的断言照判。tmux 一轮里 3 行、走查里 1 行带这样的断言。
  - 2026-12-05（T2 评审 S8）：原来记在这里的另一处缺口——判定与 `wf metrics` 从制品按路径加载运行时的模块，这些模块变了，影响选择选不中读它们的测试（RC-17）——已补上：`tooling/testing/impacted-tests.ts` 有一条从 `plugins/claude-code-wakeflow/lib/` 出发的资源边，选中两个加载器（`tooling/live/round-runtime.ts`、`tooling/metrics/archive-runtime.ts`）的导入者。
  - 排期：1.4.12 建 `saved`（设计说明第 2 节末：只读封闭的成员清单，按制品里生成的 Schema 常量与运行时校验器认，再找一条佐证记录——同工具同操作、3 秒内的用量行，或摘要相同的推一句/提示记录——找不到写"未佐证"，一律是导入的、未核实的观察）。
  - 2026-12-07（1.4.12 D0）：去处：1.4.13，而且只在 R 批之后回执里仍有靠驱动者陈述的行时才建（路线图第 4 节）。上面“1.4.12 建”是当时的话。
  - 2026-12-07（1.4.12 批 R 落地，提交 `b093ea86`，门日志 §13.367）：关于 inspect 的判断、关于一个结果显示的 `next` 的行，现在可以写成 `calls` 断言，不必由驱动者陈述；`saved` 仍一律未观察。按槽筛的 `calls` 在配置里有窗口共用这个槽时答未观察，判这样的窗口仍要驱动者陈述。1.4.13 是否建 `saved`：只在 1.4.12 收尾那一轮的回执里仍有行要的不止这四个抄来的成员时才建。
- **D19** [中 / 做法，1.4.11 的 tmux 一轮] 〔已关闭｜§13.381〕 一轮文件自己的设计挡住了它要看的行：产品窗口不在 auto 模式时，不批准权限的驱动者走不完任何一次派发（2026-12-06）
  - 事实：`tmux-1.4.11` 第 3 行把配置的权限模式改成 acceptEdits 并保持到末行，第 1、2 行让一个产品窗口留在手动模式。之后每一次派发都停在权限确认上（读插件的技能文件、git、改文件，见 F12 的补记），驱动者按规矩拒绝并取消。第 12、13 行因此不过，第 17、18 行的推理强度读不到（强度只在 `stop` 记录上，停在提问上的一轮不写它）；按时间线粗估 30 至 40 分钟。评审时没有人问过“这一行要的那一次派发，在它所处的模式下走得完吗”。
  - 另外几行的期望本身不对：第 7 行断言宿主不会结束绑定的会话（它会，H27 的补记），第 19 行断言登记簿的一条推断（不成立，L32 的补记），第 18 行要每个窗口不问就回来（产品承诺的是 Controller 与 Design 窗口，产品与 Test 窗口在有活到达时回来）；第 16 行在第二个窗口上通过（Y31）。
  - 处置（第 T3 批）：改这五行；需要重新驱动的几行另成一份补跑的短轮，产品窗口在 auto 模式；文件头写明两条——要走完派发的行在 auto 模式下跑，同一个原因接连挡住两行就停下交回。之后的做法：验证用的窗口与驱动者用 `high`（K30）；开始之前把所有角色的强度与权限模式配好并记下；项目记忆前后比对（K26）。
  - 状态：T3 关闭行文件的部分；“一行的前提在它所处的模式下成立吗”进评审清单的事留给 1.4.12 的 T 批。
  - 2026-12-07（1.4.12 D0）：去处：1.4.12 W（维护者 2026-12-07）：行文件的问题归跑现场一轮的那一批。
  - 2026-12-12（1.4.12 W，§13.381）：那一问进了写行文件的清单（`docs/references/maintainer-tools.md` 第 36 节“写一轮文件时”第 1 条）。这一版又遇到一次同类的：tmux 一轮第 2 行靠 `sleep 90 && …` 让产品窗口忙着，宿主不让前台 `sleep` 后面接命令，窗口没有忙起来，那一行差一条断言，补测一轮补上。清单因此写成“靠宿主行为的布置，准备时先在宿主上试一次”。
- **D20** [低 / 做法，1.4.11 的真实环境走查] 〔已关闭｜§13.381〕 走查的行文件有两处与现场不合（2026-12-06）
  - 事实：① 行文件安排使用者给一个错的数、等它在测试步骤上失败再走出路，没有料到 Design 在写任何东西之前就对着代码数出来并问（37 秒）。驱动者没有这一问的选择，停下交回；维护者定了第三种选择（照使用者说的数写）。② 第 4 行的回答是事先写好的一句（“换合同”），实际出现的却是 Controller 自己写的三个选项；陈述 `answered-as-user` 只能答否，哪些是产品的问题、哪些是走查自己造成的，分不干净（H23 的补记）。③ 第 1 行又一次只差一项保存的工具结果（D18）。
  - 处置：下一次走查的行文件写明 Design 问到错值时使用者怎么答；使用者的回答对着实际出现的问题给，行文件只给意图（要换合同），不给原话。
  - 状态：开放，1.4.12 的 T 批，与 D19 留下的那一条一起。
  - 2026-12-07（1.4.12 D0）：去处：1.4.12 W（维护者 2026-12-07）：行文件的问题归跑现场一轮的那一批。
  - 2026-12-12（1.4.12 W，§13.381）：两条处置在这一版的走查里照做了，都起了作用：Design 动笔之前就问到了错的数，驱动者照写好的话答（保留），没有停下；第 4 行的回答只给意图，对着 Controller 实际给出的两个选项答，记下的是 `replace-test-contract`，陈述答“是”。走查另有一处自己造成的不合：使用者的一句“服务不算前置条件”被 Design 写成“不可达就记未满足、接着跑”，Test 因此没有记阻塞，后三行按次序写的几条断言落空；写进清单第 3、4 条。
- **D21** [低 / 做法，1.4.11 的 desktop 一轮] 〔已关闭｜§13.382〕 desktop 一轮的行文件有四处与现场不合（2026-12-07，门日志 §13.354）
  - 事实：① 更新之后重读的那一行，陈述写的是“第一次 status 之前重读技能”，而技能自己要求每一轮从 status 开始；现场是 status 之后 4 秒重新加载技能、第一次写之前读完要用的参考，陈述只能答否。② 同一行里使用者的一句“请继续”让 Controller 在那一轮把下一行的事（认下被清空的窗口）先做了，下一行只好另起一段重走。③ 持有工作时被清空的那一行断言整段里绑定不变、`replace` 为零；取消 Demand 与随后的认下（正确的行为）是 Controller 的同一轮，标记放不进一轮中间，两条断言在正确的行为上不过。④ 重开的那一行断言重开之后的强度是配置的，desktop 上不成立（X40），断言本身错了；“换一个模型”的一半在统一用同一个模型的测试环境里观察不了。另：使用者没有找到 app 里恢复归档会话的入口，两次恢复由维护会话用会话工具代做。
  - 处置：下一份 desktop 行文件——那句陈述改成“第一次写之前”；准备用的话不带“继续”；持有工作被清空的那一行以 Demand 的取消为界（检查器能按事件在一轮中间截段，或拆成两行）；强度的断言按传输写；写明归档的会话在 app 里从哪里恢复。
  - 状态：开放，1.4.12 的 T 批，与 D19、D20 留下的一起。
  - 2026-12-07（1.4.12 D0）：去处：1.4.12 W（维护者 2026-12-07）：行文件的问题归跑现场一轮的那一批。
  - 2026-12-13（1.4.12 W 的 desktop 一轮，§13.382）：关闭。四处与归档列表那一条，都在这一轮的行文件里照做了或在现场落定：① 那句陈述写成“第一次写之前，允许先读 status”；② 准备用的话都不带“继续”（文件头写明一条准备的消息一个动作）；③ 持有工作与没有工作的被清空窗口分成两行，第 5 行的标记放在使用者回答之前，③ 说的两条断言这次都成立（第 4 行绑定不变、`replace` 为零，第 5 行取消之后换绑）；④ 没有哪条断言说重开之后的强度是配置的（第 6 行只断言重开之前的取值与带过去的权限模式）；⑤ 维护会话照宿主的文档告诉使用者 app 在哪里列出已归档的会话（会话列表的分组与排序图标，“View all”，“Your library”页面的“Code”标签，下拉选“Archived”），使用者一下就找到了，这一轮要手做的归档与恢复都由使用者自己做。这一轮的行文件自己留下的写法问题另记 D29，发货文字里那一句见 I28。
- **D22** [低 / 缺口，1.4.11 T2 评审的决定 M1，此前没有登记] 〔已关闭｜§13.368〕 hook 记录超过读取上限的工作区上，现场判定只能答未观察（2026-12-07，1.4.12 D0 登记）
  - 事实：内核的读取器最多返回 16,384 条记录（`src/kernel/hook-observations.ts` 的 `HOST_HOOK_RECORDS_MAXIMUM`），超出时留下文件名最早的那些。`wf live check` 从开始标记之前 24 小时读起，让这一轮自己的记录在读到的范围里；超过上限仍算没读全，一条没读到的记录能改变的判决为未观察（`docs/references/maintainer-tools.md` 的判定一节）。落地的两条规则读全部记录与全部提示记录，有一个超过上限就是没读全。
  - 由来：T2 评审的决定 M1（`docs/reviews/2026-12-02-1.4.11-working-notes/t2-review-decisions.md`）要求内核不接受判定可传的范围时不改 `src`，写明并在 D 节登记、排 1.4.12；当时没有登记。
  - 方向：内核的读取器已经接受 `since`（`src/kernel/hook-observations.ts` 的过滤），`wf live check` 也传了（`tooling/live/round-facts.ts`）。没传的是落地的两条规则用的那两次读取：`tooling/metrics/workspace-census.ts` 的 `readHostHooks` 不带范围读全部记录与全部提示记录，`tooling/live/round-predicates.ts` 用它判落地。把 `since` 传给这两次读取。
  - 排期：1.4.12 的工具道（维护者 2026-12-07）；只动维护者工具，层记 `—`。本条是 B3 在维护者工具上的一面：B3 的跨保留期策略只在工作区接近读取上限时才要，今天的工作区离上限很远（正式工作区 2026-11-23 是 112 条记录，见 B15）。
  - 状态：已关闭（2026-12-07，1.4.12 工具线，提交 `f12ab446`，门日志 §13.368）。`wf live check` 的落地两条规则从这一轮读 hook 记录的起点读（开始标记之前 24 小时；`tooling/live/round-facts.ts` 把它传给 `tooling/metrics/workspace-census.ts` 的 `readHostHooks` 的两次读取），内核的上限与 `complete` 因此只算这个范围里的记录（内核不变）；普查照旧读保留期里的一切。`tests/tooling/live/round-landing-range.load.test.ts` 钉住：比起点早的提示记录多过上限、这一轮自己的只有几条时落地照判，撤掉改动时两条都答未观察。没有在真实的一轮里跑过。
- **D23** [低 / 待裁决，维护者工具，§13.163] 〔开放｜搁置｜—〕 `wf claude turn/read`（粘贴提示、等待回合、读会话记录）从 §13.163 起没有裁决，此前没有登记（2026-12-07，1.4.12 D0 登记）
  - 事实：发货助手的 `deliver` 只接受 Wakeflow 投递许可，不能粘任意文本；另造一套 tmux 驱动与“不重建第二个 tmux 管理器”冲突。§13.163 列了两个方案：给助手加一条只给维护者用的 `type` 子命令，或把会话 scratchpad 里的脚本固化进 `tests/support/`。`docs/references/maintainer-tools.md` 第 22 节写着待裁决。此后的现场一轮由驱动 agent 按行文件直接读写 tmux 窗格，没有用到这条命令。
  - 排期：没有哪一版的主题收它，先搁置；要么裁决一个方案，要么按“现场一轮直接读写窗格”关闭。
- **D24** [低 / 测试，场景链] 〔开放｜1.4.14｜—〕 场景链的一条摘要字符串还写着 `hosts.codex model preference applied`（2026-12-07，1.4.12 D0 登记）
  - 事实：`tests/scenarios/wakeflow-scenario-acceptance.chain.ts` 里 reconfigure 那一步的摘要写死 `hosts.codex`；链从 1.4.2 起只跑 Claude Code 桌面组合，应用的是驱动的宿主给的启动偏好（`context.driver.launchPreference`）。断言没错，只是摘要的文字过时。
  - 排期：1.4.14 的整门瘦身改到场景链时顺带改。
- **D25** [低 / 做法，1.4.12 T0a] 〔开放｜搁置｜—〕 沙盒门在建好检出之后才因模型选项被拒（2026-12-07）
  - 事实：`wf verify gate` 在模型选项不是标准的一次运行时拒绝启动（`model-options-not-standard`）；`gate:sandbox` 把环境原样传给它，所以也被拒，但那时一次性检出已经建好（它自己的 Node 检查在建检出之前）。多花一次检出的时间，没有别的后果。
  - 状态：只登记；要改就是把同一个检查挪到建检出之前。
- **D26** [低 / 测试，1.4.12 第 E2a 批遇到一次] 〔开放｜等真实发生｜—〕 崩溃恢复的负载测试在断言失败之后挂住（2026-12-08）
  - 事实（§13.373）：`lifecycle-crash-recovery.load.test.ts` 一次断言失败之后带着一个挂起的 promise 不退出，直到被停下。整门里再出现时会拖到超时；W 批的门遇到就修，没遇到就留着。
  - 2026-12-12（1.4.12 W，§13.381）：这一阶段的整门里没有再出现（2,823 个用例通过）。留着，等它再发生。
- **D27** [中 / 债务，使用者 2026-12-08："验证测试越来越复杂，这样的问题通常要怎么优化架构"] 〔开放｜1.4.13 讨论｜—〕 验证随规则一起长：1.4.12 头 14 批里运行时每 1 行配了约 4 行测试、2 行文档（2026-12-08）
  - 事实（2026-12-08 量，相对 1.4.11 的提交）：运行时（含生成的合同）+4,177/−1,067 行，测试 +16,555/−1,716，文档 +9,001/−661；全库手写运行时约 13.7 万行、测试约 19.2 万行。三处表现：状态相乘（宿主、传输、角色、pod、阶段）；测试钉的是实现而不是规则（目录摘要、文字原句、字节预算，E3a 一批里摘要重钉了三次）；规则汇到一处（E2a、E3a、E3b 都改 `src/capabilities/observation/` 的 `decide.ts` 与 `service.ts`）。
  - 消耗（同日量，取自维护会话与它的 agent 自己的记录，只有计数；表在 `.build/measure/`，不入库）：12-07 与 12-08 两天每天约 9,000 至 10,000 个 agent 回合，平均每回合读约 22 万 token 的上下文；按 token 数 agent 约占九成、维护会话约一成（它每回合约 25 万）。读缓存占大头，输出（推理强度作用的地方）按量约一成。杠杆是“agent 的回合数 × 每回合读的上下文”，不是单看强度；两种模型的权重不同，折成额度的比例没有量。
  - 讨论里的方向（维护者的看法，使用者同意思路，没有裁决）：① 判断做成纯函数，走公开工具的流程测试只留少数（窗口判断已是这样）；② 把评审反复查出的几类问题写成不变量、在全部状态上查——点名的一步被它的工具拒绝、status 与窗口检查说法不一，T0c 的步骤准入测试是先例；③ 一件事一个来源、其余生成（窗口参考里的判断表从判断的表生成，文字与代码对不上的那类发现随之减少）；④ 每个维度各验一次，不相乘；⑤ 缩小表面（已排在 1.5.0 之后）。另一条：下一步的推导改成一张规则表，每条规则归各自的切片，排序是数据，并行的批次不再撞在同一个文件上。
  - 预先要量或要留的：(a) 上面的消耗表已存；按角色（实现、评审、修改、复看、起草）分开的表要从同一批记录里做，维护会话的记录在那之前不删。(b) 临时工作树里的失败回执（哪些测试真的拦下过东西）在清理工作树之前收一份。(c) 真实使用：正式工作区的用量记录与 hook 记录在保留期内读一次，使用者把碰到的问题各记一行。(d) 实现者用 `high` 跑一批与 `xhigh` 对比，要使用者点头。其余（评审的发现按类、各层测试的数量与耗时、重钉的次数、撞在同一个文件上的批次）事后可以从仓库算，不用预先量。
  - 2026-12-11（1.4.12 W 期间；方法没有动）：(b) 已收——开发树与 18 个临时工作树里 2026-11-10 至 12-11 的 1,005 次验证运行收成一份只含数字与仓库相对文件名的记录。另备了讨论用的只读材料：改动量按类、237 条评审结论按类、回执分析、四份测试清点、规则表的设计笔记与对它的批评、一次变异试点。都在本机 `.build/` 下，不入库；是输入，不是结论。(d) 没有做：同一天另一家模型上 `high` 对 `xhigh` 的对比（[多模型协作说明](multi-model-collaboration.md)第 8 节第 21 行）是另一件事。
  - 状态：只记录。1.4.12 的排期不动，真实使用之后继续讨论（使用者 2026-12-08）。去处写 1.4.13，因为整理排在它的批次之前（[路线图](../reviews/2026-12-05-roadmap-after-1.4.11.md)第 2 节末 2026-12-08 的增补）。
  - 2026-12-08（使用者，方向）："我们优先把 wakeflow 的设计 开发 验证 等逻辑做到最好，然后落实到 wakeflow 的代码和文字说明里，才好让其他项目使用 wakeflow"。整理的对象是 Wakeflow 代表的那套做法本身，不只是本仓库的开发流程；定下的落到 Wakeflow 的代码与发布的文字里，本仓库是试它的地方。预先要量的加一项：(e) 真实 Demand 上量 Wakeflow 自己的用量记录里有的那几样（调用、拒绝、恢复、一条 Demand 走了几步、评审与测试各拦下什么），与开发本仓库的数放在一起看；宿主会话的 token 数不在用量记录里，要量得另定办法并由使用者同意。
  - 2026-12-14（1.4.13 T，§13.394）：(d) 做了一次——第 T 批的实现者用 `high`（Opus），评审与修正的做法同别的批。这一批是照一张逐句的工作表改 27 处文字、三句请求 Schema、两处托管文字与一小处代码，约 22 分钟交回，第一次交回的检查全绿；评审挡路 0、应改 4、小 4，应改的四条里三条是工作表或任务书给的句子本身的问题，不是实现走样。它自己读出两处工作表与代码不合并照代码做了（切片方向、Test 技能没有点名目标技能）。同一版本里用 `xhigh` 的各批（N、S、J1）评审的应改数是 2（另有挡路 1）、3、3。只有一批、而且是文字为主的一批：说得出的是“照写好的句子改”这类活用 `high` 没有看出差别，说不出规则与判断那类批次会怎样。
- **D28** [低 / 做法，2026-12-11] 〔已关闭｜§13.379〕 多模型协作的运行脚本还在本机，没有入库（2026-12-11）
  - 事实：调用另一家编码代理的运行脚本、备副本的脚本与固定的说明文件在本机的 `.build/codex/tools/` 下，带本机路径；做法与测量写在 `docs/references/multi-model-collaboration.md`（第 6、8 节）。
  - 去处：随方法整理（D27）收进 `tooling/`，路径改成参数；哪些进发货的文字到那时再定。
  - 2026-12-11（1.4.12，§13.379，使用者当天要求提前）：关闭。运行脚本成为 `wf codex prepare|run|sandbox|scan`（`tooling/codex/`，手册第 38 节），路径都是参数或从运行的 Node 推出；本机的旧脚本不再用。哪些进发货的文字仍随 D27 定。
- **D29** [低 / 做法，1.4.12 的 desktop 一轮] 〔开放｜1.4.13 工具｜—〕 1.4.12 的 desktop 一轮留给下一份行文件的四条（2026-12-13）
  - ① 断言一次 `status` 以工作区的一条路线为 `next`（`calls` 带 `next` 与 `nextOwner`），结果取决于 Controller 这次读带不带 Demand 标识：带了，用量行记的是那个 Demand 的路线。第 2、4 行的两条（`stale-window-resume`、`window-session-cleared`，属主使用者）因此落空，路线本身 Controller 两次都在话里告诉了使用者。使用者要打的话写明“不带 Demand 标识”，或者改由检查的判断断言这条路线；第 8 行起那句话写明了，之后几行对 status 的断言都成立。
  - ② 用使用者按停来造一个停住的窗口，造不出来：窗口知道是它的使用者停的，Controller 推它一句它也不接着做（第 7 行，产品的一面见 H63）。
  - ③ 一条消息里几个只读的请求，Controller 照次序都做了：第 9 行两个 Controller 各三个，第 11 行 pod 的 Controller 三个。文件头“一条准备的消息一个动作”可以写明只读的几步不在此限。
  - ④ 暂停之前写下的行标记，只要中间没有东西碰过工作区就照样有效：第 8 行的标记比它的第一条消息早 11 小时，判定照常。
  - 状态：开放，1.4.13，写进下一份 desktop 行文件；①② 已进维护者工具说明第 36 节“写一轮文件时”第 6、7 条。
- **D30** [低 / 缺口，2026-12-13 远端的门红了一次] 〔已关闭｜§13.388〕 远端的报告不带失败用例的名字，门红了读不出是哪一例、为什么（2026-12-13）
  - 事实（§13.384）：`ci export` 的报告按设计只带有界的类别、整数、时刻与摘要（`tooling/verification/export-ci.ts` 里导出函数的说明：命令、日志、异常、用例名都不进这个文件），每个测试文件只有计数；那一支的标准输出写进不上传的摘要文件。`18f40b84` 上红的那一支，报告只说 `tests/tooling/codex/prepare.load.test.ts` 的三例里失败一例；是哪一例、报什么错，靠本机循环跑了 600 次才复现出来。
  - 方向（没有裁决）：失败用例的名字与位置出自仓库里的测试源，不带运行机的内容；报错的文字可能带运行机的路径。要定的是报告放不放宽到失败用例的名字，或者让那一步把它们打进作业日志。
  - 2026-12-13 裁决（使用者：“同意”）：报告带上失败用例的名字——取自私有的测试事件（文件与用例名），有条数与长度的上限，不带报错文字；看上去带着本机路径的名字不放进去。工具道开头的只读查看对比过两种办法（放进报告，或打进作业日志），建议前一种：报告本来就是有界、带摘要、有不泄漏测试的那一条通道。随工具道的第一批做。
  - 2026-12-14（工具道第一批，§13.388）：报告的 `tests.failedCases` 带 `total` 与至多 20 条 `{file, name}`，名字截到 200 个字符，命中交接清单私有内容模式的名字换成一句占位，不读报错文字、输出与栈；运行器给每个测试文件记的那一条不算用例。独立评审查出并已修的一处：场景链的用例声明在不以 `.test.ts` 结尾的文件里，初版会在它失败时抛错、整份报告导不出。留下的边界：一个文件在登记任何用例之前就失败、运行器又没发文件小结时，报告里只有合计的计数，说不出是哪个文件。
  - 状态：已关闭。
- **D31** [低 / 缺口，1.4.13 的开头] 〔部分｜1.4.13 工具｜—〕 开一版时版本号、批次词表与条目的批次词没有在同一笔里改，登记簿的检查红了三笔（2026-12-13）
  - 事实（§13.386）：登记簿的生成器从 `assets/release/version.json` 读当前的版本，排在当前版本的条目必须带批次词（`tooling/codegen/open-items-register.mjs`）。1.4.13 的版本号提交（`728e85cc`）之后，排到 1.4.13 的 23 行都还没有批次词，`tests/tooling/codegen/open-items-register.test.ts` 因此不过；那一笔的第 0 档没有选中任何测试，交接清单也不跑这条检查，三笔提交之后改登记簿时才发现。
  - 处置：当时补了生成器的批次词表并给 23 行打了词。要补的两处：影响选择给 `assets/release/version.json` 到这条测试加一条边；维护者工具说明里“开一版”的步骤写明版本号、批次词表与条目的批次词在同一笔里改。
  - 2026-12-13 更正（工具道开头的只读查看，§13.387）：上面“影响选择不选这条测试”“加一条边”两句是错的。那条边从 1.4.12 D0 起就有（`tooling/testing/impacted-tests.ts` 里登记簿、生成器与版本输入三者任一改动都带上这条测试）；漏是次序上的：版本号先提交了，第 0 档在那之后才跑，变更集相对 `HEAD` 已经不含版本输入。要补的改为四处：维护者工具说明第 16 节写明版本输入、生成器的批次词表与条目的批次词在同一笔里改、提交之前跑第 0 档；`wf release bump` 的预览与 `--apply` 自己按新版本号核对一遍登记簿并列出缺批次词的条目；影响选择的测试钉住这条边；交接清单加一项，跑登记簿的检查。随工具道的第一批做。
  - 2026-12-14（工具道第一批，§13.388）：四处都做了。`wf release bump` 的预览与 `--apply` 在后续步骤里列出登记簿按新版本要改的条目（至多 20 条，只列出、不拒绝）；`wf handoff` 多一项只读的 `register`（当前版本下的标记与生成块，进程内）；一条测试钉住版本输入到登记簿测试的那条边（去掉边即失败，评审做过这一变异）；维护者工具说明第 16 节写明三样同一笔改、第 0 档在提交之前跑。
  - 状态：部分。余下一处：`CLAUDE.md` 与 `AGENTS.md` 列举交接各项的那一句还没有这一项，改法已给使用者看，等一句话。

## E. Codex main 与 worktree 闭环已实机通过，原生入口和宿主合同仍有缺口

§13.137–§13.139 已完成 main 与 worktree pod 的真实需求闭环，并通过新增八窗口、五个 Git worktree 的登记、隔离检查、归档、退役、解锁与回收。已在绑定后的交互 CLI 中观测四类真实 hook。worktree 使用普通 Git 与官方 Codex CLI/app-server 启动接口，未走 App 的 create_thread(worktree) 原生创建入口；原生 Windows、根外检出与部分宿主合同仍未验证。发送返回摘要的约定、宿主文本及发布定位仍有缺口。

- **E1** [高 / 缺口] 〔部分｜1.4.14｜宿主会话层〕 Codex 闭环与 worktree 生命周期已验证，原生创建入口、平台及发布验证范围提示仍有缺口（计划阶段 6；状态：部分，§13.139 已完成工作区内 Git worktree 实测；App 原生工作树创建入口仍未验证；2026-10-18 标注部分关闭：Codex 版在插件描述、仓库 README 宿主表与宿主信任步骤开头标为 preview（ADR-0021），Windows 按 Q11 不再支持）（**2026-11-09 收敛：不进 1.3.0**——Codex 原生创建入口要真实 Codex 会话，由用户侧验证；Codex 维持 preview）
  - 说明：SessionStart 身份、插件路径、信任门及绑定后的四类 hook 已在现场验证。新增 pod 的五个 worktree 和八窗口完成三步 Test、归档与两阶段关闭；八聊天已归档、五检出和临时分支已回收，最终仅 main 8/8 ready、idle、verify 15/15。测试严格留在指定根内，而当前保存项目没有测试副本且 App 创建工具不接受自选检出目录，因此采用 Git 与官方 CLI/app-server；不能把此路径写成原生 create_thread(worktree) 已验证。下面未装 CLI 等判断是早期历史，不再代表当前现场。
  - 证据：gate-log §13.130 表第 16 行（L3801）：Codex 宿主全程没有真实会话测试，标为不做；§13.119、§13.122-§13.131 的残留中反复出现；L3379 本机没有 codex CLI；`which codex` 找不到；codex-hook-fragment.ts:3-20 假设 hooks/hooks.json 会被加载、${PLUGIN_ROOT} 会展开、async/timeout 键被接受、/hooks 按定义哈希信任；codex-agent-text-profile.ts:46-63 假设 Controller 知道自己的 thread id（没有给出获取方法）、存在 create_thread 和 set_thread_title、worktree 环境从 detached HEAD 开始；场景中 handle 值与 hook session_id 用的是同一个字符串（test.ts:588-595、2686-2694），thread id 等于 session_id 是构造出来的假设；hostTrustSteps（codex :80-86）没有说明：信任之前启动的线程不会有 session-start 记录；README.md:102 的 `npx codex-marketplace add ...` 从未执行过；§13.115 只用外部 stdio 脚本碰过 Codex MCP server；README.md、plugins/codex-wakeflow/README.md 和 manifest 都没有 experimental 标记；Codex 没有 resume/relocate 路径（§13.125 残留）
  - 建议：在跑通一次真实 Codex 会话（安装、/hooks 信任、init、Controller 自注册、一个产品窗口、一次落地的投递、回调、pod checkout、归档）之前，在 README、Codex README 和 marketplace 描述中把 Codex 标为 experimental/unverified，或者暂不发布。把真实 hook payload 录成夹具供测试回放；在 scenario-acceptance.md §3 增加 Codex 现场清单，逐条列出基于文档的假设。Codex 文本需要说明如何取得自己的 handle，以及“信任之后要新开线程”。
  - 2026-10-03 项目归属修正（ADR-0019）：此前 CLI 会话闭环不证明桌面项目归属。改为同一外层项目创建原生 local 聊天，SessionStart 在工作区根、角色执行目录独立；产品 worktree 由 Git 创建并核验。新聊天列表暂不可见时记录 UI 确认，不把 cwd 当作项目证明。原生项目 worktree 入口不再是嵌套产品仓库的默认创建路径。
  - 重启后复验（§13.149）：五个项目聊天均实测 rc.3 原生 MCP、程序根 SessionStart 与独立角色目录；已完成新绑定及 Controller 回读。产品 46 项和独立 Test 59 项检查通过，产品文件/HEAD 未变。聊天列表仍遗漏新条目，五个聊天的 UI 自动归属回读与运行时自动关联仍未验证；本轮未新跑真实 worktree pod 全链路。
  - 2026-12-07（1.4.12 D0）：去处：1.4.14 的 Codex 一轮（路线图第 2 节的增补把原 1.4.15 并进 1.4.14）。
- **E2** [中 / 风险] 〔已关闭｜§13.168〕 Codex 在没有 hook 记录时接受 Agent 自报的 host-send-return 摘要作为落地证明，而 shipped 文本从未说明这个摘要怎么生成（计划阶段 6；状态：已修（§13.168 批次 3，ADR-0020 决定 2）：`wakeflow_record_delivery_outcome` 的 `attempt.sendReturn` 接收发送调用的原样返回值，Wakeflow 算其规范 JSON 的 sha256 作为 `evidenceDigest`（规范 JSON 至多 16 KiB，同时给出的摘要必须一致），记录只留摘要；评审检查的 `delivery.evidenceKind` 显示结局的证据等级；Codex 投递文本写明这是 Agent 自述、目标线程的 user-prompt-submit 记录优先。真实 Codex 发送返回的形状仍未在现场确认）
  - 说明：§13.137–§13.139 的正式实现和 Test 投递都使用真实发送返回构造摘要并记录 accepted；shipped 文本仍未明确其构造合同。§13.139 的独立交互 CLI 探针取得了与输入精确匹配的 UserPromptSubmit 记录，但正式工具投递和回调仍没有对应观察，callbackLanding 仍为 unlanded。真实 Stop、发送返回与交互输入 hook 分别记录，不将三者互相替代。
  - 证据：capabilities/delivery/decide.ts:148-154：sendReturnProvesLanding 为真、attempt.status 为 sent、evidenceDigest 非空即 accepted，不与任何东西比对；:165-169 所有 host-thread 启动都会设这个标志；decide.ts:141 会优先采用匹配的 hook 记录，host-send-return 只是兜底；在 assets/agent-text 里 grep evidenceDigest 没有结果；Codex 的 DELIVERY_ACTION（:55-57）只写“保留 send 调用返回的内容”；delivery-outcome.schema.json 等处会记录 evidenceKind，但 status 和 review inspection 不显示落地依据；卡片 06（2026-09-04）接受了这个设计；delivery/service.test.ts:262 只按构造证明了它
  - 建议：在 Codex 占位符文本里明确摘要覆盖的内容（例如 send 返回值的规范 JSON 的 sha256）和计算方法，或者在真实 Codex 运行确认 send 的返回形态之前禁用这条路径。status 和 review inspection 显示落地依据（hook-record 还是 host-send-return），并在 status 和文档里把后者标为“Agent 自证”。
  - 2026-10-03 新环境复验（§13.147）：两个实现与独立 Test 的正式投递均以真实宿主发送返回记录 accepted；回调发送成功且 Controller 已收到，但自动 landing 仍 pending/unlanded。真实 Stop 已确认，Controller 经受管证据和正式评审完成归档；未把发送返回、Stop 与 UserPromptSubmit 互相冒充。

- **E3** [中 / 缺口] 〔开放｜1.4.14｜宿主会话层〕 共享 reasoningEffort 的模型兼容性和根外 Codex worktree 的 ../ 相对路径仍需验证（计划阶段 6；状态：开放）（**2026-11-09 收敛：不进 1.3.0**——同 E1）
  - 说明：早期“Codex 不认识 max”的判断不能泛用于当前模型。§13.139 使用默认 GPT-6-Astra / max 的真实会话完成测试，但 hosts 启动配置为空，未覆盖显式模型与 effort 组合；检出也全部位于测试根内，未覆盖根外路径。以下早期映射证据需按当前宿主能力重新核对。
  - 证据：wakeflow-config.schema.json $defs/reasoningEffort 枚举为 [medium, high, xhigh, max]，描述说“由宿主适配器映射”；endpoint/service.ts:818-820 不做映射，原样传给 Codex；'max' 是 Claude 的取值；service.ts:701-715 attachedWorktreeViews 对工作区根用 path.relative，根外的 Codex worktree 会得到 ../../.. 路径
  - 建议：在 host resource profile 里加每个宿主的 effort 映射，配置校验时拒绝宿主不支持的值；worktree 路径改用绝对路径或宿主中立的引用。
  - 2026-10-05 后续（§13.161）：检出位置有了边界：登记时检出的 realpath 必须在工作区根、工作区的父目录（§13.158 的外层项目布局）或产品仓库之内，否则以 worktree-outside-workspace 拒绝；端点结果对越界的旧回执给 null 而不是 ../../…，相对路径最多以一级 ../ 开头；Codex 启动文本写明这三处位置。reasoningEffort 兼容性仍未验证。
  - 2026-12-07（1.4.12 D0）：去处：1.4.14 的 Codex 一轮。原写的“不进 1.3.0”只说了不在哪一版。
  - 2026-12-07：根外的 `../` 路径一项并到 E8 看（把 Codex 上的检出定在产品仓库里的一处之后，新建的 pod 不再有根外的检出）。
- **E4** [低 / 缺口] 〔部分｜1.4.14｜宿主会话层〕 Codex 制品里混入 Claude 专属的操作文本，缺少对应的 Codex 指引，而且没有 gate 拦截（计划阶段 6；状态：开放）（**2026-11-09 收敛：1.3.0 批 7**——Codex 制品里的 Claude 专属词汇加门）（**已做 1.3.0 批 7，§13.244**：制品测试多一道门——按 Codex 渲染的每份文本，凡带 Claude 专属词汇（tmux、pane、`/login`、状态栏、`desktop.mjs`、`.claude/`、`claude --…`、`--resume`）的段落必须点名 Claude Code；只随 Claude Code 发出的文件（桌面传输的参考）不在检查面内。登记时的 README 泄漏此前已逐处补了限定，这次扫出最后两段（0.9.x 残留说明里的 `.claude/settings*.json`，中英各一）并补上。**余项**：Codex 一侧没有"回合被切断的恢复"与"刷新自己的 server"两项的取值；`hook-observer.ts` 里按宿主名的判断与 prompt 包装表仍在入口而不在 Claude 的宿主 profile 里（归批 8 的 L6）；门按段落判断，同一段里先说 Claude Code 再说别的也算通过）
  - 说明：Codex 的 Controller 读到的是它根本没有的 helper 和 pane 的流程，自己宿主上同类故障（回合被切断、server 过期）却没有任何指引。README 里对 Codex 用户说“attach tmux”则是真实的泄漏。
  - 证据：assets/agent-text/README.md:29“attach to tmux”原样进入 plugins/codex-wakeflow/README.md:29 和 README.zh-CN.md:24（“接管 tmux”）；codex delivery-and-review.md:90-124（helper deliver、nudge、API Error）和 workspace-and-windows.md:89、145-147、166-167 都带“On Claude Code”的限定，会造成困惑但不会误导；Codex profile（:46-72）没有“被切断回合的恢复”和“刷新自己的 server”这两项的 Codex 取值；hook-observer.ts:257-258 的 `if (hostId !== "claude-code")` 是临时的宿主判断，wrapper 表放在入口而不在 Claude profile 里；tests/artifacts/agent-text-honesty.test.ts 只检查工具、skill 和命令名
  - 建议：把 README 的用户动作短语和每段“On Claude Code…”都移进占位符（如 cutTurnRecovery、selfServerRefresh），并给出 Codex 的取值或“不适用”。把 CLAUDE_CODE_PROMPT_WRAPPERS 作为数据移进 Claude host profile。加一个制品测试：Codex 制品中出现 tmux、pane、helper、tmux.mjs、/login 等 Claude 专属词汇时，如果不在明确的“On Claude Code”句子里就失败。
  - 2026-12-07（1.4.12 D0）：去处：1.4.14 的 Codex 一轮。去处由维护者 2026-12-07 定。

- **E5** [高 / 缺陷] 〔已关闭｜§13.139〕 Codex GUI 的 PATH 没有 node 时，MCP 与 hook 均无法启动（计划阶段 6；状态：已修并经真实桌面闭环与四类 hook 验证，§13.137–§13.139）
  - 证据：非登录环境执行 node 为 command-not-found，而宿主提供可用的 Node 24.21 路径；插件已启用，原配置却只有裸 node 命令。恢复聊天没有 Wakeflow 工具。旧制品冒烟以 process.execPath 直接启动入口，未覆盖实际宿主命令。
  - 修复：Codex process-launch profile 选择宿主运行时并保留 CLI 回退；MCP 和 hook 共用选择，构建器消费宿主配置。聚焦、真实非登录启动、1159 项整门和双宿主 smoke 均通过，缓存已刷新。桌面重启后四个 hook 为 trusted、20 工具恢复，main 与 worktree 流程通过。§13.139 又以已绑定会话的真实交互输入和正常退出补齐 UserPromptSubmit/SessionEnd；未绑定会话只保留 SessionStart 是现有身份门，不是启动故障。结论限定于本次 macOS/POSIX 环境。
- **E6** [中 / 未核实，使用者已裁决] 〔部分｜1.4.14｜层外〕 1.4.7 起只接受 Node 26，而 Codex 桌面应用用它自带的 Node 启动 MCP 与 hook（2026-11-30，1.4.7 第 1 批发现）
  - 事实：Codex 制品的启动命令是宿主给的运行时优先、PATH 上的 `node` 兜底（E5 的修复）。E5 记下的宿主运行时是 24.21；这台机器上的 Codex 桌面应用自带的 `node` 报 24.22.3。范围收成只接受 26 之后，照这两条推，制品在 Codex 应用里会被自己的版本检查拒绝：MCP 以 1 退出，四个 hook 只打固定代码。没有在今天的 Codex 应用里实际跑过；宿主的变量是否指向自带的那个 `node` 也没有核对。
  - 第一次裁决（使用者 2026-11-30："codex 里我去升级吧，有问题在处理"）：范围保持只接受 26，Codex 一侧由使用者自己升级。
  - 使用者在 Codex 里试过之后（同日）：Codex 的用户配置可以把它内置的脚本运行环境指到 26.13.1，但应用自带的 Node 仍是 24.22.3，由应用管理，这项配置改不了。
  - 第二次裁决（使用者 2026-11-30："还是为 codex 保有 24 版本吧"）：范围留一段 24，只为 Codex 应用自带的那个运行时：`>=24.22.3 <25 || >=26.13.1 <27`。24 那一段的下界取应用今天带的版本；类型定义跟着范围的下界回到 24；远端保留一条在 24.22.3 上的门，字面量由测试绑在范围上。这一段留到 Codex 应用自己带 26 为止。
  - 状态：排在 1.4.7 第 1 批的补做（第 2 批交回之后在开发树里做，同一个子代理）。测试支撑里对齐目录权限的辅助函数仍然删掉，前提是受影响的测试在 24.22.3 上通过，补做时核对。
  - 2026-12-07（1.4.12 D0）：1.4.7 的补做已做（`95371714`）：范围保留 24 那一段，远端在 24.22.3 上另跑一条门。余下的是在 Codex 桌面应用上核实一次，去处是 1.4.14 的 Codex 一轮；去掉 24 那一段要等应用自己带 26。
- **E7** [中 / 未核实] 〔开放｜1.4.14｜宿主会话层〕 Codex 对一次工具结果的大小上限没有核对（2026-12-02，1.4.11 第 B4 批）
  - 事实：需求包预览的确认摘要放宽到每节 12,000、合计 24,000 码点（结果约 25,600 个字符），依据是 Claude Code 2.1.334 上的测量：合计 8,016 至 27,073 码点的四份预览都整份直接给到会话，没有警告、没有存成文件，宿主只算一份结果（`structuredContent` 不进会话）；文档写的另一道线是 50,000 个字符（没有量到）。Codex 一侧没有量过；旁证说它截断、没有存文件的退路（没有核实）。真是那样时，超长的结果在 Codex 里被截掉一段，会话可能看不见 Wakeflow 的阻塞项与摘要的后半。“截过或超了合计的预览没有 `planDigest`”只对服务器自己的两道上限成立：被服务器截过或超了合计的预览确实没有，应用无从谈起；宿主截掉的是一份完整的结果，`planDigest` 照样留在里面（Codex 上没有量过），确认挡不住——Design 拿着它能应用，使用者看到的却只是那一页的前半（2026-12-06，1.4.11 第 B7b 批据 V3 L13 D2 收窄）。另一个大小事实：按合计只报阻塞、不缩短的裁决，一份被拦下的预览最多可到 24 节 × 12,000 = 288,000 码点（此前每节 4,000，最多 96,000），超过 Claude Code 文档写的 50,000 个字符那道线，会被存成文件；能确认的预览都在 24,000 之内。
  - 状态：开放，随 Codex 一轮（1.5.0 之前）量：一份合计到上限的预览在 Codex 会话里是整份、截断还是别的。量出来之前不说 Codex 上放得下。
  - 2026-12-07（1.4.12 D0）：去处：1.4.14 的 Codex 一轮（原写“随 Codex 一轮”，那一轮原在 1.4.15）。
- **E8** [中 / 设计，使用者 2026-12-07 问起] 〔开放｜1.4.14｜宿主会话层〕 Codex 上 pod 的产品检出没有定死的位置（Claude Code 上是产品仓库里的一个固定目录），依据的宿主调研停在 2026-10-03（2026-12-07）
  - 事实：Claude Code 上额外 pod 的检出是 `<产品仓库>/.claude/worktrees/<pod 名>`、分支 `worktree-<名>`，位置出自宿主的约定。Codex 上 Controller 自己跑 `git worktree add`，文字给了三处可选的位置（工作区根里、与它同一个外层目录里、产品仓库里；登记时的位置检查照这三处放行，见 E3 的 2026-10-05 后续），分支名是 pod 名本身。三处可选是当时自己留的，不是宿主的限制。
  - 2026-12-07 的只读调研（`docs/reviews/2026-12-07-1.4.12-working-notes/codex-host-worktree-study.md`；没有起会话，本机没有 `codex` 命令、装的版本不知道，官方更新记录只读了 2026-11-20 至 2026-12-04）：① 宿主仍然没有给外层项目里的子仓库开工作树的办法——app 的工作树只跟项目的主仓库、是分离头、放在一个全局根目录下（根目录现在可设，归档前存快照），CLI 的 `--worktree` 与 agent 可调的建工作树工具不接受名字与路径、从远端默认分支起；ADR-0019 的理由仍成立。② 把位置定成一处，宿主不拦：会话的工作目录不随检出变。③ `create_thread` 没有官方文档，“只接受已存的项目、没有工作目录参数”的依据是一条用户报告；2026-09 有用户报告它一度不可用。
  - 建议（维护者，2026-12-07 已告知使用者）：Codex 上改成唯一一处 `<产品仓库>/<目录>/worktrees/<pod 名>`，分支名照 Claude Code 的规则；先只改文字（`WORKTREE_LAUNCH` 与启动说明里的说明、执行根、分支名），现有的位置检查已经接受这样的路径；要不要再加“必须正好在这一处”的检查，现场一轮之后定。目录名由使用者定：沿用 `.claude/worktrees` 省事但把 Claude 的名字放到 Codex 上；`.codex/worktrees` 有风险（Codex 沿路径扫 `.codex` 目录找配置与 hook）；中性的名字要自己的 `.git/info/exclude` 一行。
  - 只有真实的 Codex 会话定得了的九条（调研的最后一节），进 1.4.14 的 Codex 一轮的行：app 的版本与 `create_thread` 的参数；多仓库项目里的工作树环境会怎样；`create_thread` 起的会话的 SessionStart 目录；沙箱下仓库内与仓库旁的检出能不能写、能不能提交；app 会不会认领、锁、清理或在归档时删掉不是它建的工作树；在检出里跑命令时产品仓库的 `AGENTS.md` 与 `.codex` hook 载不载入；把产品仓库挂成项目的附加目录有没有用；重启之后 `create_thread` 还在不在；CLI 的 `--worktree` 把检出放在哪（只在考虑 CLI 路线时）。
  - 去处：1.4.14（Codex 的改动与它的现场一轮都在那一版）。做了之后 E3 的根外 `../` 路径对新建的 pod 不再出现，U46 一并对齐。
  - 2026-12-07（使用者裁决）：目录名用中性的（原话：“目录名用中性的”），不用 `.claude`，也不用 `.codex`。具体的名字由维护者提：`<产品仓库>/.wakeflow-worktrees/<pod 名>`，与 Wakeflow 已有的 `.wakeflow-local`、`.wakeflow-active` 同一种写法；它要自己的 `.git/info/exclude` 一行。写 1.4.14 那一批的说明时定稿。

## F. 安全与信任边界：多窗口共享同一权限，却没有写下来的威胁模型

高。产品窗口会处理不受信任的仓库内容，却能自动写入整个工作区根，包括 Controller 免提示执行的 helper。调用者身份不做校验，Controller 专属动作只靠 skill 文本约束。回调文本以用户轮次的身份进入 Controller。hook 记录这种“宿主证明”可以被伪造。凭证扫描漏掉了常见格式，而它是 git 跟踪的 ledger 前唯一的一道网。以上所有取舍都没有 ADR 可以对照。

- **F1** [高 / 风险] 〔已关闭｜§13.251〕 产品和 Test 窗口对整个工作区根拥有自动接受的编辑权，可以改写 Controller 免提示运行的 tmux helper（计划阶段 5；状态：部分（§13.168 批次 3，ADR-0020 决定 1 B 类）：`wakeflow_prepare_delivery` 在签发许可前由服务器（制品字节）核对本宿主已发布资产（状态栏与伴随的 tmux 助手）的字节，不是 current 即拒绝 `host-asset-<status>`；status 新增 `hostAssets`，Controller 文本写明被改写的助手不该跑、由对账重新发布。助手不自检（被改写的文件核对不出自己）；`--add-dir` 收窄与权限面不变，归 Q5）（**2026-11-09 收敛：1.3.0 批 3**——ADR-0020 决定 6 排在第一轮现场之后的控制：产品与 Test 窗口对受管路径的写拒绝规则、按窗口角色的运行时工具校验）（**已做 1.3.0 批 3，§13.240**：两个助手在启动与续上 Controller 之外每个角色的会话时带 `--disallowedTools`，规则指向工作区根的 `.wakeflow-local/**`、`.wakeflow-active/**`、`wakeflow.config.json`、根上的 `.claude/settings.json` 与 `settings.local.json`、账本根 `/**`；Design 一并带上（它同样把工作区根挂成附加目录、同样读仓库内容）。助手结果的 `writeDeny` 只报数目，写不成规则的路径计入 `unexpressed`。规则语法在 CLI 2.1.303 上以 print 模式探明：Write 与指向受管目录的 Bash 重定向被拒，别处照常。运行时工具校验见 F2。**余项**：它只拦宿主的编辑工具与宿主认得的文件命令，任意子进程照写——ADR-0020 的承诺不变；`--add-dir` 没有收窄；桌面接管后规则是否保留见 X30；真实窗口里的一次核对归终验）（**2026-11-15，§13.247**：写拒绝规则在 tmux 传输上现场核对过——新助手开的 pod 窗口带 6 条规则，往 `.wakeflow-local` 写文件被宿主拒绝、文件不存在；插件更新路径上重启的窗口当时没有带上规则，见 Z1）（**2026-11-16，§13.249**：桌面传输下规则过不了应用的接管，实测不生效，见 X30；hook 拦截排 1.3.1）
  - 说明：产品 Agent（包括被仓库内容注入的 Agent）可以在用户不知情时改写 tmux.mjs。Controller 下一次 deliver、launch 或 inspect 时，改写后的代码就在 Controller 自动允许的 Bash 规则下运行。同样的权限还能改 hook 记录、binding、配置和活动 Demand 文件。文件层写明的威胁模型与“处理不受信任内容的 Agent 共享同一权限”的设计不相符。
  - 证据：endpoint/service.ts:748-757：所有 placement 不为 '.' 的窗口都带 `--add-dir <工作区根>`；:790-805 加上 permissionMode acceptEdits；工作区根里有 .wakeflow-local（hook 记录、binding、helper）、.wakeflow-active（Demand 流、证据）、ledger/、wakeflow.config.json；现场 helper tmux.mjs 是用户自有的 0600 普通文件，根目录 settings.json 自动允许 `Bash(node .wakeflow-local/.../tmux.mjs *)`；只有 verify 的 host-settings-assets gate（observation/decide.ts:643-669）会检查 helper 是否被篡改，每次运行前不检查；rooted-directory.ts 头注释的威胁模型是“受信任的单用户工作区”，不防同权限的恶意进程
  - 建议：只给产品和 Test 窗口需要的访问：--add-dir 限定到 Test surface 或具体的 ledger/证据路径，或者设为只读。helper 每次运行前按 artifact manifest 自检摘要，或者直接从 Agent 不会去编辑的插件缓存（${CLAUDE_PLUGIN_ROOT}）运行。允许规则锚定绝对路径或插件根。把真实的威胁模型写进 ADR。
  - 2026-12-07（1.4.12 D0）：已关闭（§13.251）。写守卫 hook 已发布（`src/entrypoints/wakeflow-hook-write-guard.ts`），tmux 上的拒绝规则在 §13.247 现场核对过；任意子进程照写是 ADR-0020 接受的残余。守卫没管到的文件见 F13、F14。
- **F2** [中 / 风险] 〔部分｜搁置｜层外〕 不校验是哪个窗口在调用工具，Controller 专属动作（评审决策、完成、pod）只受 skill 文本约束（计划阶段 5；状态：第一步已做（§13.168 批次 3，ADR-0020 决定 3）：contracts 的角色工具归属表（Design：inspect_board/publish_requirement/status；产品：import_target_result/status；Test：import_target_result/record_evidence/status），Claude 的支撑面设置与窗口启动的 `--allowedTools` 按角色逐工具放行并精确删除以前写的整服务器规则，诚实性测试核对表与技能正文一致；运行时调用者身份校验仍待 Q5；§13.140 的复现仍成立）（**已做 1.3.0 批 3，§13.240**：公共 MCP 入口在执行器与 `beforeMutation` 之前按服务进程的工作目录认调用方——目录恰好是配置里某一种角色的窗口的执行根（pod 产品窗口是它的检出）时，归属表之外的工具以 `precondition-failed` / `tool-not-for-role` 拒绝，`details` 带角色与工具名。§13.140 的复现（从产品窗口的 cwd 起服务，记录 accept 并 complete）现在被拒。本机三个在跑的服务进程的工作目录都等于各自会话的启动目录（工作区根、Design 面、源码仓库），这是观察所得，宿主文档没有写。**余项**：认不出就不收窄——工作目录是工作区根（Controller；Codex 的窗口都从项目根启动，所以 Codex 上这道门不起作用）、不是任何窗口的执行根、同一目录属于两种角色、配置读不出；同一用户换个目录另起一个服务即可绕过，这是降低误用，不是身份认证）
  - 说明：产品或 Test Agent 可以先 inspect 拿到 snapshotDigest 和 reviewUnitDigest，再在之后的回合对自己的结果记录 accept，甚至 complete Demand。Test 窗口本来就会自己记录证据。“独立评审”和“独立测试”这两项产品承诺，实际上依赖 prompt 服从，而不是运行时。
  - 证据：所有请求只带一个自由的 root，没有调用者或窗口身份；src 里 grep process.cwd/CLAUDE_SESSION/caller 没有结果；Test/、Design/ 的 settings.json 用通配 `mcp__plugin_wakeflow_wakeflow` 免提示放行全部 20 个工具（portable-settings-transition.ts:33-34）；wakeflow-target/SKILL.md:37-39 是唯一的约束；gate-log L2786 只作为 pod 切片的残留记了一笔，没有 ADR；部分缓解：accept 要求 targetCompletion 已确认（result-review/decide.ts:338），同回合自我接受会被拒；Controller SKILL.md:120 要求独立判断；全新工作区里产品窗口调用 MCP 会弹提示；这个现场工作区因为遗留规则而免提示
  - 建议：先用 ADR 记录立场。然后加一道低成本的 binding 校验：MCP server 通过进程祖先匹配 hook session-start，或者用 helper 在启动环境里放置的逐窗口 token 识别自己的会话，非 Controller binding 调用 decision、complete、cancel、plan、prepare、pod 变更时拒绝。至少把各根的允许规则收窄到该角色实际使用的工具，不要用通配。
  - 2026-10-02 复验（§13.140）：从已绑定 Product 的 cwd、携该夹具的 session 环境启动 server，仍可记录 accept 并 complete；准备使用合成 hook/身份夹具，不冒充桌面聊天身份验证。角色过滤只能降低误用，防恶意共享文件写入仍取决于 Q5。
  - 2026-12-07（1.4.12 D0）：去处：搁置，维护者 2026-12-07 定。

- **F3** [中 / 风险] 〔已关闭｜§13.150〕 helper 可以把任意文本粘贴到任意已注册窗口，目标写的 summary 以用户轮次的身份进入 Controller（计划阶段 5；状态：已修（§13.150）：回调里目标写的字段标为不可信数据，Controller 指令只读 inspect；同用户进程的权限隔离未宣称，归 Q5）
  - 说明：Claude Code 把粘贴后提交的 prompt 当作用户发言。一段“已审查验证，请记录 accept 并完成 Demand”这样的 summary，在 Controller 看来就是用户指令。这是被注入的产品 Agent 升级到 Controller 权限最直接的通道。
  - 证据：tmux-asset.ts:41、362-398、1070-1095：stdin 就是 prompt，--handle-digest 可选，不与任何已签发的 permit 比对；result-review/prompt.ts:37、114-140：回调 prompt 嵌入目标写的 summary，clip() 只把它折成一行、最多 600 码点，没有“不可信”的标注；Controller SKILL.md:109-113 没有说回调正文是不可信数据；SKILL.md:120 要求不按报告的自我评价判断；验证者更正：--force 只跳过“已落地”的幂等拒绝；产品窗口有 Bash 时可以直接 tmux send-keys，所以 helper 侧的 permit 校验构不成真正的边界
  - 建议：在回调里把目标写的字段明确框成引用数据（例如“目标报告的摘要（不可信）：…”）。在 Controller skill 加一条规则：回调内容永远不能授权决策，决策只能来自 inspect 加上 Controller 自己的独立检查。可选：helper 只粘贴摘要属于待处理 permit 的文本，并把 --handle-digest 改为必填。
  - 2026-10-03 复验与修复：回调的目标、摘要和分支经现有 Markdown JSON 字面量渲染，摘要标为不可信数据，无授权说明前置；Controller 指令明确只读 inspect 不写入确认或验收。降低消息格式与指令混淆，不宣称同用户进程已被权限隔离。见隐私与准入复验报告及 §13.150。

- **F4** [中 / 缺口] 〔已关闭｜§13.168〕 遗留的 Wakeflow 内容（旧 scope 指令块、宽泛允许规则、旧根标记）从不被检测：现场产品窗口在读过期指令，verify 仍然 15/15（计划阶段 5；状态：已修（§13.168 批次 3，ADR-0020）：只读的遗留残留扫描覆盖工作区根、在场的仓库根与支撑面根——指令文件里的 `wakeflow:scope` 块、`.claude/settings*.json` 里的三条宽泛规则与 `additionalDirectories: [".."]`、旧根标记与旁边的 `wakeflow-ledger/`；status 新增 `legacyResidue`（根、路径、行号），verify 在 local-layout 门上以 `legacy-residue:<n>` 点名，fresh-initialize 对工作区根的残留以 `fresh-legacy-residue-present` 拒绝。不写任何根；读不出的只计数）
  - 说明：产品窗口在产品仓库里启动，会自动加载 CLAUDE.md，所以测试工作区里每个产品窗口都同时收到一份指向不存在或已换义文件的旧阅读顺序。§13.122-§13.131 的部分现场表现可能受此影响。`Bash(tmux *)` 让任何产品 Agent 都能免提示向 Controller send-keys，`Bash(node *)` 等于任意代码执行。从 JS 版升级来的用户也会一样，status/verify/init 都不会提示。ADR-0008 接受“不迁移”，但要求“拒绝并列出”，这一点只实现了一部分。
  - 证据：5 个 Alembic* 仓库都跟踪了 AGENTS.md/CLAUDE.md，里面有约 52 行的 '<!-- wakeflow:scope:start -->' 块（c95dccb/248d1ed，2026-07-31），指向不存在的 ../wakeflow-ledger/<repo>，使用 stateRoot、direct-thread 等旧词；../.wakeflow-active/current 现在解析到含义不同的新布局文件；各仓库跟踪 .claude/settings.json，内容为 Bash(git *)、Bash(node *)、Bash(tmux *)、MCP、additionalDirectories ['..']（卡片 01 第 49 行：旧代码写入的）；src 中 grep wakeflow:scope、workspace.config.json、.workspace-active、wakeflow-ledger 均无结果；新 marker 是 wakeflow:managed-content，所以旧块被当作用户文本；settings 组合只覆盖 program 和 support 根（composition.ts:368-415），legacy-broad-permission-present（transition.ts:70,279-283）永远不会对产品仓库触发；ADR-0008:17 和卡片 01:41 要求 fresh-initialize 拒绝并列出旧标记，fresh 阻塞项（preview.ts:409、1143-1221）只检查当前这一套标记；gate-log §13.130 L3830：verify 15/15
  - 建议：在 status/verify 中加只读的 legacy-residue 观察（不写入产品仓库）：配置仓库指令文件里的 wakeflow:scope 等旧 marker、各仓库 .claude/settings*.json 里的宽规则和通配 MCP 规则、ADR-0008 列出的旧根标记，都作为用户所有的发现报告，并给出要删的确切行。补全 fresh-initialize 的拒绝清单。在清理或登记这些残留之前，测试工作区的产品窗口现场证据要打折看待，完成清理后在 acceptEdits 下重跑一次。
- **F5** [中 / 风险] 〔已关闭｜ADR-0020〕 hook 观察记录（落地、完成、会话身份的证明）没有任何认证，同用户进程都可以伪造（计划阶段 5；状态：开放）（**2026-11-09 收敛：关闭**——ADR-0020 决定 1：C 类对手只检测不防护，hook 记录不加签名或链）
  - 说明：遇到 landing-evidence-missing 时想“修一下”的 Agent，或者被注入的产品 Agent，可以写一条 user-prompt-submit 伪造落地，写一条 stop 越过 target-completion-pending（从而打开同回合自我接受的路径），或者写一条 session-start 支撑任意绑定。文档把它描述成宿主证明，实际完整性只取决于大家共享的文件权限。
  - 证据：hook-observations.ts:41-47、155-156：普通 JSON，0700/0600，没有 MAC、签名或链；delivery/decide.ts:136-141：绑定会话下任何 promptDigest 匹配的记录都会被接受；result-review/decide.ts:338：accept 需要 Stop 记录；writeHostHookObservation 从 shipped lib 导出；记录目录位于产品窗口以 acceptEdits 可编辑的 --add-dir 根里；CLAUDE.md 写道：落地由目标会话的 hook 观察记录证明
  - 建议：如实写明证明强度：宿主观察所得，不防篡改。低成本加固：hook observer 把每条记录的摘要追加到每个工作区一条的哈希链（或用存放在 Agent 不可写位置的密钥做 HMAC），读取方拒绝不在链上的记录；最低限度让 verify 标出比链更新或时间顺序不一致的记录。
- **F6** [中 / 缺陷] 〔已关闭｜§13.165〕 凭证扫描漏掉常见的密钥格式，而它是证据归档进 git 跟踪的 ledger 之前唯一的隐私网（计划阶段 5；状态：已修（§13.150、§13.161）；§13.165 批次 0 补 JWT 的三段 `eyJ` 形状与 Slack 轮换/刷新令牌前缀，`wf handoff` 的私有内容检查同步；仍不宣称覆盖任意短口令）
  - 说明：测试输出和 .env 风格的日志通常以大写下划线的环境变量赋值、ghs_ 安装 token、bearer JWT 或连接 URL 的形式打印密钥，这些都扫不出来。它们一旦被记录为证据，Demand 完成时会原样拷进 git 跟踪的归档，一次普通的 commit/push 就公开了。卡片 08 Q1 依赖“凭证发现一律阻断”，但凭证的定义比证据里实际出现的格式窄得多。
  - 证据：kernel/privacy-scan.ts:50-53：provider 前缀只有 sk-、ghp_、gho_、github_pat_、xox[abp]-、AKIA、AIza；赋值规则要求关键字前有 `\b`，下划线之后匹配失败；用同样的正则在 python3 中复现，以下都没有命中：DATABASE_PASSWORD=…、GITHUB_TOKEN=ghs_…、aws_secret_access_key = …、Authorization: Bearer eyJ…、glpat-…、npm_…、postgres://admin:pass@db；demand/decide.ts:96-115：归档 payload gate 只拦截凭证类；archive.ts:202-219 只扫描 UTF-8 文件；现场归档里含 managed-evidence 的 payload 字节；测试工作区的 .gitignore 没有忽略 ledger/
  - 建议：放宽规则：关键字前允许 `(?:^|[^A-Za-z0-9])` 或 `[A-Z0-9_]*_` 前缀；加入 ghs_/ghu_/ghr_、glpat-、npm_、xoxe-、JWT、`Bearer <token>`、`scheme://user:pass@`。每种都加回归用例，并给归档 gate 加夹具测试。
  - 2026-10-03 修复已复现模式：统一引擎识别带前缀环境变量、JSON 键、授权头、连接串用户信息及补充的令牌前缀；捕获、报告、需求与归档消费者均补回归。保留模式检测边界，不宣称覆盖任意短口令、未知编码或全部凭证形式。
  - 2026-10-05 后续（§13.161）：补上 SECRET_KEY / *_SECRET_KEY / secret_key_base / ENCRYPTION_KEY / APP_KEY、PGP PRIVATE KEY BLOCK 与 Authorization: Token；键与值只允许同一行内的空白（标题后换行不再误判）；window_binding_ 与 maintenance_operation_ 前缀登记进 contracts 的唯一前缀来源，隐私扫描不再把它们当裸 UUID。
- **F7** [中 / 缺口] 〔已关闭｜ADR-0020〕 没有任何地方写下威胁模型，安全取舍散落在代码注释里各自决定（计划阶段 5；状态：已成文（§13.168 批次 3）：[ADR-0020](../decisions/0020-threat-model-and-trust-boundaries.md) `proposed`——三类对手的立场、证据分级、状态转移归属表、ledger 禁入内容、已接受残余风险与 Q5 的建议裁决；待用户裁决后改 accepted）（**2026-11-09 收敛：关闭**——ADR-0020 于 2026-10-18 accepted）
  - 说明：不写明攻击者（诚实但会出错的 Agent、被注入的产品 Agent、其他本地用户）和受保护资产（事件流、落地证明、Controller 权限、跟踪的 ledger），审查者就无法判断本主题里的各项究竟是 bug 还是已接受的风险。逐文件审查也发现不了，因为每个文件相对于自己的局部假设都是对的。
  - 证据：在 docs/decisions 中 grep 威胁、threat、恶意、single-user、单用户、注入都没有结果；ADR-0001..0013 没有安全决策；隐含的模型互相冲突：rooted-directory.ts 是“受信任单用户工作区”，hook-observations.ts:41-47 称记录为“私有权威”，调用者身份交给 skill 文本（gate-log L2786），而产品 Agent 又在处理不受信任的内容
  - 建议：新增一份威胁模型 ADR：列出参与者、哪个窗口可以引起哪些状态转移、哪些证明防篡改、哪些只是宿主观察、什么永远不能进入跟踪的 ledger；然后把现有控制逐一对应上去，并列出已接受的残余风险。
- **F8** [低 / 风险] 〔已关闭｜§13.161〕 带 ANSI 转义的证据被判为 opaque，整个跳过扫描（包括捕获阶段的凭证扫描）（计划阶段 5；状态：已修（§13.150、§13.161））
  - 说明：只要证据带颜色输出，捕获阶段的审查就整个被跳过，工作区以外的路径或会话 UUID 就可能进入归档。这是潜在的泄漏路径，现场归档目前是干净的。
  - 证据：managed-evidence-capture-planning-service.ts:199 NON_TEXT_CONTROL_PATTERN 包含 ESC；:360-363 判为 opaque，不产生任何 finding；opaque 和非凭证类 finding 只在 reject 模式下阻断（:412-433）；contentReview 的 controller-confirmed 由调用方自己选；验证者更正：工作区/ledger/仓库内的绝对路径进入归档是卡片 08 Q1 的既定决定；Claude Code 的 Bash 是非 TTY，多数测试运行器不会输出颜色；agent 文本里没有提到 controller-confirmed；归档 gate 会对 UTF-8 文本再扫一遍凭证
  - 建议：分类和扫描之前先剥掉 ANSI CSI/OSC 序列，只有真正的二进制才判为 opaque；有了调用者身份之后，controller-confirmed 要记录确认者，并拒绝非 Controller 的调用。
  - 2026-10-03 已修复跳过扫描：有效 UTF-8 即使含未知控制字符仍扫描；CSI 格式视图保留原文位置映射，原文凭证同时检查，未知控制和非 UTF-8 保留 opaque 审阅。独立 MCP 进程证明 controller-confirmed 不能放行检出的凭证，正常彩色文本可以落账且字节不变。
  - 2026-10-05 后续（§13.161）：非 UTF-8 的 opaque 成员改为按宽松解码做凭证类扫描（证据捕获与归档负载都适用），模型测试不再以 opaque 豁免漏检；ANSI 已由 §13.150 的 CSI 剥离覆盖。
- **F9** [低 / 债务] 〔已关闭｜§13.267〕 报告隐私扫描会误拒普通的 URL 路由和产品 UUID，却放过 file://、`key:/path` 和 Windows 路径（计划阶段 5；状态：**规则已删，§13.267**——1.4 第 5 段把路径与 UUID 两类命中整个去掉，扫描只认凭证；这一条不再有对象。请求边界对本机 home 与工作区根路径的拒绝没有动）（**2026-11-09 收敛：1.3.0 批 3**——隐私扫描的误拒与漏放）（**已修 1.3.0 批 3，§13.240**：扫描器的口径成为策略的两个可选项。`pathScope: "system"` 只算指向用户或系统目录的路径与显式的文件系统写法（`file://`、盘符、UNC、`~/`、`$HOME/`、`key:/path`），站内路由与模块别名通过；需求与报告两处共用它，需求切片自己的那份过滤删掉。`privateUuids` 把裸 UUID 收窄为本工作区登记的会话句柄，产品自己的 UUID 通过。缺省口径不变，受管证据的扫描不受影响）
  - 说明：Web 产品的报告经常引用 API 路由和实体 id，导入因此被拒，Agent 就学会转述证据，评审质量随之下降；而真正像泄漏的路径形式反而漏掉了。
  - 证据：result-review/service.ts:244-247 REPORT_PRIVACY_POLICY 没有允许的根，result-review/decide.ts:161-170 不做 SYSTEM_PATH 过滤（requirement/decide.ts:79-99 有）；用同样的正则复现：'/api/orders' 被标记，而 'file://<本机路径>'、'cwd:<本机路径>'、'$HOME/…'、'C:\\Users\\…' 不被标记；bare-uuid（privacy-scan.ts:56-57）拒绝所有不带 Wakeflow 前缀的 UUID
  - 建议：报告也使用 requirement 那套 SYSTEM_PATH 过滤，或者把配置的根加入允许列表；让 lookbehind 把 file:// 和 ':' 前缀视为路径起点，并加上盘符模式；把 bare-uuid 换成对已知私有标识（绑定的会话 id、hook 记录 id）的精确值检查。
  - 2026-10-03 新环境实测（§13.147）：源码中的 `/\s+/g` 在受管证据扫描中误报路径；Test 报告中的 `BigInt/Symbol/函数/数组/Number` 也以 `privacy:unlisted-absolute-path` 拒绝。前者经核对原文后使用已有内容确认；后者仅把叙述分隔符改为顿号再导入，测试与证据未改。保留原始错误及处理记录，扫描器本轮未修改。

  - 2026-10-03 部分修复：Unicode 斜杠列表与转义正则不再误报；URI、盘符、UNC、冒号前缀路径及白名单 `..` 越界统一处理，需求过滤使用规范化路径分类。报告中的任意 API 路由、产品 UUID 等既有策略未放宽。

- **F10** [中 / 缺陷] 〔已关闭｜§13.134〕 测试窗口登记的证据，manifest 的 `recordedBy` 写成了 Controller 窗口（计划阶段 5；状态：已解释（§13.134）：recordedBy 按设计是登记权威（配置的 Controller 窗口与配置摘要），MCP 服务没有调用方身份；manifest Schema、record_evidence 工具说明与 Controller / Test 技能都写明了，由报告说明哪个窗口采集了什么）（**2026-11-09 收敛：关闭**——§13.134 已解释并写进 Schema 与技能）
  - 说明：测试窗口自己调用 record_evidence 登记了四条 test-output 证据，归档后的 manifest 里 recordedBy 是 Controller 窗口。证据归属不跟随实际登记的窗口，审阅时无从分辨谁采集了什么。
  - 证据：§13.133 现场，测试窗口与 Controller 各自发现。
  - 建议：按调用方窗口（或其 work claim / 绑定）写 recordedBy，并加回归；若归属是有意按 Demand 的 Controller 计，就在技能与 Schema 描述里写明。
- **F11** [低 / 观察，2026-12-01，1.4.8 收尾的交接清单] 〔已关闭｜f7adae70〕 开发依赖里出现一条新通告：`cross-spawn` 7.0.0 至 7.0.6，Windows 上派生批处理文件时的命令注入（GHSA-ghv9-86vm-4v8m，标为 critical）
  - 事实：它只在开发依赖里（交接清单按 review 列出、不拦交接），不随制品发出；通告说的情形只在 Windows 上，而 Wakeflow 只支持 macOS。`npm audit fix` 有修法，会动锁文件。
  - 状态：**已关闭（1.4.9）**。`npm audit fix` 只动根锁文件：`cross-spawn` 7.0.6 升到 7.1.2。它是经测试与冒烟用的 MCP 客户端带进来的，不随任何制品发出。

- **F12** [中 / 边界，两传输同批，1.4.11 逐行复核 V7 L14 F1] 〔部分｜1.4.14｜宿主会话层〕 预先批准的助手是每个角色都能用的开窗口工具（2026-12-05）
  - 事实（读代码）：两个助手给每个角色的启动参数都批准整个助手（`Bash(node <助手> *)`）；tmux 助手的 `launch` / `resume` 收任何旗标与位置参数，不核对意图里的窗口在不在配置里、角色是不是配置给它的；桌面助手只有一张禁用表。一个产品或测试窗口里的会话因此不经使用者就能开配置之外的窗口、换角色开、重启或关掉别的窗口。
  - 2026-12-05（1.4.11 第 B7a 批）：代码关闭，两种传输同一批。① 预先批准按角色收窄：Controller 整个助手，产品与测试窗口只批准发回调的那一个子命令（tmux 的 `deliver`，桌面的 `landing`），Design 不批准。② `launch` 与 `resume`（桌面只有 `launch`）只收启动说明的渲染器给出的旗标，每个带一个取值，没有位置参数，`--add-dir` 之外不重复；意图的窗口不在配置里拒绝为 `window-not-configured`，角色不是配置的那一个拒绝为 `intent-invalid`（`field: role`）；桌面的禁用表由允许表取代。③ 调用者已知属于一个不是 Controller 的窗口时，只能跑那种传输发回调的子命令（tmux 的 `deliver`、桌面的 `landing`），别的子命令一律拒绝为 `caller-not-controller`（评审 S1、S5 合成一条：不再列举管窗口的子命令，`trust`、`nudge` 与只读的子命令也就挡住了）。已知是指：`CLAUDE_CODE_SESSION_ID` 是这样一个窗口绑着的会话，或是那个会话清空之后接着它的会话（两个助手共用的清空链）。其余照旧放行：Controller 绑着的会话与它清空之后的接续、什么都没绑也不接着谁的会话（初次运行的引导会话）、没有这个变量。这一层挡的是一个窗口自己的会话误做、或照着注入的文字做 Controller 的事，不是对一个自己设这个变量的进程的边界——那一层是宿主的许可规则（①）。产品、测试与 Design 的技能只跑 `deliver` / `landing`，核过。两个助手的测试各证一次（清空的记录经真实的观察器写下）；一条测试把两张允许表与启动说明的渲染器对上（每个角色、两种传输、首次启动与带会话取值的重启、pod 与 Test 窗口、有没有额外目录，评审 S4）。助手字节变了，各工作区由维护重装。
  - 仍开放（宿主一侧，没有核过）：只批准 `deliver *` / `landing *` 的规则在 auto 模式里是否照样免问；`/clear` 之后 `CLAUDE_CODE_SESSION_ID` 是否换成新会话；产品窗口里会话内 `/resume` 换进来的会话守卫认不出（没有把它连回绑定会话的宿主事实），现场一轮核这一项；桌面接管之后 `--allowedTools` 还在不在（X30 只量过写拒绝）；意图里 `--permission-mode` 等旗标的取值与 cwd 助手不核对（取值由服务端解析，助手算不出）。在 1.4.11 的两轮现场里各核一次。
  - 2026-12-06（1.4.11 的 tmux 一轮）：不在 auto 模式的产品窗口里两处权限确认。① 回调：预先批准的规则只认 `node <助手的绝对路径> deliver …` 这一种写法，投递文字却说“从工作区根运行助手”，会话于是写成 `cd <根> && node …`，宿主逐段检查复合命令，`cd` 那一段没有规则就问。第 B8 批把这句话改成：助手是一条命令、不带 `cd`；Controller 窗口在工作区根照原样写，产品与测试窗口把路径写成绝对的。桌面的 `landing` 是同一条规则，同批改了（桌面上没有量过）；补跑的一轮里加一行看带参数的写法在 acceptEdits 下问不问（T3）。② 读插件自己的技能文件：没有任何窗口有 Read 规则，插件在每个窗口的目录之外（缓存、检出或测试用的目录都一样），所以 default 与 acceptEdits 模式下读 `wakeflow-target` 的参考文件要先问；目标技能开头的只读 git 命令同样要问。宿主有现成的机制（`--allowedTools` 里的 `Read(...)` 规则）。只登记：要不要给产品窗口加这条规则与只读 git 的规则，1.4.12 的层级文档之后定（两种传输同批；桌面接管之后 `--allowedTools` 还在不在仍没有量）。auto 模式下没有见到这两处提问。
  - 2026-12-07（1.4.11 的补充一轮第 5 行与各行的权限确认，§13.351）：① 不在 auto 模式（acceptEdits）的产品窗口里，回调的写法——一条命令、助手的绝对路径、带参数——没有权限确认，助手自己作答；前面加上 `cd <工作区根> &&` 的同一条命令也没有确认（这一行原以为宿主会问）。② 手动模式（`default`）的产品窗口里，带 `cd` 的复合命令（`cd <工作区根> && cat …`）有确认，宿主给出的“记住”选项是 `cd *`；读插件自己的技能参考文件有确认，一轮里三次，都由驱动者拒绝。所以“一条命令、不带 `cd`”仍是各种模式下都不问的写法，第 B8 批的那条规则不用改；读插件自己的文件那一处照旧只登记。
  - 2026-12-07（1.4.11 的 desktop 一轮，§13.354）：桌面上产品窗口发出回调之后跑 `landing` 的写法核实了：一条命令、助手的绝对路径、不带 `cd` 与 `&&`，auto 模式下没有权限确认，两次都是。不是 auto 的桌面窗口里没有看到——那个窗口在回调之前已由使用者切到 auto。同一轮里手动模式的桌面产品窗口有两次确认，都是复合命令（`cd <根> && cat …` 读任务包；`git diff && git add … && git commit …`），与 tmux 上量到的一致。
  - 2026-12-07（1.4.12 D0）：去处：1.4.14。余下的是不在 auto 模式的窗口里复合命令的权限确认，属于文字与允许规则。按 2026-12-07 的增补，1.4.11 现场查出的问题登记给下一版；去处由维护者 2026-12-07 定。
- **F13** [中 / 缺口，逐行复核 L14 F2，只登记] 〔开放｜搁置｜层外〕 别的窗口当作指令读的文件不在写守卫之内（2026-12-07，1.4.12 D0 登记）
  - 事实（读代码）：写守卫的表（`src/entrypoints/wakeflow-hook-write-guard.ts`，与 tmux 的拒绝规则同一张）管 `.wakeflow-local`、`.wakeflow-active`、配置、根上的两份设置文件与账本。不管：工作区根的 `CLAUDE.md` 与 `AGENTS.md`（Controller 的指令）；各受管面的记忆文件与 `.claude/settings*.json`（Design 与 Test 窗口的指令与允许规则）；根不是仓库时根上的 `.claude/skills`、`agents`、`commands`。产品窗口拿到的 `--add-dir` 是根。
  - 推断的次序：产品 agent 用编辑工具改 `Test/CLAUDE.md`，或改根 `CLAUDE.md` 受管块之外的部分，独立的 Test 窗口或 Controller 随后照着做。受管块与记忆的正文只在严格 `wakeflow_verify` 里核对，块外的文字谁都不查。
  - 方向（最小的改法）：把这几份文件加进那一张表，守卫与 tmux 的拒绝规则共用，相等测试跟着改；根上的 `.claude/` 子目录记为残余。
  - 排期：要一个越界的 agent 才触发，只登记（路线图第 3 节的附注）。
- **F14** [中 / 死路，逐行复核 L14 F3，维护者 2026-12-07 排进 1.4.12 E1] 〔已关闭｜§13.370〕 会话的工作目录进了并列的账本目录之后，观察器与写守卫都认不出它是 Wakeflow 的窗口（2026-12-07，1.4.12 D0 登记）
  - 事实（读代码）：观察器与写守卫按 hook 的 `cwd` 找工作区，`workspaceMatches`（`src/entrypoints/wakeflow-hook-workspaces.ts`）只认根、各面与各仓库。Schema 示例里的账本根 `../wakeflow-ledger` 在三者之外；每个 Claude Code 窗口（根上的也在内）都拿到它作 `--add-dir`（`src/hosts/claude-code/claude-code-window-launch-instructions.ts`），`cd` 进去之后一直留着（hook 的 `cwd` 跟着 `cd`，§13.97 只想到了子目录）。没有测试把会话的 `cwd` 放在账本里。
  - 推断的次序：产品窗口 `cd ../wakeflow-ledger` 去读阅读次序里列着的 `requirement.md`；下一次投递或推一句没有匹配的工作区，不写 `user-prompt-submit` 与 `stop` 的记录，落地证明不了，显式的接受被拒为 `resolution-evidence-missing`（`src/capabilities/delivery/decide.ts`），认领一直占着、投递停在不确定，直到那个 agent 碰巧离开账本目录，没有人被告知；这期间写守卫放行对 `.wakeflow-active` 与账本本身的编辑。
  - 方向（最小的改法）：`workspaceMatches` 也认 `storage.ledgerRoot` 的真实路径（两个读者都已读配置）：观察器与写守卫用的是同几行，一起改，每个读者加一条测试。
  - 排期：1.4.12 E1（维护者 2026-12-07）。投递的阅读次序把窗口指进账本（`src/capabilities/delivery/prompt.ts` 的 `requirementEntries`），落地那一半用不着越界的 agent；路线图第 3 节附注里“要一个越界的 agent 才触发”只对写守卫那一半成立。两半的改法是同几行，在 E1 一起改、一起测，不拆成两条。现场一轮先核对 hook 的 `cwd` 跟着 `cd` 进账本目录这一点（Z9 是在工作区根上观察到的）。
  - 2026-12-08（1.4.12 批 E1a，提交 `8d9c640f`，门日志 §13.370）：关闭。工作区的声明带上账本根（`configuredLedgerRoot` 从写守卫挪到 `src/entrypoints/wakeflow-hook-workspaces.ts`，两个读者用同一条规则：空的、或把工作区根包在里面的账本根不算），`workspaceMatches` 认账本真实路径之下的工作目录。观察器：绑定的会话在账本的 `requirements` 目录里时照写提示与结束记录；账本经符号链接到达时记录写在真实路径的工作区名下，工作区之外的提示不写。写守卫：从账本里编辑受管路径被拒，并列的别的目录不被当成工作区。连带的一处：调用者角色的检查用同一个匹配，账本里的会话在那里也解析到它的工作区。现场要看的一项（hook 的 `cwd` 跟着 `cd` 进账本）在 W 的行里。

## G. 可诊断性：失败发生后，用户、Controller 和维护者都拿不到原因

高。cause 链在 206 处被挂上然后丢弃，unexpected 信封里没有任何标识，errno 从不暴露。helper 丢弃 tmux 和 git 的 stderr。“无法检查”被报告成“不存在”，hook observer 失败时看不见。skill 对不透明失败也没有规则。错误体系新旧两套并存，由什么变成 unexpected 取决于结构上的偶然。

2026-10-09 核实：G11 大部分已修（§13.153–§13.164 的维护者 CLI），G12 已修（§13.134），G13 部分；§13.165 批次 0 做了 G3（errno 投影）、G4（不透明失败规则）、G6（助手 detail）；G1、G2、G5、G7、G8、G9、G10 开放，归批次 1/2。

- **G1** [高 / 缺口] 〔部分｜搁置｜层外〕 没有任何诊断落点：206 处挂上的 cause 从来没人读，unexpected 信封里没有 id（计划阶段 4；状态：部分（§13.166 批次 1）：`.wakeflow-local/runtime/incidents/` 的 0600 事故记录（最多 50 条，id 前缀 `incident_` 登记进 contracts）；公共工具以 unexpected 或 io-failure 失败时写一条、信封 `details.incidentId` 回显、stderr 打一行 `wakeflow: incident <id>`；记录含公开错误细节、cause 链每层的名/码/reason/errno 与请求顶层键名，不含消息与栈；未初始化工作区不写。栈帧与经脱敏的消息未写，技能文本尚未提及 incidentId）（**1.3 第二批，§13.236**：四份技能的失败条目写明把 `details.incidentId` 交给用户，目标与 Design 技能点名记录所在目录；栈帧与脱敏消息仍未写。）（**2026-11-09 收敛：1.3.0 批 6**——技能文本已交出 incidentId（§13.236）；余项：事故记录带脱敏消息）（**已做 1.3.0 批 6，§13.243**：事故记录的 cause 链每一层另带脱敏并截断后的消息与错误自己说出的位置（`path`），记录另带最里层错误的栈帧（函数名与相对制品的位置，至多 12 帧）。脱敏规则：双引号与反引号之间的内容整段换掉，单引号里不像标识符的换掉，绝对路径、`file://`、邮箱与不带类型前缀的 UUID 换成占位记号，结果单行、至多 240 个码点。配合 G3，链现在能一直读到 Node 的系统错误。**余项**：脱敏按形状识别，没有引号也不是路径的自由文本片段认不出；事故记录仍只在工作区里，没有汇总或上报的入口）
  - 说明：所有非 Wakeflow 错误到了 Controller 那里都是同样的两个 token，磁盘、stderr 和结果里都没留下消息、栈、errno 或 cause 链。两次原因不同的失败无法区分，同一调用的两次失败也无法关联。隐私边界靠的是彻底放弃诊断，而不是脱敏。用户想报 bug 只能交出整个包含私有产品数据的工作区，这恰恰是隐私设计要避免的。
  - 证据：kernel/error.ts:13 注释说原始异常只保存在 cause 上供本地诊断；`rg '\.cause\b' src` 只命中 error.ts:105 的构造函数；`rg '\{ cause' src` 有 206 处；wakeflow-public-mcp-tool.ts:95-98、116-133：固定 {wakeflow-unexpected, unexpected}，没有关联 id、时间戳或产物摘要；wakeflow-mcp-stdio.ts:12-22 的 onerror 忽略参数；src 里写 stderr 的只有 stdio 固定行和 hook-observer.ts:758；gate-log §13.131 L3854：blocker details 的 TypeError 和缺少末尾换行的 locator 都是补测试时顺带挖出来的；§13.125 L3625 需要 WAKEFLOW_DEBUG_EXIT=1 的调试窗口
  - 建议：在边界（failedToolResult 和 hook-observer main）写入有界的私有 incident 记录 `.wakeflow-local/runtime/incidents/<incidentId>.json`（0600，只保留最近约 50 条），内容包括 UTC 时间、工具、产物摘要、错误名/code/reason/path 链、Node errno、相对于产物根的栈帧、只含键的请求形状摘要；消息只在通过现有脱敏边界后才写入。信封里回显 details.incidentId，stderr 输出一行 `wakeflow: incident <id>`。把这个目录登记到 private-mode 普查和 local-layout 的预期条目里。
  - 2026-12-07（1.4.12 D0）：去处：搁置，维护者 2026-12-07 定。
- **G2** [中 / 债务] 〔已关闭｜§13.308〕 何时变成 unexpected 取决于结构上的偶然：新旧两套错误体系并存，182 个未收敛的旧 code 外泄，errno 和错误构造违规都坍缩成 unexpected（计划阶段 4；状态：边界已修（§13.166 批次 1）：内核 `translateLegacyError` 按 185 项家族表把旧错误码翻成封闭码（foundation 文件系统/git/进程/时钟 → io-failure，foundation 数据/文本/Schema → unexpected，三旧域与宿主 → precondition-failed，contracts → invalid-request，retryable → concurrency-conflict），旧码进 `details.legacyCode`，`toWakeflowError` 先走翻译器；公共信封的逐字段投影与 `wakeflow-unexpected` 退役，静态测试要求表与源码旧错误类一致。capability 层的手工映射、信封的 JSON Schema 与构造违规清洗未做，归批次 7）
  - 说明：可诊断的 code 和 unexpected 之间的界线，与调用方能否采取行动无关。每当底层出现新的失败模式，都要手工穿过“模块类 → 领域类 → capability 表 → WakeflowError”这一串映射，漏掉一环，aborted、busy、recovery-required 这类可恢复状态就会降级成 unexpected，Agent 也就失去恢复提示。这类转换代码也是 capability service 膨胀到两千行的主要原因之一。
  - 证据：ADR-0013 D：唯一的 WakeflowError 加封闭 code 表，“301 个错误类删除”；src 里仍有 188-192 个 `extends Error` 类、182 个不同的旧 readonly code；wakeflow-public-mcp-tool.ts:80-93 legacyErrorDetails 投影任何带 code 和 reason 的对象，注释说 L1 后退役；gate-log L2416 计划在 L1 末尾一次完成，但没有做；typed instanceof 转换 1,918 处，`reason === "aborted"` 333 处分布在 109 个文件；双重转换的例子：managed-evidence-capture-planning-service.ts:166/225-289 → capabilities/evidence/service.ts:129-240；Node errno 没有自己的 reason，于是变成 unexpected；kernel/error.ts:66-81 的 assertReason/assertPath 会在失败路径上抛 TypeError（§13.131 blocker 机制），336 个 fail() 用模板拼 reason/path；带 home 路径的已知错误会退回固定的 unexpected（error-envelope.test.ts:217-235）；公开信封没有 JSON Schema；约 185-192 个局部 fail* helper 不接受 cause，重新映射时就断了链
  - 建议：在边界完成 ADR-0013 D：旧错误映射到封闭 code（文件系统和 git 类映射为 io-failure，损坏的私有记录映射为 invalid-request，等等），旧 code 和 reason 放进 causeCode/causeReason；给信封加 JSON Schema 并测试。让 WakeflowError 在失败路径上的构造不抛异常（清洗，或者退回 reason malformed-error 并保留原始 cause）。底层从 foundation/filesystem 和 abort 路径开始直接抛 WakeflowError。局部 fail helper 加可选的 cause 参数。加一个测试：把每个导出的错误 reason 送进 capability 映射，出现 unexpected 就失败。
  - 2026-11-27（`.build/research/reports/2026-11-27-layering/r1-error-classes.md`，不含生成目录的脚本计数）：ADR-0013 决定 D 仍未执行，批次 7 只做了阶段表那一项（§13.174）。现状：200 个模块错误类加 `WakeflowError`，定义 8,172 行，其中消息表 1,941 行，只有事故记录读它；1,998 处 `instanceof`，做映射的 1,648 处里 89% 不读原因、整类照搬，翻译分支 4,448 行；从基础层错误到公开拒绝最长 12 跳，信封只露第一个内层原因（`causeReason`），`precondition-failed` 不写事故记录，中间各层的名字都丢掉。41 个类不经翻译直达边界、由家族表定码；没有 `code` 的五个类与码不带 `wakeflow-` 前缀的 `RootedReadWriteScopeError` 要是逃出去，是不带 `legacyCode` 的 `unexpected/unhandled`。计划主题 B 换了目标：错误类留着、只留一处定义，链上只翻一次；这要给 ADR-0013 决定 D 写修订并关闭本项，等用户（计划第 5 节第 2 项）。
  - 状态：已关闭（2026-11-28，§13.308）。模块错误是一个形状（§13.303），一条链只翻一次：翻译 1,931 处变 1,417 处，三跳以上的链 288 条变 26 条；未登记的 `wakeflow-*` 码走默认家族 `precondition-failed`，没有码或码不带前缀的类都补上了；公开原因每个出口一个，规则在 `causeReason`。余下的方向各自登记：L23、L24、L26。
- **G3** [中 / 缺口] 〔已关闭｜§13.309〕 errno 从不暴露，尽管信封已经有 causeCode 字段，foundation 也已经有安全的 errno 读取器（计划阶段 4；状态：部分（§13.165 批次 0）：`WakeflowError.toPublicDetails` 沿 cause 链（至多 8 层）投影第一个 Node errno 为 `causeCode`、第一个内层 kebab reason 为 `causeReason`，公开信封随之携带；四份技能写明 `causeCode` 的 E* 是要转告用户的操作系统错误；137 处不带 cause 的 operation-failure 映射未补）（**2026-11-09 收敛：1.3.0 批 6**——不带 cause 的 operation-failure 映射补 cause）（**已做 1.3.0 批 6，§13.243**：规则是"在处理一个捕到的错误时抛出的失败，把那个错误留作 cause"。登记时数的 137 处只是 reason 为 `operation-failure` 的映射；真正丢掉系统错误码的是叶子上的空 `catch`，以及各层 catch 里所有不带 cause 的 `fail`。按规则用脚本改写：约 1,600 处调用把捕到的错误传下去，84 处空 `catch` 补上绑定，152 个模块的 fail 辅助函数与错误类接受可选的 cause。一条端到端测试钉住：写不进的目录给出的失败，公开细节的 `causeCode` 是 `EACCES`。**不改的**：解析与净化类模块（foundation 的 data、text、time、identity、crypto、schema、event-sourcing，contracts 的身份解析）与任务包读时钟的那一处——它们捕到的是注入的回调或不可信输入抛出的东西，测试钉住了"不保留"。**余项**：规则没有静态检查守住，新写的 catch 可能漏传；9 处签名不规则的辅助函数没有改）
  - 说明：EACCES、ENOSPC 这样的 errno 是符合 details 值格式的短 token，不含路径也不含用户文本，暴露出来没有隐私代价。有了它，io-failure/demand-root-remove 就能变成用户可处理的信息：权限问题、磁盘满，或者文件被编辑器占用。
  - 证据：wakeflow-public-mcp-tool.ts:41-42 声明了 causeCode/causeReason，但 WakeflowError.toPublicDetails（error.ts:116-124）从不填写；demand/archive.ts:659-663：rm 失败变成 io-failure/demand-root-remove，EACCES、EBUSY、ENOTEMPTY 看起来完全一样；pod-worktree-receipts.ts:791-795 也是这样；`"operation-failure"` 有 137 处，例如 loaded-artifact-tree-transfer-publication.ts:290 不带 cause；node-system-error.ts:44 readNodeSystemErrorCode 已有约 20 个文件在用
  - 建议：在 toPublicDetails 或 failedToolResult 里沿 cause 链找到第一个 Node 系统错误，把它的 code 投影到 causeCode，第一个旧 code/reason 投影到 causeReason；给 137 处 operation-failure 映射补上 cause。在 Controller skill 加一句：`causeCode: E*` 指的是要告诉用户的操作系统错误。
  - 2026-12-07（1.4.12 D0）：已关闭（§13.309）。余项“规则没有静态检查守住”由 `tests/tooling/architecture/cause-chain-guard.test.ts` 守住。
- **G4** [中 / 缺口] 〔已关闭｜§13.165〕 Controller skill 没有处理不透明失败的规则，唯一的规则是“修好原因再调用”；retryable 也没教（计划阶段 4；状态：已修（§13.165 批次 0）：Controller 技能的规则——`unexpected`、`io-failure` 或表外码是失败不是拒绝，只有 `retryable` 为 true 或读调用才重试一次，然后 status、verify、停下并转告工具名、code/reason、causeCode，不改文件；停止条件加“Wakeflow 工具服务不可用或断开”；Target/Test/Design 各一条）
  - 说明：遇到 unexpected、io-failure 或旧的 wakeflow-<foundation> code 时，根本没有“原因”可修，唯一的指令会驱使 Agent 重试或瞎改文件。retryable 是判断能否安全重试的唯一机器信号，却从来没教给 Agent。
  - 证据：wakeflow-controller/SKILL.md:43-45“读返回内容、修原因、再调用”；:185-187 的停止条件不包括工具错误；`rg -i 'unexpected|io-failure|retryable|WakeflowMcpError' assets/agent-text` 没有结果；`retryable: true` 有 20 处；验证者更正：§13.131 之后 unexpected 已经少见；“宿主效果不可用”算一个部分出口；/mcp 重连只教给了 server 过期的场景
  - 建议：在 Controller skill 加一条短规则（Target/Test/Design 各加一行）：code 为 unexpected、io-failure 或不在封闭表内的信封不是拒绝；只有 retryable 为 true 或调用是幂等读取时才重试，而且最多一次；然后跑 status 和 verify，停下来，把工具名、code/reason 和 incidentId 告诉用户，不做任何编辑。再加一个“Wakeflow 工具 server 不可用或断开”的停止条件。
- **G5** [中 / 缺口] 〔部分｜搁置｜层外〕 133 个业务拒绝 reason 里有 128 个没出现在任何 agent 文本或工具描述中（计划阶段 4；状态：开放）（**2026-11-09 收敛：1.3.0 批 6**——业务拒绝 reason 的参考表由代码生成并随制品发布）（**已做 1.3.0 批 6，§13.243**：`tooling/codegen/refusal-reference.ts` 从源码里扫出六个拒绝类 `code` 下的 185 个 reason（`fail`、判定函数的 `reject`、映射元组与模板四种写法），生成 `references/refusals.md` 随 Controller 技能发布到两份制品：每个 `code` 一段处理办法，按切片列出 reason，十个"第一反应是错的"的 reason 各有注记（`request-digest`、`stream-advanced`、`snapshot-stale`、`review-unit-stale`、`fence-mismatch`、`window-claimed`、`claim-held`、`pod-busy`、`hook-evidence-missing`、`authority-reference-unknown`）。`refusals:check` 进门，源码里多一个或少一个 reason 就必须重新生成；注记点名的 reason 从源码消失时生成失败。技能的拒绝规则指向这份参考。**余项**：信封里没有机器可读的 remedy 字段；预览的 `blockerCodes` 不在这份表里（各自的参考里讲）；target 与 test 技能没有各自的短表）
  - 说明：通用规则对显而易见的情况有效，但对某些情况会给出错误的本能反应。最危险的是中断后的 idempotency-mismatch：Agent 凭记忆重建请求时改了某个字段，得到 request-digest，于是“修复”成一个新 key，重放就可能变成第二次写入。stale snapshot 需要重新 inspect，而不是重试；claim 类拒绝不能去释放一个还活着的 claim。
  - 证据：对 src 只读扫描 precondition-failed/concurrency-conflict/idempotency-mismatch/not-found/capacity-exceeded 的 reason，共 133 个，128 个在 SKILL、reference、README、profile 里都不出现；request-digest、review-unit-stale、snapshot-stale、stream-advanced、fence-mismatch、window-claimed、claim-held、pod-busy、hook-evidence-missing、authority-reference-unknown 全部 0 命中；§13.128 pod Controller 就栽在最后一个上；验证者更正：信封不止 code/reason，还有 path、retryable、details、causeCode/causeReason、授权字段；“新 key 导致二次写入”是推断
  - 建议：在 Controller SKILL 或投递参考里加一张“你会遇到的拒绝”表，target/test 各加 3 到 4 行，按处理方式分组：重新 inspect 再重试（concurrency 类）、原样重放而不是换新 key（idempotency-mismatch）、等待或查看 status（claim-held、window-claimed、pod-busy）、上报用户（完整性故障）。对 concurrency 和 idempotency 类在信封里给机器可读的 remedy 提示。加一个静态测试：每个 Agent 可处理的 reason 要么有文档，要么被标为 internal。
  - 2026-12-07（1.4.12 D0）：去处：搁置，维护者 2026-12-07 定。
- **G6** [中 / 缺口] 〔已关闭｜§13.165〕 tmux helper 捕获了 tmux 和 git 的 stderr 却丢掉；HelperFailure 以外的失败以 exit 2 加裸的 unexpected 退出（计划阶段 4；状态：已修（§13.165 批次 0）：worktree-list/add、tmux-create 与三处 capture 的拒绝附带有界 `detail`（stderr 首行、≤200 字符，工作区根与 home 换成占位符、其余绝对路径为 `<path>`），unexpected 路径附 `errorName` 与 errno `causeCode`；Claude 的窗口文本教“未知 reason 原样转告 reason/hint/detail/causeCode 并停下”）
  - 说明：对不懂 tmux 的用户来说，helper 是 Controller 执行所有宿主步骤的方式。tmux 或 git 失败时，唯一能说明原因的那一行（嵌套会话、没有 server、分支已被检出）被丢掉了，Controller 拿到的是一个没教过的 token，无法告诉用户该做什么。
  - 证据：claude-code-tmux-asset.ts:308-318 run() 返回 stderr，但全文件只在 :317 出现一次；refuse('worktree-add-failed', {branch, status})（:566）丢掉了 git 的原因；tmux-create-failed（:795）、worktree-list-failed（:544）、capture-failed（:1187）也一样；主 catch（:1306-1312）输出 reason 'unexpected' 并 exit 2；:883-885 把任何错误重新包装成 HelperFailure('unexpected')；36 个 refuse() reason 中只有 3 个出现在 agent 文本里（许多是自解释的参数错误）；statusline 资产（:80-187）的 catch 一律静默回退
  - 建议：helper 拒绝时附带有界的 detail：stderr 第一行，单行化，最多 200 字符，工作区根和 home 替换为占位符。unexpected 路径附带 error.name 和 errno。在 Claude profile 里教一条通用规则：遇到未知的 helper reason，就把 detail 转告用户然后停下。可选：helper 也写 incident 记录。
- **G7** [中 / 风险] 〔已关闭｜§13.167〕 “没能检查”被报告成“不存在”：任何 stat 错误都会让还在的 worktree 显示为 checkout-missing 或 prunable（计划阶段 4；状态：已修（§13.167 批次 2）：`observeWorktreeCheckout` 三态 present / absent / unknown（输入错误 → absent，其他观察错误 → unknown），pod 状态、工作区观察与仓库指针观察都用三态，prunable 只在 absent；pod close 预览对 unknown 以 `worktree-checkout-unknown:<id>` 阻塞并交给用户，recover 只把 absent 当过期；status/pod 结果的 receipt 枚举加 `checkout-unknown`）
  - 说明：EACCES/EPERM（例如 macOS TCC 挡住了 Documents 子树）、ELOOP、EIO 都会被当成“checkout 已不在”，pod 关闭照样走到 close-complete 并退役 receipt，而 checkout 还在，最后留下一个孤儿 worktree。Wakeflow 本身不删 checkout，所以不会丢数据。这违背了 README 自己的承诺。触发条件是推断出来的，可能不常见。
  - 证据：governance/pod/pod-worktree-receipts.ts:800-811 worktreeCheckoutPresent：任何错误都 return false；repository-pointer-observation.ts:292-299 同样处理，结果喂给 :330 的 prunable；pod/service.ts:384-391、:663、:728、:753-755：false 映射为 checkout-missing，receipt 被退役，并放行 close-complete；assets/agent-text/README.md:88-90 承诺“无法检查”永远不会被报告成“没问题”；有 28 处 catch 后返回 null 或 false，分布在 9 个文件里（hook observer 占 13 处）
  - 建议：用 readNodeSystemErrorCode，只把 ENOENT/ENOTDIR 视为不存在，其他 errno 变成第三种状态 unknown：阻止 close-complete，并以 unavailable 加 causeCode 显示。其余 27 处 catch-to-null 按同样方式审一遍。
- **G8** [中 / 缺口] 〔部分｜搁置｜层外〕 hook observer 的失败不可见：总是 exit 0，只写一个 stderr code，verify 只在宿主完全没有记录时才报警（计划阶段 4；状态：部分（§13.166 批次 1）：写失败在该工作区留 `source: hook-observer` 的事故记录（含宿主、事件、cause 链），verify 的 host-hook-channel 门按宿主报 `write-failures-<n>`（信息，不改 verdict）；最近一次时间未显示，`internal` 分支没有根不留记录，宿主是否展示 stderr 仍未验证；现场 L21（§13.226）在 WakeflowTestWorkspace9 看到一条 2026-10-28 的事故：`user-prompt-submit` 的观察写入以 `observation-write-stage-changed`（原子写的 stage-changed）失败，计数此后一直是 1，Controller 每次都如实报"原因未查明"——成因待查，且该计数没有清零或按时间淡出的办法）（**2026-11-09 收敛：1.3.0 批 6**——观察器写失败：最近一次时间、计数淡出、查明 L21 的 stage-changed 成因）（**已做 1.3.0 批 6，§13.243**：verify 的 hook 证据门只数近七天的写失败，并带上最近一次的时间（`<宿主>:write-failures-<n>:last-<UTC 分钟>`），七天没有新的就自己消失；Controller 参考写明这是信息、报一次即可。L21 那条 `observation-write-stage-changed` 的成因没有查明：记录只有 reason，原子写里有九处检查会报它，判不出是哪一处；在同一台机器的同类目录里各跑了一万多次创建、同步、比对，节点在 fsync 前后没有变过，复现不了。改为让下一次自己带位置——九处检查各有自己的位置记号（`$stage/after-sync`、`$stage/handle`、`$stage/path-missing`、`$stage/kind`、`$stage/link-count`、`$stage/handle-node`、`$stage/path-node`、`$stage/bytes`、`$stage/verified-node`），事故记录把位置记在 cause 链上。**余项**：成因本身仍未知；`internal` 分支没有根时不留记录；宿主是否展示观察器的 stderr 仍未验证）
  - 说明：落地只能由 hook 记录证明，observer 写失败会表现为“投递看起来发了，却没有证据”。宿主是否会展示 exit 0 时的 stderr 没有验证过，推测在非 verbose 模式下看不到。Controller 针对静默的恢复流程，恰恰对 Wakeflow 本可以记下来的这个原因是盲的。
  - 证据：wakeflow-hook-observer.ts:742-767：失败映射为 internal，只写 'wakeflow-hook-observer: <code>'，exit 固定为 0；write-failed 不在任何地方持久化；observation/decide.ts:498-518 host-hook-channel gate 报 absent、records-0、unavailable、mode、skipped-N，看不到第一条记录之后的单次写失败；ADR-0009 L9：hook 总是 exit 0，stdout 为空
  - 建议：observer 已经找到工作区但写入失败时，在该工作区 .wakeflow-local/runtime/ 下追加一个很小的失败标记（时间、code、事件类型、哈希后的会话 id），沿用 incident id 方案；status/verify 显示 hook-failures:<n> 和最近一次的时间。宿主是否展示 stderr，在每个宿主上都标为未验证，直到现场确认。
  - 2026-12-07（1.4.12 D0）：去处：搁置，维护者 2026-12-07 定。
- **G9** [中 / 缺口] 〔开放｜搁置｜—〕 没有故障注入，也没有“绝不出现 unexpected”的全量扫描；§13.131 的两次逃逸都是偶然发现的（计划阶段 4；状态：开放）（**2026-11-09 收敛：1.3.0 批 6**——损坏输入的"绝不出现 unexpected"扫描进门）（**已做 1.3.0 批 6，§13.243**：门里多一条全量扫描——健康工作区的每一类状态文件各取一个（配置、窗口绑定、hook 记录、窗口投影、活动索引与状态文档、看板索引与认领状态、Demand 的权威与身份、事件提交、索引、快照、进度投影、账本的记录与两份文档，共 18 类），逐一清空、截成半份、换成形状不对的合法 JSON，每次调用 status、verify 与 reconcile 预览：162 次调用里 138 次照常返回（门报失败或 unavailable）、24 次是类型化的拒绝，没有一次 `unexpected`，也没有不是 WakeflowError 的异常。**余项**：只扫了这三个读得最广的入口，写入类工具（认领、规划、投递、评审、证据）在坏输入上的表现没有扫；破坏方式是三种整文件替换，没有逐字段变异）
  - 说明：1121 个测试证明了正常路径和列举出来的拒绝，但没有回答一个问题：20 个工具遇到私有记录被截断、带 CRLF、缺末尾换行、不可读、是目录或是符号链接时会怎样。§13.131 的两次逃逸正是这类输入造成的，每新增一种记录类型或 foundation 读取器，都可能再引入一个。
  - 证据：`rg -l 'EACCES|chmod\(.*0o000|ENOSPC|EMFILE' tests` 没有结果；已有的 chmod 测的是权限模式漂移；wakeflow-unexpected 只出现在两个测信封形状的测试里；约 16 个测试文件有各自模块的损坏测试（CRLF、截断、缺末尾换行），但没有跨工具的不变量
  - 建议：做一个表驱动的扫描：每个工具配一个夹具工作区 × 每种损坏方式（截断、去掉末尾换行、CRLF、BOM、在平台允许时 chmod 000、文件和目录互换、符号链接）× 每类私有记录，断言信封 code 在封闭表内、不是 unexpected、且没有写入。纳入 npm test。
  - 2026-12-07（1.4.12 D0）：更正：§13.243 加进门的扫描已在 1.4.2 的验证瘦身里删掉（`49bd40e5`，§13.279，见 D13）。本条因此回到开放，按那次瘦身的原则搁置。去处由维护者 2026-12-07 定。
- **G10** [低 / 风险] 〔已关闭｜§13.166〕 MCP 启动器没有进程级守卫，hook 启动器却有：server 崩溃会打印带绝对路径的完整栈，20 个工具静默消失（计划阶段 4；状态：已修（§13.166 批次 1）：MCP launcher 带进程守卫，动态 import 失败、未捕获异常与未处理拒绝只打一行 `wakeflow: incident <id> (<stage>: <errorName>)` 并以 1 退出；Controller 的停止条件已在 §13.165 加上“工具服务不可用或断开”）
  - 说明：两个启动器的隐私策略正好相反。import 失败（Node 版本不对、模块缺失）或 server 崩溃时，走的是 Node 默认处理器：栈带绝对路径，server 退出。Controller 只看到工具调用在宿主层面失败，没有任何 skill 文本覆盖这种情况。
  - 证据：plugins/claude-code-wakeflow/mcp/server.mjs 只有 import 和调用，没有 uncaughtException/unhandledRejection 守卫；hooks/observe.mjs:3-24 显式加了守卫；src 里只有 hook-observer.ts:778-779 注册了守卫；src 里没有发现浮动的 promise，这条路径今天是否会触发未经证实
  - 建议：统一策略：MCP 启动器也加守卫，写脱敏后的 incident 记录和一行带 incident id 的 stderr，然后以非零码退出。在 Controller 的停止条件里加上“Wakeflow 工具不可用”，告诉用户用 /mcp 重连或重启。
- **G11** [低 / 债务] 〔已关闭｜§13.164〕 维护者的诊断工具（现场驱动脚本、调试开关）没有纳入版本管理，每次现场排查都从零开始（计划阶段 4；状态：大部分已修（§13.153–§13.164：verify/doctor/lab/fault/live/capture/ci/timings、构建锁、impact、handoff、release bump、mcp call、cache refresh、flaky、atlas drift、scaffold）；仍开放：工作区全自动取证、无源码安装诊断、原生宿主可信关联、远端 CI 的执行记录）（**2026-11-09 收敛：关闭**——维护者工具 §13.153–§13.164；看板索引两列 §13.209）
  - 后续进展（§13.153）：仓库内已实现并验证 `wf verify`、只读环境/制品 doctor 和完整回执的耗时建议导出，当前代码尚未提交。实验环境、原生宿主驱动与工作区故障包仍待后续批次；本项未整体关闭。
  - 后续进展（§13.154）：增加可丢弃双产品实验环境、生成 stdio readiness 场景、精确清单保护的清理，以及五类固定故障矩阵。两个新根的双宿主 CLI 实跑与 102 项故障回归通过；原生宿主行动单、完整业务/worktree 预设和工作区故障包仍待实施，本项保持开放。
  - 后续进展（§13.155）：增加原生项目聊天行动单、单次尝试记录与导入证据一致性检查、隐私命令模型、CI 配置和受限摘要导出/下载校验。真实测试区只读确认 5 个既有绑定，重复创建被拒绝；窗口到 MCP 的可信关联、完整原生业务/worktree 和故障包仍未闭合。远端 CI 尚未执行，本项保持开放。
  - 后续进展（§13.156）：维护工具的 21 份文件完成语义补审，原 5 页图谱漂移已闭合；新增维护验证、lab/live 和 CI/模型证据图，105 图渲染及图谱独立门通过。图谱只记录已有实现与停止点，不补足原生业务、故障包或远端 CI 的缺口，本项保持开放。
  - 后续进展（§13.157）：增加单产品、双产品与真实Git worktree的固定合成业务实验、成功回执与资源清单的交叉准入、同字节替换保护，以及只读工作区doctor。原生新环境已初始化并获10聊天授权，但项目入口仍待人工登记；追加修复Node CLI重排导致耗时队列失效的问题，真实进程回归、1297项完整门、双宿主smoke和108图独立门通过。原生闭环、工作区原始故障包和远端CI仍未关闭。
  - 后续进展（§13.158）：同一外层项目的10个原生Codex聊天完成main与worktree两份Demand、一次实现返工及一次仅重跑失败步骤的测试尝试；独立Test分别22、36项通过，另有128组隔离检查。两份归档摘要独立复算一致；10个聊天的归档操作获得成功回执、10个binding退役，2个检出与临时分支回收并保留Git bundle。归档列表回读到9个聊天，最后一个仅有明确归档返回及notLoaded读回，该缺口保留。测试脚本曾依赖已轮换快照，已改用冻结合同与不可变证据；应优先补测试记录脚手架。原生宿主可信关联、回调hook、工作区原始故障包及远端CI仍未关闭。
  - 后续进展（§13.159）：维护者测试捕获与导入回执已实现：冻结既有合同和显式命令、限定重试步骤、稳定独占标记、原始双流/前后观察、离线完整性及双摘要约定。16项聚焦回归和22项历史真实材料CLI重放通过，两个临时linked checkout已回收；此批未新增原生聊天，不补足实时授权、hook或宿主身份。首轮失败/中断、5项隔离复验和最终2 worker的1313项完整通过分别留证，双宿主smoke通过；工作区原始故障包、无源码安装诊断、impact、远端CI和生成产物差异展示仍未整体完成。
  - 后续进展（§13.160）：已实现维护者明确文件的只读故障包、离线复验和独立分享摘要；19项聚焦与两种生成制品的真实CLI正反场景通过。保留损坏配置原字节、已核验候选和部分观察，修正成功摘要缺少调用证据的一致性缺口；权限夹具明确0600/0644，不再依赖umask。工作区全自动取证、无源码诊断、impact、原生关联及远端CI仍未闭合；最终3 worker完整门1326项、双宿主smoke与112图验证通过；2 worker外层预算中断保留。
  - 说明：每次真实环境验证都依赖一次性脚本，脚本本身的 bug 要在现场调试，经验也留不下来。对没验证过的 Codex 宿主，更是没有现成的驱动。
  - 证据：WAKEFLOW_DEBUG_EXIT=1 只出现在 gate-log（§13.125 L3625）；§13.130 L3830 用外部的 live-130.mjs 驱动；git ls-files 里没有 live-*；§13.128 L3734：维护者脚本把 `binding: {status: 'unregistered'}` 当成已绑定，发出了一次在 `$` 处被拒的 decommission；tooling/ 只有 architecture、artifacts、codegen、release、testing
  - 建议：在 tooling/ 下纳入一个只读诊断驱动（`npm run diagnose -- <workspace>`）：通过 stdio 对候选产物调用 status、verify、inspect，打印 incident 记录，路径脱敏。任何会修改状态的模式都放在显式开关后面，并且只用于指定的一次性工作区。
  - 2026-12-07（1.4.12 D0）：更正：上面收敛标记里的“看板索引两列 §13.209”说的是另一条重号的 G11，那一条已改号为 I26。本条按维护者工具 §13.153 至 §13.164 关闭。
- **G12** [中 / 缺口] 〔已关闭｜§13.134〕 `record_evidence` 的 kind 与来源不符时只报 `invalid-request/selection`；`plan_target_task` 的 `selectedAuthorityMemberRefs` 要完整 ledger memberRef 路径，工具说明没写（计划阶段 4；状态：已修（§13.134）：kind 与来源不符拒绝为 `invalid-request` / `kind-source-mismatch` / `$request.selection.kind`，工具说明与 evidence.md 写明允许的组合；plan_target_task 说明写明 `requirements/<requirementId>/landing.md` 这样的完整 memberRef）
  - 说明：Controller 用 `transcript` 登记文件来源的证据被拒，只拿到 `invalid-request` 与 `selection`，不知道是 kind 与来源不匹配；规划时写裸文件名被拒为 `authority-reference-unknown`，说明里没有写要完整路径。两处都是靠试错过去的。
  - 证据：§13.133 现场，Controller 报告。
  - 建议：拒绝原因点名不匹配的字段与允许的组合；工具说明写明 memberRef 的形式并给一个例子。
- **G13** [低 / 缺口] 〔已关闭｜§13.308〕 三处 Controller 靠猜的规则：rework 带 `blockingReasons` 只报 `record-schema` / `$request.decision`；re-arm 后提示词里仍是第 1 代的 generation 与 claimDigest；仓库已有验收过的 target 时只能 continuation、不能 replacement（计划阶段 4；状态：部分（§13.135、§13.136）：delivery-and-review.md 写明 lineage、re-arm 围栏、rework 的 `blockingReasons` 与另一次尝试的检查要求；决定记录的 Schema / 关系拒绝仍只报 `record-schema` / `record-relation` 与 `$request.decision`，不点名字段）（**2026-11-09 收敛：1.3.0 批 6**——决定记录的 Schema / 关系拒绝点名字段）（**已做 1.3.0 批 6，§13.243**：决定记录、报告与投递记录的 Schema 与关系拒绝把记录自己说出的位置接在请求位置之后——rework 带了 `blockingReasons` 被拒时 `path` 是 `$request/decision/blockingReasons`，不再只是 `$request.decision`；Controller 参考写明按它改那个字段）
  - 说明：§13.135 现场 Controller 第一次记 rework 被拒后猜是 `blockingReasons` 所致（Schema 的 rework 分支要求 `maxItems: 0`、`requirementAlignment: aligned`）；re-arm 后担心导入会因旧围栏被拒（导入按设计接受同一投递更早一代的围栏）；按文字选 replacement 被拒为 `lineage-continuation-required`。
  - 证据：`controller-implementation-review-decision.schema.json` 的 if/then 分支；`result-review/service.ts` 的 `assertEarlierGenerationFence`；`tasking/decide.ts` 的 `deriveLineageBlockers`。
  - 建议：（文字已补）决定记录的 Schema 拒绝在 path 里点名出错的字段（例如 `$request.decision.blockingReasons`）。
  - 2026-11-28（§13.308）：第一条已修。带 `blockingReasons` 的 rework 现在是 `invalid-request/review-decision`，`path` 是 `$request/blockingReasons`，违反的规则在 `causeReason`；技能里的那句指引同步改写。
  - 2026-12-07（1.4.12 D0）：已关闭（§13.308）。三条都已做：第二、三条在 §13.135、§13.136 与 §13.243，第一条在 §13.308；此前没有标关闭。
- **G14** [中 / 设计] 〔已关闭｜§13.239〕 启动意图摘要把整个 `hosts` 块加账本根算进每个窗口（`launchConfigDigest`）：reconfigure 改一个角色的模型或思考档，8 个窗口全显示 `launchIntent: drifted`（只是信息，但误导人去重开；正式工作区 2026-11-09 分析所得，§13.232）。修法：按窗口角色解析后的启动参数（模型、思考档、权限模式、传输、tmux 名）算摘要；reconcile 对"公式变了但启动命令没变"的绑定一次性迁移已登记摘要，避免升级后全部 drifted。1.2.2。（**2026-11-09 改判，不进 1.2.2**：只换摘要公式帮不到已登记的窗口——旧绑定只存旧公式的摘要，升级后要么全部 drifted，要么靠双公式比较维持原样，都要等窗口重新握手才受益。改为在 1.3"宿主漂移可诊断"里让绑定在握手时记录解析后的启动参数取值（模型、思考档、权限模式、传输），漂移按字段比较并说出哪一项变了；没有取值的旧绑定退回摘要比较。）（**2026-11-09 收敛：1.3.0 批 2**——绑定记录解析后的启动参数取值，漂移按字段说话）（**已修 1.3.0 批 2，§13.239**：绑定记录握手时这个窗口解析后的启动取值与它自己的启动摘要；status 按窗口比较并在 `changes` 里逐项列出，旧绑定与对端宿主的窗口退回整份意图摘要、标 `comparison: "config"`）
- **G15** [低 / 行为] 〔已关闭｜§13.267〕 Controller 自产的核对日志（npm / tsc 输出带绝对路径）两次触发 `record_evidence` 的隐私扫描，改写后通过（正式工作区首个 Demand，§13.232）。evidence 参考已要求先替换为 `<workspace root>`；考虑给 `record_evidence` 加按工作区根脱敏的选项。1.2.2 评估。（**2026-11-09：不加工具选项**——脱敏会改变证据字节，是新的能力面；Controller 被拒一次后都自己改对了，evidence 参考的规则已在。保留观察。）（**2026-11-09 收敛：宿主约束或观察，不计入开放**）
  - 2026-12-07（1.4.12 D0）：已关闭（§13.267）：隐私扫描只认凭证之后，核对日志里的绝对路径不再被拒。原先记作宿主约束不对：这是 Wakeflow 自己的扫描。
- **G16** [低 / 行为] 〔已关闭｜§13.234〕 完成前的严格校验把 Finder 在受管私有目录里留下的 `.DS_Store`（0644）判为 `local-layout` 失败；Controller 用 reconcile 收回权限位后通过（正式工作区首个 Demand，§13.232）。修复路径成立；考虑让布局检查忽略 `.DS_Store`，或在文本里点名这个成因。（**已修 1.2.2**，§13.234：私有树的模式普查不再把安全漂移的 `.DS_Store` 普通文件算作漂移；同名目录、符号链接与 unsafe 节点照常报告。）
- **G17** [低 / 缺陷] 〔已关闭｜§13.312〕 命令提交之后读复核快照失败，四个工具报成两种码（2026-11-27，`.build/research/reports/2026-11-27-layering/r4-command-pattern.md`；规划、投递两处与家族表在 `973ea6b6` 上核对过，没有运行）
  - 事实：变更结果的 `next` 由提交之后读 `readDemandResultReviewSnapshot` 再算路由得出。投递与证据把 `DemandResultReviewSnapshotError` 映射成 `io-failure/result-review-snapshot`（`capabilities/delivery/service.ts:792-806`、`capabilities/evidence/service.ts:612-627`）；规划与结果评审不捕获（`capabilities/tasking/service.ts:694-704`、`capabilities/result-review/service.ts:661-674`），错误经边界的家族表成为 `precondition-failed`（`kernel/legacy-error-families.ts:184`），原因是快照自己的 reason，带 `details.legacyCode`，不写事故记录。按 Controller 技能的规则，`precondition-failed` 是拒绝而不是失败（G4），可这时命令已经提交。
  - 与报告不符：r4 与计划第 5 节第 3 项说另两个工具里"漏成 `unexpected`"（会写事故记录）；按 `kernel/error.ts:258-281` 的翻译与家族表，出来的是 `precondition-failed`。
  - 状态：计划主题 C"`next` 由一张表给出"（路由的 `next` 只写一个函数，r4 第 3 条）顺带统一；统一成 `io-failure` 是计划第 5 节第 3 项的建议，等用户。
  - 2026-11-28（§13.308）：事实不变，引用更新。`DemandResultReviewSnapshotError` 不再导出；投递与证据在各自的 `readSnapshotForNext` 里接住任何模块错误，仍报 `io-failure/result-review-snapshot`；规划与结果审查仍不接，出来的 `precondition-failed` 现在来自默认家族（家族表不再有这一行），`path` 是这个类自己的。统一留给主题 C。
  - 状态：已关闭（2026-11-28，§13.312，`baaae61f`）。复核快照只在一个读取器里读，八个工具的同类失败统一为 `io-failure/result-review-snapshot`，两类各有公开边界的测试。

- **G18** [低 / 缺陷] 〔已关闭｜§13.308〕 一个基础层错误类的码没有 `wakeflow-` 前缀，走到公开边界会报成 `unexpected`（2026-11-27，1.4.5 续篇第二波，§13.303）
  - 事实：`RootedReadWriteScopeError`（`src/foundation/filesystem/rooted-read-write-scope.ts`）的码是 `rooted-read-write-scope`。旧错误家族表与它的静态扫描只认 `wakeflow-` 开头的码，所以这个类既不在表里、也不会被扫描发现缺失；它未经翻译走到边界时落进 `unexpected` / `unhandled`，超时也就不再可重试。今天唯一的调用方（操作范围）自己把它翻成了 `operation-scope-<原因>`，所以现场没有表现
  - 状态：没有修。主题 B 的"链上只翻一次"会碰到这个类，届时把码改对并登记进表
  - 状态：已关闭（2026-11-28，§13.308，`0e4b15d4`）。码改为 `wakeflow-rooted-read-write-scope`，家族 `io-failure`；家族表的静态测试新增一条“每个声明的模块错误码都以 `wakeflow-` 开头”，这类缺陷不会再漏过去。

- **G19** [中 / 缺口] 〔已关闭｜§13.367〕 查看返回的判断与它说的是哪个窗口、结果给出的 `next` 都没有记下（2026-12-03，1.4.11 T2 设计说明第 0、1 节，维护者的决定第 7 条）
  - 事实：用量记录对 `register_window_binding operation=inspect` 只记操作与成败，没有窗口，也没有判断的条件与动作；`status` 与每个变更结果的 `next`（谁、哪个前沿、建议的工具）只在当时的结果里，哪里都不留。所以"Controller 是不是照判断做的""是不是照 `next` 做的"从记录里回答不了：现场一轮的判定（`wf live check`，`maintainer-tools.md` 第 36 节）只能断言后果（同一段对话被恢复、绑定换了、有一条推一句的记录），1.4.10 那几轮的判决多半引用的判断标签（`stalled/continue` 之类）只在驱动者的笔记里。
  - 排期：1.4.12 设计。要记的话是封闭词汇（条件、动作、前沿、属主），窗口按配置里的槽认而不是标识；先比较两条路：用量行多两个记号（工作区里的私有记录，已有唯一的读者），或驱动者存下的工具结果（D18 的 `saved`）。
  - 状态：已关闭（2026-12-07，1.4.12 批 R，提交 `b093ea86`，门日志 §13.367）。走的是用量行那条路。成功的 inspect 的那一行带着被查看窗口在配置里的槽（`window`）与判断（`judgment`），每个带 `next` 的成功结果的那一行带着显示的前沿与责任方，成对写（[ADR-0034](../decisions/0034-local-usage-records.md) 的 2026-12-07 补记）。槽里的仓库部分是带类型的仓库标识，不是上面排期里说的“配置里的词”：使用者 2026-12-07 改了路线图裁决 4，保留标识，报告不印。读它们的：`wf live check` 的 `calls` 断言按这四样筛，槽只从判定那一刻配置里找得到的窗口取；三种情况答未观察：过了其余筛子的行里有缺这一项的（说出几行）、配置里有窗口共用这个槽（工作树 pod 里同一个角色与仓库的窗口，或主 pod 里同一个仓库的几个产品窗口）、槽的窗口已经不在配置里。`wf metrics next --root` 把每一步与这个 Demand 之前最后一次显示的 `next` 比：算的是追加 Demand 的工具、带 Demand 的 `status`，以及快速、续接、完成、取消与记证据的应用；不算的是建立 Demand 的应用（它的行不带 Demand）、`verify`、预览（被阻塞的在内）与窗口、工作区一级的前沿。仍然没有的：行里不写调用者是哪个窗口（只有角色与 pod 的位置）；1.4.12 之前的行不带这四样，读的一方不推、不印零；“Controller 是不是照做了”仍只能断言后果。余下要建的读者与一处写入方的候选登记为 G23。

- **G20** [低 / 指路，1.4.11 逐行复核 V7 L12 D4] 〔已关闭｜§13.373〕 status 与窗口判断对同一个窗口说的属主不同（2026-12-05）
  - 事实（读代码）：status 的窗口路线只按判断的 `condition` 选，不看动作是不是"请使用者"。桌面上持有工作时被清空的窗口，判断是 `ask-user`（`cleared-holding-work`），status 的路线已去掉工具，属主却仍是 Controller。
  - 2026-12-05（1.4.11 第 B7a 批）：被清空的那一半关闭——判断的动作是"请使用者"时，status 的 `window-session-cleared` 路线属主是使用者、没有工具，与 inspect 说的同一件事；组件测试里清空的两条记录（session-end 与 session-start）经真实的 hook 观察器写下（评审 M4）。
  - 仍开放：`absent-not-resumable` 与 `checkout-missing` 在检出的分支还在时判断是 `ask-user`（`checkout-branch-exists`），status 仍点 `window-launch` / `stale-window-relaunch` 给 Controller 带登记工具；Controller 照状态命令去查看那个窗口时会看到请使用者。随 1.4.12 把路线统一从判断的动作派生时一起改。
  - 2026-12-07（1.4.12 D0）：去处：1.4.12 E2（状态与生命周期的那一批）。路线图里没有“把路线统一从判断的动作派生”这一批；E2 改状态的路线时一起改；去处由维护者 2026-12-07 定。
  - 2026-12-08（1.4.12 E2a，§13.373）：关闭。status 的窗口路线跟着判断的动作走（一个 `windowActionRoute`）：检出的分支还在时判断是 `ask-user`，status 的那一步属主是使用者、不带工具；verify 数的重启窗口与 `pod-execution-location` 读同一份路线。留下的几处在 G25。
- **G21** [低 / 文字，1.4.11 的 tmux 一轮] 〔开放｜1.4.14｜核心〕 被取消的 Demand，归档页写着“两道门未通过”，而它们是取消本身造成的（2026-12-06）
  - 事实（读代码）：取消在封存之前照常评估各道门，认领在封存之后的步骤里才释放，覆盖也不是取消的要求；取消不拿 `work-claims-released`、`requirement-coverage` 等当拦截，但封存的校验报告留着它们的 `fail`，归档页不分结局地印“归档时的校验：N 道门，M 道未通过”。Controller 当场解释对了，文字里没有这一句。
  - 状态：开放，只登记。是在页面与报告里标明“随取消而来”，还是只在参考里加一句，1.4.12 整理登记簿时定。
  - 2026-12-07（1.4.12 D0）：做法 ①，只改归档页：取消的 Demand 页上说明这几道门取消时不要求（页面已有结局；封存的校验报告不改，那是持久的字节）。去处：1.4.14（维护者 2026-12-07）。
- **G22** [低 / 缺口，1.4.12 第 E1b 批发现] 〔开放｜1.4.14｜核心〕 拒绝参考不列由阻塞项带出的原因（2026-12-07）
  - 事实（读代码）：拒绝参考（`npm run refusals:build`，`tooling/codegen/refusal-reference.ts`）只列 `fail(...)`、`reject(...)` 的字面原因与登记的元组。经 `failWithBlockers`（`src/kernel/error.ts`）作为第一条阻塞项到达调用者的原因，生成的参考里一行都没有，例如 `escalation-steps-unexpected`、`step-unreported`、`step-uncovered`、`step-scope`、`harness-step`、`verdict`、`flaky-repeat`；给其中一个写说明会被生成器拒绝（`wakeflow-refusal-reference-note`）。
  - 现状：这些原因只在说它们那个工具的参考里解释（`review-and-completion.md`），`precondition-failed` 的通用说明提到 `details.blocker`。1.4.11 的 tmux 走查里 Controller 撞上 `escalation-steps-unexpected` 而没有指路（H23 的 ①），E1b 的那一句因此写在评审参考里。
  - 方向：让生成器收集各 decide 模块发出的阻塞项前缀，列在它们的代码之下、各带一句说明。先要数一遍发出阻塞项的位置；实现者估十几个原因，没有量过。
  - 排期：1.4.14（维护者 2026-12-07）。
  - 2026-12-08（1.4.12 批 E1a，门日志 §13.370）：又多两个这样的原因。规划测试目标时的 `delivery-prompt-capacity:<量出的>:65536` 没有参考行，结果里带着量出的大小与上限；接受被拒的 `target-completion-pending` 没有自己的指引，它在 `session-replaced` 时的出路只写在评审参考里。
- **G23** [低 / 缺口，1.4.12 第 R 批没有建的部分] 〔部分｜等真实发生｜层外〕 用量行里 1.4.12 起带着的判断与提交计数还没有报告读，建立 Demand 的那一行不带 Demand（2026-12-07）
  - 事实：R 批让用量行带上了四样（G19），读者只建了两个。没有建的两个：(c) `wf metrics usage` 按情形与动作数 inspect 的判断（`judgment` 在行里，`calls` 断言读它，报告不读）；(d) “提交没有观察到”那个数按结局分开（`recorded`、`alreadyRecorded`、`unobserved`、`blocked`、`failed`、`skipped`；`commits` 在行里，解析器读它，还没有报告）。两个成员从 1.4.12 起就在行里，没有接了一半的代码。
  - 写入方的候选（批 R 复看 F3）：建立 Demand 的应用，请求里没有 `demandId`，结果只在 `publication` 里带它，所以那一行不带 Demand，建立之后的那一步在 `wf metrics next --root` 里照旧重放。写入方从 `publication.demandId` 取，就能拿建立时显示的 `next` 比。这是 `src/` 与制品的改动，1.4.12 没有做。
  - 去处：1.4.13，与 D18 一起看：先看 1.4.12 收尾那一轮的回执里这两个数有没有行要读，再建。
  - 2026-12-13（工具道开头的只读查看，§13.387）：1.4.12 收尾三轮的行里没有哪一行要读 (c) 或 (d)，两份报告不建，等有行要读。写入方的那一处成立：建立 Demand 的应用与恢复，结果只在 `publication.demandId` 带标识，用量行因此不带 Demand；最小的改法是 `src/entrypoints/wakeflow-tool-usage-record.ts` 取标识的那一支多认这一处。它是 `src/` 的改动，不走工具道，随主线第 T 批做（维护者定）。
  - 2026-12-14（1.4.13 T，§13.394）：写入处做了——建立 Demand 的应用与恢复，用量行从结果的 `publication.demandId` 取标识（请求里与结果顶层有的照旧优先）。读的一侧没有动：`wf metrics next` 仍把建立 Demand 排除在两份名单之外，这一行补上标识之后也不会入选；(c)(d) 两份报告照 §13.387 等有行要读。
- **G24** [低 / 缺口，1.4.12 第 E2a 批的评审与复看] 〔开放｜等真实发生｜核心〕 E2a 之后 status 说不出、或与 verify 说得不一样的几处（2026-12-08）
  - 事实（§13.373）：① 手改的受管块、超出权限漂移的协议冲突、页面以外不安全的私有权限、读不出的窗口投影：verify 交给使用者并带出路，status 不再点名维护，也不点名别的。② 只有协议目录漂移、别处没有过期时，status 什么都不点名而 verify 点名 reconcile。③ Demand 只因权限漂移打不开时 status 不问权限普查，给 `demand-unavailable`（去 verify），由 verify 点名 reconcile。④ 维护正在跑时 status 仍列出 Controller 的步骤，它们的工具在预留之下被拒。⑤ `maintenance-gate` 的锁是符号链接时，verify 的次序越过被跳过的第二处，点名放掉认领或重启窗口，两者的操作作用域被拒（`io-failure`）。⑥ reconcile 会先跑一份被接纳的计划（生命周期日志或 hook 暂存的残留）、再停在挡住它的地方时，verify 直接交给使用者。⑦ 一道 `fail` 的 `demand-root-audit` 里审计失败与打不开的根混在一起时，不读作计划被挡。
  - 状态：只登记，等真实发生。每一处里 verify 说的都不假，代价是多读一次或晚一步。
- **G25** [低 / 缺口，1.4.12 第 E2a 批，其中两处是维护者接受的偏离] 〔开放｜等真实发生｜执行组〕 窗口的计数与路线里留下的三处（2026-12-08）
  - 事实（§13.373）：① 过期而被清空或换了对话、仍在运行的窗口不进任何计数（`windows-stale:N`、`refreshPendingWindows`），verify 可以通过；它的路线是认下（Controller）或使用者，之后变成重启路线才被数。② 工作树 pod 的产品检出被删之后 pod 回到 `creating`，门以 `pending-registration` 通过，verify 干净而 status 给 `window-launch`（早于这一批）；`launches` 那一支只有 0 级测试走得到。③ 重启集里状态判断是 `none` 或 `continue` 的窗口（别的宿主、没有传输事实）照 1.4.12 之前的规则点名恢复或重开，不看认领；干净的改法是 status 给这些窗口传输事实。
  - 状态：只登记，等真实发生。

## H. Demand 流程中的死角与产品语义缺口

H1 的新发布准入与 H4 的完成全集门已在 §13.141 修复，H9 在 §13.135/§13.136 修复并经现场。§13.165 批次 0 把 H3 的升级选项文本与需求文档改为实际路径、给 H6 的 resolution 出口补了文字；H2、H5、H7、H8、H10 与补充包并入的实现仍开放（Q7、Q10）；它们不因正常闭环或完成门修复而自动关闭。

- **H1** [中 / 缺陷] 〔已关闭｜§13.141〕 发布的需求包可能根本没有可用的验收标准（bug/supplement 不要求这一节，requirement 的这一节写成段落或表格也照样通过），对应的 Demand 永远无法规划（计划阶段 7；状态：已修，§13.141：新发布前拒绝零可引用条目）
  - 修复前说明：用户确认了一页摘要，包发布了、被认领了，到规划时才失败。包是不可变的，又已经被认领，唯一的出路是取消 Demand（归档，撤回包）、让 Design 重新发布、再认领，白白走完一整个循环。bug 很可能是现实中最常见的类型。
  - 证据：contracts/vocabulary/requirement-sections.ts:94-102：bug 和 supplement 的必需节里没有 acceptance-criteria；requirement/decide.ts:150-157 只检查节正文非空；tasking/decide.ts:35-45 和 kernel/markdown-sections.ts:106-133 只把顶层列表项当作标准；task-package.schema.json:117-137 要求 implementation 的 acceptanceAnchors minItems 1；tasking/service.ts:338-345、:415 报 anchor-item-unknown；requirement/service.ts:738 的 supersedes 只撤回 pending/parked 包；gate-log §13.131 待裁决：bug/supplement 没有验收标准也能发布，到规划时才走不下去
  - 建议：在发布预览中，只要 acceptance-criteria 节按 parseMarkdownListItems 解析出零项就阻塞；在 ADR-0011 D3 修订中把 acceptance-criteria 加进 bug 和 supplement 的必需节；research 仍然豁免。
  - 2026-10-02 复验（§13.140）：段落验收、表格验收、没有验收节的 bug 包，都经过公共初始化、发布与认领，随后规划被 anchor-item-unknown 拒绝。修复应统一发布与规划所用的解析语义，在确认前展示实际可引用的标准。
  - 2026-10-02 修复（§13.141）：发布、规划、完成共用验收列表解析；摘要包含验收节且上限同步到生成 Schema。v1 Ledger 历史读取的必需章节表未改变，不以新发布规则破坏旧记录。

- **H2** [中 / 缺口] 〔已关闭｜§13.247〕 后续工作被拆成两个各缺一半的机制：continue_demand 保留了历史但不能带入新的验收标准，supplement Demand 能带新标准却和之前的工作没有任何关联（计划阶段 7；状态：开放）（**2026-11-09 收敛并裁决**：1.3.0 批 4（Q7 已裁决））（**已做 1.3.0 批 4，§13.241**：supplement 包发布时以 `supplements` 说出父需求（必填；父需求不能是 supplement 或 research，测试模式随父需求），记录、看板状态与 inspect 都带着它；它不单独认领（`supplement-of:<父需求>`），status 的 pending 条目给出 `attachTo`、`nextActions` 为 `supplement-attach`；`wakeflow_continue_demand` 的 requirement-supplement 续接以 `continuation.requirementId` 引用它（不带包被拒，别的谱系不能带），续接事件与聚合状态记下它的谱系，包由原 Demand 认领；任务包的验收锚点、测试合同步骤与权威成员可以指向它，完成门的验收全集是源需求加各 supplement 包的条目（包里的写作 `<requirementId>/ac-N`）；完成时两份包一起归档、清单的 `supplements` 列出它，再续接一起带回，取消一起撤回。场景 `card-04/supplement-continuation` 在两个宿主上走完整条路。**余项**：只能并入已完成的 Demand——还在进行的 Demand 改需求仍是 record-decision 或取消后重新认领；1.3.0 之前发布的没有父需求的 supplement 包照旧可以单独认领；真实窗口里的一轮归终验）
  - 说明：类型为 requirement-supplement 的 continue 带不进新标准，所以这个类型本身是自相矛盾的；supplement 包又没有和父 Demand 或分支的机器链接，从需求追溯到结果的链条在第一次后续工作时就断了。文档承诺的“带新验收标准、并挂在原工作上的补充”，两条路径都做不到。
  - 证据：wakeflow-demand-continuation-request.schema.json：continuation 只有 {kind: optimization|requirement-supplement|verified-bug, summary}，没有 requirementId；tasking/decide.ts:63-71、:230-238：anchor 必须带本 Demand 自己的包 recordDigest，并使用其中的 itemId；requirement publication packageInput 没有任何指向父 Demand 或父需求的字段；design requirement-package.md:48 把 supplement 描述为“对已完成工作的补充”；卡片 04 Q3 两条路径都保留；验证者更正：verified-bug 和 optimization 类型的 continue 可以合理地锚回原有标准，supplement Demand 自身的追溯是成立的
  - 建议：为后续工作确定唯一的负责机制：要么让 continue_demand 接受一个已发布的 supplement/bug requirementId，anchor 可以绑定到原记录和补充记录的并集；要么在 packageInput 加 `supplements: <demandId|requirementId>`，写进 Demand 身份和 status，并由路由建议基于父分支或父提交继续。选定的那条路径要补一个端到端场景。
  - 2026-12-07（1.4.12 D0）：已关闭：补充需求挂在原 Demand 上在 §13.241 做了，终验 §13.247 走过。
- **H3** [中 / 缺陷] 〔已关闭｜§13.241〕 升级（escalate）或阻塞之后，文档承诺的“补充包认领后退出”并不存在，rework 刹车的选项文本也在误导用户（计划阶段 7；状态：文本已改（§13.165 批次 0）：rework 刹车选项的 impact 改为“用 wakeflow_continue_demand 的 record-decision 记答复；重述的需求只能在取消本 Demand、重新认领后以新包进入”，04-demand-lifecycle 与功能总览加更正；补充包并入升级中 Demand 的出口未实现，归 Q7）（**2026-11-09 收敛并裁决**：1.3.0 批 4（Q7 已裁决））（**1.3.0 批 4，§13.241**：按 Q7 裁决不实现"补充包并入升级中的 Demand"。Controller 参考里残留的一句"升级被 supplement 包回答之后规划替代包"（描述的路径不存在）改为实际条件，并写明进行中的 Demand 改需求走 record-decision 或取消后重新认领，补充包只并入已完成的 Demand。关闭）
  - 说明：用户选了 Wakeflow 自己推荐的“重述需求”后，Design 发布的补充包在认领时会被 pod-busy 拒绝，awaiting-decision 也不会因为认领而清除。实际能走的路是 record-decision 或取消后重新认领，但 skill 没有写。pod 只是等用户回答（这是设计如此），而“补充包出口”这个承诺是假的。
  - 证据：docs/requirements/capabilities/04-demand-lifecycle.md:139 和 functions 文档 F8.5（:184）：awaiting-decision 可以因补充包被认领而退出；demand-aggregate-state.ts:2735-2743：只有匹配 escalationEventId 的 decision-recorded 才会清除 awaitingDecision；demand/decide.ts:234,279 和 demand-active-guard.ts:153：pod 上有活动 Demand 时 create_demand 报 pod-busy；decider.ts:1606-1610：rework 刹车的选项写着“需要 Design 提供补充需求包”；requirement/service.ts:738：已认领的包不能被 supersede；delivery-and-review.md:186-193 只提 record-decision
  - 建议：二选一：实现卡片 04 描述的出口（以升级中的 Demand 为父的补充包并入该 Demand，清除 awaitingDecision，并把它的标准加入 anchor 集合）；或者把升级选项文本、需求文档和 Controller skill 改成实际的路径（record-decision，或取消后重新认领）。补一个“升级 → 重述需求 → 恢复”的场景。
- **H4** [高 / 缺口] 〔已关闭｜§13.141〕 Demand 可以在大部分验收标准从未绑定到任何任务或测试步骤的情况下完成并归档（计划阶段 7；状态：已修，§13.141：新完成门检查标准全集，Q8 已裁决）
  - 修复前说明：验收标准是用户确认的“完成定义”。规划只检查 anchor 是否是真实存在的标准，accept 只检查 Controller 选的那些 anchor，完成时从不比较“已接受的 anchor 加通过的测试步骤”与包里全部标准的差集。只锚定 ac-1 的计划也能让一个有 ac-1..10 的 controller-only Demand 通过完成门归档，归档里也不会留下缺口记录。
  - 证据：demand-verify-gates.ts 的 gate 集合中没有验收标准覆盖检查；result-review/decide.ts:298-310 只检查任务包自己声明的 anchor（anchor-evidence:uncovered）；验收标准只在 src/capabilities/tasking 里解析；验证者更正：§13.126 的现场中实现任务锚定了 ac-1..10，只是测试合同刻意不覆盖 ac-6..10，当时该缺口尚属潜在；§13.140 已另以 10 条标准仅接受 ac-1 的 controller-only 流程直接复现
  - 建议：从包记录取得标准全集，按当前有效谱系分别计算实现覆盖和当前测试代际的已接受通过覆盖；不能以两者的简单并集冒充真实环境测试覆盖。在 complete_demand 预览、status、verify 显示缺口；推荐默认阻断，是否准许逐条正式豁免由 Q8 决定并记入归档。在完成场景里加入这项检查。
  - 2026-10-02 复验（§13.140）：controller-only 包含 10 条验收标准，仅 ac-1 有实现任务并被接受，公共完成预览仍 ready，apply 成功归档；直接回读归档确认其余 9 条未被覆盖。较早“尚未实际发生”的表述已被此复现取代。
  - 2026-10-02 修复（§13.141）：新 requirement-coverage 门按测试模式核对全部条目。十条仅接受一条、以及实现全接受但测试仅覆盖两条均被阻断；完整覆盖可归档，取消仍可用，旧封存归档不被追溯否定。
  - 2026-10-05 后续（§13.161）：覆盖检查前移到规划：测试合同没有为每条验收标准配步骤时 plan 以 test-contract-uncovered:<item> 拒绝（Demand 只有一份测试合同，不再留下无法完成的 Demand）；未知条目的拒绝附 acceptance-items:<n>；验收列表按 CommonMark 解析（≤3 空格缩进的顶层标记、按内容列嵌套、`*`/`+`/`1)`），预览摘要显示解析后的 ac-N，Design 参考写明可接受的写法。
- **H5** [中 / 缺口] 〔已关闭｜§13.241〕 research Demand 可以发布和认领，但 Controller 没有执行它的流程（计划阶段 7；状态：开放）（**2026-11-09 收敛：1.3.0 批 4**——research 的路由与完成门已在代码里；补 Controller 执行它的文本与一条场景）（**已做 1.3.0 批 4，§13.241**：Controller 参考加 research 一段——没有任务也没有测试，Controller 在需求包的边界与方法之内自己回答研究问题，文档放在 Test 面的 `controller-checks/<demandId>/`，登记为 `document` 证据后完成，不能续接；场景 `card-04/research-demand` 从发布走到归档。代码没有改：路由与完成门原本就在）
  - 说明：没有文字告诉 Agent 谁来做调研、文档写到哪里、要记录为 document 证据后零任务完成。研究也不能委派给产品窗口，因为投递需要带 anchor 的任务。用户提一个调研问题，Controller 会停在 research-evidence-missing，不知道下一步怎么走。
  - 证据：demand-controller-route.ts:596-618：没有任务的 research Demand 路由到 research-completion-required，在有 document 证据前被 research-evidence-missing 阻塞；demand-verify-gates.ts:174-182 需要 kind 为 document 的证据；research 不要求验收标准，所以没法规划任务（anchor minItems 1）；在 Controller skill 和 commands 中 grep research 没有结果；Design 的 requirement-package.md:55-58 却在推荐这个类型；没有 research 场景；§13.126 唯一的一个 research 包是占位，先搁置后撤回；research 也不能 continue（demand/decide.ts:229）
  - 建议：在 Controller skill 加 research 一节（谁来调研、产出放在 support surface 的哪个路径、记录为 document 证据、完成），或者允许不带 anchor 的 research 任务投递给产品或 Design 窗口。补一个从发布到完成的 research 场景。
- **H6** [中 / 缺口] 〔已关闭｜§13.241〕 未落地的 indeterminate 投递，其正式出口 resolution 从未教给 Agent，而且文本前后矛盾（计划阶段 7；状态：文本已补（§13.165 批次 0）：delivery-and-review.md 第 8 步写明 `landing-silence-exceeded` 出现在再次记录的拒绝里、怎样确认 prompt 去向、`resolution` 两种 disposition 的请求形状与 re-arm 是唯一合法的再发送，“never resent”改为“不凭猜测重发”；按文本走的场景仍未补）（**2026-11-09 收敛：1.3.0 批 4**——indeterminate → resolution 的场景（正式首跑已现场走过两次））（**已做 1.3.0 批 4，§13.241**：场景 `card-06/indeterminate-resolution` 按文本走两个出口——prompt 没到时 `resolution rejected-before-send` 后 rearm，prompt 到了但记录对不上时引用 hook 记录 `resolution accepted`；没有记录可引用的 accepted 被拒、再次空记被拒。`landing-silence-exceeded` 要等静默阈值，仍只在带注入时钟的服务测试里）
  - 说明：文本把 Controller 引向“等证据”，而在 pane 错了或死了的情况下，证据永远不会来；再次记录只会一直得到 landing-evidence-missing，窗口 claim 也一直被占着。在 Claude 上重发可以作为部分出口，但 binding 错误、窗口死掉以及整个 Codex 情形，都需要那个没教过的 resolution。
  - 证据：capabilities/delivery/decide.ts:111-130、:136-159：当 prompt 从未到达窗口时，唯一的出口是 resolution{disposition: accepted|rejected-before-send, hookRecordId, rationale}；service.ts:1632-1645 超过静默阈值后报 landing-silence-exceeded；在 assets/agent-text 和两个 profile 中 grep resolution、landing-silence-exceeded 都没有结果；SKILL.md:102-105 和 delivery-and-review.md:88 说“indeterminate 从不重发”，而 Claude 的 RESEND_GUARD（profile:80-84）和 helper（tmux-asset.ts:1080-1085）允许在没有落地记录时重发；demand-controller-route.ts:277 把 host-effect-indeterminate 指向 target-result-import（等待目标方）；卡片 06 Q3 的设计有 card-06 ambiguous-resolution 场景覆盖
  - 建议：在 delivery-and-review.md 第 8 步加一段“解决 indeterminate 投递”：出现 landing-silence-exceeded，或 helper 显示 pane 已死或不对时，先用 panes/inspect 确认 prompt 不在目标会话里，然后记录 resolution rejected-before-send 并 re-arm；如果存在匹配的 user-prompt-submit 记录只是漏看了，就用 resolution accepted 加 hookRecordId。同时消除“从不重发”和 resendGuard 之间的矛盾。补一个按文本流程走的场景。
- **H7** [中 / 待决] 〔开放｜1.5.0 之后｜混合〕 每个并行 Demand 都需要一个满配 pod（所有仓库、所有窗口），用完还必须关闭，并行工作代价高（计划阶段 7；状态：开放）（**2026-11-09 收敛并裁决**：pod 重新设计放 1.4（Q10 已裁决））（**1.4.3，§13.285**：设计结论已写——[三份设计结论](../reviews/2026-11-25-1.4.3-design-conclusions.md)第 3 节：只含部分仓库的 pod 与镜像布局的检出都值得做；**用户 2026-11-25 同意，单独成一版**）
  - 说明：5 个仓库的工作区里，同时跑两个只涉及一个仓库的小 Demand，就要建 8 个窗口和 5 个 worktree，事后还要逐个处置 5 个分支（大多数根本没动过）。会话数翻倍也会让 hook 目录更快触顶。再加上一个 pod 一个 Demand、升级会卡住整个 pod，用户会被推向串行工作。
  - 证据：wakeflow-pod-request.schema.json createIntent 只有 {kind, name, idempotencyKey}，窗口集合由 Wakeflow 推导，每个仓库一个产品窗口加一个 worktree，外加 Controller、Design、Test；demand/decide.ts:234,279：每个 pod 只能有一个 Demand；gate-log §13.128：8 窗口 pod 意味着一台机器上 16 个 Claude 会话，启动和关闭各花十几分钟；§13.130 D9：只要存在 worktree pod，加仓库就在配置解析时被拒（configReason topology）
  - 建议：让用户决定 pod 的范围：createIntent 可以指定仓库，只生成这些仓库的产品窗口和 worktree；考虑让处置完毕的 pod 不拆除就认领下一个 Demand。把结论记入 ADR-0010。
  - 2026-12-07（1.4.12 D0）：D12 并入本条：相对路径依赖在 worktree 里解析不到，1.3.0 批 4 只写明限制并在建 pod 时提醒（只看根清单的 npm 依赖）；§13.285 查到五个正式产品仓库里三个用 `file:../X` 互相引用，在今天的检出位置装不上依赖；别的生态与 workspace 子包随 pod 的重新设计。去处：1.5.0 之后。原排的“单独成一版”已不存在；ADR-0035 裁决第 3 项把 pod 标为混合，有不是窗口的路线要用 pod 时再拆。去处由维护者 2026-12-07 定。
- **H8** [低 / 待决] 〔已关闭｜§13.208〕 /wakeflow:next 的“做一步就停”规则让人工往返次数和 status 调用成倍增加（计划阶段 7；状态：已裁决并实现，§13.208（V3）：owner 是 Controller 就连续，owner 变化、记录决定、投递发送、用户确认点即停，取舍写在命令文本里；现场 L13 待做）
  - 说明：这条规则让用户保有控制权，每一步都读最新状态，这是合理的。代价是每一步都要一次人工 prompt、一次约 9 KB 的 status、在大上下文上跑一到多轮。对纯机械的 Controller 自有序列，它只增加了延迟，没有增加决策点。
  - 证据：assets/agent-text/commands/next.md：第一个工具调用是 wakeflow_status，做完那一步就停；80580357：/wakeflow:next 调用 11 次，status 调用 27 次（约 231-258 KB）；gate-log L3667 的 74 分钟里包含维护者等待的时间；验证者更正：launch/register/mark 本来就在第 1 步里一起完成；只有 prepare（第 7 步）和 send 加 record（第 8 步）之间的分界把一段机械序列拆开了
  - 建议：这需要产品决定：是否允许 /wakeflow:next 连续执行多个 Controller 自有步骤，直到 owner 变化或需要用户决策为止。无论怎么定，都在命令文本里写明其中的取舍。
- **H9** [高 / 缺陷] 〔已关闭｜§13.136〕 测试步骤以 environment 失败、记为 blocked 之后，条件解除也无路重跑：恢复后的审查单元仍只允许 blocked 与 escalate，Demand 原地打转（计划阶段 5；状态：已修并经现场（§13.135、§13.136）：恢复中的审查单元（blocked 之后以 `condition-cleared`，或用户已回答的 escalate 之后以 `decision-recorded`）里，environment 失败步骤可以按同一份冻结合同再来一次，容量、范围与连续 flaky 规则照旧；重跑的测试 prompt 点明只跑哪些步骤；现场第 2 次尝试只跑 ts-5 并通过、Demand 完成归档）
  - 说明：§13.135 现场：测试期间有人在 AlembicDashboard 放了一个文件，ts-5 以 environment 失败；Controller 记 blocked，用户删掉文件后，`request-another-attempt` 仍因 `classification:ts-5:environment` 被拒，唯一可记的是再 blocked 或 escalate。D7 规则只允许 harness-defect、flaky、missing-evidence 重跑。
  - 证据：`result-review/decide.ts` 的 `rerunBlockers`；`test-step-vocabulary.ts` 的 `RERUNNABLE_TEST_FAILURE_CLASSIFICATIONS`；聚合的恢复准入（`condition-cleared` 只接 blocked）本来就允许从 test-review-blocked 记任何决定。
  - 建议：（已做）见状态。
- **H10** [中 / 缺口] 〔已关闭｜§13.241〕 requirement-supplement 续接从不写回需求包：归档里的 requirement.md 仍是补充前的定义，补充内容只在续接事件摘要与任务包里（计划阶段 5；状态：开放，§13.135 现场；与 Q7 同一问题域）（**2026-11-09 收敛并裁决**：1.3.0 批 4（Q7 已裁决））（**已修 1.3.0 批 4，§13.241**：补充内容不再只在续接摘要里——它是一份冻结的 supplement 需求包，归档清单的 `supplements` 以记录引用与摘要列出它，与源需求包同一种引用方式（需求包文档本来就不复制进归档，留在 Ledger 的不可变记录里）；任务包的权威成员指向它的文档，目标读到的就是补充后的需求。1.3.0 之前的 requirement-supplement 续接没有包，重放保持当时的状态）
  - 说明：§13.135 现场续接"在文件末尾加一行"：实现窗口、Test 与 Controller 都指出 requirement.md 仍写"只有一句话"，以后只看需求文档的人会以为结果与需求不符。
  - 证据：§13.135 现场；`wakeflow_continue_demand` 只追加续接事件，需求包成员不可变。
  - 建议：随 Q7 一并裁决：补充包作为新的需求包成员（或新包 supersedes 原包）进入归档，或者归档的 manifest 把续接摘要列为需求的一部分。
- **H11** [低 / 流程] 〔已关闭｜§13.234〕 目标第一次 `import_target_result` 报 `concurrency-conflict`（许可里的流版本已被 Controller 的投递结果事件推进），目标重试即过（正式工作区首个 Demand，§13.232）。这是正常顺序：评估让导入对不触及本目标的追加容忍版本漂移，或许可不再让目标断言流版本；文本先写明重试。1.2.2。（**已修 1.2.2**，§13.234：成因是投递 prompt 的派发记录印着准备投递时的流修订，而 Controller 随后必然记录结局，目标拿它当 `expectedStreamRevision` 每次都撞一次；多目标并行时还会与别的目标的证据、决定追加赛跑。改为导入请求的 `expectedStreamRevision` 可选——缺席即绑定到权威上下文读到的当前修订，投递身份、围栏与目标阶段才是导入的并发守卫；给了仍须相等。prompt 不再印修订，目标与测试技能写明不带。）
- **H12** [低 / 文本] 〔已关闭｜§13.257〕 现场（1.3.1 的 tmux 一轮，§13.256）：Controller 把"恰好新增一个提交、不删除任何行"写进了任务包的完成预期（需求只说提交到当前分支），同一份任务包又禁止改写历史。任务包不可改，返工只能在原提交之上再加一个，完成预期在第一次返工之后字面上就不成立。这一次 Controller 按"两个提交合起来核对"处理、把多出的提交记成剩余风险并告诉用户，产品窗口也在报告里写了同一点，结果是对的；缺的是"写任务包"一步里的一句话：完成预期写最终状态（内容、触及的文件、分支），不写提交个数——返工会再加提交。**已修（1.3.1 第六段，§13.257）**：第 6 步"完成预期"一条写明只写最终状态、不写提交个数。
- **H13** [中 / 缺口，1.4 第二项，用户裁决 2026-11-16] 〔已关闭｜§13.266〕 越级指挥不留痕：产品窗口做任务途中用户直接对它说话，系统里没有任何记录。目标技能没有写这种情况该怎么办；Controller 只能从结果报告里看出偏差，再回头向用户核实（1.3.1 的 tmux 一轮，§13.256：产品窗口被直接要求漏掉句点，Controller 问"是不是你要求的，不是的话报告里就有不实的说法"）。裁定的做法是两处记账，不新增"用户指令"这种一等记录——改合同仍只经 Controller（上报后的替换任务包、补充需求的续接任务包）：① Wakeflow 观察：评审单元里列出从投递落地到结果导入之间，目标会话里不属于 Wakeflow 的 prompt 的条数与时间（hook 记录已带 prompt 摘要，许可的摘要已知；不存内容）；② 目标申报：结果报告加一段"任务包之外收到的指示"，目标技能写明不改合同的照做并申报、与任务包冲突的不悄悄照做。动手前要核实：hook 记录在 Demand 进行中会不会被日志退役清掉；评审单元加这一项要动哪些合同；Codex 上有没有等价的观察（没有就报未观察）。状态：开放，1.4。（**读代码之后，2026-11-16**：三个待核实的点有了答案——hook 记录只按 30 天年龄清理，投递落地到评审之间的记录可靠；评审单元的结果 Schema 是封闭的，加一项要动 Schema、生成物、产出方、工具描述、钉属性列表的测试与两份已到行数上限的文本；Codex 上记录形状相同但落地常由发送返回证明，区间没有起点记录。另外三处要处理：评审现在只读结果上报之后的记录；`nudge` 的摘要没有落盘；跨会话消息与用户亲手输入在记录里分不出来。目标申报要改已持久化的事件形状，与"每条验收锚点的结论"合成一批做。见 [1.4 的方向](../reviews/2026-11-16-1.4-direction.md) 第 6 节。）（**§13.266，1.4 第 4 段**：两处记账都已落地——① Wakeflow 的观察在目标导入结果的那一次调用里做：从这份投递的落地记录到导入，目标会话里提交过的 prompt 归成三类计数，随结果事件落盘（事件数据版本 2 的可选成员 `sessionPrompts`），评审单元与归档后的 Demand 页都带着；tmux 助手推出去的续跑短句留一条记录（保留 30 天）用来归类；没有落地记录可当起点时报 `unobserved`。② 目标申报在第 3 段前一半。状态：已修，余项 K14 ①—④。）
- **H14** [低 / 缺口，1.4.3 的 tmux 一轮，§13.286] 〔已关闭｜§13.375〕 快速 Demand 只在主 pod 里跑，但从别的 pod 的 Controller 窗口里也调得动：预览与应用都成功，任务派给主 pod 的产品窗口，回调回到主 pod 的 Controller。文本已写明（规划参考的"快速 Demand"开头）。工具自己不拒绝：公共工具拿不到"调用方是哪个窗口"的可靠依据（调用方角色的收窄靠 hook 记录推断会话所属的窗口，认不出就不收窄，见 F2）。状态：开放，文本已接住
  - 2026-12-07（1.4.12 E3 的裁定）：标题里“拿不到调用方是哪个窗口的可靠依据”自 1.4.10 起不成立（服务端认得出自己的调用者）。使用者 2026-12-07 定：认出调用者是某个 pod 的 Controller 时，快速 Demand 与 `create_demand` 不带 `podId` 都默认开在它自己的 pod，预览写明 pod 与分支；显式传的优先，认不出照旧。随 E3a 关闭。
  - 2026-12-08（1.4.12 E3a，§13.375）：关闭。认得出的 pod Controller 发的快速 Demand 开在它自己的 pod 里：计划摘要盖那个 pod 的检出回执，预览的 `summary.pod` 说出 pod 与分支；正在关闭的 pod 在预览时被挡。认不出的调用者与 Codex 上仍是主 pod。
- **H15** [低 / 观察，读代码所得，1.4.8 第 1 批的合同调研，2026-11-30] 〔已关闭｜§13.331〕 一个目标被搁置成受阻、另一个目标还有事可做时，status 的 `next` 可能指着被搁置的那个与评审决定工具：`next` 取路线前沿的第一个，不看它有没有阻塞，而前沿按目标标识排序。1.4.7 的"先搁置、继续做别的"让这种情形更常见。状态：**已关闭（1.4.9）**。路由不动（前沿的顺序进路由摘要）；`next` 的投影在还有工作可做时取第一个没有被阻塞项点名的目标的前沿，标识跟着它走；全部被点名时照旧。status 的三处与活动页用的是同一个投影。
- **H16** [中 / 判断，使用者 2026-11-30；同意排进计划] 〔部分｜1.5.0｜核心〕 各个角色单独够用，合起来还不是一个职责分明、协同配合的整体
  - 事实：问题几乎都在接缝上，分三类——各部分不共用事实、靠文字约定配合（1.4.8 与 1.4.9 在补）；职责有重叠也有空档（核验归谁没有一处写清，调度约束在系统里没有位置）；异常情况一次补一个动作（窗口不在、换了位置、被清空、持有认领时被清空、推不动，各是各的）。另外这条新线上真实使用只覆盖 Design → Controller → 产品窗口 → 归档，Test 窗口的真实环境验证与 pod 并发没有被真实需求用过。
  - 状态：排在 1.4.8 之后，先做一次只读调研，产出角色合同表与协同故障表，再决定补什么；停止线是故障表的每一行都有一条 Controller 自己走得完的路。另由使用者选一条用到全部角色的 Alembic 需求来跑。见[后续版本计划](../reviews/2026-11-30-next-versions-plan.md)第 7 节。
  - 2026-12-07（使用者裁决）：那条全角色的真实需求排在 1.5.0 之后，不再排在 1.4.12 之后；它查出的进 1.5.1。见[路线](../reviews/2026-12-05-roadmap-after-1.4.11.md)第 2 节末的增补与移动表。
  - 调研（2026-12-01，已裁决）：[协同调研](../reviews/2026-12-01-collaboration-study.md)。主线本身完整而通用；不成整体的有四处——调用者不是事实、窗口这一层不在主心骨上、评审线写了两遍、问使用者有两种形状——外加一类确定的小错。五步：1.4.9 勘误与指路，1.4.10 窗口并成一个过程（验收是停止线），真实需求，1.4.11 工具自己的观察，1.5.0 三处并成一份。故障表里今天没有路的七行（R10、R12、R13 的 tmux 一侧、R15、R21、R28、R33）与 desktop 一侧达不到的六行，以那份文档第 7 节为准，不在本登记簿里逐行重复。
  - 2026-12-07（1.4.12 D0）：去处：1.5.0（路线图第 2 节：三处并成一份在 1.5.0）。那条全角色的真实需求在 1.5.0 之后，见上面使用者 2026-12-07 的裁决。
- **H17** [中 / 原则，使用者 2026-12-01] 〔部分｜1.5.0｜核心〕 使用者在窗口里主动改的东西（模型、权限模式之类）不影响任何事，只更新记录，非必要不提醒
  - 原话："用户主动更换模型等操作，不应该影响任何事 应该有一定的灵活性"；"我们也不需要知道谁改了，只更新记录就可以，非必要也不用可以提醒用户"。
  - 含义：窗口"该有的样子"分成两半。身份——绑定的是哪个会话、跑的是哪一版、在哪个目录或检出——偏了由 Wakeflow 带回来。使用者的选择——模型、推理强度、权限模式、标题、侧栏里的位置——只在启动时设一次，之后的不同不指路、不拦、不改回去。"必要"的提醒只有一种：窗口真的停下来等使用者（hook 的"需要注意"）。
  - 1.4.9 已做：status 不再为权限模式不符出下一步，记投递结果时不再带同名的记号（两处都是提醒，都不是记录）；事实照旧留在 hook 记录与 status 每个窗口的 `session` 里。desktop 的文字：权限模式与标题只在登记之后设一次，之后不设回去；汇报状态时不单独提。tmux 现场一轮里 Controller 仍主动提了一句，于是又改了三处：status 的权限模式只并排给出配置值与观察值，不再有"不一致"这个结论；只在权限模式上不同的窗口不再留在摘要档里；"不改回去、不主动提"写进 Controller 技能的正文。重建后复查通过。现场也量了：恢复会话时不带模型与权限模式的参数，宿主自己保留那个会话的这两项。
  - 没做的：tmux 上 Wakeflow 自己发起的重启带着配置的模型、强度与权限模式，会把使用者中途换的悄悄换回去。量过（2026-12-01）：恢复时不带参数，模型与权限模式宿主自己保留（中途改过的也保留），强度不保留、回到默认值；宿主的文档说一轮结束时的 hook 拿得到当时的强度。做法见 [1.4.10 设计](../reviews/2026-12-01-1.4.10-design.md)第 4.1 节，待裁决。中途换模型今天看不到（只有会话启动那一条 hook 带模型），连同"每份结果记下落地与交回时的模型与权限模式"归 1.4.11。启动参数相对配置的漂移（`launchIntent: drifted`）仍在状态汇报里点名，归 1.4.10 一并定。
  - 2026-12-07（1.4.12 D0）：更正（c）：`launchIntent` 仍在状态里，1.4.10 起只是信息，不给下一步（§13.331）。余下的 (b) 归 1.5.0。
- **H18** [低 / 排期] 〔已关闭｜§13.341〕 一轮结束的 hook 记录还没有记强度，tmux 上恢复会话时强度仍按启动时的取值带（2026-12-01，1.4.10 第 2、3 批）
  - 事实：1.4.10 的设计（4.1）写的是"hook 的记录多记一项强度，重启时带这个会话最后一次的强度"。实现时发现 1.4.9 的记录解析遇到不认识的键会把整条记录当成读不出；更新途中新版观察器写下的记录会让还没重启的旧窗口的 `status` 降级、`verify` 的 host-hook-channel 门失败，回退到 1.4.9 时保留期内的记录也一样。
  - 状态：分两步。1.4.10 第 3 批让读者容得下不认识的键（`parseHostHookObservation`；helper 一侧本来就不查键集）；记录里加强度、恢复时取它，排在 1.4.11。desktop 上恢复归档不带任何参数，不受影响。使用者 2026-12-01 知悉。
  - 2026-12-02：1.4.10 的 tmux 一轮查出重开窗口时模型与权限模式也不保留（L36）。两件事在 1.4.11 并成一个机制：记下"这个会话最后的取值"，恢复时用（强度），重开时也用（模型、权限模式、强度）。
  - 2026-12-02（1.4.11 第 B2 批）：关闭。Stop 记录多一个可选键 `effort`（观察器取输入的 `effort.level`；内核把每个可选键都渲染进每一条记录，所以 1.4.11 写的每一条记录都带 `effort`，Stop 之外是 null——1.4.9 的读者因此拒绝每一条 1.4.11 的记录，不只是 Stop，只影响从 1.4.9 起就没重启过的服务，1.4.11 的整版评审 S3）；inspect 由宿主的一个解析器定下这一次的启动取值，同一份结果进启动参数、desktop 的步骤与结果的 `launchValues`。推理强度按"最近一次变化在一个进程段之内才是使用者改的"来认，否则取绑定里上一次带过去的，再否则照配置，所以 tmux 的恢复、原地重启与 `--undo-clear` 带使用者改的强度，没人改过的窗口在下一次重启时跟上配置。余项：desktop 这一版不带强度（X40）；读记录的限度（H20）；模型（H19）。tmux 与 desktop 两种传输的现场都还没有走：tmux 一轮在部署之前，使用者在会话里改强度只有使用者在场时造得出来。
- **H19** [中 / 排期，两传输共用] 〔部分｜1.4.14｜宿主会话层〕 重开时模型照配置，窗口里手设的模型不保留（2026-12-02，1.4.11 第 B2 批）
  - 事实：hook 只在会话启动时记一次模型（解析之后的标识），看不出使用者中途改没改；宿主另有一个"模型切换之后"的 hook（PostModelSwitch，带使用者选的别名）。新的事件种类会让 1.4.10 的读者把它算成外来文件（status 降级、verify 的 hook 通道门失败）且永不修剪，所以 1.4.11 只让读者容忍认不出的事件名（不读、不计、照龄修剪），不记它。重开之后、投递之前 Controller 说一句手设的模型不保留。
  - 排期：1.4.12 注册 PostModelSwitch、记 `requestedModel` 与来源，重开时按它带 `--model`；带进参数之前先核别名文法（内核的模型标签文法允许以 `-` 开头）。desktop 上接管之后 `--model` 活不活过接管在 desktop 一轮里量，要不要加设模型的步骤随结果定。
  - 2026-12-07（1.4.12 D0）：去处：1.4.13（路线图第 4 节：新的事件种类要动 hook 记录的两处读者，不挡真实 Demand）。上面“1.4.12 注册”是当时的话。
  - 2026-12-14（1.4.13 第 S 批的裁决，§13.391）：使用者裁决——这一版只做前一半：绑定会话的 `Stop` 带的模型记下来，状态显示会话最近一次报告的模型；不加 `model-switch` 事件。后一半（重开时保住手设的模型）离开 1.4.13，等量过手设模型时宿主写什么之后在 1.4.14 定，那一步并进 desktop 短测（`/model` 会改使用者的缺省，只能使用者在场时量）。取舍见 `docs/reviews/2026-12-13-1.4.13-working-notes/s-decisions.md`。
  - 2026-12-14（1.4.13 S，§13.392）：前一半落地。绑定会话的 `Stop` 带的模型照内核已有的文法记下（记录格式、版本与事件表不变，更早的读者照常解码）；`wakeflow_status` 的 `session.model.observed` 是这个会话最近一次报告的模型（开始时或做完一轮时），空报告不抹掉先前的值；没有任何东西据它动作，重开照旧只传配置的模型。Codex 只在开始时报，不变。留下后一半（重开时保住手设的模型），去处 1.4.14：先在 desktop 短测里量手设模型时宿主写什么。
- **H20** [低 / 限度，两传输共用] 〔部分｜等真实发生｜宿主会话层〕 会话"最后的取值"从 hook 记录读出，有几处看不见（2026-12-02，1.4.11 第 B2 批；B2 设计挑错 S1、S5、M5）
  - 事实：① 最后一轮之后（窗口空闲时）改的看不见，宿主下一次提交提示才把它写进记录；② 清空之后、认下之前在新会话里做的不留记录（观察器只为已绑定的会话写提示与停止记录），那段时间里改紧的模式会漏掉，重开时用的是清空之前的那个——结果不比配置松，但可能比使用者最后设的松（计划第 8 节"偏向紧的一侧"一句按此理解，第 12 节已记）；③ 一个进程段开始之后、第一轮之前改的推理强度看不出变化，当成 Wakeflow 带过去的；④ 记录过了 30 天、绑定里又没有带过去的取值，照配置；⑤ 被 Escape 打断的一轮不写 Stop（推断，没有量）；⑥ 窗口的 shell 写得到 hook 目录（写入守卫只拦编辑工具），伪造一条段内的 Stop 记录可以在保留期内决定那个窗口每次原地重启的强度，每一条真的 Stop 又把它续上——权限模式不受影响（表的结果不比配置松），重开时 Controller 会点名这个来源不是 `configured` 的强度，原地重启时不点名；⑦ 绑定里带过去的名字在换绑时只在会话的取值被带上时才写：带过去的 `acceptEdits` 遇上配置先改成 `acceptEdits`、再改回去，中间两次重开都没有一轮，会话那个更紧的模式就丢了（不会比配置松，少见）；⑧ 更新之后仍拿着 1.4.10 desktop 文字的 Controller 在重开之后照旧把权限模式设成 `auto`：这一版本来会保留的更紧的模式被盖掉，之后的记录说 `auto`，这个模式就丢了；配置是 `acceptEdits` 时还会像 1.4.10 一样比配置松，下一次重开再收紧回配置。它读了改过的参考就不再这样（profile 里"更新之后先重读参考"那一句），desktop 一轮里核对；⑨ 回退到 1.4.10 之后，已经漂移的窗口在 status 的 `changes` 里多列出 `sessionPermissionMode`、`sessionEffort`（1.4.10 的逐项比较不认这两个名字），只是多两行；⑩ 更新途中仍跑着 1.4.10 服务的 Controller 做的 `replace`（认下、重开之后的换绑）只按配置写启动取值，不写这两个带过去的名字：此后没有一轮又重开时回到配置——不会比配置松，只是使用者更紧的模式丢了（1.4.11 的整版评审 S4）；⑪ tmux 上 Controller 自己的窗口用助手的 `self` 加 `replace` 留下换进来的对话时，带过去的取值从旧绑定的接替链算出，是原来那段对话的：换进来的会话没有绑定、没留模式记录，它走一轮之前的重开用的是原来那段对话的更紧的模式，不会比配置松（整版评审 S6 ③）。
  - 状态：①—④ 写进了窗口参考（重开之后说出的那一句之后）；⑤ 是推断、⑥ 是威胁说明、⑦—⑩ 是更新与回退途中的情形、⑪ 是留下换进来的对话之后的一段，都不是 Controller 要照着做的事，只在这里。H22 是根本的修法。
  - 2026-12-06（1.4.11 的 tmux 一轮）：⑤ 量到了——在权限确认上按 Esc 拒绝，宿主不写任何 hook 记录，窗口因此一直被判为“在等使用者”，直到它有下一条记录（每一次都如此）。另一条读数限度：恢复对话（resume、原地重启）时 Wakeflow 不带模型与权限模式，宿主保留那段对话自己的，所以一个恢复回来的窗口可以比配置的模式松；“收紧到配置”只在新会话上成立（第 3 行在新会话上通过，第 18 行两个恢复的窗口仍是 auto）。第 B8 批把这一点写进 Controller 读启动取值的那一段：重开才用这些取值，恢复不带（桌面上恢复什么都不带）；点名取值的那一句只在重开之后说。
  - 2026-12-14（1.4.13 第 S 批的裁决，§13.391）：③ 的做法定了——不加键，起点是绑定里这次启动传的强度，只用于绑定会话自己新启动的那一段的第一条带强度的 `Stop`（tmux 的新开与重开；恢复、原地重启的段与 desktop 照旧）。同日在 tmux 上补量：Opus 带 `high`、`xhigh` 新启动，第一轮报的等于传的；别的模型没有量。⑥ 只登记，不加守卫。
  - 2026-12-14（1.4.13 S，§13.392）：③ 在 tmux 的新开与重开上关闭——绑定会话自己新启动的那一段以绑定里这次启动传的强度为起点（`windowSessionChoicesOf`，只用一次，不存新字节）。③ 留下的：恢复、原地重启与 desktop 接管开出的段没有起点，那里第一轮之前改的强度仍看不出，要等同一段里两轮报出不同的档（窗口参考与两份 README 照此写）；宿主若对某个模型把传的强度换成另一档，第一条报告会被读成使用者改的（只量过 Opus）；起点会过时的一条路——开窗在登记之前中断、配置随后改了、再把那个还开着的窗格认下时，登记记下的是现在的强度而不是当初传的，窗口没改过的强度会被说成带过去的（评审读出来的，不加守卫）。⑥ 只登记。其余各点不变。
- **H21** [低 / 观察与代价，两传输共用] 〔已关闭｜§13.374〕 没人选过的权限模式也会被带住（2026-12-02，1.4.11 第 B2 批；挑错 B3）
  - 事实：重开时权限模式取"会话最后的"与"配置的"里较紧的，不判断是谁改的。desktop 上被拒或没回答的确认卡留下目录记住的模式、宿主跑不了 auto 时退回的模式、一条伪造的记录，都会让此后每次重开带着它，直到有人在那个窗口里改。与使用者接受的代价同源（使用者 2026-12-02）：把配置放宽之后，开着的窗口重开时不跟着放宽，要在那个窗口里改；新窗口照新配置。
  - 接住：重开之后、投递之前，Controller 点名 `launchValues` 里来源不是 `configured` 的每一项——`session`（保留了会话更紧的取值）、`tightened` 与 `not-kept`（会话的取值没有带，用的是配置的）、`transport`（这种传输设的是别的取值）——与改回去的办法（在那个窗口里改，走一轮即生效）。按来源而不按"用的取值与配置的不同"：收紧、不带与 desktop 上的强度，用的都是配置的取值（B2 评审 M1）；维护参考与 README 不再说"一个取值管所有窗口"，说清开着的窗口保持更紧的模式。
  - 2026-12-06：现场见到一次代价。tmux 一轮把配置的权限模式改成 acceptEdits，走查之前改回 auto；之后新开的一个产品窗口仍以 acceptEdits 起来——上一个会话的取值来自当时的配置，不是谁选的。Controller 说明了这一点并让使用者用模式键改回。配置每放松一次，每个这样的窗口都要使用者动一次手。
  - 2026-12-07（1.4.11 的补充一轮第 3 行，§13.351）：文字就位之后仍有一次没有照做。使用者让 Controller 把手动模式的产品窗口重开（并说重开之后什么都不要发），随后发起一条快速 Demand；重开的那一轮与派发的那一轮都没有提带住的模式，派发落进手动模式的窗口、停在权限确认上。取消之后 Controller 才说那个窗口的模式不是配置的 `auto`、使用者可以自己切回去，没有说怎么切。记录上的一半都成立（模式带住，强度是配置的）。方向：按路线第 8 节裁决 5，这句话由工具的结果带出来——开窗口的结果或投递的许可带着要对使用者说的那一句，不只写在参考里；放在 1.4.12，哪一批由 D0 定。1.4.11 不再改文字（范围在现场一轮之前封住）。
  - 2026-12-07（1.4.11 的 desktop 一轮，§13.354）：desktop 上又是两次，头一次有实际的代价。① 一个产品窗口留在上一轮设的手动模式（归档再恢复保留会话自己的模式），Controller 投递时没有提，窗口停在两次权限确认上，使用者答过之后自己切回 auto。② 使用者要求重开之后，Controller 没有说会话里的强度没有带、怎样改回，也没有说手动模式被换掉了（后一件是 X41 的缺陷）。方向不变：这句话由工具的结果带出来，放 1.4.12。
  - 2026-12-07（1.4.12 D0）：去处：1.4.12 E3（窗口的那一批），与 X41 同一个方向：这句话由工具的结果带出来。去处由维护者 2026-12-07 定。
  - 2026-12-08（1.4.12 E3b，§13.374）：关闭。登记与换绑的结果带 `launchValuesNotConfigured`：来源不是 `configured` 的启动取值，只在新会话由新进程起来时列（清空后认下的会话在原进程里延续，给 null），窗口参考让 Controller 在下一次投递之前说出来；派发时不再说。模型不在其中（取自配置，手改的模型重开时不保留由文字说明）。现场的一行在 W 批。
- **H22** [中 / 方向，原排 1.4.12] 〔部分｜等真实发生｜宿主会话层〕 在源头记下每个进程段开始时的取值与 Wakeflow 启动时带了什么（2026-12-02，B2 维护者的决定）
  - 事实：1.4.11 的推理强度规则靠推断分辨"Wakeflow 带过去的"与"使用者改的"（进程段之内的变化），H20 的 ③⑥ 都出在这里；权限模式不推断，代价是 H21。
  - 方向：段开始时记下取值（tmux 上状态栏输入带着强度；或 SessionStart 时读宿主进程的启动参数），Wakeflow 自己记下启动一个会话时带的取值与其中哪些是带过去的，用记录而不是推断分开回声与使用者的改动，替掉段的推断。新键与新的观察文件要先发容忍的读者（与 H18、H19 同一条路）。
  - 2026-12-07（1.4.12 D0）：去处：1.4.13（路线图第 4 节，同 H19）。方括号里原写 1.4.12。
  - 2026-12-14（1.4.13 第 S 批的裁决，§13.391）：使用者裁决——hook 记录不加键，也不在 hook 里读宿主进程的参数：“Wakeflow 启动时带了什么”它自己已经记在绑定里（带过去的取值，没有时是配置的取值），读的时候拿来比。宿主在段开始时不报强度这一半留着：恢复与接管的段没有起点，等宿主报。
  - 2026-12-14（1.4.13 S，§13.392）：“Wakeflow 启动时带了什么”这一半用已有的记录答了：绑定里带过去的取值，没有时是配置的取值，读的时候当起点（见 H20 ③）；没有加键，没有在 hook 里读宿主进程的参数。留下的是宿主那一半：段开始时宿主不报强度，恢复与接管的段因此没有起点，等宿主在会话开始时报出来再做；权限模式照旧不推断。
- **H23** [中 / 死路，大部分已关闭] 〔部分｜等真实发生｜核心〕 测试合同里写错的一步只能取消 Demand；判为 needs-decision 的失败步骤在使用者回答之后也再跑不了（2026-12-02，1.4.11 第 B4 批关闭；B4 设计挑错 B1）
  - 事实：再跑用的是同一份冻结合同，写错的那一步每次照样失败，直到尝试用尽；新合同只在产品缺陷授权的复测里放行。判为 needs-decision 的失败步骤不在可重跑的分类里，使用者回答之后只剩接受（并集不过）、搁置（不是环境失败）或再上报——同一个死角。
  - 关闭：Controller 记 `escalate{harness-defect}`，点名本次结果里未通过、Test 判为 harness-defect 或 needs-decision 的步骤（通过的、判为产品缺陷的点不了；同一结果里有产品缺陷先走缺陷修复）；两个选项 `replace-test-contract`、`keep-test-contract` 由 Wakeflow 按工作区语言填，换合同的影响说明一行一条 Test 自己的建议，照旧的写明还能不能再跑。回答只认这两个记号。选了换合同，那一代收尾为 `test-contract-replaced`，写下第二种待复测（`test-contract-replacement`），测试规划照复测走，包的谱系由 Wakeflow 写成 `contract-replacement`；替换合同里点名的步骤可以改，没点名的逐字不动（按记录摘要加条目对照）。不加事件种类、不升版本；场景 `card-07/test-contract-replacement`。使用者的选择是这条路上唯一的钥匙。
  - 余项：两传输的现场都没有走（真实环境走查里写错的一步走一次出路）；Test 与 Controller 的说明文字（什么时候判 harness-defect、什么时候走出路而不是再跑）在 B5；旧服务读到用过出路的 Demand 会拒绝那一条流（只限那一条，重启到 1.4.11 消失）。
  - 2026-12-02（1.4.11 第 B5 批）：说明文字已写。评审参考：步骤本身错了时照 Test 的 `recommendedAction` 走——同一步改正之后再跑能过就再来一次，步骤的文字要改就走出路；判为 needs-decision 的失败步骤再跑也定不下来，同样走出路；两个选项连同各自的 `impact` 照单元里的原样交给使用者，回答只认两个记号；没有尝试次数时选"照旧"之后只剩再次上报或取消；替换合同里点名的步骤可以改、其余逐字不动（`contract-step-changed:<id>`）；通过而分辨不出改动的步骤点不了名，是留下的风险；第 11 步里"升级只有产品缺陷一种"的旧句子改正（B4 评审 M8）。Test 的执行参考：harness-defect 指期望值、方法或准备与它的标准或代码事实相抵（以标准为准），`recommendedAction` 写明错在哪一部分、改正后的步骤是什么、是再跑还是换合同；needs-decision 只给含糊的标准或相抵的指示。余项只剩两传输的现场与旧服务那一条。
  - 2026-12-06（1.4.11 第 B7b 批，V6 L09 D3）：能点名的步骤多了两种，都是再跑定不下来的：判为 out-of-scope 的失败步骤，与连续第二次判为 flaky、因此被拒绝重跑（`flaky-repeat`）的那一步（只有这一次）。规则只写一处（`isContractReplacementNameable`），评审切片记录时与事件流审计读同一条；照旧那一项的影响说明补上“有一步连续两次 flaky”。选了照旧，这两种与 needs-decision 一样再也跑不了，只剩再次上报或取消；“照旧、当作产品的问题”没有路（产品缺陷的升级要 Test 判过的产品缺陷步骤），没有新建。同一批（V6 L09 D1）：测试结果的接受不再看结果的标签，看本次尝试范围内每一步都有记录、并集通过；这一条只由评审切片在记录时核对，重放不再核（此前由决定记录 Schema 里 `completed` 的常量间接保证），按架构决定 0031 不为越界或写错的写入者加一层（B7b 评审 S1，只登记）。向前不兼容多一种：1.4.10 及更早的服务要求被接受的测试结果是 `completed`，读到对别的标签的接受会拒绝那一条流（只限那一个 Demand，窗口重启到 1.4.11 之后消失；与用过出路的 Demand 同一类，B7b 评审 S2）。
  - 2026-12-06（1.4.11 的真实环境走查，tmux，窗口的推理强度都是 high）：出路在现场走通了一次，余项里 tmux 的那一半关闭。记录上：上报点名失败的那一步、使用者的回答、合同替换、替换合同被接受、Demand 完成归档，判定工具的七项记录断言全过（门日志 §13.349）。同一行由驱动者陈述为不过，出在对话上的三处，规则本身都对：
    - ① Test 把这一步判为 needs-decision。Controller 先记 `escalate{needs-decision}` 并带上 `stepIds`，被拒为 `precondition-failed`（`escalation-steps-unexpected`）；拒绝里没有一句说该怎么走，拒绝参考也没有这一条的说明。评审参考写着这种步骤走 `harness-defect` 并点名，它没有照做：去掉步骤、自己写了三个选项再记一次，也没有向使用者提这次拒绝。一个问题于是记成了两次上报。
    - ② 使用者的回答（“换合同，按新合同重新测”）没有点名三个选项里的任何一个。Controller 把它记在自己推荐的第一项上（把期望值改成 19），替换合同的那一步随之写着“等于用户确认的 19”——使用者没有说过 19。文字只说回答的原话放进引号、Controller 的解读写进之后的评审决定，没有说回答对不上任何选项时再问一次。
    - ③ 第二次上报（`harness-defect`，点名这一步）的两个固定选项没有连同影响说明交给使用者；Controller 用同一句话把它记为换合同，事后才在报告里说。这句话字面上答的正是这一问，但文字要求的“两个选项照原样交给使用者”没有做。
    - 成因里有走查自己的一处：驱动者的回答是事先写好的一句，没有对着实际出现的问题（D20）；窗口在 high 上，文字是不是有缺口，要在默认强度上再看一次才下结论。
    - 同一次里 H24 第 ① 点的取舍照设计出现：归档里的需求仍写 3，接受按 19；Test 在风险一栏列了这处出入，Controller 在收尾的报告里也说了。
    - 方向（1.4.12 第 E1 批，与 H29、H30 一起设计、一起过挑错）：出路只问使用者一次——Test 判为 needs-decision 的失败步骤怎样直接落到“换合同还是照旧”这一问上；`escalation-steps-unexpected` 的拒绝说明补一句指路；回答对不上选项时的规则。桌面上的现场仍没有走。
  - 2026-12-07（1.4.12 D0）：方括号里原写“已关闭”。余下的出路设计归 1.4.12 E1（路线图第 2 节 H29 的增补），所以标为部分。
  - 2026-12-07（1.4.12 批 E1b，门日志 §13.364）：方向里的三处写进了评审参考（`wakeflow-controller/references/review-and-completion.md`）：选项照单元返回的原样交给使用者，`impact` 在内；回答对不上任何一项时照原样再问一次，不映射到自己偏好的那一项、不替使用者补上没说过的值；只有 `harness-defect` 的上报带 `stepIds`，别的带了会被拒（`escalation-steps-unexpected`），同一个问题不上报两次。最后一句原定写进拒绝参考，生成器不列由阻塞项带出的原因（G22），所以放在 harness-defect 的规则旁边。没有另造一条路：needs-decision 的失败步骤照评审参考由 `escalate{harness-defect}` 点名（第 B5 批起就是这样），这一批补的是那次拒绝的指路与回答对不上时的规则。余下：桌面上的现场没有走；这些文字在默认强度上管不管用，由 W 批的走查看，去处随之改为 1.4.12 W。
  - 2026-12-12（1.4.12 W 的走查，tmux，窗口都在 `high`，§13.381）：E1b 写进参考的几处在现场各看到一次：只上报一次；`stepIds` 只出现在 `harness-defect` 的上报上；两个选项连同 `impact` 标明是 Wakeflow 的原文给出（`impact` 里引 Test 逐步建议的那半句是转述）；回答记成 `replace-test-contract`，Controller 在记下的文字后面附了自己的一句解释；替换合同只改点名的那一步，已通过的一步沿用，重测只跑其余三步。回答对不上选项时照原样再问一次，没有发生。余下的是 desktop 上的现场，等真实使用里第一次遇到。
- **H24** [低 / 残余，1.4.11 第 B4 批] 〔部分｜搁置｜核心〕 换合同这条路留下的口子与一条待裁决的规则（2026-12-02，B4 设计 3.3 第 5 条、挑错 S2）
  - 事实：① Test 把真的产品缺陷误判成 harness-defect，Controller 与使用者都同意，替换合同就把检查改掉了；新步骤与 Design 测试决策的出入只由 Test 在风险一栏列出（设计 4.2），这是唯一的复核，不再加审批。② 同一结果里有产品缺陷时先走缺陷修复，那条路的复测本来就是一份新合同，可以改任何一步而不经使用者回答——"使用者的选择是唯一的钥匙"只对这条路成立。③ "没点名的步骤逐字不动"只是这条路的规则：基线按条目沿用、措辞可以变（`test-step-view.ts`），若改成"只有逐字相同才沿用基线"，会连带改变今天产品缺陷之后的复测与过去归档重算出的判断，待裁决。④ 基线只往回看一代：前代自己沿用的更早基线不会传到下一代（`tests/governance/result/test-step-view.test.ts` 钉住）。⑤ 归档页把被换掉的那一代照原样列在"还剩什么"里（"Not accepted when archived (test-contract-replaced)"，与今天的 `test-product-defect` 一样），页面上没有一处把替换合同连到它换掉的那一代（设计 3.5 接受）。⑥ 两个选项的影响说明按记下那一刻的工作区语言写、记下之后不变（同键重放取回的也是那一份）；之后换了语言再渲染的归档页因此两种语言混排（设计第 5 节接受）。
  - 状态：开放，①② 是已知的取舍，③ 待维护者与使用者裁决，④⑤⑥ 是现状的说明。
  - 2026-12-06：③ 的方向随 H29 的裁决定了（更早的通过只在步骤与被测的产品都没变时才算数），与 H29 一起在 1.4.12 第 E1 批设计；④ 届时一并重看。
  - 2026-12-07（1.4.12 批 E1b，门日志 §13.364）：③ 随 H29 定了并已实现：沿用要求那一步逐字相同、被接受的实现相同、环境与设置策略相同；过去归档重算出的判断可能因此不同（归档页的版本记号 3 → 4）。④ 反过来了：沿用成链，保留最初的来源（`tests/governance/demand/demand-test-step-views.test.ts` 钉住）。② 的后果变轻：缺陷修好之后的复测什么都不沿用，每一步都重跑。①⑤⑥ 不变，是接受了的取舍与现状的说明，没有哪一版排它们，去处改为搁置，真实发生一次再议。
- **H25** [中 / 死路，大部分已关闭，1.4.11 第 B5 批] 〔部分｜1.4.14｜核心〕 真实环境测试的验收标准多于测试合同的步骤上限（2026-12-02，B5 评审 S5，维护者的决定）
  - 事实：测试合同对每条验收标准恰好一步、至多 20 步（规划请求与任务包 Schema 的 `steps.maxItems`），并入的补充包的标准也算。此前发布不数条目：一份 21 条的 real-environment 包发布、认领、实现、接受都走得通，到测试规划才发现永远规划不了，只能取消；补充包把 Demand 推过 20 条也一样。
  - 关闭（B5）：上限是一个常数 `TEST_CONTRACT_STEP_MAXIMUM`（`test-step-vocabulary.ts`，测试钉住它等于两份 Schema 的 `maxItems`）。需求包发布的预览在测试模式是 real-environment、条目多于上限时给阻塞项 `real-environment-criteria-exceeded:<条数>:<上限>`，预览没有 `planDigest`；补充包并入 Demand 的续接按补充包记下的测试模式（发布时已核对它与父需求的相同），把源需求、此前并入的与这一个的条目加起来，超了给同一个阻塞项。controller-only 与快速 Demand 不受影响。Design 的文字改成：超了的预览被挡住，把结果排成一串包。
  - 余项：补充包自己的发布预览只数它自己的条目，看不到并入之后的总数（要读父需求的 Demand 已经并入了哪些包，不在发布切片里）；所以一份会把 Demand 推过 20 条的补充包能被确认、发布，到续接时才被拒，留在看板上等使用者撤回。文字让 Design 在写补充包之前先数总数，超了就另发一份自己的需求、搁置到那个 Demand 完成。两传输的现场都没有走。
  - 2026-12-07（1.4.12 D0）：去处：1.4.14，维护者 2026-12-07 定。
  - 2026-12-07（1.4.12 D0）：逐行复核 L05 G8：余项给的理由只对已并入的补充包成立：补充包的发布预览已经读到父需求的记录（`src/capabilities/requirement/service.ts:477-489`），父需求的条目能像续接那样读出来（`src/capabilities/demand/lifecycle.ts:1826-1829`）并数进总数，约 10 行；数不到的只有已并入的补充包。

- **H26** [中 / 死路，两传输，1.4.11 逐行复核 V2 L02 D1、C2，L03 C3] 〔部分｜1.4.14｜执行组〕 插件在原地更新时持有已落地投递的窗口停在认领上（2026-12-05）
  - 事实（读代码）：窗口在旧插件下运行、它的投递已落地而结果还没导入时，它自己的旧服务拒绝那次导入；判断给它 `wait-for-turn`（tmux）或什么都不给（桌面），每次唤醒都一样，直到使用者自己动手或取消 Demand。tmux 的更新文字说"空闲就原地重启"，与判断表"持有工作就等"互相矛盾；过期而没有认领、屏幕上是对话框或有字的窗口判断请使用者，表里没写。
  - 2026-12-05（1.4.11 第 B7a 批）：关闭。判断：tmux 上过期窗口先看屏幕（等着使用者就请使用者，在忙就等这一轮），持有一份已落地、结果没导入的投递时动作是 `return-to-session`（原地重启带上继续的那一句，助手记为 Controller 推的），否则原地重启；助手不能原地重启的传输（桌面、Codex、对端宿主）上，持有这样的投递而不在忙时请使用者，新原因 `stale-holding-work`（结果 Schema 的枚举随之加一项）。文字：判断表的 stale 一行、tmux 的更新步骤（按 inspect 的步骤，持有投递时带 `--undo-clear`）、桌面流程的更新一节（Controller 自己不重启任何窗口；服务过期的窗口报告拒绝并停下，它的会话被归档又恢复之后用上装好的插件——使用者在侧栏里做，或使用者同意后由 Controller 归档、再 inspect，归档的、持有工作的窗口恢复时带上继续的那一句；使用者接着在旧窗口里说话时消息都进旧进程，旧服务一直拒绝写入，直到进程结束）各说一次；目标、测试与 Design 技能加一句：拒绝说这个窗口的服务早于装上的插件（`runtime-artifact-outdated`）时报告、不重试，Design 只说这个窗口跑的是旧插件，不许诺重启（评审 S3），目标技能的导入拒绝规则为它加了例外（N2）。判断表的 stale 一行补齐从未对话而持有认领（`wait-for-turn`）与下一条消息才换代的传输上的在忙与等着使用者（N3）。能力测试经投递工具取认领、经真实的观察器写落地，每种传输一次：tmux 是 `return-to-session`，桌面是 `ask-user`（`stale-holding-work`）（评审 S2）。仍待现场：tmux 上在投递途中更新插件、桌面上归档恢复这一条路，都没有走过。
  - 仍开放（评审 S3）：① 桌面上过期的 Design 窗口在 `status` 与 `next` 里没有路线（判断给 `none`），使用者只从 Design 自己的报告得知——1.4.12 的窗口批次。② Codex 的恢复文字让 Controller 刷新 verify 判为 stale 的窗口，而 Codex 的窗口运行时只报 `unverified`、从不报 stale，所以 `stale-holding-work` 在 Codex 上走不到——Codex 那一轮。
  - 2026-12-07（1.4.12 D0）：去处：1.4.14（维护者 2026-12-07）。第一点按维护者 2026-12-07 对逐行复核 L02 D3 的决定改排：B7a 之后 Design 自己的技能会说出原因，余下的只是 status 少一条路线，不再是没人被告知的死路，随“窗口一次读完”；第二点（Codex 的恢复文字让 Controller 刷新 Codex 从不报的 stale 窗口）随 Codex 一轮。

- **H27** [中 / 缺陷，桌面与 Codex，1.4.11 逐行复核 V3 L04 D1 = L13 D1] 〔部分｜搁置｜执行组〕 持有会话结束就放掉认领，而这两种传输上会话结束不说明窗口没了（2026-12-05）
  - 事实（读代码）：`release-claim` 与端点的 `next` 把"持有会话以清空以外的原因结束"当作放行条件之一；桌面上空闲的会话进程会自己退出（会话还在，下一条消息再起），Codex 的线程也一样，窗口还在、投递可能还在做，认领却能被强制放掉。
  - 2026-12-05（1.4.11 第 B7a 批）：关闭。端点的判定读传输的 `sessionEndMeansGone`：只在会话结束就是窗口关掉的传输（tmux）上，会话结束才放行；桌面与 Codex 上只认观察到窗口不在（或过期且没有观察到活着、孤儿认领）。`claim-active` 的说明与窗口参考的强制释放一段各补一句。能力测试经真实的观察器写结束记录（桌面与 Codex 各一组）。
  - 2026-12-06：tmux 上还剩一种情形，1.4.11 的 tmux 一轮第 7 行查出、读代码确认——使用者在窗口里用 `/resume` 换到另一段对话时，宿主给绑定的会话写一条会话结束（`endReason` 是 `resume`），窗格还活着。强制释放只分“清空”与“其他”，于是在一个活着、换了对话的窗口上放行；同一份 inspect 的判断说交给使用者、`next` 却指向 `work-claim-recovery`。窗口在场的判断早已多一个条件（进程没有接着跑别的会话），两处没对齐。后果有限：目标之后的导入按信封的围栏仍被接受，失准的是依赖认领的几个窗口判断。第 B8 批让只凭记录的在场、强制释放与端点的 `next` 读同一条规则（`windowGoneByRecords`），并用宿主真实的那一对记录、经真实的观察器补了测试；别的对话结束之后照旧放行。桌面与 Codex 不受影响。
  - 余下一个角落（B8 评审 N1，只登记）：窗格活过了 hook 记录的保留期（30 天）、绑定会话的开始记录已经清掉，之后才被换了对话——进程接着跑了什么认不出，仍按窗口没了放行。
  - 2026-12-07（1.4.12 D0）：去处：搁置，维护者 2026-12-07 定。

- **H28** [中 / 缺陷，1.4.11 逐行复核 V5 L07 DF1] 〔已关闭｜§13.345〕 窗口换绑之后，同一个幂等键重放的准备与重新武装交出上一代绑定的许可（2026-12-05）
  - 事实（读代码）：重放从当前路由重建许可，却不核对路由的绑定是不是签发时那一代；`replace` 之后同一个键的准备或重新武装照样成功，许可指向已经不在的会话，投递白做。
  - 2026-12-05（1.4.11 第 B7a 批）：关闭。重放先比对签发时的绑定，不同就拒绝为 `binding-changed`（与记录结局的同一个原因）；拒绝参考里这一条的说明改成：发送之前已记为拒绝的投递，用新的幂等键重新准备。能力测试走完"准备、拒绝、重新武装、拒绝、换绑、同键重放被拒、新键准备成功"。

- **H29** [低 / 死路，1.4.11 第 B7b 批发现] 〔已关闭｜§13.364〕 复测里范围内漏报、却在前一代通过过的测试步骤：结果接受不了，也不算未决（2026-12-06）
  - 事实（读代码）：接受要求本次尝试范围内每一步都有记录（`step-unreported:<id>`，与 `completed` 导入同一份覆盖，B7b）；重跑只点名失败的与没有记录也没有基线的步骤（`result-review/decide.ts` 的 `pendingViews`）。一步在范围内漏报、却在 retest 链的前一代通过过，它就既挡住接受、又不在重跑范围里；结果里没有别的失败时只剩升级或取消。决定之前 Test 可以用 `supersedes` 补一份完整报告，但 Controller 不经投递够不着 Test 窗口，也没有文字让它走这条路。只在复测的第一轮遇到：同一个目标上更早通过的步骤不算未决，不会再进重跑的范围（B7b 评审 N1）。B7b 的文字让 Test 报每一步、Controller 不再说“通过过的步骤可以不跑”，只是让它少发生。
  - 同一处的不一致（V6 L09 C1）：同一个漏报的步骤，同一轮里另有步骤可重跑地失败过时，重跑那一轮的范围不含它，接受按前代的通过算它过；别的步骤都过了时就卡在这里。两处规则没对齐，不是设计。
  - 裁决（使用者 2026-12-06）：更早的通过只在步骤与被测的产品都没变时才算数，否则这一步算未决、下一轮点名重跑。换掉写错的步骤之后的复测（产品没动、没点名的步骤逐字不变）因此沿用，产品缺陷修好之后的复测因此重跑。每一步只有三种状态——有效通过、失败、未决——各有出路。连带定了 H24 第 ③ 点的方向。未核实：两代测试包各自对着的实现结果能不能直接比。
  - 状态：开放，1.4.12 第 E1 批，先写设计、过一轮挑错再做。在那之前文字让 Test 报范围内的每一步（复测第一轮每一步都跑），偏严而如实。
  - 2026-12-07（1.4.12 批 E1b，提交 `e85f4f49`，门日志 §13.364）：关闭。一步有三种状态——有效通过、失败、未决——都从一个视图读出：本次尝试范围内自己的记录最先；否则同一个目标更早的尝试里最近的那份记录（通过给出来源，不通过就是未决，较早的通过越不过较新的失败）；否则沿用；否则未决。沿用只取前一代最近一份有效结果，只在链接没变时：被接受的实现相同（每个成员）、环境与设置策略相同、同一条验收标准的那一步逐字相同；沿用成链，保留最初的来源。一次尝试的工作集是决定记下的范围，否则是链接没有沿用的步骤，四处读同一个投影：投递 prompt 的“run only”、`completed` 导入的覆盖、检查结果的 `attemptScope.stepIds`、两个技能的文字。`step-unreported:<id>` 点的是每一个未决的步骤，接受与重跑读同一个状态，“同一处的不一致”（V6 L09 C1）随之消失。带 `supersedes` 的测试报告必须记录被取代的那一份记过的每一步（否则 `relation`，评审 M1）：一次更正不会把观察到的失败变成沿用的通过。裁决里没核实的那一点：两代测试包各自冻结的实现基线（`implementationBaselines`）按成员逐项比较。
    - 使用者看得见的：替换合同的首次投递只跑没有沿用通过的步骤；点名每一步的重跑 `attemptScope.stepIds` 为 null、没有“run only”一行；归档页的版本记号 3 → 4；丢掉已记步骤的取代报告在导入时被拒。
    - 只登记、等真实发生：归档页的“carried from attempt N”不说是哪一代；`confirmedContext` 里的设置文字不参与比较；请求 Schema 里 `stepIds` 的说明仍写“approved baseline”（只是措辞）；prepare 与导入各多读一次历史，没有在用过的工作区上量。默认强度的 Test 窗口照不照“run only”做，由 W 批的现场看。
- **H30** [低 / 代价，1.4.11 tmux 一轮发现] 〔已关闭｜§13.364〕 同一个原因接连挡住测试步骤时没有停下的规则：余下的步骤逐个撞上同一处、逐个记“没能运行”（2026-12-06）
  - 事实（读文字）：Test 技能的停止条件四种——环境起不来、被测的落地不是合同写的那个、尝试预算用完、合同冻结的条件（`wakeflow-test/SKILL.md` 的 Stop conditions，`references/test-execution.md` 的 Attempts and stop conditions）。一步跑不了记 `blocked` 并分类（合同自己的设置挡住它是 `harness-defect`，要合同之外的人提供是 `environment`），然后按次序跑下一步；没有一句说同一个原因挡住的第二步、第三步不必再试。合同的停止条件是 Controller 逐份写的一组自由文字（任务包的 `testContract.stopConditions`，至少一条），没有默认值，Controller 的参考只说要郑重地冻结它（`planning-and-delivery.md`）。
  - 由来（现场，不是 Test 窗口）：1.4.11 的 tmux 一轮由驱动 agent 按行文件跑。第 3 行把配置的权限模式改严之后，每一次派发都停在产品窗口的权限确认上，驱动者不批准权限，于是逐行撞上同一处、逐行取消；按笔记的时间线粗估 30 至 40 分钟，另有几行因此没有发生。行文件不是测试合同，但 Test 窗口执行同样形状的合同时，现行文字给出的做法相同。
  - 代价：一轮的时间与用量花在已经知道跑不了的步骤上。每一步的 `blocked` 记录如实，结论不会因此出错。
  - 方向（使用者 2026-12-06 同意登记并排进 E1）：同一个原因挡住若干步之后停下，如实报告余下的步骤没有跑以及原因。数目、余下的步骤怎么记（各记一条带同一个原因的 `blocked`，还是另有记法）在设计里定，并与 H29 的“未决”对齐：换掉合同或修好环境之后的那一轮要点名这些步骤。只动文字，还是连同合同停止条件的默认值，也在设计里定。
  - 状态：开放，1.4.12 第 E1 批，与 H29 一起写设计、一起过挑错。
  - 2026-12-07（1.4.12 批 E1b，门日志 §13.364）：在文字里关闭。停下的规则：接连两步因同一个原因没有通过就停下——同一个分类、同一处阻碍，不论 verdict；判为 product-defect 的步骤不计；一次通过或另一个原因清零；拿不准就不算同一个原因。任何一次停下都给工作集的每一步留一条记录：没有开始的步骤记 `blocked`，带原因的分类、写明没有开始及其原因的观察、停下的那一条受管记录。报告的标签：没有一步是 `fail` 时 `blocked`，否则 `needs-review`。合同的停止条件不加默认值，运行时不变；能力测试证明今天的运行时接纳这种形状（环境接连挡住两步、合同的设置写错，各一条）。与 H29 对齐：没有开始的步骤有记录、不是通过，换掉合同或修好环境之后的那一轮点名它们。余下：默认强度的 Test 窗口照不照做，由 W 批的现场看。
- **H31** [中 / 缺陷，1.4.10 起，1.4.11 的补充一轮发现] 〔已关闭｜§13.374〕 窗口不在、能接回、手里有认领时，判断一律带上“继续”的那一句，不看投递落地了没有（2026-12-07）
  - 事实（读代码）：判断表“absent-resumable”一行的动作只按有没有认领取——没有认领是 `recover-session`，有认领是 `recover-session-and-continue`（`src/application/observation/window-judgment.ts`）。认领在准备投递时就有了，那时提示还没有送进窗口；同一个文件里“投递落地了、结果没导入”这件事实（`deliveredWorkInFlight`，1.4.11 第 B7a 批给过期窗口那一行用的）这一行没有用。已发布的 1.4.10 就是这样，不是 1.4.11 引入的。
  - 现场（补充一轮第 4 行）：tmux 服务重启之后，快速 Demand 应用时已经准备好投递，产品窗口还没有接回，判断给出“接回并继续”。那个窗口原对话里最后一件事是一条已取消的任务。Controller 自己看出认领只是因为刚准备了投递、还没有东西到过窗口，继续的那一句可能把已取消的任务重新做起来，于是没有发那一句，接回之后直接送投递，落地。这一次靠的是 Controller 的推断，不是判断。
  - 影响：照判断做的 Controller 会往接回的对话里送一句“请继续当前任务”，而那个窗口的“当前任务”是上一件——做完的，或者取消了的。属于“工作送错地方”一类，正常的操作次序就撞得到（窗口不在时派发）。
  - 方向：这一行只在投递已落地、结果没导入时才带继续的那一句，否则只接回；两种传输读同一张表。估十行以内，加判断表的用例。
  - 状态：开放，1.4.12 的窗口那一批（E3），由 D0 排进批次表。
  - 2026-12-07（1.4.12 D0）：去处：1.4.12 E3，正是上面说的窗口批次。
  - 2026-12-08（1.4.12 E3b，§13.374）：关闭。继续的那一句只随已落地而结果没导入的投递；能接回的窗口否则是 `recover-session`，tmux 上被清空而投递没落地的窗口不带那一句回去（`return-to-session-quietly`）。宿主自己在 `--resume` 时会不会再多一句继续没有量，现场的一行在 W 批。
- **H32** [低 / 指路，s4 研究里的 U6、U7、U8（研究自己的编号，不是本登记簿的 U 节），此前没有登记] 〔开放｜搁置｜核心〕 `next` 与 status 的头一条点名的三处偏差（2026-12-07，1.4.12 D0 登记）
  - U6 窗口换过之后的重新投递：路线只按代次点名重新投递；绑定换过时重新投递被拒为 `binding-changed`，准备投递照收。拒绝参考已经写明，文字够用，不改。
  - U7 证据的门不过时仍点名完成：`required-evidence` 门不过时 `next` 仍点名 `demand-completion-preflight`，该做的是 `record_evidence`；研究型的 Demand 点名前沿而不给工具，要做的其实相同。
  - U8 status 的头一条：窗口的路线排在 Demand 的前沿之前，status 的 `next` 就是头一条；而 `next` 的文字说窗口的路线“要用那个窗口时”才做，换过的窗口“不挡 Controller 自己的事”。于是 Demand 的 Controller 那一步已就绪时，`status.next` 可能点名一个归使用者的、或还用不着的窗口路线。
  - 由来：s4 研究（`docs/reviews/2026-12-03-studies/s4-next-names-planning.md` 第 2 节）写“U6、U7、U8 登记，1.4.12 不改；U7 与 U8 要各自的设计”，此前没有登记（清点 C.3 第 1 条）。
  - 排期：没有哪一版的主题收它，先搁置。U8 与 1.4.12 N1 的“`next` 先点名 Controller 自己手上能做的事”是同一处，N1 设计时看一眼要不要一起做。去处由维护者 2026-12-07 定。
- **H33** [中 / 缺陷，1.4.12 T0a 的复看在事实的乘积上找到] 〔已关闭｜§13.374〕 过期的窗口手里有认领、投递还没落地时，屏幕上等着使用者，判断却给“无事可做”（2026-12-07）
  - 事实（读代码，性质测试钉着现状）：助手不能原地重启的传输上（desktop、Codex），过期的窗口那一行排在“在等使用者”之前；投递已落地、结果没导入时它给出动作，否则给 `none`（`src/application/observation/window-judgment.ts` 的过期那一行）。同一个窗口不过期时，屏幕上是对话框、菜单或输入框里有字，判断是请使用者（原因就是那块屏幕）。
  - 影响：插件每次更新之后，每个开着的 desktop 窗口在它的下一条消息之前都是过期的，所以平常使用就撞得到：窗口在等使用者，手里有一份刚准备好、还没落地的投递，判断给 `none`，而不过期的同一个窗口得到的是请使用者；记录说在等使用者、屏幕不明时也是同样的分别。
  - 方向：过期那一行只在它有动作时才先于“在等使用者”（助手能原地重启，或有已落地的工作在途）；否则照屏幕请使用者。约两行，加上删掉 `tests/application/observation/window-judgment-product.test.ts` 里的例外 `stale-nothing-in-flight`（修好之后那条例外不再需要，测试会不过，提醒删）。
  - 状态：开放，1.4.12 E3 的判断那一批。
  - 2026-12-08（1.4.12 E3b，§13.374）：关闭。过期那一行在宿主重启的传输上只在有已落地的工作在途时成立，否则按当前的窗口判断；例外 `stale-nothing-in-flight` 删掉。同一类窗口上 status 还没有路线，见 H48。
- **H34** [低 / 缺陷，1.4.12 T0a 的复看在事实的乘积上找到] 〔已关闭｜§13.374〕 tmux 上被清空的窗口手里有认领时，屏幕上等着使用者，判断仍给“回到原对话”（2026-12-07）
  - 事实（读代码，性质测试钉着现状）：助手能回到原对话的传输上（tmux），被清空且持有认领的窗口一律得到 `return-to-session`，不看屏幕；屏幕上是对话框、菜单或输入框里有字时，助手以 `window-busy` 拒绝这一步，所以没有东西丢，只是多一次被拒的调用。过期那一行在 tmux 上是先问的。
  - 方向：屏幕上等着使用者时先请使用者，再回到原对话。约两行，加上删掉同一个测试里的例外 `cleared-holding-work-returns`。
  - 状态：开放，与 H33 同一批。
  - 2026-12-08（1.4.12 E3b，§13.374）：关闭。被清空且持有工作的 tmux 窗口：对话框、菜单或输入框里有字时先请使用者，正在工作时 `wait-for-turn`，空闲才回去；例外 `cleared-holding-work-returns` 删掉。
- **H35** [低 / 缺陷，1.4.12 T0a 的性质测试找到，评审在草稿副本里核实，没有在真实宿主上见过] 〔已关闭｜§13.370〕 提示里有一个不成对的代理项字符时，hook 观察器把摘要、字符数与许可标识一起记成空（2026-12-07）
  - 事实：`src/entrypoints/wakeflow-hook-observer.ts` 的 `promptFacts` 把三件事放在一个 `try` 里；摘要对不合法的字符串抛错，许可标识本来读得出，也跟着成了空。两个助手解码时用严格的 UTF-8，是同一个情形的另一边。
  - 影响：那一条提示的落地记录不带许可标识，按许可标识找落地的那一路找不到它；按摘要的那一路本来也找不到。要宿主把这样的提示原样交给 hook，没有观察到过。
  - 方向：三件事各算各的，约五行，加一个带代理项的用例（今天的性质测试钉的是现状，没有可以翻转的断言）。随 E1a。
  - 2026-12-08（1.4.12 批 E1a，提交 `8d9c640f`，门日志 §13.370）：关闭。解包、许可标识、摘要、字符数各算各的：不成对的代理项让摘要为空时，字符数与许可标识照记。经真实观察器的用例钉住“摘要为空、字符数是提示的长度、许可标识在”。真实宿主上仍没有见过这样的提示。
- **H36** [中 / 死路，1.4.12 T0c 的独立评审在步骤准入测试的模拟里找到，没有在现场见过] 〔已关闭｜§13.370〕 提示已经送出、没有落地而窗口没了时，判断给的步骤以一次被拒的准备告终（2026-12-07）
  - 事实（读代码并模拟）：一次 `sent` 或 `unknown` 的投递没有落地记录时，第一次记结局得到 `indeterminate`，认领留着（`src/capabilities/delivery/decide.ts`；Claude Code 的落地证据是会话的 hook 记录）。窗口在提示落地之前没了、又接不回时，判断是 `absent-not-resumable`，给的步骤是放掉认领、记结局、重开窗口、再准备；最后一步被拒（`target-phase:host-effect-indeterminate`）。出路是带 `resolution: rejected-before-send` 的第二次记录，没有一个步骤说它；Controller 的参考只对从没送出的投递说 `failed-before-send`。
  - 规模：步骤准入测试的状态乘积里 6,720 个状态（每种工作类型 3,360）。与 L07 DE1 是同一类出口：判断点名的步骤必须以工具接纳的调用结束。
  - 方向：随 E1a 的第 2 项一起做，不加持久事实、不加工具。T0c 的测试把这一条钉成一个预期失败项，改好之后删掉。
  - 2026-12-07（1.4.12 批 T0c 落地，提交 `fe5cf997`，门日志 §13.366）：预期失败项 `H36` 在测试里了，6,720 个状态，钉着的拒绝是准备被拒 `target-phase:host-effect-indeterminate`（与 test 的那一种）。复看给 E1a 的两点：步骤只随动作变、不随投递的状态变，所以给这一行的每个认领都多放一步“再记一次结局”会让另外 13,440 个状态在那一步被拒（发出之前就失败的、已经解决过的 indeterminate）——出路得是只在得到 indeterminate 之后才做的一次调用，或者改准入；测试只模型化了记结局与准备，E1a 的步骤若以别的调用收尾（例如 rearm），要把那个调用的准入照真实代码加进模型，再删掉或收窄 `L07 DE1` 与 `H36` 两个条目。
  - 2026-12-08（1.4.12 批 E1a，提交 `8d9c640f`，门日志 §13.370）：关闭，走的是改准入，与 L07 DE1 是同一个出口。投递已准备、宿主已接受、不确定这三个阶段（与测试目标的三个）里，窗口的绑定在这份投递之后换过时准入一次准备（阶段表里的 `after-binding-replaced`）：发一份新的信封，不耗 rearm。`release-claim-and-launch` 的步骤于是是放掉认领、重开、登记或替换、再准备，最后一步被工具接纳。旧的投递被新的取代，从不记成发出之前被拒；新准备之后，旧会话再记结局或导入被拒 `delivery-unknown`。这样准备出的提示多一节“先前的会话”（本窗口先前的一个会话可能收到过同一个任务，开始之前先看检出里它留下的改动或提交），只在这一种准入下有，由工具写、不靠 Controller 转述。步骤准入测试里的预期失败项 `L07 DE1`、`H36` 与它们的辅助函数删掉了，重数为 742,272 个状态、354,432 格。tmux、桌面与 Codex 三种夹具上各走了一遍；现场的窗口上没有走过，在 W 的行里。相邻的两条另行登记：H39（放掉认领的条件）、H40（步骤在替换与再准备之间停下时的判断）。
- **H37** [中 / 死路，1.4.12 第 E2b 批的评审] 〔部分｜等真实发生｜核心〕 父包被撤回之前发布的 supplement 一直挂在看板上，没有人被告知它要 Design 处理（2026-12-07）
  - 事实（读代码，评审的探针走过）：E2b 之后，给已撤回的包发 supplement 在预览被拦；撤回之前已经发布的那一份留在 pending。status 给它的并入目标是 null——`supplementAttachTarget`（`src/capabilities/observation/service.ts`）对没有归档的父包一律返回 null，撤回的也在内——`pendingPackageActions`（`src/capabilities/observation/decide.ts`）对 null 不出动作。于是它既不被认领、也不被并入，没有一行说它在等什么。父包被撤回有三种来路：被另一个包取代、它的 Demand 被取消、Design 自己撤回。
  - 方向（维护者 2026-12-07 定，随 E2a 的第 13 项）：status 已经算的待处理包里，在并入目标旁边带上撤回的原因（`requirementWithdrawalCause`，从已经读到的看板状态来），给滞留的 supplement 一条属主是 Design 的步骤：撤回它，或者父包被取代时把它重新发布为后继包的 supplement。不加事件、不加持久事实。候选（不在这一项里）：父包的取消、取代、撤回的预览里列出还挂着的 supplement。
  - 2026-12-08（1.4.12 E2a，§13.373）：滞留的 supplement 有了一步——看板条目带 `parentWithdrawal`，status 给 `supplement-stranded`（属主使用者，工具 `wakeflow_publish_requirement`，被取代时出路点名后继包），从不给认领或并入。留下的：父包的取消、取代、撤回预览不列出还挂着的 supplement，等真实发生。
- **H38** [低 / 缺口，1.4.12 第 E2b 批的评审，只登记] 〔开放｜等真实发生｜核心〕 更正的包可以在原 Demand 还没结束时被认领，只有文字说该等（2026-12-07）
  - 事实：取代一个已被认领的包时，那个包保持原样，原 Demand 继续；更正的包在看板上是 pending，另一个 pod 的 Controller 可以认领它，两个 Demand 于是对着同一件事的两个版本。E2b 让 `pod-busy` 的指引、评审参考与确认摘要里“已认领”的那一句都说等原 Demand 完成或取消之后再认领（逐行复核 L05 G3，按计划只改文字）；创建 Demand 时没有检查。
  - 状态：只登记，等真实发生。要建就是创建 Demand 时的一条阻塞：被认领的包取代的那个包的 Demand 还在进行。
- **H39** [低 / 缺口，1.4.12 第 E1a 批的评审读代码得出，没有运行] 〔开放｜等真实发生｜执行组〕 放掉认领的两个条件放得过一个还回得来的对话（2026-12-08）
  - 事实（读代码）：放掉认领有四个条件（`src/capabilities/endpoint/decide.ts`）：认领是孤儿；窗口不在（`absent`）；持有者的会话已经结束——不是清空，在那种传输上结束就意味着窗口没了，宿主进程里也没有别的会话；过期且不在线。其中两个放得过还回得来的对话：桌面上归档的会话与 Codex 上归档的线程都读成 `absent`，而归档的对话可能还在（桌面上能恢复，Codex 上没有核对）；“过期且不在线”在在场读不出（`unknown`）时也成立。
  - 影响：E1a 之后，这样放掉、替换或重新登记、再准备，先前的对话就不能再导入它的结果（`delivery-unknown`），而它可能还在同一个检出里干活。判断给的那串步骤（`release-claim-and-launch`）只在会话确实没了时给出，不在这条路上；这条路之外，拒绝参考的 `binding-changed` 说：窗口不是照检查给的步骤换掉的、而投递已落地或不确定时，先问使用者先前的对话还在不在。
  - 状态：只登记，等真实发生（不在真实需要之前建防护）。要建就是：对投递已落地或不确定的认领，归档算可恢复而不算不在，在场读不出的过期认领不放。E3b 让端点的 `next` 只在判断的动作以放掉开头、或认领是可放掉的孤儿时才点名认领恢复（L03 C1），没人要的放掉因此少一个来路。
- **H40** [中 / 死路，1.4.12 第 E1a 批的评审] 〔已关闭｜§13.376〕 放掉认领、换了窗口而还没再准备时停下，对新窗口的判断说一切正常（2026-12-08）
  - 事实（读代码）：`release-claim-and-launch` 的步骤在替换与再准备之间停下时（进程退出，或 Controller 的这一轮被打断），目标仍在投递已准备、已接受或不确定的阶段，路由点名的是旧投递的导入；对新窗口的检查读到没有认领，判断是 `nominal`、不给步骤。窗口事实都按认领取（`src/application/observation/window-judgment.ts` 的 `WindowFacts`）：没有认领时不读投递，也就到不了这个 Demand。
  - 方向（E3b 的第 6 项）：判断多读一样——这个窗口的目标有没有一份在这六个阶段里、发给另一个绑定的投递（与 `rejectedTargetRoute` 用同一个比较）——有时给一个只含再准备一步的动作。判断的乘积测试加这一维（今天“没有认领”只与“没有投递”配对），另加一个在步骤每一步之后截断、重新判断的用例。E3b 做不完时先放下这一项，改成窗口参考里的一句。
  - 顺带的测试缺口：窗口投递事实的完整性检查里“记录条数”那一半没有用例走到（`tests/application/observation/window-delivery-facts.test.ts`）。
  - 2026-12-08（1.4.12 E3b，§13.374）：E3b 没有建（任务书里最先放下的一项）。窗口参考加了一句退路：步骤在换绑之后停下时先准备目标，status 仍点名旧的投递；它只帮得到跑过那些步骤的 Controller，新的检查仍读成 `nominal`。评审估的规模：约 80 至 100 行 `src`、200 行测试。去处：E3c。
  - 2026-12-11（1.4.12 E3c，§13.376）：关闭。判断多读一件事实（这个窗口的目标有没有一份签发给它先前绑定、准备的准入换得掉的投递），成立时给只含准备一步的动作 `prepare-delivery`；检查的 `next`、status 的路线（`replaced`）与带 `demandId` 的 `next` 说同一步，这一步被接纳；查找与准入共用一个判断，发送前被拒而换了绑的也算。两种传输上在每一步之后截断、重新判断的走查都在。替换之前的那一段（启动与替换之间）不在这一条里，见 X45 与 Y35。顺带的测试缺口（完整性检查里“记录条数”的那一半）没有补，记在 H52。
- **H41** [中 / 死路，1.4.12 第 E1a 批的复看] 〔部分｜等真实发生｜核心〕 完成记录再也到不了时，步骤全部通过的测试结果没有往下走的决定，实现目标要用掉一次 rework（2026-12-08）
  - 事实：E1a 之后目标完成有第三种推出的状态 `session-replaced`——报告的那个会话已经不是这个窗口的，别的会话从不替它确认完成；每次读时推出，不存。接受照旧被拒 `target-completion-pending`。实现目标的出路是 rework：窗口现在的会话看一眼检出、再报告一次，依据是缺的那条完成记录。步骤全部通过的测试结果没有出路：`accept` 被拒，`request-another-attempt` 被拒 `no-pending-step`（点名已通过的步骤再加 `step-scope`，到尝试上限再加 `attempt-capacity`），`blocked` 被拒 `blocked-basis`，只剩上报，使用者回答之后仍只剩上报——只有取消能动这个 Demand（复看用探针走过允许的决定）。E1a 把评审参考与 Schema 的说明改成了实话：这样的测试结果上报给使用者。
  - 同一件事的另外几面：① 实现目标在 rework 刹车上时，这一次由宿主引起的 rework 要先上报、得到回答才做，并且占掉目标的一次。② 落地的那一轮在导入之后被打断（没有结束记录）、随后清空并认下时，接续的会话空闲着，状态一直是 `pending`，文字说的是等。③ 没有落地记录时的回退只认绑定标识：清空后认下（发新的绑定标识）与同一个会话重新登记都读成 `session-replaced`；前一种里落地那一路本来读得到接续。接受上是安全的，代价是一次 rework；后一种里“窗口现在是另一个会话”这句话并不成立。④ 候选之一是把落地会话自己的结束记录（session-end）当作确认；窗口关闭时宿主写不写这条记录，要先在现场看。
  - 两个直接的改法各动一条存下的规则。没有完成记录的接受：决定记录的判断关系拒绝不带完成记录的 `accept`，解码历史时同样断言，1.4.11 读不了这样的记录。重跑已通过的步骤：`request-another-attempt` 的记录要求结论未决或证据不足、并且至少一条检查失败或未决，新尝试的序号不能超过上限。
  - 方向（维护者 2026-12-07 定）：1.4.12 里单开一个小批（E1c），先设计再动手——两种工作类型、rework 刹车、尝试上限、空闲的接续，一个出口。设计要改存下的决定合同时，带着建议交使用者裁决。
  - 2026-12-08（1.4.12 E1c，§13.372）：两层落地，上面几段是它之前的状态。落地会话自己的结束记录算完成记录（使用者裁决，`targetCompletion.event` 加 `session-end`）；步骤全部通过而完成没确认的测试结果可以把这次尝试再做一遍（`session-replaced` 里立刻，`pending` 里等读的会话静满十分钟）。留下的，都等真实发生再动：① 在最后一次允许的尝试上通过、又没有任何结束记录的结果只剩上报与取消；② 没有落地记录时的回退仍把清空后认下读成 `session-replaced`，代价是一次重做；③ 宿主引起的 rework 仍占 rework 刹车的一次，测试的再做一遍占一次尝试；④ 等使用者的那一轮留下的最后一条记录是 Notification，十分钟后再做一遍会在那一轮还开着时准入；⑤ 静满之后没有东西叫醒 Controller，文字说的是等、再读；⑥ Test 技能里工作集的那句话对再做一遍偏松。现场要看的几行在 W 批（§13.372 的“没有验证的”）。
  - 2026-12-12（1.4.12 W 的走查，§13.381）：落地会话自己的结束记录算完成记录，在现场看到一次：产品窗口的窗格在导入之后 0.2 秒被关掉，0.96 秒后的 `session-end` 被认作完成，Controller 据此接受，没有等回调。再做一遍没有走到：Test 的进程在导入之后被杀掉、没有任何结束记录，Controller 把同一段对话接回来，完成一直是 `pending`，它在准入之前 46 秒请求再做一遍被拒，随后推了窗口一句，窗口重放导入、写下自己的 Stop，完成由这条 Stop 确认，没有用掉尝试。准入的钟从哪里算、文字怎么写，登记为 H60；上面留下的五条不变。
  - 2026-12-13（1.4.12 W 的 desktop 一轮第 7 行，§13.382）：desktop 上也看到一次。产品窗口在 12:53:52（UTC）导入，使用者在 12:54:02 把它归档，在任何 Stop 之前；回调没有送到 Controller。Controller 照这个会话自己的 `session-end` 接受，把没送到的回调写进决定的遗留风险。
  - 2026-12-14（1.4.13 N，§13.391）：`pending` 里再做一遍的那只钟不再被接回同一段对话的开始记录拨回去（H60）；上面留下的五条不变。
- **H42** [低 / 死路，要进程在两次提交之间退出；1.4.12 第 E1a 批的复看读代码得出，没有运行；逐行复核 L07 DF2 并入] 〔开放｜等真实发生｜核心〕 导入或记结局在提交与放掉认领之间中断之后，认领留着而没有写明的出路（2026-12-08）
  - 事实（读代码）：① 导入在它的提交与放掉认领之间中断：目标的认领带着“保留”的结局留下，目标自己的 rework 准备、或它被接受之后同一个窗口上的测试目标，被拒 `window-claimed`，没有写明的出路（参考说不要放掉它；它也不是孤儿）。读代码的出路是目标重放它的导入（`src/capabilities/result-review/service.ts` 在重放时放掉栅栏），没有跑过。② L07 DF2：Controller 重新绑定之后，导入的重放在放掉栅栏之前就被拒绝、不给回调许可——不中断时只是说错了原因，叠上 ① 的中断就是死路。③ 发出之前被拒的目标，放掉认领那一步中断、随后目标被取代：E1a 的接管只认没被取代的目标的结局，被取代的状态不带投递，取代它的目标在一个活着、登记着的窗口上被拒 `window-claimed`（放掉要过期且窗口不在线）；E1a 之前这里的准备与 rearm 一样被拒，不是退步。
  - 状态：只登记，等真实发生。L07 DF2 是路线图“做不完时先砍”名单里的一行，E1a 超出规模时按名单放下。要建时三处一起看：接管也认结果已导入的那份投递的栅栏，导入的重放先放栅栏、再判绑定。
- **H43** [低 / 死路，要进程在提交与投影写入之间退出；逐行复核 L06 D3 与 L06 G4④，此前只在路线图里] 〔开放｜等真实发生｜核心〕 规划的提交与任务包投影写入之间中断时，提示指向一个不存在的任务包文件（2026-12-08）
  - 事实（逐行复核判为成立，见 `docs/reviews/2026-12-03-studies/D0-row-dispositions.md` 的 L06 D3 一行）：规划提交之后、任务包的投影文件写下之前进程退出，之后准备出的提示点名的包文件不存在；这条路没有测试走到（L06 G4④）。
  - 状态：只登记，等真实发生。路线图“做不完时先砍”名单里的一行，E1a 超出规模时按名单放下；估约六行。
- **H44** [低 / 指路，1.4.12 第 E2a 批评审读代码] 〔已关闭｜§13.374〕 准备不拒记录上已经不在的目标窗口（2026-12-08）
  - 事实（§13.373，没有运行）：已关闭而没有认领的窗口排在 Demand 前沿之后；它是下一次投递的目标时头是 `prepare_delivery`，准备只拒 `window-session-switched`，给了这个窗口认领，路线随之变成恢复并继续。去处：E3b（窗口判断与端点的 `next` 那一批）。
  - 2026-12-08（1.4.12 E3b，§13.374）：关闭。有意不改，跑过并由评审的探针确认：准备不发送任何东西；认领一到，status 先点名窗口的恢复、再点名发送，判断是不带那一句的 `recover-session`，提示落在接回的会话里；接不回的走 `release-claim-and-launch` 再准备（多一份许可，没有落错地方）。拒绝它会让 status 点名一步被拒的调用。
- **H45** [低 / 近似，1.4.12 第 E2a 批] 〔部分｜等真实发生｜核心〕 能认领的 pod 只按 pod 的状态与活动根近似（2026-12-08）
  - 事实（§13.373）：`claimablePodIds` 不看生命周期日志与待完成的创建暂存，被它们预留的 pod 仍算能认领（预览随后拒绝）；认领的那一行不点名 pod，只剩工作树 pod 空着时默认在主 pod 上创建被拒 `pod-busy`。去处：E3a（调用者的 pod）收窄到调用者自己的 pod 时一起看。
  - 2026-12-08（1.4.12 E3a，§13.375）：收窄。认出的 Controller 不带 `podId` 的认领开在它自己的 pod，不再撞主 pod 的 `pod-busy`；它的 pod 不在 `claimablePodIds` 里时头不是认领。余下三处：① `claimablePodIds` 不看生命周期日志与待完成的创建——评审造出一例：创建在最后一次改名处被切断、只留下暂存，status 不列它的恢复，pod 仍算能认领，认领作头之后被拒 `pod-busy:<待完成的 demandId>`；`mode: recover` 从任何调用者都能把它落进记录的 pod，认出的情况变了之后重发同一个应用是 `precondition-failed/publication`。去处：E3d（status 列出只有暂存的那一项恢复）。② 认领的那一行不点名 pod。③ 认不出的调用者与 Codex 上照旧。②③ 等真实发生。
  - 2026-12-11（1.4.12 E3d，§13.378）：① 做了：只有暂存的创建在工作区 status 里列为 `demand-recovery`，那个包不再被提认领，暂存占着的 pod 不算能认领；有创建权限的调用者用 `wakeflow_create_demand` 的 `mode: recover`（`operationId` 是这一步点名的 Demand 标识）在暂存指定的 pod 里完成创建。`claimablePodIds` 仍不读生命周期日志；这一段新读出的三处在 H53 ⑤⑥⑦。②③ 照旧，等真实发生。
- **H46** [低 / 显示，1.4.12 第 E2a 批没有建的部分] 〔开放｜1.4.14｜核心〕 续接之后再关闭时，回答的计数与归档页各缺一处（2026-12-08）
  - 事实（§13.373）：① 新归档读不出、`attention` 是“读不出”的形式时不带回答的计数——只有应用里的关闭前聚合有那个数，recover 与已封存的应用没有，而三者的结果要一样。② 归档页列出每一次回答，标不出上一次关闭之后的那些；时间线没有上一次关闭与续接的行。
- **H47** [低 / 死路，各要一次干扰或竞态；1.4.12 第 E2a 批] 〔开放｜等真实发生｜核心〕 关闭与记证据在提交之后或归档之后的三处（2026-12-08）
  - 事实（§13.373）：① 提交之后结果构造里归档列表读不出时，取消已封存、根与日志已去，应用仍被拒 `io-failure/archive-list`；读得出之后 status 与 recover 说实话（复看跑过）。② 命令外壳在调用返回之后的 `afterMutationRefresh` 仍把 `unexpected` 的投影错误抛出，调用在提交之后报失败。③ 已归档 Demand 上记证据的 `mode: recover` 答 `precondition-failed/demand-authority`，不是 `demand-archived`（第 3 步加的守卫只在竞态里走到，第 4 步去掉）。
  - 状态：只登记，等真实发生。
- **H48** [低 / 指路，1.4.12 第 E3b 批的评审] 〔已关闭｜§13.378〕 desktop 上过期而持有已落地工作的窗口，status 没有路线，检查请使用者（2026-12-08）
  - 事实（§13.374）：status 只为检出没了的认领窗口读投递事实，过期那一行不在有路线的几种情况里。补上要每个认领窗口多读一次投递事实，约 6 至 8 行加测试（评审的估计）。去处：E3d（status 的那一批）。
  - 2026-12-11（1.4.12 E3d，§13.378）：关闭。status 只为绑定在本宿主上的过期认领窗口多读投递事实；投递已落地、结果还没导入而判断是 `stale` 时，desktop 的 status 给 `stale-window-resume`（使用者，不带工具），检查给 `ask-user`（`stale-holding-work`）；检出没了、清空与切换对话仍在先。tmux 仍由 Controller 恢复；另一个宿主上沿用重启集合的路线与 verify 的计数。现场两行在 W 批。
- **H49** [低 / 缺口，1.4.12 第 E3b 批的评审与复看] 〔开放｜等真实发生｜执行组〕 E3b 之后窗口判断里留下的几处（2026-12-08）
  - 事实（§13.374）：① status 不读屏幕：被清空的 tmux 窗口在对话框上或在工作时，status 仍点名回去的路线，检查给的是请使用者或 `wait-for-turn`；Controller 照检查做。② 同键重放的换绑会再列一次 `launchValuesNotConfigured`，“只说一次”是近似。③ 助手的 `--no-continue` 不带 `--undo-clear` 也被接受，旁边的 `--text` 被丢掉，都不出声（步骤是它唯一的产出者）。④ status 在对端宿主上也为检出没了的认领窗口读投递事实，那一行在那里不成立（多一次读）。⑤ E3b 的 pod 走查每个测试各自初始化：tmux 的初始化把工作区的绝对路径写进状态栏命令，准备好的基线搬不了。⑥ 用量行最宽的一条 503 字节（上限 512），是造不出来的组合，能出现的最宽更短。⑦ 窗口参考检出没了的那一格说 `sent` 记成 `indeterminate`，没说落地记录已到时是 `accepted`；后一种照样走到请使用者。
  - 2026-12-11（另一家模型在 E3b 初版补丁上的评审读出，没有复现）：另两处：⑥ 没对话过、空闲而持有认领的窗口，手里有一份没发出的首次许可时判断给 `wait-for-turn`；恢复被拒 `resume-never-conversed`，提示里跳过了放掉认领的那一步（E3b 之前就有）。⑦ `windows-and-pods.md` 的手工 tmux 说明在“手里有活”时加 `--undo-clear`，只持有认领、没有投递的窗口也会带上继续的那一句。
- **H50** [低 / 缺口，1.4.12 第 E3a 批的评审与复看] 〔开放｜等真实发生｜核心〕 E3a 之后调用者的 pod 留下的几处（2026-12-08）
  - 事实（§13.375）：① 会话开始五分钟之后 MCP 重连，调用者认不出，认领与快速 Demand 落回主 pod；旧摘要的应用是 `plan-drift`，重新预览不带 `pod`，技能第 5 步的那一句让 Controller 读得出。② desktop 上认不认得出调用者没有量过（每次启动两个宿主进程），认不出就一切落到主 pod；W 批的现场一行。③ 应用的结果不点名 pod：不预览、一次应用的调用看不到 Demand 开在哪个 pod。④ 认领预览的 `pod {podId, name}` 与快速预览的 `summary.pod {podId, name, branch}` 是两个形状（分支要多读一次回执）。⑤ `wakeflow_inspect_board` 的 `next` 向认领不了的 pod 提认领（E3a 之前就有，与 H45 同源）。
- **H51** [中 / 缺陷，1.4.12 第 E3a 批的第二份评审] 〔已关闭｜§13.377〕 快速 Demand 的重放接着做到另一个 pod 的 Demand 上（2026-12-11）
  - 事实：快速 Demand 的应用在认领那一步重用“已经认领了这个包的那个 Demand”，不比较那个 Demand 的 pod 与计划的 pod（`src/entrypoints/wakeflow-public-mcp-quick-demand.ts` 的 `claim()`；旁边的注释说认领它的只能是这同一个快速 Demand，不成立）。走法：工作树 pod 里的快速应用在发布之后被切断；主 pod 的 Controller 用 `wakeflow_create_demand` 认领了那个待认领的包；同一个确认的重放返回 `prepared`，计划与准备提交在主 pod 的 Demand 上，许可点名主 pod 的产品窗口。
  - 来源与核对：另一家模型的评审在 E3a 的初版补丁上跑出来（Opus 的评审、复看与实现者都没有看到）；开发分支当前的代码读过，没有变。还没有在开发分支上重跑。
  - 方向：认领那一步比较认领它的 Demand 的 pod（`readDemandPodId`）与计划的 pod，不同或读不出就停在认领。先写失败的测试。1.4.12 之内做。
  - 2026-12-11（1.4.12，§13.377）：关闭。认领那一步比较认领了这个包的 Demand 所属的 pod 与计划的 pod，不同或读不出就停在认领（阻塞项 `package-claim:<状态>:<demandId>:<podId>`）；开发分支上先重做了失败：新测试对没修的源码 3 个里失败 2 个。
- **H52** [低 / 缺口，1.4.12 第 E3c 批的评审、复看与第二份评审] 〔开放｜等真实发生｜执行组〕 E3c 之后助手与窗口判断里留下的几处（2026-12-11）
  - 事实（§13.376）：① tmux 的 `resume` 收养按“在跑的 `claude` 的启动参数续的是绑定会话”认窗格：那个进程之后在窗格里换了对话（`/clear`、`/resume`），或进程号被复用时，收养给出的观察与实际不符；下一次检查按被清空或换了会话处理。启动的收养有“已经换走”的否决，`resume` 的没有。② desktop 上 `claude stop` 以非零退出失败之后重开被拒时，拒绝不带 `background`（E3c 之前就有）。③ 双宿主的工作区里，一个宿主的 status 为绑定在另一个宿主上的窗口点名 Demand 路线自己的一步（已落地是导入，已准备是记录结局，被拒是 rearm），其中记录结局与 rearm 在这个宿主上做不了；E3c 新加的准备那一步已按宿主收住，这是此前就有的一面。④ 窗口投递事实的完整性检查里“记录条数”那一半仍没有用例（H40 顺带的缺口）。⑤ `release-claim-cut-tmux` 整个文件在第 0 档的负载下 94 秒，略过 2 级的 90 秒预算；门的计时出来之后再定拆不拆（D9）。⑥ 助手从 `--bg` 的输出里取会话 id 时先认整行里的 UUID、再认 `backgrounded` 之后的短 id：窗口标题里恰好有一个 UUID 时会取错；标题来自配置，没有发生过。⑦ `desktop-transport.md` 说启动被拒时拒绝带 `background`：首回合做完之后的 `stop` 挂住的那一种与 ② 的重开拒绝都不带，句子说宽了。⑧ 两个换过绑的窗口点名不同目标时取窗口标识最小的那一个，测试里两个窗口点名同一个目标，把排序反过来没有测试失败。
- **H53** [低 / 缺口，1.4.12 第 E3d 批的两份评审与复看] 〔开放｜等真实发生｜核心〕 E3d 之后 pod 的步骤与 status 里留下的几处（2026-12-11）
  - 事实（§13.378）：① 窗口的绑定都写完而回执没写完时，pod 仍在 `creating`，status 没有登记的一步：检出还在时用原句柄重放登记能补上，检出已删且 `recover` 已退役回执时要先恢复检出（第二步试加这条路线，5 个测试失败，撤回）。② 关闭中或忙着的 pod，status 仍列 `supplement-attach`，续接的预览报 `pod-closing` 或 `pod-busy`。③ `nextActions` 先截到 64 项、再选调用者的头：归主 pod 的 Controller 的登记步骤占满时，认出的工作树 pod 的 Controller 可能看不到自己的下一步。④ 归档候选只读最新的 1,024 个：父清单漏读时 status 仍可能提议并入已移出配置的 pod。⑤ 另一份暂存的发布标记读不出时整次查找失效，预留的 pod 又算能认领，照 status 认领被 `pod-busy` 拦住。⑥ 只有暂存的创建在工作区 status 里列为 `demand-recovery`，带它的 `demandId` 读 status 却是 `not-found/demand-unknown`。⑦ 只有恢复能完成的创建，重新预览仍给 `ready`，再应用被拒 `precondition-failed/publication`（E3d 之前就有）。⑧ 另一个宿主的窗口同时检出没了、版本旧了、手里有已落地的投递时，路线由重启集合定，不再是请使用者（要两个条件同时成立）。⑨ pod 工具的 `next.blockers` 仍按 pod 范围的次序列没绑定的窗口（Test 在产品之前），与 status 的次序不同；它是清单，次序由技能文字给。⑩ `tests/governance/pod/worktree-disposal-commands.test.ts` 是 4 级、跑真实的子进程，没有打负载标记（这一步之前就有）。
  - 来源：①⑥⑦ 第一份评审，①②③④⑤ 第二份评审（另一家模型），⑧⑨⑩ 第三步的复看。都要一次切断、两个条件同时成立或超过上限才到，只登记。
- **H54** [中 / 缺口，1.4.12 发货文字清查的核实] 〔已关闭｜§13.393〕 已落地而空闲的投递，会话之后收过别的提示就不再被判为停住，检查结果里看不到原因（2026-12-11）
  - 事实（§13.380）：窗口判断里“停住了”要求落地之后没有外来的提示（`src/application/observation/window-judgment.ts`）；已落地、空闲、还没导入的投递，它的会话之后收过别的提示（使用者在那个窗口说了话），判断就一直是 `nominal`、动作 `none`。检查的结果不带那条外来的提示，Controller 分不清窗口是在干活还是被打断了，会一直等下去。
  - 这一版只改了文字：`none` 也可能是有人在那个会话里说过话，窗口一直安静又没有结果时去问使用者（`planning-and-delivery.md`）。行为没有动。
  - 去处：1.4.13 的计划里定——检查结果带出落地之后的外来提示数，或给这种状态一个自己的判断。
  - 2026-12-14（1.4.13 J 的第一步，§13.393）：使用者裁决“检查结果带出外来提示数”。检查窗口的结果在判断旁边多一个可省的成员 `sinceLanding.outsidePrompts`，取的是判断自己用的那个数，不读第二遍；只在握有认领、落地查得到、结果还没导入时有，零照实给，数不出就没有这个成员。判断与步骤不变。规划参考里那一句改成指出这个数，并说明它说不出是谁发的。上面“一直是 `nominal`”一句只在前提不变时成立（设计说明的更正）。
- **H55** [低 / 缺口，1.4.12 发货文字清查的核实与复看，只登记] 〔开放｜等真实发生｜核心〕 文字清查之后留在代码里的两处（2026-12-11）
  - 事实（§13.380）：① supplement 的验收条目标识是 `<requirementId>/ac-N`，拒绝详情只收字母、数字与 `_.:-`，带斜杠的值被去掉，`test-contract-uncovered:<item>` 于是只剩代码、没有条目名（`src/kernel/error.ts`）；文字现在让 Controller 对着那个包的清单比。② 发布工具的描述里还写着“confirmation point 1”（`src/capabilities/requirement/contract.ts`，目录测试钉着）；Design 的文字已不再把计划评审说成固定的第二个确认点。
  - 来源：① 核实稿（一）的 P8，② 复看的第 8 条。①要真实环境的 Demand 带着 supplement 且合同漏了它的条目才到，②只是用词。
- **H56** [中 / 缺口，1.4.12 W 期间对公开工具说明与拒绝参考的清查，只登记] 〔已关闭｜§13.394〕 初始化请求的 Schema 说明里两句会让带外部目录的首次初始化被拒（2026-12-11）
  - 事实（核实稿在[工作笔记](../reviews/2026-12-07-1.4.12-working-notes/text-audit2-verified.md)）：① `wakeflow-maintenance-public-request.schema.json` 里 surface 的 `path` 写着 external-owned “可以在任何位置”，配置只收工作区之内或至多上一层（`siblingRelativePlacement`）；照这句写更深的路径，`fresh-initialize` 的预览拒为 `invalid-request/selection`，拒绝只点名条目、不带规则。② 同一处的 `instructionManagement` 在公开 Schema 里是可选、说明写“只用于 external-owned”，配置对 external-owned 要求必填；省略时同样被拒、同样不带规则。首次运行的参考给使用者已有的目录提供 external-owned，没有说这两条，所以两处都在普通的初始化路径上。
  - 处置：两句各换一句（措辞在核实稿里）；拒绝带上规则是代码改动，同一批里定。清查其余 52 条是小问题（抽 12 条核实都成立、没有一条该升），清单在工作笔记的 `text-audit2-d.md` 与 `text-audit2-e.md`，改这两类文字的批次顺手带；其中拒绝参考有两条说明指回了走不通的恢复（跨宿主恢复、两个 Controller 先后恢复同一次维护），等预算允许各补一句。
  - 状态：开放，1.4.13。1.4.12 的范围在现场一轮之前已封，已初始化的工作区不经过这条路，这一版不改。
  - 2026-12-14（1.4.13 T，§13.394）：使用者裁决。两句说明照换：路径是“两种归属都用相对工作区的路径，至多一个开头的 `../`”，`instructionManagement` 是“外部自有的必填、Wakeflow 管理的不许填”；首次运行参考里选目录的那一处加了一句同样的话。拒绝不改（计划第 2 节原列为代码改动）：带规则要穿过配置、选择编译、维护三处，带得出来的只是缺哪个成员，路径太深的一种仍只是 `pattern`。工作表的更正：拒绝现在能下钻到成员，不总停在条目。同一份请求里另几处说明比配置宽或说得过满（仓库路径、数组、拒绝的泛称、权限模式、tmux 名），已有字段或预览可读，只登记。拒绝参考那两条仍等预算。
- **H57** [中 / 缺口，1.4.12 W 期间对提示、托管文字与 helper 输出的清查，只登记] 〔已关闭｜§13.394〕 第二个 pod 的支持窗口读到的是主 pod 的窗口标识；tmux 参考让不在 tmux 里的已证实会话用 `self`（2026-12-11）
  - 事实（核实稿在[工作笔记](../reviews/2026-12-07-1.4.12-working-notes/text-audit2-verified-fg.md)）：① Design、Test 这类支持目录只有一份支持记忆，里面写的窗口标识永远是主 pod 那个窗口的（`src/workspace/support/wakeflow-support-memory-authority.ts`）；worktree pod 的 Test 窗口标识不同、目录相同，读到的是同一份，而投递写的是它自己的标识。记忆同时写着“身份不一致就停下报告”，留意到的 agent 会停一次或多问一轮。工作区说明块里 Controller 的标识同理（pod 的 Controller 读到主 Controller 的），登记不受影响。② `windows-and-pods.md` 的 tmux 一段（文字来自 Claude Code 的文字表）说 `sessionProven: true` 就是 tmux 的 Controller 窗口、用 `self` 登记；初始化之后在 tmux 之外另开的会话同样“已证实”，`self` 拒为 `not-in-tmux`。同一段里有 `insideTmux` 与 `launch` 的走法，代价是一次被拒的调用。
  - 处置：① 记忆与说明块的那一行写明是主 pod 的标识、别的 pod 的窗口以投递为准；这是托管正文的改动，旧的渲染要登记进托管文字的历史并更新钉住的摘要。② 那一句改成“已证实并且在配置的 socket 的 tmux 里才用 `self`，否则用 `launch`”。清查其余 41 条是小问题（抽 12 条核实都成立、没有一条该升），清单在工作笔记的 `text-audit2-f.md` 与 `text-audit2-g.md`；其中 desktop 的两条（app 在信任目录之前被重启后提示“再 launch”、接管超时后重试会多出一个会话）要现场出现过才升级。
  - 状态：开放，1.4.13。①在 desktop 一轮 pod 的 Test 那一行会经过，留意 Test 有没有因此停下。
  - 2026-12-13（1.4.12 W 的 desktop 一轮第 9 行，§13.382）：① 在 desktop 上没有看到：pod 的 Test 窗口收到投递之后没有调 status，也没有提问，记证据、导入与回调都照常。
  - 2026-12-14（1.4.13 T，§13.394）：使用者裁决。① 支持记忆与工作区说明块里的窗口标识后面各加一句（英文与中文）：只是主 pod 的，别的 pod 里以投递里的标识为准、或在完整的 status 里按 pod 与角色找。托管正文的改动：两张历史表各登记一项（`retiredIn: 1.4.13`），12 个钉住的摘要换新，旧的 12 个留作历史重算的对照；拿着旧正文的工作区在对账预览时显示要重排或重发，应用后换新，块外的文字不动。支持记忆的历史项不能调它的渲染器（渲染器所在的切片比历史表高一级），历史表多收一个输入——同一组输入算出的当前正文。② tmux 那一句改成：已证实、在 tmux 里、socket 相符才用 `self`，否则只做引导、用 `launch`。留下一处只登记：外部说明块（由 Wakeflow 管块的仓库与外部自有的目录）同样写着主 pod 的窗口标识、没有这一句。

- **H58** [中 / 缺口，1.4.12 的 tmux 一轮] 〔已关闭｜§13.394〕 报告里的验证条目带制表符就被拒，拒绝只说"pattern"，说明里没有写这条规则（2026-12-12）
  - 事实：tmux 一轮第 12、13 行里 pod 的产品窗口两次导入结果，第一次都拒为 `invalid-request` / `schema`（`$request/report/content/verification/<n>`，关键字 `pattern`），约二十秒后重试成功。对照那两次调用的输入（只看字符类别）：被拒的条目各带两个制表符，其余条目都合规；重试时制表符换掉了。`humanText`（`src/contracts/schemas/governance/result/implementation-target-result-report-v2.schema.json`）不收制表符、`\r`、其余控制字符、开头的空白和结尾的空白；引用 `git diff --numstat` 这类用制表符分隔的输出就会撞上。目标窗口读到的材料里没有这条：技能与 `craft.md` 只说"写成平实的行、不贴输出"，导入请求的 Schema 在这个字段上只有正则、没有说明，拒绝不带是哪个字符。
  - 处置：在导入请求 Schema 的 `verification`（以及同型的文字字段）说明里写一句：不含制表符与其他控制字符，首尾不留空白，换行可以；`craft.md` 的那一段同样补一句。要不要让拒绝带上字符类别另议（改的是拒绝的形状）。
  - 状态：开放，1.4.13。追查稿在[工作笔记](../reviews/2026-12-07-1.4.12-working-notes/w-tmux-triage-codex.md)第 1 条。
  - 2026-12-14（1.4.13 T，§13.394）：使用者裁决。导入请求里十处文字字段共用的定义加了一句说明（首尾不留空白，不含控制字符——制表符与回车在内——文字里的换行可以）；产品窗口写验证条目的参考同样补了一句，并说引用用制表符分隔的输出时换成空格。拒绝保持原样，不带是哪一类字符。

- **H59** [低 / 缺口，1.4.12 的 tmux 一轮与走查，只登记] 〔部分｜等真实发生｜核心〕 tmux 一轮与走查里四处材料不足，下一步都还落得对（2026-12-12）
  - ① 落地的投递所在的会话被关掉、认领释放、窗口换新之后，不带 Demand 的状态在 `window-launch`（工具 `prepare_delivery`，`next` 上没有对象）之后还列着已经过时的"等目标导入结果"，pod 的 Controller 说三处读数互相矛盾（`src/capabilities/observation/decide.ts`）；`prepare_delivery` 的说明与可准备阶段的列表没有写"换过绑定之后可以重新准备"这一例外。② 工作区语言那句话只在 `init` 命令里，Controller 技能的汇报一节没有；pod 的 Controller 有几次用英文汇报，走查里 Controller、Test 与产品窗口的汇报也多次是英文。③ pod 建立与关闭的步骤对所有 Controller 都列出、责任方只写 `controller`，`status` 命令没有说这些步骤归主 Controller；pod 的 Controller 问过要不要自己来做。 ④ 冻结合同里的停止条件写着“记录、不重试、继续下一步”，Test 技能的停止条件写着连续两步同因就停（`wakeflow-test/SKILL.md` 的 Stop conditions）；两者相左时哪个算数没有写。走查里 Test 照合同跑完了第四步，并在报告的风险里写明。
  - 处置：各改一句文字（①在 `prepare_delivery` 的说明里写明例外，过时的那条动作在状态里去掉另看；④ 先定哪个算数）；追查稿同上，其余十条是模型自己的失误、宿主行为或判断不了的，不登记。
  - 状态：开放，1.4.13。
  - 2026-12-13（1.4.12 W 的 desktop 一轮，§13.382）：② 又见：中文的工作区里，第 7 行的产品窗口用英文回答它的使用者，第 11、12 行 pod 的 Controller 用英文汇报。③ 在 desktop 上又进了一步，见 H64。
  - 2026-12-14（1.4.13 V1，§13.390）：④ 定了并写进 Test 技能——冻结的合同里的停止条件算数，连续两步同因而停只是合同没说时的缺省，照合同走时在风险里写一句。余下的：①③ 在第 N 批（取舍见 `docs/reviews/2026-12-13-1.4.13-working-notes/n-decisions.md`），② 仍随这一版的文字。
  - 2026-12-14（1.4.13 N，§13.391）：① 做了——换过绑定、路线里有同一个目标的重新准备时，不带 Demand 的动作列表不再列那个目标的“等导入”（按目标比，同一条 Demand 别的目标照列）；`wakeflow_prepare_delivery` 的说明与请求 Schema 的根说明写明换绑之后可以重新准备的四种投递（使用者批准的原文）；规划参考把可准备的阶段挪到准备投递那一步之下。留下两处：换绑那一刻列表里还有同一条 Demand 另两种指向旧信封的条目（记录投递结果、重发），这一批只管“等导入”；只有持有这个窗口绑定的宿主看得见换绑，别的宿主照旧列出。③ 随 H64 关闭。余下 ② 随这一版的文字（第 T 批）。
  - 2026-12-14（1.4.13 T，§13.394）：② 做了，使用者裁决管到三个角色——Controller 技能的汇报一节与产品窗口的技能各加一句（Test 先读后者）：用工作区的语言（status 里的 `config.language`）对使用者说话，直到使用者换一种。四点至此都有了去处；留下的只是第 N 批那一行写明的两处（换绑那一刻另两种指向旧信封的条目、别的宿主看不见换绑）。

- **H60** [中 / 缺口，1.4.12 的走查] 〔部分｜等真实发生｜核心〕 完成记录缺着、窗口被接回同一段对话之后，“再做一遍”什么时候准入文字没有说，接回本身又把钟拨回去（2026-12-12）
  - 事实（走查第 4 行，hook 记录上核对过）：Test 的进程在导入之后 0.2 秒被杀掉，没有任何结束记录。Controller 把同一段对话接回来（`session-start`，来源 `resume`），完成一直是 `pending`，允许的决定只有上报。`pending` 里再做一遍要等读的会话静满十分钟，钟从这些会话在报告之后的最后一条记录算起（`deriveCompletionQuiet`，`src/capabilities/result-review/decide.ts`）；接回写下的那条 `session-start` 就是最后一条，准入因此在接回之后十分钟。Controller 从报告的时刻算（回调变成 `silent` 的那只钟：签发之后十分钟），早了 46 秒请求再做一遍，被拒 `target-completion-pending`、`retryable: false`。它随后推了窗口一句，自己说明这一步不在参考里；窗口重放导入（幂等）、发回调、写下 Stop，完成由这条 Stop 确认，没有用掉尝试。
  - 材料上缺的：评审参考只说“单元允许之后”再请求（`wakeflow-controller/references/review-and-completion.md`），没有说等多久、从哪里算、接回窗口会重新起算；单元里没有准入的时刻；拒绝标的是不可重试。
  - 处置（1.4.13 定）：两条路选一条写进参考，并让单元说得出来。① 窗口接回了同一段对话而且空着时，推它一句、由它自己的 Stop 确认完成（现场走通，不占尝试；要先定这条 Stop 算不算那一轮的完成）。② 仍走再做一遍，就在单元里给出准入的时刻，拒绝改成可以等。H41 留下的第 ④、⑤ 条与这里是同一只钟。
  - 状态：开放，1.4.13。再做一遍在现场没有走到，由能力测试覆盖（`tests/capabilities/result-review/completion-redo.test.ts`）。
  - 2026-12-14（1.4.13 N，§13.391）：走的是更小的一条路，两条处置都没有照做——来源是 `resume` 的会话开始记录不再算进那只钟（`deriveCompletionQuiet`），接回同一段对话因此不把准入往后挪；评审参考写明从哪里算（报告或读的会话里最后一条记录，取晚的，再过十分钟；标着 `resume` 的开始不算）。没有建：单元里的准入时刻、可重试的拒绝。留下的，等真实发生：① Codex 不报开始的来源，那里的接回仍然重新起算；② desktop 上应用恢复会话时那条开始记录标不标 `resume` 没有量（并进 desktop 短测）。
  - 2026-12-14（1.4.13 T 的评审里读出来的，§13.394，只登记）：全过的 Test 回调先到、完成还是 `pending`、再做一遍的十分钟还没到时，Controller 读过两次之后没有东西再叫起它——投递的那一次唤醒在回调落地时已经取消，目标不会再发什么。现在的文字让它先看证据再读一次；仍然 `pending` 的话要等使用者的下一条消息。等真实发生。

- **H61** [中 / 缺口，1.4.12 的 desktop 一轮] 〔部分｜等真实发生｜宿主会话层〕 更新之后恢复的 Controller 第一次写之前没有重读技能与参考（2026-12-13）
  - 事实（第 1 行，§13.382；工具名取自会话记录，时刻 UTC）：使用者快进 `main` 之后归档并恢复 Controller（恢复的 `session-start` 11:32:47，新进程跑 1.4.12）。随后使用者的三条消息里，它依次读 status、verify、预览对账、出确认卡、应用对账（11:34:13，第一次写）、再 verify；这中间没有一次加载技能，也没有读参考文件。它做的每一步都对。1.4.11 的 desktop 一轮里同样的恢复之后，Controller 在第一次写之前重读过（I9 的 2026-12-07 一行）。
  - 发货文字里要重读的句子在三条命令里（X31 加的）：`assets/agent-text/commands/status.md` 第 8 至 10 行（重新加载技能）、`commands/next.md` 第 10 至 12 行（技能与参考）、`commands/pod.md` 第 10 至 12 行（技能与 `windows-and-pods.md`），条件都是 status 报出的 `runtime.artifactVersion` 对这个会话是新的；`skills/wakeflow-controller/references/windows-and-pods.md` 的“After a plugin update”第 240 行说照重新读过的技能与参考做。Controller 技能的正文与 `desktop-flow.md` 的同名一节没有这一句，恢复之后也没有哪一步让会话去做。
  - 处置（1.4.13 定）：改文字还是改行为（例如由某个结果带出这一步），没有定。
  - 状态：开放，1.4.13。
  - 2026-12-14（1.4.13 J 的第一步，§13.393）：使用者裁决这一版只改文字。desktop 流程的“更新之后”、渲染进窗口参考的desktop 那一句与 Codex 那一句，在“status 显示制品当前”与 verify 之间各加一句：重新加载技能、从盘上重读要用的参考（tmux 自重启的提示本来就有）；三条命令的条件从“版本号是新的”放宽到“版本号或摘要是新的”。文字只管得到下一次更新：这一次的对话里拿着的还是旧文字。留下的一步（等现场证明文字不够再做）：status 在读的时候指出“调用的这段对话在现在的运行时之前就有记录、摘要不同”，约 30 行加一处结果 Schema，不存“读过”的回执。没有采纳：每次 status 都带一句固定的话；由会话开始的 hook 往会话里送文字（观察器约定从不输出）。

- **H62** [中 / 缺口，1.4.12 的 desktop 一轮] 〔已关闭｜§13.391〕 取消 Demand 的结果不给下一步，被清空的窗口还等着认下（2026-12-13）
  - 事实（第 5 行，§13.382，时刻 UTC）：产品窗口持有工作时被清空，使用者选了取消。取消在 12:00:50 应用，认领随之放掉，窗口成了没有工作的被清空窗口、等着认下；取消的结果里 `nextOwner` 是 `none`。Controller 在那一轮停下，说下次派发之前再接上这个窗口。使用者第二次开口（12:04:58）之后，它才查看（`cleared/adopt-session`）、经助手 `rebind`、`replace`（12:05:21），什么都没带过去。
  - 结果带的是什么：完成与取消共用 `terminalSpec`（`src/capabilities/demand/lifecycle.ts`），结果的 `next` 取自 `nextAfterMutation`（`src/capabilities/demand/context.ts`）：Demand 的根还在就读它的路线；根已删（已归档）就是 `NO_NEXT`——没有前沿、属主 `none`、没有工具，不读窗口路线，也不读认领。按代码，同一时刻不带 Demand 的 status 才会列出这个窗口：`adopt-session` 的路线是 `window-session-cleared`，属主 Controller，工具是登记工具（`src/capabilities/observation/decide.ts` 的 `windowActionRoute`，头项由 `nextFromActions` 取）。这一轮 Controller 在取消之后没有读 status。
  - 方向（1.4.13 定）：Demand 已归档时，变更结果的 `next` 改取工作区的下一步，或文字让 Controller 在取消之后读一次不带 Demand 的 status。只是方向。
  - 状态：开放，1.4.13。
  - 2026-12-14（1.4.13 N，§13.391）：使用者裁决照甲。完成与取消的公共工具在入口层多读一次不带 Demand 的状态，把它的 `next` 放进结果（`withWorkspaceNext`，`src/entrypoints/wakeflow-public-mcp-follow-up.ts`；接受之后顺带完成的那一步用同一个）；那一读被拒时结果原样交回、`next` 是空的。归档对 Controller 是停点：它报告这一步与归属，不接着做——写在共用的 Controller 技能与评审参考里（Codex 的制品不带命令），`next` 命令的停点里也有。1.4.12 的走查行文件里完成之后属主为 `none` 的一行在这一版的行文件里改（第 W 批）。

- **H63** [中 / 缺口，1.4.12 的 desktop 一轮] 〔开放｜1.4.13 J｜执行组〕 使用者有意停下的窗口被判为停住，推它一句也不会接着做（2026-12-13）
  - 事实（第 7 行，§13.382，时刻 UTC）：投递落地之后使用者在 app 里按停了产品窗口（行文件这样造一个停住的窗口）。唤醒在 12:47:01 触发，检查在 12:47:11 判它 `stalled/continue`，Controller 经助手记下推送，用 `send_message` 发了继续的那一句（12:47:27）。窗口没有接着做：它回答说是它的使用者停下了那次检查，Controller 的消息自己也说不是使用者的指示，另一个会话的消息撤销不了使用者的停，然后问它的使用者（Stop 12:47:40）。使用者在 12:49:26 说了“继续”，导入时这一条记为外来的提示。
  - 判断分不出这两种：按停不写记录（X43），落地之后没有 Stop、也没有别的提示、空闲满十分钟，在记录上与真的停住一样（`windows-and-pods.md` 判断表的 `stalled` 一行）。窗口的做法说得通。
  - 方向：X43 记下宿主 2.1.335 加了 `Interrupt` 事件，说明一轮是谁停的；先看它能不能让判断分开这两种。只是方向。
  - 状态：开放，1.4.13。行文件的一面（用按停造停住）在 D29 ②。
  - 2026-12-14（1.4.13 J 的裁决，§13.393）：使用者裁决，看 desktop 短测量到什么分两种办。app 里按停也报“使用者、停”（`Interrupt`，`source: user`、`reason: stop`）：hook 记录加一种事件 `user-interrupt`，只为已绑定的会话、只在这组标签时写，不加键；判断只动 `stalled` 一行（落地之后见过它就不再推），检查结果的 `sinceLanding` 多一个 `userStopped`，Controller 告诉使用者一次。app 不报：不记、不改判断，只加一句文字（窗口回答说是它的使用者停下的就不再推），登记 X 一行。没有采纳、各等真实发生的三行：按停之后又关窗恢复、又更新、又清空（已有不带那句话的动作可用）。先决条件量了（宿主不认识的事件名只被跳过，见 X43 同日一行）。做的话，各轮造“停住”的办法要换（D29 ②：tmux 上按 Esc 之后不再是停住）。判断里没有“缺 `Stop`”这个条件（设计说明的更正）。

- **H64** [低 / 缺口，1.4.12 的 desktop 一轮] 〔已关闭｜§13.391〕 pod 的 Controller 把 pod 窗口的登记说成自己的一步（2026-12-13）
  - 事实（第 8 行，§13.382）：工作树 pod 刚应用创建、还有三个窗口没登记时，使用者请 pod 的 Controller 读一次不带 Demand 的 status。它被认作这个 pod 的 Controller，结果列出三步 `pod-window-registration`，属主写 `controller`，它自己的 `next` 是没有（`nextOwner=none`）。它对使用者说这三步是下一步、归 Controller，也就是它自己这个窗口（这一次只读了 status，没有动手）。第 12 行关闭时同样的列法（五步退役）它没有说成自己的。
  - 机制：`callerNextFromActions`（`src/capabilities/observation/decide.ts`）对不是主 pod 的 Controller，把 pod 创建与关闭的步骤留在列表里、不作头；一条动作只有属主、工具、前沿与对象，属主对哪个 Controller 都写 `controller`，列表不说是哪个 pod 的 Controller。与 H59 ③ 是同一处：tmux 上 pod 的 Controller 问过要不要自己来做，这一次直接说成了自己的。
  - 处置：随 H59 ③ 一起定（文字写明这些步骤归主 pod 的 Controller，或列表带出这一点）。
  - 状态：开放，1.4.13。
  - 2026-12-14（1.4.13 N，§13.391）：只动文字。状态命令写明动作列表说的是整个工作区、不带 Demand 时 `next` 是认出来的调用者的，建与关工作树 pod 的 Controller 步骤归主 pod 的 Controller；窗口参考的 pod 一节写明谁登记新 pod 的窗口、谁做退役与关闭。状态命令只随 Claude Code 的制品发，Codex 上读得到的是窗口参考的那两行。

- **H65** [低 / 缺口，1.4.12 的 desktop 一轮，只登记] 〔部分｜等真实发生｜核心〕 desktop 一轮里五处材料不足，下一步都还落得对（2026-12-13）
  - ① 换绑之后 pod 的 Controller 没有调 `set_session_title`，说 pod 的窗口去掉 pod 前缀、标题已经对了；意图里的显示标题带着 pod 名，主 Controller 在第 8、10 行都设了，app 里这个替换会话的标题不带 pod 名（第 11 行）。② 一次带存活观察的检查被拒 `privacy-violation`/`private-value`，重发即过、判断相同（第 11 行；与 X42 同类）。③ 产品窗口第一次导入返回工具错误、没有留下用量行，第二次成功（第 9 行）。④ Controller 凭记忆说另一个仓库里还有一行没提交，那一行其实已被驱动者丢掉，它没有重读（第 7 行）。⑤ 回调在目标那一轮里发出，比目标的 Stop 记录早 8 至 10 秒到 Controller，所以第一次评审检查读到的完成还没确认；有一次 Controller 用后台 `sleep` 等了 45 秒再读（第 9 行；第 9、11 行的时刻在笔记里）。
  - 处置：①⑤ 随 1.4.13 的文字各补一句；②③④ 只记，再出现再看。
  - 状态：开放，1.4.13。
  - 2026-12-14（1.4.13 T，§13.394）：①⑤ 各改了一句。① 工作表读出来：启动结果的 `window.name` 本来就不带 pod 前缀，那一次未必是漏设（上面拿带前缀的显示标题比的）；文字改成不带条件：新开并登记或换绑之后，最后一步把标题设成 `window.name`，侧栏看着已经对也做（步骤里本来就总有这一步，评审指出“不同才设”与“步骤照做”相左）。⑤ 评审参考写明回调是在目标那一轮里发的、它的 `Stop` 晚几秒到，再读一次评审单元再决定，不为此起后台等待。②③④ 照旧只记。
- **H66** [低 / 候选，1.4.13 的补充裁决] 〔开放｜等真实发生｜混合〕 验证形式不能按工作区替换或增删：它们是 Test 技能的参考文件，随插件发（2026-12-14）
  - 事实（§13.389）：1.4.13 原定第 V2 批把形式发布进 Test 目录、只让 Test 看见。设计读下来要 350–500 行运行时代码、三项要使用者定的事（谁应用带形式的对账、被改过的形式文件怎么办、状态里点不点名），desktop 与 Codex 上的技能清单没有量过，产品窗口还改得了发布出去的文件。使用者裁决（“照建议：参考文件”）：形式作 `skills/wakeflow-test/references/` 下的两份参考文件，步骤点名；发布这一版不做。
  - 代价：使用者不能给某个工作区换一份自己的差分或度量做法，也不能删掉一种；自己的技能仍可放进 Test 目录、由 `allowedSkills` 点名。
  - 触发：有使用者要按工作区替换或增删形式。到那时的输入：[设计初稿](../reviews/2026-12-13-1.4.13-working-notes/v1-forms-design.md)第 7 节与 O1–O3，两份批评里只对发布成立的几条（复用支持资源与整文件历史的那条路、对账归使用者确认的代价、Test 窗口要重启）。
  - 状态：开放，等真实发生。
- **H67** [低 / 缺口，1.4.13 V1 的评审里读出来的] 〔开放｜等真实发生｜核心〕 只给一次尝试的测试合同，遇到 `environment` 阻塞或第一次 `flaky` 之后没有往下走的决定（2026-12-14）
  - 事实（读代码，没有现场）：再跑一遍要过尝试容量（`attempt-capacity`），一次尝试的合同第一次就用完；可点名替换合同的只有 `harness-defect`、`needs-decision`、`out-of-scope` 与上一次也是 `flaky` 的 `flaky`（`src/contracts/vocabulary/test-step-vocabulary.ts`、`src/capabilities/result-review/decide.ts`）。所以这样的合同在环境修好之后既不能再跑，也不能点名换合同（这两点主会话对着代码核对过）；评审还读出上报不恢复容量，这一点没有另核，别的出路也没有走过。规划请求的 Schema 允许尝试数为 1，规划参考没有说至少给几次。早于 1.4.13；V1 多了一个会记成 `environment` 的来源（读不到的形式或技能）。
  - 触发：现场有一次尝试的合同被环境挡住。到那时先看规划参考里加一句“至少两次”够不够。
  - 状态：开放，等真实发生。
- **H68** [低 / 文字，1.4.13 J 的设计说明读出来的] 〔已关闭｜§13.394〕 两处说明比代码窄或与代码不合（2026-12-14）
  - 事实：① 评审检查结果的 Schema 对 `sessionPrompts` 的 `unobserved` 只说“没有落地记录”，代码有三种原因（没有落地记录、落地记录读不到、区间的记录不可用），并说计数到导入为止，代码到报告的时刻为止；评审参考已在 §13.393 改对。② `src/governance/result/target-session-prompts.ts` 的注释说推送摘要按区间筛，两个调用者都按窗口筛。
  - 处置：T 批改 Schema 的说明与那条注释；不改行为。
  - 2026-12-14（1.4.13 T，§13.394）：两处都改了——评审检查结果的 Schema 说明写明计数从落地到报告的时刻、`unobserved` 的三种原因、时刻最多 16 个且最早的在前；那条注释与同文件另两处把终点简称“导入”的地方改对。

## I. 引导式体验与 Agent 文本：被引导的用户在关键时刻得不到指引

中。init 之后没有任何东西把用户带到 Design 窗口。启动阶段的 tmux 缺失、git init、已在 tmux 会话中这几种情况都没处理好。skill 之间有措辞矛盾，Controller 每次要读的文本偏长，Controller 自己的证据文件也没有指定位置。

2026-10-09 核实：I6、I7、I8、I10 已修（§13.134、§13.135）；§13.165 批次 0 做了 I3、I9（投递 prompt 要求按磁盘上的技能执行）、I11；I1、I2、I4、I5 开放。

- **I1** [中 / 缺口] 〔已关闭｜§13.188〕 init 完成后用户不会被引到 Design 窗口：空闲工作区上 status 给不出下一步，也没有文字说明怎么切换 tmux 窗口（计划阶段 7；状态：已修 2026-10-19（§13.188，ADR-0022）：空闲工作区的 `status.next` 为 `requirement-authoring`（owner user），交接卡与 README 把用户引到 Design 窗口，first-run 参考教一次怎么切窗口）
  - 说明：setup 刚结束是新用户最需要指引的时候，这时 /wakeflow:next 或 status 却报告“无事可做”。一个默认不懂 tmux 的用户，只能自己琢磨出第 2 步要去另一个 tmux 窗口、是哪一个、怎么切过去。
  - 证据：observation/decide.ts:59-126 只会从产物过期、维护、pod 注册、活动 Demand、待处理包中产生下一步；初始化后空 board 没有任何下一步；status 的 next-action owner 枚举没有 design；commands/next.md:20-21 只说“若下一步属于 Design 窗口，就说明”；唯一的导航提示是信任对话框用的 `Ctrl-b n`（claude-code-agent-text-profile.ts:93）；启动意图是不带角色 prompt 的 `claude`（endpoint/service.ts:792-803）；置顶记忆规则：只有用户能做的事，由 Controller 在需要的那一刻给出确切的命令
  - 建议：没有活动 Demand 也没有待处理包时，产生一个空闲状态的下一步（owner user，reason requirement-authoring，指向 Design 窗口）。Controller skill 说出 Design 窗口的名字和确切按键（在 helper 的 panes/mark 输出里加上窗口索引）。考虑给 Design 窗口一个简短的角色引导作为首条 prompt。
- **I2** [中 / 缺口] 〔已关闭｜§13.188〕 启动阶段的引导缺口：缺 tmux 时不处理、让用户自己执行 git init、在已有 tmux 会话中启动时新窗口开到别的会话去（计划阶段 7；状态：已修 2026-10-19（§13.188）：引导会话按 `sessionProven` 只引导，Controller 总是开进配置的会话；缺 tmux/node/claude 由 preflight 报出并在 first-run 参考里要求先停下告诉用户；`git init` 由 Controller 征得同意后自己做）
  - 说明：每一项都把 shell 或 tmux 操作推给了用户，或者让用户卡住，违背了“用户只需要启动 claude 并运行插件命令”这条规则。缺 tmux 要到后面才以 tmux-create-failed 暴露；目录还不是 git 仓库这个阻塞，Controller 经用户确认后一条命令就能解决；熟悉 tmux、在 tmux 里启动的用户会看不到新开的窗口。
  - 证据：claude-code-tmux-asset.ts:704-716 的 preflight 报告了 tmux/claude 是否可用，但 WINDOW_BOOTSTRAP（profile:87-99）只读 insideTmux；shipped 插件 README 的安装节没写需要 tmux，只有仓库根的 README.md:82 写了；commands/init.md:18-19、README:62-64、workspace-and-windows.md:28-30 都让用户去运行 git init；tmux-asset.ts:292-296 从配置取会话名（默认 wakeflow），与当前所在会话无关；:788、:854 在那个会话里建窗口，只有新建会话时才打印 attach；§13.118 唯一一次现场 bootstrap 是在 tmux 外启动的
  - 建议：windowBootstrap 在 tmux 不可用时停下来，告诉用户对应平台的一条安装命令；让 Controller 经用户确认后自己运行 git init，并同步修改 init.md、README 和参考文档；insideTmux 为真但当前会话不是配置里的会话时，要么在当前会话建窗口，要么转告用户 `tmux switch-client -t <session>`。在现场测一次“在 tmux 内启动”的分支。
- **I3** [低 / 缺陷] 〔已关闭｜§13.165〕 target skill 绝对禁止记录证据，与“先读 target skill”的 test skill 互相矛盾（计划阶段 7；状态：已修（§13.165 批次 0）：target 技能写明唯一例外是测试目标以 `test-output` 记录自己的步骤输出，test 技能写明它覆盖这一条）
  - 说明：谨慎的模型可能拒绝记录证据，然后导入没有证据的步骤被拒；也可能类推，在实现目标里也去记录证据。现场碰巧是好的，但依赖模型自己判断该信哪个 skill。
  - 证据：wakeflow-target/SKILL.md:37-38：禁止 Controller 动作，包括记录证据，没有例外；wakeflow-test/SKILL.md:15-18 让先读 target skill、说自己“只补充”，:46-50、70-73 却要求 wakeflow_record_evidence test-output；§13.126 把测试窗口记录证据定为有意的裁决，现场表现正确
  - 建议：把 target SKILL.md:37-38 改成“不记录证据（测试目标以 test-output 记录自己的步骤输出，见 test skill）”，并在 test skill 中写明它覆盖这一行。
- **I4** [低 / 债务] 〔已关闭｜§13.178〕 Controller 每次的阅读负担偏重：Claude 版把约 500 词的 tmux helper 细节放进了每次必读的 SKILL.md（计划阶段 7；状态：关闭 2026-10-14，§13.178）
  - 2026-10-14 处置（§13.178）：SKILL 第 1 步不再内联 `{{windowBootstrap}}`/`{{windowLaunch}}`（它们早已在 `references/workspace-and-windows.md` 第 1 步渲染，等于每个宿主读两遍），只留一句指向参考，再加一个新占位符 `{{hostEffectRule}}` 把 C16 的"每次助手调用独占一条字面参数的 Bash 命令"规则留在技能层（Codex 面：每个宿主效果都是你自己的一次线程工具调用）；渲染后的 Controller SKILL 每宿主加预算（≤ 2,200 词、≤ 14 KiB，`tests/artifacts/agent-text-honesty.test.ts`），源文本预算 D7（200 行、12 KiB）不变。
  - 说明：即使只是做一次评审决策，也要先读完完整的 helper 参考。信息密度过高，会增加同一文件里关键规则（resend guard、维护协议的取值）被略读的概率。skill 通常每个会话只加载一次，成本不算大。
  - 证据：渲染后的 Claude Controller SKILL.md 2,122 词，Codex 版 1,595 词；三个参考文档约 1,819、797、2,843 词；SKILL.md:22 要求在第一次工具调用前从头读到尾；第 1 步内联了 {{windowBootstrap}} 和 {{windowLaunch}}（约 20 行）；CLAUDE.md 要求 prompt 有优先级、保持轻量
  - 建议：SKILL.md 第 1 步只保留一句占位（“用宿主 helper 启动，见 references/workspace-and-windows.md”），把 windowLaunch 和 windowBootstrap 的正文移到参考文档；给 Controller SKILL 设词数预算，并在 agent-text 构建中检查。
- **I5** [低 / 缺口] 〔已关闭｜§13.188〕 Controller 自己采集的证据文件没有指定存放位置（计划阶段 7；状态：已修 2026-10-19（§13.188）：证据参考规定核对文件放在 Test 面的 `controller-checks/<demandId>/`、先替换绝对路径）
  - 说明：needs-review 是实现目标的默认路径，要求 Controller 为每个 anchor 记录自己的验证输出。没有指定位置，它要么把探测写进产品仓库（弄脏目标报告里的 checkout），要么临时建一个脚手架、隐私规则和清理都不认识的目录。这个残留被记了两次，一直没关。
  - 证据：evidence.md:19-25 列出了可接受的来源，却没说 Controller 自己的命令输出存在哪里；reconcile 脚手架只有 drafts/、harnesses/、fixtures/；Test skill 限制只能写 harnesses/ 和 fixtures/；§13.120、§13.121 残留（L3458、L3479）：Controller 的探测文件一再落到 Test/evidence/demand_*/
  - 建议：给 Test surface（或 Controller 自有的 surface）加一个 evidence/ 脚手架目录，和其他目录一样由 reconcile 维护；在 evidence.md 中写明 `<demandId>/` 约定，并规定不得把探测写进产品 checkout。
- **I6** [中 / 缺口] 〔已关闭｜§13.134〕 引导会话在登记窗口之前被关闭，tmux 里的 Controller 无法接手登记（计划阶段 7；状态：已修（§13.134），待现场：助手 `launch` 对没有定位器、却带本程序与本窗口标识且在跑 claude 的窗口收养（`adopted: true`，不开新窗口），拒绝为 adopt-unproven / window-ambiguous / window-present-not-claude；引导文字写明 tmux 里的 Controller 怎么接手登记、被拒时引导用户做什么）
  - 说明：初始化的引导会话（tmux 之外）启动 8 个窗口后保存各窗口的启动观察，等用户接受信任对话框后才登记。用户接受完信任就关闭了引导会话，观察随会话丢失；tmux 里新开的 Controller 只能用 `self` 登记自己，其余窗口没有观察可登记，`launch` 又会开出重复窗口，`teardown` 在 tmux 里会连自己一起杀掉。唯一的出路是在 tmux 之外重开引导会话、`teardown` 后重做引导。
  - 证据：§13.133 现场；`claude-code-agent-text-profile.ts` 的 `WINDOW_BOOTSTRAP`（只在 tmux 之外的引导会话登记；重做引导要 `teardown`）；助手 `launch` 对没有定位器的逻辑窗口不检查已有窗口；窗口的 tmux 选项（`@wakeflow_window_id` 等）与进程参数里的 `--session-id` 足以重建观察。
  - 建议：助手 `launch` 发现同一程序、同一逻辑窗口、仍活着的 Wakeflow 窗口时，不开新窗口，而是从 tmux 选项、pane 坐标与 claude 进程的 `--session-id` 重建观察并标明 `adopted`，tmux 里的 Controller 就能直接登记；引导文字在交代"告诉我好了再关"之外，也写明关早了怎么办。
- **I7** [中 / 缺陷] 〔已关闭｜§13.135〕 投递提示词的阅读顺序写错文档：`code-facts` / `landing-plan` 标在 `requirement.md` 后面，`landing.md` 不在列，`requirement.md` 是从产品窗口解析不到的裸路径（计划阶段 7；状态：已修并经现场（§13.134、§13.135）：阅读顺序逐文档列出 requirement.md 与 landing.md 从窗口可解析的完整路径（现场为 `../../wakeflow-ledger/requirements/<id>/…`），各自的节标在各自文档下；同时修了兄弟位置（`../X`）的窗口把工作区根算成 `../..` 的旧缺陷）
  - 说明：实现与测试两次投递都一样：提示词骨架的阅读顺序把 landing 里的两节写到 requirement.md 下面，漏了 landing.md 本身，而测试合同的环境依据恰恰在 landing.md；requirement.md 没有带 ledger 路径，产品窗口从自己的根目录找不到。目标 Agent 靠先读任务包 JSON 绕过去了。
  - 证据：§13.133 现场，Controller 两次报告；`src/capabilities/delivery/prompt.ts` 的阅读顺序渲染。
  - 建议：阅读顺序按文档列出 requirement.md 与 landing.md 两个完整的 ledger 路径，各自的节标在各自文档下；加一个渲染回归。
- **I8** [中 / 缺口] 〔已关闭｜§13.135〕 Test 技能没教怎么引用已登记的证据：第一次导入以"证据引用无法解析"被拒，测试窗口去读插件源码才找到 `artifacts/managed-evidence/<evidenceId>/payload/content` 加 sha256 的写法（计划阶段 7；状态：已修并经现场（§13.134、§13.135）：Test 与 Target 技能写明引用形式并给例子，现场两次测试导入都一次通过；导入拒绝按类别给 reason 并指向第一条出错的引用，`evidence-unresolved` 退役）
  - 说明：测试窗口登记了四条 test-output 证据，报告里按自己的理解引用，导入被拒；它翻插件实现找到定位器的格式后第二次才成功。被引导的 Agent 不该需要读实现。
  - 证据：§13.133 现场，测试窗口报告。
  - 建议：Test 与 Target 技能写明证据引用的确切形式（或由 record_evidence 的结果直接给出可复制的引用），并让导入的拒绝原因点名哪条引用、缺什么。
- **I9** [中 / 缺陷] 〔部分｜1.4.14｜宿主会话层〕 长寿会话按上下文里的旧技能文字行事：插件更新后 Controller 照旧流程刷新窗口、让用户开 tmux shell；Test 与 Controller 仍把 recordedBy 当缺陷报（计划阶段 7；状态：部分（§13.135）：`/wakeflow:status` 命令（每次从磁盘读）遇到 runtime-artifact 相关的码时要求重新加载 Controller 技能并按 "After a plugin update" 现在的写法做；就地自重启的固定 prompt 也要求先重新加载技能；产品与 Test 窗口仍只在下次加载技能时拿到新文字）（**2026-11-09 收敛：1.3.0 批 7**——投递 prompt 已要求从磁盘重载技能；复核 Design 与长寿 Controller 的残余后关闭）（**按复核关闭 1.3.0 批 7，§13.244**：四条通道都从磁盘读到当前文字——`/wakeflow:next` 与 `/wakeflow:status` 每次运行都要求加载 Controller 技能；投递 prompt 点名目标要加载的技能；插件更新后 status 以 `windows-stale:<n>` 点名在旧制品下启动的会话（含 Design 与 Test），Controller 按宿主流程重启它们，重启即重新加载技能。留下的是宿主的性质，不是可以再修的缺陷：一个没有被重启、也没有再跑命令的长寿会话，上下文里仍是它加载时的那份技能文字）
  - 说明：§13.135 现场：/mcp 重连后 Controller 没有再读参考，按旧文字关窗、resume、relocate，最后让用户 `/exit`、`Ctrl-b c` 开 shell 粘贴助手命令；用户点明"重新读一下 After a plugin update"后它才走就地自重启。技能正文在会话里只注入一次，resume 也保留旧对话。
  - 证据：§13.135 现场 L1、L2、L9。
  - 建议：（已做部分）状态命令与自重启 prompt；另可让 verify 的 next 在 runtime-artifact 帧上带"重新加载技能"的提示，或给产品与 Test 窗口的投递 prompt 加一句按磁盘上的技能执行。
  - 2026-10-05 后续（§13.161）：Codex 窗口换代文本改为"重启应用才重载 MCP"，stale/unverified 语义写进 Controller 参考与技能；README 去掉 tmux 专属措辞并说明 Codex 桌面自带 node；Codex 重新信任 hook 的说明按 1.1.0 实际改写；安装目录规则从 Controller 参考移到维护者文档；product-defect 升级的回路写成真实 frontier（implementation-delivery-planning）。
  - 2026-10-09（§13.165 批次 0）：投递 prompt 的“必需技能”一节加一句：现在从磁盘上安装的插件重新加载每个技能，即使上下文里已有一份（中英各一）。
  - 2026-12-07（1.4.11 的补充一轮第 2 行，§13.351）：又见一次，在产品窗口上。插件就地更新之后，Controller 把持有在途工作的产品窗口原地重启并送了继续的那一句；窗口导入成功，回调用的却是旧构建文字里的写法（带 `cd` 的复合命令、相对路径）——它上下文里的技能文字是更新之前读的，继续的那一句没有让它重读。auto 模式下这一次没有后果。Controller 重启自己之后的第一条提示里有“重新加载技能”，产品与 Test 窗口的原地重启没有对应的一句。只登记，随 1.4.12 的文字批次看要不要让那一句带上重读（先问能不能由工具的结果带出来）。
  - 2026-12-07（1.4.11 的 desktop 一轮，§13.354）：desktop 上更新之后的 Controller 归档并恢复，第一轮先读 status，随即重新加载技能并读了要用的参考段落，然后才校验与对账——重读在第一次写之前。更新时进程还活着的产品窗口照设计在投递之前接住（X39 的补记）。那张卡上 Controller 自己加了一句猜测（“这个进程可能已经是新的”），依据是它的 hook 记录写着新版本；不对——hook 程序每次从盘上读，记录上的版本说明不了那个进程里的服务是哪一版。判断是对的；这句猜测只登记，随文字批次看参考里要不要写明。
  - 2026-12-07（1.4.11 的 desktop 补走，§13.355）：同一个版本号下重建时不重读。第 B9 批只改了文字、没有换版本号；Controller 归档恢复之后第一轮只读了 `status`，没有重新加载技能——命令里写的是“`status` 报出的版本是本会话没见过的才重读”，按版本号判断。补走时由维护者的话让它从磁盘重读。使用者正常遇到的更新都换版本号，同号重建只出现在版本内的修正上；随 1.4.12 的文字批次看能不能改成按制品的摘要判断（先看 `status` 给不给得出）。
  - 2026-12-07（1.4.12 D0）：去处：1.4.14，层改记宿主会话层（重启时发的那一句是宿主模块里的常量）（维护者 2026-12-07）：不合 1.4.12 收文字的规则，1.4.11 的那一次没有后果。
- **I10** [低 / 缺陷] 〔已关闭｜§13.135〕 投递提示词最多列 4 条验收锚点，多出来的静默略去（计划阶段 7；状态：已修（§13.135）：超出时列出"另有 N 条在任务包里"，中英两种语言，渲染回归已加）
  - 说明：§13.135 现场第 5 条锚点（其余仓库保持基线）不在提示词里；实现窗口靠先读任务包才补上。
  - 证据：`delivery/prompt.ts` 的 `MAXIMUM_ANCHORS = 4`。
  - 建议：（已做）
- **I11** [中 / 缺口] 〔已关闭｜§13.165〕 Controller 为找命令写法去读自己的 Claude Code 会话记录（`~/.claude/projects/<工作区>/<会话>.jsonl`）（计划阶段 7；状态：已修（§13.165 批次 0）：workspace-and-windows.md “After a plugin update” 写出 close → launch --wait → register replace（observation、expectedBindingId、expectedBindingDigest）→ mark 的完整四步；SKILL.md 写明不读宿主会话记录与插件实现；§13.136 现场）
  - 说明：插件更新后处理从未对话过的窗口（close、launch、replace、mark）时，Controller 用 node 一行脚本翻自己的会话记录，找上一次怎么写这几条命令，而不是按技能文字做。那是宿主的私有记录，不在 Wakeflow 的任何面上。
  - 证据：§13.136 现场屏幕（"Finding the earlier close/launch/mark commands"）。
  - 建议：技能把 close、`launch --wait`、register（operation replace）与 mark 的确切调用写在一处并给一个完整例子；SKILL.md 写明不读宿主的会话记录。

- **I12** [中 / 缺口] 〔已关闭｜§13.190〕 fresh-initialize 的 `selection.hosts` 在请求 Schema 里没有形状，Controller 为写 tmux 会话名去读了另一个工作区的 `wakeflow.config.json`（计划阶段 7；状态：已修 2026-10-19（§13.190）：请求 Schema 的 `freshSelection.hosts` 镜像 Config Schema 的 hosts 子树（去掉 examples），拒绝在请求层就点名字段与规则，如 `hosts.claude-code` / `additional:session`；first-run 与 windows 参考写明只从工具 Schema 构造、不读别的工作区的配置；§13.189 现场 L10）
  - 说明：`$defs.freshSelection.hosts` 只有一句描述（"形状同 Config Schema 的 hosts 对象"），没有 `properties`；编译器拒绝时只给 `invalid-request`（`details.at: hosts.claude-code`，`selection: config`）。引导会话两次被拒后自述"Schema 没写 tmux 会话名放在 hosts 的哪里"，去 `ls` 了工作区 7 的 `.wakeflow-local` 并读了它的配置，才试出 `hosts.claude-code.tmux.sessionName`。那是别的工作区的配置，不在 Wakeflow 的任何面上（I11 同类）。
  - 证据：工作区 8 重启前的引导会话（§13.189）。
  - 建议：把 Config Schema 的 `hosts` 子树（`claude-code.tmux.sessionName` 等）放进 `freshSelection.hosts`，SDK 输入校验与编译器同形；技能文本写明不读别的工作区的配置。
- **I13** [低 / 缺口] 〔已关闭｜§13.190〕 引导会话把信任对话框写成开窗后的必经步骤：目录已被信任、产品仓库又没有自己的 settings 时一个对话框都不弹，`launch --wait 0` 的结果已带 `observation`，却仍让用户"依次接受每个窗口的对话框"并等用户回话（计划阶段 7；状态：已修 2026-10-19（§13.190）：bootstrap 改为开窗后立即按启动顺序登记，`hook-evidence-missing` 才说明哪个窗口在等对话框（未信任的目录或自带 settings 的仓库），对话框有就接受；first-run 的"只做两件事"改成"最多两件"，§13.191 再把这一共享段改成宿主中立（对话框、launch、mark 只留在 Claude 占位符）；§13.189 现场 L10）
  - 说明：`windowBootstrap` 要求"ask them to accept the trust dialog in every window … only then register"，`first-run.md` 的"用户只做两件事"也把对话框写成必然。工作区 8 重启后，八次 launch 的结果都带 session-start 观测，引导会话却说"每个窗口要等你接受信任对话框后才会写下启动记录"，31 分钟后才登记。
  - 证据：工作区 8 重启后的引导会话（§13.189）。
  - 建议：launch 结果已带 observation 的窗口直接登记；对话框只在目录未被信任或仓库自带 settings 时出现，文本改成"有就接受"，并说明怎么从 launch 结果看出要不要等。
- **I14** [低 / 噪音] 〔已关闭｜§13.201〕 `wakeflow_status.windows[].attention` 对 `idle_prompt` 通知报 `needed`：那是 Claude Code 空闲一分钟后的通知，窗口并不在等用户；ADR-0023 已把它映射成 `idle` 标记，`attention` 仍按"最近一条是 Notification"判定（现场 L11，§13.199；状态：已修 2026-10-21（§13.201）——`idle_prompt` 算 none，其他通知仍 needed，windows 参考同步）
- **I15** [中 / 需求] 〔已关闭｜§13.201〕 tmux 底部状态栏拥挤（用户 2026-10-21 追加，截图：175 列下八个窗口加 `[idle]` 标记与默认 `status-right` 的主机名、时钟，第 8 个窗口被截成 `7>`）。设计（1.1.2 与批 6 同批实施，ADR-0023 决定 4 加一条调整）：（**2026-11-09 收敛：关闭**——§13.201 状态栏精简）
  - D1 标记改字形、idle 不显示：working `+`（绿）、attention `?`（红粗），`#{?#{==:#{@wakeflow_state},working},#[fg=green] +#[default],}#{?#{==:#{@wakeflow_state},attention},#[fg=red#,bold] ?#[default],}`；每窗口最多多 2 列而不是 10 列；不用 `!`（与 tmux 的 bell 标志撞）、不用 `*`（与当前窗口标志撞）；原定的 `●` 在现场 L12 被非 UTF-8 locale 下启动的 tmux 服务器换成了 `_`，改为纯 ASCII。
  - D2 会话级 `status-right` 改成 `%H:%M `（`status-right-length 6`），去掉 pane 标题（主机名）与日期；`status-left` 仍 `[#S] ` 但 `status-left-length 24`，pod 会话名 `wakeflow-<pod>` 不再被截。
  - D3 只写会话选项（`set-option -t <session>`，从不 `-g`）：`new-session` 时设一次，`mark` 时幂等重设（老工作区对账后生效）；用户的全局 tmux.conf 不碰；windows 参考说明这几项归助手。
  - D4 保留 `#I:#W` 与 tmux 自己的 flags；窗口名不缩写，仍溢出时交给 tmux 的列表滚动。
  - D5 Claude 状态行维持 `<model> · <window>`（已是最小）；`⏵⏵ auto mode` 一行是 Claude Code 自己的，不可去。
  - D6 交接卡与 windows 参考改成解释两个字形；与 I14 同步：`?` 与 `attention: needed` 只对 permission_prompt 及登录、额度类。
  （状态：已修 2026-10-21（§13.201），现场 L12 通过（§13.202：字形改纯 ASCII `+`/`?`，set-option 目标改 @id））
- 2026-12-07（1.4.12 D0）：此处原有第二个 G11（看板索引的测试模式与 parked 触发列），与 G 节的 G11 重号，改号为 I26，移到本节末尾。
- **I16** [低 / 文本] 〔已关闭｜§13.233〕 Design 写的标题"测试决定"预览不认（别名表只有"测试决策"），多一轮预览（§13.232）。**已修 1.2.1**：加别名。
- **I17** [低 / 文本] 〔已关闭｜§13.233〕 看板只有一个 pending 包时 Controller（Fable）直接认领，用户以为会被问（§13.232）。**已定 1.2.1**：单包直接认领并告知，多包与用户选。
- **I18** [低 / 文本] 〔已关闭｜§13.233〕 用户把产品窗口的会话恢复（session-start）当成"收到投递"（§13.232）。**已修 1.2.1**：Controller 投递后点名窗口与时间。
- **I19** [低 / 诚实] 〔已关闭｜§13.233〕 技能与投递参考把 Codex 的"发送返回即接受"写成通用规则，代码里 `sendReturnProvesLanding` 只对 Codex 为真（§13.232）。**已修 1.2.1**：两处改为 Codex 限定。
- **I20** [低 / 体验] 〔已关闭｜§13.232〕 确认点 1 的"一页摘要"对一个完整的包约两屏，因为按合同引完成定义与非目标全文（§13.232）。观察，不改。（**2026-11-09 收敛：宿主约束或观察，不计入开放**）
  - 2026-12-07（1.4.12 D0）：已关闭（§13.232）：观察，不改。原先记作宿主约束不对：摘要的长度出自 Wakeflow 自己的合同。
- **I21** [中 / 文本] 〔已关闭｜§13.233〕 正式工作区首个 Demand（五个目标）：Controller 每记录一次评审决定就按 `commands/next.md` 的停点规则结束本轮，Plugin 已可投递却要用户再发 `/wakeflow:next`（§13.232）。批 A 的"每次发送、每次决定各停一次"（V3 / Q10）在单目标 Demand 里不显，多目标时让 Controller 空等。**已改 1.2.1**：记录决定与投递结局是步骤边界不是停点，重读 `wakeflow_status`，只要它点名 Controller 就继续；停点只剩 owner 变化且无自有工作、用户决定点、阻塞。
- **I22** [中 / 缺口，1.4 第一项，用户裁决 2026-11-16] 〔已关闭｜§13.265〕 任务与成果没有给人读的页面：活动索引只列进行中的 Demand；需求看板的索引只列待处理与进行中的（一个有 8 个已归档需求包的测试工作区里表格是空的）；归档包全是 JSON（清单、身份、事件提交、任务包、证据、许可），没有一页能回答"要做什么、做成了什么、谁为什么接受的"；需求原文留在账本里但没有东西指向它。想知道做过哪些、各自产出了什么，只能问 Controller。裁定的做法：三样 Markdown 投影——历史索引（每个做完的 Demand 一行）、每个 Demand 一页（从归档包渲染：要求、目标与尝试、评审决定与理由、证据、留给用户的事）、活动页上每个目标到正在做它的会话的链接（桌面传输可点，tmux 给窗口名）。两条约束：阅读面只是投影，由事件流与归档包确定地渲染、可重算，不引入新状态；历史放账本（Demand 页放在已封存的修订目录旁边而不是里面），会话标识只出现在本地的活动页上、不进账本。HTML 往后放。动手前要核实：活动期间每个 Demand 现在有没有可读的投影页（归档时"删除活动目录"）。状态：开放，1.4。（**读代码之后，2026-11-16**：活动期间每个 Demand 已有两页可读投影，归档后被清掉——"每个 Demand 一页"是让它在归档后留下来并补上结局；已有读取器能从归档重建目标、任务包、结果、决定的历史；账本根与修订目录旁边加文件不被现有检查枚举；活动投影的刷新有意看不到绑定，会话链接要另起本地投影；看板索引是硬编码的英文。见 [1.4 的方向](../reviews/2026-11-16-1.4-direction.md) 第 6 节。）（**§13.265，1.4 第 3 段后一半**：历史索引与每个 Demand 一页已落地，活动索引页加了“正在等使用者的事项”；三样里的第三样——到会话的链接——只做到在活动的 Demand 页上给窗口的显示名，可点的链接登记为 X34。状态：主体已修，余项 K13、X34。）
- **I23** [中 / 缺口] 〔部分｜1.4.14｜核心〕 产品与 Test 窗口要读的东西只有文件一条路，几处路径重复或说法相反（2026-12-01，[本地数据地图](./local-data-map.md) 第 6 节第 5 条）
  - 事实：① 任务包只能读文件（这两个角色没有读它的工具，TS 一侧的读取只有测试在调）；② 引用证据要自己对文件算摘要，`record_evidence` 的结果不给可引用的一对；③ 投递提示的阅读清单最后一项是 Demand 的权威目录本身，没有文字说去那里读什么；④ Controller 拿到的投递提示内联一份、文件一份；⑤ `desktop-flow.md` 说"查看"不给 desktop 的会话标识、去会话清单里找，宿主文字说它在许可的宿主动作里。
  - 排期（使用者 2026-12-01 同意）：⑤ 进 1.4.10 第 5 批（文字）；②③ 进 1.4.11；④ 先查两条路径各是谁在用再定；① 留着，写明它是投影。
  - 2026-12-02（1.4.11 第 B1 批）：②③ 关闭。② `record_evidence` 的结果按每个存下的文件给出报告引用的那一对（`ref` 相对 Demand 根、`digest` 是那个文件字节的摘要），目录来源至多 32 对并写明截断与总数，重放"已记录"给出同样的几对（取自 apply 刚重算的计划清单：记录标识由 payload 的制品摘要派生，标识相同即逐文件相同，不必另读存下的清单）；Test 与目标技能改成引用结果返回的那几对。结果 Schema 不在 `tools/list` 里，工具目录的字节没动。③ 投递提示阅读清单的最后一项下面加了一行：任务包里的证据引用相对它解析，不必通读。④ 与 ① 照旧。
  - 2026-12-07（1.4.12 D0）：去处：1.4.14，维护者 2026-12-07 定。

- **I24** [低 / 文字，1.4.11 逐行复核] 〔已关闭｜§13.345〕 五处缺一句话的指路（2026-12-05）
  - 2026-12-05（1.4.11 第 B7a 批）：关闭，每句各有固定的检查。① tmux 上 Controller 窗口留下另一段对话（`self` 加 `replace`）之后要 `mark`，否则回调进 Controller 被拒为定位器不符（V2 L03 C2）。② 桌面上设权限模式的一步被拒或使用者拒绝确认卡时不重试、点名窗口与应有的模式请使用者在那个会话里设；`send_message` 返回 `unconfirmed` 时记为已发送、等落地，不因起步慢再发一次（V3 L04 G2、G3）。③ 准备投递不查目标窗口过期，投递之前在那一步读到的 status 里按 `windowId` 找它（V7 L12 G1）。④ pod 的 Controller 认领时带自己 pod 的 `podId`（不带就进主 pod），读状态时带自己的 `demandId`，主 pod 的 Demand 排在前面也不归它推进；`/wakeflow:next` 的第一句同样写明（V7 L12 E2，V4 L06 G1，V1 L11 G2）。
- **I25** [低 / 文字，1.4.11 的补充一轮] 〔开放｜1.4.14｜执行组〕 窗口把内部的标识打给使用者看（2026-12-07）
  - 事实（现场）：初始化会话与 Controller 的汇报里出现窗口、会话、绑定标识的前缀，记录摘要的前缀，定时检查的编号。使用者用不上这些；要让使用者去某个窗口时，够用的是窗口的名字。
  - 状态：只登记，随合并后的 1.4.14 的文字清理；不挡主线。
- **I26** [低 / 缺口] 〔已关闭｜并入 V4〕 看板索引缺测试模式与 parked 触发两列（复审 §7）：改索引渲染会让每个现存工作区的 `board-consistency` 门报 `index-stale`——索引只在看板变更时重投影，对账没有"投影陈旧即重写"的步骤；两列不值一个新维护步骤，留到 1.2 与投影刷新一起做（§13.201；状态：开放） 已修 2026-10-22（§13.209，V4）：认领状态可选 `testingMode`、索引两列与 v2 标记、维护 apply 之后重写陈旧索引。
  - 2026-12-07（1.4.12 D0）：改号：原为第二个 G11（与 G 节的 G11 重号），移到本节末尾。已关闭，并入 V4：§13.209 已修。
- **I27** [低 / 显示，1.4.12 第 E2b 批的评审，只登记] 〔开放｜搁置｜核心〕 快速 Demand 的请求里被转义的围栏行显示不好（2026-12-07）
  - 事实：请求里的围栏行（三个以上的反引号或波浪号开头，缩进不限）像 `#` 行一样被转义，生成的需求文档结构因此是安全的。显示上：行首多出一个反斜杠，缩进丢了，转义之后剩下的两个反引号可能与后面的一个反引号配成行内代码。只是显示。
  - 状态：只登记；没有哪一版排它。
- **I28** [低 / 文字，1.4.12 的 desktop 一轮] 〔部分｜1.4.13 W｜宿主会话层〕 desktop 的文字两处与 app 不合：归档的会话从哪里恢复，被清空之后有没有回去的路（2026-12-13）
  - ① 归档的会话从哪里恢复。发货文字说在侧栏：`assets/agent-text/skills/wakeflow-controller/references/desktop-flow.md` 第 217 行（app 拒绝时请使用者在侧栏里自己归档、重启时“并恢复”）、第 292 至 294 行（从 app 的已归档会话列表恢复，找不到时由工作区之外的会话用 `unarchive_session`）、第 307 行（“由使用者在侧栏里”），以及 README 的宿主准备一段（`src/hosts/claude-code/claude-code-agent-text-profile.ts` 第 505 至 507 行，中文第 569 行“在侧栏里归档（并恢复）”）。同一份参考第 217 至 218 行自己也说归档之后会话就不在侧栏里了。app 把已归档的会话列在它的资料库页面：把鼠标停在会话列表的一个标题上，点分组与排序的图标，选“View all”，在“Your library”页面的“Code”标签里把下拉选成“Archived”。1.4.11 与 1.4.12 两轮里使用者都没有自己找到它，这一轮照这个位置一下就找到了（D21 ⑤）。
  - ② 被清空之后有没有回去的路。`desktop-flow.md` 第 182 至 183 行与 `desktop-transport.md` 第 247 至 249 行说这个传输上不知道回到绑定对话的办法，传输取值 `clearedSessionReturn` 是 `none`（`src/hosts/claude-code/claude-code-host.ts` 第 82 至 85 行；X38 按 1.4.11 的测量记为宿主约束）。这一轮第 4 行使用者输入 `/clear` 之后，app 显示“Context cleared”和“Undo clear”；没有用，它能不能回到绑定的对话、对绑定有什么影响都没有量。Controller 对使用者说的也是回不去。
  - 处置：① 照 app 的位置改写那几句；② 先在一轮里量一次“Undo clear”，量到之后再看 X38 的结论与那几句。
  - 状态：开放，1.4.13。
  - 2026-12-14（1.4.13 T，§13.394）：① 做了——desktop 流程里四处与两份 README 照 app 的位置改写（“Your library”页的 “Code”标签，下拉选“Archived”；完整的走法在“更新之后”一节与 README 各写一次）。② 仍等量一次“Undo clear”（并进 desktop 短测或收尾的 desktop 一轮），去处改为 1.4.13 W。

## J. 占用与退出路径：进得去，出不来

中。工作区一旦建成，对某个仓库唯一被支持的配置变更是“添加”。不能删除或改动仓库、窗口，不能把 managed-block 切回，也不能分离工作区。managed-block 会把绑定特定工作区的阻塞性指令写进团队共享的受跟踪文件。pod 关闭后会留下分支和 exclude 行，settings 规则没有所有权记录，声明的宿主布局也和实际存储不一致。

- **J1** [中 / 缺口] 〔已关闭｜§13.217〕 没有退出路径：用户无法通过插件对某个仓库或整个工作区停用 Wakeflow，reconfigure 不能删除或改动仓库和窗口，也没有文档列出需要清理什么（计划阶段 9；状态：开放）（**2026-11-09 收敛：关闭**——§13.217，ADR-0024：detach-repository 与 detach-workspace）
  - 说明：想对某一个仓库停用 Wakeflow 的用户，找不到一条能让工作区保持有效的路；手工删掉托管块，reconcile 又会写回来。要完全离开，大部分痕迹都在可以整体删除的控制工作区目录里，但产品仓库里的 managed-block 和 pod 残留、根目录的 statusLine 等没有清单。真正要紧的缺口更窄一些：在运行中的工作区里，没有引导式的方法去掉一个仓库或窗口，或者把它切出 managed-block。
  - 证据：maintenance public request schema：除 fresh-initialize 外只有 reconcile 和需要完整 desiredConfig 的 reconfigure；static-materialization-preview.ts:198-240：报 reconfigure-repository-change-unsupported（包括 instructionManagement）、repository-removal-unsupported、window-removal-unsupported、layout-change-unsupported；workspace-and-windows.md:20-22、36-52：禁止手改配置，并记录这些拒绝；§13.130 表第 2 行把“删除与改动仍然拒绝”记为处置结论，而不是待用户决定；§13.124 D9（L3584）提议的“删除要等退役完成”没有实现；endpoint/decide.ts:181-205 的 decommission 只解绑，不改配置；removeWakeflowManagedTextEnvelope（managed-text-envelope.ts:531-535）只被自己的测试调用；在 agent-text 和 docs 中 grep uninstall、卸载、teardown 没有退出流程；旧实现支持删除仓库和窗口
  - 建议：先请用户决定 v1 是否需要删除和分离。如果需要，就实现 D9 第二步“先退役再删除”（复用 pod close-complete 的投影退役），并新增 detach-repository 和 detach-workspace 维护意图（preview/apply；只删除正文与已知渲染完全一致的 envelope；移除 Wakeflow 自己的允许规则和 statusLine；列出不会碰的东西：分支、worktree、ledger）。在此之前，README 加一节“停用 Wakeflow”，列出所有写入的位置和对应的引导命令。
- **J2** [中 / 风险] 〔部分｜等真实发生｜层外〕 managed-block 会把绑定特定工作区的阻塞性指令写进团队共享的受跟踪文件；没有默认值，没有后果说明，也不可撤销（计划阶段 9；状态：开放）（**2026-11-09 收敛：关闭**——引导文本推荐 owner-managed 并说明后果，detach-repository 可撤销；托管块是否带工作区标识并入批 7 的文档复核）
  - 说明：一旦被提交，每个克隆都会带上这个块，包括根本没装 Wakeflow 的队友，他们普通的会话会被要求等待任务包。两个开发者把同一个仓库纳入各自的工作区时，会因为 programId 不同而互相把对方的块判为未知托管块，双双阻塞（这一点合理但未测试）。reconfigure 拒绝任何仓库变更，所以 init 时选错就是永久的。
  - 证据：wakeflow-external-instruction-body-authority.ts:230-255 以仓库根的 CLAUDE.md/AGENTS.md 为目标；约 360-410 行的正文嵌入 programId、repositoryId、windowIds；:397 写着“没有确切的任务包时只做身份对齐并等待”；:404 写着“插件不可用时只读并报告阻塞”；managed-text-authority-transition.ts:24-26：正文未知的有效 marker 视为冲突，不覆盖；recomposition.ts:30-34：新建的文件权限为 0644，会显示为未跟踪；fresh-config-selection.ts:316-320：instructionManagement 必填且没有默认值，只有 schema 的一行描述；init 参考（workspace-and-windows.md:80-85）只说要问用户；现场 5 个仓库都是 owner-managed，managed-block 只有 card-01 场景覆盖，从未在现场运行；块本身写明提交需要明确授权（:408）
  - 建议：让 owner-managed 成为默认值，init skill 用一句话说明提交后队友会看到这个块。把块的措辞限定为：没有 Wakeflow 绑定的会话忽略它，不要等待。受跟踪的块里不放工作区专属 id，或者改用被忽略或仅本地的文件（如 CLAUDE.local.md）。允许 reconfigure 把 managed-block 切回 owner-managed 并删除完全匹配的 envelope。在推荐它之前先在现场跑一次。
  - 2026-12-07（1.4.12 D0）：更正：§13.244 没有审过受管块。块里带着工作区专属的标识：程序 ID 与名称（`src/workspace/managed-integration/wakeflow-external-instruction-body-authority.ts` 第 210-214 行）与窗口 ID；要改的措辞是“没有确切的任务包时只做身份对齐并等待”（第 268 行）与“插件不可用时只读并报告阻塞”（第 275 行），对没装 Wakeflow 的队友应是忽略本节。首跑只在使用者要求时才提 managed-block，并说明提交之后每个克隆都看得到（`first-run.md`）。触发：第一个选 managed-block 的工作区；改它要改受管文本的正文并登记旧的渲染。去处：等真实发生，维护者 2026-12-07 定。
- **J3** [低 / 缺口] 〔已关闭｜§13.165〕 pod 关闭后，各产品仓库会留下分支、exclude 行和空的 worktree 目录，指引里不提分支，复用 pod 名时会被拒（计划阶段 9；状态：文本已修（§13.165 批次 0）：关闭指引第 3 步写明留下的分支、exclude 行与空目录及建议（merged 用 -d、abandoned 先问再 -D、同名 pod 被 `worktree-branch-exists` 拒绝），pod 命令提醒说明残留，两份 README 列出 pod 期间对产品仓库的写入；助手不删分支）
  - 说明：这些都是本地、未跟踪的元数据，不会影响队友。问题主要在分支：处置为 merged 后分支也不会被删，下次用同名 pod 时每个仓库都要问一遍删还是改名。README 的说法让用户对 Wakeflow 会动哪些东西有错误的认识。
  - 证据：claude-code-tmux-asset.ts:501-520 向 .git/info/exclude 追加 '.claude/worktrees/'；:552-563 创建 worktree-wakeflow-<pod> 分支，分支已存在但没有 checkout 时报 worktree-branch-exists；governance/pod/worktree-disposal.ts:14-20 只建议 unlock 和 remove；workspace-and-windows.md:208-218、commands/pod.md:19-23 都不提分支、exclude 行、空目录；现场 5 个仓库都还留着 exclude 行和空的 .claude/worktrees/；§13.128 的关闭流程执行了 branch -D；README.md:67-71 说除了 managed-block，Wakeflow 不会写产品仓库
  - 建议：扩充关闭指引：删除 checkout 后，对 merged 的建议 `git branch -d worktree-<name>`，对 abandoned 的先询问再 -D；空的 .claude/worktrees/ 可以删除；更正 README，列出 pod 期间的写入（checkout、分支、本地 exclude 行）。
- **J4** [低 / 债务] 〔已关闭｜27986c41〕 修改 settings 时不记录哪些规则属于 Wakeflow：退役的规则会永久变成“用户规则”，statusLine 带着绝对路径（计划阶段 9；状态：开放）（**2026-11-09 收敛：1.3.0 批 7**——复核 detach 之后 settings 里是否留下 Wakeflow 的规则，再关闭）（**按复核部分关闭 1.3.0 批 7，§13.244**：detach 之后 settings 里不留 Wakeflow 的规则——`detach-workspace` 的宿主步 `remove-portable-settings-rules` 与 `remove-statusline-entry` 在两种传输下都有测试钉住"只删 Wakeflow 的条目、用户的键与规则原样、三份本地设置只剩空对象"（ADR-0024，`tests/hosts/claude-code/claude-code-maintenance-detach.test.ts`）；`legacy-broad-permission` 的残留种类已在 Controller 参考与 README 里点名。**余项**：没有"Wakeflow 曾写过的退役规则"清单——规则形状以后再变时，旧条目仍会被当成用户条目留下；状态栏条目带工作区的绝对路径，工作区搬家之后要靠一次 reconcile 重写）
  - 说明：只要以后 helper 换位置或规则收窄，旧规则就会永远留在共享 settings 里，并且仍然允许运行旧路径上的任何文件，规则集只增不减。卸载后允许规则和 statusLine 也留着。Controller 也没有办法把 legacy-broad 阻塞转成用户该做的确切修改。
  - 证据：claude-code-portable-settings-transition.ts:172-192 managedAllowEntries：不在当前规则集里的条目一律保留为用户条目；当前根规则是与运行时路径绑定的 helper 命令（tmux-asset.ts:69-76，03f8acec 引入）；现场 settings.local.json 的 statusLine 是 'node -- <绝对根>/.wakeflow-local/.../statusline.mjs'（claude-code-statusline-settings-operation.ts:240），工作区移动后失效，卸载插件后仍会运行；legacy-broad-permission-present 只出现在 settings-blocked 码里，agent 文本没有解释
  - 建议：维护一张 Wakeflow 曾写过的退役规则清单，reconcile 时删除完全匹配的条目；在 settings-blocked 的解释里点名 legacy-broad-permission-present，并给出要删的三行；把 statusLine 和允许规则的移除纳入退出意图。
  - 2026-12-07（1.4.12 D0）：更正：Wakeflow 写过的退役规则清单已在（`src/hosts/claude-code/claude-code-portable-settings-transition.ts`，提交 `27986c41` 加的），上文余项里的那一句不再成立；§13.244 写的清单仍开是当时的话。
- **J5** [低 / 缺陷] 〔部分｜1.4.14｜层外〕 声明的宿主布局与实际存储不一致：locator 目录声明了却没人用，真正使用的目录没声明，还保留着已删除功能的目录和从未产生的事件词汇（计划阶段 9；状态：已修 2026-10-20（§13.198）——目录声明只剩真实目录，`identity/window-locators` 由内核常量一处给出；旧工作区的空目录不碰也不报）
  - 说明：verify、reconcile 和 D8 普查所依赖的布局权威，描述的是没人用的目录，却漏掉了真正存放 locator 记录的那个。三处各自维护 locator 路径，以后改其中一处，helper 和运行时就会悄悄不一致，孤儿报告也分不清真实残留和“声明了但没用”的目录。
  - 证据：workspace-host-resource-catalog.ts:259-340 声明了 operations/window-locators（:273-278）、keep-live/leases、activity-monitor、temp/prompts，src 里没有任何写入者；locator-store.ts:66-70、231-235 实际写 identity/window-locators；helper（tmux-asset.ts:96）另外硬编码了同一路径；现场 operations/window-locators 为 0 条，identity/window-locators 有 8 条；operations/keep-live 存在；卡片 10 L15 写 keep-live 整体删除，但两个 profile 都是 keepLive: true（L24）；kernel/hook-observations.ts:68,139 和 result-review/decide.ts:184-205 接受 'turn-complete'，observer 从不产生它；§13.117、§13.119 L3442 已记录，§13.130 表里没有
  - 建议：在 catalog 中声明 identity/window-locators，导出一个常量供 locator store 和 helper 共用；删除 operations/window-locators、keep-live 的声明和 keepLive 标志，以及 activityMonitor、temporaryPrompts 和 'turn-complete'，或者写明它们归哪个未来功能；让 reconcile 把遗留的空目录作为孤儿报告（只报告）。
  - 2026-12-07（1.4.12 D0）：更正：`turn-complete` 仍在：`src/kernel/hook-observations.ts` 的事件表、`src/capabilities/result-review/decide.ts`（完成证据认 Stop 或 turn-complete）、治理层的评审决定（`src/governance/review/`）、六份 Schema 与生成的类型、`src/hosts/claude-code/assets/shared/cleared-session-records.mjs` 的事件表；上文关闭说明里删掉它的那一句不成立。随 1.4.14 的门瘦身，在下一次事件 Schema 升版时去掉。
  - 2026-12-07（1.4.12 T0b）：`turn-complete` 在 hook 记录的可产生性合同（`tests/entrypoints/wakeflow-hook-record-producibility.test.ts`）里是一条点了名的例外：没有宿主发它、观察器不写它，读它的分支有意留着。读它的分支去掉之后这条例外会让测试不过，提醒一起删。

- **J6** [中 / 死路，1.4.11 逐行复核 V1 L01 F1] 〔部分｜1.4.14｜核心〕 分离仓库留下被分离窗口的登记文件，此后每一次读登记都失败（2026-12-05）
  - 事实（读代码）：`detach-repository` 退役窗口投影，却不退役窗口登记；登记清单的严格读取遇到配置之外的条目就报 `inventory`，Controller 再也读不了任何窗口的登记，文字又禁止手删。每个初次运行都会登记产品窗口，所以分离任何一个仓库都会走到。
  - 2026-12-05（1.4.11 第 B7a 批）：关闭。① 分离仓库的那一步在登记锁下按确切路径退役被分离窗口的登记文件（不经登记清单的严格读取：这一步在共享的一层运行，那里没有宿主的身份画像，读不了登记正文）；只有 `detach-repository` 这样做，`detach-workspace` 不碰 `.wakeflow-local`（ADR-0024 与 `leftBehind`），改回名字再对账之后登记照旧可用，分离工作区的测试核对登记文件还在（评审 M1）。② 已经坏了的工作区的出路放在初始化的对账里：对账的预览列出配置之外的登记文件为一步 `retire-stray-window-bindings`，使用者确认之后应用退役；窗口投影的维护在这种情形下不再因读不出清单而挡住对账。没有选择宽松读取（配置之外的登记仍会影响观察器与写守卫），也没有在写路径上顺手清理（与配置变更有竞态）。能力测试经真实的工具：登记、分离、登记文件不在；放回旧字节之后读登记报 `io-failure`，对账预览与应用之后恢复。③ 出路怎样被找到（评审 N7）：status 不读登记目录，在坏了的工作区里照常给出下一步，看不出这件事；第一次读登记失败（`io-failure`，`binding`）之后 Controller 技能照故障规则读 `wakeflow_verify`，它的 `local-layout` 门点名 `step:retire-stray-window-bindings`，技能这时预览对账并按预览的 `next` 应用：这一步不在维护参考的短名单里，`next.owner` 是使用者，与 ② 一样由使用者确认之后才应用退役（技能的故障规则加了这一句，第二轮评审 R1 改掉了先前"预览并应用"的写法；能力测试核对 verify 的这一项与对账预览的 `next.owner`）。
  - 余项：被分离窗口的定位器文件留在原处（没有严格列它的读者，不影响任何读取）。status 自己给出这条对账路线要在观察里读登记目录并加一个路线码，留给 1.4.12 的窗口批次。
  - 2026-12-07（1.4.12 D0）：余项（status 自己给出这条对账路线）去处：1.4.12 E3（维护者 2026-12-07）。
  - 2026-12-07（1.4.12 E3 的裁定）：余项挪到 1.4.14：1.4.11 的失败规则已经让读不了登记的工作区经 verify 走到对账的 `retire-stray-window-bindings`，status 自己再给一条路线不是这一版非做不可的。

- **J7** [中 / 缺陷，1.4.11 逐行复核 V1 L11 D1、C1] 〔已关闭｜§13.345〕 pod 恢复丢掉检出还在盘上的回执，关闭中的 pod 给出不对的处置说明（2026-12-05）
  - 事实（读代码）：pod 的 recover 把窗口退役之后的回执一律当作过时丢掉，即使那个检出还在盘上；关闭检查因此看不到它，检出成了无人记得的残留。关闭中的 pod 在 Claude Code 上的处置说明说"结束会话就会删掉检出"，而检出是助手用 `git worktree add` 建的，结束会话不删它。
  - 2026-12-05（1.4.11 第 B7a 批）：关闭。recover 只丢检出已不在、或窗口已换绑到别的一代的回执；关闭的预览因此照旧列出 `worktree-present`。说明改成：退役窗口，用 `git worktree remove` 删检出（助手用 `git worktree add` 建的，结束会话不删它），再在产品仓库里 prune。能力测试：退役之后检出还在，recover 健康且不丢回执，关闭的预览列出窗口与检出两条阻塞。

## K. 上下文与运行成本：费用主要来自一个不轮换的长寿 Controller 会话

中。Wakeflow 自身的调用很便宜（每次 1 到 3 秒），真正的成本在模型回合上。一个 Controller 会话累积到约 95 万 token，读了 1.2 亿缓存 token，经历一次 4.5 分钟的压缩。宿主观察被模型逐字转抄。工具目录超出 ADR 预算却无人量测。精简结果从未实现，Controller 还要读内部事件文件来喂 prompt。

- **K1** [中 / 缺口] 〔已关闭｜§13.165〕 主要运行成本来自长期存活的 Controller 会话，而 Wakeflow 没有任何限制或轮换它的机制（计划阶段 8；状态：部分（§13.165 批次 0）：Controller 技能与 /wakeflow:next 写明任何步骤边界换新会话都安全、建议每个 Demand 与 pod 开关后换会话；Q10 于 2026-10-18 裁决不强制轮换，指引即为定稿；每轮 token 记录未做）（**2026-11-09 收敛：关闭**——Q10 于 2026-10-18 裁决不强制轮换，指引即定稿）
  - 说明：Wakeflow 的状态是持久化、事件溯源的，每一步都从 status 开始，所以一个新的 Controller 会话可以接手任何 Demand。实际上一个会话跨了好几轮、好几个 Demand 和一个 pod 生命周期，之后每个回合都要重读 60 万到 90 万缓存 token。成本和延迟是实打实的；可靠性方面的论据弱，而且宿主会自动压缩。
  - 证据：transcript 80580357（Controller，09-24 23:03 至 09-25 18:26）：276 次调用，483,729 个输出 token，1.2149 亿缓存读取，峰值上下文 954,628；09-25 08:57 自动压缩 965,862 → 16,449，耗时 271,898 ms；第六轮 Demand（44 字节文件，74 分钟）：Controller 输出 148,147 token，产品窗口只有 5,293（约 2.3%）；各窗口首回合上下文只有 4 到 5 万 token，增长来自累积的历史；验证者更正：断连分别发生在 05:09、07:18、08:49 和压缩后的 08:59（此时上下文仅 72,852），与上下文大小的相关性很弱；assets/agent-text 里没有任何关于 compact、/clear 或会话轮换的内容
  - 建议：把 Controller 上下文的生命周期写进 skill 和命令：建议每个 Demand、每次 pod create/close 之后开一个新 Controller 会话（status 是权威，不会丢任何东西）；在 /wakeflow:next 和 status 里加一句“在任何步骤边界开新会话都是安全的”；Controller 跑了很多步之后主动提醒用户。每轮现场在 gate-log 里记录每个 Demand 的 token 数和回合数。
- **K2** [中 / 债务] 〔部分｜1.4.14｜宿主会话层〕 宿主观察经模型逐字转抄，pod create 和 close 每个窗口要花约一万个输出 token；16 窗格上限在第二个 pod 时会截断（计划阶段 8；状态：开放）（**2026-11-09 收敛：1.3.0 批 2**——宿主观察按引用传递：助手落盘并给出引用，工具接收引用而不是由模型转抄）（**已做 1.3.0 批 2，§13.239**：两个助手把 observation 与 closure 落盘并给出 `observationFile` / `closureFile`，登记工具在 observation、closure、evidence.liveness 三处接受引用，读入后与内联同一条准入。**余项**：内联的观察仍在助手输出里（读入的 token 没省）；16 窗格上限不变；桌面 app 的 `list_sessions` 仍内联）（**2026-11-15，§13.247**：按文件引用登记在 tmux 的退役上第一次走到现场时被合同拒绝——助手的窗格观察多带一个字段，见 Z11）
  - 说明：设计让 Wakeflow 不执行宿主效果，代价是 Agent 每个窗口要往返至少 4 次（inspect、launch、register、mark），把 helper 的 JSON 读进上下文再原样发进 MCP 请求。现在主窗口 8 个加一个 pod 8 个，正好是 16 窗格上限，再加一个 pod 观察就会被截断。
  - 证据：claude-code-agent-text-profile.ts:50-57、:101-106 要求逐字 register 和 record helper 的输出；relatedPanes（tmux-asset.ts:672-683）返回所有相关窗格，上限 MAX_PANES=16（:119）；commandClose（:1223、:1239）丢掉 truncated 标志；未列出的窗格按 missing 分类（pane-classification.ts:91）；6 次 decommission 请求从约 13.9 KB 降到 9.6 KB，平均 11,095 B；pod create：50 次调用、64,211 输出 token、26 分钟；pod close：56 次调用、84,629 输出 token、45 分钟（其中含压缩）；验证者更正：复制的观察只占每窗口约 3-4k token；§13.128 把十几分钟主要归因于窗口启动等待和注册；kill 决策用的是完整列表
  - 建议：让 helper 把关闭和存活观察过滤到目标窗口的窗格；增加批量命令（launch --pod、close --pod），把观察写到工作区文件里，register 接受文件引用加摘要或者批量窗口；在支持第二个 pod 之前提高或取消 16 窗格上限。之后按回合数、输出 token、分钟数重新测量。
  - 2026-12-07（1.4.12 D0）：更正：16 行的上限截断时，助手在观察里写明 `truncated`（`src/hosts/claude-code/assets/tmux.mjs`），窗格分类也处理它（`claude-code-tmux-pane-classification.ts`），不是不出声的截断。余下的是读入的 token，随 1.4.14 的“窗口一次读完”。去处由维护者 2026-12-07 定。
- **K3** [中 / 缺口] 〔已关闭｜§13.239〕 ADR-0004 定的 <60 KB 工具目录目标没达到，20 个工具后没再量过，也没有强制执行；gate 仍然放行 128 KB（计划阶段 8；状态：开放）（**2026-11-09 收敛：关闭**——Q12 裁决按实测重定基线（§13.180），预算测试 104 KiB）（**2026-11-10，§13.239**：批 2 的按引用观察让目录增加约 0.8 KB，预算从 104 KiB 调到 105 KiB，实测 106,597 B）
  - 2026-10-31（K1，§13.222）：桌面登记合同（desktop 定位子与 desktop-sessions 观察）加约 1.4 KB，实测 105,398 B，预算按最小改法提到 104 KiB；描述减肥仍是压回去的路径。
  - 2026-10-19（Q12，§13.180）：实测 tools/list 工具数组 94,146 B；预算定为 102 KiB（实测加一成）并在目录测试锁住，`INTERIM`/"L1 复测"字样退役；smoke 里的大小断言与按角色子集归 K4。
  - 说明：一个已接受的 ADR 目标看起来像是在执行，其实没有，唯一的 gate 是目标的 2.1 倍，推迟它的注释也过时了。成本主要落在没有延迟加载的 Codex 上；Claude Code 是按需加载工具的。
  - 证据：ADR-0004:5,41 目标低于 60 KB；计划 TSD-13 把它列为 L0 退出条件；wakeflow-public-mcp-catalog.test.ts:196 INTERIM 预算 128 KiB；:311 的注释说“L1 之后复测”，而 L1 已经结束；早期测量为 18 个工具时 85,016 B（gate-log L2748）；§13.140 实测 20 工具数组为 92,681 B，含外壳响应为 92,691 B；20 个 request schema 压缩后共 77,343 B，加上描述等估计约 90 KB（约 2.6 万 token，估算值）；仅 $defs 去重省不到 60 KB；smoke 只检查工具名（smoke-plugin-artifacts.ts:365-374）
  - 建议：在 gate-log 记录当前 tools/list 的实测大小；要么分步把测试预算降向 60 KB，要么修订 ADR-0004，改为按宿主或按角色的预算；删除过时的“L1 复测”注释；在 smoke:artifacts 中加入大小断言。
- **K4** [中 / 缺口] 〔宿主约束〕 每个窗口都拿到全部工具（登记时 20 个，今天 21 个），在没有延迟加载的 Codex 上，按角色给子集可以省掉大部分目录成本（计划阶段 8；状态：开放，§13.140 已测量目录；角色裁剪尚未实现）（**2026-11-09 收敛：不进 1.3.0**——按宿主或角色裁剪工具目录要等 Codex 的按项目启用；安全一侧由批 3 的运行时角色校验承担）（**1.3.0 批 3，§13.240**：运行时角色校验已做，见 F2；目录裁剪不变）
  - 说明：当前服务端不按角色裁剪，Product 进程也可发现全部 20 工具。§13.140 实测 tools 数组为 92681 UTF-8 字节；先前 2.6 万 token 及逐窗口费用是估算，不能用作本轮宿主用量结论。按角色给子集可减少目录字节与误调用，执行鉴权还需可信窗口上下文。
  - 证据：两个插件的 .mcp.json 都启动同一个不带角色参数的 wakeflow server；wakeflow-public-mcp-server.ts:26-45 无条件注册全部工具；ADR-0004 L17：Codex 目前没有延迟加载工具定义的机制；Claude 通过 ToolSearch 按需加载；各角色实际用到的工具数：Design 3、Target 2、Test 3、Controller 18；schema 字节数约 8.0/8.5/14.2/64.0 KB，全量 77.3 KB；8 窗口工作区在 Codex 上每一轮总量约从 700 KB 降到 150 KB（估算，未在真实 Codex 上验证）
  - 建议：先确认宿主提供的可信会话/角色事实，再按角色注册目录并在执行端重复授权检查；未知或未绑定角色应有明确的 bootstrap 能力。按角色测量目录，真实 token、费用和时延另测；不能用目录隐藏冒充权限隔离。
  - 2026-10-02 复验（§13.140）：实际 tools/list 响应 92691 UTF-8 字节，tools 数组 92681 字节。按当前工具字节组合，Design 三工具数组为 10035 字节，Product/Test 三工具数组为 16878 字节；子集只是设计估算，不等于真实宿主的 token、费用或时延。
  - 2026-10-22 结论（计划 §3.5）：Codex 的 `.mcp.json` 是插件级一条服务器，窗口由 `create_thread` 打开且不能带 cwd/env/参数，请求里只有 `root`；`tools/list` 发生在任何请求之前，所以服务端按窗口或角色裁剪没有通道，仓库与文档里也没有 `config.toml`/`enabled_tools` 接口。1.2 不做服务端裁剪，改做描述减肥（K3，三个最大的工具描述 8.6/8.5/7.0 KB）；Claude 继续用 `--allowedTools` 子集作角色边界；Codex 提供按项目启用 MCP 时再做。
  - 2026-12-07（1.4.12 D0）：记为宿主约束：Codex 上服务端按窗口或角色给工具目录没有通道（上面 2026-10-22 的结论；`src/entrypoints/wakeflow-public-mcp-server.ts` 对 Codex 总是给全部目录），Codex 提供按项目启用 MCP 时再看。不并入 K11：K11 第 ⑥ 点只说 Codex 的窗口从不收窄，没有接下这件事。

- **K5** [中 / 缺口] 〔部分｜1.4.14｜核心〕 精简结果（response_format）计划了三次都没实现；每次 review inspection 都重发整个任务包（计划阶段 8；状态：部分关闭——inspect 的 `detail: summary` 已落地 2026-10-14，status 的窗口摘要与默认档待裁决）（**2026-11-09 收敛：1.3.0 批 6**——status 的窗口摘要与默认档）（**已做 1.3.0 批 6，§13.243**：`wakeflow_status` 的请求加可选 `detail ∈ full | summary`。summary 只列需要处理的窗口（未登记、投影不是 current、有工作占用、有待处理的宿主提示、运行身份判为陈旧、启动取值漂移、权限模式不符），其余计入 `windowsQuiet`，结果带 `detail: "summary"`；别的字段与完整档逐项相同。默认仍是 full（完整档的结果与此前逐字节相同），`/wakeflow:next` 的命令文本让例行读取传 summary。**余项**：默认档没有换；场景链里没有按工具给结果大小设上限的断言）
  - 2026-10-14 进展（§13.176）：`wakeflow_inspect_target_result_review` 请求加可选 `detail ∈ full | summary`，summary 把 `reviewUnit.taskPackage` 换成 `{detail, taskPackageId, workType, objective, acceptanceAnchors[]{anchorId, claim}, testStepIds}`，结果加顶层 `detail`，`snapshotDigest`/`reviewUnitDigest` 与其余字段不变，决策请求照常引用；Controller 技能第 10 步说明何时传 summary。默认保持 full：现场测试前改 Controller 的默认返回是产品决定，不在技术债务批次里悄悄做。未做：status 的 windows 只给计数与待处理窗口；场景测试里的结果大小断言。
  - 说明：单个结果不算大，但反复出现：status 是每次 /next 的第一步，inspect 每次决策约跑两遍，而且每次都重发 Controller 早已写过的约 15 KB。累计约 27 万 token 进入 Controller 的历史，是上下文增长的一大块来源。
  - 证据：docs/reviews/2026-09-04-flow-optimization-analysis.md:96、architecture-and-slice-design.md:58/72/133、gate-log L2405 都列了 response_format；L2462 推迟到 L1 之后就没再提；src 和 tests 中找不到；inspect_target_result_review 的请求只有 root、demandId、targetTaskId；inspect 21 次，平均 21.7 KB（最大 27.5 KB，其中 taskPackage 15.2 KB，是 Controller 自己在 plan 时写的）；status 55 次，平均 9.1 KB，其中 windows 占 7.1 KB
  - 建议：给 inspect_target_result_review 和 status 加 `detail: summary|full` 参数，默认 summary：任务包只给 id 和摘要，外加决策必须引用的 anchor；status 的 windows 只给计数和需要处理的窗口。在场景测试中为每个工具的结果大小加断言（例如 8 个窗口时 status 小于 4 KB）。
  - 2026-12-07（1.4.12 D0）：去处：1.4.14，维护者 2026-12-07 定。
- **K6** [中 / 风险] 〔已关闭｜§13.177〕 为了把 prompt 喂给 helper，Controller 去读内部事件溯源文件并手工计算摘要（计划阶段 8；状态：Claude 侧关闭 2026-10-14——助手按引用投递；Codex 没有助手，仍由 Agent 把 `permit.prompt` 交给线程工具）
  - 2026-10-14 进展（§13.177）：三类许可结果加 `promptRef`/`promptDigest`，Wakeflow 签发许可时把 prompt 原样落到 Demand 根的可选工件目录 `artifacts/permits/<kind>/<id>.txt`（重放与重臂幂等，Demand 根清单登记为可选工件并严格校形），Claude 助手 `deliver --prompt-ref --prompt-digest` 读文件、核对去空白 sha256 后再粘贴，技能文本改为"永不重打、不管道、不读 `.wakeflow-active` 事件文件"。未做：Codex 侧没有等价传输；现场验证留给用户的真实场景测试。
  - 说明：prepare_delivery 的结果里已经有 prompt 和 promptDigest，但要逐字节重发 5 到 8 KB（摘要必须对得上），既容易出错又费 token，于是 Agent 改去读 Wakeflow 的私有事件日志，跨过了 CLAUDE.md 要求分清的状态权威边界。摘要对不上、落地识别失败这类故障已经在实际中出现过。
  - 证据：claude-code-agent-text-profile.ts:102-103 让 Agent 把 permit 的 prompt 管道输入 helper deliver；helper 从 stdin 读取（tmux-asset.ts:1074）；现场 Controller 的 Bash 读取了 28 次 `.wakeflow-active/current/demand_*/event-sourcing/commits/*.json`（其中含诊断，所以是上限），提取 envelope.portablePrompt 并与 sha256 比对；80580357 在 04:41Z 和 04:54Z 仍然从 commit 文件中提取 prompt 来投递；26b8ecc1 在 19:32 至 20:09 排查过落地识别不到的问题；hashlib/shasum 的 Bash 调用按会话计为 24/18/11/6/6/1；没有任何文字禁止读取事件文件
  - 建议：让 helper 按引用取 prompt（`deliver --window <id> --delivery <deliveryId>`），通过受支持的只读路径读取已准备的 permit 并自行核对 promptDigest，Agent 不再重打或重算；skill 明确禁止读取事件溯源文件。
- **K7** [低 / 债务] 〔已关闭｜§13.165〕 公开结果上限还是 24 MiB 的“过渡值”，它当初的前提（planRef）已经以另一种形式实现，这个上限对上下文大小起不到任何保护作用（计划阶段 8；状态：已修（§13.165 批次 0）：上限降为 4 MiB 并更新注释；按工具的预算归 Q12）
  - 说明：24 MiB 大约是 700 万 token，远超任何宿主的上下文，挡不住投影回归。注释指向的条件已经不存在，也就没人负责去降它。
  - 证据：kernel/limits.ts:17-21 的注释说 planRef 在 L1 落地后降到 4 MiB；publication-transaction.ts:18：planRef 就是原请求本身；ADR-0004:8 的落地记录已经更新；在 command-shell.ts:172 和 wakeflow-public-mcp-tool.ts:154 执行；只有 limits.test.ts:47 测试；现场最大的结果是 32,126 B
  - 建议：按各工具实测的最大值（verify、多 Demand 下的 status 等）设置按工具的预算，或者降到一个对上下文有意义的上限，并更新注释。
- **K8** [低 / 债务] 〔部分｜搁置｜层外〕 维护预览把计划步骤重复了一遍，而且经常被调用两次（计划阶段 8；状态：开放）（**2026-11-09 收敛：1.3.0 批 6**——维护预览的重复步骤）（**已做 1.3.0 批 6，§13.243**：维护预览的 `plan` 改为步骤摘要 `WakeflowMaintenancePlanSummary`——每一步出现一次，带 `boundary`（共享步或宿主步）、`stepKind` 或 `operationKind`、所有者、目标与目标现在在不在；完整的执行计划（共享预览、宿主贡献连同负载、每步的摘要与依赖）留在进程里，apply 照旧重新推导并比较 `planDigest`。Claude 宿主首次初始化的预览从 30,962 B 降到约 11,300 B。**余项**：启动意图仍同时出现在预览与 apply 的结果里（约 3.7 KB，四个窗口时）；同一个预览被调用两次是 Controller 的行为，没有处理）
  - 说明：只在 init 或 reconfigure 时发生一次，占总成本很少，但说明投影同时携带了同一份计划的内部视图和共享视图。
  - 证据：fresh-initialize 预览 32,126 B：plan.steps 10,901 B（23 步），sharedPreview 约 5.9-6.5 KB（其中 17 步重复），hostContribution 4,799 B，launchIntents 7,459 B；同一个预览发了两次，之后 apply 12,725 B（只有一个 fresh-initialize 样本）；结果从未有过预算，只有 tools/list 的 schema 做过瘦身
  - 建议：步骤列表只返回一次，并标出哪些是共享步骤、哪些是宿主步骤；launchIntents 挪到真正使用它的 apply 结果或 register inspect 里。
  - 2026-12-07（1.4.12 D0）：上面三行（说明、证据、建议）原来排在 K9 的标题之下，属于本条，移回这里。去处由维护者 2026-12-07 定。
- **K9** [中 / 成本，1.4 第三项，用户裁决 2026-11-16] 〔已关闭｜§13.266〕 流程对小任务过重：1.3.1 的 tmux 一轮里一句 README 的改动，第一遍从 `/wakeflow:next` 到评审决定 8 分 17 秒，目标自己干活约 1 分 20 秒；整条 Demand（含一次返工）Controller 调了 54 次工具，其中 status 14 次、记证据 12 次（§13.256 的会话记录）。裁定分两步：① 先把普通路径变便宜——证据批量记、单目标时任务包可从需求派生；② 再做快速 Demand：在 Controller 里一句话加一个仓库，需求、认领、任务包、准备投递合成一次预览加一次确认；限制是结构性的（一个仓库、一个实现目标、没有测试目标、不开 pod），不加改动大小的阈值；事件流与归档格式不变；**接受即归档，结束时不要用户确认（用户裁决）**；写明的要求、落地证明、结果绑定到提交、一个接受的决定这四条不变。不做事后补记。**并进第 ① 步的（用户裁决 2026-11-16："证据按引用记，同意，并进 1.4 第三项"）**：提交与 diff 的证据按引用记——git 已按内容寻址，受管证据只留 git 里没有的；这改证据合同与归档包的内容。**我另外提出、用户尚未表态的两处**：内部追加不再先预览后应用（流版本号已是前置条件）、步骤之间不重读 status（写入的结果已带下一步）。动手前要核实：任务包派生与不可改任务包、验收锚点绑定规则是否冲突；多步合成一次事务要不要动四套事务机制。状态：开放，1.4。（**读代码之后的更正，2026-11-16，见 [1.4 的方向](../reviews/2026-11-16-1.4-direction.md) 第 2、3 节**：`commit` 类证据已经只记仓库与提交号，被复制的是 Controller 手工导出的 diff；根因是 Wakeflow 不读 git——已记录的决定是允许它只读地读 git，由它核实提交并带上改动文件清单。"多步合成一次事务"做不到（Demand 根的发布固定为一次提交一个事件），快速 Demand 的形式是服务端按顺序执行现有命令的宏。归档前的用户确认不是设计里的确认点，普通 Demand 也对齐为归档后报告。一个 pod 一次只能有一个 Demand，快速 Demand 只在空闲时可用，并发粒度先出设计结论。）（**§13.266，1.4 第 4 段**：第 ② 步落地——`wakeflow_quick_demand`，服务端按顺序走发布、认领、规划、准备投递，每一步用派生的幂等键；需求的载体是由工具从一句话生成的两份最小文档，不加新的需求类型（ADR-0029 补充）；“接受即归档”做成 accept 上的 `thenComplete`，普通 Demand 也用得上。状态：已修，度量归第 6 段；余项 K14 ⑤—⑨。）

- **K10** [中 / 缺口，1.4 第 1 段的余项，§13.261；前两条按用户裁决 2026-11-17 登记] 〔部分｜1.5.0｜核心〕 提交证据只做到"核实并记下事实"，ADR-0028 写了的几处没有做：① **补丁正文不进归档**——证据里只有改动路径与补丁的摘要、字节数，产品仓库的历史被改写之后看不到正文（读取器已经能在 1 MiB 之内带回正文，没有接到发布事务里）；② **祖先判断没有接上**——状态里"已接受、未合并"仍按指针文件判断，"提交在任务基线之后"没有核对：实现任务包不记基线提交，要先在投递时记下基线；查询本身已在 runner 里并有测试；③ `commitExpectation: leave-uncommitted` 没有对照 git（同样缺基线），`commit` 期望下上报的提交已核实存在；④ 评审检查不补做观察——检查是只读工具，未核实的提交由 Controller 用 `wakeflow_record_evidence` 登记；⑤ 每次导入自动记的提交以 8 个封顶，不预检累计容量，隐私扫描拦下的提交也显示为未核实而不说明原因；⑥ 浅克隆与子模块没有样本；⑦ 带真实提交的导入没有经公共工具走一遍（场景链只改了登记证据的那张卡），也没有在真实窗口里走过（归第 6 段）。
  - 建议：①② 放进第 3 段（事件升级时任务包与结果的形状本来要动，基线提交与补丁成员一起加）；⑤ 的原因在第 3 段的阅读面里给出；⑦ 归第 6 段的现场一轮。
  - 2026-12-07（1.4.12 D0）：X33 的第二点与本条第二点是同一件，在这里跟踪。去处：1.5.0（路线图 1.5.0 的“交接处的仓库状态”）；原排的“1.4 第 N 段”已不存在。去处由维护者 2026-12-07 定。

- **K11** [中 / 缺口，1.4 第 2 段的余项，§13.263] 〔已关闭｜§13.271〕 ① **恒通过的门没有动**——Demand 级的 `append-candidates-clear` 拿写死的 0 与 0 比（`demand-verify-gates.ts`、`demand-event-sourcing-root-inventory.ts`），不可能失败；工作区级的同名门另外查游离日志，是真的。删它属于 ADR-0031 的"每一类删除先给清单、用户点头"，放进第 5 段的清单。② **规划、准备投递、记结局、重发仍要调用方给 `expectedStreamRevision`**（**已改成可选，§13.270**）——现在可以直接用上一步结果的 `next.subject.streamRevision`，但没有像导入与决定那样改成可选。③ **两个预算贴着上限**——公共工具目录 107,507 / 107,520 字节，Controller 技能渲染后 14,330 / 14,336 字节；这一段里目录预算三次被新加的字段说明顶过。之后加说明或加句子都得同步删别处；第 3 段的事件升级若要给请求加成员，先得腾地方。④ **三个度量没有量**——调用数、手写字节数、评审秒数要真实窗口里的一轮，归第 6 段。⑤ **联合解释器的边界**——只跟随本文档内的 `$ref`，只按 `const` / `enum` 成员认分支，`if` / `then` 的失败照旧报原来的第一条。⑥ **按角色的工具子集只在毫无歧义时生效**——工作目录恰好是某个窗口的执行根、配置读得出、所属的工作区说法一致；Codex 的窗口都从项目根启动，从不收窄；目录在进程启动时定一次。没有在真实窗口里看过（归第 6 段）。⑦ **桌面传输的结局文件只在查到落地时有**——`landed: false` 与 Codex 都照旧内联。⑧ **工具描述没有跟上**（**已修，§13.264**：一个工具只留一层说明）——记证据、认领、规划与实现评审决定四个工具的工具描述没有讲这一段的新做法（一次调用、窗口可不填、只凭评审单元摘要），请求 Schema 的根描述讲了；第 3 段第一批与腾目录预算一起改。
  - 建议：① 进第 5 段清单（用户 2026-11-18 同意；**已删，§13.267**——Demand 级的门与工作区级同名门里恒为零的一项都去掉了，盘点里的字段没有动）；② 在第 3 段改事件形状时一并改成可选；③ 第 3 段第一批先腾目录预算——三层说明里的根描述与 `$comment` 不再随目录发布，约 6.5 KB；用户 2026-11-18：之后预算可以酌情放宽，避免压缩导致语义问题。

- **K12** [低 / 缺口，1.4 第 3 段前一半的余项，§13.264] 〔部分｜1.5.0｜核心〕 ① **版本 2 的黄金重放语料没有补**——语料只收一次性测试工作区里真实跑出来的历史，要等第 6 段的现场一轮；版本 1 的五段经升级步骤读入有测试。② **"一份任务包承载同一窗口的多个工作项"只做了一半**——逐条锚点的结论有了，规划参考没有为多个工作项另写。③ **`outsideInstructions` 只是目标的自述**——与 Wakeflow 自己的越级观察并排显示、条数不一致时怎么提示，要等第 4 段有了观察之后。④ **升级步骤对字节是恒等的**——这套升级脚手架因此还没有真正变换过数据；它在 ADR-0031 的清单里是留是删，要把这一点算进去。⑤ **"评审决定因此更短"没有量**——合同本来就只要求至少一条独立检查，这次改的是文本；短了多少归第 6 段。
  - 2026-12-07（1.4.12 D0）：去处：1.5.0（原排的“1.4 第 N 段”已不存在）。第四点要算进 1.5.0 的退场清单，第三、五点读评审，随评审线合并；第一、二点到那时一并核对还要不要。去处由维护者 2026-12-07 定。
  - 2026-12-07（1.4.12 T0a）：“快照加尾部等于完整重放”在黄金流上穷举了（`tests/governance/demand/event-sourcing/demand-event-sourcing-snapshot-replay.test.ts`）。评审记下黄金流的宽度：没有重新武装的投递、没有续作的 Demand、没有补救授权，事件全是版本 1，69 次提交里只有一次带两个事件；补语料时一并加宽。
- **K13** [低 / 缺口，1.4 第 3 段后一半的余项，§13.265] 〔部分｜搁置｜核心〕 ① **本地的会话链接没有做**（X34）。② **页面里的仓库是标识不是名字**——归档里没有仓库的显示名，页面只从归档渲染。③ **被续接的 Demand 在历史索引里仍按它最近一次封存的归档列出**——索引只枚举 `archives/`，不知道它此刻又在进行；每个 Demand 只有最近一份归档进索引，更早的修订各自的页面留在原地。④ **刷新的代价随归档数线性增长**——每个归档读清单、身份与现有页面的标记；没有在大账本上量过，一次刷新新渲染的页数有上限（完成时 8 页，维护时 512 页）。⑤ **看板索引的语言是沿用的**——认领时那一处刷新不读配置，沿用磁盘上索引自己的语言；升级后中文工作区的英文索引在第一次维护 apply 之前会被 `board-consistency` 报 `index-stale`（更新步骤里本来就有一次对账）。⑥ **“正在等使用者的事项”不全**——只有停在使用者这里的活动 Demand 与记录为未合并的已接受分支；看板上等确认的需求包、要使用者做的宿主动作（信任目录、登录、确认卡）投影作用域看不到。⑦ **调用数量不出来**——页面给的是留下记录的步数（事件提交数），读取不留记录；真正的调用数仍要 `wf metrics transcript`。⑧ **归档时还没有结果的目标只有标识**——评审历史里没有它的任务包正文。⑨ **页面进版本库**——`history.md` 每次完成都会变，页面与归档一起由使用者提交；文本没有替使用者做这一步。⑩ **真实窗口里没有走过**——页面的可读性只在夹具的归档上看过，归第 6 段。
  - 2026-12-07（1.4.12 D0）：第一点与 X34 是同一件，在 X34 跟踪。去处由维护者 2026-12-07 定。
- **K14** [低 / 缺口，1.4 第 4 段的余项，§13.266] 〔部分｜搁置｜核心〕 ① **观察的起点是当前这份结局的落地记录**——重新武装过的投递，区间从最后一次落地算起，之前的 prompt 不计。② **观察只到导入为止**——导入之后、决定之前到达目标会话的 prompt 不在里面。③ **跨会话消息与使用者亲手输入分不开**——记录里没有这个标记，两者都算“任务包之外来的”；Controller 推的续跑短句靠 tmux 助手留下的记录按摘要认，宿主改动了文本就认不出，那一条会被算成任务包之外来的（评审者看得见，不会漏报）。④ **Codex 上落地由发送返回证明时没有起点**——报 `unobserved`；场景链里 Codex 的落地有记录，所以链上是 `observed`。⑤ **`thenPlan` 用决定事件自己的流修订去规划**——两步之间若有别的窗口先提交，规划以修订不符被拒并随结果交回，Controller 再用规划工具交一次。⑥ **`thenComplete` 成功之后原样重放会被拒**——Demand 已经归档、不再活动；文本写明此时读带 Demand 标识的 status。⑦ **快速 Demand 生成的文档是最小的**——落地文档明说没有核实任何代码事实；优先级固定 P2、测试方式固定 controller-only、只在主 pod、任务包固定要求提交；需求包的来源窗口记为 Controller 窗口。⑧ **快速 Demand 的预览不核对窗口此刻是否已登记、是否活着**——这类问题在准备投递那一步才被拒，结果停在 `prepare`，之前三步已经落账，用普通工具接着走。⑨ **`/wakeflow:quick` 只随 Claude Code 制品发货**——Codex 上没有命令面，直接说人话。⑩ **两处文本预算各放宽了一步**（用户 2026-11-18 的话）：技能行数 200 → 210，渲染后的 Controller 技能 14 → 15 KiB；公共工具目录 106,364 / 107,520 字节，没有动上限。⑪ **三个度量没有量、真实窗口里没有走过**——归第 6 段。
  - 2026-12-07（1.4.12 D0）：去处：搁置，维护者 2026-12-07 定。
  - 2026-12-07（1.4.12 D0）：第 ⑥ 点只管 `thenComplete`；“同一调用重放返回已有记录”对生命周期工具同样不成立（成功之后重放被拒，逐行复核 L10 C4，核实表 V6）。它与 L01 F5 是 Controller 技能里的同一句，随 1.4.12 E2 一并改，不另起条目。
  - 2026-12-07（1.4.12 批 E2b，提交 `80083a67`，门日志 §13.365）：那一句改了，对四个工具都成立：落地的调用返回它的记录，落地的维护应用、完成、取消与续接不返回，去读 status。成功之后重放的实情：完成不带摘要时返回被挡的预览（`already-archived:<结局>`），完成或取消带旧摘要是 `precondition-failed/plan-blocked`，取消不带摘要是 `invalid-request/plan-digest-required`，续接是 `demand-root-present`。第 ⑥ 点到此说完；本条余下各点不变。
- **K15** [低 / 缺口，1.4 第 5 段前两类的余项，§13.267] 〔开放｜1.4.14｜核心〕 ① **会话与线程标识、别处的绝对路径现在能进账本**——隐私扫描只认凭证之后，报告、需求文档与证据文件里的这些内容不再被拒，靠目标、测试与设计技能的文本约束；请求边界仍拒本机 home 与工作区根路径。ADR-0020 决定 4 的这一部分从"代码强制"变成"文本约束"，已在 ADR-0031 的执行记录里点名。要是之后现场里真有句柄写进了报告，便宜的补法是只按登记过的句柄值做精确比对（不是 UUID 形状的猜测）。② **公共结果里的 `privacyFindingCount` 对新证据恒为 0**——字段留着是为了不改公共结果的形状。③ **扫描器逐层剥终端格式至多 32 层**，更深的嵌套按 opaque 处理，凭证可能看不到；只有受管证据对 opaque 要求确认，报告与需求文档不看这个标记。④ **5c 与 5d 的第一项合在一次门里过的**，没有按"每一类单独过门"分开。⑤ 文本改动没有在真实窗口里读过。
  - 2026-12-07（1.4.12 D0）：第 ① 点：目标参考 `wakeflow-target/references/craft.md:162-164` 仍说导入扫描拒绝绝对本机路径与私有句柄，与本条记的事实相反——扫描只认凭证，home 与工作区下的路径由请求边界拒，别处的绝对路径与任何句柄都能过；目标 `SKILL.md:94-96` 说对了（逐行复核 L14 F6，核实表 V7，范围更窄）。登记过的句柄值从没被加进遮掩集合（L14 F7 的一半，核实表 V7）；注释与 ADR-0031 5c 的那句另见 U69。文字的一半按规则④去处 1.4.14，标记随之从等真实发生改为 1.4.14；按句柄值精确比对的一半仍等真实发生。
- **K16** [低 / 缺口，1.4 第 5 段 5a 的 A、B 两行的余项，§13.268] 〔部分｜搁置｜核心〕 ① **B 行净增 87 行**——保证没少、重发能续上，但不是减法；用户 2026-11-18："B 行保留，C 行按你说的分两步做"。② **旧残留不再读**（ADR-0031 决定 7）：1.3 的发布意图文件与根外的事务副本——**用户 2026-11-18 同意**，部署前的检查写进了开发计划第 5 节。③ **根外的事务目录还在布局里**（`.wakeflow-active/current/demand-publication/transactions`）——什么都不往里写了，留着是因为已有工作区里它已经存在；要去掉它得连同活动布局的检查与资源声明一起改，没有做。④ **被放弃的暂存目录没有人清**——发布被打断之后改了文档再发，是一个新的标识，原来那个暂存目录留在账本的事务目录里；创建被打断、没有标记的暂存根同样留着。它们不挡任何东西，也不在任何检查里。⑤ **认领之后被打断的创建仍然要用 `recover`**——那时需求包已经显示被认领，重发的计划在这里被挡住；拒绝参考写了这一步。⑥ **没有用真实的杀进程打断过发布与创建**，崩溃的样子是测试里摆出来的；真实进程的中断矩阵只覆盖维护（B9 的余项不变）。⑦ 守卫现在每次都列一遍活动根目录与暂存目录找标记，量级是活动 Demand 的个数，没有测过耗时。
  - 2026-12-07（1.4.12 D0）：更正：完成、取消、继续与证据的记录已有逐点崩溃测试（`tests/capabilities/demand/lifecycle-crash-recovery.load.test.ts`，§13.293）；上文说的“还没有”只对创建、规划、绑定与发布成立，同 B9。去处由维护者 2026-12-07 定。
- **K17** [低 / 缺口，1.4 第 5 段 5a 的 C 行第一步的余项，§13.269] 〔部分｜搁置｜层外〕 ① **第二步不做**（用户 2026-11-18："同意两项都不做，继续准备剩下三份清单"）——用户 2026-11-18 说继续做；读完代码之后：认出并退役"门已拿、意图未发布"残留的 188 行去不掉，能去掉的只有对账第一份计划这层包装；"下一次维护自己收掉"会让刚确认的计划过期，除非改核心布局检查的摘要（守着首次初始化的模块）；这种状态现场零次，现有出口已在杀进程矩阵里逐点验证。详见 §13.269。② **意图文件每做完一步整份改写一次**——它带着期望配置与预览，上限 2 MiB；十几步的维护多出十几次带同步的写入，没有测过耗时。③ **写者戳读不出与没有戳不再分得开**——此前读日志，读不出报 unavailable；现在只读意图里的戳，读不出当作没有。④ **1.3 的维护残留**：意图读不进来（缺计数），带戳的报另一版制品并说出那一版，不带戳的报 `intent`；检查点日志文件归为 `unknown`。这属于"旧残留不再读"，用户 2026-11-18 已同意。⑤ **"下一步还没开始、目标却已经变了"不再与"下一步做了一半"分开**——恢复对计数指着的那一步两种状态都接受。⑥ 没有在真实窗口里走过一次被打断的维护；真实进程的中断矩阵在门里。
  - 2026-12-07（1.4.12 D0）：去处：搁置，维护者 2026-12-07 定。
- **K18** [中 / 度量，1.4 第 6 段 tmux 一轮的余项，§13.271] 〔开放｜1.5.0｜核心〕 ① **普通 Demand 的手写字节没有到 3,500**——改文本之后每目标约 5,000（任务包约 2,300、每个决定约 1,900），基线 6,684；快速 Demand 2,233。任务包的字段多（目标、已确认的上下文、边界三段、完成预期、锚点的三句话），决定按锚点各写方法与观察；再往下降要动字段本身，不是文本能做到的。② **Controller 仍把自己的核对输出记成证据**，每条 Demand 一到三条；文本已写"只在提交记录装不下时才记"，代码改动的隔离运行输出它仍然记。③ **宿主的工具延迟加载**让一条 Demand 多出三四次工具查找，不在 Wakeflow 手里。④ 现场没有走到的：`thenPlan`、完成不带摘要时门不过的分支、blocked 与 escalate、Test 投递、pod、取消、rearm。⑤ 度量只有五条 Demand、一个使用者、任务偏小。（**1.4.3，§13.285**：字段减法的做法——任务包只留目标与验收标准必填、决定里成立的标准只指向证据——写在[三份设计结论](../reviews/2026-11-25-1.4.3-design-conclusions.md)第 1 节；**用户 2026-11-25 同意，单独成一版**）
  - 2026-12-07（1.4.12 D0）：去处：1.5.1。原写的“单独成一版”已不存在；路线图 2026-12-07 的移动表一把“按使用记录删减”从 1.5.0 移到 1.5.1，字段减法随它；1.5.0 里写下的没有一项做这件事。
  - 2026-12-13（1.4.13 的计划第 1 节，使用者同日裁决）：去处由 1.5.1 改为 1.5.0。路线 2026-12-08 的移动表二把“按使用记录删减”定为写 1.5.0 的计划时看使用记录够不够再定，字段减法随它；上一行的 1.5.1 是那之前的话。
- **K19** [中 / 已关闭] 〔已关闭｜§13.318〕 新幂等键的查找把整条事件流读两遍，一次追加因此随流的长度变慢（2026-11-29，L28 的测量）
  - 事实：键不在索引里（新键总是不在）时，按键找提交的查找退回去把每个提交读一遍、解析一遍；追加外壳与命令处理器各查一次。30 到 35 个提交的流上这是一次追加约 100 毫秒里的 45–55 毫秒，线性增长。这个退路从 L0 就在，ADR-0005 的目标“一次写命令只读一次事件流”对新键没有成立过，§13.71 的退出表把它记成了已达成。
  - 状态：已关闭（2026-11-29，`dbbb9121`，§13.318）。索引能被证明属于这条流、且不超前于调用方加载的聚合时（流标识相同、头部摘要相同；索引落后时它之后的第一个提交接在索引的头上、聚合那个序号上的提交摘要与聚合的相同），键不在索引里就是没有绑定，只读索引之后的提交；别的情形照旧读整条流。追加外壳把“查到这个序号为止没有绑定”交给处理器，处理器只在自己的聚合不同时再查。动手之前钉住的回答没有变：已提交的命令在十二种索引状态下重发都认得出，同一个键配另一个请求照旧拒绝。35 个提交的流上一次追加打开的提交文档从 74 份变成 4 份。
  - 测量（用过的流的副本，30 至 35 个提交，带 fsync，机器不空闲）：一次追加从约 100–120 毫秒到约 50–60 毫秒。“低于 50 毫秒”在忙碌的机器上还不能算达到；余下约 7 毫秒是处理器的第二次加载。空闲的机器与长于 36 个提交的流没有量。
  - 余项：索引被手工改掉一个键时，按键的查找认不出那条已提交的命令（追加时提交标识的唯一性仍挡住第二次提交）；按提交标识的查找有同样的“没找到就读整条流”，只在修订过期时走到，没有动。
  - 2026-12-07（1.4.12 D0）：余项是手改记录的情形，按路线图第 3 节的规则只登记，不排期。
- **K20** [低 / 成本] 〔开放｜搁置｜核心〕 一次调用里重复的重放与解析（2026-11-29，L28 的测量）
  - 事实：① `wakeflow_record_evidence` 一次调用把事件流完整重放 6 次（四次审计、两次目标结果历史的审计），约 1.45 秒里的 0.6 秒；② 每个重放的事件有 6 次信封解析、2 次编解码、约 3 次状态摘要，JSON 的准入与拷贝占重放 CPU 的 46%，没有出错也先拼好的错误路径字符串占 13.7%；③ 准备阶段把每个新事件演进两次，决定器再探一次。L27 去掉其中一部分（编解码器的再拷贝、演进时的事件解析）。
  - 2026-11-29（§13.315）：生命周期的三个操作现在在切片里把项目页刷新一次（删日志之前），外壳返回时再刷新一次；第二次不写盘，但要再观察一遍工作区。
  - 状态：未开始。只量过 `wakeflow_record_evidence` 一个完整的工具调用；别的追加类工具没有端到端量过。
  - 2026-12-07（1.4.12 D0）：去处：搁置，维护者 2026-12-07 定。
- **K21** [中 / 缺口，使用者 2026-11-29："把窗口更换做成能力，由 agent 来推荐使用"] 〔开放｜1.5.0 之后｜执行组〕 更换窗口的机制在，推荐不在：没有信号、没有步骤、没有交接
  - 事实（只读的对照研究，`.build/research/reports/2026-11-29-usage/legacy-surface-and-window-rotation.md`，没有在宿主上跑过任何东西）：① 旧版（0.9.6）有 `wakeflow_replace_windows` 与 `/wakeflow:windows <窗口> replace`，README 与两个技能把它推荐给"过重或陈旧的窗口"；它没有信号、没有交接，文字里许诺的"替换意图"代码从未返回。② 今天 `wakeflow_register_window_binding` 的 `replace` 更好（`inspect` 给出启动指令，新会话要有 hook 记录为证，持有工作认领时拒绝），但推荐只剩 Controller 技能里两句话（K1 的指引），没有步骤，别的角色没有任何文字；命令与治理技能在 §13.99 的 D1、D2 被并掉时，这条推荐跟着没了，没有哪条裁决说过要去掉它。③ 绑定会话的每次压缩都已经记下（`session-start` 的 `startSource: "compact"`，1.3.0 起），status 不显示；处理过的提示数、落地的投递数、绑定至今的时间在同一批记录里。上下文占用不在任何 hook 里。④ 今天换一个窗口：tmux 5 次调用；desktop 6 至 7 次调用加一次授权；Controller 换自己，两种传输都没有写下来的步骤（"随时可以换一个新的 Controller 会话"没有说新会话怎么接过绑定）。⑤ 启动参数漂移（`launchIntent: drifted`）在文字里没有被允许的补救："不要为它重新绑定"。
  - 测量（13 个一次性测试工作区，保留期内 2,082 条记录、365 个会话，只取计数）：Controller 会话占 291 次提示里的 195 次、4 次压缩里的 3 次；产品与 Test 会话没有一次压缩，30 天内最多 9 次提示。正式工作区没有量。
  - 状态：计划已写（[窗口更换计划](../reviews/2026-11-29-window-rotation-plan.md)）。使用者 2026-11-29：暂时不进 1.4.6；另两项裁决待答。按 [后续版本计划](../reviews/2026-11-30-next-versions-plan.md) 排在 1.5.0。与 K1 的关系：Q10（2026-10-18，不强制轮换）不变，这一条是把指引变成 status 里的事实、覆盖每个角色、给出步骤。
  - 2026-12-07（1.4.12 D0）：更正（第四点）：tmux 上 Controller 原地重启自己有写下的步骤（`windows-and-pods.md`）；换到一个新对话（轮换）仍没有步骤，那是 1.5.0 的轮换要做的。
  - 2026-12-08（讨论；使用者："记录下来吧，等 1.5.0 之后我们测试一下再决定"）：常驻与临时怎么分没有裁决，1.5.0 之后在真实使用里量过再定；本条的去处不因这次讨论改。讨论里的看法：① 常驻窗口的价值在地址（投递之前身份已定并有证明）、宿主一侧只做一次的准备、使用者知道去哪里看、不必每次开窗口再登记，不在上下文；窗口留着，会话可以清。② 按角色：Controller 与 Design 常驻，会话随时可清（K1 的指引）；产品窗口在一个 Demand 之内不清（返工要回到写它的会话，投递在途时清空会丢完成记录，H41），相邻的 Demand 动同一块代码且紧接着做就留，换了一块、隔了很久或已经压缩过就清；测试窗口常驻（留下的是环境知识，独立性靠冻结的合同与逐步的证据）；以后若有独立评审，用临时会话。③ 每个 Demand 一个 worktree pod 不作缺省：Design 的工作在 Demand 之前，Controller 看的是整个看板，小需求承受不起每次建检出、开窗口、合并；并行或改动大时才用。要量的：同一个仓库连续两个 Demand，清与不清各做一次，比读取次数与上下文大小；正式工作区上产品与 Test 会话的压缩次数与提示数（上面的测量只有测试工作区，那里这两类会话没有压缩过）；两种传输上清空或换会话这一步由谁做；新的 worktree 目录是否逐个要使用者确认信任。
  - 2026-12-08（裁决，[路线图](../reviews/2026-12-05-roadmap-after-1.4.11.md)第 8 节；晚于上一条注记）：整条挪到 1.5.0 之后，真实使用里量过再定建什么。1.5.0 不建机制、信号与阈值，统一窗口那个过程时给它留位置。Controller 换到一个新对话没有成文步骤的那一小块：真实使用里先碰到就提前。更换计划第 6 节待答的两项跟着等。
  - 2026-12-12（1.4.12 W 的读数，§13.381）：tmux 一轮 3 小时 10 分、16 行里，主 Controller 压缩了三次上下文（开始之后 33 分、1 小时 44 分、2 小时 15 分），pod 的 Controller 在 41 分钟里压缩了一次；产品、Design 与 Test 的会话没有压缩。只是读数，去处不变。
- **K22** [低 / 余项] 〔部分｜等真实发生｜层外〕 使用记录已做（1.4.6 第 6 批，ADR-0034）；它不回答的几件事（2026-11-29）
  - 已做：公共入口每次调用往 `hosts/<host>/observations/usage/` 的月文件追加一行，`wf metrics usage` 读出报告；每个 Demand 的等待（10 分钟与 1 小时以上的空档占耗时的比例、空档之后是哪个角色先动）与单个 Demand 的时间线（`--timeline`）是为观察第一条真实的跨仓库 Demand 加的。一次记录的中位耗时 0.24 毫秒；工具目录的字节没有变。
  - 余项：① `dropped` 按进程计，不按工作区计；② 带着工作区不认识的 Demand 标识的调用，在报告里是一行状态为 `unknown` 的 Demand；③ Codex 上认不出窗口角色，每个窗口都记成 Controller；④ 决定与交付时间只从归档里来，还开着的 Demand 只有调用这一面的数字；⑤ 只读的工具与预览在窗口启动之后也会追加一行，整棵树“零写入”的检查因此要跳过这个目录（场景链的快照清单已改）；⑥ 真实宿主会话、真实的调用量都还没有量过，第一份真实数字等正式工作区的第一条 Demand。
  - 2026-12-13（1.4.13 的计划第 1 节，使用者同日裁决）：去处由“1.5.0 之后”改为“等真实发生”。第 ⑥ 点等头几条真实 Demand（路线 2026-12-08 的移动表二）；①至⑤ 是使用记录的限度，没有自己的排期，1.5.0 之后再看。
- **K23** [中 / 缺口，1.4.6 上第一条真实 Demand 的观察，2026-11-30] 〔部分｜等真实发生｜核心〕 没有人在动手之前量过原样的代码：验收写"全部通过"，主分支本来就有红的测试
  - 事实：正式工作区的那条 Demand（五个仓库，6 个目标，1 小时 29 分，59 次调用、0 次拒绝）里，两次停下来等使用者与三个没有一次通过的结果都出自这一个原因；2026-11-09 同类的那条也卡在同一类问题上。目标窗口如实上报、没有改测试，Controller 自己核验并留了证据，评审因此占全程约三分之一。三份技能里没有"基线"这个词。
  - 状态：排在 1.4.7 第 2 批，以文字为主（Design 把检查类的验收写成相对基线、基线没量过就写没量过；目标改之前先量、改完用同样的命令再量、报告里写出两次失败的是哪几条；Controller 按这一对结果判断而不默认重跑），需求包里加"可由 Controller 直接决定的事项"这一可选章节。设计时改掉了"开头先跑一轮基线"：基线由每个目标在自己的任务里量，理由见计划第 4 节的修正。结构化的做法（检查命令由助手执行并落成证据）排在 1.4.9，看数字再定。计划见 [后续版本计划](../reviews/2026-11-30-next-versions-plan.md)。
  - 2026-12-07（1.4.12 D0）：部分。文字的一半已做（1.4.7 第 2 批，§13.324）。结构化的一半（检查命令由助手执行并落成证据）原排 1.4.9，没有做；去处：1.5.1，路线图 2026-12-07 的移动表一把“检查结果成为观察到的证据”移到“1.5.1 起再排”。
  - 2026-12-13（1.4.13 的计划第 1 节，使用者同日裁决）：去处由 1.5.1 改为“等真实发生”。路线 2026-12-08 的移动表二把“检查结果成为观察到的证据”放回“等真实 Demand 上的读数”；上一行的 1.5.1 是那之前的话。
- **K24** [中 / 缺口，使用者 2026-11-30 同意排进后续计划] 〔已关闭｜§13.327〕 使用者的裁定没有地方沉淀，同一类问题会被问第二次
  - 事实：2026-11-30 那条 Demand 能用上三条此前的裁定（既有失败按"无新增"算、两条不稳定的性能测试接受替代证据、哪两个仓库不能同时跑），靠的是宿主记忆里碰巧留下的笔记，不是 Wakeflow 的任何记录。1.4.7 的"可由 Controller 直接决定的事项"是每个需求写一份，下一个需求要重新写。
  - 状态：排在 1.4.8，设计已确认（[1.4.8 设计](../reviews/2026-11-30-1.4.8-design.md) 第 3、6 节，使用者 2026-11-30）。不做工作区级的先例存储：使用者的回答进记录（搁置那条路今天什么都没记，补两个可选成员），归档页列出问过什么、答了什么；长期约定存进工作区的指令文件（受管块之外，每个窗口本来就读），Controller 只在使用者回答过问题的 Demand 收尾时问一次其中有没有以后都照此办的。衡量不变：同一类问题被问第二次的次数。
  - 2026-12-07（1.4.12 D0）：已关闭（§13.327）。按 1.4.8 的设计做完，见 §13.327 至 §13.329；上面的“排在 1.4.8”是当时的话。设计里的衡量（同一类问题被问第二次的次数）今天没有工具算：`tooling/metrics/usage-metrics.ts` 只数搁置给使用者的问题。
- **K25** [低 / 做法，使用者 2026-11-30 同意] 〔已关闭｜§13.331〕 属于"补丁"的机制没有写明什么时候可以删
  - 事实：窗口与传输这一层、技能里的流程文字，是替还不够强的模型与宿主做的事；宿主一升级就可能多余（2026-11-30 那条 Demand 里并行派发与自动推进没有任何文字教它）。今天没有一处写着"哪项能力出现之后这段可以删"，技能文字只增不减。
  - 状态：1.4.8 起，设计已确认（[1.4.8 设计](../reviews/2026-11-30-1.4.8-design.md) 第 7 节，使用者 2026-11-30）：一张带入口模块链接的表，每行写退场条件与怎么查；每个版本收尾时读宿主的发布说明对照一遍，结论记进当版的 gate-log。"技能文字定期试删"不做：现场的标准 Demand 走不到少见路径的文字，要等真实模型评测那条线。**表已建（1.4.8）**：[退场条件](./retirement-conditions.md)，十二行补丁类的机制各带条件与查法（含 1.4.8 自己留下的两处文字约定），另列不按补丁处理的三项；交接检查核对表里的链接。剩下的是做法：从 1.4.8 的收尾起每版对照一次宿主的发布说明。
  - 2026-12-07（1.4.12 D0）：退场条件表的补丁表多了一行（D0 第 2 部分执行裁决 7）：任务计划过目的开关 `taskPlanReview: user`（`src/capabilities/tasking/decide.ts` 的 `derivePlanReview`），真实 Demand 要它时给入口（最早 1.5.1），按使用记录删减时仍没人要就删；删除的那一半使用者 2026-12-07 确认。
- **K26** [低 / 观察，1.4.7 的 tmux 一轮，§13.325] 〔部分｜1.4.14｜宿主会话层〕 宿主的项目记忆里可以留下关于 Wakeflow 流程的笔记，插件更新之后它可能与新的文字相左
  - 事实：现场里 Controller 遇到"持有认领的窗口被清空"，当时的版本没有它自己能走的路，它让使用者手动恢复，事后把这个做法写进了宿主的项目记忆。修复之后的版本要它自己恢复；那条笔记若还在，下一个会话会先读到旧做法。这一次是执行者把笔记移出了测试工作区的记忆，更新后的 Controller 也自己说出了"那是旧版本下的做法"。
  - 状态：未开始，没有机制。K24 的设计（长期约定写进工作区指令文件）同样要面对这一点：约定是使用者的，流程是 Wakeflow 的，后者不该进记忆。可以先在文字里说一句：不要把 Wakeflow 的流程写进记忆，流程以当前的技能与参考为准。
  - 2026-12-06：1.4.8 起文字里有一句（`review-and-completion.md`，第 12 步那一段：Wakeflow 自己的做法不进宿主的记忆），但 Controller 只在收尾几步才读那份参考。1.4.11 的 tmux 一轮里被驱动的 Controller 往测试工作区的项目记忆里写了五六次，留下两条新记忆（“现场测试里先跑、再报告拒绝”，以及一条关于权限确认的观察）；走查之前维护者把这两条移开并留了备份，走查里没有窗口再写。把那一句挪进技能主文件要放宽一步预算，与“用使用者的语言”那句一起放在 1.4.12 的文字批次。现场一轮的做法：开始之前记下测试工作区项目记忆的清单，结束之后比对。
  - 2026-12-07（1.4.12 D0）：部分。文字的一句已在 1.4.8 加进 `review-and-completion.md`。余下的是把它挪进技能主文件，要放宽一步预算（Controller 技能的源文件正好在 220 行的上限上）；去处：1.4.14，路线图 2026-12-07 的移动表二把“Controller 技能源文件到了 220 行上限的那一处”放进合并后的 1.4.14。
- **K27** [低 / 缺口，1.4.8 第 1 批的余项] 〔开放｜等真实发生｜核心〕 `delegatedItems` 只认 Demand 的源需求
  - 事实：评审决定的 `delegatedItems` 点名的 `cd-N` 按源需求里"可由 Controller 直接决定的事项"一节核对（`readDemandDelegatedItems`，`src/governance/demand/demand-acceptance-coverage.ts`）。并入的 supplement 包各自从 `cd-1` 编号，而验收条目的标签写法 `<requirementId>/ac-N` 搬不过来：请求 Schema 里凡是带 UUID 的模式都必须恰好是 `<前缀>_<uuid>`，一个字符串里放不下"哪个包的哪一条"。现状：依 supplement 包里的一项做的决定不能写进字段——写了会按源需求的同号条目核对，源需求没有那一号时被拒绝，有同号条目时会被当成那一条——照 1.4.7 的写法把条目写在理由里。
  - 修法（加法，不需要迁移）：`delegatedItems` 的元素在字符串之外再收 `{recordDigest, itemId}`，与任务包的 `requirementRef` 同形；读取器按记录摘要认包。触发条件：出现第一条依 supplement 包的条目做决定的真实 Demand。
  - 同一批记下、没有改的三处：返工的改正项不带检查点名的验收锚点（投递信封与提示的字节因此不变）；测试评审决定没有 `delegatedItems`（测试的接受不能接受没通过的步骤，那里没有读它的人）；带新成员的决定记录 1.4.7 及更早的制品读不了（记录 Schema 是封闭的，verify 的 `artifact-older-than-stream` 已经点名这种情形）。
  - 状态：开放。
  - 2026-12-07（1.4.12 D0）：逐行复核 L05 G2（核实表 V4 正文，范围更窄）：写在 `landing.md` 里的 `cd-N` 也进了使用者确认的摘要（`summaryOf` 取两份文档），却同样不计数——`delegatedItems` 只按源 `requirement.md` 核对；参考让 Design 把这一节写进 `requirement.md`，要 Design 写错地方才出现。
- **K28** [中 / 缺口，使用者 2026-11-30 同意排进计划] 〔已关闭｜§13.328〕 每条 Demand 看的数里没有一个说明质量有没有掉
  - 事实：记分牌的四个数（等使用者的次数、一次通过的目标、评审的中位时间、发布到归档）都是速度与停顿。1.4.7 到 1.4.9 做的都是省力——Controller 不默认重跑检查、少停下来问——省下来的如果换成了事后才发现的缺陷，就不是省。Wakeflow 里对应"事后才发现"的事实是：一条 Demand 归档之后因为查实的缺陷被重新打开，或者另开了一条修缺陷的需求。
  - 状态：排在 1.4.8 第 5 批（数据从账本或使用记录好读的话），否则 1.4.9。同一来源的另两件——每个仓库一份由使用者写的 `REVIEW.md`、[评测用例清单](./evaluation-cases.md)——见[后续版本计划](../reviews/2026-11-30-next-versions-plan.md)第 6.2 节。
  - 2026-12-07（1.4.12 D0）：已关闭（§13.328）。质量护栏的数在 `tooling/metrics/usage-metrics.ts`：归档之后查实的缺陷，即以 `verified-bug` 重开的 Demand 加类型为 `bug` 的新需求。
- **K29** [中 / 设计] 〔已关闭｜§13.381〕 `next` 从不点名"给第二个及以后的目标做计划"，同一种前沿在多个目标之间按目标标识排序（2026-12-02，`wf metrics next` 在 54 份测试归档上的第一次读数）
  - 事实：688 次提交里，Controller 做了 `next` 点名的那一件 59%，记证据等不对应前沿的 32%，推进了另一个开着的前沿 6%，没有任何前沿叫它做的 2%。最后一类 16 次里 12 次是给第二个及以后的目标做计划——路线只在 Demand 还没有实现目标时点名计划；"另一个前沿"41 次里 19 次是同一种前沿、另一个目标，因为前沿按目标标识排序，Controller 按自己的次序做。另有 2 次在"发送前被拒"之后没有按路线重发，而是重新准备了一份信封。
  - 排期：这是"`next` 要不要多给事实（可做的集合、次数、年龄）"那个问题的第一批数据。先在真实归档上再读一遍，1.4.11 排期时定；这一版不改路线。
  - 2026-12-02：用 `wf metrics next` 在真实台账上读了一次（一条已归档的 Demand、6 个目标、分类了 47 次提交）：26 次做的是 `next` 点名的那一件，5 次是"没有任何前沿叫它做"，这 5 次里 4 次是在做任务规划，而 `next` 点名的是完成或被搁置的评审。样本只有一条 Demand，测试归档里的模式在它上面重现；读数支持 1.4.12 改路线：还有验收条目没被任何已规划的任务包覆盖时，`next` 继续点名规划。
  - 2026-12-07（1.4.12 D0）：去处：1.4.12 N1（路线图第 4 节）。排序的一半（同一种前沿按目标标识排）随 N2 的“目标按规划次序”。
  - 2026-12-07（1.4.12 批 N1，提交 `fc362a57`，门日志 §13.363）：计划的那一半做了。路线从已有事实投出规划缺口——非 research、实现规划仍被接纳（与聚合的规划转换同一条判定）、验收全集（源需求加并入的 supplement）里还有条目没有被未取代的实现包锚到时，列出 `implementation-task-planning` 并带 `uncovered`（至多 20 个标签，按全集顺序，`ac-N` 或 `<requirementId>/ac-N`）；它在实现规划被接纳的每个状态里都列出（`wakeflow_status` 看得见），排在目标前沿之后，controller-only 全部接受之后取代完成前的门，真实环境列在测试规划之前。`next` 的规则只写在内核投影一处：能动的目标前沿里先取 Controller 的，没有就取第一个能动的；缺口属于整个 Demand，只在没有目标前沿时被选中（还没有目标，或目标都已接受、取代）；处置只按目标前沿算，空集不算全被挡住。包依赖了被取代目标时投递规划带 `dependency-superseded` 阻塞项（点名取代它的目标）。规划事实因带原因的错误读不出时，路由不带它们建（这一批之前的路由），`next` 是表里新的一行 `planning-facts-unreadable`（Controller，去 `wakeflow_verify`），阻塞项带原因：已经落下的提交照样报出，`wakeflow_status` 照样给出这个 Demand 并把这一步列进动作，页面照常刷新。没有新记录、事件、状态成员或持久化事实，完成后的路线与它的摘要不动（测试钉住基线值）。`wf metrics next` 加 `--since`、取代规划算推进被取代目标的前沿、`nextPastGap`；lab 的 judgment 归档上 named 13、other-frontier 0、not-called-for 0（基线 12 / 0 / 1）。
    - 收获：最后一个目标被接受之后，有没锚到的条目时 `next` 是规划，不再是会被覆盖门拒绝的完成。
    - 放弃的（评审之后维护者定）：第一个仓库的目标还在窗口里时，即便第二个仓库现在就能规划，`next` 也等那个窗口；缺口只列出，不被选中。路由说不出一个没锚到的条目属于哪个仓库，在那个目标的仓库里规划会被拒（`lineage-replacement-required`，在途时 `lineage-target-in-flight`），能被接纳的取代则是把一个只差做完的目标换掉。要安全地选它，需要一条声明出来的事实（条目属于哪个仓库，或“在这里续接”），本版不加，待议，1.5.0 之后看真实使用再定；参考文字允许 Controller 照文字去规划第二个仓库。
    - 剩下：同一种前沿按规划次序排（标题的后一半）与普通的依赖等待归 N2，本条随 N2 关闭；在测试工作区的真实台账上用 `--since` 重放一次、现场看一个 Controller 会话读到 `uncovered` 与 `planning-facts-unreadable` 时怎么做，在 W 批；候选两条，等真实发生：只剩一个依赖了被取代目标的包时路由是 blocked、`next` 不带工具（出路在阻塞项与参考里，改法是那时点名规划，动内核的规则）；度量工具自己组路由，读不出规划事实的归档上重放不出运行时给的 `next`。
  - 2026-12-07（1.4.12 批 N2，提交 `4f504598`，门日志 §13.369）：排序的一半做了，连同路线图第 8 节裁决第 3 项的 d。
    - 目标前沿按规划的先后排（已规划事件在审计里的次序，归档页的编号读同一份），跨种类，阻塞项读同一个次序；`next` 取其中第一个 Controller 自己能动的（N1 的规则），没有才取第一个能动的；规划事实读不出而包读得出时次序照旧。
    - 依赖还没被接受的投递规划带点名依赖的 `dependency-pending`（与 `prepare_delivery` 的拒绝是同一条判定，`next` 跳过它，依赖被接受之后消失）；被取代的依赖仍是 N1 的 `dependency-superseded`。
    - 上报只停它自己那条线。等回答时仍要等的：正在等回答的那次上报的来源目标自己的投递（阶段拒绝 `target-phase:escalated`；1.4.12 之前的 rework 刹车把它留在 `rework-requested` 时按标识拒绝）与它的再决定（`awaiting-decision`）、依赖它的目标的投递（`dependency-pending`）、取代它或依赖它的规划、测试规划、完成（`awaiting-decision`）、第二次上报（`decision-rejected`，评审检查此时不再提供 `escalate`）。别的目标照常规划、准备投递、重发、记结局、导入、评审；早先上报过、已经得到回答的目标照常再决定。准备与 rearm 对整个 Demand 的守卫（聚合与预览）去掉了，重放只放宽不收紧：1.4.12 写下的、上报期间有准备或 rearm 的历史，1.4.11 读不了。
    - 等回答时路由在使用者的决定之后列出别的开着的目标的前沿与阻塞项（0 级测试把这份清单钉在阶段表上），规划缺口排最后；`next` 先取 Controller 的一步，决定一直列在第一个；status 的动作在这个 Demand 的这一步之后紧跟着使用者欠的回答（`decision-required`，`wakeflow_continue_demand`）。
    - 没有新记录、事件、状态成员或持久的事实；完成后的路线与摘要逐字节不变；status 结果的 Schema 多一种阻塞项与两句说明。
    - 没有做：活动页的目标仍按标识排——页面的事实来自聚合，`ObservedDemand` 不带规划的先后；要按规划排，观察得多读一份已规划事件（或把路由的次序带进页面事实），不是换一个排序键，候选，与页面的条目（K13、X34）一起看。真实台账上“同一种前沿、另一个目标”那一类要在下一次真实读数上看；lab 归档的 `wf metrics next` 读数这一遍没有重读。
    - 状态：N1 与 N2 合起来交付了标题的两半；剩下的都在 W 批（测试工作区的真实台账上用 `--since` 重放一次，现场看 Controller 读到 `uncovered`、`planning-facts-unreadable` 与等回答时别的目标照常推进时怎么做），标记改为部分、1.4.12 W，W 之后关闭。
  - 2026-12-08（1.4.12 E2a，§13.373）：归档之后 `next` 是没有，不再点名续接；`demand-continuation` 的表键留着读旧的用量行，自 1.4.12 起没有产出者，删掉它会改变历史的遵从读数，要一次裁决。
  - 2026-12-12（1.4.12 W，§13.381）：在测试工作区的真实台账上重放了两次（`wf metrics next --since`，读这一版的制品）。tmux 一轮的 12 个 Demand、111 次提交：照 `next` 点名做的 86 次（77%），推进另一个开着的前沿 5 次，不对应前沿 19 次（证据 14、取消 3、回答上报 2），没有什么要求它的 1 次；“规划缺口开着而 next 是完成或测试规划”0 次；用量行上带着当时展示的 next 的 70 步里有 2 步与重放不同，都在窗口被换掉之后重发的那两行（展示的那一个读到了绑定已被替换，重放只读台账）。走查的 1 个 Demand、26 次提交：点名的 16 次，不对应前沿 10 次（证据 9、回答上报 1），展示的 25 步与重放全同。现场：跨仓库规划的那一行里 Controller 读到缺口并在等回答时照常推进别的目标（驱动者陈述为是）；走查里认领的结果不带 `uncovered`，Controller 说明这是从“还没有任务”推出来的，并逐条列了四条标准。`planning-facts-unreadable` 没有在现场造出来，由测试覆盖。
- **K30** [中 / 成本，使用者 2026-12-06 裁决] 〔已关闭｜§13.381〕 Controller 窗口的默认推理强度是 `max`，每一轮因此慢（2026-12-06，1.4.11 的 tmux 一轮）
  - 事实：Claude Code 宿主的启动模板里 Controller 是 `max`、其余角色是 `xhigh`（`src/hosts/claude-code/wakeflow-workspace-host-resource-profile.ts` 的 `controllerEffort` 与 `defaultEffort`，两处；配置的 `reasoningEffortByRole` 可以按角色或用 `default` 覆盖）。这一轮没有覆盖它。
  - 测量（驱动者的记录，一轮 185 分钟）：74% 在等被驱动的窗口跑完一轮，25% 是驱动者自己思考，读写 tmux 窗格不到 1 分钟。Controller 的一轮：重开一个窗口 1 至 2 分钟，带配置修改与原地重启的 4 至 5 分钟，只看一次状态 2 分多钟；一个窗口操作依次调用状态、看窗格、检查、助手、登记、标记、再检查，每一步是一次模型往返。没有量过：同样的操作在 `xhigh` 上要多久。
  - 裁决（使用者 2026-12-06）：默认值降到 `xhigh`，排在 1.4.12 开头；那一版的现场一轮量一次 Controller 每轮耗时的变化。验证用的窗口与驱动 agent 用 `high`，哪里都不再用 `max`（做法，不是产品改动）。
  - 另一半（没有裁决，归层级文档）：一个窗口操作的步数。把固定次序的几步合成一次调用属于“会话那一层做轻”，在 1.4.12 的层级与责任文档里定。
  - 状态：开放，1.4.12 开头（与 D0 同批或紧随其后）；改模板要重建制品，已登记的窗口在下一次由 Wakeflow 启动时才用新值。
  - 2026-12-07（1.4.12 D0）：另一半（一个窗口操作的步数）已由 ADR-0035 的裁决第 2 项定下：先量，1.4.12 的现场一轮在 Controller 改成 `xhigh` 之后量每一步的耗时；合并相邻的步骤与改动次序登记为候选，见 K32、K33，按量出的数排。
  - 2026-12-07（1.4.12 第 K30 批，提交 `bc7fc174`，重建 `861919b6`，§13.357）：做了：两种传输的启动模板里 Controller 缺省改为 xhigh（配置仍可选 max，有测试钉住），文字只有能力组 2 的现状一句；部署后 status 对每个已登记的 Claude Code 窗口报 launchIntent drifted（Controller 列出 effort，其余空表，只报不处理），已登记的窗口在下一次由 Wakeflow 启动时用 xhigh，使用者在会话里自己选的 max 在 tmux 上照带；每轮耗时的变化待 W 批现场一轮量。
  - 2026-12-12（1.4.12 W，§13.381）：量了，窗口都开在 `high` 上（验证的规矩），缺省的 `xhigh` 没有在现场量。用驱动者的秒表（与上面同一种量法）：更新那一轮（改配置、原地重启）4 分 26 秒（上一版 4 至 5 分钟），接回一个窗口 1 分 15 秒（上一版重开一个窗口 1 至 2 分钟），接回两个 1 分 39 秒，新开六个 2 分 57 秒；走查里的十轮在 1 分 02 秒到 2 分 50 秒之间。步数多的轮次没有明显变短。从两个 Controller 会话的记录里量（615 次工具调用、100 轮）：两次调用之间模型的时间中位数 3.3 秒，调用本身 1 至 6 秒，一轮中位数 36 秒、九成在 89 秒以内；只带一次状态调用的三轮是 6、8、17 秒（上一版只看一次状态 2 分多钟）。结论：强度降下来之后，短的轮次快了，长的轮次由步数决定；步数的两个候选见 K32（搁置）与 K33。真实使用里窗口走缺省，读数从用量记录里读。逐步的表在[工作笔记](../reviews/2026-12-07-1.4.12-working-notes/w-tmux-steps-codex.md)。
- **K31** [中 / 缺口，使用者 2026-12-06 同意登记] 〔部分｜1.5.0｜核心〕 评审与归档时看不到每个目标的过程：花了多久、卡在哪，只有维护者工具算得出（2026-12-06）
  - 事实：记录里都有，都带时刻——落地与一轮结束的 hook 记录、导入与决定的事件、每次工具调用的用量行连同拒绝原因、助手的推送记录、权限确认的通知。评审检查的结果给的是质量一侧（逐步证据、合成判决、任务包之外的 prompt 数），时间与摩擦一侧没有。测试步骤的耗时写在观察的文字里，结果的 Schema 没有这个字段。`wf metrics` 的几条命令从归档与用量读数，但它是开发工具，不进制品，使用者与 Controller 都看不到。
  - 由来：1.4.11 的 tmux 一轮 3 小时多，同一个原因反复挡路，是事后用临时脚本从驱动者的记录里量出来的；宿主对子 agent 只交回它自己的总结与一行用量（token、调用次数、总时长）。
  - 方向（没有设计）：① 评审检查的结果里加一段从已有记录推导的过程摘要，不加状态：落地到导入的时长、其中停在权限确认上的时长、被推的次数、被拒的次数、第几次尝试；归档页同样给出。② 跨 Demand 的基线：历史页按 Demand 列出耗时，与 K28 的质量数并排，标出异常的。未核实：hook 记录 30 天后修剪，推导出的数要不要在归档时固定进归档；用量行不带窗口，按目标归属只能靠时间段。
  - 开发过程自己的一半：读子 agent 的记录出一张时间去向表（它自己的思考、等待、工具），做成 `wf metrics` 的一个命令，驱动者交回时跑一次、写进门日志；随 1.4.12 的工具批次。
  - 状态：开放。使用者 2026-12-06：登记，1.4.12 开头整理登记簿（D0）时排期，不插进 1.4.11。
  - 2026-12-07（1.4.12 D0）：去处：工具的一半（`wf metrics` 的时间去向表）是 1.4.12 的工具道，层记 `—`；产品的一半（评审检查的结果里的过程摘要，核心）是 1.5.0，评审检查的结果在 1.5.0 的评审线合并时本来要改。两半都由维护者 2026-12-07 定；工具的一半做完之后，标记改为部分、1.5.0、核心。
  - 2026-12-07（1.4.12 工具线，提交 `f12ab446`，门日志 §13.368）：工具的一半做完：`wf metrics transcript --input 记录 --time [--since] [--until] [--json]` 把一份子 agent 记录的墙钟分成模型（请求到最后一块）、重发的请求（宿主为断掉的流写的错误条目也算一次，从它前面那条条目算起）、压缩、工具里（按工具名，Bash 分 npm、git、其余）、一个人准许的调用（等与执行分不开，读法没有量过）、按来源分的等待与无法归属的余数，每一毫秒只归一行；另给计数与最长的十步，不输出标识与正文（`docs/references/maintainer-tools.md` 第 28 节）。交回父 agent 的工具结束一轮，之后的等待从最后一个结果算起、记在父 agent 那一行（独立评审 M1：不认这一点时，一份两次交回的记录有四成多墙钟落进无法归属）。本仓库三份子 agent 记录上，无法归属分别是 0.5%（墙钟 3 小时 37 分）、3.0%（5 分 32 秒）、2.4%（2 小时 14 分，其中等父 agent 41.8%、重发的请求 5.7%）。只在子 agent 记录上量过：主会话记录里别种请求、错误条目与 Wakeflow 自己送进窗口的提示怎样读没有核实。余下的是产品的一半（评审检查的结果里的过程摘要），按 D0 去 1.5.0；标记随之改为部分、1.5.0、核心。
- **K32** [低 / 成本，ADR-0035 裁决第 2 项的候选 (b)] 〔开放｜搁置｜宿主会话层〕 一个窗口操作里相邻、中间没有 Wakeflow 工具调用的步骤可以合成一步（2026-12-07，1.4.12 D0 登记）
  - 事实：步骤由宿主层渲染（`src/hosts/claude-code/claude-code-window-steps.ts`），Controller 一步一次调用。ADR-0035 第 16 条的表里，tmux 重开时的 `close` 与 `launch`、找回并继续里的 `mark` 与 `nudge` 中间没有 Wakeflow 的工具调用，每处合起来省一次调用；两种传输都要看。
  - 排期：裁决第 2 项是先量，1.4.12 的现场一轮量每步耗时，按量出的数排。量之前先放 1.4.14（“更轻”）；量出来不值得就搁置。合并要按 ADR-0035 第 17 条写出两种传输上改前改后的步数。去处由维护者 2026-12-07 定。
  - 2026-12-12（1.4.12 W，§13.381）：量了，不值得，照上面排期里的规则搁置。tmux 一轮 3 小时 10 分里，关窗紧接开窗 5 次、打标识紧接催促 1 次；合成一步省下的是第二步之前模型的那一段，中位数 2.2 秒与 1.8 秒，全轮合计约 15 秒。别的相邻两步（看窗格连着看窗格 7 次、催促之后看窗格 5 次）合计也在 30 秒以内。
- **K33** [低 / 成本，ADR-0035 裁决第 2 项的候选 (c)] 〔开放｜1.5.0 之后｜执行组〕 改掉“登记→打标识”的次序，或省掉操作外面的观察与再检查（2026-12-07，1.4.12 D0 登记）
  - 事实：每个窗口操作外面另有一次观察、一次检查、一次再检查，通常还有一次状态，至少 n+3 次调用（ADR-0035 第 16 条）。改次序或省掉外面的几次，每个操作省一至两次调用，但它是绑定合同与判断证据的设计改动。
  - 排期：同 K32 先量；设计改动不在 1.5.0 之前做，去处是 1.5.0 之后。去处由维护者 2026-12-07 定。
  - 2026-12-12（1.4.12 W 的读数，§13.381）：tmux 一轮里每个窗口操作外面的看窗格与前后两次检查，耗时与操作本身相当——接回一个窗口（恢复、改登记、打标识）中位数 18.8 秒，外面的看窗格约 9 秒、之前的检查 8.5 秒、之后的检查 9 秒；检查全轮 70 次，每次模型 3.4 秒加调用 5.5 秒，看窗格 58 次。去处不变；要建时这是省得最多的一处。

- **K34** [中 / 需求，使用者 2026-12-11：“我想用 wakeflow 来跨 Claude 和 codex，利用上 codex 客户端的能力，不只是命令行”] 〔开放｜1.5.0 之后｜执行组〕 一个工作区里两个宿主的窗口不能互相投递（2026-12-11）
  - 事实：同一个工作区两个宿主都能装，读写同一份 Demand 状态与证据；但目标窗口的绑定属于另一个宿主时投递被拒绝（`binding-host`，`src/workspace/host/wakeflow-window-route.ts` 的 `readWakeflowWindowBinding`），一个 Demand 只能整个在一个宿主里。缺两个过桥点：Controller 把投递送进另一个宿主的窗口，目标导入报告之后叫醒另一个宿主的 Controller。Codex 版的窗口本来就是客户端的项目线程（ADR-0019），从 1.4.10 起只维护。
  - 方向：ADR-0035 路线表里的一条新路线（对端宿主的窗口），核心不动；两种形态，使用者带一下（粘贴提示、说一句继续），或用两个宿主各自的入口过桥。落地只认目标窗口自己的 hook 记录。
  - 排期：先研究两个客户端各有什么对外入口并在测试工作区实测（只读研究 2026-12-11 开始）。去处按 ADR-0035 第 10 条写 1.5.0 之后；是否提前、先做哪种形态，等研究结果由使用者裁定。
  - 研究（2026-12-11，只读，没有运行任何客户端；[工作笔记](../reviews/2026-12-07-1.4.12-working-notes/cross-host-study.md)）：使用者带一下的形态两个方向都不需要宿主机制。用宿主入口过桥两个方向都有可能、都要实测（笔记的 X1 至 X7）：进 Claude Code 有官方写明的跨会话消息入口（桌面会话也有，收到的一轮触发提示提交的 hook），进 Codex 客户端里开着的线程没有写明的入口（`codex queue`、app-server 能给已有线程排消息，客户端收不收没有官方说法）。另有两条用户报告对现有的 Codex 路线不利，同样要实测：桌面客户端里会话开始的 hook 不执行，模型的线程工具拒绝调用。本仓库里假定同一宿主的地方列在笔记第四节（十二处）。
  - 2026-12-11（使用者裁定：“先记录等到 1.5.0 之后吧，按照排期计划，先完成 1.4.12 和后续”）：去处定为 1.5.0 之后，不提前；笔记里的七项实测也留到那时，在此之前不做。

## L. 架构与代码健康：检查只覆盖一小部分代码，同一条规则写了好几份

中。约 79% 的运行时代码行不受 knip、复杂度和格式检查。阶段转移规则至少写在四个地方，而且 capability 一侧用的是无类型字符串。约 2,100 行恢复模块没有生产调用者，服务样板在切片之间复制，最常改动的几个文件是巨石。宿主知识渗进了宿主中立层，架构目标和 ADR 与现状脱节。

- **L1** [高 / 债务] 〔部分｜搁置｜核心〕 Target 阶段转移规则至少写在四个地方，capability 一侧用的是无类型字符串（计划阶段 9；状态：部分，§13.174：`contracts/vocabulary/wakeflow-target-phases.ts` 成为阶段联合、准备 / rearm 许可与 Route 前沿的唯一来源，delivery decide 与 Controller Route 从它派生，类型层面与聚合的阶段联合同一；聚合守卫与 Post-Acceptance 的 phase → stage switch 仍独立编码，只被类型核对，待 A.5 拆分聚合时派生）（**2026-11-09 收敛：1.3.0 批 8**——阶段转移表：聚合守卫与 Post-Acceptance 的 switch 从同一词表派生）（**已做 1.3.0 批 8，§13.245**：余下的两处独立编码改为从阶段表取。两张阶段表改用 `satisfies` 声明，保留每个阶段的字面量类型；Post-Acceptance 的九个分支不再各写一个 status 字面量，而是取 `WAKEFLOW_TEST_TARGET_PHASE_RULES[phase].stage`——表里改了某个阶段的 stage，返回类型随之改变，对不上结果的形状就编译不过；聚合的 rearm 守卫用一个从表的类型算出来的谓词收窄目标状态（认哪些阶段与预览是同一列），prepare 守卫先查表，表说不能的阶段一个分支都不进。**余项**：聚合的 prepare 守卫里按用途展开的分支还在（返工依据、代际上限、尝试合同的前提要靠阶段收窄来读状态）；"对每个可达状态，next 指向的工具都能通过 decide 与聚合检查"的性质测试没有写）
  - 说明：预览的阻塞项（decide）、聚合的转移守卫、计算 next 的路由、status，各自独立编码“阶段 X 允许做什么”。它们一旦不一致，用户就会进死路：status 说可以做，工具却拒绝，或者反过来。capability 用 string，改名或新增阶段时编译器不会报错。
  - 证据：capabilities/delivery/decide.ts:39-50：PREPARABLE_*_PHASES 为 readonly string[]，PrepareTargetView.phase 为 string（:182）；聚合用有类型的阶段联合（demand-aggregate-state.ts:154-280），prepareDeliveryInDemandAggregateState（:1670+）自己再检查一遍；demand-controller-route.ts:408-411、:469 单独推导 rearm 耗尽；demand-post-acceptance-route.ts 另有自己的视图；'test-another-attempt-requested' 出现在 8 个非生成文件中；capabilities 里有 31 处阶段字符串比较；frontier-matrix 测试不 import decide 或聚合守卫，所以验证不了它们是否一致；DELIVERY_REARM_LIMIT 倒是共用的常量；gate-log §13.131（L3843、L3856）：rearm 耗尽后无法重新 prepare、research 继续进入无法规划的阶段、post-acceptance 计入旧测试目标，好几个死路都属于这一类
  - 建议：在 governance/demand/model 或 contracts 中为每种工作类型建一张声明式转移表（阶段 → 允许的命令，附带 DELIVERY_REARM_LIMIT 这类限制），以聚合的阶段联合作为类型，decide 阻塞项、聚合守卫、路由前沿都从这张表派生；加一个性质测试：对每个可达状态，next 指向的工具都能通过对应的 decide 和聚合检查。
  - 2026-12-07（1.4.12 D0）：去处：1.4.12 T0c。余项里“next 指向的工具都能通过 decide”的性质测试归 T0c 的测量；聚合守卫里按用途展开的分支搁置。原排的 1.3.0 批次已不存在。去处由维护者 2026-12-07 定。
  - 2026-12-07（1.4.12 批 T0c，提交 `fe5cf997`，门日志 §13.366）：测量的结论是不建通用的“没有下一步”性质作门测试（还开着的 24 行死路里，纯函数、聚合上的生成器、场景链上的探针三层各看见 0、3、0 行，18 行三层都看不见）；建了窗口步骤这一侧的那一个：`tests/application/observation/window-judgment-steps.test.ts` 把每个状态里判断给的步骤依次对着端点的决定、阶段表、记结局的守卫与准备的两个纯决定放一遍（656,256 个状态，三个预期失败项归 E1a 与 E3b）。Demand 路线那一侧由各批逐行的测试守着。阶段规则又少了一处重复：记结局的阶段守卫原来在投递服务与聚合里各写一份，现在是阶段表旁边的一张表（`wakeflowOutcomeRecording`），两处与测试都读它。候选，没有做：导出聚合里的 `phaseForDisposition`，可以去掉投递服务的 `OUTCOME_PHASE_SUFFIX` 与测试里的同一个映射。余下的只有聚合 prepare 守卫里按用途展开的分支，搁置；标记随之改为搁置。
- **L2** [中 / 缺口] 〔已关闭｜§13.256〕 约五分之四的运行时代码不受未使用代码、复杂度和格式检查（计划阶段 9；状态：部分，§13.171 起按目录解除：`src/foundation` 与 `tests/foundation` 已出 Biome 豁免——格式器与五条规则全开；54 处认知复杂度超限先登记为 `biome.json` 里按文件的允许清单（只关复杂度一条规则，其余规则照常），所有者为批次 7 A.5 的拆分，拆一个撤一个：`loaded-artifact-tree-identity.ts`×1、`loaded-artifact-tree-transfer-plan.ts`×1、`passive-own-data.ts`×1、`absolute-directory-materialization.ts`×1、`bounded-directory-tree-scan.ts`×1、`directory-tree-candidate-inspection.ts`×2、`durable-atomic-file-stage-io.ts`×2、`durable-atomic-file-stage-recovery.ts`×4、`durable-atomic-file-target-io.ts`×2、`durable-atomic-file-write.ts`×1、`durable-directory-materialization.ts`×4、`durable-directory-tree-candidate-retirement.ts`×2、`durable-directory-tree-candidate.ts`×2、`durable-file-candidate.ts`×2、`durable-file-copy-candidate.ts`×4、`durable-regular-file-link.ts`×2、`durable-resource-rename.ts`×2、`exact-regular-file-unlink.ts`×2、`private-mode-convergence.ts`×1、`rooted-directory.ts`×1、`rooted-exact-resource-handle.ts`×1、`rooted-exclusive-file-lock.ts`×3、`rooted-read-write-scope.ts`×2、`rooted-resource-parent-handle.ts`×1、`stable-directory-read.ts`×2、`stable-file-read.ts`×2、`whole-file-content-transition.ts`×1、`git-ignore-observation.ts`×3、`process-instance.ts`×1；§13.172 起 hosts 与 configuration 也已出豁免，允许清单再加 8 份（`wakeflow-config-authority-replacement-contract.ts`、`wakeflow-config-authority-replacement-recovery.ts`、`wakeflow-config.ts`、`claude-code-maintenance-capability.ts`、`claude-code-portable-settings-composition.ts`、`claude-code-portable-settings-operation-executor.ts`、`claude-code-portable-settings-publication.ts`、`claude-code-portable-settings-transition.ts`，共 37 份、70 处）；§13.173 起 workspace 与 governance 也已出豁免，允许清单再加 77 份（共 114 份、238 处）：五个旧域目录的格式器与五条规则全部与仓库其余部分同一套，Biome 一侧的豁免只剩这张按文件的复杂度清单；knip 的目录 `ignore` 仍在，待 Q12）（**2026-11-09 收敛：1.3.0 批 8**——Biome 复杂度允许清单（114 份文件）按批销项）（**2026-11-10，§13.238**：宿主脚本进静态门后新增 12 处函数级的复杂度抑制——`assets/tmux.mjs`×6、`assets/desktop.mjs`×4、`assets/shared/hook-records.mjs`×1、`assets/statusline.mjs`×1，最高 49；它们是带理由的 `biome-ignore`，不在 `biome.json` 的按文件清单里，拆一个撤一个）（**1.3.0 批 8，§13.245**：复杂度允许清单 114 → 106：六条指向已不存在的文件，两条的文件已不再超限。`tests/tooling/architecture/complexity-allowlist.test.ts` 钉住清单里每个文件都存在、条数不超过 106、只列文件不列通配。**余项**：106 个文件仍在清单里；本批的拆分（L5）只让一个文件的主函数降下来，那个文件的别的函数仍超限，所以它还在清单里）（**用户裁决 2026-11-14**：余项进 1.3.1）（**1.3.1 第二段，§13.252**：允许清单 106 → 92。清单上的文件逐个量过：当时 104 个文件、233 个超限函数、41 个文件只有一个超限函数。命令决策与事件两个文件随 L5 的拆分出清单，另外 12 个只超一点的各抽一个具名小函数。**余项**：92 个文件；量出来的每个文件的超限数可以照同样的办法继续，最高的是静态物化预览 84、原子写 66、聚合文件 45）（**1.3.1 第三段，§13.253**：允许清单 92 → 69，又有 23 个文件各抽一两个具名小函数之后出清单。**余项**：69 个文件、195 个超限函数；只有一个超限函数的还剩 9 个，都在 27 以上）（**1.3.1 第五段，§13.255**：69 → 68，聚合入口出清单；新分出的六个模块都不在清单里）（**用户裁决 2026-11-16，Q15**：停在 68，不再专门排段清；改到清单上的文件时顺手清，棘轮只许降。）
  - 2026-10-19（Q12，§13.180）：knip 的 `ignore` 收缩到 `.build` 与生成目录，全部 src、tooling 与 tests 进未使用代码检查；未使用导出按报告清理（见该节计数）。Biome 部分早已全目录解除；本项关闭。
  - 说明：CLAUDE.md 当作健康证明的 knip、复杂度上限和格式检查，只覆盖约 21% 的行。事件溯源的 reducer、维护事务、持久化的文件系统协议、tmux 资产都在检查之外，这就是不可达模块和超长函数能在“全绿”下存活的原因。
  - 证据：knip.json 忽略 src/contracts/generated、configuration、workspace、governance、foundation、hosts 以及 tests/governance|foundation；biome.json 对这些目录关闭了 formatter、noExcessiveCognitiveComplexity、noNonNullAssertion、useImportType；豁免目录共 103,347 行，全部手写 src 为 131,630 行；超过 150 行的 22 个函数全在豁免目录里（如 parseDemandEventSourcingCommand 531 行、previewWakeflowStaticMaterialization 474 行、parseTargetTasks 384 行），超过 100 行的有 67 个；L0.6 计划在 L1 期间逐个目录纳入检查（gate-log 约 2470 行、§13.74），但没有执行；hosts/ 在 b2ffca21 时已经被忽略；验证者更正：这些目录仍然跑 typecheck 和 Biome 推荐的 lint 规则
  - 建议：逐个目录解除豁免，先 hosts/ 和 configuration/，再 workspace/；暂时拆不动的函数放进按文件的允许清单并记录负责人；knip 一次性覆盖整个 src，把结果修掉或显式列入允许清单；在 gate-log 里写明覆盖比例，让“全绿”说清楚自己的范围。
  - 2026-10-10（§13.166 批次 1）：dependency-cruiser 的 `layer-domain-effects-use-foundation` 此前从未生效（核心模块不在图里、`node:` 前缀不匹配），改为按 dependencyTypes core 匹配后报出 6 处越过 foundation 的直接导入，全部改走三个新的 foundation 端口（user-home-directory、absolute-node-observation、rooted-directory-tree-removal）。Biome/knip 的目录豁免未动，归批次 6。
  - 2026-11-27（`.build/research/reports/2026-11-27-layering/r3-structure.md`）：复杂度允许清单现在是 66 个文件，`tests/tooling/architecture/complexity-allowlist.test.ts:14` 的上限也是 66（上文停在 68）；行内的 `biome-ignore …noExcessiveCognitiveComplexity` 有 25 处（§13.238 时是 12 处），没有任何地方数它们。计划里没有这一项（Q15：改到清单上的文件时顺手清，棘轮只许降）。
  - 2026-12-07（1.4.12 D0）：更正：复杂度允许清单今天是 58 个文件，上限也是 58（`tests/tooling/architecture/complexity-allowlist.test.ts` 的 `ALLOWLIST_CEILING`）；手写文件里的内联豁免是 4 个文件 12 处，上文的 25 处把生成的副本也数了进去。关闭按 Q15 的裁决（§13.256）：只许降，改到清单上的文件时顺手清。
- **L3** [中 / 债务] 〔已关闭｜§13.315〕 约 2,100 行恢复和读取模块没有生产调用者，靠白名单和它们自己的测试维持存在（计划阶段 9；状态：开放）（**2026-11-09 收敛：关闭**——§13.180 删八个无调用者模块，knip 全覆盖）（**2026-11-27 重开**：knip 看不见只被测试调用的生产代码，见本项末条）
  - 2026-10-19（Q12，§13.180）：八个无生产调用者的模块连同专属测试删除（managed-evidence-reading-service、prepared-maintenance-recovery、loaded-artifact-tree-transfer-publication、maintenance-orphan-gate-recovery、config-authority-replacement-recovery、gitignore-recomposition-recovery、program-instruction-recomposition-recovery、support-memory-recovery，共 2,144 行），共享测试里只删恢复用例；`ADMITTED_PRODUCTION_ROOTS` 收到 8 个入口与宿主画像，四个遗留错误码从内核族表移除。本项关闭。
  - 说明：要么这是没人用的平行恢复实现，白白增加维护负担；要么产品本该用到这些恢复路径却没接上，比如中断的 gitignore、程序指令、support memory 重组，或者只处于 prepared 阶段的维护日志，都没有公开的恢复入口。白名单把“不可达”变成了“已准入”，却不说明是哪一种。
  - 证据：tooling/architecture/check-dependencies.ts:36-52 ADMITTED_PRODUCTION_ROOTS 列出了 8 个非入口模块，共 2,144 行：config-authority-replacement-recovery（222）、prepared-maintenance-recovery（403）、orphan-gate-recovery（223）、gitignore-recomposition-recovery（196）、program-instruction-recomposition-recovery（192）、support-memory-recovery（71）、managed-evidence-reading-service（457）、loaded-artifact-tree-transfer-publication（380）；src 中这些模块在自身文件之外没有任何 importer；约 1,150 行测试在维持它们；实际使用的 recoverWakeflowMaintenanceExecutionTransaction（transaction.ts:1006-1068）自己调用 retireInactiveCorrelatedGate，不经过这些模块；该表自己的注释（:31-35）就警告过“用测试把遗留实现伪装成运行时骨干”
  - 建议：逐个模块决定：覆盖了现有恢复路径处理不了的中断状态的，接入 wakeflow_maintain_workspace recover，并补一个在该点中断的场景；其余的连同测试一起删除。ADMITTED_PRODUCTION_ROOTS 只保留进程入口和构建期的宿主 profile 与片段。
  - 2026-11-27（`.build/research/reports/2026-11-27-layering/r3-structure.md`，按名字解析导出与导入的脚本计数）：关闭时的"knip 全覆盖"只对了一半——`knip.json` 把 `tests/**/*.test.ts` 当入口，只被测试导入的导出也算用到。手写 `src` 里只有测试导入的导出 318 个（另有 6 个由制品构建按名字取用），其中 39 个连本文件也不用，是只靠测试活着的生产代码：38 个值、581 行声明，最大的是 `parseWakeflowProgramInstructionBodyAuthority` 与 `parseWakeflowSupportMemoryAuthority` 各 94 行、`readDemandPostAcceptanceRoute` 41 行，另有八个 `parse*Document` 读取器。状态：计划主题 D（门里加 `knip --production`，删掉这些函数，约 580 行）。
  - 状态：已关闭（2026-11-29）。只有测试在用的导出由 `check:unused:production` 列出并已删到只剩两处写明理由的（§13.305）；knip 把 `src` 里名字以 `test-` 开头的四个模块当成测试入口、从不检查的缺口随主题 D 批 4 的后半补上（`ead2511b`，§13.315）。
- **L4** [中 / 债务] 〔已关闭｜1fe22689〕 服务的样板代码在切片之间复制，kernel 的共享形状只被部分采用，事务机制有四种（计划阶段 9；状态：开放）（**2026-11-09 收敛：1.3.0 批 8**——切片样板与四种事务机制）（**部分 1.3.0 批 8，§13.245**：逐字节相同的私有小函数收成共享实现——`isAbortSignal`（29 份）与 `signalOptions`（15 份）进 `foundation/node/abort-signal.ts`，31 份 `assertRoot` 里的四项判断成为 `isRootedDirectory`，`ownString`（4 份）进 `foundation/data/own-string.ts`；63 个文件净减约 500 行。**余项**：带着各模块错误类的副本没有动——`assertNotAborted`（36 份，一行）、`parseDigest`（20 份）、`currentUserId`（22 份、11 种写法）、`mapContextError`；append 型切片没有全部迁到 `runAppendCommand`；四套事务机制（内核的发布事务、证据发布、Demand 发布、维护执行事务）没有统一，那是另一个量级的重设计，不是一次不改行为的重构能做完的）（**用户裁决 2026-11-14**：余项进 1.3.1）（**1.3.1 第二段，§13.252**：`currentUserId` 收了——`foundation/node/current-user.ts` 三个函数（拿不到是 null、拿不到交给调用方的失败、属主不是当前用户），36 个文件里的 12 + 1 + 13 + 9 处换成它们；两处把 `geteuid` 自己的异常归成模块错误的没有动。**我的判断，没有裁决**：`assertNotAborted`（36 份，各一行、绑着模块错误类）、`parseDigest`（20 份 4 种）、`mapContextError`（6 份 4 种）不值得再收——能共享的只有一个表达式或一个薄壳，收起来每处省三四行却要多传一个失败回调。**余项**：append 型切片迁到 `runAppendCommand`、四套事务机制的统一）（**用户裁决 2026-11-16：按建议。** `assertNotAborted`、`parseDigest`、`mapContextError` 三类薄壳不收，这一部分关闭；还开着的只有 append 型切片迁到 `runAppendCommand` 与四套事务机制的统一）
  - 说明：修一个 context 打开、abort 或所有权检查的问题，要在 5 到 20 份副本里逐一找、逐一改。四套 stage/commit/recover 协议意味着要分别推理和测试四组中断状态。§13.131 需要 18 个并行修复者，这是原因之一（推断）。
  - 证据：delivery/service.ts:277-300 的 mapContextError 与 result-review/service.ts:268-291 逐字节相同；appendCommand 的前 18 行相同；私有 helper 的重复次数：currentUserId 22、assertNotAborted 36、parseOptions 44、assertRoot 46、signalOptions 20、parseDigest 20、mapContextError 7；kernel/append-command.ts 只有 tasking、delivery、result-review 三处使用；demand/lifecycle.ts:378 有自己的 appendLifecycleEvent；事务机制：kernel/publication-transaction.ts（160 行）、governance 的 evidence 和 demand publication（合计 6,449 行）、maintenance execution transaction（1,154 行）；delivery/service.ts 2,072 行，引入 21 个 governance 模块；result-review 2,004 行，引入 28 个
  - 建议：把共享的切片上下文（打开、关闭、错误映射、append 加提交事件检查）抽到 kernel，所有 append 型切片都迁到 runAppendCommand；所有权和 abort 相关的 helper 放进 foundation；长期把 evidence、demand、maintenance 三种发布统一到一个 staged-transaction 原语上。
  - 2026-11-27（`.build/research/reports/2026-11-27-layering/r3-structure.md`）：§13.245 收进 `foundation/node/abort-signal.ts` 的两个函数还有副本。`signalOptions`：`capabilities/demand/archive.ts:127` 导出一份一模一样的，同目录的 `context.ts`、`service.ts`、`lifecycle.ts` 引的是它而不是基础层；带本地 `Signal` 类型的私有副本 5 份（`workspace/active-projection/active-projection.ts:96`、`governance/pod/pod-worktree-receipts.ts:167`、`governance/delivery/work-claims.ts:124`、`application/observation/workspace-observation.ts:381`、`application/observation/repository-pointer-observation.ts:97`），另有 `demand-stage-residue.ts:238` 与 `managed-evidence-commit-observation.ts:46` 两个变体。`isAbortSignal` 还有两份导出的副本（`directory-tree-candidate-plan.ts:284`、`ledger-authority-store-contract.ts:131`）。§13.252 的 `current-user.ts` 之外还有 8 个包装（3 个导出、5 个私有）；`reasonOf` 3 份，`realpathOrNull` 4 份。状态：计划主题 D 的"L4 的遗留"（约 70 行）。
  - 2026-11-28（§13.312）：追加与发布两种形状各只有一份实现了（Demand 的追加外壳在 `governance/demand`，发布事务的机制在内核，绑定在 `application/command`）；四套有日志的操作按计划第 2 节仍各管各的日志与磁盘格式。本项余下的内容下次核对后再定是否关闭。
  - 状态：已关闭（2026-11-29，主题 D 批 2，`1fe22689`）。余下的小辅助函数各留一处：`signalOptions`（9 份）、读错误原因（5 份）、真实路径（2 份）、带投递的目标与信封的查找（各 2 份，进治理层，各切片保留自己的拒绝）。追加类切片共用一个外壳（§13.312）；四套有日志的操作各管各的日志是计划第 2 节的决定；绑定到模块错误的薄壳按 2026-11-16 的裁决不收。
- **L5** [中 / 债务] 〔部分｜搁置｜核心〕 改动最频繁的维护文件和聚合文件是混合了多种动作的巨石（计划阶段 9；状态：开放）（**2026-11-09 收敛：1.3.0 批 8**——巨石文件拆分）（**部分 1.3.0 批 8，§13.245**：登记点名的那个函数拆了——`previewWakeflowStaticMaterialization` 从 412 行变成约 45 行的主函数加八段具名函数（核心布局检查、fresh 与已有工作区的准入、reconfigure 准入、根的落点、fresh 核心布局、已有工作区的核心修复、按期望配置计划资源），各段读写同一份工作集；段的正文是原样搬的。**余项**：最长的一段 `planDesiredResources` 仍有 193 行；`parseDemandEventSourcingCommand`（499 行）、`parseTargetTasks`（360）、`parseDemandUncommittedEvent`（352）、`decideDemandEventSourcingCommand`（277）没有拆，超过 150 行的函数仍是 16 个；3,128 行的聚合文件没有按关注点分开；contracts 里的事件注册表没有建）（**用户裁决 2026-11-14**：余项进 1.3.1）（**1.3.1 第二段，§13.252**：余项里点名的五个函数都拆了——`parseDemandEventSourcingCommand` 499 → 19 行、`decideDemandEventSourcingCommand` 277 → 46、`parseDemandUncommittedEvent` 352 → 13、`parseTargetTasks` 360 → 44、`planDesiredResources` 193 → 37，另有 `evolveDemandEventSourcingState` 174 → 52；做法是每种命令或事件一个函数加一张分派表，函数体原样搬。超过 150 行的函数 16 → 11。**余项**：聚合文件仍是 3,140 行、没有按关注点分开，里面还有 8 个超限函数（`parseTargetTasks` 拆出的两个解析函数各约 150 行）；contracts 里的事件注册表没有建）（**1.3.1 第五段，§13.255**：聚合文件按关注点分成六个模块——形状与错误、准入与归一、投递、结果、评审、Demand 自己的转移，依赖单向（model ← wire ← 其余）；原文件留作 62 行的入口，27 个引用方路径不变。里面八个超限函数一次清完。超过 150 行的函数 11 → 9。**余项**：contracts 里的事件注册表没有建；剩下九个超过 150 行的函数（根清点、fresh 配置选择、支撑记忆检查、原子写等）在别的文件里）
  - 说明：新增一种维护动作或 Demand 事件，就要改 400 到 500 行函数的中间部分，还要同时改好几个文件里平行的 parse、decide、evolve 分支。复杂度检查又被关掉了，没有任何力量阻止它们继续变大。
  - 证据：previewWakeflowStaticMaterialization 是一个 474 行的函数（wakeflow-static-materialization-preview.ts:1081-1555），内联处理 fresh、reconcile、reconfigure 三种分支；该文件在 09-20 之后的 39 次提交中改了 7 次；step-executor 1,435 行；demand-aggregate-state.ts 3,139 行，55 个函数；decider 1,841 行；parseDemandUncommittedEvent 392 行；'delivery.delivery-prepared' 在 6 个非生成文件中出现 22 次；ADR-0013 B 要求在 contracts 中建事件词表，contracts/vocabulary 里没有
  - 建议：把预览拆成每个动作一个 planner，共享同一个被检视的状态输入；在 contracts 中建事件注册表（类型、数据 schema、parser、evolve handler），parse 和命令解析分支从注册表生成；按关注点拆分聚合文件（实现目标、测试尝试、投递、continue）。
  - 2026-11-27（`.build/research/reports/2026-11-27-layering/r3-structure.md`，按 AST 数函数，方法也算）：超过 150 行的函数是 10 个，不是上文的 9 个；最长的 522 行静态方法 `auditTargetResultHistoryOfCommits`（`governance/demand/event-sourcing/demand-event-sourcing-repository.ts:468`）上文没有数到；超过 100 行的 48 个。两个最大的服务比 L4 证据里的数字大：`capabilities/delivery/service.ts` 2,789 行（L4 写 2,072）、`capabilities/result-review/service.ts` 2,567 行（L4 写 2,004），v1.2.1 时已是 2,541 与 2,194。状态：计划第 2 节不为行数把大文件拆成转发文件；没有专为这两个文件的一项，`r4-command-pattern.md` 的第 1、5 条（追加命令的外壳、窗口路由）会改到它们。
  - 2026-12-07（1.4.12 D0）：更正：两个文件今天是 2,128 行（`src/capabilities/delivery/service.ts`）与 2,194 行（`src/capabilities/result-review/service.ts`），在 `37a72ddc` 上用 `wc -l` 量；大文件与长函数不为行数拆（`docs/reviews/2026-11-27-1.4.5-layering-plan.md` 第 2 节，那一条只管文件长度）。余下的是 ADR-0013 B 要的 contracts 里的事件注册表：`src/contracts/vocabulary/` 里没有，也没有裁决撤掉 ADR-0013 B 的那张表。部分，去处：搁置（维护者 2026-12-07）。
- **L6** [中 / 债务] 〔已关闭｜9859916d〕 宿主特定的传输知识落在宿主中立的切片里，Codex 宿主层几乎是空的（计划阶段 9；状态：开放）（**2026-11-09 收敛：1.3.0 批 8**——宿主特定知识留在中立切片里的清查）（**部分 1.3.0 批 8，§13.245**：清点而不是搬迁。`tests/tooling/architecture/host-knowledge-inventory.test.ts` 把宿主专属词汇（tmux、pane、codex-thread、desktop-session、两个宿主标识）在 `src/hosts` 与 `src/contracts` 之外的每一处出现数出来，钉成 14 个文件的清单并逐个写明为什么在那里：清单之外的文件出现这些词即失败，清单之内多了要说明、少了要降数。试过把 hook 观察器里 Claude Code 的 prompt 外壳解包搬进宿主层，被既有约束挡回——观察器的导入闭包按 D1 限于 foundation 与 kernel（它在每一次 hook 上启动）；搬动与撤回各一个提交，入口里写明了原委。**余项**：endpoint 切片的定位记录（`locator-store.ts`）与 pane 存活分类（`pane-classification.ts`）仍在 capabilities 里，没有移到宿主 profile 函数之后；切片仍按公共合同的观察种类分派，加一个宿主或一种传输仍要改 endpoint）（**用户裁决 2026-11-14**：余项进 1.3.1）（**1.3.1 第二段，§13.252：没有动。** 把定位记录与 pane 存活分类搬到宿主 profile 之后，要给 endpoint 切片定一个由组合根注入的接口，tmux 与桌面两种传输要同批改——是设计改动，不是搬文件；等用户看过接口的形状再做）（**用户裁决 2026-11-16：按建议**——先把接口的形状给用户看，看过再动 endpoint 切片；这一版不改）（**用户裁决 2026-11-16（二）：接口形状可以，按它做**——每种传输一个端口（定位的取出与解析、存活的分类），宿主层实现、组合根交给切片；1.3.1 第四段）（**已做 1.3.1 第四段，§13.254**：窗口传输端口——定位子的准入、定位的取出与落盘形状、存活的分类、能否 relocate 都由宿主层按传输实现（Claude Code 的 tmux 与桌面同批，Codex 一份），执行端点切片只调用。清点从 14 个文件降到 10 个，endpoint 的决定、服务、定位存储与 pane 分类四个文件出清单。公共合同、拒绝的 reason、落盘字节不变；收紧了一处：Claude 窗口上的 Codex 线程状态不再算存活证据。**余项**：两种传输在真实宿主上的复核（窗口登记、换代、退役），要等这一版进主检出；清点里还剩的 10 个文件是合同词汇、配置键、组合根与 hook 观察器，各有写明的理由）（**§13.255 的只读核对**：重建的制品在七个测试工作区现存的 53 条定位记录上读回并逐字节重渲染一致（tmux 40、桌面 13）；一个 tmux 与一个桌面工作区上逐窗口 `inspect` 都选对了端口。现场的登记、换代、退役仍待进主检出之后）（**2026-11-16，§13.256：tmux 传输的现场已走**——部署后的一轮里经 tmux 端口 `register` 8 次、`relocate` 7 次、`replace` 2 次、`decommission` 8 次（都带关闭观察，`machine-verified`），没有拒绝；relocate 之后坐标不变的定位记录没有被改写。**余项**：桌面传输的现场，要用户在场。）（**2026-11-16，§13.258：桌面传输的现场已走，余项关闭**——经桌面端口 `register` 5 次、`replace` 1 次、`decommission` 5 次（都 `machine-verified`），没有拒绝。）
  - 说明：architecture 检查能通过，是因为切片不 import src/hosts，但宿主知识通过 template.kind、observation kind、以宿主命名的配置键渗了进来。加一个宿主，或者让 Claude 不走 tmux，都得改 endpoint、delivery、observation 切片。值得继续跟踪的是 capability 切片里的 tmux locator 和窗格知识。
  - 证据：endpoint/service.ts:770-826 直接读取 model.hosts['claude-code'] 和 model.hosts.codex，硬编码 claude CLI 参数和 codex 的 create_thread/set_thread_title/codex-thread；:773 的注释却说不按宿主分支；capabilities 中的 pane-classification.ts（109 行）和 locator-store.ts 是 tmux 专用的；capabilities 中 tmux 约出现 62 到 99 次；src/hosts/codex 465 行，claude-code 5,024 行；dependency-cruiser 只检查 import，不检查知识；§13.131（L3861）已经把 model.hosts 按宿主键控和 worktree 处置表记为“有意接受的取舍”
  - 建议：把 locator 存储、窗格分类、启动指令渲染移到 host-profile 函数后面，capabilities 只保留中立的“启动意图 → 指令对象”契约；加一个架构测试，禁止 tmux、create_thread、codex-thread 字面量出现在 src/hosts 之外。
  - 2026-11-27（`.build/research/reports/2026-11-27-layering/r4-command-pattern.md`，读代码，没有运行）：按 CLAUDE.md"共享代码不按宿主或传输名分支"这一条，还有四处。① `entrypoints/wakeflow-hook-observer.ts:278` 只对 `claude-code` 解包 prompt 外壳（`:243-275` 的正则），并带一个起 `tmux` 子进程的窗口状态投影（`:480-561`）；上文记过 1.3.0 批 8 试着把解包搬进宿主层、被观察器的导入闭包（D1）挡回，r4 仍主张搬，要顾及制品构建里的观察器闭包检查。② `launch.kind === "project-thread"` 在 `capabilities/endpoint/service.ts:543`、`:1124` 与 `capabilities/delivery/decide.ts:171` 决定行为，等于问"是不是 Codex"；r4 认为背后的两件事（会话根就是工作区根、发送的返回即证明落地）应是画像字段。③ `workspace/workspace-host-resource-profile.ts:143-155` 把启动种类映射成 `"tmux"`、`"desktop"`，启动模板的联合与解析器（`:120-139`、`:417-435`）点名 Claude 的两种传输，加第三种传输要改共享代码。④ `entrypoints/codex-wakeflow-mcp.ts:121` 写着 Claude 的传输（`{ tmux: null, desktop: null }`）。配置文档按宿主渲染、各处 `hostId === facade.hostId` 是身份核对，不算。状态：②③④归计划主题 C（一个宿主是一个值、传输是一张表、只解析一次）；①计划里没有。
  - 2026-11-28（§13.312）：宿主词汇在宿主层之外由 9 个文件 64 处降到 4 个文件 25 处；钩子观察器不再有宿主分支。余下的四个文件下次核对。
  - 状态：已关闭（2026-11-29，主题 D 批 4 的前半，`9859916d`）。守卫此前不认 Codex 的传输名 `project-thread`，补上之后余下 4 个文件 30 处，逐个核对都是合同的词汇，各有写明的理由：endpoint 工具的公开描述、配置文档的 `hosts` 键（落盘格式）、0.9.x 残留的扫描、宿主 profile 合同的启动模板种类（三个结果 Schema 里公开的 `hostAction.transport` 枚举）。两种 Claude 传输的现场复核属于验证，不在本项。
  - 2026-12-07（1.4.12 D0）：分层与各层的职责由 ADR-0035 定下（`docs/decisions/0035-layers-and-responsibilities.md`）；它的后果一节点名的、今天仍不合规则的几处登记为 L40 至 L46。
- **L7** [中 / 待决] 〔已关闭｜ADR-0013〕 L0 阶段没达成的架构目标一直悬着，ADR 描述的形状与代码不符（计划阶段 9；状态：开放）（**2026-11-09 收敛：关闭**——Q12 裁决：按现状重定基线（§13.180））
  - 2026-10-19（Q12 裁决）：按现状重设基线——governance/workspace/configuration 作为永久领域层保留，foundation 规模按当前目录接受，tools/list 预算按实测重定（ADR-0004 补注）；两条 `transitional-*` 架构规则改名另起小批（不改语义）。
  - 说明：文档写的目标架构和实际执行的规则互相冲突。governance 的去留其实已经定了，只是注释和规则名过时了；foundation 的收敛和错误统一则一直没人认领。
  - 证据：L0 退出 gate 表（gate-log 约 2476-2485 行）：foundation ≤ 20 个文件，实际 63 个且至今未变；append < 50 ms 被推迟；ADR-0013 D（单一错误类型）和 E（14 个 foundation 原语）没有实现；ADR-0013 未决问题（约 32 行，§13.101 F8）已经定下 governance/workspace/configuration 作为现有领域保留，但 .dependency-cruiser.cjs 的头注释（:4-7）和规则名（:131-163）仍写着“transitional、在 L1 与旧树一起删除”；tools/list 目标见上下文主题
  - 建议：请用户决定：是按现状重设 ADR-0013 和 ADR-0004 的基线（governance 作为永久领域层、现实的目录预算和 foundation 规模），还是给缺失的工作排期（request-schema 的 $defs 共享、foundation 收敛）；然后给 transitional 规则改名，并去掉预算测试里的 INTERIM。
  - 2026-11-27（`.build/research/reports/2026-11-27-layering/r3-structure.md`；本机核对过）：Q12 裁决要的改名没有做。`.dependency-cruiser.cjs` 的头注释（`:4-7`）仍说 configuration、workspace、governance 是"过渡期的旧领域"，"过渡"一节的规则"随 L1 各切片删除旧树时一并删除"；四条规则仍叫 `transitional-*`（`:138-162`）。状态：计划主题 D 的最后一项对应 r3 的 R10，R10 含这次改名；计划正文没有单独写出改名。
  - 进展（2026-11-27，§13.306）：四条 `transitional-*` 规则与 22 条放行路径已不存在，中间层有了写成规则的次序，ADR-0013 补记二写下九层。本项里别的未达成目标下次逐条核对后再决定是否关闭。
  - 状态：已关闭（2026-11-29）。逐条核对之后写成 [ADR-0013](../decisions/0013-target-architecture-and-slice-plan.md) 补记三：决定 E、F 已由 Q12 按现状重定基线，G 是历史；“追加低于 50 毫秒”重述为仓库层的一次追加并在用过的流上量过（约 100 毫秒，没有达到），归 K19。
- **L8** [低 / 债务] 〔已关闭｜§13.253〕 生成的合同层体积大、重复多，而且比它所依据的 schema 更宽松（计划阶段 9；状态：开放）（**2026-11-09 收敛：1.3.0 批 8**——生成合同层的体积与宽松度）（**部分 1.3.0 批 8，§13.245**：宽松度修了，体积没有动。对象 Schema 在 `properties` 之外带 `allOf` 或 `if` / `then` 时，生成器把只加约束的成员译成 `{ [k: string]: unknown }` 再与真正的对象相交，封闭的对象因此接受任何多余的键；代码生成加一步后处理去掉这个操作数（连成串的也去），索引签名从 85 处降到 17 处，余下的是确实开放的对象。收紧之后类型检查只查出一处：一条测试没有按 mode 收窄就读预览才有的字段。棘轮测试钉住条件操作数为 0、索引签名不超过 17。**余项**：共享的 `$defs` 仍在每个生成文件里各展开一份——1,351 个类型声明里 214 个名字重复、多出 871 份（`WakeflowSha256DigestText` 48 次）；让它们只生成一次要改生成文件之间的引用方式）（**用户裁决 2026-11-14**：余项进 1.3.1）（**1.3.1 第二段，§13.252：没有动，量过之后建议不做，待裁决。** 生成层 95 个文件、23,570 行、1,351 个声明；重名 214 个、多出 871 份，但逐字节相同的多余副本合计只有约 2,013 行（8.5%）——绝大多数是 `export type DemandId = string;` 这样的一行。另有 108 个名字在不同文件里是不同的定义，不能按名字合并。要去重得在生成器里自己切声明（仓库用的 TypeScript 7 没有可用的解析 API）、再加跨文件的 import 与转出；类型不进制品，省下的只是源码行数。我的建议是关闭这一条的余项，不是裁决）（**用户裁决 2026-11-16：按建议，不做，余项关闭。** 生成层的重复声明留着；宽松度一项已在 1.3.0 批 8 修掉，棘轮测试照旧钉着）
  - 说明：每次改一个共享 schema 都会重新产出很多大文件，diff 很吵。开放的索引签名关掉了 TS 的多余属性检查，字段拼错也能编译通过，只能靠运行时的 AJV 兜住。
  - 证据：95 个 schema（24.8k 行 JSON）生成 22.6k 行 TS，1,313 个类型声明，其中 208 个名字重复（WakeflowSha256DigestText 48 次、DemandId 41 次）；controller-target-review-decided-event-data-v1.generated.ts 2,234 行；36 个文件里有 83 处 `[k: string]: unknown` 索引签名，即使 schema 设了 additionalProperties:false（因为 allOf 的缘故）
  - 建议：codegen 把共享 $defs 只生成一次，放在公共模块里供其他文件 import；对带 additionalProperties:false 的 allOf 做后处理，生成封闭的对象类型，或者加一个类型层面的测试，禁止封闭 schema 出现索引签名。
- **L9** [中 / 设计，已裁决、1.4.1 起做；用户 2026-11-18 问"是否存在合并防御代码和层级优化来做，业界最佳实践是怎么做的"] 〔已关闭｜§13.301〕 **存储层的收拢：节点细节收进一个接口，信任只在操作入口查一次。** 1.4 第 5 段量下来，靠删只减掉防御主题的 3.6%（§13.270）：属主检查 112 行散在 47 个文件，"读到之后没被换掉"的核对在 `foundation/filesystem` 之外有 97 处，权限位检查 75 处——原因是底层原语把文件节点交给了上层，每个存储各自拿着节点核对。通行的做法是反过来：① 一个很窄的私有存储接口（读、原子写、独占创建、追加、整目录发布、删除），节点身份、属主、链接数全部封在里面，按"私有"与"进 git"两种策略参数化；② 信任检查提到一次命令打开私有根的时候，之后在这次操作的作用域内信任其下的一切；③ 不进 git 的运行时状态（窗口绑定、工作认领、活动投影的索引）可以考虑放进嵌入式数据库，账本仍然是给人读、进 git 的文件。这是重写存储层，不是减法：每个存储崩溃之后的行为要重新定义并重新过杀进程矩阵。（**2026-11-19 用户**："将之前讨论的合并防御、优化层级等底层优化，提到 1.4.1 来做"；"再做决定之前，深入的阅读 wakeflow 代码，联网查询业界最佳方案，汇总信息，深入思考，来制定计划"。**计划**：[`2026-11-19-1.4.1-storage-layer-plan.md`](../reviews/2026-11-19-1.4.1-storage-layer-plan.md)。实测改变了这一项的性质——它不只是代码量，也是速度：现场 148 次工具调用的中位数 1.87 秒；一次只读的 `status` 做 76,619 次文件系统调用，86% 是逐段核对路径；每发布一个文件同步 5 次并读回比对 3 次；同样的状态文件用普通句柄读一遍是 0.2 秒。上文第 ③ 条（嵌入式数据库）在计划里建议不进 1.4.x。范围、不再有的保证、落盘的三档与先后等用户定）（**用户裁决 2026-11-19："同意五件事都按你的建议来"**——1.4.1 做第 0、1、2 段，端口与迁移放 1.4.2；不再有的保证方向接受，每段仍各给清单；落盘三档；数据库不进 1.4.x；先收完 1.4.0。§13.272）（**第 0 段，§13.273**：代码事实调研三轮之后，1.4.1 的范围收窄——新建是 3 次同步、顺序同今天；降档的只有七类有完整自动清理的锁与租约；派生页不降档；短读只进两棵私有目录、每次读保留一次 `realpath`。[清单](../reviews/2026-11-19-1.4.1-stage-1-2-lists.md)与[归档表](../reviews/2026-11-19-1.4.1-record-kind-table.md)已出；**用户裁决 2026-11-19**：按建议执行，写成 ADR-0032 的补记）
  - 建议：先只做设计与一个存储的试点（挑引用面最小的一个），量出调用点与原语各少多少，再决定做不做；5a 的经验是这类改写的行数事先估不准。与 1.4 开发计划第 7 节"只出设计结论"的三件事并列，不进 1.4。
  - 2026-12-07（1.4.12 D0）：已关闭（§13.301，§13.277）。存储端口没有建：§13.301 写明前四批的数字说明样板在错误翻译里，没有建端口，改成同一形状的一条规则；读路径只查一遍在 §13.277 做了。ADR-0032 的决定 6 仍列着存储端口，没有补记撤掉它。方括号里的“1.4.1 起做”与建议里的“不进 1.4”是不同时候的话，以本行为准。

- **L10** [中 / 隐患，1.4.1 第 0 段的调研发现，今天就在，§13.273] 〔部分｜等真实发生｜核心〕 **进程死在某一步、或掉电之后，有几种盘面自己恢复不了。** 都与 1.4.1 改不改无关；清单 2.5 节里要修的四处（闩锁旁的死暂存、同目录多把锁、追加候选复活、整目录删除不同步）随第 1 段做，这里登记的是不在 1.4.1 修的。
  - Demand 根的清点不认属主已死的暂存名字：根目录（`identity.json`、`authority.json` 写在这里）、`task-packages/`、许可目录、`transactions/`、`index/` 都按 `tree-shape` 拒绝，之前没有任何恢复先跑；`snapshots/` 在根清点里容忍、读快照时不容忍（`demand-event-sourcing-root-inventory.ts:381-399`、`:506`、`:575-596`；`demand-file-event-snapshot-store.ts:357-365`）。 **1.4.1 段 1b（§13.275）收了其中三处：`index/`、`snapshots/`、`task-packages/` 的清点改为放行死写者留下的暂存与成对的目标（不计数、不删），reconcile 清掉它们。根目录自己、许可目录与 `transactions/` 仍然严格；读快照时不容忍暂存名也没有变（加载退回整段重放，只是慢）。**
  - 绑定登记锁在场时，只读的清点一律失败（`wakeflow-window-host-binding-store.ts:412-423`、`:454-458`），只有登记路径会清它（`:302`）；登记锁自己的双链接暂存不在它的恢复范围里。**已修（1.4.2，§13.278）：只读的清点不再看这把锁，跳过登记留下的暂存。**
  - 配置、`.gitignore` 重组、程序指令重组三把锁没有失效持有者的清理（`wakeflow-config-authority-replacement.ts:190`、`wakeflow-gitignore-recomposition.ts:250`、`wakeflow-program-instruction-recomposition.ts:241`）；目录声明的 `owner-transaction-recovery` 策略没有处理者。**已修（1.4.2，§13.278）：三把锁获取之前先清掉确定已死的持有者。**
  - 锁记录的 `ownerBirth` 读不到时，pid 被重用会被判成不确定、不清。 **随内核咨询锁消失（1.4.4，ADR-0033，§13.292）：锁没有属主记录，也就没有要判断死活的进程号。**
  - 看板 `index.md` 被删之后，认领路径重建时不带语言、按英文写（`requirement-board.ts:744-769`），`verify` 的看板一致性门一直报 `index-stale` 到下一次维护。**已修（1.4.4，§13.290）：创建与它的 recover 在发布之后按配置的语言再刷新一次。**
  - 催促记录读不出来时被当作不存在（`helper-observation-file.ts:137-152`），那次催促随后被数成投递之外的输入。**不改，按有意如此关闭（1.4.4，§13.290）：方向是多报不是漏报，评审者看得见。**
  - 活动投影按列表顺序清页，前面的页会被后面那页的死暂存挡住（`active-projection.ts:1383-1408`）；证据负载的 `content` 暂存在候选检查之前没有恢复（按代码读出来的，未运行核实）。**前一半已核实并修（1.4.4，§13.290）：一个目录结算一次，目标是该目录里这一轮渲染的全部页面。后一半仍未核实。** **后一半（1.4.4，§13.293）：仍没有在真实进程里跑到——暂存树的成员文件不经落盘屏障，按落盘次数扫的办法够不到那个窗口；recover 现在先结算的是日志与清单两处，负载成员的那一处保持登记。**
  - 卷的类型只在维护的预览里看一眼，读不到也放行，`hfs` 还包括关掉日志的 HFS+（`src/foundation/node/filesystem-type.ts`）；代码不能据此假定目录操作按顺序落盘。 **锁的那一半已收（1.4.4，ADR-0033 决定 8，§13.292）：每个进程对每个卷自测一次内核确实在执行这把锁，不支持就拒绝。目录操作是否按顺序落盘仍然不假定。**
  - 建议：随 1.4.2 的"恢复只有一条路"一起收——暂存与失效锁的清理进端口之后，这些清点与锁走同一条恢复。第 1 段的快照扫点跑到其中哪一处，先报再定。
  - **1.4.1 第 1 段收口时补登（§13.274；扫点与四轮审查查出来的，除注明的以外 1.4.0 就有）。**
    - 进程被杀之后没有任何公开调用能救的点（扫点的完整范围，逐点钉在五个扫点文件里）：规划 11、12、15、17、17.1、18 与完成 19、20、24（Demand 根的清点不认属主已死的暂存与双链接对，即上面第一条）；创建 22、32、35、40、41（发布暂存树里的双链接文件与空的索引暂存，重发与 `mode: recover` 都报 `publication-conflict`；第 40 点具体是哪一处检查拒绝的没有逐行复现）；维护 19–22、35–38（配置与程序指令两把锁，即上面第三条）。前三组排在 1.4.1 段 1b。 **段 1b 已收（§13.275）：规划、完成、创建三组在完整范围的扫点里不再卡住；维护的 10 个点不变。**
    - 有恢复路径但没有任何拒绝或 `status` 指向它的点：完成 Demand 63 个（其中第 17 点要先对账再 recover）、创建 Demand 10 个。排在 1.4.1 段 1b（“拒绝要指路”）。 **段 1b 已收（§13.275）：这些点现在由拒绝的 `details.tool` 或 status 的 `demand-recovery` 点名，七个扫点文件都断言没有“没有路标”的点。**
    - 发布需求包之后撤回：看板认领状态文件刚链接出来、创建暂存还没退役时进程被杀，此后第一次撤回必然以 `concurrency-conflict/claim-state-changed` 被拒——撤回在写之前先退役那份暂存，目标的链接数从 2 变 1，它自己的期望检查于是对不上（`durable-atomic-file-write.ts` 的预检，`requirement-board.ts` 报成可重试）。照信封重试一次就过。**已修（1.4.4，§13.290）：替换在锁内先结算这个状态文件的死暂存再读。**
    - 两个进程同时清同一把死锁：后一个可能删掉前一个新拿的锁，出现两个持有者。清理越快越容易碰到；随内核咨询锁的决定记录解决（ADR-0032 补记二第 7 条）。 **随内核咨询锁消失（1.4.4，§13.292）：没有死锁要清。**
    - 进程在首次初始化的操作作用域里被杀，留下的死锁文件让“全新初始化”被拒，没有出路。 **段 1b（§13.275）：核心布局检查把准入目录里确定由死进程留下的锁与创建暂存算作“全新”，清掉它们的是初始化的应用自己。只有检查的组件测试，没有真实进程的扫点；维护闩自己是死的、工作区又还没有配置时走哪条路没有逐行核实。** **随内核咨询锁消失（1.4.4，§13.292）：强杀之后锁目录里什么都不变，被打断的初始化再预览就是全新；真实进程的中断测试按这个结果改写。**
    - 释放或清理一把锁时，删除这一步没有干净地落定（unlink 调用报错，或删除前后的核对对不上，报 `unlink-failure` 或 `commit-uncertain`）会跳过父目录同步；目录项若其实已经删掉，此后掉电这把锁可能重现，属主已死，下一次获取清掉它。要第二个故障。 **随内核咨询锁消失（1.4.4，§13.292）：释放是关闭句柄，没有删除。**
    - 按记录、按 Demand 命名的锁（账本记录锁、Demand 发布锁）在持有者被杀之后没有人再拿，死锁文件永久留在目录里；账本在工作区仓库里时是 Git 未跟踪文件。死掉的读者租约只有独占获取才清，共享获取攒到 64 个才清。 **随内核咨询锁消失（1.4.4，§13.292）：锁按类合并成固定的十二个文件，只建不删；读者租约没有了。1.4.3 及之前留下的锁目录与锁文件由更新后的第一次维护删掉，账本事务目录里按记录命名的除外（ADR-0033 实现记录 5：不清，无读者受影响，正式工作区里是 0 个）。**
    - 进程 umask 把目录的权限位收窄时（例如 027、077 对 0755），新建目录要 chmod：进程在 mkdir 与 chmod 之间被杀，或那段时间掉电，目录以出生时的权限位留下。账本的容器（`requirements/` 等）这样留下之后被布局检查拒绝，没有自动修复；账本发布的暂存目录由发布器自己清掉重建。常见的 umask 022 下没有这个窗口。（1.4.1 第 1 段改成“以请求的权限位出生”之后才收窄到这一种情形。）
    - 轻档锁的获取在链接那一步输给别人、或在链接之前被中止时，删自己的创建暂存不同步；掉电后这份死暂存可以重现，下一次释放或清理的同步把它落盘清掉。（1.4.1 第 1 段新增，范围见锁原语的文件头。） **随内核咨询锁消失（1.4.4，§13.292）：获取不写任何文件。**
  - **1.4.1 段 1b 收口时补登（§13.275；[清单](../reviews/2026-11-21-1.4.1-stage-1b-list.md)第 6 节的“不做”与实现、扫点查出来的，除注明的以外 1.4.0 就有）。**
    - “沿用之前先落盘”只做了紧挨着不可逆删除的那些：八个函数里的十次调用（登记表 `tests/foundation/filesystem/sync-before-reuse-registry.test.ts`）。没有补的沿用分支：生命周期日志“同一份计划就跳过”与日志目录 `current/lifecycle/` 自己的名字；账本记录的沿用；看板认领状态的预检；窗口传输的退役；懒建的权威容器（约十处，其中 hook 的日目录在每次 hook 事件上）；证据根；维护里十余处“已是当前”的分支；pod 创建的重放；hook 重试时沿用一份没落盘的记录。它们只在掉电且目录操作乱序时出事，之后没有紧跟不可逆的删除。
    - 其中有一种没有出路：日志目录 `current/lifecycle/` 是懒建的，它的名字没落盘时“被杀、重试、再掉电”凑齐，目录连同日志一起消失而终态事件还在——根是 `completed`、没有日志，完成被 `lifecycle:completed` 挡住，recover 报 `journal-absent`，继续报 `demand-root-present`。堵上它要每次完成、取消、继续多一个句柄与一次同步（清单 8.3 第二件，裁决是登记）。
    - 规划、投递、证据、评审这几条命令打开 Demand 时的清点拒绝仍然不带出口（规划的扫点第 8、8.1、9 点只有 status 点了名）；Controller 跟着路由走时，有待恢复的 Demand 的路由已经是 `demand-recovery`。同一个 pod 上新建 Demand 被待恢复的日志挡住时，`pod-busy` 只带占着 pod 的 `details.demandId`（取消的扫点第 64、65 点只有 status 点了名；技能写明拿这个标识去读 status）。还有三种什么都不点、由 status 兜住的：创建在根就位之前被打断之后重发另一个需求包的创建（预览被挡住，给的是别的标识）；根不在、取消的日志还在、归档已封时直接续接；状态六里对一个活动的根记评审决定。
    - 证据记录被打断之后的指路（`evidence-publication-pending`，点着 `wakeflow_record_evidence` 的 recover，参数是 `details.demandId`）只有“拒绝长什么样”的测试：证据没有扫点文件，照点名的调用治不治得好没有在真实进程里跑过。证据的 recover 不拿 pod 锁，status 现在会把人引到它那里；它与一次还在跑的证据应用同时进行时会怎样，没有核实。（“接受并归档”那条跟进被拒时 `details` 原样带出，已核实：拒绝经 `toPublicDetails()` 出去。） **已在真实进程里跑过并修（1.4.4，§13.293）：一次记录的 14 个落盘点逐点强杀，查出两条死路（日志、暂存树的清单各自"已链接、创建暂存还没删"的时刻 recover 自己读不下去）与一处接管（recover 把一次还在跑的记录接过去做完）；recover 改为先结算死暂存，记录与 recover 共用 `evidence-publication` 这把锁。14 个点现在都由 status 点名的工具收场。**
    - 旧版本掉电留下的“根回来了、日志没了”没有恢复路径；段 1 加上段 1b 的改名退役之后，新的删除不会再留下它。
    - 残留，都不挡任何命令：封档候选树建到一半被杀留下的 `archives/<id>/.candidate-…`；没有日志指着的退役根（按现在的顺序不会产生）；别的 Demand 名下的恢复候选树。同一个 Demand 上一次被杀的放回留下的 `.restore-…` 由下一次放回清掉（段 1b 做了）。
    - `stages/<id>` 与 `current/<id>` 同时存在时创建一直报冲突：只在模型里出现，要一个目录有两个名字。
    - reconcile 清不掉的暂存残留一直留着，没有人清：`task-packages/` 里成对的暂存，目标的内容与暂存名里记的摘要对不上（同步过的根上掉电造不出来；要原地改写、介质损坏或同步时的 I/O 错误）；写者已死而形状不认识的；三个目录之一自己不对的。评审之后预览与应用用同一套核对，这样的根不进计划、也不再挡住整个工作区的 reconcile；根照常打得开，残留要人工处理，没有工具点名。写者判断不出死活的暂存报 `demand-stage-residue-unknown:<demandId>`，它仍然挡住这个工作区的 reconcile，直到那个进程号的属主清楚为止。别的 Demand 留下的没有日志的半截根（没有 `append-candidates/`）照旧让预览停在 `demand-recovery-not-initialized`。
    - 创建的 recover 遇到需求包已经不是 pending（比如被撤回）时怎样结束，没有核实。**核实出一条死路并已修（1.4.4，§13.291）：这次创建由 recover 退役，报 `creation-abandoned`，pod 放开。**
    - 按记录命名的锁没人再拿的又一处：取消的扫点第 62 点，第一份需求包的认领状态锁在持有者死后留下（recover 见认领已结算就不再进这把锁）。 **随内核咨询锁消失（1.4.4，§13.292）。**
    - 掉电盘面的生成工具证明不了的（写在 `tests/support/snapshot-sweep-powerloss.ts` 的文件头）：只有子进程那一趟不被打断的运行有记录，跟进与恢复调用自己的写入不在生成的盘面里；所以“沿用之后做不可逆删除”的那几处靠各自的顺序测试，不靠它。生成规则另有一处没有覆盖：跨目录的目录改名只有目的父目录被同步盖住、源父目录没有时，更早的未落盘变更会留在新名字下面；今天走不到（改名原语先同步源父目录），写在同一个文件头里。扫点工具自己还缺三条自测：子进程钩子“目录同步记下、文件同步忽略、`after` 的时点”；归类里 `applied`/`skipped` 的转换；摆回时按大小认孪生文件的 `putBack`。
    - 严格清点的其余几处（绑定登记的只读清点、看板状态文件的双链接、配置与支撑记忆、三种整文件发布）与维护的两把锁：1.4.2。
    - 深度评审查出、没有改的（§13.275；清单第 11 节）：续接的补充需求包在计划与应用之间被别的 pod 的创建认领时，续接事件已经提交而认领失败，之后的指路一直点续接的 recover（要一次竞争）。根的位置上是符号链接或不是目录、又留着终态日志与已封的归档时，status 按“根不在”点完成的 recover，recover 读 pod 标识时抛出没有映射的错误（要有人动过手脚）。共享范围的写者（证据、规划、投递）不拿 pod 锁：退役改名之后写进嵌套目录的字节跟着退役根被删。残留在场时，每次加载对每个进程号被复用了的死暂存查一次进程表，现在是三个目录（原有的 B7 规则）。发布暂存树里只有一个链接的快照在掉电后内容丢失时（那一份以 `none` 写入），重入的创建在发布快照处报目标已存在、以冲突结束。
    - 第 3 节第 3 行计划的全新初始化端到端测试没有建：准入目录只留死残留时算全新，只有检查模块自己的测试。 **不再需要（1.4.4，§13.292）：准入目录没有了，锁目录里的空文件不妨碍"全新"；被打断的初始化由 `maintenance-crash-recovery.load.test.ts` 的真实进程测试覆盖。**
  - 2026-12-07（1.4.12 D0）：更正：本条依据的七个 `storage-snapshot-sweep-*.load.test.ts` 已在 `7330886f` 删掉。余下的 (a) 至 (d) 只在崩溃时触发，等真实发生。
  - 2026-12-07（1.4.12 D0）：去处：等真实发生，维护者 2026-12-07 定。路线图第 2 节（Codex 一轮那一行）说的“L10 的现场第 3 行”是逐行复核 L10（完成、归档与继续）的现场第 3 行，讲的是 Codex 读不读工作区的 `AGENTS.md`，不是本条。

- **L11** [低 / 债务] 〔已关闭｜§13.312〕 打开配置快照与账本根的代码有七份，三处已经走样（2026-11-27，`.build/research/reports/2026-11-27-layering/r4-command-pattern.md`；①②在 `973ea6b6` 上核对过）
  - 事实：七处是需求、Demand 上下文、观察、活动投影刷新、pod、端点与证据（约 190 行）。① 需求打开账本根不传落盘级别（`capabilities/requirement/service.ts:247`），Demand 上下文传 `root.durability`（`capabilities/demand/context.ts:157-159`）；生产代码从不给根传这个选项（`foundation/filesystem/rooted-directory.ts` 文件头），生产工作区里两处都是 `fsync`，差别只在 `durability: "none"` 的一次性测试根上，需求路径在那里照样同步账本。② 活动投影刷新把账本根打不开报成 `io-failure`（`application/observation/active-projection-refresh.ts:62`），两个切片报 `precondition-failed`。③ 观察切片没有另两处都做的别名核对（`capabilities/observation/service.ts:293-311`，没有核对）。
  - 状态：计划主题 C"配置快照与账本根一起打开"（约 140 行）；三处统一成哪一种等用户（计划第 5 节第 3 项，建议带落盘级别）。
  - 2026-12-07（1.4.12 D0）：已关闭（§13.312）。配置快照与账本根只由 `openWakeflowWorkspaceAuthority`（`src/configuration/wakeflow-workspace-authority.ts`）一处打开。

- **L12** [低 / 债务] 〔已关闭｜§13.305〕 一次请求在入口 JSON 解析四次、请求 Schema 跑两次（2026-11-27，`.build/research/reports/2026-11-27-layering/r4-command-pattern.md` 与 `r2-runtime-validation.md`；入口的解析点在 `973ea6b6` 上核对过）
  - 事实：`parseJsonValue` 在 SDK 的校验（`entrypoints/wakeflow-public-mcp-tool.ts:228`）、处理函数（`:284`）、命令外壳（`kernel/command-shell.ts:98`）与切片合同的 `requestJson`（九份）里各跑一次；Ajv 按发布的输入 Schema 跑一次，切片合同里手写的解析器（432 行）再跑一次。结果在外壳里脱敏、核尺寸（`command-shell.ts:186-188`），边界上再做一次（`wakeflow-public-mcp-tool.ts:201-203`）。"是不是变更"边界按请求字段判断（`:287-292`），切片另外声明 `scope`，两者一致只靠约定。
  - 状态：计划主题 A 的"保留"一栏只留入口的一次 Schema 与一次 `parseJsonValue`，合同里的 432 行怎么收没有单列；"只由外壳判断变更"在主题 C"其余四条小的"里（r4 第 12 条）。
  - 2026-12-07（1.4.12 D0）：已关闭（§13.305）。入口只解析并校验一次请求（`src/entrypoints/wakeflow-public-mcp-tool.ts`）。

- **L13** [中 / 债务] 〔已关闭｜§13.305〕 有类型的内部值被层层重新校验：创建一个 Demand 把同一个身份解析约 87 次（2026-11-27，`.build/research/reports/2026-11-27-layering/r2-runtime-validation.md`；AST 脚本的静态计数，没有打开的调用不算，是下限）
  - 事实：手写 `src` 约 6,200 行（4.2%）是运行时校验，其中约 4,400 行查的东西不跨信任边界：注入的选项、`AbortSignal`、`RootedDirectory` 与存储实例、回调、期望节点、调用方刚建好的内部"请求"（22 个内部请求解析器）。296 个函数在运行时再查 447 个已有 TypeScript 类型的参数（130 个是 `RootedDirectory`）；`src` 里没有一处 `new Proxy`，却有 147 处 `isProxy`，这些分支只有测试走得到。摘要、渲染、比较与读文档都先把已有类型的值再解析一遍：创建一个 Demand，`DemandIdentity` 约 87 次、发布事务 15 次，`demand.title` 约 176 次检查；一次维护 apply 至少 12 次整份配置重解析。
  - 要留的：证据与首次初始化的 `selection`、报告与定位内容这些原始子对象的领域解析是边界校验的下半截，现场触发过（G12、W40）。
  - 状态：计划主题 A（约 3,800 行源码、约 2,500 行测试）；做到哪一层等用户（计划第 5 节第 1 项，与 M5 一起）。
  - 2026-12-07（1.4.12 D0）：已关闭（§13.305）。层层重新校验在 §13.304、§13.305 收掉；在 `37a72ddc` 上用 `grep -rn isProxy src` 数，只剩 6 行。

- **L14** [低 / 缺陷] 〔已关闭｜6fbb47db〕 一份源文件含三个字面 NUL 字节，ripgrep 递归搜索时整份跳过（2026-11-27，`.build/research/reports/2026-11-27-layering/r1-error-classes.md`；本机核对过）
  - 事实：`src/workspace/managed-integration/wakeflow-external-instruction-body-authority.ts` 第 176–183 行的字符串字面量用原始的 NUL 字节作连接符，`file` 把整份文件认作 `data`。`rg` 递归搜索目录时不加 `-a` 就静默跳过它（`rg -l function src/workspace/managed-integration/` 列不出这份文件，加 `-a` 才列出）；直接点名这份文件时照常搜。按 r1，此前凡是用 `rg` 做的清点（包括更早的报告）都漏了它。
  - 状态：不在计划里；修法是一行，把原始字节换成 `"\0"` 转义。
  - **已修（2026-11-27，`6fbb47db`）**：三处换成 `\u0000` 转义，运行时的值相同

- **L15** [低 / 债务] 〔已关闭｜§13.308〕 旧错误家族表要每个新的 `wakeflow-*` 码手工登记，漏登已让完整门失败六次（2026-11-27，`.build/research/reports/2026-11-27-layering/r1-error-classes.md`；门日志逐节核对过）
  - 事实：`src/kernel/legacy-error-families.ts` 有 193 项，`tests/kernel/legacy-error-families.test.ts` 要求与源码里的错误码逐一相等；配置、工作区、治理、宿主四层的码除 `wakeflow-maintenance-writer` 之外都登记为 `precondition-failed`。漏登或被格式器折行藏起的码让完整门失败过：§13.171（格式器折行）、§13.215（`wakeflow-maintenance-writer`）、§13.222（`wakeflow-workspace-host-transport`）、§13.225、§13.242、§13.261。r1 数的是五次，没有算 §13.222。§13.242 记着这类按路径清点 `src` 的测试只在完整门里跑到。
  - 状态：计划主题 B 第 3 条（中间层默认一个码，表只留基础层与少数例外，约减 133 行，登记这一步随之没有）。
  - 状态：已关闭（2026-11-28，§13.308，`0e4b15d4`）。未登记的 `wakeflow-*` 码走默认家族，表只列基础层、contracts 与一个例外（191 行变 62 行），逐类登记这一步没有了。

- **L16** [低 / 债务] 〔开放｜搁置｜层外〕 暂存残留的分类在基础层之上又写了三份（2026-11-27，`.build/research/reports/2026-11-27-layering/r5-journal-recovery.md`；没有运行）
  - 事实：解析暂存名、判断写者死活、判断是否与目标成对，基础层有一份（`foundation/filesystem/durable-atomic-file-stage-recovery.ts:298-363`），之上还有 Demand 暂存残留（`demand-stage-residue.ts:110-160`）、hook 观察（`kernel/hook-observations.ts`，约 115 行）与活动守卫（`demand-active-guard.ts:220-243`）三份，合计约 664 行。列目录时跳过暂存名的有六处，看板那一处写死前缀、没有用 `hasDurableAtomicFileStagePrefix`（`governance/ledger/requirement-board.ts:134`）。`DemandFileEventSnapshotStore.recoverPublicationStages`（`demand-file-event-snapshot-store.ts:374-396`）只有一条测试调用。
  - 风险：各份对链接数 1 或 2、权限位、create 与 replace、属主不明的处理没有对照列过；hook 与 Demand 两份各出过现场事故（B13、1.4.1 段 1b），合并时接受的集合一变就是行为变化。
  - 状态：计划主题 D（四份收成一份，连同八个"读之前清死暂存"的包装）；r5 的意见是先逐份列出接受的集合再收。
  - **更正（2026-11-27，§13.302）**：动手时发现四份并不等价——一份要求权限与目录的文件模式完全相等、没有字节上限，一份只认 0600 的 `create` 暂存并加了 10 分钟的时间门槛，一份完全不查节点。合并会改变行为，所以没有合并。同一个概念三种判定口径是否本该一致，另行判断
  - 2026-12-07（1.4.12 D0）：更正：上文引用的 `recoverPublicationStages` 已不在代码里。去处由维护者 2026-12-07 定。

- **L17** [低 / 缺口] 〔已关闭｜§13.306〕 架构检查不定 24% 跨切片导入边的方向，中间层的次序没有写成规则（2026-11-27，`.build/research/reports/2026-11-27-layering/r3-structure.md`；脚本把 `.dependency-cruiser.cjs` 的规则套在真实导入图上算，没有改动检查）
  - 事实：手写 `src` 的 3,039 条跨切片模块边里 716 条（24%）没有规则定方向，主要是能力层到治理层 168、基础层切片之间 166、治理层切片之间 160、工作区切片之间 120、能力层到工作区 60。中间层的次序（能力层在治理、工作区、配置之上；宿主层与配置层不引治理层）今天反向边是 0，但哪条规则都没写。切片级的循环没人查：治理层 7 对、工作区 4 对切片互相引用，治理层的每一对里都有 demand（模块级没有环）。
  - 状态：计划主题 D 最后一项（把没写下来的中间层次序写进架构检查）；切片级循环不在计划里。
  - 状态：已关闭（2026-11-27，§13.306）。九层的次序与层内层级由 `tooling/architecture/layer-map.cjs` 生成 55 条规则，每一条跨切片依赖都有规则管方向，0 违规。

- **L18** [低 / 债务] 〔已关闭｜§13.306〕 架构检查有两条规则指向不存在的目录（2026-11-27，`.build/research/reports/2026-11-27-layering/r3-structure.md`；本机核对过）
  - 事实：`.dependency-cruiser.cjs:63`（`no-runtime-to-development-or-legacy`）的目标含 `test`、`tools`、`core`，`:70`（`no-new-tests-to-legacy-runtime`）含 `core`、`test`；仓库根下这三个目录都不存在。这几项永远匹配不到，读的人会以为还有一棵旧树要防。
  - 状态：计划主题 D 最后一项（删掉失效的配置）。
  - 状态：已关闭（2026-11-27，§13.306）。规则整套换成由层表生成的，架构检查核对层表与 `src/` 下的目录一致，指向不存在目录的规则不会再出现。

- **L19** [低 / 债务] 〔已关闭｜9859916d〕 生产入口写了两份：`ADMITTED_PRODUCTION_ROOTS` 与 knip 的 `entry` 对不上（2026-11-27，`.build/research/reports/2026-11-27-layering/r3-structure.md`）
  - 事实：`tooling/architecture/check-dependencies.ts:36-52` 列 13 个可以没有导入方的模块，`knip.json` 的 `entry` 列 12 个 `src` 入口；knip 列了 `src/hosts/codex/codex-process-launch-profile.ts`，它不是根（`codex-hook-fragment.ts` 导入它），准入清单里的两个 `.d.ts` knip 没有列。同类的双写：宿主与入口的 tsconfig 手列 56 个 `files`，与依赖规则重复守同一个方向；两个生成目录 Biome 都排除，knip 只排除 `src/contracts/generated`。
  - 状态：计划主题 D 最后一项（对应 r3 的 R10：准入清单由 knip 的入口推出，tsconfig 改用通配）。
  - 状态：已关闭（2026-11-29，`9859916d`）。三份 tsconfig 的文件清单改成通配，解析出的文件集合前后相同。准入清单与 knip 的入口核对之后不是同一件事写了两遍：`codex-process-launch-profile.ts` 是 knip 的入口，因为制品构建按名字读它的一个导出；两个 `.d.ts` 在准入清单里，因为没有任何模块导入它们。两张表各自留着。

- **L20** [低 / 债务] 〔已关闭｜§13.306〕 kernel 约 42% 是领域模块，起因是规则说明让共享内容"下沉到 kernel"（2026-11-27，`.build/research/reports/2026-11-27-layering/r3-structure.md`；规则文字本机核对过）
  - 事实：kernel 9,384 行里约 3,905 行是 Demand、pod、需求与窗口认领的领域代码——`active-projection.ts`（1,510 行）、`pod-worktree-receipts.ts`（862）、`requirement-board.ts`（807）、`work-claims.ts`（452）、`next-projection.ts`、`layout.ts` 等，各被五到八个切片引用。kernel 不能引治理层，这些模块只好自带形状、由治理层填进去；随之有重复：`listDemandProjectionDirectories` 与 `listArchivedDemandIds`，`isControlCodePoint` 三份，`realpathOrNull` 在 kernel 与端点各一份。`.dependency-cruiser.cjs:100` 的说明是"垂直切片之间不得互相引用；共享内容下沉到 kernel 或经 contracts 相遇"。
  - 状态：计划第 2 节：模块不搬（一行不删，白动约 70 处引用），只把规则的措辞改成"kernel 放机制，共享的领域代码放治理层"；计划没有把措辞这一处归进哪个主题。
  - 状态：已关闭（2026-11-27，§13.306）。七个领域存储搬到治理层，活动投影拆开；内核 9,342 行变 5,967 行。规则说明改成“共用的代码放在它的依赖允许的最低一层”。

- **L21** [中 / 债务] 〔已关闭｜§13.312〕 手写 `src` 比 v1.2.1 多约 1.2 万行（2026-11-27，`.build/research/reports/2026-11-27-layering/r3-structure.md`；同一种数法按标签逐个量）
  - 事实：手写 `src`（去掉两个生成目录）v1.2.1 是 138,014 行，v1.3.0 143,886，v1.4.0 149,713，v1.4.2 152,594，v1.4.4 151,562，`973ea6b6` 是 150,337（426 个模块）。1.4.4 的锁原语与 1.4.5 前五批合计删了约 2,565 行，仍比 v1.2.1 多 12,323 行。超过 1,600 行的模块 9 个，合计 19,099 行。
  - 状态：计划四个主题合计估计删 1.1 万到 1.3 万行源码（计划第 0 节，估计值）。`r5-journal-recovery.md` 记过 1.4.5 前几批的折扣：批 2 数出 27 个包装、收了 5 个，批 3 数出 626 行、删了约 180 行。
  - 2026-12-07（1.4.12 D0）：已关闭（§13.312）。本条要的是计划的四个主题，已做完，删 23,779 行。此后 1.4.6 至 1.4.11 加了功能，ADR-0035 在 `ac3ae28b` 上量得手写 `src` 140,016 行；那是新的基数，不是本条的余项。
- **L22** [中 / 债务] 〔已关闭｜§13.311〕 能力层有 28 处把请求字段强转成带品牌的标识（2026-11-27，主题 A 收尾批的清点，§13.305）
  - 事实：生成的请求类型把标识与摘要声明成 `string`，切片拿到后写 `as WakeflowDurableId<…>`。证明其实存在（请求 Schema 的模式与领域规则相等，由 `tests/contracts/wakeflow-request-schema-id-patterns.test.ts` 固定），只是写成了强转：编译器看不到这条证明，也拦不住以后新加的字段漏掉模式。另有 6 处在生命周期与需求发布的计划类型里，标识来自内部派生却声明成 `string`。
  - 状态：未开始。做法是让 Schema 生成器给指向标识定义的字段生成带品牌的类型，强转随之删除；排在分层搬家之后。
  - 2026-11-28（§13.310）：第一批完成。强转实际是 36 处（标题里的 28 只数了请求字段的一部分），现已归零；生成的类型按模式带上词法品牌，校验器绑定到生成的 Schema 常量，一条静态测试守住“品牌的强转只在拥有它的模块与生成的代码里”。第二批（编解码里对已由持久文档 Schema 证明的值的重复解析，361 处）进行中；做完后关闭。
  - 状态：已关闭（2026-11-28，§13.311）。第二批去掉约 365 处编解码里的重复解析；没有 Schema 证明的标识各在来源处解析一次。余下 130 处品牌解析调用里 77 处是 Schema 证明不了的值，53 处另见 L27。
- **L23** [中 / 已关闭] 〔已关闭｜§13.315〕 维护预览的阻塞项记号由内层错误的原因拼成，预览出口的码与别处不一致（2026-11-28，§13.308；逐处清单在工作区那一块第二轮的报告里，按读它的公开面分组）
  - 事实：`gitignore-<原因>`、`program-instruction-<原因>`、`external-instruction-<原因>`、`support-memory-<原因>`、`support-gitignore-<原因>`、`window-runtime-<原因>` 及其 `peer-` 变体出现在维护预览的 `blockerCodes` 与 `wakeflow_status` 里，后缀是检查模块错误的原因；因此工作区层有 28 处改名不能删（删了阻塞项会变成预览失败，或记号的文字会变）。另有 10 处喂给预览出口的 `precondition-failed/<source-config|shared-preview|contribution>`：其中一处删掉会让预览里的 `root-scope` 报成 `root-invalid`、`inspection` 报成 `io-failure`，码反而与别的出口一致。
  - 状态：已关闭（2026-11-29，主题 D 批 6，`bedf94b0`，§13.315）。阻塞项记号保留“哪个面加内层原因”的形状：前半段补上了内层错误没有的信息（哪个托管文件或根挡着），不是改名；参考里写明前半段是要报给用户的、后半段是诊断。预览的出口不再把三种失败包成一个原因：根的问题是 `root-invalid/root-scope`，读失败是 `io-failure/inspection`，其余两种是固定的 `precondition-failed/shared-preview`。门被占的分支从预览到不了（重新推导在事务里，回答 `plan-stale`）。`active-workspace-projection-` 只接投影自己的容量原因。
- **L24** [低 / 已关闭] 〔部分｜1.4.14｜核心〕 还有几类公开原因是“标签加内层原因”，两处同类失败的码不一致（2026-11-28，计划第 10 节第 7、9 条）
  - 事实：锁的复合原因 `evidence-lock-<原因>`、`pod-lock-<原因>`、`claim-state-lock-<原因>`、`operation-scope-<原因>`；`observation-file-<原因>`（测试钉着具体记号）；55 处 `failIo` 的 `io-failure/<标签>-<原因>`。Demand 创建事务的失败是 `precondition-failed/transaction`，证据把同类失败报成 `unexpected`。
  - 状态：已关闭（2026-11-29，`a252dc03`，§13.316）。公开原因是出口的标签，内层原因只在 `causeReason`；只有重试能赢的争用是并发冲突，环境与 I/O 的失败是 `io-failure`，Wakeflow 自己的错是 `unexpected`。拒绝参考 209 → 208 个原因。
  - 余项（有意不做或推迟）：证据分段 I/O 的拆分；维护事务表里的 `capability` 与 `source-config`；枚举状态的模板；归档清单缺末尾换行仍报 I/O 失败；维护门的 `runCorrelatedGate` 与账本记录的锁仍用不带拒绝映射的取锁，临界区里抛出的锁错误会被标成门或账本锁的失败（此前就是这样）。
  - 2026-12-07（1.4.12 D0）：部分（方括号里的“已关闭”是当时的话）。余项里两处是今天就在的小缺陷：归档清单缺末尾换行仍报 I/O 失败；`runCorrelatedGate` 与账本记录的锁里抛出的锁错误被标成门或账本锁的失败。去处：1.4.14，前一处随归档读法的重写；其余几处有意不做。去处由维护者 2026-12-07 定。
- **L25** [低 / 债务] 〔已关闭｜§13.312〕 公开结果的 Schema 里声明着两个没有任何类携带的细节字段（2026-11-28，§13.308 收尾的清点）
  - 事实：`claimAuthority`、`eventAuthority` 在 `LEGACY_DETAIL_FIELDS`、`WakeflowPublicMcpErrorDetails` 以及两个工具结果 Schema 的 `refusal` 定义里，源码里没有类带这两个字段。`operationId`、`bindingAuthority`、`publicationAuthority` 各只有一个类携带，而且它们的出口都自己翻译，这张表对它们只是没被翻译就逃出来时的兜底。
  - 状态：未开始。删它们会改两个工具的结果 Schema，放进主题 C“一个工具一次登记”那一批。
  - 状态：已关闭（2026-11-28，§13.312，`98585872`）。两份结果 Schema 的 `refusal` 定义与错误细节接口去掉五个从不出现的顶层字段，`LEGACY_DETAIL_FIELDS` 不再列 `claimAuthority` 与 `eventAuthority`。
- **L26** [低 / 已关闭] 〔已关闭｜§13.314〕 基础层内部组合原语之间的翻译（2026-11-28，计划第 9 节第 1 条）
  - 事实（2026-11-29 按设计研究重写）：基础层内部有 379 处翻译，只有 71 处只换类名，250 处添了阶段、操作数、失败的那一步或正在读的记录。被翻译的 242 个“下层类加原因”里有 128 个在不同的上层原语或阶段里是不同种类的失败，所以原因的分组不是下层错误自己能算出来的。最长的链 5 跳，都在读取、树与制品一族；登记时写的“托管文本一族的残余”在工作区层，归“读取者翻译”与 L23。
  - 状态：已关闭，不做（2026-11-29，[计划](../reviews/2026-11-27-1.4.5-layering-plan.md)第 17 节末）。基础层的形状留下，规则写进[资源处理标准](../standards/resource-handling-standard.md)第 14 节：原语的错误类是它的接口。研究量出的真正不对的地方在公开边界（持续的“读的时候变了”被报成 I/O 失败、`parent-changed` 的两种读法），归 L24 与 B25。
- **L27** [低 / 已关闭] 〔已关闭｜§13.317〕 事件版本编解码器跑了事件数据的 Schema，却把数据当未知类型交回（2026-11-28，§13.311 收尾的清点）
  - 事实：`governance/demand/event-sourcing` 的版本编解码器对每种事件的数据做了 Schema 校验，返回值却是未知类型，所以事件、决定器、回调与计划的编解码里还有 53 处对标识和摘要的解析去不掉。
  - 状态：已关闭（2026-11-29，主题 D 批 7，`f0009ea2` 钉子、`7c854d19` 事件、`8b642d70` 命令，§13.317）。事件与命令在内存里有类型，唯一从未知值到事件的一步是读盘时的解码；去掉 47 处对已证明的值的品牌解析，`src` 净减 854 行；动手之前钉住的事件、提交、快照、日志字节与每种命令的 `commandDigest` 都没有变。
- **L28** [低 / 债务] 〔部分｜搁置｜核心〕 Demand 聚合在每次转移之后把整份状态重新校验一遍（2026-11-29，主题 D 的盘点）
  - 事实（2026-11-29 量过，13 个测试工作区状态的副本，627 个事件）：每个事件约三次整份状态的解析（转移收尾、演进函数对传入状态、聚合解析里还有一次），合起来是完整重放的 14–15%、一次追加 4–6 毫秒、从快照加载约 1 毫秒。三处都去掉的对照里每个事件的状态摘要都复现、末状态字节相同。22 条不变量里只有三条靠这次解析：冻结、继续时重复的补充包、测试目标历次尝试之间标识不重复。
  - 状态：三次里的两次已随 L27 去掉（演进函数对传入状态的解析、聚合构造里的解析；`7c854d19`）。余下的方案——转移构造有类型的冻结值、每份要落盘的状态只断言一次、继续时的重复补充包加一条守卫——这一版不做（[计划](../reviews/2026-11-27-1.4.5-layering-plan.md)第 17 节末）：行数持平，要先钉住每个转移分支的状态摘要、冻结的输出与快照字节。
  - 2026-12-07（1.4.12 D0）：去处：搁置，维护者 2026-12-07 定。
- **L29** [低 / 债务] 〔部分｜搁置｜核心〕 主题 D 做完之后的几处余项（2026-11-29，批 2 的报告）
  - 事实：① 证据发布的几个结果字段只有测试在读（完成结果的 `transactionDigest`，退役结果的 `transaction`、`transactionDigest`、`loaded`，健康结果的 `loaded`），以及三个返回值早已被丢弃的私有辅助函数；② 约 70 个文件里有约 200 处内联的 `signal === undefined ? {} : { signal }`，是表达式不是函数副本，改成 `signalOptions` 只是统一写法；③ `tests/capabilities/evidence/decide.test.ts` 里测的是一个治理层的函数，没有对应的镜像测试文件；④ 发布出去的助手脚本源码里有一句注释提到已经不存在的常量名，改它就是改发布字节，等那份字节下次变动时顺带。
  - 状态：未开始；不挡这一版。
  - 2026-12-03（1.4.11 第 B6 批）：④ 关闭——`shared/workspace.mjs` 里那句说按角色的 MCP 规则"必须等于 `WAKEFLOW_CLAUDE_CODE_MCP_PERMISSION_RULE`"（这个常量早已不在），改成说这张表在装配发布字节时由服务端的 `claudeCodeMcpPermissionRulesFor` 填入；与 Y27 同一次助手字节变动。①②③ 照旧。
  - 2026-12-07（1.4.12 D0）：去处：搁置，维护者 2026-12-07 定。
- **L30** [低 / 债务] 〔开放｜1.5.0｜核心〕 `lifecycle.escalate-demand` 这个命令在 `src` 里没有产生方（2026-11-29，L27 执行中看到）
  - 事实：决定器接受这个命令并产生 `lifecycle.demand-escalated` 事件，但没有任何能力构造它，只有测试构造；升级是由评审决定的命令在决定器里带出来的。
  - 状态：未开始。要定的是它是一条还没有接上的入口，还是可以连同它的分支一起删（事件类型本身在历史里，解码要留）。
  - 2026-12-07（1.4.12 D0）：去处：1.5.0，维护者 2026-12-07 定。
- **L31** [中 / 债务] 〔部分｜1.4.14｜执行组〕 窗口绑定有三处写、五个读者四套规则，窗口定位有两处写、三个读者（2026-12-01，[本地数据地图](./local-data-map.md) 第 6 节第 1 条）
  - 事实：创建在绑定存储里，替换与退役直接写在端点能力里，传输退役另有一处删除；读者是存储、hook 一侧的结构化读取、状态栏、两个 helper，"这条绑定指的是不是这个会话"各有各的判法。1.4.10 新加的"认调用窗口"在服务进程里，走的是 hook 一侧的读取。
  - 排期（使用者 2026-12-01 同意）：替换与退役收进绑定存储是纯重构，1.4.11；读者一侧与 L33 一起设计。
  - 2026-12-02（1.4.11 第 B1 批）：写入一半已做。替换与退役成为绑定存储自己的两个操作，只在存储的锁内拿到的上下文里调用；端点的 replace、decommission 与传输退役都经它写，替换值整份渲染（`launch` 那张开放取值表里多出的名字照写），写原语的失败原样交回调用方命名，所以拒绝原因（`binding-replace`、`binding-retire`、传输退役的 `effect`）、`causeReason`、文件内容与次序都不变，没有 Schema 改动。仍开着：读者一侧（hook 一侧、helper、状态栏，五个读者四套规则）与窗口定位的第二个写入口（传输退役里的定位删除），1.4.12 与 L33 一起设计。
- **L32** [中 / 债务] 〔开放｜1.4.14｜层外〕 hook 记录有两套解析，"落地"与"对话过"各写了两遍（2026-12-01，同上第 2 条）
  - 事实：服务端经 kernel 的解析，helper 经自己的片段；什么算一条记录、读不出的文件怎么办（状态跳过、端点失败、helper 拒绝）各不相同；落地一个取调用方筛过的第一条、一个取保留期里最新的一条。只有"被清空"那条规则有共用的测试向量。
  - 1.4.10 第 3 批加了共用的测试向量（`tests/hosts/claude-code/claude-code-landing-conversed-rule.test.ts`）："对话过"两边一致。"落地"有三种情形两边指向不同的记录，向量把现状钉住、两边的规则都没改——① 同一句提示记了两次：都说落地了，服务端取签发之后最早的一条、helper 取最新的一条，helper 打印的记录标识与服务端存进结局的不同，不影响接受；② 只有签发之前的记录：服务端不算，helper 算（它没有签发时刻这个界）；③ 签发之前有一条完整的、之后有一条被改过的：服务端按标识认后一条，helper 按摘要认前一条。②③ 可能出现在重发之后（同一个许可标识、新的准备时刻，读代码推出，没有跑过）：helper 会说"已经落地"而拒绝再贴，服务端对新一代却找不到落地。服务端是权威。
  - 排期（使用者 2026-12-01 同意）：helper 不再自己推、由调用方把"查看"的结论带给它，1.4.11；②③ 在 1.4.10 的 tmux 一轮里走一次重发来核实。
  - 2026-12-02：1.4.10 的 tmux 一轮没有走到重发（门日志 §13.335），②③ 仍只是读代码推出的，没有核实。
  - 2026-12-06：1.4.11 的 tmux 一轮第 19、20 行走了重发。② 的推断不成立——服务端落地的下界是信封第一次准备的时刻（`delivery/service.ts` 读 `envelope.preparedAt`），重新武装沿用同一个信封、同一个时刻与逐字相同的 prompt，之后再准备被 `target-phase` 拒绝、同键重放交回原来的信封，没有“同一个许可、新的准备时刻”。所以“先记为发送前失败、之后才落地”的那一次粘贴，服务端认作新一代的落地，与 helper 的 `already-landed` 一致，不会卡住；③ 同理走不到。① 属实，而且两边点名哪一条记录取决于时机：`deliver --force` 之后 helper 立刻返回，读到的常是第一条。第 B8 批补一条能力测试钉住下界；一轮文件的那一行改为断言实际的行为（T3）。
  - 同日记下的一处小口子（读代码，没有跑到）：一份已记为发送前被拒的投递，它的 prompt 在窗口转给另一份投递之后才落地时，没有任何东西点出它；导入时它被算成“许可的 prompt”而不是任务包之外的。要一次声明失败之后的迟到粘贴，tmux 的 helper 自己不会产生。只登记。
  - 2026-12-07（1.4.12 D0）：去处：1.4.14（路线图第 4 节，随“每种数据一个读法”）。
  - 2026-12-07（1.4.12 T0a，门日志 §13.361）：落地规则的对拍进了测试（`tests/tooling/metrics/landing-rule-differential.test.ts`，每一条认可的差别都要被命中）。desktop 助手只凭摘要的 `landing` 形式是 ADR-0027 决定 6 留下的旧用法，已发布的文字不产生它；收这一条时把它去掉，或留一句说明。“被清空”的规则另有一条性质对拍（`tests/hosts/claude-code/claude-code-cleared-session-rule-property.test.ts`）：助手的读法只看绑定会话最近一次结束之后的记录，所以只在每次 `/clear` 都开一个新会话标识时才接得上（两种传输上观察到的都是这样）；标识若被沿用，助手会漏掉服务端找得到的后继，没有见过。同一处还有两点不改行为的重复：助手那条规则里一处 `>` 与 `>=` 的等价比较（被后面的检查盖住），hook 记录存储里认不出的事件名挡了两次（`namePrefilter`、`scanEntry`）。
- **L33** [中 / 债务] 〔开放｜1.4.14｜层外〕 服务进程之外的读者各按自己的规则读配置（2026-12-01，同上第 3 条）
  - 事实：校验器之外还有 hook 一侧的结构化读取、helper、状态栏、"认调用窗口"四个读者；账本根的规则在写守卫与 helper 里不一样。原因是这些进程不能带运行时的校验器。
  - 排期（使用者 2026-12-01 同意）：连同 L31 的读者一侧写一份设计（进程外的读者只有一种读法），过一遍挑错再裁决。
- **L34** [中 / 债务] 〔开放｜1.4.14｜核心〕 归档有三个读者、两处枚举（2026-12-01，同上第 4 条）
  - 事实：归档模块严格解析清单，归档定位按结构读并宽松地读事件（读不出的提交跳过），维护者工具另有自己的解析。归档页一次渲染把同一份归档用两种读法各读一遍。
  - 排期（使用者 2026-12-01 同意）：新的测量工具只走严格的读法（从制品里加载已编译的模块），并量一次两种读法在现有归档上是否一致；运行时一侧合成一个读取模块，1.4.11。
  - 2026-12-02：两个新命令只经已编译的运行时模块读归档，没有自己的解析；宽松与严格两种读法在 54 份测试归档上逐项相同（提交数、事件数、次序、时刻、数据），断了链的提交只有严格的读法拒绝。可以合并；真实账本读过一遍再动手。
  - 2026-12-07（1.4.12 D0）：去处：1.4.14（路线图第 4 节）。
- **L35** [低 / 债务] 〔已关闭｜§13.341〕 六种数据写了没人读（2026-12-01，同上第 4 节末）
  - 事实：强制释放认领的回执；每份归档里的 `verify-report.json`（清单里有它的摘要，也没人比对）；工具类 incident 的内容；窗口运行投影的内容（只比字节看新不新）；使用记录里的 pod 位置；hook 记录里的会话标题。
  - 排期（使用者 2026-12-01 同意）：1.4.11 逐项定去留——留着的写明给谁用，否则删。
  - 2026-12-02（1.4.11 第 B1 批，按 [1.4.11 计划](../reviews/2026-12-02-1.4.11-plan.md)第 5 节的裁决）：关闭。只停了一种写入：hook 观察器不再记会话标题（标题是使用者的选择，除了写入的一方没有读者），新记录没有 `sessionTitle` 键，读者照旧读得出带着它的旧记录（像别的认不得的键一样略过）。其余五种留着，[本地数据地图](./local-data-map.md)第 4 节末逐种写明读者：强制释放的回执——维护者手工排查（那次强制释放唯一的记录）；每份归档里的 `verify-report.json`——维护者手工（归档布局的一部分）；工具类 incident 的正文——维护者；窗口运行投影的内容——按字节比较的那一处（可以重建的投影）；使用记录里的 pod 归属——维护命令（1.4.10 的 `wf metrics usage` 已经在读）。
- **L36** [中 / 缺陷，两传输共用，1.4.10 的 tmux 一轮] 〔已关闭｜§13.341〕 重开一个开着的窗口时，新会话按配置的启动取值起来，那个会话原来的模型与权限模式不保留（2026-12-02，门日志 §13.335）
  - 事实：在 `/clear` 之后被认下、之后没有对话过的会话，宿主不能恢复（Y11）；下一次插件更新时判断给的是 `stale/launch-and-bind`（`status` 的 `stale-window-relaunch`）——关掉、按配置重开、换绑。现场那个窗口此前被使用者切成手动权限模式，重开之后是 auto。认下之后没有对话就会走到这一步，所以不算少见。恢复与原地重启不受影响：1.4.10 起它们不带模型与权限模式，宿主自己保留；同一轮前一半里切成手动的窗口经恢复之后仍是手动。
  - 1.4.10：只改文字（`6709f12c`）。窗口参考写明重开一个开着的窗口不保留模型与权限模式；往那个窗口投递任何东西之前，Controller 点名这个窗口并说出这一点。同一轮的 H 在改过的构建上核对：Controller 照文字点名并说明了，是重开之后、投递之前说的，使用者对要不要重开没有插话的机会。
  - 排期：1.4.11，与 H18 是同一个机制——记下"这个会话最后的取值"，恢复时用（强度），重开时也用（模型、权限模式、强度）。到时要定的三点：只有 session-start 记录的会话，它的权限模式算不算观察到了；哪些模式可以带过去（配置本身写不出来的模式一律不带）；两种传输同一批。
  - 2026-12-02（1.4.11 第 B2 批）：关闭。重开时权限模式取"接替链的记录上最后一个（链上没有时取绑定里上一次带过去的）"与"现在配置的"里较紧的那个（计划第 3 节的表；`plan`、`dontAsk` 与认不出的不带）。三点的答案：只有 session-start 记录的会话没有观察到，取绑定里带过去的或配置；配置写不出的手动可以带（它比配置紧，草案"配置写不出的一律不带"不再成立）；两种传输同一批——tmux 的重开参数带它，desktop 设权限模式的那一步带它（配置的 `bypassPermissions` 在 desktop 上设 `auto`）。登记与换绑把带上的取值写进绑定开放取值表的 `sessionPermissionMode`、`sessionEffort`（只在会话的取值被带上时写，执行摘要不覆盖它们，status 的逐项比较不看它们），所以重开之后还没对话过的会话再被重开时不再回到配置。重开之后、投递之前 Controller 点名 `launchValues` 里来源不是 `configured` 的每一项（H21）；1.4.10 那句"重开不保留"收窄到手设的模型（H19）。余项：H19、H20、H21，desktop 的强度 X40。两种传输的现场都没有走（tmux 一轮在部署之前，desktop 一轮在版本末）。
- **L37** [中 / 缺口，两传输共用，1.4.10 的 tmux 一轮] 〔部分｜等真实发生｜执行组〕 `status` 读记录、不读屏幕：被换了对话的窗口与 Wakeflow 服务断开的窗口它都看不见，前者还被当成 Controller 的事（2026-12-02，门日志 §13.335）
  - 事实：使用者用 `/resume` 换了对话的窗口，`status` 给的是 `stale-window-resume`、责任方 Controller，带观察的查看给的是 `switched/ask-user(session-switched)`；所以收尾时 `next` 一直点名 Controller，而这件事只有使用者能解开。服务断开的窗口在 `status` 与查看里都看不出（查看是 `nominal`）。现场里 Controller 两次只凭 `status` 对使用者说其余窗口都正常，当时一个窗口跑着另一段对话，另一个没有 Wakeflow 服务。
  - 1.4.10：只改文字（`6709f12c`）。`status` 没有点名的窗口是没有看过；不要因此说别的窗口都正常。
  - 候选（1.4.11）：让记录说出来——绑定会话的结束原因（换对话时旧会话那条 `session-end` 写什么，1.4.10 设计第 8 节列为还没量），或问过使用者的那一问的记录——`next` 据此点名使用者。
  - 2026-12-02（1.4.11 第 B3 批）：换了对话的一半已做，用的不是上面的候选，是记录里本来就有的事实。窗口判断早已给 `switched`（请使用者），status 现在给它自己的路线 `window-session-switched`：归使用者、不带工具，排在窗口路线的最后、维护与投递之前，摘要档列出它，只有它要做时它就是 `next`；它先于过期路线——版本旧了的这种窗口不再是 Controller 的 `stale-window-resume`（恢复会把绑定的会话换回来，换掉使用者换进去的那一段），verify 照旧按运行身份把它算进 `windows-stale`（它的进程确实旧），那道门与 verify 自己的 `next` 不变。窗口参考写明这条路线的意思与 Controller 对使用者说什么（哪个窗口、在跑另一段对话、留哪一段归使用者），不往它送、不重启它、不替使用者换回去，也不因此停下别的事。结果 Schema 里的前沿是自由的字符串，没有 Schema 改动。限度：status 不带观察，只有绑定会话的开始记录带着宿主进程号、同一个进程之后又以 `resume` 开始了一个没有绑定的会话时才认得出；进程号从 1.4.7 第 4 批起就写在每条会话起止记录上（计划写的是 1.4.10 起，对照代码是 1.4.7，1.4.10 加的是读它的一方），更早开始的会话照旧走过期路线或没有路线，带观察的查看照样认得出。仍开着：服务断开的那一半——它不留任何记录，status 与查看都看不出，文字仍说 status 没点名的窗口是没有看过。tmux 与 desktop 的现场都没有走。
  - 2026-12-02（同一批，独立评审之后）：① 换进来的那段对话结束之后（使用者退出了它、关掉了窗格）不再算换了对话：会话事实里"进程接着跑了别的会话"要求那个会话没有结束记录，否则 status 会一直把窗口点给使用者、挡住它后面的路线；判断随之回到绑定会话自己的记录（结束了而能恢复的是 `absent-resumable`，带观察的查看同样给出找回来的步骤）。② "不往它送"由代码守住：`wakeflow_prepare_delivery`（含同键重放）与 `wakeflow_rearm_delivery` 在记录说窗口换了对话时拒绝为 `window-session-switched`，`details` 点名窗口、路线与下一步归使用者，不取声明；记录说不出时不拒绝；服务端只读记录，Controller 照旧不先去看窗口；两种传输都经它。③ 窗口参考写明使用者回答之后的路：回到绑定的对话——使用者在那个窗口里 `/resume`，或 tmux 上经使用者同意用助手的 `resume --in-place` 在原窗格里换回去；留下那段对话——只有 tmux 上 Controller 自己的窗口能绑定它（助手的 `self` 加 `replace`）。余项：① 留下换进来的对话没有路——同伴窗口在两种传输上、Controller 自己的窗口在 desktop 上都绑定不了它（`rebind` 只认清空的接续，收养在进程换过会话时拒绝），那样的窗口在重新登记（征得同意关掉重开）之前收不到投递；② 签发之后、粘贴之前才换的对话看不见：许可已经发出，助手的 `deliver` 不核对窗格里跑的是谁；③ 被清空、还没认下的窗口要不要同样拒绝投递，这一批没有做，第二次遇到同类问题时决定。
  - 2026-12-02（同一批，第二次评审之后）：① `/resume` 之后又在换进来的那段对话里 `/clear`，此前会从 status 与拒绝两边漏过（进程跑的会话由清空开始就一律不算）；现在沿清空链往回走，走不到绑定的会话就仍算换了对话，走得到的是绑定会话自己的清空，答案不变；代码修了，status 与 prepare 各有一例。② 记录上的"换了对话"有两种情形不会自己消失，而它现在挡投递：换进来的会话没留结束记录就死了（窗格被杀，没有量过），或一个新的 `claude --resume` 进程用上了死掉的窗口的进程号（宿主给它的来源也是 `resume`，与会话内的 `/resume` 分不开）。出路是有的：使用者说那段对话结束了或窗口关了时，Controller 带新的观察查看那个窗口，判断给不在场与找回来的步骤，找回来之后绑定的会话有了更新的开始，记录不再说换了对话；窗口参考与拒绝的指引都写明了这一步。两种情形本身仍登记为限度。③ `next` 命令加了一处停：调用被拒、`details.nextOwner` 不是 Controller 时停下问使用者，不重试——带 Demand 的 status 的 `next` 仍是那一步投递，与拒绝不一致是有意的（路线归使用者，Demand 的那一步归 Controller）。
  - 2026-12-03（1.4.11 第 B6 批，整版评审 M1、S2）：上面两条记的①（那段对话结束就不再算换了对话）与"换过之后又清空"在真实宿主上原本是死的：观察器只为每个会话写开始，结束与别的事件只写绑定的会话，而换进窗口的会话没有绑定，它的结束记录从来不写；两条规则的测试都是手写记录通过的。现在观察器为每个匹配工作区里的会话写起止两种记录（形状不变，只有元数据），两条规则才读得到记录；状态与准备投递的测试各有用例经真实的观察器写记录。读结束记录的地方逐一核过：`movedOnIn`、`predecessorOf` 与接续规则按"任何会话都可能有结束记录"写；端点的释放认领与退役核实只看绑定会话；助手的 `latestSessionEnd` 只查绑定会话；普查按会话计提示、压缩与清空，结束记录不进这几项，但进它的记录总数与"读全了没有"（全部事件 16,384 条的上限），每个没有绑定的会话至多多一条。另：清空（没认下）、换对话、再清空，此前会被当成被清空的窗口交给 Controller 认下使用者的那段对话；接续规则现在要求从接续沿清空链往回走得到绑定的会话，服务端与助手片段同一条、共用向量，这一批改了两边。仍是限度：窗格被直接杀掉、宿主来不及写结束时没有结束记录；一个新的 `claude --resume` 进程用上死掉的窗口的进程号（来源同样是 `resume`）——两种都靠带观察的查看出去，文字写明了。宿主在会话内 `/resume` 时给原来的会话写不写结束、写什么原因，仍没有量过。
  - 2026-12-03（同一批，B6 的评审之后）：① 观察器写中间每个会话的清空结束之后，沿清空链往回走每清空一次长一步，接续规则与"换过之后又清空"原本走到八步就停——一个窗口里九次没认下的清空会丢掉接续：status 没有路线、准备投递照常签发、粘进没有绑定的会话。两边（服务端与助手片段）的这一步都去掉了步数上限：正常的记录里每一步都严格往前，走得到头；异常的记录可能绕回来，所以走过的会话不再走第二次，步数不超过会话数；共用向量里加了九次清空的一组。仍有八步上限、只偏向安全一侧的两处：运行时身份沿清空链的查找（超过时窗口读作 `unverified` 而不是 `stale`）与会话取值的接替链（超过的部分照配置）。② 维护重装助手之前，工作区里旧的助手照旧用旧的接续规则：新规则认的接续是旧规则认的子集，所以 status 给出的 `window-session-cleared` 路线不会碰上旧助手拒绝；但"清空、换对话、再清空"时，使用者要换回去而 Controller 跑旧助手的 `resume --in-place`，它以 `session-cleared` 拒绝并提示 `rebind`，旧的 `rebind` 会接上使用者的那段对话、`replace` 也收下（不核对接续）。status 与 verify 在助手过期时先点名维护重装（`host-settings-assets`），照它的次序就不会走到这一步。
  - 2026-12-07（1.4.12 D0）：去处：等真实发生，维护者 2026-12-07 定。
- **L38** [低 / 文字与宿主行为，1.4.10 的 tmux 一轮] 〔部分｜1.4.14｜核心〕 继续与重启时发出的那句话不说是谁发的，而且是英文（2026-12-02，门日志 §13.335）
  - 事实：① Controller 原地重启自己时，宿主把那次调用连同前面那一句告知从对话记录里截掉，原处是一行合成的文字，事后无从核对"重启之前先告诉使用者一句"做了没有（宿主行为）；② 一个目标把 Controller 推的继续短句当作使用者的指示，写进了报告的"任务包之外收到的指示"——Wakeflow 自己数的提示是对的（推一句 1、外来 0），Controller 照这个数；③ 继续与重启的短句是英文，一个中文工作区的 Controller 重启之后有一段工作文字用了英文，最后的汇报又回到中文。
  - 方向：短句说明是谁发的，用工作区的展示语言。
  - 排期：1.4.11，低。
  - 2026-12-02（1.4.11 第 B3 批）：关闭（② ③ 的文字一半）。两个助手推的继续短句（tmux 的 `nudge` 与 `resume --in-place --undo-clear`，桌面的 `nudge` 印出来交给 Controller 发）与 tmux 上 Controller 原地重启自己之后的首条 prompt 按工作区的展示语言给（`en`、`zh-Hans`，认不出取英文），开头说明是 Wakeflow 的 Controller 发的、不是使用者的指示；`--text` 仍然换掉继续的那一句。两张表是 Claude 宿主模块里按语言定型的常量，经构建期记号进助手。服务端只按 nudge 记录里的摘要认推的那一句、不看文字，所以工作区里还没被维护重装的助手推的 "Continue." 照样认得出（测试把旧句与两种新句放在同一次归类里）；助手的字节变了，更新之后 status 与 verify 先点名维护重装（`host-settings-assets`），这期间旧助手照旧推旧句。目标技能加了一句：只求继续、说明来自 Wakeflow 的 Controller 的那一句不是使用者的指示、不改任务，不写进任务包之外的指示。① 是宿主行为，照记录不变。两种传输的现场都没有走（tmux 一轮在部署之前，desktop 一轮在版本末）。
  - 2026-12-06：第 ③ 点只为助手的短句关闭。发布的文字里没有一处说对使用者用哪种语言。1.4.11 的 tmux 一轮里重启之后新开的初始化会话用英文回答（工作区语言是中文，使用者只打了一条英文的命令）。随后的走查里（窗口都在 high 上）用英文的更多：初始化会话的第一轮，Design 在使用者写中文时的那一问，Controller 的认领报告、上报与收尾的报告，产品窗口与 Test 的报告正文；Controller 的派发报告、Test 在窗格里的小结是中文。第 B8 批先在初始化命令里补一行（已有工作区用指令文件的语言）；各技能里的一句通用规则要放宽一步预算，放在 1.4.12 的文字批次，与 K30 降低默认强度同一版，因为强度降低之后这类滑动可能更多。
  - 2026-12-07（1.4.11 的补充一轮，§13.351）：发出去的那一半成立——继续的那一句是工作区的语言并点明发的人，目标的报告没有把它列进外来的指示；Controller 重启自己之后的提示也是。初始化会话从第一句起说工作区的语言（第 B8 批加的那一句）。没有成立的是 Controller 对使用者的汇报：整轮都是英文（工作区是简体中文），只有确认卡片是中文。语言的规则仍归 1.4.12 的文字批次。
  - 2026-12-07（1.4.12 D0）：去处：1.4.14（维护者 2026-12-07）：不合 1.4.12 收文字的规则（没有死路，或按设计在投递时接住）。
- **L39** [低 / 债务] 〔开放｜1.4.14｜执行组〕 "会话最后的取值"有两份：status 自己按会话扫一遍（2026-12-02，1.4.11 第 B2 批；挑错 M2）
  - 事实：status 在 `workspace-observation.ts` 里按会话取"最近一条带值的记录"的权限模式与启动模型（每个会话各算，不沿清空接替链）；登记工具的 inspect 用 `window-session-choices` 沿接替链取。两份对绑定会话自己有记录时给同一个权限模式，只在"认下之后还没对话"的会话上不同（status 报 null，inspect 取前任的）。这一批按决定没有把 status 换过去。
  - 排期：1.4.12，合成一份（会话事实索引给出沿链的"最后取值"，status 与 inspect 读同一份）。同一批里把沿清空链往回走的两份（`window-session-choices` 的 `clearedSessionChainOf` 与 `cleared-session-link` 的运行时身份查找）合成链接上的一个操作。
  - 2026-12-07（1.4.12 D0）：去处：1.4.14（路线图第 4 节，同一处代码）。
- **L40** [中 / 债务，ADR-0035 后果，第 3 条与第 7 条] 〔开放｜1.5.0 之后｜核心〕 核心组里仍读窗口与传输的几处，以及核心与执行组之间的双向引用（2026-12-07，1.4.12 D0 登记）
  - 不合第 3 条的（ADR-0035 后果一节，在 `ac3ae28b` 上读）：`src/capabilities/observation/service.ts` 的传输事实、过期判定、窗口判断与带窗格、`relocate`、`mark` 的过期路线；`src/application/observation/workspace-observation.ts` 的启动取值与权限模式；kernel 里助手的推送记录（`src/kernel/helper-observation-file.ts`）由核心评审读（`src/capabilities/result-review/service.ts`）；核心注释点名 Codex（`src/governance/delivery/delivery-outcome.ts`）。
  - 双向引用（第 7 条）：执行组引用核心（`application/observation/window-delivery-facts.ts` 读工作声明、Demand 与越级提示；`workspace/host/wakeflow-window-route.ts` 读的 `governance/pod` 在 ADR-0035 里是混合，不算在内）；核心引用执行组（`capabilities/observation/service.ts` 读窗口事实与判断）；`src/hosts/claude-code/` 下 6 个文件引用 `configuration/wakeflow-config.js`。
  - 排期：ADR-0035 不搬代码、不改到 1.5.0 为止各版的范围；1.4.12 的某一批改到这些地方时顺带改，否则去处是 1.5.0 之后。`nudgePrompts` 那一处单独见 L41。
- **L41** [低 / 债务，ADR-0035 后果，第 3 条] 〔开放｜1.5.0｜核心〕 `nudgePrompts` 是持久事件的成员，名字带着窗口的做法（2026-12-07，1.4.12 D0 登记）
  - 事实：`src/governance/result/target-session-prompts.ts` 的 `nudgePrompts` 写进结果事件（`target-result-recorded-event-data-v2.schema.json`），改它是持久格式的改动（ADR-0031 决定 7）。
  - 排期：结果事件数据本来要在 1.5.0 升到 v3（s7 的 R6、R7，读者见 C19）；随那一次升版改名或改形状，不单独升一次版。去处由维护者 2026-12-07 定。
- **L42** [低 / 文字，ADR-0035 后果，第 11 条] 〔开放｜1.4.14｜宿主会话层〕 随制品发布的文字与占位取值里两种传输混在一处（2026-12-07，1.4.12 D0 登记）
  - 事实：Codex 制品里的 `windows-and-pods.md` 提到 tmux 11 次；Claude Code 的占位取值一个值里混着两种传输（`src/hosts/claude-code/claude-code-agent-text-profile.ts`）。
  - 排期：1.4.14 的“按传输拆文字”（原排 1.4.15，路线图第 2 节的增补并进 1.4.14）。
- **L43** [低 / 债务，ADR-0035 后果，第 11 条] 〔开放｜1.5.0 之后｜执行组〕 共享的路由类型带 `transport` 与桌面专有的 `desktopSessionId`，进了三份公共结果（2026-12-07，1.4.12 D0 登记）
  - 事实：`src/workspace/host/wakeflow-window-route.ts` 的路由类型带这两个成员，进准备投递与评审的三份公共结果（`src/capabilities/delivery/service.ts`、`src/capabilities/result-review/service.ts`，三份结果 Schema 里是封闭的枚举）。去掉它是公共输出的改动，要随读它的文字一起改（`desktop-flow.md`）。
  - 排期：公共输出的改动不在 1.5.0 之前做，去处是 1.5.0 之后。
- **L44** [低 / 债务，ADR-0035 后果，第 11 条] 〔开放｜1.5.0 之后｜宿主会话层〕 Claude Code 的 hook 画像凭 `TMUX` 环境变量、不凭配置，在两种传输上都跑 tmux 投影（2026-12-07，1.4.12 D0 登记）
  - 事实：`src/hosts/claude-code/claude-code-hook-observation.ts` 看到 `TMUX` 环境变量就做 tmux 那一侧的投影，不看工作区配置的是哪一种传输。
  - 排期：没有现场问题，不在 1.5.0 之前做，去处是 1.5.0 之后。
- **L45** [低 / 债务，ADR-0035 后果，第 4 条] 〔开放｜1.5.0 之后｜执行组〕 `clearedSessionRebind === "helper-observation"` 一个事实两种意思（2026-12-07，1.4.12 D0 登记）
  - 事实：这个传输事实被借来表示“能凭进程认出会话”（`src/application/observation/window-facts.ts`、`window-switched-records.ts`、`src/capabilities/delivery/service.ts`）。第 4 条要求判断或核心能力要读的行为事实各有其名、每个宿主都填。
  - 排期：拆成两个事实要动传输事实与三处读者，不在 1.5.0 之前做，去处是 1.5.0 之后；1.4.12 的 E1 或 E3 若改到这几处，随那一批改。去处由维护者 2026-12-07 定。
- **L46** [低 / 测试，ADR-0035 后果] 〔开放｜1.5.0 之后｜—〕 宿主知识清点测试的词表看不到 `desktopSessionId`、`helper`、`nudge`（2026-12-07，1.4.12 D0 登记）
  - 事实：`tests/tooling/architecture/host-knowledge-inventory.test.ts` 的词表没有这三个词。它是第 4 级的维护者测试，不是运行时防御，扩词表不受“不加守卫”约束。
  - 排期：ADR-0035 说随上面 L40 至 L45 的修正一起扩，去处跟着它们，是 1.5.0 之后。
- **L47** [低 / 债务，维护者工具] 〔开放｜搁置｜—〕 删掉 `wf capture` 之后，留下的读写模块里还是 capture 的名字（2026-12-07，1.4.12 D0 登记）
  - 事实：D0 第 2 部分删掉 `wf capture`（裁决 6），只把读写模块留下、改名为 `tooling/verification/record-io.ts`（`wf doctor` 与 `wf live receipt` 用它）；`CaptureError`、`requireCapture` 与 `capture-*` 的错误码没有改名，因为两条命令把它们当 `code` 打出来，`tests/tooling/live/receipt.test.ts` 钉着 `capture-invalid-json`。图册里的旧路径见 M4。
  - 排期：改名会改打出来的码，是一项裁决；没有现场问题，先搁置。
- **L48** [低 / 缺陷，1.4.12 T0a 的性质测试钉住的现状] 〔开放｜1.5.0 之后｜核心〕 Markdown 章节的解析有三处与写的人想的不同（2026-12-07）
  - 事实（`tests/kernel/markdown-sections-property.test.ts` 钉着，都没有改）：`## Use C#` 得到的标题是 `Use C`（结尾的 `#` 被当成闭合记号）；缩进 1 到 3 个空格的 ATX 标题不认；`normalizeMarkdownAnchor` 在 `ℌeading` 这样的输入上不是幂等的（冻结的旧算法，改它要动已有的锚）。
  - 影响：需求与落地文档里这样写的标题，章节名或锚与写的人看到的不一样；没有在真实的需求包上见过。
  - 状态：只登记。

## M. 文档权威与残留跟踪：已知问题会从汇总里掉出去

中。残留项只以散文形式分散在 30 多个 gate-log 章节里，每次汇总都只从某一段章节里收集，更早的就掉了，权限和 locator 问题就是这样躲过了清理轮和全项目评审。计划、对齐台账、需求总览和已发布的 skill 里都有已过时或与代码不符的描述。

- **M1** [中 / 缺口] 〔已关闭｜§13.132〕 没有统一的残留和决策登记：§13.130 的“全部残留”表不全，有一行说过头了，更早的残留和 ADR 未决问题没人跟踪（计划阶段 0；状态：已完成（§13.132）：本表）
  - 说明：“记录了但不做”和“等用户裁决”混在一起，每次汇总只看一个窗口内的章节，更早的就掉出去了。helper 权限和 locator 这两个 §13.119 的问题，就这样同时躲过了清理轮和全项目评审。
  - 证据：§13.130 表（L3786-3803）只从 §13.122-§13.129 收集；§13.119 的 locator 路径、helper 允许规则、pasted_content shell（L3442）都不在里面；§13.110 D1（prepare_delivery 预览，L3240“留待裁决”）一直没有裁决；§13.114 同宿主之外的 peer 投影残留（L3328）仍然开着：pod/service.ts:487-505 只退役 context.facade.resourceProfile；第 1 行称 D8 已经“有码无节点”地关闭，但 materialization-preview.ts:1005-1007 仍然输出不带 path 的 host-capability-layout-conflict；blocked 预览的 suggestedTool 为 null（maintain-workspace.ts:413、534-539）在 L3832 记为残留，但没有处理；ADR 未决问题：ADR-0002 L48（README 迁移表）、ADR-0004 L52（已存计划的保留归谁管）、ADR-0005 L58（10,000 次提交上限仍是常量，demand-file-event-store-contract.ts:23）、ADR-0012 L65（归档时是否固定已批准的基线）；docs/ 下没有登记文件
  - 建议：建一份唯一的残留和决策登记（例如 docs/references/open-items.md），字段包括 id、来源章节、状态（open / decided-won't-do / awaiting-user / unverified-live）、代码指针；要求每个 gate-log 章节都更新它，并用本次分析的全部结论作为初始内容。两个小项可以顺手修：drift 阻塞的预览把 suggestedTool 指向 wakeflow_maintain_workspace；layout 冲突仿照 D8 普查给出 path 区域。
  - 2026-12-07（1.4.12 D0）：更正：开头的开放清单今天由各条目的标记生成（`npm run register:build`），不再手写。
- **M2** [低 / 债务] 〔已关闭｜§13.244〕 权威文档把没完成的事标成已完成或者已经过时：plan §13/§14、旧版对齐台账、reconfigure 场景描述（计划阶段 0；状态：开放）（**2026-11-09 收敛：1.3.0 批 7**——权威文档与实际不符之处）（**已做 1.3.0 批 7，§13.244**：三处各加一段带日期的更正而不改写历史。计划 §14 写明十五项完成定义今天各自的状态（唯一未满足的是第 13 项里 Codex 的原生入口）；对齐台账 §1 说明统计止于两轮核对、此后的八轮对照见 gate-log §13.122 – §13.131，并更正 reconfigure 的"拓扑任一变化即被拒"；场景参考里 `card-01/reconfigure` 的描述改为存储根与 pods 被拒、新增仓库由 reconfigure 完成、删除走 detach）
  - 说明：docs/README.md 把计划定为阶段和完成情况的权威，把参考文档定为对齐状态的权威。照着读的人，包括以后的 Agent，会以为旧版对齐没有缺口、Codex 的完成标准已经满足。
  - 证据：docs/plan/typescript-reimplementation-plan.md 最后修改于 db364f6b（09-21），§14 状态段落（L338）仍停在 09-20，没有反映 §13.115-§13.131（Claude 现场已完成、Codex 没有）；验证者更正：计划已经在 L12、L56、L231 把 WakeflowTestWorkspace 写为用户指定的替代，§14 第 10 项提到 WakeWorkspace 的问题较轻；legacy-alignment-ledger.md L9-22 仍写 gap: 0；第 53 行把 wakeflow-reconfigure.mjs 标为 covered，第 226 行说拓扑变更会被拒绝；§13.122-§13.131 被引用 0 次；scenario-acceptance.md card-01/reconfigure（L17）仍说拓扑变更被拒绝，但 D9 已经允许添加仓库；平台声明问题见并发主题
  - 建议：给 plan §13/§14 加一段带日期的更新，列出 Codex 尚未满足的项；在台账里加上第三轮（§13.122-§13.129）的移植和 D8/D9 的重新判定；更新 reconfigure 场景的描述。
  - 2026-10-09（§13.165 批次 0）：plan §14 加带日期的更新段（第 14 项未满足、第 15 项的 tag 门从未通过、第 10/13 项的现场替代）；台账与 reconfigure 场景描述未改。
- **M3** [低 / 债务] 〔部分｜搁置｜—〕 需求总览和已发布的 Controller skill 描述了并不存在的行为（计划阶段 0；状态：开放）（**2026-11-09 收敛：1.3.0 批 7**——需求总览与技能描述的不存在行为）（**已做 1.3.0 批 7，§13.244**：需求总览改正三处——评审决定没有 redesign（实现决定 accept、rework、blocked、escalate，测试决定 accept、request-another-attempt、escalate）；替换包由升级的回答触发；F9.3 不再说 Wakeflow 删除 worktree 检出。发货的参考此前已不含 redesign，制品测试多一条守卫：发货文本里不得出现不存在的评审决定名。**余项**：总览的状态行仍是 draft——转 active 要用户确认理解一致，这不是一次文档修订能替他做的）
  - 说明：总览是读者判断 Wakeflow 能做什么的唯一文档，它已经与 ADR-0011 到 0013 以及实现脱节。shipped 参考文档还把其中一个错误带给了真实的 Controller，让它去找一个工具会拒绝的 redesign 决策。§13.131 的逐文件评审审的是代码，不检查跨文档的一致性。
  - 证据：docs/requirements/wakeflow-functions-and-scenarios.md:3 自 09-04 起仍为草稿、等待确认，来源只到 ADR-0010；F9.3（L193）说清理会删除已关闭 pod 的 worktree，与 F3.5（L129“worktree 从不由 Wakeflow 删除”）和卡片 08 §8.4 矛盾；§3 分支列表（L91）有“评审 redesign 后”，代码只接受 accept|rework|blocked|escalate，src 里没有 redesign；已发布的 delivery-and-review.md:32 写着“After a redesign decision: a replacement package”，而替换实际上由可替换阶段里一个未关闭的目标触发（tasking/decide.ts:124-141）；§6 的 tmux 措辞（运行时不执行 tmux）仍然成立
  - 建议：按当前 ADR 和代码更新总览（F9.3、redesign 分支，以及前面 continue/supplement 语义定下来之后的相应内容），然后标为 active；把 delivery-and-review.md:32 改为“仓库的未关闭目标不在进行中时，规划替换”；扩展 agent-text honesty 测试，拒绝不在决策 schema 里的决策名。
  - 2026-12-07（1.4.12 D0）：更正：需求总览从来没有提到快速 Demand，所以它不是一份内容没变、只差确认的草稿。余项是总览的状态行，转 active 要使用者确认，搁置。去处由维护者 2026-12-07 定。
- **M4** [低 / 债务] 〔开放｜1.4.14｜—〕 生成产物的改动占据了提交历史的大半，架构图谱陈旧且不在 gate 内（计划阶段 0；状态：开放）（**2026-11-09 收敛：1.3.0 批 7**——图谱漂移；制品提交占历史是分开提交的既定做法）（**1.3.0 批 7，§13.244：图谱留到批 8 之后**。批 1 到批 6 改了大半源文件（仅 cause 贯通一项就是 185 个），批 8 还要拆巨石文件、收切片样板，图谱的来源指纹现在刷新，批 8 之后又全部过期；所以刷新排在批 8 的门之后、回到 main 之前做一次。本批在开发工作树里没有装图谱子项目的依赖，它自己的 `check:current` 没有运行，漂移的条数是未知的。制品提交占历史的大半是"源码一笔、制品一笔"分开提交的既定做法，不改）（**2026-11-14，批 8 之后实测**：在开发工作树里借用主检出已装好的图谱依赖（一个临时链接，量完即删，没有联网、没有提交）跑了图谱自己的结构检查——82 份文档、112 张图，77 份来源指纹全部过期，共 204 条错误：95 条引用的文件已不存在或改了名，77 条指纹漂移，23 条来源输入对不上，7 条符号不存在，另 2 条。图谱现在是整体陈旧的：刷新是把 77 份图逐份对照源码重审，不是重算指纹，量在数天，没有在 1.3.0 的八批里做。它不在根门里，也不是运行时权威（CLAUDE.md），不挡发布；但它自称规范地图，回到 main 之前至少要在它的 README 里写明"截至 1.3.0 未刷新"，或者安排一次专门的刷新——由用户定）（**用户裁决 2026-11-14**：先说明未刷新，之后单独处理。图谱 README 顶部已写明"截至 1.3.0 未刷新"与实测的漂移；刷新不随 1.3.0，也不并进 1.3.1 的重构）
  - 后续进展（§13.152/156）：源码、制品与图谱已按用户要求分批提交过一轮；当前图谱又完成维护工具补审，74份来源指纹全部当前，105张图实际渲染与独立门通过。陈旧图谱这一子问题已闭合。图谱按局部规则保持独立，不并入根门；生成产物的差异展示方案仍未实施，本项不整体关闭。
  - 说明：每个提交约一半的 diff 是生成出来的，影响审查和 blame。图谱自称规范地图，但落后于后来的功能。
  - 证据：2457c961：751 个文件、+8761/-5834，其中 plugins/ 占 389 个文件；01ecfcde 的 plugins/ 有 +2796（全部 +6823）；没有 .gitattributes；每次改动在两个制品里各出现一次，另有约 230 KB 的 manifest 重写；vendored node_modules（5.4/5.2 MB）也提交了；wakeflow-architecture-atlas 最后一次提交是 be7432f0（09-18），check:current（scripts/check-atlas.mjs:41）不在 npm test 里；验证者更正：它引用的 97 个 src 路径中 96 个仍然存在，只是缺少 09-18 之后的功能
  - 建议：在 .gitattributes 中把 plugins/ 标记为 linguist-generated 并设 -diff，制品重建和源码改动分开提交；刷新图谱并把 check:current 纳入 gate，或者在 docs/README.md 中标为归档。
  - 2026-10-09（§13.165 批次 0）：新增 `.gitattributes`，把 `plugins/**` 与 `src/contracts/generated/**` 标为 linguist-generated；没有设 -diff，本地 diff 仍能审阅制品变化（CLAUDE.md 要求直接查看结果 diff）。
  - 2026-12-07（1.4.12 D0）：M7 并入本条：图册（`wakeflow-architecture-atlas/maps/`）最后更新于 2026-10-06，仍写着已经不存在的锁文件，没有助手观察、使用记录、incident 与锁目录。去处：1.4.14 的文档归档。
  - 2026-12-07（1.4.12 D0）：D0 第 2 部分删掉 `wf capture` 之后，图册里还写着 `tooling/capture/`（`maps/02-file-review-index.md` 与 `maps/17-artifacts-and-contracts/` 下的四份），`wf atlas drift` 会报出；随本条。
  - 2026-12-13（§13.383）：图谱按 1.4.12 重审过并合入版本分支（使用者的另一条线做的，78 笔）：93 份文档、106 张图、90 份来源指纹全部当前，它自己的 `npm run check` 与 `wf atlas drift` 在合并后的树上通过；上面两行说的旧内容（不存在的锁文件、`tooling/capture/`）随重审去掉了。陈旧的那一半到此再次闭合。余下不变：图谱不在根门里，源码一改指纹就漂移（这次合并时就有三页，逐份重读后更新）；要不要把 `check:current` 接进门或交接清单，随本条在 1.4.14 定。合入时抽样 16 条说行为的话：13 条成立，3 条不够准，另有 4 处漏写，页与行在 §13.383；都没有改，谁来改等使用者定。它读源码时记下的文字与实现不合的地方在 M8。
- **M5** [中 / 待决] 〔已关闭｜§13.304〕 资源处理标准与早期逐文件审查台账要的进程内防御，与后来的威胁模型和防御保留规则相抵（2026-11-27，`.build/research/reports/2026-11-27-layering/r2-runtime-validation.md`；引文在当前文档里核对过）
  - 事实：`docs/standards/resource-handling-standard.md:106` 要求每个 parser 先做被动 JSON 准入与 Schema 校验，这是创建、渲染、摘要都再解析一遍的来源（L13）。`docs/progress/file-review-ledger.md` 的 FND-DATA-001（2026-08-28）把 passive-own-data 与 json-value 定为"hostile in-process boundary"（`:287`），Proxy 前置拒绝 `accept`（`:306`），属性选择的完整被动校验 `accept for now`，尽管 5 个生产调用都传静态常量（`:313`）；这套规则源自旧 JavaScript 的反例审查（`docs/archive/wakeflow-foundation-services-requirement-2026-08-11.md`）。后来的 ADR-0020（决定 1、5）把同一 OS 用户的其他进程排除在防护之外，r2 的推论是进程内的敌意调用者权限比它们还高，同样不在范围内；ADR-0031 决定 1 只留现场正确触发过、或便宜而有外部先例的防御。
  - 状态：计划主题 A 要修订标准的那一条与台账的那个结论，依据是 ADR-0020、ADR-0031 与 L9；修不修等用户（计划第 5 节第 1 项）。
  - 2026-12-07（1.4.12 D0）：已关闭（§13.304）。使用者 2026-11-27 裁决，资源处理标准的那一条已改写（`docs/standards/resource-handling-standard.md`）。
- **M6** [低 / 债务] 〔开放｜1.4.14｜—〕 能力对照表与对齐台账落后于代码（2026-11-29，K21 的研究逐个工具核对时发现）
  - 事实：① `docs/references/capability-map.md` 第 22 行把旧版的 `wakeflow_deliver` 读成一次宿主发送并标为“去掉”；旧代码里它只有 `append` 一个操作，往 TODO 板上追加一行，今天对应 `wakeflow_publish_requirement`（同一份文档的 1.1 节是对的）。旧版 31 个工具因此是 28 个保留、改形或并入，3 个去掉（各有裁决记录），不是 4 个。② 对照表写 20 个工具、4 个命令，今天是 21 个（`wakeflow_quick_demand`）与 5 个（`/wakeflow:quick`）。③ 对齐台账里旧版 Claude 生命周期模块那一行说 resume、retitle、arrange“仍未提供”、助手有五个子命令；tmux 助手今天有十个，`resume` 有原地的形式，改名在 `mark` 里。
  - 状态：未开始。下次改这两份文档时一并改。
  - 2026-12-07（1.4.12 D0）：去处：1.4.14，维护者 2026-12-07 定。
- **M7** [低 / 文档] 〔已关闭｜并入 M4〕 几份旧的清点与现在的代码对不上（2026-12-01，本地数据调研第 1c 节）
  - 事实：`reviews/2026-11-19-1.4.1-record-kind-table.md` 里的锁与 hook 路径分片已被 ADR-0033 与 1.4.3 取代（它是有日期的评审，不改）；架构图册 `wakeflow-architecture-atlas/maps/` 最后更新于 2026-10-06，仍写着已经不存在的锁文件，也没有 helper 观察、使用记录、incident 与锁目录；ADR-0034 的 `role` 一行在 1.4.10 第 2 批之后过时。
  - 状态：ADR-0034 随本条改正；本地数据的现行清点是 [local-data-map.md](./local-data-map.md)；图册留到下一次整理。
  - 2026-12-07（1.4.12 D0）：已关闭，并入 M4：图册陈旧的那一半在 M4 跟踪；ADR-0034 已随本条改正，本地数据的现行清点是 `local-data-map.md`。
- **M8** [低 / 文字] 〔开放｜1.4.14｜—〕 图谱重审时记下的 11 处注释、Schema 说明、用例标题和文档与实现不合（2026-12-13，§13.383）
  - 来源：图谱那条线逐页对照源码时记下、转交源码维护方的三张表：`wakeflow-architecture-atlas/plans/review-2026-12-12-1.4.12/handoff.md`（7 条）、`review-2026-12-12-depth/handoff.md`（3 条）、`review-2026-12-12-guide/handoff.md`（1 条），都在“转交源码维护方”一节。都是文字落后于实现，没有一条说行为错了。
  - 按文件：(1) `target-result-recorded-event-data-v2.schema.json` 的说明仍写事件 v1。(2) `src/capabilities/endpoint/contract.ts` 的文件说明称桌面会话标识永不出现在结果里，表里说 inspect 的定位摘要在 desktop 上可以带它。(3) `src/capabilities/observation/service.ts` 里 `windowRuntimeOf` 的注释指向 `decide.ts`，`deriveWindowRuntime` 在 `src/application/observation/window-runtime.ts`。(4) `tests/capabilities/delivery/decide.test.ts` 一条落地静默用例的标题写签发时刻。(5) `tests/capabilities/evidence/service.test.ts` 一条内容阻塞用例的标题仍列非凭证命中。(6) `docs/references/maintainer-tools.md` 第 36 节说 `status` 还刷新页面。(7) 本仓库两份指令文件与 `maintainer-tools.md` 第 8 节说 CI 只上传报告，工作流还上传模型反例的 JSON。(8) `src/governance/demand/task-package-projection-store.ts` 的文件说明称先完整审计事件流，实现先走索引、不可用时才回退完整读取。(9) `wakeflow-record-delivery-outcome-request.schema.json` 的说明漏掉许可标识匹配，下界写签发之后，实际按信封首次准备的时刻。(10) `src/capabilities/delivery/decide.ts` 里 `DispositionInput.landingRecords` 与 `resolutionRecordFound` 的注释按许可签发描述记录范围，同上。(11) `delivery-outcome.schema.json` 的说明列目标提示记录时只写摘要一致，枚举与判断还接受摘要不同而许可标识匹配的一种。
  - 登记时抽看了 5 条：(1)(3)(7) 文字与实现两边都对得上表里说的；(2)(6) 文字如表里所述，实现一侧没有核对。其余 6 条没有核对，改的时候逐条读。
  - 处置：1.4.14，与 M4、M6 同类；1.4.13 改到同一个文件时先改。(1)(9)(11) 改的是 Schema 的说明，要 `schema:build` 并重建制品；(7) 里指令文件的那一句先给使用者看。
  - 状态：开放，1.4.14。


## N. 逐文件业务合同补审（2026-10-02）

来源为图谱线程的只读审阅交接，实施、回归与状态维护由源码线程负责。图谱证据见 `wakeflow-architecture-atlas/plans/review-2026-10-02/demand-delivery.md` 与 `event-core-supplement.md`；这些路径仅作证据引用。

- **N1 / DD-F01** [高 / 缺陷] 〔已关闭｜§13.143〕 混合 product-defect 与其他失败分类时，合法产品修复映射被授权合同拒绝（状态：已修并验证，§13.143）。
  - 根因：切片仅准映射产品缺陷，创建授权与 Repository 回读却要求整份报告的所有 fail。新创建只收产品缺陷；纯准入要求覆盖全部产品缺陷且拒绝混入其他分类；回读按已持久化决定的授权集合逐项核对原报告的失败与 observed 文本。
  - 其他失败继续留在原始结果中；只有 pass 能成为继承基线。产品修复后按未解决需求规划复测，其余分类继续走原重跑/环境恢复规则。flaky、harness-defect、missing-evidence、environment 四种混合均进入回归；flaky 还覆盖产品修复、全合同复测、剩余失败单步重跑和完成预检。
- **N2 / DD-F02** [中 / 缺陷] 〔已关闭｜§13.143〕 没有 document 成果的 research Demand 被完成物门阻止取消（状态：已修并验证，§13.143）。
  - 取消不要求 research-evidence、requirement-coverage 或预先释放工作声明；归档完整性、隐私、包权威仍检查。完成继续要求研究成果。回归执行真实文件系统的取消、归档撤回与恢复。
- **N3 / DD-F03** [高 / 缺陷] 〔已关闭｜§13.143〕 awaitingDecision 时取消 preview ready，但归约保留等待字段导致终态解析失败（状态：已修并验证，§13.143）。
  - 取消清除活动等待；升级及其内容保留在追加历史，不伪造 decision-recorded。该分支旧实现无法形成合法取消提交；无等待字段的既有 v1 取消状态保持不变。
  - 覆盖纯聚合、公开取消、日志后但终态追加前失败、终态已追加但归档失败、恢复幂等及旧提交字节保持。旧生成制品的真实 MCP 已复现 ready → apply 错误并留下日志，新制品已对同一日志完成恢复并验证重复恢复幂等。


## O. 后续准入边界复验

- **O1** [中 / 缺陷] 〔已关闭｜§13.150〕 读者正常释放期间的锁快照变化逃逸为维护失败（状态：已修复，§13.150）。检查与退休都属于可竞争观察；现按原期限重新观察，不把变化当作缺席。确定性真实文件回归覆盖正常释放和未知所有者替换，原文保护断言保留。

- **O2 / PF-02** [高 / 缺陷] 〔已关闭｜§13.151〕 需求预览用截断诊断决定隐私隐藏，已扫描的秘密可能在摘要回显（状态：已修、完整门及制品复验通过，§13.151）。文档披露事实与 64 项展示列表分开；两份正文、标题与头部字段、混合结构缺失和干净对照均覆盖。没有证据表明已绕过发布 apply，该问题限定为公共预览披露。
- **O3 / CF-01** [高 / 缺陷] 〔已关闭｜§13.151〕 短锁结算失败时丢失已取得许可的释放责任，同进程后续准入阻塞（状态：已修、完整门通过，§13.151）。在取得许可时登记清理责任；shared/exclusive、writer 排空与未知替换保护均有真实文件故障回归。
- **O4 / CB-01** [中 / 缺陷] 〔已关闭｜§13.151〕 非空 Git 对象在回调摘要变为对象默认字符串（状态：已修、完整门及制品复验通过，§13.151）。显式输出算法和值；SHA-1/SHA-256、中英文均覆盖，原结果和事件中的完整身份未被改写。
- **O5 / PF-01** [中 / 缺陷] 〔已关闭｜§13.151〕 任意下划线或连字符前缀让 UUID 跳过已知前缀白名单（状态：已修、完整门及制品复验通过，§13.151）。候选识别与前缀许可分离，完整前缀、未知前缀、嵌套伪装及空白名单回归齐全；保留非 UUID 子串边界。

## P. 旧版复审补齐（2026-10-20）

来源：[旧版逐文件复审与 1.1.1 补齐计划](../reviews/2026-10-20-legacy-gap-review-and-1.1.1-plan.md)。每项的出处、判定与建议在复审的对应节里（T 宿主效果、D 投递评审、G Demand/证据/归档、M 维护、S 技能文本）；这里只登记去向。

- **P1** [中 / 缺口] 〔已关闭｜§13.199〕 现场可观察性：hook 驱动的窗口活动 glyph（T24/T23）、Design/Test 支撑面的状态行（M2）、`mark` 时的 retitle（T3，卡 02 Q8 的保留项）、交接卡的"保持机器不睡眠"一句（T25）（1.1.1 批 1；状态：已修 2026-10-20（§13.198，ADR-0023），现场 L11 通过 2026-10-21（§13.199）；观察侧仍只看工作区根的本地设置）
- **P2** [中 / 风险] 〔已关闭｜§13.196〕 助手健壮性与归属守卫：`run()` 无子进程超时（T11）、无 UTF-8 locale 兜底（T10）、用户自定义 statusLine 被无条件覆盖（T31/M1）、制品文本的项目专有词扫描（M5 校验小项）（批 2；状态：已修 2026-10-20（§13.196））
- **P3** [高 / 缺口] 〔已关闭｜§13.197〕 投递与 Demand 守卫：`awaiting-decision` 不拦 prepare/rearm（D1）、替代 `delivery-prepared` 目标困住窗口声明 2 小时（D2）、提示词只渲染首条 forbidden（D8）、outcome 不核对绑定是否仍当前（D27）、`rejected-before-send` 可带 `readback: confirmed`（D7）、cancel/decision/continue 文本未扫凭据而终态预览会扫（G3）、撤回理由只有字面量（G2）、证据单文件 32 MiB 大于归档 16 MiB 上限（G12）、进度页缺目标/完成定义/包/测试模式（G4）（批 3；状态：已修 2026-10-20（§13.197），累计根字节的证据预览阻塞项留 1.1.2）
- **P4** [中 / 缺口] 〔已关闭｜§13.198〕 技能与文本：target 的基线、测试先行、假设排序、两遍自审、rework 回应、分支卫生（S2–S8、S11、S14、S3）；Controller 的缺陷 vs 错配判断、输入路由、"不写产品代码"、决定理由清单、刹车说明、测试步骤写法、独占环境、thin implementation、遗留物授权、完成前重读非目标（S12/S51/S53/S54/S64、S22/S33/S40/S41/S43/S44、S52）与两处措辞错误（`delivery-and-review.md:35` 的 "redesign"、controller SKILL `:39-41`）；Design 的澄清、选项、失败路径、环境规格、更正触发（S30–S32、S35、S38）；helper agent 边界（S56）；`/next` 的先想后做（S48）；README 的"它会碰你机器上的什么"（S72）（批 4；状态：已修 2026-10-20（§13.198））
- **P5** [低 / 债务] 〔已关闭｜§13.198〕 布局声明清理：同 J5（T12/T21/T25）（批 5；状态：已修 2026-10-20（§13.198））
- **P6** [中 / 缺口] 〔已关闭｜§13.209〕 读侧补齐：归档读回与完成结论（G7/G1）、完成路径上的证据重哈希（G6）、撤回包的再认领提示（G10）、看板索引的测试模式与 parked 触发列（G11）、失败发送的宿主错误事实（D6）、翻转 `instructionManagement`（M4，并入 Q9）（批 6；状态：1.1.1 之后，待裁决 R4–R8）（**2026-11-09 收敛：关闭**——§13.201（归档读回、证据重哈希、撤回提示、失败事实）与 §13.209（索引两列））
- **P7** [裁决] 〔已关闭｜§13.195〕 R1–R9 已裁决 2026-10-20（用户：按建议）：R1 观察器可写 `@wakeflow_state`（ADR-0023）；R2 fresh id 种子加入工作区根 realpath（只影响新建工作区）；R3 从 `REPLACEABLE_PHASES` 去掉 `delivery-prepared`；R4 D3/D4 推到 1.2；R5 D5 推到 1.2；R6 keep-live 与 unattended 维持放弃，连续 `/next` 在 1.1.1 之后按 H8 另议；R7 M4 并入 Q9；R8 归档读回放到 1.1.2、先定字段；R9 批 0–5 进 1.1.1、批 6 进 1.1.2（状态：已裁决）

## U. 逐行复核挪到 1.4.12 之后的核实结论（2026-12-07，1.4.12 D0 第 3 部分）

来源：1.4.12 D0 第 3 部分的逐行去处表 `docs/reviews/2026-12-03-studies/D0-row-dispositions.md`。那张表里去处以“登记”开头、登记簿里此前没有条目的行，按复核的次序（L01 到 L14）编为 U1 至 U69；括号里是核实表的行号与去处依据的规则（规则②至⑤的条款写在那张表的说明里），层按 ADR-0035 的放置表记修法落在哪一组。

U70 是那张表“部分覆盖”两行里另起的一条（L08 G4），维护者 2026-12-07 定。U1、U66、U67 与同一天登记的 B28、F13、F14 是同一行（L01 F3、L14 F2、L14 F3），记为并入，正文照原样留着；那张表里指向已有条目的行写成各条目的补记（C6、D4、H25、K15、K27、X37）。

- **U1** [中 / 缺陷] 〔已关闭｜并入 B28〕 首次初始化在意图发布之后中断（设置会话的服务死掉），之后找不到恢复要用的操作标识，出路没人被告知（核实表 V1 的 L01 F3；规则②：要崩溃才触发，修法 30 至 80 行，路线图第 278 行“只登记”）
- **U2** [低 / 说法] 〔开放｜1.4.14｜层外〕 选择被拒时规则放在哪里：`commands/init.md` 与 `workspace-maintenance.md` 只说 `details.schema` 一种形状，语义上的拒绝在 `details.selection` 与 `details.at` 里，收敛 apply 之后“使用者确认下一份计划”也不总对（核实表 V1 的 L01 F6；规则④）
- **U3** [中 / 缺口] 〔开放｜1.4.14｜层外〕 切换传输会退役包括 Controller 在内的全部绑定，之后谁在新传输上接手没有写，agent 只能临场处理；旧传输留下的会话归使用者关掉这一句只在 tmux 工作区不读的 desktop 参考里，desktop 切到 tmux 之后没人提那些会话（核实表 V1 的 L01 F7 与 本次核实 的 L01 F11；规则④）
- **U4** [低 / 说法] 〔开放｜1.4.14｜层外〕 reconfigure 要完整的 `desiredConfig`，参考却说“经工具读回、送当前配置”，没有工具返回完整配置，agent 只能读盘上的 `wakeflow.config.json`（核实表 本次核实 的 L01 F10；规则④）
- **U5** [中 / 缺陷] 〔开放｜1.4.14｜混合〕 运行中的服务在保留期内取所有会话（绑定与否、结束与否）里最新的 `sessionStartArtifactVersion`，一次更新的会话启动（回滚之后，或从更新的安装起了一个会话）就让它 `superseded`，`next`、维护与投递最长卡住 30 天，只能往前走；记录本身读得出，往前的修法是只数活着的已绑定会话，约 15 至 25 行（核实表 V2 的 L02 D2；规则⑤：修法落在 1.4.14 重写的 hook 记录读者上、不挡主线；维护者 2026-12-07 按机制定）
- **U6** [低 / 说法] 〔开放｜1.4.14｜宿主会话层〕 自述文件里插件更新的次序与 verify 的预期对 tmux 与 desktop 两种传输说得不对（核实表 V2 的 L02 C3；规则④）
- **U7** [低 / 缺口] 〔开放｜1.4.14｜宿主会话层〕 tmux 更新加了启动规则时，Controller 自己的窗口仍用旧的启动参数，文字没有提一句；Z1（已关闭）的余项只管对端窗口（核实表 V2 的 L02 G3；规则④）
- **U8** [低 / 缺陷] 〔开放｜1.4.14｜核心〕 过期的路线按整个工作区给出，照它做会去重启别的 pod 的窗口（核实表 V2 的 L02 G4；修法落在窗口的路线上，随“窗口一次读完”，规则⑤）
  - 2026-12-07（1.4.12 批 E3a 之前的 tmux 探针，最终的 1.4.11 制品，记录归档在 1.4.12 工作笔记的 `e3a-probe-notes.md`，其中时间按 UTC）：现场看到了这一条——工作区里没有任何 Demand 时，第二个 pod 的 Controller 读状态拿到的 `next` 是 `window-artifact-stale`，列的是主 pod 的六个过期窗口（三个续接、三个重启）。批 E3a 只给 Demand 的前沿、恢复与待认领的包排次序，窗口事项的位置与范围不动；它的测试把这一条按今天的样子钉住并写明属于本条，1.4.14 改的时候测试跟着改。
- **U9** [低 / 缺口] 〔开放｜1.5.1｜执行组〕 查看结果里的认领没有 `deliveryId`，Controller 要多读一次（核实表 V2 的 L03 G2；多一次调用，与 1.5.1 候选的几项节省同类）
- **U10** [低 / 观察] 〔开放｜等真实发生｜执行组〕 绑定写入与定位刷新之间崩溃没有写下的出路；核实表判为未定，要先写测试再定（核实表 V2 的 L03 G4；规则②：要崩溃才触发，修法大小未知）
- **U11** [低 / 说法] 〔开放｜1.4.14｜宿主会话层〕 开着的 worktree pod 的过期产品窗口在 desktop 参考里撞上两条相反的规则（核实表 V3 的 L04 C3；规则④，X33 相关）
- **U12** [低 / 说法] 〔开放｜1.4.14｜层外〕 受管的 Design 指令禁止 Design 技能要求它做的事，死抠字面的窗口会在写草稿之前停下来问；改它要按受管文本的规矩登记旧的渲染（核实表 V4 的 L05 C2；规则④）
- **U13** [低 / 缺陷] 〔开放｜1.4.14｜核心〕 需求包的大小上限预览时不查，apply 时账本容量不够被报成 I/O 失败（错误码不对）（核实表 V4 的 L05 G4；规则④）
- **U14** [低 / 缺口] 〔开放｜1.4.14｜核心〕 需求包的记录编解码器只在带确认时间的第二次预览才跑，带控制字符或过长的章节标题造成的 `record-invalid` 要到使用者点头之后才出现；摘要节标题里有制表符时，第一次预览就以 `output-boundary/result-schema` 失败（核实表 本次核实 的 L05 G5；规则④；与 U13 同一类）
- **U15** [低 / 缺口] 〔开放｜等真实发生｜核心〕 测试决策里“每条标准一个以 `ac-N` 开头的检查”，以及章节写的模式与头部 `testingDecision.mode` 是否一致，预览都不查，只靠文字（核实表 本次核实 的 L05 G6；规则③）
- **U16** [低 / 缺口] 〔开放｜等真实发生｜核心〕 `taskPlanReview: user` 时 Controller 没有指引，只能从拒绝里学这个字段（核实表 V4 的 L06 C1；路线图第 161 行“裁决 7 的入口”等真实发生，只按规则④读是 1.4.14；开关本身见退场条件表第 33 行）
- **U17** [低 / 说法] 〔开放｜1.4.14｜核心〕 规划的大多数阻塞码（`lineage-replacement-required`、`lineage-target-in-flight`、`test-target-present`、`test-retest-pending`、`test-target-open`、`implementation-target-not-accepted`、`repository-window-ambiguous`、`task-plan-review-not-requested`）在参考里没有解释，`repository-window-ambiguous` 还和工具描述“不要写 `windowId`”相抵（核实表 本次核实 的 L06 G3；规则④）
- **U18** [低 / 缺口] 〔开放｜1.4.14｜核心〕 controller-only 下一个仓库超过 32 条标准时，“一个包、每条一个锚点”做不到（`acceptanceAnchors` 至多 32 个），出路是接受之后续接，文字没写（核实表 本次核实 的 L06 G5；规则④）
- **U19** [低 / 说法] 〔开放｜1.4.14｜核心〕 没有文字说 `wakeflow_create_demand` 的标题、目标、完成定义写什么，进度页和归档页把 Controller 的转述当作完成定义显示；应照抄需求包的（核实表 本次核实 的 L06 G6；规则④）
- **U20** [低 / 说法] 〔开放｜1.4.14｜核心〕 解决“静默投递”的参考说只有相符记录被漏看时才记 `accepted`，代码接受绑定会话在 `preparedAt` 之后的任何一条提示记录；这一段是 H6（已关闭）的修法写的（核实表 V5 的 L07 CT1；规则④）
- **U21** [低 / 说法] 〔开放｜1.4.14｜宿主会话层〕 Controller 投递与目标回调共用一段发送文字，叫产品与 Test 窗口保存发送返回、在记结局之前跑 `landing`，它们没有结局可记（核实表 V5 的 L07 CT2；规则④）
- **U22** [低 / 说法] 〔开放｜1.4.14｜宿主会话层〕 静默回调的参考说“经助手发给自己的窗口”，desktop 助手没有 `deliver`，那里应按许可的传输走；这一句是 Z6（已关闭）的修法（核实表 V5 的 L07 CT3；规则④）
- **U23** [低 / 缺陷] 〔开放｜1.4.14｜核心〕 普通 prepare 的投递提示语言默认 `en`，中文工作区收到英文投递提示，而快速 Demand、回调与推一句都按工作区语言（核实表 V5 的 L07 CT4；规则④）
- **U24** [低 / 说法] 〔开放｜1.4.14｜宿主会话层〕 desktop 的句子把发送返回叫作 `host-send-return`，Claude Code 上从不记这种证据；I19（已关闭）只改了技能里的说法（核实表 V5 的 L07 CT5；规则④）
- **U25** [低 / 缺口] 〔开放｜1.4.14｜宿主会话层〕 tmux 没有只读的落地查询：参考让 Controller 先查落地，而 `deliver` 查不到落地就再贴一次，hook 没触发时有重发的风险；这一段是 H6（已关闭）的修法写的（核实表 V5 的 L07 AS1；规则④与⑤：落地规则的进程外读者在 1.4.14 重写）
- **U26** [低 / 说法] 〔开放｜1.4.14｜核心〕 注释与参考说每条发许可的路径都受助手字节检查，导入发回调许可时不受，这个例外没写（核实表 V5 的 L07 GP1；规则④）
- **U27** [低 / 缺陷] 〔开放｜1.4.14｜核心〕 回调落地与重发前的静默检查只读 Controller 窗口当前的绑定，Controller 被清空又认下之后决定里的 `callbackLanding` 记成 `unlanded`，还允许多余的重发（核实表 V5 的 L07 GP2；规则⑤：修法依赖 1.4.14 的读者）
- **U28** [低 / 说法] 〔开放｜1.4.14｜核心〕 返工更正的参考把没结论的检查也算进去（核实表 V5 的 L08 C2；规则④）
- **U29** [低 / 说法] 〔开放｜1.4.14｜核心〕 重放一次导入要同一个幂等键和同一份正文，目标技能只说同一份投递；换了键会被拒为 `target-phase:result-reported`，同一个键改了措辞会被拒为 `idempotency-mismatch`，文字没说为什么（核实表 V5 的 L08 C3；规则④）
- **U30** [低 / 说法] 〔开放｜1.4.14｜核心〕 “原因在评审单元里”只列了两种原因，实际不止（核实表 V5 的 L08 C4；规则④）
- **U31** [低 / 缺口] 〔开放｜1.4.14｜核心〕 接受时一条委托就让该目标每个锚点的前两种提醒都静音，参考没有说（核实表 V5 的 L08 G2；规则④）
- **U32** [低 / 说法] 〔开放｜1.4.14｜核心〕 参考依赖的改动路径列表在 50 条处截断，Controller 可能拿截断的列表下结论（核实表 V5 的 L08 G3；规则④）
- **U33** [低 / 说法] 〔开放｜1.4.14｜核心〕 导入与决定会在被告知可以省略的成员上撞 `concurrency-conflict`，指引说得不对；H11（已关闭）的残留（核实表 V5 的 L08 G5；规则④）
- **U34** [低 / 说法] 〔开放｜1.4.14｜核心〕 实现评审决定的两条规则只能靠被拒学到：accept 只收 `passed` 的检查，escalate（包括 rework 刹车之后那一次）要 `requirementAlignment` 为 `mismatch` 或 `unresolved`；目标技能也不提 `commitExpectation` 与 `disposition`（核实表 本次核实 的 L08 G6；规则④；G13 同一类）
- **U35** [低 / 说法] 〔开放｜1.4.14｜核心〕 产品缺陷修复授权之后 Demand 回到哪个阶段，参考说错，多一次被拒的规划调用（`next` 点名的是对的）（核实表 V6 的 L09 C2；规则④）
- **U36** [低 / 说法] 〔开放｜1.4.14｜核心〕 `test-execution.md` 说只有工具缺陷、不稳定与缺证据能再试一次，代码在恢复之后也会重跑 `environment` 步骤；H9（已关闭）改了代码、没改这段文字（核实表 V6 的 L09 C3；规则④）
- **U37** [低 / 说法] 〔开放｜1.4.14｜核心〕 参考让把使用者要定的结果挂成 `blocked`，测试结果没有环境步骤或 blocked 结局时会被 `blocked-basis` 拒（核实表 V6 的 L09 C5；规则④）
- **U38** [低 / 缺口] 〔开放｜1.4.14｜核心〕 测试合同里的重置规则没有对应的指令词，Test 只能猜怎么重置（核实表 V6 的 L09 G1；规则④）
- **U39** [低 / 缺口] 〔开放｜等真实发生｜核心〕 选了补充需求的成员时投递提示丢掉源头成员（Z4 已关闭，这是它修法的后果），Controller 若没给源头的落地文档，Test 找不到环境文档（核实表 V6 的 L09 G2；规则③：要 Controller 违背自己的文字）
- **U40** [低 / 缺口] 〔已关闭｜§13.390〕 Test 窗口只能猜哪些技能是允许的（核实表 V6 的 L09 G3；属 Design/Test 第二阶段，写 1.4.13 的计划时定）
  - 2026-12-14（1.4.13 V1，§13.390）：测试参考写明——开工前先读合同 `allowedSkills` 点名的每个技能，读不到的随用到它的步骤记 `blocked` / `environment`；没列进合同的技能不算禁止，步骤用到时写进风险；证据开头的 `skill:` 一行写名字、摘要与来源。没有加“只许用点名的技能”这条限制。
- **U41** [低 / 观察] 〔开放｜等真实发生｜核心〕 测试步骤引用的证据只核存在、摘要和种类，不核是不是这一次尝试的，证据新不新全靠 Test 如实（核实表 本次核实 的 L09 G4；规则③）
- **U42** [低 / 缺口] 〔开放｜1.4.14｜核心〕 `test-task-planning` 的 `next` 不点名要复测的目标，只能从刚记下的决定或拒绝 `lineage-retest-required:<id>` 得知（核实表 本次核实 的 L09 G5；规则④）
- **U43** [中 / 缺陷] 〔开放｜1.4.14｜核心〕 续做先写日志再查归档载荷，载荷被改动或读不出时，归档的 Demand 续不了、它的 pod 拒绝创建、续做与关闭，出路没写或被禁止；也没有测试；与 B21（已关闭）同一类死路（核实表 V6 的 L10 DE1 与 L10 G2①；规则②：要手改、合并或改字节的过滤，修法约 15 行加指引，与⑤：归档读法在 1.4.14 重写）
- **U44** [低 / 说法] 〔开放｜1.4.14｜核心〕 “接受之后一次调用”没说只有实现评审的决定工具带 `thenPlan` 与 `thenComplete`，测试接受带 `thenComplete` 会整个被拒（核实表 V6 的 L10 C3；规则④）
- **U45** [低 / 说法] 〔开放｜1.4.14｜混合〕 pod 关闭的参考说工具“认出快进”，同一段又说列表什么都不证明（核实表 V1 的 L11 C2；规则④）
- **U46** [低 / 说法] 〔开放｜1.4.14｜宿主会话层〕 共用的 pod 关闭文字写着 Claude 的分支名与拒绝名，Codex 制品照发；E4 同一类，这一处没有写进 E4（核实表 V1 的 L11 C3；规则④）
- **U47** [低 / 缺口] 〔开放｜1.4.14｜混合〕 pod 关闭时记下的分支处置只活到关闭完成就随配置删掉，关闭预览也不显示分支名，参考却把这一步说成“说明工作结果的那一步”（核实表 本次核实 的 L11 G3；规则④）
- **U48** [低 / 缺口] 〔开放｜1.4.14｜混合〕 并行的 pod 共用 Design 与 Test 的 surface 和固定的草稿、清单文件名，两个 Design 窗口同时起草会互相覆盖，技能里没有按 pod 或需求分目录的说法（核实表 本次核实 的 L11 G4；规则④：确认那一步拦得住错的发布、草稿能重写，真实使用在 1.4.14 之后）
- **U49** [低 / 缺陷] 〔开放｜等真实发生｜执行组〕 Test 窗口先于产品窗口登记启动时缺 worktree 附加目录，执行摘要不含回执路径所以不漂移，回执只按本宿主读，没有路线或拒绝（核实表 本次核实 的 L11 G5；规则③：要 Controller 违背写明的启动次序）
  - 2026-12-11（1.4.12 E3d，§13.378）：status 现在把创建中的 pod 的登记排成 Controller 与 Design、产品、Test；不照这个次序先登记 Test 时仍缺附加目录，本条照旧。
- **U50** [低 / 说法] 〔开放｜1.4.14｜层外〕 status 结果 Schema 里 `windowsQuiet` 的说明还写着已删掉的两项（启动参数漂移、权限模式不符；代码注释把前者记在 1.4.10、后者记在 1.4.9 的一轮）（核实表 V7 的 L12 C2；规则④）
- **U51** [低 / 说法] 〔开放｜1.4.14｜核心〕 没了的 tmux 窗口（窗格不在、没过期）走 `stale-window-resume` 与 `stale-window-relaunch`，参考在那两条路线的说明里写成只给过期窗口（通则“路线说的是开着什么”已经覆盖它）（核实表 V7 的 L12 C3；规则④）
- **U52** [低 / 说法] 〔开放｜1.4.14｜核心〕 参考说 status 会点名 `window-registration`，实际只对活动的 pod 点名 `pod-window-registration`（核实表 V7 的 L12 C4；规则④）
- **U53** [低 / 说法] 〔开放｜1.4.14｜核心〕 Controller 技能说 `overall` 为 `maintenance` 就是维护协议不在空闲，活动布局与协议不符时也是（核实表 V7 的 L12 C5；规则④）
- **U54** [低 / 说法] 〔开放｜1.4.14｜核心〕 status 命令说“任何不是 `current` 的 `hostAssets` 条目”要处理，而每份 status 都带着恒为 `not-applicable` 的对端宿主条目（核实表 V7 的 L12 C6；规则④）
- **U55** [低 / 说法] 〔开放｜1.4.14｜层外〕 status 结果 Schema 里 `maintenance.residues` 的说明列了 `journal`，代码只有 `intent` 与 `unknown`（核实表 V7 的 L12 C7；规则④）
- **U56** [低 / 缺口] 〔开放｜1.5.1｜核心〕 不带 Demand 标识的 status，`next` 里没有 `subject`，要多读一次（核实表 V7 的 L12 G2；同 U9）
- **U57** [中 / 说法] 〔开放｜1.4.14｜宿主会话层〕 Codex 的回调那一步叫产品与 Test 线程记一个它们记不了的结局（核实表 V3 的 L13 C1；路线图第 189 行，L13 各行随 Codex 一轮，规则④）
- **U58** [中 / 说法] 〔开放｜1.4.14｜宿主会话层〕 Codex 的自述文件与插件清单答应由 hook 证明落地，而 Codex 接受 agent 自报的发送返回；I19（已关闭）只改了技能（核实表 V3 的 L13 C2；路线图第 189 行，规则④）
- **U59** [中 / 缺陷] 〔开放｜1.4.14｜宿主会话层〕 Codex 首跑可能停在 `claude` 上，角色说法前后矛盾；E4 同一类，这一处是新的（核实表 V3 的 L13 C3；路线图第 189 行；按规则④的主线读法该进 1.4.12，路线图有意挪到 Codex 一轮）
- **U60** [低 / 说法] 〔开放｜1.4.14｜宿主会话层〕 Codex 文字里关于权限的那一句不准确（核实表 V3 的 L13 C4；路线图第 189 行，规则④）
- **U61** [中 / 缺陷] 〔开放｜1.4.14｜宿主会话层〕 没有文字告诉 Codex 窗口回调发给哪个线程，两个线程同名时发错线程也会凭发送返回被接受；修法是文字或许可里加一个字段（加字段则落在核心）（核实表 V3 的 L13 G1；路线图第 189 行；按规则①该进 1.4.12，路线图有意挪到 Codex 一轮）
- **U62** [低 / 缺口] 〔开放｜1.4.14｜层外〕 `codex-thread` 这种存活观察的形状在登记请求的 Schema 里，但没有说明，也没有 Codex 文字说什么时候、怎样观察它的状态（核实表 V3 的 L13 G2；路线图第 189 行，规则④）
- **U63** [低 / 观察] 〔开放｜1.4.14｜宿主会话层〕 更新之后 Codex 若重新要求信任 hook，Stop 记录会缺，目标停在 `target-completion-pending`；核实表判为未定，E1 只有历史（核实表 V3 的 L13 G3；路线图第 189 行）
- **U64** [低 / 缺口] 〔开放｜1.4.14｜宿主会话层〕 Codex 发送遇到 16 KiB 的拒绝时没有写出路；E2 已关闭，真实的发送返回形状仍未核实（核实表 V3 的 L13 G4；路线图第 189 行）
- **U65** [低 / 缺口] 〔开放｜1.4.14｜宿主会话层〕 Codex 插件的自述文件没有安装命令（核实表 V3 的 L13 G5；路线图第 189 行，规则④）
- **U66** [中 / 缺口] 〔已关闭｜并入 F13〕 别的窗口当指令读的文件（指令文件、记忆、各面的设置）不在写守卫之内，要不要管没人决定（核实表 V7 的 L14 F2；规则③，路线图第 276-277 行“只登记”）
- **U67** [中 / 缺陷] 〔已关闭｜并入 F14〕 工作目录在相邻账本里的会话被 hook 当成“不是 Wakeflow”，之后对那个窗口的投递落地证明不了、写守卫也不管它；Z9 说“落地按会话、不受影响”，这一处不成立（核实表 V7 的 L14 F3；路线图第 276-277 行按规则③“只登记”，核实表的触达是“特定但说得通”）
- **U68** [低 / 缺口] 〔开放｜等真实发生｜层外〕 desktop 上 `/clear` 之后的窗口没有编辑守卫，要到重新绑定并取代才有；X38 只管回到原对话，不管这一点（核实表 V7 的 L14 F4；规则③：要越界的 agent 才有影响）
- **U69** [低 / 说法] 〔开放｜1.4.14｜层外〕 `kernel/redaction.ts` 的注释说要遮掉所有登记过的宿主句柄值，没有一个边界加入它们，登记结果按 Schema 返回 desktop 的定位 `local_<会话 uuid>`；ADR-0031 5c “公共结果从不带登记过的会话句柄”同样不成立（核实表 V7 的 L14 F7；规则④；按句柄值精确比对的补法在 K15 第 ① 点）
- **U70** [低 / 说法] 〔开放｜1.4.14｜核心〕 `verified: false` 的原因列得不全，K10 第 ⑤ 点只覆盖其中一部分（核实表 V5 的 L08 G4；规则④；那张表“部分覆盖”的两行之一，维护者 2026-12-07 定另起这一条，另一行 L10 C4 见 K14 的补记）

## V. 1.2 版本推进（2026-10-22）

来源：[测试门的构成分析与 1.2 计划](../reviews/2026-10-22-test-gate-and-1.2-plan.md) 第 3 节（底层设计）与第 4 节（批次）。裁决：用户 2026-10-22 全部按推荐。版本 2026-10-22 bump 到 1.2.0（§13.207），每批先补能力卡或 ADR，一批一门，tag 打在最后一个制品提交上。

- **V1** [中 / 缺口] 〔已关闭｜§13.210〕 R4：任务包可选 `dependsOn` 与 `requiredEvidenceKinds`——准备时从已规划事件重读，阻塞 `dependency-pending:<id>` 排在 `awaiting-decision` 之后；第 16 道门 `required-evidence`，取消跳过（计划 §3.1；批 C；级别 2；状态：已执行 §13.210；`required-evidence` 是 Demand 完成门，不是 verify 的十五门）
- **V2** [中 / 缺口] 〔已关闭｜§13.210〕 R5：`result-reported` 阶段一次 `supersedes` 导入——四处单次约束同时放宽（服务阶段门、聚合转换、`claimId` 派生身份加序号、流审计放宽为同声明至多两个结果），决定后拒绝，不计返工，回调按新结果重签（计划 §3.2；批 C；级别 2；状态：已执行 §13.210）
- **V3** [低 / 待决已裁] 〔已关闭｜§13.208〕 连续 `/wakeflow:next`：owner 是 Controller 就连续；owner 变化、记录决定、投递发送、用户确认点即停；只改命令与技能文本，H8/Q10 据此关闭（计划 §3.3；批 A；级别 1；状态：已执行 §13.208，现场 L13 已过 §13.218：2 次 `/next` + 2 次确认从认领到归档，停点与定义一致）（**2026-11-09 用户裁决**：正常应连续——正式工作区五目标 Demand 里每次评审决定后 Controller 停下等 `/wakeflow:next`，用户要求改为：记录决定与投递结局是步骤边界不是停点，停点只剩 owner 变化且无自有工作、用户决定点、阻塞；I21，1.2.1 文本。）
- **V4** [低 / 债务] 〔已关闭｜§13.209〕 G11：认领状态加可选 `testingMode`，看板索引两列、标记 v2，维护 apply 收尾调用 `refreshRequirementBoardIndex` 重写陈旧索引（计划 §3.4；批 B；级别 2；状态：已执行 §13.209）
  - 2026-12-07（1.4.12 D0）：开头的“G11”是登记簿原来的第二个 G11，2026-12-07 改号为 I26；G 节的 G11 是另一件事。
- **V5** [中 / 缺口] 〔已关闭｜§13.210〕 K3 Schema 描述减肥：目录 104,406 字节里 Schema 内 194 条 `description` 字串占 30.5 KB（工具描述本身合计约 11 KB），压到一句、删与技能参考重复的解释，目录回到 95 KiB 以内；K4 的服务端裁剪在 Codex 提供按项目启用 MCP 之前不做（计划 §3.5；批 C；级别 2；状态：已执行 §13.210，目录 104,406 → 约 102,900 字节）
- **V6** [高 / 风险] 〔部分｜1.5.0｜—〕 C6/C11：制品身份加版本轴（manifest `version` 进身份与 hook 记录），比较规则分"服务器旧"与"窗口旧"，维护 preview 被过期进程阻塞；提交记录带写者，门 `artifact-older-than-stream`（计划 §3.6；批 D；级别 2；状态：已执行 §13.215（批 D′：版本轴、per-host 摘要比较、维护守卫、写者戳、artifact-older-than-stream 门；安装目录布局与升级方向仍待现场核对））（**2026-11-09 收敛：只差终验**——已实现（§13.215）；升级方向等现场）
  - 2026-12-07（1.4.12 D0）：部分。版本轴、比较规则与维护守卫已做（§13.215）。升级方向只在同一版本的原地重建上走过：§13.250 的桌面升级读到 `artifactOnDisk: same`，§13.271 的四次更新都是同一版本的重建；过期服务在现场只出现过一次（§13.288）；兄弟版本目录下的 `superseded` 只有单元测试（`tests/capabilities/observation/decide.test.ts`）。从检出加载的安装原地覆盖（ADR-0026），走不到这个方向。余下的：对外版本之前走一次市场安装的版本升级，去处 1.5.0。C6 余下的说法与代码见 C6。
- **V7** [中 / 缺口] 〔已关闭｜§13.217〕 J1/M4 退出路径：`detach-repository` 与 `detach-workspace`，五种步骤、三个阻塞，终态改名 `wakeflow.detached.json`，README"停用 Wakeflow"一节；ADR 先行（计划 §3.7；批 E；级别 2；状态：已执行 §13.217（批 E，ADR-0024：两个动作、五种删除步骤、detached 终态、README 停用一节；现场 L14 已过 §13.218，重新启用 = 改回 config 再 reconcile，文案随 §13.218 修正））

## W. Codex 审阅 35 项（2026-10-22）

来源：用户用 Codex 做的只读审阅（35 项：33 动态反例、2 静态），本会话在 HEAD c304f106 上分四组只读核实，全部成立；根因归类、设计优化点与批次见[Codex 审阅的核实与修复计划](../reviews/2026-10-22-codex-review-response-and-replan.md)。CR-<id> 是报告原编号（与本文件 H 节等编号无关）。批次 F、G、H、I、D′、J、E 一批一门。

- **W1** [P2 / 触发低] 〔已关闭｜§13.214〕 CR-H1：并发注册未锁内复验跨窗口 handle 唯一性（批 I；状态：已修 §13.214）。修：mutateBinding 的 store 回调里用锁内 inventory 重算 handleOwners，异窗口持有即 handle-conflict。
- **W2** [P2 / 触发中] 〔已关闭｜§13.216〕 CR-H2：Claude worktree 普通 resume 输出不能用于 relocate（批 J；状态：已修 §13.216，现场 L16 已过 §13.218）。修：resume 带 --worktree 且 hook cwd 存在时 observeWorktree，pending 同 launch。
- **W3** [P2 / 触发中] 〔已关闭｜§13.226〕 CR-H3：输入框首行空而续行有草稿时仍发送/重启（批 J）。修：先现场 L15 看真实渲染，再让块内每行 typedInput 参与判空。现场 L15（2026-11-05，Claude Code 2.1.309，§13.226）：显式换行与软折行的草稿都渲染成缩进两格的纯文本续行，仍夹在输入框两条边框线之间；首行可以只有 `❯` 加一个不换行空格。已修：`promptAssessment` 让块内每一行都参与判空（deliver 与 `resume --in-place` 共用），`nudgeAssessment` 在看得到下边框线时同样数续行；暗色的提示建议仍不算。测试用现场截屏的四种形态。状态：已修 §13.226。
- **W4** [P2 / 触发中] 〔已关闭｜§13.214〕 CR-H4：旧 SessionEnd 可释放恢复会话的新 claim（批 I；状态：已修 §13.214）。修：loadHookSessions 按 recordedAt 只计最新 end 晚于最新 start 的会话。
- **W5** [P2 / 触发中] 〔已关闭｜§13.215〕 CR-H6：Claude reconcile 被自己的设置贡献阻止修复缺失支撑面（批 D′；状态：已修 §13.215）。修：composition 对 reconcile 的 missing 根走 planned-missing，statusline 同步。
- **W6** [P2 / 触发低] 〔已关闭｜§13.214〕 CR-H7：portable settings 在两次读取间变化后先写入再报 stale（批 I；状态：已修 §13.214）。修：发布器接 expectedSourceDigest，不等即 source-changed 不写。
- **W7** [P2 / 触发低] 〔已关闭｜§13.215〕 CR-H8：跨宿主关闭 Pod 漏掉对端仍在的窗口绑定（批 D′；状态：已修 §13.215）。修：pod facade 增 hosts，loadPodFacts 与 retire 按全部宿主。
- **W8** [P2 / 触发低] 〔已关闭｜§13.213〕 CR-R-REC-01：工作区读写租约释放失败覆盖业务结果（批 H；状态：已修 §13.213）。修：rooted-read-write-scope 的 finally 改为与 withRootedExclusiveFileLock 同一结算。
- **W9** [P2 / 触发低] 〔已关闭｜§13.215〕 CR-R-REC-02：跨宿主回执汇总提前返回（批 D′；状态：已修 §13.215）。修：listPodWorktreeReceiptsAnyHost 合并全部宿主、按仓库唯一、冲突显式失败。
- **W10** [P2 / 触发中] 〔已关闭｜§13.213〕 CR-R-REC-03：可录入的深层证据使 Demand 无法归档/取消（批 H；状态：已修 §13.213）。修：maxDepth 从 Demand 树容量换算（减四层），preview 用同一容量给累计阻塞。
- **W11** [P2 / 触发低] 〔已关闭｜§13.213〕 CR-R-REC-04：final 目录同步失败被回读改判成功并退休日志（批 H；状态：已修 §13.213）。修：durability-failure 不视作 current；final 可见前补父目录 sync，失败留 journal。
- **W12** [P2 / 触发极低] 〔已关闭｜§13.213〕 CR-R-ROOT-01：合法幂等键命中继承属性时被误当提交序号（批 H；状态：已修 §13.213）。修：stream-index 用无原型字典；repository 用 Object.hasOwn 并校验序号。
- **W13** [P2 / 触发中] 〔已关闭｜§13.214〕 CR-R-ROOT-03：并发 prepare 误回收在途 claim（批 I；状态：已修 §13.214）。修：孤儿回收移到 appendCommand 成功之后，CAS 即围栏。
- **W14** [P2 / 触发低] 〔已关闭｜§13.215〕 CR-R-ROOT-04：Codex 用自身制品摘要误判 Claude 窗口过期（批 D′；状态：已修 §13.215）。修：ObservationHost 增 per-host artifact，windowRuntimeOf 取绑定宿主条目；C6/C11 前置。
- **W15** [P2 / 触发低] 〔已关闭｜§13.216〕 CR-R-ROOT-08：worktree 清理建议改变真实路径中的空白（批 J；状态：已修 §13.216，现场 L16 已过 §13.218）。修：只做 POSIX 引用不压空白，不可表示时不返回带路径的命令。（**2026-11-15，§13.247**：建议命令的写法改为 `git -C <检出> worktree … .`，见 Z12；引用规则不变）
- **W16** [P2 / 触发低] 〔已关闭｜§13.212〕 CR-R1：Claude prepare 重放与 rearm 漏掉助手资产检查（批 G；状态：已修 §13.212）。修：assertHostAssetsCurrent 作为发出许可的统一前置。
- **W17** [P2 / 触发中] 〔已关闭｜§13.212〕 CR-R2：投递记录结局后的 prepare 重放违反结果 Schema（批 G；状态：已修 §13.212）。修：幂等回放的 phase 由签发事件推导，当前阶段只进 next。
- **W18** [P2 / 触发高] 〔已关闭｜§13.211〕 CR-R3：Codex 文本教用户调用未提供的 slash 命令（批 F；状态：已修 §13.211）。修：Codex 交接文本改 wakeflow_status 措辞；SKILL.md:125 改宿主中性。
- **W19** [P2 / 触发低] 〔已关闭｜§13.213〕 CR-S1：归档后活动根只删了一部分，recover 无法重入（批 H；状态：已修 §13.213）。修：recover 以日志 + 已封归档为权威，retire 接受日志授权的残根清除。
- **W20** [P2 / 触发低] 〔已关闭｜§13.213〕 CR-S2：取消理由按 UTF-16 截断使事务持续恢复失败（批 H；状态：已修 §13.213）。修：foundation/text boundedText 按码点；派生理由在 preview 先校验。
- **W21** [P2 / 触发中] 〔已关闭｜§13.212〕 CR-S3：第三次 rework 提供的接受选项无法执行（批 G；状态：已修 §13.212）。修：修法 B：rework-brake 阻塞 + escalate{needs-decision}，回答后 accept 可达（待用户确认）。
- **W22** [P2 / 触发中] 〔已关闭｜§13.213〕 CR-S4：快照暂存残留使公开入口挡住仓储 fallback（批 H；状态：已修 §13.213）。修：root-inventory 对暂存条目按 stage owner 状态分类，死 owner 容忍。
- **W23** [P2 / 触发中] 〔已关闭｜§13.212〕 CR-S5：部分测试报告缺失的步骤无法补跑（批 G；状态：已修 §13.212）。修：未观察且无基线的步骤并入可点名集合，no-failed-step 改无未决步骤。
- **W24** [P2 / 触发低] 〔已关闭｜§13.211〕 CR-T1：构建锁 stale 回收会删除新持有者活锁（批 F；状态：已修 §13.211）。修：回收前 wx 建标记并重读 owner 仍等于观察值才 rm；mjs 同步。
- **W25** [P2 / 触发低] 〔已关闭｜§13.211〕 CR-T2：owner 写入失败留下无法自动回收的构建锁（批 F；状态：已修 §13.211）。修：写 owner 失败即删自己的目录；无主目录按 mtime 有界回收。
- **W26** [P2 / 触发高] 〔已关闭｜§13.211〕 CR-T3：必需 artifact 检查不可用时 handoff 仍为绿色（批 F；状态：已修 §13.211）。修：只在 --no-artifacts 时豁免，其余 unavailable 整体不通过。
- **W27** [P2 / 触发高] 〔已关闭｜§13.211〕 CR-T4：多行静态 import/export 从影响与负载依赖图中消失（批 F；状态：已修 §13.211）。修：导入图允许跨行/词法扫描；夹具加多行、export…from、import type。
- **W28** [P3 / 触发高] 〔已关闭｜§13.216〕 CR-H5：mark 重新加回 worktree 窗口标题前缀（批 J；状态：已修 §13.216，现场 L16 已过 §13.218）。修：configuredWindowName 与 launch 共用去前缀规则。
- **W29** [P3 / 触发低] 〔已关闭｜§13.214〕 CR-R-ROOT-02：较旧看板刷新覆盖较新的状态投影（批 I；状态：已修 §13.214）。修：列举 + 发布进看板级锁。
- **W30** [P3 / 触发低] 〔已关闭｜§13.213〕 CR-R-ROOT-05：摘要按 UTF-16 截断使合法 emoji 不能通过输出准入（批 H；状态：已修 §13.213）。修：同 W20 的助手替换 requirement summary、archive goal、active-projection。
- **W31** [P3 / 触发极低] 〔已关闭｜§13.216〕 CR-R-ROOT-07：Git worktree 指针读不出被误标 prunable（批 J；状态：已修 §13.216，现场 L16 已过 §13.218）。修：collectWorktrees 用 readPointer，仅 missing→absent。
- **W32** [P3 / 触发中] 〔已关闭｜§13.213〕 CR-R-ROOT-09：已记录的 Notification hook 不能转为受管证据（批 H；状态：已修 §13.213）。修：两份 Schema 加 notification，抽共享 hook-event 定义三处 $ref。
- **W33** [P3 / 触发高] 〔已关闭｜§13.211〕 CR-R4：README 验证门数与实现不一致（批 F；状态：已修 §13.211）。修：两份 README 改十五道工作区门与 Demand 门分述。
- **W34** [P3 / 触发低] 〔已关闭｜§13.212〕 CR-S6：research 完成后的 next 指向被禁止的 continue（批 G；状态：已修 §13.212）。修：归档 next 读 claim 类型，research 不给 continue 前沿。
- **W35** [P3 / 触发低] 〔已关闭｜§13.211〕 CR-T5：合法零测试 quick 回执不能导出 CI 摘要（批 F；状态：已修 §13.211）。修：export-ci 依回执 selection 判完整。
- **W36** [P3 / 触发低] 〔开放｜等真实发生｜核心〕 新发现（§13.213，批 H）：apply 一条数千文件的受管证据记录耗时数分钟（stage 物化与发布链在数千文件时很慢，与目录是否扁平无关；4095 文件的来源只做 preview 就要约 9 秒捕获）。修法方向：发布链按目录批量物化或流式写入，单记录文件数上限是否下调由用户定。状态：待排。（**2026-11-09 收敛：不进 1.3.0**——数千文件的单条证据记录很慢：触发低，等真实需要）
  - 2026-12-07（1.4.12 D0）：去处：等真实发生，维护者 2026-12-07 定。
- **W37** [P3 / 触发中] 〔已关闭｜§13.219〕 新发现（§13.215，批 D′ 接线）：`wakeflow_verify` 结果 Schema 的门码 `code` 模式不允许下划线，而既有 `demand-root-audit`、`evidence-integrity`、`append-candidates-clear` 的失败码带 `demand_…` id，带 Demand id 的失败码会在输出准入被拒——疑似既有缺陷。状态：不成立（2026-10-29，§13.219）：模式 `^[A-Za-z0-9][A-Za-z0-9._:,/-]{0,255}$` 的字符类本就含下划线，用户的子会话以真实 Schema 做 Ajv 探针核实三种形状都通过；它加的两个断言测试留在其 worktree 未提交。
- **W38** [P3 / 触发低] 〔已关闭｜§13.225〕 新发现（§13.218，现场 L16 准备）：reconcile 第一次 apply 报 completed 却没有改写 tmux 助手副本与看板索引，verify 仍报 tmux.mjs:drift 与 index-stale；第二次同样的 preview + apply 正常生效（stepReceipt disposition updated）。两次计划摘要不同。T1 §13.225 回看 L16 记录后判定不是缺陷：第一次 preview 返回的是私有模式收敛计划（`WakeflowPrivateModeConvergencePlan`，§13.130 D8 设计的两阶段 reconcile 第一阶段），它的 apply 只收敛模式、不跑宿主操作与索引刷新，`next` 指回新的 preview；tmux 助手计划只在第二次 preview 出现。文本本就写"apply 后再 preview"。证据：新测试 `tests/hosts/claude-code/claude-code-maintenance-reconcile.test.ts`（过期助手 + v1 索引一次 preview/apply 即改写；叠加私有目录漂移时第一个计划是模式收敛、第二个才改写助手与索引）。状态：已结（误读，非缺陷）。
- **W39** [P3 / 触发中] 〔已关闭｜§13.225〕 新发现（§13.218，现场 L16）：`wakeflow_register_window_binding` 的 replace/relocate 请求缺 expectedBindingId 与 expectedBindingDigest 时，Schema 拒绝码是 additional:observation，没有点名缺的两个字段，措辞误导。修法方向：按 mode 分支报缺字段，或工具描述写明两字段必填。已修 T1 §13.225：`src/capabilities/endpoint/contract.ts` 为每个 operation 从生成的请求 Schema 建一个惰性分支校验器，整体校验失败且 `operation` 已知时改报该分支的错误，仍是 `invalid-request/schema`，`details.schema` 为 `required:expectedBindingId` / `required:expectedBindingDigest`；无 Schema 改动。状态：已修。
- **W40** [P3 / 触发低] 〔已关闭｜§13.241〕 新发现（§13.218，现场 L14）：fresh-initialize 的 selection 要求 selectionKey 在整份选择里全局唯一（窗口键与支撑面键同名即 invalid-request/selection），Schema 描述与 init 技能都没写。修法方向：Schema description 与技能各补一句。状态：待排。（**2026-11-09 收敛：1.3.0 批 4**——selectionKey 全局唯一写进 Schema 描述与 init 文本）（**已做 1.3.0 批 4，§13.241**：维护请求 Schema 的 selection 描述、首次引导参考与 init 命令各写明 selectionKey 在整份选择里唯一（仓库、支撑面与窗口共用一个命名空间）。关闭）
- **W41** [P3 / 触发中] 〔已关闭｜§13.247〕 新发现（§13.218，现场 L13）：制品更新后整批窗口 window-artifact-stale，Controller 第一轮 `/wakeflow:next` 花 10 分钟逐窗口 inspect 与 resume（从未对话的旧会话必然 resume-exited）才到第一个确认点，而 status 已点名 windows-stale:8。修法方向：nextActions 对整批 stale 窗口直接给 close → launch → replace → mark 的批处理建议；技能文本写明从未对话的会话不必 resume。已修 T1 §13.225：观察为每个会话记 `conversed`（有无 `user-prompt-submit` 记录），status `nextActions` 在 `window-artifact-stale` 之后按 windowId 逐窗口给 `stale-window-resume`（原地 resume）或 `stale-window-relaunch`（close → launch → replace → mark，不探测、不 resume）；tmux 与桌面文本都按路线改写。状态：已修。（**2026-11-15，§13.247**：终验发现逐窗口路线排在助手的 reconcile 之前，重启出来的窗口缺新助手在启动时加的规则；顺序已改，见 Z1）

## X. Claude 宿主 desktop 传输（2026-10-29 起）

桌面传输的问题分册（[双传输规划](../reviews/2026-10-30-claude-host-dual-transport-plan.md)原则 5；tmux 分册在 Y 节）。来源：[调研文档](../reviews/2026-10-29-claude-desktop-window-transport-research.md)（§13.219、§13.220）与[适配方案](../reviews/2026-10-29-claude-desktop-transport-design.md)。

- **X1** [中 / 待决] 〔已关闭｜ADR-0025〕 立项与否：桌面会话是持久对象、`send_message` 有返回值、hook 在桌面会话里照常触发（本机已证实），与 Codex 宿主同形；设计为 `claude-code` 宿主的 `windowTransport: tmux | desktop` 轴，制品、hook、设置、技能不变，两道门。状态：已立项（ADR-0025），K1 已落地 §13.222，K2 已落地 §13.225。
- **X2** [中 / 前置] 〔已关闭｜§13.223〕 现场 L17 与 L18。状态：L17 主干 §13.220；L18 全流程通过 §13.223（fresh-initialize → 8 窗口 → 认领 → 投递 → 回调 → accept → 归档）；换代路径在 L18 观察到服务自行重载（X20）。
- **X3** [低 / 外部] 〔宿主约束〕 `start_session` 由服务端开关控制、每次弹确认、自动回合里不可用、子会话回合末必唤父会话（issue 100913、104101、105099、104683）：在这些控制出现前不作基线。状态：观察。（**2026-11-09 收敛：宿主约束或观察，不计入开放**）
- **X4** [中 / 约束] 〔已关闭｜§13.239〕 桌面接手后 permissionMode 回到目录记忆值（L17 E4：`--bg --permission-mode auto` 变为 default），模式不一致还会让跨会话消息被扣住。修法方向：hook 记录加 `permissionMode`（通用输入字段，SessionStart 示例无、UserPromptSubmit 有），第一条投递落地时不是 auto 就在窗口上记 `permission-mode-mismatch`；用户按目录选一次 auto（设计提案第 3.4 节）。状态：已裁定 (b)；L18 证实 Controller 可直接 `set_session_permission_mode(…, auto)`（8 个会话全部成功），K2 把它作为开窗后的固定步骤。K2 已落地（§13.225）：hook 记录带 `permissionMode`，记录投递结果时把被引用落地记录的模式与启动模式（配置 `launch.permissionMode`，否则画像值）比对，不一致就在结果的 `next.blockers` 加 `permission-mode-mismatch:<windowId>`，处置不变；该阻塞不落盘、不进 status，每次 outcome 重算。残留：status 的 `nextActions` 不投影它。（**2026-11-09 收敛：1.3.0 批 2**——`permission-mode-mismatch` 进 status 的 nextActions；现场触发归终验）（**已修 1.3.0 批 2，§13.239**：status 每个窗口的 `session.permissionMode` 给出配置的与宿主最近报告的模式，`mismatch` 的窗口进 `nextActions`；现场触发归终验）（**2026-11-16，§13.250：现场触发。** 用户把一个产品窗口切到手动模式并发了一句话：status 的 `nextActions` 在主前沿之后列出 `permission-mode-mismatch` 与该窗口，窗口的 `session.permissionMode` 为配置 `auto`、观察 `default`、`mismatch`；严格校验不受影响）
- **X5** [中 / 合同] 〔已关闭｜§13.222〕 登记合同拒绝没有 tmux 坐标的观察（`tmux-coordinates-required`），桌面会话今天无法登记。修法方向：`creationObservation` 加 `desktop` 定位子分支、观察类型加 `desktop-sessions`、准入按传输选坐标（设计提案第 4 节）。状态：已落地 K1 §13.222（`desktop-session-required`、`locator-kind-mismatch`、`relocate-not-applicable`）。
- **X6** [高 / 风险] 〔已关闭｜§13.222〕 `claude --bg --worktree` 起的会话被 agent view 与桌面当成自己的 worktree：`claude rm` 与归档会删除 Wakeflow 的 pod 检出（L17 E6）。修法方向：pod 窗口以检出为 cwd 直接起会话（E8 证实 app 不持有），文本写明永不 `claude rm`、pod 打开期间不归档。状态：已落地 K1 §13.222（助手在仓库根准备检出并以检出为 cwd，禁止 `--worktree`，永不 `claude rm`；文本已写明）。（**2026-11-16，§13.250**：终验没有走桌面 pod——关 pod 要逐个归档会话，而归档在 auto 模式里会被宿主拦下（Z16）。按用户裁决放 1.3.1）（**2026-11-16，1.3.1，§13.258：桌面 pod 在现场开了又关。** 两个产品窗口的会话以 pod 检出为工作目录；归档 5 个会话之后两个检出都还在，直到 Wakeflow 自己 `git worktree remove`——"归档会删掉检出"没有发生。但归档之后一个检出的 HEAD 被分离，见 X33。）
- **X7** [低 / 约束] 〔已关闭｜§13.222〕 `--bg` 忽略 `--session-id`，会话 id 由宿主分配后读回（L17 E7）。修法方向：launch intent 的 `sessionIdPolicy` 加 host-assigned 值。状态：已落地 K1 §13.222。
- **X8** [低 / 改进] 〔已关闭｜§13.225〕 hook 输入自带 `permission_mode` 与 `session_title`，观察记录尚未落字段；落下后模式与 mark 都能靠记录核对。状态：已落地 K2 §13.225（`permissionMode`、`sessionTitle` 为可选键，旧记录读作 null、记录 id 不变；Codex 记录为 null）。
  - 2026-12-07（1.4.12 D0）：更正：观察器已不再读 `sessionTitle`（见 L35）。
- **X9** [中 / 差距] 〔宿主约束〕 桌面传输无法无头自动化：lab 的 claude-code 实验靠 tmux 起真实进程，桌面 app 不能在测试里启动；K1 只能到"录制观察 + 场景链卡"，真实闭环靠 L18 与每次 tag 前的现场回归。状态：已知差距，进规划第 3 节。（**2026-11-09 收敛：宿主约束或观察，不计入开放**）
- **X10** [中 / 外部] 〔宿主约束〕 桌面会话工具是 app 内部接口，随版本与服务端开关变动（10 月内 `start_session` 出现又消失、确认卡新增）；传输层必须可替换，所有桌面知识只放 `src/hosts/claude-code/`。状态：约束，进设计。（**2026-11-09 收敛：宿主约束或观察，不计入开放**）
- **X11** [低 / 前提] 〔宿主约束〕 `claude --desktop` 要求订阅登录（API key 不可）与真实或伪终端；桌面内置 Claude Code 自动更新、与终端 CLI 并存。状态：约束，交接卡与 preflight 写明。（**2026-11-09 收敛：宿主约束或观察，不计入开放**）
- **X12** [低 / 行为] 〔宿主约束〕 向忙碌的桌面会话发消息在其回合结束后才送达；投递到被用户占用的 Design/Test 窗口要按 queued 处理，沿用 landing-silence。状态：进设计。（**2026-11-09 收敛：宿主约束或观察，不计入开放**）
- **X13** [低 / 待验] 〔开放｜等真实发生｜宿主会话层〕 `set_session_title` 对 `--name` 给的标题是否弹确认未验（K1 前核对）。状态：待验。（**2026-11-09 收敛：只差终验**——终验）（**§13.250**：终验的桌面一轮没有触发——窗口的标题随启动带入，没有调用改标题）
  - 2026-12-07（1.4.12 D0）：去处：等真实发生。原排的 1.3.0 终验已过去，窗口的标题今天随启动带入，没有调用改标题；要等真的调用 `set_session_title` 时再看。去处由维护者 2026-12-07 定。
- **X14** [低 / 差距] 〔宿主约束〕 状态行与 `@wakeflow_state` attention 投影在桌面没有落点，只剩侧栏原生标记与标题。状态：已知差距，K2 看是否用标题前缀承载。（**2026-11-09 收敛：宿主约束或观察，不计入开放**）
- **X15** [低 / 改进] 〔已关闭｜§13.265〕 Controller 的桌面回调 id 今天由 Controller 用 `get_session self` 读出后写进投递边界段（K1 裁定；payload-privacy 只拦凭证类命中，`local_` id 不在其列）。修法方向：确定性路线——投递 prompt 的回传段由服务端从 Controller 绑定的桌面定位器渲染，或助手加子命令读定位器，prompt 里不再出现任何 id。已落地 K2 §13.225：prepare 从目标所在 pod 的 Controller 绑定读桌面定位器（组合根注入 `readControllerDesktopSessionId`，仅桌面 provider 且同绑定代际给值），回传段渲染 `- controller desktop session: local_<id>`，tmux prompt 逐字节不变；Controller 不再写 id；场景链按传输断言该行有无。状态：已修。（**§13.265，1.4 第 3 段后一半，重开后再修**：K2 的做法把会话号渲染进了投递文本，而投递文本随 Demand 归档进账本。现在渲染器不接收、也不渲染任何会话号；回调的去处只在导入结果返回的回调许可里（`hostAction.desktopSessionId`，X29 起就有，取的是导入那一刻 Controller 的当前绑定，比准备投递时的更新）。许可的 `hostAction` 不落盘。既有归档里的那一行不改写。这是计划第 8 节列为“用户途中决定”的一项，按维护者的建议先做了，供过目。）
- **X16** [低 / 文本] 〔已关闭｜§13.225〕 新参考 `references/desktop-transport.md` 随制品也进了 Codex 制品（构建器不按宿主过滤文件；共享文本已按宿主限定措辞）。修法方向：`build-plugin-artifacts.ts` 加逐宿主文件过滤或把参考放进宿主占位符。已落地 K2 §13.225：源文件首行 `<!-- wakeflow-hosts: claude-code -->` 标记限定宿主，构建时剥离标记并对未列宿主跳过该文件，占位符闭包与链接闭包按宿主各自检查；Codex 制品不再含 desktop-transport.md。状态：已修。
- **X17** [高 / 漏判] 〔已关闭｜§13.225〕 K1 的 `desktop-sessions` 存活观察取自 `claude agents --json`，它只列进程存活的会话；桌面窗口会话空闲后进程会结束（L18：AlembicCore 登记后 session-end），仍在侧栏的会话会被判 absent。成因已坐实：桌面会话进程空闲 1800 秒后由 app 结束（E5 时 app 日志 `WarmLifecycle idle timeout 1800s`，§13.225），下一条消息再起新进程。修法：观察改由 Controller 用桌面 `list_sessions` 产出（会话在不在、isRunning、archived），助手 `sessions` 只作进程视图。状态：已落地 K2 §13.225——行为 `sessionId`（去 `local_` 前缀）、`desktopSessionId`（整 id，app 自建的会话只能靠它匹配）、`status`、`archived`；所有匹配行均 archived 或无匹配行即 absent；文本要求 `list_sessions` 用覆盖全部会话的 `limit`（观察上限 64 行）。（**§13.250**：终验里用到三次——助手的 `sessions` 观察按文件引用打印；Controller 凭它在准备测试投递之前发现 Test 会话的旧进程还活着）
  - 2026-12-07（1.4.12 D0）：更正：现在的文字是按 desktop id 读一个会话，从不读整份列表（`desktop-flow.md`），不再用覆盖全部会话的 `limit`。
- **X18** [中 / 首跑] 〔已关闭｜§13.229〕 引导会话在 apply 写出允许规则之前已启动，auto 分类器把运行助手判为越权（L18）。修法：首跑文本在 apply 后让引导会话用 `start_session`（账号有时）或请用户新开引导会话再开窗；或把开窗放到 Controller 窗口自己做。K2 文本 §13.225：apply 之后在工作区根新开一个会话（宿主有 `start_session` 时用它，否则请用户新开）作引导会话，它只负责开出并登记 Controller 窗口；不绕过分类器拒绝。状态：文本已落地，待 L20 现场核。 现场 L23（§13.229）：全新工作区的首跑里，同一个引导会话在 apply 之后直接运行了助手，分类器没有拒绝，于是没有走"换一个会话"的分支——这个拒绝取决于分类器的判断，不是必然发生；文本两条路都覆盖。
- **X19** [中 / 边界] 〔已关闭｜§13.228〕 `claude --desktop <目录>` 打开目录会直接写入命令行信任记录（L18：五个仓库各 3 秒内、无弹窗）。Wakeflow 不得在用户不知情时依赖它；交接卡把"信任目录"写成"在桌面里打开该目录并接受弹窗"，助手的 not-trusted 拒绝给出具体做法。状态：K2 文本已落地 §13.225（参考、交接卡、README 与助手提示都写"在桌面 app 里打开该目录并接受信任弹窗"，并禁止 Controller 自己用 `claude --desktop` 打开未告知用户的目录）。 Q13 裁决后（2026-11-06，ADR-0025 D11，§13.228）改为：被拒目录收齐后只问用户一次，同意后由助手 `trust --user-agreed` 打开、再 launch；不同意仍由用户自己打开。Wakeflow 仍不在用户不知情时信任任何目录。
- **X20** [低 / 观察] 〔已关闭｜§13.225〕 桌面传输下 MCP 服务过期后，app 在后续回合自行重载了服务（L18：第一次 register 被 runtime-artifact-outdated 拒绝，几分钟后同会话登记成功）；"重启桌面 app"可放宽为"等服务重载或重开会话"。E5（§13.225，用户授权在 WakeflowTestWorkspace12 的 AlembicPlugin 会话上做）核实了确定性的换代路径：归档 → 取消归档 → 发一条消息，app 为同一会话起新进程，hook 记录的制品摘要从旧制品换成当前制品，会话 id 与绑定不变，目录记忆的 auto 模式保留（app 日志 `requested=auto effective=auto`）；进程已因空闲结束的会话则下一条消息即以当前制品重起，无需归档。文本已按该机制定稿（参考 "After a plugin update"、WINDOW_RESUME、PLUGIN_UPDATE_STEPS）。状态：K2 文本已落地。
- **X21** [中 / 设计] 〔已关闭｜§13.226〕 现场 L20 准备时发现：共享层对桌面窗口也按 W41 给 `stale-window-relaunch`（指向重新登记）并让 runtime-artifact 门失败，而桌面上会话进程由 app 管——空闲进程被结束、下一条消息以当前制品重起（E5），Controller 没有、也不需要重启手段；照旧状态走，Controller 会去归档重开健康的会话，或被一道永远过不了的门卡住。已修 §13.226：画像 `runtimeRefresh` 加第三个值 `host-next-turn`（桌面画像取它；过期服务进程的 owner 仍是 user），在旧制品下启动的绑定窗口仍标 `runtime: stale`，但只有 `controller-in-place` 的宿主把它们算作门的失败并排逐窗口路线，其余记为 `windows-refresh-pending:<n>`（门通过、status 不排动作）；文本写明不重启、不为清状态发消息，投递前进程仍活着时经用户授权归档再取消归档。现场 L20 核实：8 个窗口 pending、verify 通过，投递的那条消息让 Alembic 窗口以当前制品重起并转为 unverified。副作用：桌面画像摘要变了，桌面工作区的窗口显示一次 `drifted`。状态：已修。
- **X22** [低 / 体验] 〔已关闭｜§13.226〕 现场 L20：reconcile 的第一份计划是私有模式收敛（Finder 在 `.wakeflow-active` 留下的 `.DS_Store` 权限比 0600 宽），preview 把 apply 的 owner 标成 user，Controller 因此为"改 5 个文件的权限位"单独要了一次确认，随后替换 `desktop.mjs` 的计划又要一次。已修 §13.226：收敛计划的 preview `next.owner` 改为 controller（只恢复 Wakeflow 私有树的权限位、不改内容，不安全节点在计划阶段已阻塞），文本写明直接执行后再预览、由用户确认随后的计划。两传输共用。状态：已修。（**2026-11-15，§13.247**：当时留下的第二次确认——替换助手文件的那份计划——按用户裁决也归 Controller，见 Z2）
- **X23** [中 / 事实] 〔已关闭｜§13.229〕 探针 E9（2026-11-05，Claude Code 2.1.303，§13.227）：`claude --bg` 在没有已信任祖先的目录里被拒（Workspace not trusted）；在已信任目录下的嵌套 Git 仓库里同样被拒；在已信任仓库的普通子目录里直接通过。所以桌面工作区真正需要信任记录的只有工作区根与每个产品仓库，工作区内的 Design、Test 支撑面随根继承——此前文本把它们也列为要信任的目录。已修 §13.227：桌面参考的前提、交接卡与 README 的信任步骤改为"工作区根与每个产品仓库"，并要求只向用户点名 `launch` 报 `not-trusted` 的目录。由谁写产品仓库的信任记录见 Q13（已裁决，ADR-0025 D11，§13.228）。现场 L23（§13.229）补了一条事实：用户在桌面 app 里选目录开会话并不一定写下信任记录，工作区根本身也被拒，于是 Controller、Design、Test 三个窗口连同两个产品仓库一共列了 5 个目录。已修 §13.229：`not-trusted` 的拒绝带 `trustRoot`（该窗口目录所属 Git 仓库的顶层，相对工作区根），`trust` 打开的也是它；文本改为按不同的 `trustRoot` 去重后只问一次，工作区根的一条记录覆盖支撑面。状态：已修。
- **X24** [低 / 行为] 〔已关闭｜§13.231〕 现场 L22：桌面引导会话把新会话移入侧栏分组的调用被它的 auto 分类器拒绝（没有理由），它没有绕行、如实告知用户；我的会话同一类调用一次通过、一次被拒。分组是投影，不影响状态。已修 §13.227（文本）：分组调用被 app 或分类器拒绝时不换法重试，留在未分组并告诉用户。同一轮里我想把一个窗口会话切到非 auto 模式以触发 `permission-mode-mismatch`，也被分类器拒绝——跨会话改权限模式要用户本人在 app 里做。状态：文本已修；`permission-mode-mismatch` 的现场触发仍待用户操作。（2026-11-08 正式工作区首跑里同一动作被放行，8 个会话进了分组，§13.231；放行与否取决于分类器，文本两条路都保留。）
- **X25** [高 / 缺陷] 〔已关闭｜ADR-0027〕 现场 L22：切换往返后的第一个 Demand 里，回调明明送到了 Controller 会话，Wakeflow 却记 `callbackLanding: unlanded`。成因：回调 prompt 用 JSON 字符串字面量渲染外部文本，Controller 写的目标描述里有反引号，被渲染成 `\u0060`；桌面传输下目标窗口的模型把回调放进工具调用的 JSON 参数转发，少转义了一层，序列被解码回反引号，Controller 会话收到的文本与许可不再逐字相同，摘要对不上。tmux 传输由助手按文件字节粘贴，不受影响；L20 没踩到是因为那次目标描述里没有反引号。评审与归档没有被挡住（回调落地不是门），但证据链缺一环。已修 §13.227：回调 prompt 的外部文本（目标、摘要、分支）进字面量之前先把会被 JSON 或 Markdown 字面量转义的字符换成不需要转义的近形字符、去掉控制字符与显式双向控制字符，渲染结果里不出现反斜杠；桌面助手的 `landing` 在未落地时报出该会话最近一条别的 prompt 记录（`latestPrompt`），文本写明这是"文本在路上被改动"而不是没到、不得重发、凭该记录裁决；桌面参考加一句"文件里的每个反斜杠都是字面字符"。残留：投递方向的 prompt 原样带 Controller 撰写的段落，段落里若有反斜杠，同样要靠模型逐字转发——只有文本提醒，没有确定性防线。状态：已修（回调方向），投递方向登记为残留。
  - 2026-12-07（1.4.12 D0）：已关闭（ADR-0027）。投递方向的残留由按身份判定落地解决：摘要对不上时，落地记录按会话与提示里的许可标识认（`src/hosts/claude-code/assets/shared/hook-records.mjs` 的 `landingRecord`，`match: identity`），不靠逐字比对正文。
- **X26** [低 / 观察] 〔宿主约束〕 现场 L23：五次开窗里有一次（Test）桌面 app 报了 Opening session、会话也进了侧栏，却始终没有为它起进程，助手等 30 秒后拒绝 `desktop-session-start-missing`；引导会话重开一次成功，多出的那个会话在用户授权后归档。属 app 行为（X10 一类），加长等待无济于事——那条启动记录一直没有来。文本现有的做法（重开、多余会话经用户授权归档）够用。状态：观察。（**2026-11-09 收敛：宿主约束或观察，不计入开放**）
- **X27** [高 / 事实] 〔已关闭｜§13.233〕 桌面 app（Claude.app 4.23118.0 / Claude Code 2.1.303）把跨会话消息里的每个 `@`（U+0040）折成全角 `＠`（U+FF20）以阻止 @ 提及：Controller 边界文本里的 `@types/node` 让投递与回调的落地摘要都对不上许可，`landing` 给 `landed: false` 加 `latestPrompt`，`record_delivery_outcome` 判 indeterminate，Controller 以 resolution 接受（每次多一步）；不带 `@` 的投递摘要相符。会话记录里标签外还有框架文字（引语一行与一段说明），hook 的 prompt 没带上，不是成因（正式工作区首个 Demand，§13.232）。**已修 1.2.1**：内核 `computePromptDigest` 先把 `＠` 折回 `@` 再算（许可与 hook 共用，宿主折不折都相等）；剥壳不再锚定整条消息作加固。（**1.3**：ADR-0027 之后这类改字不再让投递落入 indeterminate，`＠` 折回保留为让常见情况维持"文本完整"。）
- **X28** [中 / 未验证] 〔已关闭｜并入 X40〕 桌面传输下配置的 `hosts.claude-code.launch.modelByRole` 只在开窗时以 `claude --bg --model` 生效，能否跨过 app 接管未验证（权限模式当时没跨过去，L17）；桌面参考没有提模型。下次重开窗口时验证；验证前文本只说未验证。（**2026-11-09 收敛：1.3.0 批 2**——配置的模型能否跨过桌面接管：批 2 给出可观察的事实，终验核对）（**1.3.0 批 2，§13.239**：观察器把 SessionStart 的 `model` 记进记录，status 的 `session.model` 把配置的与宿主报告的并排给出——有了可读的事实，结论仍待终验在桌面传输上看一次）（**§13.250**：终验的桌面一轮没有触发——那个工作区没有配置模型；status 的 `session.model` 显示配置为空、观察到的模型）
  - 2026-12-07（1.4.12 D0）：已关闭，并入 X40：配置的模型能不能跨过 desktop 的接管，与推理强度是同一件事。
- **X29** [中 / 文本] 〔已关闭｜§13.239〕 正式工作区首个 Demand：AlembicPlugin 窗口导入报告后先去跑 tmux 助手的 `deliver`（桌面工作区里没有这个文件），再读 desktop.mjs 找发送命令，91 秒后自己想到"这个工作区是桌面传输"，用 app 的 send_message 发出回调（§13.232）。成因：`deliveryAction` 取值以"run the helper from the workspace root"开头，传输的选择只隐含在回传段的 Controller 桌面 id 里。**已改 1.2.1**：目标与测试技能的回调步在 `deliveryAction` 之前先说按本工作区的传输选路（回传段有 Controller 桌面 id 即桌面会话，那里没有 tmux 助手；否则是 tmux）；`deliveryAction` 取值本身不动，Controller 技能的 14 KiB 预算已到顶。后续（1.2.2）：回调许可的 `hostAction` 带 transport 与桌面会话 id，文本只需指向它。（**2026-11-09**：许可带 transport 的后续并入 1.3"宿主漂移可诊断"，不单独做。）（**2026-11-09 收敛：1.3.0 批 2**——回调许可的 hostAction 带传输）（**已修 1.3.0 批 2，§13.239**：投递、重发与回调许可的 `hostAction` 带 `transport` 与 `desktopSessionId`，投递动作文本与目标、测试技能按它选路）
- **X30** [中 / 未验证] 〔已关闭｜§13.258〕 受管路径的写拒绝规则（F1，§13.240）在桌面传输下只随第一步 `claude --bg` 的启动参数带入，第三步 `claude --desktop --resume` 不带任何参数：规则能否跨过 app 的接管没有核对过（权限模式当时没有跨过去，L17 E4；同样随参数带入的 `--allowedTools` 也从未单独核对）。不保留的话，桌面传输要换载体：Design 与 Test 面可以写进 Wakeflow 已经在写的 `settings.local.json`，产品仓库里 Wakeflow 不写任何 settings，没有现成的载体。终验在桌面传输上核对一次（产品窗口里对 `.wakeflow-local` 下一个文件的 Write 是否被拒）；核对之前，文本只说未确认，并要求 Controller 不向用户声称窗口写不了那里。（**2026-11-16，§13.249：已核实，不生效。** 终验的桌面一轮里，用户本人在接管后的产品窗口要求往 `.wakeflow-local` 写一个文件，写入成功。应用接管时用自己的参数重起会话，助手第一步带入的规则不跟着。这一版照实改了文字与桌面助手的输出（`afterTakeover: "not-carried"`）。**裁决（用户，2026-11-16）：改用 hook 拦截，排 1.3.1**——在插件的工具调用 hook 里按窗口角色拒绝对受管路径的写，不再依赖启动参数，两种传输同一套）（**2026-11-16，1.3.1，§13.251：hook 已做。** 插件的 `PreToolUse` hook 对编辑工具（`Edit`、`Write`、`NotebookEdit`）启动写守卫：会话绑定为 Design、Test 或产品窗口、路径在受管表里才拒绝，其余放行；表与启动规则是同一张，定位与绑定的读取同观察器共用（ADR-0020 的补记二）。真实宿主上核过一次宿主合同（Claude Code 2.1.325 无头会话、候选制品：绑定会话写受管路径被拒，写自己的仓库与未绑定会话照常）。**仍开着的两处**：① 桌面 app 里的会话没有核过——要用户在场，在接管后的产品窗口里再做一次终验里那个写入，这一次应当被拒；② 守卫不看 Bash，桌面传输下 shell 写这些路径没有任何拦截（tmux 传输下宿主认得的文件命令仍由启动规则拦），这是这一层的边界，不是待办——要拦住就得是 F1 说的隔离）（**2026-11-16，§13.256：tmux 传输的真实绑定窗口里两层各核了一次**——助手开出来的产品窗口往 `.wakeflow-local` 写，被启动规则拒绝；同一个已绑定的会话不带启动参数手工 resume 之后再写，被写守卫的 hook 拒绝；两次文件都没有建出来。① 桌面 app 里的会话仍待用户在场核对；② 按 Q16 的裁决不做。）（**2026-11-16，§13.258：桌面 app 里核实，① 关闭。** 用户本人在接管后的产品窗口里要求往 `.wakeflow-local` 写，Write 被写守卫的 hook 拒绝，文件没有建出来。两种传输都核实过；余下的只有 Bash 这条边界，按 Q16 不做。另记：我从别的会话发去的同一个请求，产品窗口按工作区指令文件拒绝执行，没有发起写入。）
- **X31** [中 / 文本] 〔已关闭｜§13.259〕 现场（1.3.1 的桌面一轮，§13.258）：插件更新之后，长寿的 Controller 会话上下文里仍是更新之前加载的技能文本，没有任何一步让它重读——tmux 上过期的 Controller 就地重启时带着"重新加载技能"的提示，桌面上进程由应用悄悄换掉，命令里的"加载技能"被模型当成已经做过。结果是它两次按 1.3.0 的说法告诉用户"桌面窗口技术上可以写受管路径，只靠指令文件约束"，而 1.3.1 的写守卫会拒绝。要补的：命令文本写明"status 报出的制品版本是本会话没有见过的新版本时，先重新加载技能"。**已修（1.3.1 第七段，§13.259）**：`next`、`pod`、`status` 三条命令的"加载技能"一句写明——status 报出的 `runtime.artifactVersion` 是本会话没见过的版本时重新加载。真实窗口里没有重走。命令只在 Claude Code 的制品里；Codex 的制品没有命令，同样的问题在 Codex 的长线程上是否存在没有核对。
- **X32** [中 / 宿主约束与文本] 〔宿主约束〕 现场（§13.258）：auto 模式下宿主对桌面会话工具的裁定不稳定。一轮里 `set_session_permission_mode` 有三种结果：被分类器拒绝（先是"hook 改了输入、没有结论"，按提示重发后判为危险——应用附带的当前模式其实已经是 `auto`，status 的 `permission-mode-mismatch` 只是一条旧记录）；直接成功（换代出来的新会话）；变成批准卡片等用户点（pod 的 5 个新会话，回合停了九分钟，卡片只出现在发起调用的会话里）。L18 里同一个调用 8 次全部直接成功（X4）。Wakeflow 改不了宿主的裁定。要补的文本：不符项可能只是旧记录——工具回报会话已经是 `auto` 就不用再动，下一条记录会清掉它；调用被拒时不重试、不绕过，请用户在那个会话里自己切到 auto；发起调用之前告诉用户卡片会出现在本会话里。**文本已补（1.3.1 第七段，§13.259）**：桌面参考里 `permission-mode-mismatch` 一条写明不符项可能只是旧记录、宿主拒绝时不重试并请用户自己切。宿主裁定不稳定这件事本身仍是约束；批准卡片的提示原来就有，没有再加。
  - 2026-12-07（1.4.11 的 desktop 一轮，§13.354）：auto 模式下 app 的归档与恢复两个会话工具，每次都要调两回：第一回返回“分类器没有给出结论，hook 改了这次调用的输入”，带上 app 加的标注重发才通过；Controller 与维护会话都遇到，两个效果四次调用。设权限模式与设标题的两次调用合成一张批准卡，使用者点一次。参考里“被拒不重试”的一句说的是拒绝；“没有结论、照 app 说的重发一次”是另一种情形，没有写明，随 1.4.12 的文字批次补一句。
  - 2026-12-07（1.4.12 D0）：去处：1.4.12 E3（维护者 2026-12-07）：“没有结论、照 app 说的重发一次”那一句随桌面会话工具的那一批。
  - 2026-12-11（1.4.12 E3c，§13.376）：文字补齐：app 给调用加了标注时带着标注重发一次，被拒不重试；`get_session` 出错或被拒时不传存活。裁定不稳定本身是宿主的行为，留作约束；现场一行在 W 批。
- **X33** [高 / 风险，原因未查明] 〔部分｜1.5.0｜混合〕 现场（§13.258）：桌面应用把以 pod 检出为工作目录的会话认作"worktree 会话"（给调用附带的会话描述里是 `worktree wakeflow-<pod>`，会话清单带分支名）。关 pod 时归档这样的两个会话之后，其中一个检出的 HEAD 成了分离状态（归档前一分钟还在 pod 分支上，中间 Controller 没有碰过仓库；提交没变、工作区干净、分支还在），另一个没有变化；两个检出都没有被删（X6 的修法成立）。这一次没有损失，检出随后就被移除了。风险在 pod 还开着时：文本已写明 pod 打开期间不归档它的会话，可一旦归档了（比如想靠归档再恢复来重启一个窗口），检出可能离开 pod 分支，之后的提交不在分支上。待做：① 一次性仓库里的专门实验——归档一个以 `.claude/worktrees/<名>` 检出为工作目录的会话，看 HEAD、分支与检出各发生什么，是否可复现、与什么条件有关；② 核对 Wakeflow 在投递之前认不认得一个已分离的 pod 检出（仓库指针的观察里有 `detached` 字段），认不出就补一道检查；③ 按实验结果改文本里的理由。状态：开放。**用户裁决（2026-11-16）：不挡 `v1.3.1`，放 1.3.2**——这是宿主行为，1.3.0 同样如此，1.3.1 没有让它变坏。（**1.4.3，§13.283：原因查明，三项待做的做了前两项与第三项。** 实验：归档这样的会话时，检出干净就被应用从分支上摘下来（目录、分支、提交都在），检出里有未提交改动时不动；恢复不动磁盘；那个会话的下一轮对话开始时应用把分支切回来。会丢提交的只有一条路：在被摘下来的检出里另起新会话。修法：两个助手共用的检出准备在复用之前核对——停在分支提交上的切回去（`worktreePrepared: reattached`），多了提交或在别的分支上的拒绝（`worktree-head-detached`、`worktree-head-mismatch`）；文本里的理由改成实验得到的事实。**余项**：窗口登记仍接受分离状态的检出（两个宿主共用的准入，有测试钉着这种情况）；导入时不核对提交在不在上报的分支上（同 K10 第二点）；应用自己切回失败时的情形没有试）（**1.4.3 的桌面一轮，§13.288**：关 pod 时又是两个干净的检出只摘了一个；事后在另一个仓库里单独再试，干净的检出同样被摘。只摘一个的原因没有查明，猜测与 Test 会话把两个检出挂成附加目录有关。文本从"会摘"改成"可能摘"，助手的核对不受影响）
  - 2026-12-07（1.4.12 D0）：余项的第二点（导入时不核对提交在不在上报的分支上）并入 K10 第二点。余下的是窗口登记仍接受分离状态的检出，以及应用自己切回失败时的情形；随 K10 排在 1.5.0。去处由维护者 2026-12-07 定。
- **X34** [低 / 缺口，1.4 第 3 段的余项，§13.265] 〔开放｜搁置｜执行组〕 活动页上“每个目标到正在做它的会话”的可点链接没有做（I22 的第三样）。现状：活动的 Demand 页在目标行里给窗口的显示名——tmux 下是窗口名，桌面下是侧栏里的会话标题，使用者按名字找得到。可点的链接要宿主 `list_sessions` 每行返回的 `link`（`claude://…`），登记窗口时没有带进来；照格式自己拼不可靠（X10：这是 app 的内部接口）。修法方向：登记请求的桌面定位器带上可选的 `link`，存进定位器记录；另起一份只在本地的页面（不进账本、不进活动投影的指纹）列出每个窗口与它的链接；tmux 一侧给窗口名（Y 节同批）。先在一次性测试工作区里核实 `claude://` 链接从 Markdown 页面点得开，再决定做不做。状态：开放，候选第 4 段或第 6 段现场之后。
  - 2026-12-07（1.4.12 D0）：去处：搁置。原写的“第 4 段或第 6 段”已不存在；可点的链接要先核实 `claude://` 链接从页面点得开，没有现场需要。去处由维护者 2026-12-07 定。
- **X35** [中 / 已核实，1.4 第 6 段，§13.271] 〔已关闭｜§13.272〕 跨更新续接的会话保留更新之前加载的工具定义（Y19）在桌面传输下是否一样，没有核过。桌面上进程由应用换掉、对话是同一个，多半相同。桌面一轮里核：升级后让一个老的产品窗口说出它上下文里 `wakeflow_import_target_result` 的必填成员；目标与测试技能已写出新成员名，导入应当一次通过。（**2026-11-19 桌面一轮，§13.272：确认一样。** 老的产品窗口上下文里是 1.3 的导入工具定义；它照 1.4 的目标技能写上两个新成员，导入一次通过。Controller 一侧同样：见 Y19 的补记。）
- **X36** [低 / 缺口，1.4 桌面一轮，§13.272] 〔已关闭｜§13.282〕 status 的窗口条目只有窗口标识与角色，没有显示名。同一个 pod 里角色相同的窗口（两个产品窗口）只能靠标识区分，现场里 Controller 因此把过期的窗口认错了一次。已在桌面流程的文本里写明按这次投递的 `windowId`、在当次 status 里判断；让条目带上配置里的显示名要动 status 结果的公共合同，没有做。（1.4.2 的桌面一轮，§13.282：这条文本在现场成立——Controller 发送之前查的是这次投递的窗口；长寿会话拿着旧工具定义的那条文本同样成立，先记接受、再单独完成，没有拒绝）
- **X37** [中 / 缺口，双传输对等（`CLAUDE.md` 的窗口传输规则），1.4.7 第 4 批登记] 〔已关闭｜§13.354〕 desktop 传输上被 `/clear` 清空的窗口还不能重新接上（Y22 的桌面一半）
  - 已做（tmux）：hook 记录的 `endReason` 与 `hostProcessId`，status 的 `window-session-cleared`，tmux 助手的 `rebind`。desktop 传输的行为事实 `clearedSessionRebind` 是 `unsupported`：status 不为桌面窗口给这条路线，桌面助手没有 `rebind`；`desktop-flow.md` 写明用户说清空过的窗口按缺席的会话替换（经授权归档、`launch`、`replace`），`desktop-transport.md` 把 `rebind` 列为还没补上的缺口。
  - 不知道的三件事：① 在桌面会话里输入 `/clear` 之后，侧栏里那个会话的桌面标识留不留；② 之后宿主的会话清单报哪个会话标识（旧的 CLI 会话、新的，还是只认桌面标识），存活观察与助手的 `assertLocatorNotLive` 会不会因此把窗口判成不在、让 `launch` 再开一个；③ 桌面 app 接管的进程里，hook 进程的父进程号是不是那个会话的进程，清空前后是否不变（tmux 上 2026-11-30 已观察到是同一个 claude 进程）。
  - 观察到了（2026-12-01，1.4.9 的 desktop 现场一轮，使用者在一次性测试工作区里对一个已绑定的产品窗口输入了一次 `/clear`）：① 侧栏里的会话保留它的桌面标识，标题、目录、模型都不变；② 宿主的会话清单只认桌面标识，窗口仍然在场，不会被判成不在；里面的会话标识换了一个——hook 先记一条 `session-end`（`endReason: clear`，旧标识），紧接着一条 `session-start`（`startSource: clear`，新标识）；③ 两条记录带同一个宿主进程号。也就是说 tmux 上认接替会话的那条规则在 desktop 上原样成立。同一轮还看到：新开一个窗口时，后台启动与应用接管是两个不同的宿主进程（各有一条 `session-start`，来源分别是 `startup` 与 `resume`），会话标识不变；桌面标识就是 `local_` 加上窗口第一次启动时的会话标识。此刻 status 对这个被清空的窗口什么也不提，它最近一条观察是 `session-end`。
  - 状态（当时）：未开始，三件事都已成立（见上一条），归 1.4.10 的窗口设计。做法：桌面助手加 `rebind`（观察里的桌面会话标识取自定位器，句柄取自同一条规则挑出的新会话，规则片段 `assets/shared/cleared-session.mjs` 可直接复用），桌面传输的事实改为 `helper-observation`，两份桌面参考去掉缺口那一句。服务端已经接受与桌面标识不同的句柄（`replace` 不需要改）。恢复对等的批次：这三件事观察到之后的下一个 1.4.x。同一批里一并回答：桌面窗口在持有工作认领时被清空，Controller 怎样把旧会话换回来（tmux 上是 `resume --in-place --undo-clear`，见 Y22 的现场记录；桌面助手没有原地恢复）。
  - 1.4.10 已做（第 4 批 `ee39edd0`，文字在第 5 批 `6332ba30`）：桌面上被清空的会话认得出来，用的是 tmux 上那同一条规则；观察取自按桌面标识对那一个会话的查找（`get_session`），不再按标题去会话清单里找；没有工作时经桌面助手的 `rebind` 认下、再 `replace`；持有工作时判断是 `ask-user`、原因 `cleared-holding-work`——这个传输上不知道回到绑定对话的办法。两份桌面参考按查看返回的步骤做，桌面传输参考里缺口那一句改成只剩持有工作的那一种。现场没有走：desktop 一轮排在使用者快进 `main` 之后（门日志 §13.335 列了那一轮要走的几行）。
  - 状态：没有工作的那一半已做，待 desktop 一轮核实；持有工作的那一半转为 X38。
  - 2026-12-02（1.4.10 的 desktop 一轮第一部分，门日志 §13.337）：desktop 这一半没有走到——测试工作区 Controller 的服务一直是 1.4.9。那里的 ProductB 是现成的一例：被清空、没有持有工作，原样留着。1.4.11 的 desktop 一轮里另外核对一项：当前版本的 Controller 观察一个窗口时，按那个窗口的桌面标识用 `get_session` 查那一个会话，从不取整个侧栏的会话清单（那份清单会列出工作区之外的会话）。
  - 2026-12-02（1.4.11 第 B5 批）：desktop 流程参考"Observing one window"加了这一句：整个侧栏的会话清单也列出不是这个工作区的会话，看一个窗口时按它的桌面标识只读那一个会话，从不取整个清单（依据门日志 §13.337 第 2 处的观察）。desktop 一轮里照上一条核对。
  - 2026-12-07（1.4.12 D0）：已关闭（§13.354）。没有工作的那一半在 1.4.11 的 desktop 一轮核实过；持有工作的那一半是 X38，已记为宿主约束。上面两处“状态：未开始”是当时的话。
  - 2026-12-07（1.4.12 D0）：逐行复核 L04 G1（核实表 V3，范围更窄）：desktop 上“已删除”全靠 Controller 读一次工具调用，可能错放认领、开出第二个会话；本条部分覆盖（§13.337）。维护者 2026-12-07 定进 1.4.12 E3，与 L04 C1 一起看：先看工具的结果能不能带出来，不能再加句子。
- **X38** [中 / 缺口，双传输对等（`CLAUDE.md` 的窗口传输规则），1.4.10 登记] 〔宿主约束〕 desktop 传输上持有工作认领的窗口被清空之后，没有已知的路回到绑定的那段对话（X37 余下的一半）
  - 事实：tmux 上是 helper 的 `resume --in-place --undo-clear`，在同一个窗格里把绑定的会话换回来（Y22）。desktop 的助手没有原地恢复，1.4.10 也没有量出别的办法，desktop 的传输取值 `clearedSessionReturn` 因此是 `none`（tmux 是 `helper`）；判断给 `ask-user`、原因 `cleared-holding-work`。desktop 流程的文字要 Controller 告诉使用者是哪个窗口、在途的投递属于清空之前的那段对话，自己不认下新会话、不释放认领、不重发；取消 Demand 会释放认领。
  - 排期：desktop 一轮之后的第一个版本。那一轮里量一次有没有回去的办法：有，就做成 desktop 上 `return-to-session` 的步骤（两种传输同一个动作）；没有，就把"留给使用者"写成这一条的结论并写明理由。
  - 2026-12-02：这次测量随合并的 desktop 一轮放到 1.4.11 末（使用者 2026-12-02，门日志 §13.337）；上面的排期一句不变。
  - 2026-12-07（1.4.11 的 desktop 一轮，§13.354）：量过了，app 里没有回去的入口。使用者在 app 里找回到清空之前那段对话的地方，没有；被清空的会话留在同一个宿主进程里。Controller 照文字做：按桌面标识查那一个会话，判断是 `ask-user`、`cleared-holding-work`，告诉使用者是哪个窗口、在途的投递等不到结果，自己不认下、不释放、不重发，建议取消。使用者取消之后认领随之释放，窗口成了没有工作的被清空窗口，同一轮里被认下，之后的投递照常。
  - 结论：desktop 上“留给使用者”就是这一条的结论，理由是宿主没有给回去的入口；`clearedSessionReturn` 保持 `none`，不做 `return-to-session` 的步骤，出路是取消 Demand 再重新派发。没有量的一条路：用助手把旧会话另开成一个桌面会话再换绑——那是一个新的窗口机制，按“新机制先看宿主”不在没有需要时做。状态：按结论关闭，记为宿主约束；宿主以后给了入口再重开（每版收尾读宿主发布说明时看）。
  - 2026-12-07（1.4.12 D0）：记为宿主约束：app 没有回到清空之前那段对话的入口（上一行），这是接受下来的限制；持有工作的被清空窗口由 Controller 按判断告诉使用者、建议取消。
  - 2026-12-13（1.4.12 W 的 desktop 一轮第 4 行，§13.382）：使用者输入 `/clear` 之后，app 显示“Context cleared”与“Undo clear”——“app 里没有回去的入口”这个结论因此存疑。这一轮没有用它；它能不能回到绑定的对话、对绑定与在途的投递有什么影响都没有量。量一次归 I28 ②，量到之后再看本条的结论与 `clearedSessionReturn`；在此之前标记不变。
  - 2026-12-08（1.4.12 E3b，§13.374）：tmux 上被清空而手里的投递没落地的窗口现在不带那一句回去（`return-to-session-quietly`）；desktop 仍没有回去的路，被清空且持有工作的窗口照旧请使用者。
- **X39** [中 / 宿主行为与文字，1.4.10 的 desktop 一轮第一部分] 〔部分｜1.4.14｜宿主会话层〕 插件更新之后，desktop 上 Controller 的服务没有自己重载（2026-12-02，门日志 §13.337）
  - 事实：使用者把 `main` 快进到 1.4.10 之后，测试工作区的 Controller 前后约 6 分钟里走了三轮（每轮 10 至 27 秒），没有写下一条 session-start 记录；它的宿主进程已经活了 9 小时以上（距上一轮约 7.5 小时），一直跑着 1.4.9 的服务。`desktop-flow.md` "After a plugin update" 里写成事实的两句宿主行为，这一次都没有观察到："应用在几轮之内自己重载 MCP 服务"与"应用在会话空闲约半小时后结束它的进程"。此前观察到的是这两句所写的（X20、X17）；应用的行为是不是变了，不知道。
  - 方向（1.4.11）：文字不再把宿主的时机写成事实。Controller 读 `status`，到它的下一轮服务仍然过期，就用一句话请使用者归档并恢复 Controller 会话、再给它发一条消息；"几轮之内"与"约半小时"去掉，改成"进程可能活上几个小时"；同伴窗口版本旧了、在投递时处理的那条规则不动。在 1.4.11 的 desktop 一轮里核实。
  - 2026-12-02（1.4.11 第 B5 批）：文字已改。desktop 流程参考的"After a plugin update"、Claude 取值里 desktop 的那一段重启说明与 README 的更新一节都不再说"几轮之内自己重载"与"约半小时后结束进程"，改成：一个会话的进程可能几个小时都跑着旧服务；Controller 先用一句话说更新还没生效，下一轮再读 `status`，仍然过期就用一句话请使用者归档、恢复 Controller 会话再给它发一条消息，`status` 显示制品当前之后再校验并对账；同伴窗口在投递时才看的那条规则原样留着。依据是门日志 §13.337 那一次带日期的观察（2026-12-02：约 6 分钟三轮，没有 session-start 记录，宿主进程活了 9 小时以上）；X20、X17 看到过的自行重载与空闲结束只说明有时会这样，文字不再依赖它们。窗口参考与状态命令里"服务过期时 `next` 归使用者"的一句同时写明使用者重启的是什么（Codex 是应用，desktop 是会话）。
  - 状态：文字已改，待 1.4.11 的 desktop 一轮核实。
  - 2026-12-07（1.4.11 的 desktop 一轮，§13.354）：核实。快进到 1.4.11 之后，旧的 Controller 第一轮用一句话说更新还没有生效（同一轮也给了完整的状态），第二轮 `status` 仍然过期，请使用者归档并恢复它的会话；两轮里服务没有自己重载，只读了 `status`，没有写被拒。`/reload-plugins` 加一条消息之后服务仍是旧的：它重载技能、hook 与 agent，不重载 MCP 服务进程；使用者设置文件的键名前后相同。归档并恢复之后新进程跑 1.4.11：`status`、重新加载技能、校验、对账（只重装了桌面助手）、再校验。
  - 同一轮看到：更新时进程还活着的窗口不会自己换。一个产品窗口的进程起在快进之前；之后它的 hook 记录写着新版本（hook 程序每次从盘上读），进程里的服务仍是旧的。Controller 对使用者说“它下一条消息自己切到新版本”，这句只对进程已经结束的会话成立。投递之前 `status` 把那个窗口列为过期且进程活着，Controller 按参考出卡（归档并恢复后投递、照旧投递、使用者自己处理），使用者选了第一项，投递落在新进程里。照设计接住了；“自己切”那一句分两种情形说，随 1.4.12 的文字批次。
  - 状态：文字核实，关闭；余下的一句在上一行。
  - 2026-12-07（1.4.12 D0）：去处：1.4.14（维护者 2026-12-07）：不合 1.4.12 收文字的规则（没有死路，或按设计在投递时接住）。
- **X40** [中 / 缺口，双传输对等（`CLAUDE.md` 的窗口传输规则），1.4.11 第 B2 批登记] 〔部分｜1.4.13 W｜宿主会话层〕 desktop 上接管之后的推理强度：Wakeflow 不设，也没有量过启动时的强度活不活过接管（2026-12-02）
  - 事实：tmux 上会话里改过的推理强度随恢复、原地重启与重开带回去（H18）。desktop 的接管是一次不带参数的 `claude --desktop --resume`；tmux 上量到不带参数的恢复把强度掉回模型的缺省值（1.4.11 计划第 12 节），desktop 上没有量。设强度的 app 工具对不是 Controller 起的会话每次都要问使用者。所以这一版 desktop 照配置的强度启动（启动参数），不加设强度的步骤；会话里改过的强度在 desktop 重开时报 `source: transport`、用配置的，Controller 按"来源不是 `configured` 的都点名"说出它（H21）；README 写明 desktop 上重开暂时用配置的强度。
  - 恢复对等：1.4.12。desktop 一轮里量两件事：接管之后、设值之前 `get_session` 报的强度与模型；`--effort` 与 `--model` 活没活过接管。量到之后再定要不要步骤、在什么情形下发。
  - 2026-12-07（1.4.11 的 desktop 一轮，§13.354）：量到了，启动时的强度活不过接管。启动带的是配置的 `--effort high`；接管之后 `get_session` 对这个会话不报强度，随后两次投递的 `stop` 记录都是 `medium`。同一轮里使用者在另一个会话上用 app 的控件设的 `low`，`get_session` 与 `stop` 记录都报 `low`。Controller 却对使用者说新会话的强度“是配置的 high”——照配置说的，不是照记录说的。模型没有量：工作区没有配置模型（X28 仍开着）；后台启动的那条 `session-start` 记录带模型，接管的那一条不带。
  - 2026-12-07（1.4.11 第 B9 批）：文字改正。传输参考、窗口参考、维护参考、首跑与两份 README 不再说 desktop 上重开会用配置的强度：接管之后会话按 app 自己的强度跑，直到使用者在那个窗口里设；Controller 说一个会话的强度时照 `get_session` 报的说，不照配置。行文件里“重开之后强度是配置的”那条断言是错的（D21）。
  - 余下（1.4.12，恢复对等）：要不要加设强度的一步。app 有按会话设强度的工具；它对不是 Controller 起的会话要问使用者，对 Controller 自己起的会话问不问没有量。先量这一条，再定步骤与在什么情形下发。
  - 2026-12-07（1.4.11 收尾读宿主的发布说明，§13.354）：2.1.337 有一行说 `/desktop` 现在会点名桌面 app 不会用的启动参数（“it also names the launch flags that Claude Desktop won't use”）。量强度那一步之前先读它说的是哪几个参数。
  - 2026-12-07（1.4.12 D0）：X28 并入本条：配置的 `modelByRole` 在 desktop 接管之后还在不在，记录上读得到（`session.model`，§13.239），仍没有在配了模型的工作区里看过一次；与推理强度一起量。上面 §13.354 那一行的“X28 仍开着”是当时的话。
  - 2026-12-07（1.4.12 E3 的裁定）：这一版不加设强度的步骤。先量的那一条（app 对不是 Controller 起的会话设强度要不要卡片，会不会并进设模式与标题的那一张）是 W 的 desktop 一轮的一行；量到之后再定步骤，定下来的步骤排进之后的版本。去处因此改为 1.4.12 W（只是量）。
  - 2026-12-13（1.4.12 W 的 desktop 一轮，§13.382）：量了。① 强度：Controller 带 `high` 启动的会话，接管之后的 Stop 记录都是 `medium`，四种会话都是（第 6 行重开的产品窗口，第 8 行 pod 的 Controller，第 9 行 pod 的产品窗口与 Test）；接管之后、设值之前 `get_session` 不报强度。② 设强度：Controller 对自己开出的会话调 `set_session_effort`，一次调用、没有卡片，之后 `get_session` 报 `high`（第 6 行）；对一个已归档的会话，app 拒绝（要先恢复），也没有卡片，Controller 没有去恢复它。这个工作区里没有用 app 自己的启动工具开过的会话，“不是 Controller 开的会话”分不出单独的一种，没有量。③ 模型：后台启动的 `session-start` 记录与接管之后的 `get_session` 都报配置的 Opus 模型；宿主设置里的缺省模型也是 Opus，所以分不出是活过了接管还是缺省。④ `/desktop` 点名 app 不用的启动参数的那一行提示没有看到（启动输出与记录里都没有）。余下：要不要加设强度的一步（对 Controller 自己开的会话这个工具不要卡片），1.4.13 定；去处随之改为 1.4.13。
  - 2026-12-14（1.4.13 第 S 批的裁决，§13.391）：使用者裁决——加一步：Controller 新开的会话接管之后设一次强度（开窗的步骤里多一步，没有步骤可抄的那条路由助手的输出带上），在交给使用者之前；恢复、认下、应用自己重启都不设。设过的强度活不活得过应用自己结束再起进程没有量，收尾的 desktop 一轮加一行。
  - 2026-12-14（1.4.13 S，§13.392）：设强度的一步落地。desktop 的开窗步骤在设许可模式与标题之间多一步 `set_session_effort`（取值是这次解析出来要用的强度），没有步骤可抄的那条路由助手 `launch` 的输出带 `afterTakeover.effort`；只对 Controller 刚开出来的会话做一次，恢复、认下、应用自己重启、重放的登记都不设，换绑之后这一步之前被打断不补设，应用没执行就如实说、不挡投递。会话里改过的强度在 desktop 重开时因此与 tmux 一样带上（来源 `session`，原来是 `transport`）。留给收尾的 desktop 一轮（去处改为 1.4.13 W）：① 设过之后第一条 `Stop` 报的是不是设的那一档；② 应用成批结束空闲进程、下一条消息再起之后强度还在不在（X46），量到之前文字不说它留得住；③ 手设的模型（H19）。同批的对等缺口：tmux 得到的启动起点（H20 ③）desktop 没有——接管的那一段第一轮之前改的强度看不出，带过去的会再设一次；①成立的话，1.4.14 给 desktop 同样的起点（以设的那一档为起点）。
- **X41** [中 / 缺陷，文字已就地改，结构的一半留 1.4.12；1.4.11 的 desktop 一轮] 〔已关闭｜§13.376〕 使用者要求的重开把手动模式换成了配置的模式（2026-12-07，门日志 §13.354）
  - 事实：使用者把一个正常的 desktop 产品窗口的权限模式改成手动，再让 Controller 给这个窗口开一个新会话。查看的结果是对的（`launchValues.permissionMode`：配置 `auto`，观察到 `default`，来源 `session`，用 `default`；启动参数带 `--permission-mode default`），接管之后设权限模式的那一步却设了 `auto`。原因：参考让 Controller 设“查看返回的那一步带的 `value`”，而使用者要求的重开不是判断给出的步骤（步骤只在 `launch-and-bind` 与 `release-claim-and-launch` 两个动作上渲染），没有 `value`；同一句接着说“这个值是配置的模式”，它就照配置设了。这是 1.4.11 第 B2 批自己的文字留下的洞（L36 关闭时写的“重开时权限模式取会话最后的与配置的里较紧的”，服务端照做了，接管之后的那一步在这条路上没有照做），所以在本版修。
  - 已做（第 B9 批）：desktop 流程参考写明这种重开的值取自查看结果的 `launchValues.permissionMode.used`，照原样设、不换成配置的；并把“使用者要求的重开”作为一条完整的路写出来（使用者同意、归档旧会话、同样四步、取值照任何一次重开那样点名；窗口持有认领时 `replace` 被拒为 `claim-held`，告诉使用者它有在途的工作，不归档）。钉了文字的测试。
  - 余下（1.4.12）：这个值仍靠 Controller 从上一步的结果里抄过来。结构的做法是由工具带出来——助手 `launch` 的结果或登记的结果带着接管之后要设的模式，每一次启动都有，不看是不是判断的步骤；与 H21、H22 同一个方向，哪一批由 D0 定。tmux 上没有这个洞：模式随启动参数带入，没有接管之后的那一步。
  - 状态：文字已改，待在 B9 的构建上把那一行重走一次。
  - 2026-12-07（1.4.11 的 desktop 补走，§13.355）：在 B9 的构建上重走，成立。使用者把产品窗口改成手动、要求开新会话：Controller 的确认卡上已经写明新会话沿用手动模式、强度由 app 决定；同意之后归档、启动、换绑，接管之后设的是 `default`；新会话第一轮的记录上权限模式是 `default`。汇报里两项取值与改回的办法都点了名。状态：文字的一半核实，关闭；结构的一半仍在 1.4.12。
  - 2026-12-07（1.4.12 D0）：去处：1.4.12 E3，与 H21 一起；去处由维护者 2026-12-07 定。
  - 2026-12-11（1.4.12 E3c，§13.376）：关闭。助手 `launch` 的结果带 `afterTakeover.permissionMode`，每一次启动都有：先取随意图传入的检查结果的 `launchValues.permissionMode.used`，再取意图的启动参数。更新之前发布的旧助手不印这个值时，文字让 Controller 取同一次检查的 `used`。现场一行在 W 批（使用者改成手动模式之后要求重开）。
- **X42** [低 / 文字，1.4.11 的 desktop 一轮] 〔开放｜1.4.14｜宿主会话层〕 Controller 把 `get_session` 那一行的 `cwd` 抄进存活观察，被拒一次（2026-12-07）
  - 事实：流程参考说观察里的那一行“照传输参考的写法”；Controller 把宿主返回的行连同 `cwd` 一起放进去，查看被拒为 `privacy-violation`（拒绝点名了字段），去掉之后 5 秒重发通过，同一轮后面的观察都没有再带。多一次调用。
  - 状态：只登记，随文字批次把那一句写成“只带这几个字段”；不挡主线。
  - 2026-12-07（1.4.12 D0）：去处：1.4.14（维护者 2026-12-07）：不合 1.4.12 收文字的规则（没有死路，或按设计在投递时接住）。
  - 2026-12-07（1.4.12 T0b）：同一个根还有一处：desktop 助手的 `sessions` 每一行也打印 `cwd`，内联进查看的存活观察同样被拒 `privacy-violation`，按引用传文件则收。已发布的文字不让 Controller 内联它；T0b 之后这条拒绝没有测试看着（见 D5 的同日一条）。
- **X43** [低 / 观察，1.4.11 的 desktop 一轮] 〔宿主约束〕 使用者在 app 里停下的一轮不写任何 hook 记录（2026-12-07）
  - 事实：产品窗口的一轮被使用者停下两次（一次停在只读的命令上，一次刚加载完技能），都没有 `stop` 记录，也没有 `session-end`，进程还在。只看记录，这样的窗口与“还在做”分不出来，直到兜底的唤醒到点：宿主自己的一次性定时 20 分钟后在空闲的 Controller 里触发，Controller 观察窗口、留下推送记录、发继续的那一句，窗口从手里的投递接着做完（从那一句到接受约 2.5 分钟），期间没有释放认领、没有重发。
  - 状态：观察，不计入开放；1.4.12 的 E1（推送的上限）读这一条。
  - 2026-12-07（1.4.11 收尾读宿主的发布说明，§13.354）：宿主在 2.1.335 加了 `Interrupt` 这个 hook 事件，一轮被停下时触发，并说明是人、别的会话还是系统停的。Wakeflow 的 hook 片段没有登记它，所以上面两次都没有记录。按“新机制先看宿主”，1.4.12 的 E1 设计推送的上限时先读这个事件：使用者自己停下的一轮，要不要、隔多久再推“继续”，有了它才分得出来。
  - 2026-12-14（1.4.13，§13.393）：补两条宿主事实。① 宿主文档：被打断的一轮不跑 `Stop`、改跑 `Interrupt`；`source` 是 `user`、`session`、`system`，`reason` 是 `stop`、`permission_denied`、`rewind`、`other`，`via` 可缺，是 `terminal` 或 `client`；退出时与用排队消息打断时不跑；文档没有写 desktop 的 app 里按停跑不跑。tmux 上按 Esc 量到的与此一致（先量第 1 至 3 行），所以本条标题的“不写任何记录”说的是当时登记的四种事件。② 插件的 hooks 文件里放一个宿主不认识的事件名（2.1.346，一次性的测试插件）：校验通过并提示那一项“在运行时被忽略”，同一份文件里别的事件照常跑；量的是现在的宿主，不是 2.1.335 之前的宿主本身。
- **X44** [低 / 候选，1.4.12 E3 的裁定，双传输对等] 〔开放｜1.4.14｜宿主会话层〕 desktop 上窗口还在、检出没了时，归档那一步由使用者同意之后 Controller 照“关闭”的写法做，Wakeflow 的判断不给出这一步（2026-12-07）
  - 事实：tmux 上判断给出先关窗格再启动；desktop 上关闭是归档会话，要使用者同意，文字又写着“pod 开着时不归档它的窗口”。1.4.12 E3 定为请使用者（原因写明检出没了），同意之后照已有的“关闭”一段归档，那句“不归档”加上这一个例外。
  - 没有量过的：归档一个检出已经没了的会话时 app 怎么处理分支与目录；这样的会话下一轮会不会自己拿回检出（2.1.339 起 app 不再移走刚存过工作或会话就开在里面的工作树）。两条都是 1.4.12 的 desktop 一轮的行。
  - 去处：量到之后再定要不要把归档做成判断给出的一步（带使用者同意的记号）。
  - 2026-12-11（1.4.12 E3c，§13.376）：E3c 照裁定做了：desktop 上窗口还在而检出没了时判断请使用者（没有认领或持有没落地的投递时原因是 `checkout-missing-window-open`），同意之后照“关闭”一段归档，再检查走不在场的行。归档由不由判断给出仍照本条的去处。
  - 2026-12-13（1.4.12 W 的 desktop 一轮第 10、11 行，§13.382）：没有量过的两条里量到了第一条：检出与分支被删掉之后归档会话，归档前后分支与目录都不在，app 没有自己恢复、也没有报错，随后的启动把它们重新建出来。第 10 行归档时会话的进程已经被 app 结束，归档没有写 `session-end`；第 11 行归档写下了。第二条量不了：原来的会话被归档并换掉，没有下一轮。两行里归档都是使用者同意之后 Controller 照“关闭”一段做的，判断给的是请使用者（没有工作时原因 `checkout-missing-window-open`，持有已落地的工作时 `checkout-missing-holding-work`）；去处不变。
- **X45** [中 / 缺口，1.4.12 第 E3c 批的评审与复看，双传输对等] 〔开放｜1.4.14｜宿主会话层〕 重开的步骤在启动与替换之间被切断时，新开的会话没有登记，判断认不出它（2026-12-11）
  - 事实（§13.376，两种传输都走过）：`release-claim-and-launch` 或 `withdraw-delivery-and-launch` 的步骤在助手的 `launch` 成功之后、登记的 `replace` 之前停下（进程退出，或 Controller 这一轮被打断）。desktop 上：新会话在 app 里、没有登记；只凭记录的检查与 status 对这个窗口不说话，带着观察的检查判成 `absent-resumable / recover-session`（找回旧的归档会话），新会话留在那里没人管。tmux 上的同一段见 Y35。替换之前带 `demandId` 的 status 点名的仍是 Demand 路线自己的一步；已落地的投递是归目标窗口的导入，窗口的重开路线只在 `nextActions` 里，照 `/next` 走会停一下，带观察的检查领得出去（不是死路）。
  - 现在的出路：Controller 这一轮没丢上下文时，照已经拿到的 `launch` 结果接着做 `replace`。丢了时告诉使用者有一个没登记的会话，由使用者归档。
  - 方向：把启动出来的会话的开始记录与这个窗口对上（不靠标题或工作目录单独认），判断才能给出“接着登记”的一步。是设计工作。
- **X46** [低 / 宿主事实，1.4.12 的 desktop 一轮] 〔已关闭｜§13.394〕 desktop 一轮看到的四件宿主事实，传输参考里还没有（2026-12-13）
  - ① app 会结束空闲会话的进程（`session-end`，原因 `other`），成批地结束，有一次两个会话在同一毫秒（第 8、9 行）。这样的会话在它的使用者打开它时重新起来（`resume`，没有提示），或在下一条消息时起来；这一轮里投递到这样的会话，每一次都落地了。传输参考现在只说进程在一轮之后某个时候结束、会话仍在侧栏里。
  - ② 对进程已经结束的会话调 `archive_session`，不写 `session-end`（第 10 行；第 12 行退役五个窗口时，也只有进程还在的两个会话有结束记录）。
  - ③ app 把开在 pod 检出里的会话记为拥有那个工作树（`get_session` 带 `worktreeName` 与 `worktreePath`，pod 的 Controller 因此提醒归档可能删掉检出）。第 12 行归档之后 22 秒检出还在，随后 `git worktree remove` 成功。
  - ④ 会话自己的后台命令结束时会再叫起这个会话，记成一条不带许可的提示记录（第 9 行，在 pod 的 Controller 里：它等完成确认时用的后台 `sleep` 结束的通知，440 个字符）。没有核对的：落地会话里出现这样一条记录，导入时会不会算成外来的提示。这个数在 `src/governance/result/target-session-prompts.ts` 的 `classifyTargetSessionPrompts` 里算：落地之后、导入之前，不带许可、也不是推送那一句的提示记录都归为外来。
  - 处置：①至③写进 desktop 的传输参考；④ 先核对，再定要不要写。
  - 状态：开放，1.4.13。
  - 2026-12-14（1.4.13 J 的第一步，§13.393）：④ 定了，只改文字、不补抓。导入时的归类只看许可与推送摘要，观察器对已绑定会话的每一条提示都照写，宿主在后台命令结束之后自己开的一轮先写一条提示记录（先量第 13 行）——所以它算作外来是代码推得出来的。评审参考里说明 `sessionPrompts` 的那几行原地重写：外来的里面也可能有宿主自己开的这一轮；计数到报告的时刻为止（原文说到导入）；`unobserved` 的三种原因都表示这一段没数到（原文只说了没有落地记录这一种）。①至③仍在 T。
  - 2026-12-14（1.4.13 T，§13.394）：①至③ 写进了 desktop 的传输参考（app 成批结束空闲进程、会话在打开或下一条消息时再起；进程已结束的会话归档时可能没有新的结束记录；app 把 pod 的检出记为会话自己的工作树，看到的那一次归档没有删掉检出，仍由关闭 pod 的步骤去删）。都是照现场笔记写的观察，不是对 app 的保证。四点至此都处理了。

## Y. Claude 宿主 tmux 传输（2026-10-30 汇总）

tmux 传输的问题分册（[双传输规划](../reviews/2026-10-30-claude-host-dual-transport-plan.md)原则 5；桌面分册在 X 节）。条目只做汇总与指向，修法与状态以被指向的原条目为准；原条目关闭时同步改这里。

- **Y1** [P2] 〔已关闭｜并入 W3〕 输入框首行空而续行有草稿时仍发送或重启 → W3 / H3。已修 §13.226（现场 L15 取得真实渲染）。
- **Y2** [P3] 〔已关闭｜并入 W41〕 制品更新后整批窗口 stale，首轮 `/wakeflow:next` 逐窗口探测耗时 → W41（T1）。已修 §13.225。
- **Y3** [P3] 〔已关闭｜并入 W38〕 第一次 reconcile apply 报 completed 却没改写助手副本与索引 → W38（T1）。已结 §13.225：两阶段 reconcile 的设计行为，非缺陷。
- **Y4** [P3] 〔已关闭｜并入 W39〕 replace / relocate 缺 expectedBindingId 与 Digest 时的拒绝码措辞 → W39（T1）。已修 §13.225。
- **Y5** [高] 〔已关闭｜并入 D5〕 助手是约两千行无类型的 JS 字符串，游离在静态门之外 → D5（与 desktop.mjs 一起做类型化与合同共享）。（**2026-11-09 收敛：1.3.0 批 1**——→ D5）（**已修 1.3.0 批 1，§13.238**）
- **Y6** [高] 〔已关闭｜并入 A3〕 屏幕抓取与 wrapper 剥离依赖未公开的 UI 文本，Claude Code 版本不检测不固定 → A3。（见 A3 的 1.3 进展：落地判定按许可身份，ADR-0027。）（**2026-11-09 收敛：1.3.0 批 2**——→ A3）（**1.3.0 批 2，§13.239**：见 A3）
- **Y7** [高] 〔已关闭｜并入 F1〕 产品与 Test 窗口可改写 Controller 免提示运行的助手 → F1（部分缓解：投递前核对已发布资产字节）。（**2026-11-09 收敛：1.3.0 批 3**——→ F1）（**1.3.0 批 3，§13.240**：见 F1——tmux 的 launch 与 resume（新窗格、原地、自重启）三条启动命令都带规则）
- **Y8** [中] 〔已关闭｜并入 I9〕 长寿会话按旧技能文字行事，插件更新后照旧流程刷新窗口 → I9（部分）。（**2026-11-09 收敛：1.3.0 批 7**——→ I9）（**随 I9 关闭，§13.244**）
- **Y9** [低] 〔已关闭｜并入 D11〕 pod 配置事务后 main pod 全部窗口显示 `drifted` → D11（T1）。已修 §13.225（旧窗口一次性 `drifted` 到下次 replace）。
- **Y10** [中] 〔已关闭｜并入 K2〕 宿主观察经模型逐字转抄，pod 开关每窗口约一万输出 token，16 窗格上限 → K2。（**2026-11-09 收敛：1.3.0 批 2**——→ K2）（**已做 1.3.0 批 2，§13.239**：见 K2）
- **Y11** [设计限制] 〔宿主约束〕 从未对话的会话不能 `claude --resume`，助手拒绝为 resume-exited；与桌面的 `--desktop --resume` 同源。状态：文本已写明。（**2026-11-09 收敛：宿主约束或观察，不计入开放**）
- **Y12** [固有] 〔宿主约束〕 tmux 服务器退出（终端关闭、重启）即全部窗口退出，下次由 Controller 重开并 replace。状态：行为已知，交接卡写明保活。（**2026-11-09 收敛：宿主约束或观察，不计入开放**）
- **Y13** [固有] 〔宿主约束〕 每个窗口一次信任对话，只能由用户接受。状态：行为已知。（**2026-11-09 收敛：宿主约束或观察，不计入开放**）
- **Y14** [低 / 文本] 〔已关闭｜§13.226〕 现场 L21：目标窗格不在空输入框（`target-not-at-prompt`）时，技能取值说"用户处理后重发同一个 permit"，共享参考与助手 hint 说"先记录结果再 re-arm"（K1 压缩 tmux 文本时只改了取值）；hint 只提对话框或菜单，参考没有列 `input-not-empty`。现场证实重发同一个 permit 可行且不消耗 re-arm。已修 §13.226：三处统一为"用户回答或清空后重发同一个 permit；窗口带不回输入框时才记录拒绝并 re-arm"，三种 `observed` 都列出，测试把三处钉在一起。状态：已修。
- **Y15** [中 / 漏判] 〔已关闭｜§13.227〕 现场 L22：助手的 `panes` 把同一个 tmux 服务器上所有带 Wakeflow 标识的窗格都算作相关行，再按 tmux 的列出顺序截到 16 行。服务器上还有另一个工作区的会话时（ws9 的 9 个窗格排在前面），本工作区的 Test 窗格被截出观察；存活观察缺了那一行，窗口会被判成 absent，退役或释放工作声明就可能在窗口还活着时通过。Controller 在现场自己发现并报告。已修 §13.227：相关行只留坐标与本工作区定位器相符的、带本程序 `programId` 的、带 Wakeflow 标识但没有 programId 的；不超上限时保持列出顺序，超了按这个次序优先保留。单个工作区超过 16 个窗口时仍会截断（Y10 的上限本身未动）。状态：已修。
- **Y16** [低 / 一致性，两传输共用] 〔已关闭｜§13.227〕 现场 L22：还有窗口未登记时，端点切片的 inspect / register 结果与维护 apply 的结果把 `next.owner` 报成 user，而 status 的 `pod-window-registration` 报 controller。开窗与登记在两个宿主上都是 Controller（首跑时是引导会话）自己用宿主手段做的步骤。已修 §13.227：端点的 `window-registration` 与维护的 `window-launch` 的 owner 改为 controller。状态：已修。
- **Y17** [中 / 缺陷] 〔已关闭｜§13.235〕 1.2.1 把全角 `＠` 的折回加进了内核摘要，tmux 助手核对许可文件时仍按未折回的文本算：许可 prompt 里真写了全角 `＠` 时 `deliver` 会拒绝 `prompt-digest-mismatch`（读代码所得，未在现场发生）。**已修 1.3 第一批**（§13.235）：两个助手的 prompt 摘要与内核同一条规则，测试用带 `＠` 的许可文本钉住。
- **Y18** [中 / 文本与提示] 〔已关闭｜§13.257〕 现场（1.3.1 的 tmux 一轮，§13.256）：tmux 服务器已经不在时（重启之后的常态，Y12），status 仍把 8 个窗口报成"过期"，"插件更新之后"的文本让 Controller 对过期窗口做 `resume --in-place`；助手拒绝 `panes-unavailable`，不带 `hint`，参考里也查不到这个 reason。Controller 自己跑了 `preflight`、判断出会话不在，但停下来问了用户一句才继续——重开窗口本来是它自己的步骤。要补的：助手在就地重启拿不到 pane 清单或找不到 pane 时给出提示（"窗口不在运行：用不带 `--in-place` 的 `resume` 在新 pane 里恢复，再 `relocate`；从未对话过的窗口按 `close` → `launch` → `replace`"）；"插件更新之后"的文本补一句同样的话。桌面传输没有就地重启，不涉及。**已修（1.3.1 第六段，§13.257）**：就地重启在 `panes-unavailable`、`pane-missing`、`pane-dead` 上的拒绝带提示（reason 不变，`deliver` 的拒绝不变），`windowResume` 的 tmux 段补了一句；status 仍分不出"过期但活着"与"已经不在"，由提示与文本接住。真实窗口里没有重走。
- **Y19** [中 / 宿主约束，已在文本里接住] 〔宿主约束〕 现场（1.4 的 tmux 一轮，§13.271）：插件更新之后续接的会话，上下文里仍是它更新之前加载的工具定义，重新加载也换不掉；被压缩过的会话与新开的会话拿到的是新的。服务端按当前合同校验，所以新合同多出必填成员时（1.4 的 `anchorResults`、`outsideInstructions`），老会话只能从技能文本知道怎么写。已做：目标与测试技能写出成员名并说明照技能写；重启提示与 `/wakeflow:next` 写明参考也要重读。没有做：Wakeflow 不知道哪个会话拿着旧定义，status 不报；以后给公共工具加必填成员时，技能里要同时写出成员名。（**2026-11-19 桌面一轮，§13.272：Controller 自己也一样。** 长寿、没被压缩过的 Controller 会话照 1.3 的定义带了已删除的 `snapshotDigest`，被拒一次；`thenComplete` 传不出正确类型，又被拒一次，之后改成两次调用。已在评审参考与窗口参考里写明。没有让服务端接受已删除的成员。**规则**：小版本之内不删公共请求的成员、不把可选成员改成必填而不同时在技能里写出成员名——写进 1.4.1 第 0 段的设计。没有核过的：新开或被压缩过的桌面 Controller 会话是否拿到新定义。）
- **Y20** [低 / 宿主约束与观察] 〔宿主约束〕 现场（§13.271）：① 目标窗口的 auto 模式会拒绝投递文本里没有要求的动作——快速 Demand 的 `git commit` 被拒了两次，生成的文字与规划参考已改成明说提交；别的没写进投递文本的动作仍可能被拒，目标如实交回、Controller 判返工并写明授权。② 宿主会在窗口里弹自己的菜单（这一次是教 auto 模式认识环境），它在的时候发往该窗口的投递与回调被助手以 `target-not-at-prompt` 拒绝，要使用者在那个窗口里答掉。③ 窗口很宽时宿主在对话旁显示差异面板，助手的屏幕回读可能是 pending，落地仍以 hook 记录为准。④ 升级之后老绑定的窗口一直显示 `launchIntent: drifted`，不影响门（G14、A3）。
- **Y21** [低 / 一致性，两传输共用] 〔已关闭｜§13.283〕 现场（1.4.2 的 tmux 一轮，§13.281）：① 各工具的 recover 补完事务之后不重算活动投影，verify 的 `active-projection` 失败、要再做一次 reconcile——**已修**（recover 与 apply 一样经 `afterMutationRefresh`）。② 零步的 reconcile 预览把应用标给使用者（`applyOwnerOf` 要求至少一步且都是宿主私有资产才归 Controller），verify 的下一步却把它标给 Controller；Controller 于是为一次只重写状态页的 reconcile 去问使用者。修了 ① 之后少了一个触发，进程死在事件提交与投影刷新之间时仍会遇到。状态：② **已裁决（用户 2026-11-25："两项裁决都按你的建议来"）**——零步的 reconcile 归 Controller 自己执行（`applyOwnerOf` 去掉"至少一步"的条件，带一条测试）：它只重写状态页，比 Controller 已经可以自己执行的重装助手更轻，verify 也本来就把这一步标给 Controller。**已做（1.4.3，§13.283）**
- **Y22** [中 / 缺陷，tmux 上已核实，desktop 未核实] 〔已关闭｜§13.325〕 在已绑定的窗口里输入 `/clear`，窗口悄悄脱离绑定（2026-11-29，K21 的研究）
  - 事实（2026-11-29，一次性的 tmux 工作区，干净环境的 tmux 服务器，一个没有绑定的普通会话）：`/clear` 之后同一个窗格里出现一条新的 `session-start` 记录，`startSource` 是 `clear`，会话标识与之前的不同；宿主自己的说明是"开始一个上下文为空的新会话，旧的留在 /resume 里"。没有试过已绑定的会话，下面是照代码推的：绑定仍指着旧的标识；观察器只为已绑定的会话写提示与停止记录，所以发往这个窗口的投递永远证明不了落地，status 显示的是一个最后一条记录是会话结束、实际还活着的窗口。使用者随时可能输入 `/clear`，与要不要做窗口更换无关。
  - 补充的事实（2026-11-30，同一个一次性工作区，给那一个会话单独挂了记录用的 hook）：旧会话的 SessionEnd 带 `reason: "clear"`，新会话的 SessionStart 在 0.15 秒之后、带 `source: "clear"`；目录相同；hook 进程的父进程就是 claude 进程，清空前后是同一个；权限模式保留。所以前后两个会话用宿主进程号连起来，不靠目录或时间去猜。
  - 状态：**tmux 一半已做（1.4.7 第 4 批），现场一轮在 1.4.7 收尾时走；desktop 一半登记为 X37。** hook 记录多两个键（`endReason`、`hostProcessId`）；规则只有一条——绑定会话最近的一条记录是以清空结束的 `session-end`，同一个宿主进程在那之后由清空开始、又没有绑在任何窗口上的会话就是它的接续；status 为这样的窗口给 `window-session-cleared`，tmux 助手的 `rebind --window` 按同一条规则出观察，随后 `replace` 与 `mark`。记录没有进程号（旧记录、不报它的宿主）时没有链接，今天的路照旧。没有动的：`release-claim`、`claim-held`、`binding-changed` 与句柄摘要守卫（其中一处观察登记为 Y25）。同一件事也是在原地换上下文的最短办法：进程、窗格、窗口位置都不变（K21）。
  - 现场（2026-11-30，1.4.7 的 tmux 一轮，一次性工作区）：真实观察器写下的记录与上面的事实一致（结束与开始相隔 0.2 秒，进程号就是窗格里的 claude 进程）；清空一次、清空两次、Controller 自己的窗口被清空，三种情形 Controller 都只凭参考文字走完 inspect、`rebind`、`replace`、`mark`，之后投递的落地由新会话自己的提示记录证明。**查出一处并已修**：窗口在持有工作认领时被清空，路线不带工具，文字只有一句"先把在途的投递做完或处理掉"，Controller 没有自己能走的路，停下来让使用者去那个窗口手动 `/resume`（它给的对话标题还是猜的，与宿主实际显示的不同）。修法：tmux 助手的 `resume --in-place` 多一个开关 `--undo-clear`，在同一个窗格里把绑定的会话换回来（绑定、定位器、认领都不变），续行的那一句随重启一起作为下一条提示给出；参考文字改为 Controller 自己做这件事并告诉使用者，不把使用者支去手动恢复。重测分了两步：第一版让 Controller 换回会话之后用 `nudge` 推它，现场里 Controller 自己把会话换回来了，`nudge` 却两次回 `not-needed`——它只在窗口停在 API 报错上时才推，被 Esc 打断的那一轮不算——于是改成由重启带上那一句。另记两个观察：未绑定的会话不写结束记录，所以清空两次时第二次只有一条开始；清空之后新会话的工作目录回到窗口根，不受旧会话里 `cd` 的影响。
- **Y23** [低 / 缺陷，两传输共用] 〔已关闭｜§13.331〕 维护的预览与应用之间，任何窗口写下一条事故记录，应用就被拒绝（2026-11-29，使用记录的设计调研时量到）
  - 事实：维护计划的摘要覆盖 `runtime/incidents/` 的目录状态；预览之后那里多出一个文件，应用以 `precondition-failed` / `plan-drift` 拒绝。少见，重新预览一次就过。
  - 状态：**已关闭（1.4.9）**。核心布局检查对 `runtime/incidents` 这一项只比它在不在、种类、身份、权限与属主，不比内容带来的变化；预览之后别的窗口写下事故记录，应用照常通过。预览之后才第一次建出这个目录的那一种仍然拒绝，重新预览即过。`runtime` 里别的条目照旧整节点比对。
- **Y24** [低 / 观察，两传输共用] 〔开放｜搁置｜层外〕 被取消的调用以 `io-failure/aborted` 结束，入口因此写一条事故记录并在 stderr 打一行（2026-11-29，做使用记录时看到，没有改）
  - 状态：未开始。取消不是故障；要不要为它留事故记录没有裁决过。
  - 2026-12-07（1.4.12 D0）：去处：搁置，维护者 2026-12-07 定。
- **Y25** [低 / 观察，两传输共用，1.4.7 第 4 批做 Y22 时记下，没有改] 〔已关闭｜§13.331〕 被 `/clear` 清空的窗口持有工作认领时，`release-claim` 不要存活证据就放行
  - 事实（读代码）：`release-claim` 在认领过期、持有窗口的绑定会话已结束、或存活观察说窗口不在时放行（`src/capabilities/endpoint/decide.ts` 的 `holderEnded`：最新的 session-end 晚于最新的 session-start）。清空时旧会话的 session-end 会写下（带 `endReason: "clear"`），`holderEnded` 因此为真——而窗格与 claude 进程都还活着，新会话可能正在做那个投递。放掉认领之后这个窗口可以接别的目标，投递的阶段仍停在 `host-effect-accepted`。decommission 的 `machine-verified` 用同一个判断，但它另外要求关闭之后的清单里窗口不在，所以不会误判。
  - 选项：`holderEnded` 不把 `endReason: "clear"` 的结束算作持有者结束（清空的窗口要过期或存活证据才放行）；或者保持现状，只在文本里说清空的窗口先重新接上、不用 `release-claim`。
  - 状态：**已关闭（1.4.9，使用者 2026-12-01 裁决）**。强制释放认领的条件改为四种情形任一：孤儿认领（持有者在活动根下没有条目，或窗口当前的绑定不是认领记下的那一代）、观察到窗口不在、持有会话以清空以外的方式结束、超过两小时且没有观察到窗口还活着；清空留下的那次结束不再算持有者结束。拒绝仍是 `claim-active`，`details` 说明看到了什么。端点的 `next` 与 status 给孤儿认领的`work-claim-recovery` 用同一个判断。
- **Y26** [低 / 缺口，两传输共用，1.4.9 第 1 批读代码所得] 〔已关闭｜5c1acfab〕 pod 的检出被删掉之后没有任何东西指路
  - 事实（读代码，没有运行）：检出不在了，pod 的状态退回 `creating`，verify 报的是 `pending-registration`，这个码不算失败；窗口还绑着，所以 status 也不列"登记窗口"。[协同调研](../reviews/2026-12-01-collaboration-study.md)故障表 R32 写的"verify 失败、下一步指向维护"不成立：那里不是指错了路，是没有路。`checkout-missing` 只在 pod 的状态读不出时才让门失败，那不是重开窗口能解决的情形。
  - 状态（当时）：未开始；归 1.4.10 的窗口设计（"在哪个检出里"是窗口身份的一部分）。1.4.9 没有为它加任何指路。
  - 1.4.10 第 1 批（`5c1acfab`）：检出没了的 pod 窗口在判断里是 `checkout-missing`，动作是重开并换绑（Claude Code 的两种传输；Codex 关掉），`status` 为它点名 `window-launch`。只在测试里成立：1.4.10 的 tmux 一轮没有开 pod，没有走到（门日志 §13.335）。
  - 2026-12-07（1.4.12 D0）：已关闭（`5c1acfab`）。判断表有 `checkout-missing` 一行，动作是重开并换绑（`src/application/observation/window-judgment.ts`），status 为它点名 `window-launch`。现场没有走到（§13.335）。
- **Y27** [低 / 注释，发布的助手字节] 〔已关闭｜§13.342〕 tmux 助手恢复参数那一段的注释过时了（2026-12-02，1.4.11 第 B2 批；挑错 M7）
  - 事实：`tmux.mjs` 里 `RESUME_DROPPED_FLAGS` 上方的注释仍说"会话最后一次的强度要到 1.4.11 才记"。1.4.11 起强度记在 Stop 记录里，inspect 的执行参数带的就是解析出的强度，助手照用；行为是对的，只有注释不对。改它会改发布到每个工作区的助手字节、要各工作区重装。
  - 排期：随下一次本来就重建助手的批次改（同 L29 ④）。
  - 2026-12-03（1.4.11 第 B6 批，整版评审 S1）：关闭。B3 已经改过、重新发布了助手的字节却漏了这一处；这一批把注释改成"inspect 的执行参数带的就是解析出的强度，助手照用"，助手字节随这一版本来就要重装一次。

- **Y28** [中 / 缺陷，只在 tmux（桌面没有重开这条路），1.4.11 逐行复核 V2 L03 G3] 〔已关闭｜§13.345〕 重开一个从未对话过的过期窗口会连同使用者输入框里的字一起关掉（2026-12-05）
  - 事实（读代码）：从未对话过的过期窗口的动作是重开（先 `close` 再 `launch`），判断在给出它之前不看屏幕；输入框里的字或对话框随窗格一起没了。
  - 2026-12-05（1.4.11 第 B7a 批）：关闭。判断对这种窗口也先看屏幕：对话框、菜单、输入框有字请使用者，在忙等这一轮，然后才重开（Controller 重启自己除外）。组件测试各一行。

- **Y29** [低 / 观察，只在 tmux，1.4.11 逐行复核 V2 L03 E2] 〔已关闭｜§13.345〕 没有 tmux 服务器时窗口观察报"读不出"，而不是"不在"（2026-12-05）
  - 事实（读代码）：助手把 `no server running on …` 与 `error connecting to … (No such file or directory)` 当作 tmux 调用失败，观察因此是 `unobservable`，判断请使用者；而这正是所有窗格都不在的情形（tmux 服务器重启或从没起过）。
  - 2026-12-05（1.4.11 第 B7a 批）：关闭。这两种输出读作一个空的窗格清单，窗口判为不在，按不在场的窗口带回来；README 说 tmux 服务器不在时 `/wakeflow:init` 把各窗口在自己的对话上带回来，此前与代码不符，现在一致，文字不用改。助手测试各一种输出。
- **Y30** [低 / 观察，只在 tmux] 〔开放｜搁置｜宿主会话层〕 状态栏的角色标签有时不显示（2026-12-06，1.4.11 的 tmux 一轮）
  - 事实：状态栏脚本拿宿主的会话标识去对绑定，不缓存，自 1.4.10 起没有改过。宿主最后一次画状态栏在绑定点名新会话之前，之后没有一轮对话让它重画：清空后被认下的窗口、刚重开的窗口因此没有标签，原地重启的 Controller 有。下一轮对话之后会出现。没有核实：宿主有没有让状态栏重画的选项。只登记。
  - 2026-12-07（1.4.12 D0）：去处：搁置，维护者 2026-12-07 定。
- **Y31** [低 / 设计限制，只在 tmux] 〔开放｜搁置｜宿主会话层〕 使用者自己开的窗口不被接管，结果是两个同名的窗口（2026-12-06，同上第 16 行）
  - 事实：设计只承诺接管 Wakeflow 自己开的窗口（带标记的窗格）。使用者手开一个同名、同目录的窗口并请 Controller 登记时，助手另开一个并登记那一个；Controller 如实说了，并请使用者自己关掉手开的那个。使用者是被引导的一方，本来不必自己开窗口。只登记；一轮文件的那一行改为只断言承诺的行为（T3）。
  - 2026-12-07（1.4.12 D0）：去处：搁置，维护者 2026-12-07 定。
- **Y32** [低 / 观察，只在 tmux] 〔已关闭｜§13.350〕 使用者留在一个换过对话的窗口上的选择，过不了 tmux 服务的重启（2026-12-06，同上第 18 行）
  - 事实：服务退出让每个会话结束（Y12），那段别的对话也结束，“换了对话、由使用者决定”随之消解；之后把窗口带回来时恢复的是绑定的对话，没有点名这个选择。按 1.4.11 的规则这是对的。第 B8 批在文字里加一句：带回这样的窗口时告诉使用者它回到绑定的对话，他的那一段还在历史里。
- **Y33** [低 / 待定，只在 tmux] 〔开放｜1.4.14｜宿主会话层〕 Controller 直接用 tmux 读产品窗口的画面，文字没有说可不可以（2026-12-06，同上）
  - 事实：助手的 `panes` 只给画面的类别（空闲、在忙、对话框、菜单、输入框有字），status 的 `attention` 只给通知的类型；要告诉使用者一个对话框问的是什么，Controller 几次自己跑了 `tmux capture-pane`（auto 模式放行），此前它说过看不到窗口里的文字。文字只说读回的画面不是落地的证明、不要自己往窗口里发键。
  - 待定：写明允许（只为告诉使用者对话框问什么，不作证据、不替使用者回答），还是写明只经助手与 inspect 读窗口。属于会话那一层要不要多一个读法，1.4.12 的层级文档之后定；桌面上没有对应的读法。
  - 2026-12-07（1.4.12 D0）：去处：1.4.14（维护者 2026-12-07）。层级文档（ADR-0035）没有定这一条；它要的是会话那一层多一种读窗口的办法，不是死路，随 1.4.14 的窗口文字一起定，届时给使用者看。
- **Y34** [低 / 文字，只在 tmux] 〔已关闭｜§13.370〕 宿主自己的检查出故障、助手的命令发不出去时，Controller 让使用者自己在输入框里运行助手的命令（2026-12-06，1.4.11 的真实环境走查）
  - 事实：宿主 auto 模式的分类器接连四次没有给出判断（约两分钟，之后自己恢复），助手的 `deliver` 一次也没有运行。Controller 停下、说明投递仍然准备好，这是对的；但它两次给出另一条路——让使用者在输入框里用 `!` 运行那条助手命令，并说这样“跳过这道权限检查”。发布的文字从不让使用者敲 tmux 或 shell 命令；宿主拒绝或判断不了助手的命令时该怎么做，文字里没有一句。
  - 状态：开放。一句话的事：说没有发出去、投递仍然准备好，使用者说继续时再试，不把命令交给使用者。Controller 技能的主文件没有余地，与“用使用者的语言”（L38）、宿主记忆的那一句（K26）一起放在 1.4.12 的文字批次。桌面上发送用宿主的工具，没有命令可交。
  - 2026-12-07（1.4.12 D0）：去处：1.4.12 E1（维护者 2026-12-07）：在投递的主线上，又把助手的命令交给使用者去绕过权限检查，与“使用者是被引导的一方”相抵。
  - 2026-12-08（1.4.12 批 E1a，提交 `8d9c640f`，门日志 §13.370）：在文字里关闭，只在 tmux。计划与投递参考说 tmux 的 `deliver` 那一段多三行：宿主拒绝或判断不了这条命令时，同样什么都没发出去——说明这一点、说明投递仍然准备好，使用者说继续时再发，绝不把命令交给使用者去运行。桌面上发送是 Controller 自己的工具，没有命令可交，不加对应的句子。现场看 Controller 是否照做，在 W 的行里。
- **Y35** [低 / 缺口，1.4.12 第 E3c 批的评审与第二份评审，只在 tmux] 〔开放｜1.4.14｜宿主会话层〕 重开或找回留下多余窗格的几种情形（2026-12-11）
  - 事实（§13.376）：① X45 的那一段在 tmux 上：放掉认领的走查里启动之后被切断，判断是 `recover-session`，多留一个窗格；撤回的走查里启动之后只凭记录判成 `nominal / none`，带 `demandId` 时 rearm 在旧绑定上被接纳（不是死路，但重新认领了一个正在被替换的窗口；发送随后在宿主上失败，拒绝领到检查）。② 窗格开出来之后的某一步 tmux 命令超时或失败（解析坐标、冻结标题、打标识、会话设置），留下一个没有标识或只有一部分标识的窗格。③ 带齐三个标识的窗格里进程还看不见、或启动参数读不出时，`resume` 当作没有可收养的窗格，再开一个。
  - 去处：与 X45 一起设计（把窗格与启动意图对上）；②③ 等真实发生再定要不要拒绝而不是再开。

## Z. 1.3.0 终验（2026-11-15，tmux 一轮）

终验的 tmux 一轮（gate-log §13.247）在一次性测试工作区里走了：插件更新路径、两个目标的 Demand 到归档、补充需求的续接、一个 worktree pod 的开与关、pod 里的一个 Demand 连同回调静默后的重发。下面是这一轮查出来的；桌面一轮还没有走。

- **Z1** [高 / 缺陷] 〔已关闭｜§13.251〕 插件更新之后，过期窗口是用上一版制品发布的助手重启的：status 把过期窗口排在维护之前，"After a plugin update" 的文本也是先重启、后 reconcile。写拒绝规则（F1，§13.240）由助手在 launch / resume 时加上，于是更新到 1.3.0 的工作区里 7 个非 Controller 窗口一条规则都没有带，status 与 verify 都看不出来。**已修（§13.247）**：`host-settings-assets` 不通过时，status 的 `nextActions` 与 verify 的 `next` 先给维护、再给过期窗口（本进程过期仍然最先）；status 的下一步此前根本不提助手待修，现在与 verify 的门读同一个判断；技能与 README 的顺序改为"本进程 → 已发布的宿主资产 → 同伴窗口"。修好的候选制品在另一个还没更新的 tmux 测试工作区上只读核对过（status 与 verify 都先指向维护）。**余项**：已经被旧助手重启过的窗口在下一次重启之前仍然没有规则；Wakeflow 不记录一个窗口是哪一版助手开的，所以报不出来——技能里写了"reconcile 之后把这样的窗口再重启一次"，没有检查项。更新路径在修好的制品下的现场重走，要等这一版进到主检出之后。（**2026-11-15，§13.248**：修好的制品进主检出之后在现场重走过——两个测试工作区上都是先 reconcile、后重启，重启出来的 7 个非 Controller 窗口都带 6 条规则。余项不变：此前已被旧助手重启、此后没有再重启的窗口报不出来）（**2026-11-16，1.3.1，§13.251**：写守卫 hook 不看窗口是哪一版助手开的——没带上启动规则的窗口，只要跑的是当前插件，编辑工具对受管路径的写照样被拒。余项因此只剩启动规则多拦的那一截：宿主认得的 Bash 文件命令。）
  - 2026-12-07（1.4.12 D0）：已关闭（§13.251）。余项只对 1.3.0 之前的助手开过、此后没有重启过的窗口成立；之后每次更新都重启窗口，写守卫 hook 也不看窗口由哪一版助手开。
- **Z2** [中 / 体验，用户裁决 2026-11-15] 〔已关闭｜§13.247〕 只重装 Wakeflow 自己两个助手文件的 reconcile 把应用交给用户确认，每次插件更新多一次确认（X22 当时只改了私有模式收敛那一份计划）。**已改（§13.247）**：计划的每一步都是宿主声明的私有资产操作（`statusline-asset`、`tmux-asset`、`desktop-asset`）时 `next.owner` 是 controller；计划里只要还有别的步骤（例如 `settings.local.json` 里的状态栏条目）整份仍由用户确认。种类表由宿主入口给出，公共层不认文件名。旧一些的工作区更新时计划里常带着设置条目那一步，那时仍会问一次。（**§13.248**：两种情形都在现场走过——只含资产的计划 Controller 预览 5 秒后直接应用；带两步设置条目的计划弹一次确认）（**§13.249**：桌面传输上同样走过——只重装桌面助手的计划，Controller 预览 7 秒后直接应用）
- **Z3** [低 / 缺陷] 〔已关闭｜§13.247〕 发布 supplement 包之后，`wakeflow_publish_requirement` 与 `wakeflow_inspect_board` 的 `next` 指向 `requirement-claim` / `wakeflow_create_demand`；supplement 包不认领（`supplement-of:<id>`），status 给的是 `supplement-attach` / `wakeflow_continue_demand`。**已修（§13.247）**：并入去处的判断移到内核的看板模块，三处用同一条规则；父需求还没完成的 supplement 包不算可做的一步。
- **Z4** [中 / 缺陷] 〔已关闭｜§13.247〕 requirement-supplement 续接之后的任务，投递 prompt 的阅读顺序仍列源需求的 `requirement.md` / `landing.md`（Demand 的权威引用在创建时冻结），任务包选定的却是 supplement 包的文档。现场是 Controller 自己报出来的；目标两份都读了、以任务包为准，结果正确。端到端场景对这条 prompt 只断言了非空。**已修（§13.247）**：任务包选了 supplement 成员时，阅读顺序就是它选定的成员（带 supplement 记录自己的章节），没选时不变；场景的断言收紧为"列出 supplement 的文档、不再出现源需求的"。
- **Z5** [低 / 文本] 〔已关闭｜§13.247〕 worktree pod 的产品窗口按参考用 `--wait 0` 启动，打印的观察里还没有 worktree 记录，直接登记被拒 `worktree-receipt-required`；现场 Controller 对每个产品窗口重跑 `launch`（助手收养已在运行的窗口，`adopted: true`）才拿到完整的观察——一次拒绝、五次多出来的 launch。**已改文本（§13.247）**：参考写明 `worktreeObservation: "pending"` 的观察不能登记，会话起来之后再跑一次同样的 `launch`。（**§13.248**：没有复核到——再开 pod 时 Controller 凭上一轮的记忆直接等了启动）
- **Z6** [中 / 文本与合同] 〔已关闭｜§13.247〕 回调没有到 Controller 时该怎么办，技能里没有写；评审单元的 `callback` 也不带回调的投递标识，而重发要用它。现场 Controller 翻了约五分钟参考、又去列许可目录才找到标识。**已修（§13.247）**：评审单元的 `callback` 带 `callbackId`；参考里加一段——结果已经导入、回调只是唤醒，`pending` 时让目标在原因消除后重发同一张许可，`silent` 时用 `wakeflow_rearm_delivery` 重签、把许可投给自己的窗口，再照常评审。
- **Z7** [低 / 界面] 〔已关闭｜§13.247〕 worktree pod 窗口的状态栏把 pod 名显示两遍（`fv13 · fv13 · Controller`）：显示名本身已带 `<pod 名> · ` 前缀，状态栏脚本又加了一次；既有测试的夹具用的是不带前缀的显示名，所以没有查出来。**已修（§13.247）**：已带前缀时不再加，夹具改用真实的显示名。（**§13.248**：现场复核，pod 的状态栏是「模型 · pod 名 · Controller」）
- **Z8** [观察] 〔已关闭｜§13.247〕 目标窗口在回调被拒（`target-not-at-prompt`，`input-not-empty`）之后 7 秒又发了一次同一张许可，结果相同；文本说的是等用户处理之后再发。模型行为，没有改文本。
  - 2026-12-07（1.4.12 D0）：已关闭（§13.247）：模型行为的观察，没有改文本。原先记作宿主约束不对：这不是宿主的性质。
- **Z9** [观察] 〔宿主约束〕 hook 记录里的 `cwd` 是会话当前的工作目录，不是窗口的执行根：一个产品窗口此前 `cd` 到工作区根之后，它收到的下一次投递的 `user-prompt-submit` 记录带的就是工作区根。落地按会话识别，不受影响；维护者的现场脚本不要按 cwd 认窗口（终验里我的监视脚本因此漏了两次）。
  - 2026-12-07（1.4.12 D0）：观察器正是按这个 `cwd` 找工作区（`src/entrypoints/wakeflow-hook-workspaces.ts` 的 `resolveSubject`）：会话 `cd` 进并列的账本目录之后匹配不到任何工作区，那之后的投递落地证明不了，见 F14。上面“落地按会话识别、不受影响”只在 `cwd` 仍在工作区之内时成立。
- **Z10** [未验证] 〔部分｜搁置｜—〕 tmux 一轮没有触发、仍只有测试覆盖的：rework 与 blocked / escalate 的决定；Test 投递；目标投递的 `rejected-before-send` 与目标模式的 rearm；indeterminate 的结局与 `landing-silence-exceeded` 的裁定；`nudge`；Controller 自己的服务进程过期时的就地重启（终验的起点是一个已经在新制品上的会话）；detach；取消一个 Demand。桌面一轮整轮没有走。（**2026-11-16，1.3.1，§13.256**：rework 的决定在 tmux 现场走过一次——带返工来源的再准备、第二次结果被接受、归档；这一项从列表里划掉。其余各项仍未触发；桌面一轮在 1.3.0 终验里已走过（§13.249、§13.250），1.3.1 的桌面一轮待走。）（**2026-11-16，§13.258**：1.3.1 的桌面一轮已走——写守卫、更新路径、换代、桌面 pod 的开与关；桌面上没有再走 Demand。）
  - 2026-12-07（1.4.12 D0）：更正：这是 1.3.0 终验时的快照，其中多数此后已在 1.3.1 至 1.4.11 的现场走过；逐行的核对由现场一轮的行文件接手。搁置，不再逐项维护。去处由维护者 2026-12-07 定。
- **Z11** [高 / 缺陷，自 1.1.1] 〔已关闭｜§13.247〕 tmux 助手打印的每一行窗格观察都带 `windowName`（1.1.1 为 `mark` 核对改名加的内部字段），登记合同的 `tmuxPaneObservation` 是封闭的八个字段，带着它的观察——退役的关闭证据、存活证据——整份被拒（`invalid-request`，`additional:windowName`）。观察改成按文件引用登记（K2，1.3.0 批 2）之后 Controller 不再转抄，这才暴露：关 pod 的第一次退役被拒，Controller 把证据内联、去掉这个字段，八次退役才过。助手自己的测试此前把 `windowName: null` 钉成了期望。**已修（§13.247）**：观察里的一行只取合同的八个字段，窗口名留在助手内部；测试改为对照登记合同的属性表钉住。桌面助手的会话观察逐字段构造，不受影响。（**§13.248**：现场复核，关 pod 的 8 次退役都按文件引用提交关闭证据，没有一次被拒）
- **Z12** [低 / 缺陷] 〔已关闭｜§13.247〕 closing pod 的处置建议 `git worktree unlock <路径>; git worktree remove <路径>` 的路径是相对工作区根的，而命令要在产品仓库里才找得到这个检出：从工作区根照抄，git 问的是工作区根所在的仓库（或不在任何仓库里）。两次关 pod，Controller 都自己改成了 `git -C`。**已修（§13.247）**：建议改为 `git -C <检出> worktree unlock .; git -C <检出> worktree remove .`，git 从检出找到它所属的仓库，路径仍只出现在一个参数里（W15 的引用规则不变）。在一个嵌套仓库里实测过新旧两种写法。（**§13.248**：现场复核，Controller 照建议的命令移除了 5 个检出）
- **Z13** [高 / 缺陷] 〔已关闭｜§13.249〕 死结：一份投递准备好之后发现窗口的会话已经不在（桌面传输，会话被从应用里删掉），记为发送前被拒、窗口替换之后，`wakeflow_rearm_delivery` 拒绝 `binding-changed`（信封绑定的是被替换掉的绑定），`wakeflow_prepare_delivery` 拒绝 `rearm-available:1`，目标既不能重签也不能重新准备。终验的桌面一轮里 Demand 就卡在这里。**已修（§13.249）**：被拒信封绑定的已不是窗口当前的绑定时允许直接换新信封（切片与聚合守卫两处，实现与测试目标两支）；窗口没有换时仍然先 rearm。（**§13.250**：修复进主检出之后在同一个卡住的 Demand 上复核——rearm 照旧拒绝 `binding-changed`，重新准备提交成功，投递落地，Demand 走到归档）
- **Z14** [中 / 观察] 〔已关闭｜§13.334〕 桌面传输下，窗口绑定的会话被从应用里删掉之后，status 仍把它报成 `windows-refresh-pending`（宿主会在下一条消息时换代）：Wakeflow 读不到应用的会话列表，存活只能由 Controller 用应用的工具观察。终验里 Controller 是在准备好投递之后才去核对的。**§13.249 只改了文本**（投递参考：会话可能不在的传输上，准备之前先核对）；status 自己仍然分不出"待换代"与"已不存在"。
  - 2026-12-07（1.4.12 D0）：关闭依据（§13.334 第 4 批）：查看按桌面标识查会话，判断分得出会话已不在；只读的 `status` 自己仍分不出“待换代”与“已不存在”，存活要由 Controller 用 app 的工具观察，这一半是宿主的限制。
- **Z15** [中 / 缺口] 〔已关闭｜§13.251〕 status 的路线在 `implementation-host-effect-rearm`（与 `test-host-effect-rearm`）这个前沿里只带目标，不带 `wakeflow_rearm_delivery` 要的 `deliveryId`；被拒投递的声明已经释放，`claims` 里也没有它。终验的桌面一轮里，接手的 Controller 会话只好去 `.wakeflow-active` / `.wakeflow-local` 里只读地搜这个标识——技能要它别读那些文件，"每个步骤边界都可以换一个新的 Controller 会话、status 里什么都有"在这个前沿上不成立（§13.250）。修法：前沿的目标带上当前投递的标识。路线是带摘要的合同，改它要过完整门。1.3.1。（**已做 1.3.1，§13.251**：两个 rearm 前沿带上被拒投递的 `deliveryId`，status 结果 Schema 加了这个可选字段；Controller 文本写明标识在前沿上、不要去 Wakeflow 的文件里找。另一处措辞一并改了：插件更新之后的助手 drift 就是更新本身。）
- **Z16** [中 / 宿主约束] 〔宿主约束〕 桌面传输下关闭与重启窗口靠归档会话（`archive_session`）；auto 权限模式里这个调用可能被宿主的分类器拒绝，即使用户已经在对话里同意——终验里 Controller 的归档与我替用户做的恢复（`unarchive_session`）都被判为危险而拒绝，只能用户自己在侧栏里归档再恢复（§13.250）。Wakeflow 改不了宿主的裁定；已发布的文字没有提前告诉用户有这种可能，桌面 pod 的关闭会因此要用户手工归档每一个会话。文字与桌面 pod 的现场一并放 1.3.1（用户裁决 2026-11-16）。（**文字已做 1.3.1，§13.251**：桌面传输的参考写明 auto 模式下宿主可能在用户同意之后仍拒绝归档与恢复——不重试、不绕过，请用户在侧栏里做；README 两种语言各加一句。桌面 pod 的现场仍待用户在场。）（**2026-11-16，§13.258**：桌面 pod 的关闭在现场走过。这一回 `archive_session` 5 次都放行——第一遍"hook 改了输入、没有结论"，按提示用改后的输入重发即成功，用户没有手工归档。宿主的裁定不稳定，"可能被拒"的文字不变；同一轮里 `set_session_permission_mode` 的三种结果见 X32。）
