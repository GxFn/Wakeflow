# 每一页的证据范围

本次核验以 `095d1466` 的源码为准。下表按页给出文件、合同和聚焦断言的定位。具体符号与调用关系见各图下的节点表和边表。表内没有单列 Schema 的页面只讨论机制、投影或独立维护记录。通配触发路径用于漂移检查，不能推断其命中的文件都已逐行审阅。测试只读，没有把历史执行移作本轮回执。

[交付说明](handoff.md) · [进度台账](ledger.md) · [全部图](../../maps/01-diagram-review-ledger.md) · [原始静态引用](import-graph.json) · [库存](source-inventory.json)

## 01 九层与组合根

### [九层中的公共工具入口](../../maps/01-overall-architecture/README.md)

- 源码　`src/capabilities/tasking/tool.ts`、`src/contracts/vocabulary/wakeflow-role-tool-access.ts`、`src/entrypoints/claude-code-wakeflow-mcp.ts`、`src/entrypoints/codex-wakeflow-mcp.ts`、`src/entrypoints/wakeflow-public-mcp-catalog.ts`、`src/entrypoints/wakeflow-public-mcp-server.ts`、`src/entrypoints/wakeflow-public-mcp-tool.ts`、`src/workspace/host/wakeflow-host.ts`、`tooling/architecture/layer-map.cjs`
- Schema　`src/contracts/schemas/entrypoints/wakeflow-target-task-planning-request.schema.json`、`src/contracts/schemas/entrypoints/wakeflow-target-task-planning-result.schema.json`
- 断言定位　`tests/entrypoints/wakeflow-public-mcp-catalog-binding.test.ts#registerWakeflowPublicMcpCatalog`、`tests/entrypoints/wakeflow-public-mcp-catalog.test.ts#WAKEFLOW_PUBLIC_TOOLS`、`tests/entrypoints/wakeflow-public-mcp-catalog.test.ts#createClaudeCodeWakeflowMcpServer`、`tests/entrypoints/wakeflow-public-mcp-catalog.test.ts#createCodexWakeflowMcpServer`
- 其他触发输入　`.dependency-cruiser.cjs`、`src/contracts/vocabulary/wakeflow-tool-names.ts`、`tooling/architecture/layer-map.cjs`

### [从组合根到追加外壳的导入](../../maps/01-overall-architecture/file-dependencies.md)

- 源码　`src/application/command/demand-append-tool.ts`、`src/capabilities/delivery/service.ts`、`src/capabilities/delivery/tool.ts`、`src/capabilities/tasking/tool.ts`、`src/configuration/wakeflow-config.ts`、`src/contracts/identity/wakeflow-durable-id.ts`、`src/entrypoints/claude-code-wakeflow-mcp.ts`、`src/entrypoints/codex-wakeflow-mcp.ts`、`src/entrypoints/wakeflow-public-mcp-catalog.ts`、`src/entrypoints/wakeflow-public-mcp-server.ts`、`src/entrypoints/wakeflow-public-mcp-tool.ts`、`src/foundation/identity/uuid-v4.ts`、`src/governance/demand/demand-append.ts`、`src/hosts/claude-code/claude-code-host.ts`、`src/kernel/command-shell.ts`、`src/kernel/error.ts`、`src/workspace/host/wakeflow-host.ts`、`src/workspace/host/wakeflow-window-route.ts`
- Schema　`src/contracts/schemas/configuration/wakeflow-config.schema.json`、`src/contracts/schemas/entrypoints/wakeflow-target-task-planning-request.schema.json`、`src/contracts/schemas/entrypoints/wakeflow-target-task-planning-result.schema.json`、`src/contracts/schemas/foundation/uuid-v4.schema.json`、`src/contracts/schemas/identity/wakeflow-durable-id-kind.schema.json`
- 断言定位　`tests/capabilities/delivery/service.test.ts#prepareFixtureDelivery`、`tests/capabilities/endpoint/service.test.ts#WINDOW_BINDING_TOOL`、`tests/capabilities/tasking/service.test.ts#planFixtureTargetTask`、`tests/contracts/identity/wakeflow-durable-id.test.ts#parseWakeflowDurableIdOfKind`、`tests/entrypoints/wakeflow-public-mcp-catalog-binding.test.ts#registerWakeflowPublicMcpCatalog`、`tests/entrypoints/wakeflow-public-mcp-catalog.test.ts#WAKEFLOW_PUBLIC_TOOLS`、`tests/entrypoints/wakeflow-public-mcp-catalog.test.ts#createClaudeCodeWakeflowMcpServer`、`tests/entrypoints/wakeflow-public-mcp-catalog.test.ts#createCodexWakeflowMcpServer`
- 其他触发输入　`.dependency-cruiser.cjs`、`src/contracts/vocabulary/wakeflow-tool-names.ts`、`tooling/architecture/layer-map.cjs`

### [公共工具的合同与证据](../../maps/01-overall-architecture/review-evidence.md)

- 源码　`src/capabilities/delivery/contract.ts`、`src/capabilities/demand/contract.ts`、`src/capabilities/demand/lifecycle.ts`、`src/capabilities/demand/service.ts`、`src/capabilities/endpoint/contract.ts`、`src/capabilities/endpoint/service.ts`、`src/capabilities/evidence/contract.ts`、`src/capabilities/evidence/service.ts`、`src/capabilities/observation/contract.ts`、`src/capabilities/pod/contract.ts`、`src/capabilities/requirement/contract.ts`、`src/capabilities/result-review/contract.ts`、`src/capabilities/tasking/contract.ts`、`src/capabilities/tasking/tool.ts`、`src/capabilities/workspace/contract.ts`、`src/contracts/vocabulary/wakeflow-tool-names.ts`、`src/entrypoints/wakeflow-public-mcp-catalog.ts`、`src/entrypoints/wakeflow-public-mcp-follow-up.ts`、`src/entrypoints/wakeflow-public-mcp-quick-demand-contract.ts`、`src/entrypoints/wakeflow-public-mcp-tool.ts`
- Schema　`src/contracts/schemas/entrypoints/wakeflow-board-inspection-request.schema.json`、`src/contracts/schemas/entrypoints/wakeflow-board-inspection-result.schema.json`、`src/contracts/schemas/entrypoints/wakeflow-demand-cancellation-request.schema.json`、`src/contracts/schemas/entrypoints/wakeflow-demand-cancellation-result.schema.json`、`src/contracts/schemas/entrypoints/wakeflow-demand-completion-request.schema.json`、`src/contracts/schemas/entrypoints/wakeflow-demand-completion-result.schema.json`、`src/contracts/schemas/entrypoints/wakeflow-demand-continuation-request.schema.json`、`src/contracts/schemas/entrypoints/wakeflow-demand-continuation-result.schema.json`、`src/contracts/schemas/entrypoints/wakeflow-demand-publication-request.schema.json`、`src/contracts/schemas/entrypoints/wakeflow-demand-publication-result.schema.json`、`src/contracts/schemas/entrypoints/wakeflow-implementation-review-decision-request.schema.json`、`src/contracts/schemas/entrypoints/wakeflow-implementation-review-decision-result.schema.json`、`src/contracts/schemas/entrypoints/wakeflow-maintenance-public-request.schema.json`、`src/contracts/schemas/entrypoints/wakeflow-maintenance-public-result.schema.json`、`src/contracts/schemas/entrypoints/wakeflow-pod-request.schema.json`、`src/contracts/schemas/entrypoints/wakeflow-pod-result.schema.json`、`src/contracts/schemas/entrypoints/wakeflow-prepare-delivery-request.schema.json`、`src/contracts/schemas/entrypoints/wakeflow-prepare-delivery-result.schema.json`、`src/contracts/schemas/entrypoints/wakeflow-quick-demand-request.schema.json`、`src/contracts/schemas/entrypoints/wakeflow-quick-demand-result.schema.json`、`src/contracts/schemas/entrypoints/wakeflow-rearm-delivery-request.schema.json`、`src/contracts/schemas/entrypoints/wakeflow-rearm-delivery-result.schema.json`、`src/contracts/schemas/entrypoints/wakeflow-record-delivery-outcome-request.schema.json`、`src/contracts/schemas/entrypoints/wakeflow-record-delivery-outcome-result.schema.json`、`src/contracts/schemas/entrypoints/wakeflow-record-evidence-request.schema.json`、`src/contracts/schemas/entrypoints/wakeflow-record-evidence-result.schema.json`、`src/contracts/schemas/entrypoints/wakeflow-requirement-publication-request.schema.json`、`src/contracts/schemas/entrypoints/wakeflow-requirement-publication-result.schema.json`、`src/contracts/schemas/entrypoints/wakeflow-status-request.schema.json`、`src/contracts/schemas/entrypoints/wakeflow-status-result.schema.json`、`src/contracts/schemas/entrypoints/wakeflow-target-result-import-request.schema.json`、`src/contracts/schemas/entrypoints/wakeflow-target-result-import-result.schema.json`、`src/contracts/schemas/entrypoints/wakeflow-target-result-review-inspection-request.schema.json`、`src/contracts/schemas/entrypoints/wakeflow-target-result-review-inspection-result.schema.json`、`src/contracts/schemas/entrypoints/wakeflow-target-task-planning-request.schema.json`、`src/contracts/schemas/entrypoints/wakeflow-target-task-planning-result.schema.json`、`src/contracts/schemas/entrypoints/wakeflow-test-review-decision-request.schema.json`、`src/contracts/schemas/entrypoints/wakeflow-test-review-decision-result.schema.json`、`src/contracts/schemas/entrypoints/wakeflow-verify-request.schema.json`、`src/contracts/schemas/entrypoints/wakeflow-verify-result.schema.json`、`src/contracts/schemas/entrypoints/wakeflow-window-host-binding-registration-request.schema.json`、`src/contracts/schemas/entrypoints/wakeflow-window-host-binding-registration-result.schema.json`
- 断言定位　`tests/capabilities/demand/service.test.ts#COMPLETE_DEMAND_TOOL`、`tests/capabilities/tasking/service.test.ts#planFixtureTargetTask`、`tests/entrypoints/wakeflow-public-mcp-catalog-binding.test.ts#registerWakeflowPublicMcpCatalog`、`tests/entrypoints/wakeflow-public-mcp-catalog.test.ts#WAKEFLOW_PUBLIC_TOOLS`
- 其他触发输入　`.dependency-cruiser.cjs`、`src/contracts/vocabulary/wakeflow-tool-names.ts`、`tooling/architecture/layer-map.cjs`

### [目录注册与调用回调](../../maps/01-overall-architecture/runtime-call-flow.md)

