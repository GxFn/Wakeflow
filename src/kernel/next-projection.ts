import type { WakeflowToolName } from "../contracts/vocabulary/wakeflow-tool-names.js";

/**
 * Wakeflow Kernel / Next Projection：从 Controller 路由派生"下一步是谁、用哪个工具"
 * （ADR-0012 决定 D2）。每个变更结果都带这份投影，Controller 不必再单独查路由。
 *
 * 输入只用路由的结构形状，不依赖治理层类型；前沿到工具的映射是一张数据表。手写的 `next` 也从这张表
 * 取（`nextAt`、`blockedNext`、`suggestNext`、`NO_NEXT`，主题 C 批 N）：工具名是闭合的联合类型，
 * 一个前沿的责任方与工具只写在表里一处；调用处只写它有意偏离表的那一项。
 */

export type NextOwner = "controller" | "target" | "test" | "user" | "none";

/**
 * 建议的那一次调用要用的标识（ADR-0029 决定 6）：Demand、当前流修订，以及前沿指向的目标与投递。有了它，
 * Controller 做完一步可以直接做下一步，不必为了拿标识再读一遍 status。
 */
export interface NextProjectionSubject {
  readonly demandId: string;
  readonly streamRevision: number;
  readonly targetTaskId?: string;
  readonly deliveryId?: string;
}

export interface NextProjection {
  readonly frontier: string | null;
  readonly owner: NextOwner;
  readonly suggestedTool: WakeflowToolName | null;
  readonly blockers: readonly string[];
  /** 路由来自一个 Demand 且还有前沿时给出；终态、没有前沿与非 Demand 的路由没有。 */
  readonly subject?: Readonly<NextProjectionSubject>;
}

export interface NextProjectionRouteShape {
  readonly disposition: string;
  readonly frontiers: readonly Readonly<{
    readonly kind: string;
    readonly target?: Readonly<{ readonly targetTaskId: string }>;
    readonly deliveryId?: string;
  }>[];
  /**
   * `waitingOn`：一份搁置的评审决定写明在等谁（1.4.8）；只有它为 `user` 时影响责任方。`targetTaskId`：阻塞项挡着的
   * 那个目标（外部条件阻塞项带它）；`work-available` 时被点名的目标的前沿不作下一步（open-items H15）。
   */
  readonly blockers: readonly Readonly<{
    readonly kind: string;
    readonly waitingOn?: string;
    readonly targetTaskId?: string;
  }>[];
  readonly demandId?: string;
  readonly observedEventStream?: Readonly<{ readonly streamRevision: number }>;
}

/**
 * 前沿种类 → 责任方与建议工具。前一段是 Controller 路由推出的前沿，路由里未列出的种类归 Controller 且
 * 不建议工具；后一段是各工具自己的 `next` 点名的前沿（预览之后的 apply、窗口与维护、制品与恢复）。
 */
