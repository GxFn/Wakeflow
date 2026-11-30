/**
 * 级别 1（组件）：一个服务进程的用量记录器在一次性根上的写盘行为（ADR-0034）。
 *
 * 钉住：宿主的 `observations` 目录不在时什么都不写、什么都不建、也不计数（首次初始化之前不往
 * `hosts/<host>` 里放东西）；它在时建出 0700 的 `usage` 与 0600 的月文件；没写成的条数随下一条写成的行带出
 * 去一次；月文件到了上限就不再长；只留最新的六份月文件，别的文件不碰；工作区根打不开时安静地什么都不做。
 */
import { deepEqual, equal } from "node:assert/strict";
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  symlinkSync,
  truncateSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { type TestContext, test } from "node:test";

import {
  createToolUsageRecorder,
  TOOL_USAGE_FILE_MAXIMUM_BYTES,
  type ToolUsageCall,
} from "../../src/entrypoints/wakeflow-tool-usage-record.js";
import { hostObservationsRootRef, hostUsageRecordsRootRef } from "../../src/kernel/layout.js";
import { useDisposableDurability } from "../support/disposable-durability.js";
import { disposableRoot } from "../support/temp-root.js";

useDisposableDurability();

const HOST = "codex";
const CONTROLLER = { role: null, version: "1.4.6" } as const;
const CALL: ToolUsageCall = {
  tool: "wakeflow_status",
  request: { detail: "summary" },
  outcome: { ok: true, result: {} },
  milliseconds: 12,
};

function workspace(t: TestContext, observations = true) {
  const root = disposableRoot(t, "wakeflow-usage-recorder-");
  const host = path.join(root, ".wakeflow-local", "runtime", "hosts", HOST);
  mkdirSync(path.join(host, "identity"), { recursive: true, mode: 0o700 });
  const observationsDirectory = path.join(root, ...hostObservationsRootRef(HOST).split("/"));
  if (observations) mkdirSync(observationsDirectory, { mode: 0o700 });
  const usage = path.join(root, ...hostUsageRecordsRootRef(HOST).split("/"));
  return { root, host, observationsDirectory, usage };
}

function clockAt(...instants: readonly string[]): () => Date {
  let index = 0;
  return () => new Date(instants[Math.min(index++, instants.length - 1)] ?? "");
}

function lines(file: string): readonly Record<string, unknown>[] {
  return readFileSync(file, "utf8")
    .split("\n")
    .filter((line) => line.length > 0)
    .map((line) => JSON.parse(line) as Record<string, unknown>);
}

test("observations 不在：什么都不写，什么都不建，之后也不算作没写成", async (t) => {
  const { root, host, observationsDirectory, usage } = workspace(t, false);
  const recorder = createToolUsageRecorder(HOST, CONTROLLER, clockAt("2026-12-01T00:00:00.000Z"));
  await recorder.record(root, CALL);
  await recorder.record(root, CALL);
  deepEqual(readdirSync(host), ["identity"]);
  mkdirSync(observationsDirectory, { mode: 0o700 });
  await recorder.record(root, CALL);
  deepEqual(lines(path.join(usage, "calls-2026-12.jsonl")), [
    {
      v: 1,
      at: "2026-12-01T00:00:00.000Z",
      ms: 12,
      tool: "wakeflow_status",
      op: "detail=summary",
      ok: true,
      version: "1.4.6",
    },
  ]);
});

test("observations 是一份文件：什么都不写，文件原样", async (t) => {
  const { root, host, observationsDirectory } = workspace(t, false);
  writeFileSync(observationsDirectory, "");
  await createToolUsageRecorder(HOST, CONTROLLER).record(root, CALL);
  deepEqual(readdirSync(host).sort(), ["identity", "observations"]);
  equal(readFileSync(observationsDirectory, "utf8"), "");
});

test("observations 是指向别处的符号链接：不在链接指向的目录里建任何东西", async (t) => {
  const { root, observationsDirectory } = workspace(t, false);
  const elsewhere = path.join(root, "elsewhere");
  mkdirSync(elsewhere);
  symlinkSync(elsewhere, observationsDirectory);
  await createToolUsageRecorder(HOST, CONTROLLER).record(root, CALL);
  deepEqual(readdirSync(elsewhere), []);
});