- 源码　`src/entrypoints/wakeflow-caller-role-gate.ts`、`src/entrypoints/wakeflow-public-mcp-server.ts`、`src/entrypoints/wakeflow-public-mcp-tool.ts`、`src/entrypoints/wakeflow-tool-usage-record.ts`、`src/kernel/tool-registry.ts`
- Schema　`src/contracts/schemas/entrypoints/wakeflow-target-task-planning-request.schema.json`、`src/contracts/schemas/entrypoints/wakeflow-target-task-planning-result.schema.json`
- 断言定位　`tests/entrypoints/wakeflow-public-mcp-catalog-binding.test.ts#registerWakeflowPublicMcpCatalog`、`tests/entrypoints/wakeflow-public-mcp-catalog.test.ts#WAKEFLOW_PUBLIC_TOOLS`、`tests/entrypoints/wakeflow-public-mcp-request-admission.test.ts#schemaRefusal`、`tests/entrypoints/wakeflow-public-mcp-usage.test.ts#usageLines`
- 其他触发输入　`.dependency-cruiser.cjs`、`src/contracts/vocabulary/wakeflow-tool-names.ts`、`tooling/architecture/layer-map.cjs`

## 02 基础原语

### [根内资源如何进入操作范围](../../maps/02-foundation/README.md)

- 源码　`src/foundation/filesystem/kernel-file-lock.ts`、`src/foundation/filesystem/rooted-read-write-scope.ts`、`src/kernel/workspace-operation-scope.ts`
- Schema　`src/contracts/schemas/foundation/portable-resource-path.schema.json`
- 断言定位　`tests/foundation/filesystem/rooted-read-write-scope.test.ts#withRootedReadWriteScope`、`tests/kernel/workspace-operation-scope.test.ts#withWorkspaceOperationScope`

### [准入与发布的直接依赖](../../maps/02-foundation/file-dependencies.md)

- 源码　`src/foundation/filesystem/directory-tree-candidate-inspection.ts`、`src/foundation/filesystem/durable-atomic-file-stage-io.ts`、`src/foundation/filesystem/durable-atomic-file-stage-recovery.ts`、`src/foundation/filesystem/durable-atomic-file-target-io.ts`、`src/foundation/filesystem/durable-atomic-file-write.ts`、`src/foundation/filesystem/durable-directory-tree-publication.ts`、`src/foundation/filesystem/durable-resource-rename.ts`、`src/foundation/filesystem/kernel-file-lock.ts`、`src/foundation/filesystem/rooted-read-write-scope.ts`
- Schema　`src/contracts/schemas/foundation/portable-resource-path.schema.json`
- 断言定位　`tests/foundation/filesystem/durable-atomic-file-stage-recovery.test.ts#recoverDurableAtomicFileStagesForTargets`、`tests/foundation/filesystem/durable-atomic-file-write.test.ts#createFileAtomically`、`tests/foundation/filesystem/durable-atomic-file-write.test.ts#replaceFileAtomically`、`tests/foundation/filesystem/durable-directory-tree-publication.test.ts#publishDirectoryTreeCandidateDurably`、`tests/foundation/filesystem/rooted-read-write-scope.test.ts#withRootedReadWriteScope`

### [硬链接创建与残留分类](../../maps/02-foundation/file-publication-and-recovery.md)

- 源码　`src/foundation/filesystem/durable-atomic-file-stage-io.ts`、`src/foundation/filesystem/durable-atomic-file-stage-recovery.ts`、`src/foundation/filesystem/durable-atomic-file-write.ts`
- Schema　`src/contracts/schemas/foundation/portable-resource-path.schema.json`
- 断言定位　`tests/foundation/filesystem/durable-atomic-file-stage-recovery.test.ts#recoverDurableAtomicFileStagesForTargets`

### [为什么等候中的写者能挡住新读者](../../maps/02-foundation/read-write-admission.md)

- 源码　`src/foundation/filesystem/kernel-file-lock.ts`、`src/foundation/filesystem/rooted-read-write-scope.ts`、`src/foundation/node/advisory-lock-flags.ts`
- Schema　`src/contracts/schemas/foundation/portable-resource-path.schema.json`
- 断言定位　`tests/foundation/filesystem/kernel-file-lock.test.ts#withKernelFileLock`、`tests/foundation/filesystem/rooted-read-write-scope.test.ts#withRootedReadWriteScope`

### [一次原子文件写入](../../maps/02-foundation/runtime-call-flow.md)

- 源码　`src/foundation/filesystem/durable-atomic-file-stage-io.ts`、`src/foundation/filesystem/durable-atomic-file-target-io.ts`、`src/foundation/filesystem/durable-atomic-file-write.ts`、`src/foundation/filesystem/stable-file-read.ts`
- Schema　`src/contracts/schemas/foundation/portable-resource-path.schema.json`
- 断言定位　`tests/foundation/filesystem/durable-atomic-file-write.test.ts#createFileAtomically`、`tests/foundation/filesystem/durable-atomic-file-write.test.ts#replaceFileAtomically`、`tests/foundation/filesystem/stable-file-read.test.ts#readStableFile`

### [整树发布与精确退休](../../maps/02-foundation/tree-publication-and-recovery.md)

- 源码　`src/foundation/filesystem/directory-tree-candidate-inspection.ts`、`src/foundation/filesystem/durable-directory-tree-candidate-retirement.ts`、`src/foundation/filesystem/durable-directory-tree-publication.ts`、`src/foundation/filesystem/durable-resource-rename.ts`
- Schema　`src/contracts/schemas/foundation/portable-resource-path.schema.json`
- 断言定位　`tests/foundation/filesystem/durable-directory-tree-candidate-retirement.test.ts#settleDirectoryTreeCandidateRetirement`、`tests/foundation/filesystem/durable-directory-tree-publication.test.ts#publishDirectoryTreeCandidateDurably`

## 03 配置与工作区

### [工作区维护从哪里恢复](../../maps/03-configuration-workspace/README.md)

- 源码　`src/capabilities/workspace/maintain-workspace.ts`、`src/configuration/wakeflow-config-authority-retirement.ts`、`src/workspace/maintenance/wakeflow-maintenance-execution-intent-store.ts`、`src/workspace/maintenance/wakeflow-maintenance-execution-preview.ts`、`src/workspace/maintenance/wakeflow-maintenance-execution-transaction.ts`、`src/workspace/maintenance/wakeflow-maintenance-gate-residue.ts`、`src/workspace/maintenance/wakeflow-static-materialization-step-executor.ts`
- Schema　`src/contracts/schemas/configuration/wakeflow-config.schema.json`、`src/contracts/schemas/entrypoints/wakeflow-maintenance-public-request.schema.json`、`src/contracts/schemas/workspace/maintenance-execution-intent.schema.json`
- 断言定位　`tests/capabilities/workspace/detach-repository.test.ts#MAINTAIN_WORKSPACE_TOOL`、`tests/capabilities/workspace/detach-workspace.test.ts#MAINTAIN_WORKSPACE_TOOL`、`tests/capabilities/workspace/maintain-workspace-preview-exits.test.ts#previewWakeflowMaintenanceExecution`、`tests/capabilities/workspace/maintain-workspace-transport-switch.test.ts#desktopConfig`、`tests/capabilities/workspace/maintain-workspace.test.ts#MAINTAIN_WORKSPACE_TOOL`、`tests/capabilities/workspace/maintenance-crash-recovery.load.test.ts#closeOut`、`tests/workspace/maintenance/wakeflow-maintenance-execution-transaction.test.ts#executeWakeflowMaintenanceExecutionTransaction`、`tests/workspace/maintenance/wakeflow-maintenance-execution-transaction.test.ts#recoverWakeflowMaintenanceExecutionTransaction`

### [共享维护事务的依赖](../../maps/03-configuration-workspace/file-dependencies.md)

- 源码　`src/capabilities/workspace/maintain-workspace.ts`、`src/configuration/wakeflow-config-authority-replacement.ts`、`src/workspace/maintenance/wakeflow-maintenance-execution-intent-store.ts`、`src/workspace/maintenance/wakeflow-maintenance-execution-preview.ts`、`src/workspace/maintenance/wakeflow-maintenance-execution-transaction.ts`、`src/workspace/maintenance/wakeflow-static-materialization-step-executor.ts`
- Schema　`src/contracts/schemas/configuration/wakeflow-config.schema.json`、`src/contracts/schemas/entrypoints/wakeflow-maintenance-public-request.schema.json`、`src/contracts/schemas/workspace/maintenance-execution-intent.schema.json`
- 断言定位　`tests/capabilities/workspace/maintain-workspace-preview-exits.test.ts#previewWakeflowMaintenanceExecution`、`tests/capabilities/workspace/maintenance-crash-recovery.load.test.ts#closeOut`、`tests/configuration/wakeflow-config-authority-replacement.test.ts#replaceWakeflowConfigAuthority`、`tests/workspace/maintenance/wakeflow-maintenance-execution-transaction.test.ts#executeWakeflowMaintenanceExecutionTransaction`

### [配置替换的比较基线](../../maps/03-configuration-workspace/operation-scope-and-config-baseline.md)

- 源码　`src/configuration/wakeflow-config-authority-replacement.ts`、`src/workspace/maintenance/wakeflow-static-materialization-step-executor.ts`、`src/workspace/managed-integration/wakeflow-managed-text-history.ts`、`src/workspace/managed-integration/wakeflow-program-instruction-inspection.ts`
- Schema　`src/contracts/schemas/configuration/wakeflow-config.schema.json`、`src/contracts/schemas/entrypoints/wakeflow-maintenance-public-request.schema.json`、`src/contracts/schemas/workspace/maintenance-execution-intent.schema.json`
- 断言定位　`tests/configuration/wakeflow-config-authority-replacement.test.ts#replaceWakeflowConfigAuthority`、`tests/workspace/maintenance/wakeflow-maintenance-execution-transaction.test.ts#executeWakeflowMaintenanceExecutionTransaction`、`tests/workspace/managed-integration/wakeflow-managed-text-history.test.ts#historicalWakeflowManagedTextTargets`

### [应用中断后的第一步](../../maps/03-configuration-workspace/runtime-call-flow.md)

- 源码　`src/workspace/maintenance/wakeflow-maintenance-execution-intent-store.ts`、`src/workspace/maintenance/wakeflow-maintenance-execution-transaction.ts`
- Schema　`src/contracts/schemas/configuration/wakeflow-config.schema.json`、`src/contracts/schemas/entrypoints/wakeflow-maintenance-public-request.schema.json`、`src/contracts/schemas/workspace/maintenance-execution-intent.schema.json`
- 断言定位　`tests/workspace/maintenance/wakeflow-maintenance-execution-transaction.test.ts#executeWakeflowMaintenanceExecutionTransaction`、`tests/workspace/maintenance/wakeflow-maintenance-execution-transaction.test.ts#recoverWakeflowMaintenanceExecutionTransaction`

