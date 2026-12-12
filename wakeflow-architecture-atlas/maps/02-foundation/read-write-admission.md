---
diagramId: "ts-02-read-write-admission"
viewType: "recovery"
truthKind: "current-code"
reviewDepth: "L4"
verifiedAt: "2026-12-12"
baselineCommit: "095d1466"
audience: ["maintainer"]
documentationOwner: "Wakeflow Architecture Atlas"
generatedBy: "mixed"
testEvidence: "anchored"
sourcePaths: ["src/foundation/filesystem/kernel-file-lock.ts", "src/foundation/filesystem/rooted-read-write-scope.ts", "src/foundation/node/advisory-lock-flags.ts"]
schemaPaths: ["src/contracts/schemas/foundation/portable-resource-path.schema.json"]
testPaths: ["tests/foundation/filesystem/kernel-file-lock.test.ts", "tests/foundation/filesystem/rooted-read-write-scope.test.ts"]
refreshTriggers: []
sourceFingerprint: "sha256:e59ab0a800d36ba2fbc059b6ce98abbf756928825c74b1b6912989b20f9aba03"
---

# 为什么等候中的写者能挡住新读者

独占者取得门后等待现有共享者释放范围，期间新共享者进不了门。

```mermaid
flowchart TB
  accTitle: 为什么等候中的写者能挡住新读者
  accDescr: 独占者取得门后等待现有共享者释放范围，期间新共享者进不了门。
    S["两锁准入"]
    A["剩余预算"]
    L["内核租约"]
    H["节点复验"]
  S -->|"E-0204-01 取得门"| A
  A -->|"E-0204-02 取得范围"| L
  L -->|"E-0204-03 复核"| H
```

### 本图术语说明

门控制新进入者，范围锁覆盖操作。共享者拿到范围后提前放门，独占者留到 finally。进程退出后空锁文件仍在，持有关系随描述符消失。

| 节点 | 文件与符号 | 图中含义 | 输入、输出与效果 |
| --- | --- | --- | --- |
| S | `src/foundation/filesystem/rooted-read-write-scope.ts#withRootedReadWriteScope` | 两锁准入 | 接收门与范围路径，持锁执行操作 |
| A | `src/foundation/filesystem/rooted-read-write-scope.ts#acquireWithin` | 剩余预算 | 将同一截止时刻换算为剩余毫秒 |
| L | `src/foundation/filesystem/kernel-file-lock.ts#acquireKernelFileLock` | 内核租约 | 持有文件描述符，释放时关闭 |
| H | `src/foundation/filesystem/kernel-file-lock.ts#admitHeldHandle` | 节点复验 | 比较已开文件与当前路径并探测锁行为 |

### 逐边证据

| 编号 | 起点 → 终点 | 关系 | 代码依据 | 测试与断言 |
| --- | --- | --- | --- | --- |
| `E-0204-01` | S → A | 取得门 | 持门运行 beforeEnter，抛错就放门，不进操作 | `tests/foundation/filesystem/rooted-read-write-scope.test.ts#withRootedReadWriteScope`，验证共享并存、写者挡住新读者、超时及准入异常 |
| `E-0204-02` | A → L | 取得范围 | 两把锁使用同一模式，取得范围失败也释放门 | 间接覆盖：`tests/foundation/filesystem/rooted-read-write-scope.test.ts#withRootedReadWriteScope`，验证共享并存、写者挡住新读者、超时及准入异常 |
| `E-0204-03` | L → H | 复核 | 经 acquireLease 和 acquire 比对节点，旧节点被换走时关掉重试 | 间接覆盖：`tests/foundation/filesystem/kernel-file-lock.test.ts#withKernelFileLock`，通过同一锁原语检查强制退出与等待时换节点 |

## 合同定位

- `src/contracts/schemas/foundation/portable-resource-path.schema.json`

锁的打开标志由 `src/foundation/node/advisory-lock-flags.ts#advisoryLockFlagsOrNull` 提供，在 macOS 上分别用 O_SHLOCK 与 O_EXLOCK。其他平台没有对应取值，锁原语报告 unsupported。

[图谱目录](../README.md) · [本专题](./README.md) · [准入与发布的直接依赖](./file-dependencies.md) · [一次原子文件写入](./runtime-call-flow.md)
