import { mkdtempSync, readdirSync } from "node:fs";
import path from "node:path";
import { carriesPrivateContent } from "../handoff/handoff.js";
import { assertCanonicalDirectory } from "../lab/inventory.js";
import { modelTestOptions } from "../testing/model-options.js";
import { inspectTestRecording } from "../testing/test-recording.js";
import { isRecord, privateDirectory, readBoundedFile, sha256, writeReport } from "./files.js";

const STATUSES = ["passed", "failed", "interrupted", "unavailable"];
const PROFILES = ["quick", "gate", "artifact"];
const STAGES = [
  "typecheck",
  "check:architecture",
  "lint",
  "format:check",
  "check:unused",
  "check:unused:production",
  "focused-tests",
  "gate",
  "build:check",
  "smoke:artifacts",
];

function object(value: unknown): Record<string, unknown> {
  if (!isRecord(value)) throw new Error("Invalid verification receipt.");
  return value;
}
function choice(value: unknown, allowed: readonly string[]): string {
  if (typeof value !== "string" || !allowed.includes(value))
    throw new Error("Invalid verification category.");
  return value;
}
function digest(value: unknown): string {
  if (typeof value !== "string" || !/^sha256:[a-f0-9]{64}$/u.test(value))
    throw new Error("Invalid verification digest.");
  return value;
}
function integer(value: unknown): number {
  if (
    typeof value !== "number" ||
    !Number.isSafeInteger(value) ||
    value < 0 ||
    value > 1_000_000_000
  )
    throw new Error("Invalid verification count.");
  return value;
}
function instant(value: unknown): string {
  if (
    typeof value !== "string" ||
    !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/u.test(value) ||
    !Number.isFinite(Date.parse(value))
  )
    throw new Error("Invalid verification instant.");
  if (new Date(value).toISOString() !== value) throw new Error("Invalid verification instant.");
  return value;
}

function publicCounts(value: unknown) {
  const counts = object(value);
  return Object.fromEntries(
    ["tests", "passed", "failed", "cancelled", "skipped", "todo", "suites"].map((key) => [
      key,
      integer(counts[key]),
    ]),
  );
}

function modelSummary(value: unknown) {
  if (value === null || value === undefined) return null;
  const model = object(value);
  const parsed = modelTestOptions({
    WAKEFLOW_MODEL_SEED: String(model.seed),
    WAKEFLOW_MODEL_RUNS: String(model.numRuns),
  });
  return {
    seed: parsed.seed,
    numRuns: parsed.numRuns,
    replayRequested: model.path !== undefined || model.replayPath !== undefined,
  };
}

/** quick `--changed` 的回执记着它的选择（producer 的事实）；没有选择（显式文件）时为 null。 */
function selectedTestCount(receipt: Record<string, unknown>): number | null {
  if (receipt.selection === null || receipt.selection === undefined) return null;
  const selection = object(receipt.selection);
  if (!Array.isArray(selection.tests)) throw new Error("Invalid verification selection.");
  return integer(selection.tests.length);
}

/** quick 的静态阶段：`STAGES` 里聚焦测试之前的那些。 */
const QUICK_STATIC_STAGES = STAGES.slice(0, STAGES.indexOf("focused-tests"));

/**
 * 完整通过所需的阶段与测试记录，按回执记下的事实判定：gate 一个阶段加通过的测试记录；artifact
 * 两个阶段、不看记录；quick 全部静态阶段加聚焦测试，而 `--changed` 选中零个测试的回执
 * （`selection.tests` 为空）合法地只有静态阶段、没有测试记录（open-items W35）。
 */
function completenessRule(profile: string, receipt: Record<string, unknown>) {
  if (profile === "gate") return { stages: ["gate"], tests: "passed" as const };
  if (profile === "artifact")
    return { stages: ["build:check", "smoke:artifacts"], tests: "ignored" as const };
  return selectedTestCount(receipt) === 0
    ? { stages: QUICK_STATIC_STAGES, tests: "absent" as const }
    : { stages: [...QUICK_STATIC_STAGES, "focused-tests"], tests: "passed" as const };
}

