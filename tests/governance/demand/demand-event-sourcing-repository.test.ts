import { deepEqual, equal, ok, rejects } from "node:assert/strict";
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { parseWakeflowDurableIdOfKind } from "../../../src/contracts/identity/wakeflow-durable-id.js";
import { computeSha256Digest, parseSha256Digest } from "../../../src/foundation/crypto/sha256.js";
import {
  parseDeterministicJsonDocument,
  renderDeterministicJsonDocument,
} from "../../../src/foundation/data/deterministic-json-document.js";
import type { JsonObject, JsonValue } from "../../../src/foundation/data/json-value.js";
import {
  issueDurableAtomicFileStageAddress,
  releaseDurableAtomicFileStageAddress,
} from "../../../src/foundation/filesystem/durable-atomic-file-stage-address.js";
import { createFileCandidateDurably } from "../../../src/foundation/filesystem/durable-file-candidate.js";
import { RootedDirectory } from "../../../src/foundation/filesystem/rooted-directory.js";
import { encodeUtf8 } from "../../../src/foundation/text/utf8.js";
import { parseUtcInstant } from "../../../src/foundation/time/utc-instant.js";
import { decideDemandEventSourcingCommand } from "../../../src/governance/demand/event-sourcing/demand-event-sourcing-decider.js";
import { demandEventSourcingSnapshotRef } from "../../../src/governance/demand/event-sourcing/demand-event-sourcing-paths.js";
import {
  DemandEventSourcingRepository,
  DemandEventSourcingRepositoryError,
} from "../../../src/governance/demand/event-sourcing/demand-event-sourcing-repository.js";
import { prepareDemandEventStreamCommit } from "../../../src/governance/demand/event-sourcing/demand-event-stream-commit.js";
import { DemandFileEventStore } from "../../../src/governance/demand/event-sourcing/demand-file-event-store.js";
import { durableAtomicFileStageRefForTest } from "../../foundation/filesystem/durable-atomic-file-test-support.js";
import { useDisposableDurability } from "../../support/disposable-durability.js";
import { disposableRoot } from "../../support/temp-root.js";

useDisposableDurability();

/**
 * Governance / Demand Event Sourcing 仓储（ADR-0005），1 级（组件）测试：正常 load 走快照加尾部、audit
 * 完整重放、崩溃残留的暂存与不兼容快照只让快照不可用而不拒绝加载，以及把 `constructor`、`toString`、
 * `__proto__` 当客户端幂等键时经索引重放命中、未命中返回 null（R-ROOT-01），按键查找什么时候凭索引说
 * "没绑定"、什么时候读完整条流（K19），以及 audit 按 commitSequence 暴露每条提交的写者戳、盖戳之前的提交
 * 读回 null（C11，1.2 计划 §3.6）。
 */

const DEMAND_ID = parseWakeflowDurableIdOfKind(
  "demand_11111111-1111-4111-8111-111111111111",
  "demand",
);
const FIRST_EVENT_ID = parseWakeflowDurableIdOfKind(
  "demand-event_22222222-2222-4222-8222-222222222222",
  "demand-event",
);
const SECOND_EVENT_ID = parseWakeflowDurableIdOfKind(
  "demand-event_33333333-3333-4333-8333-333333333333",
  "demand-event",
);
const FIRST_COMMIT_ID = parseWakeflowDurableIdOfKind(
  "demand-event-commit_44444444-4444-4444-8444-444444444444",
  "demand-event-commit",
);
const SECOND_COMMIT_ID = parseWakeflowDurableIdOfKind(
  "demand-event-commit_55555555-5555-4555-8555-555555555555",
  "demand-event-commit",
);
const PUBLISHED_AT = parseUtcInstant("2026-08-26T10:00:00.000Z");
const CANCELLED_AT = parseUtcInstant("2026-08-26T11:00:00.000Z");
const IDENTITY_DIGEST = parseSha256Digest(`sha256:${"a".repeat(64)}`);
const AUTHORITY_DIGEST = parseSha256Digest(`sha256:${"b".repeat(64)}`);
const FIRST_COMMAND_DIGEST = parseSha256Digest(`sha256:${"c".repeat(64)}`);
const SECOND_COMMAND_DIGEST = parseSha256Digest(`sha256:${"d".repeat(64)}`);

