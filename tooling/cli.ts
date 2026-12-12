import path from "node:path";
import { summarizeAtlasDrift } from "./atlas/drift.js";
import { BuildLockError } from "./build-lock.js";
import { CodexError } from "./codex/error.js";
import { prepareTask } from "./codex/prepare.js";
import { runTask, sandboxTask } from "./codex/run.js";
import { scanTask } from "./codex/scan.js";
import { collectDiagnosticBundle, inspectDiagnosticBundle } from "./diagnostics/bundle.js";
import {
  inspectArtifactInstallation,
  inspectDevelopmentEnvironment,
} from "./diagnostics/doctor.js";
import { exportDiagnosticSummary, inspectDiagnosticSummary } from "./diagnostics/public-summary.js";
import { inspectWorkspace } from "./diagnostics/workspace.js";
import { checkHandoff } from "./handoff/handoff.js";
import { reportChangeImpact } from "./impact/change-impact.js";
import { LabError } from "./lab/inventory.js";
import { createLab, disposeLab, inspectLab, runLab } from "./lab/lab.js";
import { BUSINESS_SCENARIOS, type BusinessScenario } from "./lab/workflow-context.js";
import { recordLiveAttempt } from "./live/attempts.js";
import { LiveError } from "./live/contracts.js";
import { verifyLiveEvidence } from "./live/evidence.js";
import { planLiveProject } from "./live/plan.js";
import { captureHostReceipt } from "./live/receipt.js";
import { checkLiveRound, type LiveCheckReceipt } from "./live/round-check.js";
import { type LiveMarkAction, type LiveMarkResult, markLiveRound } from "./live/round-mark.js";
import { renderLiveCheckReceipt } from "./live/round-report-text.js";
import { isMainModule } from "./main-module.js";
import { callArtifactTool, parseToolArguments } from "./mcp/call.js";
import { type ArchivedDemandReport, measureArchivedDemands } from "./metrics/archive-metrics.js";
import {
  renderArchivedDemandReport,
  renderNextAdherenceReport,
} from "./metrics/archive-report-text.js";
import { DEFAULT_ARCHIVE_RUNTIME_ARTIFACT } from "./metrics/archive-runtime.js";
import {
  type CatalogueTable,
  measureCatalogueTable,
  renderCatalogueTable,
} from "./metrics/catalogue-table.js";
import { renderWorkspaceCensus } from "./metrics/census-report-text.js";
import {
  type DemandArchiveMetrics,
  measureArchivedDemand,
  measureSessionTranscript,
  type SessionCallMetrics,
} from "./metrics/demand-metrics.js";
import { measureNextAdherence, type NextAdherenceReport } from "./metrics/next-adherence.js";
import { measureStorageCalls, type StorageMetrics } from "./metrics/storage-metrics.js";
import {
  measureTranscriptTime,
  renderTranscriptTime,
  type TranscriptTimeReport,
  transcriptInstant,
} from "./metrics/transcript-time.js";
import { measureUsage, type UsageReport } from "./metrics/usage-metrics.js";
import {
  renderUsageReport,
  renderUsageScoreboard,
  renderUsageTimeline,
} from "./metrics/usage-report-text.js";
import { measureWorkspaceCensus, type WorkspaceCensus } from "./metrics/workspace-census.js";
import { planVersionBump } from "./release/bump-version.js";
import { refreshPluginCache } from "./release/cache-refresh.js";
import {
  applyTestDurations,
  scaffoldGateLogNode,
  scaffoldRequirement,
  scaffoldTest,
} from "./scaffold/scaffold.js";
import { listFaultSuites, runFaultSuite } from "./testing/fault-suites.js";
import { triageFlakyTests } from "./testing/flaky.js";
import { selectImpactedTests } from "./testing/impacted-tests.js";
import { ModelOptionsError } from "./testing/model-options.js";
import { proposeTestDurations } from "./testing/test-duration-report.js";
import { reportTestLevels } from "./testing/test-levels.js";
import { exportCiVerification, verifyCiBundle } from "./verification/export-ci.js";
import { NodePinError } from "./verification/node-pin.js";
import { terminateOwnedCommands } from "./verification/process.js";
import { CaptureError } from "./verification/record-io.js";
import { type VerificationProfile, verifyRepository } from "./verification/verify.js";