/** A file in `files[]` ends in `.test.ts`; a case names its declaring module, any `tests/….ts`
 * (the scenario chain declares its cases in a `.chain.ts` module). */
function publicTestPath(value: unknown, ending = ".test.ts"): string {
  if (
    typeof value !== "string" ||
    !/^tests\/[A-Za-z0-9_./-]+\.ts$/u.test(value) ||
    !value.endsWith(ending) ||
    value.includes("//") ||
    value.split("/").some((part) => part === "." || part === "..")
  )
    throw new Error("Invalid public test path.");
  return value;
}

/** At most this many failing cases are listed; `total` always counts all of them (open-items D30). */
const MAXIMUM_FAILED_CASES = 20;
const MAXIMUM_CASE_NAME_CHARACTERS = 200;
/** Replaces a case name that the handoff's private-content patterns match. */
const WITHHELD_CASE_NAME = "(name withheld)";

const compareText = (left: string, right: string) => (left < right ? -1 : left > right ? 1 : 0);

/**
 * The process-isolated runner also reports each test file as a top-level test named by its compiled
 * path (`<root>/.build/tests/….js`). That entry is the file, not a case: `files[]` already says
 * whether the file passed, and its name is a machine path.
 */
function isFileEntry(event: Record<string, unknown>): boolean {
  return (
    event.nesting === 0 &&
    typeof event.name === "string" &&
    typeof event.file === "string" &&
    event.name.endsWith(`/.build/${event.file.replace(/\.ts$/u, ".js")}`)
  );
}

/**
 * The failing cases: every `test` event with `passed: false` in the private stream (a parent whose
 * subtest failed counts too) except the file entries, as the declaring module and the name cut to
 * 200 characters, sorted by file and then name, at most 20. `failedCases` exists whenever `tests`
 * does (`tests` is null for a run without a recording). A file that fails before it registers a case
 * leaves no case here, and when the runner sent no file summary either it is not named anywhere:
 * only the run's aggregate counts show the failure. A name is withheld when the handoff's
 * private-content patterns match it (the current user's home path, the temporary-directory prefixes,
 * credential shapes); that is all it checks, not every possible path. Error text, stacks, stdout and
 * stderr are never read from the event.
 */
function failedCases(events: Buffer) {
  const cases = events
    .toString("utf8")
    .trimEnd()
    .split("\n")
    .map((line): unknown => JSON.parse(line))
    .filter(
      (event): event is Record<string, unknown> =>
        isRecord(event) && event.type === "test" && event.passed === false && !isFileEntry(event),
    )
    .map((event) => {
      if (typeof event.name !== "string") throw new Error("Invalid test event.");
      return {
        file: publicTestPath(event.file, ".ts"),
        name: carriesPrivateContent(event.name)
          ? WITHHELD_CASE_NAME
          : [...event.name].slice(0, MAXIMUM_CASE_NAME_CHARACTERS).join(""),
      };
    })
    .sort(
      (left, right) => compareText(left.file, right.file) || compareText(left.name, right.name),
    );
  return { total: cases.length, cases: cases.slice(0, MAXIMUM_FAILED_CASES) };
}

