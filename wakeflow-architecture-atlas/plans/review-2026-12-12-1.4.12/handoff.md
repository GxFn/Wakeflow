# Wakeflow 1.4.12 图谱交付

2026-12-12 · 冻结源码 `095d1466` · 分支 `atlas/refresh-1.4.12`。**图谱独立检查退出 0，真实浏览器渲染 94/94，87 份指纹全部匹配。**

[图谱入口](../../maps/README.md) · [逐页台账](ledger.md) · [逐页源码、Schema 与测试锚点](validation-provenance.md) · [逐图与回执](../../maps/01-diagram-review-ledger.md) · [刷新计划](plan.md)

## 文档变动

原 82 页中更新 80 页、删除 2 页，新增 10 页。当前 90 页包含 17 个专题的 86 页和 4 份总入口。台账按新旧路径的并集列 92 行，第一笔是专题提交，交叉核对、索引和渲染回执在 `06d0ca37`。现有审阅历史原样保留。FigJam 未同步，仍为旧快照。

四份总入口位于 `maps/`，分别为 `README.md`、`00-agentic-diagram-standard.md`、`01-diagram-review-ledger.md` 和 `02-file-review-index.md`。子项目 README 重写基线与统计，图谱的 `src/main.ts` 仅同步首页文案，阅读器逻辑、检查器规则及最终 Vite 配置均未变。

下表文件名相对该专题，省略 .md。每组均重审 README。除第 10 组外均更新 file-dependencies，除第 10、17 组外均更新 runtime-call-flow。表中列出其余旧页及全部新增、删除页，**[逐页依据](validation-provenance.md)是本说明的证据附表**，按页面列代码、Schema、测试符号和额外输入。

| 专题 | 其他更新页 | 新增 | 删除 | 主要核验点 |
| --- | --- | --- | --- | --- |
| [01 九层与组合根](../../maps/01-overall-architecture/README.md) | `review-evidence` | — | — | 技术九层与业务职责、两个组合根、21 对请求与结果 |
| [02 基础原语](../../maps/02-foundation/README.md) | `file-publication-and-recovery`、`read-write-admission`、`tree-publication-and-recovery` | — | `admission-races-and-recovery` | 两把内核锁、固定来源与无固定来源的重读、文件与树的提交点 |
| [03 配置与工作区](../../maps/03-configuration-workspace/README.md) | `operation-scope-and-config-baseline` | — | — | 配置替换、受管正文、分离与意图检查点 |
| [04 事件与权威](../../maps/04-governance-event-sourcing/README.md) | `state-and-recovery` | — | — | 根认领、追加比较、事件升级、快照与残留分派 |
| [05 任务规划](../../maps/05-tasking-slice/README.md) | — | `planning-frontier` | — | 验收条目差集、依赖次序、升级只停相关目标 |
| [06 投递与落地](../../maps/06-implementation-delivery-review/README.md) | `state-and-recovery` | — | — | 许可标识、发送返回、静默起点、换代与换绑 |
| [07 评审与生命周期](../../maps/07-review-rework-completion/README.md) | `callback-trust-and-review`、`state-and-recovery` | — | — | 落地会话的完成、回调、决定、归档与续接 |
| [08 测试合同](../../maps/08-real-environment-testing/README.md) | — | `step-working-set` | — | 逐步通过来源、工作集、重跑、产品修复与合同替换 |
| [09 公共入口与宿主](../../maps/09-public-mcp-host-seams/README.md) | `host-effect-handshake`、`project-chats-and-execution-roots` | `window-transports` | — | 角色门、hook 写入、Codex 线程与两种 Claude 传输 |
| [10 业务接力](../../maps/10-end-to-end-business-flow/README.md) | `review-evidence`、`state-and-recovery` | `file-dependencies`、`quick-and-follow-up`、`runtime-call-flow` | — | 业务交接、快速需求的四步、接受后的独立续步 |
| [11 内核与命令](../../maps/11-kernel/README.md) | `hook-history`、`privacy-boundary`、`workspace-operation-scope` | — | — | 命令准入、工作区范围、观察保留、凭证与原因链 |
| [12 执行端点](../../maps/12-endpoint/README.md) | `execution-roots` | `window-judgment` | — | 锁内复核、释放认领、清空接替和判断优先级 |
| [13 需求与看板](../../maps/13-requirement/README.md) | `privacy-preview` | — | — | 确认页、前驱处置、修订与补充包的去向 |
| [14 受管证据](../../maps/14-evidence/README.md) | `privacy-and-source-consistency` | — | — | 来源、内容确认、提交观察和事件前后恢复 |
| [15 Pod 隔离](../../maps/15-pod/README.md) | — | — | — | 缺省 Pod、跨宿主回执、两段关闭与孤儿清理 |
| [16 观察与投影](../../maps/16-observation/README.md) | `projection-recovery`、`runtime-evidence` | — | — | 正常十六门、退役单门、下一步、页面和进程身份 |
| [17 合同、制品与维护](../../maps/17-artifacts-and-contracts/README.md) | `ci-and-model-evidence`、`diagnostic-bundles`、`installation-and-runtime-identity`、`lab-and-live-tools`、`lab-business-scenarios`、`maintainer-verification`、`schema-and-validation` | `review-copy`、`rounds-and-metrics`、`runtime-call-flow` | `test-capture-and-receipts` | 合同生成、制品闭包、验证、合成实验、现场判断与度量 |

