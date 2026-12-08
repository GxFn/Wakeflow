import { computeWakeflowConfigDigest, } from "../../configuration/wakeflow-config.js";
import { readWakeflowConfigAuthoritySnapshot, readWakeflowDetachedConfigRecord, WakeflowConfigAuthoritySnapshotError, } from "../../configuration/wakeflow-config-authority-snapshot.js";
import { ModuleError } from "../../foundation/error/module-error.js";
import { OperationAbortedError, throwIfAborted } from "../../foundation/node/abort-signal.js";
import { WakeflowError } from "../../kernel/error.js";
import { settleStagesOfDeadWritersStrictly } from "../../kernel/workspace-locks.js";
import { createWakeflowWorkspaceStaticResourceMatrix } from "../wakeflow-workspace-static-resource-matrix.js";
import { assertWakeflowHostMaintenanceContributionCapability, WakeflowHostMaintenanceCapabilityError, } from "./wakeflow-host-maintenance-capability.js";
import { createWakeflowMaintenanceExecutionIntent, reconstructWakeflowMaintenanceExecutionFromIntent, } from "./wakeflow-maintenance-execution-intent.js";
import { assertWakeflowMaintenanceExecutionIntentCapacity, assertWakeflowMaintenanceIntentIsOnlyTransaction, checkpointWakeflowMaintenanceExecutionIntent, peekWakeflowMaintenanceIntentWriter, publishWakeflowMaintenanceExecutionIntent, readWakeflowMaintenanceExecutionIntent, readWakeflowMaintenanceExecutionIntentOrNull, retireWakeflowMaintenanceExecutionIntent, WakeflowMaintenanceExecutionIntentStoreError, } from "./wakeflow-maintenance-execution-intent-store.js";
import { previewWakeflowMaintenanceExecution, WakeflowMaintenanceExecutionPreviewError, } from "./wakeflow-maintenance-execution-preview.js";
import { WakeflowMaintenanceGateError, withExistingWakeflowMaintenanceGate, withWakeflowMaintenanceGate, } from "./wakeflow-maintenance-gate.js";
import { createWakeflowMaintenanceOperationId, wakeflowMaintenanceIntentRef, } from "./wakeflow-maintenance-operation-id.js";
import { isWakeflowDetachAction, WakeflowStaticMaterializationPreviewError, wakeflowStaticMaterializationActionUsesCurrentConfig, } from "./wakeflow-static-materialization-preview-contract.js";
import { executeWakeflowStaticMaterializationStep } from "./wakeflow-static-materialization-step-executor.js";
import { WakeflowWorkspaceCoreLayoutInspectionError } from "./wakeflow-workspace-core-layout-inspection.js";
/** 聚合 maintenance transaction 失败的稳定、脱敏错误。 */
export class WakeflowMaintenanceExecutionTransactionError extends ModuleError {
    static code = "wakeflow-maintenance-execution-transaction";
    operationId;
    /** `artifact-mismatch` 时写下被中断事务的那一版制品；其余原因为 null。 */
    writerVersion;
    constructor(reason, path, operationId, writerVersion = null, options) {
        super(reason, path, options);
        this.operationId = operationId;
        this.writerVersion = writerVersion;
    }
}
function fail(reason, path, operationId = null, cause) {
    throw new WakeflowMaintenanceExecutionTransactionError(reason, path, operationId, null, cause === undefined ? undefined : { cause });
}
/**
 * 被中断的事务是另一版制品写下的，而本构建读不了它的意图、或按它重算不出同一份计划（open-items B8）：
 * 说出那一版，让用户用它去恢复。写者戳相同（或两边都没有戳）时不是这种情况，照原来的原因失败。
 */