## 04 事件与权威

### [首次发布以认领与根读回闭合](../../maps/04-governance-event-sourcing/README.md)

- 源码　`src/capabilities/demand/service.ts`、`src/governance/demand/publication/demand-active-guard.ts`、`src/governance/demand/publication/demand-event-sourcing-publication-package.ts`、`src/governance/demand/publication/demand-event-sourcing-publication-service.ts`、`src/governance/demand/publication/demand-event-sourcing-publication-stage.ts`
- Schema　`src/contracts/schemas/governance/board/requirement-claim-state.schema.json`、`src/contracts/schemas/governance/demand/demand-authority.schema.json`、`src/contracts/schemas/governance/demand/demand-event-sourcing-publication-transaction.schema.json`、`src/contracts/schemas/governance/demand/demand-identity.schema.json`
- 断言定位　`tests/capabilities/demand/creation-stage-residue.test.ts#CREATE_DEMAND_TOOL`、`tests/capabilities/requirement/service.test.ts#CREATE_DEMAND_TOOL`、`tests/governance/demand/demand-event-sourcing-publication-service.test.ts#publishDemandFromPackage`、`tests/governance/demand/demand-event-sourcing-publication-service.test.ts#recoverDemandPublication`

### [追加路径的直接依赖](../../maps/04-governance-event-sourcing/file-dependencies.md)

- 源码　`src/governance/demand/demand-append.ts`、`src/governance/demand/event-sourcing/demand-event-sourcing-command-handler.ts`、`src/governance/demand/event-sourcing/demand-event-sourcing-decider.ts`、`src/governance/demand/event-sourcing/demand-event-sourcing-repository.ts`、`src/governance/demand/event-sourcing/demand-event-stream-commit.ts`、`src/governance/demand/event-sourcing/demand-file-event-store.ts`
- Schema　`src/contracts/schemas/governance/demand/demand-event-sourcing-stored-event.schema.json`、`src/contracts/schemas/governance/demand/demand-event-stream-commit.schema.json`
- 断言定位　`tests/capabilities/tasking/service.test.ts#planFixtureTargetTask`、`tests/governance/demand/event-sourcing/demand-event-sourcing-snapshot-replay.test.ts#DemandEventSourcingRepository`

### [幂等查找先于新命令决策](../../maps/04-governance-event-sourcing/runtime-call-flow.md)

- 源码　`src/governance/demand/demand-append.ts`、`src/governance/demand/event-sourcing/demand-event-sourcing-command-handler.ts`、`src/governance/demand/event-sourcing/demand-event-sourcing-decider.ts`、`src/governance/demand/event-sourcing/demand-event-sourcing-event-version-codec.ts`、`src/governance/demand/event-sourcing/demand-event-sourcing-event.ts`、`src/governance/demand/event-sourcing/demand-event-sourcing-repository.ts`、`src/governance/demand/event-sourcing/demand-event-sourcing-upcaster.ts`、`src/governance/demand/event-sourcing/demand-event-stream-commit.ts`、`src/governance/demand/event-sourcing/demand-file-event-store.ts`
- Schema　`src/contracts/schemas/governance/demand/demand-event-sourcing-stored-event.schema.json`、`src/contracts/schemas/governance/demand/demand-event-stream-commit.schema.json`、`src/contracts/schemas/governance/demand/target-result-recorded-event-data-v1.schema.json`、`src/contracts/schemas/governance/demand/target-result-recorded-event-data-v2.schema.json`、`src/contracts/schemas/governance/result/implementation-target-result-report-v2.schema.json`、`src/contracts/schemas/governance/result/target-result-v2.schema.json`
- 断言定位　`tests/capabilities/tasking/service.test.ts#planFixtureTargetTask`、`tests/governance/demand/demand-file-event-store.test.ts#DemandFileEventStore`、`tests/governance/demand/event-sourcing/demand-event-sourcing-byte-pins.test.ts#decodeDemandEventSourcingPersistedEvent`、`tests/governance/demand/event-sourcing/demand-event-sourcing-golden-replay.test.ts#DemandEventSourcingRepository`

### [从可用快照恢复聚合](../../maps/04-governance-event-sourcing/state-and-recovery.md)

- 源码　`src/governance/demand/demand-append.ts`、`src/governance/demand/demand-interruption.ts`、`src/governance/demand/event-sourcing/demand-event-sourcing-repository.ts`、`src/governance/demand/event-sourcing/demand-event-stream-commit.ts`、`src/governance/demand/event-sourcing/demand-file-event-store.ts`
- Schema　`src/contracts/schemas/governance/demand/demand-event-sourcing-snapshot.schema.json`、`src/contracts/schemas/governance/demand/demand-event-stream-commit.schema.json`
- 断言定位　`tests/governance/demand/demand-append.test.ts#appendDemandCommand`、`tests/governance/demand/demand-file-event-store.test.ts#recoverAppendCandidates`、`tests/governance/demand/demand-interruption.test.ts#inspectDemandRecoveryRoute`、`tests/governance/demand/event-sourcing/demand-event-sourcing-golden-replay.test.ts#auditTargetResultHistory`、`tests/governance/demand/event-sourcing/demand-event-sourcing-snapshot-replay.test.ts#DemandEventSourcingRepository`、`tests/governance/demand/event-sourcing/demand-event-sourcing-snapshot-replay.test.ts#applyDemandEventStreamCommit`

## 05 任务规划

### [规划冻结的事实与可重建的文件](../../maps/05-tasking-slice/README.md)

- 源码　`src/application/command/demand-append-tool.ts`、`src/capabilities/tasking/service.ts`、`src/capabilities/tasking/tool.ts`、`src/governance/demand/task-package-projection-store.ts`
- Schema　`src/contracts/schemas/entrypoints/wakeflow-target-task-planning-request.schema.json`、`src/contracts/schemas/governance/demand/target-task-planned-event-data-v1.schema.json`、`src/contracts/schemas/governance/tasking/task-package.schema.json`
- 断言定位　`tests/capabilities/tasking/service.test.ts#TaskPackageProjectionStore`、`tests/capabilities/tasking/service.test.ts#planFixtureTargetTask`

### [任务规划与路线读取的依赖](../../maps/05-tasking-slice/file-dependencies.md)

- 源码　`src/capabilities/tasking/decide.ts`、`src/capabilities/tasking/service.ts`、`src/capabilities/tasking/tool.ts`、`src/governance/controller/demand-controller-route.ts`、`src/governance/demand/demand-planning-facts.ts`、`src/governance/demand/task-package-projection-store.ts`
- Schema　`src/contracts/schemas/entrypoints/wakeflow-target-task-planning-request.schema.json`、`src/contracts/schemas/governance/demand/target-task-planned-event-data-v1.schema.json`、`src/contracts/schemas/governance/tasking/task-package.schema.json`
- 断言定位　`tests/capabilities/tasking/decide.test.ts#derivePlanReview`、`tests/capabilities/tasking/service.test.ts#TaskPackageProjectionStore`、`tests/capabilities/tasking/service.test.ts#planFixtureTargetTask`、`tests/governance/controller/demand-controller-route-dependency-order.test.ts#readDemandControllerRoute`

### [缺口怎样进入下一步](../../maps/05-tasking-slice/planning-frontier.md)

- 源码　`src/governance/controller/demand-controller-route.ts`、`src/governance/demand/demand-planning-facts.ts`
- Schema　`src/contracts/schemas/entrypoints/wakeflow-status-result.schema.json`、`src/contracts/schemas/governance/tasking/task-package.schema.json`
- 断言定位　`tests/entrypoints/wakeflow-public-mcp-planning-gap.test.ts#callTool`、`tests/governance/controller/demand-controller-route-dependency-order.test.ts#readDemandControllerRoute`

### [两种任务包怎样准入](../../maps/05-tasking-slice/runtime-call-flow.md)

- 源码　`src/capabilities/tasking/decide.ts`、`src/capabilities/tasking/service.ts`
- Schema　`src/contracts/schemas/entrypoints/wakeflow-target-task-planning-request.schema.json`、`src/contracts/schemas/governance/demand/target-task-planned-event-data-v1.schema.json`、`src/contracts/schemas/governance/tasking/task-package.schema.json`
- 断言定位　`tests/capabilities/tasking/decide.test.ts#derivePlanReview`、`tests/capabilities/tasking/decide.test.ts#deriveTestPlanningBlockers`、`tests/capabilities/tasking/escalation-planning.test.ts#readDemandControllerRoute`、`tests/capabilities/tasking/service.test.ts#planFixtureTargetTask`

## 06 投递与落地

### [许可只在准备落账后交出](../../maps/06-implementation-delivery-review/README.md)

- 源码　`src/capabilities/delivery/decide.ts`、`src/capabilities/delivery/prompt.ts`、`src/capabilities/delivery/service.ts`、`src/governance/delivery/work-claims.ts`
- Schema　`src/contracts/schemas/entrypoints/wakeflow-prepare-delivery-result.schema.json`、`src/contracts/schemas/governance/delivery/delivery-envelope.schema.json`
- 断言定位　`tests/capabilities/delivery/claim-after-committed-outcome.test.ts#inspectWorkClaim`、`tests/capabilities/delivery/service.test.ts#prepareFixtureDelivery`
- 其他触发输入　`src/contracts/vocabulary/wakeflow-target-phases.ts`

### [签发和判定所用的直接依赖](../../maps/06-implementation-delivery-review/file-dependencies.md)

- 源码　`src/capabilities/delivery/decide.ts`、`src/capabilities/delivery/service.ts`、`src/governance/delivery/work-claims.ts`、`src/kernel/prompt-digest.ts`
- Schema　`src/contracts/schemas/governance/delivery/delivery-envelope.schema.json`、`src/contracts/schemas/governance/delivery/delivery-outcome.schema.json`、`src/contracts/schemas/governance/delivery/delivery-rearm.schema.json`
- 断言定位　`tests/capabilities/delivery/claim-after-committed-outcome.test.ts#inspectWorkClaim`、`tests/capabilities/delivery/decide.test.ts#deriveDeliveryDisposition`、`tests/capabilities/delivery/service.test.ts#recordFixtureDeliveryOutcome`
- 其他触发输入　`src/contracts/vocabulary/wakeflow-target-phases.ts`

### [谁证明消息已经落地](../../maps/06-implementation-delivery-review/runtime-call-flow.md)

