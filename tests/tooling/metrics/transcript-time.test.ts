/**
 * 级别 4（维护者工具；纯文件读取，临时目录里的合成 agent 记录，不起子进程）：`metrics transcript --time`
 * 的时间表（open-items K31 的工具一半，1.4.12 工具道）与宿主会话记录唯一的读者（`host-transcript.ts`）。
 *
 * 两份合成记录。第一份：没有得到回应又发了一次的请求、并行的调用、一个人准许的调用、拒绝且出错的调用、压缩与
 * 它的摘要（不是开口）、后台任务的通知与父 agent 的消息之后的等待、不带来源的 `isMeta`（不结束等待）、未知类型、
 * 没有时刻的条目与读不出的行。第二份：三个调用平分一秒（334/333/333）、宿主为断掉的流写的错误条目（不是回应，
 * 是一次没有得到回应的请求，从它前面一条算起，不结束一轮）、交回父 agent 的调用结束一轮（结果之后、下一次请求
 * 之前的开口，或结果上的 `toolEndsTurn`），等待从最后一个结果算起。钉住：各行之和
 * 恰好是墙钟，工具名的行加起来恰好是工具那一行，窗口裁剪，输出里没有标识、路径、命令或正文；读者逐块读时跨块的
 * 行与多字节字符不坏。计数的输出不变由 `demand-metrics.test.ts` 的原用例钉住。
 */
import { deepEqual, equal, ok, rejects } from "node:assert/strict";
import { writeFileSync } from "node:fs";
import path from "node:path";
import { type TestContext, test } from "node:test";
import { runToolingCli } from "../../../tooling/cli.js";
import { forEachTranscriptEntry } from "../../../tooling/metrics/host-transcript.js";
import {
  bashKind,
  measureTranscriptTime,
  renderTranscriptTime,
  type TranscriptTimeReport,
} from "../../../tooling/metrics/transcript-time.js";
import { disposableRoot } from "../../support/temp-root.js";

function temporaryFile(t: TestContext, lines: readonly string[]): string {
  const file = path.join(disposableRoot(t, "wakeflow-transcript-time-"), "agent.jsonl");
  writeFileSync(file, `${lines.join("\n")}\n`);
  return file;
}

const BASE = Date.parse("2026-11-20T10:00:00.000Z");
const at = (seconds: number) => new Date(BASE + seconds * 1000).toISOString();
const line = (entry: unknown) => JSON.stringify(entry);
const PRIVATE = { sessionId: "SECRET-session", cwd: "/private/SECRET-path" };

function opening(seconds: number, origin?: string, meta = false): string {
  return line({
    type: "user",
    timestamp: at(seconds),
    ...PRIVATE,
    message: { role: "user", content: "SECRET-prompt" },
    ...(origin === undefined ? {} : { origin: { kind: origin } }),
    ...(meta ? { isMeta: true } : {}),
  });
}

function request(seconds: number, id: string): string {
  return line({ type: "api-request", timestamp: at(seconds), id: `SECRET-request-${id}` });
}

function block(seconds: number, response: string, content: unknown): string {
  return line({
    type: "assistant",
    timestamp: at(seconds),
    ...PRIVATE,
    requestId: `SECRET-response-${response}`,
    message: { id: `SECRET-message-${response}`, content: [content] },
  });
}

const thinking = { type: "thinking", thinking: "SECRET-thought" };
const answer = { type: "text", text: "SECRET-answer" };
function call(id: string, name: string, command?: string): unknown {
  return {
    type: "tool_use",
    id: `SECRET-use-${id}`,
    name,
    input: command === undefined ? { file_path: "/private/SECRET-path/file" } : { command },
  };
}

function result(
  seconds: number,
  id: string,
  { decision = "accept", source = "config", error = false, endsTurn = false } = {},
): string {
  return line({
    type: "user",
    timestamp: at(seconds),
    ...PRIVATE,
    message: {
      role: "user",
      content: [
        {
          type: "tool_result",
          tool_use_id: `SECRET-use-${id}`,
          is_error: error,
          content: "SECRET-out",
        },
      ],
    },
    permissionDecision: { decision, source, reasonType: "mode" },
    ...(endsTurn ? { toolEndsTurn: true } : {}),
  });
}

const sum = (values: readonly number[]) => values.reduce((total, value) => total + value, 0);
function assertPartition(report: TranscriptTimeReport): void {
  equal(sum(Object.values(report.categories)), report.wallMs);
  equal(sum(report.tools.map((tool) => tool.ms)), report.categories.tool);
}

