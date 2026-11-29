import { deepEqual, equal, rejects } from "node:assert/strict";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { type TestContext, test } from "node:test";

import {
  deleteLifecycleJournal,
  writeLifecycleJournal,
} from "../../../src/capabilities/demand/lifecycle-journal.js";
import { parseWakeflowDurableIdOfKind } from "../../../src/contracts/identity/wakeflow-durable-id.js";
import { renderDeterministicJsonDocument } from "../../../src/foundation/data/deterministic-json-document.js";
import { RootedDirectory } from "../../../src/foundation/filesystem/rooted-directory.js";
import {
  type DemandLifecycleJournal,
  readDemandLifecycleJournal,
} from "../../../src/governance/demand/demand-lifecycle-journal-reading.js";
import { WakeflowError } from "../../../src/kernel/error.js";
import { demandLifecycleJournalRef } from "../../../src/kernel/layout.js";
import { useDisposableDurability } from "../../support/disposable-durability.js";
import { disposableRoot } from "../../support/temp-root.js";
import {
  type JournalFields,
  journalTextAsWrittenBy144,
  sampleCancellation,
  sampleCompletion,
  sampleContinuation,
  sampleSupplementContinuation,
} from "./lifecycle-journal.fixture.js";

useDisposableDurability();

/**
 * 级别 1（组件，一次性根目录）：完成、取消与续接的步骤日志读回时过一次 Schema 并核对三条关系（open-items
 * B19），读者在治理层（`demand-lifecycle-journal-reading.ts`），写者与删除在 demand 切片。1.4.4 能写下的每一种
 * 日志都读得回，交给今天的写者原样写回，字节与 1.4.4 的相同；日志不能用的每一种情形——文本不是确定性
 * JSON、种类不对、标识坏了、缺字段、摘要对不上、属于别的 Demand、verify 报告属于别的计划——读者都不拒绝，
 * 回答"不能用"并带着读到的那份文件，`path` 指到日志里（B21）。写者整份替换一份不能用的日志（规则 W，调用方
 * 已核对计划仍是当前的），收尾删除照样删得掉它；名字下是目录时谁都不碰它。
 */

const DEMAND_ID = parseWakeflowDurableIdOfKind(
  "demand_0d1e2f3a-4b5c-4d6e-8f70-8192a3b4c5d6",
  "demand",
);
const OTHER_DEMAND_ID = "demand_6d5c4b3a-2f1e-4d0c-9b8a-796857463524";

interface JournalRoot {
  readonly root: RootedDirectory;
  readonly file: string;
}

async function journalRoot(t: TestContext): Promise<JournalRoot> {
  const directory = disposableRoot(t, "wakeflow-lifecycle-journal-");
  const root = await RootedDirectory.open(directory);
  t.after(() => root.close());
  return { root, file: path.join(directory, ...demandLifecycleJournalRef(DEMAND_ID).split("/")) };
}

function place(target: JournalRoot, text: string): void {
  mkdirSync(path.dirname(target.file), { recursive: true, mode: 0o700 });
  writeFileSync(target.file, text, { mode: 0o600 });
}

/** 改动 1.4.4 写下的一份日志的 JSON：用来造不能用的日志。 */
function edited(fields: JournalFields, change: (journal: Record<string, unknown>) => void): string {
  const journal: Record<string, unknown> = JSON.parse(journalTextAsWrittenBy144(fields));
  change(journal);
  return `${JSON.stringify(journal, null, 2)}\n`;
}

function planOf(journal: Record<string, unknown>): Record<string, unknown> {
  const plan = journal.plan;
  if (plan === null || typeof plan !== "object" || Array.isArray(plan)) throw new Error("plan");
  return { ...plan };
}

/** 读回一份能用的日志；不是能用的就让测试失败。 */
async function usableJournal(target: JournalRoot, label: string): Promise<DemandLifecycleJournal> {
  const reading = await readDemandLifecycleJournal(target.root, DEMAND_ID, undefined);
  if (reading.status !== "usable") throw new Error(`${label}: expected a usable journal.`);
  return reading.journal;
}