- 源码　`src/capabilities/delivery/decide.ts`、`src/capabilities/delivery/service.ts`、`src/kernel/prompt-digest.ts`
- Schema　`src/contracts/schemas/governance/delivery/delivery-envelope.schema.json`、`src/contracts/schemas/governance/delivery/delivery-outcome.schema.json`、`src/contracts/schemas/governance/delivery/delivery-rearm.schema.json`
- 断言定位　`tests/capabilities/delivery/decide.test.ts#deriveDeliveryDisposition`、`tests/capabilities/delivery/outcome-race.test.ts#recordFixtureDeliveryOutcome`、`tests/capabilities/delivery/service.test.ts#recordFixtureDeliveryOutcome`
- 其他触发输入　`src/contracts/vocabulary/wakeflow-target-phases.ts`

### [发送前拒绝后的两条路径](../../maps/06-implementation-delivery-review/state-and-recovery.md)

- 源码　`src/capabilities/delivery/decide.ts`、`src/capabilities/delivery/service.ts`、`src/governance/delivery/delivery-outcome.ts`、`src/governance/delivery/delivery-rearm.ts`、`src/governance/demand/model/demand-aggregate-state-delivery.ts`、`src/governance/demand/model/demand-aggregate-state-result.ts`
- Schema　`src/contracts/schemas/governance/delivery/delivery-envelope.schema.json`、`src/contracts/schemas/governance/delivery/delivery-outcome.schema.json`、`src/contracts/schemas/governance/delivery/delivery-rearm.schema.json`、`src/contracts/schemas/governance/demand/delivery-outcome-recorded-event-data-v1.schema.json`、`src/contracts/schemas/governance/demand/delivery-rearmed-event-data-v1.schema.json`、`src/contracts/schemas/governance/demand/demand-aggregate-state.schema.json`、`src/contracts/schemas/governance/demand/target-result-recorded-event-data-v2.schema.json`
- 断言定位　`tests/capabilities/delivery/claim-after-committed-outcome.test.ts#inspectWorkClaim`、`tests/capabilities/delivery/decide.test.ts#deriveRearmBlockers`、`tests/capabilities/delivery/service.test.ts#recordFixtureDeliveryOutcome`、`tests/capabilities/result-review/completion-after-replace.test.ts#importFixtureImplementationResult`、`tests/capabilities/result-review/service-import-and-callback.test.ts#rearmCallback`、`tests/governance/demand/demand-aggregate-state.test.ts#rearmDeliveryInDemandAggregateState`、`tests/governance/demand/demand-aggregate-state.test.ts#recordDeliveryOutcomeInDemandAggregateState`、`tests/governance/demand/demand-aggregate-state.test.ts#recordTargetResultInDemandAggregateState`
- 其他触发输入　`src/contracts/vocabulary/wakeflow-target-phases.ts`

## 07 评审与生命周期

### [结果何时成为评审输入](../../maps/07-review-rework-completion/README.md)

- 源码　`src/capabilities/result-review/decide.ts`、`src/capabilities/result-review/service.ts`、`src/governance/demand/event-sourcing/demand-event-sourcing-decider.ts`
- Schema　`src/contracts/schemas/governance/demand/controller-target-review-decided-event-data-v1.schema.json`、`src/contracts/schemas/governance/demand/target-result-recorded-event-data-v2.schema.json`
- 断言定位　`tests/capabilities/result-review/completion-after-replace.test.ts#inspectFixtureReview`、`tests/capabilities/result-review/rework-brake.test.ts#decideFixtureImplementation`、`tests/capabilities/result-review/service-implementation-review-and-inspection.test.ts#inspectFixtureReview`、`tests/capabilities/result-review/service-import-and-callback.test.ts#importFixtureImplementationResult`

### [工作会话和控制会话证明不同事实](../../maps/07-review-rework-completion/callback-trust-and-review.md)

- 源码　`src/application/observation/target-completion-sessions.ts`、`src/capabilities/result-review/decide.ts`、`src/capabilities/result-review/service.ts`、`src/governance/result/target-result-callback.ts`、`src/kernel/prompt-digest.ts`
- Schema　`src/contracts/schemas/governance/demand/target-result-recorded-event-data-v2.schema.json`
- 断言定位　`tests/capabilities/result-review/completion-after-replace.test.ts#inspectFixtureReview`、`tests/capabilities/result-review/service-implementation-review-and-inspection.test.ts#inspectFixtureReview`

### [报告与收尾分别依赖什么](../../maps/07-review-rework-completion/file-dependencies.md)

- 源码　`src/capabilities/demand/archive.ts`、`src/capabilities/demand/lifecycle-journal.ts`、`src/capabilities/demand/lifecycle.ts`、`src/capabilities/result-review/decide.ts`、`src/capabilities/result-review/prompt.ts`、`src/capabilities/result-review/service.ts`、`src/governance/result/target-result-callback.ts`
- Schema　`src/contracts/schemas/governance/demand/target-result-recorded-event-data-v2.schema.json`、`src/contracts/schemas/governance/lifecycle/demand-lifecycle-journal.schema.json`
- 断言定位　`tests/capabilities/demand/lifecycle-journal-replay.test.ts#recoverCompletion`、`tests/capabilities/demand/lifecycle-journal-replay.test.ts#recoverContinuation`、`tests/capabilities/result-review/completion-after-replace.test.ts#inspectFixtureReview`、`tests/capabilities/result-review/service-implementation-review-and-inspection.test.ts#inspectFixtureReview`、`tests/capabilities/result-review/service-import-and-callback.test.ts#importFixtureImplementationResult`

### [从报告构造控制窗口回调](../../maps/07-review-rework-completion/runtime-call-flow.md)

- 源码　`src/capabilities/result-review/prompt.ts`、`src/capabilities/result-review/service.ts`、`src/governance/result/target-result-callback.ts`
- Schema　`src/contracts/schemas/entrypoints/wakeflow-target-result-import-result.schema.json`、`src/contracts/schemas/governance/demand/target-result-recorded-event-data-v2.schema.json`
- 断言定位　`tests/capabilities/result-review/service-import-and-callback.test.ts#importFixtureImplementationResult`

### [完成、取消和续接的持久边界](../../maps/07-review-rework-completion/state-and-recovery.md)

- 源码　`src/capabilities/demand/archive.ts`、`src/capabilities/demand/lifecycle-journal.ts`、`src/capabilities/demand/lifecycle.ts`、`src/capabilities/result-review/decide.ts`、`src/governance/demand/event-sourcing/demand-event-sourcing-decider.ts`、`src/governance/demand/model/demand-aggregate-state-delivery.ts`、`src/governance/demand/model/demand-aggregate-state-result.ts`、`src/governance/demand/model/demand-aggregate-state-review.ts`
- Schema　`src/contracts/schemas/entrypoints/wakeflow-demand-continuation-request.schema.json`、`src/contracts/schemas/governance/archive/demand-archive-manifest.schema.json`、`src/contracts/schemas/governance/demand/decision-recorded-event-data-v1.schema.json`、`src/contracts/schemas/governance/demand/demand-aggregate-state.schema.json`、`src/contracts/schemas/governance/demand/demand-continued-event-data-v1.schema.json`、`src/contracts/schemas/governance/lifecycle/demand-lifecycle-journal.schema.json`、`src/contracts/schemas/governance/review/controller-implementation-review-decision.schema.json`
- 断言定位　`tests/capabilities/demand/closing-after-continuation.test.ts#answer`、`tests/capabilities/demand/lifecycle-journal-replay.test.ts#recoverCompletion`、`tests/capabilities/demand/lifecycle-journal-replay.test.ts#recoverContinuation`、`tests/capabilities/result-review/rework-brake.test.ts#decideFixtureImplementation`、`tests/capabilities/result-review/service-implementation-review-and-inspection.test.ts#decideFixtureImplementation`、`tests/governance/demand/demand-aggregate-state.test.ts#prepareDeliveryInDemandAggregateState`

## 08 测试合同

### [一次测试由谁确定范围](../../maps/08-real-environment-testing/README.md)

- 源码　`src/capabilities/delivery/service.ts`、`src/governance/demand/demand-test-step-views.ts`、`src/governance/result/test-step-view.ts`、`src/governance/result/test-target-result.ts`、`src/governance/testing/test-execution-attempt.ts`
- Schema　`src/contracts/schemas/governance/result/test-target-result-report-v2.schema.json`、`src/contracts/schemas/governance/tasking/task-package.schema.json`、`src/contracts/schemas/governance/testing/test-execution-attempt.schema.json`
- 断言定位　`tests/capabilities/result-review/test-review-rerun-scope.test.ts#attemptRound`、`tests/capabilities/result-review/test-step-states-retest.test.ts#attemptRound`、`tests/governance/demand/demand-test-step-views.test.ts#demandTestStepViews`
- 其他触发输入　`src/contracts/vocabulary/test-step-vocabulary.ts`

### [工作集的三个读者](../../maps/08-real-environment-testing/file-dependencies.md)

- 源码　`src/capabilities/delivery/service.ts`、`src/capabilities/result-review/service.ts`、`src/governance/demand/demand-test-step-views.ts`、`src/governance/result/test-step-view.ts`、`src/governance/result/test-target-result.ts`
- Schema　`src/contracts/schemas/governance/result/test-target-result-report-v2.schema.json`、`src/contracts/schemas/governance/tasking/task-package.schema.json`、`src/contracts/schemas/governance/testing/test-execution-attempt.schema.json`
- 断言定位　`tests/capabilities/result-review/test-review-rerun-scope.test.ts#attemptRound`、`tests/capabilities/result-review/test-step-states-retest.test.ts#attemptRound`、`tests/governance/demand/demand-test-step-views.test.ts#demandTestStepViews`
- 其他触发输入　`src/contracts/vocabulary/test-step-vocabulary.ts`

### [测试决定如何使用全合同结论](../../maps/08-real-environment-testing/runtime-call-flow.md)

- 源码　`assets/agent-text/skills/wakeflow-test/SKILL.md`、`src/capabilities/result-review/decide.ts`、`src/governance/result/test-step-view.ts`、`src/governance/result/test-target-result-report.ts`
- Schema　`src/contracts/schemas/governance/result/test-target-result-report-v2.schema.json`、`src/contracts/schemas/governance/review/controller-test-review-decision.schema.json`、`src/contracts/schemas/governance/testing/test-execution-attempt.schema.json`
- 断言定位　`tests/capabilities/result-review/completion-redo.test.ts#decideTest`、`tests/capabilities/result-review/test-review-rerun-scope.test.ts#attemptRound`、`tests/capabilities/result-review/test-step-states-stop.test.ts#stoppedRun`、`tests/governance/result/test-target-result-report.test.ts#createTestTargetResultReport`
- 其他触发输入　`src/contracts/vocabulary/test-step-vocabulary.ts`

### [有效通过、失败和未决的来源](../../maps/08-real-environment-testing/step-working-set.md)

