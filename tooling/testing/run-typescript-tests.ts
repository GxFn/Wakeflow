import { once } from "node:events";
import type { Dirent } from "node:fs";
import { createWriteStream, lstatSync, opendirSync, readFileSync } from "node:fs";
import { availableParallelism } from "node:os";
import nodePath from "node:path";
import { PassThrough } from "node:stream";
import { pipeline } from "node:stream/promises";
import { run as runNodeTests } from "node:test";
import { spec } from "node:test/reporters";
import { isMainModule } from "../main-module.js";
import { selectImpactedTests, testSourcesDependingOn } from "./impacted-tests.js";
import testEventReporter from "./test-event-reporter.js";
import { prepareTestRecording, type TestLane } from "./test-recording.js";

/**
 * Wakeflow Tooling / Testing：由当前 `.test.ts` 源清单启动编译后测试。
 *
 * TypeScript 增量构建不会自动删除源文件移除后遗留的 `.build/tests/*.js`，因此测试门
 * 不能使用 glob 枚举编译目录。本入口只枚举当前测试源文件、映射对应的编译输出、
 * 复验普通文件并把清单交给 Node.js 测试运行器。无参数模式运行全部当前源；显式
 * `--focused` 模式接受调用方列出的当前 `.test.ts` 源文件或 `tests/` 下的目录（展开为其中
 * 全部测试源）；`--changed [--since REF]` 由 Git 变更集推导受影响的测试（impacted-tests.ts）。
 * 旧输出不会被误执行，不存在、越界、重复或非测试路径也不能制造虚假的测试覆盖。
 *
 * 清单顺序只影响排程，不影响任何一个测试的行为：Node 每个文件一个进程，先派发的
 * 文件先开始。按已知耗时降序派发（LPT）让最长的文件最早开始，整套墙钟由“最长文件”
 * 而不是“最后才开始的长文件”决定。耗时表是 `tooling/testing/test-durations.json`，
 * 只是排程提示：表缺席时全部文件视为未知、退回与旧版一致的路径升序；表存在但内容
 * 非法（绝对路径、越界路径、非法毫秒）时立即失败，避免错表悄悄削掉排程收益。
 *
 * 排好序的清单再分成几条并行的"道"（planTestLanes）：场景链与负载敏感文件立即开始、各用两个
 * worker，其余文件等负载敏感道结束后用剩余预算开始。每条道是一次独立的 `node:test.run()`，事件
 * 合成一条流给终端与记录；每个文件仍是自己的进程，断言、超时与用例顺序都不变。
 */

// 枚举的上界，防的是目录失控，不是测试太多：1.4.12 收尾时到了 547 个文件，从 512 放宽一步到 768。
const MAXIMUM_TEST_FILES = 768;

function fail(message: string): never {
  throw new Error(`Wakeflow TypeScript test runner failed: ${message}`);
}

function compareCodeUnits(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0;
}

function assertRealDirectoryChain(root: string, directory: string, message: string): void {
  const relative = nodePath.relative(root, directory);
  if (
    relative === ".." ||
    relative.startsWith(`..${nodePath.sep}`) ||
    nodePath.isAbsolute(relative)
  ) {
    fail(message);
  }
  let current = root;
  for (const segment of ["", ...relative.split(nodePath.sep).filter(Boolean)]) {
    if (segment.length > 0) current = nodePath.join(current, segment);
    const stat = lstatSync(current, { throwIfNoEntry: false });
    if (stat === undefined || stat.isSymbolicLink() || !stat.isDirectory()) {
      fail(message);
    }
  }
}

