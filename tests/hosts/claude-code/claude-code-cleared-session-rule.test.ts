import { equal } from "node:assert/strict";
import { test } from "node:test";

import {
  type ClearedSessionRecordFacts,
  clearedSessionRecordKey,
  createClearedSessionLinkBuilder,
} from "../../../src/application/observation/cleared-session-link.js";
import {
  clearedSessionSuccessor,
  isClearedSessionFact,
  processMovedOn,
} from "../../../src/hosts/claude-code/assets/shared/cleared-session.mjs";
import {
  CLEARED_SESSION_CASES,
  fact,
  OTHER_PROCESS,
  PROCESS,
  SESSION_A,
  SESSION_B,
  SESSION_X,
} from "../../application/observation/cleared-session.fixture.js";

/**
 * 级别 0（纯逻辑；`tests/hosts` 的缺省是 2 级）：tmux 助手的 `rebind` 与 status 认同一个接续（open-items Y22）。
 *
 * 助手是自包含脚本，不能 import 运行时，所以清空的接续规则在 `assets/shared/cleared-session.mjs` 里另写了一份；
 * status 的那一份在 `src/application/observation/cleared-session-link.ts`。两边对同一组记录必须给出同一个接续，
 * 否则 status 指出的路线会被助手拒绝，或者助手接上一个 status 不认的会话（Y17 就是这样一份规则改了一边留下的）。
 * 助手只读绑定会话最近一条 session-end 之后的记录，这里也按那一段喂给片段，证明这一段已经够用。1.4.11（整版评审
 * S2）起两边都要求从接续沿清空链往回走得到绑定的会话；B6 的评审 S1 之后两边的这一步都不设步数上限（九次清空的
 * 向量钉住），只是走过的会话不再走第二次。
 */

function statusSuccessor(
  records: readonly ClearedSessionRecordFacts[],
  bound: ReadonlySet<string>,
): string | null {
  const builder = createClearedSessionLinkBuilder(64);
  for (const record of records) builder.add(record);
  return builder.build().successorOf(SESSION_A, bound);
}

/** 助手喂给片段的那一段：绑定会话最近一条 session-end 与按记录先后排在它之后的全部记录。 */
function sinceLatestEnd(
  records: readonly ClearedSessionRecordFacts[],
): readonly ClearedSessionRecordFacts[] {
  const ends = records
    .filter((record) => record.sessionId === SESSION_A && record.event === "session-end")
    .sort((left, right) =>
      clearedSessionRecordKey(left).localeCompare(clearedSessionRecordKey(right)),
    );
  const end = ends.at(-1);
  if (end === undefined) return [];
  const endKey = clearedSessionRecordKey(end);
  return [end, ...records.filter((record) => clearedSessionRecordKey(record) > endKey)];
}

test("同一组记录：片段与 status 给出同一个接续，片段只看最近一条结束之后的那一段也一样", () => {
  for (const entry of CLEARED_SESSION_CASES) {
    const bound = new Set(entry.bound);
    const expected = statusSuccessor(entry.records, bound);
    equal(expected, entry.successor, entry.name);
    for (const records of [entry.records, sinceLatestEnd(entry.records)]) {
      equal(
        clearedSessionSuccessor(records, SESSION_A, bound)?.sessionId ?? null,
        expected,
        entry.name,
      );
    }
    const linked = clearedSessionSuccessor(entry.records, SESSION_A, bound);
    if (linked !== null) {
      equal(linked.hostProcessId, PROCESS, entry.name);
      equal(linked.start.sessionId, linked.sessionId, entry.name);
    }
  }
});

test("片段只收排序所需的三项齐全的记录；读不出进程号的记录不连任何东西", () => {
  equal(isClearedSessionFact(fact(SESSION_A, "stop", 1)), true);
  equal(
    isClearedSessionFact({ kind: "stub", event: "session-start", sessionId: SESSION_A }),
    false,
  );
  equal(isClearedSessionFact(null), false);
  const malformed = [
    fact(SESSION_A, "session-end", 20, { endReason: "clear", hostProcessId: PROCESS }),
    { ...fact(SESSION_B, "session-start", 21, { startSource: "clear" }), hostProcessId: 0 },
  ];
  equal(clearedSessionSuccessor(malformed, SESSION_A, new Set([SESSION_A])), null);
});

test("收养的守卫：argv 里的会话开始之后，同一个进程最近的开始属于别的会话时 processMovedOn 为真", () => {
  const started = fact(SESSION_X, "session-start", 0, {
    startSource: "startup",
    hostProcessId: PROCESS,
  });
  const cleared = fact(SESSION_B, "session-start", 30, {
    startSource: "clear",
    hostProcessId: PROCESS,
  });
  equal(processMovedOn([started, cleared], started), true, "cleared after the launch");
  equal(
    processMovedOn(
      [
        started,
        fact(SESSION_X, "session-start", 30, { startSource: "compact", hostProcessId: PROCESS }),
      ],
      started,
    ),
    false,
    "a compaction keeps the session",
  );
  equal(
    processMovedOn(
      [
        started,
        cleared,
        fact(SESSION_X, "session-start", 60, { startSource: "resume", hostProcessId: PROCESS }),
      ],
      started,
    ),
    false,
    "switched back to the launch session",
  );
  equal(
    processMovedOn(
      [
        started,
        fact(SESSION_B, "session-start", 30, {
          startSource: "clear",
          hostProcessId: OTHER_PROCESS,
        }),
      ],
      started,
    ),
    false,
    "another process",
  );
  const anonymous = fact(SESSION_X, "session-start", 0, { startSource: "startup" });
  equal(processMovedOn([anonymous, cleared], anonymous), false, "no process id to anchor on");
});