- 源码　`src/capabilities/result-review/service.ts`、`src/capabilities/tasking/service.ts`、`src/governance/demand/demand-test-step-views.ts`、`src/governance/demand/model/demand-aggregate-state-lifecycle.ts`、`src/governance/demand/model/demand-aggregate-state-review.ts`、`src/governance/result/test-step-view.ts`
- Schema　`src/contracts/schemas/governance/demand/decision-recorded-event-data-v1.schema.json`、`src/contracts/schemas/governance/demand/product-defect-remediation-authorized-event-data-v1.schema.json`、`src/contracts/schemas/governance/result/test-target-result-report-v2.schema.json`、`src/contracts/schemas/governance/review/controller-test-review-decision.schema.json`、`src/contracts/schemas/governance/tasking/task-package.schema.json`、`src/contracts/schemas/governance/testing/test-execution-attempt.schema.json`
- 断言定位　`tests/capabilities/result-review/service-test-contract-replacement.test.ts#TEST_REVIEW_DECISION_TOOL`、`tests/capabilities/result-review/service-test-contract-replacement.test.ts#planFixtureTestTask`、`tests/capabilities/result-review/service-test-review.test.ts#testDecision`、`tests/capabilities/result-review/test-step-states-retest.test.ts#planFixtureTestTask`、`tests/governance/demand/demand-test-step-views.test.ts#demandTestStepViews`、`tests/governance/result/test-step-view.test.ts#deriveStepViews`
- 其他触发输入　`src/contracts/vocabulary/test-step-vocabulary.ts`

## 09 公共入口与宿主

### [工作区如何选中一条宿主路线](../../maps/09-public-mcp-host-seams/README.md)

- 源码　`src/capabilities/endpoint/service.ts`、`src/hosts/claude-code/claude-code-host-data.ts`、`src/hosts/claude-code/claude-code-host.ts`、`src/hosts/claude-code/claude-code-window-transport-ports.ts`、`src/hosts/codex/codex-host-data.ts`、`src/hosts/codex/codex-host.ts`、`src/hosts/codex/codex-window-transport-port.ts`、`src/workspace/host/wakeflow-host.ts`
- Schema　`src/contracts/schemas/configuration/wakeflow-config.schema.json`、`src/contracts/schemas/entrypoints/wakeflow-window-host-binding-registration-request.schema.json`
- 断言定位　`tests/capabilities/endpoint/service.test.ts#WINDOW_BINDING_TOOL`、`tests/hosts/claude-code/claude-code-window-presence-steps.test.ts#claudeCodeDesktopWindowTransportPort`、`tests/hosts/claude-code/claude-code-window-presence-steps.test.ts#claudeCodeTmuxWindowTransportPort`、`tests/hosts/codex/codex-window-transport-port.test.ts#codexWindowTransportPort`
- 其他触发输入　`src/hosts/claude-code/wakeflow-workspace-host-resource-profile.ts`

### [端点、宿主与共享端口的引用](../../maps/09-public-mcp-host-seams/file-dependencies.md)

- 源码　`src/capabilities/endpoint/service.ts`、`src/hosts/claude-code/claude-code-host.ts`、`src/hosts/claude-code/claude-code-window-steps.ts`、`src/hosts/claude-code/claude-code-window-transport-ports.ts`、`src/hosts/codex/codex-host.ts`、`src/hosts/codex/codex-window-transport-port.ts`、`src/workspace/host-runtime/wakeflow-window-transport-port.ts`
- Schema　`src/contracts/schemas/configuration/wakeflow-config.schema.json`、`src/contracts/schemas/entrypoints/wakeflow-window-host-binding-registration-request.schema.json`
- 断言定位　`tests/capabilities/endpoint/service.test.ts#WINDOW_BINDING_TOOL`、`tests/hosts/claude-code/claude-code-window-presence-steps.test.ts#claudeCodeTmuxWindowTransportPort`、`tests/hosts/codex/codex-window-transport-port.test.ts#codexWindowTransportPort`
- 其他触发输入　`src/hosts/claude-code/wakeflow-workspace-host-resource-profile.ts`

### [会话观察写入哪个工作区](../../maps/09-public-mcp-host-seams/host-effect-handshake.md)

- 源码　`src/entrypoints/wakeflow-hook-observer.ts`、`src/entrypoints/wakeflow-hook-workspaces.ts`、`src/entrypoints/wakeflow-hook-write-guard.ts`、`src/kernel/hook-observations.ts`
- Schema　`src/contracts/schemas/workspace/window-host-binding.schema.json`
- 断言定位　`tests/entrypoints/wakeflow-hook-observer.test.ts#runWakeflowHookObserver`、`tests/entrypoints/wakeflow-hook-write-guard.test.ts#runWakeflowWriteGuard`
- 其他触发输入　`src/hosts/claude-code/wakeflow-workspace-host-resource-profile.ts`

### [项目线程与执行目录](../../maps/09-public-mcp-host-seams/project-chats-and-execution-roots.md)

- 源码　`src/hosts/codex/codex-host.ts`、`src/hosts/codex/codex-window-launch-instructions.ts`、`src/hosts/codex/codex-window-transport-port.ts`、`src/workspace/host/wakeflow-window-route.ts`
- Schema　`src/contracts/schemas/entrypoints/wakeflow-prepare-delivery-result.schema.json`、`src/contracts/schemas/workspace/window-host-binding.schema.json`
- 断言定位　`tests/entrypoints/wakeflow-caller-role-gate.test.ts#createWakeflowCallerRoleGate`、`tests/hosts/codex/codex-window-transport-port.test.ts#codexWindowTransportPort`
- 其他触发输入　`src/hosts/claude-code/wakeflow-workspace-host-resource-profile.ts`

### [启动列出工具与调用授权](../../maps/09-public-mcp-host-seams/runtime-call-flow.md)

- 源码　`src/contracts/vocabulary/wakeflow-role-tool-access.ts`、`src/entrypoints/wakeflow-caller-role-gate.ts`、`src/entrypoints/wakeflow-caller-window.ts`、`src/entrypoints/wakeflow-public-mcp-server.ts`、`src/entrypoints/wakeflow-public-mcp-tool.ts`
- Schema　`src/contracts/schemas/configuration/wakeflow-config.schema.json`
- 断言定位　`tests/entrypoints/wakeflow-caller-role-gate.test.ts#createWakeflowCallerRoleGate`、`tests/entrypoints/wakeflow-caller-role-gate.test.ts#resolveWakeflowListedRole`
- 其他触发输入　`src/hosts/claude-code/wakeflow-workspace-host-resource-profile.ts`

### [窗格与桌面怎样执行继续动作](../../maps/09-public-mcp-host-seams/window-transports.md)

- 源码　`src/hosts/claude-code/claude-code-desktop-session-classification.ts`、`src/hosts/claude-code/claude-code-host.ts`、`src/hosts/claude-code/claude-code-tmux-pane-classification.ts`、`src/hosts/claude-code/claude-code-window-steps.ts`、`src/hosts/claude-code/claude-code-window-transport-ports.ts`
- Schema　`src/contracts/schemas/configuration/wakeflow-config.schema.json`、`src/contracts/schemas/entrypoints/wakeflow-window-host-binding-registration-result.schema.json`
- 断言定位　`tests/hosts/claude-code/claude-code-window-presence-steps.test.ts#claudeCodeDesktopWindowTransportPort`、`tests/hosts/claude-code/claude-code-window-presence-steps.test.ts#claudeCodeTmuxWindowTransportPort`
- 其他触发输入　`src/hosts/claude-code/assets/desktop.mjs`、`src/hosts/claude-code/assets/tmux.mjs`、`src/hosts/claude-code/wakeflow-workspace-host-resource-profile.ts`

## 10 业务接力

### [一条实现需求怎样交回控制者](../../maps/10-end-to-end-business-flow/README.md)

- 源码　`src/capabilities/delivery/tool.ts`、`src/capabilities/demand/tool.ts`、`src/capabilities/requirement/tool.ts`、`src/capabilities/result-review/tool.ts`、`src/capabilities/tasking/tool.ts`
- Schema　`src/contracts/schemas/governance/delivery/delivery-outcome.schema.json`、`src/contracts/schemas/governance/demand/target-result-recorded-event-data-v2.schema.json`、`src/contracts/schemas/governance/ledger/requirement-record.schema.json`、`src/contracts/schemas/governance/lifecycle/demand-completion.schema.json`、`src/contracts/schemas/governance/tasking/task-package.schema.json`
- 断言定位　`tests/entrypoints/wakeflow-public-mcp-quick-demand.test.ts#quickDemand`、`tests/scenarios/wakeflow-scenario-acceptance.chain.ts#COMPLETE_DEMAND_CONTRACT`、`tests/scenarios/wakeflow-scenario-acceptance.chain.ts#CREATE_DEMAND_CONTRACT`、`tests/scenarios/wakeflow-scenario-acceptance.chain.ts#IMPLEMENTATION_REVIEW_DECISION_CONTRACT`、`tests/scenarios/wakeflow-scenario-acceptance.chain.ts#RECORD_DELIVERY_OUTCOME_CONTRACT`

### [快速需求直接复用的工具](../../maps/10-end-to-end-business-flow/file-dependencies.md)

- 源码　`src/capabilities/delivery/tool.ts`、`src/capabilities/demand/tool.ts`、`src/capabilities/requirement/tool.ts`、`src/capabilities/tasking/tool.ts`、`src/entrypoints/wakeflow-public-mcp-quick-demand.ts`
- Schema　`src/contracts/schemas/entrypoints/wakeflow-quick-demand-request.schema.json`、`src/contracts/schemas/entrypoints/wakeflow-quick-demand-result.schema.json`
- 断言定位　`tests/entrypoints/wakeflow-caller-pod-replay.test.ts#quickApply`、`tests/entrypoints/wakeflow-public-mcp-quick-demand.test.ts#quickDemand`

### [接受之后可以紧接哪一步](../../maps/10-end-to-end-business-flow/quick-and-follow-up.md)

- 源码　`src/capabilities/result-review/tool.ts`、`src/entrypoints/wakeflow-public-mcp-catalog.ts`、`src/entrypoints/wakeflow-public-mcp-follow-up.ts`
- Schema　`src/contracts/schemas/entrypoints/wakeflow-implementation-review-decision-request.schema.json`、`src/contracts/schemas/entrypoints/wakeflow-implementation-review-decision-result.schema.json`
- 断言定位　`tests/entrypoints/wakeflow-public-mcp-follow-up.test.ts#withFollowUp`

### [怎样读场景证据](../../maps/10-end-to-end-business-flow/review-evidence.md)

