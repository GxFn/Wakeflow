import { deepEqual, equal, ok, rejects } from "node:assert/strict";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  statSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { test } from "node:test";
import {
  COMPLETE_DEMAND_TOOL,
  CONTINUE_DEMAND_TOOL,
} from "../../../src/capabilities/demand/tool.js";
import { RECORD_EVIDENCE_TOOL } from "../../../src/capabilities/evidence/tool.js";
import { STATUS_TOOL } from "../../../src/capabilities/observation/tool.js";
import { refreshActiveProjection } from "../../../src/application/observation/active-projection-refresh.js";
import { parseWakeflowDurableIdOfKind } from "../../../src/contracts/identity/wakeflow-durable-id.js";
import { RootedDirectory } from "../../../src/foundation/filesystem/rooted-directory.js";
import { OperationAbortedError } from "../../../src/foundation/node/abort-signal.js";
import { routeAndNextOf } from "../../../src/governance/controller/demand-controller-route.js";
import {
  closeDemandOperationAuthorityContext,
  type DemandOperationAuthorityContext,
  openDemandOperationAuthorityContext,
} from "../../../src/governance/demand/demand-operation-authority-context.js";
import { readDemandResultReviewSources } from "../../../src/governance/demand/demand-result-review-snapshot.js";
import { ledgerAuthorityMemberRef } from "../../../src/governance/ledger/ledger-authority-paths.js";
import { LedgerAuthorityStore } from "../../../src/governance/ledger/ledger-authority-store.js";
import { demandFinalRootRef, demandProjectionIndexRef } from "../../../src/kernel/layout.js";
import { useDisposableDurability } from "../../support/disposable-durability.js";
import { CODEX_TEST_HOST_RUNTIME } from "../../support/host-runtimes.js";
import {
  DISPOSABLE_ROOT_OPTIONS,
  DISPOSABLE_WORKSPACE_DURABILITY,
} from "../../support/prepared-workspace.js";
import { placePendingClaimState } from "../demand/requirement-board.fixture.js";
import {
  cleanupDeliveryWorkspaceFixture,
  createDeliveryWorkspaceFixture,
} from "../delivery/delivery-workspace.fixture.js";
import { addFixtureRepository } from "../delivery/second-repository.fixture.js";
import { publishFixtureRequirement } from "../ledger/requirement-package.fixture.js";
import {
  cleanupAcceptedDemandCompletionWorkspaceFixture,
  createAcceptedDemandCompletionWorkspaceFixture,
} from "../lifecycle/demand-completion-service.fixture.js";
import {
  PLANNING_REPOSITORY_ID,
  PLANNING_REQUIREMENT_ID,
  planFixtureTargetTask,
} from "../tasking/target-task-planning-service.fixture.js";

/**
 * 级别 2（能力；目录缺省是 1，这里的状态经完成、续接、证据与状态工具的登记运行在预备工作区上造出）：规划事实读不出
 * 时，一次调用不在它的效果落下之后失败（1.4.12 批 N1 复审 M3）。路由与 `next` 只有一种写法（`routeAndNextOf`）：
 * 规划事实因一个带原因的错误读不出时，路由不带它们建（N1 之前的路由），`next` 是表里 `planning-facts-unreadable`
 * 那一行（责任方 Controller，工具 verify），阻塞项带原因（`planning-facts-unreadable:<原因>`）。
 *
 * - Ledger 里一份并入的 supplement 包的 requirement 成员在续接之后被改写（打开 Demand 时 supplement 不再核对）：
 *   `record_evidence` 的证据落下、结果照常返回，`next` 点出原因与去看的工具；`wakeflow_status` 带与不带 demandId 都
 *   给出这个 Demand，不带时动作列表里有它的这一步（复看 F1：原来没有前沿也没有工具，动作列表里就没有这个
 *   Demand，空闲的工作区于是只剩"去写需求"）；页面照常刷新。
 * - 活目标的包不在：经工具造不出这个状态（完整审计先拒绝，`demand-event-sourcing-repository.ts` 的
 *   `taskPackages.length !== targetById.size`，那是 G17 的 `io-failure/result-review-snapshot`），这里直接把同一次审计
 *   去掉包交给 `routeAndNextOf`。验收全集读不出而包都在时，前沿仍按规划的先后排（批 N2）。没有原因的错误与中止照
 *   原样上抛。
 */

useDisposableDurability();

const SUPPLEMENT_REQUIREMENT_ID = parseWakeflowDurableIdOfKind(
  "requirement_7b7b7b7b-7b7b-47b7-87b7-7b7b7b7b7b7b",
  "requirement",
);

const UNREADABLE_MEMBER_NEXT = Object.freeze({
  frontier: "planning-facts-unreadable",
  owner: "controller",
  suggestedTool: "wakeflow_verify",
  blockers: ["planning-facts-unreadable:member"],
});

