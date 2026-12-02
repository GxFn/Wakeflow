import path from "node:path";
import type {
  ArchiveRuntime,
  RuntimeArchivedAuthority,
  RuntimeCommit,
  RuntimeEvent,
  RuntimeHistory,
  RuntimeLenientArchiveEvents,
  RuntimeRoot,
} from "./archive-runtime.js";

/**
 * Wakeflow Tooling / Metrics：一份账本里每个已归档 Demand 的最新修订，经运行时自己的严格路径读出（登记 L34）。
 *
 * 归档的清单与定位是 `listArchivedDemandIds`、`locateLatestDemandArchive`；审计出的历史是
 * `readArchivedDemandHistory`（完成的返回与归档页读的同一份）；提交序列是它内部用的同一个读取器
 * `readAllDemandFileEventCommits`（`archived` 节点政策），两次读到的提交数必须相同；每条事件经运行时的
 * `upcastDemandEventSourcingStoredEvent` 升级到当前版本再读成员。宽松的读取器（`readDemandArchiveEvents`）另读
 * 一遍，只为第 F10 行的比对。
 *
 * 一个归档读不出时带着原因记下，不跳过、也不让整次运行失败。账本本身打不开或列不出时才失败。只读。
 */

/** 一条升级过的事件，带它所在的提交（从 1 起）、流修订与记下的时刻（毫秒）。 */
export interface TimedEvent {
  readonly commit: number;
  readonly revision: number;
  readonly at: number;
  readonly event: RuntimeEvent;
}

export interface StrictArchive {
  readonly archiveRef: string;
  readonly terminalRevision: number;
  readonly commits: readonly RuntimeCommit[];
  readonly events: readonly TimedEvent[];
  readonly history: RuntimeHistory;
}

/** 读不出的原因：错误链上每层的 `code/reason`（与逻辑位置），不带路径与标识。 */
export interface Unreadable {
  readonly unreadable: string;
}

export interface ReadArchive {
  /** 按归档时刻编的号（同一时刻按 Demand 标识）；不是任何标识。 */
  readonly number: number;
  readonly demandId: string;
  readonly archivedAt: string | null;
  readonly outcome: "completed" | "cancelled" | null;
  readonly strict: StrictArchive | Unreadable;
  readonly lenient: RuntimeLenientArchiveEvents | Unreadable;
}

export function isUnreadable(value: object): value is Unreadable {
  return "unreadable" in value;
}

const TOKEN = /^[A-Za-z][A-Za-z0-9_.-]{0,80}$/u;
const LOGICAL_PATH = /^\$[A-Za-z]+(?:[/.][A-Za-z0-9_-]+){0,6}$/u;
const IDENTIFIER_SHAPE = /[0-9a-f]{8}-[0-9a-f]{4}-|demand_|[0-9]{10}/u;

function tokenAt(value: unknown, key: string): string | null {
  if (typeof value !== "object" || value === null) return null;
  const member = (value as Readonly<Record<string, unknown>>)[key];
  return typeof member === "string" && TOKEN.test(member) && !IDENTIFIER_SHAPE.test(member)
    ? member
    : null;
}

/**
 * 一个被抛出的值的原因：沿 `cause` 至多四层，每层 `code/reason`，有逻辑位置（`$commits/3` 这类）时附上。消息、
 * 文件路径与标识一律不进来；一层都认不出时是 `unexpected`。
 */
export function unreadableReason(error: unknown): string {
  const levels: string[] = [];
  let current: unknown = error;
  for (let depth = 0; depth < 4 && typeof current === "object" && current !== null; depth += 1) {
    const parts = [tokenAt(current, "code"), tokenAt(current, "reason")].filter(
      (part): part is string => part !== null,
    );
    const at = (current as { readonly path?: unknown }).path;
    if (parts.length > 0) {
      const located =
        typeof at === "string" && LOGICAL_PATH.test(at) && !IDENTIFIER_SHAPE.test(at)
          ? ` at ${at}`
          : "";
      levels.push(`${parts.join("/")}${located}`);
    }
    current = (current as { readonly cause?: unknown }).cause;
  }
  return levels.length === 0 ? "unexpected" : levels.join(" < ");
}

async function readStrict(
  runtime: ArchiveRuntime,
  ledger: RuntimeRoot,
  archiveRef: string,
  terminalRevision: number,
): Promise<StrictArchive> {
  const history = await runtime.readArchivedDemandHistory(ledger, archiveRef);
  const payload = await runtime.openRoot(
    path.join(ledger.absolutePath, ...archiveRef.split("/"), "payload"),
    "$archive/payload",
  );
  let commits: readonly RuntimeCommit[];
  try {
    commits = await runtime.readArchivedCommits(payload);
  } finally {
    await payload.close();
  }
  if (commits.length !== history.replayedCommitCount) {
    throw Object.assign(new Error("commit sequence changed between two reads"), {
      code: "archive-commits-changed",
    });
  }
  const events: TimedEvent[] = [];
  for (const commit of commits) {
    for (const stored of commit.events) {
      events.push({
        commit: commit.commitSequence,
        revision: stored.streamRevision,
        at: Date.parse(stored.recordedAt),
        event: runtime.upcast(stored),
      });
    }
  }
  return { archiveRef, terminalRevision, commits, events, history };
}

