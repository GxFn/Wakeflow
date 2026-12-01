import { deepEqual, equal, rejects } from "node:assert/strict";
import { chmodSync, copyFileSync, mkdirSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";

import type { WakeflowDurableId } from "../../../src/contracts/identity/wakeflow-durable-id.js";
import { computeCanonicalJsonSha256Digest } from "../../../src/foundation/crypto/canonical-json-sha256.js";
import { ModuleError } from "../../../src/foundation/error/module-error.js";
import { RootedDirectory } from "../../../src/foundation/filesystem/rooted-directory.js";
import { parseUtcInstant } from "../../../src/foundation/time/utc-instant.js";
import { DemandEventSourcingRepository } from "../../../src/governance/demand/event-sourcing/demand-event-sourcing-repository.js";
import { inspectDemandEventSourcingRootInventory } from "../../../src/governance/demand/event-sourcing/demand-event-sourcing-root-inventory.js";
import { demandFinalRootRef } from "../../../src/kernel/layout.js";
import {
  buildDemandResultReviewSnapshotFromHistory,
  readArchivedDemandResultReviewSnapshot,
  readArchivedDemandTargetResultHistory,
  readDemandResultReviewSnapshot,
  readDemandResultReviewSnapshotAt,
} from "../../../src/governance/demand/demand-result-review-snapshot.js";
import { TaskPackageProjectionStore } from "../../../src/governance/demand/task-package-projection-store.js";
import { OperationAbortedError } from "../../../src/foundation/node/abort-signal.js";
import { isWakeflowError } from "../../../src/kernel/error.js";
import { useDisposableDurability } from "../../support/disposable-durability.js";
import { disposableRoot } from "../../support/temp-root.js";
import {
  cleanupDeliveryWorkspaceFixture,
  createDeliveryWorkspaceFixture,
  deliverFixtureTarget,
} from "../delivery/delivery-workspace.fixture.js";
import {
  importFixtureImplementationResult,
  registerFixtureControllerWindow,
} from "../review/controller-implementation-review-decision-service.fixture.js";

/**
 * 级别 1（组件）：结果审查快照从同一条事件流零写重建；工具读快照的入口 `readDemandResultReviewSnapshotAt`
 * 在重建不出时只给一个公开回答 `io-failure/result-review-snapshot`（open-items G17，主题 C 批 N）；归档的读法
 * 读出的完整历史与活动根读出的同一份历史相同（1.4.8：完成的返回由它算判断）。
 */

useDisposableDurability();

const REPORTED_AT = parseUtcInstant("2026-08-29T12:10:00.000Z");

async function openDemandRoot(
  workspacePath: string,
  demandId: WakeflowDurableId<"demand">,
): Promise<RootedDirectory> {
  return RootedDirectory.open(path.join(workspacePath, ...demandFinalRootRef(demandId).split("/")));
}

async function withDemandRoot<Result>(
  workspacePath: string,
  demandId: WakeflowDurableId<"demand">,
  use: (root: RootedDirectory) => Promise<Result>,
): Promise<Result> {
  const root = await openDemandRoot(workspacePath, demandId);
  try {
    return await use(root);
  } finally {
    await root.close();
  }
}

test("Demand Result Review Snapshot从同一Event Stream零写重建当前审查输入", async () => {
  const fixture = await createDeliveryWorkspaceFixture();
  try {
    await registerFixtureControllerWindow(fixture);
    const delivered = await deliverFixtureTarget(fixture);
    const prepared = await withDemandRoot(
      fixture.workspacePath,
      fixture.demandId,
      async (demandRoot) => {
        const awaiting = await readDemandResultReviewSnapshot(demandRoot);
        const awaitingTarget = awaiting.targets[0];
        if (awaitingTarget?.status !== "awaiting-result") {
          throw new Error("Expected awaiting-result review target.");
        }
        const loadedTaskPackage = await new TaskPackageProjectionStore(demandRoot).load(
          awaitingTarget.taskPackage.taskPackageId,
          {
            expectedTaskPackageDigest: awaitingTarget.taskPackage.digest,
          },
        );
        return { awaitingTarget, loadedTaskPackage };
      },
    );
    equal(prepared.awaitingTarget.phase, "host-effect-accepted");
    equal(Object.hasOwn(prepared.awaitingTarget, "targetResult"), false);
    equal(Object.hasOwn(prepared.awaitingTarget.taskPackage, "objective"), false);

    await importFixtureImplementationResult(fixture, delivered, { reportedAt: REPORTED_AT });

    const observed = await withDemandRoot(
      fixture.workspacePath,
      fixture.demandId,
      async (demandRoot) => {
        const before = await inspectDemandEventSourcingRootInventory(demandRoot);
        const first = await readDemandResultReviewSnapshot(demandRoot);
        const second = await readDemandResultReviewSnapshot(demandRoot);
        const after = await inspectDemandEventSourcingRootInventory(demandRoot);
        return { before, first, second, after };
      },
    );
    const { before, first, second, after } = observed;

    deepEqual(second, first);
    equal(Object.isFrozen(first), true);
    equal(Object.isFrozen(first.targets), true);
    equal(first.targets.length, 1);
    const target = first.targets[0];
    if (target?.status !== "reported") {
      throw new Error("Expected reported review target.");
    }
    equal(Object.isFrozen(target), true);
    equal(target.outcome, "completed");
    equal(target.taskPackage.taskPackageId, fixture.taskPackageId);
    equal(target.targetResult.targetTaskId, fixture.targetTaskId);
    equal(
      target.taskPackageSourceEvent.streamRevision < target.targetResultSourceEvent.streamRevision,
      true,
    );
    const { reviewUnitDigest, ...unitBasis } = target;
    equal(reviewUnitDigest, computeCanonicalJsonSha256Digest(unitBasis));
    const { snapshotDigest, ...snapshotBasis } = first;
    equal(snapshotDigest, computeCanonicalJsonSha256Digest(snapshotBasis));
    equal(Object.hasOwn(first, "allowedDecisions"), false);
    equal(Object.hasOwn(first, "reviewCandidate"), false);
    equal(Object.hasOwn(first, "nextAction"), false);
    deepEqual(after, before);
  } finally {
    await cleanupDeliveryWorkspaceFixture(fixture);
  }
});

test("快照重建不出时工具入口只给 io-failure/result-review-snapshot，位置是调用方给的路径，快照的原因是 causeReason；中止照原样上抛（G17）", async (t) => {
  const root = await RootedDirectory.open(disposableRoot(t, "wakeflow-review-snapshot-at-"));
  try {
    // 没有事件流的根：快照读不出流，快照自己的错误留作 cause。
    const refusal = await readDemandResultReviewSnapshotAt(root, "$request.demandId").then(
      () => null,
      (error: unknown) => error,
    );
    if (!isWakeflowError(refusal)) throw new Error("Expected a Wakeflow refusal.");
    const cause = refusal.cause;
    if (!(cause instanceof ModuleError)) throw new Error("Expected the snapshot error as cause.");
    equal(cause.code, "wakeflow-demand-result-review-snapshot");
    const details = refusal.toPublicDetails();
    deepEqual(
      [details.code, details.reason, details.path, details.causeReason],
      ["io-failure", "result-review-snapshot", "$request.demandId", cause.reason],
    );
    equal(
      await readDemandResultReviewSnapshotAt(root, "$demandRoot").then(
        () => null,
        (error: unknown) => (isWakeflowError(error) ? error.path : null),
      ),
      "$demandRoot",
    );
    const aborted = new AbortController();
    aborted.abort();
    await rejects(
      readDemandResultReviewSnapshotAt(root, "$request.demandId", aborted.signal),
      (error: unknown) => error instanceof OperationAbortedError,
    );
  } finally {
    await root.close();
  }
});

test("归档评审快照读不出空的 payload：带原因的模块错误，归档观察与阅读页按读不出计", async () => {
  const fixtureRoot = mkdtempSync(path.join(os.tmpdir(), "wakeflow-archived-review-empty-"));
  const root = await RootedDirectory.open(fixtureRoot);
  try {
    // 空的归档 payload 没有提交目录：读出提交的事件存储自己报出原因，调用方只看有没有原因。
    await rejects(
      readArchivedDemandResultReviewSnapshot(root),
      (error: unknown) => error instanceof ModuleError && error.reason.length > 0,
    );
  } finally {
    await root.close();
    rmSync(fixtureRoot, { recursive: true, force: true });
  }
});

/** 把一份 golden 语料的提交文件物化成事件流目录：活动根要私有模式，归档的 payload 是普通权限的可移植副本。 */
function materializeCorpus(root: string, corpus: string, mode: "private" | "portable"): void {
  const commits = path.join(root, "event-sourcing", "commits");
  mkdirSync(commits, { recursive: true });
  if (mode === "private") {
    chmodSync(path.join(root, "event-sourcing"), 0o700);
    chmodSync(commits, 0o700);
  }
  for (const file of readdirSync(corpus).sort()) {
    const target = path.join(commits, file.replace(/\.commit$/u, ".json"));
    copyFileSync(path.join(corpus, file), target);
    if (mode === "private") chmodSync(target, 0o600);
  }
}

test("归档的读法读出的完整历史与活动根读出的同一份历史相同，受管证据的清单也在里面（1.4.8）", async (t) => {
  const corpus = path.join(
    process.cwd(),
    "tests",
    "governance",
    "demand",
    "event-sourcing",
    "golden-replay",
    "2026-09-25-implementation-and-test",
  );
  const activePath = disposableRoot(t, "wakeflow-active-history-");
  const payloadPath = disposableRoot(t, "wakeflow-archived-history-");
  materializeCorpus(activePath, corpus, "private");
  materializeCorpus(payloadPath, corpus, "portable");
  const active = await RootedDirectory.open(activePath);
  t.after(() => active.close());
  const payload = await RootedDirectory.open(payloadPath);
  t.after(() => payload.close());
  const fromActive = await new DemandEventSourcingRepository(active).auditTargetResultHistory();
  const fromArchive = await readArchivedDemandTargetResultHistory(payload);
  deepEqual(fromArchive, fromActive);
  equal(fromArchive.managedEvidence.length, 12);
  equal(fromArchive.targetReviewDecisions.length, 2);
  deepEqual(
    await readArchivedDemandResultReviewSnapshot(payload),
    buildDemandResultReviewSnapshotFromHistory(fromActive),
  );
});
