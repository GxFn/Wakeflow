import { fail } from "../../kernel/error.js";
/**
 * 宿主给清空的标签：SessionEnd 的 `reason` 与 SessionStart 的 `source` 都是它。端点的 release-claim 也读它：
 * 清空结束的是会话，不是窗口，不算"持有者已结束"（使用者裁决 2026-12-01 第 4 条，登记簿 Y25）。
 */
export const CLEARED_SESSION_LABEL = "clear";
/** 运行时身份沿清空链往回找的最大步数：每一步是同一个进程里的一次清空。 */
export const CLEARED_SESSION_CHAIN_MAXIMUM = 8;
/**
 * 记录的先后：时刻、事件名、记录标识按字典序比。内核的时刻固定是毫秒精度的 ISO 形，字典序就是时间序；
 * 文件名 `<紧凑时刻>-<事件>-<标识>.json` 的次序与它一致，助手按同样的三项比。
 */
export function clearedSessionRecordKey(record) {
    return `${record.recordedAt}-${record.event}-${record.recordId}`;
}
function later(current, candidate) {
    return current === undefined || current.key <= candidate.key;
}
function keepLatest(map, key, mark) {
    return later(map.get(key), mark);
}
function addProcessStart(state, hostProcessId, mark, record) {
    const current = state.latestStartByProcess.get(hostProcessId);
    if (current === undefined && state.latestStartByProcess.size >= state.maximum) {
        // 与会话聚合同一个上限、同一个失败：聚合放不下时宁可读不出，也不悄悄少算一个进程。
        fail("io-failure", "observation-session-limit", "$observations");
    }
    if (later(current, mark)) {
        state.latestStartByProcess.set(hostProcessId, {
            ...mark,
            sessionId: record.sessionId,
            startSource: record.startSource,
        });
    }
}
function addRecord(state, record) {
    const mark = { key: clearedSessionRecordKey(record), recordedAt: record.recordedAt };
    const { sessionId, hostProcessId } = record;
    if (keepLatest(state.latestBySession, sessionId, mark)) {
        state.latestBySession.set(sessionId, {
            ...mark,
            event: record.event,
            endReason: record.endReason,
            hostProcessId,
        });
    }
    if (record.event === "session-start" && hostProcessId !== null) {
        addProcessStart(state, hostProcessId, mark, record);
    }
    if (record.event === "session-start" &&
        record.startSource === CLEARED_SESSION_LABEL &&
        keepLatest(state.latestClearStartBySession, sessionId, mark)) {
        state.latestClearStartBySession.set(sessionId, { ...mark, hostProcessId });
    }
    if (record.event === "session-end" &&
        record.endReason === CLEARED_SESSION_LABEL &&
        keepLatest(state.latestClearEndBySession, sessionId, mark)) {
        state.latestClearEndBySession.set(sessionId, { ...mark, hostProcessId });
    }
}
function indexOf(state) {
    const clearEndsByProcess = new Map();
    for (const [sessionId, end] of state.latestClearEndBySession) {
        if (end.hostProcessId === null)
            continue;
        const ends = clearEndsByProcess.get(end.hostProcessId) ?? [];
        ends.push({ key: end.key, recordedAt: end.recordedAt, sessionId });
        clearEndsByProcess.set(end.hostProcessId, ends);
    }
    return { state, clearEndsByProcess };
}
/** 会话最近的一条记录是以清空结束、带进程号的 session-end 时返回它，否则 null。 */
function clearedEnd(state, sessionId) {
    const ended = state.latestBySession.get(sessionId);
    if (ended === undefined || ended.event !== "session-end")
        return null;
    if (ended.endReason !== CLEARED_SESSION_LABEL || ended.hostProcessId === null)
        return null;
    return { ...ended, hostProcessId: ended.hostProcessId };
}
/**
 * 从 `from` 沿清空链往回走到 `target`：走得到时是走过的会话（`from` 在首位、`target` 在末位），走不到为 null。不设
 * 步数上限（1.4.11 B6 的评审 S1）：观察器为每个会话写结束之后，每清空一次链就长一步，八步的上限会让一个窗口里九次
 * 没认下的清空丢掉接续。正常的记录里每一步都严格往前（前一个会话的清空结束早于这一个的清空开始），走得到头；异常
 * 的记录（同一个会话在不同时候被清空开始与结束）可能绕回来，所以走过的会话不再走第二次——走的步数因此不超过会话
 * 数，会话数本身由聚合的上限管着。接续的判断与完成记录的读取（`cleared-session-chain-read`，1.4.12 E1a）都走它。
 */
