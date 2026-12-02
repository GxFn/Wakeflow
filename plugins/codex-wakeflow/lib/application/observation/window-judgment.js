export const WINDOW_CONDITIONS = Object.freeze([
    "unregistered",
    "unobservable",
    "absent-resumable",
    "absent-not-resumable",
    "checkout-missing",
    "cleared",
    "switched",
    "stale",
    "stalled",
    "awaiting-user",
    "nominal",
]);
export const WINDOW_ACTIONS = Object.freeze([
    "ask-user",
    "recover-session",
    "recover-session-and-continue",
    "launch-and-bind",
    "release-claim-and-launch",
    "adopt-session",
    "return-to-session",
    "restart-in-place",
    "wait-for-turn",
    "continue",
    "none",
]);
export const WINDOW_ASK_REASONS = Object.freeze([
    "observation-unavailable",
    "checkout-branch-exists",
    "session-switched",
    "dialog",
    "menu",
    "input-not-empty",
]);
/**
 * 投递落地之后静多久才让它继续（第 8 行）。暂定十分钟：短于设计 4.4 的一次性唤醒（约二十分钟），长于一轮正常
 * 回答的停顿；现场量过之后再调。
 */
export const WINDOW_STALL_QUIET_MILLISECONDS = 10 * 60 * 1000;
function plain(action) {
    return { action, reason: null };
}
function ask(reason) {
    return { action: "ask-user", reason };
}
/** 动作列：没有认领时一个动作，手里有认领时另一个。 */
function byClaim(free, held) {
    return (facts) => plain(facts.claimHeld ? held : free);
}
const BLOCKING_SCREENS = Object.freeze({
    idle: null,
    working: null,
    dialog: "dialog",
    menu: "menu",
    "input-not-empty": "input-not-empty",
    unknown: null,
});
function screenOf(facts) {
    return facts.presence.kind === "present" ? facts.presence.screen : "unknown";
}
/** 屏幕上等着使用者的那一种（对话框、菜单、输入框里有字）；没有为 null。 */
function blockingScreen(facts) {
    return BLOCKING_SCREENS[screenOf(facts)];
}
function resumable(facts) {
    return (facts.presence.kind === "absent" && facts.presence.resumable && facts.checkout !== "missing");
}
/** 重开并换绑；检出没了而分支还在时启动会拒绝，先请使用者。 */
function relaunch(facts) {
    if (facts.checkout === "missing" && facts.checkoutBranch === "present") {
        return ask("checkout-branch-exists");
    }
    return byClaim("launch-and-bind", "release-claim-and-launch")(facts);
}
/** 助手原地重启：有活等这一轮结束，从未对话过的重开，先确认空闲（Controller 重启自己除外）。 */
function restartByHelper(facts) {
    if (facts.claimHeld)
        return plain("wait-for-turn");
    if (!facts.conversed)
        return plain("launch-and-bind");
    if (facts.self)
        return plain("restart-in-place");
    const blocking = blockingScreen(facts);
    if (blocking !== null)
        return ask(blocking);
    return plain(screenOf(facts) === "working" ? "wait-for-turn" : "restart-in-place");
}
function staleAction(facts) {
    return facts.transport.restartInPlace === "helper" ? restartByHelper(facts) : plain("none");
}
/** 投递落地了、结果没导入、其间没有外来的提示、静够了（第 8 行的投递一半）。 */
function deliveryStalled(delivery) {
    if (delivery === null)
        return false;
    return (delivery.landed &&
        !delivery.resultImported &&
        delivery.outsidePromptsSinceLanding === 0 &&
        delivery.quietMilliseconds >= WINDOW_STALL_QUIET_MILLISECONDS);
}
function stalled(facts) {
    return (facts.claimHeld &&
        facts.presence.kind === "present" &&
        facts.presence.sessionId === facts.boundSessionId &&
        facts.presence.screen === "idle" &&
        deliveryStalled(facts.delivery));
}
/** 这张表就是判断：从上往下第一个成立的行给出状况与动作；最后一行总成立。 */
export const WINDOW_JUDGMENT_TABLE = Object.freeze([
    {
        condition: "unregistered",
        holds: (facts) => facts.binding === "unregistered",
        act: byClaim("launch-and-bind", "release-claim-and-launch"),
    },
    {
        condition: "unobservable",
        holds: (facts) => facts.binding === "unobserved" || facts.presence.kind === "unobservable",
        act: () => ask("observation-unavailable"),
    },
    {
        condition: "absent-resumable",
        holds: resumable,
        act: byClaim("recover-session", "recover-session-and-continue"),
    },
    {
        condition: "absent-not-resumable",
        holds: (facts) => facts.presence.kind === "absent",
        act: relaunch,
    },
    {
        condition: "checkout-missing",
        holds: (facts) => facts.checkout === "missing" && facts.transport.windowLaunch === "helper",
        act: relaunch,
    },
    {
        condition: "cleared",
        holds: (facts) => facts.cleared,
        act: byClaim("adopt-session", "return-to-session"),
    },
    {
        condition: "switched",
        holds: (facts) => facts.switched,
        act: () => ask("session-switched"),
    },
    { condition: "stale", holds: (facts) => facts.stale, act: staleAction },
    { condition: "stalled", holds: stalled, act: () => plain("continue") },
    {
        condition: "awaiting-user",
        holds: (facts) => blockingScreen(facts) !== null,
        act: (facts) => ask(blockingScreen(facts) ?? "observation-unavailable"),
    },
    { condition: "nominal", holds: () => true, act: () => plain("none") },
]);
export function judgeWindow(facts) {
    for (const rule of WINDOW_JUDGMENT_TABLE) {
        if (!rule.holds(facts))
            continue;
        const outcome = rule.act(facts);
        return Object.freeze({ condition: rule.condition, ...outcome });
    }
    // 最后一行总成立；走到这里说明表被改坏了。
    return Object.freeze({ condition: "nominal", action: "none", reason: null });
}
