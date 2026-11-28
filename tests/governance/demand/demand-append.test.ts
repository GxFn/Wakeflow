import { deepEqual, equal, ok, rejects } from "node:assert/strict";
import { type TestContext, test } from "node:test";

import { computeCanonicalJsonSha256Digest } from "../../../src/foundation/crypto/canonical-json-sha256.js";
import { parseUtcInstant } from "../../../src/foundation/time/utc-instant.js";
import {
  appendDemandCommand,
  closeDemandToolAuthority,
  type DemandAppendEventType,
  type DemandAppendSteps,
  demandAppendReceipt,
  openDemandToolAuthority,
} from "../../../src/governance/demand/demand-append.js";
import type { DemandOperationAuthorityContext } from "../../../src/governance/demand/demand-operation-authority-context.js";
import { executeDemandEventSourcingCommand } from "../../../src/governance/demand/event-sourcing/demand-event-sourcing-command-handler.js";
import type { DemandEventSourcingCommand } from "../../../src/governance/demand/event-sourcing/demand-event-sourcing-decider.js";
import { DemandEventSourcingRepository } from "../../../src/governance/demand/event-sourcing/demand-event-sourcing-repository.js";
import { isWakeflowError } from "../../../src/kernel/error.js";
import { deriveDemandCommitId, deriveDurableId } from "../../../src/kernel/ids.js";
import { useDisposableDurability } from "../../support/disposable-durability.js";
import {
  cleanupTargetTaskPlanningWorkspaceFixture,
  createTargetTaskPlanningWorkspaceFixture,
  type TargetTaskPlanningWorkspaceFixture,
} from "../tasking/target-task-planning-service.fixture.js";

useDisposableDurability();

/**
 * 级别 2（能力；目录缺省是 1 级）：Demand 的幂等追加协议（`appendDemandCommand`，主题 C 批 A）。协议要打开
 * 一个已发布 Demand 的 Config、Ledger 与 Demand 根，所以用共享预备基线的副本（2 级的依赖），不经公共工具。
 * 一个假切片记下每一步：键已绑定且摘要相同即重放、不核对修订；摘要不同是 idempotency-mismatch；已绑定的提交
 * 种类不对是 commit-kind；给了过期修订在决定之前以 concurrency-conflict 拒绝并说出观察到的修订；没给修订按
 * 当前修订追加；决定或追加失败时补偿按逆序运行，并发赢家先落账时不运行、改走重放；回执取自那条提交（A2）；
 * 命令处理器的每一种拒绝都带着原因。
 */

const RECORDED_AT = parseUtcInstant("2026-08-29T12:30:00.000Z");

interface Scope {
  readonly authority: Readonly<DemandOperationAuthorityContext>;
}

type Steps = DemandAppendSteps<Scope, string, string, string, "lifecycle.demand-cancelled">;

async function workspace(t: TestContext): Promise<Readonly<TargetTaskPlanningWorkspaceFixture>> {
  const fixture = await createTargetTaskPlanningWorkspaceFixture();
  t.after(() => cleanupTargetTaskPlanningWorkspaceFixture(fixture));
  return fixture;
}

function cancelCommand(
  scope: Scope,
  label: string,
  reason = "Stopped by the append test.",
): Readonly<DemandEventSourcingCommand> {
  const demandId = scope.authority.loaded.identity.demandId;
  return {
    commandType: "lifecycle.cancel-demand",
    commandVersion: 1,
    demandId,
    eventId: deriveDurableId("demand-event", "demand-append-test", demandId, label),
    recordedAt: RECORDED_AT,
    reason,
  };
}

/** 一个假切片：决定登记两项补偿（第二项自己失败），三步都记进 `trace`。 */
function steps(trace: string[], overrides: Partial<Steps> = {}): Steps {
  return {
    eventTypes: ["lifecycle.demand-cancelled"],
    decide: async (scope, input, binding, hold) => {
      trace.push(`decide:${binding.expectedStreamRevision}`);
      hold(async () => {
        trace.push("release:first");
      });
      hold(async () => {
        trace.push("release:second");
        throw new Error("a compensation that fails is swallowed");
      });
      return { command: cancelCommand(scope, input), pending: `pending:${input}` };
    },
    committed: async (_scope, pending) => {
      trace.push(`committed:${pending}`);
      return "committed";
    },
    replay: async (_scope, input, commit, event) => {
      trace.push(`replay:${input}:${event.eventType}:${commit.commitSequence}`);
      return "replayed";
    },
    ...overrides,
  };
}

