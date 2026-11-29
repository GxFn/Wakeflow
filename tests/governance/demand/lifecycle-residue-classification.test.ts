import { deepEqual, equal } from "node:assert/strict";
import { test } from "node:test";

import {
  classifyLifecycleResidue,
  deriveLifecycleIds,
  type LifecycleArchiveFact,
  type LifecycleClaimFact,
  type LifecycleJournalFact,
  type LifecycleResidue,
  type LifecycleResidueFacts,
  type LifecycleRootFact,
  lifecycleResidueAction,
  lifecycleResidueRoute,
} from "../../../src/governance/demand/demand-interruption.js";

/**
 * 级别 0（纯逻辑）：一个做到一半的完成、取消或续接只凭工作区怎样收场（open-items B21，设计第 2 节的状态表）。
 *
 * 每一行是设计表里的一个步骤前缀（T0 到 T5、K0 到 K3），逐行乘上日志的四种状态——能用并对得上、能用却与
 * 工作区矛盾、不能用、不在——断言判定与 status 点名的出口；再加上只有外来改动才造得出的 X1 到 X6 与名字下
 * 不是普通文件的日志。事实直接构造，不读文件。
 */

const D = "demand_0d1e2f3a-4b5c-4d6e-8f70-8192a3b4c5d6";
const OTHER = "demand_6d5c4b3a-2f1e-4d0c-9b8a-796857463524";
const SOURCE = "requirement_11111111-1111-4111-8111-111111111111";
const ATTACHED = "requirement_22222222-2222-4222-8222-222222222222";
const NEW_SUPPLEMENT = "requirement_33333333-3333-4333-8333-333333333333";
const MANIFEST = `sha256:${"a".repeat(64)}`;
const OTHER_MANIFEST = `sha256:${"b".repeat(64)}`;
const FOREIGN_EVENT = "demand-event_99999999-9999-4999-8999-999999999999";

/** 终态事件在修订号 r + 1：派生的标识与流里的最后一个事件。 */
const R = 9;
const completeEvent = deriveLifecycleIds(D, "complete", R).eventId;
const cancelEvent = deriveLifecycleIds(D, "cancel", R).eventId;
/** 续接从修订号 a 的归档放回。 */
const A = R + 1;

const claim = (
  requirementId: string,
  status: LifecycleClaimFact["status"],
  holder: string | null = D,
): LifecycleClaimFact => ({ requirementId, status, holder });

const ABSENT_JOURNAL: LifecycleJournalFact = { status: "absent" };
const UNUSABLE_JOURNAL: LifecycleJournalFact = { status: "unusable" };
const NOT_A_FILE: LifecycleJournalFact = { status: "not-a-file" };

function terminalJournal(
  action: "complete" | "cancel",
  eventId: string,
  expectedStreamRevision = R,
): LifecycleJournalFact {
  return { status: "usable", action, eventId, expectedStreamRevision, archiveManifestDigest: null };
}

function continueJournal(archiveManifestDigest: string): LifecycleJournalFact {
  return {
    status: "usable",
    action: "continue",
    eventId: deriveLifecycleIds(D, "continue", A).eventId,
    expectedStreamRevision: A,
    archiveManifestDigest,
  };
}

const loads = (
  lifecycle: "active" | "completed" | "cancelled",
  streamRevision: number,
  lastEventId: string,
): LifecycleRootFact => ({ status: "loads", lifecycle, streamRevision, lastEventId });

const archive = (
  outcome: "completed" | "cancelled",
  terminalEventId: string,
  terminalStreamRevision = R + 1,
  manifestDigest = MANIFEST,
): LifecycleArchiveFact => ({ outcome, terminalEventId, terminalStreamRevision, manifestDigest });

function facts(
  fields: Partial<LifecycleResidueFacts> & Pick<LifecycleResidueFacts, "root">,
): LifecycleResidueFacts {
  return {
    demandId: D,
    journal: ABSENT_JOURNAL,
    archive: null,
    claims: [],
    continuation: null,
    ...fields,
  };
}

