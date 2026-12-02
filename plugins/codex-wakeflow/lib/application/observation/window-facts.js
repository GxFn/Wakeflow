import { CLEARED_SESSION_LABEL } from "./cleared-session-link.js";
import { repositoryBranchesComplete, } from "./repository-pointer-observation.js";
/**
 * 本进程看不到的传输（绑定在对端宿主上的窗口：对端只带数据，不带行为事实）：新动作一律不给，与改动之前对端窗口
 * 只有过期路线一样。
 */
export const NO_WINDOW_TRANSPORT_FACTS = Object.freeze({
    clearedSessionRebind: "unsupported",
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
function boundSessionFacts(source, sessionId) {
    const { sessions, boundSessionIds, transport } = source;
    const conversed = sessions.conversed(sessionId);
    const movedOn = sessions.movedOnFrom(sessionId, boundSessionIds);
    const processIdentity = transport.clearedSessionRebind === "helper-observation";
    const cleared = processIdentity && sessions.links.successorOf(sessionId, boundSessionIds) !== null;
    const switched = processIdentity &&
        !cleared &&
        movedOn !== null &&
        movedOn.startSource !== CLEARED_SESSION_LABEL;
    const gone = transport.sessionEndMeansGone && sessions.endedBy(sessionId) === "other" && movedOn === null;
    const recorded = gone
        ? Object.freeze({ kind: "absent", resumable: conversed })
        : UNKNOWN_PRESENCE;
    return { presence: source.observation ?? recorded, cleared, switched, conversed };
}
export function assembleWindowFacts(source) {
    const bound = typeof source.binding === "object" && source.binding !== null ? source.binding : null;
    const session = bound === null
        ? {
            presence: source.observation ?? UNKNOWN_PRESENCE,
            cleared: false,
            switched: false,
            conversed: false,
        }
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
