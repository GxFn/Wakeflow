# ADR-0035 层级与责任：核心管事实，执行者经核心一侧的接口接入，宿主会话层只做适配

> 状态：`accepted`
> 提出日期：2026-12-07
> 裁决：使用者 2026-12-07 对文末六项逐条裁定，都按建议（见“裁决”一节）；起草之后过了一轮独立挑错再交裁决。方向是使用者 2026-12-06 定的（路线图 `docs/reviews/2026-12-05-roadmap-after-1.4.11.md` 第 60-83 行；K30 增补第 232-235 行）
> 基线提交：`ac3ae28b`（`dev/1.4.11`）。行号都按这个提交；其后 1.4.11 的第 B9 批（`eef9e2a7`）改了几份技能参考文字，引用以基线为准
> 相关：ADR-0003（宿主效果归 Agent）、ADR-0009（执行端点、工作声明与握手）、ADR-0010（pod 隔离执行）、ADR-0013（目标架构）、ADR-0019（Codex 项目对话）、ADR-0020（威胁模型与证据分级）、ADR-0023（hook 驱动的窗口标记）、ADR-0025（两种窗口传输）、ADR-0026（检出即部署）、ADR-0027（按许可标识落地）、ADR-0029（调用形状；助手观察文件的通用部分）、ADR-0031（防御留存）、ADR-0034（用量记录）

## 背景

- 使用者 2026-12-06：规划以 Wakeflow 自己的核心为主；宿主在做的，Wakeflow 做轻量、配合它往前走；执行者不必是常驻窗口，核心一侧做出抽象，标明几条路线、互不混杂。本决定定四件事（三层、核心向执行者要什么、路线、怎样跟着宿主走），加 K30 留下的一件：一个窗口操作走几步。
- 有两条轴，今天重合。**常驻窗口**在每条路线上都在：Controller 与 Design 窗口是使用者说话的地方，回调发往 Controller 窗口（`src/governance/result/target-result-callback.ts:34` 的 `controllerWindowId`）。**执行者**是做一个目标那份工作的：今天它也是常驻窗口（产品窗口、Test 窗口）。本决定只把两条轴分开说，不设计把它们分开。
- `src` 手写 TS/MJS 140,016 行（`git ls-files 'src/*.ts' 'src/*.mjs' | grep -v '/generated/' | xargs wc -l`，不计生成目录与 JSON）。按第 2 条的放置表：核心 68,213，执行组（今天以窗口为形态）9,231，宿主会话层 13,021，混合（pod）2,297，层外 47,254。
- 执行的抽象今天就是窗口的抽象：宿主值与传输事实（`src/workspace/host/wakeflow-host.ts:50-126`）、窗口传输端口（`src/workspace/host-runtime/wakeflow-window-transport-port.ts:157-189`）、窗口判断表（`src/application/observation/window-judgment.ts:287-327`）。Codex 只说明类型上放得进去：它的窗口判断在 1.4.10 被三条事实关掉（`src/hosts/codex/codex-host.ts:29-33`），没有真实会话的验证（`docs/references/open-items.md:512`；ADR-0027 第 45 行），也是常驻的、身份在发送之前就绑定了。
- 1.4.11 的 tmux 一轮量到：开一个窗口 7 次模型往返，Controller 一轮 1 至 5 分钟（`docs/references/open-items.md:1076`）。
- 退场条件表（`docs/references/retirement-conditions.md`）第 11 行自 1.4.8 起要求每版收尾读一次宿主发布说明；门日志里只记过一次（`docs/progress/consolidation-gate-log.md:7550`，1.4.9）。

## 决定

### 一、两条轴、三层、放置与依赖

1. **两条轴。** "执行者"只指做目标工作的那一方；常驻窗口的机制（登记、观察、判断、回调地址）为 Controller 与 Design 留在每条路线上。**一批改动以"执行者不必是窗口"为由删减 Controller 或 Design 窗口的机制，就违反本条。**
2. **放置表。** 按目录放，例外按文件列出；合计就是背景里的数。新文件按内容归组：读或推导第 9 条所列窗口才有的东西的，归执行组，并在本表加一行例外。**一批改动新加的文件内容与它所在目录的组不符、又没有在本表加例外，就违反本条**（例如 `application/observation` 里一个新的 `cleared-session-*.ts` 归执行组）。