function collectTestSources(root: string): readonly string[] {
  assertRealDirectoryChain(root, root, "tests root must be one real directory");
  const result: string[] = [];
  function visit(directory: string): void {
    const handle = opendirSync(directory);
    const entries: Dirent[] = [];
    try {
      while (true) {
        const entry = handle.readSync();
        if (entry === null) break;
        entries.push(entry);
      }
    } finally {
      handle.closeSync();
    }
    entries.sort((left, right) => compareCodeUnits(left.name, right.name));
    for (const entry of entries) {
      const absolute = nodePath.join(directory, entry.name);
      if (entry.isSymbolicLink()) fail("tests source cannot contain symlinks");
      if (entry.isDirectory()) {
        visit(absolute);
      } else if (entry.isFile() && entry.name.endsWith(".test.ts")) {
        result.push(absolute);
        if (result.length > MAXIMUM_TEST_FILES) {
          fail(`test file count exceeds ${MAXIMUM_TEST_FILES}`);
        }
      }
    }
  }
  visit(root);
  return Object.freeze(result);
}

/** 一个 focused 值是 `tests/` 下的一个当前测试源文件，或一个展开为其中全部测试源的目录。 */
function focusedTestSources(
  sourceRoot: string,
  resolved: string,
  value: string,
): readonly string[] {
  const source = nodePath.resolve(resolved);
  const relative = nodePath.relative(sourceRoot, source);
  if (
    relative === ".." ||
    relative.startsWith(`..${nodePath.sep}`) ||
    nodePath.isAbsolute(relative)
  ) {
    fail(`focused test source must be below tests/: ${value}`);
  }
  // `tests` 本身也是合法的目录值：它的父链就是它自己。
  assertRealDirectoryChain(
    sourceRoot,
    relative === "" ? sourceRoot : nodePath.dirname(source),
    `focused test source parent chain must contain only real directories: ${value}`,
  );
  const stat = lstatSync(source, { throwIfNoEntry: false });
  if (stat !== undefined && !stat.isSymbolicLink() && stat.isDirectory()) {
    const found = collectTestSources(source);
    if (found.length === 0) fail(`focused test directory holds no .test.ts source: ${value}`);
    return found;
  }
  if (!relative.endsWith(".test.ts")) {
    fail(`focused test source must be one .test.ts file below tests/: ${value}`);
  }
  if (stat === undefined || stat.isSymbolicLink() || !stat.isFile()) {
    fail(`focused test source must be one current regular file: ${value}`);
  }
  return [source];
}

function selectedTestSources(
  repositoryRoot: string,
  focusedValues?: readonly string[],
): readonly string[] {
  const sourceRoot = nodePath.join(repositoryRoot, "tests");
  if (focusedValues === undefined) {
    const all = collectTestSources(sourceRoot);
    if (all.length === 0) fail("no .test.ts source files were found");
    return all;
  }
  if (focusedValues.length === 0) {
    fail("focused mode requires at least one test source");
  }
  const seen = new Set<string>();
  const sources: string[] = [];
  for (const value of focusedValues) {
    for (const source of focusedTestSources(
      sourceRoot,
      nodePath.resolve(repositoryRoot, value),
      value,
    )) {
      if (seen.has(source)) fail(`focused test sources cannot contain duplicates: ${value}`);
      seen.add(source);
      sources.push(source);
    }
  }
  // Final order is decided only by orderTestSourcesByCost in compiledTypeScriptTests.
  return Object.freeze(sources);
}

export const TEST_DURATION_TABLE_PATH = "tooling/testing/test-durations.json";

/**
 * 排程用的纯函数：未知耗时的文件排在最前，其余按耗时降序，同耗时按仓库相对路径升序。
 *
 * 未知文件放前而不是放后，是因为“未知”通常意味着刚加进来、还没有被任何一次全量门测量过；
 * 把它放在队尾，一旦它其实很长，它就会在所有工作线程都快收工时才开始，直接变成新的尾巴。
 * 放在队首最坏只是让一个短文件早开始几秒。耗时表整体缺席时全部文件都未知，顺序退回路径
 * 升序，也就是本次改动之前的顺序。
 */
