import { WAKEFLOW_IMPLEMENTATION_TARGET_PHASE_RULES, } from "../../contracts/vocabulary/wakeflow-target-phases.js";
import { computeCanonicalJsonSha256Digest } from "../../foundation/crypto/canonical-json-sha256.js";
import { failWith, ModuleError } from "../../foundation/error/module-error.js";
import { deriveNextProjection } from "../../kernel/next-projection.js";
import { DELIVERY_REARM_LIMIT } from "../delivery/delivery-rearm.js";
import { buildDemandPostAcceptanceRoute, } from "../demand/demand-post-acceptance-route.js";
import { readDemandResultReviewSnapshotAt, } from "../demand/demand-result-review-snapshot.js";
/**
 * Wakeflow Governance / Controller：从现有领域读模型组合出的当前责任前沿。
 *
 * 本Route不拥有Aggregate转换、Review解释或Test/Completion准入。它只把已经闭合的
 * current state映射给Controller application consumer；任何写owner仍须重读并复验自己的
 * 完整Authority。Route不持久化、不执行宿主效果，也不替Controller作业务判断。
 */
const DEMAND_CONTROLLER_ROUTE_KIND = "WakeflowDemandControllerRoute";
const DEMAND_CONTROLLER_ROUTE_SCHEMA_VERSION = 1;
class DemandControllerRouteError extends ModuleError {
    static code = "wakeflow-demand-controller-route";
}
const fail = failWith(DemandControllerRouteError);
/** 路由的两份来源（Authority 与 Review Snapshot 推出的 Post-Acceptance 路由）互相对不上。 */
const ROUTE_PATH = "$route";
/** 把无Implementation Target的Demand条件解析为唯一Controller责任前沿。 */
export function resolveDemandControllerDemandFrontierDescriptor(condition) {
    switch (condition) {
        case "implementation-planning-required":
            return Object.freeze({
                scope: "demand",
                kind: "implementation-task-planning",
                owner: "target-task-planning",
            });
        case "research-completion-required":
            return Object.freeze({
                scope: "demand",
                kind: "research-completion-required",
                owner: "demand-lifecycle",
            });
    }
}
/** 把Implementation Target phase解析为唯一Controller责任前沿：从 contracts 的 Target 阶段表派生。 */
export function resolveDemandControllerImplementationFrontierDescriptor(phase) {
    const frontier = WAKEFLOW_IMPLEMENTATION_TARGET_PHASE_RULES[phase].frontier;
    return frontier === null ? null : Object.freeze({ scope: "target", ...frontier });
}
/** 把已闭合Post-Acceptance stage解析为唯一Controller责任前沿。 */
export function resolveDemandControllerPostAcceptanceFrontierDescriptor(status) {
    switch (status) {
        case "completion-preflight":
            return Object.freeze({
                scope: "demand",
                kind: "demand-completion-preflight",
                owner: "demand-completion",
            });
        case "test-task-planning":
            return Object.freeze({
                scope: "demand",
                kind: "test-task-planning",
                owner: "test-task-planning",
            });
        case "test-delivery-planning":
            return Object.freeze({
                scope: "target",
                kind: "test-delivery-planning",
                owner: "test-delivery-preparation",
            });
        case "test-host-effect-execution":
            return Object.freeze({
                scope: "target",
                kind: "test-host-effect-execution",
                owner: "agent-host",
            });
        case "test-result-planning":
            return Object.freeze({
                scope: "target",
                kind: "test-target-result-import",
                owner: "target-result-import",
            });
        case "test-result-review-planning":
        case "test-review-escalated":
            return Object.freeze({
                scope: "target",
                kind: "test-result-review",
                owner: "controller-test-review",
            });
        case "test-another-attempt-planning":
            return Object.freeze({
                scope: "target",
                kind: "test-delivery-rerun-planning",
                owner: "test-delivery-preparation",
            });
        case "test-review-blocked":
            return Object.freeze({
                scope: "target",
                kind: "test-review-blocked",
                owner: "controller-test-review",
            });
        case "test-delivery-rearm-planning":
            return Object.freeze({
                scope: "target",
                kind: "test-host-effect-rearm",
                owner: "target-host-effect-rearm",
            });
    }
}
function isImplementationTarget(target) {
    return target.workType !== "test";
}
function implementationTargetReference(target) {
    return Object.freeze({
        workType: "implementation",
        targetTaskId: target.targetTaskId,
        taskPackageId: target.taskPackageId,
        taskPackageDigest: target.taskPackageDigest,
        repositoryId: target.repositoryId,
        windowId: target.windowId,
        phase: target.phase,
    });
}
function testTargetReference(target) {
    return Object.freeze({
        workType: "test",
        targetTaskId: target.targetTaskId,
        taskPackageId: target.taskPackageId,
        taskPackageDigest: target.taskPackageDigest,
        windowId: target.windowId,
        phase: target.phase,
    });
}
/**
 * 一份 blocked 决定写明的等待方：从同一次读出的评审快照里按决定标识找到它。决定没写、或快照里找不到
 * 这份决定时什么都不带——阻塞项与没有这个成员时逐字节相同。
 */
