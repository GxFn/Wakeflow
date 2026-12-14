import type { Sha256Digest } from "../../foundation/crypto/sha256.js";
import { fail } from "../../kernel/error.js";
import {
  CLEARED_SESSION_LABEL,
  type ClearedSessionLinks,
  type ClearedSessionRecordFacts,
  clearedSessionRecordKey,
  createClearedSessionLinkBuilder,
  NO_CLEARED_SESSION_LINKS,
  type ProcessSession,
} from "./cleared-session-link.js";

/**
 * Wakeflow Application / Observation：一个会话的窗口事实，每一项只有一处定义（1.4.10 设计 4.2；挑错 F2、F6）。
 *
 * 此前 status 与登记工具各自从 hook 记录推这些事实，规则还不一样（status 只看每个会话最新的一条记录，端点按
 * 会话比最新的开始与结束）。这里把规则写成一处，两个调用方各自加载记录（status 扫一遍、端点按事件查询），喂给
 * 同一个聚合：
 *
 * - **结束了没有**（open-items W4）：会话最新的 `session-end` 晚于它最新的 `session-start` 才算结束——`--resume`
 *   让同一个会话再开始，之前的结束就不算了；那条结束带清空原因时是"被清空"（`/clear`，登记簿 Y25）。记录的先后按
 *   时刻、事件名、记录标识比（`clearedSessionRecordKey`）：同一毫秒里开始排在结束之后，与端点此前按毫秒比、相等
 *   算没结束的结果相同。
 * - **对话过没有**（open-items W41）：保留期里有过 `user-prompt-submit` 记录。宿主不能 `--resume` 一个从未对话过
 *   的会话。
 * - **宿主在等使用者**（open-items A7、I14；1.4.10 起窗口判断也读它）：会话最近一条记录是空闲提示以外的 Notification。
 *   status 的 `attention` 与判断的"等着使用者"都取它。
 * - **会话在哪份制品下启动**（open-items B14，规则不变）：只认"进程启动"的那条 `session-start`——`clear` 与
 *   `compact` 是同一个宿主进程里的继续，服务没有重新装载；由清空开始、自己没有进程启动记录的会话沿清空链取同一个
 *   进程里清空前那个会话的（Y22）。
 * - **清空之后的接续**：`cleared-session-link.ts` 的 `successorOf`，规则与 tmux 助手共用一组记录向量，不在这里改。
 * - **会话所在的进程后来跑了谁**：会话最近一次开始的进程号，以及那个进程最近一次开始的会话（`sessionInProcess`）。
 *   换成别的、没有绑定的会话，而且那次开始不是一个新进程（来源不是 `startup`、也不是没有来源）时，叫"进程接着跑了
 *   别的会话"：清空（来源 `clear`）或会话内的 `/resume`。来源是 `startup` 的开始是另一个进程用了同一个进程号。
 *   接着跑的那个会话已经结束时也不算（1.4.11）：进程没有在跑它，窗口按绑定会话自己的记录判断（不在场或照旧）。
 *   那个会话没有绑定，它的结束记录从 1.4.11 起才写（观察器为每个会话写起止，整版评审 M1）；窗格被杀、宿主没来得及
 *   触发 SessionEnd 时仍没有结束记录（没有量过），那时只有带观察的查看说得出（open-items L37）。
 *
 * 纯数据，没有 I/O。聚合按会话与进程各留一条，会话数超过上限时以 `observation-session-limit` 失败（与链接的
 * 进程上限同一个失败）。
 */

/** 记录里的这几项：内核的 `HostHookObservation` 按结构就是它。 */
export interface WindowSessionRecordFacts extends ClearedSessionRecordFacts {
  readonly artifactManifestDigest: Sha256Digest | null;
  readonly artifactVersion: string | null;
  /** Notification 记录的类型（A7）；别的事件为 null。记录里没有这一项的调用方（测试）可以不给。 */
  readonly notificationType?: string | null;
}

/**
 * 宿主是不是在等使用者（open-items A7，§13.167；I14）：会话最近一条记录是 Notification（等待权限、登录或用量提示）时
 * 为 needed 并带类型与时刻；`idle_prompt` 只是空闲一分钟的通知、没有在等任何人，算 none；之后任何一条记录都把它
 * 清成 none。它只说宿主在等人，不说窗口的 MCP 或指令状态。
 */
export type WindowSessionAttention =
  | Readonly<{ status: "needed"; notificationType: string | null; recordedAt: string }>
  | Readonly<{ status: "none"; notificationType: null; recordedAt: null }>;

/** 会话以什么结束（W4 之下）：清空，或别的。没有结束的会话没有这一项。 */
export type WindowSessionEnd = "clear" | "other";