export function orderTestSourcesByCost(
  relativePaths: readonly string[],
  durations: ReadonlyMap<string, number>,
): readonly string[] {
  return Object.freeze(
    [...relativePaths].sort((left, right) => {
      const leftCost = durations.get(left);
      const rightCost = durations.get(right);
      if (leftCost === undefined || rightCost === undefined) {
        if (leftCost === rightCost) return compareCodeUnits(left, right);
        return leftCost === undefined ? -1 : 1;
      }
      if (leftCost !== rightCost) return rightCost - leftCost;
      return compareCodeUnits(left, right);
    }),
  );
}

function assertDurationEntry(key: string, value: unknown): number {
  if (
    key.length === 0 ||
    !key.startsWith("tests/") ||
    !key.endsWith(".test.ts") ||
    key.includes("\\") ||
    key.includes("//") ||
    key.split("/").includes("..")
  ) {
    fail(`test duration table key must be one repository-relative tests/ path: ${key}`);
  }
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 0) {
    fail(`test duration table value must be a non-negative integer millisecond count: ${key}`);
  }
  return value;
}

/** 读取签入的耗时表；缺席即“全部未知”，存在但非法则立即失败。 */
export function loadTestDurations(repositoryRoot: string): ReadonlyMap<string, number> {
  const tablePath = nodePath.join(repositoryRoot, ...TEST_DURATION_TABLE_PATH.split("/"));
  const stat = lstatSync(tablePath, { throwIfNoEntry: false });
  if (stat === undefined) return new Map();
  if (stat.isSymbolicLink() || !stat.isFile()) {
    fail("test duration table must be one regular file");
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(readFileSync(tablePath, "utf8"));
  } catch {
    fail("test duration table is not valid JSON");
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    fail("test duration table must be one JSON object");
  }
  const table = (parsed as { readonly durationsMs?: unknown }).durationsMs;
  if (typeof table !== "object" || table === null || Array.isArray(table)) {
    fail("test duration table must carry one durationsMs object");
  }
  const durations = new Map<string, number>();
  for (const [key, value] of Object.entries(table)) {
    durations.set(key, assertDurationEntry(key, value));
  }
  return durations;
}

function compiledOutputFor(outputRoot: string, sourceRoot: string, source: string): string {
  const relative = nodePath.relative(sourceRoot, source);
  if (
    relative.length === 0 ||
    relative === ".." ||
    relative.startsWith(`..${nodePath.sep}`) ||
    nodePath.isAbsolute(relative)
  ) {
    fail("test source escaped the tests root");
  }
  const output = nodePath.join(outputRoot, relative.replace(/\.ts$/u, ".js"));
  assertRealDirectoryChain(
    outputRoot,
    nodePath.dirname(output),
    "compiled test parent chain must contain only real directories",
  );
  const stat = lstatSync(output, { throwIfNoEntry: false });
  if (stat === undefined || stat.isSymbolicLink() || !stat.isFile() || stat.nlink !== 1) {
    fail("a current test source has no regular compiled output");
  }
  return output;
}

/** 把当前源清单映射为已经存在的编译输出，不枚举 `.build/tests`，并按已知耗时降序派发。 */
export function compiledTypeScriptTests(
  repositoryRootInput: string,
  focusedValues?: readonly string[],
): readonly string[] {
  const repositoryRoot = nodePath.resolve(repositoryRootInput);
  const sourceRoot = nodePath.join(repositoryRoot, "tests");
  const outputRoot = nodePath.join(repositoryRoot, ".build", "tests");
  const outputs = new Map<string, string>();
  for (const source of selectedTestSources(repositoryRoot, focusedValues)) {
    const key = `tests/${nodePath.relative(sourceRoot, source).split(nodePath.sep).join("/")}`;
    outputs.set(key, compiledOutputFor(outputRoot, sourceRoot, source));
  }
  const durations = loadTestDurations(repositoryRoot);
  return Object.freeze(
    orderTestSourcesByCost([...outputs.keys()], durations).map((key) => {
      const output = outputs.get(key);
      if (output === undefined) fail("scheduling dropped one selected test source");
      return output;
    }),
  );
}