function failIfWrittenByAnotherArtifact(written, running, operationId, cause) {
    if (written === null || written.manifestDigest === running?.manifestDigest)
        return;
    throw new WakeflowMaintenanceExecutionTransactionError("artifact-mismatch", "$intent", operationId, written.version, cause === undefined ? undefined : { cause });
}
/** 事务登记之后的中止带上操作标识：Agent 只凭它调用 recover，所以这里不让中止原样穿出。 */
function assertNotAborted(signal, operationId) {
    if (signal?.aborted === true)
        fail("aborted", "$signal", operationId);
}
function effectiveSignal(requestSignal, optionSignal) {
    if (requestSignal !== undefined && optionSignal !== undefined && requestSignal !== optionSignal) {
        fail("input", "$options.signal");
    }
    return optionSignal ?? requestSignal;
}
/** 请求换上本次执行的取消信号。 */
function requestWithSignal(request, signal) {
    return Object.freeze({
        action: request.action,
        desiredConfig: request.desiredConfig,
        currentHostProfile: request.currentHostProfile,
        hostProfiles: request.hostProfiles,
        ...(signal === undefined ? {} : { signal }),
    });
}
async function currentConfigSnapshot(root, signal, operationId = null) {
    try {
        return await readWakeflowConfigAuthoritySnapshot(root, signal === undefined ? undefined : { signal });
    }
    catch (error) {
        if (error instanceof WakeflowConfigAuthoritySnapshotError && error.reason === "source") {
            return null;
        }
        if (error instanceof WakeflowConfigAuthoritySnapshotError) {
            fail("source-config", "$config", operationId, error);
        }
        throw error;
    }
}
function parseCapability(plan, value) {
    if (plan.hostContribution === null) {
        if (value !== undefined)
            fail("capability", "$capability");
        return undefined;
    }
    if (value === undefined)
        fail("capability", "$capability");
    try {
        assertWakeflowHostMaintenanceContributionCapability(value, plan.hostContribution);
    }
    catch (error) {
        if (error instanceof WakeflowHostMaintenanceCapabilityError) {
            fail("capability", error.path, null, error);
        }
        throw error;
    }
    return value;
}
function assertRequestMatchesPlan(plan, request) {
    if (request.action !== plan.sharedPreview.action ||
        request.currentHostProfile.hostId !== plan.hostId ||
        createWakeflowWorkspaceStaticResourceMatrix(request.currentHostProfile).matrixDigest !==
            plan.sharedPreview.matrixDigest) {
        fail("input", "$request");
    }
}
/** 退役配置记录（ADR-0024 终态）：不在为 null；读不出即源 Config 不可信。 */
async function detachedConfigRecord(root, signal, operationId) {
    try {
        return await readWakeflowDetachedConfigRecord(root, signal === undefined ? undefined : { signal });
    }
    catch (error) {
        if (error instanceof WakeflowConfigAuthoritySnapshotError) {
            fail("source-config", "$detached", operationId, error);
        }
        throw error;
    }
}
/**
 * 终态核对：publish-config 之后配置文件带期望摘要；detach-workspace 的 retire-config 之后配置文件
 * 不在而退役文件带同一摘要（ADR-0024）。
 */
async function assertTerminalConfig(root, plan, operationId) {
    const expected = plan.sharedPreview.desiredConfigDigest;
    if (expected === null)
        fail("terminal-closure", "$config", operationId);
    const current = await currentConfigSnapshot(root, undefined, operationId);
    if (plan.sharedPreview.action === "detach-workspace") {
        const retired = await detachedConfigRecord(root, undefined, operationId);
        if (current !== null || retired?.configDigest !== expected) {
            fail("terminal-closure", "$config", operationId);
        }
        return;
    }
    if (current?.configDigest !== expected) {
        fail("terminal-closure", "$config", operationId);
    }
}
/**
 * 宿主操作拿到的 Config：退出路径一律是当前 Config——要清理的就是它声明的托管面（ADR-0024）；
 * reconcile 也是当前 Config；fresh 与 reconfigure 是期望 Config。
 */
