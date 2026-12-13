# 技术复核的逐页来源

本轮改动 44 份实现页，另更新目录、逐图台账和逐文件索引。下表按专题列出改动页的声明输入和正文中的测试锚点。45 份未改动的实现页沿用[情境版依据](../review-2026-12-12-guide/validation-provenance.md)和[此前逐页依据](../review-2026-12-12-reader/validation-provenance.md)。测试只读。没有锚点的测试文件属于补充输入，通配触发路径仅用于发现漂移。

[交付说明](handoff.md) · [逐页台账](ledger.md) · [逐组提交](progress.md) · [逐图回执](../../maps/01-diagram-review-ledger.md)

## 00 初读

### [四个设计取舍如何影响一次交付](../../maps/00-design-principles.md)

- 代码及输入　`src/application/command/demand-append-tool.ts`、`src/application/observation/active-projection-refresh.ts`、`src/application/observation/cleared-session-chain-read.ts`、`src/application/observation/target-completion-sessions.ts`、`src/capabilities/delivery/decide.ts`、`src/capabilities/result-review/decide.ts`、`src/governance/demand/demand-append.ts`、`src/governance/demand/event-sourcing/demand-event-sourcing-command-handler.ts`、`src/governance/demand/event-sourcing/demand-event-sourcing-repository.ts`、`src/governance/result/target-result-callback.ts`、`src/hosts/claude-code/claude-code-host.ts`、`src/hosts/codex/codex-host.ts`
- Schema　`src/contracts/schemas/governance/delivery/delivery-outcome.schema.json`、`src/contracts/schemas/governance/demand/demand-event-sourcing-snapshot.schema.json`、`src/contracts/schemas/governance/demand/demand-event-stream-commit.schema.json`、`src/contracts/schemas/governance/result/target-result-v2.schema.json`
- 测试与辅助输入　`tests/application/observation/active-projection-facts.test.ts#afterMutationRefresh`、`tests/capabilities/delivery/decide.test.ts#deriveDeliveryDisposition`、`tests/capabilities/result-review/completion-after-replace.test.ts#inspectFixtureReview`、`tests/capabilities/tasking/service.test.ts#planFixtureTargetTask`、`tests/governance/demand/demand-append.test.ts#appendDemandCommand`、`tests/application/observation/target-completion-sessions.test.ts`

## 01 九层与组合根

### [从组合根到追加外壳的导入](../../maps/01-overall-architecture/file-dependencies.md)

- 代码及输入　`src/application/command/demand-append-tool.ts`、`src/capabilities/delivery/service.ts`、`src/capabilities/delivery/tool.ts`、`src/capabilities/tasking/tool.ts`、`src/configuration/wakeflow-config.ts`、`src/contracts/identity/wakeflow-durable-id.ts`、`src/entrypoints/claude-code-wakeflow-mcp.ts`、`src/entrypoints/codex-wakeflow-mcp.ts`、`src/entrypoints/wakeflow-public-mcp-catalog.ts`、`src/entrypoints/wakeflow-public-mcp-server.ts`、`src/entrypoints/wakeflow-public-mcp-tool.ts`、`src/foundation/identity/uuid-v4.ts`、`src/governance/demand/demand-append.ts`、`src/hosts/claude-code/claude-code-host.ts`、`src/kernel/command-shell.ts`、`src/kernel/error.ts`、`src/workspace/host/wakeflow-host.ts`、`src/workspace/host/wakeflow-window-route.ts`
- Schema　`src/contracts/schemas/configuration/wakeflow-config.schema.json`、`src/contracts/schemas/entrypoints/wakeflow-target-task-planning-request.schema.json`、`src/contracts/schemas/entrypoints/wakeflow-target-task-planning-result.schema.json`、`src/contracts/schemas/foundation/uuid-v4.schema.json`、`src/contracts/schemas/identity/wakeflow-durable-id-kind.schema.json`
- 测试与辅助输入　`tests/capabilities/delivery/service.test.ts#prepareFixtureDelivery`、`tests/capabilities/tasking/service.test.ts#planFixtureTargetTask`、`tests/configuration/wakeflow-config.test.ts#parseWakeflowConfig`、`tests/contracts/identity/wakeflow-durable-id.test.ts#parseWakeflowDurableIdOfKind`、`tests/entrypoints/wakeflow-public-mcp-catalog-binding.test.ts#registerWakeflowPublicMcpCatalog`、`tests/entrypoints/wakeflow-public-mcp-catalog.test.ts#WAKEFLOW_PUBLIC_TOOLS`、`tests/entrypoints/wakeflow-public-mcp-catalog.test.ts#createClaudeCodeWakeflowMcpServer`、`tests/entrypoints/wakeflow-public-mcp-catalog.test.ts#createCodexWakeflowMcpServer`、`tests/governance/demand/demand-append.test.ts#appendDemandCommand`、`tests/hosts/claude-code/claude-code-window-presence-steps.test.ts#claudeCodeDesktopWindowTransportPort`、`tests/capabilities/endpoint/service.test.ts`
- 其他触发输入　`.dependency-cruiser.cjs`、`src/contracts/vocabulary/wakeflow-tool-names.ts`、`tooling/architecture/layer-map.cjs`

### [公共工具的合同与证据](../../maps/01-overall-architecture/review-evidence.md)

