import { CLEARED_SESSION_CHAIN_MAXIMUM, clearedSessionRecordKey, } from "./cleared-session-link.js";
import { sessionStartLoadsRuntime } from "./window-session-facts.js";
/** 绑定会话与它沿清空往回的前任（至多 `CLEARED_SESSION_CHAIN_MAXIMUM` 个），绑定会话在首位。 */
export function clearedSessionChainOf(links, sessionId) {
    const chain = [sessionId];
    let current = sessionId;
    for (let step = 0; step < CLEARED_SESSION_CHAIN_MAXIMUM; step += 1) {
        const predecessor = links.predecessorOf(current);
        if (predecessor === null || chain.includes(predecessor))
            break;
        chain.push(predecessor);
        current = predecessor;
    }
    return Object.freeze(chain);
}
/** 链上最后一条带权限模式的记录的取值；没有为 null。 */
function lastPermissionMode(ordered) {
    let last = null;
    for (const record of ordered)
        if (record.permissionMode !== null)
            last = record.permissionMode;
    return last;
}
/**
 * 使用者改的推理强度：最近一次变化发生在一个进程段之内时为最后的取值，否则为 null（交给绑定里带过去的或配置）。
 * 段由装载运行时的 SessionStart 切开；清空与压缩开始的会话在同一个进程里，不切段。
 */
function effortChangedInSegment(ordered) {
    let segment = 0;
    let previous = null;
    let lastChangeInSegment = false;
    for (const record of ordered) {
        if (record.event === "session-start") {
            if (sessionStartLoadsRuntime(record.startSource))
                segment += 1;
            continue;
        }
        const value = record.effort ?? null;
        if (value === null)
            continue;
        if (previous !== null && previous.value !== value) {
            lastChangeInSegment = previous.segment === segment;
        }
        previous = { value, segment };
    }
    return lastChangeInSegment && previous !== null ? previous.value : null;
}
/**
 * 窗口的会话最后有的取值：`records` 是接替链上各会话的记录（次序不限，SessionStart 要在里面：它们切段），
 * `carried` 是绑定里带过去的（`wakeflowWindowCarriedSessionChoices`）。
 */
export function windowSessionChoicesOf(input) {
    const ordered = [...input.records].sort((left, right) => {
        const a = clearedSessionRecordKey(left);
        const b = clearedSessionRecordKey(right);
        return a < b ? -1 : a > b ? 1 : 0;
    });
    return Object.freeze({
        permissionMode: lastPermissionMode(ordered) ?? input.carried.permissionMode,
        effort: effortChangedInSegment(ordered) ?? input.carried.effort,
    });
}