旧准入竞争页描述的读者文件和短闩已移除，当前依据为 `src/foundation/filesystem/rooted-read-write-scope.ts#withRootedReadWriteScope`、`src/foundation/filesystem/kernel-file-lock.ts#acquireKernelFileLock` 和 `tests/foundation/filesystem/rooted-read-write-scope.test.ts#withRootedReadWriteScope`。旧测试捕获执行器已从 `tooling/cli.ts#runToolingCli` 的命令表撤下，尚在的回执路径并入第 17 组，依据 `tooling/live/receipt.ts#captureHostReceipt`、`tooling/verification/record-io.ts#readObservedFile` 和 `tests/tooling/live/receipt.test.ts#captureHostReceipt`。两者均无独立业务 Schema。

[文件库存](source-inventory.json)包含 1,480 个跟踪文件，[SWC 静态邻接表](import-graph.json)含 657 个 TS 模块与 4,945 条内部直接引用。库存和整目录触发器用于查漂移。仅按专题元数据逐项点名的路径计，有 171 份运行时代码、45 份工具代码、82 份 Schema、116 份测试文件和 3 份测试辅助材料。单页证据表限定本轮语义核验范围。

## 检查与退出码

除 Git 检查外，下列命令只在图谱目录执行。每组提交前已检查本组错误清零并保留尚未轮到的页面错误。下表的数量均为当时整个 maps 的报错数。

| 阶段 | 命令 | 退出码 | 结果 |
| --- | --- | ---: | --- |
| 安装 | `npm ci` | 0 | 依照本目录锁文件安装 140 个包，npm 提示两个包有安装脚本 |
| 起点 | `npm run check:structure` | 1 | 1,333 条，含 520 个失效引用、340 个符号、274 个输入、83 条导入、39 个文件节点、77 份指纹 |
| 起点 | `npm run check:current` | 1 | 同一批 1,333 条 |
| 01 · `5a1e9744` | `npm run check:structure` | 1 | 剩余 1,282 条 |
| 02 · `7bae9c76` | `npm run check:structure` | 1 | 剩余 1,215 条 |
| 03 · `b20bd767` | `npm run check:structure` | 1 | 剩余 1,120 条 |
| 04 · `5589b9fe` | `npm run check:structure` | 1 | 剩余 1,079 条 |
| 05 · `240f8737` | `npm run check:structure` | 1 | 剩余 1,055 条 |
| 06 · `37e4003b` | `npm run check:structure` | 1 | 剩余 1,026 条 |
| 07 · `99e76b2b` | `npm run check:structure` | 1 | 剩余 951 条 |
| 08 · `44ddc70f` | `npm run check:structure` | 1 | 剩余 932 条 |
| 09 · `fe5bc554` | `npm run check:structure` | 1 | 剩余 854 条 |
| 10 · `86d892e5` | `npm run check:structure` | 1 | 剩余 813 条 |
| 11 · `8db93bcc` | `npm run check:structure` | 1 | 剩余 705 条 |
| 12 · `a81725ea` | `npm run check:structure` | 1 | 剩余 627 条 |
| 13 · `350f2417` | `npm run check:structure` | 1 | 剩余 539 条 |
| 14 · `1f8443a9` | `npm run check:structure` | 1 | 剩余 309 条 |
| 15 · `0b9ed1ca` | `npm run check:structure` | 1 | 剩余 261 条 |
| 16 · `51ef0c9f` | `npm run check:structure` | 1 | 剩余 98 条 |
| 17 初查 | `npm run check:structure` | 1 | 10 条。将现场轮次触发路径从 JSON 改为实际 TS 模块 |
| 17 · `b49d1b49` | `npm run check:structure` | 1 | 剩余 9 条 |
| 交叉复核 | `npm run check:structure` | 1 | 8 条，均在当时尚未重建的总索引与导航 |
| 浏览器 | `npm run dev -- --strictPort --port 55412` | 1 | 服务正常启动，验证页保存回执后主动以 Ctrl-C 停止，1 是停止服务的退出码 |
| 回执 | `npm run check:diagrams` | 0 | 全部 94 张图的摘要、版本与尺寸相符 |
| 重建索引、补齐断言后 | `npm run check:structure` | 0 | 两次均为 0，全部指纹匹配 |
| 当前性 | `npm run check:current` | 0 | 92 条导入、425 条相邻边证据、1,012 个符号引用，含 455 个测试符号引用 |
| 全量 | `npm run check` | 0 | 五个子步骤全部通过 |
| 检查器回归 | `npm run test:checks` | 0 | 18/18 |
| 阅读器类型 | `npm run typecheck` | 0 | 通过 |
| 当前来源 | `npm run check:current` | 0 | 418 条实现边中 167 条直接、251 条说明间接覆盖的路径，未锚定 0。另有 7 条标准方法边 |
| 回执复验 | `npm run check:diagrams` | 0 | 94/94 |
| 图谱构建 | `npm run build` | 0 | Vite 构建完成，部分压缩后分块超过 700 kB，有体积警告 |
| 每组及交付 | `git diff --check`、`git diff --cached --check` | 0 | 仓库根执行，均无输出 |
| 累计变更 | `git diff --check 095d1466..HEAD` | 0 | 无输出 |

