// 清空过的会话的接续（open-items Y22）：规则与 src/application/observation/cleared-session-link.ts 同一条，
// tests/hosts/claude-code/claude-code-cleared-session-rule.test.ts 用同一组记录核对两边。片段是纯函数，不读文件。
//
// 绑定会话 A 最近的一条记录是 endReason "clear" 的 session-end，带宿主进程号 P；进程 P 在那之后最近的一条
// session-start 属于没有绑在任何窗口上的会话 S；S 最近的一条 startSource "clear" 的 session-start 带 P、也在那之后；
// 从 S 沿清空链往回走走得到 A（1.4.11 整版评审 S2：A 被清空之后又 /resume 了别的对话、在那段对话里再 /clear，最近
// 的开始是那段对话的接续）。那么 S 接着 A。任一条记录没有进程号就没有链接；没有目录或时间的推测。

const CLEARED_SESSION_LABEL = "clear";

/**
 * @typedef {object} ClearedSessionFact
 * @property {string} sessionId
 * @property {string} event
 * @property {string} recordedAt
 * @property {string} recordId
 * @property {string | null | undefined} [startSource]
 * @property {string | null | undefined} [endReason]
 * @property {number | null | undefined} [hostProcessId]
 * @property {unknown} [cwd]
 */

/**
 * 记录的先后：时刻、事件名、记录标识按字典序比，与内核记录的文件名同序。
 * @param {ClearedSessionFact} record
 */
function clearedFactKey(record) {
  return `${record.recordedAt}-${record.event}-${record.recordId}`;
}

/** @param {unknown} value */
function hostProcessIdOf(value) {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 1 ? value : null;
}

/**
 * 一组记录里满足条件的最新一条（按记录的先后）；没有为 null。
 * @param {readonly ClearedSessionFact[]} records
 * @param {(record: ClearedSessionFact) => boolean} accept
 * @returns {ClearedSessionFact | null}
 */
function latestFact(records, accept) {
  /** @type {ClearedSessionFact | null} */
  let latest = null;
  let latestKey = "";
  for (const record of records) {
    if (!accept(record)) continue;
    const key = clearedFactKey(record);
    if (latest === null || latestKey <= key) {
      latest = record;
      latestKey = key;
    }
  }
  return latest;
}

/**
 * 记录形状的核对：助手读入的记录只核对过 sessionId，这里再要求排序用的三项都是字符串。
 * @param {unknown} record
 * @returns {record is ClearedSessionFact}
 */
export function isClearedSessionFact(record) {
  if (typeof record !== "object" || record === null) return false;
  const value = /** @type {Record<string, unknown>} */ (record);
  return (
    typeof value.sessionId === "string" &&
    typeof value.event === "string" &&
    typeof value.recordedAt === "string" &&
    typeof value.recordId === "string"
  );
}

/**
 * 每个会话最近的一条清空结束（status 按会话各留最近的一条）。
 * @param {readonly ClearedSessionFact[]} records
 * @returns {Map<string, ClearedSessionFact>}
 */
function latestClearEnds(records) {
  /** @type {Map<string, ClearedSessionFact>} */
  const latest = new Map();
  for (const record of records) {
    if (record.event !== "session-end" || record.endReason !== CLEARED_SESSION_LABEL) continue;
    const current = latest.get(record.sessionId);
    if (current === undefined || clearedFactKey(current) <= clearedFactKey(record)) {
      latest.set(record.sessionId, record);
    }
  }
  return latest;
}

/**
 * 一个由清空开始的会话之前、同一个进程里以清空结束的那个会话（与 status 的 `predecessorOf` 同一条）：会话最近的一条
 * 清空开始带进程号 P；每个别的会话最近的一条清空结束里，带 P、早于那次开始的最新一条。没有为 null。
 * @param {readonly ClearedSessionFact[]} records
 * @param {string} sessionId
 * @returns {string | null}
 */