| 组 | 目录（行数） | 按文件的例外（行数） | 合计 |
| --- | --- | --- | --- |
| 核心 | `governance/*` 除 `pod`（42,810）；`capabilities/` 的 delivery、demand、evidence、requirement、result-review、tasking、observation（18,463）；`workspace/active-projection`（1,404）；`application/observation`（2,362，见例外）；`configuration`（3,067） | `kernel/prompt-digest.ts` 归核心（107）；`application/observation` 的 `window-*.ts` 与 `cleared-session-link.ts` 归执行组 | 68,213 |
| 执行组 | `workspace/host`（471）、`workspace/window-runtime`（3,299）、`capabilities/endpoint`（2,494） | `host-runtime` 的传输端口与定位存储（539）；上面那八个观察文件（1,653）；`contracts/vocabulary/wakeflow-window-judgment.ts`（52）；`workspace/wakeflow-window-runtime-paths.ts` 与 `wakeflow-window-session-values.ts`（135）；`workspace/maintenance/wakeflow-window-runtime-projection-maintenance.ts`（588） | 9,231 |
| 宿主会话层 | `hosts/claude-code`（12,331）、`hosts/codex`（690） | — | 13,021 |
| 混合 | `capabilities/pod`（1,237）、`governance/pod`（1,060）：检出、分支是核心事实，窗口清单是执行者数据 | — | 2,297 |
| 层外 | `foundation`、`contracts`、`kernel`、`entrypoints`、`application/command`、`workspace` 的 maintenance、managed-integration、support 与其余目录外文件、`capabilities/workspace`（它切换传输，`src/capabilities/workspace/maintain-workspace.ts:376-384`） | 内含 hook 记录存储（`kernel/hook-observations.ts` 等三个文件 1,920）与共用的 hook 程序（观察器、hook 的工作区定位、写守卫、调用者窗口 1,574） | 47,254 |

3. **核心（事实）。** 需求、Demand 的状态与下一步、任务包、信封与工作声明、落地的判定、证据、评审与接受、归档。核心的记录对执行者只存不透明的身份与证据引用；`hostId`、`windowId`、`bindingId` 是存下的值（`src/governance/delivery/delivery-envelope.ts:510-512`），可以存，不可以按它分支。核心不开会话、不看屏幕、不渲染宿主步骤。**一批改动在核心组的文件里加了传输名、窗格、定位、屏幕、启动取值、宿主工具名，或按 `hostId` 分支，就违反本条。**今天已经不合的地方见后果。
4. **执行组（核心一侧的接口）。** 宿主的差别今天在三处：传输事实（`wakeflow-host.ts:50-91`）、宿主值的成员（`callerResolution` 第 113 行，可选的 `resolveLaunchValues` 第 107 行）、资源画像（`src/workspace/workspace-host-resource-profile.ts:102,113,122-136`）。新的差别这样放：判断或核心能力要读的行为事实进传输事实，每个宿主值都必须填（不可选）；渲染器与解析器进宿主值的成员，可以可选，但不给时的缺省要写明（先例：`resolveLaunchValues` 不给即照配置，`wakeflow-host.ts:104-106`）。执行组不持有 Demand 状态、不判定接受、不执行宿主效果（ADR-0003）。**一批改动在共享代码里按宿主名或传输名分支，或者加一个可选的、或只有一个宿主有值的行为事实，就违反本条**；可选的渲染器或解析器不算行为事实。
5. **宿主会话层。** `src/hosts/<host>/` 里有三类：(a) 对执行组的适配——端口实现、步骤、启动指令、文字取值、hook 观察画像；(b) 宿主安装——设置与权限规则、状态栏、MCP 配置、维护能力；(c) 发布到工作区的助手脚本，其中也有规则（`assets/shared/cleared-session.mjs` 与 `cleared-session-link.ts` 是同一条接替规则，后者第 20 行写明）与证据的第二个读者（`assets/shared/hook-records.mjs`）。它不写 Demand 状态、不判定落地（判定在 `src/capabilities/delivery/decide.ts:128-158`）。第 14 条适用于 (a) 与 (c)；(b) 照 `CLAUDE.md` 的受管文本规则。**一批改动让助手脚本里的规则与共享代码里的同名规则不同，就违反本条**（两份实现的对拍测试排在 1.4.12 的 T0a，路线图第 211 行）。
6. **层外。** 底层机制、工作区安装与共用的 hook 程序不归三层。hook 记录是核心判落地的证据；它放在 kernel 是观察器的导入闭包要求的（`.dependency-cruiser.cjs:171-192`）。记录的字段由共用的观察器（`src/entrypoints/wakeflow-hook-observer.ts`）按 Claude 形状的输入写，宿主画像只给 `unwrapPrompt` 与 `projectWindowState`（`src/kernel/hook-observations.ts:230-239`）。宿主若自己提供"知道落地与结束"，退场的是观察器的采集；记录作为证据仍在（`retirement-conditions.md:39`；ADR-0031 决定 3）。
7. **依赖。** 实际的引用次序（`tooling/architecture/layer-map.cjs:17-45`）是 governance ← workspace ← application ← capabilities，hosts 只引用 foundation、contracts、kernel、configuration、workspace，governance 不引用 workspace。核心与执行组在 workspace、application、capabilities 三层里交错，检查器分不出它们；`.dependency-cruiser.cjs:118-132` 只管能力切片之间、宿主之间互不引用。本决定不加依赖规则。执行组读核心的记录（工作声明、投递结局）来形成窗口事实是允许的；核心能力只经组合根交来的宿主值碰宿主。**一批改动让 governance 引用执行组的类型或词汇，或让宿主层引用 governance、application、capabilities，就违反本条**（后者检查器已拦）。今天的双向引用见后果。