/** 负载敏感标签所在的模块：静态导入链到达它的测试文件进隔离道。 */
export const LOAD_SENSITIVE_TAG_PATH = "tests/support/load-sensitive.ts";
/** 端到端场景链所在目录：每个文件顺序跑完一个宿主的全部场景，是整门的关键路径。 */
export const CHAIN_LANE_PREFIX = "tests/scenarios/";
/** 预算低于这个 worker 数时不分道：链道与隔离道各占两个，其余道至少还要两个。 */
export const LANE_MINIMUM_BUDGET = 6;
export const CHAIN_LANE_CONCURRENCY = 2;
/** 与 `tests/support/load-sensitive.ts` 的推荐并发一致。 */
export const ISOLATED_LANE_CONCURRENCY = 2;

/**
 * 排程用的纯函数：把一份已排好序的清单分成几条并行的道。
 *
 * 负载敏感文件（真实子进程、墙钟等待、大目录树）在一 CPU 一 worker 下会超时，所以整门过去只能
 * 整体用两个 worker 跑（§13.169）。道把这个限制收窄到需要它的文件：两个场景链文件各自顺序推进、
 * 不可拆，立即开始；负载敏感文件在自己的道里以两个 worker 立即开始，此时机器上只有链加它们共四个
 * 测试进程；其余文件等隔离道结束后再以"预算减链道"的 worker 数开始。预算不足 `LANE_MINIMUM_BUDGET`
 * 或清单里没有负载敏感文件时退回单道，CI 固定两个 worker 的行为不变。每条道内保持传入顺序。
 */
export function planTestLanes(
  orderedKeys: readonly string[],
  budget: number,
  isolated: ReadonlySet<string>,
): readonly TestLane[] {
  if (!Number.isSafeInteger(budget) || budget < 1) fail("lane budget must be a positive integer");
  const single: readonly TestLane[] = Object.freeze([
    Object.freeze({
      name: "all" as const,
      concurrency: budget,
      after: null,
      files: [...orderedKeys],
    }),
  ]);
  if (budget < LANE_MINIMUM_BUDGET) return single;
  const chain = orderedKeys.filter((key) => key.startsWith(CHAIN_LANE_PREFIX));
  const isolatedFiles = orderedKeys.filter(
    (key) => !key.startsWith(CHAIN_LANE_PREFIX) && isolated.has(key),
  );
  if (isolatedFiles.length === 0) return single;
  const placed = new Set([...chain, ...isolatedFiles]);
  const normal = orderedKeys.filter((key) => !placed.has(key));
  const chainConcurrency = Math.min(chain.length, CHAIN_LANE_CONCURRENCY);
  const lanes: TestLane[] = [];
  if (chain.length > 0) {
    lanes.push({ name: "chain", concurrency: chainConcurrency, after: null, files: chain });
  }
  lanes.push({
    name: "isolated",
    concurrency: Math.min(isolatedFiles.length, ISOLATED_LANE_CONCURRENCY),
    after: null,
    files: isolatedFiles,
  });
  if (normal.length > 0) {
    lanes.push({
      name: "normal",
      concurrency: budget - chainConcurrency,
      after: "isolated",
      files: normal,
    });
  }
  return Object.freeze(lanes.map((lane) => Object.freeze(lane)));
}

/** 编译输出路径回到仓库相对测试源路径（compiledOutputFor 的逆映射，与记录器用同一条规则）。 */
function sourceKeyOf(repositoryRoot: string, output: string): string {
  const relative = nodePath.relative(repositoryRoot, output).split(nodePath.sep).join("/");
  const key = relative.replace(/^\.build\/tests\/(.*)\.js$/u, "tests/$1.ts");
  if (key === relative) fail("compiled test output is outside .build/tests");
  return key;
}

interface RunnerInvocation {
  readonly focused?: readonly string[];
  readonly changed?: Readonly<{ readonly since?: string }>;
}

