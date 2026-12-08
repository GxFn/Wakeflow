import {
  type ClearedSessionRecordFacts,
  clearedSessionRecordKey,
} from "../../../src/application/observation/cleared-session-link.js";
import type { HostHookEvent } from "../../../src/kernel/hook-observations.js";

/**
 * 清空过的会话的记录向量（open-items Y22）：`cleared-session-link.test.ts` 用它测 status 的规则，
 * `tests/hosts/claude-code/claude-code-cleared-session-rule.test.ts` 用同一组向量把助手片段钉在同一条规则上。
 * 夹具只造记录，断言在用例里。
 */

export const PROCESS = 4242;
export const OTHER_PROCESS = 5151;
export const SESSION_A = "aaaaaaaa-1111-4111-8111-111111111111";
export const SESSION_B = "bbbbbbbb-2222-4222-8222-222222222222";
export const SESSION_C = "cccccccc-3333-4333-8333-333333333333";
export const SESSION_X = "dddddddd-4444-4444-8444-444444444444";

/**
 * 助手喂给片段的那一段（`cleared-session-records.mjs`）：会话最近一条 session-end 与按记录键（文件名的先后）排在它
 * 之后的全部记录；没有结束时为空。向量测试与 T0a 的性质测试共用。
 */
export function sinceLatestEnd(
  records: readonly ClearedSessionRecordFacts[],
  sessionId: string = SESSION_A,
): ClearedSessionRecordFacts[] {
  let end: ClearedSessionRecordFacts | null = null;
  for (const record of records) {
    if (record.sessionId !== sessionId || record.event !== "session-end") continue;
    if (end === null || clearedSessionRecordKey(record) > clearedSessionRecordKey(end))
      end = record;
  }
  if (end === null) return [];
  const endKey = clearedSessionRecordKey(end);
  return [end, ...records.filter((record) => clearedSessionRecordKey(record) > endKey)];
}

/** 一天里的第 n 秒（毫秒精度的 ISO 形，与内核记录同一种写法）。 */
function at(second: number): string {
  return new Date(Date.UTC(2026, 10, 30, 9, 0, second)).toISOString();
}

let sequence = 0;

export function fact(
  sessionId: string,
  event: HostHookEvent,
  second: number,
  extra: Partial<
    Pick<ClearedSessionRecordFacts, "startSource" | "endReason" | "hostProcessId">
  > = {},
): ClearedSessionRecordFacts {
  sequence += 1;
  return Object.freeze({
    sessionId,
    event,
    recordedAt: at(second),
    recordId: `00000000-0000-4000-8000-${String(sequence).padStart(12, "0")}`,
    startSource: extra.startSource ?? null,
    endReason: extra.endReason ?? null,
    hostProcessId: extra.hostProcessId ?? null,
  });
}

/** 绑定会话 A 在进程 P 里启动、对话过一次，然后被清空。 */
function clearedA(endExtra: Parameters<typeof fact>[3] = {}): ClearedSessionRecordFacts[] {
  return [
    fact(SESSION_A, "session-start", 0, { startSource: "startup", hostProcessId: PROCESS }),
    fact(SESSION_A, "user-prompt-submit", 5),
    fact(SESSION_A, "stop", 9),
    fact(SESSION_A, "session-end", 20, { endReason: "clear", hostProcessId: PROCESS, ...endExtra }),
  ];
}

function clearStart(sessionId: string, second: number, hostProcessId: number | null = PROCESS) {
  return fact(sessionId, "session-start", second, { startSource: "clear", hostProcessId });
}

/**
 * 绑定会话 A 被清空之后在同一个进程里接连清空 `count` 次、一个都没认下：每个中间会话的清空结束都写着（观察器为每个
 * 会话写结束，1.4.11 B6），链每次清空长一步。
 */
function clearedRepeatedly(count: number): ClearedSessionRecordFacts[] {
  const records: ClearedSessionRecordFacts[] = [...clearedA()];
  for (let index = 1; index <= count; index += 1) {
    const sessionId = repeatedSession(index);
    records.push(clearStart(sessionId, 20 + index * 2 - 1));
    if (index < count) {
      records.push(
        fact(sessionId, "session-end", 20 + index * 2, {
          endReason: "clear",
          hostProcessId: PROCESS,
        }),
      );
    }
  }
  return records;
}

/** 接连清空时第 `index` 个会话的标识。 */
function repeatedSession(index: number): string {
  return `cccccccc-${String(index).padStart(4, "0")}-4000-8000-000000000000`;
}

export interface ClearedSessionCase {
  readonly name: string;
  readonly records: readonly ClearedSessionRecordFacts[];
  readonly bound: readonly string[];
  readonly successor: string | null;
}