/**
 * 时刻（秒）：任务 0；回应 1 [1,5] 发出 Bash（npm，4 到 15）与 Read（5 到 7）两个并行的调用；回应 2 [16,18] 结束
 * 一轮；48 后台任务的通知；48.5 一次请求没有得到回应，49 又发一次；回应 3 [49,50] 发出
 * git，一个人准许，60 有结果；回应 4 [61,62] 并行发出 MCP 工具（拒绝、出错）、一个名字带斜杠的工具与一个没有工具
 * 那一段的 MCP 名字，63 都有结果；压缩 65 到 70，70 是它的摘要；回应 5 [71,73] 结束一轮；74 一条不带来源的
 * `isMeta`；80 父 agent 的消息；回应 6 [81,82] 结束一轮。
 */
function agentRecord(): readonly string[] {
  return [
    opening(0),
    request(1, "1"),
    block(3, "1", thinking),
    block(4, "1", call("a", "Bash", "cd /private/SECRET-path && FOO=1 npm run SECRET-script")),
    block(5, "1", call("b", "Read")),
    result(7, "b"),
    result(15, "a"),
    request(16, "2"),
    block(18, "2", answer),
    line({ type: "SECRET-future-kind", timestamp: at(30), detail: "SECRET-detail" }),
    opening(48, "task-notification", true),
    request(48.5, "3-unanswered"),
    request(49, "3"),
    block(50, "3", call("c", "Bash", "git status")),
    result(60, "c", { source: "user_temporary" }),
    request(61, "4"),
    block(62, "4", call("d", "mcp__SECRET-server__wakeflow_status")),
    block(62, "4", call("e", "SECRET/name")),
    block(62, "4", call("f", "mcp__SECRETserver")),
    result(63, "d", { decision: "reject", error: true }),
    result(63, "e"),
    result(63, "f"),
    line({
      type: "system",
      subtype: "compact_boundary",
      timestamp: at(70),
      compactMetadata: { durationMs: 5000, trigger: "SECRET-auto" },
    }),
    line({
      type: "user",
      timestamp: at(70),
      isCompactSummary: true,
      message: { role: "user", content: "SECRET-summary" },
    }),
    request(71, "5"),
    block(73, "5", answer),
    opening(74, undefined, true),
    opening(80, "coordinator", true),
    request(81, "6"),
    block(82, "6", answer),
    line({ type: "api-request-blob", data: "SECRET-blob" }),
    "SECRET not json",
  ];
}

test("the time table splits the wall time into exactly one line per millisecond, shares parallel calls and counts what the record holds", (t) => {
  const report = measureTranscriptTime(temporaryFile(t, agentRecord()), {
    since: null,
    until: null,
  });
  equal(report.wallMs, 82_000);
  // 63 之后的压缩摘要不是开口，回应 4 不结束一轮。
  deepEqual(report.categories, {
    model: 11_000,
    retry: 500,
    compaction: 5_000,
    tool: 11_000,
    permission: 10_000,
    "wait-background-task": 30_000,
    "wait-parent": 7_000,
    "wait-peer": 0,
    "wait-user": 0,
    "wait-other": 0,
    "wait-unrecorded": 0,
    unattributed: 7_500,
  });
  // 并行的调用（4 到 15 与 5 到 7、62 到 63 三个）共 16 秒，工具那一行只有并集里没被模型占去的 11 秒。
  assertPartition(report);
  deepEqual(report.tools, [
    { name: "Bash: npm", ms: 9_000, calls: 1 },
    { name: "Read", ms: 1_000, calls: 1 },
    { name: "other tool", ms: 666, calls: 2 },
    { name: "mcp:wakeflow_status", ms: 334, calls: 1 },
    { name: "Bash: git", ms: 0, calls: 1 },
  ]);
  deepEqual(report.counts, {
    turns: 3,
    modelResponses: 6,
    requestsSentAgain: 1,
    toolCalls: 6,
    refusedOrDenied: 1,
    errorResults: 1,
    callsWithoutResult: 0,
    entries: 31,
    otherEntries: 2,
    withoutTimestamp: 1,
    unparsableLines: 1,
  });
  deepEqual(report.longest, [
    { category: "wait-background-task", tool: null, ms: 30_000 },
    { category: "tool", tool: "Bash: npm", ms: 11_000 },
    { category: "permission", tool: "Bash: git", ms: 10_000 },
    { category: "wait-parent", tool: null, ms: 7_000 },
    { category: "compaction", tool: null, ms: 5_000 },
    { category: "model", tool: null, ms: 4_000 },
    { category: "tool", tool: "Read", ms: 2_000 },
    { category: "model", tool: null, ms: 2_000 },
    { category: "model", tool: null, ms: 2_000 },
    { category: "model", tool: null, ms: 1_000 },
  ]);
  equal(report.unattributedNote, null);

  const text = renderTranscriptTime(report);
  ok(text.startsWith("agent record time: wall 1m 22s"), text);
  ok(text.includes("  model (request to last block)"), text);
  ok(text.includes("  calls a person approved (wait and run)"), text);
  ok(
    text.includes("counts: 3 turns, 6 model responses, 1 requests sent again, 6 tool calls"),
    text,
  );
  ok(text.includes("  background-task wait, -, 30.0s"), text);
  // 输出里只有计数、工具名与时长：标识、路径、命令、正文、服务器名、未知类型名都不在。
  for (const output of [text, JSON.stringify(report)]) ok(!/SECRET/u.test(output), output);
});

