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
/**
 * 窗口在等着使用者的那一种：屏幕上的对话框、菜单、输入框里有字，或者记录说宿主在等使用者（宿主自己的提示，按对话框
 * 说，1.4.10）。屏幕说得出时用屏幕的那一种。没有为 null。
 */
function awaitingUserReason(facts) {
    return BLOCKING_SCREENS[screenOf(facts)] ?? (recordsSayAwaitingUser(facts) ? "dialog" : null);
}
/**
 * 记录里的"宿主在等使用者"算不算数。那条通知只被会话的下一条记录清掉，而使用者答复之后到这一轮结束之间宿主不写
 * 记录：答复过、正在接着做的窗口，记录里仍然是"在等"。所以有两种情形不算——正在发起这次调用的窗口自己（它在跑），
 * 与观察看到正在工作的窗口。屏幕是空闲的输入框时仍然算：通知之后没有"一轮结束"的记录而回到了输入框，是使用者
 * 拒绝或打断了那一步，该由他来说下一步。
 */
function recordsSayAwaitingUser(facts) {
    return facts.hostAwaitingUser && !facts.self && screenOf(facts) !== "working";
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
    const blocking = awaitingUserReason(facts);
    if (blocking !== null)
        return ask(blocking);
    return plain(screenOf(facts) === "working" ? "wait-for-turn" : "restart-in-place");
}
/**
 * 被清空（第 5 行）：没有认领时认下接替的会话；手里有认领时在途的投递属于原来的对话，能回去的传输回去，没有量过
 * 办法的传输请使用者（X37：桌面）。
 */
function clearedAction(facts) {
    if (!facts.claimHeld)
        return plain("adopt-session");
    return facts.transport.clearedSessionReturn === "helper"
        ? plain("return-to-session")
        : ask("cleared-holding-work");
}
function staleAction(facts) {
    return facts.transport.restartInPlace === "helper" ? restartByHelper(facts) : plain("none");
}
/** 投递落地了、结果没导入、其间没有外来的提示、静够了（第 8 行的投递一半）。 */
function deliveryStalled(delivery) {
    if (delivery === null)
        return false;
    return (delivery.landing !== null &&
        !delivery.resultImported &&
        delivery.outsidePromptsSinceLanding === 0 &&
        delivery.quietMilliseconds >= WINDOW_STALL_QUIET_MILLISECONDS);
}
/**
 * 第 8 行：宿主在等使用者时不成立（落到第 9 行请使用者），不往等着权限的提示里推字。观察说不出窗口里跑的是哪个
 * 会话时（桌面的会话清单认的是桌面会话，不是里面的会话）不因此否定：被清空与换了会话在前两行已经按记录排除，
 * 走到这一行，记录认的就是绑定的那个会话。
 */
function stalled(facts) {
    return (facts.claimHeld &&
        !recordsSayAwaitingUser(facts) &&
        facts.presence.kind === "present" &&
        (facts.presence.sessionId === null || facts.presence.sessionId === facts.boundSessionId) &&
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
    { condition: "cleared", holds: (facts) => facts.cleared, act: clearedAction },
    {
        condition: "switched",
        holds: (facts) => facts.switched,
        act: () => ask("session-switched"),
    },
    { condition: "stale", holds: (facts) => facts.stale, act: staleAction },
    { condition: "stalled", holds: stalled, act: () => plain("continue") },
    {
        condition: "awaiting-user",
        holds: (facts) => awaitingUserReason(facts) !== null,
        act: (facts) => ask(awaitingUserReason(facts) ?? "observation-unavailable"),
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
