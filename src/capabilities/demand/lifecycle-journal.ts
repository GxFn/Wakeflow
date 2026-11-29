import type { WakeflowDurableId } from "../../contracts/identity/wakeflow-durable-id.js";
import { renderDeterministicJsonDocument } from "../../foundation/data/deterministic-json-document.js";
import { parseJsonValue } from "../../foundation/data/json-value.js";
import {
  createFileAtomically,
  replaceFileAtomically,
} from "../../foundation/filesystem/durable-atomic-file-write.js";
import { materializeDirectoryPath } from "../../foundation/filesystem/durable-directory-materialization.js";
import { unlinkRegularFileExactly } from "../../foundation/filesystem/exact-regular-file-unlink.js";
import type { RootedDirectory } from "../../foundation/filesystem/rooted-directory.js";
import { signalOptions } from "../../foundation/node/abort-signal.js";
import { encodeUtf8 } from "../../foundation/text/utf8.js";
import {
  computeLifecycleJournalPlanDigest,
  DEMAND_LIFECYCLE_JOURNAL_KIND,
  type DemandLifecycleJournalEntry,
  type DemandLifecycleJournalReading,
  readDemandLifecycleJournal,
} from "../../governance/demand/demand-lifecycle-journal-reading.js";
import { fail } from "../../kernel/error.js";
import {
  DEMAND_LIFECYCLE_JOURNALS_ROOT_REF,
  demandLifecycleJournalRef,
} from "../../kernel/layout.js";
import { mapFoundationError } from "./archive.js";

/**
 * Wakeflow Capabilities / Demand：完成、取消与续接的步骤日志的写者与收尾删除（open-items B19、B21）。
 *
 * 读者在治理层（`demand-lifecycle-journal-reading.ts`），这里写下已接受的计划、事务收尾时删除。写下的字节
 * 与 1.4.4 相同（Schema 的 `$comment` 写了哪些约束有意不加）。日志只是辅助（B21）：一份不能用的日志由写者
 * 整份替换，条件是调用方已经核对过"计划仍是当前的"（`assertTerminalPlanCurrent`、`assertContinuePlanCurrent`；
 * 那条检查本来就允许替换别的计划的日志，它的安全论证从不依赖旧日志的内容）。名字下不是一个能读完的普通
 * 文件时谁都不碰它。
 */

const JOURNAL_FILE_MODE = 0o600;
const JOURNAL_DIRECTORY_MODE = 0o700;

async function readExisting(
  root: RootedDirectory,
  demandId: WakeflowDurableId<"demand">,
  signal: AbortSignal | undefined,
  label: string,
): Promise<DemandLifecycleJournalReading> {
  try {
    return await readDemandLifecycleJournal(root, demandId, signal);
  } catch (error: unknown) {
    mapFoundationError(error, label, "$journal");
  }
}

/** 名字下不是一个能读完的普通文件：不替换、不删除，和读到一个目录时一样报出。 */
function failJournalNotFile(label: string): never {
  fail("io-failure", `${label}-not-file`, "$journal");
}

/**
 * 写下这份计划。日志里已经是这份计划（摘要相同）就不动；是别的计划，或者是一份不能用的日志，都按读到的
 * 那份文件整份替换（规则 W）。调用方在写之前已经核对过计划仍是当前的；recover 的重放写回的是它刚读到的
 * 同一份计划，什么都不动。
 */
export async function writeLifecycleJournal(
  root: RootedDirectory,
  entry: DemandLifecycleJournalEntry,
  signal: AbortSignal | undefined,
): Promise<void> {
  const demandId = entry.plan.demandId;
  const ref = demandLifecycleJournalRef(demandId);
  const planDigest = computeLifecycleJournalPlanDigest(entry.plan, "$plan");
  const document = {
    kind: DEMAND_LIFECYCLE_JOURNAL_KIND,
    schemaVersion: 1,
    plan: entry.plan,
    planDigest,
    verify: entry.verify,
  };
  const bytes = encodeUtf8(
    renderDeterministicJsonDocument(parseJsonValue(document, "$journal"), "$journal"),
    "$journal",
  );
  try {
    await materializeDirectoryPath(root, DEMAND_LIFECYCLE_JOURNALS_ROOT_REF, {
      mode: JOURNAL_DIRECTORY_MODE,
      ...signalOptions(signal),
    });
  } catch (error: unknown) {
    mapFoundationError(error, "journal-write", "$journal");
  }
  const existing = await readExisting(root, demandId, signal, "journal-read");
  if (existing.status === "usable" && existing.journal.planDigest === planDigest) return;
  try {
    if (existing.status === "absent") {
      await createFileAtomically(root, ref, bytes, {
        mode: JOURNAL_FILE_MODE,
        ...signalOptions(signal),
      });
      return;
    }
    const stored = existing.stored;
    if (stored === null) failJournalNotFile("journal-write");
    await replaceFileAtomically(root, ref, bytes, {
      mode: JOURNAL_FILE_MODE,
      expected: {
        resourcePath: stored.resourcePath,
        node: stored.node,
        byteCount: stored.byteCount,
        digest: stored.digest,
      },
      ...signalOptions(signal),
    });
  } catch (error: unknown) {
    mapFoundationError(error, "journal-write", "$journal");
  }
}

/** 事务收尾：删除这个 Demand 的步骤日志（能用的或不能用的那一份文件）；已经不在不算失败。 */
export async function deleteLifecycleJournal(
  root: RootedDirectory,
  demandId: WakeflowDurableId<"demand">,
  signal: AbortSignal | undefined,
): Promise<void> {
  const current = await readExisting(root, demandId, signal, "journal-delete");
  if (current.status === "absent") return;
  if (current.stored === null) failJournalNotFile("journal-delete");
  try {
    await unlinkRegularFileExactly(root, demandLifecycleJournalRef(demandId), {
      expectedNode: current.stored.node,
      ...signalOptions(signal),
    });
  } catch (error: unknown) {
    mapFoundationError(error, "journal-delete", "$journal");
  }
}