/**
 * 时刻（秒）：任务 0；回应 1 [1,2] 发出 Glob、Grep、LS 三个并行的调用，3 都有结果；4 一次请求，回应 2 [5] 发出 Read，
 * 流断了，105 宿主写下错误条目（没有 `requestId`），105.5 Read 的结果，106 再发：错误条目是 5 发出、没有得到回应的
 * 请求，5 到 106 记在重发的请求那一行（盖过 Read 的时间），它不结束一轮；回应 3 [107] 交回父 agent，108 有结果
 * （不带标记），3708 父 agent 的消息；回应 4 [3710] 再交回，3711 的结果带 `toolEndsTurn`，记录到此为止。
 */
function handBackRecord(): readonly string[] {
  return [
    opening(0),
    request(1, "1"),
    block(2, "1", call("g1", "Glob")),
    block(2, "1", call("g2", "Grep")),
    block(2, "1", call("g3", "LS")),
    result(3, "g1"),
    result(3, "g2"),
    result(3, "g3"),
    request(4, "2"),
    block(5, "2", call("k", "Read")),
    line({
      type: "assistant",
      timestamp: at(105),
      isApiErrorMessage: true,
      message: { id: "SECRET-error", model: "<synthetic>", content: [answer] },
    }),
    result(105.5, "k"),
    request(106, "3"),
    block(107, "3", call("h1", "SubagentHandback")),
    result(108, "h1"),
    opening(3708, "coordinator", true),
    request(3709, "4"),
    block(3710, "4", call("h2", "SubagentHandback")),
    result(3711, "h2", { endsTurn: true }),
  ];
}

test("a turn a tool ends is a turn end: the hour after a hand-back is on the parent-wait line from the last result; three calls share a second 334/333/333; an error entry for a cut stream is a request sent again from the entry before it and ends no turn", (t) => {
  const report = measureTranscriptTime(temporaryFile(t, handBackRecord()), {
    since: null,
    until: null,
  });
  equal(report.wallMs, 3_711_000);
  deepEqual(report.categories, {
    model: 4_000,
    retry: 101_000,
    compaction: 0,
    tool: 3_000,
    permission: 0,
    "wait-background-task": 0,
    "wait-parent": 3_600_000,
    "wait-peer": 0,
    "wait-user": 0,
    "wait-other": 0,
    "wait-unrecorded": 0,
    unattributed: 3_000,
  });
  assertPartition(report);
  deepEqual(report.tools, [
    { name: "SubagentHandback", ms: 2_000, calls: 2 },
    { name: "Glob", ms: 334, calls: 1 },
    { name: "Grep", ms: 333, calls: 1 },
    { name: "LS", ms: 333, calls: 1 },
    { name: "Read", ms: 0, calls: 1 },
  ]);
  // 结束一轮的只有开口结束的交回与带标记的交回；错误条目不是回应。
  equal(report.counts.turns, 2);
  equal(report.counts.modelResponses, 4);
  equal(report.counts.requestsSentAgain, 1);
  equal(report.counts.callsWithoutResult, 0);
  ok(
    renderTranscriptTime(report).includes(
      "counts: 2 turns, 4 model responses, 1 requests sent again",
    ),
  );
  // 等待从交回的结果（108）算起，不从回应的最后一块（107）。
  deepEqual(report.longest[0], { category: "wait-parent", tool: null, ms: 3_600_000 });
  equal(report.unattributedNote, null);
});