function parseInvocation(values: readonly string[]): RunnerInvocation {
  if (values.length === 0) return {};
  if (values[0] === "--changed") {
    const rest = values.slice(1);
    if (rest.length === 0) return { changed: {} };
    if (rest.length === 2 && rest[0] === "--since" && rest[1] !== undefined)
      return { changed: { since: rest[1] } };
    fail("--changed accepts only an optional --since REF");
  }
  if (values[0] !== "--focused") {
    fail("the supported runner options are --focused <sources> and --changed [--since REF]");
  }
  return { focused: values.slice(1) };
}

/** `--changed` 的选择：没有受影响的测试时如实说明并跳过，不制造一次空的"通过"。 */
function selectedFiles(
  repositoryRoot: string,
  invocation: RunnerInvocation,
): readonly string[] | null {
  if (invocation.changed === undefined)
    return compiledTypeScriptTests(repositoryRoot, invocation.focused);
  const selection = selectImpactedTests(repositoryRoot, invocation.changed);
  process.stderr.write(
    `wakeflow tests: ${selection.tests.length} impacted test file(s) for ${selection.changed.length} changed file(s) since ${selection.since}${
      selection.fullGateRecommended
        ? `; full gate recommended (${selection.fullGateReasons.join(", ")})`
        : ""
    }\n`,
  );
  if (selection.tests.length === 0) return null;
  return compiledTypeScriptTests(repositoryRoot, selection.tests);
}

/**
 * Keep the default of one worker per available CPU. A shared machine may need
 * fewer file workers to avoid filesystem contention; the override changes only
 * file scheduling, not the selected tests, their internal concurrency or timeouts.
 */
export function resolveTestConcurrency(value: string | undefined, maximum: number): number {
  if (!Number.isSafeInteger(maximum) || maximum < 1) fail("available parallelism is invalid");
  if (value === undefined || value === "") return maximum;
  const requested = Number(value);
  if (!/^[1-9][0-9]*$/u.test(value) || !Number.isSafeInteger(requested) || requested > maximum) {
    fail("WAKEFLOW_TEST_CONCURRENCY must be an integer from 1 to available parallelism");
  }
  return requested;
}

/**
 * Tests spawn git inside disposable repositories. Every test child gets the same isolated git
 * environment: no global or system configuration (signing, hooksPath, templates), a pinned
 * default branch and a fixture identity, so a developer's own git setup cannot fail or prompt a
 * test (open-items D10, §13.166). A test that needs a different value sets it on its own spawn.
 */
const GIT_TEST_ENVIRONMENT: Readonly<Record<string, string>> = Object.freeze({
  GIT_CONFIG_GLOBAL: "/dev/null",
  GIT_CONFIG_NOSYSTEM: "1",
  GIT_CONFIG_COUNT: "1",
  GIT_CONFIG_KEY_0: "init.defaultBranch",
  GIT_CONFIG_VALUE_0: "main",
  GIT_AUTHOR_NAME: "Wakeflow Test",
  GIT_AUTHOR_EMAIL: "test@wakeflow.invalid",
  GIT_COMMITTER_NAME: "Wakeflow Test",
  GIT_COMMITTER_EMAIL: "test@wakeflow.invalid",
  GIT_TERMINAL_PROMPT: "0",
});

interface RunSummary {
  readonly success: boolean;
  readonly counts: Readonly<Record<string, number>>;
  readonly duration_ms: number;
  readonly file?: string;
}

interface LaneEvent {
  readonly type: string;
  readonly data?: { readonly file?: string };
}

interface MergeState {
  readonly merged: PassThrough;
  readonly laneSummaries: RunSummary[];
  readonly reportedFiles: Set<string>;
}

/**
 * 一条道是一次 `node:test.run()`。文件级事件原样进合成流；运行级事件（`file` 为空的 plan、
 * 诊断与总汇总）只属于这条道，记下它的总汇总后丢弃，最后由 writeRunTail 为整次运行合成一份。
 * 子进程看到的 `WAKEFLOW_TEST_CONCURRENCY` 是本道的文件并发度：负载敏感标签按它判断是否超过
 * 推荐值，道计划本身记在 test-selection.json。
 */
