import { deepEqual, equal, rejects } from "node:assert/strict";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { type TestContext, test } from "node:test";

import { parseWakeflowDurableIdOfKind } from "../../../src/contracts/identity/wakeflow-durable-id.js";
import { parseSha256Digest } from "../../../src/foundation/crypto/sha256.js";
import { renderDeterministicJsonDocument } from "../../../src/foundation/data/deterministic-json-document.js";
import { RootedDirectory } from "../../../src/foundation/filesystem/rooted-directory.js";
import { OperationAbortedError } from "../../../src/foundation/node/abort-signal.js";
import { parseUtcInstant } from "../../../src/foundation/time/utc-instant.js";
import {
  type DemandRecoveryRoute,
  type DemandRootReading,
  demandRecoveryReason,
  demandRecoveryTool,
  deriveLifecycleIds,
  inspectDemandRecoveryRoute,
} from "../../../src/governance/demand/demand-interruption.js";
import {
  archiveRequirementClaim,
  claimRequirementPackage,
  createRequirementClaimState,
  createRequirementClaimStateFile,
  readRequirementClaimState,
  replaceRequirementClaimStateFile,
} from "../../../src/governance/ledger/requirement-board.js";
import { materializeActiveLayout } from "../../../src/kernel/active-layout.js";
import {
  demandArchiveRef,
  demandFinalRootRef,
  demandLifecycleJournalRef,
} from "../../../src/kernel/layout.js";
import {
  journalTextAsWrittenBy144,
  sampleCompletion,
  sampleContinuation,
} from "../../capabilities/demand/lifecycle-journal.fixture.js";
import { useDisposableDurability } from "../../support/disposable-durability.js";
import { disposableRoot } from "../../support/temp-root.js";

useDisposableDurability();

/**
 * 1 级（组件，一次性根目录，文件手写）：一个 Demand 停在哪一个被打断的事务上（1.4.1 段 1b，B21）。
 *
 * 钉住两件事。一是四类恢复记录的先后（发布标记、追加候选、证据事务、生命周期），追加候选只在根打不开时
 * 算数，只有中止抛出。二是生命周期一类在读者这一层的回答：日志、归档与认领真的写在盘上，判定表本身由
 * `lifecycle-residue-classification.test.ts` 逐格钉住，这里只看真实文件经读者走到出口——能用并对得上的日志
 * 是 `lifecycle-journal-pending` 一类，不能用、对不上或不在的按工作区收场是 `lifecycle-journal-unusable`
 * 一类，无主的、外来的与读不出的记录都不点名。
 */

const DEMAND_ID = parseWakeflowDurableIdOfKind(
  "demand_11111111-1111-4111-8111-111111111111",
  "demand",
);
const SOURCE_ID = "requirement_11111111-1111-4111-8111-111111111111";
const AT = parseUtcInstant("2026-11-28T10:00:00.000Z");
/** `sampleContinuation` 要放回的归档：修订号 10，清单摘要 `sha256:e…`。 */
const CONTINUED_REVISION = 10;
const CONTINUED_MANIFEST = `sha256:${"e".repeat(64)}`;
const COMPLETE_EVENT = deriveLifecycleIds(DEMAND_ID, "complete", CONTINUED_REVISION - 1).eventId;

const ABSENT: DemandRootReading = { root: "absent" };
const UNLOADABLE: DemandRootReading = { root: "unloadable" };
const loads = (
  lifecycle: "active" | "completed" | "cancelled",
  streamRevision: number,
  lastEventId: string,
): DemandRootReading => ({
  root: "loads",
  lifecycle,
  streamRevision,
  lastEventId,
  requirementIds: [SOURCE_ID],
});

interface Roots {
  readonly workspacePath: string;
  readonly ledgerPath: string;
  readonly workspace: RootedDirectory;
  readonly ledger: RootedDirectory;
}

async function roots(t: TestContext): Promise<Roots> {
  const base = disposableRoot(t, "wakeflow-demand-interruption-");
  const workspacePath = path.join(base, "workspace");
  const ledgerPath = path.join(base, "ledger");
  mkdirSync(workspacePath, { recursive: true });
  mkdirSync(ledgerPath, { recursive: true });
  const workspace = await RootedDirectory.open(workspacePath);
  const ledger = await RootedDirectory.open(ledgerPath);
  t.after(async () => {
    await workspace.close();
    await ledger.close();
  });
  await materializeActiveLayout(workspace, { recovering: false });
  mkdirSync(path.join(workspacePath, ...demandFinalRootRef(DEMAND_ID).split("/")), {
    recursive: true,
  });
  return { workspacePath, ledgerPath, workspace, ledger };
}

function writeIn(base: string, ref: string, text: string): void {
  const file = path.join(base, ...ref.split("/"));
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, text);
}

function inRoot(ref: string): string {
  return `${demandFinalRootRef(DEMAND_ID)}/${ref}`;
}

