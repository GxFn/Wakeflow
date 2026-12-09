import { deepEqual, equal, rejects } from "node:assert/strict";
import {
  existsSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { test } from "node:test";
import {
  cancellationReasonBlockers,
  deriveCancellationWithdrawalReason,
} from "../../../src/capabilities/demand/decide.js";
import {
  CANCEL_DEMAND_TOOL,
  COMPLETE_DEMAND_TOOL,
  CONTINUE_DEMAND_TOOL,
} from "../../../src/capabilities/demand/tool.js";
import { parseSha256Digest } from "../../../src/foundation/crypto/sha256.js";
import { parseWakeflowDurableIdOfKind } from "../../../src/contracts/identity/wakeflow-durable-id.js";
import { TEST_CONTRACT_STEP_MAXIMUM } from "../../../src/contracts/vocabulary/test-step-vocabulary.js";
import { LedgerAuthorityStore } from "../../../src/governance/ledger/ledger-authority-store.js";
import { STATUS_TOOL } from "../../../src/capabilities/observation/tool.js";
import { IMPLEMENTATION_REVIEW_DECISION_TOOL } from "../../../src/capabilities/result-review/tool.js";
import { PLAN_TARGET_TASK_TOOL } from "../../../src/capabilities/tasking/tool.js";
import type { WakeflowDurableId } from "../../../src/contracts/identity/wakeflow-durable-id.js";
import { RootedDirectory } from "../../../src/foundation/filesystem/rooted-directory.js";
import { parseUtcInstant } from "../../../src/foundation/time/utc-instant.js";
import { executeDemandEventSourcingCommand } from "../../../src/governance/demand/event-sourcing/demand-event-sourcing-command-handler.js";
import { DemandEventSourcingRepository } from "../../../src/governance/demand/event-sourcing/demand-event-sourcing-repository.js";
import { assertNoActiveDemand } from "../../../src/governance/demand/publication/demand-active-guard.js";
import { WakeflowError } from "../../../src/kernel/error.js";
import { deriveDurableId } from "../../../src/kernel/ids.js";
import {
  demandFinalRootRef,
  demandLifecycleJournalRef,
  workClaimRef,
} from "../../../src/kernel/layout.js";
import { readRequirementClaimState } from "../../../src/governance/ledger/requirement-board.js";
import {
  cleanupDeliveryWorkspaceFixture,
  createDeliveryWorkspaceFixture,
  deliverFixtureTarget,
  prepareFixtureDelivery,
} from "../../governance/delivery/delivery-workspace.fixture.js";
import { createImplementationTargetResultReportContentFixture } from "../../governance/result/implementation-target-result-report.fixture.js";
import {
  fixtureImplementationDecisionRequest,
  importFixtureImplementationResult,
  inspectFixtureReview,
  landFixtureTargetCompletion,
  loadFixtureTaskPackage,
  recordFixtureEvidence,
  registerFixtureControllerWindow,
} from "../../governance/review/controller-implementation-review-decision-service.fixture.js";
import {
  cleanupAcceptedDemandCompletionWorkspaceFixture,
  createAcceptedDemandCompletionWorkspaceFixture,
} from "../../governance/lifecycle/demand-completion-service.fixture.js";
import {
  cleanupTargetTaskPlanningWorkspaceFixture,
  createTargetTaskPlanningWorkspaceFixture,
  PLANNING_REPOSITORY_ID,
  PLANNING_REQUIREMENT_ID,
  PLANNING_WINDOW_ID,
} from "../../governance/tasking/target-task-planning-service.fixture.js";
import { placePendingClaimState } from "../../governance/demand/requirement-board.fixture.js";
import {
  FIXTURE_REQUIREMENT_MARKDOWN,
  fixtureDocuments,
  publishFixtureRequirement,
} from "../../governance/ledger/requirement-package.fixture.js";
import { useDisposableDurability } from "../../support/disposable-durability.js";
import { DISPOSABLE_ROOT_OPTIONS } from "../../support/prepared-workspace.js";
import { CODEX_TEST_HOST_RUNTIME } from "../../support/host-runtimes.js";
import { damageCommitAfterNextAppend } from "./commit-damage.fixture.js";

useDisposableDurability();

/** 公开结果经 Schema 准入后是无原型的对象：比较内容时先转成普通 JSON 值。 */
function plainValue<Value>(value: Value): Value {
  return JSON.parse(JSON.stringify(value)) as Value;
}

/** 一个 Demand 的归档修订目录（十位数字）；旁边的 `<修订号>.md` 是人读页面，不是归档。 */
function archiveRevisions(directory: string): readonly string[] {
  return readdirSync(directory)
    .filter((name) => /^[0-9]{10}$/u.test(name))
    .sort();
}

/**
 * demand 切片效果：升级后路由 awaiting-decision 且完成被阻塞；记录决定后完成即归档
 * （终态事件、归档包、需求包 archived、活动根删除、日志清理、recover）；continue 从归档
 * 重开并要求先规划；取消释放声明并撤回需求包；取消后不能再 continue；删根中断留下的残根
 * 由 recover 按日志与已封归档清除（W19）；取消理由按码点截断进看板（W20）；提交之后与计划时快照重建
 * 不出的公开回答（G17）；完成的返回带着"需要你看的"（1.4.8：从封好的归档算出，apply 与 recover 相同，归档
 * 读不回时说没算出来，完成照样成立）。级别 2（能力）。
 */

const OWNER_POD_ID = "pod_99999999-9999-4999-8999-999999999999";

/** 每个条目的类型、权限、mtime 与文件内容：预览若改写任何已有文件，快照即不同。 */
function snapshotTree(root: string): Record<string, string> {
  const result: Record<string, string> = {};
  const visit = (current: string, ref: string): void => {
    const stat = lstatSync(current, { bigint: true });
    const kind = stat.isDirectory() ? "directory" : stat.isFile() ? "file" : "other";
    const content = kind === "file" ? readFileSync(current).toString("base64") : "";
    result[ref] = [kind, Number(stat.mode & 0o777n), stat.mtimeNs, content].join(":");
    if (kind !== "directory") return;
    for (const name of readdirSync(current).sort())
      visit(path.join(current, name), `${ref}/${name}`);
  };
  if (existsSync(root)) visit(root, ".");
  return result;
}

const ESCALATED_AT = parseUtcInstant("2026-08-29T12:30:00.000Z");

function demandRootExists(workspacePath: string, demandId: WakeflowDurableId<"demand">): boolean {
  return existsSync(path.join(workspacePath, ...demandFinalRootRef(demandId).split("/")));
}

async function escalate(
  workspacePath: string,
  demandId: WakeflowDurableId<"demand">,
  targetTaskId: string,
) {
  const demandRoot = await RootedDirectory.open(
    path.join(workspacePath, ...demandFinalRootRef(demandId).split("/")),
  );
  try {
    const repository = new DemandEventSourcingRepository(demandRoot);
    const loaded = await repository.load();
    if (loaded === null) throw new Error("Expected a loaded aggregate.");
    const eventId = deriveDurableId("demand-event", "test-escalation", demandId);
    await executeDemandEventSourcingCommand(
      repository,
      {
        commandType: "lifecycle.escalate-demand",
        commandVersion: 1,
        demandId,
        eventId,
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
            targetTaskId: parseWakeflowDurableIdOfKind(targetTaskId, "target-task"),
            targetReviewDecisionId: parseWakeflowDurableIdOfKind(
              `target-review-decision_${"1".repeat(8)}-1111-4111-8111-${"1".repeat(12)}`,
              "target-review-decision",
            ),
            decisionDigest: parseSha256Digest(`sha256:${"1".repeat(64)}`),
          },
        },
      },
      {
        commitId: deriveDurableId("demand-event-commit", "test-escalation", demandId),
        expectedStreamRevision: loaded.aggregate.streamRevision,
      },
    );
    return eventId;
  } finally {
    await demandRoot.close();
  }
}

