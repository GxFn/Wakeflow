import { deepEqual, equal } from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { type TestContext, test } from "node:test";
import fc from "fast-check";

import { clearedSessionRecordKey } from "../../src/application/observation/cleared-session-link.js";
import { renderDeterministicJsonDocument } from "../../src/foundation/data/deterministic-json-document.js";
import { RootedDirectory } from "../../src/foundation/filesystem/rooted-directory.js";
import type { UtcInstant } from "../../src/foundation/time/utc-instant.js";
import {
  createHostHookObservation,
  HOST_HOOK_EVENTS,
  type HostHookObservation,
  readHostHookObservationRecord,
  readHostHookObservations,
  scanHostHookObservations,
  writeHostHookObservation,
} from "../../src/kernel/hook-observations.js";
import { useDisposableDurability } from "../support/disposable-durability.js";
import { assertProperty } from "../support/property.js";
import { disposableRoot } from "../support/temp-root.js";
import { compact, hooksDirectory, observation } from "./hook-observations.fixture.js";

useDisposableDurability();

/**
 * 级别 1（组件，一次性根）：hook 记录向前兼容与次序的性质（1.4.12 T0a，调研 s8 #5、#6）。同目录的
 * `hook-observations-forward.test.ts` 各钉一个写下的例子；这里生成：任意多个认不得的键（取值是任意 JSON）、任意
 * 合文法而本构建不认识的事件名（放在日目录、分片或平铺的位置，字节任意或照抄一条真记录），以及挤在同一毫秒、跨过
 * 日界的多条记录。每次一个新根，一次新写入约 20 毫秒、一次读约 5 毫秒（量过），门里的次数因此很少；要紧的形状
 * （`__proto__` 键、40 个字符的键、照抄真记录的 `session-start-`）写成固定的例子，不靠种子。
 */

const HOST = "claude-code";
const instant = (milliseconds: number) => new Date(milliseconds).toISOString() as UtcInstant;
const anyInstant = fc
  .integer({ min: Date.UTC(2000, 0, 1), max: Date.UTC(2099, 11, 31, 23, 59, 59, 999) })
  .map(instant);
const KNOWN_KEYS = new Set([
  ...Object.keys(createHostHookObservation(observation("/w", instant(0)))),
]);
// 缺省的规模下正则只生成十来个字符的键，而后加的可选键往往更长（`artifactManifestDigest`）：长键单列一支。
const keyTail = (minLength: number, maxLength: number) =>
  fc.string({
    unit: fc.constantFrom(..."abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789"),
    minLength,
    maxLength,
  });
const futureKeys = fc.dictionary(
  fc.oneof(
    fc
      .tuple(
        fc.constantFrom(..."abcdefghijklmnopqrstuvwxyz"),
        fc.oneof(keyTail(0, 12), keyTail(13, 40)),
      )
      .map(([first, rest]) => `${first}${rest}`)
      .filter((key) => !KNOWN_KEYS.has(key)),
    fc.constantFrom(
      "__proto__",
      "constructor",
      "toString",
      "sessionTitle",
      "artifactManifestDigestV2",
    ),
  ),
  fc.jsonValue({ maxDepth: 2 }),
  { minKeys: 1, maxKeys: 4 },
);
const recordInput = fc.record({
  event: fc.constantFrom(...HOST_HOOK_EVENTS),
  recordedAt: anyInstant,
  turnId: fc.option(fc.stringMatching(/^[A-Za-z0-9._:-]{1,16}$/u), { nil: null }),
  permissionMode: fc.constantFrom(null, "auto", "default"),
  effort: fc.constantFrom(null, "high"),
});
const FIXED_INPUT = {
  event: "session-start",
  recordedAt: instant(Date.UTC(2026, 11, 7, 9, 0, 0)),
  turnId: null,
  permissionMode: null,
  effort: null,
} as const;

async function withRoot<T>(
  base: string,
  run: (root: RootedDirectory, workspace: string) => Promise<T>,
) {
  const workspace = mkdtempSync(path.join(base, "run-"));
  const root = await RootedDirectory.open(workspace);
  try {
    return await run(root, workspace);
  } finally {
    await root.close();
  }
}

/** 读者看得到的一切：清单（含各种计数）、按标识读回的记录、逐条扫描。 */
async function view(root: RootedDirectory, ids: readonly string[]) {
  const scanned: string[] = [];
  const scan = await scanHostHookObservations(root, HOST, {}, (record) =>
    scanned.push(record.recordId),
  );
  const byId = await Promise.all(
    ids.map(async (id) => (await readHostHookObservationRecord(root, HOST, id))?.record ?? null),
  );
  return {
    inventory: await readHostHookObservations(root, HOST),
    byId,
    scanned: scanned.sort(),
    scan,
  };
}

test("认不得的键：任意个、任意取值，三种读法读出的与没有它们时相同，重写仍是 current；时刻的紧凑形保持先后", async (t) => {
  const base = disposableRoot(t, "wakeflow-hook-keys-");
  const property = fc.asyncProperty(recordInput, futureKeys, async (fields, keys) =>
    withRoot(base, async (root, workspace) => {
      const input = observation(workspace, fields.recordedAt, fields);
      const written = await writeHostHookObservation(root, input);
      const before = await view(root, [written.record.recordId]);
      const file = path.join(workspace, written.resourceRef);
      const parsed = JSON.parse(readFileSync(file, "utf8")) as Record<string, unknown>;
      writeFileSync(file, renderDeterministicJsonDocument({ ...parsed, ...keys }));
      deepEqual(await view(root, [written.record.recordId]), before);
      equal((await writeHostHookObservation(root, input)).disposition, "current");
      const since = (at: UtcInstant) => readHostHookObservations(root, HOST, { since: at });
      equal((await since(fields.recordedAt)).records.length, 1);
      equal((await since(instant(Date.parse(fields.recordedAt) + 1))).records.length, 0);
    }),
  );
  await assertProperty(t, "hook-record-future-keys", property, 14, [
    // 自有的 `__proto__`（对象展开照样定义它）与一个 40 个字符的键。
    [FIXED_INPUT, JSON.parse('{"__proto__":{"a":1}}') as Record<string, fc.JsonValue>],
    [FIXED_INPUT, { ["futureKey".padEnd(40, "X")]: "x" }],
  ]);
});

