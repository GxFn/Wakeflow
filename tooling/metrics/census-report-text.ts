import { count, counted, plural, row } from "./archive-report-text.js";
import { formatSeconds } from "./usage-report-text.js";
import type { DirectoryCount, RoleActivity, WorkspaceCensus } from "./workspace-census.js";

/**
 * Wakeflow Tooling / Metrics：`wf metrics census` 的文字版。只排版：按测量清单的组与编号印出普查的各行。没有会话、
 * 窗口、认领或 Demand 的标识，也没有路径；Demand 按编号（归档的按归档时刻，还开着的排在后面）。
 */

function candidateLine(candidate: WorkspaceCensus["candidate"]): string {
  return `read through the runtime of ${candidate.hostId} ${candidate.version} (manifest ${candidate.manifestDigest.slice(0, 19)})`;
}

function demandLabel(entry: Readonly<{ number: number; open: boolean }>): string {
  return `Demand ${count(entry.number)}${entry.open ? " (open)" : ""}`;
}

function headerLines(census: WorkspaceCensus): string[] {
  const { hooks, demands } = census;
  const span =
    hooks.oldestDay === null ? "none kept" : `days ${hooks.oldestDay} to ${hooks.newestDay}`;
  return [
    `Hook records: ${plural(hooks.records, "record")} in ${plural(hooks.sessions, "session")}, ${span} (kept 30 days)`,
    `  unreadable record files: ${count(hooks.unreadable)}${
      hooks.complete ? "" : "; more records than one reading takes, the rest not read"
    }${hooks.hostsUnreadable === 0 ? "" : `; ${plural(hooks.hostsUnreadable, "host")} not readable`}`,
    `Demands: ${count(demands.archived)} archived, ${count(demands.open)} open; ${count(
      demands.unreadable.length,
    )} not readable`,
    ...(demands.ledgerProblem === null ? [] : [`  ledger not readable: ${demands.ledgerProblem}`]),
    ...demands.unreadable.map((entry) => `  ${demandLabel(entry)} not readable: ${entry.reason}`),
  ];
}

function landingLines(census: WorkspaceCensus): string[] {
  const { F7 } = census;
  // 读到上限时最新的记录没读：各个数只是下界，前面写明 at least。
  const bound = F7.complete ? "" : "at least ";
  return [
    ...(F7.complete
      ? []
      : [
          "incomplete: the prompt records reached the reading cap, the newest were not read, so the counts below are lower bounds",
        ]),
    `${plural(F7.deliveries, "delivery", "deliveries")}; ${bound}${count(
      F7.withoutRecords,
    )} without a kept record matching them (both rules: not landed); ${bound}${count(
      F7.deliveriesCompared,
    )} compared, in ${plural(F7.compared, "comparison")} (one per delivery and session): ${bound}${count(
      F7.same,
    )} same, ${bound}${count(F7.compared - F7.same)} differ`,
    ...(F7.compared === F7.same ? [] : [`by kind: ${counted(Object.entries(F7.byKind))}`]),
    ...F7.disagreements.map(
      (entry) =>
        `${demandLabel(entry)}, target ${entry.target === null ? "unknown" : count(entry.target)}: ${entry.kind}`,
    ),
    ...(F7.helperRefuses
      ? [
          "the hook directory holds an unreadable user-prompt-submit record file, so the helper refuses every lookup, counted as cannot-read (an upper bound)",
        ]
      : []),
    "helper: latest matching record of the session, no time bound; server: records since the delivery was prepared",
  ];
}

function turnLines(census: WorkspaceCensus): string[] {
  const { B4 } = census;
  return [
    `${plural(B4.landed, "landed delivery", "landed deliveries")} with the landing record kept`,
    `ended a turn before importing a result: ${count(B4.endedTurnBeforeImport)} (${count(
      B4.withoutResult,
    )} of them have no result yet); turns ended in all: ${count(B4.turnsEnded)}`,
  ];
}

const ROLE_ORDER = ["controller", "design", "product", "test", "other"];

function roleText(role: string, activity: RoleActivity): string {
  return `${role} ${plural(activity.sessions, "session")}, ${plural(activity.prompts, "prompt")} (at most ${count(
    activity.maxPromptsPerSession,
  )} in one session), ${plural(activity.compactions, "compaction")}, ${plural(activity.clears, "clear")}`;
}

function roleRank(role: string): number {
  const index = ROLE_ORDER.indexOf(role);
  return index < 0 ? ROLE_ORDER.length : index;
}

function windowLines(census: WorkspaceCensus): string[] {
  const roles = Object.keys(census.E5.byRole).sort(
    (left, right) => roleRank(left) - roleRank(right) || (left < right ? -1 : 1),
  );
  if (roles.length === 0) return ["no session in the kept hook records"];
  return [
    ...roles.map((role) => {
      const activity = census.E5.byRole[role];
      return activity === undefined ? role : roleText(role, activity);
    }),
    "role: the session's working directory against the window roots of the configuration",
  ];
}

function directoryText(entry: DirectoryCount): string {
  if (!entry.present) return "not present";
  return `${plural(entry.files, "file")}, ${count(entry.bytes)} bytes${
    entry.oldestAgeSeconds === null ? "" : `, oldest ${formatSeconds(entry.oldestAgeSeconds)} old`
  }`;
}

/** `wf metrics census` 的文字报告。 */
export function renderWorkspaceCensus(census: WorkspaceCensus): string {
  const head = `Workspace census, ${candidateLine(census.candidate)}`;
  if (census.problem !== null) {
    return `${[head, `Workspace not readable: ${census.problem}`].join("\n")}\n`;
  }
  const lines = [
    head,
    ...headerLines(census),
    "Ids are the measurement catalogue's.",
    "",
    "B  Delivery lands with evidence",
    ...row("B4", "Turn, no result", turnLines(census)),
    "",
    "E  A lost window comes back",
    ...row("E5", "Prompts, compacting", windowLines(census)),
    "",
    "F  Local state holds",
    ...row("F7", "Two landing rules", landingLines(census)),
    ...census.notMeasured.flatMap((entry) => row(entry.id, "Not measured", [entry.reason])),
    ...row("F9", "Helper observations", [directoryText(census.F9)]),
    ...row(
      "F11",
      "Drafts and fixtures",
      census.F11.length === 0
        ? ["no design or test surface in the configuration"]
        : census.F11.map((entry) => `${entry.surface} ${entry.directory}: ${directoryText(entry)}`),
    ),
  ];
  return `${lines.join("\n")}\n`;
}
