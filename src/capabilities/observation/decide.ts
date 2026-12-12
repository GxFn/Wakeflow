import type { Sha256Digest } from "../../foundation/crypto/sha256.js";
import type { PortableResourcePath } from "../../foundation/filesystem/portable-resource-path.js";
import {
  type EarlierBindingDelivery,
  earlierBindingPrepareNext,
} from "../../application/observation/window-delivery-facts.js";
import {
  WAKEFLOW_ACTIVE_WORKSPACE_INDEX_REF,
  WAKEFLOW_ACTIVE_WORKSPACE_STATUS_REF,
} from "../../kernel/layout.js";
import type { WakeflowToolName } from "../../contracts/vocabulary/wakeflow-tool-names.js";
import type { WakeflowWindowAction } from "../../contracts/vocabulary/wakeflow-window-judgment.js";
import {
  blockedNext,
  DEMAND_RECOVERY_FRONTIER,
  NEXT_FRONTIER_TABLE,
  NO_NEXT,
  nextAt,
  type NextProjection,
  type WakeflowFrontier,
} from "../../kernel/next-projection.js";
import {
  compareWakeflowArtifactVersions,
  newestWakeflowArtifactVersion,
} from "../../kernel/wakeflow-artifact-identity.js";
import { ACTIVE_PROJECTION_MODE_DRIFT } from "../../workspace/active-projection/active-projection.js";

/**
 * Wakeflow Capabilities / Observation：纯决定（gate-log §13.94 D1、D3、D10）。
 *
 * 这里没有 I/O：下一步的排序、verify 门的判定与汇总、投影新鲜度、worktree 处置引导都只看
 * service 从观察记录压出来的纯数据。
 */

export type NextActionOwner = "controller" | "target" | "test" | "user" | "none";

export interface NextAction {
  readonly owner: NextActionOwner;
  readonly tool: WakeflowToolName | null;
  readonly reason: string;
  readonly subject: string | null;
}

export interface ServerRuntimeInput {
  /** 本进程启动时读到的制品 `version`；manifest 缺席或没有版本为 null。 */
  readonly version: string | null;
  readonly manifestDigest: Sha256Digest | null;
  /** 现在磁盘上同一处 manifest 的摘要。 */
  readonly onDiskDigest: Sha256Digest | null;
  /** 所有宿主的会话里各自最新 session-start 记录的最高制品版本；没有可比的记录为 null。 */
  readonly newestSessionStartVersion: string | null;
}

export interface ServerRuntimeView {
  /**
   * `same`：进程脚下的 manifest 没变；`changed`：同路径被覆盖（就地更新）；`superseded`：有会话在更高
   * 版本的制品下启动过（按版本目录并存的安装，§3.6 C6）；`unknown`：没有 manifest 可比。
   */
  readonly artifactOnDisk: "same" | "changed" | "superseded" | "unknown";
  /** superseded 时那个更高的版本；其余为 null。 */
  readonly supersededBy: string | null;
}

/**
 * 服务进程自身的制品状态（§13.127；§3.6 C6）：先看版本轴——任一会话的启动版本高于本进程，本进程就是
 * 过期的那一个，不管它脚下的 manifest 有没有变；再看摘要轴（同路径覆盖）。两条轴都要有 manifest。
 */
export function deriveServerRuntime(
  input: Readonly<ServerRuntimeInput>,
): Readonly<ServerRuntimeView> {
  if (input.manifestDigest === null || input.onDiskDigest === null) {
    return Object.freeze({ artifactOnDisk: "unknown", supersededBy: null });
  }
  if (
    input.version !== null &&
    input.newestSessionStartVersion !== null &&
    compareWakeflowArtifactVersions(input.newestSessionStartVersion, input.version) > 0
  ) {
    return Object.freeze({
      artifactOnDisk: "superseded",
      supersededBy: input.newestSessionStartVersion,
    });
  }
  return Object.freeze({
    artifactOnDisk: input.onDiskDigest === input.manifestDigest ? "same" : "changed",
    supersededBy: null,
  });
}

export interface NextActionInput {
  /** 配置或活动布局读不到：先维护。 */
  readonly maintenance: boolean;
  readonly unregisteredWindows: readonly Readonly<{
    readonly windowId: string;
    readonly podId: string;
    readonly placement: "primary" | "worktree";
    /** pod 上有活动 Demand，或就是 primary：未登记窗口才值得先做。 */
    readonly podActive: boolean;
  }>[];
  readonly demands: readonly Readonly<{
    readonly demandId: string;
    /** 身份记录的 pod；省略即不知道，对认出的 Controller 算它自己的（`ownPod`）。 */
    readonly podId?: string;
    readonly placement: "primary" | "worktree";
    readonly disposition: string;
    readonly frontier: string | null;
    readonly owner: NextActionOwner;
    readonly suggestedTool: WakeflowToolName | null;
  }>[];
  /**
   * 看板上 pending 的需求包。`attachToDemandId` 只在 supplement 包上出现（Q7 裁决）：它并入的那个已完成
   * Demand，父需求还没有完成的 Demand 时为 null——这样的包不认领，也暂时没有可做的一步。
   */
  readonly pendingPackages: readonly Readonly<{
    readonly requirementId: string;
    readonly attachToDemandId?: string | null;
    /**
     * supplement 包并入的那个已归档 Demand 的 pod：续接在那个 pod 里重开它。归档观察读到它的清单时才有；省略即不知道，
     * 对认出的 Controller 算它自己的（`ownPod`）。
     */
    readonly podId?: string;
    /** 父需求已撤回：这个 supplement 包永远并不进去，下一步归 Design（1.4.12 批 E2a）。 */
    readonly stranded?: boolean;
    /**
     * 并入的那个已归档 Demand 的清单写着的 pod 已不在配置里（1.4.12 批 E3d，L11 E1）：续接会以 `pod-unknown` 拒绝，
     * 动作改成 `pod-unknown`，归使用者。只在读到了清单且它的 pod 不在配置里时为 true；读不到清单不算。
     */
    readonly podUnknown?: boolean;
  }>[];
  /**
   * 现在能认领一个需求包的 pod（开着、就绪、没有 Demand 根），按 podId；pod 或 Demand 读不出时为 null（不知道，
   * 照旧列出认领）。空列表时 pending 的包不列认领；认出的 Controller 的头只在名单有它的 pod（或名单为 null）时取认领。
   */
  readonly claimablePodIds?: readonly string[] | null;
  /**
   * 认出的 Controller 所在的 pod（ADR-0010 D3：一个 Controller 推进它自己 pod 的 Demand）。给出时它自己 pod 的恢复与
   * Demand 前沿排在别的 pod 的之前，`next` 取它自己 pod 的第一项（`callerNextFromActions`）；别的调用者为 null 或省略，
   * 动作与头都照旧。
   */
  readonly callerPodId?: string | null;
  /**
   * 创建或关闭到一半的 worktree pod（1.4.12 批 E3d，L11 G1），每个 pod 一步，取自 pod 工具自己的 `next` 的同一个函数
   * （`podNext`）。它们是 primary pod 的 Controller 的事：认出的别的 pod 的 Controller 照列而不取作头。
   */
  readonly podLifecycle?: readonly Readonly<PodLifecycleStep>[];
  /** primary pod 的标识：pod 生命周期的一步归它的 Controller。 */
  readonly primaryPodId?: string;
  /** 活动集合里读不出的 Demand（根打不开或没有路线），又没有恢复记录：各出一条 `demand-unavailable`。 */
  readonly unavailableDemands?: readonly string[];
  /** 读不出的 demands / board 域：各出一条 `domain-unavailable`，subject 是域名。 */
  readonly unavailableDomains?: readonly ("demands" | "board")[];
  /** 有派生页面 unsafe（手改或不是私有的普通文件）：维护修不了，排在最后一条归使用者的提醒。 */
  readonly projectionPagesUnsafe?: boolean;
  /** 本进程脚下的制品已更新或已被更高版本取代：本窗口的服务进程要重载（§13.127，§3.6 C6）。 */
  readonly artifactServerOutdated: boolean;
  /** 取代本进程的那个版本（`superseded`），作为下一步的 subject；就地覆盖或未过期时为 null。 */
  readonly artifactServerSupersededBy: string | null;
  /** 谁来换代过期的服务进程：按宿主画像的 `surfaces.runtimeRefresh`（C17）——Claude Code 的 Controller 就地重启，Codex 由用户重启应用。 */
  readonly artifactServerRefreshOwner: Extract<NextActionOwner, "controller" | "user">;
  readonly artifactServerUnavailable: boolean;
  /**
   * 窗口路线（1.4.12 批 E2a，G20）：status 点名的每个窗口一条，带窗口判断的状况与动作，路线由动作定
   * （`windowActionRoute`）。service 只交这几种状况的窗口：不在场（R1）、检出没了（Y26）、被清空（Y22）、换了对话
   * （L37），以及版本旧了而由 Controller 重启的（`stale`，W41）。`artifactStale` 是运行身份过期——不在场的窗口没有
   * 在跑的服务，从不算（E1）；`claimHeld` 是窗口此刻持有工作认领。
   */
  readonly windowRoutes?: readonly Readonly<WindowRouteInput>[];
  /**
   * 已发布的宿主资产（助手、状态栏脚本、设置条目）不是制品期望的那一份：`host-settings-assets` 门不通过。
   * reconcile 能修，而且要排在窗口重启之前——窗口是助手开的，上一版助手开出来的窗口没有这一版助手在启动时
   * 加的东西（1.3.0 终验：先重启、后 reconcile，七个窗口都没有带上写拒绝规则）。
   */
  readonly hostAssetsNeedRepair?: boolean;
  /**
   * 维护协议欠维护工具的一步（协议目录不全，或上一次维护没有做完）：窗口的重新登记要进操作作用域，这时一律被拒，
   * 所以维护同样排在窗口重启之前。从文件锁的版本更新上来的工作区就是这样——锁目录还没有建（ADR-0033
   * 实现记录 2；真实的 1.4.3 工作区上量出来的，§13.294）。协议冲突与正在跑的维护不算：工具不收。
   */
  readonly maintenanceProtocolPending?: boolean;
  /**
   * 停在被打断的事务上的 Demand 与接手它的工具（1.4.1 段 1b）：发布标记、证据事务、追加候选或生命周期
   * 日志还留着。它们各出一条 `demand-recovery` 动作，并且不再出自己的前沿——恢复没做完之前，前沿指的
   * 那一步要么被拒绝，要么会在半个事务上接着做。
   */
  readonly recoveries?: readonly Readonly<DemandRecoveryAction>[];
  /**
   * 持有孤儿工作认领、release-claim 也会放行的窗口（R25；`releasableOrphanWorkClaims`）：比 `claims[].orphan` 窄，
   * 端点会以 `claim-active` 拒绝的孤儿不在里面。活动 Demand 集合读不出时为空。
   */
  readonly orphanClaimWindows?: readonly string[];
}

/**
 * 一个 pod 的下一步：前沿、责任方与工具照 `podNext` 给的抄，主语逐窗口（要登记或退役的窗口）或是 pod 本身（处置检出、
 * 第二段 close）。
 */
export interface PodLifecycleStep {
  readonly podId: string;
  readonly frontier: string;
  readonly owner: NextActionOwner;
  readonly tool: WakeflowToolName | null;
  readonly subjects: readonly string[];
}

