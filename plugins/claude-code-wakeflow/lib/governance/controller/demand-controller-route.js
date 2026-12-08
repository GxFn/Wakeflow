import { WAKEFLOW_IMPLEMENTATION_TARGET_PHASE_RULES, } from "../../contracts/vocabulary/wakeflow-target-phases.js";
import { computeCanonicalJsonSha256Digest } from "../../foundation/crypto/canonical-json-sha256.js";
import { errorReasonOf, failWith, ModuleError, } from "../../foundation/error/module-error.js";
import { OperationAbortedError } from "../../foundation/node/abort-signal.js";
import { deriveNextProjection, nextAt, } from "../../kernel/next-projection.js";
import { DELIVERY_REARM_LIMIT } from "../delivery/delivery-rearm.js";
import { implementationPlanningAdmitted, } from "../demand/model/demand-aggregate-state-model.js";
import { plannedTargetOrder, readDemandPlanningFacts, } from "../demand/demand-planning-facts.js";
import { buildDemandPostAcceptanceRoute, } from "../demand/demand-post-acceptance-route.js";
import { readDemandResultReviewSourcesAt, } from "../demand/demand-result-review-snapshot.js";
/**
 * Wakeflow Governance / Controller：从现有领域读模型组合出的当前责任前沿。
 *
 * 本Route不拥有Aggregate转换、Review解释或Test/Completion准入。它只把已经闭合的
 * current state映射给Controller application consumer；任何写owner仍须重读并复验自己的
 * 完整Authority。Route不持久化、不执行宿主效果，也不替Controller作业务判断。
 */
const DEMAND_CONTROLLER_ROUTE_KIND = "WakeflowDemandControllerRoute";
const DEMAND_CONTROLLER_ROUTE_SCHEMA_VERSION = 1;
/** 缺口前沿列出的条目上限；余下的条目在列出的那些规划之后出现。 */
const UNCOVERED_LISTED_MAXIMUM = 20;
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
/**
 * 停在投递规划的目标，它的包依赖的目标里还没被接受的那些：每个一条阻塞项，与 `prepare_delivery` 的
 * `dependency-pending` 同一判定（依赖不是 accepted 就挡）。被取代的依赖不会再被接受，出路是规划一个取代包
 * （`dependency-superseded`，1.4.12 批 N1）；其余是等它被接受（`dependency-pending`，批 N2）。别的前沿不在这里。
 */
function dependencyBlockers(target, frontierKind, targetTasks, planning) {
    if (frontierKind !== "implementation-delivery-planning")
        return [];
    const declared = planning.dependsOn.find((entry) => entry.targetTaskId === target.targetTaskId);
    return (declared?.dependsOn ?? []).flatMap((dependencyId) => {
        const dependency = targetTasks.find((entry) => entry.targetTaskId === dependencyId);
        if (dependency?.phase === "accepted")
            return [];
        const named = { targetTaskId: target.targetTaskId, dependsOnTargetTaskId: dependencyId };
        return [
            dependency?.phase === "superseded"
                ? Object.freeze({
                    kind: "dependency-superseded",
                    owner: "target-task-planning",
                    ...named,
                    supersededByTargetTaskId: dependency.supersededByTargetTaskId,
                })
                : Object.freeze({
                    kind: "dependency-pending",
                    owner: "target-delivery-preparation",
                    ...named,
                }),
        ];
    });
}
function isOpenPhase(phase) {
    return phase !== "accepted" && phase !== "superseded";
}
/**
 * 升级等回答时这个目标列不列出（1.4.12 批 N2，裁决第 3 项 d：升级只停它自己那一条线）。开着的阶段照常列出，它们
 * 点名的调用照常被接纳，此前回答过的升级目标（`escalated`）的再决定也是；等回答的那次升级的来源目标在哪个阶段都
 * 不列：它的再决定要先有回答，1.4.12 之前的 rework 刹车把它留在 `rework-requested`，准备投递按标识被拒。0 级测试
 * 把每个阶段的答案钉在阶段表上，加减一个阶段都会让它失败。
 */