### 二、核心向执行者要什么

8. **四项必须，一项方便。** 不问执行者是窗口、子代理还是别的会话：
   - Q1 读得到任务包：按相对它自己执行根的路径读（`src/capabilities/delivery/prompt.ts:19-60`）。
   - Q2 带着证据导入结果：经本工作区的 MCP 工具，以 `deliveryId` 与 `claimDigest` 为栅栏。
   - Q3 落地可证明，证据只有两种来源：目标会话的 `user-prompt-submit` 记录，摘要或许可标识相符——自动匹配，或由 Controller 的显式解决点名这条记录（`decide.ts:109-118`；`src/capabilities/delivery/service.ts:1675-1678`），等级 `host-observed`；传输的 `landingEvidence` 为 `send-return` 时的发送返回（今天只有 Codex，`codex-host.ts:26`），等级 `agent-reported`（ADR-0020 决定 2，第 28 行）。只有陈述不会得到 accepted（`decide.ts:145,157`）。依据：`AGENTS.md:292-294`、ADR-0009 落地记录（第 8 行）、ADR-0027 第 27、45 行。文字不得把 `agent-reported` 叫作宿主证据（ADR-0020），所以 Codex 那一句（`src/hosts/codex/codex-agent-text-profile.ts:93-95`）照旧。
   - Q4 身份在许可之前就定下并有证明：绑定要有先到的 `session-start` 记录（`src/capabilities/endpoint/decide.ts:199-200`），没有绑定就 `binding-missing`（`src/workspace/host/wakeflow-window-route.ts:133`），信封、提示与工作声明都带它（`delivery-envelope.ts:509-514`、`prompt.ts:35-40`、`src/governance/delivery/work-claims.ts:108`）。
   - Q5 叫得回 Controller（方便，不是必须）：回调的落地只认 Controller 会话的 `user-prompt-submit` 记录，没有发送返回、没有显式解决；决定记下之后就是 `acknowledged`，回调没落地也能记决定（`target-result-callback.ts:255-283`）。
9. **窗口才有的东西只经路线的事实问。** 窗格与定位、存活与屏幕、被清空与换了会话、版本旧了与原地重启、启动取值、打标识与换位置、推一句继续、调用者窗口的认出（`src/entrypoints/wakeflow-caller-window.ts:14-28`）、按工作目录的角色门（`src/entrypoints/wakeflow-caller-role-gate.ts:15-25`）。"要求"指：没有它，核心对这条路线完不成 Q1-Q4。读一个别的路线留空的事实、留空时保持今天的行为，不算要求。所以 1.4.12 的 E3（路线图第 218 行）可以把 `callerResolution` 当路线事实读（`src/entrypoints/wakeflow-public-mcp-server.ts:111`），报 `none` 的路线（Codex，`codex-host.ts:40`）保持今天的行为；E1 的推送上限（第 216 行）读推送记录，没有推送的路线记录为零，同样不算要求。**一批改动让投递、评审或任务规划在某条路线缺少上面任何一项时走不通，就违反本条。**