/** 工具结果接纳之后是无原型对象：转成普通值再比。 */
function plain(value: unknown): unknown {
  return value === undefined ? undefined : JSON.parse(JSON.stringify(value));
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

/** 从产品仓库记录一份受管证据（preview + apply），交回 apply 的结果本身（它的 `next`）。 */
async function recordEvidence(
  fixture: Readonly<{ fixtureRoot: string; workspacePath: string; demandId: string }>,
  relativePath: string,
) {
  const filePath = path.join(fixture.fixtureRoot, "ProductA", ...relativePath.split("/"));
  mkdirSync(path.dirname(filePath), { recursive: true, mode: 0o755 });
  writeFileSync(filePath, "recorded after the damage\n", { mode: 0o644 });
  const selection = {
    kind: "test-output",
    source: {
      kind: "managed-path",
      root: { kind: "repository", repositoryId: PLANNING_REPOSITORY_ID },
      path: relativePath,
      resourceType: "file",
    },
    contentReview: "reject",
  } as const;
  const execution = { durability: DISPOSABLE_WORKSPACE_DURABILITY };
  const request = { root: fixture.workspacePath, demandId: fixture.demandId, selection };
  const preview = await RECORD_EVIDENCE_TOOL.run(
    CODEX_TEST_HOST_RUNTIME,
    { ...request, mode: "preview" },
    execution,
  );
  if (preview.kind !== "WakeflowRecordEvidencePreview" || preview.planDigest === null) {
    throw new Error("Expected a ready evidence plan.");
  }
  return RECORD_EVIDENCE_TOOL.run(
    CODEX_TEST_HOST_RUNTIME,
    { ...request, mode: "apply", planDigest: preview.planDigest },
    execution,
  );
}

test("续接之后 supplement 的 requirement 成员被改写：record_evidence 的证据落下、结果照常返回，next 是带原因的阻塞形式；status 带与不带 demandId 都给出这个 Demand，页面照常刷新", async () => {
  const fixture = await createAcceptedDemandCompletionWorkspaceFixture();
  try {
    await COMPLETE_DEMAND_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
      root: fixture.workspacePath,
      mode: "apply",
      demandId: fixture.demandId,
    });
    const ledgerRoot = await RootedDirectory.open(
      path.join(fixture.fixtureRoot, "wakeflow-ledger"),
      "$root",
      DISPOSABLE_ROOT_OPTIONS,
    );
    let memberFile: string;
    try {
      const loaded = await publishFixtureRequirement(new LedgerAuthorityStore(ledgerRoot), {
        requirementId: SUPPLEMENT_REQUIREMENT_ID,
        title: "Supplement whose member is damaged later",
        demandType: "supplement",
        supplements: PLANNING_REQUIREMENT_ID,
      });
      const document = loaded.documents.find((entry) => entry.role === "requirement");
      if (document === undefined) throw new Error("Expected a requirement member.");
      memberFile = path.join(
        fixture.fixtureRoot,
        "wakeflow-ledger",
        ...ledgerAuthorityMemberRef(loaded.record, document.path).split("/"),
      );
      await placePendingClaimState(fixture.workspaceRoot, loaded);
    } finally {
      await ledgerRoot.close();
    }
    const continuation = {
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
      ...continuation,
      mode: "preview",
    });
    if (preview.kind !== "WakeflowDemandContinuationPreview" || preview.planDigest === null) {
      throw new Error("Expected an admitted continuation preview.");
    }
    await CONTINUE_DEMAND_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
      ...continuation,
      mode: "apply",
      planDigest: preview.planDigest,
    });

    // 改写 Ledger 里这份 supplement 的 requirement 成员（打开 Demand 时不再核对 supplement）。
    const mode = statSync(memberFile).mode & 0o777;
    chmodSync(memberFile, 0o600);
    writeFileSync(memberFile, "# damaged\n");
    chmodSync(memberFile, mode);

    const evidenceRoot = path.join(
      fixture.workspacePath,
      ...demandFinalRootRef(fixture.demandId).split("/"),
      "artifacts",
      "managed-evidence",
    );
    const entries = () => (existsSync(evidenceRoot) ? readdirSync(evidenceRoot).length : 0);
    const before = entries();
    const recorded = await recordEvidence(fixture, "artifacts/review/after-damage.txt");
    if (recorded.kind !== "WakeflowRecordEvidenceMutation" || recorded.publication === null) {
      throw new Error("Expected a recorded evidence publication.");
    }
    // 效果落下：多了这一份证据。结果照常返回，`next` 点出读不出的原因，不送去完成。
    equal(entries(), before + 1);
    ok(existsSync(path.join(evidenceRoot, recorded.publication.evidenceId)));
    deepEqual(plain(recorded.next), UNREADABLE_MEMBER_NEXT);

    const withDemand = await STATUS_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
      root: fixture.workspacePath,
      demandId: fixture.demandId,
    });
    deepEqual(plain(withDemand.next), UNREADABLE_MEMBER_NEXT);
    // 路由照样给出：续接要求先规划（N1 之前的路由，不带 uncovered）。
    equal(withDemand.route?.disposition, "work-available");
    deepEqual(plain(withDemand.route?.frontiers), [
      { scope: "demand", kind: "implementation-task-planning", owner: "target-task-planning" },
    ]);

    const overall = await STATUS_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
      root: fixture.workspacePath,
    });
    const listed = overall.demands.find((demand) => demand.demandId === fixture.demandId);
    equal(listed?.status, "observed");
    equal(listed?.frontier, "planning-facts-unreadable");
    equal(listed?.owner, "controller");
    equal(listed?.suggestedTool, "wakeflow_verify");
    // 动作列表里有这个 Demand 的这一步：去 verify。它不再被当成"没有可做的"而漏掉。
    deepEqual(plain(overall.nextActions.filter((action) => action.subject === fixture.demandId)), [
      {
        owner: "controller",
        tool: "wakeflow_verify",
        reason: "planning-facts-unreadable",
        subject: fixture.demandId,
      },
    ]);
    equal(
      overall.nextActions.some((action) => action.reason === "requirement-authoring"),
      false,
    );

    // 页面照常刷新，这个 Demand 的页写着同一条阻塞项。
    await refreshActiveProjection(fixture.workspaceRoot);
    const page = readFileSync(
      path.join(fixture.workspacePath, ...demandProjectionIndexRef(fixture.demandId).split("/")),
      "utf8",
    );
    ok(page.includes("planning-facts-unreadable:member"), page);
  } finally {
    await cleanupAcceptedDemandCompletionWorkspaceFixture(fixture);
  }
});

