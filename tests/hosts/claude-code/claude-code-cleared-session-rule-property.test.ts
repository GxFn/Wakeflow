import { equal, ok } from "node:assert/strict";
import { test } from "node:test";
import fc from "fast-check";

import {
  type ClearedSessionRecordFacts,
  clearedSessionRecordKey,
  createClearedSessionLinkBuilder,
} from "../../../src/application/observation/cleared-session-link.js";
import { clearedSessionSuccessor } from "../../../src/hosts/claude-code/assets/shared/cleared-session.mjs";
import type { HostHookEvent } from "../../../src/kernel/hook-observations.js";
import {
  OTHER_PROCESS,
  PROCESS,
  SESSION_A,
  SESSION_B,
  SESSION_C,
  SESSION_X,
  sinceLatestEnd,
} from "../../application/observation/cleared-session.fixture.js";
import { assertProperty } from "../../support/property.js";

/**
 * 级别 0（纯逻辑；`tests/hosts` 的缺省是 2 级）：清空之后的接替，助手的规则对拍服务端的规则（1.4.12 T0a，调研 s8
 * #1，open-items Y22）。生成的宇宙：四个会话、两个宿主进程、0 至 20 秒的杂讯记录，加上注入的形状——一次清空交接
 * （从任一会话交给另一个）与一条两步的清空链（A → B → C，同一个进程）。两份实现对整组记录给出同一个接替；每次清空
 * 都开一个新会话时，只读 A 最近一条结束之后的那一段也给出同一个。接上的、经两步链接上的、比过那一段的与比过那一段
 * 且接上的各至少占一个比例（下面的门槛；最后一个让那一段的比较不会只比 null 对 null）。记录只取观察器写得出的形状：来源只在开始上、原因只在结束上、进程号只在起止上且是 null 或正整数。
 */

const SESSIONS = [SESSION_A, SESSION_B, SESSION_C, SESSION_X] as const;
const EVENTS: readonly HostHookEvent[] = [
  "session-start",
  "session-end",
  "stop",
  "user-prompt-submit",
  "notification",
];

interface Draft {
  readonly s: number;
  readonly e: number;
  readonly sec: number;
  readonly id: number;
  readonly start: string | null;
  readonly end: string | null;
  readonly pid: number | null;
}

/** 记录标识由会话、事件与时刻派生（不同的记录键不相同），`id` 只决定同一时刻同一事件的先后。 */
function toFact(draft: Draft): ClearedSessionRecordFacts {
  const event = EVENTS[draft.e] as HostHookEvent;
  const boundary = event === "session-start" || event === "session-end";
  const tail = String(draft.sec * 10 + draft.e).padStart(12, "0");
  return {
    sessionId: SESSIONS[draft.s] as string,
    event,
    recordedAt: new Date(Date.UTC(2026, 10, 30, 9, 0, draft.sec)).toISOString(),
    recordId: `0000000${draft.id}-000${draft.s}-4000-8000-${tail}`,
    startSource: event === "session-start" ? draft.start : null,
    endReason: event === "session-end" ? draft.end : null,
    hostProcessId: boundary ? draft.pid : null,
  };
}

const clearEnd = (s: number, sec: number, pid: number): Draft => ({
  s,
  e: 1,
  sec,
  id: 1,
  start: null,
  end: "clear",
  pid,
});
const clearStart = (s: number, sec: number, pid: number): Draft => ({
  s,
  e: 0,
  sec,
  id: 1,
  start: "clear",
  end: null,
  pid,
});
const processId = fc.constantFrom(PROCESS, OTHER_PROCESS);
const noise = fc.record({
  s: fc.nat({ max: 3 }),
  e: fc.nat({ max: EVENTS.length - 1 }),
  sec: fc.nat({ max: 20 }),
  id: fc.integer({ min: 1, max: 6 }),
  start: fc.constantFrom(null, "clear", "resume", "startup", "compact"),
  end: fc.constantFrom(null, "clear", "other", "logout"),
  pid: fc.constantFrom(null, PROCESS, OTHER_PROCESS),
});
const handoff = fc
  .record({
    sec: fc.nat({ max: 18 }),
    // 多数从 A 开始（直接的接替）；从别的会话开始的给服务端在同一进程的几次清空结束里挑前一个会话的那一步。
    from: fc.oneof({ arbitrary: fc.constant(0), weight: 2 }, fc.integer({ min: 1, max: 3 })),
    to: fc.nat({ max: 3 }),
    pid: processId,
  })
  .filter(({ from, to }) => from !== to)
  .map(({ sec, from, to, pid }) => [clearEnd(from, sec, pid), clearStart(to, sec + 1, pid)]);