### 三、路线

10. **路线表。** 今天已有的三条：

| 路线 | 执行者形态 | 用宿主的哪样能力 | 落地凭什么 | 使用者在哪里说话 | 什么时候用 | 状态 |
| --- | --- | --- | --- | --- | --- | --- |
| Claude Code · tmux | 常驻窗口：tmux 窗格里的会话 | 助手 `tmux.mjs`（11 个子命令）；hook 记录 | 绑定会话的 `user-prompt-submit` 记录（`host-observed`） | 每个窗格 | 工作区 `hosts.claude-code.windowTransport` 为 `tmux`（缺省） | 今天已有 |
| Claude Code · 桌面会话 | 常驻桌面会话 | 助手 `desktop.mjs`（7 个子命令）；app 的会话工具；hook 记录 | 同上 | 每个桌面会话 | 同一个键为 `desktop` | 今天已有 |
| Codex | 项目线程 | Codex 的线程工具 | 发送返回（`agent-reported`）；有记录时以记录为准。代价：越级提示的观察总是 `unobserved`（`src/governance/result/target-session-prompts.ts:13-15`），"让它继续"那一行要落地记录（`window-judgment.ts:260-268`），所以不会出现 | 每个线程 | Codex 宿主 | 今天已有，类型上的契合（背景） |

    以后的三条只写核心一侧要什么、什么能证明落地；都不在 1.5.0 之前做。宿主事实出自下面的网址，挑错的人没有重读这些网页：https://code.claude.com/docs/en/sub-agents 、https://code.claude.com/docs/en/hooks 、https://code.claude.com/docs/en/headless 、https://code.claude.com/docs/en/claude-code-on-the-web 、https://code.claude.com/docs/en/cloud-environments 。

| 路线 | 核心一侧要什么 | 什么能证明落地 | 没核实的 |
| --- | --- | --- | --- |
| Controller 会话里的子代理 | Q4 按今天的写法不成立：`agent_id` 在 Agent 调用开始之后才有；要先有一个可指认的身份，或者改 Q4 | 父会话里对 Agent 调用的 hook 记录（带 prompt）配同一 `agent_id` 的 `SubagentStart`——不是目标会话的记录，要裁决 | 子代理里有没有 `user-prompt-submit` |
| 宿主 CLI 的无头一次运行 | `session_id` 在运行之后才在输出里；要满足 Q4，得先跑一次只为建会话的运行、登记，再 `--resume` 送投递；不能带 `--bare`（它跳过 hook） | 那次 `--resume` 运行自己的 `user-prompt-submit` 记录 | `-p` 的提示是否触发该 hook；`--bare` 何时成为缺省 |
| 云端会话 | Q1、Q2、Q4、Q5 都不成立：云端看到的是远端仓库，没有本机的任务包、MCP 服务、`session-start` 记录，也够不到 Controller | 只能是 `--cloud` 排队之后的返回；它是排进队列的返回，与 Codex 同步的线程返回不是一类 | 返回的形状与含义 |

11. **一条路线的机制不进另一条。** 共享代码不出现路线名，只读事实；一条路线的字段不进共享类型与公共结果。文字在合并后的 1.4.14 按传输拆开之前（路线图第 180 行），一句只属于一种传输的话写进那种传输自己的参考文件（有的话，如 `desktop-flow.md`），没有就写进共用文件并在句子里点名传输；不为每一句开登记。两种传输一等、同批改动的规则（`CLAUDE.md`）不变。**一批改动在共享类型或公共 Schema 里加了只属于一条路线的字段，或者在共用文字里写了不点名传输的单传输句子，就违反本条。**
12. **加一条路线**要动的不只端口：`HOST_HOOK_EVENTS` 与观察器（`src/kernel/hook-observations.ts:101-108`）、按字面判断的启动模板种类（`workspace-host-resource-profile.ts:345-391`）、三份公共结果里封闭的 `transport` 枚举（如 `wakeflow-prepare-delivery-result.schema.json:237`）、登记的观察种类（`wakeflow-window-host-binding-registration-request.schema.json:337,360,383`）。落地若不是目标会话的 `user-prompt-submit` 记录、身份若不能在许可之前定下，先由使用者裁决；路线按工作区选还是按投递选见裁决 6。

