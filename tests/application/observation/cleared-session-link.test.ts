import { equal, throws } from "node:assert/strict";
import { test } from "node:test";

import {
  CLEARED_SESSION_CHAIN_MAXIMUM,
  type ClearedSessionRecordFacts,
  createClearedSessionLinkBuilder,
  NO_CLEARED_SESSION_LINKS,
} from "../../../src/application/observation/cleared-session-link.js";
import { isWakeflowError } from "../../../src/kernel/error.js";
import {
  CLEARED_SESSION_CASES,
  fact,
  OTHER_PROCESS,
  PROCESS,
  SESSION_A,
  SESSION_B,
  SESSION_C,
} from "./cleared-session.fixture.js";

/**
 * 级别 0（纯逻辑）：清空过的会话的链接（open-items Y22）。status 认出被清空的绑定窗口靠 `successorOf`——绑定会话
 * 以 `clear` 结束、同一个宿主进程在那之后最近的开始属于一个由清空开始、没有绑定的会话；运行时身份靠
 * `runtimeSessionOf` 沿清空链往回继承，重新接上的窗口仍按它所在进程的制品判过期。没有目录或时间的推测：
 * 进程号缺一条就没有链接。
 */

function linksOf(records: readonly ClearedSessionRecordFacts[], maximum = 64) {
  const builder = createClearedSessionLinkBuilder(maximum);
  for (const record of records) builder.add(record);
  return builder.build();
}

test("successorOf：每组记录向量给出规则说的那个接续，或者没有", () => {
  for (const entry of CLEARED_SESSION_CASES) {
    // 记录的读入次序不影响结果：目录列举的次序不是时间序。
    for (const records of [entry.records, [...entry.records].reverse()]) {
      equal(
        linksOf(records).successorOf(SESSION_A, new Set(entry.bound)),
        entry.successor,
        entry.name,
      );
    }
  }
});

test("predecessorOf 与 runtimeSessionOf：由清空开始的会话取同一个进程里清空前那个会话的运行时，沿链有界地往回找", () => {
  const records = [
    fact(SESSION_A, "session-start", 0, { startSource: "startup", hostProcessId: PROCESS }),
    fact(SESSION_A, "session-end", 20, { endReason: "clear", hostProcessId: PROCESS }),
    fact(SESSION_B, "session-start", 21, { startSource: "clear", hostProcessId: PROCESS }),
    fact(SESSION_B, "session-end", 40, { endReason: "clear", hostProcessId: PROCESS }),
    fact(SESSION_C, "session-start", 41, { startSource: "clear", hostProcessId: PROCESS }),
  ];
  const links = linksOf(records);
  const loads = (sessionId: string) => sessionId === SESSION_A;
  equal(links.predecessorOf(SESSION_B), SESSION_A);
  equal(links.predecessorOf(SESSION_C), SESSION_B);
  equal(links.predecessorOf(SESSION_A), null, "A started with the process");
  equal(links.runtimeSessionOf(SESSION_A, loads), SESSION_A);
  equal(links.runtimeSessionOf(SESSION_B, loads), SESSION_A);
  equal(links.runtimeSessionOf(SESSION_C, loads), SESSION_A);
  equal(
    links.runtimeSessionOf(SESSION_C, () => false),
    null,
  );

  // 清空了两次才重新接上：B 没有结束记录（它没有绑定），C 往回直接连到 A。
  const twice = linksOf([
    ...records.slice(0, 3),
    fact(SESSION_C, "session-start", 41, { startSource: "clear", hostProcessId: PROCESS }),
  ]);
  equal(twice.predecessorOf(SESSION_C), SESSION_A);

  // 别的进程里的清空结束不是前一个会话。
  const elsewhere = linksOf([
    fact(SESSION_A, "session-end", 20, { endReason: "clear", hostProcessId: OTHER_PROCESS }),
    fact(SESSION_B, "session-start", 21, { startSource: "clear", hostProcessId: PROCESS }),
  ]);
  equal(elsewhere.predecessorOf(SESSION_B), null);
  // 没有进程号的开始连不回去。
  const anonymous = linksOf([
    fact(SESSION_A, "session-end", 20, { endReason: "clear", hostProcessId: PROCESS }),
    fact(SESSION_B, "session-start", 21, { startSource: "clear" }),
  ]);
  equal(anonymous.predecessorOf(SESSION_B), null);
});

test("runtimeSessionOf 的链长有上限：比上限更长的清空链不再往回找", () => {
  const sessions = Array.from(
    { length: CLEARED_SESSION_CHAIN_MAXIMUM + 2 },
    (_, index) => `eeeeeeee-0000-4000-8000-${String(index).padStart(12, "0")}`,
  );
  const records: ClearedSessionRecordFacts[] = [];
  sessions.forEach((sessionId, index) => {
    records.push(
      fact(sessionId, "session-start", index * 10, {
        startSource: index === 0 ? "startup" : "clear",
        hostProcessId: PROCESS,
      }),
    );
    records.push(
      fact(sessionId, "session-end", index * 10 + 5, {
        endReason: "clear",
        hostProcessId: PROCESS,
      }),
    );
  });
  const links = linksOf(records);
  const first = sessions[0] ?? "";
  const loads = (sessionId: string) => sessionId === first;
  equal(links.runtimeSessionOf(sessions[CLEARED_SESSION_CHAIN_MAXIMUM] ?? "", loads), first);
  equal(links.runtimeSessionOf(sessions[CLEARED_SESSION_CHAIN_MAXIMUM + 1] ?? "", loads), null);
});

test("进程聚合与会话聚合同一个上限：超过时以 observation-session-limit 失败；读不出时什么都连不上", () => {
  throws(
    () =>
      linksOf(
        [
          fact(SESSION_A, "session-start", 0, { hostProcessId: PROCESS }),
          fact(SESSION_B, "session-start", 1, { hostProcessId: OTHER_PROCESS }),
        ],
        1,
      ),
    (error: unknown) => isWakeflowError(error) && error.reason === "observation-session-limit",
  );
  equal(NO_CLEARED_SESSION_LINKS.successorOf(SESSION_A, new Set()), null);
  equal(NO_CLEARED_SESSION_LINKS.predecessorOf(SESSION_B), null);
});
