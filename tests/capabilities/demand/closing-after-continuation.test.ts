import { deepEqual, equal, rejects } from "node:assert/strict";
import { chmodSync, mkdirSync, rmdirSync, statSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";

import { CONTINUE_DEMAND_TOOL } from "../../../src/capabilities/demand/tool.js";
import { RECORD_EVIDENCE_TOOL } from "../../../src/capabilities/evidence/tool.js";
import {
  IMPLEMENTATION_REVIEW_DECISION_TOOL,
  IMPORT_TARGET_RESULT_TOOL,
} from "../../../src/capabilities/result-review/tool.js";
import { parseWakeflowDurableIdOfKind } from "../../../src/contracts/identity/wakeflow-durable-id.js";
import { parseSha256Digest } from "../../../src/foundation/crypto/sha256.js";
import { filesystemMutation } from "../../../src/foundation/filesystem/filesystem-mutation.js";
import { RootedDirectory } from "../../../src/foundation/filesystem/rooted-directory.js";
import { parseUtcInstant } from "../../../src/foundation/time/utc-instant.js";
import { executeDemandEventSourcingCommand } from "../../../src/governance/demand/event-sourcing/demand-event-sourcing-command-handler.js";
import { DemandEventSourcingRepository } from "../../../src/governance/demand/event-sourcing/demand-event-sourcing-repository.js";
import { WakeflowError } from "../../../src/kernel/error.js";
import { deriveDurableId } from "../../../src/kernel/ids.js";
import { demandFinalRootRef } from "../../../src/kernel/layout.js";
import { fileSelection } from "../../governance/evidence-publication/managed-evidence-capture-planning-service.fixture.js";
import {
  cleanupAcceptedDemandCompletionWorkspaceFixture,
  createAcceptedDemandCompletionWorkspaceFixture,
} from "../../governance/lifecycle/demand-completion-service.fixture.js";
import { createImplementationTargetResultReportContentFixture } from "../../governance/result/implementation-target-result-report.fixture.js";
import { loadFixtureTaskPackage } from "../../governance/review/controller-implementation-review-decision-service.fixture.js";
import { useDisposableDurability } from "../../support/disposable-durability.js";
import { CODEX_TEST_HOST_RUNTIME } from "../../support/host-runtimes.js";
import {
  cancel,
  complete,
  continueDemand,
  type Fixture,
  manifestFile,
  previewCancel,
} from "./closing-after-continuation.fixture.js";

useDisposableDurability();

/**
 * 2 级（能力）：一条 Demand 的收尾（1.4.12 批 E2a，L10 G1、D1、DE2）。每件事都经公共工具，记录出自真实的写者：
 *
 * - 取消与完成带同一份"需要你看的"；续接过的 Demand 不再把上一次收尾已经报过的回答算进来（升级经事件命令写下，
 *   回答经 `wakeflow_continue_demand` 的 record-decision）。
 * - 已归档的 Demand 上的导入、决定与证据记录得到 `demand-archived` 与归档的结局，不再是"重试或手改都修不好"的
 *   根拒绝。
 * - 续接过的 Demand 的根打不开时决定得到根的拒绝，不是 `demand-archived`；计划的归档位置被占时预览报
 *   `archive-conflict`；提交之后才读不出上一份清单时取消照样成立，报 `archive-manifest-unreadable`。
 *
 * 续接之后先要规划、上一份清单坏了与搁置之后的回答在 `closing-after-continuation-planning.test.ts`。
 */

const ESCALATED_AT = parseUtcInstant("2026-08-29T12:30:00.000Z");

/** 一次 review-decision 来源的升级，经 Demand 自己的事件命令写下（与 `service.test.ts` 同一种写法）。 */
async function escalate(fixture: Fixture, tag = "closing-escalation"): Promise<void> {
  const demandId = fixture.demandId;
  const demandRoot = await RootedDirectory.open(
    path.join(fixture.workspacePath, ...demandFinalRootRef(demandId).split("/")),
  );
  try {
    const repository = new DemandEventSourcingRepository(demandRoot);
    const loaded = await repository.load();
    if (loaded === null) throw new Error("Expected a loaded aggregate.");
    await executeDemandEventSourcingCommand(
      repository,
      {
        commandType: "lifecycle.escalate-demand",
        commandVersion: 1,
        demandId,
        eventId: deriveDurableId("demand-event", tag, demandId),
        recordedAt: ESCALATED_AT,
        escalation: {
          issue: "The accepted result leaves an open question about the rollout window.",
          requirementRefs: [],
          evidence: [],
          options: [
            { option: "Ship now", impact: "Rollout during business hours." },
            { option: "Wait for the window", impact: "One extra day." },
          ],
          recommendation: "Wait for the window.",
          source: {
            kind: "review-decision",
            targetTaskId: parseWakeflowDurableIdOfKind(fixture.targetTaskId, "target-task"),
            targetReviewDecisionId: parseWakeflowDurableIdOfKind(
              `target-review-decision_${"1".repeat(8)}-1111-4111-8111-${"1".repeat(12)}`,
              "target-review-decision",
            ),
            decisionDigest: parseSha256Digest(`sha256:${"1".repeat(64)}`),
          },
        },
      },
      {
        commitId: deriveDurableId("demand-event-commit", tag, demandId),
        expectedStreamRevision: loaded.aggregate.streamRevision,
      },
    );
  } finally {
    await demandRoot.close();
  }
}

async function answer(fixture: Fixture): Promise<void> {
  const request = {
    root: fixture.workspacePath,
    demandId: fixture.demandId,
    action: "record-decision",
    decision: { text: "Wait for the window.", chosenOption: "Wait for the window" },
  } as const;
  const preview = await CONTINUE_DEMAND_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
    ...request,
    mode: "preview",
  });
  if (preview.kind !== "WakeflowDemandContinuationPreview" || preview.planDigest === null)
    throw new Error("Expected a ready decision plan.");
  const decided = await CONTINUE_DEMAND_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
    ...request,
    mode: "apply",
    planDigest: preview.planDigest,
  });
  equal(
    decided.kind === "WakeflowDemandContinuationMutation" && decided.disposition,
    "decision-recorded",
  );
}