export const NEXT_FRONTIER_TABLE = Object.freeze({
  "requirement-confirmation": {
    owner: "user",
    tool: "wakeflow_publish_requirement",
  },
  "requirement-claim": {
    owner: "controller",
    tool: "wakeflow_create_demand",
  },
  "implementation-task-planning": {
    owner: "controller",
    tool: "wakeflow_plan_target_task",
  },
  "test-task-planning": {
    owner: "controller",
    tool: "wakeflow_plan_target_task",
  },
  "implementation-delivery-planning": {
    owner: "controller",
    tool: "wakeflow_prepare_delivery",
  },
  "implementation-host-effect-execution": {
    owner: "controller",
    tool: "wakeflow_record_delivery_outcome",
  },
  "implementation-target-result-import": {
    owner: "target",
    tool: "wakeflow_import_target_result",
  },
  "implementation-host-effect-rearm": {
    owner: "controller",
    tool: "wakeflow_rearm_delivery",
  },
  "implementation-result-review": {
    owner: "controller",
    tool: "wakeflow_record_implementation_review_decision",
  },
  "implementation-review-blocked": {
    owner: "controller",
    tool: "wakeflow_record_implementation_review_decision",
  },
  "test-delivery-planning": {
    owner: "controller",
    tool: "wakeflow_prepare_delivery",
  },
  "test-host-effect-execution": {
    owner: "controller",
    tool: "wakeflow_record_delivery_outcome",
  },
  "test-host-effect-rearm": {
    owner: "controller",
    tool: "wakeflow_rearm_delivery",
  },
  "test-target-result-import": {
    owner: "test",
    tool: "wakeflow_import_target_result",
  },
  "test-result-review": {
    owner: "controller",
    tool: "wakeflow_record_test_review_decision",
  },
  "test-delivery-rerun-planning": {
    owner: "controller",
    tool: "wakeflow_prepare_delivery",
  },
  "test-review-blocked": {
    owner: "controller",
    tool: "wakeflow_record_test_review_decision",
  },
  "demand-completion-preflight": {
    owner: "controller",
    tool: "wakeflow_complete_demand",
  },
  // research Demand 的完成物是 document 类受管证据；有了证据就由 Controller 完成（§13.94 D8）。
  "research-completion-required": {
    owner: "controller",
    tool: "wakeflow_complete_demand",
  },
  "decision-required": { owner: "user", tool: "wakeflow_continue_demand" },
  // 1.4.12 起没有产出者（归档之后没有 Controller 的下一步）；留着让 1.4.12 之前写下的用量行照旧读得出。
  "demand-continuation": {
    owner: "controller",
    tool: "wakeflow_continue_demand",
  },
  // pod 切片（ADR-0010 D6）：创建后登记窗口，关闭中退役窗口与处置检出，两段 close 都回到 wakeflow_pod。
  "pod-create-apply": { owner: "controller", tool: "wakeflow_pod" },
  "pod-window-registration": { owner: "controller", tool: "wakeflow_register_window_binding" },
  "pod-close-apply": { owner: "controller", tool: "wakeflow_pod" },
  "pod-window-decommission": { owner: "controller", tool: "wakeflow_register_window_binding" },
  "pod-worktree-disposal": { owner: "controller", tool: null },
  // 以下是工具自己的 `next` 点名的前沿，路由不会推出它们。
  "requirement-publication-apply": { owner: "user", tool: "wakeflow_publish_requirement" },
  // supplement 包不认领，并入完成了父需求的 Demand（Q7 裁决）。
  "supplement-attach": { owner: "controller", tool: "wakeflow_continue_demand" },
  "demand-creation-apply": { owner: "controller", tool: "wakeflow_create_demand" },
  "demand-complete-apply": { owner: "controller", tool: "wakeflow_complete_demand" },
  "demand-cancel-apply": { owner: "controller", tool: "wakeflow_cancel_demand" },
  "demand-continuation-apply": { owner: "controller", tool: "wakeflow_continue_demand" },
  "evidence-record-apply": { owner: "controller", tool: "wakeflow_record_evidence" },
  // 开窗与登记是 Controller（首跑时是引导会话）自己用宿主手段做的步骤（现场 L22）。
  "window-registration": { owner: "controller", tool: "wakeflow_register_window_binding" },
  "work-claim-recovery": { owner: "controller", tool: "wakeflow_register_window_binding" },
  "window-launch": { owner: "controller", tool: "wakeflow_register_window_binding" },
  "workspace-maintenance-apply": { owner: "user", tool: "wakeflow_maintain_workspace" },
  "workspace-maintenance-blocked": { owner: "user", tool: null },
  "workspace-maintenance": { owner: "controller", tool: "wakeflow_maintain_workspace" },
  // 已停用的工作区（ADR-0024）：没有人要做什么。
  "workspace-detached": { owner: "none", tool: null },
  "runtime-artifact-unavailable": { owner: "user", tool: null },
  "runtime-artifact-outdated": { owner: "user", tool: null },
  "window-artifact-stale": { owner: "controller", tool: null },
  // 被清空的绑定窗口重新接上（open-items Y22）；窗口持有工作认领时 status 的那一条不带工具。
  "window-session-cleared": { owner: "controller", tool: "wakeflow_register_window_binding" },
  // 窗口里换成了一段没有绑定的对话（`/resume`，open-items L37）：留哪一段只有使用者说得出，没有工具。
  "window-session-switched": { owner: "user", tool: null },
  // status 自己的逐窗口原因与空闲原因（W41、§13.188 I1）：过期窗口有过对话的就地 resume（宿主手段，
  // 没有 Wakeflow 工具），从未对话的重开（replace 是其中登记的一步）。
  "stale-window-resume": { owner: "controller", tool: null },
  "stale-window-relaunch": { owner: "controller", tool: "wakeflow_register_window_binding" },
  "requirement-authoring": { owner: "user", tool: null },
  // 接手的工具随记录的种类而变，由调用处从 `DEMAND_RECOVERY_TOOLS` 取。
  "demand-recovery": { owner: "controller", tool: null },
  // 一个 Demand 的规划事实读不出（需求或 supplement 的成员核对不上、活目标的包不在，1.4.12 批 N1）：路由不带
  // 它们建，下一步是去 verify 看哪一处读不出；阻塞项带读不出的原因。
  "planning-facts-unreadable": { owner: "controller", tool: "wakeflow_verify" },
  // status 读不出一个活动 Demand（根打不开、没有路线，又没有恢复记录）或整个 demands / board 域（1.4.12 批 E2a）：
  // 不是空闲；下一步是去 verify 看哪一处读不出，再告诉使用者。
  "demand-unavailable": { owner: "controller", tool: "wakeflow_verify" },
  "domain-unavailable": { owner: "controller", tool: "wakeflow_verify" },
  // 派生页面被手改或不是私有的普通文件（status 的 `projection.wayOut` 说出路）：维护修不了，归使用者。
  "projection-page-unsafe": { owner: "user", tool: null },
  // 父需求撤回了的 supplement 包永远并不进去：由 Design 撤回它或改发给后继（看板条目的 `parentWithdrawal`）。
  "supplement-stranded": { owner: "user", tool: "wakeflow_publish_requirement" },
  // supplement 包要并入的已归档 Demand 的 pod 已不在配置里（1.4.12 批 E3d，L11 E1）：续接以 `pod-unknown` 拒绝，
  // 出路是 Design 撤回它、再单独发布，归使用者、不点名工具。
  "pod-unknown": { owner: "user", tool: null },
} as const satisfies Readonly<
  Record<string, Readonly<{ owner: NextOwner; tool: WakeflowToolName | null }>>
>);

