import { deepEqual, equal, throws } from "node:assert/strict";
import { test } from "node:test";

import { switchedByRecords } from "../../../src/application/observation/window-facts.js";
import {
  createWindowSessionFactsBuilder,
  NO_WINDOW_SESSION_FACTS,
  type WindowSessionRecordFacts,
} from "../../../src/application/observation/window-session-facts.js";
import { parseSha256Digest } from "../../../src/foundation/crypto/sha256.js";
import { isWakeflowError } from "../../../src/kernel/error.js";
import type { HostHookEvent } from "../../../src/kernel/hook-observations.js";
import {
  CLEARED_SESSION_CASES,
  OTHER_PROCESS,
  PROCESS,
  SESSION_A,
  SESSION_B,
  SESSION_C,
  SESSION_X,
} from "./cleared-session.fixture.js";

/**
 * 级别 0（纯逻辑）：一个会话的窗口事实，每一项只有一处定义（1.4.10 设计 4.2）。status 与登记工具都用这一份：
 * 结束了没有、是不是被清空（W4、Y25）；对话过没有（W41）；会话在哪份制品下启动（B14，规则不变，沿清空链继承）；
 * 清空之后的接续（与 tmux 助手共用的记录向量）；会话所在的进程后来跑了谁（会话内 `/resume`，与新进程用了同一个
 * 进程号分开）。记录的读入次序不影响结果。
 */

const OLD = parseSha256Digest(`sha256:${"a".repeat(64)}`);
const NEW = parseSha256Digest(`sha256:${"b".repeat(64)}`);

let sequence = 0;

function at(second: number): string {
  return new Date(Date.UTC(2026, 11, 1, 9, 0, second)).toISOString();
}

function record(
  sessionId: string,
  event: HostHookEvent,
  second: number,
  extra: Partial<
    Pick<
      WindowSessionRecordFacts,
      "startSource" | "endReason" | "hostProcessId" | "artifactManifestDigest" | "artifactVersion"
    >
  > = {},
): WindowSessionRecordFacts {
  sequence += 1;
  return Object.freeze({
    sessionId,
    event,
    recordedAt: at(second),
    recordId: `00000000-0000-4000-8000-${String(sequence).padStart(12, "0")}`,
    startSource: extra.startSource ?? null,
    endReason: extra.endReason ?? null,
    hostProcessId: extra.hostProcessId ?? null,
    artifactManifestDigest: extra.artifactManifestDigest ?? null,
    artifactVersion: extra.artifactVersion ?? null,
  });
}

function indexOf(records: readonly WindowSessionRecordFacts[], maximum = 64) {
  const builder = createWindowSessionFactsBuilder(maximum);
  for (const entry of records) builder.add(entry);
  return builder.build();
}

/** 正序与倒序各建一次：目录列举的次序不是时间序。 */
function bothOrders(records: readonly WindowSessionRecordFacts[]) {
  return [indexOf(records), indexOf([...records].reverse())];
}

test("结束了没有（W4）：最新的结束晚于最新的开始才算；同一毫秒里开始在后；清空的结束单独认出（Y25）", () => {
  const cases: readonly [string, readonly WindowSessionRecordFacts[], "clear" | "other" | null][] =
    [
      ["no end", [record(SESSION_A, "session-start", 0)], null],
      [
        "an end after the start",
        [record(SESSION_A, "session-start", 0), record(SESSION_A, "session-end", 5)],
        "other",
      ],
      [
        "a resume after the end reopens it",
        [
          record(SESSION_A, "session-start", 0),
          record(SESSION_A, "session-end", 5),
          record(SESSION_A, "session-start", 6, { startSource: "resume" }),
        ],
        null,
      ],
      [
        "a start in the same millisecond as the end wins",
        [record(SESSION_A, "session-end", 5), record(SESSION_A, "session-start", 5)],
        null,
      ],
      [
        "an end by clear",
        [
          record(SESSION_A, "session-start", 0),
          record(SESSION_A, "session-end", 5, { endReason: "clear" }),
        ],
        "clear",
      ],
      [
        "the latest end decides the reason",
        [
          record(SESSION_A, "session-start", 0),
          record(SESSION_A, "session-end", 5, { endReason: "clear" }),
          record(SESSION_A, "session-start", 6, { startSource: "resume" }),
          record(SESSION_A, "session-end", 9, { endReason: "prompt_input_exit" }),
        ],
        "other",
      ],
      ["an end without any start", [record(SESSION_A, "session-end", 5)], "other"],
    ];
  for (const [name, records, expected] of cases) {
    for (const index of bothOrders(records)) equal(index.endedBy(SESSION_A), expected, name);
  }
});