test("Demand Event Sourcing Repository 正常 load 使用 snapshot + tail，audit 完整 replay", async () => {
  const fixtureRoot = mkdtempSync(path.join(os.tmpdir(), "wakeflow-demand-repository-"));
  const root = await RootedDirectory.open(fixtureRoot);
  try {
    const eventStore = new DemandFileEventStore(root);
    const repository = new DemandEventSourcingRepository(root);
    await eventStore.initialize();

    const firstEvents = decideDemandEventSourcingCommand(null, {
      commandType: "publication.publish-demand",
      commandVersion: 1,
      demandId: DEMAND_ID,
      eventId: FIRST_EVENT_ID,
      recordedAt: PUBLISHED_AT,
      identityDigest: IDENTITY_DIGEST,
      authorityDigest: AUTHORITY_DIGEST,
    });
    const first = prepareDemandEventStreamCommit(null, {
      commitId: FIRST_COMMIT_ID,
      commandDigest: FIRST_COMMAND_DIGEST,
      events: firstEvents,
    });
    await eventStore.append(first);

    const snapshotRef = demandEventSourcingSnapshotRef(first.commit.commitSequence);
    const intendedSnapshotBytes = encodeUtf8("intended-snapshot");
    const stageAddress = issueDurableAtomicFileStageAddress(
      "create",
      snapshotRef,
      computeSha256Digest(intendedSnapshotBytes),
      0o600,
    );
    const stageRef = durableAtomicFileStageRefForTest(snapshotRef, stageAddress);
    try {
      await createFileCandidateDurably(root, stageRef, encodeUtf8("partial"), { mode: 0o600 });
    } finally {
      releaseDurableAtomicFileStageAddress(stageAddress);
    }
    // 残留暂存文件只让快照不可用：load 退回完整重放并报告 invalid，不再拒绝。
    const staged = await repository.load();
    equal(staged?.snapshotStatus, "invalid");
    equal(staged?.replayedCommitCount, 1);

    // 发布同一序号的快照时，写入自己先退休这个死写者的暂存：随后 load 用上快照，目录里只剩快照文件。
    await repository.publishSnapshot(first.aggregate);
    const snapshotCurrent = await repository.load();
    equal(snapshotCurrent?.snapshotStatus, "used");
    ok(snapshotCurrent);

    const secondEvents = decideDemandEventSourcingCommand(snapshotCurrent.aggregate.state, {
      commandType: "lifecycle.cancel-demand",
      commandVersion: 1,
      demandId: DEMAND_ID,
      eventId: SECOND_EVENT_ID,
      recordedAt: CANCELLED_AT,
      reason: "用户终止该 Demand",
    });
    const second = prepareDemandEventStreamCommit(snapshotCurrent.aggregate, {
      commitId: SECOND_COMMIT_ID,
      commandDigest: SECOND_COMMAND_DIGEST,
      events: secondEvents,
    });
    await eventStore.append(second);

    const loaded = await repository.load();
    equal(loaded?.snapshotStatus, "used");
    equal(loaded?.snapshotCommitSequence, 1);
    equal(loaded?.replayedCommitCount, 1);
    equal(loaded?.aggregate.state.lifecycle, "cancelled");

    const audited = await repository.audit();
    equal(audited.replayedCommitCount, 2);
    equal(audited.aggregate.lastCommitDigest, loaded?.aggregate.lastCommitDigest);
    equal(
      readdirSync(path.join(fixtureRoot, "event-sourcing", "snapshots")).join(","),
      "0000000000000001.json",
    );

    const snapshotPath = path.join(
      fixtureRoot,
      "event-sourcing",
      "snapshots",
      "0000000000000001.json",
    );
    const persistedSnapshot = JSON.parse(readFileSync(snapshotPath, "utf8")) as Record<
      string,
      unknown
    >;
    const incompatibleSnapshot = {
      ...persistedSnapshot,
      versionCompatibilityDigest: IDENTITY_DIGEST,
    };
    const incompatibleSnapshotText = `${JSON.stringify(incompatibleSnapshot, null, 2)}\n`;
    writeFileSync(snapshotPath, incompatibleSnapshotText, { mode: 0o600 });
    const fallback = await repository.load();
    equal(fallback?.snapshotStatus, "invalid");
    equal(fallback?.replayedCommitCount, 2);
    equal(fallback?.aggregate.state.lifecycle, "cancelled");
    equal(readFileSync(snapshotPath, "utf8"), incompatibleSnapshotText);

    await repository.publishSnapshot(second.aggregate);
    writeFileSync(
      path.join(fixtureRoot, "event-sourcing", "commits", "0000000000000001.json"),
      "{}\n",
      { mode: 0o600 },
    );
    const prefixOptimized = await repository.load();
    equal(prefixOptimized?.snapshotStatus, "used");
    equal(prefixOptimized?.snapshotCommitSequence, 2);
    equal(prefixOptimized?.replayedCommitCount, 0);
    await rejects(
      repository.audit(),
      (error: unknown) =>
        error instanceof DemandEventSourcingRepositoryError && error.reason === "stream",
    );
  } finally {
    await root.close();
    rmSync(fixtureRoot, { recursive: true, force: true });
  }
});

