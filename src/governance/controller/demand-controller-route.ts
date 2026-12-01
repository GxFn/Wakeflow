import type { WakeflowDurableId } from "../../contracts/identity/wakeflow-durable-id.js";
import {
  WAKEFLOW_IMPLEMENTATION_TARGET_PHASE_RULES,
  type WakeflowImplementationFrontierDescriptor,
} from "../../contracts/vocabulary/wakeflow-target-phases.js";
import { computeCanonicalJsonSha256Digest } from "../../foundation/crypto/canonical-json-sha256.js";
import type { Sha256Digest } from "../../foundation/crypto/sha256.js";
import { type Fail, failWith, ModuleError } from "../../foundation/error/module-error.js";
import type { RootedDirectory } from "../../foundation/filesystem/rooted-directory.js";
import { deriveNextProjection, type NextProjection } from "../../kernel/next-projection.js";
import { DELIVERY_REARM_LIMIT } from "../delivery/delivery-rearm.js";
import type { LoadedDemandEventSourcingRootAuthority } from "../demand/event-sourcing/demand-event-sourcing-root-authority.js";
import type { DemandTargetTaskState } from "../demand/model/demand-aggregate-state-model.js";
import {
  buildDemandPostAcceptanceRoute,
  type DemandPostAcceptanceNextStage,
  type DemandPostAcceptanceRoute,
} from "../demand/demand-post-acceptance-route.js";
import {
  type DemandResultReviewSnapshot,
  readDemandResultReviewSnapshotAt,
} from "../demand/demand-result-review-snapshot.js";

/**
 * Wakeflow Governance / Controller：从现有领域读模型组合出的当前责任前沿。
 *
 * 本Route不拥有Aggregate转换、Review解释或Test/Completion准入。它只把已经闭合的
 * current state映射给Controller application consumer；任何写owner仍须重读并复验自己的
 * 完整Authority。Route不持久化、不执行宿主效果，也不替Controller作业务判断。
 */

const DEMAND_CONTROLLER_ROUTE_KIND = "WakeflowDemandControllerRoute" as const;
const DEMAND_CONTROLLER_ROUTE_SCHEMA_VERSION = 1 as const;

type ImplementationTargetState = Exclude<DemandTargetTaskState, { readonly workType: "test" }>;
type TestTargetState = Extract<DemandTargetTaskState, { readonly workType: "test" }>;

export type DemandControllerDemandFrontierCondition =
  | "implementation-planning-required"
  | "research-completion-required";
export type DemandControllerImplementationTargetPhase = ImplementationTargetState["phase"];
type ReadyPostAcceptanceStage = Exclude<
  DemandPostAcceptanceNextStage,
  { readonly status: "not-ready" }
>;
export type DemandControllerPostAcceptanceStageStatus = ReadyPostAcceptanceStage["status"];

export interface DemandControllerImplementationTargetReference {
  readonly workType: "implementation";
  readonly targetTaskId: WakeflowDurableId<"target-task">;
  readonly taskPackageId: WakeflowDurableId<"task-package">;
  readonly taskPackageDigest: Sha256Digest;
  readonly repositoryId: WakeflowDurableId<"repository">;
  readonly windowId: WakeflowDurableId<"window">;
  readonly phase: ImplementationTargetState["phase"];
}

export interface DemandControllerTestTargetReference {
  readonly workType: "test";
  readonly targetTaskId: WakeflowDurableId<"target-task">;
  readonly taskPackageId: WakeflowDurableId<"task-package">;
  readonly taskPackageDigest: Sha256Digest;
  readonly windowId: WakeflowDurableId<"window">;
  readonly phase: TestTargetState["phase"];
}

type DemandFrontierDescriptor =
  | Readonly<{
      readonly kind: "implementation-task-planning";
      readonly owner: "target-task-planning";
    }>
  | Readonly<{
      readonly kind: "research-completion-required";
      readonly owner: "demand-lifecycle";
    }>
  | Readonly<{
      readonly kind: "demand-completion-preflight";
      readonly owner: "demand-completion";
    }>
  | Readonly<{
      readonly kind: "test-task-planning";
      readonly owner: "test-task-planning";
    }>
  | Readonly<{
      readonly kind: "decision-required";
      readonly owner: "user";
    }>;

