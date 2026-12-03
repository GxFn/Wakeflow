import { deepEqual, equal, throws } from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";

import { renderDeterministicJsonDocument } from "../../src/foundation/data/deterministic-json-document.js";
import { isWakeflowError } from "../../src/kernel/error.js";
import {
  createHostHookObservation,
  readHostHookObservationRecord,
  readHostHookObservations,
  scanHostHookObservations,
  writeHostHookObservation,
} from "../../src/kernel/hook-observations.js";
import { useDisposableDurability } from "../support/disposable-durability.js";
import {
  AT,
  ago,
  compact,
  DAY,
  fixture,
  hookEntries,
  hooksDirectory,
  observation,
  recordName,
} from "./hook-observations.fixture.js";

useDisposableDurability();

/**
 * 级别 1（组件）：hook 记录的读者容得下一个认不得的键（1.4.10，下一版才写的强度字段先让读者准备好）。更新途中
 * 新版观察器写下的记录可能多一个可选键：清单、按标识读回与逐条扫描都照常读出它（不计 unreadable 或 skipped，
 * 标识不变），同一条记录的重试仍是 current 而不是冲突。必有的键缺了、认得的键取值不合法，照旧读不出。
 * 反方向同一条路（1.4.11，open-items L35）：会话标题不再记，新记录没有 `sessionTitle` 键，此前写下、带着它的
 * 记录（标题或 null）照常读出。
 * 1.4.11 写下那个键（`effort`，只在 Stop 上，open-items H18）：取值往返、标识不随它变、文法不合即拒；没有它的旧记录
 * 读成 null。事件名也是同一条路：本构建不认识的事件名（后来的构建写的）不读、不计 skipped、不返回，照龄修剪；
 * 叶子位置上这样命名的目录照旧读不出。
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

test("推理强度（1.4.11，H18）：Stop 记录带 effort 往返，标识与不带它时相同；不合文法即 hook-effort；没有这个键的旧记录读成 null", async (t) => {
  const { root, path: workspace } = await fixture(t);
  const input = observation(workspace, AT(9), { event: "stop", effort: "xhigh" });
  const written = await writeHostHookObservation(root, input);
  equal(written.record.effort, "xhigh");
  equal(
    written.record.recordId,
    createHostHookObservation({ ...input, effort: null }).recordId,
    "the record id is derived from the known identity keys only",
  );
  const inventory = await readHostHookObservations(root, "claude-code");
  equal(inventory.records[0]?.effort, "xhigh");
  equal((await writeHostHookObservation(root, input)).disposition, "current");
  for (const effort of ["High", "x high", "-max", "a".repeat(33)]) {
    throws(
      () => createHostHookObservation({ ...input, effort }),
      (error: unknown) => isWakeflowError(error) && error.reason === "hook-effort",
      effort,
    );
  }
  // 1.4.10 写下的记录没有这个键：照常读出，强度为 null。
  const older = await writeHostHookObservation(root, observation(workspace, AT(10)));
  const file = path.join(workspace, older.resourceRef);
  const { effort: _effort, ...withoutEffort } = JSON.parse(readFileSync(file, "utf8")) as Record<
    string,
    unknown
  >;
  writeFileSync(file, renderDeterministicJsonDocument(withoutEffort));
  const reread = await readHostHookObservations(root, "claude-code");
  equal(reread.unreadable, 0);
  equal(reread.records.find((record) => record.recordId === older.record.recordId)?.effort, null);
});

test("认不出的事件名（1.4.11）：记录命名的文件不读、不计 skipped、不返回，按标识也读不到；照龄被修剪；这样命名的目录照旧读不出", async (t) => {
  const { root, path: workspace } = await fixture(t);
  const directory = hooksDirectory(workspace, "claude-code");
  const kept = await writeHostHookObservation(root, observation(workspace, ago(2 * DAY)));
  // 后来的构建写的新事件：形状是记录，事件名本构建不认识。
  const futureId = "0a0a0a0a-0a0a-4a0a-8a0a-0a0a0a0a0a0a";
  const day = compact(ago(DAY)).slice(0, 8);
  mkdirSync(path.join(directory, day), { recursive: true, mode: 0o700 });
  const future = `${day}/${compact(ago(DAY))}-post-model-switch-${futureId}.json`;
  writeFileSync(path.join(directory, future), "{}\n", { mode: 0o600 });
  const oldDay = compact(ago(40 * DAY)).slice(0, 8);
  mkdirSync(path.join(directory, oldDay), { recursive: true, mode: 0o700 });
  const expired = `${oldDay}/${compact(ago(40 * DAY))}-post-model-switch-${futureId}.json`;
  writeFileSync(path.join(directory, expired), "{}\n", { mode: 0o600 });

  const inventory = await readHostHookObservations(root, "claude-code");
  deepEqual(
    [inventory.records.map((record) => record.recordId), inventory.skipped, inventory.unreadable],
    [[kept.record.recordId], 0, 0],
  );
  const scanned: string[] = [];
  const scan = await scanHostHookObservations(root, "claude-code", {}, (record) =>
    scanned.push(record.recordId),
  );
  deepEqual([scanned, scan.skipped, scan.unreadable], [[kept.record.recordId], 0, 0]);
  equal(await readHostHookObservationRecord(root, "claude-code", futureId), null);

  // 一条新记录落地：截止基准是 2 天前的 kept，40 天前的那个文件过期被删；1 天前的留着。
  const latest = await writeHostHookObservation(root, observation(workspace, ago(0)));
  equal(latest.disposition, "created");
  deepEqual(hookEntries(directory), [future, recordName(kept), recordName(latest)].sort());

  // 叶子位置上这样命名的目录不是后来的构建写的：照旧算读不出。
  mkdirSync(
    path.join(
      directory,
      day,
      `${compact(ago(DAY))}-post-model-switch-${kept.record.recordId}.json`,
    ),
    {
      mode: 0o700,
    },
  );
  const withDirectory = await readHostHookObservations(root, "claude-code");
  deepEqual([withDirectory.skipped, withDirectory.unreadable], [1, 1]);
});
