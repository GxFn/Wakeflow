/**
 * 级别 4（维护者工具；在本进程里跑，读已提交 Claude Code 制品的运行时，不起子进程；写出一万六千多个记录文件，
 * 所以带负载标签、文件带 `.load` 后缀）：`wf live check` 的落地规则从这一轮读 hook 记录的起点读（open-items D22，
 * 1.4.12 工具道）。
 *
 * 一个工作区里，开始标记之前一天更早的记录多过内核读取上限，这一轮自己的记录只有几条：落地规则从这一轮的记录
 * 判断（服务端的读法落地、助手的读法与它一致）。更早的记录都是提示记录，所以两种读法（全部记录、全部提示记录）
 * 少了起点都超过上限，哪一处漏传起点这个用例都不过。投递、落地记录与结局经投递夹具的真实切片与真实观察器写下；
 * 更早的记录是量，按 `tests/capabilities/delivery/service.test.ts` 的先例由内核的记录构造器生成、按内核写下的字节
 * 写出（逐条经观察器写一万六千条要多花几倍时间，测的也不是写入方），位置是写入方现在的布局：它们那一天的目录
 * （`partitionedHostHookRef`；先例写的是最早的平铺布局，读者三种都读，这里用现在写的那一种）。读取范围只按文件名
 * 与日目录剪掉更早的记录，所以这些文件在用例里只写不读。
 */
import { deepEqual, equal, ok } from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { parseSha256Digest } from "../../../src/foundation/crypto/sha256.js";
import { renderDeterministicJsonDocument } from "../../../src/foundation/data/deterministic-json-document.js";
import { parseJsonValue } from "../../../src/foundation/data/json-value.js";
import { parseUtcInstant } from "../../../src/foundation/time/utc-instant.js";
import { partitionedHostHookRef } from "../../../src/kernel/hook-observation-directory.js";
import {
  createHostHookObservation,
  HOST_HOOK_RECORDS_MAXIMUM,
} from "../../../src/kernel/hook-observations.js";
import { readCheckFacts, rowScope, segmentsOf } from "../../../tooling/live/round-facts.js";
import { liveRunDirectory, readLiveMarkers } from "../../../tooling/live/round-mark.js";
import { evaluateAssertion } from "../../../tooling/live/round-predicates.js";
import { loadRoundRuntime } from "../../../tooling/live/round-runtime.js";
import type { LiveRound } from "../../../tooling/live/round-vocabulary.js";
import { readHostHooks } from "../../../tooling/metrics/workspace-census.js";
import {
  cleanupDeliveryWorkspaceFixture,
  createDeliveryWorkspaceFixture,
  deliverFixtureTarget,
} from "../../governance/delivery/delivery-workspace.fixture.js";
import { useDisposableDurability } from "../../support/disposable-durability.js";
import { loadSensitive } from "../../support/load-sensitive.js";
import { disposableRoot } from "../../support/temp-root.js";

useDisposableDurability();

const ARTIFACT = path.join(process.cwd(), "plugins/claude-code-wakeflow");
/** 开始标记：投递夹具的 Demand 在它之后开始、投递在它之后落地；读的起点是它之前一天。 */
const BEGIN = "2026-08-29T00:00:00.000Z";
const SINCE = "2026-08-28T00:00:00.000Z";
/** 更早的记录：起点之前三天那一天。 */
const EARLIER_AT = "2026-08-25T12:00:00.000Z";
const ROW = "range.delivery-lands";