function clearedPredecessor(records, sessionId) {
  const cleared = latestFact(
    records,
    (record) =>
      record.event === "session-start" &&
      record.sessionId === sessionId &&
      record.startSource === CLEARED_SESSION_LABEL,
  );
  const processId = cleared === null ? null : hostProcessIdOf(cleared.hostProcessId);
  if (cleared === null || processId === null) return null;
  const earlier = [...latestClearEnds(records).values()].filter(
    (end) =>
      end.sessionId !== sessionId &&
      hostProcessIdOf(end.hostProcessId) === processId &&
      end.recordedAt < cleared.recordedAt,
  );
  const best = latestFact(earlier, () => true);
  return best === null ? null : best.sessionId;
}

/**
 * 从 `from` 沿清空链往回走，走不走得到 `target`；与 status 的 `clearChainReaches` 同一条：不设步数上限（每次清空链长
 * 一步），走过的会话不再走第二次（异常的记录可能绕回来），所以步数不超过记录里的会话数。
 * @param {readonly ClearedSessionFact[]} records
 * @param {string} from
 * @param {string} target
 */
function clearChainReaches(records, from, target) {
  const visited = new Set([from]);
  let current = from;
  for (;;) {
    const predecessor = clearedPredecessor(records, current);
    if (predecessor === null || visited.has(predecessor)) return false;
    if (predecessor === target) return true;
    visited.add(predecessor);
    current = predecessor;
  }
}

/**
 * 绑定会话被清空之后，同一个宿主进程里接着它的会话：`{ sessionId, hostProcessId, start }`，`start` 是那个进程在
 * 清空之后最近的一条 session-start；没有链接为 null。`records` 必须含有 A 在它最近一条 session-end 之后的每一条
 * 记录与之后的全部 session-start（助手按文件名取那之后的全部记录）。
 * @param {readonly ClearedSessionFact[]} records
 * @param {string} sessionId
 * @param {ReadonlySet<string>} boundSessionIds
 */
export function clearedSessionSuccessor(records, sessionId, boundSessionIds) {
  const ended = latestFact(records, (record) => record.sessionId === sessionId);
  const processId = ended === null ? null : hostProcessIdOf(ended.hostProcessId);
  if (
    ended === null ||
    ended.event !== "session-end" ||
    ended.endReason !== CLEARED_SESSION_LABEL ||
    processId === null
  ) {
    return null;
  }
  const started = latestFact(
    records,
    (record) =>
      record.event === "session-start" && hostProcessIdOf(record.hostProcessId) === processId,
  );
  if (started === null || !(started.recordedAt > ended.recordedAt)) return null;
  const successor = started.sessionId;
  if (successor === sessionId || boundSessionIds.has(successor)) return null;
  const cleared = latestFact(
    records,
    (record) =>
      record.event === "session-start" &&
      record.sessionId === successor &&
      record.startSource === CLEARED_SESSION_LABEL,
  );
  if (
    cleared === null ||
    hostProcessIdOf(cleared.hostProcessId) !== processId ||
    !(cleared.recordedAt > ended.recordedAt) ||
    !clearChainReaches(records, successor, sessionId)
  ) {
    return null;
  }
  return Object.freeze({ sessionId: successor, hostProcessId: processId, start: started });
}

/**
 * 收养的那条路（launch 的 adopt）：从 argv 读出的会话 `sessionId` 开始之后，同一个进程里又开始过别的会话
 * （清空或切换），argv 就不再说明窗口里跑的是哪个会话。`since` 是那个会话的 session-start 记录；它没有进程号时
 * 判断不了，返回 false。
 * @param {readonly ClearedSessionFact[]} records
 * @param {ClearedSessionFact} since
 */
export function processMovedOn(records, since) {
  const processId = hostProcessIdOf(since.hostProcessId);
  if (processId === null) return false;
  const sinceKey = clearedFactKey(since);
  const latest = latestFact(
    records,
    (record) =>
      record.event === "session-start" &&
      hostProcessIdOf(record.hostProcessId) === processId &&
      clearedFactKey(record) > sinceKey,
  );
  return latest !== null && latest.sessionId !== since.sessionId;
}
