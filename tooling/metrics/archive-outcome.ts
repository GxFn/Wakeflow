import { isUnreadable, readLedgerArchives, type TimedEvent } from "./archive-reading.js";
import type { ArchiveRuntime } from "./archive-runtime.js";
import {
  addCount,
  type FirstResultCounts,
  firstResultOf,
  landingToResult,
  leadSecondsOf,
  reviewTimesOf,
  terminalAtOf,
  walkStream,
} from "./archive-walk.js";

/**
 * Wakeflow Tooling / Metrics：一个归档的结局，给用量报告（`usage-metrics.ts`）的第 1、3、4 行与 `--scoreboard` 用。
 *
 * 1.4.11 起（登记 D17）不再自己读事件：归档经运行时的严格路径读出（`archive-reading.ts`），这里只从同一次走读
 * （`archive-walk.ts`）取数，所以与 `wf metrics demands` 的口径逐项相同——
 * - 终态是归档清单记的终态事件。续接过的 Demand 完成不止一次，清单记的是最后那一次；旧的读法取第一个终态事件，
 *   把这样的 Demand 量短了（一例 889 秒对 3,882 秒）。
 * - "一次通过"只有一个定义：接受的那份结果就是这个目标的第一份结果（分母是有结果的目标）。旧的"第一个决定就是
 *   accept"另给出，印出时照它的意思标明。
 * - 目标干活是"落地 → 导入"（B3），评审是"导入 → 针对它的每一份决定"（C3 的第一个数）。
 * 纯函数，加上一个读整份账本的入口。
 */

export interface ArchiveOutcome {
  readonly terminal: "completed" | "cancelled" | null;
  /** 清单记的终态事件的时刻（毫秒）。 */
  readonly terminalAt: number | null;
  /** 第一个事件到清单记的终态事件的秒数（D4）。 */
  readonly leadSeconds: number | null;
  readonly targets: Readonly<{ implementation: number; test: number }>;
  readonly decisions: Readonly<Record<string, number>>;
  readonly firstResult: FirstResultCounts;
  readonly targetWorkSeconds: readonly number[];
  readonly reviewSeconds: readonly number[];
}

/** 一个严格读出的归档的结局。`outcome` 是清单记的终态的种类。 */
export function archiveOutcomeOf(
  archive: Readonly<{
    events: readonly TimedEvent[];
    terminalRevision: number;
    outcome: "completed" | "cancelled" | null;
  }>,
): ArchiveOutcome {
  const walk = walkStream(archive.events);
  const workTypes = [...walk.workTypes.values()];
  const decisions: Record<string, number> = {};
  for (const decision of walk.decisions) addCount(decisions, decision.decision);
  return {
    terminal: archive.outcome,
    terminalAt: terminalAtOf(archive),
    leadSeconds: leadSecondsOf(archive),
    targets: {
      implementation: workTypes.filter((workType) => workType !== "test").length,
      test: workTypes.filter((workType) => workType === "test").length,
    },
    decisions,
    firstResult: firstResultOf(walk),
    targetWorkSeconds: landingToResult(walk),
    reviewSeconds: reviewTimesOf(walk).eachDecision,
  };
}

export interface LedgerOutcomes {
  readonly byDemand: ReadonlyMap<string, ArchiveOutcome>;
  /** 严格读不出的归档：Demand 到原因（与 `wf metrics demands` 印的同一个原因）。 */
  readonly unreadable: ReadonlyMap<string, string>;
}

/** 一份账本里每个已归档 Demand 的最新修订的结局；读不出的归档带原因记下。账本打不开时抛出。 */
export async function readLedgerOutcomes(
  runtime: ArchiveRuntime,
  ledgerPath: string,
): Promise<LedgerOutcomes> {
  const archives = await readLedgerArchives(runtime, ledgerPath, { lenient: false });
  const byDemand = new Map<string, ArchiveOutcome>();
  const unreadable = new Map<string, string>();
  for (const archive of archives) {
    if (isUnreadable(archive.strict)) {
      unreadable.set(archive.demandId, archive.strict.unreadable);
      continue;
    }
    byDemand.set(
      archive.demandId,
      archiveOutcomeOf({ ...archive.strict, outcome: archive.outcome }),
    );
  }
  return { byDemand, unreadable };
}
