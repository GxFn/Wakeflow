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
sourcePaths: ["src/application/command/demand-append-tool.ts", "src/capabilities/workspace/maintain-workspace.ts", "src/foundation/filesystem/kernel-file-lock.ts", "src/foundation/filesystem/rooted-read-write-scope.ts", "src/foundation/node/advisory-lock-flags.ts", "src/kernel/command-shell.ts", "src/kernel/workspace-operation-scope.ts"]
schemaPaths: ["src/contracts/schemas/foundation/portable-resource-path.schema.json"]
testPaths: ["tests/foundation/filesystem/kernel-file-lock.test.ts", "tests/foundation/filesystem/rooted-read-write-scope.test.ts", "tests/kernel/workspace-operation-scope.test.ts"]
refreshTriggers: []
sourceFingerprint: "sha256:e4e64a537e093be12166da2e6f29b1203589abd82d08648affe66ab5204ee482"
---

# 维护在等谁，后来者又在等谁

Alpha 的任务正在写入工作记录。维护请求已经拿到了**门锁**，但还不能执行。此时 Beta 也来写记录。为什么 Alpha 可以继续，Beta 却要等？

**门锁管谁还能进来，范围锁管谁还在工作。** Alpha 已经通过门，仍持有共享范围。维护关上门后，等 Alpha 退出。Beta 到得晚，只能先等维护把门打开。

```mermaid
sequenceDiagram
  accTitle: Alpha、维护与 Beta 的两锁时序
  accDescr: Alpha 放开门后继续工作。维护独占门并等待范围。Beta 直到维护释放门后才能开始自己的准入。
  participant A as 先到的 Alpha
  participant G as 门锁
  participant S as 范围锁
  participant M as 维护操作
  participant B as 后到的 Beta
  A->>G: E-LOCK-01 共享进入
  A->>S: E-LOCK-02 取得共享范围
  A->>G: E-LOCK-03 放开门
  M->>G: E-LOCK-04 独占门
  M->>S: E-LOCK-05 等待独占
  B->>G: E-LOCK-06 等待进入
  A->>S: E-LOCK-07 释放共享范围
  S-->>M: E-LOCK-08 取得独占范围
  M->>S: E-LOCK-09 先放范围
  M->>G: E-LOCK-10 再放门
  G-->>B: E-LOCK-11 允许继续
```

### 本图术语说明

图把两个普通操作称为 Alpha 和 Beta。它们都是共享者，维护是独占者。这里的“读者”和“写者”指**锁模式**，普通操作也会写入工作记录。图中假定门内检查通过、等待未超时，用一个 Alpha 代表已经进入的所有共享者。

| 节点 | 文件与符号 | 图中含义 | 输入、输出与效果 |
| --- | --- | --- | --- |
| A | `src/foundation/filesystem/rooted-read-write-scope.ts#withRootedReadWriteScope` | 先到的 Alpha | 以共享模式先占门再占范围 |
| G | `src/foundation/filesystem/rooted-read-write-scope.ts#acquireWithin` | 门锁 | 控制入口，两次申请共用等待期限 |
| S | `src/foundation/filesystem/kernel-file-lock.ts#acquireKernelFileLock` | 范围锁 | 共享可同时持有，独占需等现有持有者退出 |
| M | `src/kernel/workspace-operation-scope.ts#withWorkspaceOperationScope` | 维护操作 | 以独占模式取得整个范围 |
| B | `src/foundation/filesystem/rooted-read-write-scope.ts#withRootedReadWriteScope` | 后到的 Beta | 无法越过已经独占的门 |

### 逐边证据

