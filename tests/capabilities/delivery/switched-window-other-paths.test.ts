import { equal, rejects } from "node:assert/strict";
import { test } from "node:test";

import { windowSwitchedByRecords } from "../../../src/application/observation/window-switched-records.js";
import {
  PREPARE_DELIVERY_TOOL,
  REARM_DELIVERY_TOOL,
} from "../../../src/capabilities/delivery/tool.js";
import { parseUtcInstant, type UtcInstant } from "../../../src/foundation/time/utc-instant.js";
import { isWakeflowError } from "../../../src/kernel/error.js";
import type { WakeflowHostRuntime } from "../../../src/workspace/host/wakeflow-host.js";
import {
  cleanupDeliveryWorkspaceFixture,
  createDeliveryWorkspaceFixture,
  DELIVERY_AUTHORED,
  type DeliveryWindowRoute,
  prepareFixtureDelivery,
} from "../../governance/delivery/delivery-workspace.fixture.js";
import { createControllerImplementationReviewDecisionServiceFixture } from "../../governance/review/controller-implementation-review-decision-service.fixture.js";
import { useDisposableDurability } from "../../support/disposable-durability.js";
import { CODEX_TEST_HOST_RUNTIME, withCurrentTransport } from "../../support/host-runtimes.js";
import { writeUnproducibleHookRecord } from "../../support/observed-hook-record.js";
import { DISPOSABLE_WORKSPACE_DURABILITY } from "../../support/prepared-workspace.js";

useDisposableDurability();

/**
 * 级别 2（能力）：`window-session-switched` 这道签发前置（open-items L37，1.4.11）在 Claude 投递夹具之外的两条路
 * （评审 2 第 4 条）。夹具是 Codex 的投递与评审工作区；记录说窗口换了对话（绑定会话的开始记录带宿主进程号，同一个
 * 进程之后以 `resume` 开始了一个没有绑定、还没结束的会话）。
 *
 * - Codex 从不拒绝：它的传输凭进程认不出会话（`clearedSessionRebind: unsupported`）。同一份记录在一个声称认得出的
 *   运行时上会被拒绝——前置只由这一项传输事实开关。
 * - 回调的重发不拒绝：回调送往 Controller 的窗口，Controller 窗口换了对话也照常重发（重发回调的路径在这道前置之前
 *   返回）。同一份记录对 Controller 的绑定会话确实说"换了对话"。
 */

const HOST_PROCESS = 4401;
const OTHER_SESSION = "codex-host-thread:resumed-elsewhere";

/** 一个声称凭进程认得出会话的 Codex 运行时：只改这一项传输事实。 */
const CODEX_JUDGING_SWITCHED: Readonly<WakeflowHostRuntime> = withCurrentTransport(
  CODEX_TEST_HOST_RUNTIME,
  "project-thread",
  { clearedSessionRebind: "helper-observation" },
);

/**
 * 让这个窗口的绑定会话在宿主进程里被换成另一段对话。故意手写（T0b）：Codex 不报 SessionStart 的 `source`（内核
 * 记录的 `startSource` 说明），观察器在 Codex 上写不出这两条——这里要的正是一份 Codex 上不会有的"换了对话"记录，看
 * 前置只凭传输事实开关。
 */
async function switchWindow(
  fixture: Readonly<{ readonly workspaceRoot: Parameters<typeof writeUnproducibleHookRecord>[0] }>,
  route: Readonly<DeliveryWindowRoute>,
): Promise<void> {
  const start = { hostId: "codex", event: "session-start", cwd: route.windowPath } as const;
  await writeUnproducibleHookRecord(
    fixture.workspaceRoot,
    {
      ...start,
      sessionId: route.rawHandle,
      recordedAt: parseUtcInstant("2026-08-29T12:04:00.000Z"),
      startSource: "startup",
      hostProcessId: HOST_PROCESS,
    },
    "Codex sends no SessionStart source, so the observer never writes this start on Codex: it is the first half of a switch",
  );
  await writeUnproducibleHookRecord(
    fixture.workspaceRoot,
    {
      ...start,
      sessionId: OTHER_SESSION,
      recordedAt: parseUtcInstant("2026-08-29T12:04:30.000Z"),
      startSource: "resume",
      hostProcessId: HOST_PROCESS,
    },
    "Codex sends no SessionStart source, so the observer never writes a switch on Codex: the test wants that record to show the transport fact alone turns the precondition on",
  );
}

test("Codex 从不因换了对话拒绝投递：同一份记录在声称认得出会话的运行时上拒绝，在 Codex 的运行时上照常签发", async () => {
  const fixture = await createDeliveryWorkspaceFixture();
  try {
    await switchWindow(fixture, fixture.route);
    await rejects(
      PREPARE_DELIVERY_TOOL.run(
        CODEX_JUDGING_SWITCHED,
        {
          root: fixture.workspacePath,
          demandId: fixture.demandId,
          idempotencyKey: "fixture-prepare-1",
          expectedStreamRevision: 2,
          targetTaskId: fixture.targetTaskId,
          authored: DELIVERY_AUTHORED,
          language: "zh-Hans",
        },
        {
          durability: DISPOSABLE_WORKSPACE_DURABILITY,
          clock: () => parseUtcInstant("2026-08-29T12:05:00.000Z"),
        },
      ),
      (error: unknown) => isWakeflowError(error) && error.reason === "window-session-switched",
    );
    equal((await prepareFixtureDelivery(fixture)).status, "committed");
  } finally {
    await cleanupDeliveryWorkspaceFixture(fixture);
  }
});

test("回调的重发不看 Controller 的窗口换没换对话：记录说它换了，重发仍照常签发下一代", async () => {
  const fixture = await createControllerImplementationReviewDecisionServiceFixture();
  try {
    await switchWindow(fixture, fixture.controllerRoute);
    equal(
      await windowSwitchedByRecords({
        root: fixture.workspaceRoot,
        hostId: "codex",
        transport: { clearedSessionRebind: "helper-observation" },
        sessionId: fixture.controllerRoute.rawHandle,
        boundSessionIds: new Set([fixture.controllerRoute.rawHandle, fixture.route.rawHandle]),
        signal: undefined,
      }),
      true,
      "the records do say the Controller's window was switched",
    );
    const silentAt: UtcInstant = parseUtcInstant(
      new Date(Date.parse(fixture.imported.callback.permit.issuedAt) + 11 * 60_000).toISOString(),
    );
    const reissued = await REARM_DELIVERY_TOOL.run(
      CODEX_JUDGING_SWITCHED,
      {
        root: fixture.workspacePath,
        demandId: fixture.demandId,
        idempotencyKey: "fixture-callback-rearm-switched",
        expectedStreamRevision: fixture.imported.event.streamRevision,
        deliveryId: fixture.imported.callback.callbackId,
      },
      { durability: DISPOSABLE_WORKSPACE_DURABILITY, clock: () => silentAt },
    );
    equal(reissued.status, "rearmed");
    equal(reissued.rearm.kind, "callback");
    equal(reissued.rearm.generation, 2);
  } finally {
    await cleanupDeliveryWorkspaceFixture(fixture);
  }
});
