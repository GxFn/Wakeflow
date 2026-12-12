import { deepEqual, equal } from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";

import { PREPARE_DELIVERY_TOOL } from "../../../src/capabilities/delivery/tool.js";
import {
  COMPLETE_DEMAND_TOOL,
  CONTINUE_DEMAND_TOOL,
  CREATE_DEMAND_TOOL,
} from "../../../src/capabilities/demand/tool.js";
import { RECORD_EVIDENCE_TOOL } from "../../../src/capabilities/evidence/tool.js";
import { STATUS_TOOL } from "../../../src/capabilities/observation/tool.js";
import { PUBLISH_REQUIREMENT_TOOL } from "../../../src/capabilities/requirement/tool.js";
import { IMPLEMENTATION_REVIEW_DECISION_TOOL } from "../../../src/capabilities/result-review/tool.js";
import { PLAN_TARGET_TASK_TOOL } from "../../../src/capabilities/tasking/tool.js";
import { parseWakeflowConfig } from "../../../src/configuration/wakeflow-config.js";
import {
  parseWakeflowDurableIdOfKind,
  type WakeflowDurableId,
} from "../../../src/contracts/identity/wakeflow-durable-id.js";
import { computeSha256Digest } from "../../../src/foundation/crypto/sha256.js";
import { RootedDirectory } from "../../../src/foundation/filesystem/rooted-directory.js";
import { encodeUtf8 } from "../../../src/foundation/text/utf8.js";
import { parseUtcInstant } from "../../../src/foundation/time/utc-instant.js";
import { LedgerAuthorityStore } from "../../../src/governance/ledger/ledger-authority-store.js";
import type { WakeflowCallerWindow } from "../../../src/kernel/command-shell.js";
import {
  DELIVERY_AUTHORED,
  landFixturePrompt,
  loadFixtureDeliveryEnvelope,
  recordFixtureDeliveryOutcome,
} from "../../governance/delivery/delivery-workspace.fixture.js";
import { placePendingClaimState } from "../../governance/demand/requirement-board.fixture.js";
import {
  FIXTURE_LANDING_MARKDOWN,
  FIXTURE_REQUIREMENT_MARKDOWN,
  publishFixtureRequirement,
} from "../../governance/ledger/requirement-package.fixture.js";
import {
  cleanupAcceptedDemandCompletionWorkspaceFixture,
  createAcceptedDemandCompletionWorkspaceFixture,
} from "../../governance/lifecycle/demand-completion-service.fixture.js";
import { createImplementationTargetResultReportContentFixture } from "../../governance/result/implementation-target-result-report.fixture.js";
import {
  fixtureImplementationDecisionRequest,
  importFixtureImplementationResult,
  inspectFixtureReview,
  landFixtureTargetCompletion,
  loadFixtureTaskPackage,
} from "../../governance/review/controller-implementation-review-decision-service.fixture.js";
import { PLANNING_REQUIREMENT_ID } from "../../governance/tasking/target-task-planning-service.fixture.js";
import { useDisposableDurability } from "../../support/disposable-durability.js";
import { DISPOSABLE_ROOT_OPTIONS } from "../../support/prepared-workspace.js";
import { CODEX, closeFeaturePod, openBothPods, threadOf } from "../pod/pod-walk.fixture.js";
import {
  createJudgmentWorkspace,
  type JudgmentWorkspace,
  judgmentWindow,
} from "./window-judgment-workspace.fixture.js";

useDisposableDurability();

/**
 * 级别 2（能力）：并入一个已关闭 pod 里归档的 Demand 的 supplement 包（1.4.12 批 E3d，L11 E1，决定 15）。只经公共工具
 * 走进走出（决定 12）：`feature-x` 里的一个 Demand 一路做到完成归档，Design 发布补充它的 supplement 包——pod 还在
 * 配置里，status 照旧给 Controller `supplement-attach`；pod 关掉之后续接会以 `pod-unknown` 拒绝，status 不再把并入
 * 交给 Controller，而是列出归使用者、不点名工具的 `pod-unknown`，对谁都可以作头。走出去：Design 撤回 supplement 包、
 * 把它单独发布，status 的头是认领，认领被接纳。窗口记录经真实的观察器写下，绑定与回执由登记工具写下。
 */

const STATUS_CLOCK = Object.freeze({ clock: () => parseUtcInstant("2026-12-01T11:00:00.000Z") });

function at(minute: number) {
  return parseUtcInstant(`2026-12-01T10:${String(minute).padStart(2, "0")}:00.000Z`);
}

function stepClock(minute: number) {
  return { clock: () => at(minute) };
}