function testSummary(receipt: Record<string, unknown>, directory: string) {
  if (receipt.tests === null) return null;
  const proof = object(receipt.testEvidence);
  let events: Buffer = Buffer.alloc(0);
  for (const [key, file] of [
    ["selection", "test-selection.json"],
    ["events", "test-events.jsonl"],
  ] as const) {
    const bytes = readBoundedFile(path.join(directory, file), 128 * 1024 * 1024);
    if (sha256(bytes) !== digest(object(proof[key]).digest))
      throw new Error("Test evidence differs from its receipt.");
    if (key === "events") events = bytes;
  }
  const tests = inspectTestRecording(directory);
  const recorded = object(receipt.tests);
  const counts = publicCounts(recorded.counts);
  for (const [key, value] of Object.entries(publicCounts(tests.counts))) {
    if (integer(counts[key]) !== value) throw new Error("Test counts differ from receipt.");
  }
  if (recorded.complete !== tests.complete || recorded.passed !== tests.passed)
    throw new Error("Test outcome differs from receipt.");
  return {
    complete: tests.complete,
    passed: tests.passed,
    counts: publicCounts(tests.counts),
    selectedFiles: tests.selectedFiles.length,
    files: tests.fileResults.map((entry) => {
      if (typeof entry.success !== "boolean") throw new Error("Invalid public test path.");
      return {
        file: publicTestPath(entry.file),
        success: entry.success,
        counts: publicCounts(entry.counts),
      };
    }),
    failedCases: failedCases(events),
  };
}

/** The only exported fields are bounded categories, integers, timestamps, digests, repository-relative
 * test paths and the failing cases (file and name, bounded, see `failedCases`; open-items D30). Raw
 * commands, logs, exceptions, error text, stdout, stderr and arbitrary environment fields never enter
 * this file. The field was added under schemaVersion 1: `verifyCiBundle` reads only kind, version,
 * source and status, so a bundle with or without it verifies the same way. */
export function exportCiVerification(repository: string, summaryFile: string) {
  assertCanonicalDirectory(repository);
  const summary = object(JSON.parse(readBoundedFile(summaryFile, 64 * 1024).toString("utf8")));
  if (
    summary.kind !== "WakeflowVerificationSummary" ||
    summary.schemaVersion !== 1 ||
    typeof summary.receipt !== "string" ||
    !/^\.build\/verification\/run-[A-Za-z0-9]+\/receipt\.json$/u.test(summary.receipt)
  )
    throw new Error("Invalid verification summary.");
  const file = path.join(repository, summary.receipt);
  const directory = path.dirname(file);
  assertCanonicalDirectory(directory);
  const bytes = readBoundedFile(file);
  const receipt = object(JSON.parse(bytes.toString("utf8")));
  if (
    receipt.kind !== "WakeflowVerificationRun" ||
    receipt.schemaVersion !== 1 ||
    receipt.status !== summary.status ||
    receipt.profile !== summary.profile
  )
    throw new Error("Summary and receipt disagree.");
  const status = choice(receipt.status, STATUSES);
  const profile = choice(receipt.profile, PROFILES);
  const input = object(receipt.input);
  const environment = object(receipt.environment);
  if (
    typeof input.commit !== "string" ||
    !/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/u.test(input.commit) ||
    typeof environment.node !== "string" ||
    !/^\d+\.\d+\.\d+$/u.test(environment.node)
  )
    throw new Error("Invalid verification identity.");
  if (
    !Array.isArray(receipt.stages) ||
    receipt.stages.length > 10 ||
    !Array.isArray(input.artifacts) ||
    input.artifacts.length > 2
  )
    throw new Error("Invalid verification scope.");
  const stages = receipt.stages.map((value: unknown) => {
    const stage = object(value);
    return {
      name: choice(stage.name, STAGES),
      status: choice(stage.status, STATUSES),
      durationMs: integer(stage.durationMs),
      exitCode: stage.exitCode === null ? null : integer(stage.exitCode),
    };
  });
  const tests = testSummary(receipt, directory);
  const rule = completenessRule(profile, receipt);
  if (
    status === "passed" &&
    (JSON.stringify(stages.map((s) => s.name)) !== JSON.stringify(rule.stages) ||
      stages.some((s) => s.status !== "passed" || s.exitCode !== 0) ||
      receipt.inputsUnchanged !== true ||
      (rule.tests === "passed" && tests?.passed !== true) ||
      (rule.tests === "absent" && tests !== null))
  )
    throw new Error("Incomplete verification cannot export as passed.");
  if (
    status === "passed" &&
    (object(receipt.inputAfter).digest !== input.digest ||
      object(receipt.inputAfter).commit !== input.commit)
  )
    throw new Error("Verification inputs disagree.");
  if (Date.parse(instant(receipt.finishedAt)) < Date.parse(instant(receipt.startedAt)))
    throw new Error("Verification timestamps disagree.");
  const artifacts = input.artifacts.map((value: unknown) => {
    const artifact = object(value);
    return {
      artifact: choice(artifact.path, [
        "plugins/codex-wakeflow/artifact-manifest.json",
        "plugins/claude-code-wakeflow/artifact-manifest.json",
      ]),
      manifestDigest: digest(artifact.manifestDigest),
    };
  });
  const report = {
    kind: "WakeflowCiVerification",
    schemaVersion: 1,
    source: "unsigned-local-verification-receipt",
    status,
    profile,
    startedAt: instant(receipt.startedAt),
    finishedAt: instant(receipt.finishedAt),
    receiptDigest: sha256(bytes),
    input: {
      commit: input.commit,
      digest: digest(input.digest),
      lockfileDigest: input.lockfileDigest === null ? null : digest(input.lockfileDigest),
    },
    environment: {
      node: environment.node,
      platform: choice(environment.platform, ["darwin", "linux", "win32"]),
      arch: choice(environment.arch, ["arm64", "x64", "ia32", "arm", "ppc64", "s390x", "riscv64"]),
    },
    inputsUnchanged: receipt.inputsUnchanged === true,
    stages,
    tests,
    modelTests: modelSummary(receipt.modelTests),
    artifacts,
    nativeHostAcceptance: "unverified",
  };
  const out = mkdtempSync(path.join(privateDirectory(repository, ".build/ci"), "report-"));
  writeReport(path.join(out, "report.json"), report);
  const reportDigest = sha256(readBoundedFile(path.join(out, "report.json")));
  writeReport(path.join(out, "manifest.json"), {
    kind: "WakeflowCiExportManifest",
    schemaVersion: 1,
    files: [{ path: "report.json", digest: reportDigest }],
  });
  return {
    kind: "WakeflowCiExport",
    schemaVersion: 1,
    status: "passed" as const,
    verificationStatus: status,
    directory: path.relative(repository, out).split(path.sep).join("/"),
    reportDigest,
    changesToSource: false,
  };
}