/** 活动根里第一条受管证据的第一个负载文件（复审 G6 的篡改用例）。 */
function firstEvidencePayloadFile(root: string): string {
  const pending = [path.join(root, ".wakeflow-active")];
  while (pending.length > 0) {
    const directory = pending.pop() as string;
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      const candidate = path.join(directory, entry.name);
      if (entry.isDirectory()) {
        pending.push(candidate);
      } else if (
        entry.isFile() &&
        candidate.includes(`${path.sep}managed-evidence${path.sep}`) &&
        candidate.includes(`${path.sep}payload${path.sep}`)
      ) {
        return candidate;
      }
    }
  }
  throw new Error("no managed evidence payload in the fixture");
}

test("升级阻塞完成；记录决定后完成即归档、recover 幂等、continue 重开、取消撤回需求包", async () => {
  const fixture = await createAcceptedDemandCompletionWorkspaceFixture();
  try {
    const root = fixture.workspacePath;
    const demandId = fixture.demandId;
    const ledgerArchives = path.join(fixture.fixtureRoot, "wakeflow-ledger", "archives", demandId);

    await escalate(root, demandId, fixture.targetTaskId);
    const awaiting = await STATUS_TOOL.run(CODEX_TEST_HOST_RUNTIME, { root, demandId });
    if (awaiting.route === null) throw new Error("Expected an active route.");
    equal(awaiting.route.disposition, "awaiting-decision");
    equal(awaiting.next.owner, "user");
    equal(awaiting.next.suggestedTool, "wakeflow_continue_demand");

    const blockedCompletion = await COMPLETE_DEMAND_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
      root,
      mode: "preview",
      demandId,
    });
    if (blockedCompletion.kind !== "WakeflowDemandCompletionPreview")
      throw new Error("Expected a preview.");
    equal(blockedCompletion.status, "blocked");
    equal(blockedCompletion.blockers.includes("awaiting-decision"), true);

    const decisionPreview = await CONTINUE_DEMAND_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
      root,
      mode: "preview",
      demandId,
      action: "record-decision",
      decision: { text: "Wait for the window.", chosenOption: "Wait for the window" },
    });
    if (
      decisionPreview.kind !== "WakeflowDemandContinuationPreview" ||
      decisionPreview.planDigest === null
    )
      throw new Error("Expected a ready decision plan.");
    const decided = await CONTINUE_DEMAND_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
      root,
      mode: "apply",
      demandId,
      action: "record-decision",
      decision: { text: "Wait for the window.", chosenOption: "Wait for the window" },
      planDigest: decisionPreview.planDigest,
    });
    if (decided.kind !== "WakeflowDemandContinuationMutation")
      throw new Error("Expected a mutation.");
    equal(decided.disposition, "decision-recorded");
    equal(decided.next.frontier, "demand-completion-preflight");

    // 复审 G6：受管证据的负载字节在完成路径上重新哈希——改一个字节，preview 的 evidence-integrity 门失败并点名
    // `<evidenceId>:<ref>`；改回去才通过。
    const payloadFile = firstEvidencePayloadFile(root);
    const original = readFileSync(payloadFile);
    writeFileSync(payloadFile, Buffer.concat([original, Buffer.from("x")]));
    const tampered = await COMPLETE_DEMAND_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
      root,
      mode: "preview",
      demandId,
    });
    if (tampered.kind !== "WakeflowDemandCompletionPreview") throw new Error("Expected a preview.");
    const integrity = tampered.verify?.gates.find((gate) => gate.gate === "evidence-integrity");
    equal(integrity?.status, "fail");
    equal(integrity?.detail?.includes(":"), true, "the failing evidence and file are named");
    writeFileSync(payloadFile, original);

    const ledgerRoot = path.join(fixture.fixtureRoot, "wakeflow-ledger");
    const beforeApply = [snapshotTree(root), snapshotTree(ledgerRoot)];
    const preview = await COMPLETE_DEMAND_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
      root,
      mode: "preview",
      demandId,
    });
    if (preview.kind !== "WakeflowDemandCompletionPreview") throw new Error("Expected a preview.");
    if (preview.planDigest === null) throw new Error(preview.blockers.join(","));
    equal(
      preview.verify?.gates.every((gate) => gate.status === "pass"),
      true,
    );
    deepEqual([snapshotTree(root), snapshotTree(ledgerRoot)], beforeApply, "preview wrote");
    equal(existsSync(ledgerArchives), false);

    await rejects(
      COMPLETE_DEMAND_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
        root,
        mode: "apply",
        demandId,
        planDigest: `sha256:${"f".repeat(64)}`,
      }),
      (error: unknown) => error instanceof WakeflowError && error.reason === "plan-drift",
    );
    const completed = await COMPLETE_DEMAND_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
      root,
      mode: "apply",
      demandId,
      planDigest: preview.planDigest,
    });
    if (completed.kind !== "WakeflowDemandCompletionMutation")
      throw new Error("Expected a mutation.");
    equal(completed.disposition, "completed");
    equal(completed.package.status, "archived");
    equal(completed.releasedClaims, 0);
    // 1.4.12 批 E2a（L10 C1）：完成归档之后没有 Controller 的下一步——续接从使用者的愿望开始（下面的 continue
    // 预览照样 ready）。
    deepEqual(
      { ...completed.next, blockers: [...completed.next.blockers] },
      { frontier: null, owner: "none", suggestedTool: null, blockers: [] },
    );
    equal(demandRootExists(root, demandId), false, "active root survived");
    equal(
      existsSync(path.join(root, ...demandLifecycleJournalRef(demandId).split("/"))),
      false,
      "journal survived",
    );
    // 一份封存的归档，旁边是它的人读页面（1.4 第 3 段）；页面不算归档。
    deepEqual(archiveRevisions(ledgerArchives).length, 1);
    deepEqual(
      readdirSync(ledgerArchives).sort(),
      archiveRevisions(ledgerArchives).flatMap((revision) => [revision, `${revision}.md`]),
    );
    const archiveDirectory = path.join(
      fixture.fixtureRoot,
      "wakeflow-ledger",
      ...completed.archive.archiveRef.split("/"),
    );
    equal(existsSync(path.join(archiveDirectory, "manifest.json")), true);
    equal(existsSync(path.join(archiveDirectory, "verify-report.json")), true);
    equal(existsSync(path.join(archiveDirectory, "payload", "identity.json")), true);
    equal(existsSync(path.join(archiveDirectory, "payload", "event-sourcing", "snapshots")), false);
    const claim = await readRequirementClaimState(fixture.workspaceRoot, PLANNING_REQUIREMENT_ID);
    equal(claim?.state.status, "archived");
    equal(claim?.state.archive?.demandId, demandId);

    const archivedRoute = await STATUS_TOOL.run(CODEX_TEST_HOST_RUNTIME, { root, demandId });
    if (archivedRoute.archive === null) throw new Error("Expected an archived route.");
    equal(archivedRoute.archive.outcome, "completed");
    equal(archivedRoute.next.frontier, null);
    equal(archivedRoute.next.owner, "none");

    const recovered = await COMPLETE_DEMAND_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
      root,
      mode: "recover",
      operationId: demandId,
    });
    if (recovered.kind !== "WakeflowDemandCompletionMutation")
      throw new Error("Expected a mutation.");
    equal(recovered.disposition, "recovered");
    equal(recovered.terminalEvent.eventId, completed.terminalEvent.eventId);

    const continuePreview = await CONTINUE_DEMAND_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
      root,
      mode: "preview",
      demandId,
      action: "continue",
      continuation: { kind: "optimization", summary: "Tighten the focused checks." },
    });
    if (continuePreview.kind !== "WakeflowDemandContinuationPreview")
      throw new Error("Expected a preview.");
    if (continuePreview.planDigest === null) throw new Error(continuePreview.blockers.join(","));
    const continued = await CONTINUE_DEMAND_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
      root,
      mode: "apply",
      demandId,
      action: "continue",
      continuation: { kind: "optimization", summary: "Tighten the focused checks." },
      planDigest: continuePreview.planDigest,
    });
    if (continued.kind !== "WakeflowDemandContinuationMutation")
      throw new Error("Expected a mutation.");
    equal(continued.disposition, "continued");
    equal(continued.package?.status, "claimed");
    equal(continued.next.frontier, "implementation-task-planning");
    equal(demandRootExists(root, demandId), true);
    const reopened = await STATUS_TOOL.run(CODEX_TEST_HOST_RUNTIME, { root, demandId });
    if (reopened.route === null) throw new Error("Expected an active route.");
    equal(reopened.route.lifecycle, "active");
    equal(reopened.route.disposition, "work-available");

    const planned = await PLAN_TARGET_TASK_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
      root,
      demandId,
      idempotencyKey: "continue-plan-1",
      expectedStreamRevision: reopened.route.observedEventStream.streamRevision,
      taskPackage: {
        assignment: { repositoryId: PLANNING_REPOSITORY_ID, windowId: PLANNING_WINDOW_ID },
        workType: "implementation",
        objective: "续接后的优化任务",
        confirmedContext: ["Demand 已从归档重开"],
        selectedAuthorityMemberRefs: [
          `requirements/${PLANNING_REQUIREMENT_ID}/requirement.md`,
          `requirements/${PLANNING_REQUIREMENT_ID}/landing.md`,
        ],
        boundaries: { inScope: ["优化"], outOfScope: ["投递"], forbidden: ["宿主发送"] },
        completionExpectations: ["聚焦检查通过"],
        commitExpectation: "leave-uncommitted",
        acceptanceAnchors: [
          {
            anchorId: "opt",
            claim: "优化生效",
            probe: "运行检查",
            expected: "通过",
            requirementRef: {
              recordDigest: fixture.recordDigest,
              sectionAnchor: "acceptance-criteria",
              itemId: "ac-2",
            },
          },
        ],
        lineage: {
          kind: "continuation",
          continuesTargetTaskId: fixture.targetTaskId,
        },
        sectionAnchors: [],
      },
    });
    equal(planned.status, "committed");
    equal(planned.next.frontier, "implementation-delivery-planning");

    const cancelPreview = await CANCEL_DEMAND_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
      root,
      mode: "preview",
      demandId,
      reason: "The optimization is no longer wanted.",
    });
    if (cancelPreview.kind !== "WakeflowDemandCancellationPreview")
      throw new Error("Expected a preview.");
    if (cancelPreview.planDigest === null) throw new Error(cancelPreview.blockers.join(","));
    const cancelled = await CANCEL_DEMAND_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
      root,
      mode: "apply",
      demandId,
      reason: "The optimization is no longer wanted.",
      planDigest: cancelPreview.planDigest,
    });
    if (cancelled.kind !== "WakeflowDemandCancellationMutation")
      throw new Error("Expected a mutation.");
    equal(cancelled.disposition, "cancelled");
    equal(cancelled.package.status, "withdrawn");
    equal(cancelled.next.frontier, null);
    // 复审 G2：看板上的撤回理由带前缀与用户的取消理由，不再只有字面量。
    const withdrawn = await readRequirementClaimState(
      fixture.workspaceRoot,
      PLANNING_REQUIREMENT_ID,
    );
    equal(
      withdrawn?.state.withdrawal?.reason,
      `demand-cancelled:${demandId}: The optimization is no longer wanted.`,
    );
    equal(demandRootExists(root, demandId), false);
    equal(archiveRevisions(ledgerArchives).length, 2);

    const afterCancel = await CONTINUE_DEMAND_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
      root,
      mode: "preview",
      demandId,
      action: "continue",
      continuation: { kind: "verified-bug", summary: "x" },
    });
    if (afterCancel.kind !== "WakeflowDemandContinuationPreview")
      throw new Error("Expected a preview.");
    equal(afterCancel.status, "blocked");
    equal(afterCancel.blockers.includes("archive-outcome:cancelled"), true);
  } finally {
    await cleanupAcceptedDemandCompletionWorkspaceFixture(fixture);
  }
});

