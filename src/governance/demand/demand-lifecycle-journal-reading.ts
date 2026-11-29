import { WAKEFLOW_PORTABLE_RESOURCE_PATH_SCHEMA } from "../../contracts/generated/foundation/portable-resource-path.generated.js";
import { WAKEFLOW_SHA256_DIGEST_SCHEMA } from "../../contracts/generated/foundation/sha256-digest.generated.js";
import {
  type ContinuePlan,
  type TerminalPlan,
  WAKEFLOW_DEMAND_LIFECYCLE_JOURNAL_SCHEMA,
  type WakeflowDemandLifecycleJournal,
} from "../../contracts/generated/governance/lifecycle/demand-lifecycle-journal.generated.js";
import {
  parseWakeflowDurableIdOfKindOrNull,
  type WakeflowDurableId,
} from "../../contracts/identity/wakeflow-durable-id.js";
import { computeCanonicalJsonSha256Digest } from "../../foundation/crypto/canonical-json-sha256.js";
import type { Sha256Digest } from "../../foundation/crypto/sha256.js";
import {
  DeterministicJsonDocumentError,
  parseDeterministicJsonDocument,
} from "../../foundation/data/deterministic-json-document.js";
import type { JsonValue } from "../../foundation/data/json-value.js";
import {
  DurableAtomicFileStageAddressError,
  hasDurableAtomicFileStagePrefix,
  parseDurableAtomicFileStageFileName,
  readDurableAtomicFileStageOwnerState,
} from "../../foundation/filesystem/durable-atomic-file-stage-address.js";
import type { RootedDirectory } from "../../foundation/filesystem/rooted-directory.js";
import {
  readStableFileOrNull,
  StableFileReadError,
  type StableFileSource,
} from "../../foundation/filesystem/stable-file-read.js";
import {
  assertStrictTextContent,
  StrictTextFileError,
} from "../../foundation/filesystem/strict-text-file.js";
import { signalOptions } from "../../foundation/node/abort-signal.js";
import type { PidOwnedNodeEvidence } from "../../foundation/node/process-instance.js";
import { parseByteCount } from "../../foundation/numeric/byte-count.js";
import { createRuntimeJsonSchemaValidator } from "../../foundation/schema/runtime-json-schema.js";
import { decodeUtf8, Utf8Error } from "../../foundation/text/utf8.js";
import { demandLifecycleJournalRef } from "../../kernel/layout.js";
import type { VerifyReport } from "./demand-verify-gates.js";

/**
 * Wakeflow Governance / Demand：完成、取消与续接的步骤日志的唯一读者（open-items B19、B21）。
 *
 * 日志在活动根之外，第一步之前写下已接受的计划，recover 按它向前重放，事务收尾时删除。读回与另外三种
 * 日志同一个形状：确定性 JSON 文本，过一次持久文档 Schema，再核对 Schema 说不出的三条关系（计划是这个
 * Demand 的、`planDigest` 是计划的摘要、verify 属于这份计划）。
 *
 * 日志只是辅助，工作区说了算（B21，ADR-0014 补记）：读者不拒绝，只回答三种之一——不在、能用、不能用。
 * 不能用时带着读到的那份文件（节点、字节数、摘要），写者凭它整份替换、收尾凭它精确删除；名字下不是一个
 * 能读完的普通文件（目录、符号链接、超过上限）时没有这一份，谁都不碰它。读本身的失败（I/O、读的过程中
 * 一直在变）照旧抛出基础层的错误，由调用方翻译。写者与删除在 demand 切片（`lifecycle-journal.ts`）。
 */

export const DEMAND_LIFECYCLE_JOURNAL_KIND = "WakeflowDemandLifecycleJournal";
const DEMAND_LIFECYCLE_JOURNAL_MAXIMUM_BYTES = parseByteCount(
  4 * 1024 * 1024,
  "$journal.maximumBytes",
);

/** 写下的一份：完成或取消带着计划时的 verify 报告，续接没有报告。 */
export type DemandLifecycleJournalEntry =
  | Readonly<{ readonly plan: Readonly<TerminalPlan>; readonly verify: VerifyReport }>
  | Readonly<{ readonly plan: Readonly<ContinuePlan>; readonly verify: null }>;

/** 读回的一份：写下的那两种之一，加上它记着的计划摘要。 */
export type DemandLifecycleJournal = DemandLifecycleJournalEntry &
  Readonly<{ readonly planDigest: Sha256Digest }>;

/**
 * 一次读回的回答。`stored` 是读到的那份文件；不能用而 `stored` 为 null，说明名字下不是一个能读完的普通
 * 文件。`path` 指到日志里出错的地方（只作诊断，公开的拒绝只说 `$journal`）。
 */
export type DemandLifecycleJournalReading =
  | Readonly<{ readonly status: "absent" }>
  | Readonly<{
      readonly status: "usable";
      readonly journal: DemandLifecycleJournal;
      readonly stored: Readonly<StableFileSource>;
    }>
  | Readonly<{
      readonly status: "unusable";
      readonly path: string;
      readonly stored: Readonly<StableFileSource> | null;
    }>;

const validateJournal = createRuntimeJsonSchemaValidator(WAKEFLOW_DEMAND_LIFECYCLE_JOURNAL_SCHEMA, [
  WAKEFLOW_PORTABLE_RESOURCE_PATH_SCHEMA,
  WAKEFLOW_SHA256_DIGEST_SCHEMA,
]);