/** 会话所在进程启动时的制品（B14）：观察器的 manifest 摘要与版本，旧记录可以没有。 */
export interface WindowSessionRuntime {
  readonly manifestDigest: Sha256Digest | null;
  readonly version: string | null;
}

export interface WindowSessionIndex {
  readonly links: Readonly<ClearedSessionLinks>;
  /** W4：结束了为结束的方式，没有结束（或没有记录）为 null。 */
  readonly endedBy: (sessionId: string) => WindowSessionEnd | null;
  readonly conversed: (sessionId: string) => boolean;
  /** A7：宿主是不是在等使用者（会话最近一条记录）；会话没有记录为 null。 */
  readonly attentionOf: (sessionId: string) => Readonly<WindowSessionAttention> | null;
  /** B14：会话所在进程启动时的制品；找不到进程启动记录为 null。 */
  readonly runtimeOf: (sessionId: string) => Readonly<WindowSessionRuntime> | null;
  /**
   * 会话的开始记录只说它在一个已经在跑的进程里接着另一个会话（清空、压缩），没有一次装载运行时的开始：它不是新启动
   * 的。只在有开始记录的会话上问：登记与换绑的准入要求那条记录（`hook-evidence-missing`）。
   */
  readonly continuesInProcess: (sessionId: string) => boolean;
  /**
   * 会话所在的进程后来接着跑的另一个、没有绑定、还没结束的会话（清空或会话内的 `/resume`）；没有、进程号缺、那次
   * 开始是一个新进程、或那个会话已经结束时为 null。
   */
  readonly movedOnFrom: (
    sessionId: string,
    boundSessionIds: ReadonlySet<string>,
  ) => Readonly<ProcessSession> | null;
}

export interface WindowSessionFactsBuilder {
  readonly add: (record: Readonly<WindowSessionRecordFacts>) => void;
  readonly build: () => Readonly<WindowSessionIndex>;
}

/**
 * 在同一个宿主进程里继续会话的 SessionStart 来源：不重新装载运行时。别的词（含今后的新词）与缺省都算启动。
 * `resume` 与 `fork` 也覆盖会话内的 `/resume`、`/branch` 一类切换，这里假定它们重新装载了运行时——宿主文档
 * 没有写会话内的切换是否重启插件的 MCP 服务。对复制安装的插件无害（hook 仍指向旧版本的目录，摘要与旧服务一致）；
 * 就地装载的插件在重建之后被这样切换时，可能把仍跑旧制品的会话判为当前。
 */
const IN_PROCESS_START_SOURCES: readonly string[] = Object.freeze([
  CLEARED_SESSION_LABEL,
  "compact",
]);

/** 一个新的宿主进程开始会话时的来源：同一个进程号上的这种开始是进程号被另一个进程用了，不是切换。 */
const NEW_PROCESS_START_SOURCE = "startup";

/** 这条 SessionStart 是不是一个宿主进程在这一刻装载了运行时（一个进程段的开始）；会话的推理强度也按它分段。 */
export function sessionStartLoadsRuntime(startSource: string | null): boolean {
  return startSource === null || !IN_PROCESS_START_SOURCES.includes(startSource);
}

/** 这条 SessionStart 是不是一个新的宿主进程起了一个新会话（`startup`）：不是恢复、清空或压缩，也不是缺省。 */
export function sessionStartIsNewProcess(startSource: string | null): boolean {
  return startSource === NEW_PROCESS_START_SOURCE;
}

interface StartMark {
  readonly key: string;
  readonly hostProcessId: number | null;
}

interface EndMark {
  readonly key: string;
  readonly cleared: boolean;
}

interface RuntimeMark {
  readonly key: string;
  readonly runtime: Readonly<WindowSessionRuntime>;
}

interface LatestMark {
  readonly key: string;
  readonly attention: Readonly<WindowSessionAttention>;
}

interface FactsState {
  readonly maximum: number;
  readonly sessions: Set<string>;
  readonly latestStart: Map<string, StartMark>;
  readonly latestEnd: Map<string, EndMark>;
  readonly runtimeStart: Map<string, RuntimeMark>;
  readonly conversed: Set<string>;
  readonly latestRecord: Map<string, LatestMark>;
}

/** Claude Code 空闲提示的通知类型：窗口没有在等人（I14）。 */
const IDLE_PROMPT_NOTIFICATION = "idle_prompt";

const NO_ATTENTION: Readonly<WindowSessionAttention> = Object.freeze({
  status: "none",
  notificationType: null,
  recordedAt: null,
});

function attentionOfRecord(
  record: Readonly<WindowSessionRecordFacts>,
): Readonly<WindowSessionAttention> {
  const notificationType = record.notificationType ?? null;
  if (record.event !== "notification" || notificationType === IDLE_PROMPT_NOTIFICATION) {
    return NO_ATTENTION;
  }
  return Object.freeze({ status: "needed", notificationType, recordedAt: record.recordedAt });
}

