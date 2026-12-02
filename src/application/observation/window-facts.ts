import type { WorktreeCheckoutObservation } from "../../governance/pod/pod-worktree-receipts.js";
import type { WakeflowHostTransport } from "../../workspace/host/wakeflow-host.js";
import { CLEARED_SESSION_LABEL } from "./cleared-session-link.js";
import {
  type RepositoryPointerObservation,
  repositoryBranchesComplete,
} from "./repository-pointer-observation.js";
import type { WindowDeliveryFacts, WindowFacts, WindowPresence } from "./window-judgment.js";
import type { WindowSessionIndex } from "./window-session-facts.js";

/**
 * Wakeflow Application / Observation：一个窗口的事实只在这里汇集（1.4.10 设计 4.2"事实只汇集一处"；挑错 F6）。
 *
 * status 与登记工具各自加载（status 一次观察、端点按需查询），交来同样的几样东西：绑定、会话事实（`window-session-facts`）、
 * 运行身份是不是 stale、检出与分支、认领、传输的行为事实；这里把它们压成判断的输入 `WindowFacts`。派生只在这里：
 *
 * - **不在场**：调用方给了观察就用观察；没有时，只有记录里的结束说明窗口不在的传输（`sessionEndMeansGone`）上，
 *   绑定会话以清空以外的方式结束了、进程此后也没有接着跑别的会话，才算不在场——能不能恢复看它对话过没有。
 * - **被清空、换了会话**：要靠记录里的宿主进程号认出窗口里跑的是谁，这只在传输能凭进程取得会话的地方成立
 *   （`clearedSessionRebind`：tmux 是；桌面会话这一半还没做，X37；Codex 记录里的进程号不是线程的进程）。
 * - **检出没了**（open-items Y26）：开着的 worktree pod 的产品窗口，当前绑定那一代回执的检出确定不在。
 *
 * 纯函数，没有 I/O。
 */

/** 汇集读的传输事实：宿主值里选出的那种传输的四条。 */
export type WindowTransportFacts = Pick<
  WakeflowHostTransport,
  "clearedSessionRebind" | "sessionEndMeansGone" | "restartInPlace" | "windowLaunch"
>;

/**
 * 本进程看不到的传输（绑定在对端宿主上的窗口：对端只带数据，不带行为事实）：新动作一律不给，与改动之前对端窗口
 * 只有过期路线一样。
 */
export const NO_WINDOW_TRANSPORT_FACTS: Readonly<WindowTransportFacts> = Object.freeze({
  clearedSessionRebind: "unsupported",
  sessionEndMeansGone: false,
  restartInPlace: "none",
  windowLaunch: "host-tool",
});

export interface WindowCheckoutSource {
  /** 窗口是 worktree pod 的产品窗口，而且 pod 开着（关闭中的 pod 的检出本来就要处置）。 */
  readonly worktreeWindowOfOpenPod: boolean;
  readonly currentBindingId: string | null;
  /** 这个窗口的回执（任一代）；没有为 null。 */
  readonly receipt: Readonly<{ readonly bindingId: string; readonly branch: string | null }> | null;
  /** 那份回执的检出观察（G7）；没有回执为 null。 */
  readonly checkout: WorktreeCheckoutObservation | null;
  /** 产品仓库的指针观察；检出还在、或读不到时为 null。 */
  readonly repository: Readonly<RepositoryPointerObservation> | null;
}

/**
 * 检出事实：只有当前绑定那一代的回执说话（别的代、没有回执时 pod 还在 creating，登记路线管它）；检出观察
 * `unknown` 不冒充缺席。分支只在检出没了时才看，分支清单看不全就是 unknown。
 */