const chain = fc
  .record({ sec: fc.nat({ max: 16 }), via: fc.integer({ min: 1, max: 3 }), to: fc.nat({ max: 3 }) })
  .filter(({ via, to }) => to !== 0 && to !== via)
  .map(({ sec, via, to }) => ({
    to,
    drafts: [
      clearEnd(0, sec, PROCESS),
      clearStart(via, sec + 1, PROCESS),
      clearEnd(via, sec + 2, PROCESS),
      clearStart(to, sec + 3, PROCESS),
    ],
  }));
const input = fc.record({
  noise: fc.array(noise, { maxLength: 14 }),
  handoffs: fc.array(handoff, { maxLength: 2 }),
  chains: fc.array(chain, { maxLength: 1 }),
  bound: fc.subarray([1, 2, 3]),
  order: fc.array(fc.nat(), { maxLength: 22 }),
});

/** 去掉键相同的重复（同一条记录），再按 `order` 稳定地重排输入次序。 */
function recordsOf(
  drafts: readonly Draft[],
  order: readonly number[],
): ClearedSessionRecordFacts[] {
  const unique = new Map(drafts.map((draft) => [clearedSessionRecordKey(toFact(draft)), draft]));
  const facts = [...unique.values()].map(toFact);
  return facts
    .map((fact, index) => ({ fact, rank: order[index] ?? index }))
    .sort((left, right) => left.rank - right.rank)
    .map(({ fact }) => fact);
}

/**
 * 真实的 /clear 总是开一个新会话：每条由清空开始的记录都是它那个会话最早的一条。助手只读 A 最近一条结束之后的那一段，
 * 这一段只在这样的记录里够用；生成器会造出不满足它的记录（同一个会话先以清空结束、后又由清空开始），那时只比整组。
 */
function clearsOpenSessions(records: readonly ClearedSessionRecordFacts[]): boolean {
  const first = new Map<string, string>();
  for (const record of records) {
    const key = clearedSessionRecordKey(record);
    const current = first.get(record.sessionId);
    if (current === undefined || key < current) first.set(record.sessionId, key);
  }
  return records.every(
    (record) =>
      record.event !== "session-start" ||
      record.startSource !== "clear" ||
      first.get(record.sessionId) === clearedSessionRecordKey(record),
  );
}

test("清空之后的接替：助手的规则与服务端的规则对生成的记录、绑定与次序给出同一个接替（清空都开新会话时只读最近一条结束之后的那一段也一样）", async (t) => {
  let linked = 0;
  let chained = 0;
  let sliced = 0;
  let slicedLinked = 0;
  const runs = await assertProperty(
    t,
    "cleared-session-successor",
    fc.property(input, ({ noise: drafts, handoffs, chains, bound: picks, order }) => {
      const records = recordsOf(
        [...drafts, ...handoffs.flat(), ...chains.flatMap((entry) => entry.drafts)],
        order,
      );
      const bound = new Set([SESSION_A, ...picks.map((index) => SESSIONS[index] as string)]);
      const builder = createClearedSessionLinkBuilder(64);
      for (const record of records) builder.add(record);
      const server = builder.build().successorOf(SESSION_A, bound);
      const slice = clearsOpenSessions(records);
      for (const view of slice ? [records, sinceLatestEnd(records)] : [records]) {
        const helper = clearedSessionSuccessor(view, SESSION_A, bound);
        equal(helper?.sessionId ?? null, server);
        if (helper !== null) equal(helper.start.sessionId, helper.sessionId);
      }
      if (slice) sliced += 1;
      if (slice && server !== null) slicedLinked += 1;
      if (server !== null) linked += 1;
      if (server !== null && chains.some((entry) => SESSIONS[entry.to] === server)) chained += 1;
    }),
    1000,
  );
  // 门槛远低于固定种子下量到的比例（见交接），换种子也不会因此失败。
  t.diagnostic(
    `${linked} of ${runs} runs linked a successor, ${chained} through a two-step chain; ${sliced} also compared the slice, ${slicedLinked} of them linked`,
  );
  ok(linked * 10 >= runs);
  ok(chained * 40 >= runs);
  ok(sliced * 4 >= runs);
  ok(slicedLinked * 50 >= runs);
});