test("记录决定提交之后结果审查快照重建不出：拒绝是 io-failure/result-review-snapshot 于 $demandRoot、快照的原因在 causeReason，决定已经落下；完成预检在计划时读快照，回答相同（G17，主题 C 批 N）", async (t) => {
  const fixture = await createAcceptedDemandCompletionWorkspaceFixture();
  try {
    const root = fixture.workspacePath;
    const demandId = fixture.demandId;
    await escalate(root, demandId, fixture.targetTaskId);
    const decision = {
      root,
      demandId,
      action: "record-decision",
      decision: { text: "Wait for the window.", chosenOption: "Wait for the window" },
    } as const;
    const preview = await CONTINUE_DEMAND_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
      ...decision,
      mode: "preview",
    });
    if (preview.kind !== "WakeflowDemandContinuationPreview" || preview.planDigest === null)
      throw new Error("Expected a ready decision plan.");
    const snapshotRefused = (error: unknown) => {
      if (!(error instanceof WakeflowError)) return false;
      equal(
        `${error.code}/${error.reason}/${error.path}`,
        "io-failure/result-review-snapshot/$demandRoot",
      );
      equal(error.toPublicDetails().causeReason, "stream");
      return true;
    };
    // 决定的提交链接进流之后第 2 条提交坏了：重开 Demand 根只读快照、锚点与第 1 条，`next` 从第 1 条起重读。
    const restore = damageCommitAfterNextAppend(t, 2);
    await rejects(
      CONTINUE_DEMAND_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
        ...decision,
        mode: "apply",
        planDigest: preview.planDigest,
      }),
      snapshotRefused,
    );
    await rejects(
      COMPLETE_DEMAND_TOOL.run(CODEX_TEST_HOST_RUNTIME, { root, mode: "preview", demandId }),
      snapshotRefused,
    );
    restore();
    t.mock.restoreAll();
    const decided = await STATUS_TOOL.run(CODEX_TEST_HOST_RUNTIME, { root, demandId });
    if (decided.route === null) throw new Error("Expected an active route.");
    equal(decided.route.disposition === "awaiting-decision", false);
    equal(decided.next.frontier, "demand-completion-preflight");
  } finally {
    await cleanupAcceptedDemandCompletionWorkspaceFixture(fixture);
  }
});