function hostConfigForExecution(request, sourceConfig, operationId) {
    const config = isWakeflowDetachAction(request.action) ||
        wakeflowStaticMaterializationActionUsesCurrentConfig(request.action)
        ? sourceConfig
        : request.desiredConfig;
    if (config === null)
        fail("source-config", "$config", operationId);
    return config;
}
function receipt(step, disposition, observationDigest) {
    return Object.freeze({
        stepId: step.stepId,
        boundary: step.boundary,
        disposition,
        observationDigest,
    });
}
async function executeStep(root, context, plan, request, sourceConfig, capability, stepId, recoveringAffectedOperation, signal) {
    const step = plan.steps.find((entry) => entry.stepId === stepId);
    if (step === undefined)
        fail("step", `$step:${stepId}`, context.operationId);
    if (step.boundary === "shared-static") {
        try {
            const executed = await executeWakeflowStaticMaterializationStep(root, context, plan.sharedPreview, request, stepId, {
                sourceConfig,
                recoveringAffectedStep: recoveringAffectedOperation,
                ...(signal === undefined ? {} : { signal }),
            });
            return receipt(step, executed.disposition, executed.observationDigest);
        }
        catch (error) {
            if (error instanceof OperationAbortedError) {
                fail("aborted", "$signal", context.operationId, error);
            }
            // 步骤里的任何模块失败（以及步骤内 owner 抛出的公共错误）都是这一步失败，带上恢复要用的操作标识。
            if (error instanceof ModuleError || error instanceof WakeflowError) {
                fail("step", `$step:${stepId}`, context.operationId, error);
            }
            throw error;
        }
    }
    if (capability === undefined) {
        fail("capability", "$capability", context.operationId);
    }
    const operation = plan.hostContribution?.operations.find((entry) => entry.operationId === step.operationId);
    if (operation === undefined ||
        operation.payloadDigest !== step.payloadDigest ||
        operation.targetDigest !== step.targetDigest) {
        fail("step", `$step:${stepId}`, context.operationId);
    }
    try {
        const executed = await capability.executeOperation(root, context, {
            config: hostConfigForExecution(request, sourceConfig, context.operationId),
            profile: request.currentHostProfile,
            operation,
            recoveringAffectedOperation,
            ...(signal === undefined ? {} : { signal }),
        });
        if (executed.operationId !== operation.operationId ||
            executed.observationDigest !== operation.targetDigest) {
            fail("step", `$step:${stepId}`, context.operationId);
        }
        return receipt(step, executed.disposition, executed.observationDigest);
    }
    catch (error) {
        if (error instanceof WakeflowMaintenanceExecutionTransactionError) {
            throw error;
        }
        assertNotAborted(signal, context.operationId);
        fail("step", `$step:${stepId}`, context.operationId, error);
    }
}
/**
 * 从意图的计数接着把步骤做完：做一步、记一次。`recovery` 时计数指着的那一步可能已经开始，按
 * "可能只做了一半"重做；其后的步骤照常。
 */
async function advanceIntent(root, context, sourceValue, plan, request, sourceConfig, capability, recovery, signal) {
    let source = sourceValue;
    const receipts = [];
    let replayingAffected = recovery;
    while (source.intent.completedSteps < plan.steps.length) {
        assertNotAborted(signal, context.operationId);
        const stepId = plan.steps[source.intent.completedSteps]?.stepId;
        if (stepId === undefined)
            fail("intent", "$intent", context.operationId);
        receipts.push(await executeStep(root, context, plan, request, sourceConfig, capability, stepId, replayingAffected, signal));
        source = await checkpointWakeflowMaintenanceExecutionIntent(root, context, source);
        replayingAffected = false;
    }
    // 最后一步记下之后、收尾之前仍然认一次取消：与此前在"记为终态"之前认取消的位置相同，留下的是
    // 一份全部做完的 intent，由恢复退役。
    assertNotAborted(signal, context.operationId);
    return Object.freeze({
        terminalSource: source,
        receipts: Object.freeze(receipts),
    });
}
function gateOptions({ acquireTimeoutMilliseconds, retryDelayMilliseconds, }, signal) {
    return {
        ...(acquireTimeoutMilliseconds === undefined ? {} : { acquireTimeoutMilliseconds }),
        ...(retryDelayMilliseconds === undefined ? {} : { retryDelayMilliseconds }),
        ...(signal === undefined ? {} : { signal }),
    };
}
function mapGateError(error, operationId, persistentTransaction = false) {
    const exposedOperationId = persistentTransaction ? operationId : null;
    if (error.reason === "stale-preview") {
        fail("plan-stale", "$plan", null, error);
    }
    if (error.reason === "recovery-required") {
        fail("recovery-required", "$gate", exposedOperationId, error);
    }
    // 只有门被占（等到超时）与门内重读核心布局时输给并发写者是重试能赢的争用；别的（锁文件不安全、卷不支持
    // 咨询锁、自举写不成、布局读不出）是环境的失败（L24）。
    if (error.reason === "busy" || error.reason === "source-changed") {
        fail("gate", "$gate", exposedOperationId, error);
    }
    fail("gate-failure", "$gate", exposedOperationId, error);
}
/**
 * 门前与门内重推计划的失败都答 `plan-stale`（重新预览）：聚合预览自己的失败，与它原样穿出的共享预览失败、
 * 门内重推时门上下文失效（L23 之前这两种由聚合预览包成 `shared-preview`，这里的回答不变）。
 */
