import { deepEqual, equal, ok } from "node:assert/strict";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";

import {
  CANCEL_DEMAND_TOOL,
  COMPLETE_DEMAND_TOOL,
  CONTINUE_DEMAND_TOOL,
  CREATE_DEMAND_TOOL,
} from "../../../src/capabilities/demand/tool.js";
import { STATUS_TOOL, VERIFY_TOOL } from "../../../src/capabilities/observation/tool.js";
import { renderDeterministicJsonDocument } from "../../../src/foundation/data/deterministic-json-document.js";
import { WakeflowError } from "../../../src/kernel/error.js";
import { demandEventSourcingPublicationAuthoredDemand } from "../../governance/demand/demand-event-sourcing-publication-service.fixture.js";
import { PLANNING_REQUIREMENT_ID } from "../../governance/tasking/target-task-planning-service.fixture.js";
import { CODEX_TEST_HOST_RUNTIME } from "../../support/host-runtimes.js";
import { claimStatus, currentNames, type LifecycleOrderCase } from "./lifecycle-order.fixture.js";

/**
 * 生命周期日志不能用时的崩溃式用例共用的部分（open-items B21，设计第 5.2 节）：怎样弄坏日志，以及每个用例
 * 断言的六件事——status 点名哪一个 recover、被拒的生命周期调用带着同样的 `details`、一次 recover 到达预期的
 * 终态、之后 verify 的门与中断之前一样、同一个 pod 上的创建预览不再 `pod-busy`、再来一次 recover：完成或
 * 取消（以及退回归档的续接，它由 complete 接手）照 1.4.4 从归档读回同一份回执，续接答 `journal-absent`。
 */

export type RecoverTool =
  | "wakeflow_complete_demand"
  | "wakeflow_cancel_demand"
  | "wakeflow_continue_demand";

const RECOVER_TOOLS = {
  wakeflow_complete_demand: COMPLETE_DEMAND_TOOL,
  wakeflow_cancel_demand: CANCEL_DEMAND_TOOL,
  wakeflow_continue_demand: CONTINUE_DEMAND_TOOL,
} as const;

export function journalFile(scenario: LifecycleOrderCase): string {
  return path.join(scenario.workspace, scenario.journal);
}

export function demandRootPath(scenario: LifecycleOrderCase): string {
  return path.join(scenario.workspace, ...scenario.demandRoot.split("/"));
}

export async function refusalOf(run: () => Promise<unknown>): Promise<WakeflowError> {
  try {
    await run();
  } catch (error: unknown) {
    if (error instanceof WakeflowError) return error;
    throw error;
  }
  throw new Error("Expected a refusal.");
}

/** 两种在每个中断点都试的损坏：读不出的文本，与整份删掉。 */
export type BasicDamage = "garbage" | "deleted";

export function damageJournal(scenario: LifecycleOrderCase, damage: BasicDamage): void {
  if (damage === "deleted") {
    rmSync(journalFile(scenario), { force: true });
    return;
  }
  mkdirSync(path.dirname(journalFile(scenario)), { recursive: true, mode: 0o700 });
  writeFileSync(journalFile(scenario), "garbage\n", { mode: 0o600 });
}

/** 改动盘面上那一份日志的 JSON，按确定性 JSON 写回（形状仍是 1.4.4 的，只有改动的那一处不对）。 */
function editJournal(
  scenario: LifecycleOrderCase,
  change: (journal: Record<string, unknown>, plan: Record<string, unknown>) => void,
): void {
  const journal: Record<string, unknown> = JSON.parse(readFileSync(journalFile(scenario), "utf8"));
  const value = journal.plan;
  if (value === null || typeof value !== "object" || Array.isArray(value)) throw new Error("plan");
  const plan: Record<string, unknown> = { ...value };
  change(journal, plan);
  journal.plan = plan;
  writeFileSync(journalFile(scenario), renderDeterministicJsonDocument(journal), { mode: 0o600 });
}

const OTHER_DEMAND_ID = "demand_6d5c4b3a-2f1e-4d0c-9b8a-796857463524";

/**
 * 在一个中断点上逐个试的完整损坏清单（除了名字下是目录，都与读不出的文本同样按工作区收场）。`verify`
 * 只对完成与取消的日志有意义。
 */
