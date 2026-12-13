# Wakeflow 图谱交付 · 投递推演与 MCP 工具

2026-12-13 · Wakeflow 1.4.12 · 产品基线 `095d1466`。见[本轮进度](ledger.md)、[逐图台账](../../maps/01-diagram-review-ledger.md)、[上一轮交付](../review-2026-12-12-paths/handoff.md)。只修改图谱。

## 两条可实际操作的路线

1. **同一条发送声明，为什么结局不同？** 从“投递推演”切换只有返回摘要的 Claude Code 与 Codex。选择“记录没读全”，再与已读全但没有匹配提示的情况对照。页面列出实际经过的判断、结局字段与目标阶段，点每一步可以核对源码与原图。断言标签展示当前情境的测试代码。
2. **产品窗口能不能接受实现？** 从“MCP 工具”切到产品窗口，只保留导入报告和查状态。切回控制窗口查看实现评审，选择接受或返工，查相应的判断依据。工具可见性、调用权限、业务写入分别核实。

## 设计对照

本次在同一 1280 × 720 视口实际操作四个项目的交付页面。项目提交号来自对应窗口的交付记录。只比较网页阅读行为，没有进入其他项目目录或代跑其他项目的验证。

| 项目与提交 | 实际所见 | Wakeflow 的采用方式 |
| --- | --- | --- |
| Alembic · `e9568dc` | 207 个独立入口。coldstart 可区分声明行和处理函数，迟到通知保留已取消状态 | 目录登记与请求、结果合同分开呈现，保留符号、行段和分支依据 |
| AlembicPlugin · `9cee3a3` | Search 严格发布无路由时跳过处理器。Job 从 status 切到 rescan 会切换处理器。台账末尾已有三条旅程 | 按角色和操作切换工具说明，合同按明确的操作值匹配分支 |
| AlembicCore · `b786032` | “来源写入中断”分开列出提案、正文、数据库和来源，并标注仅有源码 | 投递的四个字段逐项对读，查询失败单列未写入和原状态 |
| AlembicAgent · `fd7d178` | 工具被拒时仍有第二轮。执行中取消后保留既有回执，没有第二轮。断言可打开到行段 | 只列选定条件经过的步骤，切换源码与断言时保留选项 |

## 更新和依据

本轮增加两个交互入口，沿用 93 份 Markdown、106 张 Mermaid 图和 509 条实现关系。无新增或删除的 maps 文档。原有“情境对照”的 33 项继续保留，投递推演的 7 个示例与之有重合，分开计数。

| 文档 | 本次核对 |
| --- | --- |
| [06 送达判定](../../maps/06-implementation-delivery-review/runtime-call-flow.md) | delivery 的 decide 和 service、两个宿主的 landingEvidence、提示摘要匹配、声明处理、记录结局请求与结果 Schema、delivery 的 decide 和 service 测试 |
| [01 工具合同](../../maps/01-overall-architecture/review-evidence.md) | 公共目录、请求绑定、调用者角色、工具规格与 42 份入口 Schema。21 项工具提供 53 个操作或阅读视角。角色判断和目录结构分别由 caller-role-gate、catalog 的测试核对 |
| [08 测试决定](../../maps/08-real-environment-testing/runtime-call-flow.md) | testDecisionRouteBlockers、测试评审请求及决定合同、result-review 的 decide 测试第 850–882 行。区分允许搁置和恢复后允许重跑 |
| [目录](../../maps/README.md)、[逐图台账](../../maps/01-diagram-review-ledger.md)、[文件索引](../../maps/02-file-review-index.md) | 导航与本轮记录入口，更新工具合同页新增引用的 12 份生产文件的反向索引 |

[离线选段](excerpts.json)只在打开新入口时加载。包含 84 个源码或测试行段，逐段按相对路径和起始行核对。42 份 Schema 提取 77 个顶层对象或分支的 required 字段与行号，不包含全部条件约束。仅当页面基线和来源指纹都匹配时展示选段。更新源数据时需要重新选择、核实并提取相应片段。

## 验证

| 命令 | 退出码 | 核对结果 |
| --- | ---: | --- |
| `npm run check:structure` | 0 | 图谱各组结构检查通过 |
| `npm run typecheck` | 1 → 0 | 修正异步视图里工具记录的类型收窄后通过 |
| `npm run test:checks` | 0 | 最终 32 项测试通过，含 5 项新阅读器测试 |
| `npm run check:current` | 0 | 90 份来源指纹匹配，92 条文件引用，516 条相邻证据含 7 条标准示例 |
| `npm run check:diagrams` | 0 | 浏览器实渲染 106 张，全部通过，已保存[回执](../evidence/current-mermaid-render.json) |
| `npm run build` | 0 | 本地构建通过。已有大于 700 kB 的分块提示 |
| `npm run check` | 0 | 图谱五项子任务依次通过 |
| `git diff --check`、`git diff --cached --check` | 0 | 仓库根空白检查无输出 |

使用已有图谱依赖。验证时临时将构建输出指向本目录的 `.qa-reading/site`，随后按原字节恢复配置。原始阅读器检查规则未改。

浏览器实测七种投递情境、四种角色、53 个操作视角及其 52 处不同证据链接。分别查看请求和结果合同，其中 19 个请求视角和 20 个结果视角按明确操作值定位。首页与两个新入口在 390 × 844、865 × 900、1024 × 768、1280 × 720、1440 × 900 检查页面宽度。抽查深浅主题、键盘搜索、刷新及跨页返回。没有把浏览器模拟等同于实体触屏测试。

## 留给产品维护方

| 文件 | 符号 | 现象 |
| --- | --- | --- |
| `src/capabilities/delivery/contract.ts` | `RECORD_DELIVERY_OUTCOME_CONTRACT.description` | 对目标提示的说明只提到摘要匹配。判定函数还接受摘要不匹配但许可标识相符的记录，结局依据为 hook-record-identity |
| `src/capabilities/result-review/contract.ts` | `TEST_REVIEW_DECISION_CONTRACT.description` | 说明把重跑限定在三种失败分类。实际还处理环境恢复以及全部有效通过却缺完成记录时的重做，仍受范围和次数约束 |

以上仅登记。未运行根测试、门禁、宿主投递、写入或发布实验。没有重新验证原生发送与用户确认。FigJam 仍是旧快照。
