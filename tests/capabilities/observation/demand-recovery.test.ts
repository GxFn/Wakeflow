import { deepEqual, equal, rejects } from "node:assert/strict";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { type TestContext, test } from "node:test";

import { STATUS_TOOL, VERIFY_TOOL } from "../../../src/capabilities/observation/tool.js";
import { MAINTAIN_WORKSPACE_TOOL } from "../../../src/capabilities/workspace/tool.js";
import { renderDeterministicJsonDocument } from "../../../src/foundation/data/deterministic-json-document.js";
import { DEMAND_LIFECYCLE_JOURNAL_KIND } from "../../../src/governance/demand/demand-lifecycle-journal-reading.js";
import { WakeflowError } from "../../../src/kernel/error.js";
import {
  DEMAND_LIFECYCLE_JOURNALS_ROOT_REF,
  demandFinalRootRef,
  REQUIREMENT_BOARD_INDEX_REF,
  requirementClaimStateRef,
  WAKEFLOW_ACTIVE_WORKSPACE_STATUS_REF,
  WORKSPACE_MAINTENANCE_TRANSACTIONS_REF,
} from "../../../src/kernel/layout.js";
import { createMinimalWakeflowFreshConfigSelection } from "../../configuration/wakeflow-fresh-config-selection.fixture.js";
import {
  cleanupTargetTaskPlanningWorkspaceFixture,
  createTargetTaskPlanningWorkspaceFixture,
} from "../../governance/tasking/target-task-planning-service.fixture.js";
import { useDisposableDurability } from "../../support/disposable-durability.js";
import { runGit } from "../../support/git-fixture.js";
import { disposableRoot } from "../../support/temp-root.js";
import {
  applyCompletion,
  applyContinuation,
  applySupplementContinuation,
  currentNames,
  type LifecycleOrderCase,
  lifecycleOrderCase,
  publishSupplementPackage,
  recoverCompletion,
  renamedTo,
  SUPPLEMENT_REQUIREMENT_ID,
} from "../demand/lifecycle-order.fixture.js";
import { CODEX_TEST_HOST_RUNTIME } from "../../support/host-runtimes.js";

useDisposableDurability();

/**
 * 2 级（能力）：Demand 停在被打断的事务上时，status 与 verify 的下一步指向接手的 recover（1.4.1 段 1b，
 * 清单 2.2）。
 *
 * 状态经真实的服务造出（注入一次失败，或在根里手写一份恢复记录）。钉住四处：status 的 Demand 一行与
 * `nextActions`（不带标识也看得见，含根已退役的情形）；带标识的 status 的 `next`（根读得出才带 subject）；
 * verify 的 `next` 与"还留着的日志"那道门；以及不该指路的两种——什么记录都没有的打不开照旧拒绝，
 * 终态事件没有提交的旧日志不改变前沿。日志不能用或被删掉时（B21）同样指路，原因是
 * `lifecycle-journal-unusable`，日志被删掉的 Demand 在门里是 `lifecycle:<id>`；不属于这里任何 Demand 的日志
 * 与日志目录里外来的条目由那道门报出，下一步是维护。
 */

function status(scenario: LifecycleOrderCase, scoped: boolean) {
  return STATUS_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
    root: scenario.root,
    ...(scoped ? { demandId: scenario.demandId } : {}),
  });
}

function verify(scenario: LifecycleOrderCase) {
  return VERIFY_TOOL.run(CODEX_TEST_HOST_RUNTIME, { root: scenario.root });
}

/** 结果里的对象没有原型；按字段比较。 */
function plain<Entry extends object>(entries: readonly Entry[]): Entry[] {
  return entries.map((entry) => ({ ...entry }));
}

function recoveryAction(scenario: LifecycleOrderCase, tool: string) {
  return { owner: "controller", tool, reason: "demand-recovery", subject: scenario.demandId };
}

async function assertVerifyNamesRecovery(scenario: LifecycleOrderCase, tool: string) {
  const verified = await verify(scenario);
  equal(verified.ok, false);
  equal(verified.next.frontier, "demand-recovery");
  equal(verified.next.owner, "controller");
  equal(verified.next.suggestedTool, tool);
  equal(
    verified.next.blockers.includes(`demand-recovery:${scenario.demandId}`),
    true,
    verified.next.blockers.join(","),
  );
  return verified;
}

function inRoot(scenario: LifecycleOrderCase, ...segments: string[]): string {
  return path.join(scenario.workspace, ...scenario.demandRoot.split("/"), ...segments);
}