export const FULL_DAMAGES: readonly (readonly [
  label: string,
  apply: (scenario: LifecycleOrderCase) => void,
  terminalOnly: boolean,
])[] = [
  [
    "种类不对",
    (scenario) =>
      editJournal(scenario, (journal) => {
        journal.kind = "WakeflowSomethingElse";
      }),
    false,
  ],
  [
    "别的 Demand 的计划",
    (scenario) =>
      editJournal(scenario, (_journal, plan) => {
        plan.demandId = OTHER_DEMAND_ID;
      }),
    false,
  ],
  [
    "缺一个计划字段",
    (scenario) =>
      editJournal(scenario, (_journal, plan) => {
        delete plan.configDigest;
      }),
    false,
  ],
  [
    "计划摘要对不上",
    (scenario) =>
      editJournal(scenario, (journal) => {
        journal.planDigest = `sha256:${"0".repeat(64)}`;
      }),
    false,
  ],
  [
    "verify 报告属于别的计划",
    (scenario) =>
      editJournal(scenario, (journal) => {
        const verify = journal.verify;
        if (verify === null || typeof verify !== "object" || Array.isArray(verify))
          throw new Error("verify");
        journal.verify = { ...verify, observationDigest: `sha256:${"0".repeat(64)}` };
      }),
    true,
  ],
];

/** 名字下换成一个目录：谁都不碰它，recover 答 `lifecycle-state-undecided`。 */
export function journalAsDirectory(scenario: LifecycleOrderCase): void {
  rmSync(journalFile(scenario), { force: true });
  mkdirSync(journalFile(scenario), { recursive: true, mode: 0o700 });
  writeFileSync(path.join(journalFile(scenario), "inside"), "x", { mode: 0o600 });
}

function recover(scenario: LifecycleOrderCase, tool: RecoverTool) {
  return RECOVER_TOOLS[tool].run(CODEX_TEST_HOST_RUNTIME, {
    root: scenario.root,
    mode: "recover",
    operationId: scenario.demandId,
  });
}

function scopedStatus(scenario: LifecycleOrderCase) {
  return STATUS_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
    root: scenario.root,
    demandId: scenario.demandId,
  });
}

/** verify 没过的门（名字排序）：中断之前与恢复之后应当一样。 */
export async function failingGates(scenario: LifecycleOrderCase): Promise<readonly string[]> {
  const verified = await VERIFY_TOOL.run(CODEX_TEST_HOST_RUNTIME, { root: scenario.root });
  return verified.gates
    .filter((gate) => gate.status !== "pass")
    .map((gate) => `${gate.name}:${gate.status}`)
    .sort();
}

async function appendCandidatesGateCode(scenario: LifecycleOrderCase): Promise<string | null> {
  const verified = await VERIFY_TOOL.run(CODEX_TEST_HOST_RUNTIME, { root: scenario.root });
  return verified.gates.find((gate) => gate.name === "append-candidates-clear")?.code ?? null;
}

/** 同一个 pod 上的创建预览（用的是这个 Demand 自己的包，包的阻塞项照报）：只看有没有 `pod-busy`。 */
async function createPreviewBlockers(scenario: LifecycleOrderCase): Promise<readonly string[]> {
  const preview = await CREATE_DEMAND_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
    root: scenario.root,
    mode: "preview",
    requirementId: PLANNING_REQUIREMENT_ID,
    demand: demandEventSourcingPublicationAuthoredDemand(),
  });
  if (preview.kind !== "WakeflowDemandCreationPreview") throw new Error("Expected a preview.");
  return preview.blockers;
}

/** 中断之前：创建预览这时确实报 `pod-busy`（之后看它消失才有意义）。 */
export async function assertPodBusy(scenario: LifecycleOrderCase): Promise<void> {
  const blockers = await createPreviewBlockers(scenario);
  ok(blockers.includes(`pod-busy:${scenario.demandId}`), blockers.join(","));
}

export interface DerivedCase {
  readonly label: string;
  readonly damage: BasicDamage | "edited";
  /** status 与拒绝点名的 recover。 */
  readonly tool: RecoverTool;
  /** 一个在这个盘面上会被拒的生命周期调用。 */
  readonly refused: () => Promise<unknown>;
  /** recover 之后：归档（带结局）或续接之后又活动。 */
  readonly end: Readonly<{ archived: "completed" | "cancelled" }> | "active";
  /** 同样的终态由一次没被打断的事务走到时 verify 没过的门（`failingGates`）。 */
  readonly failing: readonly string[];
}

function assertUnusableSignpost(
  error: WakeflowError,
  tool: RecoverTool,
  demandId: string,
  label: string,
) {
  equal(`${error.code}/${error.reason}`, "recovery-required/lifecycle-journal-unusable", label);
  equal(error.path, "$journal", label);
  equal(error.retryable, false, label);
  deepEqual(error.details, { tool, operationId: demandId }, label);
}

/**
 * 按工作区收场的一个用例：status、被拒的调用、一次 recover、终态、verify（与一次没被打断的事务走到同样终态
 * 时没过的门相同）、创建预览、第二次 recover。
 */