### 四、怎样跟着宿主走

13. **每版收尾读宿主（已是规定，`retirement-conditions.md:11`）。** 本决定只加两件：收尾任务书列这一行；读的范围除了退场条件各行，还有本决定的以后的路线与第 16 条的"宿主缺口"步骤，两个宿主都读。起点是上一次记录的版本；Codex 从没记过，没有起点：第一次读时写明读了哪一段、读到哪个版本，此后从那里接着读。写进当版门日志一段；条件出现的进登记簿，由下一版 D0 排期；同一步不改代码。1.4.11 的那次读取在收尾时做了（门日志 §13.354：Claude Code 2.1.335 至 2.1.337 对照十二行，没有条件出现；Codex 的两行不在那个来源里，仍没有起点）。
14. **新机制先看宿主，两半都在**（路线图第 68-69 行）：窗口与传输这一层要新增机制时先看宿主有没有——有就接在已有的传输端口后面用它的，宿主多半会有的只做最小的修正或登记，不新建。任务书写明查过宿主的哪项能力与出处，或"没有找到"。退场条件表第 10 行照原文："加一个补丁类的机制时，同一批在这里加一行。写不出条件的，先想清楚它是不是判断。"算"新机制"的：新的助手子命令、记录种类、步骤种类、传输事实、宿主工具调用。让已承诺的行为成立的修正不算（例如 E3 里 desktop 上开出第二个会话的修正）。
15. **换用宿主能力排在 1.5.0 之后**，一件一件，各有设计与挑错（路线图第 70-72 行）。在端口之内的接在端口后面；在端口之外的（hook 记录与观察器、写守卫、清空接替规则）各自定接缝，逐件设计时定。

### 五、一个窗口操作的步数

16. **步数由宿主层渲染，每一步归一类。** 步骤在 `src/hosts/claude-code/claude-code-window-steps.ts`；Controller 一步一次调用，做完再检查（`windows-and-pods.md:103`）。每一步要么是"宿主缺口"（宿主没有一个操作做完它，要有退场条件），要么是"Wakeflow 自己的次序"。

| 动作 | tmux | 桌面 | 宿主缺口 | Wakeflow 自己的次序 |
| --- | --- | --- | --- | --- |
| 开窗口并登记 | 3（已登记 4） | 4 | 桌面开完再设权限模式与标题 | 登记→打标识（标识带绑定标识）；重开前先关 |
| 先释放认领再开 | 6（7） | 7 | 同上 | 释放、记结局、重新准备 |
| 找回会话 | 3 | 1 | — | tmux 恢复之后换位置、打标识 |
| 找回并继续 | 4 | 3 | 被切断的回合不自己重试 | 桌面 `nudge` 留记录，`send_message` 才发送 |
| 认下接替的会话 | 3 | 2 | `/clear` 换了会话标识而不说 | tmux 打标识 |
| 回到原来的会话 / 原地重启 | 1 / 1 | 0 / 0 | 运行中的会话换不了工具定义；`/clear` 不说新旧关系（`retirement-conditions.md:21-22`） | — |
| 让它继续 | 1 | 2 | 被切断的回合不自己重试 | 同"找回并继续" |

    每个操作外面另有一次观察、一次检查、一次再检查，通常还有一次状态：至少 n+3 次调用。
17. **改步数要写出来。** 一批改动新增窗口动作或步骤、或改变步骤次序，任务书写出两种传输上改前改后的步数与每一步的分类。这是任务书的写法，不是运行时检查。

## 不做的事

