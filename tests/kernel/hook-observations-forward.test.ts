import { deepEqual, equal } from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";

import { renderDeterministicJsonDocument } from "../../src/foundation/data/deterministic-json-document.js";
import {
  readHostHookObservationRecord,
  readHostHookObservations,
  scanHostHookObservations,
  writeHostHookObservation,
} from "../../src/kernel/hook-observations.js";
import { useDisposableDurability } from "../support/disposable-durability.js";
import { AT, fixture, observation } from "./hook-observations.fixture.js";

useDisposableDurability();

/**
 * 级别 1（组件）：hook 记录的读者容得下一个认不得的键（1.4.10，下一版才写的强度字段先让读者准备好）。更新途中
 * 新版观察器写下的记录可能多一个可选键：清单、按标识读回与逐条扫描都照常读出它（不计 unreadable 或 skipped，
 * 标识不变），同一条记录的重试仍是 current 而不是冲突。必有的键缺了、认得的键取值不合法，照旧读不出。
 * 反方向同一条路（1.4.11，open-items L35）：会话标题不再记，新记录没有 `sessionTitle` 键，此前写下、带着它的
 * 记录（标题或 null）照常读出。
 */

/** 给磁盘上的这条记录加一个键，仍按确定性 JSON 写回（新版观察器会这样写）。 */
function addKey(file: string, key: string, value: unknown): void {
  const parsed = JSON.parse(readFileSync(file, "utf8")) as Record<string, unknown>;
  writeFileSync(file, renderDeterministicJsonDocument({ ...parsed, [key]: value }));
}

test("多一个认不得的键：清单、按标识读回、逐条扫描都读出它，标识不变；同一条记录的重试是 current", async (t) => {
  const { root, path: workspace } = await fixture(t);
  const input = observation(workspace, AT(5), { event: "stop", permissionMode: "auto" });
  const written = await writeHostHookObservation(root, input);
  addKey(path.join(workspace, written.resourceRef), "effortLevel", "high");

  const inventory = await readHostHookObservations(root, "claude-code");
  deepEqual(
    [inventory.records.map((record) => record.recordId), inventory.unreadable, inventory.skipped],
    [[written.record.recordId], 0, 0],
  );
  equal(inventory.records[0]?.permissionMode, "auto");
  equal(
    (await readHostHookObservationRecord(root, "claude-code", written.record.recordId))?.record
      .recordId,
    written.record.recordId,
  );
  const scanned: string[] = [];
  const scan = await scanHostHookObservations(root, "claude-code", {}, (record) =>
    scanned.push(record.recordId),
  );
  deepEqual([scanned, scan.skipped], [[written.record.recordId], 0]);
  equal((await writeHostHookObservation(root, input)).disposition, "current");
});

test("会话标题不再记（L35）：新记录不带 sessionTitle 键；此前写下、带着它的记录（标题或 null）照常读出，标识不变，重试仍是 current", async (t) => {
  const { root, path: workspace } = await fixture(t);
  const prompt = observation(workspace, AT(8), {
    event: "user-prompt-submit",
    permissionMode: "default",
  });
  const start = observation(workspace, AT(8), { event: "session-start" });
  const named = await writeHostHookObservation(root, prompt);
  const unnamed = await writeHostHookObservation(root, start);
  for (const written of [named, unnamed]) {
    const document = readFileSync(path.join(workspace, written.resourceRef), "utf8");
    equal("sessionTitle" in JSON.parse(document), false, "a new record carries no sessionTitle");
  }
  // 此前的观察器每条记录都写这个键：会话有名字时是标题，没有时是 null。
  addKey(path.join(workspace, named.resourceRef), "sessionTitle", "Alembic · 实现");
  addKey(path.join(workspace, unnamed.resourceRef), "sessionTitle", null);

  const inventory = await readHostHookObservations(root, "claude-code");
  deepEqual(
    [inventory.records.map((record) => record.recordId).sort(), inventory.unreadable],
    [[named.record.recordId, unnamed.record.recordId].sort(), 0],
  );
  equal(inventory.skipped, 0);
  equal(
    inventory.records.find((record) => record.recordId === named.record.recordId)?.permissionMode,
    "default",
  );
  equal(JSON.stringify(inventory.records).includes("sessionTitle"), false);
  equal((await writeHostHookObservation(root, prompt)).disposition, "current");
  equal((await writeHostHookObservation(root, start)).disposition, "current");
});

test("必有的键缺了、认得的键取值不合法：照旧读不出", async (t) => {
  const { root, path: workspace } = await fixture(t);
  const missing = await writeHostHookObservation(root, observation(workspace, AT(6)));
  const missingFile = path.join(workspace, missing.resourceRef);
  const parsed = JSON.parse(readFileSync(missingFile, "utf8")) as Record<string, unknown>;
  const { cwd: _cwd, ...withoutCwd } = parsed;
  writeFileSync(missingFile, renderDeterministicJsonDocument({ ...withoutCwd, extra: true }));
  const invalid = await writeHostHookObservation(
    root,
    observation(workspace, AT(7), { event: "stop", permissionMode: "auto" }),
  );
  addKey(path.join(workspace, invalid.resourceRef), "permissionMode", "not a mode!");
  const inventory = await readHostHookObservations(root, "claude-code");
  deepEqual([inventory.records.length, inventory.unreadable], [0, 2]);
});
