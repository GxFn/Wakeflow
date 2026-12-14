import { deepEqual, equal, notDeepEqual, rejects } from "node:assert/strict";

import { REARM_DELIVERY_TOOL } from "../../../src/capabilities/delivery/tool.js";
import { WINDOW_BINDING_TOOL } from "../../../src/capabilities/endpoint/tool.js";
import {
  WINDOW_LAUNCH,
  WORK_CLAIM_RECOVERY,
} from "../../../src/capabilities/observation/decide.js";
import { STATUS_TOOL } from "../../../src/capabilities/observation/tool.js";
import { CODEX_TEST_HOST_RUNTIME } from "../../support/host-runtimes.js";
import {
  CLAUDE,
  clockAt,
  closedLiveness,
  type FixtureTransport,
  type PodDelivery,
  preparePodDelivery,
  recordOutcome,
  relaunchAndPrepare,
  relaunchOf,
  stopAt,
} from "./checkout-missing-delivery.fixture.js";
import { briefOf } from "./claude-window-delivery.fixture.js";

/**
 * 夹具（级别 2 的端点测试用，1.4.12 E3c，H40；复审 S1、S2）：步骤在每一步之后截断，再判断一次。场景是 E3b 的
 * worktree pod：产品窗口持有一份投递，检出与分支被删掉。截断之后看三样：只凭记录（或带关掉之后那份观察）的 inspect
 * 判断、status 给这个窗口的路线（不带 demandId），与带 demandId 的 status 的 `next`；说出来的那一步由它的工具收下。
 * 换绑之后、重新准备之前的每一站三者说同一步：重新准备那个目标。这一站到准备之间只有宿主的步骤（打标识、设模式与
 * 标题），Wakeflow 的记录不变，所以走到最后的那次准备（照 `next.subject` 的标识）就是每一站点名那一步的准入。
 * 那几站交回不带 demandId 的完整列表的头一条与 Demand 的条目（1.4.13 N，H59 ①），由用例核对。
 */

const PREPARE_ROUTE = [[WINDOW_LAUNCH, "controller", "wakeflow_prepare_delivery"]];
/** 发送前被拒、窗口还没换绑时 Demand 路线的一步：重签（rearm）。 */
export const REARM_NEXT = [
  "implementation-host-effect-rearm",
  "controller",
  "wakeflow_rearm_delivery",
];

/** 不持有这个窗口绑定的另一个宿主（测试的宿主运行时，同一个工作区）。 */
const OTHER_HOST = CODEX_TEST_HOST_RUNTIME;

/** 夹具里重开之后的新会话。 */
const S2 = "c2c2c2c2-2222-4222-8222-222222222222";

const plain = (value: unknown): unknown => JSON.parse(JSON.stringify(value));

/** 带 demandId 的 status 给的 `next`；`runtime` 缺省是持有这个窗口绑定的宿主。 */
export async function scopedNextAt(delivery: PodDelivery, minute: number, runtime = CLAUDE) {
  const status = await STATUS_TOOL.run(
    runtime,
    { root: delivery.root, demandId: delivery.demandId },
    clockAt(minute),
  );
  return status.next;
}

/** `next` 的前沿、责任方与工具。 */
export const briefNext = (
  next: Readonly<{ frontier: unknown; owner: unknown; suggestedTool: unknown }>,
) => [next.frontier, next.owner, next.suggestedTool];

/** 那个目标的准备：换绑之后 inspect 与带 demandId 的 status 都给这一步，带准备要的标识。 */
function prepareNextOf(delivery: PodDelivery, revision: number) {
  return {
    frontier: "implementation-delivery-planning",
    owner: "controller",
    suggestedTool: "wakeflow_prepare_delivery",
    blockers: [],
    subject: {
      demandId: delivery.demandId,
      streamRevision: revision,
      targetTaskId: delivery.targetTaskId,
    },
  };
}

/** 对旧投递的重签：窗口换绑之后拒绝 `binding-changed`（这一批之前带 demandId 的 status 在发送前被拒时点名的那一步）。 */
export async function rearmRefused(delivery: PodDelivery, minute: number) {
  await rejects(rearmAt(delivery, minute), { reason: "binding-changed" });
}

export function rearmAt(delivery: PodDelivery, minute: number) {
  return REARM_DELIVERY_TOOL.run(
    CLAUDE,
    {
      root: delivery.root,
      demandId: delivery.demandId,
      idempotencyKey: `release-claim-cut-rearm-${minute}`,
      deliveryId: delivery.prepared.delivery.deliveryId,
    },
    clockAt(minute),
  );
}

/**
 * 换绑之后、重新准备之前的一站：只差重新准备。只凭记录的 inspect、status 给这个窗口的路线与带 demandId 的 status
 * 说同一步，`next` 带着准备要的标识。桌面上带一份新会话那一行在场而空闲的观察也一样（tmux 的窗格行要带定位里的
 * 标识，这里只用只凭记录的 inspect）。
 */