- 不搬代码，不改到 1.5.0 为止各版的范围；不设计以后的路线，不为它们预留字段或分支（ADR-0031：不为可能有用而建）。
- 不加运行时守卫、状态机或依赖规则；第 13、14、17 条是维护做法。
- 不把宿主的会话记录当状态权威；落地仍由核心按证据判定（ADR-0031 决定 3）。
- 一个执行端点一份工作声明不动，等并发粒度的设计（ADR-0009 第 3 节第 46 行：声明同时互斥端点的注意力与产品仓库的工作树；ADR-0031 决定 2 第 28 行）。
- `windowId` 用 ADR-0009 的说法叫"执行端点"的标识；持久值的前缀 `window_`、`window_binding_` 不动（`src/contracts/identity/wakeflow-durable-id.ts:20-22`，`wakeflow-typed-id-prefixes.ts:9`）。不用"槽"：路线图第 326-328 行把它留给"角色加仓库"的配置键。

## 后果

- 双向引用（第 7 条）：执行组引用核心——`application/observation/window-delivery-facts.ts:5-12`（工作声明、Demand、越级提示）、`workspace/host/wakeflow-window-route.ts:15`（pod）；核心引用执行组——`capabilities/observation/service.ts:67-77`（窗口事实与判断）；宿主层引用核心的配置——`src/hosts/claude-code/` 下 6 个文件引用 `configuration/wakeflow-config.js`。
- 核心组里已经不合第 3 条的：`src/capabilities/observation/service.ts:219,308-309`（传输事实）、`:729`（过期判定）、`:961-978`（窗口判断）、`:1006-1063`（带窗格、`relocate`、`mark` 的过期路线）；`src/application/observation/workspace-observation.ts:72,148,243,614-670`（启动取值与权限模式）；`src/governance/result/target-session-prompts.ts:42` 的 `nudgePrompts` 是持久事件的成员（`target-result-recorded-event-data-v2.schema.json:95,129`），改它是持久格式的改动（ADR-0031 决定 7）；kernel 里助手的推送记录（`src/kernel/helper-observation-file.ts:106-190`）由核心评审读（`src/capabilities/result-review/service.ts:922-930`）；核心注释点名 Codex（`src/governance/delivery/delivery-outcome.ts:19-21`）。
- 不合第 11 条的：共享路由类型带 `transport` 与桌面专有的 `desktopSessionId`（`wakeflow-window-route.ts:51-53,170-171`），进三份公共结果（`src/capabilities/delivery/service.ts:1274-1275,1308-1309`；`result-review/service.ts:1031-1032`；三份结果 Schema 的封闭枚举）；去掉它是公共输出的改动，随文字读它（基线 `desktop-flow.md:176-177`）。Codex 制品里的 `windows-and-pods.md` 提到 tmux 11 次；Claude Code 的占位取值一个值里混着两种传输（`src/hosts/claude-code/claude-code-agent-text-profile.ts:81-185,202-262,281-347,389-411`）。Claude Code 的 hook 画像凭 `TMUX` 环境变量、不凭配置在两种传输上跑 tmux 投影（`claude-code-hook-observation.ts:98-136`）。
- 不合第 4 条的：`clearedSessionRebind === "helper-observation"` 被借来表示"能凭进程认出会话"（`window-facts.ts:248`、`window-switched-records.ts:32,43`、`delivery/service.ts:991`），一个事实两种意思。端口类型里只有一条路线产出的观察值（`restorable: "archived"`、步骤需要的 `title` 与 `permission-mode`，`wakeflow-window-transport-port.ts:97,102`）是观察的封闭词汇，不是要每个宿主填写的事实，第 4 条不管。
- 清点测试的词表看不到 `desktopSessionId`、`helper`、`nudge`（`tests/tooling/architecture/host-knowledge-inventory.test.ts:36`）。它是第 4 级的维护者测试（同文件第 7 行），不是 ADR-0031 说的运行时防御（决定 1-3，第 27-29 行），所以扩词表不受"不加守卫"约束；做法：登记，随上面各处的修正一起扩。
- 上面各条由 D0 登记、排期；本决定不排。此后每份批次任务书多读一份文档。

## 裁决

使用者 2026-12-07 裁定：六项都按建议——1 取 (a)，到 (c) 的情形出现时再议；2 取 (a)，(b)(c) 登记为候选；3 取 (c)；4 取 (a)；5 取 (a)；6 取 (c)。下面保留各项当时的选项与理由。