test("observations 在：建出 0700 的 usage 与 0600 的月文件，之后的调用接在后面", async (t) => {
  const { root, usage } = workspace(t);
  const recorder = createToolUsageRecorder(
    HOST,
    { role: "product", version: null },
    clockAt("2026-12-31T23:59:59.999Z", "2027-01-01T00:00:00.000Z"),
  );
  await recorder.record(root, CALL);
  await recorder.record(root, { ...CALL, outcome: { ok: false, code: "not-found", reason: "x" } });
  equal(statSync(usage).mode & 0o777, 0o700);
  deepEqual(readdirSync(usage), ["calls-2026-12.jsonl", "calls-2027-01.jsonl"]);
  for (const name of readdirSync(usage))
    equal(statSync(path.join(usage, name)).mode & 0o777, 0o600);
  deepEqual(lines(path.join(usage, "calls-2027-01.jsonl")), [
    {
      v: 1,
      at: "2027-01-01T00:00:00.000Z",
      ms: 12,
      tool: "wakeflow_status",
      op: "detail=summary",
      ok: false,
      code: "not-found",
      reason: "x",
      role: "product",
      version: null,
    },
  ]);
});

test("没写成的条数随下一条写成的行带出去一次，再下一行就没有了", async (t) => {
  const { root, usage } = workspace(t);
  const recorder = createToolUsageRecorder(HOST, CONTROLLER, clockAt("2026-12-01T00:00:00.000Z"));
  const file = path.join(usage, "calls-2026-12.jsonl");
  await recorder.record(root, CALL);
  rmSync(file);
  mkdirSync(file);
  await recorder.record(root, CALL);
  await recorder.record(root, CALL);
  deepEqual(readdirSync(file), []);
  rmSync(file, { recursive: true });
  await recorder.record(root, CALL);
  await recorder.record(root, CALL);
  deepEqual(
    lines(file).map((line) => line.dropped ?? 0),
    [2, 0],
  );
});

test("交错的几次调用不会把同一批没写成的条数带出去两遍，也不会把它弄丢", async (t) => {
  const { root, usage } = workspace(t);
  const recorder = createToolUsageRecorder(HOST, CONTROLLER, clockAt("2026-12-01T00:00:00.000Z"));
  const file = path.join(usage, "calls-2026-12.jsonl");
  mkdirSync(file, { recursive: true });
  await Promise.all([recorder.record(root, CALL), recorder.record(root, CALL)]);
  rmSync(file, { recursive: true });
  await Promise.all([
    recorder.record(root, CALL),
    recorder.record(root, CALL),
    recorder.record(root, CALL),
  ]);
  const carried = (): readonly unknown[] => lines(file).map((line) => line.dropped ?? 0);
  deepEqual([...carried()].sort(), [0, 0, 2]);
  await recorder.record(root, CALL);
  deepEqual([...carried()].sort(), [0, 0, 0, 2]);
});

test("目标是符号链接：不跟随，算作一次没写成", async (t) => {
  const { root, usage } = workspace(t);
  mkdirSync(usage, { mode: 0o700 });
  const elsewhere = path.join(root, "elsewhere.jsonl");
  writeFileSync(elsewhere, "");
  const file = path.join(usage, "calls-2026-12.jsonl");
  symlinkSync(elsewhere, file);
  const recorder = createToolUsageRecorder(HOST, CONTROLLER, clockAt("2026-12-01T00:00:00.000Z"));
  await recorder.record(root, CALL);
  equal(readFileSync(elsewhere, "utf8"), "");
  rmSync(file);
  await recorder.record(root, CALL);
  deepEqual(
    lines(file).map((line) => line.dropped),
    [1],
  );
});