async function append<EventType extends DemandAppendEventType>(
  fixture: Readonly<TargetTaskPlanningWorkspaceFixture>,
  request: Readonly<{ idempotencyKey: string; expectedStreamRevision?: number }>,
  input: string,
  appendSteps: DemandAppendSteps<Scope, string, string, string, EventType>,
) {
  const authority = await openDemandToolAuthority(
    fixture.workspaceRoot,
    fixture.request.demandId,
    undefined,
  );
  try {
    return await appendDemandCommand(
      { authority },
      { demandId: fixture.request.demandId, ...request },
      computeCanonicalJsonSha256Digest({ input }),
      input,
      appendSteps,
      { writer: null, signal: undefined },
    );
  } finally {
    await closeDemandToolAuthority(authority);
  }
}

/** 绕过外壳直接追加：模拟同一次决定与追加之间另一个写者先落账。 */
async function appendBehind(
  scope: Scope,
  command: Readonly<DemandEventSourcingCommand>,
  idempotency: Readonly<{ key: string; input: string }>,
): Promise<void> {
  await executeDemandEventSourcingCommand(
    new DemandEventSourcingRepository(scope.authority.demandRoot),
    command,
    {
      commitId: deriveDemandCommitId(scope.authority.loaded.identity.demandId, idempotency.key),
      expectedStreamRevision: scope.authority.loaded.aggregate.streamRevision,
      idempotency: {
        key: idempotency.key,
        requestDigest: computeCanonicalJsonSha256Digest({ input: idempotency.input }),
      },
    },
  );
}

function refusedAs(
  code: string,
  reason: string,
  path: string,
  extra: Readonly<{ causeReason?: string; observed?: string }> = {},
) {
  return (error: unknown) => {
    if (!isWakeflowError(error)) return false;
    const details = error.toPublicDetails();
    equal(details.code, code);
    equal(details.reason, reason);
    equal(details.path, path);
    equal(details.causeReason, extra.causeReason);
    equal(details.details?.observed, extra.observed);
    return true;
  };
}

test("新提交：没给修订按当前修订追加，committed 拿到切片的待定值；回执的事件、提交与状态摘要都取自这条提交", async (t) => {
  const fixture = await workspace(t);
  const trace: string[] = [];
  const result = await append(fixture, { idempotencyKey: "append-1" }, "one", steps(trace));
  equal(result.disposition, "committed");
  equal(result.outcome, "committed");
  deepEqual(trace, ["decide:1", "committed:pending:one"]);
  const receipt = demandAppendReceipt(result.commit);
  equal(receipt.event.eventId, result.commit.events[0].eventId);
  equal(receipt.event.streamRevision, 2);
  equal(receipt.commit.commitId, deriveDemandCommitId(fixture.request.demandId, "append-1"));
  equal(receipt.stateDigest, result.aggregate.stateDigest);
});

test("键已绑定：摘要相同即重放、不再核对修订，回执取自那条提交（A2）；摘要不同是 idempotency-mismatch；种类不对是 commit-kind", async (t) => {
  const fixture = await workspace(t);
  const first = await append(fixture, { idempotencyKey: "append-bound" }, "bound", steps([]));
  const trace: string[] = [];
  const replayed = await append(
    fixture,
    // 过期修订也不拒：键已绑定，重放先于修订核对。
    { idempotencyKey: "append-bound", expectedStreamRevision: 1 },
    "bound",
    steps(trace),
  );
  equal(replayed.disposition, "idempotent");
  equal(replayed.outcome, "replayed");
  deepEqual(trace, ["replay:bound:lifecycle.demand-cancelled:2"]);
  equal(replayed.commit.commitId, first.commit.commitId);
  deepEqual(demandAppendReceipt(replayed.commit), demandAppendReceipt(first.commit));

  await rejects(
    append(fixture, { idempotencyKey: "append-bound" }, "another body", steps(trace)),
    refusedAs("idempotency-mismatch", "request-digest", "$request.idempotencyKey"),
  );
  const { decide, committed } = steps(trace);
  await rejects(
    append(fixture, { idempotencyKey: "append-bound" }, "bound", {
      eventTypes: ["tasking.target-task-planned"],
      decide,
      committed,
      replay: async () => "replayed",
    }),
    refusedAs("precondition-failed", "commit-kind", "$request.idempotencyKey"),
  );
  equal(trace.length, 1);
});

test("给了过期修订：在决定之前以 concurrency-conflict/stream-revision 拒绝，details.observed 是当前修订，没有 causeReason", async (t) => {
  const fixture = await workspace(t);
  const trace: string[] = [];
  await rejects(
    append(
      fixture,
      { idempotencyKey: "append-stale", expectedStreamRevision: 2 },
      "x",
      steps(trace),
    ),
    refusedAs("concurrency-conflict", "stream-revision", "$request.expectedStreamRevision", {
      observed: "1",
    }),
  );
  deepEqual(trace, []);
  const fresh = await append(
    fixture,
    { idempotencyKey: "append-fresh", expectedStreamRevision: 1 },
    "x",
    steps(trace),
  );
  equal(fresh.disposition, "committed");
  deepEqual(trace, ["decide:1", "committed:pending:x"]);
});