1. **`windowId` 这个名字。** (a) 不动，本决定写明它是执行端点的标识——不花代码；(b) 1.5.0 之前改名——动持久格式、三份公共 Schema 与所有读者，违反"范围不变"；(c) 真有第二种执行者形态时再议。建议 (a)，到 (c) 时再议：今天只有窗口一种形态，改名只换字。
2. **一个窗口操作的步数（K30 的另一半）。** (a) 先量：Controller 改成 `xhigh` 之后，1.4.12 的现场一轮量每步耗时；(b) 宿主层里合并相邻、中间没有 Wakeflow 工具调用的步骤（tmux 重开时的 `close` 与 `launch`、找回并继续里的 `mark` 与 `nudge`），每处省一次调用，两种传输都要看；(c) 改掉"登记→打标识"的次序，或省掉操作外面的观察与再检查，每个操作省一至两次，是绑定合同与判断证据的设计改动。建议 (a)，(b)(c) 作为候选登记，由 D0 按量出的数排；成本是 1.4.12 里步数不变。
3. **pod 归哪一层。** (a) 核心，窗口清单当执行者数据；(b) 以后拆成核心（检出、分支、谱系）与执行组（窗口清单）；(c) 今天标"混合"。建议 (c)；有不是窗口的路线要用 pod 时再做 (b)，那是一次跨两层的搬动。
4. **以后的路线列几条。** (a) 三条都列，只写核心要求与落地凭据，标明没核实的；(b) 只列子代理。"一条不列"不是选项：路线图第 79-81 行要求列出以后的路线。建议 (a)：只是文字，把"落地不是目标会话的记录""身份在发送之后才有"两个裁决点提前摆出来。
5. **D0 的层级标签。** 2026-12-06 同意的是三个标签（路线图第 93-95 行）。本稿另需"层外"与"混合"：观察器、hook 记录存储、写守卫在本稿里是层外，而路线图第 63-65 行把"知道它落地与结束、把写入限制在它的检出里"归宿主一侧。(a) 五个标签，并写明与第 63-65 行那句的差别；(b) 只用三个，层外的各项硬归一层（观察器、记录、写守卫归宿主会话层，安装代码没有合适的层）；(c) 三个加"层外"，pod 逐项归核心或执行组。建议 (a)：硬归会让 D0 的层级占比失真；成本是改一处已同意的做法。
6. **路线按工作区选，还是按投递选。** 传输今天一个工作区一种（`wakeflow-host.ts:27-29`），ADR-0025 否决了逐窗口混搭（第 25 行，选项 B）。子代理与无头运行若要与常驻窗口并存，就是按投递选。(a) 按工作区；(b) 按投递，要重开 ADR-0025 选项 B 的理由；(c) 现在不定。建议 (c)：1.5.0 之前没有任何一批依赖它；成本是以后的路线一直停在文字上。

## 接受之后改的文件

接受的同一个提交改了决定列表、文档索引、退场条件的用法与路线图第 2 节的注记；登记簿的各条随 1.4.12 的 D0；指令文件的那一行要先给使用者看。

- 指令文件 `CLAUDE.md` 与 `AGENTS.md`：加一行指向本决定，与 D0 的指令文件改动一起逐行给使用者看（路线图第 82 行）。
- `docs/decisions/README.md` 的列表与 `docs/README.md` 的索引。
- `docs/references/retirement-conditions.md` 的用法（第 8-14 行）：读的范围加上以后的路线与缺口步骤（第 13 条）。
- `docs/references/open-items.md`：K30 的"另一半"指到本决定；L6 加一句；后果各条成为新登记，由 D0 排期。
- 路线图第 2 节：注明文档已写成及编号；版本收尾的任务书模板加第 13 条那一行。

## 下一份任务书应引用的

- 第 1-3 条与第 7 条（两条轴、放置表、核心不做的事、依赖），第 11 条（路线不互相渗透与过渡期的文字规矩），原文引用。
- 第 8、9 条（Q1-Q5 与"要求"的定义）。
- 第 14 条（新机制先看宿主，两半都在；什么算新机制）与第 17 条（改步数要写出前后步数）。
- 裁决的结果，按编号逐条。