function isRederivationFailure(error) {
    return (error instanceof WakeflowMaintenanceExecutionPreviewError ||
        error instanceof WakeflowStaticMaterializationPreviewError ||
        error instanceof WakeflowMaintenanceGateError);
}
function intentStoreFailureReason(error) {
    if (error.reason === "transactions-shape")
        return "transaction";
    return error.reason === "commit-uncertain" || error.reason === "recovery-required"
        ? "recovery-required"
        : "intent";
}
/**
 * 执行一份重新验证后的聚合维护计划。计划与请求是类型化的（能力层由同一请求预览得到计划）；两者的
 * 关系、请求与选项里的取消信号的关系在这里核对，计划在门前与门内各重推一次。
 */
export async function executeWakeflowMaintenanceExecutionTransaction(root, plan, requestValue, capabilityValue, options = {}) {
    const { uuidFactory, writer = null } = options;
    const signal = effectiveSignal(requestValue.signal, options.signal);
    throwIfAborted(signal);
    const request = requestWithSignal(requestValue, signal);
    assertRequestMatchesPlan(plan, request);
    if (plan.status !== "ready")
        fail("plan-blocked", "$plan");
    const capability = parseCapability(plan, capabilityValue);
    let rederived;
    try {
        rederived = await previewWakeflowMaintenanceExecution(root, request, capability);
    }
    catch (error) {
        if (isRederivationFailure(error))
            fail("plan-stale", "$plan", null, error);
        throw error;
    }
    if (rederived.planDigest !== plan.planDigest) {
        fail("plan-stale", "$plan.planDigest");
    }
    if (plan.steps.length === 0) {
        return Object.freeze({
            status: "no-op",
            operationId: null,
            planDigest: plan.planDigest,
            stepReceipts: [],
        });
    }
    const current = await currentConfigSnapshot(root, signal);
    const desiredConfig = wakeflowStaticMaterializationActionUsesCurrentConfig(request.action)
        ? (current?.model ?? null)
        : request.desiredConfig;
    if (desiredConfig === null ||
        computeWakeflowConfigDigest(desiredConfig) !== plan.sharedPreview.desiredConfigDigest) {
        fail("source-config", "$config");
    }
    const operationId = createWakeflowMaintenanceOperationId(uuidFactory);
    let intent;
    try {
        intent = createWakeflowMaintenanceExecutionIntent(operationId, plan, request, desiredConfig, writer);
        assertWakeflowMaintenanceExecutionIntentCapacity(intent);
    }
    catch (error) {
        if (error instanceof ModuleError)
            fail("intent", "$intent", null, error);
        throw error;
    }
    const reconstructed = reconstructWakeflowMaintenanceExecutionFromIntent(intent);
    const intentPlan = reconstructed.plan;
    const intentRequest = requestWithSignal(reconstructed.request, signal);
    try {
        return await withWakeflowMaintenanceGate(root, {
            expectedCoreLayoutInspectionDigest: plan.sharedPreview.coreLayoutInspectionDigest,
            operationId,
            bootstrap: request.action === "fresh-initialize" ? "fresh" : "repair",
            ...gateOptions(options, signal),
        }, async (context) => {
            let lockedPlan;
            try {
                lockedPlan = await previewWakeflowMaintenanceExecution(root, request, capability, context);
            }
            catch (error) {
                if (isRederivationFailure(error))
                    fail("plan-stale", "$plan", null, error);
                throw error;
            }
            if (lockedPlan.planDigest !== plan.planDigest) {
                fail("plan-stale", "$plan.planDigest", null);
            }
            const intentSource = await publishWakeflowMaintenanceExecutionIntent(root, context, intent);
            const advanced = await advanceIntent(root, context, intentSource, intentPlan, intentRequest, current?.model ?? null, capability, false, signal);
            await assertTerminalConfig(root, intentPlan, operationId);
            await retireWakeflowMaintenanceExecutionIntent(root, context, advanced.terminalSource);
            return Object.freeze({
                status: "completed",
                operationId,
                planDigest: intentPlan.planDigest,
                stepReceipts: advanced.receipts,
            });
        });
    }
    catch (error) {
        if (error instanceof WakeflowMaintenanceExecutionTransactionError)
            throw error;
        // 门前与取得门之后的核心布局检查失败都是门失败（与门自己的 bootstrap-conflict 相同）。
        if (error instanceof WakeflowMaintenanceGateError ||
            error instanceof WakeflowWorkspaceCoreLayoutInspectionError) {
            mapGateError(error, operationId);
        }
        if (error instanceof WakeflowMaintenanceExecutionIntentStoreError) {
            const reason = intentStoreFailureReason(error);
            fail(reason, reason === "transaction" ? "$transactions" : "$intent", operationId, error);
        }
        throw error;
    }
}
/**
 * detach-workspace 的恢复源 Config（ADR-0024）：配置文件还在即它（退役步必未做完）；配置文件不在则
 * 退役文件必须带同一摘要，并且退役步已经做完或正是计数指着的那一步，源 Config 就是退役文件里的那份。
 */
