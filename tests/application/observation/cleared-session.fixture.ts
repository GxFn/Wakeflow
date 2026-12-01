import type { ClearedSessionRecordFacts } from "../../../src/application/observation/cleared-session-link.js";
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
    name: "no session end at all links nothing",
    records: [
      fact(SESSION_A, "session-start", 0, { startSource: "startup", hostProcessId: PROCESS }),
      clearStart(SESSION_B, 21),
    ],
    bound: [SESSION_A],
    successor: null,
  },
]);
