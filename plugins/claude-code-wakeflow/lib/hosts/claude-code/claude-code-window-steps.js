function windowArguments(input) {
    return Object.freeze(["--window", input.windowId]);
}
function helper(command, args, input) {
    return Object.freeze({ kind: "helper", command, arguments: Object.freeze([...args]), input });
}
function registration(operation, observation) {
    return Object.freeze({ kind: "registration", operation, observation });
}
function hostTool(tool, needs, value = null) {
    return Object.freeze({
        kind: "host-tool",
        tool,
        needs: Object.freeze([...needs]),
        ...(value === null ? {} : { value }),
    });
}
function askUser(reason) {
    return Object.freeze([
        Object.freeze({ kind: "ask-user", reason: reason ?? "observation-unavailable" }),
    ]);
}
const NOTHING = Object.freeze([]);
const PREPARE_AGAIN = Object.freeze({
    kind: "tool",
    tool: "wakeflow_prepare_delivery",
});
const RECORD_OUTCOME = Object.freeze({
    kind: "tool",
    tool: "wakeflow_record_delivery_outcome",
});
/** 先释放认领，再重开并换绑，最后重新准备投递。 */
function releasingClaim(launch) {
    return (input) => Object.freeze([
        registration("release-claim", "inspect-liveness"),
        ...launch(input),
        PREPARE_AGAIN,
    ]);
}
/** 先记下没发送的投递的结局（认领随被拒的结局放掉），再重开并换绑，最后重新准备投递。 */
function withdrawingDelivery(launch) {
    return (input) => Object.freeze([RECORD_OUTCOME, ...launch(input), PREPARE_AGAIN]);
}
// ---- tmux ----------------------------------------------------------------------
/**
 * 在新窗格里恢复绑定的会话，记下新位置并打标识。与开窗口等一样久（L03 E1）：worktree pod 的窗口续上之后要等它的
 * 开始记录才读得出检出；等不到时再跑一次同一个 resume，它收养那个窗格、不再起进程。
 */
const tmuxRecover = (input) => Object.freeze([
    helper("resume", [...windowArguments(input), "--wait", "60"], "inspect-result"),
    registration("relocate", "helper-output"),
    helper("mark", windowArguments(input), null),
]);
/** 关掉旧的（已登记时）、开一个新的、登记或换绑、打标识。 */
const tmuxLaunch = (input) => Object.freeze([
    ...(input.bound ? [helper("close", windowArguments(input), null)] : []),
    helper("launch", [...windowArguments(input), "--wait", "60"], "inspect-result"),
    registration(input.bound ? "replace" : "register", "helper-output"),
    helper("mark", windowArguments(input), null),
]);
const TMUX_STEPS = Object.freeze({
    "ask-user": (input) => askUser(input.reason),
    "recover-session": tmuxRecover,
    "recover-session-and-continue": (input) => Object.freeze([...tmuxRecover(input), helper("nudge", windowArguments(input), null)]),
    "launch-and-bind": tmuxLaunch,
    "release-claim-and-launch": releasingClaim(tmuxLaunch),
    "withdraw-delivery-and-launch": withdrawingDelivery(tmuxLaunch),
    "prepare-delivery": () => Object.freeze([PREPARE_AGAIN]),
    "adopt-session": (input) => Object.freeze([
        helper("rebind", windowArguments(input), "inspect-result"),
        registration("replace", "helper-output"),
        helper("mark", windowArguments(input), null),
    ]),
    // 在原地重启绑定的会话并带上继续的那一句（助手记为 Controller 推的）：被清空而持有已落地投递的窗口回到原来的
    // 对话，过期而持有在做的活的窗口换到当前插件上接着做（1.4.11）。
    "return-to-session": (input) => Object.freeze([
        helper("resume", [...windowArguments(input), "--in-place", "--undo-clear"], "inspect-result"),
    ]),
    // 被清空而手里的投递还没落地：回到原来的对话，不带那一句（没有可接着做的），准备好的投递之后照常送。
    "return-to-session-quietly": (input) => Object.freeze([
        helper("resume", [...windowArguments(input), "--in-place", "--undo-clear", "--no-continue"], "inspect-result"),
    ]),
    "restart-in-place": (input) => Object.freeze([helper("resume", [...windowArguments(input), "--in-place"], "inspect-result")]),
    "wait-for-turn": () => NOTHING,
    continue: (input) => Object.freeze([helper("nudge", windowArguments(input), null)]),
    none: () => NOTHING,
});
export function renderClaudeCodeTmuxWindowSteps(input) {
    return TMUX_STEPS[input.action](input);
}
// ---- 桌面 ----------------------------------------------------------------------
const UNARCHIVE = hostTool("unarchive_session", ["session"]);
const SEND_CONTINUE = hostTool("send_message", ["session", "continue-text"]);
/**
 * 让它继续（1.4.10）：助手的 `nudge` 不发送，只守它看得见的（进程视图里会话在忙就拒绝）、留下与 tmux 同一种记录并
 * 印出那一句；发送是 app 的 `send_message`。
 */