test("决定失败与追加失败都按逆序运行补偿（失败的补偿被吞掉、原来的失败上抛）；领域拒绝指向切片给的字段并带着原因", async (t) => {
  const fixture = await workspace(t);
  const trace: string[] = [];
  await rejects(
    append(fixture, { idempotencyKey: "append-decide-fails" }, "x", {
      ...steps(trace),
      decide: async (_scope, _input, _binding, hold) => {
        hold(async () => {
          trace.push("release:first");
        });
        hold(async () => {
          trace.push("release:second");
        });
        throw new Error("decide failed");
      },
    }),
    (error: unknown) => error instanceof Error && error.message === "decide failed",
  );
  deepEqual(trace.splice(0), ["release:second", "release:first"]);

  await append(fixture, { idempotencyKey: "append-cancel" }, "cancel", steps([]));
  // Demand 已取消：再取消一次被决策器拒绝。
  await rejects(
    append(fixture, { idempotencyKey: "append-rejected" }, "again", {
      ...steps(trace),
      decisionPath: "$request.example",
    }),
    refusedAs("precondition-failed", "decision-rejected", "$request.example", {
      causeReason: "decision-rejected",
    }),
  );
  deepEqual(trace.splice(0), ["decide:2", "release:second", "release:first"]);
  await rejects(
    append(fixture, { idempotencyKey: "append-rejected-default" }, "again", steps(trace)),
    refusedAs("precondition-failed", "decision-rejected", "$request", {
      causeReason: "decision-rejected",
    }),
  );
});

test("命令处理器的其余拒绝各有固定回答并带着原因：命令不合法是 invalid-request，提交前流被别人推进是 stream-revision（补偿运行）", async (t) => {
  const fixture = await workspace(t);
  const trace: string[] = [];
  await rejects(
    append(fixture, { idempotencyKey: "append-input" }, "x", {
      ...steps(trace),
      decide: async (scope) => ({
        command: cancelCommand(scope, "input", " padded reason "),
        pending: "x",
      }),
    }),
    refusedAs("invalid-request", "command", "$request", { causeReason: "input" }),
  );
  await rejects(
    append(fixture, { idempotencyKey: "append-overtaken" }, "x", {
      ...steps(trace),
      decide: async (scope, input, _binding, hold) => {
        hold(async () => {
          trace.push("release:overtaken");
        });
        await appendBehind(scope, cancelCommand(scope, "behind"), {
          key: "append-behind",
          input: "behind",
        });
        return { command: cancelCommand(scope, input), pending: input };
      },
    }),
    refusedAs("concurrency-conflict", "stream-revision", "$request.expectedStreamRevision", {
      causeReason: "concurrency-conflict",
    }),
  );
  deepEqual(trace.splice(0), ["release:overtaken"]);
});

test("决定与追加之间同键被另一个请求先占：补偿运行，回答是 idempotency-mismatch 并带着原因", async (t) => {
  const fixture = await workspace(t);
  const trace: string[] = [];
  await rejects(
    append(fixture, { idempotencyKey: "append-taken" }, "mine", {
      ...steps(trace),
      decide: async (scope, input, _binding, hold) => {
        hold(async () => {
          trace.push("release:taken");
        });
        await appendBehind(scope, cancelCommand(scope, "theirs"), {
          key: "append-taken",
          input: "theirs",
        });
        return { command: cancelCommand(scope, input), pending: input };
      },
    }),
    refusedAs("idempotency-mismatch", "request-digest", "$request.idempotencyKey", {
      causeReason: "idempotency-conflict",
    }),
  );
  deepEqual(trace.splice(0), ["release:taken"]);
});

test("同键同请求的并发赢家先落账：本次的决定作废、补偿不运行，回答与重放相同", async (t) => {
  const fixture = await workspace(t);
  const trace: string[] = [];
  const raced = await append(fixture, { idempotencyKey: "append-race" }, "race", {
    ...steps(trace),
    decide: async (scope, input, _binding, hold) => {
      hold(async () => {
        trace.push("release:race");
      });
      const command = cancelCommand(scope, input);
      await appendBehind(scope, command, { key: "append-race", input });
      return { command, pending: input };
    },
  });
  equal(raced.disposition, "idempotent");
  equal(raced.outcome, "replayed");
  deepEqual(trace, ["replay:race:lifecycle.demand-cancelled:2"]);
  ok(raced.commit.idempotency?.key === "append-race");
  equal(demandAppendReceipt(raced.commit).stateDigest, raced.commit.events[0].resultingStateDigest);
});