function indexFile(fixtureRoot: string, sequence: number): string {
  return path.join(
    fixtureRoot,
    "event-sourcing",
    "index",
    `${String(sequence).padStart(16, "0")}.json`,
  );
}

function isJsonObject(value: JsonValue | undefined): value is JsonObject {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

/** 改写一份索引文件：`change` 拿到文档与它的键字典，交回新的文档；文档仍须是形状合法的索引。 */
function rewriteIndex(
  indexPath: string,
  change: (document: Readonly<JsonObject>, keys: Readonly<JsonObject>) => JsonObject,
): void {
  const document = parseDeterministicJsonDocument(readFileSync(indexPath, "utf8"));
  if (!isJsonObject(document) || !isJsonObject(document.keys)) {
    throw new Error("Expected a stream index document with a keys dictionary.");
  }
  writeFileSync(indexPath, renderDeterministicJsonDocument(change(document, document.keys)));
}

test("constructor、toString、__proto__ 作客户端幂等键：已提交的键经索引重放命中，未提交的键返回 null 而不是把原型函数当序号（R-ROOT-01）", async (t) => {
  const fixtureRoot = disposableRoot(t, "wakeflow-demand-repository-keys-");
  const root = await RootedDirectory.open(fixtureRoot);
  try {
    const eventStore = new DemandFileEventStore(root);
    const repository = new DemandEventSourcingRepository(root);
    await eventStore.initialize();
    const first = prepareDemandEventStreamCommit(null, {
      commitId: FIRST_COMMIT_ID,
      commandDigest: FIRST_COMMAND_DIGEST,
      events: decideDemandEventSourcingCommand(null, {
        commandType: "publication.publish-demand",
        commandVersion: 1,
        demandId: DEMAND_ID,
        eventId: FIRST_EVENT_ID,
        recordedAt: PUBLISHED_AT,
        identityDigest: IDENTITY_DIGEST,
        authorityDigest: AUTHORITY_DIGEST,
      }),
      idempotency: { key: "__proto__", requestDigest: FIRST_COMMAND_DIGEST },
    });
    await eventStore.append(first);
    const second = prepareDemandEventStreamCommit(first.aggregate, {
      commitId: SECOND_COMMIT_ID,
      commandDigest: SECOND_COMMAND_DIGEST,
      events: decideDemandEventSourcingCommand(first.aggregate.state, {
        commandType: "lifecycle.cancel-demand",
        commandVersion: 1,
        demandId: DEMAND_ID,
        eventId: SECOND_EVENT_ID,
        recordedAt: CANCELLED_AT,
        reason: "用户终止该 Demand",
      }),
      idempotency: { key: "constructor", requestDigest: SECOND_COMMAND_DIGEST },
    });
    await eventStore.append(second);

    // 索引随追加发布；它的键字典只认自有键，`__proto__` 不会被原型 setter 吞掉。
    const located = await eventStore.readIndex(DEMAND_ID);
    ok(located);
    equal(located.index.commitSequence, 2);
    equal(Object.getPrototypeOf(located.index.keys), null);
    const committed: readonly (readonly [string, number])[] = [
      ["__proto__", 1],
      ["constructor", 2],
    ];
    for (const [key, sequence] of committed) {
      equal(Object.hasOwn(located.index.keys, key), true);
      equal(located.index.keys[key], sequence);
      const found = await repository.findCommitByIdempotencyKey(key);
      equal(found?.commitSequence, sequence);
      equal(found?.idempotency?.key, key);
    }
    // 没提交过的键：Object.prototype.toString 不是提交序号，查找是未命中而不是 io 失败。
    equal(await repository.findCommitByIdempotencyKey("toString"), null);
    // 带着已加载的聚合查（K19 的短路径）也一样：自有键才算在索引里，原型上的名字是没绑定过的键。
    const loaded = (await repository.load())?.aggregate;
    ok(loaded);
    for (const [key, sequence] of committed) {
      equal(
        (await repository.findCommitByIdempotencyKey(key, { loaded }))?.commitSequence,
        sequence,
      );
    }
    for (const key of ["toString", "hasOwnProperty", "never-committed"]) {
      equal(await repository.findCommitByIdempotencyKey(key, { loaded }), null);
    }
    // 1.2.0 之前的索引解析会吞掉 `__proto__` 这个键，之后的索引一直缺它：头摘要对得上、键字典里却没有。
    // 按这个键查不信索引的"没有"，读完整条流，已提交的命令仍被认出来。
    rewriteIndex(indexFile(fixtureRoot, 2), (document, keys) => ({
      ...document,
      keys: Object.fromEntries(Object.entries(keys).filter(([key]) => key !== "__proto__")),
    }));
    const carried = await eventStore.readIndex(DEMAND_ID);
    equal(carried?.index.commitSequence, 2);
    equal(Object.hasOwn(carried?.index.keys ?? {}, "__proto__"), false);
    equal(Object.hasOwn(carried?.index.keys ?? {}, "constructor"), true);
    equal(
      (await repository.findCommitByIdempotencyKey("__proto__", { loaded }))?.commitSequence,
      1,
    );
    equal(await repository.findCommitByIdempotencyKey("never-committed", { loaded }), null);
  } finally {
    await root.close();
  }
});

test("索引的头落在聚合的摘要链上时，它没有的键就是那段前缀没绑定；接不上聚合时读完整条流（K19）", async (t) => {
  const fixtureRoot = disposableRoot(t, "wakeflow-demand-repository-covered-");
  const root = await RootedDirectory.open(fixtureRoot);
  try {
    const eventStore = new DemandFileEventStore(root);
    const repository = new DemandEventSourcingRepository(root);
    await eventStore.initialize();
    const first = prepareDemandEventStreamCommit(null, {
      commitId: FIRST_COMMIT_ID,
      commandDigest: FIRST_COMMAND_DIGEST,
      events: decideDemandEventSourcingCommand(null, {
        commandType: "publication.publish-demand",
        commandVersion: 1,
        demandId: DEMAND_ID,
        eventId: FIRST_EVENT_ID,
        recordedAt: PUBLISHED_AT,
        identityDigest: IDENTITY_DIGEST,
        authorityDigest: AUTHORITY_DIGEST,
      }),
      idempotency: { key: "first", requestDigest: FIRST_COMMAND_DIGEST },
    });
    await eventStore.append(first);
    const second = prepareDemandEventStreamCommit(first.aggregate, {
      commitId: SECOND_COMMIT_ID,
      commandDigest: SECOND_COMMAND_DIGEST,
      events: decideDemandEventSourcingCommand(first.aggregate.state, {
        commandType: "lifecycle.cancel-demand",
        commandVersion: 1,
        demandId: DEMAND_ID,
        eventId: SECOND_EVENT_ID,
        recordedAt: CANCELLED_AT,
        reason: "用户终止该 Demand",
      }),
      idempotency: { key: "second", requestDigest: SECOND_COMMAND_DIGEST },
    });
    await eventStore.append(second);

    // 为了分得出查找走的是哪条路，从两份索引里去掉第 1 条提交的键：头摘要不变，只有读完整条流还找得到它。
    // 这也是这条短路径信任的边界——头对得上的索引，它的键字典被当作那段前缀的完整记录。
    for (const sequence of [1, 2]) {
      rewriteIndex(indexFile(fixtureRoot, sequence), (document, keys) => ({
        ...document,
        keys: Object.fromEntries(Object.entries(keys).filter(([key]) => key !== "first")),
      }));
    }
    const loaded = second.aggregate;
    const elsewhere = Object.freeze({ ...loaded, lastCommitDigest: IDENTITY_DIGEST });
    const find = async (key: string, aggregate?: typeof loaded) =>
      (
        await repository.findCommitByIdempotencyKey(
          key,
          aggregate === undefined ? undefined : { loaded: aggregate },
        )
      )?.commitSequence ?? null;

    // 索引与聚合停在同一条提交、头摘要相同：索引没有的键就是没绑定，索引有的键照常命中。
    equal(await find("first", loaded), null);
    equal(await find("second", loaded), 2);
    // 没给聚合、聚合的头摘要不是索引的、聚合比索引旧一条：证明不了索引覆盖到哪里，读完整条流。
    equal(await find("first"), 1);
    equal(await find("first", elsewhere), 1);
    equal(await find("first", first.aggregate), 1);

    // 索引落后一条：前缀仍凭索引，它之后的提交逐条读出来查。
    rmSync(indexFile(fixtureRoot, 2));
    equal((await eventStore.readIndex(DEMAND_ID))?.index.commitSequence, 1);
    equal(await find("first", loaded), null);
    equal(await find("second", loaded), 2);
    // 尾部连不到聚合的头：读完整条流。
    equal(await find("first", elsewhere), 1);
    // 索引的头摘要不是这条流第 1 条提交的：它之后的提交接不上它，读完整条流。
    rewriteIndex(indexFile(fixtureRoot, 1), (document) => ({
      ...document,
      lastCommitDigest: AUTHORITY_DIGEST,
      digests: { "1": AUTHORITY_DIGEST },
    }));
    equal((await eventStore.readIndex(DEMAND_ID))?.index.lastCommitDigest, AUTHORITY_DIGEST);
    equal(await find("first", loaded), 1);
    equal(await find("second", loaded), 2);
  } finally {
    await root.close();
  }
});

const WRITER = Object.freeze({
  version: "1.2.0",
  manifestDigest: parseSha256Digest(`sha256:${"e".repeat(64)}`),
});

test("audit 按 commitSequence 列出每条提交的写者戳，盖戳之前的提交读回 null，读取路径原样暴露 commit.writer（C11）", async (t) => {
  const fixtureRoot = disposableRoot(t, "wakeflow-demand-repository-writer-");
  const root = await RootedDirectory.open(fixtureRoot);
  try {
    const eventStore = new DemandFileEventStore(root);
    const repository = new DemandEventSourcingRepository(root);
    await eventStore.initialize();

    const first = prepareDemandEventStreamCommit(null, {
      commitId: FIRST_COMMIT_ID,
      commandDigest: FIRST_COMMAND_DIGEST,
      events: decideDemandEventSourcingCommand(null, {
        commandType: "publication.publish-demand",
        commandVersion: 1,
        demandId: DEMAND_ID,
        eventId: FIRST_EVENT_ID,
        recordedAt: PUBLISHED_AT,
        identityDigest: IDENTITY_DIGEST,
        authorityDigest: AUTHORITY_DIGEST,
      }),
    });
    await eventStore.append(first);
    const second = prepareDemandEventStreamCommit(first.aggregate, {
      commitId: SECOND_COMMIT_ID,
      commandDigest: SECOND_COMMAND_DIGEST,
      events: decideDemandEventSourcingCommand(first.aggregate.state, {
        commandType: "lifecycle.cancel-demand",
        commandVersion: 1,
        demandId: DEMAND_ID,
        eventId: SECOND_EVENT_ID,
        recordedAt: CANCELLED_AT,
        reason: "用户终止该 Demand",
      }),
      writer: WRITER,
    });
    await eventStore.append(second);

    const audited = await repository.audit();
    equal(audited.replayedCommitCount, 2);
    deepEqual(audited.writers, [null, WRITER]);
    equal(Object.isFrozen(audited.writers), true);
    deepEqual((await repository.findCommitById(SECOND_COMMIT_ID))?.writer, WRITER);
    equal(Object.hasOwn((await repository.findCommitById(FIRST_COMMIT_ID)) ?? {}, "writer"), false);
    equal(
      (await repository.load())?.aggregate.lastCommitDigest,
      audited.aggregate.lastCommitDigest,
    );
  } finally {
    await root.close();
  }
});