async function consumeLane(
  lane: TestLane,
  files: readonly string[],
  base: Readonly<{
    cwd: string;
    env: NodeJS.ProcessEnv;
    signal: AbortSignal;
  }>,
  state: MergeState,
): Promise<void> {
  // `run()` passes `env` to every test child (the Node 24 typings omit it), which is how the
  // isolated git environment and the lane concurrency reach the children.
  const options = {
    files: [...files],
    concurrency: lane.concurrency,
    cwd: base.cwd,
    isolation: "process" as const,
    env: { ...base.env, WAKEFLOW_TEST_CONCURRENCY: String(lane.concurrency) },
    signal: base.signal,
  };
  const stream = runNodeTests(options);
  for await (const event of stream as AsyncIterable<LaneEvent>) {
    const file = event.data?.file;
    if (file === undefined) {
      if (event.type === "test:summary") state.laneSummaries.push(event.data as RunSummary);
      continue;
    }
    if (event.type === "test:summary") state.reportedFiles.add(file);
    if (!state.merged.write(event)) await once(state.merged, "drain");
  }
}

/** 道按 `after` 依赖开始；任何一条道的基础设施错误都让整次运行失败，测试自身的失败不在此列。 */
async function executeLanes(
  lanes: readonly TestLane[],
  outputs: ReadonlyMap<string, string>,
  base: Readonly<{ cwd: string; env: NodeJS.ProcessEnv; signal: AbortSignal }>,
  state: MergeState,
): Promise<void> {
  const finished = new Map<TestLane["name"], Promise<void>>();
  const all: Promise<void>[] = [];
  for (const lane of lanes) {
    const dependency = lane.after === null ? Promise.resolve() : finished.get(lane.after);
    if (dependency === undefined) fail(`lane ${lane.name} waits for an unknown lane`);
    const files = lane.files.map((key) => {
      const output = outputs.get(key);
      if (output === undefined) fail("lane planning dropped one selected test source");
      return output;
    });
    const promise = dependency.then(() => consumeLane(lane, files, base, state));
    finished.set(lane.name, promise);
    all.push(promise);
  }
  const rejected = (await Promise.allSettled(all)).find(
    (result): result is PromiseRejectedResult => result.status === "rejected",
  );
  if (rejected !== undefined) throw rejected.reason;
}

const COUNT_KEYS = [
  "tests",
  "suites",
  "passed",
  "failed",
  "cancelled",
  "skipped",
  "todo",
  "topLevel",
] as const;

function combineSummaries(summaries: readonly RunSummary[], durationMs: number): RunSummary {
  const counts: Record<string, number> = {};
  for (const key of COUNT_KEYS) {
    counts[key] = summaries.reduce((sum, summary) => sum + (summary.counts[key] ?? 0), 0);
  }
  return {
    success: summaries.every((summary) => summary.success),
    counts,
    duration_ms: durationMs,
  };
}

/** 与 Node 自己的运行尾部同形：八行诊断加一条运行级 `test:summary`，终端与事件记录各取所需。 */
function writeRunTail(merged: PassThrough, total: RunSummary): void {
  const lines: readonly (readonly [string, number])[] = [
    ["tests", total.counts.tests ?? 0],
    ["suites", total.counts.suites ?? 0],
    ["pass", total.counts.passed ?? 0],
    ["fail", total.counts.failed ?? 0],
    ["cancelled", total.counts.cancelled ?? 0],
    ["skipped", total.counts.skipped ?? 0],
    ["todo", total.counts.todo ?? 0],
    ["duration_ms", total.duration_ms],
  ];
  for (const [name, value] of lines) {
    merged.write({ type: "test:diagnostic", data: { nesting: 0, message: `${name} ${value}` } });
  }
  merged.write({ type: "test:summary", data: total });
}

