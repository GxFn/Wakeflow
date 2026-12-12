import { deepEqual, equal } from "node:assert/strict";
import { test } from "node:test";

import { STATUS_TOOL } from "../../../src/capabilities/observation/tool.js";
import {
  createWakeflowDurableId,
  parseWakeflowDurableIdOfKind,
} from "../../../src/contracts/identity/wakeflow-durable-id.js";
import { parseWakeflowWindowHostBindingId } from "../../../src/contracts/identity/wakeflow-window-host-binding-id.js";
import { parseUtcInstant } from "../../../src/foundation/time/utc-instant.js";
import { createWorkClaim, takeWorkClaim } from "../../../src/governance/delivery/work-claims.js";
import { useDisposableDurability } from "../../support/disposable-durability.js";
import { CODEX_TEST_HOST_RUNTIME } from "../../support/host-runtimes.js";
import { writeUnproducibleHookRecord } from "../../support/observed-hook-record.js";
import {
  addFeatureCheckout,
  createJudgmentWorkspace,
  JUDGMENT_CLOCK,
  type JudgmentRecord,
  type JudgmentWorkspace,
  judgmentWindow,
  labelIdentifiers,
  registerJudgmentWindow,
  removeFeatureCheckout,
  writeJudgmentRecord,
} from "./window-judgment-workspace.fixture.js";

useDisposableDurability();

/**
 * 级别 2（能力）：1.4.10 的窗口判断在 Codex 工作区里一律关掉（设计第 3 节"Codex 上的任何新路线或动作"；挑错 F9）。
 * 一个 Codex 工作区里摆出每一种会让 Claude Code 工作区出新路线的局面——绑定会话以清空以外的方式结束、被清空并由
 * 同一个进程接着、进程里换成了别的会话、worktree pod 的产品窗口检出被删掉——再加一份孤儿认领与未登记的窗口。
 * status 的 `nextActions` 与 `next` 钉成改动之前的代码对同一个夹具给出的字节（标识换成标签）：Codex 的结束记录
 * 不说明线程不在、Codex 没有清空的重新接上、记录里的进程号不是线程的进程、检出由 Controller 自己建，这些都由
 * 传输的取值关掉，而不是认宿主的名字。
 */

const CODEX = CODEX_TEST_HOST_RUNTIME;
const PROCESS = 7001;
const OTHER_PROCESS = 7002;

/**
 * Codex 不报 `source`，SessionEnd 的原因总是 `other`（调研 L13）：这个测试要的正是 Codex 从不写的清空与换会话记录——
 * 把让 Claude Code 工作区出新路线的局面原样摆进 Codex 工作区，看关掉它们的是传输的取值。带启动来源或结束原因的记录
 * 因此是故意手写的；其余经观察器。
 */
async function codexRecord(
  workspace: JudgmentWorkspace,
  input: Omit<JudgmentRecord, "hostId" | "cwd">,
): Promise<void> {
  const record: JudgmentRecord = { hostId: "codex", cwd: workspace.root, ...input };
  if (record.startSource === undefined && record.endReason === undefined) {
    await writeJudgmentRecord(workspace, record);
    return;
  }
  const { at, ...facts } = record;
  await writeUnproducibleHookRecord(
    workspace.rooted,
    { ...facts, recordedAt: parseUtcInstant(at) },
    "a Codex start source or end reason, which Codex never sends: the transport values, not the host name, must keep the Claude-only routes off",
  );
}

async function startThread(
  workspace: JudgmentWorkspace,
  sessionId: string,
  at: string,
  extra: Readonly<{ startSource?: string; hostProcessId?: number }> = {},
): Promise<void> {
  await codexRecord(workspace, { event: "session-start", sessionId, at, ...extra });
}

async function endThread(
  workspace: JudgmentWorkspace,
  sessionId: string,
  at: string,
  extra: Readonly<{ endReason?: string; hostProcessId?: number }> = {},
): Promise<void> {
  await codexRecord(workspace, { event: "session-end", sessionId, at, ...extra });
}

async function bindThread(
  workspace: JudgmentWorkspace,
  windowId: string,
  sessionId: string,
  observation: Readonly<Record<string, unknown>> = {},
) {
  await startThread(workspace, sessionId, "2026-12-01T09:00:00.000Z", { hostProcessId: PROCESS });
  return registerJudgmentWindow(
    workspace,
    CODEX,
    windowId,
    { kind: "codex-thread", value: sessionId },
    observation,
  );
}