const HELP = `Wakeflow maintainer tools (run from the repository root)

npm run wf -- verify quick --files tests/path.test.ts [--concurrency N]
npm run wf -- verify quick --changed [--since REF] [--concurrency N]
npm run wf -- verify gate [--concurrency N]
npm run wf -- verify artifact
npm run wf -- timings export --receipt .build/verification/run-ID/receipt.json
npm run wf -- doctor env
npm run wf -- doctor artifact --candidate DIR [--installed DIR] [--runtime-report FILE]
npm run wf -- doctor workspace --root WORKSPACE --candidate ARTIFACT_DIR
npm run wf -- doctor collect --root WORKSPACE --candidate ARTIFACT_DIR [--files WORKSPACE_RELATIVE_FILE ...]
npm run wf -- doctor inspect --id DIAGNOSTIC_ID
npm run wf -- doctor inspect --input EXPORTED_SUMMARY_JSON
npm run wf -- doctor export --id DIAGNOSTIC_ID
npm run wf -- lab create --dir NEW_DISPOSABLE_DIR --candidate ARTIFACT_DIR
npm run wf -- lab inspect --id LAB_ID
npm run wf -- lab run --id LAB_ID
npm run wf -- lab run --scenario single-product|dual-product|worktree|judgment --dir NEW_DISPOSABLE_DIR --candidate ARTIFACT_DIR
npm run wf -- lab dispose --id LAB_ID --preview
npm run wf -- lab dispose --id LAB_ID --plan-digest DIGEST
npm run wf -- fault list
npm run wf -- fault run --suite NAME_OR_all [--concurrency N]
npm run wf -- live plan --root WORKSPACE --candidate ARTIFACT --projects PROJECTS_JSON --host-id HOST_ID
npm run wf -- live attempt --id PLAN_ID --window WINDOW_ID
npm run wf -- live verify --id PLAN_ID --evidence EVIDENCE_JSON
npm run wf -- live receipt --request REQUEST_JSON --input RAW_TOOL_RETURN_JSON
npm run wf -- live mark --run NAME --root WORKSPACE --begin --round ROUND_ID [--slots P1=REPO,P2=POD/REPO] [--candidate PLUGIN_ARTIFACT]
npm run wf -- live mark --run NAME --root WORKSPACE --row ROW_ID [--typed TEXT_FILE] [--candidate PLUGIN_ARTIFACT]
npm run wf -- live mark --run NAME --root WORKSPACE --end [--candidate PLUGIN_ARTIFACT]
npm run wf -- live check --run NAME --root WORKSPACE [--candidate PLUGIN_ARTIFACT] [--compare OLDER_RECEIPT_JSON] [--json]
npm run wf -- ci export --summary VERIFICATION_SUMMARY_JSON
npm run wf -- ci verify --bundle EXPORTED_REPORT_DIRECTORY
npm run wf -- impact tests [--since REF]
npm run wf -- impact report [--since REF]
npm run wf -- handoff [--no-artifacts]
npm run wf -- release bump --version X.Y.Z[-pre] [--apply]
npm run wf -- mcp call --candidate ARTIFACT_DIR --root WORKSPACE --tool wakeflow_status [--input JSON_FILE | --arguments JSON]
npm run wf -- cache refresh --host claude-code [--yes] [--installed DIR] [--cli PATH]
npm run wf -- test flaky --files tests/path.test.ts [...] --runs N
npm run wf -- test levels
npm run wf -- atlas drift
npm run wf -- codex prepare --task NAME --kind tree|repo|read --base COMMIT --prompt FILE --brief FILE [...] [--tree-patch FILE] [--base-patch FILE] [--older COMMIT]
npm run wf -- codex run --task NAME --model ID --effort LEVEL [--codex-bin PATH]
npm run wf -- codex sandbox --task NAME --command COMMAND [--dir SUBDIRECTORY] [--codex-bin PATH]
npm run wf -- codex scan --task NAME [--commands]
npm run wf -- scaffold test --for src/path.ts [--apply]
npm run wf -- scaffold node --section 13.N --title TITLE [--apply]
npm run wf -- scaffold requirement (--root WORKSPACE | --design DIR) --name NAME --title TITLE [--apply]
npm run wf -- timings apply --receipt .build/verification/run-ID/receipt.json
npm run wf -- metrics archive --dir ARCHIVE_REVISION_DIR
npm run wf -- metrics transcript --input SESSION_JSONL [--since ISO_TIME] [--until ISO_TIME] [--time [--json]]
npm run wf -- metrics storage --candidate PLUGIN_ARTIFACT --root DISPOSABLE_WORKSPACE [--tool wakeflow_NAME] [--arguments JSON] [--runs N]
npm run wf -- metrics usage --root WORKSPACE [--since ISO_TIME] [--until ISO_TIME] [--timeline N|latest] [--scoreboard N|latest] [--candidate PLUGIN_ARTIFACT] [--json]
npm run wf -- metrics demands --ledger LEDGER_ROOT [--candidate PLUGIN_ARTIFACT] [--json]
npm run wf -- metrics next --ledger LEDGER_ROOT [--since ISO_TIME] [--root WORKSPACE_ROOT] [--candidate PLUGIN_ARTIFACT] [--json]
npm run wf -- metrics census --root WORKSPACE [--candidate PLUGIN_ARTIFACT] [--json]
npm run wf -- metrics table --ledger LEDGER_ROOT [--root WORKSPACE] [--candidate PLUGIN_ARTIFACT] [--json]

Verification writes private receipts under .build/verification/. It never rebuilds plugins/ implicitly.
Verify gate refuses to start on a Node other than the one .nvmrc pins, unless WAKEFLOW_ALLOW_UNPINNED_NODE=1 is set for a deliberate run on another version; quick and artifact only report the difference (summary field node).
Doctor reads only. Imported runtime reports are unverified; no command installs, trusts or activates a plugin.
Lab creates synthetic dual-product fixtures, never host chats/projects. Evidence survives disposal.
Business scenarios allocate a NEW root, run fixed fixtures, then seal ownership. Failure retains the root without automatic disposal; no resume or inventory adoption.
Live records plans, attempts and imported receipts. Imported evidence cannot establish native-host acceptance.
Live mark appends the driver's markers for a live round under .build/live-check/NAME/ with a read-only snapshot of each slot's binding, claim and configured launch values; live check reads the workspace read-only (no MCP tool is called) plus those markers and the driver's attest.json, judges every row of the committed round through the artifact's runtime (--candidate must be the artifact the round ran; a row needs the next marker, so mark --end before checking; a verdict an unread record could change is not observed), prints a receipt per row (passed, failed, not observed, attested by the driver) without identifiers or paths, writes receipt-UTC.json beside the markers and compares it with an older receipt by row id.
Doctor collection stores explicit private files and projected stdio observations; export writes a separate allowlisted summary, never uploads or repairs a workspace.
Impact lists the tests reached by a change set through static imports (tests) or classifies the whole change set by ownership with the commands to run next (report); both are focusing aids, never a substitute for the full gate.
Handoff runs the read-only pre-handoff checklist (whitespace, private content, build:check, docs pointers and stale markers, duration-table coverage, CLAUDE.md/AGENTS.md parity, Git state, the remote gate's latest result for the branch, the running Node against .nvmrc, npm audit) and writes nothing. An advisory in a dependency that ships in the artifacts fails it; advisories only in development dependencies are listed for review.
Release bump edits only assets/release/version.json and the Claude marketplace entry; rebuilding, committing, tagging and cache refreshes stay separate actions.
Every verify, handoff build:check and \`npm run locked -- <command>\` holds the one repository build lock (.build/locks/build.lock).
Mcp call starts a new stdio process on a verified artifact copy and calls one public tool once; mutations are real, so use only disposable workspaces. It proves nothing about an existing chat's MCP.
Cache refresh runs the host CLI only with --yes (uninstall, then install) and compares the cache manifest with the committed artifact; windows still need a restart or resume.
Test flaky repeats one focused run N times under the build lock and never retries a failure away. Test levels classifies every test file by the testing standard's six levels from static facts and the duration table, naming over-budget, mixed and mis-suffixed files; it runs nothing. Atlas drift only reads the map subproject's own check.
Metrics usage reads one workspace's private usage records (one line per public tool call, ADR-0034) and its archives, and prints numbers only: Demands are numbered by first appearance, and no Demand id or path is printed. It prints text; --json prints the same numbers as JSON. --scoreboard prints only one Demand's four numbers (stops for the user, targets accepted on their first result, median review time, publish to archive).
Metrics transcript counts the tool calls in one host record (JSON); with --time it prints the time table of one sub-agent record instead: the wall time split into model (request to last block), model requests sent again, compaction, tools (per tool name, Bash split into npm, git and other), calls a person approved, waits by origin and an unattributed remainder, every millisecond counted once, with counts and the ten longest steps. Both read the record in chunks and print counts, tool names and durations only, never an id, path, command or content.
Metrics demands and next read every archive of one ledger only through the compiled runtime of a plugin artifact (default: the committed Claude Code artifact), verified against its manifest: strict commit sequence, audit, judgment and route, no parser of their own. Demands computes the measurement catalogue's rows B1-B3, B5, C1-C6, D2, D4, D7 and F10; next replays each stream commit by commit for A1 and A2. Both are read-only, number Demands by archive time and print no identifier; --json carries Demand ids, so keep it under .build/.
Scaffold writes a failing test skeleton, a gate-log section header or a Design draft pair (requirement.md and landing.md from the Design skill's own skeletons) only with --apply; timings apply rewrites the tracked duration table, which is a new repository input.
`;

