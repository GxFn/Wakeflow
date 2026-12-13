---
diagramId: "ts-16-runtime-evidence"
viewType: "authority"
truthKind: "current-code"
reviewDepth: "L1"
verifiedAt: "2026-12-12"
baselineCommit: "095d1466"
audience: ["maintainer"]
documentationOwner: "Wakeflow Architecture Atlas"
generatedBy: "mixed"
testEvidence: "anchored"
sourcePaths: ["src/application/observation/window-runtime.ts", "src/capabilities/observation/decide.ts", "src/capabilities/observation/service.ts"]
schemaPaths: ["src/contracts/schemas/entrypoints/wakeflow-status-result.schema.json", "src/contracts/schemas/entrypoints/wakeflow-verify-result.schema.json"]
testPaths: ["tests/capabilities/observation/decide.test.ts", "tests/capabilities/observation/service.test.ts"]
refreshTriggers: []
sourceFingerprint: "sha256:e22ec040d54b44e008f1a2162380329f07513de92ad27a25f83f56f9c93ea83e"
---

# 哪个进程的版本过旧

服务清单比较与窗口启动记录回答两个问题，相同摘要不能证明窗口已重载。

```mermaid
flowchart TB
  accTitle: 哪个进程的版本过旧
  accDescr: 服务清单比较与窗口启动记录回答两个问题，相同摘要不能证明窗口已重载。
    S["状态"]
    M["进程读取"]
    R["服务身份"]
    W["窗口输入"]
    J["窗口结论"]
  S -->|"E-1605-01 读取"| M
  M -->|"E-1605-02 比较"| R
  S -->|"E-1605-03 窗口读取"| W
  W -->|"E-1605-04 判断"| J
```

### 本图术语说明

支持该判断时，启动版本较低为 stale，较高为 unverified。其余情况仅在能比对且摘要不同时确认过期。对端宿主仍可按版本判旧，但没有对端磁盘摘要可作比较。Codex 的窗口画像不启用这项判断。窗口结论里没有 current。

| 节点 | 文件与符号 | 图中含义 | 输入、输出与效果 |
| --- | --- | --- | --- |
| S | `src/capabilities/observation/service.ts#assembleStatus` | 状态 | 组合动作、域摘要、指定路线或归档 |
| M | `src/capabilities/observation/service.ts#readRuntime` | 进程读取 | 取得加载清单、磁盘清单和启动版本 |
| R | `src/capabilities/observation/decide.ts#deriveServerRuntime` | 服务身份 | 返回 unknown、superseded、changed、same |
| W | `src/capabilities/observation/service.ts#windowRuntimeOf` | 窗口输入 | 选择本宿主可用的版本及观察器摘要 |
| J | `src/application/observation/window-runtime.ts#deriveWindowRuntime` | 窗口结论 | 返回 unregistered、stale 或 unverified |

### 逐边证据

| 编号 | 起点 → 终点 | 关系 | 代码依据 | 测试与断言 |
| --- | --- | --- | --- | --- |
| `E-1605-01` | S → M | 读取 | 收集服务运行时身份 | 间接覆盖：`tests/capabilities/observation/service.test.ts#STATUS_TOOL`，经状态工具验证域不可用、摘要档和归档回读 |
| `E-1605-02` | M → R | 比较 | 清单缺失先报 unknown，有更高启动版本时 superseded，否则比较清单 | `tests/capabilities/observation/decide.test.ts#deriveServerRuntime`，对比清单消失、更高版本与同路径替换 |
| `E-1605-03` | S → W | 窗口读取 | 由 windowViews 取绑定与会话启动事实 | 间接覆盖：`tests/capabilities/observation/service.test.ts#STATUS_TOOL`，经状态工具验证域不可用、摘要档和归档回读 |
| `E-1605-04` | W → J | 判断 | 未绑定且可观察为 unregistered，已绑定要看宿主是否支持按摘要判断 | `tests/capabilities/observation/decide.test.ts#deriveWindowRuntime`，验证启动版本先后、跨宿主和相同摘要 |

另一个门 artifact-older-than-stream 比较服务版本与流或维护意图里的写者版本。已经看到更高版本会失败，不需要用会话版本替代写者证据。

## 合同定位

- `src/contracts/schemas/entrypoints/wakeflow-status-result.schema.json`
- `src/contracts/schemas/entrypoints/wakeflow-verify-result.schema.json`

[图谱目录](../README.md) · [本专题](./README.md) · [读工具与共享观察的导入](./file-dependencies.md) · [核验汇总的分母](./runtime-call-flow.md)
