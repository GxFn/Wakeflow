import { CLEARED_SESSION_CHAIN_MAXIMUM, clearedSessionRecordKey, } from "./cleared-session-link.js";
import { sessionStartIsNewProcess, sessionStartLoadsRuntime } from "./window-session-facts.js";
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
/** 绑定会话自己新启动（`startup`）的第一条 SessionStart 与这次启动传的强度；不知道传了什么或没有这一条为 null。 */
function launchStartOf(ordered, launched) {
    if (launched === null)
        return null;
    const record = ordered.find((entry) => entry.event === "session-start" &&
        entry.sessionId === launched.sessionId &&
        sessionStartIsNewProcess(entry.startSource));
    return record === undefined ? null : { record, effort: launched.effort };
}
/**
 * 按次序列出带强度的报告。段由装载运行时的 SessionStart 切开；清空与压缩开始的会话在同一个进程里，不切段。绑定
 * 会话自己来源为 `startup` 的那一条 SessionStart 开出的段以这次启动传的强度为起点（1.4.13 第 S 批），只给那一段
 * 第一条带强度的报告；那一段里没有带强度的 Stop，起点就作废。
 */
function effortReportsOf(ordered, launched) {
    const start = launchStartOf(ordered, launched);
    const reports = [];
    let segment = 0;
    let baseline = null;
    for (const record of ordered) {
        const value = record.effort ?? null;
        if (record.event === "session-start") {
            if (!sessionStartLoadsRuntime(record.startSource))
                continue;
            segment += 1;
            baseline = record === start?.record ? start.effort : null;
        }
        else if (value !== null) {
            reports.push({ value, segment, baseline });
            baseline = null;
        }
    }
    return reports;
}
/**
 * 使用者改的推理强度：最近一次变化发生在一个进程段之内时为最后的取值，否则为 null（交给绑定里带过去的或配置）。
 * 一段的第一条报告与那一段的起点不同，就是段内的变化；没有起点或与起点相同，就照两次报告之差的规则。
 */
function effortChangedInSegment(ordered, launched) {
    let previous = null;
    let lastChangeInSegment = false;
    for (const report of effortReportsOf(ordered, launched)) {
        if (report.baseline !== null && report.baseline !== report.value) {
            lastChangeInSegment = true;
        }
        else if (previous !== null && previous.value !== report.value) {
            lastChangeInSegment = previous.segment === report.segment;
        }
        previous = report;
    }
    return lastChangeInSegment && previous !== null ? previous.value : null;
}
/**
 * 窗口的会话最后有的取值：`records` 是接替链上各会话的记录（次序不限，SessionStart 要在里面：它们切段），
 * `carried` 是绑定里带过去的（`wakeflowWindowCarriedSessionChoices`），`launched` 是绑定会话与这次启动传的强度
 * （`wakeflowWindowPassedEffort`）；不知道传了什么为 null。
 */
export function windowSessionChoicesOf(input) {
    const ordered = [...input.records].sort((left, right) => {
        const a = clearedSessionRecordKey(left);
        const b = clearedSessionRecordKey(right);
        return a < b ? -1 : a > b ? 1 : 0;
    });
    return Object.freeze({
        permissionMode: lastPermissionMode(ordered) ?? input.carried.permissionMode,
        effort: effortChangedInSegment(ordered, input.launched) ?? input.carried.effort,
    });
}
