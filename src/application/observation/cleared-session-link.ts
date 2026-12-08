import { fail } from "../../kernel/error.js";
import type { HostHookEvent } from "../../kernel/hook-observations.js";

/**
 * Wakeflow Application / Observation：清空过的会话怎样接回它的窗口（open-items Y22）。
 *
 * 用户在一个已绑定的窗口里输入 `/clear`，宿主在同一个进程里结束旧会话、开始一个标识不同的新会话；绑定仍指着旧的
 * 标识，观察器只为已绑定的会话写提示与停止记录，于是发往这个窗口的投递再也证明不了落地。两条 hook 记录把前后两个
 * 会话连起来：旧会话的 `session-end` 带着 `endReason: "clear"`，新会话的 `session-start` 带着 `startSource: "clear"`，
 * 两条都带写记录的观察器的父进程号，也就是宿主进程（`hostProcessId`）。规则只有一条，没有目录或时间的推测：
 *
 * - 绑定会话 A 最近的一条记录是 `endReason: "clear"` 的 `session-end`，带进程号 P；
 * - 进程 P 在那之后最近的一条 `session-start` 属于会话 S，S 没有绑在任何窗口上；
 * - S 是在进程 P 里、在那之后由清空开始的（它最近的一条 `startSource: "clear"` 的 `session-start` 带 P）；
 * - 从 S 沿清空链往回走（下面的 `predecessorOf`，不设步数上限，`clearChainReaches`）走得到 A（1.4.11 整版评审
 *   S2）：A 被清空之后又 `/resume` 了别的对话、在那段对话里再 `/clear`，最近的开始是那段对话的接续，不是 A 的。
 *
 * 那么 S 就是 A 的接续。清空了不止一次时，进程 P 最近的那一次开始就是接续；之后在同一个进程里切到了别的会话
 * （`/resume` 另一个会话），最近的开始不是由清空来的，就没有链接。任一条记录没有进程号（早于本字段的记录、
 * 不报它的宿主）也没有链接，今天的路照旧。tmux 助手的 `rebind` 在 `assets/shared/cleared-session.mjs` 里按同一条
 * 规则从记录里挑接续，测试用同一组记录钉住两边。
 *
 * 反方向（`predecessorOf`）：由清空开始的会话之前、同一个进程里以清空结束的那个会话。运行时身份沿它往回找（由清空
 * 开始的会话没有自己的进程启动记录，它的运行时就是前一个会话的），接续要求走得到绑定的会话，换了对话的判断也沿它
 * 走（`window-facts` 的 `switchedByRecords`）。运行时身份的查找有 `CLEARED_SESSION_CHAIN_MAXIMUM` 步的上限（超过时说
 * 不出，窗口读作 unverified，偏向安全一侧）；接续与换了对话的两处不设步数上限，只是走过的会话不再走第二次（B6 的
 * 评审 S1：每清空一次链长一步）。观察器从 1.4.11 起为每个会话写结束记录，绑定没绑定都写（整版评审 M1），所以没有
 * 绑定的会话以清空结束也连得上。
 *
 * 聚合只按会话与进程各留一条，内存与会话数同阶；进程数超过与会话聚合同一个上限时与会话一样以
 * `observation-session-limit` 失败。纯数据，没有 I/O。
 */

/** 链接只读一条 hook 记录里的这几项；内核的 `HostHookObservation` 按结构就是它。 */
export interface ClearedSessionRecordFacts {
  readonly sessionId: string;
  readonly event: HostHookEvent;
  readonly recordedAt: string;
  readonly recordId: string;
  readonly startSource: string | null;
  readonly endReason: string | null;
  readonly hostProcessId: number | null;
}

/**
 * 宿主给清空的标签：SessionEnd 的 `reason` 与 SessionStart 的 `source` 都是它。端点的 release-claim 也读它：
 * 清空结束的是会话，不是窗口，不算"持有者已结束"（使用者裁决 2026-12-01 第 4 条，登记簿 Y25）。
 */
export const CLEARED_SESSION_LABEL = "clear";

/** 运行时身份沿清空链往回找的最大步数：每一步是同一个进程里的一次清空。 */
export const CLEARED_SESSION_CHAIN_MAXIMUM = 8;

export interface ClearedSessionLinks {
  /** 绑定会话被清空之后，同一个宿主进程里接着它的那个会话；没有链接为 null。 */
  readonly successorOf: (sessionId: string, boundSessionIds: ReadonlySet<string>) => string | null;
  /** 一个由清空开始的会话之前、在同一个进程里以清空结束的那个会话；没有为 null。 */
  readonly predecessorOf: (sessionId: string) => string | null;
  /**
   * 会话的运行时身份取哪个会话的进程启动记录：自己有就是自己，否则沿清空链往回、取第一个有的；都没有为 null。
   */
  readonly runtimeSessionOf: (
    sessionId: string,
    loadsRuntime: (sessionId: string) => boolean,
  ) => string | null;
  /**
   * 宿主进程现在跑的会话，不论起因（1.4.10）：带这个进程号的最近一条 `session-start` 的会话与它的来源；`successorOf`
   * 读的就是它。来源是清空以外的（`/resume`）说明进程换了一段对话。没有为 null。
   */
  readonly sessionInProcess: (hostProcessId: number) => Readonly<ProcessSession> | null;
}

