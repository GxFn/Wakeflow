# Wakeflow 架构与代码图谱

**2026-12-13 当前工作树：`095d1466`，插件 1.4.12。** 图谱按这份已提交的源码重审。九层中，能力和宿主并列，入口负责组合。10 个能力切片与入口中的复合调用共同提供 21 个公共 MCP 工具。

## 先跟一条需求走

两个产品仓库各自实现求和函数，测试窗口独立检查，控制窗口判断能否接受。这个例子取自内置的双产品实验。读完下面四页，就能从一份报告追到用户确认的那条要求。

| 顺序 | 阅读入口 | 读完可以回答 |
| --- | --- | --- |
| 1 | [项目总览](maps/00-project-overview.md) | 四类窗口分别做什么，谁保存工作历史 |
| 2 | [业务主线](maps/10-end-to-end-business-flow/README.md) | 从确认到归档，谁把什么交给谁 |
| 3 | [核心对象](maps/00-core-objects.md) | 怎样把结果、投递、任务、验收条目和证据对应起来 |
| 4 | [设计原则](maps/00-design-principles.md) | 为什么送达和验收要分开记录，重试如何找回已提交的决定 |

从[专题目录](maps/README.md)按问题查找。查实现时，从[九层职责](maps/01-overall-architecture/README.md)进入[公共工具与成对合同](maps/01-overall-architecture/review-evidence.md)。

## 在例子中换个条件