test("终态事件已提交、根还在：Demand 一行、nextActions、带标识的 next 与 verify 都指向 complete 的 recover；治好之后回到归档的读法", async (t) => {
  const scenario = await lifecycleOrderCase(t);
  scenario.failAfterRename(renamedTo(scenario.claimState));
  await rejects(applyCompletion(scenario), (error: unknown) => error instanceof WakeflowError);

  const overview = await status(scenario, false);
  const row = overview.demands.find((demand) => demand.demandId === scenario.demandId);
  equal(row?.lifecycle, "completed");
  equal(row?.frontier, "demand-recovery");
  equal(row?.owner, "controller");
  equal(row?.suggestedTool, "wakeflow_complete_demand");
  deepEqual(plain(overview.nextActions.filter((action) => action.reason === "demand-recovery")), [
    recoveryAction(scenario, "wakeflow_complete_demand"),
  ]);

  const scoped = await status(scenario, true);
  equal(scoped.route === null, false);
  equal(scoped.next.frontier, "demand-recovery");
  equal(scoped.next.suggestedTool, "wakeflow_complete_demand");
  deepEqual(scoped.next.blockers, ["lifecycle-journal-pending"]);
  equal(scoped.next.subject?.demandId, scenario.demandId);
  equal(scoped.next.subject?.streamRevision, row?.streamRevision);

  const verified = await assertVerifyNamesRecovery(scenario, "wakeflow_complete_demand");
  const journals = verified.gates.find((gate) => gate.name === "append-candidates-clear");
  equal(journals?.status, "fail");
  equal(journals?.code, `journal:${scenario.demandId}`);

  await recoverCompletion(scenario);
  const healed = await status(scenario, true);
  equal(healed.archive?.outcome, "completed");
  equal(healed.next.frontier, null);
  equal(
    (await status(scenario, false)).nextActions.some(
      (action) => action.reason === "demand-recovery",
    ),
    false,
  );
});

test("根已改名退役、日志还在：不带标识的 status 也给出恢复动作；带标识的给归档与恢复，不带 subject；verify 指向同一个 recover", async (t) => {
  const scenario = await lifecycleOrderCase(t);
  scenario.failNextRemoveTree((target) => target === scenario.retiredRoot);
  await rejects(applyCompletion(scenario), (error: unknown) => error instanceof WakeflowError);

  const overview = await status(scenario, false);
  equal(
    overview.demands.some((demand) => demand.demandId === scenario.demandId),
    false,
    "退役根不是活动 Demand",
  );
  deepEqual(plain(overview.nextActions.filter((action) => action.reason === "demand-recovery")), [
    recoveryAction(scenario, "wakeflow_complete_demand"),
  ]);

  const scoped = await status(scenario, true);
  equal(scoped.route, null);
  equal(scoped.archive?.outcome, "completed");
  equal(scoped.next.frontier, "demand-recovery");
  equal(scoped.next.suggestedTool, "wakeflow_complete_demand");
  equal(scoped.next.subject, undefined);

  await assertVerifyNamesRecovery(scenario, "wakeflow_complete_demand");
});

test("续接事件已追加、认领还没回来：活动 Demand 的前沿让位给 continue 的 recover，路线照给", async (t) => {
  const scenario = await lifecycleOrderCase(t);
  await applyCompletion(scenario);
  scenario.failBeforeRename((destination) => destination === scenario.claimState);
  await rejects(applyContinuation(scenario), (error: unknown) => error instanceof WakeflowError);

  const overview = await status(scenario, false);
  const row = overview.demands.find((demand) => demand.demandId === scenario.demandId);
  equal(row?.lifecycle, "active");
  equal(row?.frontier, "demand-recovery");
  equal(row?.suggestedTool, "wakeflow_continue_demand");
  deepEqual(
    plain(overview.nextActions.filter((action) => action.subject === scenario.demandId)),
    [recoveryAction(scenario, "wakeflow_continue_demand")],
    "这个 Demand 自己的前沿不应再出现",
  );

  const scoped = await status(scenario, true);
  equal(scoped.route === null, false);
  equal(scoped.next.frontier, "demand-recovery");
  equal(scoped.next.suggestedTool, "wakeflow_continue_demand");
  equal(scoped.next.subject?.demandId, scenario.demandId);

  await assertVerifyNamesRecovery(scenario, "wakeflow_continue_demand");
});

