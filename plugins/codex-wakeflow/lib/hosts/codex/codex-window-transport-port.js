import { wakeflowWindowLivenessWithoutEvidence, } from "../../workspace/host-runtime/wakeflow-window-transport-port.js";
/**
 * Wakeflow Host / Codex：项目聊天的窗口传输端口（open-items L6）。
 *
 * Codex 的窗口是项目里的线程：没有定位子，创建观察里的两种定位都不看，也没有可 relocate 的位置。存活只有
 * 一种证据——Agent 交回的线程状态：active 是还在，archived 是不在了，unknown 什么也证明不了。别的宿主的
 * 观察（pane 清单、桌面会话清单）在这里同样什么也证明不了。
 */
function classifyCodexLiveness(input) {
    const { observation } = input;
    if (observation.kind !== "codex-thread")
        return wakeflowWindowLivenessWithoutEvidence(observation);
    const presence = observation.status === "active"
        ? "alive"
        : observation.status === "archived"
            ? "absent"
            : "unknown";
    return Object.freeze({ kind: "codex-thread", status: observation.status, presence });
}
const CODEX_PRESENCE = Object.freeze({
    kind: "unknown",
});
const CODEX_STEPS = Object.freeze([]);
export const codexWindowTransportPort = Object.freeze({
    provider: "none",
    hasLocator: false,
    relocation: "unavailable",
    locatorCodecs: Object.freeze([]),
    admitCreationLocator() {
        return null;
    },
    locatorOf() {
        return null;
    },
    classifyLiveness: classifyCodexLiveness,
    // 1.4.10：Codex 版只维护，窗口判断在这里一律说不出在不在、也没有步骤（设计第 3 节）；线程状态只服务于释放认领与退役。
    observePresence: () => CODEX_PRESENCE,
    renderSteps: () => CODEX_STEPS,
    // 项目聊天没有定位记录，也就没有会话 id 可给。
    sessionIdOf: () => null,
});