export interface DemandRecoveryAction {
  readonly demandId: string;
  readonly tool: WakeflowToolName;
  /** 根读得出时它的 pod；省略或 null 即不知道，对认出的 Controller 算它自己的（`ownPod`）。 */
  readonly podId?: string | null;
}

export interface WindowRouteInput {
  readonly windowId: string;
  /** `replaced`：窗口换绑之后、它的目标还没重新准备（判断是 `prepare-delivery`，1.4.12 E3c，H40）。 */
  readonly condition: "absent" | "checkout-missing" | "replaced" | "cleared" | "switched" | "stale";
  readonly action: WakeflowWindowAction;
  readonly artifactStale: boolean;
  readonly claimHeld: boolean;
  /**
   * `replaced` 的窗口要重新准备的那个目标：它的 Demand、当前流修订、目标与工作类型（1.4.12 E3c，H40）。带 demandId
   * 的 status 由它给出那个 Demand 的 `next`（`demandRouteNext`）；别的状况没有。
   */
  readonly prepare?: Readonly<EarlierBindingDelivery> | null;
}

const NEXT_ACTIONS_MAXIMUM = 64;
const WORKSPACE_MAINTENANCE_FRONTIER = "workspace-maintenance" as const satisfies WakeflowFrontier;
/** pending 的 supplement 包并入完成了它父需求的 Demand（Q7 裁决）：requirement-supplement 续接。 */
const SUPPLEMENT_ATTACH = "supplement-attach" as const satisfies WakeflowFrontier;
/**
 * 过期窗口的逐窗口路线（open-items W41）：从未有过对话的会话宿主不能 --resume，直接重开
 * （close → launch → replace → mark，登记工具是其中的 Wakeflow 一步）；有过对话的就地 resume。
 */
export const STALE_WINDOW_RELAUNCH = "stale-window-relaunch" as const satisfies WakeflowFrontier;
export const STALE_WINDOW_RESUME = "stale-window-resume" as const satisfies WakeflowFrontier;
/**
 * 被清空的绑定窗口重新接上（open-items Y22）：助手取新会话的观察（tmux 的 `rebind`），登记工具 `replace`，再 `mark`。
 * 窗口持有工作认领时路线不带工具：先把在途的投递了结。
 */
export const WINDOW_SESSION_CLEARED = "window-session-cleared" as const satisfies WakeflowFrontier;
/**
 * 窗口里跑着一段 Wakeflow 没有绑定的对话（`/resume`，open-items L37）：归使用者、不带工具。什么也不往那个窗口送、
 * 也不重启它，直到使用者说那个窗口留哪一段对话；路线让给使用者，不让 Controller 拿过期路线把它恢复回去。
 */
export const WINDOW_SESSION_SWITCHED =
  "window-session-switched" as const satisfies WakeflowFrontier;
/**
 * 开窗口并登记（维护的首跑 `next` 用的同一个前沿）：status 用它点名检出被删掉的 pod 产品窗口（open-items Y26），
 * subject 是窗口。
 */
export const WINDOW_LAUNCH = "window-launch" as const satisfies WakeflowFrontier;
/** 空闲工作区的下一步：用户在 Design 窗口起草需求（§13.188 I1）。 */
export const IDLE_REQUIREMENT_AUTHORING =
  "requirement-authoring" as const satisfies WakeflowFrontier;
/**
 * 孤儿工作认领的恢复（研究 6.1 第 1、2 条，R25）：持有者不是活动 Demand，或窗口当前绑定不是认领记下的那一代。
 * 登记工具的 `release-claim` 放行孤儿认领，窗口还活着也一样（使用者裁决 2026-12-01 第 4 条）。
 */
export const WORK_CLAIM_RECOVERY = "work-claim-recovery" as const satisfies WakeflowFrontier;

/**
 * status 自己的一条动作：责任方与工具取自 `next` 表的那一行，`extra` 只写调用处有意的偏离（与 `nextAt`
 * 同一个约定）。来自 Demand 路由的前沿不走这里，它们的责任方与工具由路由的投影给出。
 */
function tableAction(
  reason: WakeflowFrontier,
  subject: string | null,
  extra: Readonly<{ owner?: NextActionOwner; tool?: WakeflowToolName | null }> = {},
): NextAction {
  const row: Readonly<{ owner: NextActionOwner; tool: WakeflowToolName | null }> =
    NEXT_FRONTIER_TABLE[reason];
  return {
    owner: extra.owner ?? row.owner,
    tool: extra.tool === undefined ? row.tool : extra.tool,
    reason,
    subject,
  };
}

/**
 * 看板上 pending 的需求包，按看板自己的顺序（优先级，再发布时间；service 排好）一遍定下每个包的一步：普通的包在
 * 有 pod 能认领时去认领；supplement 包并入完成了它父需求的 Demand（subject 是这个包，要续接的 Demand 在看板视图
 * 同一条目的 `attachTo` 里），父需求还没有完成的 Demand 时等；父需求撤回了的归 Design（`supplement-stranded`），
 * 它从不被点名认领或并入；要并入的 Demand 所在的 pod 已不在配置里的归使用者（`pod-unknown`：Design 撤回它、单独
 * 发布）。两者互不遮盖：撤回了的父需求没有 `attachTo`，`pod-unknown` 只在有 `attachTo` 时判。
 */
function pendingPackageActions(
  pendingPackages: NextActionInput["pendingPackages"],
  claimablePodIds: NextActionInput["claimablePodIds"],
): readonly NextAction[] {
  const claimable = (claimablePodIds?.length ?? 1) > 0;
  return pendingPackages.flatMap((entry): NextAction[] => {
    if (entry.stranded === true) return [tableAction("supplement-stranded", entry.requirementId)];
    if (entry.attachToDemandId === null) return [];
    if (entry.attachToDemandId !== undefined) {
      if (entry.podUnknown === true) return [tableAction("pod-unknown", entry.requirementId)];
      return [tableAction(SUPPLEMENT_ATTACH, entry.requirementId)];
    }
    return claimable ? [tableAction("requirement-claim", entry.requirementId)] : [];
  });
}

/** 状况自己的路线名：动作不另有名字时（请使用者、等这一轮、回到原来的对话）路线用它。 */
const WINDOW_CONDITION_FRONTIERS = Object.freeze({
  stale: STALE_WINDOW_RESUME,
  absent: STALE_WINDOW_RELAUNCH,
  "checkout-missing": WINDOW_LAUNCH,
  replaced: WINDOW_LAUNCH,
  cleared: WINDOW_SESSION_CLEARED,
  switched: WINDOW_SESSION_SWITCHED,
} as const satisfies Readonly<Record<WindowRouteInput["condition"], WakeflowFrontier>>);

/**
 * 一个窗口的路线跟随判断的动作，每种动作一行（1.4.12 批 E2a，G20）：判断请使用者时归使用者、不点名工具；要先
 * 放掉认领时是认领恢复（与 inspect 说的同一步）；恢复会话与原地重启是就地 resume；重开并换绑按状况是
 * `window-launch` 或 `stale-window-relaunch`；先记下没发送的投递再重开的也是 `window-launch`（只在检出没了时有），
 * 点名记下投递结果的工具——认领放掉之前登记工具不收重开；换绑之后只差重新准备的也是 `window-launch`，点名准备投递
 * 的工具（那串步骤的最后一步，1.4.12 E3c，H40）；认下接替的会话是重新接上；回到原来的对话（带不带继续的那一句）
 * 不带工具；等这一轮、不用动与接着做（要在场观察，status 没有）没有路线——等这一轮没有哪个工具收。
 */
function windowActionRoute(window: Readonly<WindowRouteInput>): NextAction | null {
  const own = WINDOW_CONDITION_FRONTIERS[window.condition];
  switch (window.action) {
    case "ask-user":
      return tableAction(own, window.windowId, { owner: "user", tool: null });
    case "release-claim-and-launch":
      return tableAction(WORK_CLAIM_RECOVERY, window.windowId);
    case "recover-session":
    case "recover-session-and-continue":
    case "restart-in-place":
      return tableAction(STALE_WINDOW_RESUME, window.windowId);
    case "withdraw-delivery-and-launch":
      return tableAction(WINDOW_LAUNCH, window.windowId, {
        tool: "wakeflow_record_delivery_outcome",
      });
    case "prepare-delivery":
      return tableAction(WINDOW_LAUNCH, window.windowId, { tool: "wakeflow_prepare_delivery" });
    case "launch-and-bind":
      return tableAction(
        window.condition === "checkout-missing" ? WINDOW_LAUNCH : STALE_WINDOW_RELAUNCH,
        window.windowId,
      );
    case "adopt-session":
      return tableAction(WINDOW_SESSION_CLEARED, window.windowId);
    case "return-to-session":
    case "return-to-session-quietly":
      return tableAction(own, window.windowId, { tool: null });
    case "wait-for-turn":
    case "continue":
    case "none":
      return null;
  }
}

/**
 * 路线是 Controller 换代的过期窗口（汇总项 `window-artifact-stale` 的条件）：verify 的 `windows-stale` 只数它们，所以
 * status 与 verify 说同一组窗口。
 */
export function controllerRestartWindows(
  windows: readonly Readonly<WindowRouteInput>[],
): readonly string[] {
  return windows
    .filter(
      (window) =>
        window.condition === "stale" &&
        window.artifactStale &&
        windowActionRoute(window)?.owner === "controller",
    )
    .map((window) => window.windowId);
}

/**
 * 路线是 Controller 开窗口的窗口：pod-execution-location 的 `:checkout-missing` 只在这时归 `window-launch`。只差重新
 * 准备的窗口已经开着，不算。
 */
export function controllerLaunchWindows(
  windows: readonly Readonly<WindowRouteInput>[],
): readonly string[] {
  return windows
    .filter((window) => {
      const route = windowActionRoute(window);
      return (
        route?.reason === WINDOW_LAUNCH &&
        route.owner === "controller" &&
        window.action !== "prepare-delivery"
      );
    })
    .map((window) => window.windowId);
}

/**
 * 窗口路线的先后：过期（含持有认领的不在场窗口）、被清空、检出没了、换绑之后还没重新准备、换了对话；同一组按
 * windowId。
 */
const WINDOW_ROUTE_GROUPS = Object.freeze([
  "stale",
  "cleared",
  "checkout-missing",
  "replaced",
  "switched",
] as const);

/**
 * 窗口路线分两段（1.4.12 批 E2a，E1）：在投递之前的一段，以及排在 Demand 前沿之后的不在场而不持有认领的窗口——
 * 它没有在跑的服务，什么都不欠，不排在 Demand 之前。前一段有窗口的运行身份过期时以汇总项 `window-artifact-stale`
 * 起头（W41：整批路线按数据给出，不让 Controller 逐窗口 inspect 再试 resume）。
 */
function windowRouteActions(
  windows: readonly Readonly<WindowRouteInput>[],
): Readonly<{ early: readonly NextAction[]; late: readonly NextAction[] }> {
  const sorted = [...windows].sort((left, right) => left.windowId.localeCompare(right.windowId));
  const late = sorted.filter((window) => window.condition === "absent" && !window.claimHeld);
  const early = WINDOW_ROUTE_GROUPS.flatMap((group) =>
    sorted.filter(
      (window) =>
        !late.includes(window) &&
        (window.condition === group || (group === "stale" && window.condition === "absent")),
    ),
  );
  const routes = (list: readonly Readonly<WindowRouteInput>[]) =>
    list.flatMap((window) => windowActionRoute(window) ?? []);
  // 汇总项说的是"有窗口的制品旧了、由 Controller 换代"：不在场的、判断请使用者的不算。
  const summary =
    controllerRestartWindows(early).length > 0 ? [tableAction("window-artifact-stale", null)] : [];
  return Object.freeze({ early: [...summary, ...routes(early)], late: routes(late) });
}