function noteLatest(state: FactsState, record: Readonly<WindowSessionRecordFacts>, key: string) {
  const previous = state.latestRecord.get(record.sessionId);
  if (previous === undefined || previous.key <= key) {
    state.latestRecord.set(record.sessionId, { key, attention: attentionOfRecord(record) });
  }
}

function noteSession(state: FactsState, sessionId: string): void {
  if (state.sessions.has(sessionId)) return;
  if (state.sessions.size >= state.maximum) {
    fail("io-failure", "observation-session-limit", "$observations");
  }
  state.sessions.add(sessionId);
}

function noteStart(state: FactsState, record: Readonly<WindowSessionRecordFacts>, key: string) {
  const previous = state.latestStart.get(record.sessionId);
  if (previous === undefined || previous.key <= key) {
    state.latestStart.set(record.sessionId, { key, hostProcessId: record.hostProcessId });
  }
  if (!sessionStartLoadsRuntime(record.startSource)) return;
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

function noteEnd(state: FactsState, record: Readonly<WindowSessionRecordFacts>, key: string) {
  const previous = state.latestEnd.get(record.sessionId);
  if (previous === undefined || previous.key <= key) {
    state.latestEnd.set(record.sessionId, {
      key,
      cleared: record.endReason === CLEARED_SESSION_LABEL,
    });
  }
}

function addRecord(state: FactsState, record: Readonly<WindowSessionRecordFacts>): void {
  noteSession(state, record.sessionId);
  const key = clearedSessionRecordKey(record);
  noteLatest(state, record, key);
  if (record.event === "session-start") noteStart(state, record, key);
  else if (record.event === "session-end") noteEnd(state, record, key);
  else if (record.event === "user-prompt-submit") state.conversed.add(record.sessionId);
}

function endedIn(state: FactsState, sessionId: string): WindowSessionEnd | null {
  const end = state.latestEnd.get(sessionId);
  if (end === undefined) return null;
  const start = state.latestStart.get(sessionId);
  if (start !== undefined && start.key > end.key) return null;
  return end.cleared ? "clear" : "other";
}

function movedOnIn(
  state: FactsState,
  links: Readonly<ClearedSessionLinks>,
  sessionId: string,
  boundSessionIds: ReadonlySet<string>,
): Readonly<ProcessSession> | null {
  const hostProcessId = state.latestStart.get(sessionId)?.hostProcessId ?? null;
  if (hostProcessId === null) return null;
  const running = links.sessionInProcess(hostProcessId);
  if (running === null || running.sessionId === sessionId) return null;
  if (boundSessionIds.has(running.sessionId)) return null;
  if (running.startSource === null || running.startSource === NEW_PROCESS_START_SOURCE) return null;
  // 那个会话已经结束（使用者退出了它、关掉了窗格）：进程没有在跑它，"换成了别的对话"不再成立（1.4.11 评审；
  // 没有绑定的会话的结束记录由观察器照写，整版评审 M1）。
  if (endedIn(state, running.sessionId) !== null) return null;
  return running;
}

export function createWindowSessionFactsBuilder(maximum: number): WindowSessionFactsBuilder {
  const state: FactsState = {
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
    add: (record: Readonly<WindowSessionRecordFacts>) => {
      addRecord(state, record);
      links.add(record);
    },
    build: (): Readonly<WindowSessionIndex> => {
      const built = links.build();
      const loadsRuntime = (sessionId: string): boolean => state.runtimeStart.has(sessionId);
      return Object.freeze({
        links: built,
        endedBy: (sessionId: string) => endedIn(state, sessionId),
        conversed: (sessionId: string) => state.conversed.has(sessionId),
        attentionOf: (sessionId: string) => state.latestRecord.get(sessionId)?.attention ?? null,
        runtimeOf: (sessionId: string) => {
          const runtimeSession = built.runtimeSessionOf(sessionId, loadsRuntime);
          return runtimeSession === null
            ? null
            : (state.runtimeStart.get(runtimeSession)?.runtime ?? null);
        },
        continuesInProcess: (sessionId: string) => !loadsRuntime(sessionId),
        movedOnFrom: (sessionId: string, boundSessionIds: ReadonlySet<string>) =>
          movedOnIn(state, built, sessionId, boundSessionIds),
      });
    },
  });
}

/** 读不出 hook 通道时的事实：没有会话结束、没有对话、没有启动记录、什么都连不上。 */
export const NO_WINDOW_SESSION_FACTS: Readonly<WindowSessionIndex> = Object.freeze({
  links: NO_CLEARED_SESSION_LINKS,
  endedBy: () => null,
  conversed: () => false,
  attentionOf: () => null,
  runtimeOf: () => null,
  continuesInProcess: () => false,
  movedOnFrom: () => null,
});
