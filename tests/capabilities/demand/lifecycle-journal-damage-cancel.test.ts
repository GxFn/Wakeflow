import { deepEqual, equal, rejects } from "node:assert/strict";
import { existsSync } from "node:fs";
import { test } from "node:test";

import { CANCEL_DEMAND_TOOL, COMPLETE_DEMAND_TOOL } from "../../../src/capabilities/demand/tool.js";
import { WakeflowError } from "../../../src/kernel/error.js";
import { useDisposableDurability } from "../../support/disposable-durability.js";
import { CODEX_TEST_HOST_RUNTIME } from "../../support/host-runtimes.js";
import {
  assertDerivedRecovery,
  assertNothingToRecover,
  assertPodBusy,
  assertUndecidedDirectory,
  type BasicDamage,
  damageJournal,
  demandRootPath,
  FULL_DAMAGES,
  failingGates,
  journalAsDirectory,
  journalFile,
  refusalOf,
} from "./lifecycle-journal-damage.fixture.js";
import {
  type LifecycleOrderCase,
  lifecycleOrderCase,
  renamedTo,
  snapshotScenario,
} from "./lifecycle-order.fixture.js";

useDisposableDurability();

/**
 * 2 级（能力）：取消做到一半、步骤日志读不出或被删掉时，工作区说了算（open-items B21，设计第 5.2 节）。
 *
 * 停在每一步之后——只写了日志（J）、终态事件已提交（S1）、归档已封（S2）、认领已撤回（S3）、工作声明已放
 * （S4，根改名之前）、根已删（S5）——每一处把日志换成读不出的文本、再整份删掉，断言与完成相同的六件事；
 * 取消的原因此刻只在取消事件里，派生的撤回理由与照日志重放的相同（看板状态由 verify 与终态核对）。在终态
 * 事件已提交的那一处把完整的损坏清单逐个试一遍；名字下换成目录时什么都不碰。
 */

const REASON = "No longer wanted.";

const isArchivePublish = (scenario: LifecycleOrderCase) => (destination: string) =>
  destination.startsWith(`${scenario.archives}/`) && /\/[0-9]{10}$/u.test(destination);

function cancelPreview(scenario: LifecycleOrderCase) {
  return CANCEL_DEMAND_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
    root: scenario.root,
    mode: "preview",
    demandId: scenario.demandId,
    reason: REASON,
  });
}

async function applyCancellation(scenario: LifecycleOrderCase) {
  const preview = await cancelPreview(scenario);
  if (preview.kind !== "WakeflowDemandCancellationPreview" || preview.planDigest === null)
    throw new Error("Expected a ready cancellation preview.");
  const cancelled = await CANCEL_DEMAND_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
    root: scenario.root,
    mode: "apply",
    demandId: scenario.demandId,
    reason: REASON,
    planDigest: preview.planDigest,
  });
  if (cancelled.kind !== "WakeflowDemandCancellationMutation")
    throw new Error("Expected a mutation.");
  return cancelled;
}

interface Point {
  readonly label: string;
  readonly interrupt: (scenario: LifecycleOrderCase) => void;
  /** 这一种损坏之后已经是正常的归档状态（日志被删时根也已经删了，没有留下临时目录）。 */
  readonly nothingWhen?: BasicDamage;
}

const POINTS: readonly Point[] = [
  {
    label: "S1 终态事件已提交、归档没封",
    interrupt: (scenario) => scenario.failBeforeRename(isArchivePublish(scenario)),
  },
  {
    label: "S2 归档已封、认领没动",
    interrupt: (scenario) =>
      scenario.failBeforeRename((destination) => destination === scenario.claimState),
  },
  {
    label: "S3 认领已撤回",
    interrupt: (scenario) => scenario.failAfterRename(renamedTo(scenario.claimState)),
  },
  {
    label: "S4 工作声明已放、根还没改名",
    interrupt: (scenario) =>
      scenario.failBeforeRename((destination) => destination === scenario.retiredRoot),
  },
  {
    label: "S5 根已删、日志没删",
    interrupt: (scenario) => scenario.failBeforeUnlink((target) => target === scenario.journal),
    nothingWhen: "deleted",
  },
];

test("取消：每一个中断点，日志读不出或被删掉，recover 都按工作区做完；终态事件已提交时试完整的损坏清单", {
  timeout: 240_000,
}, async (t) => {
  const scenario = await lifecycleOrderCase(t);
  await assertPodBusy(scenario);
  const pristine = snapshotScenario(t, scenario);
  await applyCancellation(scenario);
  const failing = await failingGates(scenario);
  const end = { archived: "cancelled" } as const;

  pristine();
  damageJournal(scenario, "garbage");
  await assertNothingToRecover(scenario, "wakeflow_cancel_demand", "J / garbage");
  equal((await applyCancellation(scenario)).disposition, "cancelled");
  equal(existsSync(journalFile(scenario)), false);

  for (const point of POINTS) {
    pristine();
    point.interrupt(scenario);
    await rejects(applyCancellation(scenario), (error: unknown) => error instanceof WakeflowError);
    const interrupted = snapshotScenario(t, scenario);
    for (const damage of ["garbage", "deleted"] as const) {
      interrupted();
      damageJournal(scenario, damage);
      const label = `${point.label} / ${damage}`;
      if (point.nothingWhen === damage) {
        await assertNothingToRecover(scenario, "wakeflow_cancel_demand", label, "archived");
        continue;
      }
      await assertDerivedRecovery(scenario, {
        label,
        damage,
        tool: "wakeflow_cancel_demand",
        refused: () => cancelPreview(scenario),
        end,
        failing,
      });
    }
    if (point !== POINTS[0]) continue;
    for (const [label, apply] of FULL_DAMAGES) {
      interrupted();
      apply(scenario);
      await assertDerivedRecovery(scenario, {
        label: `${point.label} / ${label}`,
        damage: "edited",
        tool: "wakeflow_cancel_demand",
        refused: () => cancelPreview(scenario),
        end,
        failing,
      });
    }
    interrupted();
    journalAsDirectory(scenario);
    await assertUndecidedDirectory(scenario, "wakeflow_cancel_demand", {
      root: "cancelled",
      archive: "none",
      claim: "claimed",
      journal: "not-a-file",
    });
    equal(existsSync(demandRootPath(scenario)), true);
  }
  // 收尾之后另一个终态工具的 recover 照 1.4.4 答归档的结局。
  const wrong = await refusalOf(() =>
    COMPLETE_DEMAND_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
      root: scenario.root,
      mode: "recover",
      operationId: scenario.demandId,
    }),
  );
  equal(`${wrong.code}/${wrong.reason}`, "precondition-failed/archive-outcome");
  deepEqual(wrong.details, { outcome: "cancelled" });
  equal(wrong.path, "$request.operationId");
});
