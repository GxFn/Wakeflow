---
diagramId: "ts-02-readme"
viewType: "vertical-slice"
truthKind: "current-code"
reviewDepth: "L2"
verifiedAt: "2026-12-12"
baselineCommit: "095d1466"
audience: ["maintainer"]
documentationOwner: "Wakeflow Architecture Atlas"
generatedBy: "mixed"
testEvidence: "anchored"
sourcePaths: ["src/foundation/filesystem/kernel-file-lock.ts", "src/foundation/filesystem/rooted-read-write-scope.ts", "src/kernel/workspace-operation-scope.ts"]
schemaPaths: ["src/contracts/schemas/foundation/portable-resource-path.schema.json"]
testPaths: ["tests/foundation/filesystem/rooted-read-write-scope.test.ts", "tests/kernel/workspace-operation-scope.test.ts"]
refreshTriggers: []
sourceFingerprint: "sha256:5748b56ffc1342bfc5ce92db587c1caca1b13c740ae0b1ab1bb67c3e5e2315a1"
---

# 根内资源如何进入操作范围

工作区给出两条锁路径和同一段等待预算，准入后才执行传入的操作。文件创建、替换和整树发布另有各自的提交点。

```mermaid
flowchart TB
  accTitle: 根内资源如何进入操作范围
  accDescr: 工作区给出两条锁路径和同一段等待预算，准入后才执行传入的操作。
  subgraph G0["① 入口"]
    W["工作区操作"]
    S["两锁准入"]
  end
  subgraph G1["② 处理"]
    A["剩余预算"]
  end
  subgraph G2["③ 结果"]
    L["内核租约"]
  end
  W -->|"E-0201-01 交给范围"| S
  S -->|"E-0201-02 先门后范围"| A
  A -->|"E-0201-03 取得租约"| L
```

### 本图术语说明

根内路径以斜杠分段，不能直接拿宿主绝对路径作资源名。租约记录的是仍持有的描述符。

| 节点 | 文件与符号 | 图中含义 | 输入、输出与效果 |
| --- | --- | --- | --- |
| W | `src/kernel/workspace-operation-scope.ts#withWorkspaceOperationScope` | 工作区操作 | 为未借用的操作选取共享或独占范围 |
| S | `src/foundation/filesystem/rooted-read-write-scope.ts#withRootedReadWriteScope` | 两锁准入 | 接收门与范围路径，持锁执行操作 |
| A | `src/foundation/filesystem/rooted-read-write-scope.ts#acquireWithin` | 剩余预算 | 将同一截止时刻换算为剩余毫秒 |
| L | `src/foundation/filesystem/kernel-file-lock.ts#acquireKernelFileLock` | 内核租约 | 持有文件描述符，释放时关闭 |

### 逐边证据

| 编号 | 起点 → 终点 | 关系 | 代码依据 | 测试与断言 |
| --- | --- | --- | --- | --- |
| `E-0201-01` | W → S | 交给范围 | 未借用上层作用域时传入路径与准入前检查 | `tests/kernel/workspace-operation-scope.test.ts#withWorkspaceOperationScope`，观察维护占位、范围超时与嵌套限制 |
| `E-0201-02` | S → A | 先门后范围 | 两次传入同一单调截止时刻 | `tests/foundation/filesystem/rooted-read-write-scope.test.ts#withRootedReadWriteScope`，验证共享并存、写者挡住新读者、超时及准入异常 |
| `E-0201-03` | A → L | 取得租约 | 剩余时间取整到毫秒，期限届满报 timeout | 间接覆盖：`tests/foundation/filesystem/rooted-read-write-scope.test.ts#withRootedReadWriteScope`，验证共享并存、写者挡住新读者、超时及准入异常 |

共享或独占限定协作访问。文件暂存恢复看链接事实，树退休看精确成员，均由调用者提供目标范围。

## 合同定位

- `src/contracts/schemas/foundation/portable-resource-path.schema.json`

[图谱目录](../README.md) · [准入与发布的直接依赖](./file-dependencies.md) · [一次原子文件写入](./runtime-call-flow.md) · [为什么等候中的写者能挡住新读者](./read-write-admission.md) · [硬链接创建与残留分类](./file-publication-and-recovery.md) · [整树发布与精确退休](./tree-publication-and-recovery.md) · [配置与工作区](../03-configuration-workspace/README.md) · [事件与权威](../04-governance-event-sourcing/README.md) · [内核与命令](../11-kernel/README.md)
