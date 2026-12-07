import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { isRecord, readBoundedFile, sha256 } from "../verification/files.js";
import { LiveError } from "./contracts.js";
import { liveRoundById } from "./round-catalog.js";
import { readCheckFacts, rowScope, segmentsOf } from "./round-facts.js";
import { liveRunDirectory, readLiveAttestations, readLiveMarkers } from "./round-mark.js";
import { type AssertionOutcome, evaluateAssertion } from "./round-predicates.js";
import { loadRoundRuntime } from "./round-runtime.js";
import type { LiveRound, LiveRow } from "./round-vocabulary.js";

/**
 * Wakeflow Tooling / Live：`wf live check`（设计说明第 4 节）。
 *
 * 读工作区（只读）、这一次运行的标记与驱动者的陈述，经制品的运行时判一轮里每一行，给出回执：
 *
 * - 一行的判决：有断言不过即**不过**；否则有未观察即**未观察**；断言都过了而这一行带着驱动者陈述的附项时，是
 *   **驱动者陈述**（驱动者答"否"的为不过，文字回执标"FAILED (driver)"；没答或"没看到"的为未观察）——这样的行从不
 *   算通过；其余为**通过**。没有标记的行、段没有结束标记或段是空的行为未观察。行的 `notes` 照列，不进判决。
 * - 整份的状态：有不过为 `failed`（退出码 1）；否则有未观察为 `incomplete`（2）；否则 `passed`（0）。
 * - 机读回执 `.build/live-check/<run>/receipt-<UTC>.json`（`WakeflowLiveCheckReceipt` v1）从不提交：一轮与每行定义的
 *   摘要、每个断言的判决与依据、不带标识的 `comparable`。它与文字回执一样不带会话、窗口、认领、投递、Demand 的
 *   标识与路径。
 * - `--compare`：读一份旧回执的 `comparable`，按行 id 对齐。定义摘要相同的给出判决的变化（通过变成别的标为退步），
 *   不同的写"定义改了，不比"，增删的行列出。
 *
 * 不调用任何 MCP 工具（连 `status`、`verify` 都不调：一次调用写一行用量，`status` 还刷新页面）。
 */

export type RowVerdict = "passed" | "failed" | "not-observed" | "attested";

export interface LiveRowReceipt {
  readonly id: string;
  readonly title: string;
  readonly class: 1 | 2 | 3;
  readonly digest: string;
  readonly verdict: RowVerdict;
  readonly marked: boolean;
  /** 段；`problem` 是它不能判的原因（没有结束标记、段是空的），能判为 null。 */
  readonly segment: Readonly<{
    from: string;
    until: string;
    anchor: string;
    problem: string | null;
  }> | null;
  readonly assertions: readonly AssertionOutcome[];
  readonly attest: readonly Readonly<{ key: string; text: string; answer: string }>[];
  readonly notes: readonly string[];
}

export interface LiveComparableRow {
  readonly id: string;
  readonly digest: string;
  readonly verdict: RowVerdict;
}

export interface LiveComparison {
  readonly against: Readonly<{ checkedAt: string; roundDigest: string }>;
  readonly changed: readonly Readonly<{
    id: string;
    from: RowVerdict;
    to: RowVerdict;
    regression: boolean;
  }>[];
  readonly unchanged: number;
  readonly definitionChanged: readonly string[];
  readonly added: readonly string[];
  readonly removed: readonly string[];
}

export interface LiveCheckReceipt {
  readonly kind: "WakeflowLiveCheckReceipt";
  readonly schemaVersion: 1;
  readonly status: "passed" | "failed" | "incomplete";
  readonly candidate: Readonly<{ hostId: string; version: string; manifestDigest: string }>;
  readonly round: Readonly<{ id: string; title: string; digest: string }>;
  readonly run: string;
  readonly checkedAt: string;
  readonly hooks: Readonly<{ records: number; complete: boolean; retentionDays: number }>;
  /** 另外三种来源读全了没有（没读全时，它能改变的判决为未观察）。 */
  readonly sources: Readonly<{
    usageComplete: boolean;
    helperRecordsComplete: boolean;
    releasesComplete: boolean;
  }>;
  readonly rows: readonly LiveRowReceipt[];
  readonly comparable: Readonly<{
    roundId: string;
    roundDigest: string;
    checkedAt: string;
    rows: readonly LiveComparableRow[];
  }>;
  readonly comparison: LiveComparison | null;
}

