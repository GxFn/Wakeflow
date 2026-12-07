import type {
  LiveCheckReceipt,
  LiveComparison,
  LiveRowReceipt,
  RowVerdict,
} from "./round-check.js";

/**
 * Wakeflow Tooling / Live：`wf live check` 的文字回执。每行一个判决，每个断言一行依据，驱动者的陈述与要记下的
 * 宿主事实单列；只有数、时刻（段首的 UTC 与相对它的 `+mm:ss`）、行 id 与运行时的封闭词汇，没有会话、窗口、认领、
 * 投递、Demand 的标识，也没有路径（回执里本来就没有）。一行只因驱动者答"否"而不过时标"FAILED (driver)"。
 */

const VERDICT_LABEL: Readonly<Record<RowVerdict, string>> = {
  passed: "PASSED",
  failed: "FAILED",
  "not-observed": "NOT OBSERVED",
  attested: "ATTESTED",
};

const ASSERTION_LABEL: Readonly<Record<string, string>> = {
  passed: "passed",
  failed: "FAILED",
  "not-observed": "not observed",
};

const DRIVER_FAILED = "FAILED (driver)";

function plural(count: number, singular: string, many = `${singular}s`): string {
  return `${count} ${count === 1 ? singular : many}`;
}

function rowLabel(row: LiveRowReceipt): string {
  if (row.verdict !== "failed") return VERDICT_LABEL[row.verdict];
  return row.assertions.some((assertion) => assertion.verdict === "failed")
    ? VERDICT_LABEL.failed
    : DRIVER_FAILED;
}

function comparisonLines(comparison: LiveComparison): string[] {
  const regressions = comparison.changed.filter((change) => change.regression).length;
  const lines = [
    "",
    `Compared with the receipt checked at ${comparison.against.checkedAt}:`,
    `  ${plural(regressions, "regression")}, ${plural(comparison.changed.length - regressions, "other change")}, ${comparison.unchanged} unchanged`,
  ];
  for (const change of comparison.changed) {
    lines.push(
      `  ${change.regression ? "REGRESSION" : "changed"} ${change.id}: ${VERDICT_LABEL[change.from]} -> ${VERDICT_LABEL[change.to]}`,
    );
  }
  for (const id of comparison.definitionChanged)
    lines.push(`  definition changed, not compared: ${id}`);
  for (const id of comparison.added) lines.push(`  added: ${id}`);
  for (const id of comparison.removed) lines.push(`  removed: ${id}`);
  return lines;
}

function segmentLine(segment: NonNullable<LiveRowReceipt["segment"]>): string {
  if (segment.problem !== null) {
    return `  segment from ${segment.from}: not judged (${segment.problem})`;
  }
  const seconds = Math.round((Date.parse(segment.until) - Date.parse(segment.from)) / 1000);
  return `  segment from ${segment.from} for ${Math.floor(seconds / 60)}m${String(seconds % 60).padStart(2, "0")}s (${segment.anchor === "typed-prompt" ? "anchored on the typed prompt's record" : "on the driver's clock"})`;
}

function yesNo(value: boolean): string {
  return value ? "complete" : "INCOMPLETE";
}

export function renderLiveCheckReceipt(receipt: LiveCheckReceipt): string {
  const count = (verdict: RowVerdict) =>
    receipt.rows.filter((row) => row.verdict === verdict).length;
  const lines = [
    `Live check: ${receipt.round.id} (${receipt.round.title}), run ${receipt.run}`,
    `Candidate ${receipt.candidate.hostId} ${receipt.candidate.version}, manifest ${receipt.candidate.manifestDigest.slice(0, 19)}; checked ${receipt.checkedAt}`,
    `Hook records read from 24 h before the begin marker: ${receipt.hooks.records}${receipt.hooks.complete ? ", complete" : " (incomplete: some unreadable or past the reading cap)"}; retention ${receipt.hooks.retentionDays} days`,
    `Usage lines ${yesNo(receipt.sources.usageComplete)}; helper records ${yesNo(receipt.sources.helperRecordsComplete)}; forced-release receipts ${yesNo(receipt.sources.releasesComplete)} (a verdict an unread record could change is not observed)`,
    `Rows: ${count("passed")} passed, ${count("failed")} failed, ${count("not-observed")} not observed, ${count("attested")} attested by the driver (never counted as passed)`,
    `Status: ${receipt.status}`,
  ];
  for (const row of receipt.rows) {
    lines.push("", `${rowLabel(row)}  ${row.id}`);
    lines.push(`  ${row.title}`);
    lines.push(row.segment === null ? "  not marked in this run" : segmentLine(row.segment));
    for (const assertion of row.assertions) {
      lines.push(
        `  ${ASSERTION_LABEL[assertion.verdict] ?? assertion.verdict}  ${assertion.kind}: ${assertion.detail}`,
      );
    }
    for (const entry of row.attest) {
      lines.push(
        `  ${entry.answer === "no" ? DRIVER_FAILED : `driver ${entry.answer}`}  ${entry.key}: ${entry.text}`,
      );
    }
    for (const note of row.notes) lines.push(`  note to record: ${note}`);
  }
  if (receipt.comparison !== null) lines.push(...comparisonLines(receipt.comparison));
  return `${lines.join("\n")}\n`;
}
