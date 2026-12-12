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
 * 回答的停顿；现场量过之后再调。结果评审也读它：完成记录没来时，再做一遍等读的会话静满这一段才准入
 * （`deriveCompletionQuiet`，1.4.12 E1c），调它时两处一起动。
 */
export const WINDOW_STALL_QUIET_MILLISECONDS = 10 * 60 * 1000;
/**
 * 一份投递落地之后至多推几次继续的话（第 8 行；1.4.12 E1a，L07 GP3）。推过这么多次它仍停下，再推也一样：请使用者
 * （`nudges-exhausted`）。次数就是落地之后目标会话里认作 Controller 推的提示条数，从已有的记录数，不另存。
 */
export const WINDOW_NUDGE_LIMIT = 3;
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
/** 检出没了而分支还在：启动会拒绝，先请使用者。 */
function checkoutBranchBlocks(facts) {
    return facts.checkout === "missing" && facts.checkoutBranch === "present";
}
/** 重开并换绑（不在场的窗口）；手里有认领时先释放它。 */
function relaunch(facts) {
    if (checkoutBranchBlocks(facts))
        return ask("checkout-branch-exists");
    return byClaim("launch-and-bind", "release-claim-and-launch")(facts);
}
/** 手里的认领是窗口在做的活：它的投递落地了，结果还没导入（说不出投递事实时不算）。 */
function deliveredWorkInFlight(facts) {
    return (facts.claimHeld &&
        facts.delivery !== null &&
        facts.delivery.landing !== null &&
        !facts.delivery.resultImported);
}
/**
 * 检出没了的窗口还在或说不出在不在：手里有认领时先看投递。落地了或读不出（发出去而结局未定也是），请使用者。助手
 * 关不掉还在的窗口的传输上（桌面归档要使用者同意）接着请使用者同意关掉它，关掉之后按不在场的窗口重开（1.4.12 E3c，
 * 决定 4）；助手关得掉时没有认领就关掉重开，没记下发送先照实记下结局再重开。
 */
function relaunchMissingCheckout(facts) {
    if (checkoutBranchBlocks(facts))
        return ask("checkout-branch-exists");
    if (facts.claimHeld && (facts.delivery === null || facts.delivery.landing !== null))
        return ask("checkout-missing-holding-work");
    if (facts.transport.windowClose !== "helper")
        return ask("checkout-missing-window-open");
    return plain(facts.claimHeld ? "withdraw-delivery-and-launch" : "launch-and-bind");
}
/**
 * 助手原地重启：先确认空闲（Controller 重启自己除外）——屏幕等着使用者就请使用者，在忙就等这一轮结束；从未对话过的
 * 重开（手里有认领时投递还没落地，等它）；持有在做的活时重启带上继续的那一句。
 */
function restartByHelper(facts) {
    if (!facts.self) {
        const blocking = awaitingUserReason(facts);
        if (blocking !== null)
            return ask(blocking);
        if (screenOf(facts) === "working")
            return plain("wait-for-turn");
    }
    if (!facts.conversed)
        return plain(facts.claimHeld ? "wait-for-turn" : "launch-and-bind");
    return plain(deliveredWorkInFlight(facts) ? "return-to-session" : "restart-in-place");
}
/**
 * 被清空（第 5 行）：没有认领时认下接替的会话（不往窗口里打字）；手里有认领时在途的投递属于原来的对话，没有量过
 * 办法回去的传输请使用者（桌面）；能回去的传输上屏幕等着使用者先请使用者、在忙就等这一轮结束（助手只在空闲时回去，
 * 否则以 window-busy 拒绝），否则回去，投递已落地时带上继续的那一句。
 */
function clearedAction(facts) {
    if (!facts.claimHeld)
        return plain("adopt-session");
    if (facts.transport.clearedSessionReturn !== "helper")
        return ask("cleared-holding-work");
    const blocking = awaitingUserReason(facts);
    if (blocking !== null)
        return ask(blocking);
    if (screenOf(facts) === "working")
        return plain("wait-for-turn");
    return plain(deliveredWorkInFlight(facts) ? "return-to-session" : "return-to-session-quietly");
}
/** 版本旧了的那一行有动作：助手能原地重启，或手里有在做的活。 */
function staleActs(facts) {
    return (facts.stale && (facts.transport.restartInPlace === "helper" || deliveredWorkInFlight(facts)));
}
/**
 * 宿主下一条消息才换代的传输上只有持有在做的活时走到这里：在忙等这一轮结束，屏幕等着使用者照它说，否则请使用者
 * 让那个会话换到当前插件上（`stale-holding-work`）。
 */
function staleAction(facts) {
    if (facts.transport.restartInPlace === "helper")
        return restartByHelper(facts);
    const blocking = awaitingUserReason(facts);
    if (blocking !== null)
        return ask(blocking);
    return screenOf(facts) === "working" ? plain("wait-for-turn") : ask("stale-holding-work");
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
        act: (facts) => plain(deliveredWorkInFlight(facts) ? "recover-session-and-continue" : "recover-session"),
    },
    {
        condition: "absent-not-resumable",
        holds: (facts) => facts.presence.kind === "absent",
        act: relaunch,
    },
    {
        condition: "checkout-missing",
        holds: (facts) => facts.checkout === "missing" && facts.transport.windowLaunch === "helper",
        act: relaunchMissingCheckout,
    },
    { condition: "cleared", holds: (facts) => facts.cleared, act: clearedAction },
    {
        condition: "switched",
        holds: (facts) => facts.switched,
        act: () => ask("session-switched"),
    },
    { condition: "stale", holds: staleActs, act: staleAction },
    {
        condition: "stalled",
        holds: stalled,
        act: (facts) => (facts.delivery?.nudgesSinceLanding ?? 0) >= WINDOW_NUDGE_LIMIT
            ? ask("nudges-exhausted")
            : plain("continue"),
    },
    {
        condition: "awaiting-user",
        holds: (facts) => awaitingUserReason(facts) !== null,
        act: (facts) => ask(awaitingUserReason(facts) ?? "observation-unavailable"),
    },
    {
        condition: "nominal",
        holds: () => true,
        act: (facts) => plain(facts.earlierBindingDelivery && !facts.claimHeld ? "prepare-delivery" : "none"),
    },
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
