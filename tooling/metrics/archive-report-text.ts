import type { SizeBucket } from "./archive-design-test.js";
import type {
  AcceptsAgainstRecord,
  ArchivedDemandReport,
  DemandMeasures,
} from "./archive-metrics.js";
import type { SecondsDistribution } from "./archive-walk.js";
import type { AdherenceClass, NextAdherenceReport } from "./next-adherence.js";
import { formatSeconds } from "./usage-report-text.js";

/**
 * Wakeflow Tooling / Metrics：`wf metrics demands` 与 `wf metrics next` 的文字版。
 *
 * 只排版：按测量清单的组与编号（`docs/references/backbone-and-measurements.md` 第 5 节）印一份总表，再印每个
 * Demand 一行。Demand 按归档时刻编号；任何 Demand、目标、窗口、会话或认领的标识都不印（数据里有 Demand 标识，
 * 这里不读它）。
 */

const LABEL_WIDTH = 20;
const LINE_WIDTH = 112;

export function count(value: number): string {
  return value.toLocaleString("en-US");
}

export function plural(value: number, singular: string, pluralForm = `${singular}s`): string {
  return `${count(value)} ${value === 1 ? singular : pluralForm}`;
}

export function share(value: number, total: number): string {
  return total === 0 ? "n/a" : `${Math.round((value / total) * 100)}%`;
}

export function counted(entries: readonly (readonly [string, number])[]): string {
  return entries.length === 0
    ? "none"
    : entries.map(([name, value]) => `${name} ${count(value)}`).join(", ");
}

/** 计数的分布：`25 with 1, 4 with 2`（有这个值的个数在前，值在后）。 */
export function spread(histogram: Readonly<Record<string, number>>): string {
  const entries = Object.entries(histogram);
  return entries.length === 0
    ? "none"
    : entries.map(([value, times]) => `${count(times)} with ${value}`).join(", ");
}

export function seconds(distribution: SecondsDistribution, bound = ""): string {
  return distribution.count === 0
    ? "none"
    : `median ${bound}${formatSeconds(distribution.median)}, max ${bound}${formatSeconds(
        distribution.max,
      )} (${count(distribution.count)})`;
}

/** 把一行在 `, ` 或 `; ` 之后折开，每段不超过 `width` 个字符。 */
function wrap(line: string, width: number): string[] {
  const pieces: string[] = [];
  let rest = line;
  while (rest.length > width) {
    const cut = Math.max(rest.lastIndexOf(", ", width - 1), rest.lastIndexOf("; ", width - 1));
    if (cut <= 0) break;
    pieces.push(rest.slice(0, cut + 1));
    rest = rest.slice(cut + 2);
  }
  pieces.push(rest);
  return pieces;
}

export function row(id: string, label: string, lines: readonly string[]): string[] {
  const indent = " ".repeat(5 + LABEL_WIDTH);
  return lines
    .flatMap((line) => wrap(line, LINE_WIDTH - indent.length))
    .map((line, index) =>
      index === 0 ? `${id.padEnd(4)} ${label.padEnd(LABEL_WIDTH)}${line}` : indent + line,
    );
}

function candidateLine(candidate: ArchivedDemandReport["candidate"]): string {
  return `read through the runtime of ${candidate.hostId} ${candidate.version} (manifest ${candidate.manifestDigest.slice(0, 19)})`;
}

const FIRST_OUTCOMES: readonly (readonly [string, string])[] = [
  ["accepted", "accepted"],
  ["indeterminate", "indeterminate"],
  ["rejected-before-send", "rejected before send"],
  ["none", "no outcome"],
];