/** 一个宿主进程最近一次开始的会话。 */
export interface ProcessSession {
  readonly sessionId: string;
  readonly startSource: string | null;
}

export interface ClearedSessionLinkBuilder {
  readonly add: (record: Readonly<ClearedSessionRecordFacts>) => void;
  readonly build: () => Readonly<ClearedSessionLinks>;
}

interface Mark {
  readonly key: string;
  readonly recordedAt: string;
}

interface LatestMark extends Mark {
  readonly event: HostHookEvent;
  readonly endReason: string | null;
  readonly hostProcessId: number | null;
}

interface SessionMark extends Mark {
  readonly sessionId: string;
}

interface StartMark extends SessionMark {
  readonly startSource: string | null;
}

interface ProcessMark extends Mark {
  readonly hostProcessId: number | null;
}

/**
 * 记录的先后：时刻、事件名、记录标识按字典序比。内核的时刻固定是毫秒精度的 ISO 形，字典序就是时间序；
 * 文件名 `<紧凑时刻>-<事件>-<标识>.json` 的次序与它一致，助手按同样的三项比。
 */
export function clearedSessionRecordKey(
  record: Readonly<Pick<ClearedSessionRecordFacts, "recordedAt" | "event" | "recordId">>,
): string {
  return `${record.recordedAt}-${record.event}-${record.recordId}`;
}

function later(current: Mark | undefined, candidate: Mark): boolean {
  return current === undefined || current.key <= candidate.key;
}

/** 聚合：按会话与进程各留一条，内存与会话数同阶。 */
interface LinkState {
  readonly maximum: number;
  readonly latestBySession: Map<string, LatestMark>;
  readonly latestStartByProcess: Map<number, StartMark>;
  readonly latestClearStartBySession: Map<string, ProcessMark>;
  readonly latestClearEndBySession: Map<string, ProcessMark>;
}

/** 链接读取时的索引：每个进程里以清空结束的会话（各取最近的一条结束）。 */
interface LinkIndex {
  readonly state: LinkState;
  readonly clearEndsByProcess: ReadonlyMap<number, readonly SessionMark[]>;
}

function keepLatest<K>(map: Map<K, Mark>, key: K, mark: Mark): boolean {
  return later(map.get(key), mark);
}