class UsageError extends Error {}
function invalid(): never {
  throw new UsageError("Invalid command arguments.");
}

function flags(args: readonly string[]): Map<string, string[]> {
  const values = new Map<string, string[]>();
  for (let i = 0; i < args.length; ) {
    const key = args[i++];
    if (
      key === undefined ||
      ![
        "--files",
        "--concurrency",
        "--candidate",
        "--installed",
        "--runtime-report",
        "--receipt",
        "--dir",
        "--id",
        "--scenario",
        "--preview",
        "--plan-digest",
        "--suite",
        "--root",
        "--projects",
        "--host-id",
        "--window",
        "--evidence",
        "--summary",
        "--bundle",
        "--input",
        "--request",
        "--step",
        "--changed",
        "--since",
        "--until",
        "--no-artifacts",
        "--version",
        "--apply",
        "--tool",
        "--arguments",
        "--host",
        "--yes",
        "--cli",
        "--runs",
        "--for",
        "--section",
        "--title",
        "--design",
        "--name",
        "--timeline",
        "--scoreboard",
        "--json",
        "--ledger",
        "--run",
        "--round",
        "--begin",
        "--row",
        "--end",
        "--slots",
        "--typed",
        "--compare",
        "--time",
        "--task",
        "--kind",
        "--base",
        "--prompt",
        "--brief",
        "--tree-patch",
        "--base-patch",
        "--older",
        "--model",
        "--effort",
        "--codex-bin",
        "--command",
        "--commands",
      ].includes(key) ||
      values.has(key)
    )
      invalid();
    const collected: string[] = [];
    while (i < args.length && !args[i]?.startsWith("--")) collected.push(args[i++] ?? "");
    if (
      [
        "--preview",
        "--changed",
        "--no-artifacts",
        "--apply",
        "--yes",
        "--json",
        "--begin",
        "--end",
        "--time",
        "--commands",
      ].includes(key)
        ? collected.length !== 0
        : collected.length === 0 ||
          (!["--files", "--brief"].includes(key) && collected.length !== 1)
    )
      invalid();
    values.set(key, collected);
  }
  return values;
}

function runLabCommand(
  action: string | undefined,
  options: Map<string, string[]>,
  root: string,
  signal?: AbortSignal,
) {
  if (action === "run" && options.has("--scenario")) {
    const scenario = options.get("--scenario")?.[0];
    const directory = options.get("--dir")?.[0];
    const candidate = options.get("--candidate")?.[0];
    if (
      options.size !== 3 ||
      directory === undefined ||
      candidate === undefined ||
      !BUSINESS_SCENARIOS.some((name) => name === scenario)
    )
      invalid();
    return createLab(
      root,
      path.resolve(root, directory),
      path.resolve(root, candidate),
      signal,
      scenario as BusinessScenario,
    );
  }
  if (action === "create") {
    const directory = options.get("--dir")?.[0];
    const candidate = options.get("--candidate")?.[0];
    if (options.size !== 2 || directory === undefined || candidate === undefined) invalid();
    return createLab(root, path.resolve(root, directory), path.resolve(root, candidate), signal);
  }
  const id = options.get("--id")?.[0];
  if (id === undefined) invalid();
  if (action === "dispose") {
    const digest = options.get("--plan-digest")?.[0];
    if (options.size !== 2 || options.has("--preview") === (digest !== undefined)) invalid();
    return disposeLab(root, id, digest);
  }
  if (options.size !== 1) invalid();
  if (action === "inspect") return inspectLab(root, id);
  if (action === "run") return runLab(root, id, signal);
  invalid();
}

function runFaultCommand(
  action: string | undefined,
  options: Map<string, string[]>,
  root: string,
  signal?: AbortSignal,
) {
  if (action === "list") {
    if (options.size !== 0) invalid();
    return listFaultSuites();
  }
  const suite = options.get("--suite")?.[0];
  if (
    action !== "run" ||
    suite === undefined ||
    [...options.keys()].some((key) => key !== "--suite" && key !== "--concurrency")
  )
    invalid();
  if (suite !== "all" && !listFaultSuites().suites.some((entry) => entry.name === suite)) invalid();
  return runFaultSuite(root, suite, options.get("--concurrency")?.[0], signal);
}

