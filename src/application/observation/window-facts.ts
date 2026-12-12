import type { WorktreeCheckoutObservation } from "../../governance/pod/pod-worktree-receipts.js";
import type { WakeflowHostTransport } from "../../workspace/host/wakeflow-host.js";
import type { WakeflowWindowPresenceObservation } from "../../workspace/host-runtime/wakeflow-window-transport-port.js";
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
 * - **在不在场**：调用方给了观察（经窗口传输端口分类）就用观察；观察说不出时、或没有观察时，只有记录里的结束说明
 *   窗口不在的传输（`sessionEndMeansGone`）上，绑定会话以清空以外的方式结束了、进程此后也没有接着跑别的会话，
 *   才算不在场——能不能恢复看它对话过没有。观察读不出或没有覆盖这个窗口是"观察不了"，不猜。
 * - **被清空、换了会话**：要靠宿主进程号认出窗口里跑的是谁（观察里窗格的进程号，或记录里会话的进程号；只凭记录的
 *   那一半是 `switchedByRecords`，准备投递也读它），这只在传输能凭进程取得会话的地方成立（`clearedSessionRebind`：
 *   tmux 与桌面是，桌面的清空在 1.4.9 的桌面一轮量过，X37；Codex 记录里的进程号不是线程的进程）。
 * - **检出没了**（open-items Y26）：开着的 worktree pod 的产品窗口，当前绑定那一代回执的检出确定不在。
 * - **宿主在等使用者**（A7）：会话事实的 `attentionOf`，与 status 的 `attention` 是同一个，每种传输都有。
 *
 * 纯函数，没有 I/O。
 */

/** 汇集读的传输事实：宿主值里选出的那种传输的六条。 */
export type WindowTransportFacts = Pick<
  WakeflowHostTransport,
  | "clearedSessionRebind"
  | "clearedSessionReturn"
  | "sessionEndMeansGone"
  | "restartInPlace"
  | "windowLaunch"
  | "windowClose"
>;

/**
 * 本进程看不到的传输（绑定在对端宿主上的窗口：对端只带数据，不带行为事实）：新动作一律不给，与改动之前对端窗口
 * 只有过期路线一样。
 */
