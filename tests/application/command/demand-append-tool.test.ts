import { deepEqual, equal, rejects } from "node:assert/strict";
import path from "node:path";
import { type TestContext, test } from "node:test";

import {
  type DemandAppendBody,
  type DemandAppendToolSpec,
  defineDemandAppendTool,
} from "../../../src/application/command/demand-append-tool.js";
import {
  PLAN_TARGET_TASK_CONTRACT,
  type TargetTaskPlanningRequest,
} from "../../../src/capabilities/tasking/contract.js";
import { computeCanonicalJsonSha256Digest } from "../../../src/foundation/crypto/canonical-json-sha256.js";
import { RootedDirectory } from "../../../src/foundation/filesystem/rooted-directory.js";
import { parseUtcInstant } from "../../../src/foundation/time/utc-instant.js";
import { DemandEventSourcingRepository } from "../../../src/governance/demand/event-sourcing/demand-event-sourcing-repository.js";
import { isWakeflowError } from "../../../src/kernel/error.js";
import { deriveDemandCommitId, deriveDurableId } from "../../../src/kernel/ids.js";
import { demandFinalRootRef } from "../../../src/kernel/layout.js";
import { damageCommitAfterNextAppend } from "../../capabilities/demand/commit-damage.fixture.js";
import {
  cleanupTargetTaskPlanningWorkspaceFixture,
  createTargetTaskPlanningWorkspaceFixture,
  planFixtureTargetTask,
  type TargetTaskPlanningWorkspaceFixture,
} from "../../governance/tasking/target-task-planning-service.fixture.js";
import { useDisposableDurability } from "../../support/disposable-durability.js";
import { CODEX_TEST_HOST_RUNTIME } from "../../support/host-runtimes.js";

useDisposableDurability();

/**
 * 级别 2（能力）：追加工具的绑定（`defineDemandAppendTool`，主题 C 批 A）在预备工作区上的完整一次调用。用
 * 规划工具的合同配一个假规格（决定是一条取消命令，主体借一次真实规划的结果），验证：执行选项原样交给外壳
 * （过期制品守卫先于一切、写者戳盖在提交上）；收尾先于 `next`、它交回的结局交给主体与阻塞项，本工具的阻塞项接在
 * 路由阻塞项之后；结果的框架与提交回执由绑定写、按合同准入；重放不再决定、照样收尾；主体不合结果 Schema 是
 * output-boundary，提交已经落下；提交之后快照重建不出是 io-failure/result-review-snapshot。
 */

const CANCELLED_AT = parseUtcInstant("2026-08-29T12:40:00.000Z");
const WRITER = Object.freeze({
  version: "1.4.5",
  manifestDigest: computeCanonicalJsonSha256Digest({ manifest: "binding-test" }),
});

type FakeSpec = DemandAppendToolSpec<
  TargetTaskPlanningRequest,
  string,
  string,
  string,
  "lifecycle.demand-cancelled"
>;

async function workspace(t: TestContext): Promise<Readonly<TargetTaskPlanningWorkspaceFixture>> {
  const fixture = await createTargetTaskPlanningWorkspaceFixture();
  t.after(() => cleanupTargetTaskPlanningWorkspaceFixture(fixture));
  return fixture;
}

function fakeSpec(trace: string[], body: () => DemandAppendBody): FakeSpec {
  return {
    kind: "WakeflowTargetTaskPlanningResult",
    schemaVersion: 1,
    eventTypes: ["lifecycle.demand-cancelled"],
    input: (request) => request.idempotencyKey,
    decide: async (scope, input) => {
      trace.push("decide");
      const demandId = scope.authority.loaded.identity.demandId;
      return {
        command: {
          commandType: "lifecycle.cancel-demand",
          commandVersion: 1,
          demandId,
          eventId: deriveDurableId("demand-event", "demand-append-tool-test", demandId, input),
          recordedAt: CANCELLED_AT,
          reason: "Stopped by the binding test.",
        },
        pending: input,
      };
    },
    committed: async () => {
      trace.push("committed");
      return "committed";
    },
    replay: async () => {
      trace.push("replay");
      return "replayed";
    },
    settle: async (_scope, outcome, aggregate) => {
      trace.push(`settle:${outcome}`);
      return { aggregate, outcome: `${outcome}+settled` };
    },
    nextBlockers: (outcome) => [`fake-blocker-${outcome}`],
    body: (outcome, aggregate) => {
      trace.push(`body:${outcome}:${aggregate.streamRevision}`);
      return body();
    },
  };
}

function request(fixture: Readonly<TargetTaskPlanningWorkspaceFixture>, idempotencyKey: string) {
  return {
    root: fixture.workspacePath,
    demandId: fixture.request.demandId,
    idempotencyKey,
    taskPackage: fixture.request.taskPackage,
  };
}