function waitingOnOf(snapshot, targetReviewDecisionId) {
    for (const target of snapshot.targets) {
        if (target.status === "review-decided" &&
            target.reviewDecision.targetReviewDecisionId === targetReviewDecisionId) {
            const party = target.reviewDecision.waitingOn?.party;
            return party === undefined ? {} : { waitingOn: party };
        }
    }
    return {};
}
function implementationFrontier(target, snapshot) {
    // rearm 用尽的发送前拒绝只剩换新信封一条路：前沿回到准备，而不是指向会被拒的 rearm。
    const rearmExhausted = target.phase === "host-effect-rejected" &&
        target.currentDelivery.generation > DELIVERY_REARM_LIMIT;
    const descriptor = resolveDemandControllerImplementationFrontierDescriptor(rearmExhausted ? "planned" : target.phase);
    if (descriptor === null) {
        return Object.freeze({ frontier: null, blocker: null });
    }
    const blocker = target.phase === "review-blocked"
        ? Object.freeze({
            kind: "external-condition",
            owner: "controller-implementation-review",
            targetTaskId: target.targetTaskId,
            targetReviewDecisionId: target.currentDelivery.reviewDecision.targetReviewDecisionId,
            decisionDigest: target.currentDelivery.reviewDecision.decisionDigest,
            ...waitingOnOf(snapshot, target.currentDelivery.reviewDecision.targetReviewDecisionId),
        })
        : null;
    return Object.freeze({
        frontier: Object.freeze({
            ...descriptor,
            target: implementationTargetReference(target),
            ...(descriptor.kind === "implementation-host-effect-rearm" &&
                target.phase === "host-effect-rejected"
                ? { deliveryId: target.currentDelivery.deliveryId }
                : {}),
        }),
        blocker,
    });
}
function targetTaskIdFromPostAcceptanceStage(stage) {
    switch (stage.status) {
        case "completion-preflight":
        case "test-task-planning":
            return null;
        case "test-delivery-planning":
            return stage.testTask.targetTaskId;
        case "test-host-effect-execution":
        case "test-result-planning":
            return stage.testDelivery.targetTaskId;
        case "test-result-review-planning":
            return stage.testResult.targetTaskId;
        case "test-another-attempt-planning":
        case "test-review-blocked":
        case "test-review-escalated":
            return stage.testReview.targetTaskId;
        case "test-delivery-rearm-planning":
            return stage.rejectedDelivery.targetTaskId;
    }
}
function postAcceptanceFrontier(loaded, route) {
    const stage = route.nextStage;
    if (stage.status === "not-ready")
        fail("relation", ROUTE_PATH);
    const rearmExhausted = stage.status === "test-delivery-rearm-planning" &&
        stage.rejectedDelivery.generation > DELIVERY_REARM_LIMIT;
    const descriptor = resolveDemandControllerPostAcceptanceFrontierDescriptor(rearmExhausted ? "test-delivery-planning" : stage.status);
    if (descriptor.scope === "demand") {
        return descriptor;
    }
    const targetTaskId = targetTaskIdFromPostAcceptanceStage(stage);
    const target = targetTaskId === null
        ? undefined
        : loaded.aggregate.state.targetTasks.find((entry) => entry.workType === "test" && entry.targetTaskId === targetTaskId);
    if (target === undefined || target.workType !== "test")
        fail("relation", ROUTE_PATH);
    return Object.freeze({
        ...descriptor,
        target: testTargetReference(target),
        ...(descriptor.kind === "test-host-effect-rearm" &&
            stage.status === "test-delivery-rearm-planning"
            ? { deliveryId: stage.rejectedDelivery.deliveryId }
            : {}),
    });
}
/** test-review-blocked 前沿携带外部条件阻塞项；其余 post-acceptance 前沿没有阻塞项。 */
function postAcceptanceBlocker(route, snapshot) {
    const stage = route.nextStage;
    if (stage.status !== "test-review-blocked")
        return null;
    return Object.freeze({
        kind: "external-condition",
        owner: "controller-test-review",
        targetTaskId: stage.testReview.targetTaskId,
        targetReviewDecisionId: stage.testReview.targetReviewDecisionId,
        decisionDigest: stage.testReview.decisionDigest,
        ...waitingOnOf(snapshot, stage.testReview.targetReviewDecisionId),
    });
}
function frontierSortKey(frontier) {
    return frontier.scope === "demand"
        ? `0\u0000${frontier.kind}`
        : `1\u0000${frontier.target.targetTaskId}\u0000${frontier.kind}`;
}
function sortedFrontiers(values) {
    return Object.freeze([...values].sort((left, right) => {
        const leftKey = frontierSortKey(left);
        const rightKey = frontierSortKey(right);
        return leftKey < rightKey ? -1 : leftKey > rightKey ? 1 : 0;
    }));
}
function routeBasis(loaded, postAcceptanceRoute, snapshot) {
    const lifecycle = loaded.aggregate.state.lifecycle;
    const common = {
        kind: DEMAND_CONTROLLER_ROUTE_KIND,
        schemaVersion: DEMAND_CONTROLLER_ROUTE_SCHEMA_VERSION,
        programId: loaded.identity.programId,
        demandId: loaded.identity.demandId,
        demandType: loaded.identity.demandType,
        lifecycle,
        authorityDigest: loaded.authorityDigest,
        observedEventStream: postAcceptanceRoute.observedEventStream,
        reviewSnapshotDigest: postAcceptanceRoute.reviewSnapshotDigest,
    };
    if (lifecycle === "cancelled" || lifecycle === "completed") {
        if (postAcceptanceRoute.nextStage.status !== "not-ready" ||
            postAcceptanceRoute.nextStage.reason !== `demand-${lifecycle}`) {
            fail("relation", ROUTE_PATH);
        }
        return {
            ...common,
            disposition: "terminal",
            frontiers: Object.freeze([]),
            blockers: Object.freeze([]),
        };
    }
    const awaitingDecision = loaded.aggregate.state.awaitingDecision;
    if (awaitingDecision !== undefined) {
        return {
            ...common,
            disposition: "awaiting-decision",
            frontiers: Object.freeze([
                Object.freeze({
                    scope: "demand",
                    kind: "decision-required",
                    owner: "user",
                }),
            ]),
            blockers: Object.freeze([
                Object.freeze({
                    kind: "awaiting-decision",
                    owner: "user",
                    escalationEventId: awaitingDecision.escalationEventId,
                }),
            ]),
        };
    }
    if (loaded.aggregate.state.continuation?.planningRequired === true) {
        // 续接后先规划新的任务包；已接受的历史目标不再构成完成前置。
        return {
            ...common,
            disposition: "work-available",
            frontiers: Object.freeze([
                resolveDemandControllerDemandFrontierDescriptor("implementation-planning-required"),
            ]),
            blockers: Object.freeze([]),
        };
    }
    const implementationTargets = loaded.aggregate.state.targetTasks.filter(isImplementationTarget);
    if (implementationTargets.length === 0) {
        if (loaded.identity.demandType === "research") {
            const stage = postAcceptanceRoute.nextStage;
            const frontiers = Object.freeze([
                resolveDemandControllerDemandFrontierDescriptor("research-completion-required"),
            ]);
            if (stage.status === "completion-preflight" &&
                stage.testingClosure.mode === "not-applicable") {
                return { ...common, disposition: "work-available", frontiers, blockers: Object.freeze([]) };
            }
            if (stage.status !== "not-ready" || stage.reason !== "research-evidence-missing") {
                fail("relation", ROUTE_PATH);
            }
            return {
                ...common,
                disposition: "blocked",
                frontiers,
                blockers: Object.freeze([
                    Object.freeze({
                        kind: "research-evidence-missing",
                        owner: "demand-lifecycle",
                    }),
                ]),
            };
        }
        if (postAcceptanceRoute.nextStage.status !== "not-ready" ||
            postAcceptanceRoute.nextStage.reason !== "no-target-tasks") {
            fail("relation", ROUTE_PATH);
        }
        return {
            ...common,
            disposition: "work-available",
            frontiers: Object.freeze([
                resolveDemandControllerDemandFrontierDescriptor("implementation-planning-required"),
            ]),
            blockers: Object.freeze([]),
        };
    }
    const openImplementationTargets = implementationTargets.filter((target) => target.phase !== "accepted" && target.phase !== "superseded");
    if (openImplementationTargets.length > 0) {
        if (postAcceptanceRoute.nextStage.status !== "not-ready" ||
            postAcceptanceRoute.nextStage.reason !== "targets-not-accepted") {
            fail("relation", ROUTE_PATH);
        }
        const frontiers = [];
        const blockers = [];
        for (const target of openImplementationTargets) {
            const mapped = implementationFrontier(target, snapshot);
            if (mapped.frontier !== null)
                frontiers.push(mapped.frontier);
            if (mapped.blocker !== null)
                blockers.push(mapped.blocker);
        }
        if (frontiers.length !== openImplementationTargets.length) {
            fail("relation", ROUTE_PATH);
        }
        return {
            ...common,
            disposition: blockers.length === frontiers.length ? "blocked" : "work-available",
            frontiers: sortedFrontiers(frontiers),
            blockers: Object.freeze(blockers),
        };
    }
    if (postAcceptanceRoute.nextStage.status === "not-ready")
        fail("relation", ROUTE_PATH);
    const postAcceptanceFrontierValue = postAcceptanceFrontier(loaded, postAcceptanceRoute);
    const blocker = postAcceptanceBlocker(postAcceptanceRoute, snapshot);
    return {
        ...common,
        postAcceptanceRouteDigest: postAcceptanceRoute.routeDigest,
        disposition: blocker === null ? "work-available" : "blocked",
        frontiers: Object.freeze([postAcceptanceFrontierValue]),
        blockers: Object.freeze(blocker === null ? [] : [blocker]),
    };
}
/** 从同一次已验证Authority与Review Snapshot构造确定性的Controller责任Route。 */
export function buildDemandControllerRoute(loaded, snapshot) {
    const postAcceptanceRoute = buildDemandPostAcceptanceRoute(loaded, snapshot);
    const basis = routeBasis(loaded, postAcceptanceRoute, snapshot);
    return Object.freeze({
        ...basis,
        routeDigest: computeCanonicalJsonSha256Digest(basis),
    });
}
/**
 * 工具的 `next` 从当前路由来的唯一写法：读快照（重建不出时是 `io-failure/result-review-snapshot`，位置
 * 是 `errorPath`）、建路由、投影。`loaded` 的 Aggregate 由调用方换成本次提交之后的那一份。
 */
export async function deriveDemandRouteNext(demandRoot, loaded, options) {
    const snapshot = await readDemandResultReviewSnapshotAt(demandRoot, options.errorPath, options.signal);
    return deriveNextProjection(buildDemandControllerRoute(loaded, snapshot));
}