function landingLines(report: ArchivedDemandReport): string[] {
  const { B1, B2, B3, B5 } = report.aggregate;
  const outcomes = FIRST_OUTCOMES.flatMap(([key, label]) =>
    (B1.firstOutcome[key] ?? 0) === 0 ? [] : [[label, B1.firstOutcome[key] ?? 0] as const],
  );
  const landed = B1.deliveries - (B1.firstOutcome.none ?? 0);
  return [
    "B  Delivery lands with evidence",
    ...row("B1", "Landing", [
      `${plural(B1.deliveries, "delivery", "deliveries")}; first outcome: ${counted(outcomes)}`,
      `accepted on the first outcome: ${count(B1.firstOutcome.accepted ?? 0)} of ${count(landed)} with an outcome (${share(
        B1.firstOutcome.accepted ?? 0,
        landed,
      )}); rearms per delivery: ${spread(B1.rearmsPerDelivery)}; callback reissues ${count(B1.callbackReissues)}`,
    ]),
    ...row("B2", "Prepare to outcome", [
      `first generation (prepare to outcome): ${seconds(B2.firstGeneration)}; after a rearm (rearm to outcome): ${seconds(
        B2.afterRearm,
      )}`,
    ]),
    ...row("B3", "Target work", [`landing to result import: ${seconds(B3)}`]),
    ...row("B5", "Parallel work", [
      `${plural(B5.multiTargetDemands, "Demand")} with two or more targets at work; ${count(
        B5.demandsWithOverlap,
      )} of them with overlapping landing-to-result intervals (${plural(B5.groups, "group")}); largest overlap ${plural(
        B5.largestOverlap,
        "target",
      )}`,
    ]),
  ];
}

function againstRecordText(c5: AcceptsAgainstRecord): string[] {
  const notMet = c5.acceptedNotMet;
  const unchecked = c5.acceptedUnchecked;
  return [
    `${plural(c5.acceptedUnits, "accepted unit")} decided with the judgment facts: accepted not met ${count(
      notMet.withGrounds + notMet.withoutGrounds,
    )} (${count(notMet.withGrounds)} with grounds${
      Object.keys(notMet.by).length === 0 ? "" : `; by ${counted(Object.entries(notMet.by))}`
    }), accepted unchecked ${count(unchecked.withGrounds + unchecked.withoutGrounds)} (${count(
      unchecked.withGrounds,
    )} with grounds); the target's own word overruled by a check or test step: ${count(c5.ownNotMetButChecked)}`,
    `not recorded: ${plural(c5.targetsNotRecorded, "accepted target")} accepted before 1.4.8 (no judgment facts, not counted as zero)`,
  ];
}

/** 计数里为零的项去掉；全为零时是 `none`。 */
function nonZero(counts: Readonly<Record<string, number>>): string {
  return counted(Object.entries(counts).filter(([, value]) => value > 0));
}

function testHalfLines(
  report: ArchivedDemandReport,
): Readonly<Record<"C1" | "C2" | "C3", string[]>> {
  const tests = report.aggregate.designTest.tests;
  if (tests.targets === 0) {
    const none = "test targets: none in these archives";
    return { C1: [none], C2: [none], C3: [none] };
  }
  const first = tests.firstResult;
  return {
    C1: [
      `test targets: accepted on their first result ${count(first.acceptedOnFirstResult)} of ${count(
        first.targetsWithResult,
      )} with a result; first decision was accept ${count(first.firstDecisionAccept)} of ${count(
        first.decidedTargets,
      )} decided`,
    ],
    C2: [
      `test targets: ${plural(tests.targets, "target")} in ${plural(tests.demands, "Demand")} (${count(
        tests.retests,
      )} retests after a product defect); attempts per target ${spread(
        tests.attemptsPerTarget,
      )}; reruns requested ${count(tests.reruns)}`,
      `test targets: contracts replaced per Demand ${spread(tests.contractsReplacedPerDemand)}`,
      // 运行时词汇的每一项都列出（零也列），词汇之外的跟在后面。
      `test targets: attempts by verdict ${counted(Object.entries(tests.verdicts))}`,
      `test targets: failed steps by classification ${counted(Object.entries(tests.failedSteps))}`,
      `test targets: steps per contract ${spread(tests.stepsPerContract)}; step verdicts over all attempts ${counted(
        Object.entries(tests.stepVerdicts),
      )}`,
    ],
    C3: [
      `test targets: landing to import ${seconds(tests.landingToImport)}; import to the test review decision ${seconds(
        tests.importToDecision,
      )}`,
    ],
  };
}

