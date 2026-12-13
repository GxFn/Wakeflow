# Wakeflow 1.4.12 技术复核交付

2026-12-12 · 源码 `095d1466` · 图谱起点 `60481350`。全部变动位于独立图谱内。17 个专题各有一次内容提交，跨页复核、浏览器回执和索引另行提交。阅读器和检查器未改。既有审阅目录按原基线保留。

[按技术问题阅读](../../maps/README.md#沿技术细节查证) · [逐文档台账](ledger.md) · [17 组提交](progress.md) · [逐页源码、Schema 和测试](validation-provenance.md) · [逐图台账](../../maps/01-diagram-review-ledger.md) · [浏览器回执](../evidence/current-mermaid-render.json)

## 内容变动

现有 93 份 maps 文档中，更新 47 份，保留 46 份，没有增删文档。44 份实现页包括所有 17 份文件依赖页、所有 17 份调用页及 10 份专题首页、初读或细节页。其余 3 份更新为图谱入口、逐图台账和逐文件索引。相对上次图源，25 张图经过改写，新增 2 张，共 104 张图。

| 入口 | 本轮核实的区别 |
| --- | --- |
| [依赖](../../maps/01-overall-architecture/file-dependencies.md)与[调用](../../maps/01-overall-architecture/runtime-call-flow.md) | 92 条模块引用中，42 条只导入值，47 条同时导入值和类型，3 条只导入类型。注册测试的替身逐项抛错，成功返回改引检查结构化结果的用例 |
| [快照与审计](../../maps/04-governance-event-sourcing/state-and-recovery.md) | 仓储测试损坏早期提交后，普通加载使用后续快照，完整审计拒绝。读取当前进度不能替代逐批历史检查 |
| [任务文件](../../maps/05-tasking-slice/runtime-call-flow.md)与[投递许可](../../maps/06-implementation-delivery-review/README.md) | 区分原提交与投影文件，拆开首次准备、提交后收回旧声明、同键重放和提示文件生成 |
| [换代](../../maps/06-implementation-delivery-review/state-and-recovery.md)与[落地](../../maps/06-implementation-delivery-review/runtime-call-flow.md) | 记录结局比当前声明。导入可核对同一投递早期记录中的摘要，保存的仍是当前代围栏。区分查记录的下界和本代静默起点 |
| [评审](../../maps/07-review-rework-completion/callback-trust-and-review.md)与[测试](../../maps/08-real-environment-testing/runtime-call-flow.md) | 新图说明如何选取完成记录。区分清空接替、链外换绑和证据不完整，给出测试重做与投递静默的不同计时条件 |
| [端点](../../maps/12-endpoint/runtime-call-flow.md)、[证据](../../maps/14-evidence/runtime-call-flow.md)、[观察](../../maps/16-observation/runtime-call-flow.md) | 复核锁内回调的实际调用方、暂存与提交的恢复顺序以及工作区和单需求的核验范围。其他改动见逐页附表 |

## 验证范围

本地页面使用 Mermaid 11.17.2 重新渲染 104 张图。没有未渲染的图。按最新台账在浏览器打开全部 90 个含图页面，在 865 像素宽的阅读窗口核对图名、图数、交互画布、相邻证据入口和页面宽度。18 张文件依赖图可交互，另有 86 张 SVG。在九层文件图中从 E-0151-08 反查文件对并返回原行，在新增的两张图中分别追到 E-0601-05 和 E-0754-06。

逐条比对 499 条实现关系与相邻表中的编号、起点、终点和关系文字。197 条给出直接测试锚点，299 条说明间接覆盖，3 条标为未覆盖。另有 7 条绘图方法示例。本轮对根测试的核实来自源文件与断言阅读。

未验证真实用户确认（E-CLAIM-02）及智能体原生发送（E-WHO-04、E-SEND-03）。没有执行仓库根脚本、实验、制品构建、冒烟、登录宿主或远端验证。浏览器抽查不包含每种物理设备或独立读者的理解测试。FigJam 仍为旧快照。未修改 Wakeflow 实现，未推送。

## 转交源码维护方

保留[首次重审的问题表](../review-2026-12-12-1.4.12/handoff.md#转交源码维护方)与[上一版的结局 Schema 记录](../review-2026-12-12-guide/handoff.md#转交源码维护方)。本轮新增以下位置，仅记录。

| 文件 | 符号或位置 | 现象 |
| --- | --- | --- |
| `src/governance/demand/task-package-projection-store.ts` | 文件说明、`TaskPackageProjectionStore.materialize` | 说明称先完整审计事件流。实现调用 `findTargetTaskPlannedEvent`，经当前聚合、按类型索引与尾部查找，索引不可用时回退完整读取。没有无条件执行全量审计 |
| `src/contracts/schemas/entrypoints/wakeflow-record-delivery-outcome-request.schema.json` | `$comment` 与 `$defs.resolution.description` | 顶部说明遗漏许可标识匹配。显式处理说明写签发后，目标提示实际按信封的首次 `preparedAt` 过滤，同一信封换代不移动下界 |
| `src/capabilities/delivery/decide.ts` | `DispositionInput.landingRecords`、`resolutionRecordFound` 注释 | 两处按许可签发描述记录范围。调用方 `observedOutcomeDecision` 传入 `envelope.preparedAt`。服务测试中换代前的提示可以支持第二代结局 |

## 检查与退出码

图谱依赖沿用首次重审在本目录执行的 `npm ci`，当时退出码 0。开发服务沿用现有进程。以下 npm 命令只在图谱目录运行，Git 空白检查从仓库根执行。

| 检查命令 | 退出码 | 结果 |
| --- | ---: | --- |
| `npm run check:structure` | 1，修正后 0 | 第 07 组初查时，换绑测试实际直接调用实现评审工具，原先写成了另一文件里的夹具名。已改为 `IMPLEMENTATION_REVIEW_DECISION_TOOL`。17 组提交前及交叉复核均通过 |
| `npm run test:checks` | 0 | 25 项图谱测试全部通过 |
| `npm run typecheck` | 0 | 图谱类型检查通过 |
| `npm run check:current` | 0 | 90 份指纹均匹配，核对 92 条直接导入、506 条相邻证据、1,261 个符号引用，其中测试符号 576 个 |
| `npm run check:diagrams` | 0 | 104 张图的源摘要与浏览器回执匹配 |
| `npm run build` | 0 | Vite 成功构建，部分压缩后分块超过 700 kB |
| `npm run check` | 0 | 五个子步骤依次通过 |
| `git diff --check`、`git diff --cached --check` | 0 | 各批提交前均无输出 |
| `git diff --check 60481350..HEAD`、`git diff --check 095d1466..HEAD` | 0 | 本轮与累计差异均无空白错误 |

完整检查期间只把 Vite 输出临时定向到图谱内的 `.qa-depth/site`，结束后按原字节恢复配置。第 16 组首次提交遇到 Git 索引锁，退出 128。未删除锁文件，待锁释放后按同一组路径重试成功。提交对应关系见[分组记录](progress.md)。