test("对话过没有（W41）：保留期里有过 user-prompt-submit 记录；停止与通知不算", () => {
  const index = indexOf([
    record(SESSION_A, "session-start", 0),
    record(SESSION_A, "user-prompt-submit", 1),
    record(SESSION_B, "session-start", 0),
    record(SESSION_B, "stop", 2),
    record(SESSION_B, "notification", 3),
  ]);
  equal(index.conversed(SESSION_A), true);
  equal(index.conversed(SESSION_B), false);
  equal(index.conversed(SESSION_C), false);
});

test("会话在哪份制品下启动（B14）：只认进程启动的开始，清空与压缩不重新装载；由清空开始的会话沿链继承", () => {
  const records = [
    record(SESSION_A, "session-start", 0, {
      startSource: "startup",
      hostProcessId: PROCESS,
      artifactManifestDigest: OLD,
      artifactVersion: "1.4.9",
    }),
    // 压缩：同一个进程里的继续，观察器的摘要已是新的，但服务没有重新装载。
    record(SESSION_A, "session-start", 10, {
      startSource: "compact",
      hostProcessId: PROCESS,
      artifactManifestDigest: NEW,
      artifactVersion: "1.4.10",
    }),
    record(SESSION_A, "session-end", 20, { endReason: "clear", hostProcessId: PROCESS }),
    record(SESSION_B, "session-start", 21, {
      startSource: "clear",
      hostProcessId: PROCESS,
      artifactManifestDigest: NEW,
      artifactVersion: "1.4.10",
    }),
    // 没有来源的开始（Codex、更早的记录）算一次进程启动。
    record(SESSION_C, "session-start", 30, {
      artifactManifestDigest: NEW,
      artifactVersion: "1.4.10",
    }),
  ];
  for (const index of bothOrders(records)) {
    deepEqual(index.runtimeOf(SESSION_A), { manifestDigest: OLD, version: "1.4.9" });
    deepEqual(index.runtimeOf(SESSION_B), { manifestDigest: OLD, version: "1.4.9" });
    deepEqual(index.runtimeOf(SESSION_C), { manifestDigest: NEW, version: "1.4.10" });
    equal(index.runtimeOf(SESSION_X), null);
  }
  // 由清空开始、链上找不到进程启动记录：没有运行时。
  equal(
    indexOf([
      record(SESSION_B, "session-start", 21, { startSource: "clear", hostProcessId: PROCESS }),
    ]).runtimeOf(SESSION_B),
    null,
  );
});

test("清空之后的接续：与 tmux 助手共用的每一组记录向量给出同一个结果", () => {
  for (const entry of CLEARED_SESSION_CASES) {
    const records = entry.records.map((fact) => ({
      ...fact,
      artifactManifestDigest: null,
      artifactVersion: null,
    }));
    for (const index of bothOrders(records)) {
      equal(index.links.successorOf(SESSION_A, new Set(entry.bound)), entry.successor, entry.name);
    }
  }
});

test("进程后来跑了谁：会话内的 /resume 与清空都算接着跑了别的会话；新进程用了同一个进程号、绑定在别处的会话、没有进程号都不算", () => {
  const started = record(SESSION_A, "session-start", 0, {
    startSource: "startup",
    hostProcessId: PROCESS,
  });
  const resumed = record(SESSION_X, "session-start", 30, {
    startSource: "resume",
    hostProcessId: PROCESS,
  });
  for (const index of bothOrders([started, record(SESSION_A, "user-prompt-submit", 5), resumed])) {
    deepEqual(index.movedOnFrom(SESSION_A, new Set([SESSION_A])), {
      sessionId: SESSION_X,
      startSource: "resume",
    });
    // 换进来的会话绑在别的窗口上：不是这个窗口换了对话。
    equal(index.movedOnFrom(SESSION_A, new Set([SESSION_A, SESSION_X])), null);
  }
  const cleared = indexOf([
    started,
    record(SESSION_A, "session-end", 20, { endReason: "clear", hostProcessId: PROCESS }),
    record(SESSION_B, "session-start", 21, { startSource: "clear", hostProcessId: PROCESS }),
  ]);
  deepEqual(cleared.movedOnFrom(SESSION_A, new Set([SESSION_A])), {
    sessionId: SESSION_B,
    startSource: "clear",
  });
  // 窗格被关掉之后，另一个新进程拿到了同一个进程号：来源是 startup，不是切换。
  const reused = indexOf([
    started,
    record(SESSION_A, "session-end", 20, { hostProcessId: PROCESS }),
    record(SESSION_X, "session-start", 40, { startSource: "startup", hostProcessId: PROCESS }),
  ]);
  equal(reused.movedOnFrom(SESSION_A, new Set([SESSION_A])), null);
  // 会话后来在别的进程里恢复：它最近一次开始的进程跑的还是它。
  const moved = indexOf([
    started,
    resumed,
    record(SESSION_A, "session-start", 50, { startSource: "resume", hostProcessId: OTHER_PROCESS }),
  ]);
  equal(moved.movedOnFrom(SESSION_A, new Set([SESSION_A])), null);
  // 开始记录没有进程号：说不出。
  equal(
    indexOf([record(SESSION_A, "session-start", 0), resumed]).movedOnFrom(SESSION_A, new Set()),
    null,
  );
});