function sizeBuckets(buckets: readonly SizeBucket[]): string {
  return buckets.length === 0
    ? "none"
    : buckets
        .map(
          (entry) =>
            `${entry.bucket} median ${formatSeconds(entry.medianSeconds)} (${count(entry.results)})`,
        )
        .join(", ");
}

function reviewAgainstSizeLines(report: ArchivedDemandReport): string[] {
  const size = report.aggregate.designTest.reviewAgainstSize;
  return [
    `review against change size (implementation results, import to the first decision): by commits reported: ${sizeBuckets(
      size.byCommits,
    )}`,
    `by files changed (from commit evidence, ${count(size.withObservation)} of ${plural(
      size.results,
      "result",
    )}): ${sizeBuckets(size.byFiles)}; lines changed: not recorded`,
  ];
}

function unobservedLine(report: ArchivedDemandReport): string {
  const unobserved = report.aggregate.designTest.commitsUnobserved;
  return unobserved.results === 0
    ? "commits not observed: none"
    : `commits not observed: ${plural(unobserved.results, "result")} in ${plural(
        unobserved.demands,
        "Demand",
      )}; commits named by the report ${spread(unobserved.reported)} (total ${count(
        unobserved.reportedTotal,
      )}), observed by a commit record ${count(
        unobserved.observedTotal,
      )}; named more than 8 (the import records at most 8): ${count(unobserved.aboveImportCap)}`;
}

function criteriaLines(report: ArchivedDemandReport): string[] {
  const { testing, criteria } = report.aggregate.designTest;
  return [
    `testing mode: ${nonZero(testing.modes)}; not readable ${count(testing.unreadable)} of ${plural(
      testing.demands,
      "Demand",
    )}`,
    `source requirement packages read in ${plural(criteria.demands, "Demand")}: ${plural(
      criteria.criteria,
      "criterion",
      "criteria",
    )}, ${count(criteria.keyedChecks)} with a check keyed by their ac-N in the testing decision; ${plural(
      criteria.demandsFullyKeyed,
      "Demand",
    )} with every criterion keyed`,
  ];
}

function acceptanceLines(report: ArchivedDemandReport): string[] {
  const { C1, C2, C3, C4, C5 } = report.aggregate;
  const facts = C4.judgmentFacts;
  const tests = testHalfLines(report);
  return [
    "C  Acceptance has grounds (lines starting with 'test targets' are the Test half)",
    ...row("C1", "First result", [
      `accepted on their first result: ${count(C1.acceptedOnFirstResult)} of ${plural(
        C1.targetsWithResult,
        "target",
      )} with a result; first decision was accept: ${count(C1.firstDecisionAccept)} of ${count(
        C1.decidedTargets,
      )} decided targets`,
      ...tests.C1,
    ]),
    ...row("C2", "Attempts", [
      `${plural(C2.targets, "target")}: results ${spread(C2.results)}; reworks ${spread(
        C2.reworks,
      )}; rearms ${spread(C2.rearms)}; deliveries ${spread(C2.deliveries)}`,
      ...tests.C2,
    ]),
    ...row("C3", "Review", [
      `result to each decision on it: ${seconds(C3.eachDecision)}; result to its first decision: ${seconds(
        C3.firstDecision,
      )}`,
      ...tests.C3,
      ...reviewAgainstSizeLines(report),
    ]),
    ...row("C4", "Contradictions", [
      `${counted(Object.entries(C4.byKind))}; ${plural(C4.demandsWithAttention, "Demand")} list something`,
      `judgment facts: recorded ${count(facts.recorded)}, partly ${count(facts.partly)}, not recorded ${count(
        facts["not-recorded"],
      )} (accepts before 1.4.8: the first two kinds cannot be raised there), no accepts ${count(facts["no-accepts"])}`,
      unobservedLine(report),
    ]),
    ...row("C5", "Against the record", againstRecordText(C5)),
    ...row("C6", "Criteria and checks", criteriaLines(report)),
  ];
}

