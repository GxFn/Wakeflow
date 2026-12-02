import { CLEARED_SESSION_LABEL } from "./cleared-session-link.js";
import { repositoryBranchesComplete, } from "./repository-pointer-observation.js";
/**
 * 本进程看不到的传输（绑定在对端宿主上的窗口：对端只带数据，不带行为事实）：新动作一律不给，与改动之前对端窗口
 * 只有过期路线一样。
 */
export const NO_WINDOW_TRANSPORT_FACTS = Object.freeze({
    clearedSessionRebind: "unsupported",
    clearedSessionReturn: "none",
    sessionEndMeansGone: false,
    restartInPlace: "none",
    windowLaunch: "host-tool",
});
/**
 * 检出事实：只有当前绑定那一代的回执说话（别的代、没有回执时 pod 还在 creating，登记路线管它）；检出观察
 * `unknown` 不冒充缺席。分支只在检出没了时才看，分支清单看不全就是 unknown。
 */
export function windowCheckoutFacts(source) {
    if (!source.worktreeWindowOfOpenPod) {
        return { checkout: "not-applicable", checkoutBranch: "unknown" };
    }
    const receipt = source.receipt;
    if (receipt === null ||
        source.currentBindingId === null ||
        receipt.bindingId !== source.currentBindingId) {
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
const UNKNOWN_PRESENCE = Object.freeze({ kind: "unknown" });
const UNOBSERVABLE_PRESENCE = Object.freeze({ kind: "unobservable" });
/**
 * 观察交来的在场换成判断的在场（1.4.10 批 2）：在场时进程跑的会话取观察自己认出的，否则按窗格里 claude 的进程号
 * 查那个进程最近一次开始的会话（`sessionInProcess`）；不在场时会话还留不留——归档的能恢复，窗格没了的对话过才能；
 * 观察说不出时为 null，退回记录。
 */
function observedPresence(observed, sessions, conversed) {
    switch (observed.kind) {
        case "present": {
            const pid = observed.hostProcessId;
            const running = pid === null ? null : (sessions.links.sessionInProcess(pid)?.sessionId ?? null);
            return Object.freeze({
                kind: "present",
                sessionId: observed.sessionId ?? running,
                screen: observed.screen,
            });
        }
        case "absent":
            return Object.freeze({
                kind: "absent",
                resumable: observed.restorable === "archived" ||
                    (observed.restorable === "if-conversed" && conversed),
            });
        case "unobservable":
            return UNOBSERVABLE_PRESENCE;
        case "unknown":
            return null;
    }
}
/** 记录说的在场：结束说明窗口不在的传输上，会话以清空以外的方式结束、进程也没有接着跑别的会话。 */
function recordedPresence(source, sessionId, movedOn, conversed) {
    const gone = source.transport.sessionEndMeansGone &&
        source.sessions.endedBy(sessionId) === "other" &&
        !movedOn;
    return gone ? Object.freeze({ kind: "absent", resumable: conversed }) : UNKNOWN_PRESENCE;
}
/**
 * 被清空、换了会话：观察认出窗口的进程现在跑的会话时按它说（是接续就是被清空，是别的没有绑定的会话就是换了），
 * 跑的就是绑定的会话时两样都不成立；观察说不出时按记录。都要求传输能凭进程认出会话。
 */
function switchedFacts(source, sessionId, running, movedOn) {
    if (source.transport.clearedSessionRebind !== "helper-observation") {
        return { cleared: false, switched: false };
    }
    const successor = source.sessions.links.successorOf(sessionId, source.boundSessionIds);
    if (running === sessionId)
        return { cleared: false, switched: false };
    if (running !== null) {
        const cleared = running === successor;
        return { cleared, switched: !cleared && !source.boundSessionIds.has(running) };
    }
    const cleared = successor !== null;
    return {
        cleared,
        switched: !cleared && movedOn !== null && movedOn.startSource !== CLEARED_SESSION_LABEL,
    };
}
function boundSessionFacts(source, sessionId) {
    const { sessions, boundSessionIds } = source;
    const conversed = sessions.conversed(sessionId);
    const movedOn = sessions.movedOnFrom(sessionId, boundSessionIds);
    const observed = source.observation === null ? null : observedPresence(source.observation, sessions, conversed);
    const presence = observed ?? recordedPresence(source, sessionId, movedOn !== null, conversed);
    const running = presence.kind === "present" ? presence.sessionId : null;
    return { presence, ...switchedFacts(source, sessionId, running, movedOn), conversed };
}
export function assembleWindowFacts(source) {
    const bound = typeof source.binding === "object" && source.binding !== null ? source.binding : null;
    const unbound = source.observation === null
        ? null
        : observedPresence(source.observation, source.sessions, false);
    const session = bound === null
        ? { presence: unbound ?? UNKNOWN_PRESENCE, cleared: false, switched: false, conversed: false }
        : boundSessionFacts(source, bound.sessionId);
    return Object.freeze({
        binding: source.binding === "unobserved"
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
        hostAwaitingUser: bound !== null && source.sessions.attentionOf(bound.sessionId)?.status === "needed",
        stale: bound !== null && source.stale,
        checkout: source.checkout.checkout,
        checkoutBranch: source.checkout.checkoutBranch,
        claimHeld: source.claimHeld,
        delivery: source.delivery,
        transport: Object.freeze({
            restartInPlace: source.transport.restartInPlace,
            windowLaunch: source.transport.windowLaunch,
            clearedSessionReturn: source.transport.clearedSessionReturn,
        }),
    });
}