test("the window clips every interval to --since and --until, counts responses whose last block and calls whose start fall inside it, and says so in one line when the unattributed share is large", (t) => {
  const report = measureTranscriptTime(temporaryFile(t, agentRecord()), {
    since: at(10),
    until: at(20),
  });
  equal(report.wallMs, 10_000);
  equal(report.categories.tool, 5_000);
  equal(report.categories.model, 2_000);
  equal(report.categories["wait-background-task"], 2_000);
  equal(report.categories.unattributed, 1_000);
  deepEqual(report.tools, [{ name: "Bash: npm", ms: 5_000, calls: 0 }]);
  equal(report.counts.modelResponses, 1);
  equal(report.counts.turns, 1);
  equal(report.counts.toolCalls, 0);
  ok(report.unattributedNote?.startsWith("unattributed time is 10.0% of the wall time"));
  const text = renderTranscriptTime(report);
  ok(text.includes(report.unattributedNote ?? "?"));
  ok(text.includes("counts: 1 turn, 1 model responses"), text);
});

test("Bash calls are split by the first working program of the command line", () => {
  equal(bashKind("npm test"), "npm");
  equal(bashKind("cd x && export PATH=y:$PATH && npm run wf -- verify quick"), "npm");
  equal(bashKind("FOO=1 npx tsc -b"), "npm");
  equal(bashKind("env A=1 /usr/bin/git diff --stat"), "git");
  equal(bashKind("(cd x; git status)"), "git");
  equal(bashKind("grep -n x y | head"), "other");
  equal(bashKind("node .build/tooling/cli.js"), "other");
  equal(bashKind(""), "other");
});

test("metrics transcript --time prints the table, --json prints the same numbers, and the counting stays without --time", async (t) => {
  const file = temporaryFile(t, agentRecord());
  const root = path.dirname(file);
  const report = measureTranscriptTime(file, { since: null, until: null });
  const text = await runToolingCli(["metrics", "transcript", "--input", file, "--time"], root);
  deepEqual(text, {
    kind: "WakeflowToolingText",
    schemaVersion: 1,
    status: "passed",
    text: renderTranscriptTime(report),
  });
  deepEqual(
    await runToolingCli(["metrics", "transcript", "--input", file, "--time", "--json"], root),
    report,
  );
  // 不带时区的时刻按 UTC 读，与计数的字符串比较一致。
  const zoneless = "2026-11-20T10:00:10";
  const clipped = (await runToolingCli(
    ["metrics", "transcript", "--input", file, "--time", "--json", "--since", zoneless],
    root,
  )) as { wallMs: number };
  equal(clipped.wallMs, 72_000);
  equal(
    ((await runToolingCli(["metrics", "transcript", "--input", file], root)) as { kind: string })
      .kind,
    "WakeflowSessionCallMetrics",
  );
  for (const args of [
    ["metrics", "transcript", "--input", file, "--json"],
    ["metrics", "transcript", "--input", file, "--time", "x"],
    ["metrics", "transcript", "--input", file, "--time", "--since", "not a time"],
    ["metrics", "transcript", "--time"],
  ]) {
    await rejects(runToolingCli(args, root), /Invalid command/u, args.join(" "));
  }
});

test("the one reader of host records reads lines across chunk boundaries, multi-byte characters included, and counts lines that are not one JSON object, a padded one included", (t) => {
  const entries = [
    { type: "user", timestamp: at(0), text: "中文与 emoji 🙂 跨块" },
    { type: "assistant", timestamp: at(1), text: "x".repeat(50) },
  ];
  const file = temporaryFile(t, [
    line(entries[0]),
    "",
    `${line(entries[1])}\r`,
    "42",
    "{not json",
    `﻿${line(entries[0])}`,
  ]);
  for (const chunk of [3, 7, 1 << 20]) {
    const seen: unknown[] = [];
    const read = forEachTranscriptEntry(file, (entry) => seen.push(entry), chunk);
    deepEqual(seen, entries, `chunk ${chunk}`);
    deepEqual(read, { lines: 5, unparsable: 3 }, `chunk ${chunk}`);
  }
});