function runDoctorCommand(
  action: string | undefined,
  options: Map<string, string[]>,
  root: string,
  signal?: AbortSignal,
) {
  if (action === "collect") {
    const workspace = options.get("--root")?.[0];
    const candidate = options.get("--candidate")?.[0];
    if (
      workspace === undefined ||
      candidate === undefined ||
      [...options.keys()].some((key) => !["--root", "--candidate", "--files"].includes(key))
    )
      invalid();
    return collectDiagnosticBundle(
      root,
      path.resolve(root, workspace),
      path.resolve(root, candidate),
      options.get("--files") ?? [],
      signal,
    );
  }
  if (action === "inspect") {
    const id = options.get("--id")?.[0];
    const input = options.get("--input")?.[0];
    if (options.size !== 1 || (id === undefined) === (input === undefined)) invalid();
    return id === undefined
      ? inspectDiagnosticSummary(path.resolve(root, input ?? ""))
      : inspectDiagnosticBundle(root, id);
  }
  if (action === "export") {
    const id = options.get("--id")?.[0];
    if (options.size !== 1 || id === undefined) invalid();
    return exportDiagnosticSummary(root, id);
  }
  if (action === "workspace") {
    const workspace = options.get("--root")?.[0];
    const candidate = options.get("--candidate")?.[0];
    if (options.size !== 2 || workspace === undefined || candidate === undefined) invalid();
    return inspectWorkspace(path.resolve(root, workspace), path.resolve(root, candidate), signal);
  }
  if (action === "env") {
    if (options.size !== 0) invalid();
    return inspectDevelopmentEnvironment(root);
  }
  if (
    action !== "artifact" ||
    [...options.keys()].some(
      (key) => !["--candidate", "--installed", "--runtime-report"].includes(key),
    )
  )
    invalid();
  const candidate = options.get("--candidate")?.[0];
  if (candidate === undefined) invalid();
  const installed = options.get("--installed")?.[0];
  const runtimeReport = options.get("--runtime-report")?.[0];
  return inspectArtifactInstallation({
    candidate: path.resolve(root, candidate),
    ...(installed === undefined ? {} : { installed: path.resolve(root, installed) }),
    ...(runtimeReport === undefined ? {} : { runtimeReport: path.resolve(root, runtimeReport) }),
  });
}

/** `--slots P1=Repo,P2=pod/Repo`：产品槽对到的仓库。 */
function slotMapping(value: string | undefined): Record<string, string> {
  if (value === undefined) return {};
  const slots: Record<string, string> = {};
  for (const pair of value.split(",")) {
    const [slot, repository, extra] = pair.split("=");
    if (slot === undefined || repository === undefined || extra !== undefined || slot in slots)
      invalid();
    if (!/^[A-Z][A-Z0-9]{0,15}$/u.test(slot) || repository.length === 0) invalid();
    slots[slot] = repository;
  }
  return slots;
}

/** `wf live mark`：开始、一行或结束，恰好一种。 */
function runLiveMark(options: Map<string, string[]>, root: string): Promise<LiveMarkResult> {
  const run = options.get("--run")?.[0];
  const workspace = options.get("--root")?.[0];
  const begin = options.has("--begin");
  const end = options.has("--end");
  const row = options.get("--row")?.[0];
  const round = options.get("--round")?.[0];
  const allowed = begin
    ? ["--begin", "--round", "--slots"]
    : row !== undefined
      ? ["--row", "--typed"]
      : ["--end"];
  if (
    run === undefined ||
    workspace === undefined ||
    [begin, end, row !== undefined].filter(Boolean).length !== 1 ||
    (begin && round === undefined) ||
    [...options.keys()].some((key) => ![...allowed, "--run", "--root", "--candidate"].includes(key))
  )
    invalid();
  const typed = options.get("--typed")?.[0];
  const action: LiveMarkAction = begin
    ? { begin: { round: round ?? invalid(), slots: slotMapping(options.get("--slots")?.[0]) } }
    : row !== undefined
      ? { row: { id: row, ...(typed === undefined ? {} : { typed: path.resolve(root, typed) }) } }
      : { end: true };
  return markLiveRound({
    repository: root,
    run,
    workspace: path.resolve(root, workspace),
    artifact: archiveArtifact(options, root),
    action,
  });
}

/** `wf live check`：缺省打印文字回执，`--json` 给出机读回执（同一份写在标记旁边）。 */
async function runLiveCheck(
  options: Map<string, string[]>,
  root: string,
): Promise<LiveCheckReceipt | ToolingText> {
  const run = options.get("--run")?.[0];
  const workspace = options.get("--root")?.[0];
  if (
    run === undefined ||
    workspace === undefined ||
    [...options.keys()].some(
      (key) => !["--run", "--root", "--candidate", "--compare", "--json"].includes(key),
    )
  )
    invalid();
  const compare = options.get("--compare")?.[0];
  const receipt = await checkLiveRound({
    repository: root,
    run,
    workspace: path.resolve(root, workspace),
    artifact: archiveArtifact(options, root),
    ...(compare === undefined ? {} : { compare: path.resolve(root, compare) }),
  });
  if (options.has("--json")) return receipt;
  return {
    kind: "WakeflowToolingText",
    schemaVersion: 1,
    status: receipt.status,
    text: renderLiveCheckReceipt(receipt),
  };
}

