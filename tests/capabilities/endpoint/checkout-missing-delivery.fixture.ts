import { deepEqual, equal, notEqual, ok } from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { TestContext } from "node:test";

import type { PrepareDeliveryResult } from "../../../src/capabilities/delivery/contract.js";
import {
  PREPARE_DELIVERY_TOOL,
  RECORD_DELIVERY_OUTCOME_TOOL,
} from "../../../src/capabilities/delivery/tool.js";
import { CREATE_DEMAND_TOOL } from "../../../src/capabilities/demand/tool.js";
import { WINDOW_BINDING_TOOL } from "../../../src/capabilities/endpoint/tool.js";
import {
  WINDOW_LAUNCH,
  WORK_CLAIM_RECOVERY,
} from "../../../src/capabilities/observation/decide.js";
import { STATUS_TOOL } from "../../../src/capabilities/observation/tool.js";
import { PUBLISH_REQUIREMENT_TOOL } from "../../../src/capabilities/requirement/tool.js";
import { PLAN_TARGET_TASK_TOOL } from "../../../src/capabilities/tasking/tool.js";
import { parseWakeflowConfig } from "../../../src/configuration/wakeflow-config.js";
import { parseSha256Digest, type Sha256Digest } from "../../../src/foundation/crypto/sha256.js";
import { parseUtcInstant } from "../../../src/foundation/time/utc-instant.js";
import type { WakeflowHostRuntime } from "../../../src/workspace/host/wakeflow-host.js";
import { DELIVERY_AUTHORED } from "../../governance/delivery/delivery-workspace.fixture.js";
import {
  FIXTURE_LANDING_MARKDOWN,
  FIXTURE_REQUIREMENT_MARKDOWN,
} from "../../governance/ledger/requirement-package.fixture.js";
import { runGit } from "../../support/git-fixture.js";
import { CLAUDE_CODE_TEST_HOST_RUNTIME } from "../../support/host-runtimes.js";
import {
  addFeatureCheckout,
  createJudgmentWorkspace,
  type JudgmentWorkspace,
  judgmentWindow,
  removeFeatureCheckout,
  writeJudgmentRecord,
} from "../observation/window-judgment-workspace.fixture.js";
import { briefOf } from "./claude-window-delivery.fixture.js";

/**
 * 夹具（级别 2 的端点测试用，1.4.12 E3b）：worktree pod 的产品窗口持有一份投递，然后它的检出被删掉、分支也删了。
 * 工作区经公共工具建：fresh-initialize、pod、发布需求包、在 pod 上认领、登记产品窗口（检出在真实的 worktree 里）、
 * 规划、准备；hook 记录经真实的观察器写下。每一站取 inspect 的判断与 status 给这个窗口的路线，一起比；重开那几步里
 * 助手的子命令（close、launch、mark）与 app 的工具（设模式、设标题）是宿主的事，由新建的检出与新会话的记录代替。
 * 时刻按分钟取 `2026-12-01T10:MM`，准备在第 5 分钟。两种传输（1.4.12 E3c）：tmux 是默认；桌面工作区的窗口按桌面 id
 * 登记，关掉它是使用者同意之后的归档，归档之后的观察是这个窗口那一行带 `archived: true`。
 */

const INSTALLED = parseSha256Digest(`sha256:${"d".repeat(64)}`);
export const CLAUDE: Readonly<WakeflowHostRuntime> = Object.freeze({
  ...CLAUDE_CODE_TEST_HOST_RUNTIME,
  artifact: Object.freeze({
    version: "1.4.12",
    manifestDigest: INSTALLED,
    readCurrentManifestDigest: (): Sha256Digest => INSTALLED,
    assertUnchanged: () => {},
  }),
});
const S1 = "c1c1c1c1-1111-4111-8111-111111111111";
const S2 = "c2c2c2c2-2222-4222-8222-222222222222";
const BRANCH = "wakeflow-feature-x";

function at(minute: number): string {
  return `2026-12-01T10:${String(minute).padStart(2, "0")}:00.000Z`;
}

export function clockAt(minute: number) {
  return { clock: () => parseUtcInstant(at(minute)) };
}

export type FixtureTransport = "tmux" | "desktop";

export interface PodDelivery {
  readonly transport: FixtureTransport;
  readonly workspace: JudgmentWorkspace;
  readonly root: string;
  readonly windowId: string;
  readonly demandId: string;
  readonly targetTaskId: string;
  readonly prepared: PrepareDeliveryResult;
  /** 产品窗口当前会话的工作目录（检出）。 */
  cwd: string;
}

