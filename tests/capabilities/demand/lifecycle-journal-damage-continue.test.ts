import { equal, rejects } from "node:assert/strict";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";

import {
  COMPLETE_DEMAND_TOOL,
  CONTINUE_DEMAND_TOOL,
} from "../../../src/capabilities/demand/tool.js";
import { DEMAND_REBUILDABLE_DIRECTORY_REFS } from "../../../src/governance/demand/demand-interruption.js";
import { readRequirementClaimState } from "../../../src/governance/ledger/requirement-board.js";
import { WakeflowError } from "../../../src/kernel/error.js";
import { requirementClaimStateRef } from "../../../src/kernel/layout.js";
import { useDisposableDurability } from "../../support/disposable-durability.js";
import { CODEX_TEST_HOST_RUNTIME } from "../../support/host-runtimes.js";
import {
  assertDerivedRecovery,
  assertNothingToRecover,
  assertUndecidedDirectory,
  damageJournal,
  demandRootPath,
  FULL_DAMAGES,
  failingGates,
  journalAsDirectory,
  type RecoverTool,
} from "./lifecycle-journal-damage.fixture.js";
import {
  applyCompletion,
  applyContinuation,
  applySupplementContinuation,
  claimStatus,
  type LifecycleOrderCase,
  lifecycleOrderCase,
  publishSupplementPackage,
  renamedTo,
  SUPPLEMENT_REQUIREMENT_ID,
  snapshotScenario,
} from "./lifecycle-order.fixture.js";

useDisposableDurability();

/**
 * 2 级（能力）：续接做到一半、步骤日志读不出或被删掉时，工作区说了算（open-items B21，设计第 5.2 节）。
 *
 * 停在每一步之后——只写了日志（K0）、放回的候选树建了一半（K1c）、根改名到位而可重建目录没补（K1r）、根放回
 * 完整（K1）、续接事件已写（K2）、认领已要回（K3）——每一处把日志换成读不出的文本、再整份删掉。续接事件
 * 还没写时续接的请求只在日志里，于是由 complete 的 recover 把根退回归档（先核对负载摘要），Demand 回到归档、
 * 可以再续接；续接事件已写时由 continue 的 recover 把认领要回来。在续接事件已写的那一处把完整的损坏清单逐个
 * 试一遍；名字下换成目录时什么都不碰。
 */

const completePreview = (scenario: LifecycleOrderCase) => () =>
  COMPLETE_DEMAND_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
    root: scenario.root,
    mode: "preview",
    demandId: scenario.demandId,
  });

const continuePreview = (scenario: LifecycleOrderCase) => () =>
  CONTINUE_DEMAND_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
    root: scenario.root,
    mode: "preview",
    demandId: scenario.demandId,
    action: "continue",
    continuation: { kind: "optimization", summary: "Tighten the focused checks." },
  });

/** 根放回到位之后补上可重建的空目录（续接的放回在这里之后才追加事件）。 */
function materializeRebuildable(scenario: LifecycleOrderCase): void {
  for (const directory of DEMAND_REBUILDABLE_DIRECTORY_REFS) {
    mkdirSync(path.join(demandRootPath(scenario), ...directory.split("/")), {
      recursive: true,
      mode: 0o700,
    });
  }
}

/** `current/` 里这个 Demand 的一棵建了一半的恢复候选树（进程死在放回的中途留下的样子）。 */
function leaveRestoreCandidate(scenario: LifecycleOrderCase): void {
  const candidate = path.join(
    scenario.workspace,
    ...scenario.current.split("/"),
    `.restore-${scenario.demandId}-0f1e2d3c-4b5a-4968-8776-655443322110`,
  );
  mkdirSync(candidate, { recursive: true, mode: 0o700 });
  writeFileSync(path.join(candidate, "identity.json"), "{}\n", { mode: 0o600 });
}

interface Point {
  readonly label: string;
  readonly interrupt: (scenario: LifecycleOrderCase) => void;
  /** 中断之后、损坏之前要补的一步（把盘面推到这个点）。 */
  readonly settle?: (scenario: LifecycleOrderCase) => void;
  /** 按工作区收场的 recover 与终态；为 null 时两种损坏都没有要恢复的。 */
  readonly derived: Readonly<{ tool: RecoverTool; end: "undo" | "finish" }> | null;
}

const POINTS: readonly Point[] = [
  {
    label: "K1c 放回的候选树建了一半",
    interrupt: (scenario) =>
      scenario.failBeforeRename((destination) => destination === scenario.demandRoot),
    // 放回失败时进程自己会退掉候选树；进程死在建树的中途才会留下它：照那个盘面补一棵建了一半的。
    settle: leaveRestoreCandidate,
    // 日志被删掉时候选树就是信号（R5）：status 点名，complete 的 recover 清掉它。
    derived: { tool: "wakeflow_complete_demand", end: "undo" },
  },
  {
    label: "K1r 根改名到位、可重建目录没补",
    interrupt: (scenario) => scenario.failAfterRename(renamedTo(scenario.demandRoot)),
    derived: { tool: "wakeflow_complete_demand", end: "undo" },
  },
  {
    label: "K1 根放回完整、续接事件没写",
    interrupt: (scenario) => scenario.failAfterRename(renamedTo(scenario.demandRoot)),
    settle: materializeRebuildable,
    derived: { tool: "wakeflow_complete_demand", end: "undo" },
  },
  {
    label: "K2 续接事件已写、认领没回来",
    interrupt: (scenario) =>
      scenario.failBeforeRename((destination) => destination === scenario.claimState),
    derived: { tool: "wakeflow_continue_demand", end: "finish" },
  },
  {
    label: "K3 认领已要回、日志没删",
    interrupt: (scenario) => scenario.failAfterRename(renamedTo(scenario.claimState)),
    derived: null,
  },
];

