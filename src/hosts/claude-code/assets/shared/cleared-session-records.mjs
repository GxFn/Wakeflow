// 清空之后重新接上的记录查询（两个助手共用；open-items Y22，桌面 X37）：用户在已绑定的窗口里输入 /clear，同一个
// claude 进程里旧会话结束、新会话开始，绑定还指着旧的标识。hook 记录里旧会话的 session-end 带 endReason "clear"，
// 新会话的 session-start 带 startSource "clear"，两条都带宿主进程号（桌面在 1.4.9 的桌面一轮量过：桌面 id 与宿主
// 进程都不变）。这里按文件名取出规则要看的那一段记录；规则本身在 cleared-session.mjs，与 status 的同一条。

import path from "node:path";
import { clearedSessionSuccessor, isClearedSessionFact } from "./cleared-session.mjs";
import { refuse } from "./failure.mjs";
import { hookNames, readHookRecord } from "./hook-records.mjs";
import {
  BINDINGS,
  HANDLE_KIND,
  listJsonNames,
  MAX_RECORD_BYTES,
  ROOT,
  readBoundedJson,
} from "./workspace.mjs";

// 助手按事件名列记录文件；清空的接续要看旧会话结束之后的每一种记录。
const HOOK_EVENT_NAMES = Object.freeze([
  "session-start",
  "user-prompt-submit",
  "stop",
  "session-end",
  "notification",
  "turn-complete",
]);
const CLEARED_QUERY_MAXIMUM = 16384;

/** 绑定目录里每个窗口绑着的会话 id。 */
function boundSessionIds() {
  const directory = path.join(ROOT, ...BINDINGS.split("/"));
  /** @type {Set<string>} */
  const sessionIds = new Set();
  for (const name of listJsonNames(directory)) {
    const binding = readBoundedJson(path.join(directory, name), MAX_RECORD_BYTES);
    const value = binding?.handle?.kind === HANDLE_KIND ? binding.handle.value : null;
    if (typeof value === "string") sessionIds.add(value);
  }
  return sessionIds;
}

/**
 * 会话 sessionId 最近的一条 session-end 记录与它的文件名（文件名的次序就是记录的先后）；没有为 null。
 * @param {string} sessionId
 */
function latestSessionEnd(sessionId) {
  /** @type {{ name: string, record: JsonRecord } | null} */
  let latest = null;
  for (const name of hookNames("session-end")) {
    const record = readHookRecord(name);
    if (record === null || record.sessionId !== sessionId) continue;
    const basename = path.basename(name);
    if (latest === null || basename > latest.name) latest = { name: basename, record };
  }
  return latest;
}

/**
 * 会话 sessionId 最近一条 session-end 记录与它之后的全部记录；会话没有 session-end 记录时为空。
 * @param {string} sessionId
 */
function recordsSinceLatestEnd(sessionId) {
  const end = latestSessionEnd(sessionId);
  if (end === null || !isClearedSessionFact(end.record)) return [];
  const facts = [end.record];
  for (const event of HOOK_EVENT_NAMES) {
    for (const name of hookNames(event)) {
      if (path.basename(name) <= end.name) continue;
      const record = readHookRecord(name);
      if (!isClearedSessionFact(record)) continue;
      if (facts.length >= CLEARED_QUERY_MAXIMUM) refuse("hook-query-incomplete");
      facts.push(record);
    }
  }
  return facts;
}

/** 全部 session-start 记录里排序所需的字段齐全的那些（tmux 收养时看进程是否接着跑了别的会话）。 */
export function sessionStartFacts() {
  const facts = [];
  for (const name of hookNames("session-start")) {
    const record = readHookRecord(name);
    if (!isClearedSessionFact(record)) continue;
    if (facts.length >= CLEARED_QUERY_MAXIMUM) refuse("hook-query-incomplete");
    facts.push(record);
  }
  return facts;
}

/**
 * 绑定会话被清空之后接着它的会话，另带两者共同的宿主进程号与那个进程在清空之后最近的一条 session-start；没有链接
 * 为 null。
 * @param {string} sessionId
 */
export function clearedSuccessorOf(sessionId) {
  return clearedSessionSuccessor(recordsSinceLatestEnd(sessionId), sessionId, boundSessionIds());
}
