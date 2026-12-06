// 清空之后重新接上的记录查询（两个助手共用；open-items Y22，桌面 X37）：用户在已绑定的窗口里输入 /clear，同一个
// claude 进程里旧会话结束、新会话开始，绑定还指着旧的标识。hook 记录里旧会话的 session-end 带 endReason "clear"，
// 新会话的 session-start 带 startSource "clear"，两条都带宿主进程号（桌面在 1.4.9 的桌面一轮量过：桌面 id 与宿主
// 进程都不变）。这里按文件名取出规则要看的那一段记录；规则本身在 cleared-session.mjs，与 status 的同一条。

import path from "node:path";
import { clearedSessionSuccessor, isClearedSessionFact } from "./cleared-session.mjs";
import { HelperFailure, refuse } from "./failure.mjs";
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

/** 绑定目录里每个绑定的窗口与它绑着的会话 id。 */
function boundWindowSessions() {
  const directory = path.join(ROOT, ...BINDINGS.split("/"));
  /** @type {{ windowId: unknown, sessionId: string }[]} */
  const bound = [];
  for (const name of listJsonNames(directory)) {
    const binding = readBoundedJson(path.join(directory, name), MAX_RECORD_BYTES);
    const value = binding?.handle?.kind === HANDLE_KIND ? binding.handle.value : null;
    if (typeof value === "string") bound.push({ windowId: binding?.windowId, sessionId: value });
  }
  return bound;
}

/** 绑定目录里每个窗口绑着的会话 id。 */
function boundSessionIds() {
  return new Set(boundWindowSessions().map((entry) => entry.sessionId));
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

/**
 * 调用者已知属于一个不是 Controller 的窗口时，只放行那种传输发回调的子命令（tmux 的 `deliver`、桌面的
 * `landing`），别的一律拒绝 `caller-not-controller`（1.4.11，V7 L14 F1；B7a 评审 S1、S5）。已知是指：
 * `CLAUDE_CODE_SESSION_ID` 是这样一个窗口绑着的会话，或是那个会话清空之后接着它的会话（与 `rebind` 认接续是同一条
 * 清空链）。其余照旧放行：Controller 绑着的会话与它清空之后的接续、什么都没绑也不接着谁的会话（引导会话）、没有这个
 * 变量。这一层挡的是一个窗口自己的会话误做、或照着注入的文字做 Controller 的事；它不是对一个自己设这个变量的进程的
 * 边界，那一层是宿主的许可规则。会话内 `/resume` 换进来的会话认不出（还没有宿主事实，open-items F12）。
 * @param {HelperConfig} config
 * @param {string} command
 * @param {string} peerSubcommand
 */
export function assertCallerMayRun(config, command, peerSubcommand) {
  if (command === peerSubcommand) return;
  const caller = process.env.CLAUDE_CODE_SESSION_ID;
  if (typeof caller !== "string" || caller.length === 0) return;
  /** @param {unknown} windowId */
  const nonController = (windowId) => {
    const role = config.topology.windows.find((entry) => entry.windowId === windowId)?.role;
    return role !== undefined && role !== "controller";
  };
  const bound = boundWindowSessions();
  const own = bound.find((entry) => entry.sessionId === caller);
  if (own !== undefined) {
    if (nonController(own.windowId)) refuseCaller(command, peerSubcommand);
    return;
  }
  for (const entry of bound) {
    if (nonController(entry.windowId) && clearedSuccessorOrNull(entry.sessionId) === caller) {
      refuseCaller(command, peerSubcommand);
    }
  }
}

/**
 * @param {string} command
 * @param {string} peerSubcommand
 * @returns {never}
 */
function refuseCaller(command, peerSubcommand) {
  return refuse("caller-not-controller", {
    hint: `this session belongs to a window other than the Controller, so it runs only \`${peerSubcommand}\` here; \`${command}\` is the Controller's - report what you needed instead`,
  });
}

/**
 * 清空链上接着会话 sessionId 的会话 id；没有、或记录读不全时为 null（守卫只挡认得出的）。
 * @param {string} sessionId
 */
function clearedSuccessorOrNull(sessionId) {
  try {
    return clearedSuccessorOf(sessionId)?.sessionId ?? null;
  } catch (error) {
    if (error instanceof HelperFailure) return null;
    throw error;
  }
}