export const NO_WINDOW_TRANSPORT_FACTS: Readonly<WindowTransportFacts> = Object.freeze({
  clearedSessionRebind: "unsupported",
  clearedSessionReturn: "none",
  sessionEndMeansGone: false,
  restartInPlace: "none",
  windowLaunch: "host-tool",
  windowClose: "user-agreement",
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
  /**
   * 目标有一份签发给窗口先前绑定、准备换得掉的投递（还在飞或发送前被拒，1.4.12 E3c，H40）；只为不持有认领的已登记
   * 窗口找，别的交 false。
   */
  readonly earlierBindingDelivery: boolean;
  /** 调用方交来、经窗口传输端口分类的观察（inspect 带了存活观察时）；没有为 null。 */
  readonly observation: Readonly<WakeflowWindowPresenceObservation> | null;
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

const UNOBSERVABLE_PRESENCE: WindowPresence = Object.freeze({ kind: "unobservable" });

/**
 * 观察交来的在场换成判断的在场（1.4.10 批 2）：在场时进程跑的会话取观察自己认出的，否则按窗格里 claude 的进程号
 * 查那个进程最近一次开始的会话（`sessionInProcess`）；不在场时会话还留不留——归档的能恢复，窗格没了的对话过才能；
 * 观察说不出时为 null，退回记录。
 */
function observedPresence(
  observed: Readonly<WakeflowWindowPresenceObservation>,
  sessions: Readonly<WindowSessionIndex>,
  conversed: boolean,
): WindowPresence | null {
  switch (observed.kind) {
    case "present": {
      const pid = observed.hostProcessId;
      const running =
        pid === null ? null : (sessions.links.sessionInProcess(pid)?.sessionId ?? null);
      return Object.freeze({
        kind: "present",
        sessionId: observed.sessionId ?? running,
        screen: observed.screen,
      });
    }
    case "absent":
      return Object.freeze({
        kind: "absent",
        resumable:
          observed.restorable === "archived" ||
          (observed.restorable === "if-conversed" && conversed),
      });
    case "unobservable":
      return UNOBSERVABLE_PRESENCE;
    case "unknown":
      return null;
  }
}

/**
 * 只凭记录说窗口不在了：结束说明窗口不在的传输上（`sessionEndMeansGone`），绑定会话以清空以外的方式结束，而且它所在
 * 的宿主进程没有接着跑别的、没有绑定、还没结束的会话（`movedOnFrom`）。会话内的 `/resume` 也让宿主写下绑定会话的
 * 结束（原因 `resume`，1.4.11 的 tmux 一轮），窗格却还在、跑着换进来的那段对话；那段对话结束之后（使用者退出了它、
 * 窗格关了）这条结束又算数。只凭记录的在场、release-claim 与端点的 `next` 读这同一个判断（1.4.11 批 B8）。
 */
export function windowGoneByRecords(
  sessions: Readonly<WindowSessionIndex>,
  sessionId: string,
  boundSessionIds: ReadonlySet<string>,
  transport: Readonly<Pick<WindowTransportFacts, "sessionEndMeansGone">>,
): boolean {
  return (
    transport.sessionEndMeansGone &&
    sessions.endedBy(sessionId) === "other" &&
    sessions.movedOnFrom(sessionId, boundSessionIds) === null
  );
}

/** 记录说的在场：`windowGoneByRecords` 成立时不在场，能不能恢复看对话过没有；否则说不定。 */
function recordedPresence(
  source: Readonly<WindowFactsSource>,
  sessionId: string,
  conversed: boolean,
): WindowPresence {
  const gone = windowGoneByRecords(
    source.sessions,
    sessionId,
    source.boundSessionIds,
    source.transport,
  );
  return gone ? Object.freeze({ kind: "absent", resumable: conversed }) : UNKNOWN_PRESENCE;
}

/**
 * 只凭记录：绑定会话所在的宿主进程之后接着跑了一个没有绑定、还没结束的会话，而它不是绑定会话自己的清空接续
 * （open-items L37）——会话内的 `/resume`，或 `/resume` 之后在换进来的那段对话里又 `/clear` 过（1.4.11 评审 2）。
 * status 的 `window-session-switched` 与准备投递、重新武装的拒绝用的是这同一条规则（1.4.11）。记录说不出时为 false：
 * 绑定会话的开始记录没有宿主进程号（1.4.7 之前的观察器写的）、那个会话已经结束、清空链绕回了自己。传输能不能凭进程
 * 认出会话由调用方先看（`clearedSessionRebind`）。
 */
export function switchedByRecords(
  sessions: Readonly<WindowSessionIndex>,
  sessionId: string,
  boundSessionIds: ReadonlySet<string>,
): boolean {
  if (sessions.links.successorOf(sessionId, boundSessionIds) !== null) return false;
  const movedOn = sessions.movedOnFrom(sessionId, boundSessionIds);
  if (movedOn === null) return false;
  if (movedOn.startSource !== CLEARED_SESSION_LABEL) return true;
  return clearChainStartsElsewhere(sessions.links, movedOn.sessionId, sessionId);
}

/**
 * 进程现在跑的会话是由清空开始的：沿清空链往回走（`predecessorOf`）。走到绑定的会话，是它自己的清空（被清空的窗口，
 * 不是换了对话）；至少走过一个别的会话、走到头也没遇到它，是换进来的那段对话里清空过。第一步就走不下去，说不出，
 * 按不算。不设步数上限（1.4.11 B6 的评审 S1：每次清空链长一步，八步的上限会漏掉九次清空）；正常的记录里每一步都
 * 严格往前、走得到头，异常的记录可能绕回来，所以走过的会话不再走第二次——绕回来说不出，按不算。
 */
function clearChainStartsElsewhere(
  links: Readonly<WindowSessionIndex["links"]>,
  from: string,
  boundSessionId: string,
): boolean {
  const visited = new Set<string>([from]);
  let current = from;
  for (;;) {
    const predecessor = links.predecessorOf(current);
    if (predecessor === boundSessionId) return false;
    if (predecessor === null) return visited.size > 1;
    if (visited.has(predecessor)) return false;
    visited.add(predecessor);
    current = predecessor;
  }
}

/**
 * 被清空、换了会话：观察认出窗口的进程现在跑的会话时按它说（是接续就是被清空，是别的没有绑定的会话就是换了），
 * 跑的就是绑定的会话时两样都不成立；观察说不出时按记录（`switchedByRecords`）。都要求传输能凭进程认出会话。
 */
function switchedFacts(
  source: Readonly<WindowFactsSource>,
  sessionId: string,
  running: string | null,
): Readonly<{ cleared: boolean; switched: boolean }> {
  if (source.transport.clearedSessionRebind !== "helper-observation") {
    return { cleared: false, switched: false };
  }
  const successor = source.sessions.links.successorOf(sessionId, source.boundSessionIds);
  if (running === sessionId) return { cleared: false, switched: false };
  if (running !== null) {
    const cleared = running === successor;
    return { cleared, switched: !cleared && !source.boundSessionIds.has(running) };
  }
  return {
    cleared: successor !== null,
    switched: switchedByRecords(source.sessions, sessionId, source.boundSessionIds),
  };
}

function boundSessionFacts(
  source: Readonly<WindowFactsSource>,
  sessionId: string,
): Readonly<SessionFacts> {
  const { sessions } = source;
  const conversed = sessions.conversed(sessionId);
  const observed =
    source.observation === null ? null : observedPresence(source.observation, sessions, conversed);
  const presence = observed ?? recordedPresence(source, sessionId, conversed);
  const running = presence.kind === "present" ? presence.sessionId : null;
  return { presence, ...switchedFacts(source, sessionId, running), conversed };
}

export function assembleWindowFacts(source: Readonly<WindowFactsSource>): Readonly<WindowFacts> {
  const bound =
    typeof source.binding === "object" && source.binding !== null ? source.binding : null;
  const unbound =
    source.observation === null
      ? null
      : observedPresence(source.observation, source.sessions, false);
  const session: Readonly<SessionFacts> =
    bound === null
      ? { presence: unbound ?? UNKNOWN_PRESENCE, cleared: false, switched: false, conversed: false }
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
    hostAwaitingUser:
      bound !== null && source.sessions.attentionOf(bound.sessionId)?.status === "needed",
    stale: bound !== null && source.stale,
    checkout: source.checkout.checkout,
    checkoutBranch: source.checkout.checkoutBranch,
    claimHeld: source.claimHeld,
    delivery: source.delivery,
    earlierBindingDelivery: bound !== null && !source.claimHeld && source.earlierBindingDelivery,
    transport: Object.freeze({
      restartInPlace: source.transport.restartInPlace,
      windowLaunch: source.transport.windowLaunch,
      windowClose: source.transport.windowClose,
      clearedSessionReturn: source.transport.clearedSessionReturn,
    }),
  });
}
