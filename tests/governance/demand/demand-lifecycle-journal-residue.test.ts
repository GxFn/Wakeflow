import { deepEqual, equal, notEqual } from "node:assert/strict";
import { test } from "node:test";

import { parseWakeflowDurableIdOfKind } from "../../../src/contracts/identity/wakeflow-durable-id.js";
import type {
  FileNodeKind,
  FileNodeSnapshot,
} from "../../../src/foundation/filesystem/file-node-snapshot.js";
import { parsePortableResourcePath } from "../../../src/foundation/filesystem/portable-resource-path.js";
import { parseByteCount } from "../../../src/foundation/numeric/byte-count.js";
import {
  type LifecycleJournalDirectoryFact,
  planDemandLifecycleJournalResidue,
} from "../../../src/governance/demand/demand-lifecycle-journal-residue.js";

/**
 * 级别 0（纯逻辑）：生命周期日志目录里无主残留的列举（B21，裁定 R7；设计 4.8）。
 *
 * 事实直接构造，不读文件：无主的日志（名下 Demand 既没有根也没有归档）与外来的条目，变成 reconcile 的退役
 * 计划。钉住四件事：普通文件可删、目录与链接和写者可能还在的暂存只计入 `kept`；没有可删的条目就没有计划；
 * 列出的 Demand 与条目按名字排序；摘要绑定每个可删条目的名字与节点和 `kept`，与事实的先后无关。
 */

const LIFECYCLE = ".wakeflow-active/current/lifecycle";
const ORPHAN = parseWakeflowDurableIdOfKind(
  "demand_33333333-3333-4333-8333-333333333333",
  "demand",
);
const SECOND_ORPHAN = parseWakeflowDurableIdOfKind(
  "demand_11111111-1111-4111-8111-111111111111",
  "demand",
);

function node(
  kind: FileNodeKind,
  inodeId: bigint,
  modifiedAtNanoseconds = 1_000n,
): Readonly<FileNodeSnapshot> {
  return Object.freeze({
    kind,
    deviceId: 7n,
    inodeId,
    rawMode: 0o100600n,
    permissionBits: 0o600,
    linkCount: 1n,
    userId: 501n,
    groupId: 20n,
    specialDeviceId: 0n,
    byteCount: parseByteCount(8),
    modifiedAtNanoseconds,
    changedAtNanoseconds: modifiedAtNanoseconds,
  });
}

function entry(name: string, entryNode: Readonly<FileNodeSnapshot>) {
  return Object.freeze({
    resourcePath: parsePortableResourcePath(`${LIFECYCLE}/${name}`),
    node: entryNode,
  });
}

function orphanJournal(
  demandId: typeof ORPHAN,
  entryNode: Readonly<FileNodeSnapshot>,
): LifecycleJournalDirectoryFact {
  return Object.freeze({
    kind: "orphan-journal",
    demandId,
    entry: entry(`${demandId}.json`, entryNode),
  });
}

function foreign(
  name: string,
  entryNode: Readonly<FileNodeSnapshot>,
  writerMayRun = false,
): LifecycleJournalDirectoryFact {
  return Object.freeze({ kind: "foreign", writerMayRun, entry: entry(name, entryNode) });
}

test("普通文件都可删：无主的日志按标识列出，外来的文件只计数，条目按名字排序", () => {
  const residue = planDemandLifecycleJournalResidue([
    foreign("notes.txt", node("file", 30n)),
    orphanJournal(ORPHAN, node("file", 20n)),
    foreign(".wakeflow-atomic-garbled.tmp", node("file", 40n)),
    orphanJournal(SECOND_ORPHAN, node("file", 10n)),
  ]);
  if (residue === null) throw new Error("Expected a plan.");
  deepEqual(residue.demandIds, [SECOND_ORPHAN, ORPHAN]);
  equal(residue.foreignEntries, 2);
  equal(residue.kept, 0);
  deepEqual(
    residue.entries.map((listed) => listed.resourcePath),
    [
      `${LIFECYCLE}/.wakeflow-atomic-garbled.tmp`,
      `${LIFECYCLE}/${SECOND_ORPHAN}.json`,
      `${LIFECYCLE}/${ORPHAN}.json`,
      `${LIFECYCLE}/notes.txt`,
    ],
  );
  deepEqual(
    residue.entries.map((listed) => listed.node.inodeId),
    [40n, 10n, 20n, 30n],
    "each entry keeps the node it was listed with",
  );
});

test("目录、链接与写者可能还在的暂存只计入 kept，从不列为可删；只剩它们时没有计划", () => {
  const kept = [
    orphanJournal(ORPHAN, node("directory", 20n)),
    foreign("link", node("symbolic-link", 30n)),
    foreign("folder", node("directory", 40n)),
    foreign(".wakeflow-atomic-v1-live.tmp", node("file", 50n), true),
  ];
  equal(planDemandLifecycleJournalResidue(kept), null);
  equal(planDemandLifecycleJournalResidue([]), null);

  const residue = planDemandLifecycleJournalResidue([
    ...kept,
    foreign("notes.txt", node("file", 60n)),
  ]);
  if (residue === null) throw new Error("Expected a plan.");
  deepEqual(residue.demandIds, []);
  equal(residue.foreignEntries, 1);
  equal(residue.kept, 4);
  deepEqual(
    residue.entries.map((listed) => listed.resourcePath),
    [`${LIFECYCLE}/notes.txt`],
  );
});

test("摘要绑定可删条目的名字与节点和 kept：与事实的先后无关，节点、名字或 kept 一变就变", () => {
  const notes = foreign("notes.txt", node("file", 30n));
  const digestOf = (...input: readonly LifecycleJournalDirectoryFact[]) => {
    const residue = planDemandLifecycleJournalResidue(input);
    if (residue === null) throw new Error("Expected a plan.");
    return residue.digest;
  };
  const base = digestOf(orphanJournal(ORPHAN, node("file", 20n)), notes);
  equal(digestOf(notes, orphanJournal(ORPHAN, node("file", 20n))), base, "order does not matter");
  notEqual(
    digestOf(orphanJournal(ORPHAN, node("file", 20n, 2_000n)), notes),
    base,
    "a rewritten journal changes the digest",
  );
  notEqual(
    digestOf(orphanJournal(ORPHAN, node("file", 21n)), notes),
    base,
    "a replaced journal changes the digest",
  );
  notEqual(
    digestOf(orphanJournal(SECOND_ORPHAN, node("file", 20n)), notes),
    base,
    "another name changes the digest",
  );
  notEqual(
    digestOf(
      orphanJournal(ORPHAN, node("file", 20n)),
      notes,
      foreign("dir", node("directory", 4n)),
    ),
    base,
    "a new kept entry changes the digest",
  );
});