export type WakeflowFrontier = keyof typeof NEXT_FRONTIER_TABLE;

function isWakeflowFrontier(kind: string): kind is WakeflowFrontier {
  return Object.hasOwn(NEXT_FRONTIER_TABLE, kind);
}

/**
 * 一个 Demand 停在被打断的事务上时的前沿与出口（1.4.1 段 1b）。前沿不是路线推出来的，是盘面上留着的
 * 恢复记录点出来的；哪一类记录由哪个工具的 recover 接手写在这里，demand 切片的拒绝与
 * observation 切片的 status、verify 用同一张表，不互相引用。工具名与各切片自己导出的常量相等，由测试钉住。
 */
export const DEMAND_RECOVERY_FRONTIER = "demand-recovery" as const satisfies WakeflowFrontier;
export const DEMAND_RECOVERY_TOOLS = Object.freeze({
  publication: "wakeflow_create_demand",
  evidence: "wakeflow_record_evidence",
  "append-candidates": "wakeflow_maintain_workspace",
  complete: "wakeflow_complete_demand",
  cancel: "wakeflow_cancel_demand",
  continue: "wakeflow_continue_demand",
} as const satisfies Readonly<Record<string, WakeflowToolName>>);

/** 没有下一步：无前沿、无责任方、无工具、无阻塞。 */
export const NO_NEXT: Readonly<NextProjection> = Object.freeze({
  frontier: null,
  owner: "none",
  suggestedTool: null,
  blockers: Object.freeze([]),
});