const NONE: LifecycleResidue = { kind: "none" };
const replay = (action: "complete" | "cancel" | "continue", routed = true): LifecycleResidue => ({
  kind: "replay",
  action,
  routed,
});
const finish = (action: "complete" | "cancel", sealed: boolean): LifecycleResidue => ({
  kind: "finish-terminal",
  action,
  sealed,
});
const settleAbsent = (action: "complete" | "cancel", residue = true): LifecycleResidue => ({
  kind: "settle-absent",
  action,
  residue,
});
const ABSENT_ROOT: LifecycleRootFact = { status: "absent", temporaryTrees: false };
const ABSENT_ROOT_WITH_TREES: LifecycleRootFact = { status: "absent", temporaryTrees: true };
const UNDO: LifecycleResidue = { kind: "undo-continue" };
const FINISH_CONTINUE: LifecycleResidue = { kind: "finish-continue" };

/** 一行：同一个工作区状态上，日志的四种状态各自的判定。 */
interface Row {
  readonly label: string;
  readonly state: Omit<LifecycleResidueFacts, "journal" | "demandId">;
  readonly bound: LifecycleJournalFact;
  readonly contradicted: LifecycleJournalFact;
  readonly whenBound: LifecycleResidue;
  /** 日志与工作区矛盾、不能用或不在时（不在另有规定时见 `whenAbsent`）。 */
  readonly derived: LifecycleResidue;
  readonly whenAbsent?: LifecycleResidue;
}

function check(row: Row): void {
  const cases: readonly (readonly [string, LifecycleJournalFact, LifecycleResidue])[] = [
    ["能用并对得上", row.bound, row.whenBound],
    ["能用却与工作区矛盾", row.contradicted, row.derived],
    ["不能用", UNUSABLE_JOURNAL, row.derived],
    ["不在", ABSENT_JOURNAL, row.whenAbsent ?? row.derived],
  ];
  for (const [journalLabel, journal, expected] of cases) {
    deepEqual(
      classifyLifecycleResidue({ demandId: D, journal, ...row.state }),
      expected,
      `${row.label} / ${journalLabel}`,
    );
  }
}

for (const [action, outcome, lifecycle, event] of [
  ["complete", "completed", "completed", completeEvent],
  ["cancel", "cancelled", "cancelled", cancelEvent],
] as const) {
  const settled = claim(SOURCE, action === "complete" ? "archived" : "withdrawn");
  test(`${action}：T0 到 T5 每一个步骤前缀乘以日志的四种状态`, () => {
    const rows: readonly Row[] = [
      {
        label: "T0 只写了日志（根 active、认领都在）",
        state: {
          root: loads("active", R, FOREIGN_EVENT),
          archive: null,
          claims: [claim(SOURCE, "claimed")],
          continuation: null,
        },
        // 终态事件还没提交的计划不论修订号都照 1.4.4 重放（流已经前进时由追加答 stream-advanced）。
        bound: terminalJournal(action, event, R - 3),
        contradicted: continueJournal(MANIFEST),
        whenBound: replay(action, false),
        derived: NONE,
      },
      {
        label: "T1 终态事件已提交、归档没封",
        state: {
          root: loads(lifecycle, R + 1, event),
          archive: null,
          claims: [claim(SOURCE, "claimed"), claim(ATTACHED, "claimed")],
          continuation: null,
        },
        bound: terminalJournal(action, event),
        contradicted: terminalJournal(action, FOREIGN_EVENT),
        whenBound: replay(action),
        derived: finish(action, false),
      },
      {
        label: "T1，此前一轮完成留下的归档在更早的修订号上",
        state: {
          root: loads(lifecycle, R + 1, event),
          archive: archive("completed", FOREIGN_EVENT, R - 4),
          claims: [claim(SOURCE, "claimed")],
          continuation: null,
        },
        bound: terminalJournal(action, event),
        contradicted: continueJournal(MANIFEST),
        whenBound: replay(action),
        derived: finish(action, false),
      },
      {
        label: "T2 归档已封、认领没动",
        state: {
          root: loads(lifecycle, R + 1, event),
          archive: archive(outcome, event),
          claims: [claim(SOURCE, "claimed")],
          continuation: null,
        },
        bound: terminalJournal(action, event),
        contradicted: terminalJournal(action, FOREIGN_EVENT),
        whenBound: replay(action),
        derived: finish(action, true),
      },
      {
        label: "T3a 源需求包已到位、并入的包还没有",
        state: {
          root: loads(lifecycle, R + 1, event),
          archive: archive(outcome, event),
          claims: [settled, claim(ATTACHED, "claimed")],
          continuation: null,
        },
        bound: terminalJournal(action, event),
        contradicted: terminalJournal(action === "complete" ? "cancel" : "complete", event),
        whenBound: replay(action),
        derived: finish(action, true),
      },
      {
        label: "T3/T4 认领都已到位（取消的工作声明可能还没放）",
        state: {
          root: loads(lifecycle, R + 1, event),
          archive: archive(outcome, event),
          claims: [settled],
          continuation: null,
        },
        bound: terminalJournal(action, event),
        contradicted: terminalJournal(action, FOREIGN_EVENT),
        whenBound: replay(action),
        derived: finish(action, true),
      },
      {
        label: "T5r 根已改名退役、退役树还在",
        state: {
          root: ABSENT_ROOT_WITH_TREES,
          archive: archive(outcome, event),
          claims: [settled],
          continuation: null,
        },
        bound: terminalJournal(action, event),
        contradicted: terminalJournal(action, FOREIGN_EVENT),
        whenBound: replay(action),
        // 日志不在时退役树就是信号（R5）：照样点名、清掉它。
        derived: settleAbsent(action),
      },
      {
        label: "T5 根已删（日志不在就是正常的归档状态，不点名，recover 照 1.4.4 读回回执）",
        state: {
          root: ABSENT_ROOT,
          archive: archive(outcome, event),
          claims: [settled],
          continuation: null,
        },
        bound: terminalJournal(action, event),
        contradicted: terminalJournal(action, FOREIGN_EVENT),
        whenBound: replay(action),
        derived: settleAbsent(action),
        whenAbsent: settleAbsent(action, false),
      },
    ];
    for (const row of rows) check(row);
  });
}