test("未接受的目标让完成在 preview 阻塞；取消释放本 Demand 的窗口工作声明", async () => {
  const planning = await createTargetTaskPlanningWorkspaceFixture();
  try {
    const blocked = await COMPLETE_DEMAND_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
      root: planning.workspacePath,
      mode: "preview",
      demandId: planning.request.demandId,
    });
    if (blocked.kind !== "WakeflowDemandCompletionPreview") throw new Error("Expected a preview.");
    equal(blocked.status, "blocked");
    equal(blocked.blockers.includes("route:not-ready"), true);
    equal(blocked.planDigest, null);
  } finally {
    await cleanupTargetTaskPlanningWorkspaceFixture(planning);
  }

  const fixture = await createDeliveryWorkspaceFixture();
  try {
    const root = fixture.workspacePath;
    const demandId = fixture.demandId;
    const prepared = await prepareFixtureDelivery(fixture);
    equal(prepared.status, "committed");
    const claimPath = path.join(root, ...workClaimRef(fixture.route.windowId).split("/"));
    equal(existsSync(claimPath), true);

    const reason = "Cancelled while the window still holds the claim.";
    const preview = await CANCEL_DEMAND_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
      root,
      mode: "preview",
      demandId,
      reason,
    });
    if (preview.kind !== "WakeflowDemandCancellationPreview")
      throw new Error("Expected a preview.");
    if (preview.planDigest === null) throw new Error(preview.blockers.join(","));
    equal(
      preview.verify?.gates.find((gate) => gate.gate === "work-claims-released")?.status,
      "fail",
    );
    const cancelled = await CANCEL_DEMAND_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
      root,
      mode: "apply",
      demandId,
      reason,
      planDigest: preview.planDigest,
    });
    if (cancelled.kind !== "WakeflowDemandCancellationMutation")
      throw new Error("Expected a mutation.");
    equal(cancelled.disposition, "cancelled");
    equal(cancelled.releasedClaims, 1);
    equal(existsSync(claimPath), false, "claim survived cancellation");
    equal(cancelled.package.status, "withdrawn");
    equal(demandRootExists(root, demandId), false);
  } finally {
    await cleanupDeliveryWorkspaceFixture(fixture);
  }
});

