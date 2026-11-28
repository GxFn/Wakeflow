import { deepEqual, equal, rejects } from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";

import type { WakeflowDurableId } from "../../../src/contracts/identity/wakeflow-durable-id.js";
import { computeCanonicalJsonSha256Digest } from "../../../src/foundation/crypto/canonical-json-sha256.js";
import { ModuleError } from "../../../src/foundation/error/module-error.js";
import { RootedDirectory } from "../../../src/foundation/filesystem/rooted-directory.js";
import { parseUtcInstant } from "../../../src/foundation/time/utc-instant.js";
import { inspectDemandEventSourcingRootInventory } from "../../../src/governance/demand/event-sourcing/demand-event-sourcing-root-inventory.js";
import { demandFinalRootRef } from "../../../src/kernel/layout.js";
import {
  readArchivedDemandResultReviewSnapshot,
  readDemandResultReviewSnapshot,
} from "../../../src/governance/demand/demand-result-review-snapshot.js";
import { TaskPackageProjectionStore } from "../../../src/governance/demand/task-package-projection-store.js";
import { useDisposableDurability } from "../../support/disposable-durability.js";
import {
  cleanupDeliveryWorkspaceFixture,
  createDeliveryWorkspaceFixture,
  deliverFixtureTarget,
} from "../delivery/delivery-workspace.fixture.js";
import {
  importFixtureImplementationResult,
  registerFixtureControllerWindow,
} from "../review/controller-implementation-review-decision-service.fixture.js";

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