export function clearChainBackTo(predecessorOf, from, target) {
    const path = [from];
    const visited = new Set(path);
    let current = from;
    for (;;) {
        const predecessor = predecessorOf(current);
        if (predecessor === null || visited.has(predecessor))
            return null;
        path.push(predecessor);
        if (predecessor === target)
            return Object.freeze(path);
        visited.add(predecessor);
        current = predecessor;
    }
}
/** 从 `from` 沿清空链往回走不走得到 `target`（tmux 与桌面助手的 `clearChainReaches` 是同一条）。 */
function clearChainReaches(predecessorOf, from, target) {
    return clearChainBackTo(predecessorOf, from, target) !== null;
}
function successorIn(index, sessionId, boundSessionIds) {
    const ended = clearedEnd(index.state, sessionId);
    if (ended === null)
        return null;
    const started = index.state.latestStartByProcess.get(ended.hostProcessId);
    if (started === undefined || !(started.recordedAt > ended.recordedAt))
        return null;
    const successor = started.sessionId;
    if (successor === sessionId || boundSessionIds.has(successor))
        return null;
    const cleared = index.state.latestClearStartBySession.get(successor);
    const clearedHere = cleared !== undefined &&
        cleared.hostProcessId === ended.hostProcessId &&
        cleared.recordedAt > ended.recordedAt;
    return clearedHere &&
        clearChainReaches((current) => predecessorIn(index, current), successor, sessionId)
        ? successor
        : null;
}
function predecessorIn(index, sessionId) {
    const cleared = index.state.latestClearStartBySession.get(sessionId);
    if (cleared === undefined || cleared.hostProcessId === null)
        return null;
    const earlier = (index.clearEndsByProcess.get(cleared.hostProcessId) ?? []).filter((end) => end.sessionId !== sessionId && end.recordedAt < cleared.recordedAt);
    let best = null;
    for (const end of earlier)
        if (best === null || end.key > best.key)
            best = end;
    return best?.sessionId ?? null;
}
function runtimeSessionIn(index, sessionId, loadsRuntime) {
    let current = sessionId;
    for (let step = 0; step <= CLEARED_SESSION_CHAIN_MAXIMUM; step += 1) {
        if (loadsRuntime(current))
            return current;
        const predecessor = predecessorIn(index, current);
        if (predecessor === null)
            return null;
        current = predecessor;
    }
    return null;
}
export function createClearedSessionLinkBuilder(maximum) {
    const state = {
        maximum,
        latestBySession: new Map(),
        latestStartByProcess: new Map(),
        latestClearStartBySession: new Map(),
        latestClearEndBySession: new Map(),
    };
    return Object.freeze({
        add: (record) => addRecord(state, record),
        build: () => {
            const index = indexOf(state);
            return Object.freeze({
                successorOf: (sessionId, boundSessionIds) => successorIn(index, sessionId, boundSessionIds),
                predecessorOf: (sessionId) => predecessorIn(index, sessionId),
                runtimeSessionOf: (sessionId, loadsRuntime) => runtimeSessionIn(index, sessionId, loadsRuntime),
                sessionInProcess: (hostProcessId) => {
                    const started = state.latestStartByProcess.get(hostProcessId);
                    return started === undefined
                        ? null
                        : Object.freeze({ sessionId: started.sessionId, startSource: started.startSource });
                },
            });
        },
    });
}
/** 读不出 hook 通道时的链接：什么都连不上。 */
export const NO_CLEARED_SESSION_LINKS = createClearedSessionLinkBuilder(0).build();
