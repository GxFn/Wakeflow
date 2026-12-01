# ADR-0021 发布模型与平台范围

> 状态：`accepted`
> 提出日期：2026-10-18
> 裁决日期：2026-10-18
> 基线提交：`6fc7d70a`
> 相关：ADR-0018（当前基线）、ADR-0020（威胁模型）、技术债务复审 §9 的 Q1/Q2/Q11、登记 B11/C1/E1、gate-log §13.179

## 背景

- 版本号从 `1.0.0` 起一直在 `main` 上原地推进：`1.1.0-rc.1` 到 `1.1.0-rc.5` 没有一个打过 tag，同一个版本号对应过多份不同的制品字节（登记 C1）。安装缓存按版本号键控，宿主看到的"同版本"可能是不同的构建。
- `release:check` 是提交后的严格门（要求 `main`、干净树、`v<version>` tag 指向 HEAD、`origin/main` 同一提交、Node 24），从未真正跑过一次（批次 4 余项）。
- 平台范围从未对用户声明：两份 README 写的是"macOS 与 Linux"，`package.json` 没有 `os` 字段，需求总览却声称已经声明（登记 B11）。运行时的锁与 hook 协议依赖 POSIX 的 pid、link 与权限语义，只在 macOS 上被完整验证过。
- Codex 版的原生项目创建入口从未在真实 Codex 会话里跑通（登记 E1），README 与 marketplace 对此没有任何说明。

## 问题

发布与范围三件事没有规则：用什么版本号、什么时候必须换号、支持什么平台与宿主。不定下来，缓存与现场测试就无法指向一个确定的构建。

## 决定

1. **正式版本号。** 停用 `rc.N`。当前候选以 `1.1.0` 作为第一个正式版本；之后按测试需要推进小版本（patch），功能面扩大时推进 minor。
2. **一版本一字节。** 一旦 `v<version>` tag 存在，`plugins/` 的任何字节变化都必须先 bump `assets/release/version.json`。`wf handoff` 以 `version-bytes` 检查强制：本地存在当前版本的 tag 时，比较两份 `artifact-manifest.json` 的文件摘要与 tag 上的记录，不同即失败；tag 不存在时只记录"未比较"。
3. **tag 打在 bump 提交上，`release:check` 在 tag 之后真跑一次。** bump、重建、提交、推送、tag、`release:check`、缓存刷新仍是各自独立的动作，每一步都要用户明确授权（CLAUDE.md）。远端 CI 不做发布动作（ci-workflow 测试禁止 `release:check` 进入工作流）。
4. **只支持 macOS 的本地文件系统。** Linux 与 Windows 不支持：两个制品的 `package.json` 声明 `os: ["darwin"]`，两份插件 README、仓库 README、插件描述与需求总览写明；运行时不加平台硬拒绝（Ubuntu 的 CI 门仍要跑同一套测试），B11 要求的非本地文件系统预检不在本决定内。
5. **Codex 版标为 preview。** 插件描述、仓库 README 的宿主表与 Codex 的宿主信任步骤开头都写明"原生项目创建入口尚未在真实 Codex 会话里跑通"，直到现场跑通一次再摘掉。

## 后果

- 代码：`tooling/artifacts/plugin-metadata.ts`（描述与 `os`）、`tooling/handoff/handoff.ts`（`version-bytes`）、`src/hosts/codex/codex-agent-text-profile.ts`（信任步骤开头）。
- 文本：`assets/agent-text/README.md`、`README.zh-CN.md`、仓库 README、`.claude-plugin/marketplace.json` 的描述、`docs/requirements/README.md` §4。
- 登记：C1 由规则 2 关闭的前提是 `v1.1.0` 打上；B11 的声明部分关闭、预检部分保留；E1 的标注部分关闭；Q1/Q2/Q11 从待裁决表移除。

## 未决问题

- 何时打 `v1.1.0`：等第一轮现场测试通过后由用户授权；打 tag 前所有制品字节都已在 `main`。
- 非本地文件系统的预检阻塞（B11 建议）是否要做，等现场测试后再议。

## 2026-11-13 补记：非本地文件系统的预检（1.3.0 批 5，gate-log §13.242）

未决问题里的预检做了（open-items B11）。维护预览对工作区根与账本根各读一次所在卷的类型（`df -P` 找挂载点，`mount` 读类型；路径还不存在时看最近的已存在祖先），不是 `apfs` / `hfs` 就以 `filesystem-unsupported:<类型>` / `ledger-filesystem-unsupported:<类型>` 阻塞，零写。读不出类型不是证据，不阻塞。verify 自己不探测文件系统：已经初始化在本地卷上的工作区不会换卷，搬走的工作区在下一次维护预览时被拦住。

## 2026-11-15 补记：远端门只跑受支持的平台（用户裁决，gate-log §13.246）

决定 4 把平台范围定为 macOS 的本地文件系统，远端的 verify 工作流却一直在 Ubuntu 与 macOS 上各跑一遍门与制品检查。用户裁决只做 macOS：Ubuntu 从矩阵里撤掉，`handoff` 与 `release` 两个作业也改到 macOS。理由有两条——在不支持的平台上通过并不说明什么，失败却要花时间去迁就它；而自 1.3.0 起发布检查要求整次远端运行为绿（open-items C12），一个不支持平台上的红会直接挡住发布。失去的是一台 Linux 干净机器的旁证：大小写敏感文件系统上的导入路径问题仍由 TypeScript 的大小写一致性检查拦住，干净检出的问题由 macOS 的运行器同样能暴露。测试里为别的平台留的分支（文件系统类型探测在非 darwin 上返回 null 等）保持原样，它们描述的是运行时的行为，不是 CI 的范围。

