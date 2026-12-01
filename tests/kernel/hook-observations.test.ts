import { deepEqual, equal, notEqual, rejects, throws } from "node:assert/strict";
import {
  chmodSync,
  existsSync,
  linkSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  statSync,
  symlinkSync,
  unlinkSync,
  utimesSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { parseSha256Digest } from "../../src/foundation/crypto/sha256.js";
import { parseDurableAtomicFileStageFileName } from "../../src/foundation/filesystem/durable-atomic-file-stage-address.js";
import { RootedDirectory } from "../../src/foundation/filesystem/rooted-directory.js";
import { OperationAbortedError } from "../../src/foundation/node/abort-signal.js";
import type { UtcInstant } from "../../src/foundation/time/utc-instant.js";
import { isWakeflowError } from "../../src/kernel/error.js";
import {
  createHostHookObservation,
  HOST_HOOK_ABANDONED_STAGE_MILLISECONDS,
  HOST_HOOK_RECORDS_MAXIMUM,
  HOST_HOOK_RETENTION_MILLISECONDS,
  readHostHookObservationRecord,
  readHostHookObservations,
  readHostHookObservationsInterleaved,
  writeHostHookObservation,
} from "../../src/kernel/hook-observations.js";
import { useDisposableDurability } from "../support/disposable-durability.js";
import {
  AT,
  ago,
  DAY,
  fixture,
  hookEntries,
  hooksDirectory,
  NOW,
  observation,
  recordName,
  SESSION,
} from "./hook-observations.fixture.js";

useDisposableDurability();

test("hook 观察记录：确定性标识、私有文件、按事件与会话有界读取", async (t) => {
  const { root, path: workspace } = await fixture(t);
  const start = await writeHostHookObservation(root, {
    hostId: "claude-code",
    event: "session-start",
    sessionId: SESSION,
    cwd: `${workspace}/product`,
    recordedAt: AT(0),
  });
  equal(start.disposition, "created");
  equal(start.record.recordId, createHostHookObservation({ ...start.record }).recordId);
  const again = await writeHostHookObservation(root, {
    hostId: "claude-code",
    event: "session-start",
    sessionId: SESSION,
    cwd: `${workspace}/product`,
    recordedAt: AT(0),
  });
  equal(again.disposition, "current");
  await writeHostHookObservation(root, {
    hostId: "claude-code",
    event: "stop",
    sessionId: SESSION,
    cwd: `${workspace}/product`,
    recordedAt: AT(5),
    turnId: "turn-1",
    lastAssistantMessageDigest: parseSha256Digest(`sha256:${"a".repeat(64)}`, "$fixture"),
  });
  await writeHostHookObservation(root, {
    hostId: "claude-code",
    event: "session-start",
    sessionId: "other-session",
    cwd: `${workspace}/design`,
    recordedAt: AT(9),
  });
  const directory = path.join(
    workspace,
    ".wakeflow-local/runtime/hosts/claude-code/observations/hooks",
  );
  equal(statSync(directory).mode & 0o777, 0o700);
  for (const name of readdirSync(directory, { recursive: true }) as string[]) {
    const node = lstatSync(path.join(directory, name));
    equal(node.mode & 0o777, node.isDirectory() ? 0o700 : 0o600);
  }
  writeFileSync(path.join(directory, "20260904T120010000Z-stop-not-a-uuid.json"), "{}\n");
  writeFileSync(path.join(directory, "stray.txt"), "x\n");

  const all = await readHostHookObservations(root, "claude-code");
  deepEqual(
    all.records.map((record) => [record.event, record.sessionId]),
    [
      ["session-start", SESSION],
      ["stop", SESSION],
      ["session-start", "other-session"],
    ],
  );
  equal(all.skipped, 2);
  const starts = await readHostHookObservations(root, "claude-code", {
    event: "session-start",
    sessionId: SESSION,
  });
  equal(starts.records.length, 1);
  equal(starts.records[0]?.cwd, `${workspace}/product`);
  // 被过滤掉的记录不算 skipped：计数只反映证据通道里读不出来的条目。
  equal(starts.skipped, 2);
  const late = await readHostHookObservations(root, "claude-code", { since: AT(5) });
  deepEqual(
    late.records.map((record) => record.event),
    ["stop", "session-start"],
  );
  equal(late.skipped, 2);
  const limited = await readHostHookObservations(root, "claude-code", { limit: 1 });
  equal(limited.records.length, 1);
  const codex = await readHostHookObservations(root, "codex");
  deepEqual(codex, { records: [], skipped: 0, unreadable: 0, stageResidue: 0, complete: true });
});

test("hook 观察记录拒绝越界输入与同名不同内容", async (t) => {
  const { root, path: workspace } = await fixture(t);
  for (const [patch, reason] of [
    [{ sessionId: "has space" }, "hook-identifier"],
    [{ cwd: "relative/path" }, "hook-cwd"],
    [{ event: "unknown" }, "hook-event"],
    [{ hostId: "vim" }, "host-id"],
  ] as const) {
    throws(
      () =>
        createHostHookObservation({
          hostId: "codex",
          event: "stop",
          sessionId: SESSION,
          cwd: `${workspace}`,
          recordedAt: AT(0),
          ...(patch as object),
        }),
      (error: unknown) => isWakeflowError(error) && error.reason === reason,
    );
  }
  const written = await writeHostHookObservation(root, {
    hostId: "codex",
    event: "session-start",
    sessionId: SESSION,
    cwd: workspace,
    recordedAt: AT(0),
  });
  const file = path.join(workspace, written.resourceRef);
  writeFileSync(file, '{\n  "tampered": true\n}\n');
  await rejects(
    writeHostHookObservation(root, {
      hostId: "codex",
      event: "session-start",
      sessionId: SESSION,
      cwd: workspace,
      recordedAt: AT(0),
    }),
    (error: unknown) =>
      isWakeflowError(error) &&
      error.code === "precondition-failed" &&
      error.reason === "observation-conflict",
  );
  const inventory = await readHostHookObservations(root, "codex");
  equal(inventory.records.length, 0);
  equal(inventory.skipped, 1);
});

// ---- §13.97 D7：毫秒精度、按龄修剪、列举后消失 ----------------------------------------

const OLD_UUID = "0f0f0f0f-0f0f-4f0f-8f0f-0f0f0f0f0f0f";
const OLD_UUID_OTHER = "0e0e0e0e-0e0e-4e0e-8e0e-0e0e0e0e0e0e";

test("hook 观察记录要求 recordedAt 恰好 3 位小数秒：其他精度写得进去却永远读不出（D7a）", async (t) => {
  const { root, path: workspace } = await fixture(t);
  for (const recordedAt of [
    "2026-09-18T12:00:00Z",
    "2026-09-18T12:00:00.1Z",
    "2026-09-18T12:00:00.12Z",
    "2026-09-18T12:00:00.000000Z",
    "2026-09-18T12:00:00.123456789Z",
  ] as UtcInstant[]) {
    throws(
      () => createHostHookObservation(observation(workspace, recordedAt)),
      (error: unknown) =>
        isWakeflowError(error) &&
        error.code === "invalid-request" &&
        error.reason === "hook-instant-precision",
    );
  }
  equal(
    createHostHookObservation(observation(workspace, "2026-09-18T12:00:00.000Z" as UtcInstant))
      .recordedAt,
    "2026-09-18T12:00:00.000Z",
  );
  equal(HOST_HOOK_RETENTION_MILLISECONDS, 30 * DAY);
  // D7c：读取上限与目录列举上限是同一个内核常量，端点与观察域按它读取，不各自写字面量。
  equal(HOST_HOOK_RECORDS_MAXIMUM, 16384);
  await rejects(
    readHostHookObservations(root, "claude-code", {
      limit: HOST_HOOK_RECORDS_MAXIMUM + 1,
    }),
    (error: unknown) => isWakeflowError(error) && error.reason === "hook-limit",
  );
  deepEqual(
    await readHostHookObservations(root, "claude-code", {
      limit: HOST_HOOK_RECORDS_MAXIMUM,
    }),
    { records: [], skipped: 0, unreadable: 0, stageResidue: 0, complete: true },
  );
  // 中止不被当作"读不出"吞掉。
  await rejects(
    readHostHookObservations(root, "claude-code", {}, { signal: AbortSignal.abort() }),
    OperationAbortedError,
  );
});

test("新记录落地后只按龄修剪同一宿主目录：早于 30 天的记录文件被 unlink，边界与更新的保留，无法识别的条目与其他宿主不动（D7b）", async (t) => {
  const { root, path: workspace } = await fixture(t);
  const directory = hooksDirectory(workspace, "claude-code");
  // 按时间倒序写三条：每条落地时目录里最新的"另一条记录"都比它自己更旧，截止基准因此比它更早，
  // 三次写入一条都修剪不掉。第一条落地时目录里没有别的记录命名条目，直接不修剪。
  const stale = await writeHostHookObservation(root, observation(workspace, ago(31 * DAY)));
  const boundary = await writeHostHookObservation(
    root,
    observation(workspace, ago(HOST_HOOK_RETENTION_MILLISECONDS)),
  );
  const young = await writeHostHookObservation(root, observation(workspace, ago(29 * DAY)));
  // 符合记录命名但内容不可用的旧文件：修剪只看名字，照样 unlink。
  const staleGarbage = `20200101T000000000Z-session-end-${OLD_UUID}.json`;
  writeFileSync(path.join(directory, staleGarbage), "garbage\n", { mode: 0o600 });
  // 无法识别的条目留给 verify 的门：非记录命名的文件、记录命名的目录。
  writeFileSync(path.join(directory, "stray.txt"), "x\n", { mode: 0o600 });
  const staleDirectory = `20200101T000000000Z-stop-${OLD_UUID}.json`;
  mkdirSync(path.join(directory, staleDirectory));
  // 另一宿主目录里的旧记录不在本次修剪范围内。
  const codexDirectory = hooksDirectory(workspace, "codex");
  mkdirSync(codexDirectory, { recursive: true, mode: 0o700 });
  writeFileSync(path.join(codexDirectory, staleGarbage), "garbage\n", { mode: 0o600 });
  deepEqual(
    hookEntries(directory).sort(),
    [
      staleGarbage,
      staleDirectory,
      recordName(stale),
      recordName(boundary),
      recordName(young),
      "stray.txt",
    ].sort(),
  );

  // 截止基准取"目录里除本条之外最新的记录"与本条 recordedAt 的较小者：此刻最新的另一条是
  // 29 天前的 young，所以基准是 29 天前而不是"现在"，31 天前的 stale 这一轮还留着。
  const settled = await writeHostHookObservation(root, observation(workspace, ago(1)));
  equal(settled.disposition, "created");
  equal(hookEntries(directory).includes(recordName(stale)), true);
  equal(hookEntries(directory).includes(staleGarbage), false);

  // 现在目录里最新的另一条是 1 毫秒前的 settled：基准回到"现在"，30 天以前的才被修剪。
  const latest = await writeHostHookObservation(root, observation(workspace, ago(0)));
  equal(latest.disposition, "created");
  deepEqual(
    hookEntries(directory).sort(),
    [
      staleDirectory,
      recordName(boundary),
      recordName(young),
      recordName(settled),
      recordName(latest),
      "stray.txt",
    ].sort(),
  );
  deepEqual(readdirSync(codexDirectory), [staleGarbage]);

  const inventory = await readHostHookObservations(root, "claude-code");
  deepEqual(
    inventory.records.map((record) => record.recordId),
    [
      boundary.record.recordId,
      young.record.recordId,
      settled.record.recordId,
      latest.record.recordId,
    ],
  );
  // stray.txt 与记录命名的目录读不出，仍计 skipped；被修剪的不计。
  equal(inventory.skipped, 2);
  // 幂等重写没有新证据落地：整条修剪路径跳过，必然过期的记录命名文件要等下一次 created 才消失。
  const expired = `20200101T000000000Z-session-end-${OLD_UUID_OTHER}.json`;
  writeFileSync(path.join(directory, expired), "garbage\n", { mode: 0o600 });
  const again = await writeHostHookObservation(root, observation(workspace, ago(0)));
  equal(again.disposition, "current");
  equal(hookEntries(directory).includes(expired), true);
  const next = await writeHostHookObservation(
    root,
    observation(workspace, ago(0), { event: "session-end" }),
  );
  equal(next.disposition, "created");
  equal(hookEntries(directory).includes(expired), false);
  equal(hookEntries(directory).length, 7);
});

test("宿主时钟跳到未来时一次写入删不掉别的证据：截止基准被目录里已有的记录钳住（D7b）", async (t) => {
  const { root, path: workspace } = await fixture(t);
  const directory = hooksDirectory(workspace, "claude-code");
  const first = await writeHostHookObservation(root, observation(workspace, ago(2 * DAY)));
  const second = await writeHostHookObservation(root, observation(workspace, ago(DAY)));
  // 时钟跳变的宿主交回一条一年后的记录：不钳住基准的话截止线会落到 335 天之后，两条近期记录
  // 会被一次写入连根删掉，远远越过 D7b 的 30 天损失边界。
  const skewed = await writeHostHookObservation(
    root,
    observation(workspace, new Date(NOW + 365 * DAY).toISOString() as UtcInstant, {
      event: "session-end",
    }),
  );
  equal(skewed.disposition, "created");
  deepEqual(
    hookEntries(directory).sort(),
    [recordName(first), recordName(second), recordName(skewed)].sort(),
  );
  const inventory = await readHostHookObservations(root, "claude-code");
  deepEqual(
    inventory.records.map((record) => record.recordId),
    [first.record.recordId, second.record.recordId, skewed.record.recordId],
  );
  equal(inventory.skipped, 0);
});

test("修剪与读取并发：列举后被修剪的记录当作消失、不计 skipped；列举后被顶替的仍计 skipped（D7c）", async (t) => {
  const { root, path: workspace } = await fixture(t);
  const directory = hooksDirectory(workspace, "claude-code");
  // 第二个句柄代表并发写入的 hook 进程；在测试体内确定性关闭，不交给 `t.after`——
  // fixture 的 after 先注册、先运行并删掉临时目录，之后再 close 会让清理挂住。
  const writer = await RootedDirectory.open(workspace);
  try {
    await concurrentPruneDuringRead(root, writer, workspace, directory);
  } finally {
    await writer.close();
  }
});

async function concurrentPruneDuringRead(
  root: RootedDirectory,
  writer: RootedDirectory,
  workspace: string,
  directory: string,
): Promise<void> {
  // 先写两条近期记录再写一条 90 天前的：写 stale 时基准取它自己（更小），所以它自己不被修剪；
  // 之后那条"现在"的写入把基准抬到 28 天前，截止线落在 58 天前，stale 才轮到被修剪。
  const kept = await writeHostHookObservation(writer, observation(workspace, ago(29 * DAY)));
  const replaced = await writeHostHookObservation(
    writer,
    observation(workspace, ago(28 * DAY), { sessionId: "other-session" }),
  );
  const stale = await writeHostHookObservation(writer, observation(workspace, ago(90 * DAY)));
  let interleaved = 0;
  const concurrent = await readHostHookObservationsInterleaved(
    root,
    "claude-code",
    {},
    async () => {
      interleaved += 1;
      // 读取方已列举到 stale、kept、replaced；此刻异步 hook 写入一条新记录并修剪掉 stale。
      await writeHostHookObservation(writer, observation(workspace, ago(0)));
      // 同一时刻另一条被顶替成不同内容：这不是消失，是读不出。
      unlinkSync(path.join(directory, recordName(replaced)));
      writeFileSync(path.join(directory, recordName(replaced)), "{}\n", { mode: 0o600 });
    },
  );
  equal(interleaved, 1);
  deepEqual(
    concurrent.records.map((record) => record.recordId),
    [kept.record.recordId],
  );
  equal(concurrent.skipped, 1);
  equal(hookEntries(directory).includes(recordName(stale)), false);

  const settled = await readHostHookObservations(root, "claude-code");
  equal(settled.records.length, 2);
  equal(settled.skipped, 1);
  unlinkSync(path.join(directory, recordName(replaced)));
  equal((await readHostHookObservations(root, "claude-code")).skipped, 0);
}

test("1.4.2 及之前按记录标识分过片的记录照旧读得到；重试留在原地，新记录写在日目录下（open-items B15）", async (t) => {
  const { root, path: workspace } = await fixture(t);
  const written = await writeHostHookObservation(root, observation(workspace, AT(1)));
  const directory = hooksDirectory(workspace, "claude-code");
  const dayLevel = path.join(directory, recordName(written));
  const shard = written.record.recordId.slice(0, 2);
  const sharded = path.join(path.dirname(dayLevel), shard, path.basename(dayLevel));
  mkdirSync(path.dirname(sharded), { mode: 0o700 });
  renameSync(dayLevel, sharded);

  const all = await readHostHookObservations(root, "claude-code");
  deepEqual(
    all.records.map((record) => record.recordId),
    [written.record.recordId],
  );
  equal(all.skipped, 0);
  const one = await readHostHookObservationRecord(root, "claude-code", written.record.recordId);
  equal(one?.record.recordId, written.record.recordId);

  const again = await writeHostHookObservation(root, observation(workspace, AT(1)));
  equal(again.disposition, "current");
  equal(existsSync(dayLevel), false, "a retry must not write a second copy");
  const next = await writeHostHookObservation(root, observation(workspace, AT(2)));
  const day = path.basename(path.dirname(dayLevel));
  deepEqual(
    hookEntries(directory),
    [`${day}/${shard}/${path.basename(dayLevel)}`, recordName(next)].sort(),
  );
  equal((await readHostHookObservations(root, "claude-code")).records.length, 2);
});

test("制品 manifest 摘要是后加的可选键：旧记录没有它读成 null，新记录原样往返（§13.127）", async (t) => {
  const { root, path: workspace } = await fixture(t);
  const artifact = parseSha256Digest(`sha256:${"c".repeat(64)}`, "$fixture");
  const written = await writeHostHookObservation(
    root,
    observation(workspace, "2026-09-18T12:00:00.000Z" as UtcInstant, {
      event: "session-start",
      artifactManifestDigest: artifact,
    }),
  );
  equal(written.record.artifactManifestDigest, artifact);
  // 旧记录：恰好十二个键，没有 artifactManifestDigest——把内核自己写出的规范文件去掉这个键再放回去。
  const legacy = await writeHostHookObservation(
    root,
    observation(workspace, "2026-09-18T11:00:00.000Z" as UtcInstant, { event: "session-start" }),
  );
  const legacyPath = path.join(
    hooksDirectory(workspace, "claude-code"),
    path.basename(legacy.resourceRef),
  );
  renameSync(path.join(workspace, legacy.resourceRef), legacyPath);
  const rendered = readFileSync(legacyPath, "utf8");
  const parsed = JSON.parse(rendered) as Record<string, unknown>;
  delete parsed.artifactManifestDigest;
  const sorted = Object.fromEntries(
    Object.entries(parsed).sort(([left], [right]) => (left < right ? -1 : 1)),
  );
  writeFileSync(
    legacyPath,
    rendered.startsWith("{\n")
      ? `${JSON.stringify(sorted, null, 2)}\n`
      : `${JSON.stringify(sorted)}\n`,
  );
  const legacyBytes = readFileSync(legacyPath);
  const retried = await writeHostHookObservation(root, legacy.record);
  equal(retried.disposition, "current");
  equal(path.join(workspace, retried.resourceRef), legacyPath);
  deepEqual(readFileSync(legacyPath), legacyBytes);
  const inventory = await readHostHookObservations(root, "claude-code");
  equal(inventory.skipped, 0);
  deepEqual(
    inventory.records.map((record) => [record.recordId, record.artifactManifestDigest]),
    [
      [legacy.record.recordId, null],
      [written.record.recordId, artifact],
    ],
  );
});

test("存下的记录里三个摘要中任一个不是合法 SHA-256 摘要时读回被拒：不进清单、计 unreadable，按标识读回为 null；换成另一个合法摘要则照常读出（摘要不参与标识）", async (t) => {
  const { root, path: workspace } = await fixture(t);
  const digest = parseSha256Digest(`sha256:${"d".repeat(64)}`, "$fixture");
  const other = `sha256:${"e".repeat(64)}`;
  const cases = [
    ["promptDigest", "user-prompt-submit", AT(1)],
    ["lastAssistantMessageDigest", "stop", AT(2)],
    ["artifactManifestDigest", "session-start", AT(3)],
  ] as const;
  for (const [key, event, recordedAt] of cases) {
    const written = await writeHostHookObservation(
      root,
      observation(workspace, recordedAt, { event, [key]: digest }),
    );
    const file = path.join(workspace, written.resourceRef);
    const rendered = readFileSync(file, "utf8");
    // 只改这一个摘要的值，文件仍是确定性 JSON；记录标识不含摘要，所以拒绝只能来自摘要的读回检查。
    const tamper = (value: string) => {
      const parsed = JSON.parse(rendered) as Record<string, unknown>;
      parsed[key] = value;
      writeFileSync(file, `${JSON.stringify(parsed, null, 2)}\n`);
    };
    for (const malformed of [`sha256:${"D".repeat(64)}`, `sha256:${"d".repeat(63)}`, "md5:abc"]) {
      tamper(malformed);
      const inventory = await readHostHookObservations(root, "claude-code");
      equal(
        inventory.records.some((record) => record.recordId === written.record.recordId),
        false,
        `${key}: ${malformed}`,
      );
      equal(inventory.unreadable, 1, `${key}: ${malformed}`);
      equal(
        await readHostHookObservationRecord(root, "claude-code", written.record.recordId),
        null,
        `${key}: ${malformed}`,
      );
    }
    tamper(other);
    const reread = await readHostHookObservationRecord(
      root,
      "claude-code",
      written.record.recordId,
    );
    equal(reread?.record[key], other, key);
    equal((await readHostHookObservations(root, "claude-code")).unreadable, 0, key);
  }
});

test("制品 version 是后加的可选键（1.2 计划 §3.6 C6）：合法版本原样往返、不参与标识，旧记录没有它读成 null 且重试仍是 current，不合文法的版本以 invalid-request 拒绝", async (t) => {
  const { root, path: workspace } = await fixture(t);
  const written = await writeHostHookObservation(
    root,
    observation(workspace, "2026-09-18T12:00:00.000Z" as UtcInstant, {
      event: "session-start",
      artifactVersion: "1.2.0",
    }),
  );
  equal(written.record.artifactVersion, "1.2.0");
  // 版本不进标识：同一事实换个版本仍是同一条记录（hook 重复触发不会造出第二条）。
  equal(
    createHostHookObservation(
      observation(workspace, "2026-09-18T12:00:00.000Z" as UtcInstant, {
        event: "session-start",
        artifactVersion: "1.3.0",
      }),
    ).recordId,
    written.record.recordId,
  );
  // 旧记录：没有 artifactVersion 键——把内核自己写出的规范文件去掉这个键再放回去。
  const legacy = await writeHostHookObservation(
    root,
    observation(workspace, "2026-09-18T11:00:00.000Z" as UtcInstant, { event: "session-start" }),
  );
  const legacyPath = path.join(workspace, legacy.resourceRef);
  const rendered = readFileSync(legacyPath, "utf8");
  const parsed = JSON.parse(rendered) as Record<string, unknown>;
  equal("artifactVersion" in parsed, true);
  delete parsed.artifactVersion;
  writeFileSync(
    legacyPath,
    rendered.startsWith("{\n")
      ? `${JSON.stringify(parsed, null, 2)}\n`
      : `${JSON.stringify(parsed)}\n`,
  );
  const legacyBytes = readFileSync(legacyPath);
  const retried = await writeHostHookObservation(root, legacy.record);
  equal(retried.disposition, "current");
  deepEqual(readFileSync(legacyPath), legacyBytes);
  const inventory = await readHostHookObservations(root, "claude-code");
  equal(inventory.skipped, 0);
  deepEqual(
    inventory.records.map((record) => [record.recordId, record.artifactVersion]),
    [
      [legacy.record.recordId, null],
      [written.record.recordId, "1.2.0"],
    ],
  );
  await rejects(
    writeHostHookObservation(
      root,
      observation(workspace, "2026-09-18T13:00:00.000Z" as UtcInstant, {
        event: "session-start",
        artifactVersion: "v1.2",
      }),
    ),
    (error: unknown) =>
      isWakeflowError(error) &&
      error.code === "invalid-request" &&
      error.reason === "hook-artifact-version",
  );
});

test("Notification 类型是后加的可选键：合文法的标签原样往返并参与标识，旧记录没有它读成 null，不合文法的标签以 invalid-request 拒绝（A7，§13.167）", async (t) => {
  const { root, path: workspace } = await fixture(t);
  const at = "2026-09-18T13:00:00.000Z" as UtcInstant;
  const permission = await writeHostHookObservation(
    root,
    observation(workspace, at, { event: "notification", notificationType: "permission_prompt" }),
  );
  const idle = await writeHostHookObservation(
    root,
    observation(workspace, at, { event: "notification", notificationType: "idle_prompt" }),
  );
  equal(permission.record.notificationType, "permission_prompt");
  equal(idle.record.notificationType, "idle_prompt");
  notEqual(permission.record.recordId, idle.record.recordId, "同一毫秒的两种通知是两条记录");
  const stop = await writeHostHookObservation(root, observation(workspace, at, { event: "stop" }));
  equal(stop.record.notificationType, null);
  // 旧记录：没有 notificationType 键——把内核自己写出的规范文件去掉这个键再放回去，读成 null，标识不变。
  const legacyPath = path.join(
    hooksDirectory(workspace, "claude-code"),
    path.basename(stop.resourceRef),
  );
  renameSync(path.join(workspace, stop.resourceRef), legacyPath);
  const rendered = readFileSync(legacyPath, "utf8");
  const parsed = JSON.parse(rendered) as Record<string, unknown>;
  equal("notificationType" in parsed, true);
  delete parsed.notificationType;
  const sorted = Object.fromEntries(
    Object.entries(parsed).sort(([left], [right]) => (left < right ? -1 : 1)),
  );
  writeFileSync(
    legacyPath,
    rendered.startsWith("{\n")
      ? `${JSON.stringify(sorted, null, 2)}\n`
      : `${JSON.stringify(sorted)}\n`,
  );
  const inventory = await readHostHookObservations(root, "claude-code");
  equal(inventory.skipped, 0);
  deepEqual(
    Object.fromEntries(
      inventory.records.map((record) => [record.recordId, record.notificationType]),
    ),
    {
      [permission.record.recordId]: "permission_prompt",
      [idle.record.recordId]: "idle_prompt",
      [stop.record.recordId]: null,
    },
  );
  await rejects(
    writeHostHookObservation(
      root,
      observation(workspace, at, { event: "notification", notificationType: "Permission Prompt!" }),
    ),
    (error: unknown) => isWakeflowError(error) && error.reason === "hook-notification-type",
  );
});

test("权限模式与会话标题是后加的可选键：原样往返、不参与标识，旧记录没有它们读成 null，不合文法的模式标签以 invalid-request 拒绝（open-items X8）", async (t) => {
  const { root, path: workspace } = await fixture(t);
  const at = "2026-09-18T14:00:00.000Z" as UtcInstant;
  const plain = createHostHookObservation(
    observation(workspace, at, { event: "user-prompt-submit" }),
  );
  const prompt = await writeHostHookObservation(
    root,
    observation(workspace, at, {
      event: "user-prompt-submit",
      permissionMode: "acceptEdits",
      sessionTitle: "Alembic · 实现",
    }),
  );
  equal(prompt.record.permissionMode, "acceptEdits");
  equal(prompt.record.sessionTitle, "Alembic · 实现");
  equal(prompt.record.recordId, plain.recordId, "模式与标题不参与记录标识");
  equal(plain.permissionMode, null);
  equal(plain.sessionTitle, null);
  // 旧记录：没有这两个键——去掉内核写出的规范文件里的键再放回去，读成 null，标识不变，重试仍是 current。
  const start = await writeHostHookObservation(
    root,
    observation(workspace, at, { event: "session-start" }),
  );
  const file = path.join(workspace, start.resourceRef);
  const rendered = readFileSync(file, "utf8");
  const parsed = JSON.parse(rendered) as Record<string, unknown>;
  equal(parsed.permissionMode, null);
  equal(parsed.sessionTitle, null);
  delete parsed.permissionMode;
  delete parsed.sessionTitle;
  const sorted = Object.fromEntries(
    Object.entries(parsed).sort(([left], [right]) => (left < right ? -1 : 1)),
  );
  writeFileSync(
    file,
    rendered.startsWith("{\n")
      ? `${JSON.stringify(sorted, null, 2)}\n`
      : `${JSON.stringify(sorted)}\n`,
  );
  const inventory = await readHostHookObservations(root, "claude-code");
  equal(inventory.skipped, 0);
  deepEqual(
    Object.fromEntries(
      inventory.records.map((record) => [
        record.recordId,
        [record.permissionMode, record.sessionTitle],
      ]),
    ),
    {
      [prompt.record.recordId]: ["acceptEdits", "Alembic · 实现"],
      [start.record.recordId]: [null, null],
    },
  );
  equal(
    (await writeHostHookObservation(root, observation(workspace, at, { event: "session-start" })))
      .disposition,
    "current",
  );
  await rejects(
    writeHostHookObservation(
      root,
      observation(workspace, at, { event: "stop", permissionMode: "accept edits" }),
    ),
    (error: unknown) => isWakeflowError(error) && error.reason === "hook-permission-mode",
  );
  await rejects(
    writeHostHookObservation(
      root,
      observation(workspace, at, { event: "stop", sessionTitle: "line\nbreak" }),
    ),
    (error: unknown) => isWakeflowError(error) && error.reason === "hook-text",
  );
});

test("许可标识与字符数是后加的可选键（ADR-0027）：原样往返、不参与标识，旧记录没有它们读成 null，不合文法的值以 invalid-request 拒绝", async (t) => {
  const { root, path: workspace } = await fixture(t);
  const at = "2026-11-09T14:00:00.000Z" as UtcInstant;
  const permitId = "target-delivery_00000000-0000-4000-8000-0000000000d1";
  const plain = createHostHookObservation(
    observation(workspace, at, { event: "user-prompt-submit" }),
  );
  const prompt = await writeHostHookObservation(
    root,
    observation(workspace, at, {
      event: "user-prompt-submit",
      promptPermitIds: [permitId],
      promptCharacters: 3818,
    }),
  );
  deepEqual(prompt.record.promptPermitIds, [permitId]);
  equal(prompt.record.promptCharacters, 3818);
  equal(prompt.record.recordId, plain.recordId, "许可标识与字符数不参与记录标识");
  equal(plain.promptPermitIds, null);
  equal(plain.promptCharacters, null);
  // 旧记录：没有这两个键，读成 null。
  const start = await writeHostHookObservation(
    root,
    observation(workspace, at, { event: "session-start" }),
  );
  const file = path.join(workspace, start.resourceRef);
  const rendered = readFileSync(file, "utf8");
  const parsed = JSON.parse(rendered) as Record<string, unknown>;
  equal(parsed.promptPermitIds, null);
  equal(parsed.promptCharacters, null);
  delete parsed.promptPermitIds;
  delete parsed.promptCharacters;
  const sorted = Object.fromEntries(
    Object.entries(parsed).sort(([left], [right]) => (left < right ? -1 : 1)),
  );
  writeFileSync(
    file,
    rendered.startsWith("{\n")
      ? `${JSON.stringify(sorted, null, 2)}\n`
      : `${JSON.stringify(sorted)}\n`,
  );
  const inventory = await readHostHookObservations(root, "claude-code");
  equal(inventory.skipped, 0);
  deepEqual(
    Object.fromEntries(
      inventory.records.map((record) => [
        record.recordId,
        [record.promptPermitIds, record.promptCharacters],
      ]),
    ),
    {
      [prompt.record.recordId]: [[permitId], 3818],
      [start.record.recordId]: [null, null],
    },
  );
  for (const promptPermitIds of [
    ["delivery-1"],
    [permitId, permitId],
    Array.from(
      { length: 5 },
      (_, index) => `target-delivery_00000000-0000-4000-8000-00000000000${index}`,
    ),
  ]) {
    await rejects(
      writeHostHookObservation(
        root,
        observation(workspace, at, { event: "stop", promptPermitIds }),
      ),
      (error: unknown) => isWakeflowError(error) && error.reason === "hook-prompt-permit-ids",
    );
  }
  for (const promptCharacters of [0, 1.5, 65_537]) {
    await rejects(
      writeHostHookObservation(
        root,
        observation(workspace, at, { event: "stop", promptCharacters }),
      ),
      (error: unknown) => isWakeflowError(error) && error.reason === "hook-prompt-characters",
    );
  }
});

// ---- §13.134 B12：原子暂存残留 --------------------------------------------------------------

const MINUTE = 60 * 1000;
/** 远早于任何一次测试运行的 mtime：只用来造"被遗弃"的暂存文件，测试不读墙钟。 */
const ANCIENT = new Date(Date.UTC(2020, 0, 1));
/** 不可能存在的进程号：`kill(pid, 0)` 恒为 ESRCH，foundation 据此把所有者判定为 `inactive`。 */
const DEAD_PID = 99_999_999;

/**
 * 与 foundation 签发的暂存名同形（`.wakeflow-atomic-v1-<操作>-<目标摘要>-<输入摘要>-m<权限位>__
 * <pid>-<线程>-<尝试>.tmp`）；§13.133 现场留下的就是 `create`、`m600` 这一种，所有者是被杀掉的 hook。
 */
function stageName(
  attempt: number,
  options: {
    readonly operation?: "create" | "replace";
    readonly mode?: string;
    readonly pid?: number;
  } = {},
): string {
  const { operation = "create", mode = "600", pid = DEAD_PID } = options;
  const uuid = `00000000-0000-4000-8000-${attempt.toString(16).padStart(12, "0")}`;
  return `.wakeflow-atomic-v1-${operation}-${"a".repeat(64)}-${"b".repeat(64)}-m${mode}__${pid}-0-${uuid}.tmp`;
}

test("写入器自己的原子暂存文件既不是记录也不计 skipped；别的暂存形状与无法识别的名字照计（§13.134 B12）", async (t) => {
  const { root, path: workspace } = await fixture(t);
  const directory = hooksDirectory(workspace, "claude-code");
  // 测试造的名字必须是 foundation 认的暂存名，否则下面测到的只是"无法识别"那条路径。
  const address = parseDurableAtomicFileStageFileName(stageName(1));
  equal(address.operation, "create");
  equal(address.mode, 0o600);
  equal(address.pid, DEAD_PID);
  const start = await writeHostHookObservation(
    root,
    observation(workspace, ago(0), { event: "session-start" }),
  );
  // §13.133 现场：kill-window 在原子创建中途杀掉 session-end hook，暂存文件里是一条完整记录。
  // 仍在写的 hook 的暂存文件（所有者还活着）对并发读取同样可见，同样不计。
  const content = readFileSync(path.join(directory, recordName(start)));
  writeFileSync(path.join(directory, stageName(1)), content, { mode: 0o600 });
  writeFileSync(path.join(directory, stageName(2, { pid: process.pid })), "partial", {
    mode: 0o600,
  });
  const withStage = await readHostHookObservations(root, "claude-code");
  deepEqual(
    withStage.records.map((record) => record.recordId),
    [start.record.recordId],
  );
  equal(withStage.skipped, 0);
  // 本写入器留不下的暂存形状、前缀对但格式不对的名字、暂存命名的目录与符号链接、无法识别的名字：
  // 都不是本写入器的暂存文件，照样计入 skipped，留给 verify 的门。
  writeFileSync(path.join(directory, stageName(3, { operation: "replace" })), content, {
    mode: 0o600,
  });
  writeFileSync(path.join(directory, stageName(4, { mode: "644" })), content, { mode: 0o600 });
  writeFileSync(path.join(directory, ".wakeflow-atomic-v1-create-not-a-stage.tmp"), content, {
    mode: 0o600,
  });
  mkdirSync(path.join(directory, stageName(5)));
  symlinkSync(path.join(directory, recordName(start)), path.join(directory, stageName(6)));
  writeFileSync(path.join(directory, "stray.txt"), "x\n", { mode: 0o600 });
  // 名字是写入器形状、节点却不是：权限位不是 0600，或链接数超过 2（本写入器最多双链接）。
  // foundation 的写前暂存清点会因它拒绝整个目录的写入，所以必须计入 skipped 让 verify 看见。
  writeFileSync(path.join(directory, stageName(7)), content);
  chmodSync(path.join(directory, stageName(7)), 0o644);
  const spare = path.join(directory, "spare.bin");
  writeFileSync(spare, content, { mode: 0o600 });
  chmodSync(spare, 0o600);
  linkSync(spare, path.join(directory, stageName(8)));
  linkSync(spare, path.join(directory, stageName(9)));
  equal(statSync(spare).nlink, 3);
  const mixed = await readHostHookObservations(root, "claude-code");
  deepEqual(
    mixed.records.map((record) => record.recordId),
    [start.record.recordId],
  );
  equal(mixed.skipped, 10);
});

test("被遗弃的暂存文件在下一次新落地记录时退休：只动够旧、所有者已不在的写入器形状普通暂存文件（§13.134 B12）", async (t) => {
  const { root, path: workspace } = await fixture(t);
  const directory = hooksDirectory(workspace, "claude-code");
  equal(HOST_HOOK_ABANDONED_STAGE_MILLISECONDS, 10 * MINUTE);
  // 目录里只有一个被遗弃的暂存文件、没有别的记录：记录修剪因此不跑，暂存文件的退休照样跑。
  mkdirSync(directory, { recursive: true, mode: 0o700 });
  writeFileSync(path.join(directory, stageName(1)), "partial", { mode: 0o600 });
  utimesSync(path.join(directory, stageName(1)), ANCIENT, ANCIENT);
  const first = await writeHostHookObservation(root, observation(workspace, ago(3)));
  equal(first.disposition, "created");
  deepEqual(hookEntries(directory), [recordName(first)]);

  // 先落地第二条记录（稍后给它挂一个双链接的暂存文件），再摆放暂存文件，让下一次写入独自退休它们。
  const linked = await writeHostHookObservation(
    root,
    observation(workspace, ago(2), { event: "session-end" }),
  );
  // 退休的基准是刚落地那条记录文件的 mtime，不是 recordedAt（这里的 recordedAt 都是合成时刻）。
  // 以 linked 的 mtime 为参照摆放暂存文件：下一条记录的 mtime 只会更晚，差不到一分钟。
  const reference = statSync(path.join(directory, recordName(linked))).mtimeMs;
  const place = (name: string, mtime: Date | null): void => {
    writeFileSync(path.join(directory, name), "partial", { mode: 0o600 });
    if (mtime !== null) utimesSync(path.join(directory, name), mtime, mtime);
  };
  place(stageName(2), new Date(reference - 11 * MINUTE));
  // 九分钟前的与刚创建的：可能属于仍在写的 hook，不动。
  place(stageName(3), new Date(reference - 9 * MINUTE));
  place(stageName(4), null);
  // 名字里的 pid 现在有进程占着（这里是父进程），但那个进程是在这份暂存最后一次被写之后才启动的：pid 被
  // 重用了，它不是创建者，照样退休（open-items B7）。创建者确实还活着的暂存（它在写之前就已经在运行）不动，
  // 那条规则在 process-instance 的测试里用可控的启动时刻钉住。
  place(stageName(5, { pid: process.ppid }), ANCIENT);
  // 本写入器留不下的暂存形状与无法识别的名字：再旧也不修剪。暂存命名的目录与符号链接这里摆不了：
  // foundation 的原子写入在写前清点同目录的全部暂存命名条目，见到非普通文件就拒绝写入。
  place(stageName(6, { operation: "replace" }), ANCIENT);
  place(stageName(7, { mode: "644" }), ANCIENT);
  place("stray.txt", ANCIENT);
  // 创建在两次同步之间被杀：暂存文件与已发布的记录双链接。退休它只让链接数减一，记录照读。
  linkSync(path.join(directory, recordName(linked)), path.join(directory, stageName(8)));
  utimesSync(path.join(directory, stageName(8)), ANCIENT, ANCIENT);
  equal(statSync(path.join(directory, recordName(linked))).nlink, 2);

  const next = await writeHostHookObservation(root, observation(workspace, ago(1)));
  equal(next.disposition, "created");
  deepEqual(
    hookEntries(directory).sort(),
    [
      recordName(first),
      recordName(linked),
      recordName(next),
      stageName(3),
      stageName(4),
      stageName(6, { operation: "replace" }),
      stageName(7, { mode: "644" }),
      "stray.txt",
    ].sort(),
  );
  equal(statSync(path.join(directory, recordName(linked))).nlink, 1);
  const inventory = await readHostHookObservations(root, "claude-code");
  deepEqual(
    inventory.records.map((record) => record.recordId),
    [first.record.recordId, linked.record.recordId, next.record.recordId],
  );
  // 留下的两个写入器暂存文件不计；replace、m644、stray.txt 照计。
  equal(inventory.skipped, 3);

  // 幂等重写没有新证据落地，整条修剪路径跳过；下一次 created 才退休变旧的暂存文件。
  utimesSync(path.join(directory, stageName(3)), ANCIENT, ANCIENT);
  const again = await writeHostHookObservation(root, observation(workspace, ago(1)));
  equal(again.disposition, "current");
  equal(existsSync(path.join(directory, stageName(3))), true);
  const latest = await writeHostHookObservation(root, observation(workspace, ago(0)));
  equal(latest.disposition, "created");
  equal(existsSync(path.join(directory, stageName(3))), false);
  equal(existsSync(path.join(directory, stageName(4))), true);
  // 被重用的 pid 名下的那份陈年暂存在第一轮就退休了。
  equal(existsSync(path.join(directory, stageName(5, { pid: process.ppid }))), false);
});

test("有限结果明确报告不完整；损坏旧目录不会阻断新分片，未知文件保留", async (t) => {
  const { root, path: workspace } = await fixture(t);
  const directory = hooksDirectory(workspace, "claude-code");
  mkdirSync(directory, { recursive: true, mode: 0o700 });
  const unknown = path.join(directory, ".wakeflow-atomic-invalid");
  writeFileSync(unknown, "unowned", { mode: 0o600 });
  const first = await writeHostHookObservation(root, observation(workspace, AT(0)));
  const second = await writeHostHookObservation(root, observation(workspace, AT(1)));
  equal(first.disposition, "created");
  equal(second.disposition, "created");
  const limited = await readHostHookObservations(root, "claude-code", { limit: 1 });
  equal(limited.complete, false);
  equal(limited.skipped, 1);
  equal(limited.records[0]?.recordId, first.record.recordId);
  equal(readFileSync(unknown, "utf8"), "unowned");
  const exact = await readHostHookObservationRecord(root, "claude-code", second.record.recordId);
  equal(exact?.record.recordId, second.record.recordId);
  // A valid fact at the wrong partition must not be accepted as authority.
  const misplaced = path.join(directory, "20260904", "ff", path.basename(first.resourceRef));
  mkdirSync(path.dirname(misplaced), { recursive: true, mode: 0o700 });
  if (misplaced !== path.join(workspace, first.resourceRef)) {
    writeFileSync(misplaced, readFileSync(path.join(workspace, first.resourceRef)), {
      mode: 0o600,
    });
    equal((await readHostHookObservations(root, "claude-code")).skipped, 2);
  }
});

test("外来点文件不计，外来文件名只计 skipped，记录命名却读不出或叶子位置上的目录才计 unreadable（§13.161 B5-1）", async (t) => {
  const { root, path: workspace } = await fixture(t);
  const directory = hooksDirectory(workspace, "claude-code");
  const kept = await writeHostHookObservation(root, observation(workspace, ago(DAY)));
  writeFileSync(path.join(directory, ".DS_Store"), "x", { mode: 0o600 });
  writeFileSync(path.join(directory, "notes.txt"), "x", { mode: 0o600 });
  writeFileSync(path.join(directory, `20260901T000000000Z-stop-${OLD_UUID}.json`), "garbage\n", {
    mode: 0o600,
  });
  mkdirSync(path.join(directory, "stray-directory"));
  const inventory = await readHostHookObservations(root, "claude-code");
  deepEqual(
    inventory.records.map((record) => record.recordId),
    [kept.record.recordId],
  );
  // notes.txt、读不出的记录、目录各计一次 skipped；只有后两者可能藏着记录，计入 unreadable。
  equal(inventory.skipped, 3);
  equal(inventory.unreadable, 2);
  equal(inventory.complete, true);
});

test("模型标识是后加的可选键（open-items X28）：原样往返、不参与标识，没带与旧记录读成 null，带空白或过长的标签以 invalid-request 拒绝", async (t) => {
  const { root, path: workspace } = await fixture(t);
  const at = "2026-11-10T04:00:00.000Z" as UtcInstant;
  const plain = createHostHookObservation(observation(workspace, at, { event: "session-start" }));
  equal(plain.model, null);
  const started = await writeHostHookObservation(
    root,
    observation(workspace, at, { event: "session-start", model: "claude-opus-5" }),
  );
  equal(started.record.model, "claude-opus-5");
  equal(started.record.recordId, plain.recordId, "模型不参与记录标识");
  // 云提供方的 ARN 形式也是合法标签。
  const arn = "arn:aws:bedrock:us-east-1:000000000000:inference-profile/us.anthropic.claude-opus-5";
  equal(
    createHostHookObservation(observation(workspace, at, { event: "session-start", model: arn }))
      .model,
    arn,
  );
  // 旧记录：没有这个键，读成 null。
  const file = path.join(workspace, started.resourceRef);
  const rendered = readFileSync(file, "utf8");
  const parsed = JSON.parse(rendered) as Record<string, unknown>;
  equal(parsed.model, "claude-opus-5");
  delete parsed.model;
  writeFileSync(
    file,
    rendered.startsWith("{\n")
      ? `${JSON.stringify(parsed, null, 2)}\n`
      : `${JSON.stringify(parsed)}\n`,
  );
  const inventory = await readHostHookObservations(root, "claude-code");
  equal(inventory.skipped, 0);
  deepEqual(
    inventory.records.map((record) => record.model),
    [null],
  );
  for (const model of ["two words", "", "x".repeat(257), "tab\there"]) {
    await rejects(
      writeHostHookObservation(root, observation(workspace, at, { event: "stop", model })),
      (error: unknown) => isWakeflowError(error) && error.reason === "hook-model",
    );
  }
});

test("启动来源是后加的可选键（open-items B14）：原样往返、不参与标识，没带与旧记录读成 null，不是小写标签的以 invalid-request 拒绝", async (t) => {
  const { root, path: workspace } = await fixture(t);
  const at = "2026-11-13T04:00:00.000Z" as UtcInstant;
  const plain = createHostHookObservation(observation(workspace, at, { event: "session-start" }));
  equal(plain.startSource, null);
  const started = await writeHostHookObservation(
    root,
    observation(workspace, at, { event: "session-start", startSource: "compact" }),
  );
  equal(started.record.startSource, "compact");
  equal(started.record.recordId, plain.recordId, "来源不参与记录标识");
  const inventory = await readHostHookObservations(root, "claude-code");
  equal(inventory.records[0]?.startSource, "compact");
  // 旧记录：没有这个键，读成 null。
  const file = path.join(workspace, started.resourceRef);
  const parsed = JSON.parse(readFileSync(file, "utf8")) as Record<string, unknown>;
  equal(parsed.startSource, "compact");
  delete parsed.startSource;
  writeFileSync(file, `${JSON.stringify(parsed, null, 2)}\n`);
  equal((await readHostHookObservations(root, "claude-code")).records[0]?.startSource, null);
  for (const startSource of ["Compact", "two words", "", "x".repeat(40)]) {
    throws(
      () =>
        createHostHookObservation(
          observation(workspace, at, { event: "session-start", startSource }),
        ),
      (error: unknown) => isWakeflowError(error) && error.reason === "hook-start-source",
      startSource,
    );
  }
});

test("结束原因与宿主进程号是后加的可选键（open-items Y22）：原样往返、不参与标识，没带与旧记录读成 null，原因收下划线，不合文法的以 invalid-request 拒绝", async (t) => {
  const { root, path: workspace } = await fixture(t);
  const at = "2026-11-30T04:00:00.000Z" as UtcInstant;
  const plain = createHostHookObservation(observation(workspace, at, { event: "session-end" }));
  equal(plain.endReason, null);
  equal(plain.hostProcessId, null);
  const ended = await writeHostHookObservation(
    root,
    observation(workspace, at, {
      event: "session-end",
      endReason: "prompt_input_exit",
      hostProcessId: 4242,
    }),
  );
  equal(ended.record.endReason, "prompt_input_exit");
  equal(ended.record.hostProcessId, 4242);
  equal(ended.record.recordId, plain.recordId, "原因与进程号不参与记录标识");
  const inventory = await readHostHookObservations(root, "claude-code");
  equal(inventory.records[0]?.endReason, "prompt_input_exit");
  equal(inventory.records[0]?.hostProcessId, 4242);
  // 旧记录：没有这两个键，读成 null。
  const file = path.join(workspace, ended.resourceRef);
  const parsed = JSON.parse(readFileSync(file, "utf8")) as Record<string, unknown>;
  equal(parsed.endReason, "prompt_input_exit");
  equal(parsed.hostProcessId, 4242);
  delete parsed.endReason;
  delete parsed.hostProcessId;
  writeFileSync(file, `${JSON.stringify(parsed, null, 2)}\n`);
  const old = await readHostHookObservations(root, "claude-code");
  equal(old.skipped, 0);
  equal(old.records[0]?.endReason, null);
  equal(old.records[0]?.hostProcessId, null);
  equal(
    createHostHookObservation(
      observation(workspace, at, { event: "session-end", endReason: "clear" }),
    ).endReason,
    "clear",
  );
  for (const endReason of ["two words", "", "_clear", "x".repeat(65)]) {
    throws(
      () =>
        createHostHookObservation(observation(workspace, at, { event: "session-end", endReason })),
      (error: unknown) => isWakeflowError(error) && error.reason === "hook-end-reason",
      endReason,
    );
  }
  for (const hostProcessId of [0, -1, 1.5, 2 ** 31, Number.NaN]) {
    throws(
      () =>
        createHostHookObservation(
          observation(workspace, at, { event: "session-start", hostProcessId }),
        ),
      (error: unknown) => isWakeflowError(error) && error.reason === "hook-host-process-id",
      String(hostProcessId),
    );
  }
});
