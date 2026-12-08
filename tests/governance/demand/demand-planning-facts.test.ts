import { deepEqual, equal, rejects } from "node:assert/strict";
import path from "node:path";
import { test } from "node:test";
import {
  COMPLETE_DEMAND_TOOL,
  CONTINUE_DEMAND_TOOL,
} from "../../../src/capabilities/demand/tool.js";
import {
  parseWakeflowDurableIdOfKind,
  type WakeflowDurableId,
} from "../../../src/contracts/identity/wakeflow-durable-id.js";
import type { Sha256Digest } from "../../../src/foundation/crypto/sha256.js";
import { RootedDirectory } from "../../../src/foundation/filesystem/rooted-directory.js";
import { readDemandControllerRoute } from "../../../src/governance/controller/demand-controller-route.js";
import {
  closeDemandOperationAuthorityContext,
  type DemandOperationAuthorityContext,
  openDemandOperationAuthorityContext,
} from "../../../src/governance/demand/demand-operation-authority-context.js";
import { readDemandPlanningFacts } from "../../../src/governance/demand/demand-planning-facts.js";
import { readDemandResultReviewSources } from "../../../src/governance/demand/demand-result-review-snapshot.js";
import { LedgerAuthorityStore } from "../../../src/governance/ledger/ledger-authority-store.js";
import { isWakeflowError } from "../../../src/kernel/error.js";
import { useDisposableDurability } from "../../support/disposable-durability.js";
import { CODEX_TEST_HOST_RUNTIME } from "../../support/host-runtimes.js";
import { DISPOSABLE_ROOT_OPTIONS } from "../../support/prepared-workspace.js";
import { publishFixtureRequirement } from "../ledger/requirement-package.fixture.js";
import {
  cleanupAcceptedDemandCompletionWorkspaceFixture,
  createAcceptedDemandCompletionWorkspaceFixture,
} from "../lifecycle/demand-completion-service.fixture.js";
import {
  cleanupTargetTaskPlanningWorkspaceFixture,
  createTargetTaskPlanningWorkspaceFixture,
  PLANNING_REQUIREMENT_ID,
  planFixtureTargetTask,
} from "../tasking/target-task-planning-service.fixture.js";
import { placePendingClaimState } from "./requirement-board.fixture.js";

/**
 * 级别 2（能力；目录缺省是 1，这里的状态经规划、完成与续接工具的登记运行在预备工作区上造出）：规划事实的读取器
 * （1.4.12 批 N1）。验收全集是源需求加并入的 supplement 包（覆盖门同一读法），已规划
 * 的包取自评审快照同一次审计；没有被未被取代的实现包锚到的条目按全集顺序列出，依赖按目标列出。包对不上目标时拒绝，
 * 位置与覆盖门相同（`$coverage`）。research 的读取器不读全集，见 `demand-research-completion.test.ts`。
 */

useDisposableDurability();

const SUPPLEMENT_REQUIREMENT_ID = parseWakeflowDurableIdOfKind(
  "requirement_7a7a7a7a-7a7a-47a7-87a7-7a7a7a7a7a7a",
  "requirement",
);

/** 夹具的缺省草稿是实现包：收窄之后才能换锚点、谱系与依赖。 */
function implementationDraft<Draft extends { readonly workType: string }>(
  draft: Draft,
): Extract<Draft, { readonly workType: "implementation" }> {
  if (draft.workType !== "implementation") throw new Error("Expected an implementation draft.");
  return draft as Extract<Draft, { readonly workType: "implementation" }>;
}

async function withContext<Result>(
  workspaceRoot: RootedDirectory,
  demandId: string,
  use: (context: Readonly<DemandOperationAuthorityContext>) => Promise<Result>,
): Promise<Result> {
  const context = await openDemandOperationAuthorityContext(
    workspaceRoot,
    parseWakeflowDurableIdOfKind(demandId, "demand"),
    undefined,
  );
  try {
    return await use(context);
  } finally {
    await closeDemandOperationAuthorityContext(context);
  }
}

async function factsOf(workspaceRoot: RootedDirectory, demandId: string) {
  return withContext(workspaceRoot, demandId, async (context) => {
    const { history } = await readDemandResultReviewSources(context.demandRoot);
    return readDemandPlanningFacts(
      context.ledgerRoot,
      context.loaded,
      history.taskPackages.map((source) => source.taskPackage),
    );
  });
}

