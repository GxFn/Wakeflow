import { fail } from "../../kernel/error.js";
import { CLEARED_SESSION_LABEL, clearedSessionRecordKey, createClearedSessionLinkBuilder, NO_CLEARED_SESSION_LINKS, } from "./cleared-session-link.js";
/**
 * 在同一个宿主进程里继续会话的 SessionStart 来源：不重新装载运行时。别的词（含今后的新词）与缺省都算启动。
 * `resume` 与 `fork` 也覆盖会话内的 `/resume`、`/branch` 一类切换，这里假定它们重新装载了运行时——宿主文档
 * 没有写会话内的切换是否重启插件的 MCP 服务。对复制安装的插件无害（hook 仍指向旧版本的目录，摘要与旧服务一致）；
 * 就地装载的插件在重建之后被这样切换时，可能把仍跑旧制品的会话判为当前。
 */
const IN_PROCESS_START_SOURCES = Object.freeze([
    CLEARED_SESSION_LABEL,
    "compact",
]);
/** 一个新的宿主进程开始会话时的来源：同一个进程号上的这种开始是进程号被另一个进程用了，不是切换。 */
const NEW_PROCESS_START_SOURCE = "startup";
/** 这条 SessionStart 是不是一个宿主进程在这一刻装载了运行时（一个进程段的开始）；会话的推理强度也按它分段。 */
export function sessionStartLoadsRuntime(startSource) {
    return startSource === null || !IN_PROCESS_START_SOURCES.includes(startSource);
}
/** 这条 SessionStart 是不是一个新的宿主进程起了一个新会话（`startup`）：不是恢复、清空或压缩，也不是缺省。 */
export function sessionStartIsNewProcess(startSource) {
    return startSource === NEW_PROCESS_START_SOURCE;
}
/** Claude Code 空闲提示的通知类型：窗口没有在等人（I14）。 */
const IDLE_PROMPT_NOTIFICATION = "idle_prompt";
const NO_ATTENTION = Object.freeze({
    status: "none",
    notificationType: null,
    recordedAt: null,
});
function attentionOfRecord(record) {
    const notificationType = record.notificationType ?? null;
    if (record.event !== "notification" || notificationType === IDLE_PROMPT_NOTIFICATION) {
        return NO_ATTENTION;
    }
    return Object.freeze({ status: "needed", notificationType, recordedAt: record.recordedAt });
}
function noteLatest(state, record, key) {
    const previous = state.latestRecord.get(record.sessionId);
    if (previous === undefined || previous.key <= key) {
        state.latestRecord.set(record.sessionId, { key, attention: attentionOfRecord(record) });
    }
}
function noteSession(state, sessionId) {
    if (state.sessions.has(sessionId))
        return;
    if (state.sessions.size >= state.maximum) {
        fail("io-failure", "observation-session-limit", "$observations");
    }
    state.sessions.add(sessionId);
}
function noteStart(state, record, key) {
    const previous = state.latestStart.get(record.sessionId);
    if (previous === undefined || previous.key <= key) {
        state.latestStart.set(record.sessionId, { key, hostProcessId: record.hostProcessId });
    }
    if (!sessionStartLoadsRuntime(record.startSource))
        return;
    const runtime = state.runtimeStart.get(record.sessionId);
    if (runtime === undefined || runtime.key <= key) {
        state.runtimeStart.set(record.sessionId, {
            key,
            runtime: Object.freeze({
                manifestDigest: record.artifactManifestDigest,
                version: record.artifactVersion,
            }),
        });
    }
}
function noteEnd(state, record, key) {
    const previous = state.latestEnd.get(record.sessionId);
    if (previous === undefined || previous.key <= key) {
        state.latestEnd.set(record.sessionId, {
            key,
            cleared: record.endReason === CLEARED_SESSION_LABEL,
        });
    }
}
function addRecord(state, record) {
    noteSession(state, record.sessionId);
    const key = clearedSessionRecordKey(record);
    noteLatest(state, record, key);
    if (record.event === "session-start")
        noteStart(state, record, key);
    else if (record.event === "session-end")
        noteEnd(state, record, key);
    else if (record.event === "user-prompt-submit")
        state.conversed.add(record.sessionId);
}
function endedIn(state, sessionId) {
    const end = state.latestEnd.get(sessionId);
    if (end === undefined)
        return null;
    const start = state.latestStart.get(sessionId);
    if (start !== undefined && start.key > end.key)
        return null;
    return end.cleared ? "clear" : "other";
}
function movedOnIn(state, links, sessionId, boundSessionIds) {
    const hostProcessId = state.latestStart.get(sessionId)?.hostProcessId ?? null;
    if (hostProcessId === null)
        return null;
    const running = links.sessionInProcess(hostProcessId);
    if (running === null || running.sessionId === sessionId)
        return null;
    if (boundSessionIds.has(running.sessionId))
        return null;
    if (running.startSource === null || running.startSource === NEW_PROCESS_START_SOURCE)
        return null;
    // 那个会话已经结束（使用者退出了它、关掉了窗格）：进程没有在跑它，"换成了别的对话"不再成立（1.4.11 评审；
    // 没有绑定的会话的结束记录由观察器照写，整版评审 M1）。
    if (endedIn(state, running.sessionId) !== null)
        return null;
    return running;
}
export function createWindowSessionFactsBuilder(maximum) {
    const state = {
        maximum,
        sessions: new Set(),
        latestStart: new Map(),
        latestEnd: new Map(),
        runtimeStart: new Map(),
        conversed: new Set(),
        latestRecord: new Map(),
    };
    const links = createClearedSessionLinkBuilder(maximum);
    return Object.freeze({
        add: (record) => {
            addRecord(state, record);
            links.add(record);
        },
        build: () => {
            const built = links.build();
            const loadsRuntime = (sessionId) => state.runtimeStart.has(sessionId);
            return Object.freeze({
                links: built,
                endedBy: (sessionId) => endedIn(state, sessionId),
                conversed: (sessionId) => state.conversed.has(sessionId),
                attentionOf: (sessionId) => state.latestRecord.get(sessionId)?.attention ?? null,
                runtimeOf: (sessionId) => {
                    const runtimeSession = built.runtimeSessionOf(sessionId, loadsRuntime);
                    return runtimeSession === null
                        ? null
                        : (state.runtimeStart.get(runtimeSession)?.runtime ?? null);
                },
                continuesInProcess: (sessionId) => !loadsRuntime(sessionId),
                movedOnFrom: (sessionId, boundSessionIds) => movedOnIn(state, built, sessionId, boundSessionIds),
            });
        },
    });
}
/** 读不出 hook 通道时的事实：没有会话结束、没有对话、没有启动记录、什么都连不上。 */
export const NO_WINDOW_SESSION_FACTS = Object.freeze({
    links: NO_CLEARED_SESSION_LINKS,
    endedBy: () => null,
    conversed: () => false,
    attentionOf: () => null,
    runtimeOf: () => null,
    continuesInProcess: () => false,
    movedOnFrom: () => null,
});