async function sessionStart(
  delivery: Pick<PodDelivery, "workspace" | "cwd">,
  sessionId: string,
  minute: number,
) {
  await writeJudgmentRecord(delivery.workspace, {
    hostId: "claude-code",
    event: "session-start",
    sessionId,
    cwd: delivery.cwd,
    at: at(minute),
    startSource: "startup",
    hostProcessId: minute,
    artifactManifestDigest: INSTALLED,
    artifactVersion: "1.4.12",
  });
}

/**
 * 发布需求包、在 `feature-x` 上认领、登记它的产品窗口（检出在真实的 worktree 里）、规划并准备投递；`landed` 时
 * prompt 在检出被删之前落进会话（之后会话的 hook 在已删掉的目录里，观察器什么也写不了）。
 */
export async function preparePodDelivery(
  t: TestContext,
  landed = false,
  transport: FixtureTransport = "tmux",
): Promise<PodDelivery> {
  const workspace = await createJudgmentWorkspace(
    t,
    CLAUDE,
    transport === "desktop" ? { "claude-code": { windowTransport: "desktop" } } : undefined,
  );
  const root = workspace.root;
  const config = parseWakeflowConfig(
    JSON.parse(readFileSync(path.join(root, "wakeflow.config.json"), "utf8")),
  );
  const design = config.topology.supportSurfaces.find((surface) => surface.capability === "design");
  const feature = config.pods.find((pod) => pod.name === "feature-x");
  if (design === undefined || feature === undefined) throw new Error("fixture topology changed");
  mkdirSync(path.join(root, design.path, "drafts"), { recursive: true });
  writeFileSync(
    path.join(root, design.path, "drafts", "requirement.md"),
    FIXTURE_REQUIREMENT_MARKDOWN,
  );
  writeFileSync(path.join(root, design.path, "drafts", "landing.md"), FIXTURE_LANDING_MARKDOWN);
  const packageInput = {
    designSurfaceId: design.surfaceId,
    title: "Checkout missing requirement",
    demandType: "requirement",
    priority: "P2",
    originWindowId: judgmentWindow(workspace, "main", "design").windowId,
    testingDecision: { mode: "controller-only", summary: "Focused tests." },
    requirementPath: "drafts/requirement.md",
    landingPath: "drafts/landing.md",
    confirmation: { confirmedAt: at(0) },
  };
  const ready = await PUBLISH_REQUIREMENT_TOOL.run(
    CLAUDE,
    { root, mode: "preview", action: "publish", package: packageInput },
    clockAt(1),
  );
  if (ready.kind !== "WakeflowRequirementPublicationPreview" || ready.planDigest === null)
    throw new Error("Expected a ready publication.");
  const published = await PUBLISH_REQUIREMENT_TOOL.run(
    CLAUDE,
    { root, mode: "apply", action: "publish", package: packageInput, planDigest: ready.planDigest },
    clockAt(1),
  );
  if (published.kind !== "WakeflowRequirementPublicationMutation")
    throw new Error("Expected a publication.");
  const { requirementId, recordDigest } = published.package;
  const demand = {
    title: "Pod demand",
    goal: "Implement the requirement in the pod's worktree.",
    completionDefinition: "The implementation is accepted.",
  };
  const creation = { root, requirementId, podId: feature.podId, demand };
  const preview = await CREATE_DEMAND_TOOL.run(
    CLAUDE,
    { ...creation, mode: "preview" },
    clockAt(2),
  );
  if (preview.kind !== "WakeflowDemandCreationPreview" || preview.planDigest === null)
    throw new Error("Expected a ready Demand plan.");
  const created = await CREATE_DEMAND_TOOL.run(
    CLAUDE,
    { ...creation, mode: "apply", planDigest: preview.planDigest },
    clockAt(2),
  );
  if (created.kind !== "WakeflowDemandCreationMutation") throw new Error("Expected a Demand.");
  const demandId = created.publication.demandId;

  const windowId = judgmentWindow(workspace, "feature-x", "product").windowId;
  const window = config.topology.windows.find((entry) => entry.windowId === windowId);
  if (window?.root.kind !== "repository") throw new Error("Expected a product window.");
  const checkout = addFeatureCheckout(workspace);
  const partial = { transport, workspace, root, windowId, demandId, cwd: checkout.checkout };
  await sessionStart(partial, S1, 3);
  const fresh = await WINDOW_BINDING_TOOL.run(
    CLAUDE,
    { root, operation: "inspect", windowId },
    clockAt(3),
  );
  if (fresh.kind !== "WakeflowWindowBindingInspection") throw new Error("Expected inspect.");
  await WINDOW_BINDING_TOOL.run(
    CLAUDE,
    {
      root,
      operation: "register",
      windowId,
      observation: {
        handle: { kind: "claude-session", value: S1 },
        launchIntentDigest: fresh.launchIntent.intentDigest,
        observedAt: at(3),
        ...locatorOf(transport, S1, "91"),
        worktree: { porcelain: checkout.porcelain, commonDir: checkout.commonDir },
      },
    },
    clockAt(3),
  );
  const planned = await PLAN_TARGET_TASK_TOOL.run(
    CLAUDE,
    {
      root,
      demandId,
      idempotencyKey: "checkout-missing-plan",
      expectedStreamRevision: 1,
      taskPackage: {
        assignment: { repositoryId: window.root.repositoryId, windowId },
        workType: "implementation",
        objective: "Implement the slice inside the pod's worktree.",
        confirmedContext: ["The Demand authority is published."],
        selectedAuthorityMemberRefs: [
          `requirements/${requirementId}/requirement.md`,
          `requirements/${requirementId}/landing.md`,
        ],
        boundaries: {
          inScope: ["The slice"],
          outOfScope: ["Merging"],
          forbidden: ["The main checkout"],
        },
        completionExpectations: ["Focused checks pass."],
        commitExpectation: "leave-uncommitted",
        acceptanceAnchors: [
          {
            anchorId: "slice",
            claim: "The slice meets the requirement.",
            probe: "Run the focused checks.",
            expected: "They pass.",
            requirementRef: { recordDigest, sectionAnchor: "acceptance-criteria", itemId: "ac-1" },
          },
        ],
        lineage: null,
        sectionAnchors: [],
      },
    },
    clockAt(4),
  );
  const prepared = await PREPARE_DELIVERY_TOOL.run(
    CLAUDE,
    {
      root,
      demandId,
      idempotencyKey: "checkout-missing-prepare-1",
      targetTaskId: planned.targetTask.targetTaskId,
      authored: DELIVERY_AUTHORED,
      language: "en",
    },
    clockAt(5),
  );
  equal(prepared.status, "committed");
  if (landed) {
    await writeJudgmentRecord(workspace, {
      hostId: "claude-code",
      event: "user-prompt-submit",
      sessionId: S1,
      cwd: checkout.checkout,
      at: "2026-12-01T10:05:30.000Z",
      prompt: prepared.permit.prompt,
    });
  }
  // 检出被删掉，分支也删了（分支还在时判断先请使用者，那一行不在这里测）。
  removeFeatureCheckout(workspace, checkout.checkout);
  runGit(workspace.product, "branch", "-D", BRANCH);
  return { ...partial, targetTaskId: planned.targetTask.targetTaskId, prepared };
}