function runLiveCommand(
  action: string | undefined,
  options: Map<string, string[]>,
  root: string,
  signal?: AbortSignal,
) {
  if (action === "mark") return runLiveMark(options, root);
  if (action === "check") return runLiveCheck(options, root);
  if (action === "receipt") {
    const input = options.get("--input")?.[0];
    const request = options.get("--request")?.[0];
    if (options.size !== 2 || input === undefined || request === undefined) invalid();
    return captureHostReceipt(root, path.resolve(root, request), path.resolve(root, input));
  }
  if (action === "plan") {
    const workspace = options.get("--root")?.[0];
    const candidate = options.get("--candidate")?.[0];
    const projects = options.get("--projects")?.[0];
    const hostId = options.get("--host-id")?.[0];
    if (
      options.size !== 4 ||
      workspace === undefined ||
      candidate === undefined ||
      projects === undefined ||
      hostId === undefined
    )
      invalid();
    return planLiveProject(
      root,
      path.resolve(root, workspace),
      path.resolve(root, candidate),
      path.resolve(root, projects),
      hostId,
      signal,
    );
  }
  const id = options.get("--id")?.[0];
  if (id === undefined || options.size !== 2) invalid();
  if (action === "attempt") {
    const window = options.get("--window")?.[0];
    if (window === undefined) invalid();
    return recordLiveAttempt(root, id, window, signal);
  }
  const evidence = options.get("--evidence")?.[0];
  if (action !== "verify" || evidence === undefined) invalid();
  return verifyLiveEvidence(root, id, path.resolve(root, evidence));
}

function runCiCommand(action: string | undefined, options: Map<string, string[]>, root: string) {
  const bundle = options.get("--bundle")?.[0];
  if (action === "verify") {
    if (options.size !== 1 || bundle === undefined) invalid();
    return verifyCiBundle(path.resolve(root, bundle));
  }
  const summary = options.get("--summary")?.[0];
  if (action !== "export" || options.size !== 1 || summary === undefined) invalid();
  return exportCiVerification(root, path.resolve(root, summary));
}

function runVerifyCommand(
  action: string | undefined,
  options: Map<string, string[]>,
  root: string,
  signal?: AbortSignal,
) {
  if (action !== "quick" && action !== "gate" && action !== "artifact") invalid();
  if (
    [...options.keys()].some(
      (key) => !["--files", "--concurrency", "--changed", "--since"].includes(key),
    )
  )
    invalid();
  const files = options.get("--files") ?? [];
  const changed = options.has("--changed");
  if (action !== "quick" && (files.length > 0 || changed || options.has("--since"))) invalid();
  if (action === "quick" && files.length > 0 === changed) invalid();
  if (options.has("--since") && !changed) invalid();
  if (action === "artifact" && options.has("--concurrency")) invalid();
  const concurrency = options.get("--concurrency")?.[0];
  const since = options.get("--since")?.[0];
  return verifyRepository(root, {
    profile: action as VerificationProfile,
    files,
    ...(changed ? { changed: true } : {}),
    ...(since === undefined ? {} : { since }),
    ...(concurrency === undefined ? {} : { concurrency }),
    ...(signal === undefined ? {} : { signal }),
  });
}

function runImpactCommand(
  action: string | undefined,
  options: Map<string, string[]>,
  root: string,
) {
  if (
    (action !== "tests" && action !== "report") ||
    [...options.keys()].some((key) => key !== "--since")
  )
    invalid();
  const since = options.get("--since")?.[0];
  if (action === "report") return reportChangeImpact(root, since === undefined ? {} : { since });
  return {
    ...selectImpactedTests(root, since === undefined ? {} : { since }),
    status: "passed" as const,
  };
}

function runHandoffCommand(
  action: string | undefined,
  options: Map<string, string[]>,
  root: string,
  signal?: AbortSignal,
) {
  if (action !== undefined || [...options.keys()].some((key) => key !== "--no-artifacts"))
    invalid();
  return checkHandoff(root, {
    artifacts: !options.has("--no-artifacts"),
    ...(signal === undefined ? {} : { signal }),
  });
}

function runReleaseCommand(
  action: string | undefined,
  options: Map<string, string[]>,
  root: string,
) {
  const version = options.get("--version")?.[0];
  if (
    action !== "bump" ||
    version === undefined ||
    [...options.keys()].some((key) => key !== "--version" && key !== "--apply")
  )
    invalid();
  return planVersionBump(root, version, { apply: options.has("--apply") });
}

function runMcpCommand(
  action: string | undefined,
  options: Map<string, string[]>,
  root: string,
  signal?: AbortSignal,
) {
  const candidate = options.get("--candidate")?.[0];
  const workspace = options.get("--root")?.[0];
  const tool = options.get("--tool")?.[0];
  if (
    action !== "call" ||
    candidate === undefined ||
    workspace === undefined ||
    tool === undefined ||
    [...options.keys()].some(
      (key) => !["--candidate", "--root", "--tool", "--input", "--arguments"].includes(key),
    )
  )
    invalid();
  const file = options.get("--input")?.[0];
  const inline = options.get("--arguments")?.[0];
  return callArtifactTool(
    {
      candidate: path.resolve(root, candidate),
      workspace: path.resolve(root, workspace),
      tool,
      arguments: parseToolArguments(root, {
        ...(file === undefined ? {} : { file }),
        ...(inline === undefined ? {} : { inline }),
      }),
    },
    signal,
  );
}

function runCacheCommand(action: string | undefined, options: Map<string, string[]>, root: string) {
  const hostId = options.get("--host")?.[0];
  if (
    action !== "refresh" ||
    hostId === undefined ||
    [...options.keys()].some((key) => !["--host", "--yes", "--installed", "--cli"].includes(key))
  )
    invalid();
  const cli = options.get("--cli")?.[0];
  const installed = options.get("--installed")?.[0];
  return refreshPluginCache(root, {
    hostId,
    yes: options.has("--yes"),
    ...(cli === undefined ? {} : { cli: path.resolve(root, cli) }),
    ...(installed === undefined ? {} : { installed }),
  });
}

function runTestCommand(
  action: string | undefined,
  options: Map<string, string[]>,
  root: string,
  signal?: AbortSignal,
) {
  if (action === "levels") {
    if (options.size !== 0) invalid();
    return reportTestLevels(root);
  }
  const files = options.get("--files");
  const runs = options.get("--runs")?.[0];
  if (
    action !== "flaky" ||
    files === undefined ||
    runs === undefined ||
    [...options.keys()].some((key) => key !== "--files" && key !== "--runs")
  )
    invalid();
  return triageFlakyTests(root, { files, runs, ...(signal === undefined ? {} : { signal }) });
}