test("continue：K0 到 K3 每一个步骤前缀乘以日志的四种状态", () => {
  const archived = claim(SOURCE, "archived");
  const completedArchive = archive("completed", completeEvent, A);
  const continuation = { archiveManifestDigest: MANIFEST, supplementRequirementId: NEW_SUPPLEMENT };
  const reclaimed: Row["state"] = {
    root: loads("active", A + 1, FOREIGN_EVENT),
    archive: completedArchive,
    claims: [claim(SOURCE, "claimed"), claim(NEW_SUPPLEMENT, "claimed")],
    continuation,
  };
  const rows: readonly Row[] = [
    {
      label: "K0 只写了日志（与 T5 同一个盘面）",
      state: {
        root: ABSENT_ROOT,
        archive: completedArchive,
        claims: [archived],
        continuation: null,
      },
      bound: continueJournal(MANIFEST),
      contradicted: continueJournal(OTHER_MANIFEST),
      whenBound: replay("continue"),
      derived: settleAbsent("complete"),
      whenAbsent: settleAbsent("complete", false),
    },
    {
      label: "K1c 放回的候选树建了一半（与 T5r 同一个盘面）",
      state: {
        root: ABSENT_ROOT_WITH_TREES,
        archive: completedArchive,
        claims: [archived],
        continuation: null,
      },
      bound: continueJournal(MANIFEST),
      contradicted: continueJournal(OTHER_MANIFEST),
      whenBound: replay("continue"),
      derived: settleAbsent("complete"),
    },
    {
      label: "K1r 根放回了、可重建目录没补齐",
      state: {
        root: { status: "unloadable", rebuildableMissing: true },
        archive: completedArchive,
        claims: [archived],
        continuation: null,
      },
      bound: continueJournal(MANIFEST),
      contradicted: continueJournal(OTHER_MANIFEST),
      whenBound: replay("continue"),
      derived: UNDO,
    },
    {
      label: "K1 根放回了、续接事件没写（与 T3 同一个盘面）",
      state: {
        root: loads("completed", A, completeEvent),
        archive: completedArchive,
        claims: [archived],
        continuation: null,
      },
      bound: continueJournal(MANIFEST),
      contradicted: continueJournal(OTHER_MANIFEST),
      whenBound: replay("continue"),
      derived: finish("complete", true),
    },
    {
      label: "K2 续接事件已写、认领一个都没回来",
      state: {
        root: loads("active", A + 1, FOREIGN_EVENT),
        archive: completedArchive,
        claims: [archived, claim(ATTACHED, "archived"), claim(NEW_SUPPLEMENT, "pending", null)],
        continuation,
      },
      bound: continueJournal(MANIFEST),
      contradicted: continueJournal(OTHER_MANIFEST),
      whenBound: replay("continue"),
      derived: FINISH_CONTINUE,
    },
    {
      label: "K3a 源需求包回来了、并入的包与这次的 supplement 还没有",
      state: {
        root: loads("active", A + 3, FOREIGN_EVENT),
        archive: completedArchive,
        claims: [
          claim(SOURCE, "claimed"),
          claim(ATTACHED, "archived"),
          claim(NEW_SUPPLEMENT, "pending", null),
        ],
        continuation,
      },
      bound: continueJournal(MANIFEST),
      contradicted: continueJournal(OTHER_MANIFEST),
      whenBound: replay("continue"),
      derived: FINISH_CONTINUE,
    },
    {
      label: "K3 认领都回来了（日志只是没删）",
      state: reclaimed,
      bound: continueJournal(MANIFEST),
      contradicted: continueJournal(OTHER_MANIFEST),
      whenBound: replay("continue"),
      derived: NONE,
    },
  ];
  for (const row of rows) check(row);
  // K3 上一份终态事件还没提交的计划：照旧可以重放，不点名。
  deepEqual(
    classifyLifecycleResidue({
      demandId: D,
      journal: terminalJournal("complete", FOREIGN_EVENT, A + 1),
      ...reclaimed,
    }),
    replay("complete", false),
  );
});

