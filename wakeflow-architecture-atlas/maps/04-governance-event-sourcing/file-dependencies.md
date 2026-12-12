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
schemaPaths: ["src/contracts/schemas/governance/demand/demand-event-stream-commit.schema.json", "src/contracts/schemas/governance/demand/demand-event-sourcing-stored-event.schema.json"]
testPaths: ["tests/capabilities/tasking/service.test.ts", "tests/governance/demand/event-sourcing/demand-event-sourcing-snapshot-replay.test.ts"]
refreshTriggers: []
sourceFingerprint: "sha256:bb4527595cab0f82ed5ea0f90ca25f051061464deea3e26db745f4fca7f32885"
---

# 追加路径的直接依赖

领域命令与文件存储由处理器和仓储分隔。

```mermaid
flowchart TB
  accTitle: 追加路径的直接依赖
  accDescr: 领域命令与文件存储由处理器和仓储分隔。
  subgraph G0["共享源码"]
    D["[源码] D 追加入口 · demand-append.ts"]
    H["[源码] H 命令处理器 · demand-event-sourcing-command-handler.ts"]
    J["[源码] J 决策器 · demand-event-sourcing-decider.ts"]
    K["[源码] K 准备提交 · demand-event-stream-commit.ts"]
    R["[源码] R 仓储提交 · demand-event-sourcing-repository.ts"]
    F["[源码] F [权威]提交槽 · demand-file-event-store.ts"]
  end
  D -->|"E-0402-01 导入"| H
  H -->|"E-0402-02 导入"| J
  H -->|"E-0402-03 导入"| K
  H -->|"E-0402-04 导入"| R
  R -->|"E-0402-05 导入"| F
```

### 本图术语说明

箭头只表示直接模块引用，含类型。节点编号区分同名文件。按本题折叠未展开的公共模块与生成文件，[完整 TS 邻接表](../../plans/review-2026-12-12-1.4.12/import-graph.json)保留其余内部边。测试列说明所用行为入口，导入本身由 SWC 解析。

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
| `E-0402-01` | D → H | 导入 | 直接引用 `DemandEventSourcingCommandHandlerError, type DemandEventSourcingCommandHandlerErrorReason, executeDemandEventSourcingCommand` | 间接覆盖：`tests/capabilities/tasking/service.test.ts#planFixtureTargetTask`，以规划追加核对旧修订拒绝与同键回放 |
| `E-0402-02` | H → J | 导入 | 直接引用 `assertDemandEventSourcingCommandRelations, computeDemandEventSourcingCommandDigest, type DemandEventSourcingCommand, decideDemandEventSourcingCommand` | 间接覆盖：`tests/capabilities/tasking/service.test.ts#planFixtureTargetTask`，以规划追加核对旧修订拒绝与同键回放 |
| `E-0402-03` | H → K | 导入 | 直接引用 `type DemandEventStreamCommit, prepareDemandEventStreamCommit` | 间接覆盖：`tests/capabilities/tasking/service.test.ts#planFixtureTargetTask`，以规划追加核对旧修订拒绝与同键回放 |
| `E-0402-04` | H → R | 导入 | 直接引用 `type DemandEventSourcingRepository, DemandEventSourcingRepositoryError, type LoadedDemandEventSourcingAggregate` | 间接覆盖：`tests/capabilities/tasking/service.test.ts#planFixtureTargetTask`，以规划追加核对旧修订拒绝与同键回放 |
| `E-0402-05` | R → F | 导入 | 直接引用 `DemandFileEventStore` | 间接覆盖：`tests/governance/demand/event-sourcing/demand-event-sourcing-snapshot-replay.test.ts#DemandEventSourcingRepository`，逐切点对比快照加尾部与全重放 |

## 合同定位

- `src/contracts/schemas/governance/demand/demand-event-stream-commit.schema.json`
- `src/contracts/schemas/governance/demand/demand-event-sourcing-stored-event.schema.json`

[图谱目录](../README.md) · [本专题](./README.md) · [幂等查找先于新命令决策](./runtime-call-flow.md)
