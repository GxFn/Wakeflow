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
  applyCompletion,
  type LifecycleOrderCase,
  lifecycleOrderCase,
  renamedTo,
  snapshotScenario,
} from "./lifecycle-order.fixture.js";

useDisposableDurability();

/**
 * 2 级（能力）：完成做到一半、步骤日志读不出或被删掉时，工作区说了算（open-items B21，设计第 5.2 节）。
 *
 * 用 `lifecycle-order.fixture.ts` 的注入停在每一步之后——只写了日志（J）、终态事件已提交（S1）、归档已封（S2）、
 * 认领已置终态（S3）、根已改名退役（S5 改名）、根已删（S5）——每一处把日志换成读不出的文本、再整份删掉，
 * 断言 status 点名的 recover、被拒调用的 `details`、一次 recover 的终态、verify、创建预览与第二次 recover。
 * 在终态事件已提交的那一处把完整的损坏清单逐个试一遍；名字下换成目录时什么都不碰。同一个中断状态由快照
 * 放回，不为每种损坏重新造一个 Demand。
 */

const isArchivePublish = (scenario: LifecycleOrderCase) => (destination: string) =>
  destination.startsWith(`${scenario.archives}/`) && /\/[0-9]{10}$/u.test(destination);

const completePreview = (scenario: LifecycleOrderCase) => () =>
  COMPLETE_DEMAND_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
    root: scenario.root,
    mode: "preview",
    demandId: scenario.demandId,
  });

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
    label: "S3 认领已置终态",
    interrupt: (scenario) => scenario.failAfterRename(renamedTo(scenario.claimState)),
  },
  {
    label: "S5 根已改名退役、没删完",
    interrupt: (scenario) =>
      scenario.failNextRemoveTree((target) => target === scenario.retiredRoot),
    // 日志被删掉时退役树就是信号（R5）：status 点名，recover 清掉它。
  },
  {
    label: "S5 根已删、日志没删",
    interrupt: (scenario) => scenario.failBeforeUnlink((target) => target === scenario.journal),
    nothingWhen: "deleted",
  },
];

test("完成：每一个中断点，日志读不出或被删掉，recover 都按工作区做完；终态事件已提交时试完整的损坏清单", {
  timeout: 240_000,
}, async (t) => {
  const scenario = await lifecycleOrderCase(t);
  await assertPodBusy(scenario);
  const pristine = snapshotScenario(t, scenario);
  // 一次没被打断的完成走到的终态：verify 没过的门以它为准。
  await applyCompletion(scenario);
  const failing = await failingGates(scenario);
  const end = { archived: "completed" } as const;

  // J：只写了日志，终态事件没有提交。日志被删掉就是原样；读不出时没有要恢复的，下一次完成替换它。
  pristine();
  damageJournal(scenario, "garbage");
  await assertNothingToRecover(scenario, "wakeflow_complete_demand", "J / garbage");
  equal((await applyCompletion(scenario)).disposition, "completed");
  equal(existsSync(journalFile(scenario)), false);

  for (const point of POINTS) {
    pristine();
    point.interrupt(scenario);
    await rejects(applyCompletion(scenario), (error: unknown) => error instanceof WakeflowError);
    const interrupted = snapshotScenario(t, scenario);
    for (const damage of ["garbage", "deleted"] as const) {
      interrupted();
      damageJournal(scenario, damage);
      const label = `${point.label} / ${damage}`;
      if (point.nothingWhen === damage) {
        await assertNothingToRecover(scenario, "wakeflow_complete_demand", label, "archived");
        continue;
      }
      await assertDerivedRecovery(scenario, {
        label,
        damage,
        tool: "wakeflow_complete_demand",
        refused: completePreview(scenario),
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
        tool: "wakeflow_complete_demand",
        refused: completePreview(scenario),
        end,
        failing,
      });
    }
    interrupted();
    journalAsDirectory(scenario);
    await assertUndecidedDirectory(scenario, "wakeflow_complete_demand", {
      root: "completed",
      archive: "none",
      claim: "claimed",
      journal: "not-a-file",
    });
    equal(existsSync(demandRootPath(scenario)), true);
  }
  // 收尾之后另一个终态工具的 recover 照 1.4.4 答归档的结局。
  const wrong = await refusalOf(() =>
    CANCEL_DEMAND_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
      root: scenario.root,
      mode: "recover",
      operationId: scenario.demandId,
    }),
  );
  equal(`${wrong.code}/${wrong.reason}`, "precondition-failed/archive-outcome");
  deepEqual(wrong.details, { outcome: "completed" });
  equal(wrong.path, "$request.operationId");
});