/** 实现目标的前沿描述只有一份：contracts 的 Target 阶段表（open-items L1）。 */
type ImplementationFrontierDescriptor = WakeflowImplementationFrontierDescriptor;

type TestFrontierDescriptor =
  | Readonly<{
      readonly kind: "test-delivery-planning";
      readonly owner: "test-delivery-preparation";
    }>
  | Readonly<{
      readonly kind: "test-host-effect-execution";
      readonly owner: "agent-host";
    }>
  | Readonly<{
      readonly kind: "test-host-effect-rearm";
      readonly owner: "target-host-effect-rearm";
    }>
  | Readonly<{
      readonly kind: "test-target-result-import";
      readonly owner: "target-result-import";
    }>
  | Readonly<{
      readonly kind: "test-result-review";
      readonly owner: "controller-test-review";
    }>
  | Readonly<{
      readonly kind: "test-delivery-rerun-planning";
      readonly owner: "test-delivery-preparation";
    }>
  | Readonly<{
      readonly kind: "test-review-blocked";
      readonly owner: "controller-test-review";
    }>;

type ScopedDemandFrontierDescriptor = Readonly<
  { readonly scope: "demand" } & DemandFrontierDescriptor
>;
type ScopedImplementationFrontierDescriptor = Readonly<
  { readonly scope: "target" } & ImplementationFrontierDescriptor
>;
type ScopedTestFrontierDescriptor = Readonly<{ readonly scope: "target" } & TestFrontierDescriptor>;

/**
 * rearm 前沿上要重签的那份投递：`wakeflow_rearm_delivery` 的 `deliveryId`。被拒投递的声明已经释放，status 的
 * `claims` 里没有它；此前路线也不带，接手的 Controller 会话只能去活动目录里搜这个标识（1.3.0 终验的桌面
 * 一轮，open-items Z15）。只有 rearm 前沿带它——完成时的路线没有这种前沿，`postAcceptanceRouteDigest` 不受影响。
 */
type RearmDelivery = Readonly<{ readonly deliveryId?: WakeflowDurableId<"target-delivery"> }>;

export type DemandControllerRouteFrontier =
  | Readonly<{ readonly scope: "demand" } & DemandFrontierDescriptor>
  | Readonly<
      {
        readonly scope: "target";
        readonly target: Readonly<DemandControllerImplementationTargetReference>;
      } & ImplementationFrontierDescriptor &
        RearmDelivery
    >
  | Readonly<
      {
        readonly scope: "target";
        readonly target: Readonly<DemandControllerTestTargetReference>;
      } & TestFrontierDescriptor &
        RearmDelivery
    >;

export type DemandControllerRouteBlocker =
  | Readonly<{
      /** 评审 blocked：外部条件未解除；同一结果上的下一份决定必须带 resumption。 */
      readonly kind: "external-condition";
      readonly owner: "controller-implementation-review" | "controller-test-review";
      readonly targetTaskId: WakeflowDurableId<"target-task">;
      readonly targetReviewDecisionId: WakeflowDurableId<"target-review-decision">;
      readonly decisionDigest: Sha256Digest;
      /**
       * 这份 blocked 决定写明在等谁（1.4.8）：`user` 是等使用者回答，`condition` 是等别的条件。决定没写
       * （含 1.4.8 之前的决定）时缺席，路由与它的摘要同此前逐字节相同。问题的原文不进路由：路由是每次
       * status 都读的、绑着摘要的寻路对象，原文留在决定里，查一次评审单元就拿到。
       */
      readonly waitingOn?: "user" | "condition";
    }>
  | Readonly<{
      /** research Demand 还没有 document 类受管证据，不能完成（§13.94 D8）。 */
      readonly kind: "research-evidence-missing";
      readonly owner: "demand-lifecycle";
    }>
  | Readonly<{
      readonly kind: "awaiting-decision";
      readonly owner: "user";
      readonly escalationEventId: WakeflowDurableId<"demand-event">;
    }>;