图谱 Vite 的默认构建目标位于图谱外。为遵守写入边界，本轮运行完整检查时仅把 `vite.config.ts` 中的 outDir 临时指向本目录忽略的 `.qa-review/site`，原命令、输入和检查规则不变，完成后按原字节恢复。临时目录与 npm 缓存均设在图谱内。

## 未验证的边界

[浏览器回执](../evidence/current-mermaid-render.json)由本地验证页使用 Mermaid 11.17.2 重新生成。未渲染图为 0。全部图有可见文字和非零尺寸，抽看了浏览器画面，未逐图人工验收所有屏幕尺寸。FigJam 保留旧快照。

根测试的正反例、并发与中断分支按源码和断言核对。本轮按范围未运行根脚本、运行时实验、制品构建或冒烟、原生会话、安装发布及远端 CI，没有本轮对应执行回执。没有变更 Wakeflow 源码、根文档、其他工作树或已安装插件，没有推送。

## 转交源码维护方

以下均为文字与实现的差异，只登记，不改图谱外文件。

| 文件 | 符号或位置 | 现象 |
| --- | --- | --- |
| `src/contracts/schemas/governance/demand/target-result-recorded-event-data-v2.schema.json` | description | 仍写事件 v1。标题、标识、导出名及事件编解码器的当前版本均为 v2，旧版报告按原字节读取。 |
| `src/capabilities/endpoint/contract.ts` | WINDOW_BINDING_CONTRACT 上方文件说明 | 注释称桌面会话标识永不出现在结果中。inspect 的 locatorSummary 在桌面可返回 locator.sessionId，结果 Schema 也允许。 |
| `src/capabilities/observation/service.ts` | windowRuntimeOf 的注释 | 指向 decide.ts。deriveWindowRuntime 实际定义在 `src/application/observation/window-runtime.ts`。 |
| `tests/capabilities/delivery/decide.test.ts` | landingSilenceExceeded 用例标题 | 写的是签发时刻，测试仅比较传入的两个时刻。服务的 silenceExceededFor 取本代第一次 indeterminate 事件的 recordedAt。 |
| `tests/capabilities/evidence/service.test.ts` | 内容阻塞用例标题 | 仍列非凭证命中。当前断言只列 opaque 成员和凭证，deriveManagedEvidenceContentBlockers 也只有这两类。 |
| `docs/references/maintainer-tools.md` | 第 36 节现场判定 | 称 status 会刷新页面。defineReadTool 走 read，observeProjectionTargets 只重算并检查，公共调用另写本机用量行。 |
| `AGENTS.md`、`docs/references/maintainer-tools.md` | CI 上传说明、第 8 节末段 | 仅上传报告与清单的概括漏掉模型反例。工作流还列出模型反例 JSON，第 8 节前文也提到这一项。 |