/**
 * 在该 Demand 的账本归档目录里，用普通文件预先占住每个可能的归档名。计划推导只列出目录形态的归档，
 * 看不见这些占位；apply 写完日志、追加终态事件后发布归档时撞上占位而失败。
 */
function occupyArchiveNames(archives: string, demandId: string): readonly string[] {
  const occupied = path.join(archives, demandId);
  const placeholders = Array.from({ length: 199 }, (_, index) =>
    path.join(occupied, String(index + 2).padStart(10, "0")),
  );
  mkdirSync(occupied, { recursive: true });
  for (const placeholder of placeholders) writeFileSync(placeholder, "occupied\n");
  return placeholders;
}

/**
 * 在日志写下之后打断 apply（`occupyArchiveNames`）；清掉占位后 recover 按日志重放，结果与一次正常
 * apply 相同。
 */
async function interruptAndRecover(
  action: "complete" | "cancel",
  awaitingDecision = false,
): Promise<void> {
  const fixture = await createAcceptedDemandCompletionWorkspaceFixture();
  try {
    const root = fixture.workspacePath;
    const demandId = fixture.demandId;
    const journal = path.join(root, ...demandLifecycleJournalRef(demandId).split("/"));
    const archives = path.join(fixture.fixtureRoot, "wakeflow-ledger", "archives");
    const tool = action === "complete" ? COMPLETE_DEMAND_TOOL : CANCEL_DEMAND_TOOL;
    const reason = action === "cancel" ? { reason: "Interrupted cancellation." } : {};
    if (awaitingDecision) await escalate(root, demandId, fixture.targetTaskId);
    const commitsRoot = path.join(root, demandFinalRootRef(demandId), "event-sourcing", "commits");
    const originalCommits = readdirSync(commitsRoot).map(
      (name) => [name, readFileSync(path.join(commitsRoot, name), "utf8")] as const,
    );
    const preview = await tool.run(CODEX_TEST_HOST_RUNTIME, {
      root,
      mode: "preview",
      demandId,
      ...reason,
    });
    if (!("planDigest" in preview) || preview.planDigest === null)
      throw new Error("Expected a plan.");
    const occupied = path.join(archives, demandId);
    const placeholders = occupyArchiveNames(archives, demandId);
    await rejects(
      tool.run(CODEX_TEST_HOST_RUNTIME, {
        root,
        mode: "apply",
        demandId,
        ...reason,
        planDigest: preview.planDigest,
      }),
    );
    equal(existsSync(journal), true, "journal missing after the interrupted apply");
    const interruptedRoot = await RootedDirectory.open(
      path.join(root, demandFinalRootRef(demandId)),
    );
    try {
      const audited = await new DemandEventSourcingRepository(interruptedRoot).audit();
      equal(audited.aggregate.state.lifecycle, action === "cancel" ? "cancelled" : "completed");
      equal(audited.aggregate.state.awaitingDecision, undefined);
      for (const [name, bytes] of originalCommits)
        equal(readFileSync(path.join(commitsRoot, name), "utf8"), bytes);
      equal(audited.replayedCommitCount, originalCommits.length + 1);
      if (awaitingDecision) {
        const history = await new DemandEventSourcingRepository(
          interruptedRoot,
        ).auditTargetResultHistory();
        equal(history.escalations.length, 1);
        equal(history.decisionRecords.length, 0, "cancellation must not invent an answer");
      }
    } finally {
      await interruptedRoot.close();
    }
    equal(demandRootExists(root, demandId), true);
    await rejects(
      assertNoActiveDemand(fixture.workspaceRoot, undefined, null, OWNER_POD_ID),
      (error: unknown) => error instanceof WakeflowError && error.reason === "pod-busy",
    );
    await assertNoActiveDemand(fixture.workspaceRoot, undefined, demandId, OWNER_POD_ID);
    for (const placeholder of placeholders) rmSync(placeholder);

    const recovered = await tool.run(CODEX_TEST_HOST_RUNTIME, {
      root,
      mode: "recover",
      operationId: demandId,
    });
    if (!("archive" in recovered)) throw new Error("Expected a mutation.");
    equal(recovered.disposition, "recovered");
    equal(archiveRevisions(occupied).length, 1);
    equal(demandRootExists(root, demandId), false, "active root survived");
    equal(existsSync(journal), false, "journal survived");
    const claim = await readRequirementClaimState(fixture.workspaceRoot, PLANNING_REQUIREMENT_ID);
    equal(claim?.state.status, action === "complete" ? "archived" : "withdrawn");
  } finally {
    await cleanupAcceptedDemandCompletionWorkspaceFixture(fixture);
  }
}

