import { WAKEFLOW_PORTABLE_RESOURCE_PATH_SCHEMA } from "../../contracts/generated/foundation/portable-resource-path.generated.js";
import { WAKEFLOW_SHA256_DIGEST_SCHEMA } from "../../contracts/generated/foundation/sha256-digest.generated.js";
import {
  type ContinuePlan,
  type TerminalPlan,
  WAKEFLOW_DEMAND_LIFECYCLE_JOURNAL_SCHEMA,
  type WakeflowDemandLifecycleJournal,
} from "../../contracts/generated/governance/lifecycle/demand-lifecycle-journal.generated.js";
import type { WakeflowDurableId } from "../../contracts/identity/wakeflow-durable-id.js";
import { computeCanonicalJsonSha256Digest } from "../../foundation/crypto/canonical-json-sha256.js";
import type { Sha256Digest } from "../../foundation/crypto/sha256.js";
import {
  DeterministicJsonDocumentError,
  renderDeterministicJsonDocument,
} from "../../foundation/data/deterministic-json-document.js";
import { parseJsonValue } from "../../foundation/data/json-value.js";
import {
  readDeterministicJsonFile,
  readDeterministicJsonFileOrNull,
} from "../../foundation/filesystem/deterministic-json-file.js";
import {
  createFileAtomically,
  replaceFileAtomically,
} from "../../foundation/filesystem/durable-atomic-file-write.js";
import { materializeDirectoryPath } from "../../foundation/filesystem/durable-directory-materialization.js";
import { unlinkRegularFileExactly } from "../../foundation/filesystem/exact-regular-file-unlink.js";
import type { RootedDirectory } from "../../foundation/filesystem/rooted-directory.js";
import { StrictTextFileError } from "../../foundation/filesystem/strict-text-file.js";
import { createRuntimeJsonSchemaValidator } from "../../foundation/schema/runtime-json-schema.js";
import { encodeUtf8 } from "../../foundation/text/utf8.js";
import {
  DEMAND_LIFECYCLE_JOURNAL_KIND,
  DEMAND_LIFECYCLE_JOURNAL_MAXIMUM_BYTES,
} from "../../governance/demand/demand-interruption.js";
import type { VerifyReport } from "../../governance/demand/demand-verify-gates.js";
import { fail, type WakeflowErrorOptions } from "../../kernel/error.js";
import {
  DEMAND_LIFECYCLE_JOURNALS_ROOT_REF,
  demandLifecycleJournalRef,
} from "../../kernel/layout.js";
import { mapFoundationError, signalOptions } from "./archive.js";

/**
 * Wakeflow Capabilities / Demand：完成、取消与续接的步骤日志（open-items B19）。
 *
 * 日志在活动根之外，第一步之前写下已接受的计划，recover 按它向前重放，事务收尾时删除。读回与另外三种
 * 日志（证据发布、Demand 创建、维护意图）同一个形状：确定性 JSON 文本，过一次持久文档 Schema，再核对
 * Schema 说不出的关系；之后计划里的标识与摘要带着品牌往下走，重放路径上不再解析。写下的字节与 1.4.4
 * 相同（Schema 的 `$comment` 写了哪些约束有意不加）。
 */

/** 写下的一份：完成或取消带着计划时的 verify 报告，续接没有报告。 */
export type LifecycleJournalEntry =
  | Readonly<{ readonly plan: Readonly<TerminalPlan>; readonly verify: VerifyReport }>
  | Readonly<{ readonly plan: Readonly<ContinuePlan>; readonly verify: null }>;

/** 读回的一份：写下的那两种之一，加上它记着的计划摘要。 */
export type LifecycleJournal = LifecycleJournalEntry &
  Readonly<{ readonly planDigest: Sha256Digest }>;

const JOURNAL_FILE_MODE = 0o600;
const JOURNAL_DIRECTORY_MODE = 0o700;

const validateJournal = createRuntimeJsonSchemaValidator(WAKEFLOW_DEMAND_LIFECYCLE_JOURNAL_SCHEMA, [
  WAKEFLOW_PORTABLE_RESOURCE_PATH_SCHEMA,
  WAKEFLOW_SHA256_DIGEST_SCHEMA,
]);

/**
 * 这份日志不能用：只有这一个回答，`path` 指到日志里出错的地方。它是盘面的问题，不是请求的问题——值是从
 * 磁盘读的；没有哪一次 recover 能重放它，写者也不改写它（拒绝参考里有这条的注记）。
 */
function failJournalInvalid(path: string, options: WakeflowErrorOptions = {}): never {
  fail("recovery-required", "journal-invalid", path, options);
}

function planDigestOf(plan: Readonly<TerminalPlan | ContinuePlan>, path: string): Sha256Digest {
  return computeCanonicalJsonSha256Digest(plan, path);
}