test("活目标的包不在：路由不带规划事实建（没有缺口），next 是去 verify 并带原因；验收全集读不出时前沿仍按规划的先后；没有原因的错误与中止照原样上抛", async () => {
  const fixture = await createDeliveryWorkspaceFixture();
  try {
    // 第二个目标的键选得让它的标识比第一个小：标识的次序与规划的先后相反（批 N2 复审 N1）。
    const draft = fixture.request.taskPackage;
    if (draft.workType !== "implementation") throw new Error("Expected an implementation draft.");
    const planned = await planFixtureTargetTask(fixture, {
      idempotencyKey: "n2-second",
      expectedStreamRevision: null,
      taskPackage: { ...draft, assignment: addFixtureRepository(fixture, "B") },
    });
    const order = [fixture.targetTaskId, planned.targetTask.targetTaskId] as const;
    ok(order[1] < order[0]);
    const targetsOf = (route: Awaited<ReturnType<typeof routeAndNextOf>>["route"]) =>
      route.frontiers.flatMap((frontier) =>
        frontier.scope === "target" ? [frontier.target.targetTaskId] : [],
      );
    await withContext(fixture.workspaceRoot, fixture.demandId, async (context) => {
      const sources = await readDemandResultReviewSources(context.demandRoot);
      // 读得出：缺口列在目标前沿之后，next 是规划在先的目标的投递规划。
      const readable = await routeAndNextOf(context.ledgerRoot, context.loaded, sources);
      deepEqual(
        readable.route.frontiers.map((frontier) => frontier.kind),
        [
          "implementation-delivery-planning",
          "implementation-delivery-planning",
          "implementation-task-planning",
        ],
      );
      deepEqual(targetsOf(readable.route), order);
      equal(readable.next.frontier, "implementation-delivery-planning");

      // 验收全集读不出（Ledger 换成空目录），包都在：前沿的次序仍是规划的先后，不退回标识的次序。
      const emptyLedgerPath = path.join(fixture.fixtureRoot, "empty-ledger");
      mkdirSync(emptyLedgerPath, { mode: 0o755 });
      const emptyLedger = await RootedDirectory.open(
        emptyLedgerPath,
        "$root",
        DISPOSABLE_ROOT_OPTIONS,
      );
      try {
        const unreadable = await routeAndNextOf(emptyLedger, context.loaded, sources);
        deepEqual(targetsOf(unreadable.route), order);
        equal(unreadable.next.frontier, "planning-facts-unreadable");
      } finally {
        await emptyLedger.close();
      }

      const withoutPackage = await routeAndNextOf(context.ledgerRoot, context.loaded, {
        ...sources,
        history: { ...sources.history, taskPackages: [] },
      });
      deepEqual(
        withoutPackage.route.frontiers.map((frontier) => frontier.kind),
        ["implementation-delivery-planning", "implementation-delivery-planning"],
      );
      deepEqual(withoutPackage.route.blockers, []);
      deepEqual(withoutPackage.next, {
        frontier: "planning-facts-unreadable",
        owner: "controller",
        suggestedTool: "wakeflow_verify",
        blockers: ["planning-facts-unreadable:coverage-task-package-missing"],
      });

      // 没有原因的错误不吞下。
      const unreasoned = new Error("no reason");
      await rejects(
        routeAndNextOf(context.ledgerRoot, context.loaded, {
          ...sources,
          history: {
            ...sources.history,
            get taskPackages(): never {
              throw unreasoned;
            },
          },
        }),
        (error: unknown) => error === unreasoned,
      );
      // 中止照原样上抛。
      const aborted = new AbortController();
      aborted.abort();
      await rejects(
        routeAndNextOf(context.ledgerRoot, context.loaded, sources, aborted.signal),
        (error: unknown) => error instanceof OperationAbortedError,
      );
    });
  } finally {
    await cleanupDeliveryWorkspaceFixture(fixture);
  }
});