test("X1 无主的日志：根与归档都没有；连日志都没有就什么都不是", () => {
  for (const journal of [
    UNUSABLE_JOURNAL,
    terminalJournal("complete", completeEvent),
    continueJournal(MANIFEST),
  ]) {
    deepEqual(classifyLifecycleResidue(facts({ root: ABSENT_ROOT_WITH_TREES, journal })), {
      kind: "orphan",
    });
  }
  deepEqual(classifyLifecycleResidue(facts({ root: ABSENT_ROOT })), NONE);
});

function undecidedDetails(input: LifecycleResidueFacts): unknown {
  const residue = classifyLifecycleResidue(input);
  equal(residue.kind, "undecided", JSON.stringify(residue));
  return residue.kind === "undecided" ? residue.details : null;
}

test("X2 到 X6 与名字下不是普通文件的日志：判定为 undecided，details 列出根、归档、认领与日志", () => {
  // X2：根已退役、还留着日志或临时目录，认领却不是归档的结局说的样子。没有任何残留时照 1.4.4 不在这里判。
  deepEqual(
    classifyLifecycleResidue(
      facts({
        root: ABSENT_ROOT,
        archive: archive("completed", completeEvent),
        claims: [claim(SOURCE, "claimed")],
      }),
    ),
    settleAbsent("complete", false),
  );
  equal(
    classifyLifecycleResidue(
      facts({
        root: ABSENT_ROOT_WITH_TREES,
        archive: archive("completed", completeEvent),
        claims: [claim(SOURCE, "claimed")],
      }),
    ).kind,
    "undecided",
  );
  deepEqual(
    undecidedDetails(
      facts({
        root: ABSENT_ROOT,
        journal: UNUSABLE_JOURNAL,
        archive: archive("completed", completeEvent),
        claims: [claim(SOURCE, "claimed")],
      }),
    ),
    { root: "absent", archive: "completed", claim: "claimed", journal: "file" },
  );
  // X3：终态的根，名字是这个修订号的归档却不绑定这个终态事件。
  deepEqual(
    undecidedDetails(
      facts({
        root: loads("completed", R + 1, completeEvent),
        archive: archive("completed", FOREIGN_EVENT, R + 1),
        claims: [claim(SOURCE, "claimed")],
      }),
    ),
    { root: "completed", archive: "unbound", claim: "claimed", journal: "absent" },
  );
  // 终态事件不是这份代码写的（标识不是派生的那一个），也没有归档。
  deepEqual(
    undecidedDetails(
      facts({ root: loads("cancelled", R + 1, FOREIGN_EVENT), claims: [claim(SOURCE, "claimed")] }),
    ),
    { root: "cancelled", archive: "none", claim: "claimed", journal: "absent" },
  );
  // X4：根是 active、包由它归档着，找不到从最近归档续接的事件。
  deepEqual(
    undecidedDetails(
      facts({
        root: loads("active", A + 1, FOREIGN_EVENT),
        archive: archive("completed", completeEvent, A),
        claims: [claim(SOURCE, "archived")],
      }),
    ),
    { root: "active", archive: "unbound", claim: "archived", journal: "absent" },
  );
  // X5：根打不开、可重建目录都在（不是续接放回能留下的样子）；或少了它们而归档是取消。
  deepEqual(
    undecidedDetails(
      facts({
        root: { status: "unloadable", rebuildableMissing: false },
        journal: UNUSABLE_JOURNAL,
        archive: archive("completed", completeEvent),
        claims: [claim(SOURCE, "archived")],
      }),
    ),
    { root: "unloadable", archive: "completed", claim: "archived", journal: "file" },
  );
  equal(
    classifyLifecycleResidue(
      facts({
        root: { status: "unloadable", rebuildableMissing: true },
        archive: archive("cancelled", cancelEvent),
        claims: [claim(SOURCE, "withdrawn")],
      }),
    ).kind,
    "undecided",
  );
  // X6：认领被别的 Demand 持有。
  deepEqual(
    undecidedDetails(
      facts({
        root: loads("completed", R + 1, completeEvent),
        claims: [claim(SOURCE, "claimed", OTHER)],
      }),
    ),
    { root: "completed", archive: "none", claim: "other-demand", journal: "absent" },
  );
  equal(
    classifyLifecycleResidue(
      facts({
        root: loads("active", A + 1, FOREIGN_EVENT),
        archive: archive("completed", completeEvent, A),
        claims: [claim(SOURCE, "archived"), claim(ATTACHED, "pending", null)],
        continuation: { archiveManifestDigest: MANIFEST, supplementRequirementId: NEW_SUPPLEMENT },
      }),
    ).kind,
    "undecided",
    "pending 只对这一次续接并入的 supplement 包合理",
  );
  // 名字下不是普通文件：哪一种盘面都不碰它。
  deepEqual(
    undecidedDetails(
      facts({
        root: loads("completed", R + 1, completeEvent),
        journal: NOT_A_FILE,
        claims: [claim(SOURCE, "claimed")],
      }),
    ),
    { root: "completed", archive: "none", claim: "claimed", journal: "not-a-file" },
  );
});