function cappedBlockers(blockers: readonly string[], cap: number | undefined): readonly string[] {
  return Object.freeze(cap === undefined ? [...blockers] : blockers.slice(0, cap));
}

/**
 * 表里一个前沿的 `next`：责任方与工具取自那一行，`extra` 只写调用处有意的偏离；`cap` 按结果 Schema 的
 * 上限截断阻塞项。
 */
export function nextAt(
  frontier: WakeflowFrontier,
  extra: Readonly<{
    owner?: NextOwner;
    tool?: WakeflowToolName | null;
    blockers?: readonly string[];
    subject?: Readonly<NextProjectionSubject>;
    cap?: number;
  }> = {},
): Readonly<NextProjection> {
  const row: Readonly<{ owner: NextOwner; tool: WakeflowToolName | null }> =
    NEXT_FRONTIER_TABLE[frontier];
  return Object.freeze({
    frontier,
    owner: extra.owner ?? row.owner,
    suggestedTool: extra.tool === undefined ? row.tool : extra.tool,
    blockers: cappedBlockers(extra.blockers ?? [], extra.cap),
    ...(extra.subject === undefined ? {} : { subject: extra.subject }),
  });
}

/** 阻塞、没有前沿的 `next`：列出阻塞项，不建议工具。 */
export function blockedNext(
  blockers: readonly string[],
  owner: NextOwner = "controller",
  cap?: number,
): Readonly<NextProjection> {
  return Object.freeze({
    frontier: null,
    owner,
    suggestedTool: null,
    blockers: cappedBlockers(blockers, cap),
  });
}

/** 没有前沿也没有责任方、只建议一个工具的 `next`（例如回去看看板）。 */
export function suggestNext(tool: WakeflowToolName): Readonly<NextProjection> {
  return Object.freeze({
    frontier: null,
    owner: "none",
    suggestedTool: tool,
    blockers: Object.freeze([]),
  });
}

function subjectOf(
  route: Readonly<NextProjectionRouteShape>,
  first: NextProjectionRouteShape["frontiers"][number],
): Readonly<{ subject?: Readonly<NextProjectionSubject> }> {
  if (route.demandId === undefined || route.observedEventStream === undefined) return {};
  return {
    subject: Object.freeze({
      demandId: route.demandId,
      streamRevision: route.observedEventStream.streamRevision,
      ...(first.target === undefined ? {} : { targetTaskId: first.target.targetTaskId }),
      ...(first.deliveryId === undefined ? {} : { deliveryId: first.deliveryId }),
    }),
  };
}

type RouteFrontierShape = NextProjectionRouteShape["frontiers"][number];

/**
 * 下一步的选法（1.4.12 批 N1、N2，只写在这里）。能动指目标前沿的目标没有被阻塞项点名（open-items H15）；路由把目标
 * 前沿按规划的先后排（顺序进路由摘要，这里不动它）。
 *
 * - `work-available`：能动的目标前沿里先取责任方是 Controller 的那个，没有就取第一个能动的；一个目标前沿都没有时
 *   （还没有目标，或目标都已接受、取代）才取路由的第一个前沿，即 Demand 一级的那个（例如规划缺口）。规划缺口属于
 *   整个 Demand、说不出该落在哪个仓库，目标还开着时它只列出、不被选中：在那个目标的仓库里那时规划会被拒
 *   （`lineage-replacement-required`），或只能取代一个只差做完的目标；别的仓库里规划是接纳的，路由却说不出缺的条目
 *   属于它。目标前沿都被点名时路由是 blocked，走不到这里；万一走到，照旧取第一个。
 * - `awaiting-decision`：路由的第一个前沿是使用者的决定，其后是别的开着的目标各自的前沿（升级只停它自己那一条线），
 *   最后可能是规划缺口。
 *   能动的目标前沿里有 Controller 的一步就先取它（使用者的决定照旧列在路由里）；没有就是决定，责任方是使用者。
 *   缺口不被选中：被升级的目标还开着。
 *
 * 表里没有的种类归 Controller。
 */
