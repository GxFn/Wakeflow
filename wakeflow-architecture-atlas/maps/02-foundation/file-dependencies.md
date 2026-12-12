---
diagramId: "ts-02-file-dependencies"
viewType: "file-dependency"
truthKind: "current-code"
reviewDepth: "L3"
verifiedAt: "2026-12-12"
baselineCommit: "095d1466"
audience: ["maintainer"]
documentationOwner: "Wakeflow Architecture Atlas"
generatedBy: "mixed"
testEvidence: "anchored"
sourcePaths: ["src/foundation/filesystem/directory-tree-candidate-inspection.ts", "src/foundation/filesystem/durable-atomic-file-stage-io.ts", "src/foundation/filesystem/durable-atomic-file-stage-recovery.ts", "src/foundation/filesystem/durable-atomic-file-target-io.ts", "src/foundation/filesystem/durable-atomic-file-write.ts", "src/foundation/filesystem/durable-directory-tree-publication.ts", "src/foundation/filesystem/durable-resource-rename.ts", "src/foundation/filesystem/kernel-file-lock.ts", "src/foundation/filesystem/rooted-read-write-scope.ts"]
schemaPaths: ["src/contracts/schemas/foundation/portable-resource-path.schema.json"]
testPaths: ["tests/foundation/filesystem/durable-atomic-file-stage-recovery.test.ts", "tests/foundation/filesystem/durable-atomic-file-write.test.ts", "tests/foundation/filesystem/durable-directory-tree-publication.test.ts", "tests/foundation/filesystem/rooted-read-write-scope.test.ts"]
refreshTriggers: []
sourceFingerprint: "sha256:df0b37aa35aab867260024fbe5c4cd571d09a000de4dbc78122a0ee763857ee5"
---

# 准入与发布的直接依赖

读写范围取锁原语，文件和目录的发布各自选择提交机制。

```mermaid
flowchart TB
  accTitle: 准入与发布的直接依赖
  accDescr: 读写范围取锁原语，文件和目录的发布各自选择提交机制。
  subgraph G0["共享源码"]
    S["[源码] S 两锁准入 · rooted-read-write-scope.ts"]
    L["[源码] L 内核租约 · kernel-file-lock.ts"]
    P["[源码] P 发布过程 · durable-atomic-file-write.ts"]
    I["[源码] I 准备暂存 · durable-atomic-file-stage-io.ts"]
    T["[源码] T 复验目标 · durable-atomic-file-target-io.ts"]
    Y["[源码] Y 分类暂存 · durable-atomic-file-stage-recovery.ts"]
    D["[源码] D 发布目录 · durable-directory-tree-publication.ts"]
    M["[源码] M 移动候选 · durable-resource-rename.ts"]
    F["[源码] F 核对树 · directory-tree-candidate-inspection.ts"]
  end
  S -->|"E-0202-01 导入"| L
  P -->|"E-0202-02 导入"| I
  P -->|"E-0202-03 导入"| T
  I -->|"E-0202-04 导入"| Y
  D -->|"E-0202-05 导入"| M
  D -->|"E-0202-06 导入"| F
```

### 本图术语说明

箭头只表示直接模块引用，含类型。节点编号区分同名文件。按本题折叠未展开的公共模块与生成文件，[完整 TS 邻接表](../../plans/review-2026-12-12-1.4.12/import-graph.json)保留其余内部边。测试列说明所用行为入口，导入本身由 SWC 解析。