/** supplement 包的需求正文：需求增量代替目标（发布的预览按类型要的章节）。 */
const SUPPLEMENT_MARKDOWN = `# 补充需求

## 需求增量

在已完成的切片上再加一条行为。

## 完成定义

补充的行为已实现并通过聚焦检查。

## 验收标准

- AC-1 补充的行为可见。

## 用户确认

用户于 2026-12-01T09:00:00Z 确认了需求增量与完成定义。
`;

type Status = Awaited<ReturnType<typeof STATUS_TOOL.run>>;

async function status(workspace: JudgmentWorkspace, caller?: Readonly<WakeflowCallerWindow>) {
  return STATUS_TOOL.run(
    CODEX,
    { root: workspace.root },
    { ...STATUS_CLOCK, ...(caller === undefined ? {} : { caller }) },
  );
}

function head(result: Status) {
  return [result.next.frontier, result.next.owner, result.next.suggestedTool];
}

/** 关于需求包的动作：认领、并入、`pod-unknown`、撤回了父需求的那一条。 */
function packageActions(result: Status, requirementIds: readonly string[]) {
  return result.nextActions
    .filter((action) => action.subject !== null && requirementIds.includes(action.subject))
    .map((action) => [action.reason, action.owner, action.tool, action.subject]);
}

function configOf(workspace: JudgmentWorkspace) {
  return parseWakeflowConfig(
    JSON.parse(readFileSync(path.join(workspace.root, "wakeflow.config.json"), "utf8")),
  );
}

/** Design 发布一份 controller-only 的需求包（草稿写进设计面，预览后按摘要应用）。 */
async function publish(
  workspace: JudgmentWorkspace,
  name: string,
  extra: Readonly<Record<string, unknown>> = {},
  requirementMarkdown = FIXTURE_REQUIREMENT_MARKDOWN,
) {
  const surface = configOf(workspace).topology.supportSurfaces.find(
    (entry) => entry.capability === "design",
  );
  if (surface === undefined) throw new Error("fixture lacks a design surface");
  const drafts = path.join(workspace.root, surface.path, "drafts", name);
  mkdirSync(drafts, { recursive: true });
  writeFileSync(path.join(drafts, "requirement.md"), requirementMarkdown, { mode: 0o644 });
  writeFileSync(path.join(drafts, "landing.md"), FIXTURE_LANDING_MARKDOWN, { mode: 0o644 });
  const request = {
    root: workspace.root,
    action: "publish",
    package: {
      designSurfaceId: surface.surfaceId,
      title: `Package ${name}`,
      demandType: "requirement",
      priority: "P2",
      originWindowId: judgmentWindow(workspace, "main", "design").windowId,
      testingDecision: { mode: "controller-only", summary: "The Controller checks the result." },
      requirementPath: `drafts/${name}/requirement.md`,
      landingPath: `drafts/${name}/landing.md`,
      confirmation: { confirmedAt: "2026-12-01T09:10:00.000Z" },
      ...extra,
    },
  };
  const preview = await PUBLISH_REQUIREMENT_TOOL.run(CODEX, { ...request, mode: "preview" });
  if (preview.kind !== "WakeflowRequirementPublicationPreview" || preview.planDigest === null) {
    throw new Error(`publication preview blocked: ${JSON.stringify(preview).slice(0, 400)}`);
  }
  const applied = await PUBLISH_REQUIREMENT_TOOL.run(CODEX, {
    ...request,
    mode: "apply",
    planDigest: preview.planDigest,
  });
  if (applied.kind !== "WakeflowRequirementPublicationMutation" || applied.package === null) {
    throw new Error(applied.kind);
  }
  return applied.package;
}

async function withdraw(
  workspace: JudgmentWorkspace,
  requirementId: string,
  expectedStateDigest: string,
) {
  const request = {
    root: workspace.root,
    action: "withdraw",
    requirementId,
    expectedStateDigest,
    reason: "Its Demand's pod is closed; it is published on its own.",
  };
  const preview = await PUBLISH_REQUIREMENT_TOOL.run(CODEX, { ...request, mode: "preview" });
  if (preview.kind !== "WakeflowRequirementPublicationPreview" || preview.planDigest === null) {
    throw new Error(`withdraw preview blocked: ${JSON.stringify(preview).slice(0, 400)}`);
  }
  await PUBLISH_REQUIREMENT_TOOL.run(CODEX, {
    ...request,
    mode: "apply",
    planDigest: preview.planDigest,
  });
}