/** 一份不能用的日志：说明、文本，以及读者指到日志里的 `path`。 */
type InvalidJournal = readonly [label: string, text: string, path: string];

const VARIANTS_144 = [
  ["完成", sampleCompletion(DEMAND_ID)],
  ["取消（带理由、并入的包、没过的门）", sampleCancellation(DEMAND_ID)],
  ["续接", sampleContinuation(DEMAND_ID)],
  [
    "requirement-supplement 续接（这次并入的与此前并入的包）",
    sampleSupplementContinuation(DEMAND_ID),
  ],
] as const;

test("1.4.4 写下的四种日志都读得回；今天的写者把读回的计划原样写下，字节与 1.4.4 的相同", async (t) => {
  for (const [label, fields] of VARIANTS_144) {
    const text = journalTextAsWrittenBy144(fields);
    const source = await journalRoot(t);
    place(source, text);
    const journal = await usableJournal(source, label);
    const written: Record<string, unknown> = JSON.parse(text);
    for (const member of ["plan", "verify"] as const) {
      equal(
        renderDeterministicJsonDocument(journal[member]),
        renderDeterministicJsonDocument(written[member]),
        `${label}: ${member}`,
      );
    }
    equal(journal.planDigest, written.planDigest, label);

    const copy = await journalRoot(t);
    await writeLifecycleJournal(
      copy.root,
      journal.verify === null
        ? { plan: journal.plan, verify: null }
        : { plan: journal.plan, verify: journal.verify },
      undefined,
    );
    equal(readFileSync(copy.file, "utf8"), text, label);
    // 日志里已经是这份计划：再写一次不动它。
    await writeLifecycleJournal(
      source.root,
      journal.verify === null
        ? { plan: journal.plan, verify: null }
        : { plan: journal.plan, verify: journal.verify },
      undefined,
    );
    equal(readFileSync(source.file, "utf8"), text, label);
  }
});

test("没有日志时读回 absent；删除之后再删不算失败", async (t) => {
  const target = await journalRoot(t);
  deepEqual(await readDemandLifecycleJournal(target.root, DEMAND_ID, undefined), {
    status: "absent",
  });
  place(target, journalTextAsWrittenBy144(sampleContinuation(DEMAND_ID)));
  await deleteLifecycleJournal(target.root, DEMAND_ID, undefined);
  equal(existsSync(target.file), false);
  await deleteLifecycleJournal(target.root, DEMAND_ID, undefined);
  deepEqual(await readDemandLifecycleJournal(target.root, DEMAND_ID, undefined), {
    status: "absent",
  });
});