- 代码及输入　`src/capabilities/delivery/contract.ts`、`src/capabilities/demand/contract.ts`、`src/capabilities/demand/lifecycle.ts`、`src/capabilities/demand/service.ts`、`src/capabilities/endpoint/contract.ts`、`src/capabilities/endpoint/service.ts`、`src/capabilities/evidence/contract.ts`、`src/capabilities/evidence/service.ts`、`src/capabilities/observation/contract.ts`、`src/capabilities/pod/contract.ts`、`src/capabilities/requirement/contract.ts`、`src/capabilities/result-review/contract.ts`、`src/capabilities/tasking/contract.ts`、`src/capabilities/tasking/tool.ts`、`src/capabilities/workspace/contract.ts`、`src/contracts/vocabulary/wakeflow-tool-names.ts`、`src/entrypoints/wakeflow-public-mcp-catalog.ts`、`src/entrypoints/wakeflow-public-mcp-follow-up.ts`、`src/entrypoints/wakeflow-public-mcp-quick-demand-contract.ts`、`src/entrypoints/wakeflow-public-mcp-tool.ts`
- Schema　`src/contracts/schemas/entrypoints/wakeflow-board-inspection-request.schema.json`、`src/contracts/schemas/entrypoints/wakeflow-board-inspection-result.schema.json`、`src/contracts/schemas/entrypoints/wakeflow-demand-cancellation-request.schema.json`、`src/contracts/schemas/entrypoints/wakeflow-demand-cancellation-result.schema.json`、`src/contracts/schemas/entrypoints/wakeflow-demand-completion-request.schema.json`、`src/contracts/schemas/entrypoints/wakeflow-demand-completion-result.schema.json`、`src/contracts/schemas/entrypoints/wakeflow-demand-continuation-request.schema.json`、`src/contracts/schemas/entrypoints/wakeflow-demand-continuation-result.schema.json`、`src/contracts/schemas/entrypoints/wakeflow-demand-publication-request.schema.json`、`src/contracts/schemas/entrypoints/wakeflow-demand-publication-result.schema.json`、`src/contracts/schemas/entrypoints/wakeflow-implementation-review-decision-request.schema.json`、`src/contracts/schemas/entrypoints/wakeflow-implementation-review-decision-result.schema.json`、`src/contracts/schemas/entrypoints/wakeflow-maintenance-public-request.schema.json`、`src/contracts/schemas/entrypoints/wakeflow-maintenance-public-result.schema.json`、`src/contracts/schemas/entrypoints/wakeflow-pod-request.schema.json`、`src/contracts/schemas/entrypoints/wakeflow-pod-result.schema.json`、`src/contracts/schemas/entrypoints/wakeflow-prepare-delivery-request.schema.json`、`src/contracts/schemas/entrypoints/wakeflow-prepare-delivery-result.schema.json`、`src/contracts/schemas/entrypoints/wakeflow-quick-demand-request.schema.json`、`src/contracts/schemas/entrypoints/wakeflow-quick-demand-result.schema.json`、`src/contracts/schemas/entrypoints/wakeflow-rearm-delivery-request.schema.json`、`src/contracts/schemas/entrypoints/wakeflow-rearm-delivery-result.schema.json`、`src/contracts/schemas/entrypoints/wakeflow-record-delivery-outcome-request.schema.json`、`src/contracts/schemas/entrypoints/wakeflow-record-delivery-outcome-result.schema.json`、`src/contracts/schemas/entrypoints/wakeflow-record-evidence-request.schema.json`、`src/contracts/schemas/entrypoints/wakeflow-record-evidence-result.schema.json`、`src/contracts/schemas/entrypoints/wakeflow-requirement-publication-request.schema.json`、`src/contracts/schemas/entrypoints/wakeflow-requirement-publication-result.schema.json`、`src/contracts/schemas/entrypoints/wakeflow-status-request.schema.json`、`src/contracts/schemas/entrypoints/wakeflow-status-result.schema.json`、`src/contracts/schemas/entrypoints/wakeflow-target-result-import-request.schema.json`、`src/contracts/schemas/entrypoints/wakeflow-target-result-import-result.schema.json`、`src/contracts/schemas/entrypoints/wakeflow-target-result-review-inspection-request.schema.json`、`src/contracts/schemas/entrypoints/wakeflow-target-result-review-inspection-result.schema.json`、`src/contracts/schemas/entrypoints/wakeflow-target-task-planning-request.schema.json`、`src/contracts/schemas/entrypoints/wakeflow-target-task-planning-result.schema.json`、`src/contracts/schemas/entrypoints/wakeflow-test-review-decision-request.schema.json`、`src/contracts/schemas/entrypoints/wakeflow-test-review-decision-result.schema.json`、`src/contracts/schemas/entrypoints/wakeflow-verify-request.schema.json`、`src/contracts/schemas/entrypoints/wakeflow-verify-result.schema.json`、`src/contracts/schemas/entrypoints/wakeflow-window-host-binding-registration-request.schema.json`、`src/contracts/schemas/entrypoints/wakeflow-window-host-binding-registration-result.schema.json`
- 测试与辅助输入　`tests/capabilities/demand/service.test.ts#COMPLETE_DEMAND_TOOL`、`tests/capabilities/tasking/service.test.ts#planFixtureTargetTask`、`tests/entrypoints/wakeflow-public-mcp-catalog-binding.test.ts#registerWakeflowPublicMcpCatalog`、`tests/entrypoints/wakeflow-public-mcp-catalog.test.ts#WAKEFLOW_PUBLIC_TOOLS`
- 其他触发输入　`tooling/architecture/layer-map.cjs`、`.dependency-cruiser.cjs`、`src/contracts/vocabulary/wakeflow-tool-names.ts`

### [目录注册与调用回调](../../maps/01-overall-architecture/runtime-call-flow.md)

- 代码及输入　`src/application/command/demand-append-tool.ts`、`src/entrypoints/wakeflow-caller-role-gate.ts`、`src/entrypoints/wakeflow-public-mcp-server.ts`、`src/entrypoints/wakeflow-public-mcp-tool.ts`、`src/entrypoints/wakeflow-tool-usage-record.ts`、`src/kernel/command-shell.ts`、`src/kernel/tool-registry.ts`
- Schema　`src/contracts/schemas/entrypoints/wakeflow-target-task-planning-request.schema.json`、`src/contracts/schemas/entrypoints/wakeflow-target-task-planning-result.schema.json`
- 测试与辅助输入　`tests/entrypoints/wakeflow-public-mcp-catalog-binding.test.ts#registerWakeflowPublicMcpCatalog`、`tests/entrypoints/wakeflow-public-mcp-request-admission.test.ts#publicToolDefinition`、`tests/entrypoints/wakeflow-public-mcp-request-admission.test.ts#schemaRefusal`、`tests/entrypoints/wakeflow-public-mcp-usage.test.ts#callTool`、`tests/entrypoints/wakeflow-public-mcp-usage.test.ts#usageLines`、`tests/entrypoints/wakeflow-public-mcp-catalog.test.ts`
- 其他触发输入　`tooling/architecture/layer-map.cjs`、`.dependency-cruiser.cjs`、`src/contracts/vocabulary/wakeflow-tool-names.ts`

## 02 基础原语

### [准入与发布的直接依赖](../../maps/02-foundation/file-dependencies.md)

- 代码及输入　`src/foundation/filesystem/directory-tree-candidate-inspection.ts`、`src/foundation/filesystem/durable-atomic-file-stage-io.ts`、`src/foundation/filesystem/durable-atomic-file-stage-recovery.ts`、`src/foundation/filesystem/durable-atomic-file-target-io.ts`、`src/foundation/filesystem/durable-atomic-file-write.ts`、`src/foundation/filesystem/durable-directory-tree-publication.ts`、`src/foundation/filesystem/durable-resource-rename.ts`、`src/foundation/filesystem/kernel-file-lock.ts`、`src/foundation/filesystem/rooted-read-write-scope.ts`
- Schema　`src/contracts/schemas/foundation/portable-resource-path.schema.json`
- 测试与辅助输入　`tests/foundation/filesystem/durable-atomic-file-stage-recovery.test.ts#recoverDurableAtomicFileStagesForTargets`、`tests/foundation/filesystem/durable-atomic-file-write.test.ts#createFileAtomically`、`tests/foundation/filesystem/durable-atomic-file-write.test.ts#replaceFileAtomically`、`tests/foundation/filesystem/durable-directory-tree-publication.test.ts#publishDirectoryTreeCandidateDurably`、`tests/foundation/filesystem/rooted-read-write-scope.test.ts#withRootedReadWriteScope`

### [一次原子文件写入](../../maps/02-foundation/runtime-call-flow.md)

