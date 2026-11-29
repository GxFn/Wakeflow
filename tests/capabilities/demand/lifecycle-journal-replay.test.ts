import { deepEqual, equal, notEqual, rejects } from "node:assert/strict";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";

import { CANCEL_DEMAND_TOOL, COMPLETE_DEMAND_TOOL } from "../../../src/capabilities/demand/tool.js";
import { parseUtcInstant } from "../../../src/foundation/time/utc-instant.js";
import {
  readRequirementClaimState,
  replaceRequirementClaimStateFile,
  withdrawRequirementClaim,
} from "../../../src/governance/ledger/requirement-board.js";
import { WakeflowError } from "../../../src/kernel/error.js";
import { PLANNING_REQUIREMENT_ID } from "../../governance/tasking/target-task-planning-service.fixture.js";
import { useDisposableDurability } from "../../support/disposable-durability.js";
import { CODEX_TEST_HOST_RUNTIME } from "../../support/host-runtimes.js";
import { type JournalFields, journalTextAsWrittenBy144 } from "./lifecycle-journal.fixture.js";
import {
  applyCompletion,
  applyContinuation,
  claimStatus,
  type LifecycleOrderCase,
  lifecycleOrderCase,
  recoverCompletion,
  recoverContinuation,
  renamedTo,
  snapshotScenario,
} from "./lifecycle-order.fixture.js";

useDisposableDurability();

/**
 * 2 级（能力）：生命周期步骤日志在真实的中断状态上重放（open-items B19），以及日志不能用时工作区说了算
 * （B21）。
 *
 * 完成、取消、续接各停在写下日志之后，今天的写者留下的日志与按 1.4.4 的写者拼出的同一份计划逐字节相同——
 * 磁盘格式没有变，从 1.4.4 更新上来时正好留着的一份照样能重放；把日志换成 1.4.4 拼出的那一份，recover
 * 治好。日志坏了（种类、标识、缺字段、摘要、别的 Demand 的计划）时 recover 按工作区收场，终态与照日志重放的
 * 相同。终态事件已提交、归档还没封时日志坏了，按完成时的那组门重新取 verify 报告封档（裁决 R3）：与 1.4.4
 * 写下的日志里计划时的报告逐字节相同，归档清单只差 `archivedAt`——完成与取消各一次，后者的取消原因此刻已在
 * 提交里，负载隐私扫描照样通过。
 */

const OTHER_DEMAND_ID = "demand_6d5c4b3a-2f1e-4d0c-9b8a-796857463524";

function journalFile(scenario: LifecycleOrderCase): string {
  return path.join(scenario.workspace, scenario.journal);
}

/** 盘面上这一份日志，以及按 1.4.4 的写者从同样的字段拼出的文本。 */
function journalAndRebuild(scenario: LifecycleOrderCase): Readonly<{
  text: string;
  fields: JournalFields;
  rebuilt: string;
}> {
  const text = readFileSync(journalFile(scenario), "utf8");
  const fields: JournalFields = JSON.parse(text);
  return { text, fields, rebuilt: journalTextAsWrittenBy144(fields) };
}

test("完成停在认领状态置终态之后：日志与 1.4.4 写下的逐字节相同，换成 1.4.4 的那一份 recover 照样治好", async (t) => {
  const scenario = await lifecycleOrderCase(t);
  scenario.failAfterRename(renamedTo(scenario.claimState));
  await rejects(applyCompletion(scenario), (error: unknown) => error instanceof WakeflowError);
  const { text, rebuilt } = journalAndRebuild(scenario);
  equal(rebuilt, text);
  writeFileSync(journalFile(scenario), rebuilt, { mode: 0o600 });
  await recoverCompletion(scenario);
  equal(existsSync(journalFile(scenario)), false);
});

test("取消停在认领状态置终态之后：带理由的取消日志与 1.4.4 写下的逐字节相同，recover 照样治好", async (t) => {
  const scenario = await lifecycleOrderCase(t);
  const request = {
    root: scenario.root,
    demandId: scenario.demandId,
    reason: "No longer wanted.",
  } as const;
  const preview = await CANCEL_DEMAND_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
    ...request,
    mode: "preview",
  });
  if (preview.kind !== "WakeflowDemandCancellationPreview" || preview.planDigest === null)
    throw new Error("Expected a ready cancellation preview.");
  const planDigest = preview.planDigest;
  scenario.failAfterRename(renamedTo(scenario.claimState));
  await rejects(
    CANCEL_DEMAND_TOOL.run(CODEX_TEST_HOST_RUNTIME, { ...request, mode: "apply", planDigest }),
    (error: unknown) => error instanceof WakeflowError,
  );
  const { text, fields, rebuilt } = journalAndRebuild(scenario);
  equal(fields.plan.action, "cancel");
  equal(rebuilt, text);
  writeFileSync(journalFile(scenario), rebuilt, { mode: 0o600 });
  const recovered = await CANCEL_DEMAND_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
    root: scenario.root,
    mode: "recover",
    operationId: scenario.demandId,
  });
  if (recovered.kind !== "WakeflowDemandCancellationMutation")
    throw new Error("Expected a mutation.");
  equal(recovered.disposition, "recovered");
  equal(existsSync(journalFile(scenario)), false);
});