/** Hard byte-integrity check after copying/downloading an export. Never authenticates its origin. */
export function verifyCiBundle(directory: string) {
  assertCanonicalDirectory(directory);
  if (
    JSON.stringify(readdirSync(directory).sort()) !==
    JSON.stringify(["manifest.json", "report.json"])
  )
    throw new Error("CI bundle contains unexpected files.");
  const manifest = object(
    JSON.parse(readBoundedFile(path.join(directory, "manifest.json"), 4096).toString("utf8")),
  );
  if (
    manifest.kind !== "WakeflowCiExportManifest" ||
    manifest.schemaVersion !== 1 ||
    !Array.isArray(manifest.files) ||
    manifest.files.length !== 1
  )
    throw new Error("Invalid CI bundle manifest.");
  const expected = object(manifest.files[0]);
  const bytes = readBoundedFile(path.join(directory, "report.json"));
  if (expected.path !== "report.json" || digest(expected.digest) !== sha256(bytes))
    throw new Error("CI bundle digest mismatch.");
  const report = object(JSON.parse(bytes.toString("utf8")));
  if (
    report.kind !== "WakeflowCiVerification" ||
    report.schemaVersion !== 1 ||
    report.source !== "unsigned-local-verification-receipt"
  )
    throw new Error("Invalid CI bundle report.");
  return {
    kind: "WakeflowCiBundleInspection",
    schemaVersion: 1,
    status: "passed" as const,
    verificationStatus: choice(report.status, STATUSES),
    reportDigest: sha256(bytes),
    integrity: "matched",
    origin: "unverified",
    nativeHostAcceptance: "unverified",
    changesApplied: false,
  };
}