function journalPath(target: Roots): string {
  return path.join(target.workspacePath, ...demandLifecycleJournalRef(DEMAND_ID).split("/"));
}

function writeJournal(target: Roots, text: string): void {
  writeIn(target.workspacePath, demandLifecycleJournalRef(DEMAND_ID), text);
}

/** 最近的归档：读者只认清单里的结局、终态事件、清单摘要与源需求包。 */
function writeArchive(target: Roots, outcome: "completed" | "cancelled", eventId: string): void {
  writeIn(
    target.ledgerPath,
    `${demandArchiveRef(DEMAND_ID, CONTINUED_REVISION)}/manifest.json`,
    renderDeterministicJsonDocument({
      outcome,
      archivedAt: "2026-11-22T00:00:00.000Z",
      manifestDigest: CONTINUED_MANIFEST,
      requirementId: SOURCE_ID,
      terminalEvent: { eventId, streamRevision: CONTINUED_REVISION },
    }),
  );
}

/** 源需求包在看板上：pending，由本 Demand 认领，或再归档。 */
async function placeClaim(target: Roots, status: "claimed" | "archived"): Promise<void> {
  const pending = createRequirementClaimState({
    requirementId: SOURCE_ID,
    programId: "program_11111111-1111-4111-8111-111111111111",
    recordDigest: parseSha256Digest(`sha256:${"1".repeat(64)}`),
    title: "Interrupted lifecycle",
    demandType: "requirement",
    priority: "P1",
    publishedAt: AT,
    supersedes: null,
    parkedTrigger: null,
    testingMode: "controller-only",
  });
  await createRequirementClaimStateFile(target.workspace, pending);
  const transitions = [
    (state: typeof pending) => claimRequirementPackage(state, DEMAND_ID, AT),
    ...(status === "archived"
      ? [(state: typeof pending) => archiveRequirementClaim(state, AT)]
      : []),
  ];
  for (const next of transitions) {
    const source = await readRequirementClaimState(target.workspace, SOURCE_ID);
    if (source === null) throw new Error("Expected the claim state.");
    await replaceRequirementClaimStateFile(target.workspace, source, next(source.state));
  }
}

function route(target: Roots, reading: DemandRootReading) {
  return inspectDemandRecoveryRoute(target.workspace, target.ledger, DEMAND_ID, reading);
}

const lifecycle = (
  action: "complete" | "cancel" | "continue",
  journal: "usable" | "unusable",
): DemandRecoveryRoute => ({ kind: "lifecycle", action, journal });

test("恢复记录各有自己的工具与拒绝原因；生命周期按日志能不能用分两个原因", () => {
  const cases: readonly (readonly [DemandRecoveryRoute, string, string])[] = [
    [{ kind: "publication" }, "wakeflow_create_demand", "demand-publication"],
    [{ kind: "evidence" }, "wakeflow_record_evidence", "evidence-publication-pending"],
    [{ kind: "append-candidates" }, "wakeflow_maintain_workspace", "append-candidates-pending"],
    [lifecycle("complete", "usable"), "wakeflow_complete_demand", "lifecycle-journal-pending"],
    [lifecycle("cancel", "unusable"), "wakeflow_cancel_demand", "lifecycle-journal-unusable"],
    [lifecycle("continue", "usable"), "wakeflow_continue_demand", "lifecycle-journal-pending"],
    [lifecycle("continue", "unusable"), "wakeflow_continue_demand", "lifecycle-journal-unusable"],
  ];
  for (const [entry, tool, reason] of cases) {
    equal(demandRecoveryTool(entry), tool);
    equal(demandRecoveryReason(entry), reason);
  }
});

test("没有任何恢复记录：各种读法都是 null", async (t) => {
  const target = await roots(t);
  for (const reading of [ABSENT, UNLOADABLE, loads("active", 3, COMPLETE_EVENT)]) {
    equal(await route(target, reading), null);
  }
});

test("先后：发布标记先于追加候选，追加候选先于证据事务，证据事务先于生命周期", async (t) => {
  const target = await roots(t);
  // 能用的续接日志、它放回的归档、少了可重建目录的根：生命周期一类照日志重放。
  writeJournal(target, journalTextAsWrittenBy144(sampleContinuation(DEMAND_ID)));
  writeArchive(target, "completed", COMPLETE_EVENT);
  deepEqual(await route(target, UNLOADABLE), lifecycle("continue", "usable"));

  writeIn(target.workspacePath, inRoot("transactions/managed-evidence-publication.json"), "{}\n");
  deepEqual(await route(target, UNLOADABLE), { kind: "evidence" });

  // 证据事件追加到一半被杀，证据事务与追加候选都留着：先收候选。
  writeIn(target.workspacePath, inRoot("event-sourcing/append-candidates/pending"), "x");
  deepEqual(await route(target, UNLOADABLE), { kind: "append-candidates" });
  // 根读得出时候选不算数（它是正在进行的追加），轮到证据事务。
  deepEqual(await route(target, loads("active", 3, COMPLETE_EVENT)), { kind: "evidence" });

  writeIn(target.workspacePath, inRoot("transactions/publication.json"), "{}\n");
  deepEqual(await route(target, UNLOADABLE), { kind: "publication" });
  deepEqual(await route(target, loads("active", 3, COMPLETE_EVENT)), { kind: "publication" });
  // 根不在时根里的记录不问：留下的只有生命周期。
  deepEqual(await route(target, ABSENT), lifecycle("continue", "usable"));
});