/** 登记观察里这种传输的定位：tmux 的窗格坐标，或桌面 id。 */
function locatorOf(transport: FixtureTransport, sessionId: string, pane: string) {
  return transport === "desktop"
    ? { desktop: { sessionId: `local_${sessionId}` } }
    : {
        tmux: {
          socketName: null,
          sessionName: "wakeflow",
          windowId: `@${pane}`,
          paneId: `%${pane}`,
        },
      };
}

export async function inspectAt(delivery: PodDelivery, minute: number) {
  const inspected = await WINDOW_BINDING_TOOL.run(
    CLAUDE,
    { root: delivery.root, operation: "inspect", windowId: delivery.windowId },
    clockAt(minute),
  );
  if (inspected.kind !== "WakeflowWindowBindingInspection") throw new Error("Expected inspect.");
  return inspected;
}

/**
 * inspect 的判断与 status 给这个窗口的路线，一起取，一起比；`actions` 是同一次 status 的完整动作列表（前沿、责任方、
 * 工具、主语），看别的条目（例如 Demand 的那一条）与窗口的路线是否一致（1.4.13 N，H59 ①）。
 */
export async function stopAt(delivery: PodDelivery, minute: number) {
  const inspected = await inspectAt(delivery, minute);
  const status = await STATUS_TOOL.run(CLAUDE, { root: delivery.root }, clockAt(minute));
  return {
    inspected,
    judgment: [inspected.judgment.condition, inspected.judgment.action, inspected.judgment.reason],
    steps: inspected.judgment.steps.map(briefOf),
    routes: status.nextActions
      .filter((action) => action.subject === delivery.windowId)
      .map((action) => [action.reason, action.owner, action.tool]),
    actions: status.nextActions.map((action) => [
      action.reason,
      action.owner,
      action.tool,
      action.subject,
    ]),
  };
}

