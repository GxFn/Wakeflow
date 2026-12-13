---
diagramId: "ts-11-hook-history"
viewType: "recovery"
truthKind: "current-code"
reviewDepth: "L4"
verifiedAt: "2026-12-12"
baselineCommit: "095d1466"
audience: ["maintainer"]
documentationOwner: "Wakeflow Architecture Atlas"
generatedBy: "mixed"
testEvidence: "anchored"
sourcePaths: ["src/kernel/hook-observations.ts", "src/workspace/host/wakeflow-window-route.ts"]
schemaPaths: []
testPaths: ["tests/kernel/hook-observations.test.ts"]
refreshTriggers: []
sourceFingerprint: "sha256:157a31ddd3fdbec177bf6c60975db19def5d6c6e2fca293b59afce9b6548c0c1"
---

# 观察历史如何写入和读取

记录按宿主存放，读取与按龄修剪分开。没有读到记录时还需检查查询完整性。

```mermaid
flowchart TB
  accTitle: 观察历史如何写入和读取
  accDescr: 记录按宿主存放，读取与按龄修剪分开。
    W["写观察"]
    F["按龄修剪"]
    H["有界读取"]
    I["读取结果"]
    O["分批扫描"]
  W -->|"E-1105-01 修剪"| F
  H -->|"E-1105-02 收集"| I
  I -->|"E-1105-03 扫描"| O
```

### 本图术语说明

保留期三十天，等于边界的记录保留。skipped 含外来名称，unreadable 统计会影响证明能力的候选。列举后消失的记录和被替换的记录分开处理。

| 节点 | 文件与符号 | 图中含义 | 输入、输出与效果 |
| --- | --- | --- | --- |
| W | `src/kernel/hook-observations.ts#writeHostHookObservation` | 写观察 | 创建记录或复用相同记录 |
| F | `src/kernel/hook-observations.ts#pruneExpiredHostHookObservations` | 按龄修剪 | 限于同一宿主的可识别记录 |
| H | `src/kernel/hook-observations.ts#readHostHookObservations` | 有界读取 | 按事件与会话筛选 |
| I | `src/kernel/hook-observations.ts#readObservations` | 读取结果 | 计数并汇集记录 |
| O | `src/kernel/hook-observations.ts#scanObservations` | 分批扫描 | 枚举并分类候选 |

### 逐边证据

| 编号 | 起点 → 终点 | 关系 | 代码依据 | 测试与断言 |
| --- | --- | --- | --- | --- |
| `E-1105-01` | W → F | 修剪 | 新记录落地后有界清理，截止时间受已有记录时间约束 | `tests/kernel/hook-observations.test.ts#writeHostHookObservation`，对照同名异文、三位毫秒精度和三十天边界 |
| `E-1105-02` | H → I | 收集 | 解析查询条件和返回数量上限 | `tests/kernel/hook-observations.test.ts#readHostHookObservations`，比较有界读取、并发消失与被替换的节点 |
| `E-1105-03` | I → O | 扫描 | 区分外来文件、无法读取的记录候选及暂存残留 | 间接覆盖：`tests/kernel/hook-observations.test.ts#readHostHookObservations`，比较有界读取、并发消失与被替换的节点 |

读取方 `src/workspace/host/wakeflow-window-route.ts#readWakeflowSessionRecords` 对不完整或不可用的结果拒绝作正常落地查询。

[图谱目录](../README.md) · [本专题](./README.md) · [外壳与作用域导入](./file-dependencies.md) · [异常怎样变成可返回的字段](./runtime-call-flow.md)
