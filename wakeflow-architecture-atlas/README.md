# Wakeflow 架构与代码图谱

**2026-12-12 当前工作树：`095d1466`，插件 1.4.12。** 图谱按这份已提交的源码重审。九层中，能力和宿主并列，入口负责组合。10 个能力切片与入口中的复合调用共同提供 21 个公共 MCP 工具。

第一次阅读可从[业务接力](maps/10-end-to-end-business-flow/README.md)看一个需求怎样走到归档，或从[九层职责](maps/01-overall-architecture/README.md)追到[具体工具及成对合同](maps/01-overall-architecture/review-evidence.md)。[按问题查找](maps/README.md)列出全部专题。

| 阅读入口 | 这份基线的范围 |
| --- | --- |
| [逐图台账](maps/01-diagram-review-ledger.md) | 17 个专题、90 份 Markdown、94 张 Mermaid 图，含标准中的一张方法图 |
| [逐文件索引](maps/02-file-review-index.md) | 471 份运行时手写 TS/MJS，101 份工具 TS/MJS/CJS。100 份 Schema、103 份派生 TS、622 份测试相关 TS 另列 |
| [静态引用](plans/review-2026-12-12-1.4.12/import-graph.json) | 657 个 TS 模块的 4,945 条直接内部引用，图中精选 92 条 |
| [逐页来源](plans/review-2026-12-12-1.4.12/validation-provenance.md) | 87 份来源指纹。418 条实现边均有测试锚点，另有 7 条方法说明边 |
| [本地浏览器回执](plans/evidence/current-mermaid-render.json) | 以锁定的 Mermaid 11.17.2 渲染本轮全部 94 张图 |

## 常用下钻

- 查一次投递，先看[许可与落地](maps/06-implementation-delivery-review/README.md)，再看[窗口判断](maps/12-endpoint/window-judgment.md)和[两个 Claude Code 传输](maps/09-public-mcp-host-seams/window-transports.md)。
- 查一个结果，分别看[测试工作集](maps/08-real-environment-testing/step-working-set.md)、[评审与回调](maps/07-review-rework-completion/callback-trust-and-review.md)和[收尾日志](maps/07-review-rework-completion/state-and-recovery.md)。
- 查维护入口，见[合同与制品](maps/17-artifacts-and-contracts/README.md)、[验证回执](maps/17-artifacts-and-contracts/maintainer-verification.md)与[现场记录和度量](maps/17-artifacts-and-contracts/rounds-and-metrics.md)。

## 核验边界

`maps/` 是图谱内容正典，Wakeflow 行为以生产源码、Schema 与测试为准。每张实现图的节点表定位文件与符号，边表区分直接与间接测试证据。库存只记录文件及字节身份。本轮阅读了相关测试，未执行仓库根测试、构建或宿主实验。

[刷新计划](plans/review-2026-12-12-1.4.12/plan.md) · [逐文档台账](plans/review-2026-12-12-1.4.12/ledger.md) · [交付说明](plans/review-2026-12-12-1.4.12/handoff.md) · [局部规则](AGENTS.md) · [绘图标准](maps/00-agentic-diagram-standard.md)

**FigJam 未同步，仍为旧快照。** [旧派生清单](plans/review-2026-10-03-rc4/figjam-derivation.json)和已有审阅目录保留原基线。

## 本地阅读与验证

在本目录安装依赖并启动阅读器。

```sh
npm ci
npm run dev
```

图源变化后，在开发服务的同一地址打开 `scripts/mermaid-validation.html`。页面逐图解析、渲染并保存回执。然后运行 `npm run check`，依次检查本目录的检查器测试、阅读器类型、当前来源、渲染回执与 Vite 构建。

图谱独立于根 npm 脚本。Vite 默认输出到根目录的 `.build/wakeflow-architecture-atlas/`。本轮验证只将输出定向到图谱内的临时目录，详见交付说明。