| 编号 | 起点 → 终点 | 关系 | 代码依据 | 测试与断言 |
| --- | --- | --- | --- | --- |
| `E-LOCK-01` | A → G | 共享进入 | Alpha 申请共享门锁。此时其他共享请求也能通过。 | `tests/foundation/filesystem/rooted-read-write-scope.test.ts#withRootedReadWriteScope`，检查共享并存 |
| `E-LOCK-02` | A → S | 取得共享范围 | 门内检查通过后，Alpha 拿到共享范围锁。接下来它可以在范围内执行操作。 | `tests/foundation/filesystem/rooted-read-write-scope.test.ts#withRootedReadWriteScope`，持门检查抛错时不会执行操作 |
| `E-LOCK-03` | A → G | 放开门 | Alpha 放开门锁，仍持有范围锁。新请求能过门，已有工作也能继续。 | `tests/foundation/filesystem/rooted-read-write-scope.test.ts#withRootedReadWriteScope`，检查旧操作继续运行 |
| `E-LOCK-04` | M → G | 独占门 | 维护拿到独占门锁。从这一刻起，新请求进不来，Alpha 仍能继续。 | `tests/foundation/filesystem/rooted-read-write-scope.test.ts#withRootedReadWriteScope`，验证独占者等待范围锁时挡住后来者 |
| `E-LOCK-05` | M → S | 等待独占 | 维护通过门内检查，等待独占范围锁。只要还有一个共享者在里面，维护就不能开始。 | `tests/foundation/filesystem/rooted-read-write-scope.test.ts#withRootedReadWriteScope`，检查独占者不能抢入 |
| `E-LOCK-06` | B → G | 等待进入 | Beta 和 Alpha 请求同一种共享访问。此时门已被维护独占，Beta 只能在门外等。 | `tests/foundation/filesystem/rooted-read-write-scope.test.ts#withRootedReadWriteScope`，验证新共享者不越过维护 |
| `E-LOCK-07` | A → S | 释放共享范围 | 图中 Alpha 是最后一个退出的共享者。它放开范围锁，维护才有机会取得独占权。 | `tests/foundation/filesystem/rooted-read-write-scope.test.ts#withRootedReadWriteScope`，旧共享者退出后独占者才进入 |
| `E-LOCK-08` | S → M | 取得独占范围 | 门和范围都由维护独占，维护回调现在开始执行。 | `tests/foundation/filesystem/rooted-read-write-scope.test.ts#withRootedReadWriteScope`，验证独占期间其他操作不能进入 |
| `E-LOCK-09` | M → S | 先放范围 | 维护回调结束，先释放范围锁。此时门仍关闭，Beta 还进不来。 | `tests/foundation/filesystem/rooted-read-write-scope.test.ts#withRootedReadWriteScope`，回调抛错后仍可进入 |
| `E-LOCK-10` | M → G | 再放门 | 维护释放门锁。排在门外的操作现在可以重新申请。 | `tests/foundation/filesystem/rooted-read-write-scope.test.ts#withRootedReadWriteScope`，后续操作可进入 |
| `E-LOCK-11` | G → B | 允许继续 | Beta 取得共享门锁。它还要通过门内检查、拿到共享范围锁才能工作。 | `tests/foundation/filesystem/rooted-read-write-scope.test.ts#withRootedReadWriteScope`，复核等待者的先后次序 |

## 换一个条件，谁能继续

