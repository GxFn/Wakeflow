import { equal, ok, rejects } from "node:assert/strict";
import { test } from "node:test";

import { parseUtcInstant } from "../../../src/foundation/time/utc-instant.js";
import { isWakeflowError } from "../../../src/kernel/error.js";
import { DELIVERY_PROMPT_MAXIMUM_CHARACTERS } from "../../../src/kernel/prompt-digest.js";
import {
  prepareFixtureDelivery,
  registerFixtureWindowRoute,
} from "../../governance/delivery/delivery-workspace.fixture.js";
import {
  cleanupTestTaskPlanningWorkspaceFixture,
  createTestTaskPlanningWorkspaceFixture,
  planFixtureTestTask,
  type TestTaskPackageRequest,
  type TestTaskPlanningWorkspaceFixture,
} from "../../governance/tasking/test-task-planning.fixture.js";
import { useDisposableDurability } from "../../support/disposable-durability.js";

useDisposableDurability();

/**
 * 级别 2（能力）：永远投递不出去的测试包在规划时被拒（1.4.12 批 E1a，L09 D2）。阻塞项带着量出的长度与上限；
 * 量出 65,537 被拒、65,536 被接受，接受的包在 prepare 用 Schema 上限的三段（每个码点两个 UTF-16 单元）也不因长度
 * 被拒。长度从第一次拒绝的阻塞项读出，再把一步写短到边界两侧。
 */

const LIMIT = DELIVERY_PROMPT_MAXIMUM_CHARACTERS;
/** 一个码点、两个 UTF-16 单元。 */
const WIDE = "\u{1D538}";

function paddedContract(
  fixture: Readonly<TestTaskPlanningWorkspaceFixture>,
  cut: number,
): TestTaskPackageRequest["testContract"] {
  const contract = fixture.testTaskRequest.taskPackage.testContract;
  const [first, second] = contract.steps;
  if (first === undefined || second === undefined) throw new Error("Expected two steps.");
  return {
    ...contract,
    steps: [
      { ...first, given: "a".repeat(16_000), when: "b".repeat(16_000) },
      { ...second, given: "c".repeat(16_000), when: "d".repeat(16_000 - cut) },
    ],
  };
}

async function measuredRefusal(
  fixture: Readonly<TestTaskPlanningWorkspaceFixture>,
  cut: number,
): Promise<number> {
  let measured = Number.NaN;
  await rejects(
    planFixtureTestTask(fixture, 7, {
      idempotencyKey: `capacity-${cut}`,
      taskPackage: { testContract: paddedContract(fixture, cut) },
    }),
    (error: unknown) => {
      if (!isWakeflowError(error)) return false;
      const blocker = String(error.toPublicDetails().details?.blocker);
      equal(`${error.code}/${error.reason}`, "precondition-failed/delivery-prompt-capacity");
      equal(error.path, "$request.taskPackage.testContract.steps");
      const [, size, limit] = blocker.split(":");
      equal(limit, String(LIMIT));
      measured = Number(size);
      return true;
    },
  );
  return measured;
}

test("测试包量出 65,537 在规划时被拒、65,536 被接受；接受的包用 Schema 上限的三段 prepare 也不因长度被拒", {
  timeout: 60_000,
}, async () => {
  const fixture = await createTestTaskPlanningWorkspaceFixture();
  try {
    const over = (await measuredRefusal(fixture, 0)) - LIMIT;
    ok(over > 1);
    equal(await measuredRefusal(fixture, over - 1), LIMIT + 1);
    const planned = await planFixtureTestTask(fixture, 7, {
      idempotencyKey: "capacity-at-limit",
      taskPackage: { testContract: paddedContract(fixture, over) },
    });
    await registerFixtureWindowRoute(fixture, planned.targetTask.windowId, {
      value: "codex-host-thread:capacity",
      uuid: "e8e8e8e8-e8e8-48e8-88e8-e8e8e8e8e8e8",
      observedAt: parseUtcInstant("2026-08-29T12:30:00.000Z"),
      registeredAt: parseUtcInstant("2026-08-29T12:29:00.000Z"),
    });
    const prepared = await prepareFixtureDelivery(
      {
        workspacePath: fixture.workspacePath,
        demandId: fixture.demandId,
        targetTaskId: planned.targetTask.targetTaskId,
      },
      {
        expectedStreamRevision: 8,
        idempotencyKey: "capacity-prepare",
        authored: {
          goal: WIDE.repeat(2_048),
          focus: [WIDE.repeat(512), WIDE.repeat(512)],
          boundary: WIDE.repeat(1_024),
        },
        language: "en",
      },
    );
    ok(prepared.permit.prompt.length <= LIMIT, String(prepared.permit.prompt.length));
  } finally {
    await cleanupTestTaskPlanningWorkspaceFixture(fixture);
  }
});
