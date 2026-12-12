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
sourcePaths: ["src/capabilities/endpoint/service.ts", "src/workspace/host-runtime/wakeflow-window-locator-store.ts", "src/workspace/window-runtime/wakeflow-window-host-binding-store.ts"]
schemaPaths: ["src/contracts/schemas/entrypoints/wakeflow-window-host-binding-registration-request.schema.json", "src/contracts/schemas/workspace/window-host-binding.schema.json", "src/contracts/schemas/entrypoints/wakeflow-window-host-binding-registration-result.schema.json"]
testPaths: ["tests/capabilities/endpoint/service.test.ts"]
refreshTriggers: []
sourceFingerprint: "sha256:aee42431e957bf2e83048549559d3724887fde916f5217685d43190cfe97ee1f"
---

# 为什么锁外读到空闲仍会被拒

两个窗口在锁外都未看到句柄持有者，进入绑定锁后仍需重新确认。

```mermaid
flowchart TB
  accTitle: 为什么锁外读到空闲仍会被拒
  accDescr: 两个窗口在锁外都未看到句柄持有者，进入绑定锁后仍需重新确认。
    B["绑定事务"]
    S["绑定存储"]
    C["复验"]
    M["写分派"]
    F["传输定位"]
    P["[视图]窗口状态"]
  B -->|"E-1203-01 进入"| S
  S -->|"E-1203-02 回调复验"| C
  C -->|"E-1203-03 通过后写"| M
  M -->|"E-1203-04 写后定位"| F
  M -->|"E-1203-05 写后投影"| P
```

### 本图术语说明

比较并交换简称 CAS。replace 携带原绑定标识与摘要，任一不同报 binding-drift。两个登记争用同一句柄时，后进入者可见 handle-conflict。

| 节点 | 文件与符号 | 图中含义 | 输入、输出与效果 |
| --- | --- | --- | --- |
| B | `src/capabilities/endpoint/service.ts#mutateBinding` | 绑定事务 | 锁内复验并更新定位与投影 |
| S | `src/workspace/window-runtime/wakeflow-window-host-binding-store.ts#withWakeflowWindowHostBindingStore` | 绑定存储 | 在专锁下交付已读取的绑定 |
| C | `src/capabilities/endpoint/service.ts#assertUnchangedUnderLock` | 复验 | 取当前绑定、声明与占用状态 |
| M | `src/capabilities/endpoint/service.ts#applyMutation` | 写分派 | 区分登记、换绑、移位和退役 |
| F | `src/capabilities/endpoint/service.ts#refreshLocator` | 传输定位 | 更新或移除当前定位 |
| P | `src/capabilities/endpoint/service.ts#refreshProjection` | 【视图】窗口状态 | 刷新已登记或未登记文档 |

### 逐边证据

| 编号 | 起点 → 终点 | 关系 | 代码依据 | 测试与断言 |
| --- | --- | --- | --- | --- |
| `E-1203-01` | B → S | 进入 | 在存储回调中取得锁内清单 | 间接覆盖：`tests/capabilities/endpoint/service.test.ts#WINDOW_BINDING_TOOL`，以登记入口验证绑定更换、并发句柄冲突和定位变更 |
| `E-1203-02` | S → C | 回调复验 | mutateBinding 回调核对原状态与句柄当前所有者 | 间接覆盖：`tests/capabilities/endpoint/service.test.ts#WINDOW_BINDING_TOOL`，以登记入口验证绑定更换、并发句柄冲突和定位变更 |
| `E-1203-03` | C → M | 通过后写 | 存储回调仅在预期匹配时调用 applyMutation | 间接覆盖：`tests/capabilities/endpoint/service.test.ts#WINDOW_BINDING_TOOL`，以登记入口验证绑定更换、并发句柄冲突和定位变更 |
| `E-1203-04` | M → F | 写后定位 | 用操作回执里的绑定刷新传输定位 | 间接覆盖：`tests/capabilities/endpoint/service.test.ts#WINDOW_BINDING_TOOL`，以登记入口验证绑定更换、并发句柄冲突和定位变更 |
| `E-1203-05` | M → P | 写后投影 | 用同一绑定刷新窗口文档 | 间接覆盖：`tests/capabilities/endpoint/service.test.ts#WINDOW_BINDING_TOOL`，以登记入口验证绑定更换、并发句柄冲突和定位变更 |

## 合同定位

- `src/contracts/schemas/entrypoints/wakeflow-window-host-binding-registration-request.schema.json`
- `src/contracts/schemas/workspace/window-host-binding.schema.json`
- `src/contracts/schemas/entrypoints/wakeflow-window-host-binding-registration-result.schema.json`

[图谱目录](../README.md) · [本专题](./README.md) · [绑定写者与窗口判断的导入](./file-dependencies.md)