test("续接停在根放回之前：续接日志与 1.4.4 写下的逐字节相同，换成 1.4.4 的那一份 recover 照样治好", async (t) => {
  const scenario = await lifecycleOrderCase(t);
  await applyCompletion(scenario);
  scenario.failBeforeRename((destination) => destination === scenario.demandRoot);
  await rejects(applyContinuation(scenario), (error: unknown) => error instanceof WakeflowError);
  const { text, fields, rebuilt } = journalAndRebuild(scenario);
  equal(fields.plan.action, "continue");
  equal(rebuilt, text);
  writeFileSync(journalFile(scenario), rebuilt, { mode: 0o600 });
  await recoverContinuation(scenario);
  equal(existsSync(journalFile(scenario)), false);
});

/** 已封的归档（十位修订号的目录）；还没有归档目录时为空。 */
function sealedArchives(scenario: LifecycleOrderCase): readonly string[] {
  const archives = path.join(scenario.ledger, "archives", scenario.demandId);
  return existsSync(archives)
    ? readdirSync(archives).filter((name) => /^[0-9]{10}$/u.test(name))
    : [];
}

/** 这个 Demand 唯一的一份归档：清单与 verify 报告的文本。 */
function archiveTexts(
  scenario: LifecycleOrderCase,
): Readonly<{ manifest: string; report: string }> {
  const archives = path.join(scenario.ledger, "archives", scenario.demandId);
  const names = sealedArchives(scenario);
  equal(names.length, 1, names.join(","));
  const archive = path.join(archives, names[0] ?? "");
  return {
    manifest: readFileSync(path.join(archive, "manifest.json"), "utf8"),
    report: readFileSync(path.join(archive, "verify-report.json"), "utf8"),
  };
}

/** 清单去掉封档时刻与覆盖它的摘要：别的成员都应相同。 */
function manifestWithoutTime(text: string): unknown {
  const { archivedAt: _archivedAt, manifestDigest: _manifestDigest, ...rest } = JSON.parse(text);
  return rest;
}

test("日志坏了：recover 按工作区收场，终态与照日志重放的终态相同", async (t) => {
  const scenario = await lifecycleOrderCase(t);
  scenario.failAfterRename(renamedTo(scenario.claimState));
  await rejects(applyCompletion(scenario), (error: unknown) => error instanceof WakeflowError);
  const { text, fields } = journalAndRebuild(scenario);
  const interrupted = snapshotScenario(t, scenario);
  await recoverCompletion(scenario);
  const replayed = archiveTexts(scenario);

  const json = (change: (journal: Record<string, unknown>) => void): string => {
    const journal: Record<string, unknown> = JSON.parse(text);
    change(journal);
    return `${JSON.stringify(journal, null, 2)}\n`;
  };
  const plan = (journal: Record<string, unknown>): Record<string, unknown> => {
    const value = journal.plan;
    if (value === null || typeof value !== "object" || Array.isArray(value))
      throw new Error("plan");
    return { ...value };
  };
  const corruptions: readonly (readonly [string, string])[] = [
    [
      "种类不对",
      json((journal) => {
        journal.kind = "WakeflowSomethingElse";
      }),
    ],
    [
      "标识坏了",
      json((journal) => {
        journal.plan = { ...plan(journal), demandId: "demand_not-a-uuid" };
      }),
    ],
    [
      "缺一个计划字段",
      json((journal) => {
        const { configDigest: _dropped, ...rest } = plan(journal);
        journal.plan = rest;
      }),
    ],
    [
      "计划摘要对不上",
      json((journal) => {
        journal.planDigest = `sha256:${"0".repeat(64)}`;
      }),
    ],
    [
      "计划属于别的 Demand（此前会照着重放）",
      journalTextAsWrittenBy144({ ...fields, plan: { ...fields.plan, demandId: OTHER_DEMAND_ID } }),
    ],
  ];
  for (const [label, corrupted] of corruptions) {
    interrupted();
    writeFileSync(journalFile(scenario), corrupted, { mode: 0o600 });
    await recoverCompletion(scenario);
    equal(existsSync(journalFile(scenario)), false, label);
    equal(existsSync(path.join(scenario.workspace, scenario.demandRoot)), false, label);
    equal(await claimStatus(scenario), "archived", label);
    deepEqual(archiveTexts(scenario), replayed, label);
  }
});

