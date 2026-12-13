---
diagramId: "ts-03-operation-scope-and-config-baseline"
viewType: "recovery"
truthKind: "current-code"
reviewDepth: "L4"
verifiedAt: "2026-12-12"
baselineCommit: "095d1466"
audience: ["maintainer"]
documentationOwner: "Wakeflow Architecture Atlas"
generatedBy: "mixed"
testEvidence: "anchored"
sourcePaths: ["src/configuration/wakeflow-config-authority-replacement.ts", "src/workspace/maintenance/wakeflow-static-materialization-step-executor.ts", "src/workspace/managed-integration/wakeflow-managed-text-history.ts", "src/workspace/managed-integration/wakeflow-program-instruction-inspection.ts"]
schemaPaths: ["src/contracts/schemas/entrypoints/wakeflow-maintenance-public-request.schema.json", "src/contracts/schemas/workspace/maintenance-execution-intent.schema.json", "src/contracts/schemas/configuration/wakeflow-config.schema.json"]
testPaths: ["tests/configuration/wakeflow-config-authority-replacement.test.ts", "tests/workspace/maintenance/wakeflow-maintenance-execution-transaction.test.ts", "tests/workspace/managed-integration/wakeflow-managed-text-history.test.ts"]
refreshTriggers: []
sourceFingerprint: "sha256:dc2e96e8b2b384df18b856bd6d462aaa8d7bfa5862802cd6cdb403067ba291ff"
---

# 配置替换的比较基线

执行器区分首次发布与重配置。替换者在锁内复读当前配置，按来源身份和目标字节决定写入或重放。

```mermaid
flowchart TB
  accTitle: 配置替换的比较基线
  accDescr: 执行器区分首次发布与重配置。
    S["共享执行器"]
    C["配置步骤"]
    B["替换入口"]
    D["比较配置"]
    W["提交字节"]
  S -->|"E-0304-01 分派"| C
  C -->|"E-0304-02 请求替换"| B
  B -->|"E-0304-03 持锁比较"| D
  D -->|"E-0304-04 替换"| W
```

### 本图术语说明

配置 v2 保存拓扑、Pod、存储和宿主设置。实际绑定另存。受管正文也有独立的比较基线，不能从配置摘要推得正文当前。

| 节点 | 文件与符号 | 图中含义 | 输入、输出与效果 |
| --- | --- | --- | --- |
| S | `src/workspace/maintenance/wakeflow-static-materialization-step-executor.ts#executeWakeflowStaticMaterializationStep` | 共享执行器 | 以步骤和预览定位资源 |
| C | `src/workspace/maintenance/wakeflow-static-materialization-step-executor.ts#executeConfig` | 配置步骤 | 初发与替换走不同写入者 |
| B | `src/configuration/wakeflow-config-authority-replacement.ts#replaceWakeflowConfigAuthority` | 替换入口 | 在工作区专锁内先处理遗留暂存 |
| D | `src/configuration/wakeflow-config-authority-replacement.ts#replaceUnderLock` | 比较配置 | 拒绝旧源漂移，已达期望时可重放 |
| W | `src/configuration/wakeflow-config-authority-replacement.ts#replaceCurrentBytes` | 提交字节 | 调用原子替换，随后由上层读回 |

### 逐边证据

| 编号 | 起点 → 终点 | 关系 | 代码依据 | 测试与断言 |
| --- | --- | --- | --- | --- |
| `E-0304-01` | S → C | 分派 | 共享步骤按操作种类进入配置处理 | 间接覆盖：`tests/workspace/maintenance/wakeflow-maintenance-execution-transaction.test.ts#executeWakeflowMaintenanceExecutionTransaction`，核对门内漂移拒绝、全部步骤执行与意图退休 |
| `E-0304-02` | C → B | 请求替换 | 已有配置时传入期望来源与期望配置 | 间接覆盖：`tests/workspace/maintenance/wakeflow-maintenance-execution-transaction.test.ts#executeWakeflowMaintenanceExecutionTransaction`，核对门内漂移拒绝、全部步骤执行与意图退休 |
| `E-0304-03` | B → D | 持锁比较 | 锁内结算写者暂存，重验根、程序身份及来源 | `tests/configuration/wakeflow-config-authority-replacement.test.ts#replaceWakeflowConfigAuthority`，核对旧请求重放、跨根与身份变更拒绝及并发串行 |
| `E-0304-04` | D → W | 替换 | 当前未达目标且比较通过时写入，随后重新读取校验 | 间接覆盖：`tests/configuration/wakeflow-config-authority-replacement.test.ts#replaceWakeflowConfigAuthority`，核对旧请求重放、跨根与身份变更拒绝及并发串行 |

指令检查器以当前正文及 `src/workspace/managed-integration/wakeflow-managed-text-history.ts#historicalWakeflowManagedTextTargets` 重算出的旧正文识别可管理版本。

`tests/workspace/managed-integration/wakeflow-managed-text-history.test.ts#historicalWakeflowManagedTextTargets` 对照历史表的顺序、去重与所有者，另以黄金摘要固定五类渲染。

## 合同定位

- `src/contracts/schemas/entrypoints/wakeflow-maintenance-public-request.schema.json`
- `src/contracts/schemas/workspace/maintenance-execution-intent.schema.json`
- `src/contracts/schemas/configuration/wakeflow-config.schema.json`

[图谱目录](../README.md) · [本专题](./README.md) · [共享维护交易的依赖](./file-dependencies.md) · [应用中断后的第一步](./runtime-call-flow.md)