在网页选择[业务推演](maps/README.md#业务推演)，从 9 个流程的 44 种情境中选一项。点一个步骤看当时的判据和源码，选另一种情境并排看输入和结果。点“互换”就能跟着另一边走。每组各用一份样例，页面只读，不调用产品工具。

| 从哪个问题开始 | 切换什么条件 | 看哪个结果 |
| --- | --- | --- |
| [认领或规划被拒，之前做的还算数吗？](maps/10-end-to-end-business-flow/runtime-call-flow.md) | 从首次应用切到其他 Pod 已认领，再看规划时制品过期 | `stoppedAt` 定位停止点，`steps` 保留各步的结果 |
| [同样有发送返回，哪一次算送达？](maps/06-implementation-delivery-review/runtime-call-flow.md#跟着-alpha-判断一次投递) | 切换 Claude Code 和 Codex，再看记录没读全 | 证据不足时可以记为不确定。查询出错而没有独立依据时，结局没有写入 |
| [下一份规划被拒，原决定仍有效吗？](maps/10-end-to-end-business-flow/quick-and-follow-up.md) | 对照“规划被拒”和“两项一起给” | 前者的决定为 `committed`，内层 `thenPlan.status` 为 `refused`。后者在写入前就被拒绝 |
| [测试步骤都通过，能接受吗？](maps/08-real-environment-testing/runtime-call-flow.md) | 从 14:05 切到 14:11，再补上合格的结束记录 | 满十分钟只改变重做资格。确认完成后才出现接受选项 |

用“查找 44 种情境”搜索 `lineage-continuation-required` 可直接进入拒绝样例。搜 `E-1004-02` 可从命中情境跳到记录决定这一步。链接保留当前情境、步骤、对照对象和证据页签。原投递推演链接仍有效。

**MCP 工具。** 切换窗口角色，再按用途、名称或字段检索 21 项工具的 53 个操作及阅读视角。选择窗口绑定的 `inspect` 和 `replace`，比较需要哪些输入、会不会更新绑定。可以从这里查看合同分支、登记位置、角色检查和测试断言，或直接进入关联证据。见[工具与返回值](maps/01-overall-architecture/review-evidence.md#按任务查工具和返回值)。

从首页选择“情境对照”，可以比较 8 组共 33 种情况。先选“消息送达”和“实现通过”，看两次 [`accepted`](maps/00-core-objects.md#两次-accepted-分别接受了什么) 分别落在哪个字段。再看[旧信封的换代条件](maps/06-implementation-delivery-review/state-and-recovery.md#原信封的换代请求停在哪里)和[全通过后何时重做](maps/08-real-environment-testing/runtime-call-flow.md#全部步骤有效通过后还能选哪些决定)。选“在图中查看”定位对应分支，点“对照证据表”可回到原文。浏览器后退保留原情境。

[六条业务旅程](maps/README.md#跨专题阅读)按问题组织，可从送达追到验收，也可以直接查投递无结果、规划停滞、提交中断、测试重做或验证来源。网页中的“文件索引”支持按模块、完整路径、图中符号和证据编号搜索。输入 `E-0202-01`，选择发起引用的文件，就能沿直接依赖读到锁的实现。索引只覆盖基线中的内部 TS 静态引用。

[两锁时序](maps/02-foundation/read-write-admission.md)和[业务主线](maps/10-end-to-end-business-flow/README.md)的四张时序图共 31 步。选择“分步讲解”或直接点消息，可查看交接双方、当前动作和依据。点上一步、下一步或用左右方向键切换。窄屏默认显示步骤列表。

## 沿技术细节查证

从[文件依赖](maps/01-overall-architecture/file-dependencies.md)读代码时，先区分值与类型。18 张依赖图中的 92 条直接引用含 42 条纯值导入、47 条混合导入和 3 条纯类型导入。运行时谁调用谁，另看同专题的调用页。

[按技术问题进入](maps/README.md#沿技术细节查证)可以追到快照与完整审计、投递换代与早期摘要、会话清空接替、测试重做条件及证据恢复。各页在图后列出对应的生产代码和正反例断言。

## 当前范围

| 阅读入口 | 这份基线的范围 |
| --- | --- |
| [逐图台账](maps/01-diagram-review-ledger.md) | 17 个专题，93 份 Markdown。106 张图含 4 张时序图、4 张状态图和 98 张流程或关系图 |
| [逐文件索引](maps/02-file-review-index.md) | 471 份运行时手写 TS/MJS，101 份工具 TS/MJS/CJS。100 份 Schema、103 份派生 TS、622 份测试相关 TS 另列 |
| [静态引用](plans/review-2026-12-12-1.4.12/import-graph.json) | 657 个 TS 模块的 4,945 条直接内部引用，18 张文件依赖图中精选 92 条 |
| [本轮复核](plans/review-2026-12-13-flows/ledger.md) | 90 份来源指纹。509 条实现关系中，208 条直接给出测试锚点，298 条标明间接覆盖，3 条外部动作标为未覆盖。另有 7 条绘图方法示例 |
| [业务推演](maps/README.md#业务推演) | 44 种情境共 111 个步骤，复用 52 条图中关系。与 33 种情境对照有重合，分开计数 |
| [本地浏览器回执](plans/evidence/current-mermaid-render.json) | 以锁定的 Mermaid 11.17.2 渲染全部 106 张图 |

## 常用下钻

- 查一次投递，先看[许可与落地](maps/06-implementation-delivery-review/README.md)，再看[窗口判断](maps/12-endpoint/window-judgment.md)和[两个 Claude Code 传输](maps/09-public-mcp-host-seams/window-transports.md)。
- 查一个结果，分别看[测试工作集](maps/08-real-environment-testing/step-working-set.md)、[评审与回调](maps/07-review-rework-completion/callback-trust-and-review.md)和[收尾日志](maps/07-review-rework-completion/state-and-recovery.md)。
- 查维护入口，见[合同与制品](maps/17-artifacts-and-contracts/README.md)、[验证回执](maps/17-artifacts-and-contracts/maintainer-verification.md)与[现场记录和度量](maps/17-artifacts-and-contracts/rounds-and-metrics.md)。

## 核验边界

`maps/` 是图谱内容正典，Wakeflow 行为以生产源码、Schema 与测试为准。每张实现图的节点表定位文件与符号，边表区分直接、间接与未覆盖。库存只记录文件及字节身份。本轮阅读了相关测试，未执行仓库根测试、构建或宿主实验。

[本次交付说明](plans/review-2026-12-13-flows/handoff.md) · [投递推演与工具目录](plans/review-2026-12-13-reading/handoff.md) · [上轮阅读体验](plans/review-2026-12-12-paths/handoff.md) · [逐文档台账](plans/review-2026-12-12-depth/ledger.md) · [技术复核](plans/review-2026-12-12-depth/handoff.md) · [首次重审与源码问题表](plans/review-2026-12-12-1.4.12/handoff.md) · [局部规则](AGENTS.md) · [绘图标准](maps/00-agentic-diagram-standard.md)

**FigJam 未同步，仍为旧快照。** [旧派生清单](plans/review-2026-10-03-rc4/figjam-derivation.json)和已有审阅目录保留原基线。

## 本地阅读与验证

在本目录安装依赖并启动阅读器。

```sh
npm ci
npm run dev
```

网页的“开始阅读”从项目总览进入。图内选中节点或关系可定位证据，在表中点编号可回到图中。搜索完整编号（如 `E-SEND-06`）可直接打开对应的证据行。画布不足时，带关系表的流程图、时序图和状态图默认按条显示，可切换回原图。

图源变化后，在开发服务的同一地址打开 `scripts/mermaid-validation.html`。页面逐图解析、渲染并保存回执。然后运行 `npm run check`，依次检查本目录的检查器测试、阅读器类型、当前来源、渲染回执与 Vite 构建。

图谱独立于根 npm 脚本。Vite 默认输出到根目录的 `.build/wakeflow-architecture-atlas/`。本轮验证只将输出定向到图谱内的临时目录，详见交付说明。