/**
 * verify 属于这份计划：完成或取消带着计划时的报告（同一个 Demand、同一个观测摘要），续接没有报告。Schema
 * 分别说了计划与报告的形状，两者怎么配对在这里。
 */
function entryOf(
  journal: Readonly<WakeflowDemandLifecycleJournal>,
  demandId: WakeflowDurableId<"demand">,
): LifecycleJournalEntry {
  const { plan, verify } = journal;
  if (plan.action === "continue") {
    if (verify !== null) failJournalInvalid("$journal/verify");
    return { plan, verify: null };
  }
  if (
    verify === null ||
    verify.demandId !== demandId ||
    verify.observationDigest !== plan.verify.observationDigest
  ) {
    failJournalInvalid("$journal/verify");
  }
  return { plan, verify };
}

/**
 * 读回这个 Demand 的步骤日志；不在为 null。文本或 JSON 形态不对、不合 Schema、计划不是这个 Demand 的、
 * `planDigest` 不是计划的摘要、verify 不属于这份计划，都是 `journal-invalid`；读本身的失败（来源在读的过程
 * 中变了、I/O）照旧按基础层的错误报。
 */
export async function readLifecycleJournal(
  root: RootedDirectory,
  demandId: WakeflowDurableId<"demand">,
  signal: AbortSignal | undefined,
): Promise<LifecycleJournal | null> {
  let read: Awaited<ReturnType<typeof readDeterministicJsonFileOrNull>>;
  try {
    read = await readDeterministicJsonFileOrNull(root, demandLifecycleJournalRef(demandId), {
      maximumBytes: DEMAND_LIFECYCLE_JOURNAL_MAXIMUM_BYTES,
      ...signalOptions(signal),
    });
  } catch (error: unknown) {
    if (error instanceof StrictTextFileError || error instanceof DeterministicJsonDocumentError) {
      failJournalInvalid("$journal", { cause: error });
    }
    mapFoundationError(error, "journal-read", "$journal");
  }
  if (read === null) return null;
  const validated = validateJournal(read.value);
  if (!validated.ok) {
    failJournalInvalid(`$journal${validated.path.slice(1)}`, {
      details: { schema: validated.detail },
    });
  }
  const journal = validated.value;
  if (journal.plan.demandId !== demandId) failJournalInvalid("$journal/plan/demandId");
  if (journal.planDigest !== planDigestOf(journal.plan, "$journal/plan")) {
    failJournalInvalid("$journal/planDigest");
  }
  return Object.freeze({ ...entryOf(journal, demandId), planDigest: journal.planDigest });
}

/**
 * 写下这份计划；日志里已经是这份计划（摘要相同）就不动，是别的计划就按读到的节点替换。已有的日志读不了时
 * 不替换，拒绝为 `journal-invalid`。
 */
export async function writeLifecycleJournal(
  root: RootedDirectory,
  entry: LifecycleJournalEntry,
  signal: AbortSignal | undefined,
): Promise<void> {
  const demandId = entry.plan.demandId;
  const ref = demandLifecycleJournalRef(demandId);
  const planDigest = planDigestOf(entry.plan, "$plan");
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
    const existing = await readLifecycleJournal(root, demandId, signal);
    if (existing === null) {
      await createFileAtomically(root, ref, bytes, {
        mode: JOURNAL_FILE_MODE,
        ...signalOptions(signal),
      });
    } else if (existing.planDigest !== planDigest) {
      const current = await readDeterministicJsonFile(root, ref, {
        maximumBytes: DEMAND_LIFECYCLE_JOURNAL_MAXIMUM_BYTES,
        ...signalOptions(signal),
      });
      await replaceFileAtomically(root, ref, bytes, {
        mode: JOURNAL_FILE_MODE,
        expected: {
          resourcePath: current.resourcePath,
          node: current.node,
          byteCount: current.byteCount,
          digest: current.digest,
        },
        ...signalOptions(signal),
      });
    }
  } catch (error: unknown) {
    mapFoundationError(error, "journal-write", "$journal");
  }
}

/** 事务收尾：删除这个 Demand 的步骤日志；已经不在不算失败。 */
export async function deleteLifecycleJournal(
  root: RootedDirectory,
  demandId: WakeflowDurableId<"demand">,
  signal: AbortSignal | undefined,
): Promise<void> {
  const ref = demandLifecycleJournalRef(demandId);
  try {
    const current = await readDeterministicJsonFileOrNull(root, ref, {
      maximumBytes: DEMAND_LIFECYCLE_JOURNAL_MAXIMUM_BYTES,
      ...signalOptions(signal),
    });
    if (current === null) return;
    await unlinkRegularFileExactly(root, ref, {
      expectedNode: current.node,
      ...signalOptions(signal),
    });
  } catch (error: unknown) {
    mapFoundationError(error, "journal-delete", "$journal");
  }
}
