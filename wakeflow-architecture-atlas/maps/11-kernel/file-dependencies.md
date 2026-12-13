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

`publication-tool.ts` 注入业务回调，`publication-transaction.ts` 选择预览、应用或恢复。命令外壳统一处理输入解析、工作范围和结果检查。这里的依赖同时支持只读和写入，具体调用是否取得工作区锁由执行模式决定。

```mermaid
flowchart TB
  accTitle: 外壳与作用域导入
  accDescr: 工厂引用发布事务，事务引用命令外壳，外壳从三个模块取得 JSON 解析、操作范围和隐私检查。
  subgraph ROOTS["应用层工厂"]
    A["[源码] A 发布工厂 · publication-tool.ts"]
  end
  subgraph DOMAIN["事务与外壳"]
    P["[源码] P 发布事务 · publication-transaction.ts"]
    K["[源码] K 命令外壳 · command-shell.ts"]
  end
  subgraph SHARED["输入和输出"]
    Q["[源码] Q 被动解析 · public-request.ts"]
    D["[源码] D 结果边界 · redaction.ts"]
  end
  subgraph BASE["工作范围"]
    U["[源码] U 工作区范围 · workspace-operation-scope.ts"]
    L["[源码] L 两锁执行 · rooted-read-write-scope.ts"]
  end
  A -->|"E-1102-01 导入值与类型"| P
  P -->|"E-1102-02 导入值与类型"| K
  K -->|"E-1102-03 导入值"| Q
  K -->|"E-1102-04 导入值"| U
  U -->|"E-1102-05 导入值与类型"| L
  K -->|"E-1102-06 导入值与类型"| D
```

### 本图术语说明

工厂引用发布事务，事务引用命令外壳，外壳从三个模块取得 JSON 解析、操作范围和隐私检查。操作范围模块只在需要共享或独占范围时参与，预览在事务里选只读模式。

图中只保留这条路径涉及的直接引用。图上的**值**包括函数、类和常量，**类型**只参与编译检查。文件箭头不表示调用次序。表中列出导入成员，测试列标明相邻行为的断言。 [完整静态引用](../../plans/review-2026-12-12-1.4.12/import-graph.json)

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
| `E-1102-01` | A → P | 导入值与类型 | 工具工厂把切片的业务回调和结果校验传给事务。值　`runPublicationTransaction`。类型　`PublicationRequest`、`PublicationSpec`、`RecoverOf` | `tests/kernel/publication-transaction.test.ts#runPublicationTransaction`，验证摘要漂移、恢复不规划与直接应用受阻返回预览 |
| `E-1102-02` | P → K | 导入值与类型 | 发布事务把模式准入和实际执行分别交给外壳。值　`runCommandShell`。类型　`CommandExecution` | `tests/kernel/publication-transaction.test.ts#runPublicationTransaction`，验证摘要漂移、恢复不规划与直接应用受阻返回预览 |
| `E-1102-03` | K → Q | 导入值 | 输入先按被动 JSON 解析，再走工具合同。值　`parsePublicRequestJson` | `tests/kernel/command-shell.test.ts#runCommandShell`，核对解析、写前守卫、结果私有值及关闭顺序 |
| `E-1102-04` | K → U | 导入值 | 是否用工作区范围包裹上下文打开与执行取决于模式。值　`withWorkspaceOperationScope` | `tests/kernel/workspace-operation-scope.test.ts#withWorkspaceOperationScope`，核对嵌套、维护占位和超时分类 |
| `E-1102-05` | U → L | 导入值与类型 | 工作区层面的操作范围由内核接到基础层的两把锁。值　`withRootedReadWriteScope`、`RootedReadWriteScopeError`。类型　`RootedReadWriteMode` | `tests/kernel/workspace-operation-scope.test.ts#withWorkspaceOperationScope`，核对嵌套、维护占位和超时分类 |
| `E-1102-06` | K → D | 导入值与类型 | 请求扫描与返回值检查复用同一个模块，处理阶段不同。值　`assertPublicJson`、`assertRequestFreeOfPrivateText`、`createRedactionBoundary`。类型　`RedactionBoundary` | `tests/kernel/command-shell.test.ts#runCommandShell`，核对解析、写前守卫、结果私有值及关闭顺序 |

[图谱目录](../README.md) · [本专题](./README.md) · [异常怎样变成可返回的字段](./runtime-call-flow.md)