- 代码及输入　`src/foundation/filesystem/durable-atomic-file-stage-io.ts`、`src/foundation/filesystem/durable-atomic-file-target-io.ts`、`src/foundation/filesystem/durable-atomic-file-write.ts`、`src/foundation/filesystem/stable-file-read.ts`
- Schema　`src/contracts/schemas/foundation/portable-resource-path.schema.json`
- 测试与辅助输入　`tests/foundation/filesystem/durable-atomic-file-write.test.ts#createFileAtomically`、`tests/foundation/filesystem/durable-atomic-file-write.test.ts#replaceFileAtomically`、`tests/foundation/filesystem/stable-file-read.test.ts#readStableFile`

## 03 配置与工作区

### [共享维护事务的依赖](../../maps/03-configuration-workspace/file-dependencies.md)

- 代码及输入　`src/capabilities/workspace/maintain-workspace.ts`、`src/configuration/wakeflow-config-authority-replacement.ts`、`src/workspace/maintenance/wakeflow-maintenance-execution-intent-store.ts`、`src/workspace/maintenance/wakeflow-maintenance-execution-preview.ts`、`src/workspace/maintenance/wakeflow-maintenance-execution-transaction.ts`、`src/workspace/maintenance/wakeflow-static-materialization-step-executor.ts`
- Schema　`src/contracts/schemas/configuration/wakeflow-config.schema.json`、`src/contracts/schemas/entrypoints/wakeflow-maintenance-public-request.schema.json`、`src/contracts/schemas/workspace/maintenance-execution-intent.schema.json`
- 测试与辅助输入　`tests/capabilities/workspace/maintain-workspace-preview-exits.test.ts#previewWakeflowMaintenanceExecution`、`tests/capabilities/workspace/maintenance-crash-recovery.load.test.ts#closeOut`、`tests/configuration/wakeflow-config-authority-replacement.test.ts#replaceWakeflowConfigAuthority`、`tests/workspace/maintenance/wakeflow-maintenance-execution-transaction.test.ts#executeWakeflowMaintenanceExecutionTransaction`

### [应用中断后的第一步](../../maps/03-configuration-workspace/runtime-call-flow.md)

- 代码及输入　`src/workspace/maintenance/wakeflow-maintenance-execution-intent-store.ts`、`src/workspace/maintenance/wakeflow-maintenance-execution-transaction.ts`
- Schema　`src/contracts/schemas/configuration/wakeflow-config.schema.json`、`src/contracts/schemas/entrypoints/wakeflow-maintenance-public-request.schema.json`、`src/contracts/schemas/workspace/maintenance-execution-intent.schema.json`
- 测试与辅助输入　`tests/workspace/maintenance/wakeflow-maintenance-execution-transaction.test.ts#executeWakeflowMaintenanceExecutionTransaction`、`tests/workspace/maintenance/wakeflow-maintenance-execution-transaction.test.ts#recoverWakeflowMaintenanceExecutionTransaction`

## 04 事件与权威

### [追加路径的直接依赖](../../maps/04-governance-event-sourcing/file-dependencies.md)

- 代码及输入　`src/governance/demand/demand-append.ts`、`src/governance/demand/event-sourcing/demand-event-sourcing-command-handler.ts`、`src/governance/demand/event-sourcing/demand-event-sourcing-decider.ts`、`src/governance/demand/event-sourcing/demand-event-sourcing-repository.ts`、`src/governance/demand/event-sourcing/demand-event-stream-commit.ts`、`src/governance/demand/event-sourcing/demand-file-event-store.ts`
- Schema　`src/contracts/schemas/governance/demand/demand-event-sourcing-stored-event.schema.json`、`src/contracts/schemas/governance/demand/demand-event-stream-commit.schema.json`
- 测试与辅助输入　`tests/capabilities/tasking/service.test.ts#planFixtureTargetTask`、`tests/governance/demand/demand-event-sourcing-command-handler.test.ts#DemandEventSourcingRepository`、`tests/governance/demand/demand-event-sourcing-command-handler.test.ts#executeDemandEventSourcingCommand`、`tests/governance/demand/event-sourcing/demand-event-sourcing-snapshot-replay.test.ts`

### [幂等查找先于新命令决策](../../maps/04-governance-event-sourcing/runtime-call-flow.md)

- 代码及输入　`src/application/command/demand-append-tool.ts`、`src/governance/demand/demand-append.ts`、`src/governance/demand/event-sourcing/demand-event-sourcing-command-handler.ts`、`src/governance/demand/event-sourcing/demand-event-sourcing-decider.ts`、`src/governance/demand/event-sourcing/demand-event-sourcing-event-version-codec.ts`、`src/governance/demand/event-sourcing/demand-event-sourcing-event.ts`、`src/governance/demand/event-sourcing/demand-event-sourcing-repository.ts`、`src/governance/demand/event-sourcing/demand-event-sourcing-upcaster.ts`、`src/governance/demand/event-sourcing/demand-event-stream-commit.ts`、`src/governance/demand/event-sourcing/demand-file-event-store.ts`
- Schema　`src/contracts/schemas/governance/demand/demand-event-sourcing-stored-event.schema.json`、`src/contracts/schemas/governance/demand/demand-event-stream-commit.schema.json`、`src/contracts/schemas/governance/demand/target-result-recorded-event-data-v1.schema.json`、`src/contracts/schemas/governance/demand/target-result-recorded-event-data-v2.schema.json`、`src/contracts/schemas/governance/result/implementation-target-result-report-v2.schema.json`、`src/contracts/schemas/governance/result/target-result-v2.schema.json`
- 测试与辅助输入　`tests/governance/demand/demand-append.test.ts#appendDemandCommand`、`tests/governance/demand/demand-event-sourcing-command-handler.test.ts#executeDemandEventSourcingCommand`、`tests/governance/demand/demand-file-event-store.test.ts#DemandFileEventStore`、`tests/governance/demand/event-sourcing/demand-event-sourcing-byte-pins.test.ts#decodeDemandEventSourcingPersistedEvent`、`tests/governance/demand/event-sourcing/demand-event-sourcing-golden-replay.test.ts#DemandEventSourcingRepository`、`tests/capabilities/tasking/service.test.ts`

### [快照失效时怎样读回进度](../../maps/04-governance-event-sourcing/state-and-recovery.md)

- 代码及输入　`src/governance/demand/demand-append.ts`、`src/governance/demand/demand-interruption.ts`、`src/governance/demand/event-sourcing/demand-event-sourcing-repository.ts`、`src/governance/demand/event-sourcing/demand-event-sourcing-snapshot.ts`、`src/governance/demand/event-sourcing/demand-event-stream-commit.ts`、`src/governance/demand/event-sourcing/demand-file-event-store.ts`
- Schema　`src/contracts/schemas/governance/demand/demand-event-sourcing-snapshot.schema.json`、`src/contracts/schemas/governance/demand/demand-event-stream-commit.schema.json`
- 测试与辅助输入　`tests/governance/demand/demand-append.test.ts#appendDemandCommand`、`tests/governance/demand/demand-event-sourcing-repository.test.ts#DemandEventSourcingRepository`、`tests/governance/demand/demand-event-sourcing-repository.test.ts#audit`、`tests/governance/demand/demand-file-event-store.test.ts#recoverAppendCandidates`、`tests/governance/demand/demand-interruption.test.ts#inspectDemandRecoveryRoute`、`tests/governance/demand/event-sourcing/demand-event-sourcing-golden-replay.test.ts#auditTargetResultHistory`、`tests/governance/demand/event-sourcing/demand-event-sourcing-snapshot-replay.test.ts#DemandEventSourcingRepository`、`tests/governance/demand/event-sourcing/demand-event-sourcing-snapshot-replay.test.ts#applyDemandEventStreamCommit`

