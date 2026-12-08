import { equal, notEqual, ok, rejects } from "node:assert/strict";
import { existsSync, readdirSync, rmSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";

import { RECORD_DELIVERY_OUTCOME_SPEC } from "../../../src/capabilities/delivery/service.js";
import { REARM_DELIVERY_TOOL } from "../../../src/capabilities/delivery/tool.js";
import { parseUtcInstant } from "../../../src/foundation/time/utc-instant.js";
import { inspectWorkClaim, takeWorkClaim } from "../../../src/governance/delivery/work-claims.js";
import { isWakeflowError } from "../../../src/kernel/error.js";
import { workClaimRef } from "../../../src/kernel/layout.js";
import {
  cleanupDeliveryWorkspaceFixture,
  createDeliveryWorkspaceFixture,
  type DeliveryWorkspaceFixture,
  deliverFixtureTarget,
  loadFixtureDeliveryOutcome,
  prepareFixtureDelivery,
  recordFixtureDeliveryOutcome,
  registerFixtureWindowRoute,
} from "../../governance/delivery/delivery-workspace.fixture.js";
import { useDisposableDurability } from "../../support/disposable-durability.js";
import { CODEX_TEST_HOST_RUNTIME } from "../../support/host-runtimes.js";
import { DISPOSABLE_WORKSPACE_DURABILITY } from "../../support/prepared-workspace.js";

useDisposableDurability();

/**
 * 已提交的发送前被拒结局留下的窗口声明（第 2 级，能力；1.4.12 批 E1a，L07 DE2）：结局事件提交之后的释放不带调用的
 * 取消信号——在提交与释放之间取消调用，声明照样释放，下一次 rearm 照常取声明；进程在那一刻退出、声明真的留在盘上时，
 * 下一次 rearm 认出这份声明的围栏正是一次已提交的 `rejected-before-send` 结局准许释放的围栏，把它接过来，而不是拒绝
 * `window-claimed`。两条都经公共工具进出；中断钩在结局工具规格的 `committed` 步骤上（外壳在调用时读规格）。
 */

const FAILED_BEFORE_SEND = Object.freeze({
  attempt: {
    status: "failed-before-send" as const,
    failure: { code: "session-absent", summary: "the bound session no longer exists" },
  },
  readback: { status: "unavailable" as const },
});

function claimPath(fixture: Readonly<DeliveryWorkspaceFixture>): string {
  return path.join(fixture.workspacePath, ...workClaimRef(fixture.route.windowId).split("/"));
}

async function rearm(
  fixture: Readonly<DeliveryWorkspaceFixture>,
  deliveryId: string,
  expectedStreamRevision: number,
) {
  return REARM_DELIVERY_TOOL.run(
    CODEX_TEST_HOST_RUNTIME,
    {
      root: fixture.workspacePath,
      demandId: fixture.demandId,
      idempotencyKey: "fixture-rearm-after-left-claim",
      expectedStreamRevision,
      deliveryId,
    },
    {
      clock: () => parseUtcInstant("2026-08-29T12:20:00.000Z"),
      durability: DISPOSABLE_WORKSPACE_DURABILITY,
    },
  );
}

test("结局提交之后、释放之前取消调用：声明照样释放，下一次 rearm 照常取声明（L07 DE2）", async (t) => {
  const fixture = await createDeliveryWorkspaceFixture();
  try {
    const prepared = await prepareFixtureDelivery(fixture);
    equal(existsSync(claimPath(fixture)), true);
    const controller = new AbortController();
    const committed = RECORD_DELIVERY_OUTCOME_SPEC.committed;
    t.mock.method(
      RECORD_DELIVERY_OUTCOME_SPEC,
      "committed",
      (...args: Parameters<typeof committed>) => {
        // 事件已经提交：调用方此刻取消。
        controller.abort();
        return committed(...args);
      },
    );
    // 外壳在提交之后还要算 next，那一步认取消；调用本身是否报错不是这里的断言。
    await recordFixtureDeliveryOutcome(fixture, prepared, FAILED_BEFORE_SEND, {
      clock: () => parseUtcInstant("2026-08-29T12:06:00.000Z"),
      signal: controller.signal,
    }).catch(() => undefined);
    t.mock.restoreAll();
    equal(controller.signal.aborted, true);
    equal(
      (await loadFixtureDeliveryOutcome(fixture, prepared.delivery.deliveryId)).disposition,
      "rejected-before-send",
    );
    equal(existsSync(claimPath(fixture)), false, "the committed outcome's release ran to the end");

    const rearmed = await rearm(
      fixture,
      prepared.delivery.deliveryId,
      prepared.event.streamRevision + 1,
    );
    equal(rearmed.status, "rearmed");
    equal(rearmed.delivery.generation, 2);
  } finally {
    t.mock.restoreAll();
    await cleanupDeliveryWorkspaceFixture(fixture);
  }
});

test("结局提交之后进程退出、声明留在盘上：下一次 rearm 接过这份已准许释放的声明，不再拒绝 window-claimed（L07 DE2）", async () => {
  const fixture = await createDeliveryWorkspaceFixture();
  try {
    const prepared = await prepareFixtureDelivery(fixture);
    const held = (await inspectWorkClaim(fixture.workspaceRoot, fixture.route.windowId)).claim;
    ok(held !== null);
    const rejected = await recordFixtureDeliveryOutcome(fixture, prepared, FAILED_BEFORE_SEND);
    equal(rejected.outcome.disposition, "rejected-before-send");
    equal(rejected.outcome.claimHandling, "release-authorized");
    // 释放没做完的那一刻：同一份声明原样回到盘上。
    await takeWorkClaim(fixture.workspaceRoot, held);
    equal(existsSync(claimPath(fixture)), true);

    const rearmed = await rearm(
      fixture,
      prepared.delivery.deliveryId,
      rejected.event.streamRevision,
    );
    equal(rearmed.status, "rearmed");
    equal(rearmed.delivery.generation, 2);
    const now = (await inspectWorkClaim(fixture.workspaceRoot, fixture.route.windowId)).claim;
    ok(now !== null);
    notEqual(now.claimId, held.claimId, "the window's claim is the rearm's own");
    equal(now.claimDigest, rearmed.permit.fence?.claimDigest);
  } finally {
    await cleanupDeliveryWorkspaceFixture(fixture);
  }
});

test("投递已被收下、窗口里的会话还在做：绑定换了而声明没释放时，重新准备拒绝 window-claimed，不接管这份声明（1.4.12 E1a）", async () => {
  // 接管只认结局准许释放的围栏（`claimHandling`）；被收下的结局保留声明。别的 Demand 的持有者在读围栏之前就被拒；
  // 同一 Demand 里另一个目标在声明还在时到不了这个窗口：谱系（同仓库至多一个未了的实现目标，在飞的不能被替代）、
  // 拓扑（别的仓库的目标不能用这个窗口）与测试规划的门（测试目标要等全部实现目标被接受）挡着——一个仓库在 pod 里
  // 可以有几个产品窗口，窗口并不按仓库唯一。换绑与停用在声明还在时都拒绝 `claim-held`；声明还在而绑定换了，只有
  // 绑定记录丢了、窗口重新登记这一条（判断的第 0 行：未登记、有声明），这时本目标的重新准备（admission
  // `after-binding-replaced`）走到这道门。
  const fixture = await createDeliveryWorkspaceFixture();
  try {
    const delivered = await deliverFixtureTarget(fixture);
    equal(delivered.recorded.outcome.claimHandling, "retain");
    const held = (await inspectWorkClaim(fixture.workspaceRoot, fixture.route.windowId)).claim;
    ok(held !== null);
    for (const entry of readdirSync(fixture.bindingRootPath)) {
      rmSync(path.join(fixture.bindingRootPath, entry), { recursive: true });
    }
    await registerFixtureWindowRoute(fixture, fixture.route.windowId, {
      value: "codex-host-thread:claim-still-held",
      uuid: "c6c6c6c6-c6c6-46c6-86c6-c6c6c6c6c6c6",
      observedAt: parseUtcInstant("2026-08-29T12:30:00.000Z"),
      registeredAt: parseUtcInstant("2026-08-29T12:30:01.000Z"),
    });
    await rejects(
      prepareFixtureDelivery(fixture, {
        idempotencyKey: "fixture-prepare-over-live-claim",
        expectedStreamRevision: delivered.recorded.event.streamRevision,
      }),
      (error: unknown) =>
        isWakeflowError(error) &&
        error.reason === "window-claimed" &&
        error.details?.blocker === `window-claimed:${delivered.prepared.delivery.deliveryId}`,
    );
    const now = (await inspectWorkClaim(fixture.workspaceRoot, fixture.route.windowId)).claim;
    equal(now?.claimId, held.claimId, "the live claim stays where it was");
  } finally {
    await cleanupDeliveryWorkspaceFixture(fixture);
  }
});