/**
 * 一项 Demand 的事属于认出的 Controller 自己的 pod：没有认出的 Controller 时一切都算；pod 不知道的（根读不出的
 * 恢复）也算——被打断的事务不对任何 Controller 藏起来。
 */
function ownPod(callerPodId: string | null | undefined, podId: string | null | undefined): boolean {
  if (callerPodId === undefined || callerPodId === null) return true;
  return podId === undefined || podId === null || podId === callerPodId;
}

/** 排序键：认出的 Controller 自己 pod 的在前，其余保持原来的次序（没有认出的 Controller 时次序不变）。 */
function ownPodFirst(
  callerPodId: string | null | undefined,
  left: string | null | undefined,
  right: string | null | undefined,
): number {
  return Number(!ownPod(callerPodId, left)) - Number(!ownPod(callerPodId, right));
}

/**
 * 被打断的 Demand 事务各出一条恢复动作：认出的 Controller 自己 pod 的在前，再按 demandId；接手的工具随记录的种类
 * 而变。
 */
function demandRecoveryActions(
  recoveries: readonly Readonly<DemandRecoveryAction>[],
  callerPodId: string | null | undefined,
): readonly NextAction[] {
  return [...recoveries]
    .sort(
      (left, right) =>
        ownPodFirst(callerPodId, left.podId, right.podId) ||
        left.demandId.localeCompare(right.demandId),
    )
    .map((recovery) =>
      tableAction(DEMAND_RECOVERY_FRONTIER, recovery.demandId, { tool: recovery.tool }),
    );
}

/** 孤儿工作认领各出一条恢复动作，按 windowId（R25）。 */
function orphanClaimActions(windowIds: readonly string[]): readonly NextAction[] {
  return [...windowIds].sort().map((windowId) => tableAction(WORK_CLAIM_RECOVERY, windowId));
}

/** 活动 pod（有活动 Demand 或就是 primary）的未登记窗口各出一条登记动作，按 windowId。 */
function podWindowRegistrationActions(
  unregisteredWindows: NextActionInput["unregisteredWindows"],
): readonly NextAction[] {
  return [...unregisteredWindows]
    .filter((entry) => entry.podActive)
    .sort((left, right) => left.windowId.localeCompare(right.windowId))
    .map((window) => tableAction("pod-window-registration", window.windowId));
}

/** 创建或关闭到一半的 pod 的一步，按 podId，保留每个 pod 的登记或退役次序。 */
function podLifecycleActions(steps: readonly Readonly<PodLifecycleStep>[]): readonly NextAction[] {
  return [...steps]
    .sort((left, right) => left.podId.localeCompare(right.podId))
    .flatMap((step) =>
      step.subjects.map((subject) => ({
        owner: step.owner,
        tool: step.tool,
        reason: step.frontier,
        subject,
      })),
    );
}

/**
 * 活动 Demand 前沿：认出的 Controller 自己 pod 的在前，再 primary 先、再按 demandId；正在恢复的 Demand 不在这里。
 */
function demandFrontierActions(
  demands: NextActionInput["demands"],
  recovering: ReadonlySet<string | null>,
  callerPodId: string | null | undefined,
): readonly NextAction[] {
  const actions: NextAction[] = [];
  const ordered = demands
    .filter((demand) => !recovering.has(demand.demandId))
    .sort((left, right) => {
      const own = ownPodFirst(callerPodId, left.podId, right.podId);
      if (own !== 0) return own;
      if (left.placement !== right.placement) return left.placement === "primary" ? -1 : 1;
      return left.demandId.localeCompare(right.demandId);
    });
  for (const demand of ordered) {
    if (demand.disposition === "terminal" || demand.frontier === null) continue;
    actions.push({
      owner: demand.owner,
      tool: demand.suggestedTool,
      reason: demand.frontier,
      subject: demand.demandId,
    });
    // 等回答时 `next` 是 Controller 的一步：使用者欠的回答紧跟着列出，不从动作里消失（1.4.12 批 N2）。
    if (demand.disposition === "awaiting-decision" && demand.frontier !== "decision-required") {
      actions.push(tableAction("decision-required", demand.demandId));
    }
  }
  return actions;
}

/**
 * 顺序：制品过期（用户）> 宿主资产待修或维护协议欠一步（维护，先于窗口重启）> 窗口路线的前一段（`windowRouteActions`：
 * 过期与持有认领的不在场窗口、被清空、检出没了、换绑之后还没重新准备、换了对话；在投递之前，投递会落进一个证明不了
 * 落地或使用者的另一段对话的窗口；归使用者的那几条不挡 Controller 自己的事）> 维护（只在维护修得了时，L12 D1）> 被打断的 Demand 事务的恢复
 * （认出的 Controller 自己 pod 的先，再按 demandId）> 孤儿工作认领的恢复（按 windowId，R25）> 活动 pod 的未登记窗口 >
 * 创建或关闭到一半的 pod 的一步（按 podId，L11 G1）> 活动 Demand 前沿（认出的 Controller 自己 pod 的先，再 primary 先，再按 demandId）> 读不出的 Demand 与域 > 不在场
 * 而不持有认领的窗口 > 待认领需求包（看板顺序）> 空闲时的起草 > 派生页面的提醒；去重，上限 64。除 Demand 前沿外，
 * 每一条的责任方与工具都取自 `next` 表（`tableAction`）。使用者在窗口里有意改的东西（模型、权限模式）不出动作：
 * status 只在窗口的 `session` 里如实报出它们（使用者 2026-12-01）。
 */