## 05 任务规划

### [一条验收要求怎样变成一份任务](../../maps/05-tasking-slice/README.md)

- 代码及输入　`src/application/command/demand-append-tool.ts`、`src/capabilities/tasking/decide.ts`、`src/capabilities/tasking/service.ts`、`src/capabilities/tasking/tool.ts`、`src/governance/demand/demand-acceptance-coverage.ts`、`src/governance/demand/demand-planning-facts.ts`、`src/governance/demand/task-package-projection-store.ts`
- Schema　`src/contracts/schemas/entrypoints/wakeflow-target-task-planning-request.schema.json`、`src/contracts/schemas/entrypoints/wakeflow-target-task-planning-result.schema.json`、`src/contracts/schemas/governance/demand/target-task-planned-event-data-v1.schema.json`、`src/contracts/schemas/governance/tasking/task-package.schema.json`
- 测试与辅助输入　`tests/capabilities/tasking/service.test.ts#planFixtureTargetTask`、`tests/governance/demand/task-package-projection-store.test.ts#materialize`、`tests/entrypoints/wakeflow-public-mcp-planning-gap.test.ts`

### [任务规划与路线读取的依赖](../../maps/05-tasking-slice/file-dependencies.md)

- 代码及输入　`src/capabilities/tasking/decide.ts`、`src/capabilities/tasking/service.ts`、`src/capabilities/tasking/tool.ts`、`src/governance/controller/demand-controller-route.ts`、`src/governance/demand/demand-planning-facts.ts`、`src/governance/demand/task-package-projection-store.ts`
- Schema　`src/contracts/schemas/entrypoints/wakeflow-target-task-planning-request.schema.json`、`src/contracts/schemas/governance/demand/target-task-planned-event-data-v1.schema.json`、`src/contracts/schemas/governance/tasking/task-package.schema.json`
- 测试与辅助输入　`tests/capabilities/tasking/decide.test.ts#derivePlanReview`、`tests/capabilities/tasking/service.test.ts#TaskPackageProjectionStore`、`tests/capabilities/tasking/service.test.ts#planFixtureTargetTask`、`tests/governance/controller/demand-controller-route-dependency-order.test.ts#readDemandControllerRoute`

### [两种任务包怎样准入](../../maps/05-tasking-slice/runtime-call-flow.md)

- 代码及输入　`src/capabilities/tasking/decide.ts`、`src/capabilities/tasking/service.ts`、`src/governance/demand/event-sourcing/demand-event-sourcing-repository.ts`、`src/governance/demand/task-package-projection-store.ts`
- Schema　`src/contracts/schemas/entrypoints/wakeflow-target-task-planning-request.schema.json`、`src/contracts/schemas/entrypoints/wakeflow-target-task-planning-result.schema.json`、`src/contracts/schemas/governance/demand/target-task-planned-event-data-v1.schema.json`、`src/contracts/schemas/governance/tasking/task-package.schema.json`
- 测试与辅助输入　`tests/capabilities/tasking/decide.test.ts#derivePlanReview`、`tests/capabilities/tasking/decide.test.ts#deriveTestPlanningBlockers`、`tests/capabilities/tasking/escalation-planning.test.ts#readDemandControllerRoute`、`tests/capabilities/tasking/service.test.ts#planFixtureTargetTask`、`tests/governance/demand/task-package-projection-store.test.ts#materialize`

## 06 投递与落地

### [有了任务包，消息就发出去了吗](../../maps/06-implementation-delivery-review/README.md)

- 代码及输入　`src/application/command/demand-append-tool.ts`、`src/capabilities/delivery/decide.ts`、`src/capabilities/delivery/prompt.ts`、`src/capabilities/delivery/service.ts`、`src/capabilities/result-review/service.ts`、`src/governance/delivery/work-claims.ts`
- Schema　`src/contracts/schemas/entrypoints/wakeflow-prepare-delivery-result.schema.json`、`src/contracts/schemas/governance/delivery/delivery-envelope.schema.json`
- 测试与辅助输入　`tests/capabilities/delivery/claim-after-committed-outcome.test.ts#inspectWorkClaim`、`tests/capabilities/delivery/decide.test.ts#derivePrepareBlockers`、`tests/capabilities/delivery/host-assets.test.ts#PREPARE_DELIVERY_TOOL`、`tests/capabilities/delivery/prepare-claim-race.test.ts#gateAppends`、`tests/capabilities/delivery/prepare-claim-race.test.ts#inspectWorkClaim`、`tests/capabilities/delivery/service.test.ts#prepareFixtureDelivery`
- 其他触发输入　`src/contracts/vocabulary/wakeflow-target-phases.ts`

### [签发和判定所用的直接依赖](../../maps/06-implementation-delivery-review/file-dependencies.md)

- 代码及输入　`src/capabilities/delivery/decide.ts`、`src/capabilities/delivery/service.ts`、`src/governance/delivery/work-claims.ts`、`src/kernel/prompt-digest.ts`
- Schema　`src/contracts/schemas/governance/delivery/delivery-envelope.schema.json`、`src/contracts/schemas/governance/delivery/delivery-outcome.schema.json`、`src/contracts/schemas/governance/delivery/delivery-rearm.schema.json`
- 测试与辅助输入　`tests/capabilities/delivery/claim-after-committed-outcome.test.ts#inspectWorkClaim`、`tests/capabilities/delivery/decide.test.ts#deriveDeliveryDisposition`、`tests/capabilities/delivery/service.test.ts#recordFixtureDeliveryOutcome`
- 其他触发输入　`src/contracts/vocabulary/wakeflow-target-phases.ts`

### [谁证明消息已经落地](../../maps/06-implementation-delivery-review/runtime-call-flow.md)

- 代码及输入　`src/capabilities/delivery/decide.ts`、`src/capabilities/delivery/service.ts`、`src/entrypoints/wakeflow-hook-observer.ts`、`src/governance/delivery/delivery-envelope.ts`、`src/governance/delivery/delivery-outcome.ts`、`src/hosts/claude-code/claude-code-host.ts`、`src/hosts/codex/codex-host.ts`、`src/kernel/hook-observations.ts`、`src/kernel/prompt-digest.ts`、`src/workspace/host/wakeflow-window-route.ts`
- Schema　`src/contracts/schemas/entrypoints/wakeflow-record-delivery-outcome-request.schema.json`、`src/contracts/schemas/governance/delivery/delivery-envelope.schema.json`、`src/contracts/schemas/governance/delivery/delivery-outcome.schema.json`、`src/contracts/schemas/governance/delivery/delivery-rearm.schema.json`
- 测试与辅助输入　`tests/capabilities/delivery/decide.test.ts#deriveDeliveryDisposition`、`tests/capabilities/delivery/decide.test.ts#landingSilenceExceeded`、`tests/capabilities/delivery/outcome-race.test.ts#recordFixtureDeliveryOutcome`、`tests/capabilities/delivery/service.test.ts#recordFixtureDeliveryOutcome`、`tests/kernel/prompt-digest.test.ts#findPromptLanding`、`tests/entrypoints/wakeflow-hook-observer.test.ts`
- 其他触发输入　`src/contracts/vocabulary/wakeflow-target-phases.ts`

