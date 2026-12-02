import path from "node:path";
import { type ArchivedDemandReport, measureArchivedDemands } from "./archive-metrics.js";
import { count, counted, plural, seconds, share, spread } from "./archive-report-text.js";
import { median } from "./archive-walk.js";
import { measureArchivedDemand } from "./demand-metrics.js";
import { measureNextAdherence, type NextAdherenceReport } from "./next-adherence.js";
import { measureUsage, type UsageDistribution, type UsageReport } from "./usage-metrics.js";
import { formatSeconds } from "./usage-report-text.js";
import {
  CENSUS_NOT_MEASURED,
  measureWorkspaceCensus,
  type WorkspaceCensus,
} from "./workspace-census.js";

/**
 * Wakeflow Tooling / Metrics：一条命令出整张测量表（`wf metrics table`，测量清单第 7 节的工具批次 5）。
 *
 * 按清单第 5 节的次序印出每一行：工具今天算得出的给出编号与值（调用各命令的函数，不解析它们的文字），其余写明
 * "no tool"、"needs a live round"、"not run here"（工具在，但要一次性副本、`status`/`verify` 或维护者的回执）。
 * `--root` 给出时再读那个工作区的用量记录与普查；不给时那几行是 "needs --root"。维护者在一个版本前后各跑一次，
 * 更新清单时照抄。只读；文字与 JSON 里都没有标识与路径。
 */

export type CatalogueRowStatus =
  | "computed"
  | "no tool"
  | "needs a live round"
  | "not run here"
  | "needs --root"
  | "abandoned";

export interface CatalogueRow {
  readonly id: string;
  readonly status: CatalogueRowStatus;
  readonly value: string;
}

export interface CatalogueTable {
  readonly kind: "WakeflowCatalogueTable";
  readonly schemaVersion: 1;
  readonly status: "passed";
  readonly candidate: ArchivedDemandReport["candidate"];
  readonly sources: Readonly<{
    archives: Readonly<{ listed: number; read: number; unreadable: number }>;
    workspace: "read" | "not given" | "not readable";
  }>;
  readonly rows: readonly CatalogueRow[];
}

interface Sources {
  readonly demands: ArchivedDemandReport;
  readonly next: NextAdherenceReport;
  readonly usage: UsageReport | null;
  readonly census: WorkspaceCensus | null;
  /** 每个归档的 Controller 手写字节数除以目标数（`wf metrics archive` 的口径，D6）。 */
  readonly authoredPerTarget: readonly number[];
}

type Cell = Readonly<{ status: CatalogueRowStatus; value: string }>;

const computed = (value: string): Cell => ({ status: "computed", value });
const noTool = (value: string): Cell => ({ status: "no tool", value });
const liveRound = (value: string): Cell => ({ status: "needs a live round", value });
const notRunHere = (value: string): Cell => ({ status: "not run here", value });
const NEEDS_ROOT: Cell = { status: "needs --root", value: "read from a workspace (--root)" };

function withUsage(sources: Sources, value: (usage: UsageReport) => string): Cell {
  return sources.usage === null ? NEEDS_ROOT : computed(value(sources.usage));
}

function withCensus(sources: Sources, value: (census: WorkspaceCensus) => string): Cell {
  if (sources.census === null) return NEEDS_ROOT;
  if (sources.census.problem !== null) {
    return notRunHere(`workspace not readable: ${sources.census.problem}`);
  }
  return computed(value(sources.census));
}

function spreadOf(distribution: UsageDistribution): string {
  return `median ${distribution.median ?? "n/a"}, p90 ${distribution.p90 ?? "n/a"}`;
}

// ---- A ---------------------------------------------------------------------------

function a1(sources: Sources): Cell {
  const { classes, classified } = sources.next.aggregate;
  return computed(
    `${plural(classified, "commit")}: did what next named ${share(classes.named, classified)}, another open frontier ${share(
      classes["other-frontier"],
      classified,
    )}, answers no frontier ${share(classes["no-frontier"], classified)}, nothing open called for it ${share(
      classes["not-called-for"],
      classified,
    )}`,
  );
}

function a2(sources: Sources): Cell {
  const { recurrences } = sources.next.aggregate;
  return computed(
    `${plural(recurrences.count, "recurrence")} in ${plural(recurrences.demands, "Demand")}, ${count(
      recurrences.afterAnswer,
    )} after an answer`,
  );
}