export async function assertDerivedRecovery(
  scenario: LifecycleOrderCase,
  entry: DerivedCase,
): Promise<void> {
  const label = entry.label;
  const status = await scopedStatus(scenario);
  equal(status.next.frontier, "demand-recovery", `${label}: ${JSON.stringify(status.next)}`);
  equal(status.next.suggestedTool, entry.tool, label);
  deepEqual(status.next.blockers, ["lifecycle-journal-unusable"], label);
  assertUnusableSignpost(await refusalOf(entry.refused), entry.tool, scenario.demandId, label);
  const code = await appendCandidatesGateCode(scenario);
  equal(
    code
      ?.split(",")
      .includes(`${entry.damage === "deleted" ? "lifecycle" : "journal"}:${scenario.demandId}`),
    true,
    `${label}: ${code}`,
  );

  const recovered = await recover(scenario, entry.tool);
  equal(recoveredReceipt(recovered)?.disposition, "recovered", label);
  equal(existsSync(journalFile(scenario)), false, `${label}: journal`);
  deepEqual(currentNames(scenario, ".retire-"), [], label);
  deepEqual(currentNames(scenario, ".restore-"), [], label);
  const after = await scopedStatus(scenario);
  if (entry.end === "active") {
    equal(existsSync(demandRootPath(scenario)), true, label);
    equal(after.route === null, false, label);
    equal(await claimStatus(scenario), "claimed", label);
  } else {
    equal(existsSync(demandRootPath(scenario)), false, `${label}: root`);
    equal(after.archive?.outcome, entry.end.archived, label);
    equal(
      await claimStatus(scenario),
      entry.end.archived === "completed" ? "archived" : "withdrawn",
      label,
    );
    const blockers = await createPreviewBlockers(scenario);
    equal(
      blockers.some((blocker) => blocker.startsWith("pod-busy:")),
      false,
      `${label}: ${blockers.join(",")}`,
    );
  }
  equal(after.next.frontier === "demand-recovery", false, label);
  deepEqual(await failingGates(scenario), entry.failing, label);
  if (entry.end === "active") {
    const again = await refusalOf(() => recover(scenario, entry.tool));
    equal(`${again.code}/${again.reason}`, "not-found/journal-absent", label);
  } else {
    deepEqual(
      recoveredReceipt(await recover(scenario, entry.tool)),
      recoveredReceipt(recovered),
      label,
    );
  }
}

/**
 * 一次 recover 结果里可比较的部分：处置、终态事件、归档与需求包的回执、放掉的声明（续接的结果没有这些，
 * 为 null）。
 */
function recoveredReceipt(result: unknown): Readonly<Record<string, unknown>> | null {
  const value: Record<string, unknown> = JSON.parse(JSON.stringify(result));
  if (!("archive" in value)) {
    return value.disposition === undefined ? null : { disposition: value.disposition };
  }
  return {
    disposition: value.disposition,
    terminalEvent: value.terminalEvent,
    archive: value.archive,
    package: value.package,
    releasedClaims: value.releasedClaims,
  };
}

/**
 * 没有要恢复的：status 不点名。根已退役、日志与临时目录都不在（正常的归档状态）时，完成或取消的 recover 照
 * 1.4.4 从归档读回回执、调用两次都一样；别的情形 recover 答 `journal-absent`。
 */
export async function assertNothingToRecover(
  scenario: LifecycleOrderCase,
  tool: RecoverTool,
  label: string,
  answer: "journal-absent" | "archived" = "journal-absent",
): Promise<void> {
  const status = await scopedStatus(scenario);
  equal(
    status.next.frontier === "demand-recovery",
    false,
    `${label}: ${JSON.stringify(status.next)}`,
  );
  if (answer === "archived") {
    const first = recoveredReceipt(await recover(scenario, tool));
    equal(first?.disposition, "recovered", label);
    deepEqual(recoveredReceipt(await recover(scenario, tool)), first, label);
    return;
  }
  const refusal = await refusalOf(() => recover(scenario, tool));
  equal(`${refusal.code}/${refusal.reason}`, "not-found/journal-absent", label);
}

/** 名字下是目录：recover 答 `lifecycle-state-undecided`，details 列出事实，目录与盘面原样。 */
export async function assertUndecidedDirectory(
  scenario: LifecycleOrderCase,
  tool: RecoverTool,
  details: Readonly<Record<string, string>>,
): Promise<void> {
  const refusal = await refusalOf(() => recover(scenario, tool));
  equal(`${refusal.code}/${refusal.reason}`, "precondition-failed/lifecycle-state-undecided");
  equal(refusal.path, "$demandRoot");
  deepEqual(refusal.details, details);
  equal(readFileSync(path.join(journalFile(scenario), "inside"), "utf8"), "x");
}