export interface DemandControllerRoute {
  readonly kind: typeof DEMAND_CONTROLLER_ROUTE_KIND;
  readonly schemaVersion: typeof DEMAND_CONTROLLER_ROUTE_SCHEMA_VERSION;
  readonly programId: WakeflowDurableId<"program">;
  readonly demandId: WakeflowDurableId<"demand">;
  readonly demandType: LoadedDemandEventSourcingRootAuthority["identity"]["demandType"];
  readonly lifecycle: LoadedDemandEventSourcingRootAuthority["aggregate"]["state"]["lifecycle"];
  readonly authorityDigest: Sha256Digest;
  readonly observedEventStream: DemandPostAcceptanceRoute["observedEventStream"];
  readonly reviewSnapshotDigest: Sha256Digest;
  readonly postAcceptanceRouteDigest?: Sha256Digest;
  readonly disposition: "work-available" | "blocked" | "terminal" | "awaiting-decision";
  readonly frontiers: readonly Readonly<DemandControllerRouteFrontier>[];
  readonly blockers: readonly Readonly<DemandControllerRouteBlocker>[];
  readonly routeDigest: Sha256Digest;
}

export type DemandControllerRouteErrorReason = "relation";

class DemandControllerRouteError extends ModuleError<DemandControllerRouteErrorReason> {
  static override readonly code = "wakeflow-demand-controller-route";
}

const fail: Fail<DemandControllerRouteErrorReason> = failWith(DemandControllerRouteError);

/** 路由的两份来源（Authority 与 Review Snapshot 推出的 Post-Acceptance 路由）互相对不上。 */
const ROUTE_PATH = "$route";

/** 把无Implementation Target的Demand条件解析为唯一Controller责任前沿。 */
export function resolveDemandControllerDemandFrontierDescriptor(
  condition: DemandControllerDemandFrontierCondition,
): ScopedDemandFrontierDescriptor {
  switch (condition) {
    case "implementation-planning-required":
      return Object.freeze({
        scope: "demand" as const,
        kind: "implementation-task-planning" as const,
        owner: "target-task-planning" as const,
      });
    case "research-completion-required":
      return Object.freeze({
        scope: "demand" as const,
        kind: "research-completion-required" as const,
        owner: "demand-lifecycle" as const,
      });
  }
}

/** 把Implementation Target phase解析为唯一Controller责任前沿：从 contracts 的 Target 阶段表派生。 */
export function resolveDemandControllerImplementationFrontierDescriptor(
  phase: DemandControllerImplementationTargetPhase,
): ScopedImplementationFrontierDescriptor | null {
  const frontier = WAKEFLOW_IMPLEMENTATION_TARGET_PHASE_RULES[phase].frontier;
  return frontier === null ? null : Object.freeze({ scope: "target" as const, ...frontier });
}

/** 把已闭合Post-Acceptance stage解析为唯一Controller责任前沿。 */
export function resolveDemandControllerPostAcceptanceFrontierDescriptor(
  status: DemandControllerPostAcceptanceStageStatus,
): ScopedDemandFrontierDescriptor | ScopedTestFrontierDescriptor {
  switch (status) {
    case "completion-preflight":
      return Object.freeze({
        scope: "demand" as const,
        kind: "demand-completion-preflight" as const,
        owner: "demand-completion" as const,
      });
    case "test-task-planning":
      return Object.freeze({
        scope: "demand" as const,
        kind: "test-task-planning" as const,
        owner: "test-task-planning" as const,
      });
    case "test-delivery-planning":
      return Object.freeze({
        scope: "target" as const,
        kind: "test-delivery-planning" as const,
        owner: "test-delivery-preparation" as const,
      });
    case "test-host-effect-execution":
      return Object.freeze({
        scope: "target" as const,
        kind: "test-host-effect-execution" as const,
        owner: "agent-host" as const,
      });
    case "test-result-planning":
      return Object.freeze({
        scope: "target" as const,
        kind: "test-target-result-import" as const,
        owner: "target-result-import" as const,
      });
    case "test-result-review-planning":
    case "test-review-escalated":
      return Object.freeze({
        scope: "target" as const,
        kind: "test-result-review" as const,
        owner: "controller-test-review" as const,
      });
    case "test-another-attempt-planning":
      return Object.freeze({
        scope: "target" as const,
        kind: "test-delivery-rerun-planning" as const,
        owner: "test-delivery-preparation" as const,
      });
    case "test-review-blocked":
      return Object.freeze({
        scope: "target" as const,
        kind: "test-review-blocked" as const,
        owner: "controller-test-review" as const,
      });
    case "test-delivery-rearm-planning":
      return Object.freeze({
        scope: "target" as const,
        kind: "test-host-effect-rearm" as const,
        owner: "target-host-effect-rearm" as const,
      });
  }
}