function movableTargetFrontiers(
  route: Readonly<NextProjectionRouteShape>,
): readonly RouteFrontierShape[] {
  const named = new Set(
    route.blockers.flatMap((blocker) =>
      blocker.targetTaskId === undefined ? [] : [blocker.targetTaskId],
    ),
  );
  return route.frontiers.filter(
    (frontier) => frontier.target !== undefined && !named.has(frontier.target.targetTaskId),
  );
}

function controllerOwned(frontiers: readonly RouteFrontierShape[]): RouteFrontierShape | undefined {
  return frontiers.find(
    (frontier) =>
      !isWakeflowFrontier(frontier.kind) ||
      NEXT_FRONTIER_TABLE[frontier.kind].owner === "controller",
  );
}

function movableFrontier(
  route: Readonly<NextProjectionRouteShape>,
  first: RouteFrontierShape,
): RouteFrontierShape {
  if (!route.frontiers.some((frontier) => frontier.target !== undefined)) return first;
  const movable = movableTargetFrontiers(route);
  return controllerOwned(movable) ?? movable[0] ?? first;
}

function awaitingDecisionNext(
  route: Readonly<NextProjectionRouteShape>,
  first: RouteFrontierShape,
  blockers: readonly string[],
): Readonly<NextProjection> {
  const ready = controllerOwned(movableTargetFrontiers(route));
  const chosen = ready ?? first;
  const row = isWakeflowFrontier(chosen.kind) ? NEXT_FRONTIER_TABLE[chosen.kind] : undefined;
  return Object.freeze({
    frontier: chosen.kind,
    owner: ready === undefined ? "user" : "controller",
    suggestedTool: row?.tool ?? null,
    blockers,
    ...subjectOf(route, chosen),
  });
}

export function deriveNextProjection(
  route: Readonly<NextProjectionRouteShape>,
): Readonly<NextProjection> {
  const blockers = Object.freeze(route.blockers.map((blocker) => blocker.kind));
  const first = route.frontiers[0];
  if (route.disposition === "terminal" || first === undefined) {
    return Object.freeze({
      frontier: null,
      owner: "none",
      suggestedTool: null,
      blockers,
    });
  }
  if (route.disposition === "awaiting-decision")
    return awaitingDecisionNext(route, first, blockers);
  const mapped = isWakeflowFrontier(first.kind) ? NEXT_FRONTIER_TABLE[first.kind] : undefined;
  const subject = subjectOf(route, first);
  if (route.disposition === "blocked") {
    // 没有一个前沿能动，而其中一份搁置写明在等使用者回答：下一步是使用者的（1.4.8）。前沿、工具（没有）
    // 与阻塞项照旧；还有别的前沿能动时路由是 work-available，走不到这里。
    const waitingOnUser = route.blockers.some((blocker) => blocker.waitingOn === "user");
    return Object.freeze({
      frontier: first.kind,
      owner: waitingOnUser ? "user" : (mapped?.owner ?? "user"),
      suggestedTool: null,
      blockers,
      ...subject,
    });
  }
  const chosen = route.disposition === "work-available" ? movableFrontier(route, first) : first;
  const chosenRow = isWakeflowFrontier(chosen.kind) ? NEXT_FRONTIER_TABLE[chosen.kind] : undefined;
  return Object.freeze({
    frontier: chosen.kind,
    owner: chosenRow?.owner ?? "controller",
    suggestedTool: chosenRow?.tool ?? null,
    blockers,
    ...subjectOf(route, chosen),
  });
}
