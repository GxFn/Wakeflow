import { deepEqual, equal } from "node:assert/strict";
import { test } from "node:test";

import { DemandEventSourcingRepository } from "../../../src/governance/demand/event-sourcing/demand-event-sourcing-repository.js";
import {
  cleanupDeliveryWorkspaceFixture,
  createDeliveryWorkspaceFixture,
  landFixturePrompt,
  prepareFixtureDelivery,
  recordFixtureDeliveryOutcome,
} from "../../governance/delivery/delivery-workspace.fixture.js";
import { useDisposableDurability } from "../../support/disposable-durability.js";

useDisposableDurability();

/**
 * record_delivery_outcome 的同键并发（第 2 级，能力；主题 C 批 A，X4）：两次同键同请求的调用，先到的在追加
 * 边界上停住，后到的看到落地记录、草拟出不同的结局，再在命令处理器的幂等键核对上停住；先到的落账之后后到的
 * 放行，命中同一个键。后到的回答是那条存下的提交——它的结局、回执与阶段，而不是它自己的草稿。钩子挂在仓储的
 * 两个入口上做确定性交错，与 prepare-claim-race 同一做法。
 */

async function untilBarrier(barrier: Promise<void>, command: Promise<unknown>, label: string) {
  await Promise.race([
    barrier,
    command.then(() => {
      throw new Error(`${label} finished without reaching its barrier.`);
    }),
  ]);
}

test("同键的并发赢家先落账：后到的调用回答赢家存下的结局，不是自己的草稿（X4）", {
  timeout: 60_000,
}, async (t) => {
  const fixture = await createDeliveryWorkspaceFixture();
  const appendArrived = Promise.withResolvers<void>();
  const appendReleased = Promise.withResolvers<void>();
  const lookupArrived = Promise.withResolvers<void>();
  const lookupReleased = Promise.withResolvers<void>();
  let first: Promise<unknown> | undefined;
  let second: Promise<unknown> | undefined;
  try {
    const prepared = await prepareFixtureDelivery(fixture);
    const append = DemandEventSourcingRepository.prototype.appendPreparedCommit;
    let appends = 0;
    t.mock.method(
      DemandEventSourcingRepository.prototype,
      "appendPreparedCommit",
      async function (this: DemandEventSourcingRepository, ...args: Parameters<typeof append>) {
        if (appends === 0) {
          appends += 1;
          appendArrived.resolve();
          await appendReleased.promise;
        }
        return append.apply(this, args);
      },
    );
    // 外壳与命令处理器各按键查一次提交；停住的是命令处理器的第二次（后到的那次调用），外壳的查找照常通过。
    const lookup = DemandEventSourcingRepository.prototype.findCommitByIdempotencyKey;
    let handlerLookups = 0;
    t.mock.method(
      DemandEventSourcingRepository.prototype,
      "findCommitByIdempotencyKey",
      async function (this: DemandEventSourcingRepository, ...args: Parameters<typeof lookup>) {
        if (new Error().stack?.includes("executeDemandEventSourcingCommand") === true) {
          handlerLookups += 1;
          if (handlerLookups === 2) {
            lookupArrived.resolve();
            await lookupReleased.promise;
          }
        }
        return lookup.apply(this, args);
      },
    );

    // 先到的：还没有落地记录，草拟 indeterminate，停在追加边界上。
    const winnerCall = recordFixtureDeliveryOutcome(fixture, prepared);
    first = winnerCall;
    await untilBarrier(appendArrived.promise, winnerCall, "the first call");
    // 落地记录到了：后到的同一请求草拟 accepted，停在命令处理器的幂等键核对上。
    await landFixturePrompt(fixture, fixture.route, prepared.permit.prompt);
    const loserCall = recordFixtureDeliveryOutcome(fixture, prepared);
    second = loserCall;
    await untilBarrier(lookupArrived.promise, loserCall, "the second call");

    appendReleased.resolve();
    const winner = await winnerCall;
    lookupReleased.resolve();
    const loser = await loserCall;

    equal(winner.status, "recorded");
    equal(winner.outcome.disposition, "indeterminate");
    equal(loser.status, "idempotent");
    deepEqual(loser.outcome, winner.outcome);
    deepEqual(loser.target, winner.target);
    deepEqual(loser.event, winner.event);
    deepEqual(loser.commit, winner.commit);
    equal(loser.stateDigest, winner.stateDigest);
  } finally {
    appendReleased.resolve();
    lookupReleased.resolve();
    await first?.catch(() => undefined);
    await second?.catch(() => undefined);
    t.mock.restoreAll();
    await cleanupDeliveryWorkspaceFixture(fixture);
  }
});