test("只凭记录的换了对话沿清空链走不设步数上限（1.4.11 B6 的评审 S1）：`/resume` 之后在换进来的对话里清空九次仍是换了对话；绑定会话自己清空九次是被清空，不是换了对话；绕回来的异常记录说不出、按不算", () => {
  const bound = new Set([SESSION_A]);
  const started = record(SESSION_A, "session-start", 0, {
    startSource: "startup",
    hostProcessId: PROCESS,
  });
  const chain = (first: string, second: number): WindowSessionRecordFacts[] => {
    const records: WindowSessionRecordFacts[] = [];
    let previous = first;
    for (let index = 1; index <= 9; index += 1) {
      const next = `eeeeeeee-${String(index).padStart(4, "0")}-4000-8000-000000000000`;
      records.push(
        record(previous, "session-end", second + index * 2, {
          endReason: "clear",
          hostProcessId: PROCESS,
        }),
        record(next, "session-start", second + index * 2 + 1, {
          startSource: "clear",
          hostProcessId: PROCESS,
        }),
      );
      previous = next;
    }
    return records;
  };
  // `/resume B`，然后在 B 里接连清空九次：进程跑的是第九个，往回走九步到 B 就到头，走不到 A。
  const switched = [
    started,
    record(SESSION_B, "session-start", 10, { startSource: "resume", hostProcessId: PROCESS }),
    ...chain(SESSION_B, 10),
  ];
  for (const index of bothOrders(switched)) {
    equal(switchedByRecords(index, SESSION_A, bound), true);
  }
  // A 自己接连清空九次：是被清空的窗口（接续是第九个），不是换了对话。
  const cleared = [started, ...chain(SESSION_A, 10)];
  for (const index of bothOrders(cleared)) {
    equal(index.links.successorOf(SESSION_A, bound), "eeeeeeee-0009-4000-8000-000000000000");
    equal(switchedByRecords(index, SESSION_A, bound), false);
  }
  // 异常的记录：B 与 C 在不同时候被清空开始与结束，链绕回来——走过的会话不走第二次，说不出，按不算。
  const looped = [
    started,
    record(SESSION_B, "session-end", 20, { endReason: "clear", hostProcessId: PROCESS }),
    record(SESSION_C, "session-start", 21, { startSource: "clear", hostProcessId: PROCESS }),
    record(SESSION_C, "session-end", 30, { endReason: "clear", hostProcessId: PROCESS }),
    record(SESSION_B, "session-start", 31, { startSource: "clear", hostProcessId: PROCESS }),
    record(SESSION_C, "session-start", 40, { startSource: "clear", hostProcessId: PROCESS }),
  ];
  for (const index of bothOrders(looped)) {
    equal(switchedByRecords(index, SESSION_A, bound), false);
  }
});

test("会话数超过上限以 observation-session-limit 失败；读不出时什么事实都没有", () => {
  throws(
    () => indexOf([record(SESSION_A, "stop", 0), record(SESSION_B, "stop", 1)], 1),
    (error: unknown) => isWakeflowError(error) && error.reason === "observation-session-limit",
  );
  equal(NO_WINDOW_SESSION_FACTS.endedBy(SESSION_A), null);
  equal(NO_WINDOW_SESSION_FACTS.conversed(SESSION_A), false);
  equal(NO_WINDOW_SESSION_FACTS.runtimeOf(SESSION_A), null);
  equal(NO_WINDOW_SESSION_FACTS.movedOnFrom(SESSION_A, new Set()), null);
  equal(NO_WINDOW_SESSION_FACTS.links.successorOf(SESSION_A, new Set()), null);
});