function runAtlasCommand(action: string | undefined, options: Map<string, string[]>, root: string) {
  if (action !== "drift" || options.size !== 0) invalid();
  return summarizeAtlasDrift(root);
}

function runCodexCommand(
  action: string | undefined,
  options: Map<string, string[]>,
  root: string,
  signal?: AbortSignal,
) {
  const value = (key: string) => options.get(key)?.[0];
  const required = (key: string) => value(key) || invalid();
  const allow = (...keys: string[]) => {
    if ([...options.keys()].some((key) => key !== "--task" && !keys.includes(key))) invalid();
  };
  const task = required("--task");
  if (task === "." || task === ".." || task.includes("/")) invalid();
  const directory = path.join(root, ".build/codex", task);
  if (action === "prepare") {
    const kind = required("--kind");
    if (kind !== "tree" && kind !== "repo" && kind !== "read") invalid();
    const extra =
      kind === "tree" ? ["--tree-patch", "--base-patch"] : kind === "repo" ? ["--older"] : [];
    allow("--kind", "--base", "--prompt", "--brief", ...extra);
    return prepareTask(root, directory, {
      kind,
      base: required("--base"),
      prompt: required("--prompt"),
      brief: options.get("--brief") ?? invalid(),
      treePatch: value("--tree-patch"),
      basePatch: value("--base-patch"),
      older: value("--older"),
      // Both plugins' node_modules are tracked and already in the archive.
      dependencies: ["node_modules"],
      prebuild: [
        ["npm", "run", "--silent", "helpers:build"],
        [
          "node_modules/.bin/tsc",
          "-b",
          "tooling/tsconfig.json",
          "tests/tsconfig.json",
          "--pretty",
          "false",
        ],
      ],
    });
  }
  if (action === "scan") {
    allow("--commands");
    return scanTask(directory, options.has("--commands"));
  }
  const bin = value("--codex-bin");
  const binary = bin === undefined ? undefined : path.resolve(root, bin);
  if (action === "run") {
    allow("--model", "--effort", "--codex-bin");
    const model = required("--model");
    return runTask(directory, binary, model, required("--effort"), signal);
  }
  if (action === "sandbox") {
    allow("--command", "--dir", "--codex-bin");
    return sandboxTask(directory, binary, required("--command"), value("--dir") ?? ".", signal);
  }
  invalid();
}

function runScaffoldCommand(
  action: string | undefined,
  options: Map<string, string[]>,
  root: string,
) {
  const apply = options.has("--apply");
  if (action === "test") {
    const target = options.get("--for")?.[0];
    if (
      target === undefined ||
      [...options.keys()].some((key) => key !== "--for" && key !== "--apply")
    )
      invalid();
    return scaffoldTest(root, { for: target, apply });
  }
  const title = options.get("--title")?.[0];
  if (action === "requirement") {
    const name = options.get("--name")?.[0];
    const workspace = options.get("--root")?.[0];
    const design = options.get("--design")?.[0];
    if (
      name === undefined ||
      title === undefined ||
      [...options.keys()].some(
        (key) => !["--root", "--design", "--name", "--title", "--apply"].includes(key),
      )
    )
      invalid();
    return scaffoldRequirement(root, {
      ...(workspace === undefined ? {} : { workspace: path.resolve(root, workspace) }),
      ...(design === undefined ? {} : { design: path.resolve(root, design) }),
      name,
      title,
      apply,
    });
  }
  const section = options.get("--section")?.[0];
  if (
    action !== "node" ||
    section === undefined ||
    title === undefined ||
    [...options.keys()].some((key) => !["--section", "--title", "--apply"].includes(key))
  )
    invalid();
  return scaffoldGateLogNode(root, { section, title, apply });
}

function runTimingsCommand(
  action: string | undefined,
  options: Map<string, string[]>,
  root: string,
) {
  const receipt = options.get("--receipt")?.[0];
  if ((action !== "export" && action !== "apply") || options.size !== 1 || receipt === undefined)
    invalid();
  if (action === "apply") return applyTestDurations(root, receipt);
  return {
    kind: "WakeflowTestDurationProposal",
    schemaVersion: 1,
    status: "passed" as const,
    table: proposeTestDurations(root, path.resolve(root, receipt)),
    changesApplied: false,
  };
}

/** 以文字而不是 JSON 打印的结果：主程序原样写出 `text`。 */
interface ToolingText {
  readonly kind: "WakeflowToolingText";
  readonly schemaVersion: 1;
  /** `incomplete`（`wf live check` 有未观察的行）以退出码 2 结束。 */
  readonly status: "passed" | "failed" | "incomplete";
  readonly text: string;
}

function isToolingText(value: unknown): value is ToolingText {
  return (
    typeof value === "object" &&
    value !== null &&
    "kind" in value &&
    value.kind === "WakeflowToolingText"
  );
}

/** `--timeline` 与 `--scoreboard` 的取值：Demand 的编号或 `latest`。 */
function demandChoice(value: string | undefined): number | "latest" | null {
  if (value === undefined) return null;
  if (value === "latest") return "latest";
  return /^[1-9]\d{0,5}$/u.test(value) ? Number(value) : invalid();
}

/** 读归档用的制品：`--candidate`，缺省是本检出里提交的 Claude Code 制品（相对 `root`）。 */
function archiveArtifact(options: Map<string, string[]>, root: string): string {
  return path.resolve(root, options.get("--candidate")?.[0] ?? DEFAULT_ARCHIVE_RUNTIME_ARTIFACT);
}

/**
 * 一个工作区的用量报告（ADR-0034）：缺省打印文字，`--json` 给出同一组数字。`--scoreboard` 时文字只给那个
 * Demand 的四个数（`--timeline` 照样跟在后面）。归档经 `--candidate` 的运行时读。只读。
 */