export interface LiveCheckRequest {
  readonly repository: string;
  readonly run: string;
  readonly workspace: string;
  readonly artifact: string;
  readonly compare?: string;
  readonly now?: number;
}

function digestOf(value: unknown): string {
  return sha256(JSON.stringify(value));
}

function attestOf(row: LiveRow, answers: Readonly<Record<string, string>> | undefined) {
  return Object.entries(row.attest ?? {}).map(([key, text]) => ({
    key,
    text,
    answer: answers?.[key] ?? "missing",
  }));
}

/** 一行的判决（见文件头）。 */
export function rowVerdict(
  assertions: readonly AssertionOutcome[],
  attest: readonly Readonly<{ answer: string }>[],
): RowVerdict {
  if (assertions.some((assertion) => assertion.verdict === "failed")) return "failed";
  if (attest.some((entry) => entry.answer === "no")) return "failed";
  if (assertions.some((assertion) => assertion.verdict === "not-observed")) return "not-observed";
  if (attest.length === 0) return "passed";
  return attest.every((entry) => entry.answer === "yes") ? "attested" : "not-observed";
}

function readComparable(file: string): LiveCheckReceipt["comparable"] {
  let value: unknown;
  try {
    value = JSON.parse(readBoundedFile(file, 4 * 1024 * 1024).toString("utf8"));
  } catch {
    throw new LiveError("live-compare-invalid");
  }
  const comparable = isRecord(value) ? value.comparable : undefined;
  if (
    !isRecord(value) ||
    value.kind !== "WakeflowLiveCheckReceipt" ||
    !isRecord(comparable) ||
    !Array.isArray(comparable.rows) ||
    typeof comparable.checkedAt !== "string" ||
    typeof comparable.roundDigest !== "string"
  ) {
    throw new LiveError("live-compare-invalid");
  }
  return comparable as unknown as LiveCheckReceipt["comparable"];
}

/** 两份回执按行 id 对齐。 */
export function compareReceipts(
  older: LiveCheckReceipt["comparable"],
  newer: readonly LiveComparableRow[],
): LiveComparison {
  const before = new Map(older.rows.map((row) => [row.id, row]));
  const changed: { id: string; from: RowVerdict; to: RowVerdict; regression: boolean }[] = [];
  const definitionChanged: string[] = [];
  let unchanged = 0;
  for (const row of newer) {
    const previous = before.get(row.id);
    if (previous === undefined) continue;
    if (previous.digest !== row.digest) definitionChanged.push(row.id);
    else if (previous.verdict === row.verdict) unchanged += 1;
    else {
      // 退步：通过（或驱动者陈述）变成了别的，或变成了不过。
      const held = (verdict: RowVerdict) => verdict === "passed" || verdict === "attested";
      changed.push({
        id: row.id,
        from: previous.verdict,
        to: row.verdict,
        regression: (held(previous.verdict) && !held(row.verdict)) || row.verdict === "failed",
      });
    }
  }
  const now = new Set(newer.map((row) => row.id));
  return {
    against: { checkedAt: older.checkedAt, roundDigest: older.roundDigest },
    changed,
    unchanged,
    definitionChanged,
    added: newer.filter((row) => !before.has(row.id)).map((row) => row.id),
    removed: older.rows.filter((row) => !now.has(row.id)).map((row) => row.id),
  };
}

function overallStatus(rows: readonly LiveRowReceipt[]): LiveCheckReceipt["status"] {
  if (rows.some((row) => row.verdict === "failed")) return "failed";
  return rows.some((row) => row.verdict === "not-observed") ? "incomplete" : "passed";
}

