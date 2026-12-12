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
sourcePaths: ["src/foundation/filesystem/kernel-file-lock.ts", "src/foundation/filesystem/rooted-read-write-scope.ts", "src/foundation/node/advisory-lock-flags.ts", "src/kernel/workspace-operation-scope.ts"]
schemaPaths: ["src/contracts/schemas/foundation/portable-resource-path.schema.json"]
testPaths: ["tests/foundation/filesystem/kernel-file-lock.test.ts", "tests/foundation/filesystem/rooted-read-write-scope.test.ts"]
refreshTriggers: []
sourceFingerprint: "sha256:5945bcc70efbe7526e51563e86233fabe9606c0f9a2861befe563717214c2720"
---

# 为什么等候中的写者能挡住新读者

如果只等工作区里一个操作都没有，新请求可以不断加入。两把锁分开后，维护能先关上入口，再等里面的人做完。下面比较一个已进入的操作、一个维护请求和一个后来者。

```mermaid
sequenceDiagram
  accTitle: 维护怎样挡住后来者
  accDescr: 先到的共享操作仍在运行，维护独占门锁后阻止新共享者，直至维护退出。
  participant A as 已进入的操作
  participant G as 门锁
  participant S as 范围锁
  participant M as 维护操作
  participant B as 后到的操作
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

图中假定三个操作都没有超时，且门内检查都通过。关键在第三步，先到者放开门后仍可继续持有范围。维护必须先取得门的独占权，才会把新请求挡在外面。

| 节点 | 文件与符号 | 图中含义 | 输入、输出与效果 |
| --- | --- | --- | --- |
| A | `src/foundation/filesystem/rooted-read-write-scope.ts#withRootedReadWriteScope` | 已进入的操作 | 以共享模式先占门再占范围 |
| G | `src/foundation/filesystem/rooted-read-write-scope.ts#acquireWithin` | 门锁 | 控制入口，两次申请共用等待期限 |
| S | `src/foundation/filesystem/kernel-file-lock.ts#acquireKernelFileLock` | 范围锁 | 共享可同时持有，独占需等现有持有者退出 |
| M | `src/kernel/workspace-operation-scope.ts#withWorkspaceOperationScope` | 维护操作 | 以独占模式取得整个范围 |
| B | `src/foundation/filesystem/rooted-read-write-scope.ts#withRootedReadWriteScope` | 后到的操作 | 无法越过已经独占的门 |

### 逐边证据

| 编号 | 起点 → 终点 | 关系 | 代码依据 | 测试与断言 |
| --- | --- | --- | --- | --- |
| `E-LOCK-01` | A → G | 共享进入 | 两个共享者可以同时通过门 | `tests/foundation/filesystem/rooted-read-write-scope.test.ts#withRootedReadWriteScope`，检查共享并存 |
| `E-LOCK-02` | A → S | 取得共享范围 | 门内检查通过后取得范围 | `tests/foundation/filesystem/rooted-read-write-scope.test.ts#withRootedReadWriteScope`，持门检查抛错时不会执行操作 |
| `E-LOCK-03` | A → G | 放开门 | 共享范围还在，门已可由别人独占 | `tests/foundation/filesystem/rooted-read-write-scope.test.ts#withRootedReadWriteScope`，检查旧操作继续运行 |
| `E-LOCK-04` | M → G | 独占门 | 维护开始阻止新的进入 | `tests/foundation/filesystem/rooted-read-write-scope.test.ts#withRootedReadWriteScope`，验证独占者等待范围锁时挡住后来者 |
| `E-LOCK-05` | M → S | 等待独占 | 旧共享者尚未释放 | `tests/foundation/filesystem/rooted-read-write-scope.test.ts#withRootedReadWriteScope`，检查独占者不能抢入 |
| `E-LOCK-06` | B → G | 等待进入 | 门被维护持有 | `tests/foundation/filesystem/rooted-read-write-scope.test.ts#withRootedReadWriteScope`，验证新共享者不越过维护 |
| `E-LOCK-07` | A → S | 释放共享范围 | 旧操作结束 | `tests/foundation/filesystem/rooted-read-write-scope.test.ts#withRootedReadWriteScope`，旧共享者退出后独占者才进入 |
| `E-LOCK-08` | S → M | 取得独占范围 | 开始执行维护回调 | `tests/foundation/filesystem/rooted-read-write-scope.test.ts#withRootedReadWriteScope`，验证独占期间其他操作不能进入 |
| `E-LOCK-09` | M → S | 先放范围 | finally先释放范围 | `tests/foundation/filesystem/rooted-read-write-scope.test.ts#withRootedReadWriteScope`，回调抛错后仍可进入 |
| `E-LOCK-10` | M → G | 再放门 | 维护的独占期结束 | `tests/foundation/filesystem/rooted-read-write-scope.test.ts#withRootedReadWriteScope`，后续操作可进入 |
| `E-LOCK-11` | G → B | 允许继续 | 后到者仍须完成自己的门内检查与范围申请 | `tests/foundation/filesystem/rooted-read-write-scope.test.ts#withRootedReadWriteScope`，复核等待者的先后次序 |

## 超时、取消和崩溃

门内检查失败时放开门。第二把锁等到超时也会放开第一把。程序正常结束时依次释放范围和门。进程被终止时，内核会关闭描述符，磁盘上还留着锁文件并不表示有人持锁。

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

门控制新进入者，范围锁覆盖操作。共享者拿到范围后提前放门，独占者留到 finally。进程退出后空锁文件仍在，持有关系随描述符消失。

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

## 合同定位

- `src/contracts/schemas/foundation/portable-resource-path.schema.json`

锁的打开标志由 `src/foundation/node/advisory-lock-flags.ts#advisoryLockFlagsOrNull` 提供，在 macOS 上分别用 O_SHLOCK 与 O_EXLOCK。其他平台没有对应取值，锁原语报告 unsupported。

[图谱目录](../README.md) · [本专题](./README.md) · [准入与发布的直接依赖](./file-dependencies.md) · [一次原子文件写入](./runtime-call-flow.md)