function isImplementationTarget(
  target: Readonly<DemandTargetTaskState>,
): target is Readonly<ImplementationTargetState> {
  return target.workType !== "test";
}

function implementationTargetReference(
  target: Readonly<ImplementationTargetState>,
): Readonly<DemandControllerImplementationTargetReference> {
  return Object.freeze({
    workType: "implementation" as const,
    targetTaskId: target.targetTaskId,
    taskPackageId: target.taskPackageId,
    taskPackageDigest: target.taskPackageDigest,
    repositoryId: target.repositoryId,
    windowId: target.windowId,
    phase: target.phase,
  });
}

function testTargetReference(
  target: Readonly<TestTargetState>,
): Readonly<DemandControllerTestTargetReference> {
  return Object.freeze({
    workType: "test" as const,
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
function waitingOnOf(
  snapshot: Readonly<DemandResultReviewSnapshot>,
  targetReviewDecisionId: WakeflowDurableId<"target-review-decision">,
): Readonly<{ readonly waitingOn?: "user" | "condition" }> {
  for (const target of snapshot.targets) {
    if (
      target.status === "review-decided" &&
      target.reviewDecision.targetReviewDecisionId === targetReviewDecisionId
    ) {
      const party = target.reviewDecision.waitingOn?.party;
      return party === undefined ? {} : { waitingOn: party };
    }
  }
  return {};
}

function implementationFrontier(
  target: Readonly<ImplementationTargetState>,
  snapshot: Readonly<DemandResultReviewSnapshot>,
): Readonly<{
  readonly frontier: Readonly<DemandControllerRouteFrontier> | null;
  readonly blocker: Readonly<DemandControllerRouteBlocker> | null;
}> {
  // rearm 用尽的发送前拒绝只剩换新信封一条路：前沿回到准备，而不是指向会被拒的 rearm。
  const rearmExhausted =
    target.phase === "host-effect-rejected" &&
    target.currentDelivery.generation > DELIVERY_REARM_LIMIT;
  const descriptor = resolveDemandControllerImplementationFrontierDescriptor(
    rearmExhausted ? "planned" : target.phase,
  );
  if (descriptor === null) {
    return Object.freeze({ frontier: null, blocker: null });
  }
  const blocker =
    target.phase === "review-blocked"
      ? Object.freeze({
          kind: "external-condition" as const,
          owner: "controller-implementation-review" as const,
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

function targetTaskIdFromPostAcceptanceStage(
  stage: ReadyPostAcceptanceStage,
): WakeflowDurableId<"target-task"> | null {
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

function postAcceptanceFrontier(
  loaded: Readonly<LoadedDemandEventSourcingRootAuthority>,
  route: Readonly<DemandPostAcceptanceRoute>,
): Readonly<DemandControllerRouteFrontier> {
  const stage = route.nextStage;
  if (stage.status === "not-ready") fail("relation", ROUTE_PATH);
  const rearmExhausted =
    stage.status === "test-delivery-rearm-planning" &&
    stage.rejectedDelivery.generation > DELIVERY_REARM_LIMIT;
  const descriptor = resolveDemandControllerPostAcceptanceFrontierDescriptor(
    rearmExhausted ? "test-delivery-planning" : stage.status,
  );
  if (descriptor.scope === "demand") {
    return descriptor;
  }
  const targetTaskId = targetTaskIdFromPostAcceptanceStage(stage);
  const target =
    targetTaskId === null
      ? undefined
      : loaded.aggregate.state.targetTasks.find(
          (entry) => entry.workType === "test" && entry.targetTaskId === targetTaskId,
        );
  if (target === undefined || target.workType !== "test") fail("relation", ROUTE_PATH);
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
function postAcceptanceBlocker(
  route: Readonly<DemandPostAcceptanceRoute>,
  snapshot: Readonly<DemandResultReviewSnapshot>,
): Readonly<DemandControllerRouteBlocker> | null {
  const stage = route.nextStage;
  if (stage.status !== "test-review-blocked") return null;
  return Object.freeze({
    kind: "external-condition" as const,
    owner: "controller-test-review" as const,
    targetTaskId: stage.testReview.targetTaskId,
    targetReviewDecisionId: stage.testReview.targetReviewDecisionId,
    decisionDigest: stage.testReview.decisionDigest,
    ...waitingOnOf(snapshot, stage.testReview.targetReviewDecisionId),
  });
}

function frontierSortKey(frontier: Readonly<DemandControllerRouteFrontier>): string {
  return frontier.scope === "demand"
    ? `0\u0000${frontier.kind}`
    : `1\u0000${frontier.target.targetTaskId}\u0000${frontier.kind}`;
}

function sortedFrontiers(
  values: readonly Readonly<DemandControllerRouteFrontier>[],
): readonly Readonly<DemandControllerRouteFrontier>[] {
  return Object.freeze(
    [...values].sort((left, right) => {
      const leftKey = frontierSortKey(left);
      const rightKey = frontierSortKey(right);
      return leftKey < rightKey ? -1 : leftKey > rightKey ? 1 : 0;
    }),
  );
}

function routeBasis(
  loaded: Readonly<LoadedDemandEventSourcingRootAuthority>,
  postAcceptanceRoute: Readonly<DemandPostAcceptanceRoute>,
  snapshot: Readonly<DemandResultReviewSnapshot>,
): Omit<DemandControllerRoute, "routeDigest"> {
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
  } as const;

  if (lifecycle === "cancelled" || lifecycle === "completed") {
    if (
      postAcceptanceRoute.nextStage.status !== "not-ready" ||
      postAcceptanceRoute.nextStage.reason !== `demand-${lifecycle}`
    ) {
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
          scope: "demand" as const,
          kind: "decision-required" as const,
          owner: "user" as const,
        }),
      ]),
      blockers: Object.freeze([
        Object.freeze({
          kind: "awaiting-decision" as const,
          owner: "user" as const,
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
      if (
        stage.status === "completion-preflight" &&
        stage.testingClosure.mode === "not-applicable"
      ) {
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
            kind: "research-evidence-missing" as const,
            owner: "demand-lifecycle" as const,
          }),
        ]),
      };
    }
    if (
      postAcceptanceRoute.nextStage.status !== "not-ready" ||
      postAcceptanceRoute.nextStage.reason !== "no-target-tasks"
    ) {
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

  const openImplementationTargets = implementationTargets.filter(
    (target) => target.phase !== "accepted" && target.phase !== "superseded",
  );
  if (openImplementationTargets.length > 0) {
    if (
      postAcceptanceRoute.nextStage.status !== "not-ready" ||
      postAcceptanceRoute.nextStage.reason !== "targets-not-accepted"
    ) {
      fail("relation", ROUTE_PATH);
    }
    const frontiers: Readonly<DemandControllerRouteFrontier>[] = [];
    const blockers: Readonly<DemandControllerRouteBlocker>[] = [];
    for (const target of openImplementationTargets) {
      const mapped = implementationFrontier(target, snapshot);
      if (mapped.frontier !== null) frontiers.push(mapped.frontier);
      if (mapped.blocker !== null) blockers.push(mapped.blocker);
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

  if (postAcceptanceRoute.nextStage.status === "not-ready") fail("relation", ROUTE_PATH);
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
export function buildDemandControllerRoute(
  loaded: Readonly<LoadedDemandEventSourcingRootAuthority>,
  snapshot: Readonly<DemandResultReviewSnapshot>,
): Readonly<DemandControllerRoute> {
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
export async function deriveDemandRouteNext(
  demandRoot: RootedDirectory,
  loaded: Readonly<LoadedDemandEventSourcingRootAuthority>,
  options: Readonly<{ errorPath: string; signal?: AbortSignal | undefined }>,
): Promise<Readonly<NextProjection>> {
  const snapshot = await readDemandResultReviewSnapshotAt(
    demandRoot,
    options.errorPath,
    options.signal,
  );
  return deriveNextProjection(buildDemandControllerRoute(loaded, snapshot));
}