test("完成可以一次调用（1.4 第 5 段 5b）：应用不带 planDigest 就地过门并归档；门不过时什么都不写、交回预览；取消仍然要先预览", async () => {
  const planning = await createTargetTaskPlanningWorkspaceFixture();
  try {
    const root = planning.workspacePath;
    const demandId = planning.request.demandId;
    const before = snapshotTree(path.join(root, ...demandFinalRootRef(demandId).split("/")));
    const blocked = await COMPLETE_DEMAND_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
      root,
      mode: "apply",
      demandId,
    });
    if (blocked.kind !== "WakeflowDemandCompletionPreview")
      throw new Error("Expected the blocked preview.");
    equal(blocked.status, "blocked");
    equal(blocked.blockers.includes("route:not-ready"), true);
    equal(blocked.planDigest, null);
    deepEqual(snapshotTree(path.join(root, ...demandFinalRootRef(demandId).split("/"))), before);
    // 取消是使用者的决定：不带 planDigest 的应用照旧被拒。
    await rejects(
      CANCEL_DEMAND_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
        root,
        mode: "apply",
        demandId,
        reason: "No preview.",
      }),
      (error: unknown) => error instanceof WakeflowError && error.reason === "plan-digest-required",
    );
    equal(demandRootExists(root, demandId), true);
  } finally {
    await cleanupTargetTaskPlanningWorkspaceFixture(planning);
  }

  const fixture = await createAcceptedDemandCompletionWorkspaceFixture();
  try {
    const root = fixture.workspacePath;
    const demandId = fixture.demandId;
    const completed = await COMPLETE_DEMAND_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
      root,
      mode: "apply",
      demandId,
    });
    if (completed.kind !== "WakeflowDemandCompletionMutation")
      throw new Error("Expected the completion.");
    equal(completed.disposition, "completed");
    // 1.4.8：记录里没有矛盾；夹具的接受没带任何新成员、也没有写者戳，读作写于 1.4.8 之前，摘要说明这一点。
    deepEqual(plainValue(completed.attention), {
      state: "none",
      summary:
        "Nothing in this Demand's record needs your attention. 1 accept was written before 1.4.8 and does not record what it rested on.",
      lines: [],
      omitted: 0,
      page: `${completed.archive.archiveRef}.md`,
      answersRecorded: 0,
    });
    equal(demandRootExists(root, demandId), false);
    equal(
      archiveRevisions(path.join(fixture.fixtureRoot, "wakeflow-ledger", "archives", demandId))
        .length,
      1,
    );
  } finally {
    await cleanupAcceptedDemandCompletionWorkspaceFixture(fixture);
  }
});

test("1.4.8：完成的返回列出记录里没有交代的接受，recover 交回同一份；归档读不回时说没算出来，完成照样成立", async () => {
  const fixture = await createDeliveryWorkspaceFixture({ coverAllCriteria: true });
  try {
    const root = fixture.workspacePath;
    const demandId = fixture.demandId;
    await registerFixtureControllerWindow(fixture);
    const delivered = await deliverFixtureTarget(fixture);
    const evidence = await recordFixtureEvidence(fixture);
    const taskPackage = await loadFixtureTaskPackage(
      fixture,
      delivered.envelope.target.taskPackageId,
    );
    const reported = createImplementationTargetResultReportContentFixture(taskPackage, evidence);
    const imported = await importFixtureImplementationResult(fixture, delivered, {
      evidence,
      content: {
        ...reported,
        anchorResults: reported.anchorResults.map((entry) => ({
          ...entry,
          status: "not-run",
          observed: "No run of this anchor was made.",
        })),
      },
    });
    await landFixtureTargetCompletion(fixture, fixture.route);
    const inspection = await inspectFixtureReview(fixture, fixture.targetTaskId);
    const request = fixtureImplementationDecisionRequest(
      fixture,
      inspection,
      imported.event.streamRevision,
      "accept",
      "fixture-completion-attention-accept",
    );
    const [check] = request.independentChecks;
    // 检查说了怎么得出的，没有点名任何锚点：这份接受知道判断事实，每个没跑的锚点都没有任何核对。
    const accepted = await IMPLEMENTATION_REVIEW_DECISION_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
      ...request,
      independentChecks: [{ ...check, establishedBy: "reading" }],
    });
    equal(accepted.target.phase, "accepted");
    const anchors = taskPackage.acceptanceAnchors;
    equal(accepted.acceptance?.attention.lines.length, anchors.length);

    const completed = await COMPLETE_DEMAND_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
      root,
      mode: "apply",
      demandId,
    });
    if (completed.kind !== "WakeflowDemandCompletionMutation")
      throw new Error("Expected the completion.");
    equal(completed.disposition, "completed");
    deepEqual(plainValue(completed.attention), {
      state: "listed",
      summary: `${anchors.length} things in this Demand's record need your attention:`,
      lines: anchors.map(
        (anchor) =>
          `Target 1, ${anchor.requirementRef.itemId} (anchor \`${anchor.anchorId}\`): counted as covered, but nothing checked it: the target reported it as not run, and no check of the Controller names it.`,
      ),
      omitted: 0,
      page: `${completed.archive.archiveRef}.md`,
      answersRecorded: 0,
    });

    const recovered = await COMPLETE_DEMAND_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
      root,
      mode: "recover",
      operationId: demandId,
    });
    if (recovered.kind !== "WakeflowDemandCompletionMutation")
      throw new Error("Expected a mutation.");
    equal(recovered.disposition, "recovered");
    deepEqual(plainValue(recovered.attention), plainValue(completed.attention));

    // 归档的事件流读不回：recover 照样成立，清单说没算出来，页面位置照给。
    rmSync(
      path.join(
        fixture.fixtureRoot,
        "wakeflow-ledger",
        ...completed.archive.archiveRef.split("/"),
        "payload",
        "event-sourcing",
      ),
      { recursive: true, force: true },
    );
    const unreadable = await COMPLETE_DEMAND_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
      root,
      mode: "recover",
      operationId: demandId,
    });
    if (unreadable.kind !== "WakeflowDemandCompletionMutation")
      throw new Error("Expected a mutation.");
    equal(unreadable.disposition, "recovered");
    deepEqual(plainValue(unreadable.attention), {
      state: "unavailable",
      summary:
        "The archive could not be read back, so this list was not computed; the page lists it at the first refresh that can read the archive.",
      lines: [],
      omitted: 0,
      page: `${completed.archive.archiveRef}.md`,
    });
  } finally {
    await cleanupDeliveryWorkspaceFixture(fixture);
  }
});