test("打不开的根：留着证据事务时带标识的 status 不再拒绝，指向证据的 recover；什么记录都没有时照旧拒绝，不带标识的 status 点名 verify（1.4.12 E2a）", async (t) => {
  const scenario = await lifecycleOrderCase(t);
  writeFileSync(inRoot(scenario, "stray.txt"), "x", { mode: 0o600 });
  await rejects(
    status(scenario, true),
    (error: unknown) =>
      error instanceof WakeflowError &&
      error.code === "precondition-failed" &&
      error.reason === "demand-unavailable" &&
      error.toPublicDetails().causeReason !== undefined,
  );
  const unloadable = await status(scenario, false);
  equal(
    unloadable.nextActions.some((action) => action.reason === "demand-recovery"),
    false,
  );
  // 1.4.12 批 E2a（L12 D2）：读不出的 Demand 不是空闲——点名 verify，不再请使用者起草需求。
  deepEqual(
    plain(unloadable.nextActions.filter((action) => action.subject === scenario.demandId)),
    [
      {
        owner: "controller",
        tool: "wakeflow_verify",
        reason: "demand-unavailable",
        subject: scenario.demandId,
      },
    ],
  );
  equal(
    unloadable.nextActions.some((action) => action.reason === "requirement-authoring"),
    false,
  );

  writeFileSync(inRoot(scenario, "transactions", "managed-evidence-publication.json"), "{}\n", {
    mode: 0o600,
  });
  const overview = await status(scenario, false);
  const row = overview.demands.find((demand) => demand.demandId === scenario.demandId);
  equal(row?.status, "unavailable");
  equal(row?.frontier, "demand-recovery");
  equal(row?.suggestedTool, "wakeflow_record_evidence");
  const scoped = await status(scenario, true);
  equal(scoped.route, null);
  equal(scoped.archive, null);
  equal(scoped.next.frontier, "demand-recovery");
  equal(scoped.next.suggestedTool, "wakeflow_record_evidence");
  deepEqual(scoped.next.blockers, ["evidence-publication-pending"]);
  equal(scoped.next.subject, undefined);
  await assertVerifyNamesRecovery(scenario, "wakeflow_record_evidence");
});

test("维护占着工作区（留着维护的事务文件）：verify 的下一步是维护，不点 Demand 的恢复；status 仍列出恢复动作", {
  timeout: 60_000,
}, async () => {
  // 生命周期夹具的本地协议目录不是完整布局（协议读作 conflict），这里换用布局完整的规划夹具。
  const fixture = await createTargetTaskPlanningWorkspaceFixture({ freshBaseline: true });
  try {
    const root = fixture.workspacePath;
    const reconcile = { root, mode: "preview", action: "reconcile", request: {} };
    const converge = await MAINTAIN_WORKSPACE_TOOL.run(CODEX_TEST_HOST_RUNTIME, reconcile);
    if (converge.mode !== "preview" || converge.planDigest === null)
      throw new Error("Expected fixture mode convergence.");
    await MAINTAIN_WORKSPACE_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
      ...reconcile,
      mode: "apply",
      planDigest: converge.planDigest,
    });
    const demandId = fixture.request.demandId;
    writeFileSync(
      path.join(
        root,
        ...demandFinalRootRef(demandId).split("/"),
        "transactions",
        "managed-evidence-publication.json",
      ),
      "{}\n",
      { mode: 0o600 },
    );
    const named = await VERIFY_TOOL.run(CODEX_TEST_HOST_RUNTIME, { root });
    equal(named.next.frontier, "demand-recovery", JSON.stringify(named.next));
    equal(named.next.suggestedTool, "wakeflow_record_evidence");
    equal(named.next.blockers.includes(`demand-recovery:${demandId}`), true);

    // 这时任何变更（含证据的 recover）都会被操作范围的维护保留挡下：先做的是维护。
    const transactions = path.join(root, ...WORKSPACE_MAINTENANCE_TRANSACTIONS_REF.split("/"));
    mkdirSync(transactions, { recursive: true, mode: 0o700 });
    writeFileSync(path.join(transactions, "left-behind"), "x", { mode: 0o600 });
    const verified = await VERIFY_TOOL.run(CODEX_TEST_HOST_RUNTIME, { root });
    equal(verified.ok, false);
    equal(verified.next.frontier, "workspace-maintenance", JSON.stringify(verified.next));
    equal(verified.next.suggestedTool, "wakeflow_maintain_workspace");
    equal(
      verified.next.blockers.some((code) => code.startsWith("demand-recovery:")),
      false,
      verified.next.blockers.join(","),
    );
    const overview = await STATUS_TOOL.run(CODEX_TEST_HOST_RUNTIME, { root });
    equal(overview.overall, "maintenance");
    equal(overview.maintenance.protocol, "recovery-required");
    deepEqual(plain(overview.nextActions.filter((action) => action.reason === "demand-recovery")), [
      {
        owner: "controller",
        tool: "wakeflow_record_evidence",
        reason: "demand-recovery",
        subject: demandId,
      },
    ]);
  } finally {
    await cleanupTargetTaskPlanningWorkspaceFixture(fixture);
  }
});