### [发送前拒绝后的两条路径](../../maps/06-implementation-delivery-review/state-and-recovery.md)

- 代码及输入　`src/capabilities/delivery/decide.ts`、`src/capabilities/delivery/service.ts`、`src/capabilities/result-review/service.ts`、`src/governance/delivery/delivery-outcome.ts`、`src/governance/delivery/delivery-rearm.ts`、`src/governance/demand/model/demand-aggregate-state-delivery.ts`、`src/governance/demand/model/demand-aggregate-state-result.ts`
- Schema　`src/contracts/schemas/entrypoints/wakeflow-target-result-import-request.schema.json`、`src/contracts/schemas/governance/delivery/delivery-envelope.schema.json`、`src/contracts/schemas/governance/delivery/delivery-outcome.schema.json`、`src/contracts/schemas/governance/delivery/delivery-rearm.schema.json`、`src/contracts/schemas/governance/demand/delivery-outcome-recorded-event-data-v1.schema.json`、`src/contracts/schemas/governance/demand/delivery-rearmed-event-data-v1.schema.json`、`src/contracts/schemas/governance/demand/demand-aggregate-state.schema.json`、`src/contracts/schemas/governance/demand/target-result-recorded-event-data-v2.schema.json`、`src/contracts/schemas/governance/result/target-result-v2.schema.json`
- 测试与辅助输入　`tests/capabilities/delivery/claim-after-committed-outcome.test.ts#inspectWorkClaim`、`tests/capabilities/delivery/decide.test.ts#deriveRearmBlockers`、`tests/capabilities/delivery/service.test.ts#recordFixtureDeliveryOutcome`、`tests/capabilities/result-review/completion-after-replace.test.ts#importFixtureImplementationResult`、`tests/capabilities/result-review/service-import-and-callback.test.ts#importFixtureImplementationResult`、`tests/capabilities/result-review/service-import-and-callback.test.ts#rearmCallback`、`tests/governance/demand/demand-aggregate-state.test.ts#rearmDeliveryInDemandAggregateState`、`tests/governance/demand/demand-aggregate-state.test.ts#recordDeliveryOutcomeInDemandAggregateState`、`tests/governance/demand/demand-aggregate-state.test.ts#recordTargetResultInDemandAggregateState`
- 其他触发输入　`src/contracts/vocabulary/wakeflow-target-phases.ts`

## 07 评审与生命周期

### [窗口说做完了，谁来决定接受](../../maps/07-review-rework-completion/README.md)

- 代码及输入　`src/application/observation/target-completion-sessions.ts`、`src/capabilities/result-review/decide.ts`、`src/capabilities/result-review/service.ts`、`src/governance/demand/event-sourcing/demand-event-sourcing-decider.ts`、`src/governance/demand/model/demand-aggregate-state-review.ts`、`src/governance/result/target-result-callback.ts`
- Schema　`src/contracts/schemas/entrypoints/wakeflow-implementation-review-decision-request.schema.json`、`src/contracts/schemas/governance/demand/controller-target-review-decided-event-data-v1.schema.json`、`src/contracts/schemas/governance/demand/target-result-recorded-event-data-v2.schema.json`
- 测试与辅助输入　`tests/capabilities/result-review/completion-after-replace.test.ts#inspectFixtureReview`、`tests/capabilities/result-review/rework-brake.test.ts#decideFixtureImplementation`、`tests/capabilities/result-review/service-implementation-review-and-inspection.test.ts#IMPLEMENTATION_REVIEW_DECISION_TOOL`、`tests/capabilities/result-review/service-implementation-review-and-inspection.test.ts#inspectFixtureReview`、`tests/capabilities/result-review/service-import-and-callback.test.ts#importFixtureImplementationResult`

### [工作会话和控制会话证明不同事实](../../maps/07-review-rework-completion/callback-trust-and-review.md)

- 代码及输入　`src/application/observation/cleared-session-chain-read.ts`、`src/application/observation/cleared-session-link.ts`、`src/application/observation/target-completion-sessions.ts`、`src/capabilities/result-review/decide.ts`、`src/capabilities/result-review/service.ts`、`src/governance/result/target-result-callback.ts`、`src/kernel/prompt-digest.ts`
- Schema　`src/contracts/schemas/entrypoints/wakeflow-target-result-review-inspection-result.schema.json`、`src/contracts/schemas/governance/demand/target-result-recorded-event-data-v2.schema.json`
- 测试与辅助输入　`tests/application/observation/cleared-session-chain-read.test.ts#readClearedChainBack`、`tests/application/observation/target-completion-sessions.test.ts#completionChainEnds`、`tests/application/observation/target-completion-sessions.test.ts#targetCompletionSessions`、`tests/capabilities/result-review/completion-after-replace.test.ts#IMPLEMENTATION_REVIEW_DECISION_TOOL`、`tests/capabilities/result-review/completion-after-replace.test.ts#importFixtureImplementationResult`、`tests/capabilities/result-review/completion-after-replace.test.ts#inspectFixtureReview`、`tests/capabilities/result-review/service-implementation-review-and-inspection.test.ts#inspectFixtureReview`

### [报告与收尾分别依赖什么](../../maps/07-review-rework-completion/file-dependencies.md)

- 代码及输入　`src/capabilities/demand/archive.ts`、`src/capabilities/demand/lifecycle-journal.ts`、`src/capabilities/demand/lifecycle.ts`、`src/capabilities/result-review/decide.ts`、`src/capabilities/result-review/prompt.ts`、`src/capabilities/result-review/service.ts`、`src/governance/result/target-result-callback.ts`
- Schema　`src/contracts/schemas/governance/demand/target-result-recorded-event-data-v2.schema.json`、`src/contracts/schemas/governance/lifecycle/demand-lifecycle-journal.schema.json`
- 测试与辅助输入　`tests/capabilities/demand/lifecycle-journal-replay.test.ts#recoverCompletion`、`tests/capabilities/demand/lifecycle-journal-replay.test.ts#recoverContinuation`、`tests/capabilities/result-review/completion-after-replace.test.ts#inspectFixtureReview`、`tests/capabilities/result-review/service-implementation-review-and-inspection.test.ts#inspectFixtureReview`、`tests/capabilities/result-review/service-import-and-callback.test.ts#importFixtureImplementationResult`

### [从报告构造控制窗口回调](../../maps/07-review-rework-completion/runtime-call-flow.md)

