# 按源码重审图谱

冻结基线 `095d1466`，插件 1.4.12，2026-12-12。起点为 82 页、112 图。两项基线检查各报 1,333 条，含失效引用 520、符号 340、来源输入 274、导入或文件节点 122、指纹 77。两份结果相同，不能相加。

## 专题与处置

保留 17 个问题入口。目录号是阅读顺序，依赖方向另见第 01 组。先读定义、调用点、消费者和正反测试，再把适用的 Schema 与恢复路径放回对应的图。静态图从本目录 SWC 解析结果精选，指纹在内容定稿后计算。每组单独跑结构检查和根目录空白检查，台账的提交号在下一组回填。

| 组 | 专题 | 处理 | 代码入口 |
| --- | --- | --- | --- |
| 00 | 导航、标准和清单 | 重建逐图、逐文件索引与核验范围 | `tooling/atlas/drift.ts` |
| 01 | 九层与组合根 | 重审依赖方向、职责轴与 21 个工具的装配 | `src/entrypoints/wakeflow-public-mcp-catalog.ts` |
| 02 | 基础原语 | 重审文件与树发布，删除旧读者登记竞争页，改画内核锁 | `src/foundation/filesystem/rooted-read-write-scope.ts` |
| 03 | 配置与工作区 | 重审配置替换、受管文本、维护中断和恢复 | `src/workspace/maintenance/wakeflow-maintenance-execution-transaction.ts` |
| 04 | 事件与权威 | 重审初发、追加、重放、快照与残留 | `src/governance/demand/event-sourcing/demand-file-event-store.ts` |
| 05 | 任务规划 | 重审包与谱系，新增覆盖缺口与目标前沿 | `src/capabilities/tasking/decide.ts` |
| 06 | 投递与落地 | 重审许可身份、工作声明、换代与换会话 | `src/capabilities/delivery/decide.ts` |
| 07 | 评审与生命周期 | 重审回调、返工、升级、归档与续接 | `src/capabilities/result-review/service.ts` |
| 08 | 测试合同 | 重审逐步尝试，新增继承通过与重跑工作集 | `src/governance/result/test-step-view.ts` |
| 09 | 公共入口与宿主 | 重审角色与握手，新增两种 Claude 传输对照 | `src/workspace/host-runtime/wakeflow-window-transport-port.ts` |
| 10 | 业务接力 | 重审跨角色路径，新增快速需求与接受后续步 | `src/entrypoints/wakeflow-public-mcp-quick-demand.ts` |
| 11 | 内核与命令 | 重审命令、工作区锁、观察记录、隐私与错误 | `src/kernel/command-shell.ts` |
| 12 | 执行端点 | 重审绑定和检出，新增窗口判断与接替 | `src/capabilities/endpoint/service.ts` |
| 13 | 需求与看板 | 重审确认、处置、认领及补充包 | `src/capabilities/requirement/service.ts` |
| 14 | 受管证据 | 重审来源复验、发布事务、提交证据与读取 | `src/governance/evidence-publication/managed-evidence-publication-application-service.ts` |
| 15 | Pod 隔离 | 重审调用者归属、工作树回执与关闭 | `src/capabilities/pod/service.ts` |
| 16 | 观察与投影 | 重审状态、核验、可执行下一步与刷新 | `src/capabilities/observation/service.ts` |
| 17 | 合同、制品与维护 | 删除 capture 页，回执并入 live，新增现场判定、度量、受限副本与构建检查 | `tooling/cli.ts` |

旧的读者标记和短闩竞争不再适用，当前准入归 02 的读写范围页。旧的测试捕获执行器已删除，仍存在的输入封存和本地回执归 17 的实验与现场工具页。其余旧页逐份重审。新增路径与每份原文的去向见[台账](ledger.md)。

## 口径

按 Git 跟踪文件计，运行时手写 TS（含声明）457、助手 MJS 14，合同 Schema 100、派生 TS 100、宿主派生 TS 3。工具 TS 97、MJS 3、CJS 1，另有钩子、配置和文字。测试 TS 622，其中测试文件 547。库存另列非 TS 输入。逐文件库存只证明路径、摘要与静态关系，逐边审阅以各页列出的调用与断言为界。

手写代码、生成合同、测试均只读。本文档包不执行仓库根脚本，不使用历史运行结论。统一用本地验证页重渲染全部图，最后核验图谱独立检查。FigJam 保持旧快照。