test("完成的 apply 在日志之后中断：recover 按日志重放出与正常 apply 相同的归档与看板状态", async () => {
  await interruptAndRecover("complete");
});

test("取消的 apply 在日志之后中断：recover 按日志重放出归档并撤回需求包", async () => {
  await interruptAndRecover("cancel");
});

/**
 * W20：撤回理由 `demand-cancelled:<demandId>: <理由>` 的上限按码点计。把第 4096 个码元正好放在一个 emoji 的
 * 高位代理项上：按码元切会留下 lone surrogate，看板状态在终态事件提交、归档封好之后才写不进去；按码点截断
 * 保留整个 emoji，apply 成功、看板理由 well-formed、recover 幂等。派生理由的准入在 preview 就校验。
 */
test("取消理由在 4096 码点边界恰为 emoji：撤回理由按码点截断、看板状态 well-formed、recover 幂等（W20）", async () => {
  const planning = await createTargetTaskPlanningWorkspaceFixture();
  try {
    const root = planning.workspacePath;
    const demandId = planning.request.demandId;
    const prefix = `demand-cancelled:${demandId}: `;
    const filler = "No longer wanted. ".repeat(300).slice(0, 4095 - prefix.length);
    const reason = `${filler}${"\u{1F600}".repeat(40)}`;
    const derived = `${prefix}${reason}`;
    equal(derived.charCodeAt(4095) >= 0xd800 && derived.charCodeAt(4095) <= 0xdbff, true);
    equal(Array.from(derived).length > 4096, true);
    equal(derived.slice(0, 4096).isWellFormed(), false, "the UTF-16 cut would split the emoji");
    deepEqual(cancellationReasonBlockers(demandId, reason), []);
    deepEqual(cancellationReasonBlockers(demandId, "x\ud83d"), [
      "withdrawal-reason:lone-surrogate",
    ]);
    // 公开请求里的 lone surrogate 在 codec 就被拒绝，到不了计划。
    await rejects(
      CANCEL_DEMAND_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
        root,
        mode: "preview",
        demandId,
        reason: "x\ud83d",
      }),
      (error: unknown) =>
        error instanceof WakeflowError &&
        error.code === "invalid-request" &&
        error.reason === "not-json",
    );
    const preview = await CANCEL_DEMAND_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
      root,
      mode: "preview",
      demandId,
      reason,
    });
    if (preview.kind !== "WakeflowDemandCancellationPreview")
      throw new Error("Expected a preview.");
    if (preview.planDigest === null) throw new Error(preview.blockers.join(","));
    const cancelled = await CANCEL_DEMAND_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
      root,
      mode: "apply",
      demandId,
      reason,
      planDigest: preview.planDigest,
    });
    if (cancelled.kind !== "WakeflowDemandCancellationMutation")
      throw new Error("Expected a mutation.");
    equal(cancelled.disposition, "cancelled");
    equal(cancelled.package.status, "withdrawn");
    const withdrawn = await readRequirementClaimState(
      planning.workspaceRoot,
      PLANNING_REQUIREMENT_ID,
    );
    const recorded = withdrawn?.state.withdrawal?.reason ?? "";
    equal(recorded.isWellFormed(), true);
    equal(Array.from(recorded).length, 4096);
    equal(recorded.startsWith(prefix), true);
    equal(recorded.endsWith("\u{1F600}"), true);
    equal(recorded, deriveCancellationWithdrawalReason(demandId, reason));
    const recovered = await CANCEL_DEMAND_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
      root,
      mode: "recover",
      operationId: demandId,
    });
    if (recovered.kind !== "WakeflowDemandCancellationMutation")
      throw new Error("Expected recovery.");
    equal(recovered.disposition, "recovered");
    equal(recovered.archive.manifestDigest, cancelled.archive.manifestDigest);
    equal(demandRootExists(root, demandId), false);
  } finally {
    await cleanupTargetTaskPlanningWorkspaceFixture(planning);
  }
});

test("等待决定时取消：预检 ready、终态已追加后中断可恢复，旧事件保持不变", {
  timeout: 120_000,
}, async () => {
  await interruptAndRecover("cancel", true);
});