/** 计划的摘要：写者写进 `planDigest` 的与读者核对的是同一个。 */
export function computeLifecycleJournalPlanDigest(
  plan: Readonly<TerminalPlan | ContinuePlan>,
  path: string,
): Sha256Digest {
  return computeCanonicalJsonSha256Digest(plan, path);
}

function unusable(
  path: string,
  stored: Readonly<StableFileSource> | null,
): DemandLifecycleJournalReading {
  return Object.freeze({ status: "unusable", path, stored });
}

/** verify 属于这份计划：完成或取消带着计划时的报告（同一个 Demand、同一个观测摘要），续接没有报告。 */
function entryOf(
  journal: Readonly<WakeflowDemandLifecycleJournal>,
  demandId: WakeflowDurableId<"demand">,
): DemandLifecycleJournalEntry | null {
  const { plan, verify } = journal;
  if (plan.action === "continue") return verify === null ? { plan, verify: null } : null;
  if (
    verify === null ||
    verify.demandId !== demandId ||
    verify.observationDigest !== plan.verify.observationDigest
  ) {
    return null;
  }
  return { plan, verify };
}

/**
 * 读回这个 Demand 的步骤日志。文本或 JSON 形态不对、不合 Schema、计划不是这个 Demand 的、`planDigest`
 * 不是计划的摘要、verify 不属于这份计划，都是"不能用"；名字下是目录、符号链接或超过上限的文件也是，
 * 只是没有可替换的那一份。
 */
export async function readDemandLifecycleJournal(
  root: RootedDirectory,
  demandId: WakeflowDurableId<"demand">,
  signal: AbortSignal | undefined,
): Promise<DemandLifecycleJournalReading> {
  let read: Awaited<ReturnType<typeof readStableFileOrNull>>;
  try {
    read = await readStableFileOrNull(root, demandLifecycleJournalRef(demandId), {
      maximumBytes: DEMAND_LIFECYCLE_JOURNAL_MAXIMUM_BYTES,
      ...signalOptions(signal),
    });
  } catch (error: unknown) {
    if (
      error instanceof StableFileReadError &&
      (error.reason === "not-file" || error.reason === "symlink" || error.reason === "too-large")
    ) {
      return unusable("$journal", null);
    }
    throw error;
  }
  if (read === null) return Object.freeze({ status: "absent" });
  const stored: Readonly<StableFileSource> = Object.freeze({
    resourcePath: read.resourcePath,
    node: read.node,
    byteCount: read.byteCount,
    digest: read.digest,
  });
  let value: JsonValue;
  try {
    const text = decodeUtf8(read.bytes, "$journal");
    assertStrictTextContent(text);
    value = parseDeterministicJsonDocument(text, "$journal");
  } catch (error: unknown) {
    if (
      error instanceof Utf8Error ||
      error instanceof StrictTextFileError ||
      error instanceof DeterministicJsonDocumentError
    ) {
      return unusable("$journal", stored);
    }
    throw error;
  }
  const validated = validateJournal(value);
  if (!validated.ok) return unusable(`$journal${validated.path.slice(1)}`, stored);
  const journal = validated.value;
  if (journal.plan.demandId !== demandId) return unusable("$journal/plan/demandId", stored);
  if (journal.planDigest !== computeLifecycleJournalPlanDigest(journal.plan, "$journal/plan")) {
    return unusable("$journal/planDigest", stored);
  }
  const entry = entryOf(journal, demandId);
  if (entry === null) return unusable("$journal/verify", stored);
  return Object.freeze({
    status: "usable",
    journal: Object.freeze({ ...entry, planDigest: journal.planDigest }),
    stored,
  });
}

/**
 * 日志目录里一个条目是什么：`<demandId>.json` 是那个 Demand 的日志；原子写的暂存文件按它的写者是否还活着
 * 分（活着是正在写，死了留给下一次同目标写入回收）；写者认不出的暂存与别的名字都是外来的。活动 Demand
 * 守卫与 status、verify 用同一个分法。
 */
export function lifecycleJournalDirectoryEntry(
  entry: Readonly<{ readonly name: string; readonly node: Readonly<PidOwnedNodeEvidence> }>,
):
  | Readonly<{ readonly kind: "journal"; readonly demandId: WakeflowDurableId<"demand"> }>
  | Readonly<{ readonly kind: "stage"; readonly owner: "active" | "inactive" }>
  | Readonly<{ readonly kind: "foreign" }> {
  const name = entry.name;
  if (name.endsWith(".json")) {
    // 文件名没有 Schema 证明：这是它唯一的一次解析。
    const demandId = parseWakeflowDurableIdOfKindOrNull(name.slice(0, -".json".length), "demand");
    if (demandId !== null) return Object.freeze({ kind: "journal", demandId });
  }
  if (hasDurableAtomicFileStagePrefix(name)) {
    try {
      const owner = readDurableAtomicFileStageOwnerState(
        parseDurableAtomicFileStageFileName(name),
        entry.node,
      );
      if (owner !== "unknown") return Object.freeze({ kind: "stage", owner });
    } catch (error: unknown) {
      if (!(error instanceof DurableAtomicFileStageAddressError)) throw error;
    }
  }
  return Object.freeze({ kind: "foreign" });
}