const PHASE_ORDER: readonly string[] = [
  "planned",
  "delivery-prepared",
  "host-effect-accepted",
  "host-effect-indeterminate",
  "host-effect-rejected",
  "result-reported",
  "review-blocked",
  "escalated",
  "rework-requested",
  "product-defect-rework-requested",
  "accepted",
  "superseded",
  "test-delivery-prepared",
  "test-host-effect-accepted",
  "test-host-effect-indeterminate",
  "test-host-effect-rejected",
  "test-result-reported",
  "test-review-blocked",
  "test-escalated",
  "test-harness-defect",
  "test-another-attempt-requested",
  "test-product-defect",
  "test-contract-replaced",
  "test-accepted",
];

/**
 * D7 逐条提交折出每个目标在各阶段的时间，目标结束之后也照折（数字按这个定义是真的）：这几个阶段的时间是目标结束
 * 之后的，报告里说明。收尾的两代测试目标（产品缺陷那一代与合同被换掉的那一代，运行时的
 * `WAKEFLOW_CLOSED_TEST_GENERATION_PHASES`，1.4.11 B4）也在其中——抄了一份，测试按源文本核对（1.4.11 的整版评审 S5）。
 */
export const PHASES_COUNTED_AFTER_END: readonly string[] = Object.freeze([
  "accepted",
  "superseded",
  "test-accepted",
  "test-product-defect",
  "test-contract-replaced",
]);

function phaseRank(phase: string): number {
  const index = PHASE_ORDER.indexOf(phase);
  return index < 0 ? PHASE_ORDER.length : index;
}

function interruptionLines(report: ArchivedDemandReport): string[] {
  const { D2, D4, D7 } = report.aggregate;
  const phases = [...D7]
    .sort((left, right) => phaseRank(left.phase) - phaseRank(right.phase))
    .map(
      (entry) =>
        `${entry.phase} median ${formatSeconds(entry.medianSeconds)} (${plural(entry.targets, "target")}, total ${formatSeconds(
          entry.totalSeconds,
        )})`,
    );
  return [
    "D  Few interruptions, little ceremony",
    ...row("D2", "Questions to user", [
      `escalations ${count(D2.escalations.count)}, answered ${count(D2.escalations.answered)}, wait ${seconds(
        D2.escalations.wait,
      )} (exact)`,
      `parks ${count(D2.parks.count)}, answered ${count(D2.parks.answered)}, wait ${seconds(
        D2.parks.waitUpperBound,
        "<= ",
      )} (upper bound); blocked decisions before 1.4.8: ${count(D2.blockedBeforeJudgmentFacts)}`,
    ]),
    ...row("D4", "Lead time", [
      `first event to the archive's terminal event: ${seconds(D4)}; ${count(
        report.aggregate.demands.completed,
      )} completed, ${count(report.aggregate.demands.cancelled)} cancelled`,
    ]),
    ...row("D7", "Time per phase", [
      "per target, folded commit by commit; median over the targets that were in the phase:",
      phases.join("; ") || "none",
      `(${PHASES_COUNTED_AFTER_END.slice(0, -1).join(", ")} and ${PHASES_COUNTED_AFTER_END.at(-1)} count the time after the target or its generation ended)`,
    ]),
  ];
}

function readerLines(report: ArchivedDemandReport): string[] {
  const { F10 } = report;
  return [
    "F  Local state holds",
    ...row("F10", "Two readers", [
      `lenient archive reader and strict commit sequence agree on ${count(F10.same)} of ${plural(
        F10.compared,
        "archive",
      )}`,
      ...F10.differences.map((entry) => `Demand ${count(entry.number)}: ${entry.difference}`),
    ]),
  ];
}