const A_ROWS: Readonly<Record<string, (sources: Sources) => Cell>> = {
  A1: a1,
  A2: a2,
  A3: (sources) =>
    withUsage(
      sources,
      (usage) =>
        `calls per Demand, all windows ${spreadOf(usage.callsPerDemand.allWindows)}; Controller ${spreadOf(
          usage.callsPerDemand.controller,
        )}; read-only share ${
          usage.callsPerDemand.readOnlyShare === null
            ? "n/a"
            : `${Math.round(usage.callsPerDemand.readOnlyShare * 100)}%`
        }`,
    ),
  A4: (sources) =>
    withUsage(
      sources,
      (usage) =>
        `not ok ${count(usage.notOk.calls)} of ${plural(usage.sources.calls, "call")}: refusals ${count(
          usage.notOk.refusals.reduce((sum, entry) => sum + entry.count, 0),
        )}; after a refusal followed by a success ${count(usage.afterRefusal.followedBySuccess)}, not ${count(
          usage.afterRefusal.notFollowed,
        )}`,
    ),
  A5: (sources) =>
    withUsage(
      sources,
      (usage) =>
        `never called: ${count(usage.neverCalled.tools.length)} of ${count(
          usage.neverCalled.toolsKnown,
        )} tools, ${count(usage.neverCalled.operations.length)} of ${count(
          usage.neverCalled.operationsKnown,
        )} operations`,
    ),
  A6: (sources) =>
    withUsage(sources, (usage) => {
      const placed = Object.entries(usage.byRolePlacement).filter(
        ([, entry]) => entry.primary + entry.worktree > 0,
      );
      return placed.length === 0
        ? "no call recorded the pod placement of its window (recorded since 1.4.10)"
        : placed
            .map(
              ([role, entry]) =>
                `${role} primary pod ${count(entry.primary)} / worktree pod ${count(entry.worktree)}`,
            )
            .join("; ");
    }),
};

// ---- B ---------------------------------------------------------------------------

const B_ROWS: Readonly<Record<string, (sources: Sources) => Cell>> = {
  B1: ({ demands }) => {
    const { B1 } = demands.aggregate;
    const landed = B1.deliveries - (B1.firstOutcome.none ?? 0);
    return computed(
      `${plural(B1.deliveries, "delivery", "deliveries")}; accepted on the first outcome ${count(
        B1.firstOutcome.accepted ?? 0,
      )} of ${count(landed)} (${share(B1.firstOutcome.accepted ?? 0, landed)}); rearms per delivery ${spread(
        B1.rearmsPerDelivery,
      )}; callback reissues ${count(B1.callbackReissues)}`,
    );
  },
  B2: ({ demands }) =>
    computed(
      `prepare to outcome ${seconds(demands.aggregate.B2.firstGeneration)}; after a rearm ${seconds(
        demands.aggregate.B2.afterRearm,
      )}`,
    ),
  B3: ({ demands }) => computed(`landing to result import ${seconds(demands.aggregate.B3)}`),
  B4: (sources) =>
    withCensus(
      sources,
      ({ B4 }) =>
        `${count(B4.endedTurnBeforeImport)} of ${plural(
          B4.landed,
          "landed delivery",
          "landed deliveries",
        )} with a kept landing record ended a turn before importing a result (${count(
          B4.withoutResult,
        )} without a result)`,
    ),
  B5: ({ demands }) => {
    const { B5 } = demands.aggregate;
    return computed(
      `${count(B5.demandsWithOverlap)} of ${plural(
        B5.multiTargetDemands,
        "Demand",
      )} with two or more targets at work overlap; largest overlap ${plural(B5.largestOverlap, "target")}`,
    );
  },
};

// ---- C ---------------------------------------------------------------------------