function addProcessStart(
  state: LinkState,
  hostProcessId: number,
  mark: Mark,
  record: Readonly<Pick<ClearedSessionRecordFacts, "sessionId" | "startSource">>,
): void {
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

function addRecord(state: LinkState, record: Readonly<ClearedSessionRecordFacts>): void {
  const mark: Mark = { key: clearedSessionRecordKey(record), recordedAt: record.recordedAt };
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
  if (
    record.event === "session-start" &&
    record.startSource === CLEARED_SESSION_LABEL &&
    keepLatest(state.latestClearStartBySession, sessionId, mark)
  ) {
    state.latestClearStartBySession.set(sessionId, { ...mark, hostProcessId });
  }
  if (
    record.event === "session-end" &&
    record.endReason === CLEARED_SESSION_LABEL &&
    keepLatest(state.latestClearEndBySession, sessionId, mark)
  ) {
    state.latestClearEndBySession.set(sessionId, { ...mark, hostProcessId });
  }
}

function indexOf(state: LinkState): LinkIndex {
  const clearEndsByProcess = new Map<number, SessionMark[]>();
  for (const [sessionId, end] of state.latestClearEndBySession) {
    if (end.hostProcessId === null) continue;
    const ends = clearEndsByProcess.get(end.hostProcessId) ?? [];
    ends.push({ key: end.key, recordedAt: end.recordedAt, sessionId });
    clearEndsByProcess.set(end.hostProcessId, ends);
  }
  return { state, clearEndsByProcess };
}

/** 会话最近的一条记录是以清空结束、带进程号的 session-end 时返回它，否则 null。 */
function clearedEnd(state: LinkState, sessionId: string): (LatestMark & ProcessIdMark) | null {
  const ended = state.latestBySession.get(sessionId);
  if (ended === undefined || ended.event !== "session-end") return null;
  if (ended.endReason !== CLEARED_SESSION_LABEL || ended.hostProcessId === null) return null;
  return { ...ended, hostProcessId: ended.hostProcessId };
}

interface ProcessIdMark {
  readonly hostProcessId: number;
}

/**
 * 从 `from` 沿清空链往回走到 `target`：走得到时是走过的会话（`from` 在首位、`target` 在末位），走不到为 null。不设
 * 步数上限（1.4.11 B6 的评审 S1）：观察器为每个会话写结束之后，每清空一次链就长一步，八步的上限会让一个窗口里九次
 * 没认下的清空丢掉接续。正常的记录里每一步都严格往前（前一个会话的清空结束早于这一个的清空开始），走得到头；异常
 * 的记录（同一个会话在不同时候被清空开始与结束）可能绕回来，所以走过的会话不再走第二次——走的步数因此不超过会话
 * 数，会话数本身由聚合的上限管着。接续的判断与完成记录的读取（`cleared-session-chain-read`，1.4.12 E1a）都走它。
 */
export function clearChainBackTo(
  predecessorOf: (sessionId: string) => string | null,
  from: string,
  target: string,
): readonly string[] | null {
  const path = [from];
  const visited = new Set<string>(path);
  let current = from;
  for (;;) {
    const predecessor = predecessorOf(current);
    if (predecessor === null || visited.has(predecessor)) return null;
    path.push(predecessor);
    if (predecessor === target) return Object.freeze(path);
    visited.add(predecessor);
    current = predecessor;
  }
}

/** 从 `from` 沿清空链往回走不走得到 `target`（tmux 与桌面助手的 `clearChainReaches` 是同一条）。 */
function clearChainReaches(
  predecessorOf: (sessionId: string) => string | null,
  from: string,
  target: string,
): boolean {
  return clearChainBackTo(predecessorOf, from, target) !== null;
}

function successorIn(
  index: LinkIndex,
  sessionId: string,
  boundSessionIds: ReadonlySet<string>,
): string | null {
  const ended = clearedEnd(index.state, sessionId);
  if (ended === null) return null;
  const started = index.state.latestStartByProcess.get(ended.hostProcessId);
  if (started === undefined || !(started.recordedAt > ended.recordedAt)) return null;
  const successor = started.sessionId;
  if (successor === sessionId || boundSessionIds.has(successor)) return null;
  const cleared = index.state.latestClearStartBySession.get(successor);
  const clearedHere =
    cleared !== undefined &&
    cleared.hostProcessId === ended.hostProcessId &&
    cleared.recordedAt > ended.recordedAt;
  return clearedHere &&
    clearChainReaches((current) => predecessorIn(index, current), successor, sessionId)
    ? successor
    : null;
}

function predecessorIn(index: LinkIndex, sessionId: string): string | null {
  const cleared = index.state.latestClearStartBySession.get(sessionId);
  if (cleared === undefined || cleared.hostProcessId === null) return null;
  const earlier = (index.clearEndsByProcess.get(cleared.hostProcessId) ?? []).filter(
    (end) => end.sessionId !== sessionId && end.recordedAt < cleared.recordedAt,
  );
  let best: SessionMark | null = null;
  for (const end of earlier) if (best === null || end.key > best.key) best = end;
  return best?.sessionId ?? null;
}

function runtimeSessionIn(
  index: LinkIndex,
  sessionId: string,
  loadsRuntime: (sessionId: string) => boolean,
): string | null {
  let current = sessionId;
  for (let step = 0; step <= CLEARED_SESSION_CHAIN_MAXIMUM; step += 1) {
    if (loadsRuntime(current)) return current;
    const predecessor = predecessorIn(index, current);
    if (predecessor === null) return null;
    current = predecessor;
  }
  return null;
}

export function createClearedSessionLinkBuilder(maximum: number): ClearedSessionLinkBuilder {
  const state: LinkState = {
    maximum,
    latestBySession: new Map(),
    latestStartByProcess: new Map(),
    latestClearStartBySession: new Map(),
    latestClearEndBySession: new Map(),
  };
  return Object.freeze({
    add: (record: Readonly<ClearedSessionRecordFacts>) => addRecord(state, record),
    build: (): Readonly<ClearedSessionLinks> => {
      const index = indexOf(state);
      return Object.freeze({
        successorOf: (sessionId: string, boundSessionIds: ReadonlySet<string>) =>
          successorIn(index, sessionId, boundSessionIds),
        predecessorOf: (sessionId: string) => predecessorIn(index, sessionId),
        runtimeSessionOf: (sessionId: string, loadsRuntime: (sessionId: string) => boolean) =>
          runtimeSessionIn(index, sessionId, loadsRuntime),
        sessionInProcess: (hostProcessId: number) => {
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
export const NO_CLEARED_SESSION_LINKS: Readonly<ClearedSessionLinks> =
  createClearedSessionLinkBuilder(0).build();
