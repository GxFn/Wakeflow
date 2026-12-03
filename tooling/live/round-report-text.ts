import type { LiveCheckReceipt, LiveComparison, RowVerdict } from "./round-check.js";

/**
 * Wakeflow Tooling / Live：`wf live check` 的文字回执。每行一个判决，每个断言一行依据，驱动者的陈述单列；只有数、
 * 时刻（段首的 UTC 与相对它的 `+mm:ss`）、行 id 与运行时的封闭词汇，没有会话、窗口、认领、投递、Demand 的标识，
 * 也没有路径（回执里本来就没有）。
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

function plural(count: number, word: string): string {
  return `${count} ${word}`;
}

function comparisonLines(comparison: LiveComparison): string[] {
  const regressions = comparison.changed.filter((change) => change.regression).length;
  const lines = [
    "",
    `Compared with the receipt checked at ${comparison.against.checkedAt}:`,
    `  ${plural(regressions, "regression(s)")}, ${plural(comparison.changed.length - regressions, "other change(s)")}, ${plural(comparison.unchanged, "unchanged")}`,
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

export function renderLiveCheckReceipt(receipt: LiveCheckReceipt): string {
  const count = (verdict: RowVerdict) =>
    receipt.rows.filter((row) => row.verdict === verdict).length;
  const lines = [
    `Live check: ${receipt.round.id} (${receipt.round.title}), run ${receipt.run}`,
    `Candidate ${receipt.candidate.hostId} ${receipt.candidate.version}, manifest ${receipt.candidate.manifestDigest.slice(0, 19)}; checked ${receipt.checkedAt}`,
    `Hook records kept: ${receipt.hooks.records}${receipt.hooks.complete ? "" : " (incomplete: some unreadable or past the reading cap)"}; retention ${receipt.hooks.retentionDays} days`,
    `Rows: ${count("passed")} passed, ${count("failed")} failed, ${count("not-observed")} not observed, ${count("attested")} attested by the driver (never counted as passed)`,
    `Status: ${receipt.status}`,
  ];
  for (const row of receipt.rows) {
    lines.push("", `${VERDICT_LABEL[row.verdict]}  ${row.id}`);
    lines.push(`  ${row.title}`);
    if (row.segment === null) {
      lines.push("  not marked in this run");
    } else {
      const minutes = Math.round(
        (Date.parse(row.segment.until) - Date.parse(row.segment.from)) / 1000,
      );
      lines.push(
        `  segment from ${row.segment.from} for ${Math.floor(minutes / 60)}m${String(minutes % 60).padStart(2, "0")}s (${row.segment.anchor === "typed-prompt" ? "anchored on the typed prompt's record" : "on the driver's clock"})`,
      );
    }
    for (const assertion of row.assertions) {
      lines.push(
        `  ${ASSERTION_LABEL[assertion.verdict] ?? assertion.verdict}  ${assertion.kind}: ${assertion.detail}`,
      );
    }
    for (const entry of row.attest) {
      lines.push(`  driver ${entry.answer}  ${entry.key}: ${entry.text}`);
    }
  }
  if (receipt.comparison !== null) lines.push(...comparisonLines(receipt.comparison));
  return `${lines.join("\n")}\n`;
}