function isArchivedRefusal(outcome: "completed" | "cancelled", demandId: string) {
  return (error: unknown) =>
    error instanceof WakeflowError &&
    error.code === "precondition-failed" &&
    error.reason === "demand-archived" &&
    error.path === "$request.demandId" &&
    JSON.stringify(error.toPublicDetails().details) === JSON.stringify({ outcome, demandId });
}

test("取消与完成带同一份清单；续接过的 Demand 只数上一次收尾之后的回答；已归档的 Demand 上的导入、决定与证据记录得到 demand-archived 与结局", async (t) => {
  const fixture = await createAcceptedDemandCompletionWorkspaceFixture();
  t.after(() => cleanupAcceptedDemandCompletionWorkspaceFixture(fixture));
  const root = fixture.workspacePath;
  const demandId = fixture.demandId;
  // 导入请求在根还在时备好（报告内容要读任务包）；归档之后原样再送。
  const taskPackage = await loadFixtureTaskPackage(
    fixture,
    fixture.delivered.envelope.target.taskPackageId,
  );
  const importRequest = {
    root,
    demandId,
    idempotencyKey: "closing-import-after-archive",
    deliveryId: fixture.delivered.prepared.delivery.deliveryId,
    claimDigest: fixture.delivered.prepared.permit.fence.claimDigest,
    report: {
      workType: "implementation",
      content: createImplementationTargetResultReportContentFixture(taskPackage, fixture.evidence),
    },
  } as const;

  await escalate(fixture);
  await answer(fixture);
  const completed = await complete(fixture);
  equal(completed.attention.answersRecorded, 1);

  await rejects(
    IMPLEMENTATION_REVIEW_DECISION_TOOL.run(CODEX_TEST_HOST_RUNTIME, fixture.decisionRequest),
    isArchivedRefusal("completed", demandId),
  );
  await rejects(
    IMPORT_TARGET_RESULT_TOOL.run(CODEX_TEST_HOST_RUNTIME, importRequest),
    isArchivedRefusal("completed", demandId),
  );
  // 证据的计划先打开 Demand：同一个拒绝，不再是 demand-authority。
  await rejects(
    RECORD_EVIDENCE_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
      root,
      demandId,
      mode: "preview",
      selection: fileSelection("artifacts/test-run/logs/report.txt"),
    }),
    isArchivedRefusal("completed", demandId),
  );

  await continueDemand(fixture);
  // 续接之后又升级并回答一次：这一次算，上一次收尾已经报过的那个不再算——是 1，不是 2 也不是 0。
  await escalate(fixture, "closing-escalation-after-continuation");
  await answer(fixture);
  const cancelled = await cancel(fixture);
  equal(cancelled.disposition, "cancelled");
  // 取消也带"需要你看的"，与完成同一种形状。
  deepEqual(
    [
      cancelled.attention.state,
      [...cancelled.attention.lines],
      cancelled.attention.omitted,
      cancelled.attention.page,
      cancelled.attention.answersRecorded,
    ],
    ["none", [], 0, `${cancelled.archive.archiveRef}.md`, 1],
  );
  equal(cancelled.earlierArchive, undefined);

  await rejects(
    IMPLEMENTATION_REVIEW_DECISION_TOOL.run(CODEX_TEST_HOST_RUNTIME, fixture.decisionRequest),
    isArchivedRefusal("cancelled", demandId),
  );
});