export const CLEARED_SESSION_CASES: readonly ClearedSessionCase[] = Object.freeze([
  {
    name: "one clear: the clear start of the same process follows",
    records: [...clearedA(), clearStart(SESSION_B, 21)],
    bound: [SESSION_A],
    successor: SESSION_B,
  },
  {
    name: "an end without a reason links nothing",
    records: [...clearedA({ endReason: null }), clearStart(SESSION_B, 21)],
    bound: [SESSION_A],
    successor: null,
  },
  {
    name: "an end for another reason links nothing",
    records: [...clearedA({ endReason: "prompt_input_exit" }), clearStart(SESSION_B, 21)],
    bound: [SESSION_A],
    successor: null,
  },
  {
    name: "an end without a process id links nothing",
    records: [...clearedA({ hostProcessId: null }), clearStart(SESSION_B, 21)],
    bound: [SESSION_A],
    successor: null,
  },
  {
    name: "a clear start without a process id links nothing",
    records: [...clearedA(), clearStart(SESSION_B, 21, null)],
    bound: [SESSION_A],
    successor: null,
  },
  {
    name: "a clear start in another process links nothing",
    records: [...clearedA(), clearStart(SESSION_B, 21, OTHER_PROCESS)],
    bound: [SESSION_A],
    successor: null,
  },
  {
    name: "a successor bound to some window links nothing",
    records: [...clearedA(), clearStart(SESSION_B, 21)],
    bound: [SESSION_A, SESSION_B],
    successor: null,
  },
  {
    name: "two clears before the rebind: the latest start of the process follows",
    records: [...clearedA(), clearStart(SESSION_B, 21), clearStart(SESSION_C, 40)],
    bound: [SESSION_A],
    successor: SESSION_C,
  },
  {
    name: "a compaction of the successor keeps it",
    records: [
      ...clearedA(),
      clearStart(SESSION_B, 21),
      fact(SESSION_B, "session-start", 60, { startSource: "compact", hostProcessId: PROCESS }),
    ],
    bound: [SESSION_A],
    successor: SESSION_B,
  },
  {
    name: "a switch to another session after the clear links nothing",
    records: [
      ...clearedA(),
      clearStart(SESSION_B, 21),
      fact(SESSION_X, "session-start", 60, { startSource: "resume", hostProcessId: PROCESS }),
    ],
    bound: [SESSION_A],
    successor: null,
  },
  {
    name: "a switch back to a cleared successor keeps it",
    records: [
      ...clearedA(),
      clearStart(SESSION_B, 21),
      clearStart(SESSION_C, 40),
      fact(SESSION_B, "session-start", 60, { startSource: "resume", hostProcessId: PROCESS }),
    ],
    bound: [SESSION_A],
    successor: SESSION_B,
  },
  {
    name: "the bound session resumed after its end is not cleared",
    records: [
      ...clearedA(),
      clearStart(SESSION_B, 21),
      fact(SESSION_A, "session-start", 60, { startSource: "resume", hostProcessId: PROCESS }),
    ],
    bound: [SESSION_A],
    successor: null,
  },
  {
    name: "a clear start recorded before the end links nothing",
    records: [...clearedA(), clearStart(SESSION_B, 19)],
    bound: [SESSION_A],
    successor: null,
  },
  {
    name: "a clear start in the same millisecond as the end links nothing",
    records: [...clearedA(), clearStart(SESSION_B, 20)],
    bound: [SESSION_A],
    successor: null,
  },
  {
    name: "a session the process started without a clear links nothing",
    records: [
      ...clearedA(),
      fact(SESSION_X, "session-start", 21, { startSource: "startup", hostProcessId: PROCESS }),
    ],
    bound: [SESSION_A],
    successor: null,
  },
  {
    name: "an older clear start of the successor in another process does not count",
    records: [
      clearStart(SESSION_B, -30, OTHER_PROCESS),
      ...clearedA(),
      fact(SESSION_B, "session-start", 21, { startSource: "resume", hostProcessId: PROCESS }),
    ],
    bound: [SESSION_A],
    successor: null,
  },
  {
    name: "two clears with the first successor's own clear end recorded: the chain walks back to the bound session",
    records: [
      ...clearedA(),
      clearStart(SESSION_B, 21),
      fact(SESSION_B, "session-end", 39, { endReason: "clear", hostProcessId: PROCESS }),
      clearStart(SESSION_C, 40),
    ],
    bound: [SESSION_A],
    successor: SESSION_C,
  },
  {
    // 1.4.11 B6 的评审 S1：每次清空链长一步，九次没认下的清空要走九步——走的这一步不设步数上限。
    name: "nine clears with none adopted: the latest clear start still follows the bound session",
    records: clearedRepeatedly(9),
    bound: [SESSION_A],
    successor: repeatedSession(9),
  },
  {
    // 1.4.11 整版评审 S2：清空之后又 `/resume` 了别的对话 X、在 X 里再 `/clear` 得到 C——C 是 X 的接续，不是 A 的。
    name: "cleared, switched to another conversation, cleared again: the latest clear start continues that conversation, not the bound session",
    records: [
      ...clearedA(),
      clearStart(SESSION_B, 21),
      fact(SESSION_X, "session-start", 30, { startSource: "resume", hostProcessId: PROCESS }),
      fact(SESSION_X, "session-end", 40, { endReason: "clear", hostProcessId: PROCESS }),
      clearStart(SESSION_C, 41),
    ],
    bound: [SESSION_A],
    successor: null,
  },
  {
    name: "no session end at all links nothing",
    records: [
      fact(SESSION_A, "session-start", 0, { startSource: "startup", hostProcessId: PROCESS }),
      clearStart(SESSION_B, 21),
    ],
    bound: [SESSION_A],
    successor: null,
  },
]);