/** 认领一个需求包（预览就绪才应用），`podId` 给出时建在那个 pod。 */
async function claim(workspace: JudgmentWorkspace, requirementId: string, podId?: string) {
  const request = {
    root: workspace.root,
    requirementId,
    ...(podId === undefined ? {} : { podId }),
    demand: {
      title: "Pod walk demand",
      goal: "Implement the confirmed requirement.",
      completionDefinition: "The confirmed implementation is accepted.",
    },
  };
  const preview = await CREATE_DEMAND_TOOL.run(CODEX, { ...request, mode: "preview" });
  if (preview.kind !== "WakeflowDemandCreationPreview" || preview.planDigest === null) {
    throw new Error(`claim preview blocked: ${JSON.stringify(preview).slice(0, 400)}`);
  }
  const created = await CREATE_DEMAND_TOOL.run(CODEX, {
    ...request,
    mode: "apply",
    planDigest: preview.planDigest,
  });
  if (created.kind !== "WakeflowDemandCreationMutation") throw new Error(created.kind);
  return parseWakeflowDurableIdOfKind(created.publication.demandId, "demand");
}

/**
 * `feature-x` 里的 Demand 从规划做到完成归档：规划、准备投递、产品线程里落地、记下结局、记一份受管证据、导入结果、
 * 目标线程停下、检查、accept、完成。
 */
async function completeInFeaturePod(
  workspace: JudgmentWorkspace,
  demandId: WakeflowDurableId<"demand">,
  published: Readonly<{ requirementId: string; recordDigest: string }>,
  repositoryId: string,
) {
  const root = workspace.root;
  const fixture = { workspacePath: root, demandId, fixtureRoot: workspace.base };
  const planned = await PLAN_TARGET_TASK_TOOL.run(
    CODEX,
    {
      root,
      demandId,
      idempotencyKey: "walk-plan",
      taskPackage: {
        assignment: { repositoryId },
        workType: "implementation",
        objective: "Implement the confirmed requirement.",
        confirmedContext: ["The requirement package is confirmed."],
        selectedAuthorityMemberRefs: [
          `requirements/${published.requirementId}/requirement.md`,
          `requirements/${published.requirementId}/landing.md`,
        ],
        boundaries: {
          inScope: ["The smallest change that meets the goal."],
          outOfScope: ["Anything beyond the goal."],
          forbidden: ["Changing another repository."],
        },
        completionExpectations: ["Both acceptance criteria hold."],
        commitExpectation: "leave-uncommitted",
        acceptanceAnchors: ["ac-1", "ac-2"].map((itemId) => ({
          anchorId: itemId,
          claim: `Criterion ${itemId} holds.`,
          probe: "Check the change against this criterion.",
          expected: "The criterion holds as written.",
          requirementRef: {
            recordDigest: published.recordDigest,
            sectionAnchor: "acceptance-criteria",
            itemId,
          },
        })),
        lineage: null,
        sectionAnchors: ["goal"],
      },
    },
    stepClock(1),
  );
  const targetTaskId = planned.targetTask.targetTaskId;
  const prepared = await PREPARE_DELIVERY_TOOL.run(
    CODEX,
    {
      root,
      demandId,
      idempotencyKey: "walk-prepare",
      targetTaskId,
      authored: DELIVERY_AUTHORED,
      language: "en",
    },
    stepClock(2),
  );
  const product = judgmentWindow(workspace, "feature-x", "product");
  const route = {
    windowId: product.windowId,
    bindingId: "unused-by-the-landing-record",
    rawHandle: threadOf(product),
    windowPath: root,
  };
  await landFixturePrompt(
    { workspaceRoot: workspace.rooted },
    route,
    prepared.permit.prompt,
    at(3),
  );
  const recorded = await recordFixtureDeliveryOutcome(
    fixture,
    prepared,
    { observedAt: at(4) },
    stepClock(4),
  );
  equal(recorded.outcome.disposition, "accepted");
  const evidence = await recordEvidence(workspace, demandId, repositoryId);
  const envelope = await loadFixtureDeliveryEnvelope(fixture, prepared.delivery.deliveryId);
  // worktree pod 的报告要说出检出所在的分支。
  const content = createImplementationTargetResultReportContentFixture(
    await loadFixtureTaskPackage(fixture, envelope.target.taskPackageId),
    evidence,
  );
  const imported = await importFixtureImplementationResult(
    fixture,
    { prepared, envelope },
    {
      evidence,
      reportedAt: at(6),
      content: {
        ...content,
        repositoryChange: { ...content.repositoryChange, branch: "wakeflow-feature-x" },
      },
    },
  );
  await landFixtureTargetCompletion({ workspaceRoot: workspace.rooted }, route, at(7));
  const inspection = await inspectFixtureReview(fixture, targetTaskId, stepClock(8));
  const decided = await IMPLEMENTATION_REVIEW_DECISION_TOOL.run(
    CODEX,
    fixtureImplementationDecisionRequest(fixture, inspection, imported.event.streamRevision),
    stepClock(9),
  );
  equal(decided.target.phase, "accepted");
  const completed = await COMPLETE_DEMAND_TOOL.run(
    CODEX,
    { root, mode: "apply", demandId },
    stepClock(10),
  );
  equal(completed.kind, "WakeflowDemandCompletionMutation");
}