/**
 * 一个严格读出的归档的根权威：负载里的 `identity.json` 与 `authority.json`，核对修订 1 的发布事件记着它们的
 * 摘要，再经账本的只读解析（`readArchivedAuthority`）。读不出时抛出，由调用方带原因记下。
 */
export async function readArchiveAuthority(
  runtime: ArchiveRuntime,
  ledger: RuntimeRoot,
  strict: StrictArchive,
): Promise<RuntimeArchivedAuthority> {
  const first = strict.commits[0];
  if (first === undefined) throw new Error("archive has no commits");
  const payload = await runtime.openRoot(
    path.join(ledger.absolutePath, ...strict.archiveRef.split("/"), "payload"),
    "$archive/payload",
  );
  try {
    return await runtime.readArchivedAuthority(ledger, payload, first);
  } finally {
    await payload.close();
  }
}

/** 不读宽松一遍时宽松一侧的值：只有第 F10 行比对两种读法。 */
const LENIENT_NOT_READ: Unreadable = Object.freeze({ unreadable: "not-read" });

/** 一个归档的两种读法，各自读不出时各自带原因。 */
async function readBoth(
  runtime: ArchiveRuntime,
  ledger: RuntimeRoot,
  archiveRef: string,
  terminalRevision: number,
  withLenient: boolean,
): Promise<Pick<ReadArchive, "strict" | "lenient">> {
  let strict: StrictArchive | Unreadable;
  let lenient: RuntimeLenientArchiveEvents | Unreadable;
  try {
    strict = await readStrict(runtime, ledger, archiveRef, terminalRevision);
  } catch (error: unknown) {
    strict = { unreadable: unreadableReason(error) };
  }
  if (!withLenient) return { strict, lenient: LENIENT_NOT_READ };
  try {
    lenient = await runtime.readLenientArchiveEvents(ledger, archiveRef);
  } catch (error: unknown) {
    lenient = { unreadable: unreadableReason(error) };
  }
  return { strict, lenient };
}

interface Located {
  readonly demandId: string;
  readonly archivedAt: string | null;
  readonly outcome: "completed" | "cancelled" | null;
  readonly located: Readonly<{ archiveRef: string; terminalRevision: number }> | Unreadable;
}

async function locate(
  runtime: ArchiveRuntime,
  ledger: RuntimeRoot,
  demandId: string,
): Promise<Located> {
  try {
    const summary = await runtime.locateLatestDemandArchive(ledger, demandId);
    if (summary === null) {
      return {
        demandId,
        archivedAt: null,
        outcome: null,
        located: { unreadable: "no-archive-revision" },
      };
    }
    return {
      demandId,
      archivedAt: summary.archivedAt,
      outcome: summary.outcome,
      located: {
        archiveRef: summary.archiveRef,
        terminalRevision: summary.terminalEvent.streamRevision,
      },
    };
  } catch (error: unknown) {
    return {
      demandId,
      archivedAt: null,
      outcome: null,
      located: { unreadable: unreadableReason(error) },
    };
  }
}

function byArchiveTime(left: Located, right: Located): number {
  const leftAt = left.archivedAt ?? "~";
  const rightAt = right.archivedAt ?? "~";
  if (leftAt !== rightAt) return leftAt < rightAt ? -1 : 1;
  return left.demandId < right.demandId ? -1 : left.demandId > right.demandId ? 1 : 0;
}

/**
 * 账本里每个已归档 Demand 的最新修订，按归档时刻编号。账本打不开或列不出时抛出。`lenient: false` 时不读宽松的
 * 一遍（只有 F10 要它）。
 */
export async function readLedgerArchives(
  runtime: ArchiveRuntime,
  ledgerPath: string,
  options: Readonly<{ lenient: boolean }> = { lenient: true },
): Promise<readonly ReadArchive[]> {
  const ledger = await runtime.openRoot(ledgerPath, "$ledger");
  try {
    const ids = await runtime.listArchivedDemandIds(ledger);
    const located: Located[] = [];
    for (const demandId of ids) located.push(await locate(runtime, ledger, demandId));
    located.sort(byArchiveTime);
    const archives: ReadArchive[] = [];
    for (const [index, entry] of located.entries()) {
      const place = entry.located;
      const read = isUnreadable(place)
        ? { strict: place, lenient: place }
        : await readBoth(
            runtime,
            ledger,
            place.archiveRef,
            place.terminalRevision,
            options.lenient,
          );
      archives.push({
        number: index + 1,
        demandId: entry.demandId,
        archivedAt: entry.archivedAt,
        outcome: entry.outcome,
        ...read,
      });
    }
    return archives;
  } finally {
    await ledger.close();
  }
}