export async function awaitingPrepare(
  delivery: PodDelivery,
  revision: number,
  minute: number,
  step: string,
) {
  const stop = await stopAt(delivery, minute);
  deepEqual(stop.judgment, ["nominal", "prepare-delivery", null], step);
  deepEqual(stop.steps, ["tool:wakeflow_prepare_delivery"], step);
  deepEqual(stop.routes, PREPARE_ROUTE, step);
  // 同一次 status 的完整列表（1.4.13 N，H59 ①）：交回它的头一条与 Demand 的条目，由各遍的用例核对。
  const cut = {
    head: stop.actions[0],
    demandRows: stop.actions.filter(([, , , subject]) => subject === delivery.demandId),
  };
  const expected = prepareNextOf(delivery, revision);
  deepEqual(plain(stop.inspected.next), expected, step);
  deepEqual(plain(await scopedNextAt(delivery, minute)), expected, step);
  if (step === "registration:replace") {
    // 同一个截断的另一边（第二评审 F3）：另一个宿主读同一个工作区，这个窗口没有 `replaced` 路线，`next` 不是准备。
    const other = await STATUS_TOOL.run(OTHER_HOST, { root: delivery.root }, clockAt(minute));
    deepEqual(
      other.nextActions.filter((action) => action.subject === delivery.windowId),
      [],
      step,
    );
    notDeepEqual(plain(await scopedNextAt(delivery, minute, OTHER_HOST)), expected, step);
  }
  if (delivery.transport !== "desktop") return cut;
  const observed = await WINDOW_BINDING_TOOL.run(
    CLAUDE,
    {
      root: delivery.root,
      operation: "inspect",
      windowId: delivery.windowId,
      liveness: {
        kind: "desktop-sessions",
        source: "session-list",
        windowId: delivery.windowId,
        sessions: [{ sessionId: S2, desktopSessionId: `local_${S2}`, status: "idle" }],
      },
    },
    clockAt(minute),
  );
  if (observed.kind !== "WakeflowWindowBindingInspection") throw new Error("Expected inspect.");
  deepEqual(
    [observed.judgment.condition, observed.judgment.action, observed.judgment.reason],
    ["nominal", "prepare-delivery", null],
    step,
  );
  return cut;
}

/** 重新准备之后：认领在新投递手里，窗口不用动，status 不再点名它；带 demandId 的 `next` 是记下新投递的结局。 */
export async function preparedAgain(delivery: PodDelivery, minute: number) {
  const prepared = await stopAt(delivery, minute);
  deepEqual(prepared.judgment, ["nominal", "none", null]);
  deepEqual(prepared.routes, []);
  deepEqual(briefNext(await scopedNextAt(delivery, minute)), [
    "implementation-host-effect-execution",
    "controller",
    "wakeflow_record_delivery_outcome",
  ]);
}

async function judgeWith(delivery: PodDelivery, minute: number, liveness: unknown) {
  const inspected = await WINDOW_BINDING_TOOL.run(
    CLAUDE,
    { root: delivery.root, operation: "inspect", windowId: delivery.windowId, liveness },
    clockAt(minute),
  );
  if (inspected.kind !== "WakeflowWindowBindingInspection") throw new Error("Expected inspect.");
  return { inspected, steps: inspected.judgment.steps.map(briefOf) };
}

const verdictOf = (inspected: Awaited<ReturnType<typeof judgeWith>>["inspected"]) => [
  inspected.judgment.condition,
  inspected.judgment.action,
  inspected.judgment.reason,
];

/**
 * 放掉认领再重开的一遍：关掉之后的 inspect 判为先放掉认领再重开，放掉，再照步骤一步一步做。返回换绑之前每一次截断
 * 的判断（带关掉之后那份观察）与放掉之后 status 给这个窗口的路线；换绑之后到重新准备之前每一站都是重新准备那一站，
 * `rebound` 是这几站完整列表的头一条与 Demand 的条目。
 */
export async function releaseWalk(delivery: PodDelivery, revision: number) {
  const liveness = closedLiveness(delivery);
  const { inspected: closed, steps } = await judgeWith(delivery, 7, liveness);
  deepEqual(verdictOf(closed), ["absent-not-resumable", "release-claim-and-launch", null]);
  deepEqual(steps, [
    "registration:release-claim",
    ...relaunchOf(delivery.transport),
    "tool:wakeflow_prepare_delivery",
  ]);
  equal(closed.next.frontier, WORK_CLAIM_RECOVERY);
  if (closed.claim.status !== "held") throw new Error("Expected the claim.");
  const released = await WINDOW_BINDING_TOOL.run(
    CLAUDE,
    {
      root: delivery.root,
      operation: "release-claim",
      windowId: delivery.windowId,
      expectedClaimDigest: closed.claim.claimDigest,
      evidence: { liveness },
    },
    clockAt(8),
  );
  if (released.kind !== "WakeflowWindowBindingMutation") throw new Error("Expected release.");
  const cuts: (readonly unknown[])[] = [];
  const cut = async (step: string) => {
    const { inspected, steps: next } = await judgeWith(delivery, 9, liveness);
    cuts.push([step, ...verdictOf(inspected), next.length]);
  };
  await cut("registration:release-claim");
  const releasedRoutes = (await stopAt(delivery, 8)).routes;
  let replaced = false;
  const rebound: unknown[] = [];
  await relaunchAndPrepare(delivery, closed, steps.slice(1), 9, async (step) => {
    replaced ||= step === "registration:replace";
    if (step === "tool:wakeflow_prepare_delivery") return await preparedAgain(delivery, 10);
    if (!replaced) return await cut(step);
    rebound.push(await awaitingPrepare(delivery, revision, 9, step));
  });
  return { cuts, releasedRoutes, rebound };
}

/** 准备好投递；`landed` 时 prompt 落进了会话、发送记成已接受。返回准备之后 Demand 的流修订。 */
export async function delivered(
  t: Parameters<typeof preparePodDelivery>[0],
  transport: FixtureTransport,
  landed: boolean,
) {
  const delivery = await preparePodDelivery(t, landed, transport);
  if (!landed) {
    return { delivery, revision: delivery.prepared.next.subject?.streamRevision ?? -1 };
  }
  const outcome = await recordOutcome(delivery, 6, "sent");
  equal(outcome.outcome.disposition, "accepted");
  return { delivery, revision: outcome.next.subject?.streamRevision ?? -1 };
}
