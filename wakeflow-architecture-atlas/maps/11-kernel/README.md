---
diagramId: "ts-11-readme"
viewType: "vertical-slice"
truthKind: "current-code"
reviewDepth: "L2"
verifiedAt: "2026-12-12"
baselineCommit: "095d1466"
audience: ["maintainer"]
documentationOwner: "Wakeflow Architecture Atlas"
generatedBy: "mixed"
testEvidence: "anchored"
sourcePaths: ["src/application/command/publication-tool.ts", "src/kernel/command-shell.ts", "src/kernel/public-request.ts", "src/kernel/publication-transaction.ts", "src/kernel/redaction.ts", "src/kernel/workspace-operation-scope.ts"]
schemaPaths: []
testPaths: ["tests/kernel/command-shell.test.ts", "tests/kernel/publication-transaction.test.ts", "tests/kernel/workspace-operation-scope.test.ts"]
refreshTriggers: []
sourceFingerprint: "sha256:4e7fbd6d03dd49537813fc0cfbd497e007386696dfeb9042d5b53cf459eef8a4"
---

# 内核如何执行发布命令

能力层给出计划与效果，发布事务按模式调度，命令外壳统一管理准入和资源。

```mermaid
flowchart TB
  accTitle: 内核如何执行发布命令
  accDescr: 能力层给出计划与效果，发布事务按模式调度，命令外壳统一管理准入和资源。
  subgraph G0["① 入口"]
    A["发布工厂"]
    P["发布事务"]
  end
  subgraph G1["② 处理"]
    K["命令外壳"]
    Q["被动解析"]
  end
  subgraph G2["③ 结果"]
    U["工作区范围"]
    D["结果边界"]
  end
  A -->|"E-1101-01 绑定"| P
  P -->|"E-1101-02 进入"| K
  K -->|"E-1101-03 解析"| Q
  K -->|"E-1101-04 进入范围"| U
  K -->|"E-1101-05 限制结果"| D
```

### 本图术语说明

planDigest 锁定预览内容。recover 只传规格指定的操作标识。声明 directApply 的命令可以省摘要，计划阻塞时返回预览，给摘要仍逐字比较。

| 节点 | 文件与符号 | 图中含义 | 输入、输出与效果 |
| --- | --- | --- | --- |
| A | `src/application/command/publication-tool.ts#definePublicationTool` | 发布工厂 | 绑定能力合同和规格 |
| P | `src/kernel/publication-transaction.ts#runPublicationTransaction` | 发布事务 | 区分预览、应用及凭操作标识恢复 |
| K | `src/kernel/command-shell.ts#runCommandShell` | 命令外壳 | 受理请求、执行切片并关闭资源 |
| Q | `src/kernel/public-request.ts#parsePublicRequestJson` | 被动解析 | 接受可解析的 JSON 值 |
| U | `src/kernel/workspace-operation-scope.ts#withWorkspaceOperationScope` | 工作区范围 | 取得操作权限或借用当前调用链 |
| D | `src/kernel/redaction.ts#assertPublicJson` | 结果边界 | 拦截工作区私有值 |

### 逐边证据

| 编号 | 起点 → 终点 | 关系 | 代码依据 | 测试与断言 |
| --- | --- | --- | --- | --- |
| `E-1101-01` | A → P | 绑定 | 将规格与合同交给公共发布事务 | `tests/kernel/publication-transaction.test.ts#runPublicationTransaction`，验证摘要漂移、恢复不规划与直接应用受阻返回预览 |
| `E-1101-02` | P → K | 进入 | preview 使用 read，变更沿用交易规定的范围 | `tests/kernel/publication-transaction.test.ts#runPublicationTransaction`，验证摘要漂移、恢复不规划与直接应用受阻返回预览 |
| `E-1101-03` | K → Q | 解析 | 先读被动 JSON 和字节上限，再交合同解析 | `tests/kernel/command-shell.test.ts#runCommandShell`，核对解析、写前守卫、结果私有值及关闭顺序 |
| `E-1101-04` | K → U | 进入范围 | 共享或独占经工作区准入，read 和 maintenance 直接执行上下文 | `tests/kernel/workspace-operation-scope.test.ts#withWorkspaceOperationScope`，核对嵌套、维护占位和超时分类 |
| `E-1101-05` | K → D | 限制结果 | 上下文中补入私有值，检查返回 JSON 和结果大小 | `tests/kernel/command-shell.test.ts#runCommandShell`，核对解析、写前守卫、结果私有值及关闭顺序 |

请求摘要先去掉 root，再按规范 JSON 计算。非 read 请求在解析通过之后、打开根之前调用制品变更守卫。维护路径自行持门。

[图谱目录](../README.md) · [外壳与作用域导入](./file-dependencies.md) · [异常怎样变成可返回的字段](./runtime-call-flow.md) · [嵌套范围和维护保留](./workspace-operation-scope.md) · [观察历史如何写入和读取](./hook-history.md) · [凭证扫描怎样保留原文位置](./privacy-boundary.md) · [基础原语](../02-foundation/README.md) · [配置与工作区](../03-configuration-workspace/README.md) · [公共入口与宿主](../09-public-mcp-host-seams/README.md) · [受管证据](../14-evidence/README.md)