test("不能用的日志不是拒绝：读者回答 unusable，带着读到的那份文件，path 指到日志里出错的地方", async (t) => {
  const completion = sampleCompletion(DEMAND_ID);
  const continuation = sampleContinuation(DEMAND_ID);
  const cases: readonly InvalidJournal[] = [
    ["不是 JSON", "not json\n", "$journal"],
    [
      "不是确定性的文本",
      `${JSON.stringify(JSON.parse(journalTextAsWrittenBy144(completion)))}\n`,
      "$journal",
    ],
    [
      "种类不对",
      edited(completion, (journal) => {
        journal.kind = "WakeflowDemandPublicationJournal";
      }),
      "$journal/kind",
    ],
    [
      "标识坏了",
      edited(completion, (journal) => {
        journal.plan = { ...planOf(journal), demandId: "demand_not-a-uuid" };
      }),
      "$journal/plan/demandId",
    ],
    [
      "缺一个计划字段",
      edited(completion, (journal) => {
        const { windowIds: _dropped, ...rest } = planOf(journal);
        journal.plan = rest;
      }),
      "$journal/plan",
    ],
    [
      "续接计划缺一个字段（报的是续接那一支的规则）",
      edited(continuation, (journal) => {
        const { package: _dropped, ...rest } = planOf(journal);
        journal.plan = rest;
      }),
      "$journal/plan",
    ],
    [
      "计划摘要对不上",
      edited(completion, (journal) => {
        journal.planDigest = `sha256:${"0".repeat(64)}`;
      }),
      "$journal/planDigest",
    ],
    [
      "属于别的 Demand",
      journalTextAsWrittenBy144(sampleCompletion(OTHER_DEMAND_ID)),
      "$journal/plan/demandId",
    ],
    [
      "verify 报告属于别的计划",
      journalTextAsWrittenBy144({
        ...completion,
        verify: completion.verify && {
          ...completion.verify,
          observationDigest: `sha256:${"0".repeat(64)}`,
        },
      }),
      "$journal/verify",
    ],
    [
      "完成日志没有 verify 报告",
      journalTextAsWrittenBy144({ ...completion, verify: null }),
      "$journal/verify",
    ],
    [
      "续接日志带着 verify 报告",
      journalTextAsWrittenBy144({ ...continuation, verify: completion.verify }),
      "$journal/verify",
    ],
  ];
  for (const [label, text, expectedPath] of cases) {
    const target = await journalRoot(t);
    place(target, text);
    const reading = await readDemandLifecycleJournal(target.root, DEMAND_ID, undefined);
    if (reading.status !== "unusable") throw new Error(`${label}: expected an unusable journal.`);
    equal(reading.path, expectedPath, label);
    equal(reading.stored?.byteCount, Buffer.byteLength(text), label);
    equal(readFileSync(target.file, "utf8"), text, label);
  }
});

test("写者整份替换一份不能用的日志（规则 W）；收尾删除删得掉一份不能用的日志", async (t) => {
  const replacement = await journalRoot(t);
  place(replacement, journalTextAsWrittenBy144(sampleContinuation(DEMAND_ID)));
  const journal = await usableJournal(replacement, "replacement");
  if (journal.verify !== null) throw new Error("Expected a continue journal.");
  for (const garbage of ["not json\n", "no final newline", "\u00ff\u00fe"]) {
    const target = await journalRoot(t);
    place(target, garbage);
    await writeLifecycleJournal(target.root, { plan: journal.plan, verify: null }, undefined);
    equal(
      readFileSync(target.file, "utf8"),
      journalTextAsWrittenBy144(sampleContinuation(DEMAND_ID)),
      JSON.stringify(garbage),
    );
    place(target, garbage);
    await deleteLifecycleJournal(target.root, DEMAND_ID, undefined);
    equal(existsSync(target.file), false, JSON.stringify(garbage));
  }
});

test("名字下是一个目录：读者回答 unusable 而没有可替换的那一份；写者与删除都拒绝，目录原样留着", async (t) => {
  const target = await journalRoot(t);
  mkdirSync(target.file, { recursive: true, mode: 0o700 });
  writeFileSync(path.join(target.file, "inside"), "x", { mode: 0o600 });
  deepEqual(await readDemandLifecycleJournal(target.root, DEMAND_ID, undefined), {
    status: "unusable",
    path: "$journal",
    stored: null,
  });
  const replacement = await journalRoot(t);
  place(replacement, journalTextAsWrittenBy144(sampleContinuation(DEMAND_ID)));
  const journal = await usableJournal(replacement, "replacement");
  if (journal.verify !== null) throw new Error("Expected a continue journal.");
  const notFile = (reason: string) => (error: unknown) =>
    error instanceof WakeflowError && `${error.code}/${error.reason}` === `io-failure/${reason}`;
  await rejects(
    writeLifecycleJournal(target.root, { plan: journal.plan, verify: null }, undefined),
    notFile("journal-write-not-file"),
  );
  await rejects(
    deleteLifecycleJournal(target.root, DEMAND_ID, undefined),
    notFile("journal-delete-not-file"),
  );
  equal(readFileSync(path.join(target.file, "inside"), "utf8"), "x");
});
