---
diagramId: "ts-11-file-dependencies"
viewType: "file-dependency"
truthKind: "current-code"
reviewDepth: "L3"
verifiedAt: "2026-12-12"
baselineCommit: "095d1466"
audience: ["maintainer"]
documentationOwner: "Wakeflow Architecture Atlas"
generatedBy: "mixed"
testEvidence: "anchored"
sourcePaths: ["src/application/command/publication-tool.ts", "src/foundation/filesystem/rooted-read-write-scope.ts", "src/kernel/command-shell.ts", "src/kernel/public-request.ts", "src/kernel/publication-transaction.ts", "src/kernel/redaction.ts", "src/kernel/workspace-operation-scope.ts"]
schemaPaths: []
testPaths: ["tests/kernel/command-shell.test.ts", "tests/kernel/publication-transaction.test.ts", "tests/kernel/workspace-operation-scope.test.ts"]
refreshTriggers: []
sourceFingerprint: "sha256:3a5b297388b83f04a7e304bcf8fa4a15aadd4095799a248cb8dc3b1b259ada5d"
---

# 外壳与作用域导入

应用工厂经内核事务取得执行外壳，操作范围再使用基础锁。

```mermaid
flowchart TB
  accTitle: 外壳与作用域导入
  accDescr: 应用工厂经内核事务取得执行外壳，操作范围再使用基础锁。
  subgraph G0["共享源码"]
    A["[源码] A 发布工厂 · publication-tool.ts"]
    P["[源码] P 发布事务 · publication-transaction.ts"]
    K["[源码] K 命令外壳 · command-shell.ts"]
    Q["[源码] Q 被动解析 · public-request.ts"]
    U["[源码] U 工作区范围 · workspace-operation-scope.ts"]
    L["[源码] L 两锁执行 · rooted-read-write-scope.ts"]
    D["[源码] D 结果边界 · redaction.ts"]
  end
  A -->|"E-1102-01 导入"| P
  P -->|"E-1102-02 导入"| K
  K -->|"E-1102-03 导入"| Q
  K -->|"E-1102-04 导入"| U
  U -->|"E-1102-05 导入"| L
  K -->|"E-1102-06 导入"| D
```

### 本图术语说明

箭头只表示直接模块引用，含类型。节点编号区分同名文件。按本题折叠未展开的公共模块与生成文件，[完整 TS 邻接表](../../plans/review-2026-12-12-1.4.12/import-graph.json)保留其余内部边。测试列说明所用行为入口，导入本身由 SWC 解析。

| 节点 | 文件与符号 | 图中含义 | 输入、输出与效果 |
| --- | --- | --- | --- |
| A | `src/application/command/publication-tool.ts#definePublicationTool` | 发布工厂 | 绑定能力合同和规格 |
| P | `src/kernel/publication-transaction.ts#runPublicationTransaction` | 发布事务 | 区分预览、应用及凭操作标识恢复 |
| K | `src/kernel/command-shell.ts#runCommandShell` | 命令外壳 | 受理请求、执行切片并关闭资源 |
| Q | `src/kernel/public-request.ts#parsePublicRequestJson` | 被动解析 | 接受可解析的 JSON 值 |
| U | `src/kernel/workspace-operation-scope.ts#withWorkspaceOperationScope` | 工作区范围 | 取得操作权限或借用当前调用链 |
| L | `src/foundation/filesystem/rooted-read-write-scope.ts#withRootedReadWriteScope` | 两锁执行 | 门内进行最终检查 |
| D | `src/kernel/redaction.ts#assertPublicJson` | 结果边界 | 拦截工作区私有值 |

### 逐边证据

| 编号 | 起点 → 终点 | 关系 | 代码依据 | 测试与断言 |
| --- | --- | --- | --- | --- |
| `E-1102-01` | A → P | 导入 | 直接引用 `type PublicationRequest, type PublicationSpec, type RecoverOf, runPublicationTransaction` | `tests/kernel/publication-transaction.test.ts#runPublicationTransaction`，验证摘要漂移、恢复不规划与直接应用受阻返回预览 |
| `E-1102-02` | P → K | 导入 | 直接引用 `type CommandExecution, runCommandShell` | `tests/kernel/publication-transaction.test.ts#runPublicationTransaction`，验证摘要漂移、恢复不规划与直接应用受阻返回预览 |
| `E-1102-03` | K → Q | 导入 | 直接引用 `parsePublicRequestJson` | `tests/kernel/command-shell.test.ts#runCommandShell`，核对解析、写前守卫、结果私有值及关闭顺序 |
| `E-1102-04` | K → U | 导入 | 直接引用 `withWorkspaceOperationScope` | `tests/kernel/workspace-operation-scope.test.ts#withWorkspaceOperationScope`，核对嵌套、维护占位和超时分类 |
| `E-1102-05` | U → L | 导入 | 直接引用 `withRootedReadWriteScope, RootedReadWriteScopeError, type RootedReadWriteMode` | `tests/kernel/workspace-operation-scope.test.ts#withWorkspaceOperationScope`，核对嵌套、维护占位和超时分类 |
| `E-1102-06` | K → D | 导入 | 直接引用 `assertPublicJson, assertRequestFreeOfPrivateText, createRedactionBoundary, type RedactionBoundary` | `tests/kernel/command-shell.test.ts#runCommandShell`，核对解析、写前守卫、结果私有值及关闭顺序 |

[图谱目录](../README.md) · [本专题](./README.md) · [异常怎样变成可返回的字段](./runtime-call-flow.md)