- 代码及输入　`src/capabilities/result-review/prompt.ts`、`src/capabilities/result-review/service.ts`、`src/governance/result/target-result-callback.ts`
- Schema　`src/contracts/schemas/entrypoints/wakeflow-target-result-import-result.schema.json`、`src/contracts/schemas/governance/demand/target-result-recorded-event-data-v2.schema.json`
- 测试与辅助输入　`tests/capabilities/result-review/reported-commit-evidence.test.ts#importReport`、`tests/capabilities/result-review/service-import-and-callback.test.ts#importFixtureImplementationResult`

## 08 测试合同

### [工作集的三个读者](../../maps/08-real-environment-testing/file-dependencies.md)

- 代码及输入　`src/capabilities/delivery/service.ts`、`src/capabilities/result-review/service.ts`、`src/governance/demand/demand-test-step-views.ts`、`src/governance/result/test-step-view.ts`、`src/governance/result/test-target-result.ts`
- Schema　`src/contracts/schemas/governance/result/test-target-result-report-v2.schema.json`、`src/contracts/schemas/governance/tasking/task-package.schema.json`、`src/contracts/schemas/governance/testing/test-execution-attempt.schema.json`
- 测试与辅助输入　`tests/capabilities/result-review/test-review-rerun-scope.test.ts#attemptRound`、`tests/capabilities/result-review/test-step-states-retest.test.ts#attemptRound`、`tests/governance/demand/demand-test-step-views.test.ts#demandTestStepViews`
- 其他触发输入　`src/contracts/vocabulary/test-step-vocabulary.ts`

### [测试决定如何使用全合同结论](../../maps/08-real-environment-testing/runtime-call-flow.md)

- 代码及输入　`assets/agent-text/skills/wakeflow-test/SKILL.md`、`src/application/observation/window-judgment.ts`、`src/capabilities/result-review/decide.ts`、`src/capabilities/result-review/service.ts`、`src/governance/result/test-step-view.ts`、`src/governance/result/test-target-result-report.ts`
- Schema　`src/contracts/schemas/entrypoints/wakeflow-test-review-decision-request.schema.json`、`src/contracts/schemas/governance/result/test-target-result-report-v2.schema.json`、`src/contracts/schemas/governance/review/controller-test-review-decision.schema.json`、`src/contracts/schemas/governance/testing/test-execution-attempt.schema.json`
- 测试与辅助输入　`tests/capabilities/result-review/completion-redo.test.ts#decideTest`、`tests/capabilities/result-review/decide.test.ts#deriveCompletionQuiet`、`tests/capabilities/result-review/test-review-rerun-scope.test.ts#attemptRound`、`tests/capabilities/result-review/test-step-states-stop.test.ts#stoppedRun`、`tests/governance/result/test-step-view.test.ts#deriveUnionVerdict`、`tests/governance/result/test-target-result-report.test.ts#createTestTargetResultReport`
- 其他触发输入　`src/contracts/vocabulary/test-step-vocabulary.ts`

### [有效通过、失败和未决的来源](../../maps/08-real-environment-testing/step-working-set.md)

- 代码及输入　`src/capabilities/result-review/service.ts`、`src/capabilities/tasking/service.ts`、`src/governance/demand/demand-test-step-views.ts`、`src/governance/demand/model/demand-aggregate-state-lifecycle.ts`、`src/governance/demand/model/demand-aggregate-state-review.ts`、`src/governance/result/test-step-view.ts`、`src/governance/result/test-target-result.ts`
- Schema　`src/contracts/schemas/governance/demand/decision-recorded-event-data-v1.schema.json`、`src/contracts/schemas/governance/demand/product-defect-remediation-authorized-event-data-v1.schema.json`、`src/contracts/schemas/governance/result/test-target-result-report-v2.schema.json`、`src/contracts/schemas/governance/review/controller-test-review-decision.schema.json`、`src/contracts/schemas/governance/tasking/task-package.schema.json`、`src/contracts/schemas/governance/testing/test-execution-attempt.schema.json`
- 测试与辅助输入　`tests/capabilities/result-review/service-test-contract-replacement.test.ts#TEST_REVIEW_DECISION_TOOL`、`tests/capabilities/result-review/service-test-contract-replacement.test.ts#planFixtureTestTask`、`tests/capabilities/result-review/service-test-review.test.ts#testDecision`、`tests/capabilities/result-review/test-step-states-replacement.test.ts#supersedeAndInspect`、`tests/capabilities/result-review/test-step-states-retest.test.ts#planFixtureTestTask`、`tests/governance/demand/demand-test-step-views.test.ts#demandTestStepViews`、`tests/governance/result/test-step-view.test.ts#deriveStepViews`
- 其他触发输入　`src/contracts/vocabulary/test-step-vocabulary.ts`

## 09 公共入口与宿主

### [端点、宿主与共享端口的引用](../../maps/09-public-mcp-host-seams/file-dependencies.md)

- 代码及输入　`src/capabilities/endpoint/service.ts`、`src/hosts/claude-code/claude-code-host.ts`、`src/hosts/claude-code/claude-code-window-steps.ts`、`src/hosts/claude-code/claude-code-window-transport-ports.ts`、`src/hosts/codex/codex-host.ts`、`src/hosts/codex/codex-window-transport-port.ts`、`src/workspace/host-runtime/wakeflow-window-transport-port.ts`
- Schema　`src/contracts/schemas/configuration/wakeflow-config.schema.json`、`src/contracts/schemas/entrypoints/wakeflow-window-host-binding-registration-request.schema.json`
- 测试与辅助输入　`tests/capabilities/endpoint/service.test.ts#WINDOW_BINDING_TOOL`、`tests/hosts/claude-code/claude-code-window-presence-steps.test.ts#claudeCodeDesktopWindowTransportPort`、`tests/hosts/claude-code/claude-code-window-presence-steps.test.ts#claudeCodeTmuxWindowTransportPort`、`tests/hosts/codex/codex-window-transport-port.test.ts#codexWindowTransportPort`
- 其他触发输入　`src/hosts/claude-code/wakeflow-workspace-host-resource-profile.ts`

### [启动列出工具与调用授权](../../maps/09-public-mcp-host-seams/runtime-call-flow.md)

- 代码及输入　`src/contracts/vocabulary/wakeflow-role-tool-access.ts`、`src/entrypoints/wakeflow-caller-role-gate.ts`、`src/entrypoints/wakeflow-caller-window.ts`、`src/entrypoints/wakeflow-public-mcp-server.ts`、`src/entrypoints/wakeflow-public-mcp-tool.ts`
- Schema　`src/contracts/schemas/configuration/wakeflow-config.schema.json`
- 测试与辅助输入　`tests/entrypoints/wakeflow-caller-role-gate.test.ts#createWakeflowCallerRoleGate`、`tests/entrypoints/wakeflow-caller-role-gate.test.ts#resolveWakeflowListedRole`、`tests/entrypoints/wakeflow-caller-window.test.ts#createWakeflowCallerWindowResolver`
- 其他触发输入　`src/hosts/claude-code/wakeflow-workspace-host-resource-profile.ts`

## 10 业务接力

### [快速需求直接复用的工具](../../maps/10-end-to-end-business-flow/file-dependencies.md)