test("出口：能用的日志是 lifecycle-journal-pending 一类，按工作区收场的是 unusable 一类；续接没写事件的退回由 complete 接手", () => {
  const cases: readonly (readonly [LifecycleResidue, unknown])[] = [
    [replay("cancel"), { kind: "lifecycle", action: "cancel", journal: "usable" }],
    [replay("complete", false), null],
    [finish("complete", false), { kind: "lifecycle", action: "complete", journal: "unusable" }],
    [finish("cancel", true), { kind: "lifecycle", action: "cancel", journal: "unusable" }],
    [settleAbsent("cancel"), { kind: "lifecycle", action: "cancel", journal: "unusable" }],
    [settleAbsent("cancel", false), null],
    [UNDO, { kind: "lifecycle", action: "complete", journal: "unusable" }],
    [FINISH_CONTINUE, { kind: "lifecycle", action: "continue", journal: "unusable" }],
    [NONE, null],
    [{ kind: "orphan" }, null],
    [
      {
        kind: "undecided",
        details: { root: "absent", archive: "none", claim: "unknown", journal: "file" },
      },
      null,
    ],
  ];
  for (const [residue, route] of cases) {
    deepEqual(lifecycleResidueRoute(residue), route, residue.kind);
  }
  equal(lifecycleResidueAction(replay("complete", false)), "complete");
  equal(lifecycleResidueAction(NONE), null);
});