function detachRecoveryConfigState(plan, completedSteps, current, retired, operationId) {
    const expected = plan.sharedPreview.currentConfigDigest;
    if (expected === null)
        fail("source-config", "$config", operationId);
    const retireIndex = plan.steps.findIndex((entry) => entry.boundary === "shared-static" && entry.stepKind === "retire-config");
    if (current !== null) {
        if (current.configDigest !== expected || (retireIndex >= 0 && completedSteps > retireIndex)) {
            fail("source-config", "$config", operationId);
        }
        return current.model;
    }
    if (retired === null ||
        retired.configDigest !== expected ||
        (retireIndex >= 0 && completedSteps < retireIndex)) {
        fail("source-config", "$config", operationId);
    }
    return retired.model;
}
/**
 * 恢复时磁盘上的 Config 必须与计数说得通：发布配置的那一步还没轮到，配置就不该已经是新的；那一步
 * 已经记为做完，配置就不该还是旧的。计数正指着那一步时两种都可能——它可能只做了一半。
 */
function assertRecoveryConfigState(plan, completedSteps, current, retired, operationId) {
    if (plan.sharedPreview.action === "detach-workspace") {
        return detachRecoveryConfigState(plan, completedSteps, current, retired, operationId);
    }
    const configIndex = plan.steps.findIndex((entry) => entry.boundary === "shared-static" && entry.stepKind === "publish-config");
    const currentDigest = current?.configDigest ?? null;
    if (configIndex >= 0 &&
        currentDigest === plan.sharedPreview.desiredConfigDigest &&
        completedSteps < configIndex) {
        fail("source-config", "$config", operationId);
    }
    if (configIndex >= 0 &&
        currentDigest === plan.sharedPreview.currentConfigDigest &&
        completedSteps > configIndex) {
        fail("source-config", "$config", operationId);
    }
    if (plan.sharedPreview.currentConfigDigest === null) {
        if (current !== null && current.configDigest !== plan.sharedPreview.desiredConfigDigest) {
            fail("source-config", "$config", operationId);
        }
        return null;
    }
    if (current !== null &&
        (current.configDigest === plan.sharedPreview.currentConfigDigest ||
            current.configDigest === plan.sharedPreview.desiredConfigDigest)) {
        return current.model;
    }
    fail("source-config", "$config", operationId);
}
/**
 * 只凭operation ID、磁盘intent和固定宿主capability恢复同一事务。operation ID 由请求入口解析。
 */