test("等待决定时取消在追加前中断：恢复读取原日志并完成取消，不伪造用户回答", {
  timeout: 120_000,
}, async (t) => {
  const fixture = await createAcceptedDemandCompletionWorkspaceFixture();
  try {
    const root = fixture.workspacePath;
    const demandId = fixture.demandId;
    await escalate(root, demandId, fixture.targetTaskId);
    const request = {
      root,
      demandId,
      reason: "Cancel instead of answering the pending escalation.",
    };
    const preview = await CANCEL_DEMAND_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
      ...request,
      mode: "preview",
    });
    if (preview.kind !== "WakeflowDemandCancellationPreview" || preview.planDigest === null)
      throw new Error("Expected cancellation plan");
    const mock = t.mock.method(
      DemandEventSourcingRepository.prototype,
      "appendPreparedCommit",
      async () => {
        throw new Error("Injected failure before terminal append");
      },
    );
    try {
      await rejects(
        CANCEL_DEMAND_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
          ...request,
          mode: "apply",
          planDigest: preview.planDigest,
        }),
      );
    } finally {
      mock.mock.restore();
    }
    const journal = path.join(root, demandLifecycleJournalRef(demandId));
    equal(existsSync(journal), true);
    const demandRoot = await RootedDirectory.open(path.join(root, demandFinalRootRef(demandId)));
    try {
      const history = await new DemandEventSourcingRepository(
        demandRoot,
      ).auditTargetResultHistory();
      equal(history.aggregate.state.lifecycle, "active");
      equal(history.aggregate.state.awaitingDecision === undefined, false);
      equal(history.decisionRecords.length, 0);
    } finally {
      await demandRoot.close();
    }
    const recovered = await CANCEL_DEMAND_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
      root,
      mode: "recover",
      operationId: demandId,
    });
    if (recovered.kind !== "WakeflowDemandCancellationMutation")
      throw new Error("Expected recovery");
    equal(recovered.disposition, "recovered");
    equal(recovered.package.status, "withdrawn");
    equal(existsSync(journal), false);
    equal(demandRootExists(root, demandId), false);
    const again = await CANCEL_DEMAND_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
      root,
      mode: "recover",
      operationId: demandId,
    });
    if (again.kind !== "WakeflowDemandCancellationMutation")
      throw new Error("Expected repeated recovery");
    equal(again.archive.manifestDigest, recovered.archive.manifestDigest);
  } finally {
    await cleanupAcceptedDemandCompletionWorkspaceFixture(fixture);
  }
});

test("1.4.11：真实环境测试的 Demand 并入 supplement 包之后验收标准超过测试合同的步骤上限，续接的预览被挡住、没有 planDigest，阻塞项点名两个数；到上限为止 ready", async () => {
  const fixture = await createAcceptedDemandCompletionWorkspaceFixture();
  try {
    const root = fixture.workspacePath;
    const demandId = fixture.demandId;
    const completed = await COMPLETE_DEMAND_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
      root,
      mode: "apply",
      demandId,
    });
    equal(completed.kind, "WakeflowDemandCompletionMutation");
    // 源需求有两条验收标准。夹具绕过发布直接写记录，所以源需求的 controller-only 与这里的 real-environment 并不
    // 相同；续接按并入的包记下的模式判断，发布时 `supplements-testing-mode` 已保证它就是父需求的模式。
    const ledgerRoot = await RootedDirectory.open(
      path.join(fixture.fixtureRoot, "wakeflow-ledger"),
      "$root",
      DISPOSABLE_ROOT_OPTIONS,
    );
    try {
      for (const [requirementId, criteria] of [
        ["requirement_88888888-8888-4888-8888-888888888888", TEST_CONTRACT_STEP_MAXIMUM - 1],
        ["requirement_99999999-9999-4999-8999-999999999999", TEST_CONTRACT_STEP_MAXIMUM - 2],
      ] as const) {
        const items = Array.from(
          { length: criteria },
          (_value, index) => `- AC-${index + 1} 第 ${index + 1} 条补充的标准。`,
        ).join("\n");
        const loaded = await publishFixtureRequirement(
          new LedgerAuthorityStore(ledgerRoot),
          {
            requirementId: parseWakeflowDurableIdOfKind(requirementId, "requirement"),
            title: `Supplement with ${criteria} criteria`,
            demandType: "supplement",
            supplements: PLANNING_REQUIREMENT_ID,
            testingDecision: { mode: "real-environment", summary: "在预发环境里逐条核对。" },
          },
          fixtureDocuments({
            requirement: FIXTURE_REQUIREMENT_MARKDOWN.replace(
              /- AC-1[^\n]*\n- AC-2[^\n]*\n/u,
              `${items}\n`,
            ),
          }),
        );
        await placePendingClaimState(fixture.workspaceRoot, loaded);
        const preview = await CONTINUE_DEMAND_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
          root,
          demandId,
          action: "continue",
          mode: "preview",
          continuation: {
            kind: "requirement-supplement",
            summary: "Add the supplemented behaviour.",
            requirementId,
          },
        });
        if (preview.kind !== "WakeflowDemandContinuationPreview")
          throw new Error("Expected a continuation preview.");
        const total = 2 + criteria;
        const over = total > TEST_CONTRACT_STEP_MAXIMUM;
        equal(preview.planDigest === null, over, preview.blockers.join(","));
        deepEqual(
          [...preview.blockers],
          over ? [`real-environment-criteria-exceeded:${total}:${TEST_CONTRACT_STEP_MAXIMUM}`] : [],
        );
      }
    } finally {
      await ledgerRoot.close();
    }
  } finally {
    await cleanupAcceptedDemandCompletionWorkspaceFixture(fixture);
  }
});
