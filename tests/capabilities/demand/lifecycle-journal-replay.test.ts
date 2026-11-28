import { equal, rejects } from "node:assert/strict";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";

import { CANCEL_DEMAND_TOOL, COMPLETE_DEMAND_TOOL } from "../../../src/capabilities/demand/tool.js";
import { WakeflowError } from "../../../src/kernel/error.js";
import { useDisposableDurability } from "../../support/disposable-durability.js";
import { CODEX_TEST_HOST_RUNTIME } from "../../support/host-runtimes.js";
import { type JournalFields, journalTextAsWrittenBy144 } from "./lifecycle-journal.fixture.js";
import {
  applyCompletion,
  applyContinuation,
  type LifecycleOrderCase,
  lifecycleOrderCase,
  recoverCompletion,
  recoverContinuation,
  renamedTo,
} from "./lifecycle-order.fixture.js";

useDisposableDurability();

/**
 * 2 级（能力）：生命周期步骤日志在真实的中断状态上重放（open-items B19）。
 *
 * 完成、取消、续接各停在写下日志之后，今天的写者留下的日志与按 1.4.4 的写者拼出的同一份计划逐字节相同——
 * 磁盘格式没有变，从 1.4.4 更新上来时正好留着的一份照样能重放；把日志换成 1.4.4 拼出的那一份，recover
 * 治好。日志坏了时 recover 的回答是 `recovery-required/journal-invalid`，`path` 指到日志里：此前标识坏了报
 * `invalid-request/demand-id`、指向请求，属于别的 Demand 的计划会被照着重放。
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

async function refusalOf(run: () => Promise<unknown>): Promise<WakeflowError> {
  try {
    await run();
  } catch (error: unknown) {
    if (error instanceof WakeflowError) return error;
    throw error;
  }
  throw new Error("Expected a refusal.");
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

test("日志坏了：recover 拒绝为 journal-invalid，path 指到日志里；放回原来的一份之后 recover 治好", async (t) => {
  const scenario = await lifecycleOrderCase(t);
  scenario.failAfterRename(renamedTo(scenario.claimState));
  await rejects(applyCompletion(scenario), (error: unknown) => error instanceof WakeflowError);
  const { text, fields } = journalAndRebuild(scenario);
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
  const corruptions: readonly (readonly [string, string, string])[] = [
    [
      "种类不对",
      json((journal) => {
        journal.kind = "WakeflowSomethingElse";
      }),
      "$journal/kind",
    ],
    [
      "标识坏了（此前是 invalid-request/demand-id，指向 $request.demandId）",
      json((journal) => {
        journal.plan = { ...plan(journal), demandId: "demand_not-a-uuid" };
      }),
      "$journal/plan/demandId",
    ],
    [
      "缺一个计划字段",
      json((journal) => {
        const { configDigest: _dropped, ...rest } = plan(journal);
        journal.plan = rest;
      }),
      "$journal/plan",
    ],
    [
      "计划摘要对不上",
      json((journal) => {
        journal.planDigest = `sha256:${"0".repeat(64)}`;
      }),
      "$journal/planDigest",
    ],
    [
      "计划属于别的 Demand（此前会照着重放）",
      journalTextAsWrittenBy144({ ...fields, plan: { ...fields.plan, demandId: OTHER_DEMAND_ID } }),
      "$journal/plan/demandId",
    ],
  ];
  for (const [label, corrupted, expectedPath] of corruptions) {
    writeFileSync(journalFile(scenario), corrupted, { mode: 0o600 });
    const refusal = await refusalOf(() =>
      COMPLETE_DEMAND_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
        root: scenario.root,
        mode: "recover",
        operationId: scenario.demandId,
      }),
    );
    equal(`${refusal.code}/${refusal.reason}`, "recovery-required/journal-invalid", label);
    equal(refusal.path, expectedPath, label);
    equal(readFileSync(journalFile(scenario), "utf8"), corrupted, label);
  }
  writeFileSync(journalFile(scenario), text, { mode: 0o600 });
  await recoverCompletion(scenario);
  equal(existsSync(journalFile(scenario)), false);
});