async function runUsageMetrics(
  options: Map<string, string[]>,
  root: string,
): Promise<UsageReport | ToolingText> {
  const workspace = options.get("--root")?.[0];
  const since = options.get("--since")?.[0] ?? null;
  const until = options.get("--until")?.[0] ?? null;
  const allowed = [
    "--root",
    "--since",
    "--until",
    "--timeline",
    "--scoreboard",
    "--json",
    "--candidate",
  ];
  if (
    workspace === undefined ||
    [...options.keys()].some((key) => !allowed.includes(key)) ||
    [since, until].some((value) => value !== null && Number.isNaN(Date.parse(value)))
  )
    invalid();
  const report = await measureUsage({
    workspace: path.resolve(root, workspace),
    since,
    until,
    timeline: demandChoice(options.get("--timeline")?.[0]),
    scoreboard: demandChoice(options.get("--scoreboard")?.[0]),
    artifact: archiveArtifact(options, root),
  });
  if (options.has("--json")) return report;
  const sections = options.has("--scoreboard") ? [] : [renderUsageReport(report)];
  if (report.scoreboard !== null) sections.push(renderUsageScoreboard(report.scoreboard));
  if (report.timeline !== null) sections.push(renderUsageTimeline(report.timeline));
  if (report.problem !== null) sections.push(`${report.problem}\n`);
  return {
    kind: "WakeflowToolingText",
    schemaVersion: 1,
    status: report.status,
    text: sections.join("\n"),
  };
}

/**
 * 一份账本的全部归档，经一份制品的运行时读（测量清单的工具批次 1 与 2）：`demands` 按编号算各行，`next` 逐条提交
 * 重放下一步（`--since` 只重放修订 1 不早于那一刻的归档，`--root` 改拿那个工作区用量行上显示的 `next` 比）。
 * 缺省打印文字，`--json` 给出同一组数字（带 Demand 标识）。只读。
 */
async function runArchiveMetrics(
  action: "demands" | "next",
  options: Map<string, string[]>,
  root: string,
): Promise<ArchivedDemandReport | NextAdherenceReport | ToolingText> {
  const ledger = options.get("--ledger")?.[0];
  const since = options.get("--since")?.[0] ?? null;
  // `next` 另收 `--root`（1.4.12）：那个工作区的用量行上显示的 `next`。
  const workspace = action === "next" ? options.get("--root")?.[0] : undefined;
  const allowed = [
    "--ledger",
    "--candidate",
    "--json",
    ...(action === "next" ? ["--since", "--root"] : []),
  ];
  if (
    ledger === undefined ||
    [...options.keys()].some((key) => !allowed.includes(key)) ||
    (since !== null && Number.isNaN(Date.parse(since)))
  )
    invalid();
  const request = { ledger: path.resolve(root, ledger), artifact: archiveArtifact(options, root) };
  if (action === "demands") {
    const report = await measureArchivedDemands(request);
    if (options.has("--json")) return report;
    return {
      kind: "WakeflowToolingText",
      schemaVersion: 1,
      status: report.status,
      text: renderArchivedDemandReport(report),
    };
  }
  const report = await measureNextAdherence({
    ...request,
    since,
    workspace: workspace === undefined ? null : path.resolve(root, workspace),
  });
  if (options.has("--json")) return report;
  return {
    kind: "WakeflowToolingText",
    schemaVersion: 1,
    status: report.status,
    text: renderNextAdherenceReport(report),
  };
}

/**
 * 工作区普查（测量清单的工具批次 3）与整张测量表（批次 5）：缺省打印文字，`--json` 给出同一组数字（没有标识）。
 * 普查只读一个工作区；表读一份账本，给了 `--root` 时再读那个工作区的用量记录与普查。只读。
 */
async function runCatalogueMetrics(
  action: "census" | "table",
  options: Map<string, string[]>,
  root: string,
): Promise<WorkspaceCensus | CatalogueTable | ToolingText> {
  const workspace = options.get("--root")?.[0];
  const ledger = options.get("--ledger")?.[0];
  const allowed = action === "census" ? ["--root"] : ["--ledger", "--root"];
  if (
    (action === "census" ? workspace === undefined : ledger === undefined) ||
    [...options.keys()].some((key) => ![...allowed, "--candidate", "--json"].includes(key))
  )
    invalid();
  const artifact = archiveArtifact(options, root);
  const resolvedWorkspace = workspace === undefined ? null : path.resolve(root, workspace);
  if (action === "census") {
    const census = await measureWorkspaceCensus({
      workspace: resolvedWorkspace ?? invalid(),
      artifact,
    });
    if (options.has("--json")) return census;
    return {
      kind: "WakeflowToolingText",
      schemaVersion: 1,
      status: census.status,
      text: renderWorkspaceCensus(census),
    };
  }
  const table = await measureCatalogueTable({
    ledger: path.resolve(root, ledger ?? invalid()),
    workspace: resolvedWorkspace,
    artifact,
  });
  if (options.has("--json")) return table;
  return {
    kind: "WakeflowToolingText",
    schemaVersion: 1,
    status: table.status,
    text: renderCatalogueTable(table),
  };
}

/**
 * 1.4 的三个度量（归档里的手写字节数与两段时长，会话记录里的工具调用数；`--time` 给一份 agent 记录的时间表）、
 * 存储调用数与用量报告。只读。
 */