const C_ROWS: Readonly<Record<string, (sources: Sources) => Cell>> = {
  C1: ({ demands }) => {
    const { C1 } = demands.aggregate;
    const tests = demands.aggregate.designTest.tests.firstResult;
    return computed(
      `accepted on their first result ${count(C1.acceptedOnFirstResult)} of ${count(
        C1.targetsWithResult,
      )} targets with a result (test targets ${count(tests.acceptedOnFirstResult)} of ${count(
        tests.targetsWithResult,
      )}); first decision was accept ${count(C1.firstDecisionAccept)} of ${count(C1.decidedTargets)}`,
    );
  },
  C2: ({ demands }) => {
    const { C2, designTest } = demands.aggregate;
    return computed(
      `${plural(C2.targets, "target")}: results ${spread(C2.results)}; reworks ${spread(
        C2.reworks,
      )}; test targets ${count(designTest.tests.targets)}, attempts ${count(
        designTest.tests.attempts,
      )}, reruns ${count(designTest.tests.reruns)}`,
    );
  },
  C3: ({ demands }) =>
    computed(
      `result to its first decision ${seconds(demands.aggregate.C3.firstDecision)}; test targets ${seconds(
        demands.aggregate.designTest.tests.importToDecision,
      )}`,
    ),
  C4: ({ demands }) => {
    const unobserved = demands.aggregate.designTest.commitsUnobserved;
    return computed(
      `${counted(Object.entries(demands.aggregate.C4.byKind))}; commits not observed: ${plural(
        unobserved.results,
        "result",
      )}, ${count(unobserved.aboveImportCap)} naming more than 8 commits`,
    );
  },
  C5: ({ demands }) => {
    const { C5 } = demands.aggregate;
    return computed(
      `${plural(C5.acceptedUnits, "accepted unit")} with judgment facts: accepted not met ${count(
        C5.acceptedNotMet.withGrounds + C5.acceptedNotMet.withoutGrounds,
      )} (${count(C5.acceptedNotMet.withGrounds)} with grounds), accepted unchecked ${count(
        C5.acceptedUnchecked.withGrounds + C5.acceptedUnchecked.withoutGrounds,
      )}; ${plural(C5.targetsNotRecorded, "target")} accepted before 1.4.8 not counted`,
    );
  },
  C6: ({ demands }) => {
    const { criteria } = demands.aggregate.designTest;
    return notRunHere(
      `coverage is computed by the completion gate at read time; criteria with a check keyed by their ac-N: ${count(
        criteria.keyedChecks,
      )} of ${count(criteria.criteria)} (wf metrics demands)`,
    );
  },
  C7: (sources) =>
    withUsage(sources, ({ quality }) => {
      // 读不出的归档不算进完成的 Demand，也不当作零（同用量报告第 14 行）。
      const completed =
        quality.archivesNotRead === null
          ? "completed Demands unknown: the Ledger could not be read"
          : `${plural(quality.completedDemands, "completed Demand")}${
              quality.archivesNotRead === 0
                ? ""
                : ` read strictly, ${plural(quality.archivesNotRead, "archive")} not read (not counted)`
            }`;
      return quality.defectsAfterAcceptance === null
        ? `not recorded before 1.4.8 (${completed})`
        : `${count(quality.defectsAfterAcceptance)} defects found after acceptance over ${completed}`;
    }),
  C8: () =>
    noTool("computed per result at read time; the undeclared outside prompts are a C4 kind"),
  C9: () => notRunHere("status reads the branch heads at read time"),
  C10: () => liveRound("a real-environment test Demand on a real host"),
  C11: () => noTool("real-model evaluations"),
};

// ---- D ---------------------------------------------------------------------------

const D_ROWS: Readonly<Record<string, (sources: Sources) => Cell>> = {
  D1: (sources) =>
    withUsage(sources, ({ waiting }) => {
      const stops = waiting.stops;
      return `${plural(stops.count, "stop")} for the user (${count(stops.open)} open), ${formatSeconds(
        stops.seconds,
      )} in total, longest ${formatSeconds(stops.longestSeconds)}`;
    }),
  D2: ({ demands }) => {
    const { D2 } = demands.aggregate;
    return computed(
      `escalations ${count(D2.escalations.count)} (wait ${seconds(D2.escalations.wait)}); parks ${count(
        D2.parks.count,
      )} (wait ${seconds(D2.parks.waitUpperBound, "<= ")})`,
    );
  },
  D3: () => noTool("needs the questions classified by hand"),
  D4: ({ demands }) =>
    computed(`first event to the archive's terminal event ${seconds(demands.aggregate.D4)}`),
  D5: (sources) =>
    withUsage(
      sources,
      ({ requirements }) =>
        `${plural(requirements.published, "publication")}: median ${formatSeconds(
          requirements.secondsMedian,
        )}, previews median ${requirements.previewsMedian ?? "n/a"}`,
    ),
  D6: ({ authoredPerTarget }) =>
    computed(
      `Controller-authored bytes per target: median ${
        authoredPerTarget.length === 0 ? "n/a" : count(Math.round(median(authoredPerTarget) ?? 0))
      } B over ${plural(authoredPerTarget.length, "archive")} with targets (target 3,500 B)`,
    ),
  D7: ({ demands }) =>
    computed(
      `the four phases holding the most time, median per target: ${
        demands.aggregate.D7.slice(0, 4)
          .map((entry) => `${entry.phase} ${formatSeconds(entry.medianSeconds)}`)
          .join("; ") || "none"
      }`,
    ),
  D8: () => noTool("needs the usage records read together with the decisions"),
  D9: () => liveRound("a real Demand that uses every role"),
};