function cell(value: string, width: number): string {
  return value.padEnd(width);
}

function medianOf(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((left, right) => left - right);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1
    ? (sorted[middle] ?? null)
    : ((sorted[middle - 1] ?? 0) + (sorted[middle] ?? 0)) / 2;
}

function demandRow(demand: DemandMeasures): string {
  const landed = demand.B1.filter((delivery) => delivery.firstDisposition !== "none").length;
  const accepted = demand.B1.filter((delivery) => delivery.firstDisposition === "accepted").length;
  const attention = Object.values(demand.C4.byKind).reduce((sum, value) => sum + value, 0);
  const questions = demand.D2.escalations.count + demand.D2.parks.count;
  return [
    `${String(demand.number).padStart(3)}  `,
    cell(demand.archivedAt?.slice(0, 10) ?? "unknown", 12),
    cell(demand.outcome ?? "unknown", 11),
    cell(count(demand.commits), 8),
    cell(`${demand.targets.implementation}+${demand.targets.test}`, 8),
    cell(`${accepted}/${landed}`, 9),
    cell(formatSeconds(medianOf(demand.B3)), 12),
    cell(`${demand.C1.acceptedOnFirstResult}/${demand.C1.targetsWithResult}`, 7),
    cell(formatSeconds(medianOf(demand.C3.eachDecision)), 12),
    cell(demand.C4.judgmentFacts === "not-recorded" ? `${attention}*` : String(attention), 5),
    cell(String(questions), 4),
    formatSeconds(demand.D4),
  ].join("");
}

const MODE_LABELS: Readonly<Record<string, string>> = {
  "real-environment": "real-env",
  "controller-only": "controller",
  "not-applicable": "n/a",
};

function attemptSummary(demand: DemandMeasures): string {
  const verdicts: Record<string, number> = {};
  const failed: Record<string, number> = {};
  for (const attempt of demand.designTest.testTargets.flatMap((target) => target.attempts)) {
    verdicts[attempt.verdict] = (verdicts[attempt.verdict] ?? 0) + 1;
    for (const [kind, value] of Object.entries(attempt.failedSteps)) {
      failed[kind] = (failed[kind] ?? 0) + value;
    }
  }
  const failedText =
    Object.keys(failed).length === 0 ? "" : `; failed steps ${counted(Object.entries(failed))}`;
  return `${counted(Object.entries(verdicts))}${failedText}`;
}

function optionalCount(value: number | null): string {
  return value === null ? "-" : String(value);
}

function testDemandRow(demand: DemandMeasures): string {
  const tests = demand.designTest.testTargets;
  const { testing } = demand;
  return [
    `${String(demand.number).padStart(3)}  `,
    cell(testing.mode === null ? "unreadable" : (MODE_LABELS[testing.mode] ?? testing.mode), 12),
    cell(`${optionalCount(testing.keyedChecks)}/${optionalCount(testing.criteria)}`, 9),
    cell(String(tests.length), 7),
    cell(String(tests.reduce((sum, target) => sum + target.attempts.length, 0)), 10),
    cell(String(tests.reduce((sum, target) => sum + target.reruns, 0)), 8),
    cell(tests.map((target) => target.steps).join("+") || "-", 8),
    cell(formatSeconds(medianOf(tests.flatMap((target) => target.landingToImport))), 12),
    cell(formatSeconds(medianOf(tests.flatMap((target) => target.importToDecision))), 12),
    attemptSummary(demand),
  ].join("");
}

function testDemandLines(report: ArchivedDemandReport): string[] {
  const rows = report.demands.filter(
    (demand) =>
      demand.designTest.testTargets.length > 0 || demand.testing.mode === "real-environment",
  );
  if (rows.length === 0) return [];
  return [
    "",
    "Per Demand with test targets or the real-environment mode (keyed checks/criteria, steps per contract)",
    `${"#".padStart(3)}  ${cell("mode", 12)}${cell("keyed", 9)}${cell("tests", 7)}${cell(
      "attempts",
      10,
    )}${cell("reruns", 8)}${cell("steps", 8)}${cell("land>import", 12)}${cell(
      "import>dec.",
      12,
    )}attempt verdicts`,
    ...rows.map(testDemandRow),
  ];
}