## 2026-11-29 补记：运行时的 Node 范围加上 26，24 再留一个版本（1.4.6，用户裁决）

背景里写的"Node 24"不再是唯一受支持的运行时。用户裁决 Wakeflow 最后用 Node 26：1.4.6 起开发与门钉在 26（`.nvmrc`），运行时的范围是两段——24 那一段不变（`>=24.19.0 <25`），加上 26 那一段（`>=26.13.1 <27`，下界是整门实际跑过的版本）；25 不在内。24 作为退路再留一个版本，之后去掉，范围回到一段。

- 范围的三处声明（根 `package.json`、`tooling/artifacts/plugin-metadata.ts`、`src/contracts/vocabulary/wakeflow-runtime-engines.ts`）逐字相同，制品测试核对；两个 launcher 顶部的守卫、Claude 助手的 preflight、`release:check` 与 `wf doctor env` 都按"落在任何一段里"判断。范围外的 Node 仍然在任何业务代码之前被拒绝：MCP 入口打一行并以 1 退出，hook 入口打固定代码 `node-version` 并以 0 退出。
- 远端：三个主作业读 `.nvmrc`，所以跑在 26 上；`gate` 另有一条腿跑在 24 那一段的下界上，直到 24 被去掉。
- 类型（`@types/node`）与编译目标在 24 还被接受期间留在 24 的下限上。
- `release:check` 要求的"门跑在 Node 24 上"随之读作"门跑在受支持范围内的 Node 上"。

## 2026-11-30 补记：开发与门在 Node 26，24 那一段只为 Codex 桌面应用留着（1.4.7，用户裁决）

上一条补记里"24 再留一个版本，之后去掉"没有照做。1.4.7 起运行时的范围是 `>=24.22.3 <25 || >=26.13.1 <27`，规则是一句话：范围要盖住受支持的宿主自己提供的 Node。

- **26 那一段是 Wakeflow 自己的版本。** 开发与门都在 26 上（`.nvmrc` 钉着 26.13.1），下界是整门实际跑过的版本。
- **24 那一段只为一个宿主留着。** Codex 制品的启动命令是宿主给的运行时优先、`PATH` 上的 `node` 兜底（open-items E5）；Codex 桌面应用用它自带的 Node 启动 MCP 与 hook，那个 Node 由应用管理：用户配置能把应用内置的脚本运行环境指到 26，自带的 Node 仍是 24.22.3，改不了（open-items E6，使用者在应用里试过）。所以下界取应用今天带的 24.22.3，不再是 1.4.6 的 24.19.0。
- **什么时候去掉。** Codex 应用自己带 26 的时候。那时范围回到一段，远端那条腿、类型定义与文本跟着改；解析与守卫的写法不用动。
- 范围之外的版本——25、24.22.3 之前的 24、27 及以上、26.13.1 之前的 26——在任何业务代码之前被拒绝：MCP 入口打一行并以 1 退出，hook 入口打固定代码 `node-version` 并以 0 退出。

经过：1.4.7 第 1 批先按只接受 26 做完（`3be0b039`），做的时候发现 Codex 应用自带的 Node 是 24（登记 E6）。使用者先裁决范围保持只接受 26、Codex 一侧自己升级，在应用里试过之后改为给 Codex 留着 24；两次裁决的原话在登记 E6。只接受 26 的制品没有发布过。

跟着的事：

- 范围的三处声明（根 `package.json`、`tooling/artifacts/plugin-metadata.ts`、`src/contracts/vocabulary/wakeflow-runtime-engines.ts`）逐字相同，制品测试核对。两个解析器、launcher 守卫的生成、Claude 助手的 preflight、`release:check` 与 `wf doctor env` 一直是"几段 `>=A.B.C <D` 用 ` || ` 连起来、落在任何一段里就算"的一般写法，两次改动都只动声明的值与测试的期望。launcher 的真实进程测试与两份助手 preflight 的版本表在每一段的两侧各跑：24.22.2 与 25 不算，24.22.3 与更高的 24 算，26.13.0 与 27 不算，26.13.1 与更高的 26 算。
- 远端：`artifact`、`handoff` 与 `release` 只在钉住的版本上；`gate` 另有一条腿跑在 24 那一段的下界 24.22.3 上，带显式开关 `WAKEFLOW_ALLOW_UNPINNED_NODE=1`，那个版本号由测试绑在范围最低那一段的下界上。
- 类型（`@types/node`）跟着范围里最低的那一段，留在 24 这一条线；编译的 `target` 与 `lib` 不动（ES2024）。
- 测试支撑里为 `fs.cp` 按 umask 新建目录补的目录权限对齐在 1.4.7 去掉。那是 24.19 上的行为；范围的两个下界 24.22.3 与 26.13.1 上 `fs.cp` 都保留目录的权限位（两个版本上都量过），原先靠它的测试不带它在两个版本上都通过。预备工作区的复制之后仍逐项复验权限位。