/** 从产品仓库记一份受管证据（预览后按摘要应用），返回报告引用它的定位符。 */
async function recordEvidence(
  workspace: JudgmentWorkspace,
  demandId: string,
  repositoryId: string,
) {
  const relativePath = "artifacts/review/verification.txt";
  const content = "verification passed\n";
  mkdirSync(path.join(workspace.product, "artifacts", "review"), { recursive: true });
  writeFileSync(path.join(workspace.product, relativePath), content, { mode: 0o644 });
  const request = {
    root: workspace.root,
    demandId,
    selection: {
      kind: "test-output",
      source: {
        kind: "managed-path",
        root: { kind: "repository", repositoryId },
        path: relativePath,
        resourceType: "file",
      },
      contentReview: "reject",
    },
  };
  const preview = await RECORD_EVIDENCE_TOOL.run(
    CODEX,
    { ...request, mode: "preview" },
    stepClock(5),
  );
  if (preview.kind !== "WakeflowRecordEvidencePreview" || preview.planDigest === null) {
    throw new Error(`evidence preview blocked: ${JSON.stringify(preview).slice(0, 400)}`);
  }
  const applied = await RECORD_EVIDENCE_TOOL.run(
    CODEX,
    { ...request, mode: "apply", planDigest: preview.planDigest },
    stepClock(5),
  );
  if (applied.kind !== "WakeflowRecordEvidenceMutation" || applied.publication === null) {
    throw new Error("Expected a recorded evidence publication.");
  }
  const bytes = encodeUtf8(content);
  return {
    evidenceId: applied.publication.evidenceId,
    ref: `artifacts/managed-evidence/${applied.publication.evidenceId}/payload/content`,
    digest: computeSha256Digest(bytes),
    bytes: bytes.byteLength,
  };
}

test("supplement 包并入的已归档 Demand 的 pod 关掉之后：status 不再交给 Controller 并入，列出归使用者的 pod-unknown，对谁都作头；续接被拒；Design 撤回并单独发布之后认领被接纳", {
  timeout: 90_000,
}, async (t) => {
  const workspace = await createJudgmentWorkspace(t, CODEX);
  const pod = await openBothPods(workspace);
  const ready = await status(workspace);
  const feature = ready.pods.find((entry) => entry.name === "feature-x");
  const mainPod = ready.pods.find((entry) => entry.placement === "primary");
  const repositoryId = feature?.worktrees[0]?.repositoryId;
  if (feature === undefined || mainPod === undefined || repositoryId === undefined) {
    throw new Error("Expected two pods and a feature checkout.");
  }
  equal(feature.state, "ready");
  const mainCaller = {
    windowId: judgmentWindow(workspace, "main", "controller").windowId,
    role: "controller",
    podId: mainPod.podId,
    podPlacement: "primary",
  } as const;

  // 父需求在 feature-x 里做完、归档；Design 发布补充它的 supplement 包。
  const parent = await publish(workspace, "parent");
  const demandId = await claim(workspace, parent.requirementId, feature.podId);
  await completeInFeaturePod(workspace, demandId, parent, repositoryId);
  const supplement = await publish(
    workspace,
    "supplement",
    { demandType: "supplement", supplements: parent.requirementId },
    SUPPLEMENT_MARKDOWN,
  );
  const ids = [supplement.requirementId];

  // 走进来之前：pod 还在配置里，并入照旧是 Controller 的续接（普通的并入不变）。
  const attachable = await status(workspace);
  deepEqual(packageActions(attachable, ids), [
    ["supplement-attach", "controller", "wakeflow_continue_demand", supplement.requirementId],
  ]);

  // pod 关掉：续接会以 pod-unknown 拒绝。
  const closed = await closeFeaturePod(workspace, feature.podId, repositoryId, pod);
  equal(closed.disposition, "closed");
  const continuation = await CONTINUE_DEMAND_TOOL.run(CODEX, {
    root: workspace.root,
    mode: "preview",
    demandId,
    action: "continue",
    continuation: {
      kind: "requirement-supplement",
      summary: "Attach the supplement.",
      requirementId: supplement.requirementId,
    },
  });
  if (continuation.kind !== "WakeflowDemandContinuationPreview") throw new Error(continuation.kind);
  equal(continuation.planDigest, null);
  deepEqual(
    continuation.blockers.filter((blocker) => blocker.startsWith("pod-")),
    [`pod-unknown:${feature.podId}`],
  );

  // status 不再点名被拒的并入：列出 pod-unknown，归使用者、不点名工具；它不属于任何活着的 pod，主 pod 认出的
  // Controller 与认不出的调用者都以它作头。
  const unknown = await status(workspace);
  const marked = [["pod-unknown", "user", null, supplement.requirementId]];
  deepEqual(packageActions(unknown, ids), marked);
  deepEqual(head(unknown), ["pod-unknown", "user", null]);
  const main = await status(workspace, mainCaller);
  deepEqual(packageActions(main, ids), marked);
  deepEqual(head(main), head(unknown));

  // 走出去：Design 撤回 supplement 包、把它单独发布；status 的头是认领，认领被接纳。
  await withdraw(workspace, supplement.requirementId, supplement.stateDigest);
  deepEqual(packageActions(await status(workspace), ids), []);
  const standalone = await publish(workspace, "standalone");
  const reclaimable = await status(workspace);
  deepEqual(packageActions(reclaimable, [standalone.requirementId]), [
    ["requirement-claim", "controller", "wakeflow_create_demand", standalone.requirementId],
  ]);
  deepEqual(head(reclaimable), ["requirement-claim", "controller", "wakeflow_create_demand"]);
  await claim(workspace, standalone.requirementId);
});