- 源码　`src/capabilities/delivery/tool.ts`、`src/capabilities/result-review/tool.ts`
- Schema　`src/contracts/schemas/entrypoints/wakeflow-record-delivery-outcome-request.schema.json`、`src/contracts/schemas/entrypoints/wakeflow-target-result-import-request.schema.json`
- 断言定位　`tests/scenarios/wakeflow-scenario-acceptance-claude-code-desktop.test.ts#registerScenarioAcceptance`、`tests/scenarios/wakeflow-scenario-acceptance.chain.ts#IMPLEMENTATION_REVIEW_DECISION_CONTRACT`、`tests/scenarios/wakeflow-scenario-acceptance.chain.ts#RECORD_DELIVERY_OUTCOME_CONTRACT`、`tests/scenarios/wakeflow-scenario-acceptance.chain.ts#runWakeflowHookObserver`

### [快速需求的四步调用](../../maps/10-end-to-end-business-flow/runtime-call-flow.md)

- 源码　`src/capabilities/delivery/tool.ts`、`src/capabilities/tasking/tool.ts`、`src/entrypoints/wakeflow-public-mcp-quick-demand.ts`
- Schema　`src/contracts/schemas/entrypoints/wakeflow-quick-demand-request.schema.json`、`src/contracts/schemas/entrypoints/wakeflow-quick-demand-result.schema.json`
- 断言定位　`tests/entrypoints/wakeflow-caller-pod-replay.test.ts#quickApply`、`tests/entrypoints/wakeflow-public-mcp-quick-demand.test.ts#quickDemand`

### [归档后如何再回到活动状态](../../maps/10-end-to-end-business-flow/state-and-recovery.md)

- 源码　`src/capabilities/demand/lifecycle.ts`、`src/governance/demand/model/demand-aggregate-state-lifecycle.ts`
- Schema　`src/contracts/schemas/governance/demand/demand-aggregate-state.schema.json`、`src/contracts/schemas/governance/demand/demand-continued-event-data-v1.schema.json`
- 断言定位　`tests/scenarios/wakeflow-scenario-acceptance.chain.ts#CANCEL_DEMAND_CONTRACT`、`tests/scenarios/wakeflow-scenario-acceptance.chain.ts#COMPLETE_DEMAND_CONTRACT`

## 11 内核与命令

### [内核如何执行发布命令](../../maps/11-kernel/README.md)

- 源码　`src/application/command/publication-tool.ts`、`src/kernel/command-shell.ts`、`src/kernel/public-request.ts`、`src/kernel/publication-transaction.ts`、`src/kernel/redaction.ts`、`src/kernel/workspace-operation-scope.ts`
- Schema　—
- 断言定位　`tests/kernel/command-shell.test.ts#runCommandShell`、`tests/kernel/publication-transaction.test.ts#runPublicationTransaction`、`tests/kernel/workspace-operation-scope.test.ts#withWorkspaceOperationScope`

### [外壳与作用域导入](../../maps/11-kernel/file-dependencies.md)

- 源码　`src/application/command/publication-tool.ts`、`src/foundation/filesystem/rooted-read-write-scope.ts`、`src/kernel/command-shell.ts`、`src/kernel/public-request.ts`、`src/kernel/publication-transaction.ts`、`src/kernel/redaction.ts`、`src/kernel/workspace-operation-scope.ts`
- Schema　—
- 断言定位　`tests/kernel/command-shell.test.ts#runCommandShell`、`tests/kernel/publication-transaction.test.ts#runPublicationTransaction`、`tests/kernel/workspace-operation-scope.test.ts#withWorkspaceOperationScope`

### [观察历史如何写入和读取](../../maps/11-kernel/hook-history.md)

- 源码　`src/kernel/hook-observations.ts`、`src/workspace/host/wakeflow-window-route.ts`
- Schema　—
- 断言定位　`tests/kernel/hook-observations.test.ts#readHostHookObservations`、`tests/kernel/hook-observations.test.ts#writeHostHookObservation`

### [凭证扫描怎样保留原文位置](../../maps/11-kernel/privacy-boundary.md)

- 源码　`src/capabilities/requirement/decide.ts`、`src/capabilities/result-review/decide.ts`、`src/governance/evidence-publication/managed-evidence-capture-planning-service.ts`、`src/kernel/privacy-scan.ts`、`src/kernel/redaction.ts`
- Schema　—
- 断言定位　`tests/kernel/privacy-scan.test.ts#scanPrivacyText`

### [异常怎样变成可返回的字段](../../maps/11-kernel/runtime-call-flow.md)

- 源码　`src/entrypoints/wakeflow-public-mcp-tool.ts`、`src/kernel/command-shell.ts`、`src/kernel/error.ts`、`src/kernel/incident.ts`
- Schema　—
- 断言定位　`tests/kernel/command-shell.test.ts#runCommandShell`、`tests/kernel/error.test.ts#failIo`、`tests/kernel/error.test.ts#toWakeflowError`

### [嵌套范围和维护保留](../../maps/11-kernel/workspace-operation-scope.md)

- 源码　`src/foundation/filesystem/rooted-read-write-scope.ts`、`src/kernel/workspace-operation-scope.ts`
- Schema　—
- 断言定位　`tests/kernel/workspace-operation-scope.test.ts#withWorkspaceOperationScope`

## 12 执行端点

### [一个端点的六种操作](../../maps/12-endpoint/README.md)

- 源码　`src/capabilities/endpoint/decide.ts`、`src/capabilities/endpoint/service.ts`
- Schema　`src/contracts/schemas/entrypoints/wakeflow-window-host-binding-registration-request.schema.json`、`src/contracts/schemas/entrypoints/wakeflow-window-host-binding-registration-result.schema.json`、`src/contracts/schemas/workspace/window-host-binding.schema.json`
- 断言定位　`tests/capabilities/endpoint/decide.test.ts#decideEndpointCommand`、`tests/capabilities/endpoint/service.test.ts#WINDOW_BINDING_TOOL`

### [会话开始与检出准入分两步](../../maps/12-endpoint/execution-roots.md)

- 源码　`src/capabilities/endpoint/decide.ts`、`src/capabilities/endpoint/service.ts`、`src/governance/pod/pod-worktree-receipts.ts`、`src/hosts/claude-code/claude-code-host.ts`、`src/hosts/codex/codex-host.ts`
- Schema　`src/contracts/schemas/entrypoints/wakeflow-window-host-binding-registration-request.schema.json`、`src/contracts/schemas/entrypoints/wakeflow-window-host-binding-registration-result.schema.json`、`src/contracts/schemas/workspace/window-host-binding.schema.json`
- 断言定位　`tests/capabilities/endpoint/inspect-observation.test.ts#WINDOW_BINDING_TOOL`、`tests/capabilities/endpoint/service.test.ts#WINDOW_BINDING_TOOL`

### [绑定写者与窗口判断的导入](../../maps/12-endpoint/file-dependencies.md)

- 源码　`src/application/observation/window-facts.ts`、`src/application/observation/window-judgment.ts`、`src/capabilities/endpoint/decide.ts`、`src/capabilities/endpoint/service.ts`、`src/governance/pod/pod-worktree-receipts.ts`、`src/workspace/window-runtime/wakeflow-window-host-binding-store.ts`
- Schema　`src/contracts/schemas/entrypoints/wakeflow-window-host-binding-registration-request.schema.json`、`src/contracts/schemas/entrypoints/wakeflow-window-host-binding-registration-result.schema.json`、`src/contracts/schemas/workspace/window-host-binding.schema.json`
- 断言定位　`tests/application/observation/window-judgment.test.ts#judgeWindow`、`tests/capabilities/endpoint/decide.test.ts#decideEndpointCommand`、`tests/capabilities/endpoint/nudge-limit.test.ts#judged`、`tests/capabilities/endpoint/service.test.ts#WINDOW_BINDING_TOOL`

### [为什么锁外读到空闲仍会被拒](../../maps/12-endpoint/runtime-call-flow.md)

- 源码　`src/capabilities/endpoint/service.ts`、`src/workspace/host-runtime/wakeflow-window-locator-store.ts`、`src/workspace/window-runtime/wakeflow-window-host-binding-store.ts`
- Schema　`src/contracts/schemas/entrypoints/wakeflow-window-host-binding-registration-request.schema.json`、`src/contracts/schemas/entrypoints/wakeflow-window-host-binding-registration-result.schema.json`、`src/contracts/schemas/workspace/window-host-binding.schema.json`
- 断言定位　`tests/capabilities/endpoint/service.test.ts#WINDOW_BINDING_TOOL`

### [先识别窗口状态，再决定能否继续](../../maps/12-endpoint/window-judgment.md)

- 源码　`src/application/observation/cleared-session-link.ts`、`src/application/observation/window-delivery-facts.ts`、`src/application/observation/window-facts.ts`、`src/application/observation/window-judgment.ts`、`src/capabilities/endpoint/projection.ts`、`src/capabilities/endpoint/service.ts`
- Schema　`src/contracts/schemas/entrypoints/wakeflow-window-host-binding-registration-request.schema.json`、`src/contracts/schemas/entrypoints/wakeflow-window-host-binding-registration-result.schema.json`、`src/contracts/schemas/workspace/window-host-binding.schema.json`
- 断言定位　`tests/application/observation/window-judgment.test.ts#judgeWindow`、`tests/capabilities/endpoint/checkout-missing-desktop.test.ts#WINDOW_BINDING_TOOL`、`tests/capabilities/endpoint/nudge-limit.test.ts#judged`、`tests/capabilities/endpoint/projection.test.ts#deriveEndpointNext`
- 其他触发输入　`src/hosts/claude-code/assets/shared/cleared-session.mjs`

## 13 需求与看板

### [账本内容和认领状态分别由谁写](../../maps/13-requirement/README.md)

- 源码　`src/capabilities/demand/lifecycle.ts`、`src/capabilities/requirement/service.ts`、`src/governance/ledger/requirement-board.ts`
- Schema　`src/contracts/schemas/entrypoints/wakeflow-requirement-publication-request.schema.json`、`src/contracts/schemas/governance/board/requirement-claim-state.schema.json`、`src/contracts/schemas/governance/ledger/requirement-record.schema.json`
- 断言定位　`tests/capabilities/demand/service.test.ts#readRequirementClaimState`、`tests/capabilities/requirement/service.test.ts#PUBLISH_REQUIREMENT_TOOL`、`tests/governance/ledger/requirement-board.test.ts#activateRequirementClaim`、`tests/governance/ledger/requirement-board.test.ts#archiveRequirementClaim`、`tests/governance/ledger/requirement-board.test.ts#claimRequirementPackage`、`tests/governance/ledger/requirement-board.test.ts#withdrawRequirementClaim`

### [需求切片到记录发布器](../../maps/13-requirement/file-dependencies.md)