test("追加候选只在根打不开时算数；空的候选目录不算", async (t) => {
  const target = await roots(t);
  mkdirSync(
    path.join(target.workspacePath, ...inRoot("event-sourcing/append-candidates").split("/")),
    { recursive: true },
  );
  equal(await route(target, UNLOADABLE), null);
  writeIn(target.workspacePath, inRoot("event-sourcing/append-candidates/pending"), "x");
  deepEqual(await route(target, UNLOADABLE), { kind: "append-candidates" });
  equal(await route(target, loads("active", 3, COMPLETE_EVENT)), null);
});

test("根已退役、归档与认领到位：日志不在不点名；能用并对得上照它重放；不能用、对不上按工作区收场", async (t) => {
  const target = await roots(t);
  writeArchive(target, "completed", COMPLETE_EVENT);
  await placeClaim(target, "archived");
  equal(await route(target, ABSENT), null, "正常的归档状态");

  writeJournal(target, journalTextAsWrittenBy144(sampleContinuation(DEMAND_ID)));
  deepEqual(await route(target, ABSENT), lifecycle("continue", "usable"));

  // 一份能用的完成日志，计划里的终态事件不是归档的那一个：对不上，按工作区收场，归 complete。
  writeJournal(target, journalTextAsWrittenBy144(sampleCompletion(DEMAND_ID)));
  deepEqual(await route(target, ABSENT), lifecycle("complete", "unusable"));

  for (const garbage of ["garbage\n", '{"kind":"WakeflowDemandLifecycleJournal"}\n']) {
    writeJournal(target, garbage);
    deepEqual(await route(target, ABSENT), lifecycle("complete", "unusable"), garbage);
  }

  // 名字下是一个目录：谁都不碰它，也不点名。
  rmSync(journalPath(target));
  mkdirSync(journalPath(target));
  equal(await route(target, ABSENT), null);
});

test("根已退役而认领不是归档的结局说的样子，或日志所属的 Demand 这里没有归档：不点名", async (t) => {
  const target = await roots(t);
  writeJournal(target, "garbage\n");
  equal(await route(target, ABSENT), null, "无主的日志归维护，不归 Demand 的 recover");

  writeArchive(target, "completed", COMPLETE_EVENT);
  await placeClaim(target, "claimed");
  equal(await route(target, ABSENT), null, "外来的矛盾状态");
});

test("终态事件已提交、根还在：日志不在、不能用都点名按工作区收场；终态事件不是派生的那一个不点名", async (t) => {
  const target = await roots(t);
  await placeClaim(target, "claimed");
  const completed = loads("completed", CONTINUED_REVISION, COMPLETE_EVENT);
  deepEqual(await route(target, completed), lifecycle("complete", "unusable"));
  writeJournal(target, "garbage\n");
  deepEqual(await route(target, completed), lifecycle("complete", "unusable"));
  equal(
    await route(
      target,
      loads("completed", CONTINUED_REVISION, "demand-event_99999999-9999-4999-8999-999999999999"),
    ),
    null,
  );
});

test("续接放回的根少了可重建目录：日志不能用或不在时点名 complete（退回归档）", async (t) => {
  const target = await roots(t);
  writeArchive(target, "completed", COMPLETE_EVENT);
  await placeClaim(target, "archived");
  deepEqual(await route(target, UNLOADABLE), lifecycle("complete", "unusable"));
  writeJournal(target, "garbage\n");
  deepEqual(await route(target, UNLOADABLE), lifecycle("complete", "unusable"));
});

test("归档清单坏掉：读不出的事实当作没有出口，不抛出", async (t) => {
  const target = await roots(t);
  writeJournal(target, "garbage\n");
  writeIn(
    target.ledgerPath,
    `${demandArchiveRef(DEMAND_ID, CONTINUED_REVISION)}/manifest.json`,
    "{}\n",
  );
  equal(await route(target, ABSENT), null);
});

test("已中止的信号：抛出 OperationAbortedError", async (t) => {
  const target = await roots(t);
  writeJournal(target, journalTextAsWrittenBy144(sampleContinuation(DEMAND_ID)));
  const controller = new AbortController();
  controller.abort();
  await rejects(
    inspectDemandRecoveryRoute(target.workspace, target.ledger, DEMAND_ID, ABSENT, {
      signal: controller.signal,
    }),
    OperationAbortedError,
  );
});