async function storedWriter(
  fixture: Readonly<TargetTaskPlanningWorkspaceFixture>,
  idempotencyKey: string,
) {
  const demandRoot = await RootedDirectory.open(
    path.join(fixture.workspacePath, ...demandFinalRootRef(fixture.request.demandId).split("/")),
  );
  try {
    const commit = await new DemandEventSourcingRepository(demandRoot).findCommitById(
      deriveDemandCommitId(fixture.request.demandId, idempotencyKey),
    );
    return commit?.writer ?? null;
  } finally {
    await demandRoot.close();
  }
}

test("一次新提交：守卫先于一切，收尾先于 next 与主体，阻塞项接在路由之后，框架与回执由绑定写并按合同准入，写者戳在提交上", async (t) => {
  const fixture = await workspace(t);
  const planned = await planFixtureTargetTask(fixture, { idempotencyKey: "binding-plan" });
  const trace: string[] = [];
  const tool = defineDemandAppendTool(
    PLAN_TARGET_TASK_CONTRACT,
    fakeSpec(trace, () => ({
      targetTask: planned.targetTask,
      taskPackageProjection: planned.taskPackageProjection,
    })),
  );
  const result = await tool.run(CODEX_TEST_HOST_RUNTIME, request(fixture, "binding-cancel"), {
    durability: "none",
    writer: WRITER,
    beforeMutation: () => {
      trace.push("guard");
    },
  });
  deepEqual(trace, [
    "guard",
    "decide",
    "committed",
    "settle:committed",
    "body:committed+settled:3",
  ]);
  equal(result.kind, "WakeflowTargetTaskPlanningResult");
  equal(result.schemaVersion, 1);
  equal(result.tool, "wakeflow_plan_target_task");
  equal(result.status, "committed");
  equal(result.demandId, fixture.request.demandId);
  equal(result.event.streamRevision, 3);
  equal(result.commit.commitId, deriveDemandCommitId(fixture.request.demandId, "binding-cancel"));
  equal(result.commit.commitSequence, 3);
  deepEqual(result.targetTask, planned.targetTask);
  equal(result.next.blockers.at(-1), "fake-blocker-committed+settled");
  deepEqual(await storedWriter(fixture, "binding-cancel"), WRITER);

  trace.length = 0;
  const replayed = await tool.run(CODEX_TEST_HOST_RUNTIME, request(fixture, "binding-cancel"), {
    durability: "none",
  });
  deepEqual(trace, ["replay", "settle:replayed", "body:replayed+settled:3"]);
  equal(replayed.status, "idempotent");
  deepEqual(replayed.event, result.event);
  deepEqual(replayed.commit, result.commit);
  equal(replayed.stateDigest, result.stateDigest);
  equal(replayed.next.blockers.at(-1), "fake-blocker-replayed+settled");
});

test("主体不合结果 Schema 是 output-boundary/result-schema，提交已经落下；改对的主体原样重放命中它", async (t) => {
  const fixture = await workspace(t);
  const planned = await planFixtureTargetTask(fixture, { idempotencyKey: "binding-plan" });
  await rejects(
    defineDemandAppendTool(
      PLAN_TARGET_TASK_CONTRACT,
      fakeSpec([], () => ({ targetTask: planned.targetTask })),
    ).run(CODEX_TEST_HOST_RUNTIME, request(fixture, "binding-invalid"), { durability: "none" }),
    (error: unknown) =>
      isWakeflowError(error) &&
      error.code === "output-boundary" &&
      error.reason === "result-schema",
  );
  const replayed = await defineDemandAppendTool(
    PLAN_TARGET_TASK_CONTRACT,
    fakeSpec([], () => ({
      targetTask: planned.targetTask,
      taskPackageProjection: planned.taskPackageProjection,
    })),
  ).run(CODEX_TEST_HOST_RUNTIME, request(fixture, "binding-invalid"), { durability: "none" });
  equal(replayed.status, "idempotent");
  equal(replayed.event.streamRevision, 3);
});

test("提交之后结果审查快照重建不出：io-failure/result-review-snapshot 于 $request.demandId，原因在 causeReason", async (t) => {
  const fixture = await workspace(t);
  const restore = damageCommitAfterNextAppend(t, 1);
  const trace: string[] = [];
  await rejects(
    defineDemandAppendTool(
      PLAN_TARGET_TASK_CONTRACT,
      fakeSpec(trace, () => ({})),
    ).run(CODEX_TEST_HOST_RUNTIME, request(fixture, "binding-snapshot"), { durability: "none" }),
    (error: unknown) => {
      if (!isWakeflowError(error)) return false;
      equal(
        `${error.code}/${error.reason}/${error.path}`,
        "io-failure/result-review-snapshot/$request.demandId",
      );
      equal(error.toPublicDetails().causeReason, "stream");
      return true;
    },
  );
  restore();
  // 收尾已经跑过；主体从未组装。
  deepEqual(trace, ["decide", "committed", "settle:committed"]);
});