test("Codex 工作区：结束、清空、换会话、检出被删、孤儿认领与未登记窗口都在场时，status 的 next 与窗口的 nextActions 与 1.4.10 之前逐字节相同，pod 的登记按集合比对", {
  timeout: 90_000,
}, async (t) => {
  const workspace = await createJudgmentWorkspace(t, CODEX);
  const controller = judgmentWindow(workspace, "main", "controller");
  const design = judgmentWindow(workspace, "main", "design");
  const testWindow = judgmentWindow(workspace, "main", "test");
  const product = judgmentWindow(workspace, "main", "product");
  const feature = judgmentWindow(workspace, "feature-x", "product");

  await bindThread(workspace, controller.windowId, "codex-thread:controller");
  // 绑定会话以清空以外的方式结束，进程此后没有接着跑别的会话。
  const designBinding = await bindThread(workspace, design.windowId, "codex-thread:design");
  await endThread(workspace, "codex-thread:design", "2026-12-01T09:10:00.000Z", {
    hostProcessId: PROCESS,
  });
  // 被清空，同一个进程号随后以清空开始一个没有绑定的会话。
  await bindThread(workspace, testWindow.windowId, "codex-thread:test");
  await endThread(workspace, "codex-thread:test", "2026-12-01T09:20:00.000Z", {
    endReason: "clear",
    hostProcessId: PROCESS,
  });
  await startThread(workspace, "codex-thread:test-successor", "2026-12-01T09:20:00.500Z", {
    startSource: "clear",
    hostProcessId: PROCESS,
  });
  // 进程里换成了别的会话（会话内的恢复）。
  await startThread(workspace, "codex-thread:product", "2026-12-01T09:00:00.000Z", {
    startSource: "startup",
    hostProcessId: OTHER_PROCESS,
  });
  await registerJudgmentWindow(
    workspace,
    CODEX,
    product.windowId,
    { kind: "codex-thread", value: "codex-thread:product" },
    {},
  );
  await startThread(workspace, "codex-thread:elsewhere", "2026-12-01T09:30:00.000Z", {
    startSource: "resume",
    hostProcessId: OTHER_PROCESS,
  });
  // worktree pod 的产品窗口带着检出登记，随后检出被删掉（分支还在）。
  const checkout = addFeatureCheckout(workspace);
  await bindThread(workspace, feature.windowId, "codex-thread:feature", {
    worktree: {
      porcelain: checkout.porcelain,
      commonDir: checkout.commonDir,
      executionRoot: checkout.checkout,
    },
  });
  removeFeatureCheckout(workspace, checkout.checkout);
  // 一份孤儿认领：持有者不是活动 Demand。
  await takeWorkClaim(
    workspace.rooted,
    createWorkClaim({
      claimId: createWakeflowDurableId("work-claim"),
      hostId: "codex",
      windowId: parseWakeflowDurableIdOfKind(design.windowId, "window"),
      bindingId: parseWakeflowWindowHostBindingId(designBinding.bindingId),
      holder: {
        demandId: createWakeflowDurableId("demand"),
        targetTaskId: createWakeflowDurableId("target-task"),
        deliveryId: createWakeflowDurableId("target-delivery"),
        generation: 1,
      },
      claimedAt: parseUtcInstant("2026-12-01T09:40:00.000Z"),
    }),
  );

  const status = await STATUS_TOOL.run(CODEX, { root: workspace.root }, JUDGMENT_CLOCK);
  const summary = await STATUS_TOOL.run(
    CODEX,
    { root: workspace.root, detail: "summary" },
    JUDGMENT_CLOCK,
  );
  // 改动之前的代码对这个夹具给出的字节（2026-12-01，在 1.4.10 批 1 动 status 之前跑出来钉住）：只有孤儿认领
  // 的恢复；结束、清空、换会话与检出被删都不出路线。1.4.12 批 E3d（L11 G1）起建到一半的 feature-x 还有三条登记：
  // pod 的路线，不是窗口判断的，Codex 上一样；它们按窗口标识排，标识每次初始化都是新的，所以另外按集合比对。
  const pod = (action: Readonly<{ reason: string }>) => action.reason === "pod-window-registration";
  equal(
    labelIdentifiers(workspace, {
      next: status.next,
      nextActions: status.nextActions.filter((action) => !pod(action)),
    }),
    '{"next":{"frontier":"work-claim-recovery","owner":"controller","suggestedTool":"wakeflow_register_window_binding","blockers":[]},"nextActions":[{"owner":"controller","tool":"wakeflow_register_window_binding","reason":"work-claim-recovery","subject":"<main/design>"}]}',
  );
  deepEqual(
    JSON.parse(
      labelIdentifiers(
        workspace,
        status.nextActions.filter(pod).map((a) => a.subject),
      ),
    )
      .slice()
      .sort(),
    ["<feature-x/controller>", "<feature-x/design>", "<feature-x/test>"],
  );
  equal(
    labelIdentifiers(workspace, summary.nextActions),
    labelIdentifiers(workspace, status.nextActions),
  );
});