// ---- E 与 F ----------------------------------------------------------------------

const E_ROWS: Readonly<Record<string, (sources: Sources) => Cell>> = {
  E1: () => liveRound("the fault table walked on real windows"),
  E2: () => liveRound("the twelve acceptance rows of 1.4.10, per transport"),
  E3: () => liveRound("the one-shot wake-up, per transport"),
  E4: () => liveRound("desktop: cleared with work, server disconnected"),
  E5: (sources) =>
    withCensus(sources, ({ E5 }) =>
      Object.entries(E5.byRole)
        .map(
          ([role, activity]) =>
            `${role} ${plural(activity.prompts, "prompt")}, ${plural(activity.compactions, "compaction")}`,
        )
        .join("; "),
    ),
  E6: () => noTool("read the hosts' release notes"),
  E7: () => notRunHere("status and verify compute the window facts at read time"),
  E8: () => liveRound("a real Codex session"),
  E9: () => liveRound("the paths not walked yet"),
};

const F_ROWS: Readonly<Record<string, (sources: Sources) => Cell>> = {
  F1: () => notRunHere("wf metrics storage needs a disposable copy of a workspace"),
  F2: () => noTool("ad-hoc profiling"),
  F3: (sources) =>
    withUsage(sources, ({ recovery, sources: read }) => {
      const recover = Object.values(recovery.recoverCalls).reduce((sum, value) => sum + value, 0);
      return `recover calls ${count(recover)}, rearms ${count(recovery.rearm)}, idempotent replays ${count(
        recovery.idempotentReplays,
      )}, blocked previews ${count(recovery.blockedPreviews)} of ${count(recovery.previews)}; incidents ${count(
        read.incidents,
      )}`;
    }),
  F4: () => noTool("timed once, a conclusion exists"),
  F5: () => notRunHere("verify computes the workspace gates"),
  F6: () => ({ status: "abandoned", value: "shelved until a real need" }),
  F7: (sources) =>
    withCensus(sources, ({ F7 }) => {
      // 读到上限时是下界（普查的 F7 写明）；比对按投递与会话各一次。
      const bound = F7.complete ? "" : "at least ";
      return `${bound}${count(F7.deliveriesCompared)} deliveries compared in ${plural(
        F7.compared,
        "comparison",
      )}: ${bound}${count(F7.same)} same, ${bound}${count(F7.compared - F7.same)} differ${
        F7.compared === F7.same ? "" : ` (${counted(Object.entries(F7.byKind))})`
      }; ${bound}${count(F7.withoutRecords)} without a kept record${
        F7.complete ? "" : " (the hook read reached its cap)"
      }`;
    }),
  F8: () => noTool(CENSUS_NOT_MEASURED.find((entry) => entry.id === "F8")?.reason ?? ""),
  F9: (sources) =>
    withCensus(sources, ({ F9 }) =>
      F9.present
        ? `${plural(F9.files, "file")}, ${count(F9.bytes)} bytes, oldest ${formatSeconds(F9.oldestAgeSeconds)} old`
        : "directory not present",
    ),
  F10: ({ demands }) =>
    computed(
      `the two archive readers agree on ${count(demands.F10.same)} of ${plural(demands.F10.compared, "archive")}`,
    ),
  F11: (sources) =>
    withCensus(sources, ({ F11 }) =>
      F11.length === 0
        ? "no design or test surface"
        : F11.map(
            (entry) =>
              `${entry.surface} ${entry.directory} ${entry.present ? `${count(entry.files)} files` : "absent"}`,
          ).join("; "),
    ),
};

const G_ROWS: Readonly<Record<string, (sources: Sources) => Cell>> = {
  G1: () => notRunHere("the receipt of wf verify gate or gate:sandbox"),
  G2: () => notRunHere("the remote gate (verify.yml)"),
  G3: () => notRunHere("wf handoff"),
  G4: () => notRunHere("pinned in the artifact tests"),
  G5: () => notRunHere("pinned in the static guards"),
  G6: () => notRunHere("smoke:artifacts"),
  G7: () => notRunHere("wf timings and wf impact report"),
};