async function judgeRows(
  round: LiveRound,
  facts: Awaited<ReturnType<typeof readCheckFacts>>,
  attestations: Readonly<Record<string, Readonly<Record<string, string>>>>,
): Promise<LiveRowReceipt[]> {
  const segments = segmentsOf(facts);
  const rows: LiveRowReceipt[] = [];
  for (const row of round.rows) {
    const marked = segments.get(row.id);
    const attest = attestOf(row, attestations[row.id]);
    const base = {
      id: row.id,
      title: row.title,
      class: row.class,
      digest: digestOf(row),
      attest,
      notes: row.notes ?? [],
    };
    if (marked === undefined) {
      rows.push({
        ...base,
        verdict: "not-observed",
        marked: false,
        segment: null,
        assertions: [],
      });
      continue;
    }
    const scope = rowScope(facts, row, marked);
    const assertions: AssertionOutcome[] = [];
    for (const assertion of row.assert) assertions.push(await evaluateAssertion(scope, assertion));
    rows.push({
      ...base,
      // 段不能判（没有结束标记、段是空的）：连只有陈述的行也未观察（T2 评审 S2）。
      verdict: marked.segment.problem === null ? rowVerdict(assertions, attest) : "not-observed",
      marked: true,
      segment: {
        from: new Date(marked.segment.from).toISOString(),
        until: new Date(marked.segment.until).toISOString(),
        anchor: marked.segment.anchor,
        problem: marked.segment.problem,
      },
      assertions,
    });
  }
  return rows;
}

/**
 * `wf live check`：判一次运行，写机读回执，交回它（文字由 `round-report-text.ts` 渲染）。标记读不出、没有开始标记、
 * 一轮不认得时抛出 `LiveError`（输入不可用）。
 */
export async function checkLiveRound(request: LiveCheckRequest): Promise<LiveCheckReceipt> {
  const directory = liveRunDirectory(request.repository, request.run);
  const markers = readLiveMarkers(directory);
  const begin = markers[0];
  if (begin === undefined) throw new LiveError("live-run-not-begun");
  const round = liveRoundById(begin.round ?? "");
  if (round === null) throw new LiveError("live-round-unknown");
  const attestations = readLiveAttestations(directory);
  const older = request.compare === undefined ? null : readComparable(request.compare);
  const now = request.now ?? Date.now();
  const runtime = await loadRoundRuntime(request.artifact);
  const root = await runtime.archive.openRoot(request.workspace, "$workspace");
  let rows: LiveRowReceipt[];
  let hooks: LiveCheckReceipt["hooks"];
  let sources: LiveCheckReceipt["sources"];
  try {
    const facts = await readCheckFacts(runtime, request.workspace, round, markers, now, root);
    rows = await judgeRows(round, facts, attestations);
    hooks = {
      records: facts.records.length,
      complete: facts.hooksIncomplete === null,
      retentionDays: Math.round(runtime.hookRetentionMilliseconds / 86_400_000),
    };
    sources = {
      usageComplete: facts.usageIncomplete === null,
      helperRecordsComplete: facts.nudgesIncomplete === null,
      releasesComplete: facts.releasesIncomplete === null,
    };
  } finally {
    await root.close();
  }
  const checkedAt = new Date(now).toISOString();
  const roundDigest = digestOf(round);
  const comparableRows = rows.map((row) => ({
    id: row.id,
    digest: row.digest,
    verdict: row.verdict,
  }));
  const receipt: LiveCheckReceipt = {
    kind: "WakeflowLiveCheckReceipt",
    schemaVersion: 1,
    status: overallStatus(rows),
    candidate: runtime.archive.candidate,
    round: { id: round.id, title: round.title, digest: roundDigest },
    run: request.run,
    checkedAt,
    hooks,
    sources,
    rows,
    comparable: { roundId: round.id, roundDigest, checkedAt, rows: comparableRows },
    comparison: older === null ? null : compareReceipts(older, comparableRows),
  };
  mkdirSync(directory, { recursive: true });
  writeFileSync(
    path.join(directory, `receipt-${checkedAt.replace(/[-:.]/gu, "")}.json`),
    `${JSON.stringify(receipt, null, 2)}\n`,
  );
  return receipt;
}