export function implementationTargetListedWhileAwaitingDecision(target, escalatedTargetTaskId) {
    return isOpenPhase(target.phase) && target.targetTaskId !== escalatedTargetTaskId;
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
/**
 * 目标按规划的先后排（1.4.12 批 N2）：已规划事件在审计里的次序，归档页给目标编号读的是同一份。不在这份次序里的
 * （规划事实读不出时它为空）排在后面，再按标识，即此前的排法。前沿与阻塞项读同一个次序。
 */
function plannedRankOf(plannedOrder) {
    const position = new Map(plannedOrder.map((targetTaskId, index) => [targetTaskId, index]));
    return (targetTaskId) => position.get(targetTaskId) ?? plannedOrder.length;
}
function sortedFrontiers(values, plannedOrder) {
    const plannedRank = plannedRankOf(plannedOrder);
    const rank = (frontier) => frontier.scope === "demand" ? -1 : plannedRank(frontier.target.targetTaskId);
    return Object.freeze([...values].sort((left, right) => {
        const byPlan = rank(left) - rank(right);
        if (byPlan !== 0)
            return byPlan;
        const leftKey = frontierSortKey(left);
        const rightKey = frontierSortKey(right);
        return leftKey < rightKey ? -1 : leftKey > rightKey ? 1 : 0;
    }));
}
/**
 * 规划缺口前沿（1.4.12 批 N1，规则 a、b）：Demand 不是 research、实现规划仍被接纳（聚合的同一条），而验收全集里还有
 * 条目没有任何未被取代的实现包锚到。只在走到目标前沿或完成后前沿那两段时问它（活动、无待答升级、续接不要求先规划、
 * 已有实现目标都已在前面判定）。它从不被阻塞项点名。
 */
function planningGapFrontier(loaded, planning) {
    if (loaded.identity.demandType === "research" ||
        planning.uncovered.length === 0 ||
        !implementationPlanningAdmitted(loaded.aggregate.state)) {
        return null;
    }
    return Object.freeze({
        ...resolveDemandControllerDemandFrontierDescriptor("implementation-planning-required"),
        uncovered: Object.freeze(planning.uncovered.slice(0, UNCOVERED_LISTED_MAXIMUM)),
    });
}
/**
 * 有目标前沿，而且每个都被阻塞项点名。没有目标前沿时不算（不让空集当作全被挡住）。缺口不在这里数：目标还开着时
 * `next` 不选它（选法见内核投影），它挡不住也放不开路由。
 */
function everyTargetFrontierBlocked(targetFrontiers, blockers) {
    const named = new Set(blockers.flatMap((blocker) => ("targetTaskId" in blocker ? [blocker.targetTaskId] : [])));
    return (targetFrontiers.length > 0 &&
        targetFrontiers.every((frontier) => frontier.scope === "target" && named.has(frontier.target.targetTaskId)));
}
/** 开着的实现目标各自的前沿与阻塞项（依赖的、目标自己的），都按规划的先后；每个目标恰好一个前沿。 */
function openTargetWork(targets, loaded, snapshot, planning) {
    const plannedRank = plannedRankOf(planning.plannedOrder);
    const frontiers = [];
    const blockers = [];
    for (const target of [...targets].sort((left, right) => plannedRank(left.targetTaskId) - plannedRank(right.targetTaskId))) {
        const mapped = implementationFrontier(target, snapshot);
        if (mapped.frontier !== null) {
            frontiers.push(mapped.frontier);
            blockers.push(...dependencyBlockers(target, mapped.frontier.kind, loaded.aggregate.state.targetTasks, planning));
        }
        if (mapped.blocker !== null)
            blockers.push(mapped.blocker);
    }
    if (frontiers.length !== targets.length)
        fail("relation", ROUTE_PATH);
    return {
        frontiers: sortedFrontiers(frontiers, planning.plannedOrder),
        blockers: Object.freeze(blockers),
    };
}
function routeBasis(loaded, postAcceptanceRoute, snapshot, planning) {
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
        // 升级只停它自己那一条线（1.4.12 批 N2，裁决第 3 项 d）：别的目标照常列出各自的前沿与阻塞项，排在使用者的决定
        // 之后；实现规划照样接纳（取代或依赖被升级的目标除外），所以缺口照样列在最后。`next` 不选缺口：被升级的目标开着。
        const work = openTargetWork(loaded.aggregate.state.targetTasks
            .filter(isImplementationTarget)
            .filter((target) => implementationTargetListedWhileAwaitingDecision(target, awaitingDecision.source.targetTaskId)), loaded, snapshot, planning);
        const gap = planningGapFrontier(loaded, planning);
        return {
            ...common,
            disposition: "awaiting-decision",
            frontiers: Object.freeze([
                Object.freeze({
                    scope: "demand",
                    kind: "decision-required",
                    owner: "user",
                }),
                ...work.frontiers,
                ...(gap === null ? [] : [gap]),
            ]),
            blockers: Object.freeze([
                Object.freeze({
                    kind: "awaiting-decision",
                    owner: "user",
                    escalationEventId: awaitingDecision.escalationEventId,
                }),
                ...work.blockers,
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
    const openImplementationTargets = implementationTargets.filter((target) => isOpenPhase(target.phase));
    if (openImplementationTargets.length > 0) {
        if (postAcceptanceRoute.nextStage.status !== "not-ready" ||
            postAcceptanceRoute.nextStage.reason !== "targets-not-accepted") {
            fail("relation", ROUTE_PATH);
        }
        const work = openTargetWork(openImplementationTargets, loaded, snapshot, planning);
        // 目标前沿在前，缺口在后（研究 s4 改动 3）：缺口照样列出，`next` 选哪一个由内核投影的规则决定；处置只看目标前沿。
        const gap = planningGapFrontier(loaded, planning);
        return {
            ...common,
            disposition: everyTargetFrontierBlocked(work.frontiers, work.blockers)
                ? "blocked"
                : "work-available",
            frontiers: Object.freeze([...work.frontiers, ...(gap === null ? [] : [gap])]),
            blockers: work.blockers,
        };
    }
    if (postAcceptanceRoute.nextStage.status === "not-ready")
        fail("relation", ROUTE_PATH);
    const postAcceptanceFrontierValue = postAcceptanceFrontier(loaded, postAcceptanceRoute);
    const blocker = postAcceptanceBlocker(postAcceptanceRoute, snapshot);
    // 缺口只在实现规划仍被接纳时出现，那时完成后的这一段只能是完成前的门（controller-only）或第一次测试规划（真实
    // 环境）：前者的覆盖门会拒绝，缺口取代它；后者照常列在缺口之后（不加准入）。完成后的路线与它的摘要照旧算出、
    // 照旧带上：持久化的是它，不是这份 Controller 路由。
    const gap = planningGapFrontier(loaded, planning);
    const listed = gap === null
        ? [postAcceptanceFrontierValue]
        : postAcceptanceFrontierValue.kind === "demand-completion-preflight"
            ? [gap]
            : [gap, postAcceptanceFrontierValue];
    return {
        ...common,
        postAcceptanceRouteDigest: postAcceptanceRoute.routeDigest,
        disposition: blocker === null ? "work-available" : "blocked",
        frontiers: Object.freeze(listed),
        blockers: Object.freeze(blocker === null ? [] : [blocker]),
    };
}
/**
 * 从同一次已验证Authority、Review Snapshot与规划事实构造确定性的Controller责任Route。规划事实（`readDemandPlanningFacts`）
 * 必须给：没有它推不出缺口与依赖的阻塞项。只有 `routeAndNextOf` 在它读不出时传空的事实，那时 `next` 带着原因。
 */
export function buildDemandControllerRoute(loaded, snapshot, planning) {
    const postAcceptanceRoute = buildDemandPostAcceptanceRoute(loaded, snapshot);
    const basis = routeBasis(loaded, postAcceptanceRoute, snapshot, planning);
    return Object.freeze({
        ...basis,
        routeDigest: computeCanonicalJsonSha256Digest(basis),
    });
}
/**
 * 规划事实读不出时的前沿：`next` 表里的一行（责任方 Controller，工具 verify）。唯一的阻塞项是
 * `planning-facts-unreadable:<读不出的原因>`。
 */
const PLANNING_FACTS_UNREADABLE = "planning-facts-unreadable";
const WITHOUT_PLANNING_FACTS = Object.freeze({
    uncovered: Object.freeze([]),
    dependsOn: Object.freeze([]),
});
/**
 * 路由与 `next` 的唯一写法：提交之后的 `next`（`deriveDemandRouteNext`）与状态的观察都走这里，`sources` 是调用方那一次
 * 完整审计。规划事实因一个带原因的错误读不出时（需求或 supplement 的成员核对不上、活目标的包不在，拒绝同覆盖门），
 * 路由不带它们建——没有缺口、没有依赖的阻塞项，前沿仍按规划的先后——`next` 是表里
 * `planning-facts-unreadable` 那一行并带着那个原因，不送调用方走向完成：去 verify（它的 requirement-coverage 门读
 * 同一批事实，报出读不出的那一处）。已经落下的提交照样报出，状态照样给出这个 Demand 并把这一步列进动作。中止与
 * 没有原因的错误照原样上抛。
 */
export async function routeAndNextOf(ledgerRoot, loaded, sources, signal) {
    const taskPackages = sources.history.taskPackages.map((source) => source.taskPackage);
    let planning;
    try {
        planning = await readDemandPlanningFacts(ledgerRoot, loaded, taskPackages, signal);
    }
    catch (error) {
        const reason = errorReasonOf(error);
        if (reason === null || error instanceof OperationAbortedError)
            throw error;
        // 规划的先后不读验收全集，读不出事实时照样有：前沿的次序不因此变。
        return Object.freeze({
            route: buildDemandControllerRoute(loaded, sources.snapshot, {
                ...WITHOUT_PLANNING_FACTS,
                plannedOrder: plannedTargetOrder(taskPackages),
            }),
            next: nextAt(PLANNING_FACTS_UNREADABLE, {
                blockers: [`${PLANNING_FACTS_UNREADABLE}:${reason}`],
            }),
        });
    }
    const route = buildDemandControllerRoute(loaded, sources.snapshot, planning);
    return Object.freeze({ route, next: deriveNextProjection(route) });
}
/**
 * 读路由要的全部来源再建路由与 `next`（`routeAndNextOf`）：一次完整审计出评审快照与已规划的包，重建不出时是
 * `io-failure/result-review-snapshot`，位置是 `errorPath`（G17）。
 */
export async function readDemandControllerRoute(demandRoot, ledgerRoot, loaded, options) {
    const sources = await readDemandResultReviewSourcesAt(demandRoot, options.errorPath, options.signal);
    return routeAndNextOf(ledgerRoot, loaded, sources, options.signal);
}
/**
 * 工具的 `next` 从当前路由来的唯一写法（`readDemandControllerRoute`）。`loaded` 的 Aggregate 由调用方换成本次提交之后
 * 的那一份。
 */
export async function deriveDemandRouteNext(demandRoot, ledgerRoot, loaded, options) {
    return (await readDemandControllerRoute(demandRoot, ledgerRoot, loaded, options)).next;
}