/** 清单第 5 节的各组，按次序。 */
const CATALOGUE_GROUPS: readonly Readonly<{
  group: string;
  title: string;
  rows: Readonly<Record<string, (sources: Sources) => Cell>>;
}>[] = [
  { group: "A", title: "Next is given by the tool (F1)", rows: A_ROWS },
  { group: "B", title: "Delivery lands with evidence (F2)", rows: B_ROWS },
  { group: "C", title: "Acceptance has grounds (F3)", rows: C_ROWS },
  { group: "D", title: "Few interruptions, little ceremony (F4)", rows: D_ROWS },
  { group: "E", title: "A lost window comes back (F5)", rows: E_ROWS },
  { group: "F", title: "Local state holds (F6)", rows: F_ROWS },
  { group: "G", title: "The maintainer's own verification", rows: G_ROWS },
];

function authoredPerTargetOf(ledger: string, report: ArchivedDemandReport): readonly number[] {
  return report.demands.flatMap((demand) => {
    try {
      const measured = measureArchivedDemand(path.join(ledger, ...demand.archiveRef.split("/")));
      return measured.targets === 0 ? [] : [measured.authoredBytes.perTarget];
    } catch {
      return [];
    }
  });
}

/**
 * `wf metrics table`：一份账本（与可选的一个工作区）上整张测量表。各行的值由 `wf metrics demands`、`next`、`usage`、
 * `census` 与 `archive` 的函数算出。
 */
export async function measureCatalogueTable(
  request: Readonly<{ ledger: string; workspace: string | null; artifact: string }>,
): Promise<CatalogueTable> {
  const demands = await measureArchivedDemands({
    ledger: request.ledger,
    artifact: request.artifact,
  });
  const next = await measureNextAdherence({ ledger: request.ledger, artifact: request.artifact });
  const usage =
    request.workspace === null
      ? null
      : await measureUsage({
          workspace: request.workspace,
          since: null,
          until: null,
          timeline: null,
          scoreboard: null,
          artifact: request.artifact,
        });
  const census =
    request.workspace === null
      ? null
      : await measureWorkspaceCensus({ workspace: request.workspace, artifact: request.artifact });
  const sources: Sources = {
    demands,
    next,
    usage,
    census,
    authoredPerTarget: authoredPerTargetOf(request.ledger, demands),
  };
  const rows = CATALOGUE_GROUPS.flatMap(({ rows: group }) =>
    Object.entries(group).map(([id, cell]) => ({ id, ...cell(sources) })),
  );
  return {
    kind: "WakeflowCatalogueTable",
    schemaVersion: 1,
    status: "passed",
    candidate: demands.candidate,
    sources: {
      archives: {
        listed: demands.archives.listed,
        read: demands.archives.read,
        unreadable: demands.archives.unreadable.length,
      },
      workspace: census === null ? "not given" : census.problem === null ? "read" : "not readable",
    },
    rows,
  };
}

const ROW_WIDTH = 112;

function wrapped(id: string, status: CatalogueRowStatus, value: string): string[] {
  const head = `${id.padEnd(5)}${status === "computed" ? "" : `[${status}] `}`;
  const indent = " ".repeat(5);
  const words = `${head}${value}`.split(" ");
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const candidate = current.length === 0 ? word : `${current} ${word}`;
    if (candidate.length > ROW_WIDTH && current.length > 0) {
      lines.push(current);
      current = `${indent}${word}`;
    } else current = candidate;
  }
  lines.push(current);
  return lines;
}

/** `wf metrics table` 的文字版：每组一个标题，每行编号在前；不是算出来的行在值前面写明为什么。 */
export function renderCatalogueTable(table: CatalogueTable): string {
  const statuses: Record<string, number> = {};
  for (const entry of table.rows) statuses[entry.status] = (statuses[entry.status] ?? 0) + 1;
  const lines = [
    `Measurement catalogue, read through the runtime of ${table.candidate.hostId} ${table.candidate.version} (manifest ${table.candidate.manifestDigest.slice(0, 19)})`,
    `Archives: ${count(table.sources.archives.listed)} listed, ${count(
      table.sources.archives.read,
    )} read strictly, ${count(table.sources.archives.unreadable)} unreadable; workspace ${table.sources.workspace}`,
    `Rows: ${counted(Object.entries(statuses))}`,
  ];
  for (const { group, title } of CATALOGUE_GROUPS) {
    lines.push("", `${group}  ${title}`);
    for (const entry of table.rows.filter((candidate) => candidate.id.startsWith(group))) {
      lines.push(...wrapped(entry.id, entry.status, entry.value));
    }
  }
  return `${lines.join("\n")}\n`;
}