function sumOf(values: readonly number[]): number {
  return values.reduce((total, value) => total + value, 0);
}

function sizeDemandRow(demand: DemandMeasures): string {
  const reviews = demand.designTest.reviewAgainstSize;
  const unobserved = demand.designTest.commitsUnobserved;
  const files = reviews.flatMap((entry) => (entry.files === null ? [] : [entry.files]));
  const bytes = reviews.flatMap((entry) => (entry.patchBytes === null ? [] : [entry.patchBytes]));
  const reviewed = reviews.flatMap((entry) =>
    entry.reviewSeconds === null ? [] : [entry.reviewSeconds],
  );
  return [
    `${String(demand.number).padStart(3)}  `,
    cell(String(reviews.length), 9),
    cell(formatSeconds(medianOf(reviewed)), 12),
    cell(String(sumOf(reviews.map((entry) => entry.commits))), 9),
    cell(files.length === 0 ? "not recorded" : count(sumOf(files)), 14),
    cell(bytes.length === 0 ? "not recorded" : count(sumOf(bytes)), 14),
    unobserved.length === 0
      ? "-"
      : unobserved.map((entry) => `${entry.observed}/${entry.reported}`).join(", "),
  ].join("");
}

function sizeDemandLines(report: ArchivedDemandReport): string[] {
  const rows = report.demands.filter((demand) => demand.designTest.reviewAgainstSize.length > 0);
  if (rows.length === 0) return [];
  return [
    "",
    "Per Demand: implementation results, median review time, change size (files and patch bytes",
    "from commit evidence), commits not observed as observed/named per result",
    `${"#".padStart(3)}  ${cell("results", 9)}${cell("review", 12)}${cell("commits", 9)}${cell(
      "files",
      14,
    )}${cell("patch bytes", 14)}not observed`,
    ...rows.map(sizeDemandRow),
  ];
}

function perDemandLines(report: ArchivedDemandReport): string[] {
  if (report.demands.length === 0) return [];
  return [
    "",
    "Per Demand (numbered by archive time; targets implementation+test; * judgment facts not recorded)",
    `${"#".padStart(3)}  ${cell("archived", 12)}${cell("outcome", 11)}${cell("commits", 8)}${cell(
      "targets",
      8,
    )}${cell("B1 first", 9)}${cell("B3 median", 12)}${cell("C1", 7)}${cell("C3 median", 12)}${cell(
      "C4",
      5,
    )}${cell("D2", 4)}D4`,
    ...report.demands.map(demandRow),
  ];
}

/** `wf metrics demands` 的文字报告。 */
export function renderArchivedDemandReport(report: ArchivedDemandReport): string {
  const { archives, aggregate } = report;
  const lines = [
    `Archived Demands in one ledger, ${candidateLine(report.candidate)}`,
    `Archives: ${count(archives.listed)} listed, ${count(archives.read)} read strictly, ${count(
      archives.unreadable.length,
    )} unreadable; ${count(aggregate.demands.completed)} completed, ${count(aggregate.demands.cancelled)} cancelled`,
    ...archives.unreadable.map(
      (entry) => `  Demand ${count(entry.number)} unreadable: ${entry.reason}`,
    ),
    "Times are Wakeflow's record clock; ids are the measurement catalogue's.",
    "",
    ...landingLines(report),
    "",
    ...acceptanceLines(report),
    "",
    ...interruptionLines(report),
    "",
    ...readerLines(report),
    ...perDemandLines(report),
    ...testDemandLines(report),
    ...sizeDemandLines(report),
  ];
  return `${lines.join("\n")}\n`;
}

const CLASS_LABELS: Readonly<Record<AdherenceClass, string>> = {
  named: "did what next named",
  "other-frontier": "advanced another open frontier",
  "no-frontier": "answers no frontier",
  "not-called-for": "nothing open called for it",
};