- 源码　`src/capabilities/requirement/decide.ts`、`src/capabilities/requirement/service.ts`、`src/governance/ledger/ledger-authority-store.ts`、`src/governance/ledger/ledger-record-publisher.ts`、`src/governance/ledger/requirement-board.ts`
- Schema　`src/contracts/schemas/entrypoints/wakeflow-requirement-publication-request.schema.json`、`src/contracts/schemas/governance/board/requirement-claim-state.schema.json`、`src/contracts/schemas/governance/ledger/requirement-record.schema.json`
- 断言定位　`tests/capabilities/requirement/decide.test.ts#analyzePackageDocuments`、`tests/capabilities/requirement/service.test.ts#PUBLISH_REQUIREMENT_TOOL`

### [确认页何时可以展示正文](../../maps/13-requirement/privacy-preview.md)

- 源码　`src/capabilities/requirement/decide.ts`、`src/capabilities/requirement/service.ts`、`src/kernel/publication-transaction.ts`
- Schema　`src/contracts/schemas/entrypoints/wakeflow-requirement-publication-request.schema.json`、`src/contracts/schemas/governance/board/requirement-claim-state.schema.json`、`src/contracts/schemas/governance/ledger/requirement-record.schema.json`
- 断言定位　`tests/capabilities/requirement/decide.test.ts#analyzePackageDocuments`、`tests/capabilities/requirement/decide.test.ts#boundSummarySections`、`tests/capabilities/requirement/decide.test.ts#derivePublicationEffects`、`tests/capabilities/requirement/decide.test.ts#derivePublishAssessment`、`tests/capabilities/requirement/service.test.ts#PUBLISH_REQUIREMENT_TOOL`

### [新记录怎样进入账本](../../maps/13-requirement/runtime-call-flow.md)

- 源码　`src/capabilities/requirement/service.ts`、`src/governance/ledger/ledger-authority-store.ts`、`src/governance/ledger/ledger-record-publisher.ts`
- Schema　`src/contracts/schemas/entrypoints/wakeflow-requirement-publication-request.schema.json`、`src/contracts/schemas/governance/board/requirement-claim-state.schema.json`、`src/contracts/schemas/governance/ledger/requirement-record.schema.json`
- 断言定位　`tests/capabilities/requirement/service.test.ts#PUBLISH_REQUIREMENT_TOOL`

## 14 受管证据

### [从选择来源到可引用记录](../../maps/14-evidence/README.md)

- 源码　`src/capabilities/evidence/service.ts`、`src/capabilities/result-review/service.ts`、`src/governance/evidence-publication/managed-evidence-capture-planning-service.ts`、`src/governance/evidence-publication/managed-evidence-publication-application-service.ts`、`src/governance/evidence-publication/managed-evidence-publication-transaction-settlement.ts`、`src/governance/evidence/managed-evidence-record-reader.ts`
- Schema　`src/contracts/schemas/governance/demand/managed-evidence-recorded-event-data-v1.schema.json`、`src/contracts/schemas/governance/evidence/managed-evidence-manifest.schema.json`、`src/contracts/schemas/governance/evidence/managed-evidence-publication-transaction.schema.json`
- 断言定位　`tests/capabilities/evidence/service.test.ts#RECORD_EVIDENCE_TOOL`、`tests/governance/evidence-publication/managed-evidence-publication-application-service.test.ts#ManagedEvidencePublicationApplicationService`

### [捕获、事务和结算的依赖](../../maps/14-evidence/file-dependencies.md)

- 源码　`src/capabilities/evidence/service.ts`、`src/governance/evidence-publication/managed-evidence-capture-planning-service.ts`、`src/governance/evidence-publication/managed-evidence-publication-application-service.ts`、`src/governance/evidence-publication/managed-evidence-publication-transaction-settlement.ts`
- Schema　`src/contracts/schemas/governance/demand/managed-evidence-recorded-event-data-v1.schema.json`、`src/contracts/schemas/governance/evidence/managed-evidence-manifest.schema.json`、`src/contracts/schemas/governance/evidence/managed-evidence-publication-transaction.schema.json`
- 断言定位　`tests/capabilities/evidence/service.test.ts#RECORD_EVIDENCE_TOOL`、`tests/governance/evidence-publication/managed-evidence-publication-application-service.test.ts#ManagedEvidencePublicationApplicationService`

### [确认能解除哪些内容阻塞](../../maps/14-evidence/privacy-and-source-consistency.md)

- 源码　`src/governance/evidence-publication/managed-evidence-capture-planning-service.ts`、`src/governance/evidence-publication/managed-evidence-commit-recording.ts`、`src/governance/evidence/managed-evidence-commit-observation.ts`、`src/kernel/privacy-scan.ts`
- Schema　`src/contracts/schemas/entrypoints/wakeflow-record-evidence-request.schema.json`、`src/contracts/schemas/governance/evidence/managed-evidence-manifest.schema.json`
- 断言定位　`tests/capabilities/result-review/reported-commit-evidence.test.ts#importFixtureImplementationResult`、`tests/governance/evidence-publication/managed-evidence-capture-planning-service.test.ts#ManagedEvidenceCapturePlanningService`

### [中断后何时重读来源](../../maps/14-evidence/runtime-call-flow.md)

- 源码　`src/governance/evidence-publication/managed-evidence-publication-application-service.ts`、`src/governance/evidence-publication/managed-evidence-publication-payload-materializer.ts`、`src/governance/evidence-publication/managed-evidence-publication-stage-materializer.ts`、`src/governance/evidence-publication/managed-evidence-publication-transaction-settlement.ts`
- Schema　`src/contracts/schemas/governance/demand/managed-evidence-recorded-event-data-v1.schema.json`、`src/contracts/schemas/governance/evidence/managed-evidence-manifest.schema.json`、`src/contracts/schemas/governance/evidence/managed-evidence-publication-transaction.schema.json`
- 断言定位　`tests/governance/evidence-publication/managed-evidence-publication-application-service.test.ts#ManagedEvidencePublicationApplicationService`

## 15 Pod 隔离

### [Pod 配置何时就绪](../../maps/15-pod/README.md)

- 源码　`src/capabilities/demand/service.ts`、`src/capabilities/pod/decide.ts`、`src/capabilities/pod/service.ts`、`src/configuration/wakeflow-config-authority-snapshot.ts`、`src/governance/pod/pod-state.ts`
- Schema　`src/contracts/schemas/configuration/wakeflow-config.schema.json`、`src/contracts/schemas/entrypoints/wakeflow-pod-request.schema.json`、`src/contracts/schemas/entrypoints/wakeflow-pod-result.schema.json`
- 断言定位　`tests/capabilities/pod/decide.test.ts#derivePodState`、`tests/capabilities/pod/decide.test.ts#derivePodWindows`、`tests/capabilities/pod/service.test.ts#POD_TOOL`、`tests/entrypoints/wakeflow-caller-pod.test.ts#connectCaller`

### [配置、窗口和检出各自的依赖](../../maps/15-pod/file-dependencies.md)

- 源码　`src/capabilities/pod/decide.ts`、`src/capabilities/pod/service.ts`、`src/configuration/wakeflow-config-authority-replacement.ts`、`src/governance/pod/pod-state.ts`、`src/governance/pod/pod-worktree-receipts.ts`
- Schema　`src/contracts/schemas/configuration/wakeflow-config.schema.json`、`src/contracts/schemas/entrypoints/wakeflow-pod-request.schema.json`、`src/contracts/schemas/entrypoints/wakeflow-pod-result.schema.json`
- 断言定位　`tests/capabilities/pod/close-crash-occupied.test.ts#POD_TOOL`、`tests/capabilities/pod/decide.test.ts#derivePodState`、`tests/capabilities/pod/decide.test.ts#derivePodWindows`、`tests/capabilities/pod/service.test.ts#POD_TOOL`

### [从关闭意向到移除配置](../../maps/15-pod/runtime-call-flow.md)

- 源码　`src/capabilities/pod/service.ts`、`src/configuration/wakeflow-config-authority-replacement.ts`、`src/governance/pod/pod-mutation-lock.ts`、`src/governance/pod/pod-worktree-receipts.ts`
- Schema　`src/contracts/schemas/configuration/wakeflow-config.schema.json`、`src/contracts/schemas/entrypoints/wakeflow-pod-request.schema.json`、`src/contracts/schemas/entrypoints/wakeflow-pod-result.schema.json`
- 断言定位　`tests/capabilities/pod/close-crash-occupied.test.ts#POD_TOOL`、`tests/capabilities/pod/service.test.ts#POD_TOOL`

## 16 观察与投影

### [状态和核验各读一次工作区](../../maps/16-observation/README.md)

- 源码　`src/application/command/tool-definition.ts`、`src/application/observation/active-projection-facts.ts`、`src/application/observation/workspace-observation.ts`、`src/capabilities/observation/decide.ts`、`src/capabilities/observation/service.ts`、`src/capabilities/observation/tool.ts`
- Schema　`src/contracts/schemas/entrypoints/wakeflow-status-result.schema.json`、`src/contracts/schemas/entrypoints/wakeflow-verify-result.schema.json`
- 断言定位　`tests/capabilities/observation/decide-caller-pod.test.ts#deriveNextActions`、`tests/capabilities/observation/decide.test.ts#deriveWorkspaceGates`、`tests/capabilities/observation/detached.test.ts#STATUS_TOOL`、`tests/capabilities/observation/service.test.ts#STATUS_TOOL`、`tests/capabilities/observation/service.test.ts#VERIFY_TOOL`、`tests/capabilities/observation/status-supplement-pod-unknown.test.ts#status`

### [读工具与共享观察的导入](../../maps/16-observation/file-dependencies.md)

- 源码　`src/application/observation/active-projection-facts.ts`、`src/application/observation/window-runtime.ts`、`src/application/observation/workspace-observation.ts`、`src/capabilities/observation/decide.ts`、`src/capabilities/observation/service.ts`、`src/governance/demand/demand-verify-gates.ts`
- Schema　`src/contracts/schemas/entrypoints/wakeflow-status-result.schema.json`、`src/contracts/schemas/entrypoints/wakeflow-verify-result.schema.json`
- 断言定位　`tests/capabilities/observation/decide.test.ts#deriveWindowRuntime`、`tests/capabilities/observation/decide.test.ts#deriveWorkspaceGates`、`tests/capabilities/observation/service.test.ts#STATUS_TOOL`、`tests/capabilities/observation/service.test.ts#VERIFY_TOOL`

### [状态读取与变更后刷新](../../maps/16-observation/projection-recovery.md)