test("月文件到了上限就不再长：这个月余下的调用只计数，下个月的第一行带出条数", async (t) => {
  const { root, usage } = workspace(t);
  mkdirSync(usage, { mode: 0o700 });
  const full = path.join(usage, "calls-2026-12.jsonl");
  writeFileSync(full, "", { mode: 0o600 });
  truncateSync(full, TOOL_USAGE_FILE_MAXIMUM_BYTES - 10);
  const recorder = createToolUsageRecorder(
    HOST,
    CONTROLLER,
    clockAt("2026-12-30T00:00:00.000Z", "2026-12-31T00:00:00.000Z", "2027-01-01T00:00:00.000Z"),
  );
  await recorder.record(root, CALL);
  await recorder.record(root, CALL);
  equal(statSync(full).size, TOOL_USAGE_FILE_MAXIMUM_BYTES - 10);
  await recorder.record(root, CALL);
  deepEqual(
    lines(path.join(usage, "calls-2027-01.jsonl")).map((line) => line.dropped),
    [2],
  );
});

test("只留最新的六份月文件：进程第一次写进一个月份时清一次，别的文件不碰", async (t) => {
  const { root, usage } = workspace(t);
  mkdirSync(usage, { mode: 0o700 });
  const months = ["2026-05", "2026-06", "2026-07", "2026-08", "2026-09", "2026-10", "2026-11"];
  for (const month of months) {
    writeFileSync(path.join(usage, `calls-${month}.jsonl`), "{}\n", { mode: 0o600 });
  }
  writeFileSync(path.join(usage, "notes.txt"), "kept\n");
  writeFileSync(path.join(usage, "calls-2026-13-old.jsonl"), "kept\n");
  mkdirSync(path.join(usage, "calls-2026-01.jsonl"));
  const recorder = createToolUsageRecorder(
    HOST,
    CONTROLLER,
    clockAt("2026-12-01T00:00:00.000Z", "2026-12-02T00:00:00.000Z", "2027-01-01T00:00:00.000Z"),
  );
  await recorder.record(root, CALL);
  const kept = (): readonly string[] =>
    readdirSync(usage).filter((name) => /^calls-\d{4}-\d{2}\.jsonl$/u.test(name));
  deepEqual(kept(), [
    "calls-2026-01.jsonl",
    "calls-2026-07.jsonl",
    "calls-2026-08.jsonl",
    "calls-2026-09.jsonl",
    "calls-2026-10.jsonl",
    "calls-2026-11.jsonl",
    "calls-2026-12.jsonl",
  ]);
  // 同一个月份里不再清：中途放回来的旧文件留到下一个月份。
  writeFileSync(path.join(usage, "calls-2026-02.jsonl"), "{}\n", { mode: 0o600 });
  await recorder.record(root, CALL);
  equal(existsSync(path.join(usage, "calls-2026-02.jsonl")), true);
  await recorder.record(root, CALL);
  deepEqual(kept(), [
    "calls-2026-01.jsonl",
    "calls-2026-08.jsonl",
    "calls-2026-09.jsonl",
    "calls-2026-10.jsonl",
    "calls-2026-11.jsonl",
    "calls-2026-12.jsonl",
    "calls-2027-01.jsonl",
  ]);
  equal(readFileSync(path.join(usage, "notes.txt"), "utf8"), "kept\n");
  equal(existsSync(path.join(usage, "calls-2026-13-old.jsonl")), true);
});

test("两个记录器同时往一份文件里写：每一行都完整", async (t) => {
  const { root, usage } = workspace(t);
  const clock = clockAt("2026-12-01T00:00:00.000Z");
  const first = createToolUsageRecorder(HOST, CONTROLLER, clock);
  const second = createToolUsageRecorder(HOST, { role: "test", version: "1.4.6" }, clock);
  await Promise.all(
    Array.from({ length: 80 }, (_, index) => (index % 2 === 0 ? first : second).record(root, CALL)),
  );
  const written = lines(path.join(usage, "calls-2026-12.jsonl"));
  equal(written.length, 80);
  equal(written.filter((line) => line.role === "test").length, 40);
  equal(
    written.every((line) => line.dropped === undefined),
    true,
  );
});

test("工作区根打不开或没有给：安静地什么都不做", async (t) => {
  const { root } = workspace(t);
  const recorder = createToolUsageRecorder(HOST, CONTROLLER);
  await recorder.record(null, CALL);
  await recorder.record("relative/path", CALL);
  await recorder.record(path.join(root, "absent"), CALL);
  await recorder.record(path.join(root, "wakeflow.config.json"), CALL);
  deepEqual(readdirSync(root), [".wakeflow-local"]);
});
