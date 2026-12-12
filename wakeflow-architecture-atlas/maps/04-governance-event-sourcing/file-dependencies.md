---
diagramId: "ts-04-file-dependencies"
viewType: "file-dependency"
truthKind: "current-code"
reviewDepth: "L3"
verifiedAt: "2026-12-12"
baselineCommit: "095d1466"
audience: ["maintainer"]
documentationOwner: "Wakeflow Architecture Atlas"
generatedBy: "mixed"
testEvidence: "anchored"
sourcePaths: ["src/governance/demand/demand-append.ts", "src/governance/demand/event-sourcing/demand-event-sourcing-command-handler.ts", "src/governance/demand/event-sourcing/demand-event-sourcing-decider.ts", "src/governance/demand/event-sourcing/demand-event-sourcing-repository.ts", "src/governance/demand/event-sourcing/demand-event-stream-commit.ts", "src/governance/demand/event-sourcing/demand-file-event-store.ts"]
schemaPaths: ["src/contracts/schemas/governance/demand/demand-event-sourcing-stored-event.schema.json", "src/contracts/schemas/governance/demand/demand-event-stream-commit.schema.json"]
testPaths: ["tests/capabilities/tasking/service.test.ts", "tests/governance/demand/demand-event-sourcing-command-handler.test.ts", "tests/governance/demand/event-sourcing/demand-event-sourcing-snapshot-replay.test.ts"]
refreshTriggers: []
sourceFingerprint: "sha256:e5a4b3b68352b6f2f8817e55be6a636f24ddc4714f9514103b50d2518a50a186"
---

# 追加路径的直接依赖

命令处理器如何拿到仓储？看 `demand-event-sourcing-command-handler.ts` 对仓储模块的引用。它直接导入仓储错误类，实际使用的仓储实例由调用方通过参数传入。**依赖了一份实现文件，不能据此断定调用者在这里构造了对象。**

```mermaid
flowchart TB
  accTitle: 追加路径的直接依赖
  accDescr: 处理器从决策器取得事件，从提交模块取得准备函数，通过仓储对象访问文件存储。
  subgraph ROOTS["追加入口"]
    D["[源码] D 追加入口 · demand-append.ts"]
    H["[源码] H 命令处理器 · demand-event-sourcing-command-handler.ts"]
  end
  subgraph DOMAIN["领域事件与提交"]
    J["[源码] J 决策器 · demand-event-sourcing-decider.ts"]
    K["[源码] K 准备提交 · demand-event-stream-commit.ts"]
  end
  subgraph SHARED["仓储与文件"]
    R["[源码] R 仓储提交 · demand-event-sourcing-repository.ts"]
    F["[源码] F [权威]提交槽 · demand-file-event-store.ts"]
  end
  D -->|"E-0402-01 导入值与类型"| H
  H -->|"E-0402-02 导入值与类型"| J
  H -->|"E-0402-03 导入值与类型"| K
  H -->|"E-0402-04 导入值与类型"| R
  R -->|"E-0402-05 导入值"| F
```

### 本图术语说明

处理器从决策器取得事件，从提交模块取得准备函数，通过仓储对象访问文件存储。仓储类名在处理器中用作参数类型。怎样取得仓储实例以及什么时候执行追加，见[实际调用](runtime-call-flow.md)。

图中只保留这条路径涉及的直接引用。图上的**值**包括函数、类和常量，**类型**只参与编译检查。文件箭头不表示调用次序。表中列出导入成员，测试列标明相邻行为的断言。 [完整静态引用](../../plans/review-2026-12-12-1.4.12/import-graph.json)

| 节点 | 文件与符号 | 图中含义 | 输入、输出与效果 |
| --- | --- | --- | --- |
| D | `src/governance/demand/demand-append.ts#appendDemandCommand` | 追加入口 | 对请求摘要、幂等键及流修订执行比较 |
| H | `src/governance/demand/event-sourcing/demand-event-sourcing-command-handler.ts#executeDemandEventSourcingCommand` | 命令处理器 | 加载聚合并决定、准备、追加一批事件 |
| J | `src/governance/demand/event-sourcing/demand-event-sourcing-decider.ts#decideDemandEventSourcingCommand` | 决策器 | 当前状态与命令产生事件序列 |
| K | `src/governance/demand/event-sourcing/demand-event-stream-commit.ts#prepareDemandEventStreamCommit` | 准备提交 | 计算修订区间和状态摘要，绑定流尾 |
| R | `src/governance/demand/event-sourcing/demand-event-sourcing-repository.ts#DemandEventSourcingRepository.appendPreparedCommit` | 仓储提交 | 把准备好的提交交给存储 |
| F | `src/governance/demand/event-sourcing/demand-file-event-store.ts#DemandFileEventStore.append` | 【权威】提交槽 | 按提交序号无覆盖链接，读回后更新索引 |

### 逐边证据

| 编号 | 起点 → 终点 | 关系 | 代码依据 | 测试与断言 |
| --- | --- | --- | --- | --- |
| `E-0402-01` | D → H | 导入值与类型 | 追加入口把命令交给处理器并映射处理器错误。值　`DemandEventSourcingCommandHandlerError`、`executeDemandEventSourcingCommand`。类型　`DemandEventSourcingCommandHandlerErrorReason` | 间接覆盖：`tests/capabilities/tasking/service.test.ts#planFixtureTargetTask`，以规划追加核对旧修订拒绝与同键回放 |
| `E-0402-02` | H → J | 导入值与类型 | 命令关系检查和命令摘要计算也来自决策器模块。值　`assertDemandEventSourcingCommandRelations`、`computeDemandEventSourcingCommandDigest`、`decideDemandEventSourcingCommand`。类型　`DemandEventSourcingCommand` | 间接覆盖：`tests/governance/demand/demand-event-sourcing-command-handler.test.ts#executeDemandEventSourcingCommand`，非法取消原因先于读取事件流被拒 |
| `E-0402-03` | H → K | 导入值与类型 | 准备函数在写入前把事件应用到聚合。值　`prepareDemandEventStreamCommit`。类型　`DemandEventStreamCommit` | 间接覆盖：`tests/capabilities/tasking/service.test.ts#planFixtureTargetTask`，以规划追加核对旧修订拒绝与同键回放 |
| `E-0402-04` | H → R | 导入值与类型 | 仓储实例作为参数传入，错误分类需要实际的错误类。值　`DemandEventSourcingRepositoryError`。类型　`DemandEventSourcingRepository`、`LoadedDemandEventSourcingAggregate` | 间接覆盖：`tests/capabilities/tasking/service.test.ts#planFixtureTargetTask`，以规划追加核对旧修订拒绝与同键回放 |
| `E-0402-05` | R → F | 导入值 | 仓储持有文件存储实例，追加与读取共用这个存储。值　`DemandFileEventStore` | 间接覆盖：`tests/governance/demand/demand-event-sourcing-command-handler.test.ts#DemandEventSourcingRepository`，使用真实仓储执行规划，完整审计后核对目标数量 |

## 合同定位

- `src/contracts/schemas/governance/demand/demand-event-stream-commit.schema.json`
- `src/contracts/schemas/governance/demand/demand-event-sourcing-stored-event.schema.json`

[图谱目录](../README.md) · [本专题](./README.md) · [幂等查找先于新命令决策](./runtime-call-flow.md)