- 源码　`src/application/command/tool-definition.ts`、`src/application/observation/active-projection-facts.ts`、`src/application/observation/active-projection-refresh.ts`、`src/application/observation/workspace-observation.ts`、`src/workspace/active-projection/active-projection.ts`
- Schema　—
- 断言定位　`tests/application/observation/active-projection-facts.test.ts#afterMutationRefresh`、`tests/application/observation/active-projection-facts.test.ts#refreshActiveProjection`、`tests/entrypoints/wakeflow-public-mcp-usage-neutrality.test.ts#gates`、`tests/workspace/active-projection/active-projection.test.ts#publishActiveProjection`

### [核验汇总的分母](../../maps/16-observation/runtime-call-flow.md)

- 源码　`src/capabilities/observation/decide.ts`、`src/capabilities/observation/service.ts`、`src/governance/demand/demand-verify-gates.ts`
- Schema　`src/contracts/schemas/entrypoints/wakeflow-verify-result.schema.json`
- 断言定位　`tests/capabilities/observation/decide.test.ts#deriveWorkspaceGates`、`tests/capabilities/observation/decide.test.ts#summarizeGates`、`tests/capabilities/observation/detached.test.ts#VERIFY_TOOL`、`tests/capabilities/observation/service.test.ts#VERIFY_TOOL`

### [哪个进程的版本过旧](../../maps/16-observation/runtime-evidence.md)

- 源码　`src/application/observation/window-runtime.ts`、`src/capabilities/observation/decide.ts`、`src/capabilities/observation/service.ts`
- Schema　`src/contracts/schemas/entrypoints/wakeflow-status-result.schema.json`、`src/contracts/schemas/entrypoints/wakeflow-verify-result.schema.json`
- 断言定位　`tests/capabilities/observation/decide.test.ts#deriveServerRuntime`、`tests/capabilities/observation/decide.test.ts#deriveWindowRuntime`、`tests/capabilities/observation/service.test.ts#STATUS_TOOL`

## 17 合同、制品与维护

### [两个宿主制品从哪些输入生成](../../maps/17-artifacts-and-contracts/README.md)

- 源码　`tooling/artifacts/build-plugin-artifacts.ts`、`tooling/artifacts/plugin-dependency-closure.ts`、`tooling/artifacts/plugin-metadata.ts`
- Schema　—
- 断言定位　`tests/artifacts/plugin-artifacts.test.ts#buildWakeflowPluginArtifacts`
- 其他触发输入　`assets/agent-text/**/*`、`assets/release/version.json`、`package-lock.json`、`src/hosts/*/*agent-text-profile.ts`

### [持续集成报告的证明范围](../../maps/17-artifacts-and-contracts/ci-and-model-evidence.md)

- 源码　`tooling/testing/model-options.ts`、`tooling/verification/export-ci.ts`、`tooling/verification/verify.ts`
- Schema　—
- 断言定位　`tests/tooling/verification/verify.test.ts#exportCiVerification`、`tests/tooling/verification/verify.test.ts#verifyCiBundle`、`tests/tooling/verification/verify.test.ts#verifyRepository`
- 其他触发输入　`.github/workflows/verify.yml`、`tests/tooling/verification/ci-workflow.test.ts`

### [故障包如何生成可分享摘要](../../maps/17-artifacts-and-contracts/diagnostic-bundles.md)

- 源码　`tooling/diagnostics/bundle.ts`、`tooling/diagnostics/public-summary.ts`、`tooling/verification/record-io.ts`
- Schema　—
- 断言定位　`tests/tooling/diagnostics/bundle.test.ts#collectDiagnosticBundle`、`tests/tooling/diagnostics/bundle.test.ts#exportDiagnosticSummary`、`tests/tooling/diagnostics/bundle.test.ts#inspectDiagnosticSummary`

### [构建、检查和安装预检的直接导入](../../maps/17-artifacts-and-contracts/file-dependencies.md)

- 源码　`tooling/artifacts/build-plugin-artifacts.ts`、`tooling/artifacts/check-plugin-artifacts.ts`、`tooling/artifacts/inspect-local-installation.ts`、`tooling/artifacts/plugin-dependency-closure.ts`、`tooling/artifacts/plugin-metadata.ts`
- Schema　—
- 断言定位　`tests/artifacts/immutable-local-installation.test.ts#inspectLocalInstallation`、`tests/artifacts/plugin-artifact-check.test.ts#checkWakeflowPluginArtifacts`、`tests/artifacts/plugin-artifacts.test.ts#buildWakeflowPluginArtifacts`
- 其他触发输入　`assets/release/version.json`

### [相同版本目录是否可复用](../../maps/17-artifacts-and-contracts/installation-and-runtime-identity.md)

- 源码　`src/entrypoints/wakeflow-artifact-identity.ts`、`tooling/artifacts/check-plugin-artifacts.ts`、`tooling/artifacts/inspect-local-installation.ts`
- Schema　—
- 断言定位　`tests/artifacts/immutable-local-installation.test.ts#inspectLocalInstallation`、`tests/entrypoints/wakeflow-artifact-mutation-guard.test.ts#wakeflowHostRuntimeAt`

### [实验、原生尝试与导入回执](../../maps/17-artifacts-and-contracts/lab-and-live-tools.md)

- 源码　`tooling/lab/inventory.ts`、`tooling/lab/lab.ts`、`tooling/live/attempts.ts`、`tooling/live/evidence.ts`、`tooling/live/plan.ts`、`tooling/live/receipt.ts`、`tooling/verification/record-io.ts`
- Schema　—
- 断言定位　`tests/tooling/lab/lab.test.ts#disposeLab`、`tests/tooling/live/live.test.ts#recordLiveAttempt`、`tests/tooling/live/live.test.ts#verifyLiveEvidence`、`tests/tooling/live/receipt.test.ts#captureHostReceipt`

### [固定业务实验核对到哪里](../../maps/17-artifacts-and-contracts/lab-business-scenarios.md)

- 源码　`tooling/artifacts/smoke-plugin-artifacts.ts`、`tooling/lab/lab.ts`、`tooling/lab/synthetic-host.ts`、`tooling/lab/workflow-demand.ts`、`tooling/lab/workflow-judgment.ts`、`tooling/lab/workflow-pod.ts`、`tooling/lab/workflow-target.ts`、`tooling/lab/workflow-test.ts`、`tooling/lab/workflow.ts`
- Schema　—
- 断言定位　`tests/tooling/lab/workflow-matrix.fixture.ts#runToolingCli`、`tests/tooling/lab/workflow-matrix.manual.ts#registerWorkflowMatrix`
- 其他触发输入　`package.json`、`tests/tooling/lab/workflow-matrix.manual.ts`

### [验证回执怎样结算](../../maps/17-artifacts-and-contracts/maintainer-verification.md)

- 源码　`tooling/testing/test-recording.ts`、`tooling/verification/input-identity.ts`、`tooling/verification/verify.ts`
- Schema　—
- 断言定位　`tests/tooling/verification/verify.test.ts#verifyRepository`
- 其他触发输入　`.nvmrc`、`package.json`、`tooling/testing/run-typescript-tests.ts`

### [受限审阅副本的四个入口](../../maps/17-artifacts-and-contracts/review-copy.md)

- 源码　`tooling/cli.ts`、`tooling/codex/prepare.ts`、`tooling/codex/profile.ts`、`tooling/codex/run.ts`、`tooling/codex/scan.ts`
- Schema　—
- 断言定位　`tests/tooling/codex/prepare.load.test.ts#prepareTask`、`tests/tooling/codex/run.load.test.ts#invoke`
- 其他触发输入　`tooling/codex/assets/*.md`

### [现场判定与下一步度量](../../maps/17-artifacts-and-contracts/rounds-and-metrics.md)

- 源码　`tooling/live/round-catalog.ts`、`tooling/live/round-check.ts`、`tooling/live/round-facts.ts`、`tooling/live/round-mark.ts`、`tooling/live/round-predicates.ts`、`tooling/metrics/next-adherence.ts`、`tooling/metrics/usage-metrics.ts`
- Schema　—
- 断言定位　`tests/tooling/live/round-check.test.ts#checkLiveRound`、`tests/tooling/live/round-definitions.test.ts#LIVE_ROUNDS`、`tests/tooling/metrics/archive-metrics.test.ts#replayDemand`、`tests/tooling/metrics/usage-metrics.test.ts#readUsageFiles`
- 其他触发输入　`tests/tooling/live/round-definitions.test.ts`、`tooling/live/rounds/*.ts`

### [怎样判断制品与源码重建一致](../../maps/17-artifacts-and-contracts/runtime-call-flow.md)

- 源码　`tooling/artifacts/build-plugin-artifacts.ts`、`tooling/artifacts/check-plugin-artifacts.ts`、`tooling/release/check-release-consistency.ts`
- Schema　—
- 断言定位　`tests/artifacts/plugin-artifact-check.test.ts#checkWakeflowPluginArtifacts`、`tests/artifacts/plugin-artifact-check.test.ts#verifyArtifactAgainstManifest`、`tests/release/check-release-consistency.test.ts#checkWakeflowReleaseConsistency`
- 其他触发输入　`assets/release/version.json`、`package.json`

### [一百份 Schema 的生成边界](../../maps/17-artifacts-and-contracts/schema-and-validation.md)

- 源码　`tooling/codegen/helper-assets.ts`、`tooling/codegen/refusal-reference.ts`、`tooling/codegen/schema-types.ts`
- Schema　—
- 断言定位　`tests/codegen/helper-assets.test.ts#checkHelperAssets`、`tests/codegen/refusal-reference.test.ts#scanRefusalReasons`、`tests/codegen/schema-types.test.ts#checkSchemaTypes`、`tests/codegen/schema-types.test.ts#loadSchemaCatalog`
- 其他触发输入　`src/contracts/generated/**/*.ts`、`src/contracts/schemas/**/*.json`、`src/hosts/claude-code/assets/**/*.mjs`


## 四份导航与标准

- [图谱目录](../../maps/README.md) 汇集本轮 17 组页面和渲染计数。
- [标准](../../maps/00-agentic-diagram-standard.md) 对照本目录的 `scripts/atlas-validation.mjs`、`scripts/atlas-validation.test.mjs`、`scripts/check-atlas.mjs` 与浏览器验证页。
- [逐图台账](../../maps/01-diagram-review-ledger.md) 对照 94 个 Mermaid 源块与[当前渲染回执](../evidence/current-mermaid-render.json)。
- [逐文件索引](../../maps/02-file-review-index.md) 使用 `src/`、`tooling/`、`tests/` 全部跟踪路径及图谱的 SWC 模块索引。基线格式对照 `tooling/atlas/drift.ts#baselineCommitOf` 和 `tests/tooling/atlas/drift.test.ts#summarizeAtlasDrift`。