| 对照情境 | 已知事实 | 可以确定什么 | 继续查证 |
| --- | --- | --- | --- |
| 门还没关 | Alpha 已经放开门。维护尚未取得门锁，Beta 此刻拿到共享门锁。 | **Beta 也能进入。** 通过门内检查并拿到共享范围后，两项普通操作可以并行。提出维护请求本身还挡不住后来者。 | [共享者怎样放门](read-write-admission.md#E-LOCK-03) |
| 门已关 | 维护已独占门，Alpha 还持有共享范围。Beta 此时才到。 | **Alpha 继续，另外两方都等。** 维护等 Alpha 释放范围，Beta 等维护释放门。 | [两处等待](read-write-admission.md#E-LOCK-06) |
| 还有人没退出 | 两个共享者已在工作。维护独占门后，其中一个共享者退出。 | **维护仍在等。** 测试中直到第二个共享者也退出，才依次观察到维护和后到者进入。 | [最后一个共享者退出](read-write-admission.md#E-LOCK-07) |
| 维护等超时 | 维护已经取得门锁，在等待范围锁时用完了两次申请共用的时间。 | **维护没有执行。** 它放开门，旧操作继续。工作区把这次超时报告为可重试的并发冲突。 | [申请失败的清理](read-write-admission.md#E-0204-02) · [工作区如何处理](../11-kernel/workspace-operation-scope.md) |

## 出错后，还需要清理什么

- **还没开始操作**　持门检查失败或等待范围被取消时，已经拿到的门锁会释放。两次申请共用同一个截止时刻。
- **已经开始操作**　回调返回或抛出异常都会进入释放逻辑。共享者早已放门，独占者最后放门。
- **进程被终止**　内核关闭文件描述符，空锁文件仍可留在原处。若中断时正在发布文件，内容是否已经写入由[文件发布与恢复](file-publication-and-recovery.md)另行判定。

## 每次申请锁时的复核

```mermaid
flowchart TB
  accTitle: 从门锁和范围锁的申请到节点复核
  accDescr: 每次申请都计算剩余时间，取得文件锁后再复验节点。
    S["两锁准入"]
    A["按截止时刻计算"]
    L["取得文件锁"]
    H["节点复验"]
  S -->|"E-0204-01 申请门或范围"| A
  A -->|"E-0204-02 调用锁原语"| L
  L -->|"E-0204-03 复核"| H
```

### 本图术语说明

**节点复验**要确认刚打开的文件仍是当前路径指向的那个文件。如果等待期间路径已换到另一个节点，代码会关掉旧句柄并重试。两次申请都从同一个截止时刻扣除已花的时间。

| 节点 | 文件与符号 | 图中含义 | 输入、输出与效果 |
| --- | --- | --- | --- |
| S | `src/foundation/filesystem/rooted-read-write-scope.ts#withRootedReadWriteScope` | 两锁准入 | 接收门与范围路径，持锁执行操作 |
| A | `src/foundation/filesystem/rooted-read-write-scope.ts#acquireWithin` | 按截止时刻计算 | 将同一截止时刻换算为剩余毫秒 |
| L | `src/foundation/filesystem/kernel-file-lock.ts#acquireKernelFileLock` | 取得文件锁 | 持有文件描述符，释放时关闭 |
| H | `src/foundation/filesystem/kernel-file-lock.ts#admitHeldHandle` | 节点复验 | 比较已开文件与当前路径并探测锁行为 |

### 逐边证据

| 编号 | 起点 → 终点 | 关系 | 代码依据 | 测试与断言 |
| --- | --- | --- | --- | --- |
| `E-0204-01` | S → A | 申请门或范围 | 持门运行 beforeEnter，抛错就放门，不进操作 | `tests/foundation/filesystem/rooted-read-write-scope.test.ts#withRootedReadWriteScope`，验证共享并存、写者挡住新读者、超时及准入异常 |
| `E-0204-02` | A → L | 调用锁原语 | 两把锁使用同一模式，取得范围失败也释放门 | 间接覆盖：`tests/foundation/filesystem/rooted-read-write-scope.test.ts#withRootedReadWriteScope`，验证共享并存、写者挡住新读者、超时及准入异常 |
| `E-0204-03` | L → H | 复核 | 经 acquireLease 和 acquire 比对节点，旧节点被换走时关掉重试 | 间接覆盖：`tests/foundation/filesystem/kernel-file-lock.test.ts#withKernelFileLock`，通过同一锁原语检查强制退出与等待时换节点 |

## 把两把锁放回实际调用

追加命令在 `src/application/command/demand-append-tool.ts#defineDemandAppendTool` 选择共享范围。`src/kernel/command-shell.ts#runCommandShell` 对纯读和维护模式直接执行各自的入口。维护服务在应用运行时恢复计划时，才为该操作明确申请独占范围，见 `src/capabilities/workspace/maintain-workspace.ts#applyMaintenancePlan`。

[工作区范围](../11-kernel/workspace-operation-scope.md)把门和范围分别命名为 `operation-gate` 和 `operation-scope`。超时与不安全锁文件的不同结果见 `tests/kernel/workspace-operation-scope.test.ts#withWorkspaceOperationScope`。路径合同 `src/contracts/schemas/foundation/portable-resource-path.schema.json` 只约束根内逻辑路径的写法。

锁的打开标志由 `src/foundation/node/advisory-lock-flags.ts#advisoryLockFlagsOrNull` 提供，在 macOS 上分别用 O_SHLOCK 与 O_EXLOCK。其他平台没有对应取值，锁原语报告 unsupported。

[图谱目录](../README.md) · [本专题](./README.md) · [准入与发布的直接依赖](./file-dependencies.md) · [一次原子文件写入](./runtime-call-flow.md)
