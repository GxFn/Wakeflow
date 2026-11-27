import { computeCanonicalJsonSha256Digest } from "../../foundation/crypto/canonical-json-sha256.js";
import { failWith, ModuleError } from "../../foundation/error/module-error.js";
import { createWakeflowWorkspaceStaticResourceMatrix } from "../wakeflow-workspace-static-resource-matrix.js";
/** 聚合维护执行计划准入失败的稳定、脱敏错误。 */
export class WakeflowMaintenanceExecutionPlanError extends ModuleError {
    static code = "wakeflow-maintenance-execution-plan";
}
const fail = failWith(WakeflowMaintenanceExecutionPlanError);
const JOURNAL_MAXIMUM_STEPS = 256;
function sharedStep(value, dependencies = value.dependsOn) {
    return Object.freeze({
        boundary: "shared-static",
        stepId: value.stepId,
        stepKind: value.kind,
        ownerId: value.ownerId,
        targetKey: value.targetKey,
        sourceDigest: value.sourceDigest,
        targetDigest: value.targetDigest,
        dependsOn: Object.freeze([...dependencies]),
    });
}
function hostStep(hostId, capabilityId, operation, dependencies) {
    return Object.freeze({
        boundary: "host-capability",
        stepId: `host-effect:${operation.operationId}`,
        hostId,
        capabilityId,
        operationId: operation.operationId,
        operationKind: operation.operationKind,
        ownerId: operation.ownerId,
        targetKey: operation.targetKey,
        sourceDigest: operation.sourceDigest,
        targetDigest: operation.targetDigest,
        payloadDigest: operation.payloadDigest,
        dependsOn: Object.freeze([...dependencies]),
    });
}
function orderedSteps(preview, contribution) {
    // Config 权威步收尾：publish-config，或 detach-workspace 的 retire-config（ADR-0024）；宿主操作在它之前。
    const config = preview.steps.find((entry) => entry.kind === "publish-config" || entry.kind === "retire-config");
    const steps = preview.steps
        .filter((entry) => entry.kind !== "publish-config" && entry.kind !== "retire-config")
        .map((entry) => sharedStep(entry));
    if (contribution !== null) {
        for (const operation of contribution.operations) {
            const predecessor = steps.at(-1);
            const dependencies = predecessor === undefined ? [] : [predecessor.stepId];
            steps.push(hostStep(contribution.hostId, contribution.capabilityId, operation, dependencies));
        }
    }
    if (config !== undefined) {
        steps.push(sharedStep(config, steps.map((entry) => entry.stepId)));
    }
    return Object.freeze(steps);
}
function combinedBlockers(preview, contribution, stepCount) {
    const blockers = new Set(preview.blockerCodes);
    if (contribution !== null) {
        for (const code of contribution.blockerCodes) {
            blockers.add(`host:${contribution.hostId}:${contribution.capabilityId}:${code}`);
        }
    }
    if (stepCount > JOURNAL_MAXIMUM_STEPS) {
        blockers.add("maintenance-step-budget-exceeded");
    }
    return Object.freeze([...blockers].sort());
}
function planDigestBasis(value) {
    return {
        ...value,
        kind: "WakeflowMaintenanceExecutionPlanDigestBasis",
    };
}
/** 计算不包含自身摘要字段的聚合执行计划语义摘要。 */
function computeWakeflowMaintenanceExecutionPlanDigest(value) {
    return computeCanonicalJsonSha256Digest(planDigestBasis(value));
}
function buildPlan(hostId, preview, contribution) {
    if (contribution !== null && contribution.hostId !== hostId) {
        fail("host-contribution", "$plan.hostContribution.hostId");
    }
    const steps = orderedSteps(preview, contribution);
    if (new Set(steps.map((entry) => entry.stepId)).size !== steps.length) {
        fail("order", "$plan.steps");
    }
    const blockerCodes = combinedBlockers(preview, contribution, steps.length);
    const basis = Object.freeze({
        kind: "WakeflowMaintenanceExecutionPlan",
        schemaVersion: 1,
        executionBoundary: "preview-only",
        hostId,
        status: blockerCodes.length === 0 ? "ready" : "blocked",
        blockerCodes,
        sharedPreview: preview,
        hostContribution: contribution,
        steps,
    });
    return Object.freeze({
        ...basis,
        planDigest: computeWakeflowMaintenanceExecutionPlanDigest(basis),
    });
}
/**
 * 依据已确认 Host Profile 组合 shared preview 与当前宿主 contribution。
 */
export function createWakeflowMaintenanceExecutionPlan(preview, profile, contribution) {
    if (createWakeflowWorkspaceStaticResourceMatrix(profile).matrixDigest !== preview.matrixDigest) {
        fail("matrix", "$profile");
    }
    return buildPlan(profile.hostId, preview, contribution);
}