test("续接过的 Demand：根打不开时决定得到根的拒绝而不是 demand-archived；计划的归档位置被占时预览报 archive-conflict；提交之后才读不出上一份清单时取消照样成立并报 archive-manifest-unreadable", async (t) => {
  const fixture = await createAcceptedDemandCompletionWorkspaceFixture();
  t.after(() => cleanupAcceptedDemandCompletionWorkspaceFixture(fixture));
  const demandId = fixture.demandId;
  const firstRef = (await complete(fixture)).archive.archiveRef;
  await continueDemand(fixture);

  // 活动的、续接过的 Demand 根还在，只是打不开：那是根的问题，不是"已归档"。
  const demandRoot = path.join(fixture.workspacePath, ...demandFinalRootRef(demandId).split("/"));
  chmodSync(demandRoot, 0o755);
  try {
    await rejects(
      IMPLEMENTATION_REVIEW_DECISION_TOOL.run(CODEX_TEST_HOST_RUNTIME, fixture.decisionRequest),
      (error: unknown) =>
        error instanceof WakeflowError &&
        error.code === "root-invalid" &&
        error.reason === "demand-root",
    );
  } finally {
    chmodSync(demandRoot, 0o700);
  }

  const planned = (await previewCancel(fixture)).archiveRef;
  if (planned === null) throw new Error("Expected a planned archive.");
  const occupied = path.join(fixture.fixtureRoot, "wakeflow-ledger", ...planned.split("/"));
  mkdirSync(occupied, { mode: 0o700 });
  try {
    const preview = await previewCancel(fixture);
    deepEqual([preview.status, preview.blockers.includes("archive-conflict")], ["blocked", true]);
  } finally {
    rmdirSync(occupied);
  }

  // 终态落下、生命周期日志删掉之后，上一份清单才变得读不出：结果只报出它，取消不因它失败。
  const manifest = manifestFile(fixture, firstRef);
  const mode = statSync(manifest).mode & 0o777;
  const journal = path.join("lifecycle", `${demandId}.json`);
  const unlink = filesystemMutation.unlink;
  t.mock.method(filesystemMutation, "unlink", async (target: string) => {
    await unlink.call(filesystemMutation, target);
    if (target.endsWith(journal)) chmodSync(manifest, 0o000);
  });
  try {
    const cancelled = await cancel(fixture);
    equal(cancelled.disposition, "cancelled");
    deepEqual(
      { ...cancelled.earlierArchive },
      { archiveRef: firstRef, issue: "archive-manifest-unreadable" },
    );
  } finally {
    chmodSync(manifest, mode);
  }
});