const LISTED_PAIRS = 8;

/** 文字里的前沿名去掉 `implementation-` 前缀（测试的前沿以 `test-` 开头，照旧）。 */
function frontierText(text: string): string {
  return text.replaceAll("implementation-", "");
}

/** `wf metrics next` 的文字报告。 */
export function renderNextAdherenceReport(report: NextAdherenceReport): string {
  const { archives, aggregate } = report;
  const classes = (Object.keys(CLASS_LABELS) as AdherenceClass[]).map(
    (key) =>
      `${CLASS_LABELS[key]} ${count(aggregate.classes[key])} (${share(aggregate.classes[key], aggregate.classified)})`,
  );
  const pairs = aggregate.notNextPairs
    .slice(0, LISTED_PAIRS)
    .map((entry) => `${frontierText(entry.pair)} ${count(entry.count)}`);
  const recurrences = aggregate.recurrences;
  const lines = [
    `Next adherence in one ledger, ${candidateLine(report.candidate)}`,
    `Archives: ${count(archives.listed)} listed, ${
      report.since === null ? "" : `${count(archives.beforeSince)} started before ${report.since}, `
    }${count(archives.replayed)} replayed, ${count(archives.unreadable.length)} not replayed`,
    ...archives.unreadable.map(
      (entry) => `  Demand ${count(entry.number)} not replayed: ${entry.reason}`,
    ),
    "Each commit after the first is classified against the route and next derived after the commit before it;",
    "frontiers without a test- prefix are implementation frontiers.",
    "",
    ...row("A1", "Next adherence", [
      `${plural(aggregate.classified, "commit")} classified: ${classes.join(", ")}`,
      `answers no frontier: ${counted(Object.entries(aggregate.noFrontier))}`,
      `most frequent not-next pairs (next -> done): ${pairs.join(", ") || "none"}${
        aggregate.notNextPairs.length > LISTED_PAIRS
          ? `, and ${count(aggregate.notNextPairs.length - LISTED_PAIRS)} more (--json lists all)`
          : ""
      }`,
      `route unavailable: ${plural(aggregate.routeUnavailable, "step")}`,
      `next was completion or test planning while the planning gap was open (must be 0): ${
        aggregate.nextPastGap === null
          ? "not measured (the runtime has no planning facts)"
          : plural(aggregate.nextPastGap, "step")
      }`,
      aggregate.shown === null
        ? "next replayed at every step (--root reads the next shown on the usage lines)"
        : `next as shown on the usage lines at ${plural(aggregate.shown.steps, "step")}, ${count(aggregate.shown.differs)} of them not the replayed next; the rest replayed`,
    ]),
    ...row("A2", "Same frontier", [
      `${plural(recurrences.count, "recurrence")} in ${plural(recurrences.demands, "Demand")} with no evidence and no new result between: ${frontierText(
        counted(Object.entries(recurrences.byFrontier)),
      )}; ${count(recurrences.afterAnswer)} of them after the user answered an escalation`,
    ]),
    "",
    "Per Demand (numbered by archive time)",
    `${"#".padStart(3)}  ${cell("commits", 9)}${cell("named", 7)}${cell("other", 7)}${cell(
      "no frontier",
      13,
    )}${cell("not called", 12)}recurrences`,
    ...report.demands.map(
      (demand) =>
        `${String(demand.number).padStart(3)}  ${cell(count(demand.commits), 9)}${cell(
          count(demand.classes.named),
          7,
        )}${cell(count(demand.classes["other-frontier"]), 7)}${cell(
          count(demand.classes["no-frontier"]),
          13,
        )}${cell(count(demand.classes["not-called-for"]), 12)}${count(demand.recurrences.length)}`,
    ),
    "",
    "Not visible to the replay:",
    ...report.unseen.map((entry) => `  - ${entry}`),
  ];
  return `${lines.join("\n")}\n`;
}