test("records older than a day before the begin marker exceed the reader cap while the round's own are few: the landing rule answers from the round's records", {
  timeout: 120_000,
}, async (t) => {
  if (
    loadSensitive(
      t,
      "writes more than sixteen thousand hook record files into one day directory before the round check prunes them by day",
    )
  ) {
    return;
  }
  const fixture = await createDeliveryWorkspaceFixture();
  t.after(() => cleanupDeliveryWorkspaceFixture(fixture));
  await deliverFixtureTarget(fixture);

  // 上限加一条更早的提示记录，在另一个会话里：两种读法（全部记录、全部提示记录）不给起点时都超过上限。
  const earlierDigest = parseSha256Digest(`sha256:${"e".repeat(64)}`);
  for (let index = 0; index < HOST_HOOK_RECORDS_MAXIMUM + 1; index += 1) {
    const record = createHostHookObservation({
      hostId: "codex",
      event: "user-prompt-submit",
      sessionId: "codex-host-thread:earlier-work",
      cwd: fixture.route.windowPath,
      recordedAt: parseUtcInstant(EARLIER_AT),
      turnId: `earlier-${index}`,
      promptDigest: earlierDigest,
    });
    const file = path.join(
      fixture.workspacePath,
      partitionedHostHookRef(
        "codex",
        `20260825T120000000Z-user-prompt-submit-${record.recordId}.json`,
      ),
    );
    if (index === 0) mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
    writeFileSync(file, renderDeterministicJsonDocument(parseJsonValue(record)), { mode: 0o600 });
  }

  const repository = disposableRoot(t, "wakeflow-live-range-");
  const directoryOfRun = liveRunDirectory(repository, "range-run");
  mkdirSync(directoryOfRun, { recursive: true });
  writeFileSync(
    path.join(directoryOfRun, "markers.jsonl"),
    [
      { mark: "begin", at: BEGIN, round: "walk-1.4.11", slots: {} },
      { mark: "row", at: "2026-08-29T00:00:01.000Z", row: ROW },
      { mark: "end", at: "2026-09-02T00:00:00.000Z" },
    ]
      .map(
        (marker) =>
          `${JSON.stringify({ kind: "WakeflowLiveMarker", schemaVersion: 1, ...marker })}\n`,
      )
      .join(""),
  );
  const round: LiveRound = {
    id: "walk-1.4.11",
    title: "test",
    transport: "any",
    slots: {},
    rows: [
      {
        id: ROW,
        title: ROW,
        class: 1,
        setup: "test",
        demand: { run: 1 },
        assert: [
          { kind: "landing", delivery: 1, server: "landed", disagreement: null },
          { kind: "landing", delivery: 1, server: "not-landed" },
        ],
      },
    ],
  };

  const runtime = await loadRoundRuntime(ARTIFACT);
  const root = await runtime.archive.openRoot(fixture.workspacePath, "$workspace");
  try {
    const markers = readLiveMarkers(directoryOfRun);
    const facts = await readCheckFacts(
      runtime,
      fixture.workspacePath,
      round,
      markers,
      Date.parse("2026-09-02T01:00:00.000Z"),
      root,
    );
    const marked = segmentsOf(facts).get(ROW);
    ok(marked !== undefined);
    const scope = rowScope(facts, round.rows[0] as LiveRound["rows"][number], marked);
    const outcomes = [];
    for (const assertion of round.rows[0]?.assert ?? []) {
      outcomes.push(await evaluateAssertion(scope, assertion));
    }
    deepEqual(
      outcomes.map((entry) => entry.verdict),
      ["passed", "failed"],
      JSON.stringify(outcomes),
    );

    // 起点之后只有这一轮的几条记录，两种读法都读全了。不给起点的读法（普查）这里不再读一遍：它要把上限那么多
    // 个文件读两遍，在开发机上独自约九十秒；没有这次改动时落地规则走的正是它，两条都答"未观察"（工具道的交回里
    // 撤掉改动跑过一次）。
    const inRange = await readHostHooks(runtime.archive, root, "codex", SINCE);
    equal(inRange.complete && inRange.promptComplete, true);
    equal(inRange.unreadable + inRange.promptUnreadable, 0);
    ok(inRange.records.length < 10, `${inRange.records.length} records in the range`);
  } finally {
    await root.close();
  }
});
