/**
 * Wakeflow Workspace：窗口的会话改过的取值怎样进入下一次启动（1.4.11，open-items H18、L36；B2 设计与维护者的决定）。
 *
 * 这里只有词汇与两张表的读写，规则在两处：会话最后有什么、是不是使用者的，由 `application/observation` 的
 * `window-session-choices` 从 hook 记录与绑定里带过去的取值算出；拿它与配置一起定下这一次用什么，由宿主的解析器
 * （`WakeflowHost.resolveLaunchValues`）按宿主自己的取值次序与集合定。端点把同一份结果交给启动参数、这种传输的
 * 步骤与 inspect 结果的 `launchValues`，登记与换绑把带上的取值写进绑定取值表。放在 workspace 根上：窗口运行时的
 * 启动说明与宿主运行时的传输端口都用它，两个切片在同一层级、互不引用。
 */
/**
 * Wakeflow 带过去的会话取值在绑定 `launch.values` 那张开放取值表里的名字（B1）：登记与换绑时会话的取值被带上了
 * （`source: session`）才写，用的是配置的取值时不写。执行摘要只覆盖配置的取值，status 的逐项比较不看这两个名字；
 * 1.4.10 的服务照常读得了带着它们的绑定（取值表本来就开放）。
 */
export const WAKEFLOW_WINDOW_CARRIED_SESSION_VALUE_NAMES = Object.freeze({
    permissionMode: "sessionPermissionMode",
    effort: "sessionEffort",
});
const CARRIED_NAMES = new Set(Object.values(WAKEFLOW_WINDOW_CARRIED_SESSION_VALUE_NAMES));
/** 绑定取值表里的这个名字是不是带过去的会话取值（不是配置的启动取值）。 */
export function isWakeflowWindowCarriedSessionValueName(name) {
    return CARRIED_NAMES.has(name);
}
/** 绑定里带过去的会话取值；1.4.10 及更早写下的绑定没有这两个名字，没有 `launch` 的绑定也是两个 null。 */
export function wakeflowWindowCarriedSessionChoices(values) {
    const names = WAKEFLOW_WINDOW_CARRIED_SESSION_VALUE_NAMES;
    return Object.freeze({
        permissionMode: values?.[names.permissionMode] ?? null,
        effort: values?.[names.effort] ?? null,
    });
}
/**
 * 这个绑定的会话启动时传给宿主的推理强度（1.4.13 第 S 批，open-items H22、H20 ③）：登记与换绑写下的正是启动参数用的
 * 那份解析——带上的会话取值在 `sessionEffort`，否则用的就是配置的 `effort`（名字与会话取值同名即同一设置）。没有
 * `launch` 的绑定、不记强度的宿主为 null：不知道传了什么。
 */
export function wakeflowWindowPassedEffort(values) {
    return values?.[WAKEFLOW_WINDOW_CARRIED_SESSION_VALUE_NAMES.effort] ?? values?.effort ?? null;
}
/** 这一次解析里被带上的会话取值，写进绑定取值表的那几项：只有 `source: session` 的。 */
export function wakeflowWindowCarriedSessionValues(resolved) {
    const carried = {};
    if (resolved === null)
        return Object.freeze(carried);
    for (const [field, name] of Object.entries(WAKEFLOW_WINDOW_CARRIED_SESSION_VALUE_NAMES)) {
        const value = resolved[field];
        if (value?.source === "session" && value.used !== null)
            carried[name] = value.used;
    }
    return Object.freeze(carried);
}