for (const action of ["complete", "cancel"] as const) {
  test(`${action} 停在终态事件之后、归档封之前（T1），1.4.4 写下的日志坏了：重新取的 verify 报告与日志里计划时的相同，清单只差 archivedAt（R3）`, async (t) => {
    const scenario = await lifecycleOrderCase(t);
    const reason = "No longer wanted: the requirement moved to another program.";
    const tool = action === "complete" ? COMPLETE_DEMAND_TOOL : CANCEL_DEMAND_TOOL;
    const recoverIt = () =>
      tool.run(CODEX_TEST_HOST_RUNTIME, {
        root: scenario.root,
        mode: "recover",
        operationId: scenario.demandId,
      });
    const applyIt = async () => {
      if (action === "complete") return applyCompletion(scenario);
      const preview = await CANCEL_DEMAND_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
        root: scenario.root,
        mode: "preview",
        demandId: scenario.demandId,
        reason,
      });
      if (preview.kind !== "WakeflowDemandCancellationPreview" || preview.planDigest === null)
        throw new Error("Expected a ready cancellation preview.");
      return CANCEL_DEMAND_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
        root: scenario.root,
        mode: "apply",
        demandId: scenario.demandId,
        reason,
        planDigest: preview.planDigest,
      });
    };
    scenario.failBeforeRename(
      (destination) =>
        destination.startsWith(`${scenario.archives}/`) && /\/[0-9]{10}$/u.test(destination),
    );
    await rejects(applyIt(), (error: unknown) => error instanceof WakeflowError);
    deepEqual(sealedArchives(scenario), []);
    // 盘面上的日志就是 1.4.4 写下的那一份（逐字节）。
    const { text, fields, rebuilt } = journalAndRebuild(scenario);
    equal(rebuilt, text);
    const planned = fields.verify;
    if (planned === null) throw new Error("Expected a plan-time verify report.");
    const interrupted = snapshotScenario(t, scenario);

    const replayed = await recoverIt();
    equal("disposition" in replayed ? replayed.disposition : null, "recovered");
    const fromJournal = archiveTexts(scenario);

    interrupted();
    writeFileSync(journalFile(scenario), "garbage\n", { mode: 0o600 });
    const derived = await recoverIt();
    equal("disposition" in derived ? derived.disposition : null, "recovered");
    equal(existsSync(journalFile(scenario)), false);
    const fromWorkspace = archiveTexts(scenario);

    const report = JSON.parse(fromWorkspace.report);
    equal(report.observationDigest, planned.observationDigest);
    equal(fromWorkspace.report, fromJournal.report);
    deepEqual(report.gates, planned.gates);
    const gate = (name: string) =>
      report.gates.find((entry: { gate: string }) => entry.gate === name)?.status;
    // 终态的聚合上照样读得出验收覆盖；取消的原因此刻在提交里，负载隐私扫描照样通过。
    equal(gate("requirement-coverage"), "pass");
    equal(gate("payload-privacy"), "pass");
    equal(JSON.parse(fromWorkspace.manifest).verify.observationDigest, planned.observationDigest);
    deepEqual(
      manifestWithoutTime(fromWorkspace.manifest),
      manifestWithoutTime(fromJournal.manifest),
    );
    notEqual(fromWorkspace.manifest.length, 0);
  });
}

test("照日志重放时需求包已被外来的改动撤回：拒绝 precondition-failed/package-claim，状态在 details 里（B26），日志与根原样", async (t) => {
  const scenario = await lifecycleOrderCase(t);
  // 归档已封、认领还没动：日志能用并且对得上，recover 照它重放，走到步骤 3。
  scenario.failBeforeRename((destination) => destination === scenario.claimState);
  await rejects(applyCompletion(scenario), (error: unknown) => error instanceof WakeflowError);
  const source = await readRequirementClaimState(
    scenario.fixture.workspaceRoot,
    PLANNING_REQUIREMENT_ID,
  );
  if (source === null) throw new Error("Expected the claim state.");
  await replaceRequirementClaimStateFile(
    scenario.fixture.workspaceRoot,
    source,
    withdrawRequirementClaim(
      source.state,
      "withdrawn outside Wakeflow",
      parseUtcInstant("2026-11-29T10:00:00.000Z"),
    ),
  );
  let refusal: unknown = null;
  try {
    await COMPLETE_DEMAND_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
      root: scenario.root,
      mode: "recover",
      operationId: scenario.demandId,
    });
  } catch (error: unknown) {
    refusal = error;
  }
  if (!(refusal instanceof WakeflowError))
    throw new Error(`Expected a refusal: ${String(refusal)}`);
  deepEqual(refusal.toPublicDetails(), {
    code: "precondition-failed",
    reason: "package-claim",
    path: "$board",
    retryable: false,
    details: { status: "withdrawn" },
  });
  equal(existsSync(journalFile(scenario)), true);
  equal(existsSync(path.join(scenario.workspace, scenario.demandRoot)), true);
});
