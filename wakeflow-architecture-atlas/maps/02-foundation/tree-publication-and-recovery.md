---
diagramId: "ts-02-tree-publication-and-recovery"
viewType: "recovery"
truthKind: "current-code"
reviewDepth: "L4"
verifiedAt: "2026-12-12"
baselineCommit: "095d1466"
audience: ["maintainer"]
documentationOwner: "Wakeflow Architecture Atlas"
generatedBy: "mixed"
testEvidence: "anchored"
sourcePaths: ["src/foundation/filesystem/directory-tree-candidate-inspection.ts", "src/foundation/filesystem/durable-directory-tree-candidate-retirement.ts", "src/foundation/filesystem/durable-directory-tree-publication.ts", "src/foundation/filesystem/durable-resource-rename.ts"]
schemaPaths: ["src/contracts/schemas/foundation/portable-resource-path.schema.json"]
testPaths: ["tests/foundation/filesystem/durable-directory-tree-candidate-retirement.test.ts", "tests/foundation/filesystem/durable-directory-tree-publication.test.ts"]
refreshTriggers: []
sourceFingerprint: "sha256:d9a45b1e734db176af7f0265da1834cbdfca68504e1a5aab5a7e79cbfc1a31d3"
---

# 整树发布与精确退休

调用者在领域锁内排除目标冲突，发布器对改名前后的树分别检查。

```mermaid
flowchart TB
  accTitle: 整树发布与精确退休
  accDescr: 调用者在领域锁内排除目标冲突，发布器对改名前后的树分别检查。
    D["发布目录"]
    F["核对树"]
    M["移动候选"]
  D -->|"E-0206-01 核对候选"| F
  D -->|"E-0206-02 改名"| M
  M -->|"E-0206-03 移后再验"| F
```

### 本图术语说明

闭合计划逐项限定允许出现的目录与文件。目标不存在由调用者协作保证，普通 rename 没有提供目录级排他创建。

| 节点 | 文件与符号 | 图中含义 | 输入、输出与效果 |
| --- | --- | --- | --- |
| D | `src/foundation/filesystem/durable-directory-tree-publication.ts#publishDirectoryTreeCandidateDurably` | 发布目录 | 计划限定候选树与最终位置 |
| F | `src/foundation/filesystem/directory-tree-candidate-inspection.ts#inspectDirectoryTreeCandidate` | 核对树 | 由清单检查成员及内容 |
| M | `src/foundation/filesystem/durable-resource-rename.ts#renameResourceDurably` | 移动候选 | 改名后检查目标节点并按级别同步 |

### 逐边证据

| 编号 | 起点 → 终点 | 关系 | 代码依据 | 测试与断言 |
| --- | --- | --- | --- | --- |
| `E-0206-01` | D → F | 核对候选 | 检查树与闭合计划，源内容漂移时停止 | `tests/foundation/filesystem/durable-directory-tree-publication.test.ts#publishDirectoryTreeCandidateDurably`，检查成功移动、目标已存在和取消保留候选 |
| `E-0206-02` | D → M | 改名 | 传入源节点，单次移动整个目录 | `tests/foundation/filesystem/durable-directory-tree-publication.test.ts#publishDirectoryTreeCandidateDurably`，检查成功移动、目标已存在和取消保留候选 |
| `E-0206-03` | M → F | 移后再验 | 发布器对最终位置重新调用检查器，比对移动结果 | 间接覆盖：`tests/foundation/filesystem/durable-directory-tree-publication.test.ts#publishDirectoryTreeCandidateDurably`，检查成功移动、目标已存在和取消保留候选 |

首次退休由 `src/foundation/filesystem/durable-directory-tree-candidate-retirement.ts#retireDirectoryTreeCandidateDurably` 要求完整树。恢复入口只继续删除计划的安全子集。

`tests/foundation/filesystem/durable-directory-tree-candidate-retirement.test.ts#settleDirectoryTreeCandidateRetirement` 覆盖部分退休、成员漂移、符号链接以及候选已消失时的父目录同步。

## 合同定位

- `src/contracts/schemas/foundation/portable-resource-path.schema.json`

[图谱目录](../README.md) · [本专题](./README.md) · [准入与发布的直接依赖](./file-dependencies.md) · [一次原子文件写入](./runtime-call-flow.md)