test("终态事件没有提交的旧日志与读不出的日志：前沿不变，verify 不把它算作还留着的日志", async (t) => {
  const scenario = await lifecycleOrderCase(t);
  const before = await status(scenario, true);
  const journal = path.join(scenario.workspace, scenario.journal);
  mkdirSync(path.dirname(journal), { recursive: true, mode: 0o700 });
  // 一份形状完整的完成日志，计划里的终态事件不在流里：Demand 还是活动的，这份日志只是没有生效的意图。
  // 把"有日志就点名"当成规则时，这一份会被点名；读不出的那一份不会。
  const stale = renderDeterministicJsonDocument({
    kind: DEMAND_LIFECYCLE_JOURNAL_KIND,
    schemaVersion: 1,
    plan: {
      action: "complete",
      demandId: scenario.demandId,
      eventId: "demand-event_99999999-9999-4999-8999-999999999999",
    },
    planDigest: `sha256:${"9".repeat(64)}`,
    verify: null,
  });
  for (const text of [stale, "garbage\n"]) {
    writeFileSync(journal, text, { mode: 0o600 });
    const scoped = await status(scenario, true);
    equal(scoped.next.frontier, before.next.frontier);
    equal(scoped.next.frontier === "demand-recovery", false);
    const overview = await status(scenario, false);
    equal(
      overview.nextActions.some((action) => action.reason === "demand-recovery"),
      false,
    );
    equal(
      overview.demands.find((demand) => demand.demandId === scenario.demandId)?.frontier ===
        "demand-recovery",
      false,
    );
    const verified = await verify(scenario);
    equal(verified.next.frontier === "demand-recovery", false);
    equal(
      verified.next.blockers.some((code) => code.startsWith("demand-recovery:")),
      false,
    );
    equal(verified.gates.find((gate) => gate.name === "append-candidates-clear")?.status, "pass");
  }
});

function journalGate(verified: Awaited<ReturnType<typeof verify>>) {
  return verified.gates.find((gate) => gate.name === "append-candidates-clear");
}

test("日志被删掉、终态事件已提交而根还在：status 与 verify 指向 complete 的 recover，原因 lifecycle-journal-unusable，门报 lifecycle:<id>（B21）", async (t) => {
  const scenario = await lifecycleOrderCase(t);
  scenario.failAfterRename(renamedTo(scenario.claimState));
  await rejects(applyCompletion(scenario), (error: unknown) => error instanceof WakeflowError);
  rmSync(path.join(scenario.workspace, scenario.journal));

  const overview = await status(scenario, false);
  const row = overview.demands.find((demand) => demand.demandId === scenario.demandId);
  equal(row?.frontier, "demand-recovery");
  equal(row?.suggestedTool, "wakeflow_complete_demand");
  const scoped = await status(scenario, true);
  equal(scoped.next.suggestedTool, "wakeflow_complete_demand");
  deepEqual(scoped.next.blockers, ["lifecycle-journal-unusable"]);
  equal(scoped.next.subject?.demandId, scenario.demandId);

  const verified = await assertVerifyNamesRecovery(scenario, "wakeflow_complete_demand");
  equal(journalGate(verified)?.status, "fail");
  equal(journalGate(verified)?.code, `lifecycle:${scenario.demandId}`);

  await recoverCompletion(scenario);
  equal(journalGate(await verify(scenario))?.status, "pass");
});