export const RELAUNCH = ["helper:close", "helper:launch", "registration:replace", "helper:mark"];
/**
 * 桌面的重开（1.4.12 E3c）：没有关掉那一步——关掉是使用者同意之后的归档，在判断请使用者的那一站之前。接管之后设
 * 模式、强度（1.4.13 X40）与标题。
 */
export const DESKTOP_RELAUNCH = [
  "helper:launch",
  "registration:replace",
  "host-tool:set_session_permission_mode",
  "host-tool:set_session_effort",
  "host-tool:set_session_title",
];

export function relaunchOf(transport: FixtureTransport): readonly string[] {
  return transport === "desktop" ? DESKTOP_RELAUNCH : RELAUNCH;
}
export const WITHDRAW = [
  "tool:wakeflow_record_delivery_outcome",
  ...RELAUNCH,
  "tool:wakeflow_prepare_delivery",
];

export async function recordOutcome(
  delivery: PodDelivery,
  minute: number,
  attempt: "sent" | "failed-before-send",
) {
  return RECORD_DELIVERY_OUTCOME_TOOL.run(
    CLAUDE,
    {
      root: delivery.root,
      demandId: delivery.demandId,
      idempotencyKey: `checkout-missing-outcome-${minute}`,
      deliveryId: delivery.prepared.delivery.deliveryId,
      claimDigest: delivery.prepared.permit.fence.claimDigest,
      attempt: { status: attempt },
      readback: { status: attempt === "sent" ? "pending" : "unavailable" },
      observedAt: at(minute),
    },
    clockAt(minute),
  );
}

/**
 * 照步骤重开、换绑、准备（`from` 之后的那几步）：close 与 mark 是宿主的事；launch 在同名分支上重新建检出，新进程里
 * 的新会话开始；换绑带新检出的 git 原文。返回新的投递，并证明它的落地只由新会话的记录说明。`afterStep` 在每一步
 * 之后被叫到（1.4.12 E3c 的截断用例在那里再判断一次）。
 */
export async function relaunchAndPrepare(
  delivery: PodDelivery,
  inspected: Awaited<ReturnType<typeof inspectAt>>,
  steps: readonly string[],
  minute: number,
  afterStep: (step: string) => Promise<void> = async () => {},
) {
  if (inspected.binding.status !== "registered") throw new Error("Expected a binding.");
  let second: PrepareDeliveryResult | null = null;
  let checkout: ReturnType<typeof addFeatureCheckout> | null = null;
  for (const step of steps) {
    if (step === "helper:launch") {
      checkout = addFeatureCheckout(delivery.workspace);
      delivery.cwd = checkout.checkout;
      await sessionStart(delivery, S2, minute);
    } else if (step === "registration:replace") {
      if (checkout === null) throw new Error("replace before launch");
      const replaced = await WINDOW_BINDING_TOOL.run(
        CLAUDE,
        {
          root: delivery.root,
          operation: "replace",
          windowId: delivery.windowId,
          observation: {
            handle: { kind: "claude-session", value: S2 },
            launchIntentDigest: inspected.launchIntent.intentDigest,
            observedAt: at(minute),
            ...locatorOf(delivery.transport, S2, "92"),
            worktree: { porcelain: checkout.porcelain, commonDir: checkout.commonDir },
          },
          expectedBindingId: inspected.binding.bindingId,
          expectedBindingDigest: inspected.binding.bindingDigest,
        },
        clockAt(minute),
      );
      if (replaced.kind !== "WakeflowWindowBindingMutation") throw new Error("Expected replace.");
      equal(replaced.disposition, "replaced");
    } else if (step === "tool:wakeflow_prepare_delivery") {
      second = await PREPARE_DELIVERY_TOOL.run(
        CLAUDE,
        {
          root: delivery.root,
          demandId: delivery.demandId,
          idempotencyKey: "checkout-missing-prepare-2",
          targetTaskId: delivery.targetTaskId,
          authored: DELIVERY_AUTHORED,
          language: "en",
        },
        clockAt(minute + 1),
      );
    } else {
      ok(
        [
          "helper:close",
          "helper:mark",
          "host-tool:set_session_permission_mode",
          "host-tool:set_session_effort",
          "host-tool:set_session_title",
        ].includes(step),
        step,
      );
    }
    await afterStep(step);
  }
  if (second === null) throw new Error("The steps did not end in a prepare.");
  equal(second.status, "committed");
  notEqual(second.delivery.deliveryId, delivery.prepared.delivery.deliveryId);
  await writeJudgmentRecord(delivery.workspace, {
    hostId: "claude-code",
    event: "user-prompt-submit",
    sessionId: S2,
    cwd: delivery.cwd,
    at: at(minute + 2),
    prompt: second.permit.prompt,
  });
  const accepted = await RECORD_DELIVERY_OUTCOME_TOOL.run(
    CLAUDE,
    {
      root: delivery.root,
      demandId: delivery.demandId,
      idempotencyKey: "checkout-missing-outcome-final",
      deliveryId: second.delivery.deliveryId,
      claimDigest: second.permit.fence.claimDigest,
      attempt: { status: "sent" },
      readback: { status: "pending" },
      observedAt: at(minute + 3),
    },
    clockAt(minute + 3),
  );
  equal(accepted.outcome.disposition, "accepted");
}