const desktopContinue = (input) => Object.freeze([helper("nudge", windowArguments(input), null), SEND_CONTINUE]);
/**
 * 开一个新会话、登记或换绑，再设权限模式、推理强度与标题（app 接管时会套用文件夹记住的模式）。要设的模式是这一次
 * 解析出的（1.4.11）：会话改过的在配置的限度内保留，配置的 bypassPermissions 在这里是 auto。强度也是这一次解析出的
 * （1.4.13 X40）：接管不留 `--bg` 那一轮的 `--effort`（1.4.12 的 desktop 一轮量到会话掉到 app 的强度），所以只对
 * 这个刚开出来的会话设一次；恢复、认下与应用自己重启进程都不设。tmux 随启动参数带它，没有这一步。
 */
const desktopLaunch = (input) => Object.freeze([
    helper("launch", windowArguments(input), "inspect-result"),
    registration(input.bound ? "replace" : "register", "helper-output"),
    hostTool("set_session_permission_mode", ["session", "permission-mode"], input.launchValues?.permissionMode?.used ?? null),
    hostTool("set_session_effort", ["session", "effort"], input.launchValues?.effort?.used ?? null),
    hostTool("set_session_title", ["session", "title"]),
]);
const DESKTOP_STEPS = Object.freeze({
    "ask-user": (input) => askUser(input.reason),
    "recover-session": () => Object.freeze([UNARCHIVE]),
    "recover-session-and-continue": (input) => Object.freeze([UNARCHIVE, ...desktopContinue(input)]),
    "launch-and-bind": desktopLaunch,
    "release-claim-and-launch": releasingClaim(desktopLaunch),
    "withdraw-delivery-and-launch": withdrawingDelivery(desktopLaunch),
    "prepare-delivery": () => Object.freeze([PREPARE_AGAIN]),
    // 清空之后认下接替的会话（X37）：桌面 id 不变，助手的 `rebind` 按 hook 记录取新会话，`replace` 登记。
    "adopt-session": (input) => Object.freeze([
        helper("rebind", windowArguments(input), "inspect-result"),
        registration("replace", "helper-output"),
    ]),
    // 判断在桌面上不给这三个动作：回到被清空的对话没有量过的办法（请使用者，cleared-holding-work），原地重启由 app
    // 在下一条消息时自己做（持有在做的活的过期窗口请使用者同意归档，stale-holding-work；归档之后它按不在场、能恢复的窗口恢复并继续）。
    "return-to-session": () => NOTHING,
    "return-to-session-quietly": () => NOTHING,
    "restart-in-place": () => NOTHING,
    "wait-for-turn": () => NOTHING,
    continue: desktopContinue,
    none: () => NOTHING,
});
export function renderClaudeCodeDesktopWindowSteps(input) {
    return DESKTOP_STEPS[input.action](input);
}