test("一个 pod 的工作区里并入不变：没有 worktree pod 时归档观察只读 supplement 包要并入的那份清单，它的 pod 是主 pod，status 照旧给 Controller 续接，续接的预览就绪", {
  timeout: 60_000,
}, async (t) => {
  const fixture = await createAcceptedDemandCompletionWorkspaceFixture();
  t.after(() => cleanupAcceptedDemandCompletionWorkspaceFixture(fixture));
  const root = fixture.workspacePath;
  const completed = await COMPLETE_DEMAND_TOOL.run(CODEX, {
    root,
    mode: "apply",
    demandId: fixture.demandId,
  });
  equal(completed.kind, "WakeflowDemandCompletionMutation");
  // 只有主 pod：发布补充包之前这份归档不是并入目标，发布之后才读它的清单。
  const reads = t.mock.method(RootedDirectory.prototype, "inspectExistingResource");
  const readParent = () =>
    reads.mock.calls.some(
      ({ arguments: [ref] }) =>
        ref.startsWith(`archives/${fixture.demandId}/`) && ref.endsWith("/manifest.json"),
    );
  await STATUS_TOOL.run(CODEX, { root }, STATUS_CLOCK);
  equal(readParent(), false);
  const ledgerRoot = await RootedDirectory.open(
    path.join(fixture.fixtureRoot, "wakeflow-ledger"),
    "$root",
    DISPOSABLE_ROOT_OPTIONS,
  );
  let supplementId: string;
  try {
    const supplement = await publishFixtureRequirement(new LedgerAuthorityStore(ledgerRoot), {
      requirementId: parseWakeflowDurableIdOfKind(
        "requirement_77777777-7777-4777-8777-777777777777",
        "requirement",
      ),
      title: "Supplement for the archived Demand",
      demandType: "supplement",
      supplements: PLANNING_REQUIREMENT_ID,
    });
    await placePendingClaimState(fixture.workspaceRoot, supplement);
    supplementId = supplement.record.requirementId;
  } finally {
    await ledgerRoot.close();
  }
  reads.mock.resetCalls();
  const result = await STATUS_TOOL.run(CODEX, { root }, STATUS_CLOCK);
  equal(readParent(), true);
  reads.mock.restore();
  deepEqual(packageActions(result, [supplementId]), [
    ["supplement-attach", "controller", "wakeflow_continue_demand", supplementId],
  ]);
  const continuation = await CONTINUE_DEMAND_TOOL.run(CODEX, {
    root,
    mode: "preview",
    demandId: fixture.demandId,
    action: "continue",
    continuation: {
      kind: "requirement-supplement",
      summary: "Attach the supplement.",
      requirementId: supplementId,
    },
  });
  if (continuation.kind !== "WakeflowDemandContinuationPreview") throw new Error(continuation.kind);
  deepEqual(continuation.blockers, []);
});