export const WITHDRAW_ROUTE = [[WINDOW_LAUNCH, "controller", "wakeflow_record_delivery_outcome"]];
export const LAUNCH_ROUTE = [[WINDOW_LAUNCH, "controller", "wakeflow_register_window_binding"]];
export const ASK_ROUTE = [[WINDOW_LAUNCH, "user", null]];

/**
 * 请使用者那一站之后，使用者同意关掉窗口，而关掉之后没有记录到来（这里的观察器不带宿主的项目目录变量，删掉的检出里
 * 写不出记录；真实宿主上来不来是现场的事）：记录说不出窗口不在，status 仍是请使用者那一站，要带一份新的观察
 * inspect。观察说窗格没了（桌面：这个窗口那一行归档了）：检出没了恢复不了，判为不在场而不能恢复，先放掉认领，再照
 * 步骤重开、换绑、准备。用 `minute` 到 `minute + 6`。
 */
export async function closeReleaseAndRelaunch(
  delivery: PodDelivery,
  asked: Awaited<ReturnType<typeof stopAt>>,
  minute: number,
) {
  const recordsOnly = await stopAt(delivery, minute);
  deepEqual(recordsOnly.judgment, asked.judgment);
  deepEqual(recordsOnly.routes, asked.routes);
  const liveness = closedLiveness(delivery);
  const closed = await WINDOW_BINDING_TOOL.run(
    CLAUDE,
    { root: delivery.root, operation: "inspect", windowId: delivery.windowId, liveness },
    clockAt(minute + 1),
  );
  if (closed.kind !== "WakeflowWindowBindingInspection") throw new Error("Expected inspect.");
  deepEqual(
    [closed.judgment.condition, closed.judgment.action, closed.judgment.reason],
    ["absent-not-resumable", "release-claim-and-launch", null],
  );
  const steps = closed.judgment.steps.map(briefOf);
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
    clockAt(minute + 2),
  );
  if (released.kind !== "WakeflowWindowBindingMutation") throw new Error("Expected release.");
  equal(released.disposition, "claim-released");
  await relaunchAndPrepare(delivery, closed, steps.slice(1), minute + 3);
}

/** 关掉之后这个窗口的观察：tmux 的窗格清单里没有它；桌面上 `get_session` 报它归档了（1.4.12 E3c）。 */
export function closedLiveness(delivery: Pick<PodDelivery, "transport" | "windowId">) {
  return delivery.transport === "desktop"
    ? {
        kind: "desktop-sessions",
        source: "session-list",
        windowId: delivery.windowId,
        sessions: [
          { sessionId: S1, desktopSessionId: `local_${S1}`, status: "idle", archived: true },
        ],
      }
    : { kind: "tmux-panes", windowId: delivery.windowId, panes: [] };
}

/** 检出删掉之前、窗口还在时的观察：桌面上 `get_session` 报这个窗口那一行在、没有归档（1.4.12 E3c）。 */
export function openDesktopLiveness(delivery: Pick<PodDelivery, "windowId">) {
  return {
    kind: "desktop-sessions",
    source: "session-list",
    windowId: delivery.windowId,
    sessions: [{ sessionId: S1, desktopSessionId: `local_${S1}`, status: "idle" }],
  };
}