test("读不出的日志、续接事件已写：status 指向 continue 的 recover，原因 lifecycle-journal-unusable，门报 journal:<id>（B21）", async (t) => {
  const scenario = await lifecycleOrderCase(t);
  await applyCompletion(scenario);
  scenario.failBeforeRename((destination) => destination === scenario.claimState);
  await rejects(applyContinuation(scenario), (error: unknown) => error instanceof WakeflowError);
  writeFileSync(path.join(scenario.workspace, scenario.journal), "garbage\n", { mode: 0o600 });

  const overview = await status(scenario, false);
  deepEqual(plain(overview.nextActions.filter((action) => action.subject === scenario.demandId)), [
    recoveryAction(scenario, "wakeflow_continue_demand"),
  ]);
  const scoped = await status(scenario, true);
  equal(scoped.next.suggestedTool, "wakeflow_continue_demand");
  deepEqual(scoped.next.blockers, ["lifecycle-journal-unusable"]);
  const verified = await assertVerifyNamesRecovery(scenario, "wakeflow_continue_demand");
  equal(journalGate(verified)?.code, `journal:${scenario.demandId}`);
});

/** 一个 fresh-initialize 出来的工作区：布局完整，status 的下一步里没有维护。 */
async function freshWorkspace(t: TestContext): Promise<string> {
  const base = disposableRoot(t, "wakeflow-lifecycle-residue-");
  const root = path.join(base, "Workspace");
  const product = path.join(base, "ProductA");
  mkdirSync(root);
  mkdirSync(product);
  runGit(root, "init", "--quiet");
  runGit(product, "init", "--quiet");
  runGit(product, "commit", "--quiet", "--allow-empty", "-m", "init");
  const selection = createMinimalWakeflowFreshConfigSelection();
  (selection.storage as Record<string, unknown>).ledgerRoot = "Ledger";
  const fresh = { root, action: "fresh-initialize", request: { selection } };
  const preview = await MAINTAIN_WORKSPACE_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
    ...fresh,
    mode: "preview",
  });
  if (preview.mode !== "preview" || preview.planDigest === null) {
    throw new Error("Expected a ready Fresh plan.");
  }
  await MAINTAIN_WORKSPACE_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
    ...fresh,
    mode: "apply",
    planDigest: preview.planDigest,
  });
  return root;
}

test("不属于这里任何 Demand 的日志与日志目录里外来的条目：一个下一步里本来没有维护的工作区多出维护，门报 journal:<id> 与 journals:foreign-<n>，不点名 Demand 的 recover（B21）", {
  timeout: 60_000,
}, async (t) => {
  const root = await freshWorkspace(t);
  const maintenance = async () => {
    const overview = await STATUS_TOOL.run(CODEX_TEST_HOST_RUNTIME, { root });
    equal(
      overview.nextActions.some((action) => action.reason === "demand-recovery"),
      false,
    );
    return plain(
      overview.nextActions.filter((action) => action.reason === "workspace-maintenance"),
    );
  };
  const journalCode = async () =>
    journalGate(await VERIFY_TOOL.run(CODEX_TEST_HOST_RUNTIME, { root }));
  deepEqual(await maintenance(), [], "基线：没有维护");
  equal((await journalCode())?.status, "pass");
  const maintainAction = {
    owner: "controller",
    tool: "wakeflow_maintain_workspace",
    reason: "workspace-maintenance",
    subject: null,
  };

  const journals = path.join(root, ...DEMAND_LIFECYCLE_JOURNALS_ROOT_REF.split("/"));
  mkdirSync(journals, { recursive: true, mode: 0o700 });
  const orphan = path.join(journals, "demand_33333333-3333-4333-8333-333333333333.json");
  writeFileSync(orphan, "garbage\n", { mode: 0o600 });
  deepEqual(await maintenance(), [maintainAction], "无主的日志");
  const withOrphan = await VERIFY_TOOL.run(CODEX_TEST_HOST_RUNTIME, { root });
  equal(journalGate(withOrphan)?.code, "journal:demand_33333333-3333-4333-8333-333333333333");
  equal(withOrphan.next.frontier, "workspace-maintenance", JSON.stringify(withOrphan.next));
  equal(
    withOrphan.next.blockers.some((code) => code.startsWith("demand-recovery:")),
    false,
  );

  rmSync(orphan);
  writeFileSync(path.join(journals, "notes.txt"), "x", { mode: 0o600 });
  deepEqual(await maintenance(), [maintainAction], "外来的条目");
  equal((await journalCode())?.code, "journals:foreign-1");
});