- 代码及输入　`src/capabilities/delivery/tool.ts`、`src/capabilities/demand/tool.ts`、`src/capabilities/requirement/tool.ts`、`src/capabilities/tasking/tool.ts`、`src/entrypoints/wakeflow-public-mcp-quick-demand.ts`
- Schema　`src/contracts/schemas/entrypoints/wakeflow-quick-demand-request.schema.json`、`src/contracts/schemas/entrypoints/wakeflow-quick-demand-result.schema.json`
- 测试与辅助输入　`tests/entrypoints/wakeflow-caller-pod-replay.test.ts#quickApply`、`tests/entrypoints/wakeflow-public-mcp-quick-demand.test.ts#quickDemand`

### [快速需求的四步调用](../../maps/10-end-to-end-business-flow/runtime-call-flow.md)

- 代码及输入　`src/capabilities/delivery/tool.ts`、`src/capabilities/tasking/tool.ts`、`src/entrypoints/wakeflow-public-mcp-quick-demand.ts`
- Schema　`src/contracts/schemas/entrypoints/wakeflow-quick-demand-request.schema.json`、`src/contracts/schemas/entrypoints/wakeflow-quick-demand-result.schema.json`
- 测试与辅助输入　`tests/entrypoints/wakeflow-caller-pod-replay.test.ts#quickApply`、`tests/entrypoints/wakeflow-public-mcp-quick-demand.test.ts#quickDemand`

## 11 内核与命令

### [同一条命令怎样避免误写或重复执行](../../maps/11-kernel/README.md)

- 代码及输入　`src/application/command/publication-tool.ts`、`src/capabilities/demand/lifecycle.ts`、`src/capabilities/demand/service.ts`、`src/capabilities/endpoint/service.ts`、`src/capabilities/evidence/service.ts`、`src/entrypoints/wakeflow-public-mcp-tool.ts`、`src/governance/demand/demand-append.ts`、`src/kernel/command-shell.ts`、`src/kernel/error.ts`、`src/kernel/public-request.ts`、`src/kernel/publication-transaction.ts`、`src/kernel/redaction.ts`、`src/kernel/workspace-operation-scope.ts`
- Schema　—
- 测试与辅助输入　`tests/kernel/command-shell.test.ts#runCommandShell`、`tests/kernel/publication-transaction.test.ts#runPublicationTransaction`、`tests/kernel/workspace-operation-scope.test.ts#withWorkspaceOperationScope`

### [外壳与作用域导入](../../maps/11-kernel/file-dependencies.md)

- 代码及输入　`src/application/command/publication-tool.ts`、`src/foundation/filesystem/rooted-read-write-scope.ts`、`src/kernel/command-shell.ts`、`src/kernel/public-request.ts`、`src/kernel/publication-transaction.ts`、`src/kernel/redaction.ts`、`src/kernel/workspace-operation-scope.ts`
- Schema　—
- 测试与辅助输入　`tests/kernel/command-shell.test.ts#runCommandShell`、`tests/kernel/publication-transaction.test.ts#runPublicationTransaction`、`tests/kernel/workspace-operation-scope.test.ts#withWorkspaceOperationScope`

### [异常怎样变成可返回的字段](../../maps/11-kernel/runtime-call-flow.md)

- 代码及输入　`src/entrypoints/wakeflow-public-mcp-tool.ts`、`src/kernel/command-shell.ts`、`src/kernel/error.ts`、`src/kernel/incident.ts`
- Schema　—
- 测试与辅助输入　`tests/kernel/command-shell.test.ts#runCommandShell`、`tests/kernel/error.test.ts#failIo`、`tests/kernel/error.test.ts#toWakeflowError`

## 12 执行端点

### [绑定写者与窗口判断的导入](../../maps/12-endpoint/file-dependencies.md)

- 代码及输入　`src/application/observation/window-facts.ts`、`src/application/observation/window-judgment.ts`、`src/capabilities/endpoint/decide.ts`、`src/capabilities/endpoint/service.ts`、`src/governance/pod/pod-worktree-receipts.ts`、`src/workspace/window-runtime/wakeflow-window-host-binding-store.ts`
- Schema　`src/contracts/schemas/entrypoints/wakeflow-window-host-binding-registration-request.schema.json`、`src/contracts/schemas/entrypoints/wakeflow-window-host-binding-registration-result.schema.json`、`src/contracts/schemas/workspace/window-host-binding.schema.json`
- 测试与辅助输入　`tests/application/observation/window-judgment.test.ts#judgeWindow`、`tests/capabilities/endpoint/decide.test.ts#decideEndpointCommand`、`tests/capabilities/endpoint/nudge-limit.test.ts#judged`、`tests/capabilities/endpoint/service.test.ts#WINDOW_BINDING_TOOL`

### [为什么锁外读到空闲仍会被拒](../../maps/12-endpoint/runtime-call-flow.md)

- 代码及输入　`src/capabilities/endpoint/decide.ts`、`src/capabilities/endpoint/service.ts`、`src/workspace/host-runtime/wakeflow-window-locator-store.ts`、`src/workspace/window-runtime/wakeflow-window-host-binding-store.ts`
- Schema　`src/contracts/schemas/entrypoints/wakeflow-window-host-binding-registration-request.schema.json`、`src/contracts/schemas/entrypoints/wakeflow-window-host-binding-registration-result.schema.json`、`src/contracts/schemas/workspace/window-host-binding.schema.json`
- 测试与辅助输入　`tests/capabilities/endpoint/service.test.ts#WINDOW_BINDING_TOOL`

## 13 需求与看板

### [需求切片到记录发布器](../../maps/13-requirement/file-dependencies.md)

- 代码及输入　`src/capabilities/requirement/decide.ts`、`src/capabilities/requirement/service.ts`、`src/governance/ledger/ledger-authority-store.ts`、`src/governance/ledger/ledger-record-publisher.ts`、`src/governance/ledger/requirement-board.ts`
- Schema　`src/contracts/schemas/entrypoints/wakeflow-requirement-publication-request.schema.json`、`src/contracts/schemas/governance/board/requirement-claim-state.schema.json`、`src/contracts/schemas/governance/ledger/requirement-record.schema.json`
- 测试与辅助输入　`tests/capabilities/requirement/decide.test.ts#analyzePackageDocuments`、`tests/capabilities/requirement/service.test.ts#PUBLISH_REQUIREMENT_TOOL`

### [新记录怎样进入账本](../../maps/13-requirement/runtime-call-flow.md)

- 代码及输入　`src/capabilities/requirement/service.ts`、`src/governance/ledger/ledger-authority-store.ts`、`src/governance/ledger/ledger-record-publisher.ts`
- Schema　`src/contracts/schemas/entrypoints/wakeflow-requirement-publication-request.schema.json`、`src/contracts/schemas/governance/board/requirement-claim-state.schema.json`、`src/contracts/schemas/governance/ledger/requirement-record.schema.json`
- 测试与辅助输入　`tests/capabilities/requirement/service.test.ts#PUBLISH_REQUIREMENT_TOOL`

## 14 受管证据

### [捕获、事务和结算的依赖](../../maps/14-evidence/file-dependencies.md)