function runMetricsCommand(
  action: string | undefined,
  options: Map<string, string[]>,
  root: string,
):
  | DemandArchiveMetrics
  | SessionCallMetrics
  | TranscriptTimeReport
  | ToolingText
  | Promise<UsageReport | ToolingText>
  | Promise<ArchivedDemandReport | NextAdherenceReport | ToolingText>
  | Promise<WorkspaceCensus | CatalogueTable | ToolingText>
  | Promise<Readonly<StorageMetrics>> {
  if (action === "usage") return runUsageMetrics(options, root);
  if (action === "demands" || action === "next") return runArchiveMetrics(action, options, root);
  if (action === "census" || action === "table") return runCatalogueMetrics(action, options, root);
  if (action === "storage") {
    const candidate = options.get("--candidate")?.[0];
    const workspace = options.get("--root")?.[0];
    if (
      candidate === undefined ||
      workspace === undefined ||
      [...options.keys()].some(
        (key) => !["--candidate", "--root", "--tool", "--arguments", "--runs"].includes(key),
      )
    )
      invalid();
    const inline = options.get("--arguments")?.[0];
    return measureStorageCalls({
      candidate: path.resolve(root, candidate),
      workspace: path.resolve(root, workspace),
      tool: options.get("--tool")?.[0] ?? "wakeflow_status",
      arguments: parseToolArguments(root, inline === undefined ? {} : { inline }),
      repeat: Number(options.get("--runs")?.[0] ?? "1"),
    });
  }
  const directory = options.get("--dir")?.[0];
  if (action === "archive" && options.size === 1 && directory !== undefined)
    return measureArchivedDemand(path.resolve(root, directory));
  const input = options.get("--input")?.[0];
  const time = options.has("--time");
  const allowed = ["--input", "--since", "--until", ...(time ? ["--time", "--json"] : [])];
  if (
    action !== "transcript" ||
    input === undefined ||
    [...options.keys()].some((key) => !allowed.includes(key))
  )
    invalid();
  const window = {
    since: options.get("--since")?.[0] ?? null,
    until: options.get("--until")?.[0] ?? null,
  };
  if (!time) return measureSessionTranscript(path.resolve(root, input), window);
  if (
    [window.since, window.until].some(
      (value) => value !== null && Number.isNaN(transcriptInstant(value)),
    )
  )
    invalid();
  const report = measureTranscriptTime(path.resolve(root, input), window);
  if (options.has("--json")) return report;
  return {
    kind: "WakeflowToolingText",
    schemaVersion: 1,
    status: report.status,
    text: renderTranscriptTime(report),
  };
}

type CommandHandler = (
  action: string | undefined,
  options: Map<string, string[]>,
  root: string,
  signal?: AbortSignal,
) => unknown;

const COMMANDS: Readonly<Record<string, CommandHandler>> = Object.freeze({
  live: runLiveCommand,
  ci: runCiCommand,
  lab: runLabCommand,
  fault: runFaultCommand,
  verify: runVerifyCommand,
  impact: runImpactCommand,
  handoff: runHandoffCommand,
  release: runReleaseCommand,
  timings: runTimingsCommand,
  metrics: runMetricsCommand,
  doctor: runDoctorCommand,
  mcp: runMcpCommand,
  cache: runCacheCommand,
  test: runTestCommand,
  atlas: runAtlasCommand,
  codex: runCodexCommand,
  scaffold: runScaffoldCommand,
});

export async function runToolingCli(args: readonly string[], root: string, signal?: AbortSignal) {
  const [command, second, ...rest] = args;
  const handler = command === undefined ? undefined : COMMANDS[command];
  if (handler === undefined) invalid();
  // 没有动作的命令（handoff）直接跟标志：第二个词以 `--` 开头时它属于选项，不是动作。
  const action = second?.startsWith("--") === true ? undefined : second;
  const options = flags(action === undefined && second !== undefined ? [second, ...rest] : rest);
  return (await handler(action, options, root, signal)) as Awaited<
    ReturnType<
      | typeof runLiveCommand
      | typeof runCiCommand
      | typeof runLabCommand
      | typeof runFaultCommand
      | typeof runVerifyCommand
      | typeof runImpactCommand
      | typeof runHandoffCommand
      | typeof runReleaseCommand
      | typeof runTimingsCommand
      | typeof runMetricsCommand
      | typeof runDoctorCommand
      | typeof runMcpCommand
      | typeof runCacheCommand
      | typeof runTestCommand
      | typeof runAtlasCommand
      | typeof runCodexCommand
      | typeof runScaffoldCommand
    >
  >;
}

if (isMainModule(import.meta.url)) {
  const args = process.argv.slice(2);
  if (args.length === 0 || args.includes("--help")) process.stdout.write(HELP);
  else {
    const controller = new AbortController();
    // 第一次信号取消并等待子进程结算；第二次信号立刻杀掉本进程派生的进程组再退出（T7-F5）。
    const abort = () => {
      if (controller.signal.aborted) {
        terminateOwnedCommands();
        process.exit(130);
      }
      controller.abort();
    };
    process.on("SIGINT", abort);
    process.on("SIGTERM", abort);
    try {
      const result = await runToolingCli(args, process.cwd(), controller.signal);
      process.stdout.write(
        isToolingText(result) ? result.text : `${JSON.stringify(result, null, 2)}\n`,
      );
      process.exitCode =
        "exitCode" in result
          ? result.exitCode
          : result.status === "passed"
            ? 0
            : result.status === "failed"
              ? 1
              : 2;
    } catch (error: unknown) {
      process.stdout.write(
        `${JSON.stringify({
          kind: "WakeflowToolingError",
          schemaVersion: 1,
          status: "unavailable",
          code:
            error instanceof UsageError
              ? "invalid-arguments"
              : error instanceof LabError ||
                  error instanceof CodexError ||
                  error instanceof LiveError ||
                  error instanceof CaptureError ||
                  error instanceof BuildLockError ||
                  error instanceof NodePinError ||
                  error instanceof ModelOptionsError
                ? error.code
                : "tooling-input-or-execution-unavailable",
        })}\n`,
      );
      // 整门的环境限制和 Codex 任务失败说明原因；其余错误不回显输入。
      process.stderr.write(
        error instanceof NodePinError ||
          error instanceof ModelOptionsError ||
          error instanceof CodexError
          ? `wakeflow tooling: ${error.message}\n`
          : "wakeflow tooling: check arguments and repository inputs; use --help for supported commands.\n",
      );
      process.exitCode = 2;
    } finally {
      process.removeListener("SIGINT", abort);
      process.removeListener("SIGTERM", abort);
    }
  }
}