test("提交之后、刷新页面之前被杀留下的过期页面：看板索引或活动投影不是当前状态时，status 的下一步多出维护；维护之后两道门都过（B21 后续）", {
  timeout: 60_000,
}, async (t) => {
  const root = await freshWorkspace(t);
  const maintenance = async () =>
    plain(
      (await STATUS_TOOL.run(CODEX_TEST_HOST_RUNTIME, { root })).nextActions.filter(
        (action) => action.reason === "workspace-maintenance",
      ),
    );
  const gate = async (name: string) =>
    (await VERIFY_TOOL.run(CODEX_TEST_HOST_RUNTIME, { root })).gates.find(
      (entry) => entry.name === name,
    );
  const maintainAction = {
    owner: "controller",
    tool: "wakeflow_maintain_workspace",
    reason: "workspace-maintenance",
    subject: null,
  };
  const reconcile = async () => {
    const request = { root, action: "reconcile", request: {} } as const;
    const preview = await MAINTAIN_WORKSPACE_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
      ...request,
      mode: "preview",
    });
    if (preview.mode !== "preview" || preview.planDigest === null)
      throw new Error(`reconcile is blocked: ${JSON.stringify(preview)}`);
    await MAINTAIN_WORKSPACE_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
      ...request,
      mode: "apply",
      planDigest: preview.planDigest,
    });
  };
  deepEqual(await maintenance(), [], "基线：没有维护");

  const boardIndex = path.join(root, ...REQUIREMENT_BOARD_INDEX_REF.split("/"));
  writeFileSync(
    boardIndex,
    `${readFileSync(boardIndex, "utf8")}\nleft over from an older render\n`,
  );
  equal((await gate("board-consistency"))?.code, "index-stale");
  deepEqual(await maintenance(), [maintainAction], "过期的看板索引");
  await reconcile();
  equal((await gate("board-consistency"))?.status, "pass");
  deepEqual(await maintenance(), []);

  const statusPage = path.join(root, ...WAKEFLOW_ACTIVE_WORKSPACE_STATUS_REF.split("/"));
  rmSync(statusPage);
  equal((await gate("active-projection"))?.status, "fail");
  deepEqual(await maintenance(), [maintainAction], "缺失的活动投影");
  await reconcile();
  equal((await gate("active-projection"))?.status, "pass");
  deepEqual(await maintenance(), []);
});

test("根已改名退役、日志被删掉：退役树就是信号，status 与 verify 指向 complete 的 recover（门报 lifecycle:<id>），recover 清掉它（B21）", async (t) => {
  const scenario = await lifecycleOrderCase(t);
  scenario.failNextRemoveTree((target) => target === scenario.retiredRoot);
  await rejects(applyCompletion(scenario), (error: unknown) => error instanceof WakeflowError);
  rmSync(path.join(scenario.workspace, scenario.journal));
  equal(currentNames(scenario, ".retire-").length, 1);

  deepEqual(
    plain(
      (await status(scenario, false)).nextActions.filter(
        (action) => action.reason === "demand-recovery",
      ),
    ),
    [recoveryAction(scenario, "wakeflow_complete_demand")],
  );
  const scoped = await status(scenario, true);
  equal(scoped.next.suggestedTool, "wakeflow_complete_demand");
  deepEqual(scoped.next.blockers, ["lifecycle-journal-unusable"]);
  const verified = await assertVerifyNamesRecovery(scenario, "wakeflow_complete_demand");
  equal(journalGate(verified)?.code, `lifecycle:${scenario.demandId}`);

  await recoverCompletion(scenario);
  deepEqual(currentNames(scenario, ".retire-"), []);
  equal(journalGate(await verify(scenario))?.status, "pass");
});

test("续接并入 supplement、只剩这次的 supplement 还 pending、日志被删掉：状态里列着而看板上没被认领的包就是信号，status 指向 continue 的 recover（B21）", async (t) => {
  const scenario = await lifecycleOrderCase(t);
  await publishSupplementPackage(scenario);
  await applyCompletion(scenario);
  scenario.failBeforeRename(
    (destination) => destination === requirementClaimStateRef(SUPPLEMENT_REQUIREMENT_ID),
  );
  await rejects(
    applySupplementContinuation(scenario),
    (error: unknown) => error instanceof WakeflowError,
  );
  rmSync(path.join(scenario.workspace, scenario.journal));

  const overview = await status(scenario, false);
  const row = overview.demands.find((demand) => demand.demandId === scenario.demandId);
  equal(row?.lifecycle, "active");
  equal(row?.frontier, "demand-recovery");
  equal(row?.suggestedTool, "wakeflow_continue_demand");
  const scoped = await status(scenario, true);
  deepEqual(scoped.next.blockers, ["lifecycle-journal-unusable"]);
  const verified = await assertVerifyNamesRecovery(scenario, "wakeflow_continue_demand");
  equal(journalGate(verified)?.code, `lifecycle:${scenario.demandId}`);
});