export function windowCheckoutFacts(
  source: Readonly<WindowCheckoutSource>,
): Pick<WindowFacts, "checkout" | "checkoutBranch"> {
  if (!source.worktreeWindowOfOpenPod) {
    return { checkout: "not-applicable", checkoutBranch: "unknown" };
  }
  const receipt = source.receipt;
  if (
    receipt === null ||
    source.currentBindingId === null ||
    receipt.bindingId !== source.currentBindingId
  ) {
    return { checkout: "unknown", checkoutBranch: "unknown" };
  }
  if (source.checkout !== "absent") {
    return {
      checkout: source.checkout === "present" ? "present" : "unknown",
      checkoutBranch: "unknown",
    };
  }
  const repository = source.repository;
  if (receipt.branch === null || repository === null || !repositoryBranchesComplete(repository)) {
    return { checkout: "missing", checkoutBranch: "unknown" };
  }
  const branch = receipt.branch;
  return {
    checkout: "missing",
    checkoutBranch: repository.branches.some((entry) => entry.name === branch)
      ? "present"
      : "absent",
  };
}

export interface WindowFactsSource {
  /** 当前绑定的会话；没有绑定为 null，登记表读不出为 unobserved。 */
  readonly binding: Readonly<{ readonly sessionId: string }> | null | "unobserved";
  /** 同一个宿主上所有绑定的会话：接续与换会话都不认已经绑在别的窗口上的会话。 */
  readonly boundSessionIds: ReadonlySet<string>;
  readonly sessions: Readonly<WindowSessionIndex>;
  readonly stale: boolean;
  readonly checkout: Pick<WindowFacts, "checkout" | "checkoutBranch">;
  readonly claimHeld: boolean;
  readonly delivery: Readonly<WindowDeliveryFacts> | null;
  /** 调用方交来的观察；这一批里没有调用方带，为 null。 */
  readonly observation: WindowPresence | null;
  readonly self: boolean;
  readonly transport: Readonly<WindowTransportFacts>;
}

interface SessionFacts {
  readonly presence: WindowPresence;
  readonly cleared: boolean;
  readonly switched: boolean;
  readonly conversed: boolean;
}

const UNKNOWN_PRESENCE: WindowPresence = Object.freeze({ kind: "unknown" });

function boundSessionFacts(
  source: Readonly<WindowFactsSource>,
  sessionId: string,
): Readonly<SessionFacts> {
  const { sessions, boundSessionIds, transport } = source;
  const conversed = sessions.conversed(sessionId);
  const movedOn = sessions.movedOnFrom(sessionId, boundSessionIds);
  const processIdentity = transport.clearedSessionRebind === "helper-observation";
  const cleared =
    processIdentity && sessions.links.successorOf(sessionId, boundSessionIds) !== null;
  const switched =
    processIdentity &&
    !cleared &&
    movedOn !== null &&
    movedOn.startSource !== CLEARED_SESSION_LABEL;
  const gone =
    transport.sessionEndMeansGone && sessions.endedBy(sessionId) === "other" && movedOn === null;
  const recorded: WindowPresence = gone
    ? Object.freeze({ kind: "absent", resumable: conversed })
    : UNKNOWN_PRESENCE;
  return { presence: source.observation ?? recorded, cleared, switched, conversed };
}

export function assembleWindowFacts(source: Readonly<WindowFactsSource>): Readonly<WindowFacts> {
  const bound =
    typeof source.binding === "object" && source.binding !== null ? source.binding : null;
  const session: Readonly<SessionFacts> =
    bound === null
      ? {
          presence: source.observation ?? UNKNOWN_PRESENCE,
          cleared: false,
          switched: false,
          conversed: false,
        }
      : boundSessionFacts(source, bound.sessionId);
  return Object.freeze({
    binding:
      source.binding === "unobserved"
        ? "unobserved"
        : bound === null
          ? "unregistered"
          : "registered",
    boundSessionId: bound?.sessionId ?? null,
    self: source.self,
    presence: session.presence,
    cleared: session.cleared,
    switched: session.switched,
    conversed: session.conversed,
    stale: bound !== null && source.stale,
    checkout: source.checkout.checkout,
    checkoutBranch: source.checkout.checkoutBranch,
    claimHeld: source.claimHeld,
    delivery: source.delivery,
    transport: Object.freeze({
      restartInPlace: source.transport.restartInPlace,
      windowLaunch: source.transport.windowLaunch,
    }),
  });
}