async function run(): Promise<void> {
  const repositoryRoot = process.cwd();
  const files = selectedFiles(repositoryRoot, parseInvocation(process.argv.slice(2)));
  if (files === null) return;
  const budget = resolveTestConcurrency(
    process.env.WAKEFLOW_TEST_CONCURRENCY,
    Math.max(1, availableParallelism()),
  );
  const outputs = new Map(files.map((file) => [sourceKeyOf(repositoryRoot, file), file] as const));
  const lanes = planTestLanes(
    [...outputs.keys()],
    budget,
    testSourcesDependingOn(repositoryRoot, LOAD_SENSITIVE_TAG_PATH),
  );
  const recordDirectory = process.env.WAKEFLOW_TEST_RECORD_DIR;
  const recording =
    recordDirectory === undefined
      ? null
      : prepareTestRecording(repositoryRoot, recordDirectory, files, budget, lanes);
  const childEnvironment = { ...process.env, ...GIT_TEST_ENVIRONMENT };
  delete childEnvironment.WAKEFLOW_TEST_RECORD_DIR;
  // A runner started from inside another node:test process inherits NODE_TEST_CONTEXT, and
  // run() then skips every file while still emitting a successful, empty summary. Drop it here
  // (the children are fresh processes) so a nested invocation runs the files it was given.
  delete process.env.NODE_TEST_CONTEXT;
  delete childEnvironment.NODE_TEST_CONTEXT;
  const controller = new AbortController();
  const abort = () => controller.abort();
  process.once("SIGINT", abort);
  process.once("SIGTERM", abort);
  process.stderr.write(
    `wakeflow tests: ${files.length} file(s), budget ${budget}, lanes ${lanes
      .map((lane) => `${lane.name}=${lane.files.length}@${lane.concurrency}`)
      .join(" ")}\n`,
  );
  // The Node CLI glob-expands and sorts even explicit file arguments. The public run API
  // preserves the validated LPT queue of every lane while keeping one process per test file.
  const state: MergeState = {
    merged: new PassThrough({ objectMode: true }),
    laneSummaries: [],
    reportedFiles: new Set(),
  };
  const terminal = new PassThrough({ objectMode: true });
  state.merged.pipe(terminal);
  const reports = [pipeline(terminal, new spec(), process.stdout, { end: false })];
  if (recording !== null) {
    const events = new PassThrough({ objectMode: true });
    state.merged.pipe(events);
    // prepareTestRecording reserved this private file. Append never erases a foreign prefix;
    // the recording reader rejects a noncanonical or concatenated event stream.
    reports.push(
      pipeline(
        events,
        testEventReporter,
        createWriteStream(recording.events, { flags: "a", mode: 0o600 }),
      ),
    );
  }
  const startedAt = performance.now();
  try {
    await executeLanes(
      lanes,
      outputs,
      { cwd: repositoryRoot, env: childEnvironment, signal: controller.signal },
      state,
    );
    // The exit code rests on four facts, not on one run summary alone: every lane finished its
    // summary, every selected file reported its own summary, the run executed at least one
    // test, and every lane succeeded.
    if (state.laneSummaries.length !== lanes.length) {
      fail(`Node test runner finished ${state.laneSummaries.length} of ${lanes.length} lanes`);
    }
    const total = combineSummaries(state.laneSummaries, performance.now() - startedAt);
    writeRunTail(state.merged, total);
    state.merged.end();
    await Promise.all(reports);
    if (state.reportedFiles.size !== files.length) {
      fail(`Node test runner reported ${state.reportedFiles.size} of ${files.length} test files`);
    }
    if ((total.counts.tests ?? 0) === 0) fail("Node test runner executed zero tests");
    if (!total.success) process.exitCode = 1;
  } catch (error: unknown) {
    controller.abort();
    if (!state.merged.writableEnded) state.merged.end();
    await Promise.allSettled(reports);
    throw error;
  } finally {
    process.removeListener("SIGINT", abort);
    process.removeListener("SIGTERM", abort);
    if (controller.signal.aborted) process.exitCode = 130;
  }
}

if (isMainModule(import.meta.url)) await run();