test("源需求：未锚到的条目按全集顺序列出，依赖按目标列出，目标按规划的先后列出；目标的包不在给出的包里时拒绝，位置是 $coverage", async () => {
  const fixture = await createTargetTaskPlanningWorkspaceFixture();
  try {
    deepEqual(await factsOf(fixture.workspaceRoot, fixture.request.demandId), {
      uncovered: ["ac-1", "ac-2"],
      dependsOn: [],
      plannedOrder: [],
    });
    const first = await planFixtureTargetTask(fixture);
    deepEqual(await factsOf(fixture.workspaceRoot, fixture.request.demandId), {
      uncovered: ["ac-2"],
      dependsOn: [],
      plannedOrder: [first.targetTask.targetTaskId],
    });
    const t1: WakeflowDurableId<"target-task"> = first.targetTask.targetTaskId;
    const second = await planFixtureTargetTask(fixture, {
      idempotencyKey: "fixture-plan-dependent",
      expectedStreamRevision: null,
      taskPackage: {
        ...implementationDraft(fixture.request.taskPackage),
        dependsOn: [t1],
        lineage: { kind: "replacement", replacesTargetTaskId: t1 },
      },
    });
    deepEqual(await factsOf(fixture.workspaceRoot, fixture.request.demandId), {
      uncovered: ["ac-2"],
      dependsOn: [{ targetTaskId: second.targetTask.targetTaskId, dependsOn: [t1] }],
      plannedOrder: [t1, second.targetTask.targetTaskId],
    });
    await withContext(fixture.workspaceRoot, fixture.request.demandId, async (context) => {
      await rejects(
        readDemandPlanningFacts(context.ledgerRoot, context.loaded, []),
        (error: unknown) =>
          isWakeflowError(error) &&
          error.code === "precondition-failed" &&
          error.reason === "coverage-task-package-missing" &&
          error.path === "$coverage",
      );
    });
  } finally {
    await cleanupTargetTaskPlanningWorkspaceFixture(fixture);
  }
});

test("并入的 supplement 包：它的条目写作 <requirementId>/ac-N，已接受的历史包照样算覆盖；路由的缺口前沿列同样的标签", async () => {
  const fixture = await createAcceptedDemandCompletionWorkspaceFixture();
  try {
    const completed = await COMPLETE_DEMAND_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
      root: fixture.workspacePath,
      mode: "apply",
      demandId: fixture.demandId,
    });
    equal(completed.kind, "WakeflowDemandCompletionMutation");
    const ledgerRoot = await RootedDirectory.open(
      path.join(fixture.fixtureRoot, "wakeflow-ledger"),
      "$root",
      DISPOSABLE_ROOT_OPTIONS,
    );
    let supplementDigest: Sha256Digest;
    try {
      const loaded = await publishFixtureRequirement(new LedgerAuthorityStore(ledgerRoot), {
        requirementId: SUPPLEMENT_REQUIREMENT_ID,
        title: "Supplement for the planning gap",
        demandType: "supplement",
        supplements: PLANNING_REQUIREMENT_ID,
      });
      supplementDigest = loaded.recordDigest;
      await placePendingClaimState(fixture.workspaceRoot, loaded);
    } finally {
      await ledgerRoot.close();
    }
    const request = {
      root: fixture.workspacePath,
      demandId: fixture.demandId,
      action: "continue",
      continuation: {
        kind: "requirement-supplement",
        summary: "Add the supplemented behaviour.",
        requirementId: SUPPLEMENT_REQUIREMENT_ID,
      },
    } as const;
    const preview = await CONTINUE_DEMAND_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
      ...request,
      mode: "preview",
    });
    if (preview.kind !== "WakeflowDemandContinuationPreview" || preview.planDigest === null) {
      throw new Error("Expected an admitted continuation preview.");
    }
    await CONTINUE_DEMAND_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
      ...request,
      mode: "apply",
      planDigest: preview.planDigest,
    });
    // 续接要求先规划：此时的规划前沿不带 uncovered。
    const continued = await withContext(fixture.workspaceRoot, fixture.demandId, (context) =>
      readDemandControllerRoute(context.demandRoot, context.ledgerRoot, context.loaded, {
        errorPath: "$demandRoot",
      }),
    );
    deepEqual(continued.route.frontiers, [
      { scope: "demand", kind: "implementation-task-planning", owner: "target-task-planning" },
    ]);

    await planFixtureTargetTask(fixture, {
      idempotencyKey: "fixture-plan-supplement",
      expectedStreamRevision: null,
      taskPackage: {
        ...implementationDraft(fixture.request.taskPackage),
        acceptanceAnchors: [
          {
            anchorId: "supplement-ac-1",
            claim: "补充的 ac-1 成立",
            probe: "核对补充的 ac-1",
            expected: "补充的 ac-1 成立",
            requirementRef: {
              recordDigest: supplementDigest,
              sectionAnchor: "acceptance-criteria",
              itemId: "ac-1",
            },
          },
        ],
        lineage: { kind: "continuation", continuesTargetTaskId: fixture.targetTaskId },
      },
    });
    const label = `${SUPPLEMENT_REQUIREMENT_ID}/ac-2`;
    deepEqual((await factsOf(fixture.workspaceRoot, fixture.demandId)).uncovered, [label]);
    const { route } = await withContext(fixture.workspaceRoot, fixture.demandId, (context) =>
      readDemandControllerRoute(context.demandRoot, context.ledgerRoot, context.loaded, {
        errorPath: "$demandRoot",
      }),
    );
    deepEqual(route.frontiers.at(-1), {
      scope: "demand",
      kind: "implementation-task-planning",
      owner: "target-task-planning",
      uncovered: [label],
    });
  } finally {
    await cleanupAcceptedDemandCompletionWorkspaceFixture(fixture);
  }
});