| 节点 | 文件与符号 | 图中含义 | 输入、输出与效果 |
| --- | --- | --- | --- |
| S | `src/foundation/filesystem/rooted-read-write-scope.ts#withRootedReadWriteScope` | 两锁准入 | 接收门与范围路径，持锁执行操作 |
| L | `src/foundation/filesystem/kernel-file-lock.ts#acquireKernelFileLock` | 内核租约 | 持有文件描述符，释放时关闭 |
| P | `src/foundation/filesystem/durable-atomic-file-write.ts#performWrite` | 发布过程 | 调入暂存、目标复验及清理 |
| I | `src/foundation/filesystem/durable-atomic-file-stage-io.ts#prepareDurableAtomicFileStage` | 准备暂存 | 写完整字节并按耐久级别同步 |
| T | `src/foundation/filesystem/durable-atomic-file-target-io.ts#inspectCommittedDurableAtomicFileTarget` | 复验目标 | 检查发布后的节点、模式与链接数 |
| Y | `src/foundation/filesystem/durable-atomic-file-stage-recovery.ts#recoverDirectoryStages` | 分类暂存 | 按地址、活动状态与链接数判断 |
| D | `src/foundation/filesystem/durable-directory-tree-publication.ts#publishDirectoryTreeCandidateDurably` | 发布目录 | 计划限定候选树与最终位置 |
| M | `src/foundation/filesystem/durable-resource-rename.ts#renameResourceDurably` | 移动候选 | 改名后检查目标节点并按级别同步 |
| F | `src/foundation/filesystem/directory-tree-candidate-inspection.ts#inspectDirectoryTreeCandidate` | 核对树 | 由清单检查成员及内容 |

### 逐边证据

| 编号 | 起点 → 终点 | 关系 | 代码依据 | 测试与断言 |
| --- | --- | --- | --- | --- |
| `E-0202-01` | S → L | 导入 | 直接引用 `acquireKernelFileLock, KernelFileLockError, type KernelFileLockLease, type KernelFileLockMode` | `tests/foundation/filesystem/rooted-read-write-scope.test.ts#withRootedReadWriteScope`，验证共享并存、写者挡住新读者、超时及准入异常 |
| `E-0202-02` | P → I | 导入 | 直接引用 `assertDurableAtomicFileStageCurrent, closeDurableAtomicFileStageHandle, createExclusiveDurableAtomicFileStage, type OpenDurableAtomicFileStage, type PreparedDurableAtomicFileStage, prepareDurableAtomicFileStage, recoverDurableAtomicFileStagesBeforeWrite, releaseDurableAtomicFileStage, unlinkOwnedDurableAtomicFileStage` | 间接覆盖：`tests/foundation/filesystem/durable-atomic-file-write.test.ts#createFileAtomically`，并发创建只发布一份，核对同步顺序 |
| `E-0202-03` | P → T | 导入 | 直接引用 `assertDurableAtomicFileTargetAbsent, assertDurableAtomicFileTargetParentCurrent, assertExpectedDurableAtomicFileTarget, closeDurableAtomicFileTargetParent, inspectCommittedDurableAtomicFileTarget, openDurableAtomicFileTargetParent, syncDurableAtomicFileTargetParent` | 间接覆盖：`tests/foundation/filesystem/durable-atomic-file-write.test.ts#replaceFileAtomically`，替换同步跟随根的级别，检查重命名时点 |
| `E-0202-04` | I → Y | 导入 | 直接引用 `DurableAtomicFileStageRecoveryError, recoverDurableAtomicFileStagesMatchingTargets` | 间接覆盖：`tests/foundation/filesystem/durable-atomic-file-stage-recovery.test.ts#recoverDurableAtomicFileStagesForTargets`，检查单链接回滚、双链接结算及外来暂存 |
| `E-0202-05` | D → M | 导入 | 直接引用 `DurableResourceRenameError, renameResourceDurably` | `tests/foundation/filesystem/durable-directory-tree-publication.test.ts#publishDirectoryTreeCandidateDurably`，检查成功移动、目标已存在和取消保留候选 |
| `E-0202-06` | D → F | 导入 | 直接引用 `inspectDirectoryTreeCandidate` | `tests/foundation/filesystem/durable-directory-tree-publication.test.ts#publishDirectoryTreeCandidateDurably`，检查成功移动、目标已存在和取消保留候选 |

## 合同定位

- `src/contracts/schemas/foundation/portable-resource-path.schema.json`

[图谱目录](../README.md) · [本专题](./README.md) · [一次原子文件写入](./runtime-call-flow.md)