test("续接：每一个中断点，日志读不出或被删掉，recover 把根退回归档或把认领要回来；续接事件已写时试完整的损坏清单", {
  timeout: 240_000,
}, async (t) => {
  const scenario = await lifecycleOrderCase(t);
  await applyCompletion(scenario);
  const archived = snapshotScenario(t, scenario);
  const archivedFailing = await failingGates(scenario);
  // 一次没被打断的续接走到的终态。
  await applyContinuation(scenario);
  const activeFailing = await failingGates(scenario);

  // K0：只写了日志（与 T5 同一个盘面）。读不出时由 complete 的 recover 删掉它，Demand 留在归档。
  archived();
  damageJournal(scenario, "garbage");
  await assertDerivedRecovery(scenario, {
    label: "K0 / garbage",
    damage: "garbage",
    tool: "wakeflow_complete_demand",
    refused: completePreview(scenario),
    end: { archived: "completed" },
    failing: archivedFailing,
  });
  archived();
  await assertNothingToRecover(scenario, "wakeflow_complete_demand", "K0 / deleted", "archived");

  for (const point of POINTS) {
    archived();
    point.interrupt(scenario);
    await rejects(applyContinuation(scenario), (error: unknown) => error instanceof WakeflowError);
    point.settle?.(scenario);
    const interrupted = snapshotScenario(t, scenario);
    for (const damage of ["garbage", "deleted"] as const) {
      interrupted();
      damageJournal(scenario, damage);
      const label = `${point.label} / ${damage}`;
      if (point.derived === null) {
        await assertNothingToRecover(scenario, "wakeflow_continue_demand", label);
        continue;
      }
      const undo = point.derived.end === "undo";
      await assertDerivedRecovery(scenario, {
        label,
        damage,
        tool: point.derived.tool,
        refused: undo ? completePreview(scenario) : continuePreview(scenario),
        end: undo ? { archived: "completed" } : "active",
        failing: undo ? archivedFailing : activeFailing,
      });
      // 退回归档之后可以再续接一次。
      if (undo && damage === "deleted") {
        equal((await applyContinuation(scenario)).disposition, "continued", label);
      }
    }
    if (point.derived?.end !== "finish") continue;
    for (const [label, apply, terminalOnly] of FULL_DAMAGES) {
      if (terminalOnly) continue;
      interrupted();
      apply(scenario);
      await assertDerivedRecovery(scenario, {
        label: `${point.label} / ${label}`,
        damage: "edited",
        tool: "wakeflow_continue_demand",
        refused: continuePreview(scenario),
        end: "active",
        failing: activeFailing,
      });
    }
    interrupted();
    journalAsDirectory(scenario);
    await assertUndecidedDirectory(scenario, "wakeflow_continue_demand", {
      root: "active",
      archive: "completed",
      claim: "archived",
      journal: "not-a-file",
    });
    equal(existsSync(demandRootPath(scenario)), true);
  }
});

async function supplementStatus(scenario: LifecycleOrderCase): Promise<string | undefined> {
  return (
    await readRequirementClaimState(scenario.fixture.workspaceRoot, SUPPLEMENT_REQUIREMENT_ID)
  )?.state.status;
}

test("续接并入 supplement、源需求包已要回而这次的 supplement 还 pending（K3a），日志读不出或被删掉：status 点名 continue 的 recover，它把 supplement 认领回来", {
  timeout: 120_000,
}, async (t) => {
  const scenario = await lifecycleOrderCase(t);
  await publishSupplementPackage(scenario);
  await applyCompletion(scenario);
  const archived = snapshotScenario(t, scenario);
  await applySupplementContinuation(scenario);
  equal(await supplementStatus(scenario), "claimed");
  const failing = await failingGates(scenario);

  archived();
  scenario.failBeforeRename(
    (destination) => destination === requirementClaimStateRef(SUPPLEMENT_REQUIREMENT_ID),
  );
  await rejects(
    applySupplementContinuation(scenario),
    (error: unknown) => error instanceof WakeflowError,
  );
  equal(await claimStatus(scenario), "claimed");
  equal(await supplementStatus(scenario), "pending");
  const interrupted = snapshotScenario(t, scenario);
  for (const damage of ["garbage", "deleted"] as const) {
    interrupted();
    damageJournal(scenario, damage);
    await assertDerivedRecovery(scenario, {
      label: `K3a / ${damage}`,
      damage,
      tool: "wakeflow_continue_demand",
      refused: continuePreview(scenario),
      end: "active",
      failing,
    });
    equal(await supplementStatus(scenario), "claimed", damage);
  }
});
