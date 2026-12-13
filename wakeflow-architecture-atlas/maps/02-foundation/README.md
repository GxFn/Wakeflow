---
diagramId: "ts-02-readme"
viewType: "vertical-slice"
truthKind: "current-code"
reviewDepth: "L2"
verifiedAt: "2026-12-12"
baselineCommit: "095d1466"
audience: ["reader", "maintainer"]
documentationOwner: "Wakeflow Architecture Atlas"
generatedBy: "mixed"
testEvidence: "anchored"
sourcePaths: ["src/foundation/filesystem/durable-atomic-file-write.ts", "src/foundation/filesystem/durable-directory-tree-publication.ts", "src/foundation/filesystem/kernel-file-lock.ts", "src/foundation/filesystem/rooted-read-write-scope.ts", "src/foundation/filesystem/stable-file-read.ts", "src/kernel/command-shell.ts", "src/kernel/workspace-operation-scope.ts"]
schemaPaths: ["src/contracts/schemas/foundation/portable-resource-path.schema.json"]
testPaths: ["tests/foundation/filesystem/rooted-read-write-scope.test.ts", "tests/kernel/workspace-operation-scope.test.ts"]
refreshTriggers: []
sourceFingerprint: "sha256:0daf4c9a514f3f90c4e6f010b5c032c7678ab9c795d9c829ed3667266fc45c04"
---

# 多个窗口同时工作，维护怎么安全进入

设想一次普通操作还在写记录，维护请求要切换配置，另一个窗口又来写新记录。**维护要等正在进行的操作结束，同时要能挡住后来者。** Wakeflow 给这两个问题各用一把锁。

| 锁 | 它管什么 | 什么时候释放 |
| --- | --- | --- |
| 门锁 `gate` | 谁还能开始进入 | 普通共享操作拿到范围锁后即释放。维护独占时一直持有 |
| 范围锁 `scope` | 哪些操作还在执行 | 回调结束或抛错时释放 |

两次拿锁共用同一个截止时刻。第一步已经花掉的时间不会在第二步重新获得。这里说的普通操作指使用共享范围的调用；纯读取工具另走[命令外壳的读取路径](../11-kernel/README.md)。

## 一次进入实际调用了哪些代码

下图追踪函数分工。[两锁时序](read-write-admission.md)用 Alpha 和 Beta 的到达顺序解释维护为什么能先关门再等人退出。

```mermaid
flowchart TB
  accTitle: 多个窗口同时工作，维护怎么安全进入
  accDescr: 工作区给出两条锁路径和同一段等待预算，准入后才执行传入的操作。
  subgraph G0["① 请求进入"]
    W["工作区操作"]
    S["依次申请两把锁"]
  end
  subgraph G1["② 计算等待时间"]
    A["剩余等待时间"]
  end
  subgraph G2["③ 持有文件锁"]
    L["持锁的文件句柄"]
  end
  W -->|"E-0201-01 选择锁模式"| S
  S -->|"E-0201-02 两次计算剩余时间"| A
  A -->|"E-0201-03 取得文件锁"| L
```

### 本图术语说明

**共享**允许多项普通操作同时在场，**独占**要求其他操作已经退出。锁由打开的文件句柄持有。代码把管理句柄及其释放方法的对象称为租约。

| 节点 | 文件与符号 | 图中含义 | 输入、输出与效果 |
| --- | --- | --- | --- |
| W | `src/kernel/workspace-operation-scope.ts#withWorkspaceOperationScope` | 工作区操作 | 为未借用的操作选取共享或独占范围 |
| S | `src/foundation/filesystem/rooted-read-write-scope.ts#withRootedReadWriteScope` | 依次申请两把锁 | 接收门与范围路径，持锁执行操作 |
| A | `src/foundation/filesystem/rooted-read-write-scope.ts#acquireWithin` | 剩余等待时间 | 将同一截止时刻换算为剩余毫秒 |
| L | `src/foundation/filesystem/kernel-file-lock.ts#acquireKernelFileLock` | 持锁的文件句柄 | 持有文件描述符，释放时关闭 |

### 逐边证据

| 编号 | 起点 → 终点 | 关系 | 代码依据 | 测试与断言 |
| --- | --- | --- | --- | --- |
| `E-0201-01` | W → S | 选择锁模式 | 未借用上层作用域时传入路径与准入前检查 | `tests/kernel/workspace-operation-scope.test.ts#withWorkspaceOperationScope`，观察维护占位、范围超时与嵌套限制 |
| `E-0201-02` | S → A | 两次计算剩余时间 | 两次传入同一单调截止时刻 | `tests/foundation/filesystem/rooted-read-write-scope.test.ts#withRootedReadWriteScope`，验证共享并存、写者挡住新读者、超时及准入异常 |
| `E-0201-03` | A → L | 取得文件锁 | 剩余时间取整到毫秒，期限届满报 timeout | 间接覆盖：`tests/foundation/filesystem/rooted-read-write-scope.test.ts#withRootedReadWriteScope`，验证共享并存、写者挡住新读者、超时及准入异常 |

共享或独占限定协作访问。文件暂存恢复看链接事实，树退休看精确成员，均由调用者提供目标范围。

## 合同定位

- `src/contracts/schemas/foundation/portable-resource-path.schema.json`

## 拿到锁之后，文件如何保持完整

| 遇到的情况 | 由什么判断结果 |
| --- | --- |
| 读文件时恰好有人替换它 | [稳定读取](runtime-call-flow.md)核对打开前、读取后和路径上的节点。指定旧节点时不换一份新内容来应答 |
| 两个创建请求碰到同名文件 | [硬链接创建](file-publication-and-recovery.md)不覆盖已存在的目标。替换另有旧节点与摘要检查 |
| 有多个文件必须一起出现 | [整树发布](tree-publication-and-recovery.md)先检查目录清单，再移动目录并复查 |

锁控制合作方何时进入。提交点回答写入是否已发生。进程退出会释放内核锁，但留下的暂存文件要靠内容和链接关系另行判定。

[图谱目录](../README.md) · [准入与发布的直接依赖](./file-dependencies.md) · [一次原子文件写入](./runtime-call-flow.md) · [维护在等谁，后来者又在等谁](./read-write-admission.md) · [硬链接创建与残留分类](./file-publication-and-recovery.md) · [整树发布与精确退休](./tree-publication-and-recovery.md) · [配置与工作区](../03-configuration-workspace/README.md) · [事件与权威](../04-governance-event-sourcing/README.md) · [内核与命令](../11-kernel/README.md)