export function deriveNextActions(
  input: Readonly<NextActionInput>,
): readonly Readonly<NextAction>[] {
  const actions: NextAction[] = [];
  // 制品读不出与过期同一个责任方：换代本进程的是宿主画像说的那一方（1.4.12 批 E3d，L02 G1）。
  if (input.artifactServerUnavailable) {
    actions.push(
      tableAction("runtime-artifact-unavailable", null, {
        owner: input.artifactServerRefreshOwner,
      }),
    );
  }
  if (input.artifactServerOutdated) {
    actions.push(
      tableAction("runtime-artifact-outdated", input.artifactServerSupersededBy, {
        owner: input.artifactServerRefreshOwner,
      }),
    );
  }
  const maintenance = tableAction(WORKSPACE_MAINTENANCE_FRONTIER, null);
  if (input.hostAssetsNeedRepair === true || input.maintenanceProtocolPending === true) {
    actions.push(maintenance);
  }
  const windows = windowRouteActions(input.windowRoutes ?? []);
  actions.push(...windows.early);
  if (input.maintenance) actions.push(maintenance);
  const recoveries = demandRecoveryActions(input.recoveries ?? [], input.callerPodId);
  actions.push(...recoveries);
  const recovering = new Set(recoveries.map((recovery) => recovery.subject));
  actions.push(...orphanClaimActions(input.orphanClaimWindows ?? []));
  actions.push(...podWindowRegistrationActions(input.unregisteredWindows));
  actions.push(...podLifecycleActions(input.podLifecycle ?? []));
  actions.push(...demandFrontierActions(input.demands, recovering, input.callerPodId));
  // 读不出的 Demand 与域不是"空闲"（1.4.12 批 E2a，L12 D2）：去 verify 看哪一处读不出。
  for (const demandId of [...(input.unavailableDemands ?? [])].sort()) {
    actions.push(tableAction("demand-unavailable", demandId));
  }
  for (const domain of input.unavailableDomains ?? []) {
    actions.push(tableAction("domain-unavailable", domain));
  }
  actions.push(...windows.late);
  actions.push(...pendingPackageActions(input.pendingPackages, input.claimablePodIds));
  // 空闲工作区（没有维护、没有待登记窗口、没有 Demand、没有待认领包）：下一步是用户去 Design 窗口写需求
  // （§13.188 I1）；status 的 next 从此不再为空。
  if (actions.length === 0) {
    actions.push(tableAction(IDLE_REQUIREMENT_AUTHORING, null));
  }
  // 手改过或不是私有普通文件的派生页面（L12 D1）：维护修不了，出路在 `projection.wayOut`；归使用者的提醒排在
  // 最后，不把 Demand 的前沿与空闲时的起草往后推。
  if (input.projectionPagesUnsafe === true) {
    actions.push(tableAction("projection-page-unsafe", null));
  }
  const seen = new Set<string>();
  const unique = actions.filter((action) => {
    const key = [action.owner, action.tool, action.reason, action.subject].join("|");
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  return Object.freeze(
    unique.slice(0, NEXT_ACTIONS_MAXIMUM).map((action) => Object.freeze(action)),
  );
}

/**
 * status 列表的 wire 上限（见 wakeflow-status-result Schema）：目录列举与活动 Demand 数都可以
 * 超过它们，越界只截断并报出略去的条数，不让整份结果被输出边界挡下。
 */
export const STATUS_LIST_MAXIMUMS = Object.freeze({
  demands: 256,
  windows: 512,
  claims: 512,
  pods: 64,
  repositories: 64,
  worktrees: 64,
  unmergedAccepted: 256,
});

/** 截到上限并报出被略去的条数；调用方先做确定性排序，截断才是确定的。 */
export function capStatusList<Entry>(
  entries: readonly Entry[],
  maximum: number,
): Readonly<{ readonly entries: readonly Entry[]; readonly omitted: number }> {
  return Object.freeze({
    entries: Object.freeze(entries.slice(0, maximum)),
    omitted: Math.max(0, entries.length - maximum),
  });
}

/**
 * 认出的 Controller 的 `next`：动作里它自己 pod 的第一项。别的 pod 的 Demand 的事（前沿、决定、恢复，以及并入别的 pod
 * 已归档 Demand 的 supplement 包）照列而不作头；需求包的认领只在它的 pod 能认领时作头（`claimablePodIds` 有它，或
 * 名单读不出）；创建或关闭到一半的 pod 的一步只作 primary pod 的 Controller 的头（1.4.12 批 E3d）；并入已不在配置里的
 * pod 的 supplement 包（`pod-unknown`）、pod 不知道的事与
 * 其余动作（制品、维护、窗口路线、认领恢复、活动 pod 的登记、读不出的、起草）对谁都可以作头。没有这样一项时是没有
 * 它的一步（`NO_NEXT`）。别的调用者取头项（`nextFromActions`）。
 */
export function callerNextFromActions(
  input: Readonly<NextActionInput>,
  actions: readonly Readonly<NextAction>[],
): Readonly<NextProjection> {
  const callerPodId = input.callerPodId ?? null;
  if (callerPodId === null) return nextFromActions(actions);
  const others = new Set<string>([
    ...[...input.demands, ...(input.recoveries ?? [])]
      .filter((entry) => !ownPod(callerPodId, entry.podId))
      .map((entry) => entry.demandId),
    // 并入已不在配置里的 pod 的 supplement 包不属于任何活着的 pod：对谁都可以作头（1.4.12 批 E3d，L11 E1）。
    ...input.pendingPackages
      .filter((entry) => entry.podUnknown !== true && !ownPod(callerPodId, entry.podId))
      .map((entry) => entry.requirementId),
  ]);
  const claimable = input.claimablePodIds ?? null;
  const canClaim = claimable === null || claimable.includes(callerPodId);
  const key = (action: Readonly<NextAction>) => `${action.reason}|${action.subject}`;
  const primaryOnly = new Set(
    callerPodId === input.primaryPodId
      ? []
      : podLifecycleActions(input.podLifecycle ?? []).map(key),
  );
  return nextFromActions(
    actions.filter(
      (action) =>
        !(action.subject !== null && others.has(action.subject)) &&
        !primaryOnly.has(key(action)) &&
        (action.reason !== "requirement-claim" || canClaim),
    ),
  );
}

/**
 * 带 demandId 的 `next`（1.4.12 E3c，H40）：被打断的事务先于一切，是它的恢复出口（`recovered`，原样返回）；其次，
 * 这个 Demand 的一个目标的窗口换绑之后还没重新准备（路线状况 `replaced`）时，是那个目标的准备——与 inspect 给那个
 * 窗口的 `next` 同一步，几个窗口都是时取 windowId 最小的；否则是 Demand 路线给的 `next`，原样返回（同一个对象，
 * 读不出时为 null）。
 */
export function demandRouteNext(
  recovered: Readonly<NextProjection> | null,
  next: Readonly<NextProjection> | null,
  windows: readonly Readonly<WindowRouteInput>[],
  demandId: string,
): Readonly<NextProjection> | null {
  if (recovered !== null) return recovered;
  const [replaced] = windows
    .filter((window) => window.condition === "replaced" && window.prepare?.demandId === demandId)
    .sort((left, right) => left.windowId.localeCompare(right.windowId));
  return replaced?.prepare == null || next === null
    ? next
    : earlierBindingPrepareNext(replaced.prepare);
}

/** 不带 demandId 的 `next`：头项动作；没有动作即无前沿。 */
export function nextFromActions(
  actions: readonly Readonly<NextAction>[],
): Readonly<NextProjection> {
  const first = actions[0];
  if (first === undefined) return NO_NEXT;
  return Object.freeze({
    frontier: first.reason,
    owner: first.owner,
    suggestedTool: first.tool,
    blockers: Object.freeze([]),
  });
}

// ---- verify ------------------------------------------------------------------

export type VerifyGateStatus = "pass" | "fail" | "unavailable";

export interface VerifyGate {
  readonly name: string;
  readonly owner: string;
  readonly status: VerifyGateStatus;
  readonly code: string | null;
  readonly evidence: readonly Readonly<{
    readonly ref: PortableResourcePath;
    readonly digest: Sha256Digest;
  }>[];
  /** 不通过的门谁来修、用哪一步（`gateRepair`，1.4.12 批 E2a）；通过与 unavailable（没查成）的门没有。 */
  readonly repair?: Readonly<GateRepair>;
}

/**
 * 一道不通过的门的出路：`step` 是修它的那一步的前沿（维护、换代运行时、重启窗口、放掉认领、恢复 Demand、开窗口），
 * 没有 Wakeflow 的一步时为 null；`owner` 是谁做；归使用者而 Wakeflow 说得出做法时 `wayOut` 是那句话。
 */
export interface GateRepair {
  readonly step: WakeflowFrontier | null;
  readonly owner: NextActionOwner;
  readonly wayOut?: string;
}

export interface WorkspaceGateFacts {
  /**
   * Serving process evidence and unverified peer subjects stay separate. A null server
   * denotes a source caller without an artifact adapter, not a verified installed runtime.
   */
  readonly runtime: Readonly<{
    readonly server: Readonly<ServerRuntimeInput> | null;
    /** 会话在旧制品下启动、且由 Controller 重启的绑定窗口（画像 `runtimeRefresh: controller-in-place`）：确定过期，门因此不通过。 */
    readonly staleWindows: readonly string[];
    /** 同样在旧制品下启动、但由宿主在下一回合自行换代的绑定窗口（`host-next-turn`）：只作信息，不是门的失败。 */
    readonly refreshPendingWindows: readonly string[];
    /** 没有宿主关联证据的绑定窗口：只作信息，不是门的失败。 */
    readonly unverifiedWindows: readonly string[];
  }>;
  /**
   * 三个域的观察状态（§13.94 D1）：读不出时空列表不是"没有"，依赖它们的门只能 unavailable，
   * 需要活动 Demand 集合的交叉检查（看板认领、孤儿声明）也不做。
   */
  readonly domains: Readonly<{
    readonly demands: Readonly<{
      readonly status: "observed" | "unavailable";
      readonly issue: string | null;
    }>;
    readonly claims: Readonly<{
      readonly status: "observed" | "unavailable";
      readonly issue: string | null;
    }>;
    readonly pods: Readonly<{
      readonly status: "observed" | "unavailable";
      readonly issue: string | null;
    }>;
  }>;
  readonly configRecheck: "current" | "changed" | "unavailable";
  readonly configRef: PortableResourcePath;
  readonly configDigest: Sha256Digest;
  readonly layout: "current" | "absent" | "incomplete" | "conflict" | "unavailable";
  /** 静态资源矩阵的零写对账预览（§13.94 D3）：ready 且没有计划步骤才是通过；codes 是阻塞码与步骤种类。 */
  readonly local: Readonly<{
    readonly status: "ready" | "blocked" | "unavailable";
    readonly codes: readonly string[];
  }>;
  readonly ledger: string;
  /** 旧插件留下的内容（F4）：只作信息报在 local-layout 门上，不改变 verdict。 */
  readonly legacyResidue: Readonly<{
    readonly status: "observed" | "unavailable";
    readonly items: number;
  }>;
  readonly board: Readonly<{
    readonly status: "observed" | "unavailable";
    readonly skipped: number;
    readonly indexCurrent: boolean | null;
    readonly claimedWithoutRoot: readonly string[];
  }>;
  readonly demands: readonly Readonly<{
    readonly demandId: string;
    readonly status: "observed" | "unavailable";
    readonly audit: VerifyGateStatus;
    readonly evidence: VerifyGateStatus;
    /** 流里写者戳的版本轴（C11）：全部提交 `writer.version` 的最高值，没有戳为 null；流读不出即 unavailable。 */
    readonly writer: Readonly<{
      readonly status: "observed" | "unavailable";
      readonly newestVersion: string | null;
    }>;
  }>[];
  /**
   * 还留着的生命周期日志：Demand 不在活动集合里的（游离或无主），以及活动 Demand 名下、点得出恢复出口的。
   * 读不出为 null。
   */
  readonly pendingJournals: readonly string[] | null;
  /** 点得出生命周期恢复、名下却没有日志文件的 Demand（日志被删掉了，B21）。 */
  readonly lifecycleWithoutJournal: readonly string[];
  /** 日志目录里既不是日志、也不是写者暂存的条目数（只数不列）。 */
  readonly foreignJournals: number;
  /** 停在被打断的事务上的 Demand 与接手它的工具，按 demandId 排序；verify 的下一步先指向它们。 */
  readonly recoveries: readonly Readonly<DemandRecoveryAction>[];
  /** 维护日志（事务残留）里写者戳版本的最高值（C11）：没有日志或没有戳为 null；维护协议读不出即 unavailable。 */
  readonly maintenanceWriter: Readonly<{
    readonly status: "observed" | "unavailable";
    readonly newestVersion: string | null;
  }>;
  readonly claims: readonly Readonly<{ readonly windowId: string; readonly orphan: boolean }>[];
  readonly claimsUnreadable: number;
  /** hook 通道：`current` 是当前制品的宿主，只有它的目录缺席或零记录值得报出来（§13.97 D10）。 */
  readonly hooks: readonly Readonly<{
    readonly hostId: string;
    readonly current: boolean;
    readonly status: "observed" | "unavailable";
    readonly directory: "absent" | "private" | "mode";
    readonly records: number;
    readonly skipped: number;
    /** `skipped` 里占着原子暂存前缀的非记录条目数（B13）；省略即 0。 */
    readonly stageResidue?: number;
    /** 观察器近七天写失败留下的事故记录数（G8）：只作信息报出，不改变 verdict。 */
    readonly writeFailures: number;
    /** 其中最近一条的时间（ISO）；省略或 null 即不带时间。 */
    readonly latestWriteFailureAt?: string | null;
  }>[];
  readonly windows: readonly Readonly<{
    readonly windowId: string;
    readonly identity: "registered" | "unregistered" | "unobserved";
  }>[];
  /** 每个宿主的窗口运行投影与当前 Config 加 Binding 重算的比对（G6，§13.111）；宿主读不出即 unavailable。 */
  readonly windowRuntime: readonly Readonly<{
    readonly hostId: string;
    readonly status: "observed" | "unavailable";
    readonly issue: string | null;
    readonly windows: readonly Readonly<{
      readonly windowId: string;
      readonly status: "current" | "stale" | "missing" | "unsafe";
    }>[];
  }>[];
  readonly pods: readonly Readonly<{
    readonly podId: string;
    readonly placement: "primary" | "worktree";
    readonly lifecycle: "open" | "closing";
    readonly state: "creating" | "ready" | "closing" | "closed" | "unobserved";
    readonly worktrees: readonly Readonly<{
      readonly repositoryId: string;
      readonly receipt: "absent" | "present" | "checkout-missing" | "checkout-unknown";
    }>[];
  }>[];
  /** primary pod 的仓库根 `.git` 是否都是目录（主检出）；仓库未观察为 null。 */
  readonly primaryCheckouts: boolean | null;
  readonly assets: readonly Readonly<{
    readonly hostId: string;
    readonly status: "current" | "missing" | "drift" | "mode" | "not-applicable" | "unavailable";
    readonly settings:
      | "current"
      | "custom"
      | "missing"
      | "drift"
      | "mode"
      | "unreadable"
      | "not-applicable";
    /** 出问题的伴随资产文件名（tmux 助手）；缺省或 null 指状态栏资产本身。 */
    readonly companion?: string | null;
  }>[];
  readonly projection: Readonly<{
    readonly status: "observed" | "unavailable";
    readonly targets: readonly Readonly<{
      readonly resourcePath: PortableResourcePath;
      readonly status: "current" | "missing" | "stale" | "unsafe";
      readonly reason: string | null;
      readonly digest: Sha256Digest | null;
    }>[];
  }>;
}

type Evidence = VerifyGate["evidence"];

const CODE_MAXIMUM_LENGTH = 256;
/**
 * 截断收尾用 `more-<剩余数>`：wire 的 `code` 只收 `[A-Za-z0-9._:,/-]` 且首字符必须是字母数字，
 * 所以收尾串既不能带 `+`，独占整个 code 时也要能自己起头。预留 `,more-` 六字符加六位数字。
 */
const CODE_TRUNCATION_PREFIX = "more-";
const CODE_SUFFIX_RESERVE = 12;

/** 把多个码连成一个 code（`,` 分隔）；超过 wire 上限时只保留放得下的前缀并以 `more-<剩余数>` 收尾。 */
function joinCodes(codes: readonly string[]): string | null {
  if (codes.length === 0) return null;
  const kept: string[] = [];
  for (const entry of codes) {
    const candidate = [...kept, entry].join(",");
    if (candidate.length > CODE_MAXIMUM_LENGTH - CODE_SUFFIX_RESERVE) break;
    kept.push(entry);
  }
  if (kept.length === codes.length) return kept.join(",");
  const rest = `${CODE_TRUNCATION_PREFIX}${codes.length - kept.length}`;
  return kept.length === 0 ? rest : `${kept.join(",")},${rest}`;
}

/** 域读不出时相关门的原因码：观察记录的 issue 已经是 `<域>:<原因>`，缺失时退回 `<域>:unavailable`。 */
function domainCode(name: string, domain: Readonly<{ readonly issue: string | null }>): string {
  return domain.issue ?? `${name}:unavailable`;
}

function gate(
  name: string,
  owner: string,
  status: VerifyGateStatus,
  code: string | null = null,
  evidence: Evidence = Object.freeze([]),
): Readonly<VerifyGate> {
  return Object.freeze({ name, owner, status, code, evidence });
}

function verdict(pass: boolean, unavailable: boolean): VerifyGateStatus {
  return unavailable ? "unavailable" : pass ? "pass" : "fail";
}

/** 终态的 next（ADR-0024）：这里曾是 Wakeflow 工作区，已停用；没有人要做什么。 */
export const DETACHED_WORKSPACE_NEXT: Readonly<NextProjection> = nextAt("workspace-detached");

/**
 * 终态的 verify（ADR-0024）：配置文件不在而 `wakeflow.detached.json` 在，verify 只报 config-authority
 * 一门且通过（code `detached`），证据是退役文件与它带着的配置摘要——不失败，也不再对一个已停用的
 * 工作区评布局、投影与宿主资产。
 */
export function detachedWorkspaceGates(
  configRef: PortableResourcePath,
  configDigest: Sha256Digest,
): readonly Readonly<VerifyGate>[] {
  return Object.freeze([
    gate(
      "config-authority",
      "config-authority",
      "pass",
      "detached",
      Object.freeze([Object.freeze({ ref: configRef, digest: configDigest })]),
    ),
  ]);
}

function aggregate(statuses: readonly VerifyGateStatus[]): VerifyGateStatus {
  if (statuses.some((status) => status === "fail")) return "fail";
  if (statuses.some((status) => status === "unavailable")) return "unavailable";
  return "pass";
}

function configGate(facts: WorkspaceGateFacts): Readonly<VerifyGate> {
  return gate(
    "config-authority",
    "config-authority",
    verdict(facts.configRecheck === "current", facts.configRecheck === "unavailable"),
    facts.configRecheck === "current" ? null : facts.configRecheck,
    Object.freeze([Object.freeze({ ref: facts.configRef, digest: facts.configDigest })]),
  );
}

/**
 * local-layout：静态资源矩阵的对账预览 ready 且无步骤，加活动布局 current（§13.94 D3）。
 * 预览走的核心布局检查已把维护协议的非 idle 状态（残留事务、活锁、冲突）报成
 * `maintenance-protocol-<状态>` 阻塞码，所以被打断的维护 apply 在这里失败（§13.129）。
 */
function localLayoutGate(facts: WorkspaceGateFacts): Readonly<VerifyGate> {
  const local = facts.local;
  const pass = local.status === "ready" && facts.layout === "current";
  const codes = [
    ...(local.status === "ready" ? [] : [`local:${local.status}`, ...local.codes]),
    ...(facts.layout === "current" ? [] : [`active:${facts.layout}`]),
    // ADR-0020（F4）：用户所有的遗留内容只点名，不是门的失败。
    ...(facts.legacyResidue.items > 0 ? [`legacy-residue:${facts.legacyResidue.items}`] : []),
  ];
  return gate(
    "local-layout",
    "workspace-layout",
    verdict(pass, local.status === "unavailable" || facts.layout === "unavailable"),
    joinCodes(codes),
  );
}

function layoutGates(facts: WorkspaceGateFacts): readonly Readonly<VerifyGate>[] {
  return [
    localLayoutGate(facts),
    gate(
      "ledger-layout",
      "ledger",
      verdict(facts.ledger === "current", facts.ledger === "unavailable"),
      facts.ledger === "current" ? null : facts.ledger,
    ),
  ];
}

function boardGate(facts: WorkspaceGateFacts): Readonly<VerifyGate> {
  const board = facts.board;
  if (board.status !== "observed") {
    return gate("board-consistency", "requirement-board", "unavailable", "unavailable");
  }
  const own = [
    ...(board.skipped > 0 ? [`skipped:${board.skipped}`] : []),
    ...(board.indexCurrent === false ? ["index-stale"] : []),
  ];
  // claimed 指向活动 Demand 的对账需要活动 Demand 集合；demands 域读不出就不做，也不假装通过。
  const demands = facts.domains.demands;
  if (demands.status !== "observed") {
    return gate(
      "board-consistency",
      "requirement-board",
      "unavailable",
      joinCodes([...own, domainCode("demands", demands)]),
    );
  }
  const codes = [
    ...own,
    ...board.claimedWithoutRoot.map((demandId) => `claimed-without-root:${demandId}`),
  ];
  return gate(
    "board-consistency",
    "requirement-board",
    codes.length === 0 ? "pass" : "fail",
    joinCodes(codes),
  );
}

function demandGates(facts: WorkspaceGateFacts): readonly Readonly<VerifyGate>[] {
  const domain = facts.domains.demands;
  if (domain.status !== "observed") {
    const code = domainCode("demands", domain);
    return [
      gate("demand-root-audit", "demand-stream", "unavailable", code),
      gate("append-candidates-clear", "demand-stream", "unavailable", code),
      gate("evidence-integrity", "managed-evidence", "unavailable", code),
    ];
  }
  const unavailable = facts.demands.filter((demand) => demand.status !== "observed");
  const audit = aggregate([
    ...facts.demands.map((demand) => demand.audit),
    ...unavailable.map(() => "unavailable" as const),
  ]);
  const evidence = aggregate(facts.demands.map((demand) => demand.evidence));
  // 这道门只查生命周期的残留：还留着的日志、日志被删掉而恢复还没做的 Demand、日志目录里外来的条目。残留的
  // 追加候选不在这里数：有它的 Demand 根盘点读不出，由上一道门报出。
  const strayCode = [
    ...(facts.pendingJournals ?? []).map((demandId) => `journal:${demandId}`),
    ...facts.lifecycleWithoutJournal.map((demandId) => `lifecycle:${demandId}`),
    ...(facts.foreignJournals > 0 ? [`journals:foreign-${facts.foreignJournals}`] : []),
    ...(facts.pendingJournals === null ? ["journals:unreadable"] : []),
  ];
  const strayStatus =
    facts.pendingJournals === null ? "unavailable" : verdict(strayCode.length === 0, false);
  return [
    gate(
      "demand-root-audit",
      "demand-stream",
      audit,
      audit === "pass"
        ? null
        : joinCodes([
            ...new Set(
              [...facts.demands.filter((d) => d.audit !== "pass"), ...unavailable].map(
                (d) => d.demandId,
              ),
            ),
          ]),
    ),
    gate("append-candidates-clear", "demand-stream", strayStatus, joinCodes(strayCode)),
    gate(
      "evidence-integrity",
      "managed-evidence",
      evidence,
      evidence === "pass"
        ? null
        : joinCodes(facts.demands.filter((d) => d.evidence !== "pass").map((d) => d.demandId)),
    ),
  ];
}

function claimsGate(facts: WorkspaceGateFacts): Readonly<VerifyGate> {
  const claims = facts.domains.claims;
  if (claims.status !== "observed") {
    return gate("work-claims", "work-claims", "unavailable", domainCode("claims", claims));
  }
  const unreadable = facts.claimsUnreadable > 0 ? [`unreadable:${facts.claimsUnreadable}`] : [];
  // 孤儿判定要活动 Demand 集合；demands 域读不出就不把每份声明都算成孤儿。
  const demands = facts.domains.demands;
  if (demands.status !== "observed") {
    return gate(
      "work-claims",
      "work-claims",
      "unavailable",
      joinCodes([...unreadable, domainCode("demands", demands)]),
    );
  }
  const orphans = facts.claims
    .filter((claim) => claim.orphan)
    .map((claim) => `orphan:${claim.windowId}`);
  const code = [...orphans, ...unreadable];
  return gate("work-claims", "work-claims", code.length === 0 ? "pass" : "fail", joinCodes(code));
}

type HookGateFacts = WorkspaceGateFacts["hooks"][number];

/**
 * 一个宿主的 hook 通道码：不可用、模式不对、有读不出的记录是损坏；当前宿主的目录缺席或零记录
 * 不是损坏但值得看见——"hook 从未触发"（未信任、`node` 不在 PATH、cwd 匹配失败）在 verify 里
 * 以 `absent` / `records-0` 报出（§13.97 D10），同伴宿主的缺席保持沉默。
 */
function hookHostCode(host: HookGateFacts): string | null {
  if (host.status !== "observed") return "unavailable";
  if (host.directory === "mode") return "mode";
  if (host.skipped > 0) return `skipped-${host.skipped}`;
  if (!host.current) return null;
  if (host.directory === "absent") return "absent";
  return host.records === 0 ? "records-0" : null;
}

/**
 * 写失败的记号带上最近一次的时间（open-items G8）：`write-failures-2:last-20261028T0200Z`。时间压成门记号
 * 允许的字符（分钟精度，UTC）；读不出时间时只有计数。
 */
function writeFailureCode(host: WorkspaceGateFacts["hooks"][number]): string {
  const compact = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/u.exec(host.latestWriteFailureAt ?? "");
  const count = `write-failures-${host.writeFailures}`;
  return compact === null
    ? count
    : `${count}:last-${compact.slice(1, 4).join("")}T${compact[4]}${compact[5]}Z`;
}

function hooksGate(facts: WorkspaceGateFacts): Readonly<VerifyGate> {
  const statuses = facts.hooks.map((host) =>
    verdict(host.directory !== "mode" && host.skipped === 0, host.status !== "observed"),
  );
  const status = aggregate(statuses);
  const code = facts.hooks.flatMap((host) => {
    const hostCode = hookHostCode(host);
    const stageResidue = host.stageResidue ?? 0;
    return [
      ...(hostCode === null ? [] : [`${host.hostId}:${hostCode}`]),
      // 被跳过的条目里有多少占着原子暂存前缀（B13）：它们由 reconcile 列为可退役项，不必用户自己去找。
      ...(stageResidue > 0 ? [`${host.hostId}:stage-residue-${stageResidue}`] : []),
      ...(host.writeFailures > 0 ? [`${host.hostId}:${writeFailureCode(host)}`] : []),
    ];
  });
  return gate("host-hook-channel", "host-hooks", status, joinCodes(code));
}

function windowsGate(facts: WorkspaceGateFacts): Readonly<VerifyGate> {
  const unobserved = facts.windows.filter((window) => window.identity === "unobserved").length;
  const unregistered = facts.windows.filter((window) => window.identity === "unregistered").length;
  return gate(
    "window-identity",
    "window-identity",
    unobserved > 0 ? "unavailable" : "pass",
    unobserved > 0
      ? `unobserved:${unobserved}`
      : unregistered > 0
        ? `unregistered:${unregistered}`
        : null,
  );
}

/**
 * window-runtime-projection：每个宿主对每个配置窗口的运行投影都等于当前 Config 与 Binding 的
 * 重算才 pass；stale / missing / unsafe 逐窗口报出（reconcile 修前两种，unsafe 只报告）；
 * 宿主运行时根未发布或 inventory 读不出即 unavailable（G6，§13.111）。
 */
function windowRuntimeGate(facts: WorkspaceGateFacts): Readonly<VerifyGate> {
  const status = aggregate(
    facts.windowRuntime.map((host) =>
      verdict(
        host.windows.every((window) => window.status === "current"),
        host.status !== "observed",
      ),
    ),
  );
  const codes = facts.windowRuntime.flatMap((host) =>
    host.status !== "observed"
      ? [`${host.hostId}:${host.issue ?? "unavailable"}`]
      : host.windows
          .filter((window) => window.status !== "current")
          .map((window) => `${host.hostId}:${window.windowId}:${window.status}`),
  );
  return gate("window-runtime-projection", "window-runtime", status, joinCodes(codes));
}

type PodGateFacts = WorkspaceGateFacts["pods"][number];

/** code 里不算失败的两种过渡态：待登记（creating）与待处置（closing）。 */
const PENDING_POD_CODE_SUFFIXES = Object.freeze([":pending-registration", ":disposal-pending"]);

/**
 * worktree pod：回执要求只落在 ready（与 closing 的检出处置）上（§13.94 D3）。creating 的 pod
 * 还没登记窗口，回执缺席是过渡态——报 `pending-registration` 但不失败，否则 verify 会把只能靠
 * 窗口登记解决的状态指向工作区维护。closing 时仍在的检出只是待处置，也不算失败。
 */
function worktreePodCodes(pod: PodGateFacts): readonly string[] {
  return pod.worktrees.flatMap((worktree) => {
    if (pod.lifecycle === "closing") {
      return worktree.receipt === "present"
        ? [`${pod.podId}:${worktree.repositoryId}:disposal-pending`]
        : [];
    }
    if (worktree.receipt === "present") return [];
    // 状态读不出的 pod 由 podsGate 的 unobserved 报 unavailable；缺席的回执不能冒充失败。
    if (pod.state === "creating" || (pod.state === "unobserved" && worktree.receipt === "absent")) {
      return [`${pod.podId}:${worktree.repositoryId}:pending-registration`];
    }
    return [`${pod.podId}:${worktree.repositoryId}:${worktree.receipt}`];
  });
}

/** primary pod：仓库根必须是主检出（`.git` 是目录）；仓库未观察即 unavailable。 */
function primaryPodCodes(
  pod: PodGateFacts,
  primaryCheckouts: boolean | null,
): Readonly<{ readonly codes: readonly string[]; readonly unavailable: boolean }> {
  if (primaryCheckouts === null) return { codes: [], unavailable: true };
  return { codes: primaryCheckouts ? [] : [`${pod.podId}:main-checkout`], unavailable: false };
}

function podsGate(facts: WorkspaceGateFacts): Readonly<VerifyGate> {
  const domain = facts.domains.pods;
  if (domain.status !== "observed") {
    return gate("pod-execution-location", "pod", "unavailable", domainCode("pods", domain));
  }
  const codes: string[] = [];
  let unavailable = facts.pods.some((pod) => pod.state === "unobserved");
  for (const pod of facts.pods) {
    if (pod.placement === "primary") {
      const primary = primaryPodCodes(pod, facts.primaryCheckouts);
      codes.push(...primary.codes);
      unavailable = unavailable || primary.unavailable;
    } else {
      codes.push(...worktreePodCodes(pod));
    }
  }
  const failing = codes.some(
    (code) => !PENDING_POD_CODE_SUFFIXES.some((suffix) => code.endsWith(suffix)),
  );
  return gate(
    "pod-execution-location",
    "pod",
    failing ? "fail" : unavailable ? "unavailable" : "pass",
    joinCodes(codes),
  );
}

/** 服务进程过期的门码：就地覆盖报裸码；被更高版本取代时带上那个版本，Controller 据此知道要换到哪一份（§3.6 C6）。 */
function serverOutdatedCode(view: Readonly<ServerRuntimeView> | null): string | null {
  if (view === null) return null;
  if (view.artifactOnDisk === "superseded") return `server-outdated:${view.supersededBy}`;
  return view.artifactOnDisk === "changed" ? "server-outdated" : null;
}

/**
 * Serving process and peer runtime evidence have distinct subjects (ADR-0017). A window whose
 * session started under an older artifact is proven stale (fail); a window without host
 * association evidence is reported, not failed (§13.161): a gate that could never pass once a
 * window is bound would make `ok` meaningless and leave the Controller an unactionable frontier.
 */
function runtimeArtifactGate(facts: WorkspaceGateFacts): Readonly<VerifyGate> {
  const { server, staleWindows, refreshPendingWindows, unverifiedWindows } = facts.runtime;
  const view = server === null ? null : deriveServerRuntime(server);
  const outdated = serverOutdatedCode(view);
  const unavailable = view?.artifactOnDisk === "unknown";
  const codes = [
    ...(unavailable ? ["manifest-unavailable"] : []),
    ...(outdated === null ? [] : [outdated]),
    ...(staleWindows.length > 0 ? [`windows-stale:${staleWindows.length}`] : []),
    ...(refreshPendingWindows.length > 0
      ? [`windows-refresh-pending:${refreshPendingWindows.length}`]
      : []),
    ...(unverifiedWindows.length > 0
      ? [`window-runtime-unverified:${unverifiedWindows.length}`]
      : []),
  ];
  return gate(
    "runtime-artifact",
    "runtime",
    outdated !== null || staleWindows.length > 0 ? "fail" : unavailable ? "unavailable" : "pass",
    joinCodes(codes) ?? (server === null ? "not-applicable" : null),
  );
}

/**
 * 版本轴反过来看（C11，计划 §3.6）：活动 Demand 流或维护日志里有记录是比本进程更新的构建写的，本进程
 * 就不该再往这个工作区写——它会按旧规则续写新构建的流。任一写者戳的版本高于本进程版本即 fail，码
 * `stream-newer:<version>`；没有流、没有戳或本进程没有版本（测试构建）即 pass；只有读不到流或维护日志时
 * unavailable。与 runtime-artifact 的 `server-outdated` 同一条出路：刷新运行时。
 */
function artifactOlderThanStreamGate(facts: WorkspaceGateFacts): Readonly<VerifyGate> {
  const name = "artifact-older-than-stream";
  const domain = facts.domains.demands;
  if (domain.status !== "observed") {
    return gate(name, "runtime", "unavailable", domainCode("demands", domain));
  }
  const serverVersion = facts.runtime.server?.version ?? null;
  const newest = newestWakeflowArtifactVersion([
    ...facts.demands.map((demand) => demand.writer.newestVersion),
    facts.maintenanceWriter.newestVersion,
  ]);
  if (
    serverVersion !== null &&
    newest !== null &&
    compareWakeflowArtifactVersions(newest, serverVersion) > 0
  ) {
    return gate(name, "runtime", "fail", `stream-newer:${newest}`);
  }
  const unreadableStreams = facts.demands.filter(
    (demand) => demand.writer.status !== "observed",
  ).length;
  const unreadable = [
    ...(unreadableStreams > 0 ? [`streams-unreadable:${unreadableStreams}`] : []),
    ...(facts.maintenanceWriter.status === "observed" ? [] : ["maintenance-journal:unavailable"]),
  ];
  if (unreadable.length > 0) return gate(name, "runtime", "unavailable", joinCodes(unreadable));
  return gate(name, "runtime", "pass", serverVersion === null ? "not-applicable" : null);
}

type HostAssetFacts = WorkspaceGateFacts["assets"];

function applicableAssets(assets: HostAssetFacts): HostAssetFacts {
  return assets.filter((asset) => asset.status !== "not-applicable");
}

/** 资产字节与本地设置条目各一票：资产读不出、设置文件不是 JSON 对象算 unavailable。 */
function hostAssetsStatus(assets: HostAssetFacts): VerifyGateStatus {
  return aggregate(
    applicableAssets(assets).flatMap((asset) => [
      verdict(asset.status === "current", asset.status === "unavailable"),
      // 用户自己的状态行算通过：Wakeflow 不管它，但在 code 里点名（复审 T31）。没有状态栏的传输
      // （ADR-0025 D6）不期望任何条目，settings 为 not-applicable，同样通过且不点名。
      verdict(
        asset.settings === "current" ||
          asset.settings === "custom" ||
          asset.settings === "not-applicable",
        asset.settings === "unreadable",
      ),
    ]),
  );
}

/** status 的下一步与 verify 的 `host-settings-assets` 门读同一个判断：门不通过即待修。 */
export function hostAssetsNeedRepair(assets: HostAssetFacts): boolean {
  return hostAssetsStatus(assets) !== "pass";
}

function assetsGate(facts: WorkspaceGateFacts): Readonly<VerifyGate> {
  const applicable = applicableAssets(facts.assets);
  const status = hostAssetsStatus(facts.assets);
  const code =
    applicable.length === 0
      ? "not-applicable"
      : status === "pass"
        ? joinCodes(
            applicable.flatMap((asset) =>
              asset.settings === "custom" ? [`${asset.hostId}:settings-custom`] : [],
            ),
          )
        : joinCodes(
            applicable.flatMap((asset) => [
              ...(asset.status === "current"
                ? []
                : [
                    `${asset.hostId}:${asset.companion ? `${asset.companion}:` : ""}${asset.status}`,
                  ]),
              ...(asset.settings === "current" || asset.settings === "not-applicable"
                ? []
                : [`${asset.hostId}:settings-${asset.settings}`]),
            ]),
          );
  return gate("host-settings-assets", "host-assets", status, code);
}

/**
 * 门证据只收两份工作区页：每个活动 Demand 另有两份投影页，32 个 Demand 就会越过 wire 的
 * `evidence` 上限 64 而让整次 verify 变成 output-boundary。每 Demand 的页已经由
 * `status.projection.targets` 逐项带摘要，门不必重复它们。
 */
const PROJECTION_EVIDENCE_REFS: readonly PortableResourcePath[] = Object.freeze([
  WAKEFLOW_ACTIVE_WORKSPACE_INDEX_REF,
  WAKEFLOW_ACTIVE_WORKSPACE_STATUS_REF,
]);

function projectionGate(facts: WorkspaceGateFacts): Readonly<VerifyGate> {
  const targets = facts.projection.targets;
  const evidence = Object.freeze(
    targets.flatMap((target) =>
      target.digest === null || !PROJECTION_EVIDENCE_REFS.includes(target.resourcePath)
        ? []
        : [Object.freeze({ ref: target.resourcePath, digest: target.digest })],
    ),
  );
  if (facts.projection.status !== "observed") {
    return gate("active-projection", "active-projection", "unavailable", "unavailable", evidence);
  }
  const handwritten = targets.filter(
    (target) => target.status === "unsafe" && target.reason === "handwritten",
  );
  const broken = targets.filter(
    (target) =>
      target.status !== "current" &&
      !(target.status === "unsafe" && target.reason === "handwritten"),
  );
  // 手写文件让整轮零写：那是用户的选择，不是系统故障；同轮被挡下的兄弟文件只在 code 里报出。
  if (handwritten.length > 0) {
    return gate(
      "active-projection",
      "active-projection",
      "pass",
      broken.length === 0 ? "handwritten" : `handwritten,blocked:${broken.length}`,
      evidence,
    );
  }
  if (broken.length > 0) {
    return gate(
      "active-projection",
      "active-projection",
      "fail",
      joinCodes(
        broken.map(
          (target) => `${target.status}${target.reason === null ? "" : `-${target.reason}`}`,
        ),
      ),
      evidence,
    );
  }
  return gate("active-projection", "active-projection", "pass", null, evidence);
}

/** 十六道工作区门，按名字排序；每门只看纯事实。 */
export function deriveWorkspaceGates(
  facts: Readonly<WorkspaceGateFacts>,
): readonly Readonly<VerifyGate>[] {
  const gates = [
    configGate(facts),
    ...layoutGates(facts),
    boardGate(facts),
    ...demandGates(facts),
    claimsGate(facts),
    hooksGate(facts),
    windowsGate(facts),
    windowRuntimeGate(facts),
    podsGate(facts),
    assetsGate(facts),
    projectionGate(facts),
    runtimeArtifactGate(facts),
    artifactOlderThanStreamGate(facts),
  ];
  return Object.freeze([...gates].sort((left, right) => left.name.localeCompare(right.name)));
}

export interface VerifySummary {
  readonly ok: boolean;
  readonly summary: Readonly<{
    readonly pass: number;
    readonly fail: number;
    readonly unavailable: number;
  }>;
}

/** `ok` 要求至少一门且全部 pass；`unavailable` 算不通过但分开计数（能力卡 9 Q3）。 */
export function summarizeGates(
  gates: readonly Readonly<{ readonly status: VerifyGateStatus }>[],
): Readonly<VerifySummary> {
  const pass = gates.filter((entry) => entry.status === "pass").length;
  const fail = gates.filter((entry) => entry.status === "fail").length;
  const unavailable = gates.filter((entry) => entry.status === "unavailable").length;
  return Object.freeze({
    ok: gates.length > 0 && pass === gates.length,
    summary: Object.freeze({ pass, fail, unavailable }),
  });
}

const RECONCILE: Readonly<GateRepair> = Object.freeze({
  step: WORKSPACE_MAINTENANCE_FRONTIER,
  owner: "controller",
});
const BY_USER: Readonly<GateRepair> = Object.freeze({ step: null, owner: "user" });
/** Controller 再读一次（verify）：读的时候配置变了，或有一次维护正在跑。 */
const READ_AGAIN: Readonly<GateRepair> = Object.freeze({ step: null, owner: "controller" });

/** 门的码逐个看（`,` 分隔；被截断的尾巴 `more-<n>` 不算）。 */
function gateCodes(entry: Readonly<VerifyGate>): readonly string[] {
  return (entry.code?.split(",") ?? []).filter((code) => !code.startsWith(CODE_TRUNCATION_PREFIX));
}

const MANAGED_BLOCK_WAY_OUT =
  "A Wakeflow-managed block was edited by hand: move your own text out of it and delete the block with its two marker lines; reconcile then writes it again.";
const PRIVATE_MODE_WAY_OUT =
  "Entries under .wakeflow-local or .wakeflow-active (the areas in the code) are not private to you: a symlink or special file, owned by another user, writable by group or others, missing owner permissions or carrying setuid, setgid or sticky bits; fix them; Wakeflow never changes them.";
const PROTOCOL_CONFLICT_WAY_OUT =
  "The maintenance protocol under .wakeflow-local/runtime is in a state Wakeflow does not recognise: move out an entry Wakeflow did not create there and make its directories private to you (0700); Wakeflow never changes them.";
const UNSAFE_FILE_WAY_OUT =
  "A file Wakeflow derives is not a plain private file it can replace: move or delete it; reconcile then writes it again.";

const PROTOCOL_RECOVERY = "maintenance-protocol-recovery-required";
const PROTOCOL_BUSY = "maintenance-protocol-busy";

/**
 * local-layout 的一个码归谁（1.4.12 批 E2a）。`local:<状态>` 只是门的状态记号：`local:blocked` 说静态预览
 * 不是"ready 且没有步骤"（只有步骤也是它），原因总在跟着它的码里；`local:unavailable` 只在没查成的门上。它与只点名的
 * `legacy-residue:<n>`（ADR-0020）都不定归属；私有模式码的区域用 `,` 连着（`private-mode-drift-3:.wakeflow-local,
 * .wakeflow-active`），拆开后的第二个区域只是前一个码的一部分，也不定。步骤、安全的模式漂移、活动布局与维护协议留着的
 * 事务（维护的 recover）归维护；维护正在跑时等它；别的码（静态预览的阻塞码、不安全的私有节点、协议冲突）reconcile
 * 修不了，归使用者。
 */
function localCodeOwner(code: string): "marker" | "maintenance" | "wait" | "user" {
  if (/^(local:|legacy-residue:|\.wakeflow-)/u.test(code)) return "marker";
  if (code === PROTOCOL_BUSY) return "wait";
  if (code === PROTOCOL_RECOVERY || /^(step:|private-mode-drift|active:)/u.test(code)) {
    return "maintenance";
  }
  return "user";
}

const USER_LOCAL_WAY_OUTS: readonly (readonly [(code: string) => boolean, string])[] = [
  [(code) => code.includes("unknown-managed-body"), MANAGED_BLOCK_WAY_OUT],
  [(code) => code.startsWith("private-mode-unsafe"), PRIVATE_MODE_WAY_OUT],
  [(code) => code === "maintenance-protocol-conflict", PROTOCOL_CONFLICT_WAY_OUT],
];

/**
 * local-layout 自己的出路，同一道门里有先后：维护正在跑时等它；留着事务时先是维护的 recover（它不经预览）；再是
 * 使用者的码（它们挡下这道门里 reconcile 修得了的码）；只剩维护的码时是维护。
 */
function localLayoutRepair(codes: readonly string[]): Readonly<GateRepair> {
  const owners = new Set(codes.map(localCodeOwner));
  if (owners.has("wait")) return READ_AGAIN;
  if (codes.includes(PROTOCOL_RECOVERY)) return RECONCILE;
  if (owners.has("user")) {
    const wayOut = USER_LOCAL_WAY_OUTS.find(([matches]) => codes.some(matches))?.[1];
    return wayOut === undefined ? BY_USER : Object.freeze({ ...BY_USER, wayOut });
  }
  return owners.has("maintenance") ? RECONCILE : BY_USER;
}

interface GateRepairInput {
  readonly entry: Readonly<VerifyGate>;
  readonly codes: readonly string[];
  readonly artifactServerRefreshOwner: Extract<NextActionOwner, "controller" | "user">;
  readonly recovering: ReadonlySet<string>;
  /** 路线是 Controller 开窗口的检出，`<podId>:<repositoryId>`。 */
  readonly launches: ReadonlySet<string>;
}

const repairStep = (frontier: WakeflowFrontier, owner: NextActionOwner = "controller") =>
  Object.freeze({ step: frontier, owner });

const UNSAFE_FILE_REPAIR = Object.freeze({ ...BY_USER, wayOut: UNSAFE_FILE_WAY_OUT });

/**
 * 投影门里 reconcile 收不回的码：窗口运行投影的 `<host>:<window>:unsafe`（它让整份执行计划 blocked），活动投影除模式
 * 漂移外的 `unsafe-<原因>`（发布因它整轮零写）。
 */
function unsafeProjectionCode(code: string): boolean {
  return (
    code.endsWith(":unsafe") ||
    (code.startsWith("unsafe-") && code !== `unsafe-${ACTIVE_PROJECTION_MODE_DRIFT}`)
  );
}

/** 派生投影：缺的、过期的与模式漂移的由 reconcile 写回；同一道门里有收不回的 unsafe 时 reconcile 一份也修不了。 */
function projectionRepair({ codes }: GateRepairInput): Readonly<GateRepair> {
  const repairable = codes.some(
    (code) =>
      /(^|:)(stale|missing)(-|$)/u.test(code) || code === `unsafe-${ACTIVE_PROJECTION_MODE_DRIFT}`,
  );
  return repairable && !codes.some(unsafeProjectionCode) ? RECONCILE : UNSAFE_FILE_REPAIR;
}

/** 名下点得出恢复的 Demand 留下的认领由那个恢复收尾；别的根缺失归使用者。 */
function boardRepair({ codes, recovering }: GateRepairInput): Readonly<GateRepair> {
  if (codes.includes("index-stale")) return RECONCILE;
  const claimed = codes.map((code) => /^claimed-without-root:(.+)$/u.exec(code)?.[1]);
  return claimed.length > 0 && claimed.every((id) => id !== undefined && recovering.has(id))
    ? repairStep(DEMAND_RECOVERY_FRONTIER)
    : BY_USER;
}

/** 名下点得出恢复的日志由那个 Demand 的 recover 收尾；无主的日志与外来的条目由 reconcile 收拾（B21）。 */
function appendCandidatesRepair({ codes, recovering }: GateRepairInput): Readonly<GateRepair> {
  const owned = codes.some(
    (code) =>
      code.startsWith("lifecycle:") ||
      (code.startsWith("journal:") && recovering.has(code.slice("journal:".length))),
  );
  return owned ? repairStep(DEMAND_RECOVERY_FRONTIER) : RECONCILE;
}

function runtimeArtifactRepair(input: GateRepairInput): Readonly<GateRepair> | null {
  const { codes } = input;
  if (codes.some((code) => code === "server-outdated" || code.startsWith("server-outdated:"))) {
    return repairStep("runtime-artifact-outdated", input.artifactServerRefreshOwner);
  }
  return codes.some((code) => code.startsWith("windows-stale"))
    ? repairStep("window-artifact-stale")
    : null;
}

function recoveryOrUser({ codes, recovering }: GateRepairInput): Readonly<GateRepair> {
  return codes.length > 0 && codes.every((code) => recovering.has(code))
    ? repairStep(DEMAND_RECOVERY_FRONTIER)
    : BY_USER;
}

/** 每道门的出路；表里没有的门归使用者。 */
const GATE_REPAIRS: Readonly<
  Record<string, (input: GateRepairInput) => Readonly<GateRepair> | null>
> = Object.freeze({
  "runtime-artifact": runtimeArtifactRepair,
  "artifact-older-than-stream": (input) =>
    repairStep("runtime-artifact-outdated", input.artifactServerRefreshOwner),
  "demand-root-audit": recoveryOrUser,
  "evidence-integrity": recoveryOrUser,
  "append-candidates-clear": appendCandidatesRepair,
  "work-claims": ({ codes }) =>
    codes.some((code) => code.startsWith("orphan:")) ? repairStep(WORK_CLAIM_RECOVERY) : BY_USER,
  // 检出没了只在那个窗口的路线是 Controller 开窗口时归 `window-launch`；判断交给使用者时归使用者。
  "pod-execution-location": ({ codes, launches }) =>
    codes.some((code) => launches.has(code.replace(/:checkout-missing$/u, "")))
      ? repairStep(WINDOW_LAUNCH)
      : BY_USER,
  "local-layout": ({ codes }) => localLayoutRepair(codes),
  "ledger-layout": ({ entry }) => (entry.code === "incomplete" ? RECONCILE : BY_USER),
  "board-consistency": boardRepair,
  "host-hook-channel": ({ codes }) =>
    codes.some((code) => code.endsWith(":mode") || code.includes(":stage-residue-"))
      ? RECONCILE
      : BY_USER,
  "window-runtime-projection": projectionRepair,
  "active-projection": projectionRepair,
  "host-settings-assets": () => RECONCILE,
  // 读的时候配置变了：再读一次（verify），由 Controller 来。
  "config-authority": () => READ_AGAIN,
});

const UNLOADABLE_DEMAND_WAY_OUT =
  "Wakeflow could not read the active Demands in the code: follow next first; if they still do not load, wakeflow_status gives the cause in demands[].issue; tell the user.";

/** demand-root-audit 或 evidence-integrity 没查成，码都是活动 Demand 的标识：那几个 Demand 的根读不出（不是读不出的域）。 */
function unloadableDemandGate(entry: Readonly<VerifyGate>): boolean {
  const codes = gateCodes(entry);
  return (
    entry.status === "unavailable" &&
    (entry.name === "demand-root-audit" || entry.name === "evidence-integrity") &&
    codes.length > 0 &&
    codes.every((code) => code.startsWith("demand_"))
  );
}

/**
 * 一道门的出路（1.4.12 批 E2a，L12 D3）：维护只在 reconcile 修得了这道门时被点名，别的门点名自己的一步或它的责任方。
 * 出路只说这道门自己（别的门挡下它时由 `verifyNext` 跳过或换掉），同一道门里的码才互相挡（`localLayoutRepair`、
 * `projectionRepair`）。`unavailable` 的门没查成，没有出路，只有一个例外：demand-root-audit 与
 * evidence-integrity 的码是活动 Demand 的标识（读不出的 Demand，不是读不出的域）时归使用者，出路说去哪里看。
 * `recovering` 是点得出恢复出口的 Demand，`launches` 是路线为 Controller 开窗口的检出。
 */
function gateRepair(
  entry: Readonly<VerifyGate>,
  artifactServerRefreshOwner: Extract<NextActionOwner, "controller" | "user">,
  recovering: ReadonlySet<string>,
  launches: ReadonlySet<string>,
): Readonly<GateRepair> | null {
  if (entry.status === "unavailable") {
    return unloadableDemandGate(entry)
      ? Object.freeze({ ...BY_USER, wayOut: UNLOADABLE_DEMAND_WAY_OUT })
      : null;
  }
  if (entry.status !== "fail") return null;
  const repair = Object.hasOwn(GATE_REPAIRS, entry.name) ? GATE_REPAIRS[entry.name] : undefined;
  if (repair === undefined) return BY_USER;
  const codes = gateCodes(entry);
  return repair({ entry, codes, artifactServerRefreshOwner, recovering, launches });
}

/** verify 结果的门各带出路（`gateRepair`）；门的 code 与摘要不变。 */
export function withGateRepairs(
  gates: readonly Readonly<VerifyGate>[],
  artifactServerRefreshOwner: Extract<NextActionOwner, "controller" | "user">,
  recoveries: readonly Readonly<DemandRecoveryAction>[],
  launches: readonly string[] = [],
): readonly Readonly<VerifyGate>[] {
  const recovering = new Set(recoveries.map((recovery) => recovery.demandId));
  const launchable = new Set(launches);
  return Object.freeze(
    gates.map((entry) => {
      const repair = gateRepair(entry, artifactServerRefreshOwner, recovering, launchable);
      return repair === null ? entry : Object.freeze({ ...entry, repair });
    }),
  );
}

function failingCodes(gates: readonly Readonly<VerifyGate>[], name: string): readonly string[] {
  const entry = gates.find((candidate) => candidate.name === name && candidate.status === "fail");
  return entry === undefined ? [] : gateCodes(entry);
}

/**
 * 维护的计划被整个挡下（1.4.12 批 E2a）：返回挡下它的责任方，没挡下是 null。维护正在跑时一切变更都被保留
 * 挡下，Controller 等它跑完再读；维护协议留着事务时那一步是维护的 recover，它不经预览，别的码挡不下它；reconcile 修
 * 不了的 local-layout 码（静态预览的阻塞码、不安全的私有节点、协议冲突）归使用者。有私有模式漂移时计划不被挡下：
 * `planMaintenance` 先排模式收敛、再盘点恢复与物化，收敛那一份计划照样收、预览就绪；只因模式读不出的 Demand 根收敛
 * 之后就读得出。此外读不出的活动 Demand（reconcile 先盘点每个 Demand 根的恢复，读不出的根让整份计划 blocked）与 unsafe 的
 * 窗口运行投影（`window-runtime-projection-unsafe` 让整份执行计划 blocked）归使用者。活动投影里收不回的页面不在这里：
 * 发布在 apply 之后、只让页面零写，挡下的只是它自己那道门（`projectionRepair`）。status 用它握有事实的同几条（service
 * 的同名函数）。
 */
function maintenancePlanBlocked(
  gates: readonly Readonly<VerifyGate>[],
): Extract<NextActionOwner, "controller" | "user"> | null {
  const local = failingCodes(gates, "local-layout");
  if (local.includes(PROTOCOL_BUSY)) return "controller";
  if (local.includes(PROTOCOL_RECOVERY)) return null;
  if (local.some((code) => localCodeOwner(code) === "user")) return "user";
  if (local.some((code) => code.startsWith("private-mode-drift"))) return null;
  if (gates.some(unloadableDemandGate)) return "user";
  return failingCodes(gates, "window-runtime-projection").some(unsafeProjectionCode)
    ? "user"
    : null;
}

/** 第一处欠的维护：宿主资产不通过，或 local-layout 有一个归维护的码（按码读：再有使用者的码也算欠，只是被挡下）。 */
function owesFirstMaintenance(gates: readonly Readonly<VerifyGate>[]): boolean {
  return (
    gates.some((entry) => entry.name === "host-settings-assets" && entry.status === "fail") ||
    failingCodes(gates, "local-layout").some((code) => localCodeOwner(code) === "maintenance")
  );
}

/**
 * verify 的 next：不通过时列出未通过的门，再按各门的出路（`gateRepair`）挑一步。制品 manifest 读不出先于一切；运行时
 * 换代（`server-outdated`，以及从流的一侧看到的 `stream-newer:<版本>`）先于维护。有 Demand 停在被打断的事务上时，排在
 * 制品之后、窗口与维护之前指向它的恢复：维护修不了那几道门，接手的是那个事务自己的 recover。结果的 `subject` 要求流
 * 修订号，这里未必读得出根，所以 Demand 标识以 `demand-recovery:<demandId>` 放在 blockers 里；blockers 在结果的 Schema
 * 里最多 64 条，门的条目在前，Demand 的条目填到满为止。维护占着工作区（闩被占或留着维护的事务文件）时调用方不传
 * recoveries：那时任何 Demand 的 recover 都会被维护的保留挡下，先做的是维护。之后：宿主资产或本地布局欠一次维护时先
 * 维护（重启窗口用的是助手，窗口的重新登记要进操作作用域），维护的计划被挡下（`maintenancePlanBlocked`）时这里交给
 * 挡下它的一方（维护正在跑时 Controller 等它）> 重启过期窗口 > 别的 reconcile 修得了的门（计划被挡下时跳过）> 放掉
 * 孤儿认领（R25；维护不碰工作认领）> 开窗口（检出没了）> 只剩 Controller 再读一次 > 只剩使用者的事（没有前沿、归
 * 使用者，各门的 `repair` 说做法）> 只剩没查成的门（没有前沿、没有责任方：没查成不是要修的理由，L12 D3）。
 */
const VERIFY_NEXT_BLOCKERS_MAXIMUM = 64;

export function verifyNext(
  gates: readonly Readonly<VerifyGate>[],
  artifactServerRefreshOwner: Extract<NextActionOwner, "controller" | "user">,
  recoveries: readonly Readonly<DemandRecoveryAction>[] = [],
  launches: readonly string[] = [],
): Readonly<NextProjection> {
  const failing = gates.filter((entry) => entry.status !== "pass");
  if (failing.length === 0) return NO_NEXT;
  const blockers = Object.freeze(failing.map((entry) => `${entry.name}:${entry.status}`));
  const artifactCodes = failing
    .filter(
      (entry) => entry.name === "runtime-artifact" || entry.name === "artifact-older-than-stream",
    )
    .flatMap((entry) => entry.code?.split(",") ?? []);
  if (artifactCodes.includes("manifest-unavailable")) {
    return nextAt("runtime-artifact-unavailable", { owner: artifactServerRefreshOwner, blockers });
  }
  const recovering = new Set(recoveries.map((recovery) => recovery.demandId));
  const launchable = new Set(launches);
  const repairs = failing.flatMap((entry) => {
    const repair = gateRepair(entry, artifactServerRefreshOwner, recovering, launchable);
    return repair === null ? [] : [{ name: entry.name, ...repair }];
  });
  const has = (frontier: WakeflowFrontier) => repairs.some((repair) => repair.step === frontier);
  if (has("runtime-artifact-outdated")) {
    return nextAt("runtime-artifact-outdated", { owner: artifactServerRefreshOwner, blockers });
  }
  const firstRecovery = recoveries[0];
  if (firstRecovery !== undefined) {
    return nextAt(DEMAND_RECOVERY_FRONTIER, {
      tool: firstRecovery.tool,
      blockers: [
        ...blockers,
        ...recoveries.map((recovery) => `${DEMAND_RECOVERY_FRONTIER}:${recovery.demandId}`),
      ],
      cap: VERIFY_NEXT_BLOCKERS_MAXIMUM,
    });
  }
  const maintenance = nextAt(WORKSPACE_MAINTENANCE_FRONTIER, { blockers });
  const blockedBy = maintenancePlanBlocked(gates);
  // 第一处：宿主资产或本地布局欠一次维护，或有一次维护正在跑；后面的窗口重启依赖它，所以计划被挡下时交给挡下它的一方。
  if (owesFirstMaintenance(gates) || blockedBy === "controller") {
    return blockedBy === null ? maintenance : blockedNext(blockers, blockedBy);
  }
  if (has("window-artifact-stale")) return nextAt("window-artifact-stale", { blockers });
  // 第二处：别的 reconcile 修得了的门；计划被挡下时跳过——放掉认领与开窗口不经维护的计划，使用者的事留在最后。
  if (blockedBy === null && has(WORKSPACE_MAINTENANCE_FRONTIER)) return maintenance;
  if (has(WORK_CLAIM_RECOVERY)) return nextAt(WORK_CLAIM_RECOVERY, { blockers });
  if (has(WINDOW_LAUNCH)) return nextAt(WINDOW_LAUNCH, { blockers });
  if (repairs.some((repair) => repair.owner === "controller" && repair.step === null)) {
    return blockedNext(blockers);
  }
  return blockedNext(blockers, repairs.length > 0 ? "user" : "none");
}

export type ProjectionFreshness = "current" | "stale" | "missing" | "unsafe" | "unavailable";

export function projectionFreshness(
  targets:
    | readonly Readonly<{ readonly status: "current" | "missing" | "stale" | "unsafe" }>[]
    | null,
): ProjectionFreshness {
  if (targets === null) return "unavailable";
  if (targets.some((target) => target.status === "unsafe")) return "unsafe";
  if (targets.some((target) => target.status === "missing")) return "missing";
  if (targets.some((target) => target.status === "stale")) return "stale";
  return "current";
}