export async function recoverWakeflowMaintenanceExecutionTransaction(root, operationId, capabilityValue, options = {}) {
    const { signal, writer = null } = options;
    assertNotAborted(signal, operationId);
    try {
        // 先回收这次操作的 intent 自己留下的、写者已经不在的原子写暂存；属主还活着或说不清的不动，恢复不往下走。
        await settleStagesOfDeadWritersStrictly(root, Object.freeze([wakeflowMaintenanceIntentRef(operationId)]), "closed", undefined, (cause) => fail("recovery-required", "$transactions", operationId, cause));
        assertNotAborted(signal, operationId);
        const intentSource = await readWakeflowMaintenanceExecutionIntentOrNull(root, operationId);
        if (intentSource === null)
            fail("intent", "$intent", operationId);
        let reconstructed;
        try {
            reconstructed = reconstructWakeflowMaintenanceExecutionFromIntent(intentSource.intent);
        }
        catch (error) {
            if (!(error instanceof ModuleError))
                throw error;
            // 意图读得进来，但本构建按它重算不出同一份计划：另一版制品写的就说出来，否则是意图本身坏了。
            failIfWrittenByAnotherArtifact(intentSource.intent.writer ?? null, writer, operationId, error);
            fail("intent", "$intent", operationId, error);
        }
        const plan = reconstructed.plan;
        const request = reconstructed.request;
        assertRequestMatchesPlan(plan, request);
        const capability = parseCapability(plan, capabilityValue);
        await assertWakeflowMaintenanceIntentIsOnlyTransaction(root, intentSource);
        const current = await currentConfigSnapshot(root, signal, operationId);
        const retired = plan.sharedPreview.action === "detach-workspace"
            ? await detachedConfigRecord(root, signal, operationId)
            : null;
        const sourceConfig = assertRecoveryConfigState(plan, reconstructed.completedSteps, current, retired, operationId);
        return await withExistingWakeflowMaintenanceGate(root, operationId, async (context) => {
            const currentIntent = await readWakeflowMaintenanceExecutionIntent(root, operationId);
            if (currentIntent.intentDigest !== intentSource.intentDigest ||
                currentIntent.digest !== intentSource.digest ||
                currentIntent.node.deviceId !== intentSource.node.deviceId ||
                currentIntent.node.inodeId !== intentSource.node.inodeId) {
                fail("intent", "$intent", operationId);
            }
            const advanced = await advanceIntent(root, context, currentIntent, plan, request, sourceConfig, capability, true, signal);
            await assertTerminalConfig(root, plan, operationId);
            await retireWakeflowMaintenanceExecutionIntent(root, context, advanced.terminalSource);
            return Object.freeze({
                status: "recovered",
                operationId,
                planDigest: plan.planDigest,
                stepReceipts: advanced.receipts,
                request,
            });
        }, gateOptions(options, signal));
    }
    catch (error) {
        if (error instanceof WakeflowMaintenanceExecutionTransactionError)
            throw error;
        // 恢复总有操作标识：中止带上它，Agent 才能再调一次 recover。
        if (error instanceof OperationAbortedError)
            fail("aborted", "$signal", operationId, error);
        if (error instanceof WakeflowMaintenanceGateError) {
            mapGateError(error, operationId, true);
        }
        if (error instanceof WakeflowMaintenanceExecutionIntentStoreError) {
            const reason = intentStoreFailureReason(error);
            if (reason === "intent") {
                // 本构建解析不了这份意图：先看它是不是另一版制品写的。
                failIfWrittenByAnotherArtifact(await peekWakeflowMaintenanceIntentWriter(root, operationId), writer, operationId, error);
            }
            fail(reason, reason === "transaction" ? "$transactions" : "$intent", operationId, error);
        }
        throw error;
    }
}