- 代码及输入　`src/capabilities/evidence/service.ts`、`src/governance/evidence-publication/managed-evidence-capture-planning-service.ts`、`src/governance/evidence-publication/managed-evidence-publication-application-service.ts`、`src/governance/evidence-publication/managed-evidence-publication-transaction-settlement.ts`
- Schema　`src/contracts/schemas/governance/demand/managed-evidence-recorded-event-data-v1.schema.json`、`src/contracts/schemas/governance/evidence/managed-evidence-manifest.schema.json`、`src/contracts/schemas/governance/evidence/managed-evidence-publication-transaction.schema.json`
- 测试与辅助输入　`tests/capabilities/evidence/service.test.ts#RECORD_EVIDENCE_TOOL`、`tests/governance/evidence-publication/managed-evidence-publication-application-service.test.ts#ManagedEvidencePublicationApplicationService`

### [中断后何时重读来源](../../maps/14-evidence/runtime-call-flow.md)

- 代码及输入　`src/governance/evidence-publication/managed-evidence-publication-application-service.ts`、`src/governance/evidence-publication/managed-evidence-publication-payload-materializer.ts`、`src/governance/evidence-publication/managed-evidence-publication-stage-materializer.ts`、`src/governance/evidence-publication/managed-evidence-publication-transaction-settlement.ts`
- Schema　`src/contracts/schemas/governance/demand/managed-evidence-recorded-event-data-v1.schema.json`、`src/contracts/schemas/governance/evidence/managed-evidence-manifest.schema.json`、`src/contracts/schemas/governance/evidence/managed-evidence-publication-transaction.schema.json`
- 测试与辅助输入　`tests/capabilities/evidence/evidence-crash-recovery.load.test.ts#RECORD_EVIDENCE_TOOL`、`tests/capabilities/evidence/evidence-crash-recovery.load.test.ts#followStatus`、`tests/governance/evidence-publication/managed-evidence-publication-application-service.test.ts#ManagedEvidencePublicationApplicationService`

## 15 Pod 隔离

### [配置、窗口和检出各自的依赖](../../maps/15-pod/file-dependencies.md)

- 代码及输入　`src/capabilities/pod/decide.ts`、`src/capabilities/pod/service.ts`、`src/configuration/wakeflow-config-authority-replacement.ts`、`src/governance/pod/pod-state.ts`、`src/governance/pod/pod-worktree-receipts.ts`
- Schema　`src/contracts/schemas/configuration/wakeflow-config.schema.json`、`src/contracts/schemas/entrypoints/wakeflow-pod-request.schema.json`、`src/contracts/schemas/entrypoints/wakeflow-pod-result.schema.json`
- 测试与辅助输入　`tests/capabilities/pod/close-crash-occupied.test.ts#POD_TOOL`、`tests/capabilities/pod/decide.test.ts#derivePodState`、`tests/capabilities/pod/decide.test.ts#derivePodWindows`、`tests/capabilities/pod/service.test.ts#POD_TOOL`

### [从关闭意向到移除配置](../../maps/15-pod/runtime-call-flow.md)

- 代码及输入　`src/capabilities/pod/service.ts`、`src/configuration/wakeflow-config-authority-replacement.ts`、`src/governance/pod/pod-mutation-lock.ts`、`src/governance/pod/pod-worktree-receipts.ts`
- Schema　`src/contracts/schemas/configuration/wakeflow-config.schema.json`、`src/contracts/schemas/entrypoints/wakeflow-pod-request.schema.json`、`src/contracts/schemas/entrypoints/wakeflow-pod-result.schema.json`
- 测试与辅助输入　`tests/capabilities/pod/close-crash-occupied.test.ts#POD_TOOL`、`tests/capabilities/pod/service.test.ts#POD_TOOL`

## 16 观察与投影

### [读工具与共享观察的导入](../../maps/16-observation/file-dependencies.md)

- 代码及输入　`src/application/observation/active-projection-facts.ts`、`src/application/observation/window-runtime.ts`、`src/application/observation/workspace-observation.ts`、`src/capabilities/observation/decide.ts`、`src/capabilities/observation/service.ts`、`src/governance/demand/demand-verify-gates.ts`
- Schema　`src/contracts/schemas/entrypoints/wakeflow-status-result.schema.json`、`src/contracts/schemas/entrypoints/wakeflow-verify-result.schema.json`
- 测试与辅助输入　`tests/capabilities/observation/decide.test.ts#deriveWindowRuntime`、`tests/capabilities/observation/decide.test.ts#deriveWorkspaceGates`、`tests/capabilities/observation/service.test.ts#STATUS_TOOL`、`tests/capabilities/observation/service.test.ts#VERIFY_TOOL`

### [哪些检查共同决定 verify 的结果](../../maps/16-observation/runtime-call-flow.md)

- 代码及输入　`src/capabilities/observation/decide.ts`、`src/capabilities/observation/service.ts`、`src/governance/demand/demand-verify-gates.ts`
- Schema　`src/contracts/schemas/entrypoints/wakeflow-verify-result.schema.json`
- 测试与辅助输入　`tests/capabilities/observation/decide.test.ts#deriveWorkspaceGates`、`tests/capabilities/observation/decide.test.ts#summarizeGates`、`tests/capabilities/observation/detached.test.ts#VERIFY_TOOL`、`tests/capabilities/observation/service.test.ts#VERIFY_TOOL`

## 17 合同、制品与维护

### [构建、检查和安装预检的直接导入](../../maps/17-artifacts-and-contracts/file-dependencies.md)

- 代码及输入　`tooling/artifacts/build-plugin-artifacts.ts`、`tooling/artifacts/check-plugin-artifacts.ts`、`tooling/artifacts/inspect-local-installation.ts`、`tooling/artifacts/plugin-dependency-closure.ts`、`tooling/artifacts/plugin-metadata.ts`
- Schema　—
- 测试与辅助输入　`tests/artifacts/immutable-local-installation.test.ts#inspectLocalInstallation`、`tests/artifacts/plugin-artifact-check.test.ts#checkWakeflowPluginArtifacts`、`tests/artifacts/plugin-artifacts.test.ts#buildWakeflowPluginArtifacts`
- 其他触发输入　`assets/release/version.json`

### [怎样判断制品与源码重建一致](../../maps/17-artifacts-and-contracts/runtime-call-flow.md)

- 代码及输入　`tooling/artifacts/build-plugin-artifacts.ts`、`tooling/artifacts/check-plugin-artifacts.ts`、`tooling/artifacts/inspect-local-installation.ts`、`tooling/release/check-release-consistency.ts`
- Schema　—
- 测试与辅助输入　`tests/artifacts/plugin-artifact-check.test.ts#checkMarketplaces`、`tests/artifacts/plugin-artifact-check.test.ts#checkWakeflowPluginArtifacts`、`tests/artifacts/plugin-artifact-check.test.ts#jsonStructurallyEqual`、`tests/artifacts/plugin-artifact-check.test.ts#verifyArtifactAgainstManifest`、`tests/release/check-release-consistency.test.ts#checkWakeflowReleaseConsistency`、`tests/artifacts/immutable-local-installation.test.ts`
- 其他触发输入　`assets/release/version.json`、`package.json`
