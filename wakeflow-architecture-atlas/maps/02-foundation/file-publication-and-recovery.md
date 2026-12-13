---
diagramId: "ts-02-file-publication-and-recovery"
viewType: "recovery"
truthKind: "current-code"
reviewDepth: "L4"
verifiedAt: "2026-12-12"
baselineCommit: "095d1466"
audience: ["maintainer"]
documentationOwner: "Wakeflow Architecture Atlas"
generatedBy: "mixed"
testEvidence: "anchored"
sourcePaths: ["src/foundation/filesystem/durable-atomic-file-stage-io.ts", "src/foundation/filesystem/durable-atomic-file-stage-recovery.ts", "src/foundation/filesystem/durable-atomic-file-write.ts"]
schemaPaths: ["src/contracts/schemas/foundation/portable-resource-path.schema.json"]
testPaths: ["tests/foundation/filesystem/durable-atomic-file-stage-recovery.test.ts"]
refreshTriggers: []
sourceFingerprint: "sha256:9bdd5aa2771be2a064722ed30238b68b56ea0d84efe4a72961a305010c7ab467"
---

# 硬链接创建与残留分类

创建在 link 成功时占住目标，替换在 rename 时切换目标。中断后按链接数区分未发布暂存与已发布目标。

```mermaid
flowchart TB
  accTitle: 硬链接创建与残留分类
  accDescr: 创建在 link 成功时占住目标，替换在 rename 时切换目标。
    Y["分类暂存"]
    J["双链接校验"]
    U["移除暂存"]
  Y -->|"E-0205-01 校验双链接"| J
  J -->|"E-0205-02 核对后退休"| U
  Y -->|"E-0205-03 回滚单链接"| U
```

### 本图术语说明

链接数统计指向同一节点的目录项。活动暂存保留，非法保留名拒绝。创建在同步级别下先同步父目录，移除暂存后再同步。替换的节点预检只负责提早拒绝，改名前仍要比完整期望。

| 节点 | 文件与符号 | 图中含义 | 输入、输出与效果 |
| --- | --- | --- | --- |
| Y | `src/foundation/filesystem/durable-atomic-file-stage-recovery.ts#recoverDirectoryStages` | 分类暂存 | 按地址、活动状态与链接数判断 |
| J | `src/foundation/filesystem/durable-atomic-file-stage-recovery.ts#assertPublishedTarget` | 双链接校验 | 比较创建目标与暂存节点 |
| U | `src/foundation/filesystem/durable-atomic-file-stage-recovery.ts#retireStage` | 移除暂存 | 精确解除暂存名 |

### 逐边证据

| 编号 | 起点 → 终点 | 关系 | 代码依据 | 测试与断言 |
| --- | --- | --- | --- | --- |
| `E-0205-01` | Y → J | 校验双链接 | 只有创建允许双链接，按摘要找到目标并核验同一节点 | 间接覆盖：`tests/foundation/filesystem/durable-atomic-file-stage-recovery.test.ts#recoverDurableAtomicFileStagesForTargets`，检查单链接回滚、双链接结算及外来暂存 |
| `E-0205-02` | J → U | 核对后退休 | 校验通过后由恢复循环移除暂存名，目标仍在 | 间接覆盖：`tests/foundation/filesystem/durable-atomic-file-stage-recovery.test.ts#recoverDurableAtomicFileStagesForTargets`，检查单链接回滚、双链接结算及外来暂存 |
| `E-0205-03` | Y → U | 回滚单链接 | 不活动且身份合格的单链接暂存直接退休 | 间接覆盖：`tests/foundation/filesystem/durable-atomic-file-stage-recovery.test.ts#recoverDurableAtomicFileStagesForTargets`，检查单链接回滚、双链接结算及外来暂存 |

## 合同定位

- `src/contracts/schemas/foundation/portable-resource-path.schema.json`

[图谱目录](../README.md) · [本专题](./README.md) · [准入与发布的直接依赖](./file-dependencies.md) · [一次原子文件写入](./runtime-call-flow.md)
