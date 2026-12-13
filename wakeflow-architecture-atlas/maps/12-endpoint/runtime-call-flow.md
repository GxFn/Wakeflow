---
diagramId: "ts-12-runtime-call-flow"
viewType: "call-flow"
truthKind: "current-code"
reviewDepth: "L4"
verifiedAt: "2026-12-12"
baselineCommit: "095d1466"
audience: ["maintainer"]
documentationOwner: "Wakeflow Architecture Atlas"
generatedBy: "mixed"
testEvidence: "anchored"
sourcePaths: ["src/capabilities/endpoint/decide.ts", "src/capabilities/endpoint/service.ts", "src/workspace/host-runtime/wakeflow-window-locator-store.ts", "src/workspace/window-runtime/wakeflow-window-host-binding-store.ts"]
schemaPaths: ["src/contracts/schemas/entrypoints/wakeflow-window-host-binding-registration-request.schema.json", "src/contracts/schemas/entrypoints/wakeflow-window-host-binding-registration-result.schema.json", "src/contracts/schemas/workspace/window-host-binding.schema.json"]
testPaths: ["tests/capabilities/endpoint/service.test.ts"]
refreshTriggers: []
sourceFingerprint: "sha256:64917f78511051fe98c4deff4d58850feae3850fb29cf424a85cadfce8886dbf"
---

# 为什么锁外读到空闲仍会被拒

两个窗口在锁外都未看到句柄持有者，进入绑定锁后仍需重新确认。

```mermaid
flowchart LR
  accTitle: 为什么锁外读到空闲仍会被拒
  accDescr: 两个窗口在锁外都未看到句柄持有者，进入绑定锁后仍需重新确认。
    B["绑定事务"]
    S["绑定存储"]
    C["复验绑定与声明"]
    H["检查跨窗口占用"]
    M["写分派"]
    F["传输定位"]
    P["[视图]窗口状态"]
  B -->|"E-1203-01 进入"| S
  S -->|"E-1203-02 回调复验"| C
  S -->|"E-1203-03 回调分派"| M
  S -->|"E-1203-04 回调更新定位"| F
  S -->|"E-1203-05 回调刷新投影"| P
  S -->|"E-1203-06 回调复核占用"| H
```

### 本图术语说明

S 表示存储函数持锁执行 `mutateBinding` 传入的回调。几条出边的调用方是这个回调。执行顺序是复验绑定与声明、检查跨窗口占用、分派操作、更新定位、刷新投影。移位时 `applyMutation` 返回原绑定，位置变化由随后的定位更新完成。

比较并交换简称 CAS。replace 携带原绑定标识与摘要，任一不同报 binding-drift。两个登记争用同一句柄时，后进入者可见 handle-conflict。

| 节点 | 文件与符号 | 图中含义 | 输入、输出与效果 |
| --- | --- | --- | --- |
| B | `src/capabilities/endpoint/service.ts#mutateBinding` | 绑定事务 | 锁内复验并更新定位与投影 |
| S | `src/workspace/window-runtime/wakeflow-window-host-binding-store.ts#withWakeflowWindowHostBindingStore` | 绑定存储 | 在专锁下交付已读取的绑定 |
| C | `src/capabilities/endpoint/service.ts#assertUnchangedUnderLock` | 复验绑定与声明 | 比较锁外与锁内的摘要 |
| H | `src/capabilities/endpoint/service.ts#assertHandleUnclaimedUnderLock` | 检查跨窗口占用 | 用锁内清单重新计算句柄所有者 |
| M | `src/capabilities/endpoint/service.ts#applyMutation` | 写分派 | 区分登记、换绑、移位和退役 |
| F | `src/capabilities/endpoint/service.ts#refreshLocator` | 传输定位 | 更新或移除当前定位 |
| P | `src/capabilities/endpoint/service.ts#refreshProjection` | 【视图】窗口状态 | 刷新已登记或未登记文档 |

### 逐边证据

| 编号 | 起点 → 终点 | 关系 | 代码依据 | 测试与断言 |
| --- | --- | --- | --- | --- |
| `E-1203-01` | B → S | 进入 | 在存储回调中取得锁内清单 | 间接覆盖：`tests/capabilities/endpoint/service.test.ts#WINDOW_BINDING_TOOL`，以登记入口验证绑定更换、并发句柄冲突和定位变更 |
| `E-1203-02` | S → C | 回调复验 | 先比较绑定摘要，换绑与退役还要重读工作声明 | 间接覆盖：`tests/capabilities/endpoint/service.test.ts#WINDOW_BINDING_TOOL`，以登记入口验证绑定更换、并发句柄冲突和定位变更 |
| `E-1203-03` | S → M | 回调分派 | 存储回调仅在预期匹配时调用 applyMutation | 间接覆盖：`tests/capabilities/endpoint/service.test.ts#WINDOW_BINDING_TOOL`，以登记入口验证绑定更换、并发句柄冲突和定位变更 |
| `E-1203-04` | S → F | 回调更新定位 | 用操作回执里的绑定刷新传输定位 | 间接覆盖：`tests/capabilities/endpoint/service.test.ts#WINDOW_BINDING_TOOL`，以登记入口验证绑定更换、并发句柄冲突和定位变更 |
| `E-1203-05` | S → P | 回调刷新投影 | 用同一绑定刷新窗口文档 | 间接覆盖：`tests/capabilities/endpoint/service.test.ts#WINDOW_BINDING_TOOL`，以登记入口验证绑定更换、并发句柄冲突和定位变更 |
| `E-1203-06` | S → H | 回调复核占用 | 除退役外，按锁内清单核对相同句柄是否已归另一窗口 | 间接覆盖：`tests/capabilities/endpoint/service.test.ts#WINDOW_BINDING_TOOL`，两个窗口交错登记，后进锁者被拒且清单仍可读 |

## 三种不同的冲突

| 比较 | 失败结果 |
| --- | --- |
| 换绑请求给出的旧绑定身份或摘要与加载时不符 | `binding-drift` |
| 进入锁后绑定摘要已变，或换绑、退役时工作声明摘要已变 | 可重试的并发冲突 `binding-changed` 或 `claim-changed` |
| 锁内清单显示别的窗口已持有本次句柄 | `handle-conflict` |

表中范围限于登记、换绑、移位和退役的绑定写入路径。`inspect` 走读取分支，`release-claim` 另走声明释放分支。见 `src/capabilities/endpoint/service.ts#executeOperation` 与 `src/capabilities/endpoint/decide.ts#rejectForeignHandleOwner`。

## 合同定位

- `src/contracts/schemas/entrypoints/wakeflow-window-host-binding-registration-request.schema.json`
- `src/contracts/schemas/workspace/window-host-binding.schema.json`
- `src/contracts/schemas/entrypoints/wakeflow-window-host-binding-registration-result.schema.json`

[图谱目录](../README.md) · [本专题](./README.md) · [绑定写者与窗口判断的导入](./file-dependencies.md)