// 任意合文法的名字，或在认得的事件名后面接一段（`stop-failure` 一类，与认得的名字共用前缀）。
const unknownEvent = fc
  .oneof(
    fc.stringMatching(/^[a-z][a-z0-9-]{0,31}$/u),
    fc
      .tuple(fc.constantFrom(...HOST_HOOK_EVENTS), fc.stringMatching(/^[a-z0-9-]{0,12}$/u))
      .map(([event, tail]) => `${event}-${tail}`),
  )
  .filter((event) => !(HOST_HOOK_EVENTS as readonly string[]).includes(event));
const stray = fc.record({
  event: unknownEvent,
  recordedAt: anyInstant,
  place: fc.constantFrom("day", "shard", "flat"),
  reuse: fc.boolean(),
  bytes: fc.option(fc.uint8Array({ maxLength: 64 }), { nil: null }),
});

test("认不得的事件名：任意合文法的名字、任意位置与字节，读者看到的不变，按它的标识读不到", async (t) => {
  const base = disposableRoot(t, "wakeflow-hook-events-");
  const fresh = "0b0b0b0b-0b0b-4b0b-8b0b-0b0b0b0b0b0b";
  const property = fc.asyncProperty(
    fc.array(recordInput, { minLength: 1, maxLength: 2 }),
    fc.array(stray, { minLength: 1, maxLength: 4 }),
    async (inputs, strays) =>
      withRoot(base, async (root, workspace) => {
        const written: HostHookObservation[] = [];
        for (const fields of inputs) {
          const input = observation(workspace, fields.recordedAt, fields);
          written.push((await writeHostHookObservation(root, input)).record);
        }
        const ids = [...written.map((record) => record.recordId), fresh];
        const before = await view(root, ids);
        const directory = hooksDirectory(workspace, HOST);
        for (const [index, entry] of strays.entries()) {
          const real = written[index % written.length] as HostHookObservation;
          const id = entry.reuse ? real.recordId : fresh;
          const name = `${compact(entry.recordedAt)}-${entry.event}-${id}.json`;
          const day = name.slice(0, 8);
          const folder = { day: [day], shard: [day, id.slice(0, 2)], flat: [] }[entry.place];
          mkdirSync(path.join(directory, ...folder), { recursive: true, mode: 0o700 });
          const content =
            entry.bytes ?? renderDeterministicJsonDocument({ ...real, event: entry.event });
          writeFileSync(path.join(directory, ...folder, name), content, { mode: 0o600 });
        }
        deepEqual(await view(root, ids), before);
      }),
  );
  await assertProperty(t, "hook-record-unknown-events", property, 11, [
    [
      [FIXED_INPUT],
      (["day", "flat"] as const).map((place) => ({
        event: "session-start-",
        recordedAt: FIXED_INPUT.recordedAt,
        place,
        reuse: true,
        bytes: null,
      })),
    ],
  ]);
});

const AROUND_MIDNIGHT = [
  "2026-12-06T23:59:59.999Z",
  "2026-12-07T00:00:00.000Z",
  "2026-12-07T00:00:00.001Z",
  "2026-12-07T00:00:01.000Z",
] as const;
const crowded = fc.record({
  event: fc.constantFrom(...HOST_HOOK_EVENTS),
  at: fc.constantFrom(...AROUND_MIDNIGHT),
  sessionId: fc.constantFrom("0d1e2f30-1111-4222-8333-444455556666", "a-session"),
  turnId: fc.constantFrom(null, "1", "2"),
});

test("挤在同一毫秒、跨过日界的记录：清单的先后 = 记录键的码元序 = 文件名的码元序；有上限时取最早的那几条", async (t: TestContext) => {
  const base = disposableRoot(t, "wakeflow-hook-order-");
  const property = fc.asyncProperty(
    fc.array(crowded, { minLength: 2, maxLength: 6 }),
    fc.nat(),
    async (inputs, cut) =>
      withRoot(base, async (root, workspace) => {
        const names = new Map<string, HostHookObservation>();
        for (const { at, ...fields } of inputs) {
          const input = observation(workspace, at as UtcInstant, fields);
          const receipt = await writeHostHookObservation(root, input);
          names.set(path.basename(receipt.resourceRef), receipt.record);
        }
        const codeUnits = (left: string, right: string) =>
          left < right ? -1 : left > right ? 1 : 0;
        const byName = [...names.keys()].sort(codeUnits).map((name) => names.get(name)?.recordId);
        const byKey = [...names.values()]
          .sort((left, right) =>
            codeUnits(clearedSessionRecordKey(left), clearedSessionRecordKey(right)),
          )
          .map((record) => record.recordId);
        const inventory = (await readHostHookObservations(root, HOST)).records.map(
          (record) => record.recordId,
        );
        deepEqual([inventory, byKey], [byName, byName]);
        const limit = 1 + (cut % inventory.length);
        const bounded = await readHostHookObservations(root, HOST, { limit });
        deepEqual(
          [bounded.records.map((record) => record.recordId), bounded.complete],
          [inventory.slice(0, limit), limit === inventory.length],
        );
      }),
  );
  await assertProperty(t, "hook-record-order", property, 8);
});
