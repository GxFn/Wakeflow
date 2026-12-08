import { deepEqual, equal, notEqual, rejects } from "node:assert/strict";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { test } from "node:test";

import {
  PREPARE_DELIVERY_TOOL,
  REARM_DELIVERY_TOOL,
  RECORD_DELIVERY_OUTCOME_TOOL,
} from "../../../src/capabilities/delivery/tool.js";
import { WINDOW_BINDING_TOOL } from "../../../src/capabilities/endpoint/tool.js";
import { STATUS_TOOL } from "../../../src/capabilities/observation/tool.js";
import { parseWakeflowConfig } from "../../../src/configuration/wakeflow-config.js";
import type { PortableResourcePath } from "../../../src/foundation/filesystem/portable-resource-path.js";
import { parseUtcInstant, type UtcInstant } from "../../../src/foundation/time/utc-instant.js";
import { computeDeliveryPromptDigest } from "../../../src/governance/delivery/delivery-envelope.js";
import {
  CLAUDE_CODE_DESKTOP_ASSET_CONTENT,
  CLAUDE_CODE_DESKTOP_ASSET_FILE_NAME,
  CLAUDE_CODE_DESKTOP_ASSET_REF,
} from "../../../src/hosts/claude-code/claude-code-desktop-asset.js";
import { CLAUDE_CODE_HOST } from "../../../src/hosts/claude-code/claude-code-host.js";
import {
  CLAUDE_CODE_STATUSLINE_ASSET_CONTENT,
  CLAUDE_CODE_STATUSLINE_ASSET_REF,
} from "../../../src/hosts/claude-code/claude-code-statusline-asset.js";
import {
  CLAUDE_CODE_TMUX_ASSET_CONTENT,
  CLAUDE_CODE_TMUX_ASSET_FILE_NAME,
  CLAUDE_CODE_TMUX_ASSET_REF,
} from "../../../src/hosts/claude-code/claude-code-tmux-asset.js";
import { renderClaudeCodeWindowLaunchValues } from "../../../src/hosts/claude-code/claude-code-window-launch-instructions.js";
import { claudeCodeWorkspaceHostResourceProfile } from "../../../src/hosts/claude-code/wakeflow-workspace-host-resource-profile.js";
import { isWakeflowError } from "../../../src/kernel/error.js";
import { workClaimRef } from "../../../src/kernel/layout.js";
import { countPromptCharacters } from "../../../src/kernel/prompt-digest.js";
import type { WakeflowHostRuntime } from "../../../src/workspace/host/wakeflow-host.js";
import { compileWakeflowWindowLaunchIntents } from "../../../src/workspace/window-runtime/wakeflow-window-launch-intent.js";
import { publishFreshWakeflowWindowRuntime } from "../../../src/workspace/window-runtime/wakeflow-window-runtime-fresh-publication.js";
import { createMinimalWakeflowConfig } from "../../configuration/wakeflow-config.fixture.js";
import { DELIVERY_AUTHORED } from "../../governance/delivery/delivery-workspace.fixture.js";
import {
  cleanupTargetTaskPlanningWorkspaceFixture,
  createTargetTaskPlanningWorkspaceFixture,
  planFixtureTargetTask,
  type TargetTaskPlanningWorkspaceFixture,
} from "../../governance/tasking/target-task-planning-service.fixture.js";
import { observeClaudeHook } from "../../support/claude-hook-observer.js";
import { useDisposableDurability } from "../../support/disposable-durability.js";
import {
  CLAUDE_CODE_TEST_HOST_RUNTIME,
  withCurrentHost,
  withCurrentTransport,
} from "../../support/host-runtimes.js";
import {
  writeObservedHookRecord,
  writeUnproducibleHookRecord,
} from "../../support/observed-hook-record.js";
import { DISPOSABLE_WORKSPACE_DURABILITY } from "../../support/prepared-workspace.js";

useDisposableDurability();

/**
 * delivery 切片的宿主资产前置（第 2 级，能力；能力卡 6 §6.2 F1，open-items W16）：Claude 宿主值的每种
 * 传输带已发布资产的期望，许可一经签发 Controller 就会免提示运行窗口传输助手，所以每一条"发出许可"
 * 的路径——新 prepare、prepare 的同键重放、rearm 换代、rearm 的同键重放——都在取得路由之后、追加或
 * 取声明之前核对状态栏资产与助手的字节；漂移即 `host-asset-drift[:<companion>]`，字节恢复后同一路径
 * 照常签发。结局记录不发出许可，不受资产状态影响。期望按配置的传输选出（ADR-0025 D6）：只有助手的期望
 * （桌面传输）不核对状态栏。Codex 没有资产面（它的传输条目 `assets` 为 null），
 * service.test.ts 里的 Codex 路径在没有任何资产的树上通过，就是它不受此前置约束的证明。
 *
 * 同一个前置的第二条（open-items L37，1.4.11）：记录说投递窗口换成了一段 Wakeflow 没有绑定的对话（绑定会话的开始记录
 * 带着宿主进程号，同一个进程之后以 `resume` 开始了一个没有绑定、还没结束的会话）时，新 prepare、同键重放与 rearm
 * 都拒绝为 `window-session-switched`、不取声明，details 点名窗口、路线与下一步归使用者；那段对话结束、或窗口换回
 * 绑定的会话之后照常签发；记录说不出（开始记录没有进程号）时不拒绝。带 Demand 的 status 的 `next` 仍是 Demand 的那一步，
 * 归使用者的路线留在 `nextActions` 里。换对话的那几条起止记录都经真实的 hook 观察器写下（1.4.11 整版评审 M1：没有绑定
 * 的会话的结束记录此前根本不写，手写的记录让规则在测试里活着、在宿主上是死的）。
 *
 * 同一份 Claude 投递夹具也覆盖落地时的权限模式（open-items X4，使用者 2026-12-01）：目标会话的 user-prompt-submit
 * 记录报告的模式与选出 profile 要求的启动模式不同，处置仍 accepted，结果的 `next` 不带任何关于模式的阻塞，同键重放
 * 也一样；status 的窗口 `session` 照实报 mismatch，不为它出动作。
 */

/**
 * 与 Claude Code 组合根一致的宿主运行时：两种传输各带自己的资产期望（F1；ADR-0025 D1、D6），切片按工作区
 * 配置解析出一种——夹具配置没有声明传输，解析出的是 tmux 的那种（状态栏资产、它的设置条目与 tmux 助手，
 * §13.117 D4），许可签发前核对它的字节。
 */
const CLAUDE_DELIVERY_HOST = CLAUDE_CODE_TEST_HOST_RUNTIME;

/**
 * 解析出的期望只有助手、没有状态栏的运行时（桌面传输的资产形状，ADR-0025 D6）。共享代码只读解析出的传输
 * 条目、不认识键的含义，所以这里把夹具配置解析出的缺省（tmux）条目的资产换成桌面传输的期望；配置按
 * `windowTransport` 选传输的路径由观察与维护的测试（workspace-observation、maintain-workspace-window-transport）
 * 覆盖。
 */
const CLAUDE_HELPER_ONLY_DELIVERY_HOST = withCurrentTransport(
  CLAUDE_CODE_TEST_HOST_RUNTIME,
  "tmux",
  {
    assets: CLAUDE_CODE_HOST.transports.desktop.assets,
  },
);

/**
 * 只读本宿主的观察运行时，带启动取值渲染器：status 能把会话报告的权限模式与启动要求的模式对照（X4）。没有
 * 对端宿主，本宿主的条目不带资产期望（只看会话事实）。
 */
const CLAUDE_STATUS_HOST: Readonly<WakeflowHostRuntime> = Object.freeze({
  ...withCurrentHost(
    withCurrentTransport(CLAUDE_CODE_TEST_HOST_RUNTIME, "tmux", { assets: null }),
    { renderLaunchValues: renderClaudeCodeWindowLaunchValues },
  ),
  peers: Object.freeze([]),
});

const CLAUDE_SESSION_ID = "c1a0dec0-de00-4000-8000-0000000000c1";
const CLAUDE_BINDING_UUID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const CLAUDE_TMUX = Object.freeze({
  socketName: null,
  sessionName: "wakeflow",
  windowId: "@5",
  paneId: "%11",
});
const SESSION_STARTED_AT = parseUtcInstant("2026-08-29T12:03:00.000Z");
const BINDING_REGISTERED_AT = parseUtcInstant("2026-08-29T12:04:00.000Z");
const PREPARED_AT = parseUtcInstant("2026-08-29T12:05:00.000Z");
const OUTCOME_AT = parseUtcInstant("2026-08-29T12:06:00.000Z");
const REARMED_AT = parseUtcInstant("2026-08-29T12:07:00.000Z");
/** 换对话的那几条记录（L37）：绑定会话所在的宿主进程，与在它里面 `/resume` 进来的会话。 */
const HOST_PROCESS = 9001;
const OTHER_SESSION_ID = "c2a0dec0-de00-4000-8000-0000000000c2";
const LATER_SESSION_ID = "c3a0dec0-de00-4000-8000-0000000000c3";

interface ClaudeDeliveryFixture extends TargetTaskPlanningWorkspaceFixture {
  readonly demandId: string;
  readonly targetTaskId: string;
  readonly windowId: string;
}

/**
 * Claude 宿主的投递夹具：在规划基线副本上规划一个实现目标，只发布 Claude 的窗口运行时（Fresh 发布要求
 * hosts 根只含本宿主，所以不能叠在 Codex 的投递基线上），再按 tmux 坐标为产品窗口登记 Claude 绑定。
 * `coverAllCriteria`：包锚全部验收条目，路线里没有规划缺口——断言落地之后 `next` 是结果导入的那一条用它（只锚
 * ac-1 时缺口列在导入之后、目标还开着时不被选中，`next` 同样是导入，1.4.12 批 N1）。
 */
async function createClaudeDeliveryFixture(
  options: Readonly<{ coverAllCriteria?: boolean }> = {},
): Promise<Readonly<ClaudeDeliveryFixture>> {
  const planning = await createTargetTaskPlanningWorkspaceFixture(options);
  try {
    const planned = await planFixtureTargetTask(planning);
    if (planned.targetTask.workType !== "implementation") {
      throw new Error("Expected an implementation target fixture.");
    }
    mkdirSync(path.join(planning.workspacePath, ".wakeflow-local", "runtime"), {
      recursive: true,
      mode: 0o700,
    });
    const config = parseWakeflowConfig(createMinimalWakeflowConfig());
    await publishFreshWakeflowWindowRuntime(
      planning.workspaceRoot,
      config,
      claudeCodeWorkspaceHostResourceProfile,
      { recoveringFreshPublication: false },
    );
    await registerClaudeRoute(planning, config, planned.targetTask.windowId);
    return Object.freeze({
      ...planning,
      demandId: planning.request.demandId,
      targetTaskId: planned.targetTask.targetTaskId,
      windowId: planned.targetTask.windowId,
    });
  } catch (error: unknown) {
    await cleanupTargetTaskPlanningWorkspaceFixture(planning);
    throw error;
  }
}

/** 为产品窗口登记 Claude 绑定：先落一条本窗口根的 session-start 记录，再带 tmux 坐标注册。 */
async function registerClaudeRoute(
  fixture: Readonly<TargetTaskPlanningWorkspaceFixture>,
  config: ReturnType<typeof parseWakeflowConfig>,
  windowId: string,
): Promise<void> {
  const intent = compileWakeflowWindowLaunchIntents(
    config,
    claudeCodeWorkspaceHostResourceProfile,
  ).intents.find((entry) => entry.windowId === windowId);
  if (intent === undefined) throw new Error("Expected the Claude launch intent of the window.");
  await writeObservedHookRecord(fixture.workspaceRoot, {
    hostId: "claude-code",
    event: "session-start",
    sessionId: CLAUDE_SESSION_ID,
    cwd: path.resolve(fixture.workspacePath, intent.root.configuredPlacement),
    at: SESSION_STARTED_AT,
  });
  const registration = await WINDOW_BINDING_TOOL.run(
    CLAUDE_DELIVERY_HOST,
    {
      root: fixture.workspacePath,
      operation: "register",
      windowId: intent.windowId,
      observation: {
        handle: { kind: "claude-session", value: CLAUDE_SESSION_ID },
        launchIntentDigest: intent.intentDigest,
        observedAt: "2026-08-29T12:03:30.000Z",
        tmux: CLAUDE_TMUX,
      },
    },
    {
      uuidFactory: () => CLAUDE_BINDING_UUID,
      clock: () => BINDING_REGISTERED_AT,
      durability: DISPOSABLE_WORKSPACE_DURABILITY,
    },
  );
  if (registration.kind !== "WakeflowWindowBindingMutation" || registration.binding === null) {
    throw new Error("Expected a registered Claude Binding fixture.");
  }
}

function workspaceFile(
  fixture: Readonly<{ readonly workspacePath: string }>,
  ref: PortableResourcePath,
): string {
  return path.join(fixture.workspacePath, ...`${ref}`.split("/"));
}

/** 按维护事务的落点与模式写两份资产的精确字节（目录 0700、文件 0600）。 */
function materializeClaudeAssets(fixture: Readonly<ClaudeDeliveryFixture>): void {
  const statusline = workspaceFile(fixture, CLAUDE_CODE_STATUSLINE_ASSET_REF);
  mkdirSync(path.dirname(statusline), { recursive: true, mode: 0o700 });
  writeFileSync(statusline, CLAUDE_CODE_STATUSLINE_ASSET_CONTENT, { mode: 0o600 });
  writeFileSync(
    workspaceFile(fixture, CLAUDE_CODE_TMUX_ASSET_REF),
    CLAUDE_CODE_TMUX_ASSET_CONTENT,
    {
      mode: 0o600,
    },
  );
}

/** 改一个字节（多一个换行）；模式不变，只有摘要变。 */
function drift(file: string, content: string): void {
  writeFileSync(file, `${content}\n`);
}

function restore(file: string, content: string): void {
  writeFileSync(file, content);
}

function rejectedByHostAsset(blocker: string, requestPath: string) {
  return (error: unknown) =>
    isWakeflowError(error) &&
    error.code === "precondition-failed" &&
    error.reason === blocker.split(":")[0] &&
    error.path === requestPath &&
    error.details?.blocker === blocker;
}

function claimPath(fixture: Readonly<ClaudeDeliveryFixture>): string {
  return path.join(fixture.workspacePath, ...workClaimRef(fixture.windowId).split("/"));
}

async function prepare(
  fixture: Readonly<ClaudeDeliveryFixture>,
  host: Readonly<WakeflowHostRuntime> = CLAUDE_DELIVERY_HOST,
) {
  return PREPARE_DELIVERY_TOOL.run(
    host,
    {
      root: fixture.workspacePath,
      demandId: fixture.demandId,
      idempotencyKey: "claude-prepare-1",
      expectedStreamRevision: 2,
      targetTaskId: fixture.targetTaskId,
      authored: DELIVERY_AUTHORED,
      language: "en",
    },
    { durability: DISPOSABLE_WORKSPACE_DURABILITY, clock: () => PREPARED_AT },
  );
}

async function recordRejected(
  fixture: Readonly<ClaudeDeliveryFixture>,
  deliveryId: string,
  claimDigest: string,
  expectedStreamRevision: number,
) {
  return RECORD_DELIVERY_OUTCOME_TOOL.run(
    CLAUDE_DELIVERY_HOST,
    {
      root: fixture.workspacePath,
      demandId: fixture.demandId,
      idempotencyKey: "claude-outcome-1",
      expectedStreamRevision,
      deliveryId,
      claimDigest,
      attempt: { status: "failed-before-send", failure: { code: "pane-dead", summary: null } },
      readback: { status: "unavailable" },
      observedAt: OUTCOME_AT,
    },
    { durability: DISPOSABLE_WORKSPACE_DURABILITY, clock: () => OUTCOME_AT },
  );
}

async function rearm(
  fixture: Readonly<ClaudeDeliveryFixture>,
  deliveryId: string,
  expectedStreamRevision: number,
) {
  return REARM_DELIVERY_TOOL.run(
    CLAUDE_DELIVERY_HOST,
    {
      root: fixture.workspacePath,
      demandId: fixture.demandId,
      idempotencyKey: "claude-rearm-2",
      expectedStreamRevision,
      deliveryId,
    },
    { durability: DISPOSABLE_WORKSPACE_DURABILITY, clock: () => REARMED_AT },
  );
}

test("Claude 宿主：助手资产漂移后，新 prepare、同键重放、rearm 与 rearm 重放都不交出许可；字节恢复后同一路径照常签发（W16）", async () => {
  const fixture = await createClaudeDeliveryFixture();
  try {
    materializeClaudeAssets(fixture);
    const statusline = workspaceFile(fixture, CLAUDE_CODE_STATUSLINE_ASSET_REF);
    const helper = workspaceFile(fixture, CLAUDE_CODE_TMUX_ASSET_REF);
    const helperDrift = `host-asset-drift:${CLAUDE_CODE_TMUX_ASSET_FILE_NAME}`;

    // 已有前置：新 prepare 先核对状态栏资产，再按声明顺序核对伴随的助手。
    drift(statusline, CLAUDE_CODE_STATUSLINE_ASSET_CONTENT);
    await rejects(
      prepare(fixture),
      rejectedByHostAsset("host-asset-drift", "$request.targetTaskId"),
    );
    restore(statusline, CLAUDE_CODE_STATUSLINE_ASSET_CONTENT);
    drift(helper, CLAUDE_CODE_TMUX_ASSET_CONTENT);
    await rejects(prepare(fixture), rejectedByHostAsset(helperDrift, "$request.targetTaskId"));
    equal(existsSync(claimPath(fixture)), false, "a rejected prepare must not take a claim");
    restore(helper, CLAUDE_CODE_TMUX_ASSET_CONTENT);
    const prepared = await prepare(fixture);
    equal(prepared.status, "committed");
    equal(prepared.permit.hostAction.hostId, "claude-code");
    equal(prepared.delivery.phase, "delivery-prepared");
    equal(existsSync(claimPath(fixture)), true);

    // W16：同键重放也是一次发出许可——漂移后同样拒绝，恢复后仍是同一围栏的幂等回执。
    drift(helper, CLAUDE_CODE_TMUX_ASSET_CONTENT);
    await rejects(prepare(fixture), rejectedByHostAsset(helperDrift, "$request.targetTaskId"));
    restore(helper, CLAUDE_CODE_TMUX_ASSET_CONTENT);
    const replayed = await prepare(fixture);
    equal(replayed.status, "idempotent");
    equal(replayed.permit.fence.claimDigest, prepared.permit.fence.claimDigest);

    // 结局记录不发出许可：资产漂移时照常记录 rejected-before-send 并释放声明。
    drift(helper, CLAUDE_CODE_TMUX_ASSET_CONTENT);
    const rejected = await recordRejected(
      fixture,
      prepared.delivery.deliveryId,
      prepared.permit.fence.claimDigest,
      prepared.event.streamRevision,
    );
    equal(rejected.outcome.disposition, "rejected-before-send");
    equal(rejected.target.phase, "host-effect-rejected");
    equal(existsSync(claimPath(fixture)), false);

    // W16：rearm 在取声明之前核对——漂移时不换代、不取声明、不追加事件；恢复后同一请求签发第二代。
    await rejects(
      rearm(fixture, prepared.delivery.deliveryId, rejected.event.streamRevision),
      rejectedByHostAsset(helperDrift, "$request.deliveryId"),
    );
    equal(existsSync(claimPath(fixture)), false, "a rejected rearm must not take a claim");
    restore(helper, CLAUDE_CODE_TMUX_ASSET_CONTENT);
    const rearmed = await rearm(
      fixture,
      prepared.delivery.deliveryId,
      rejected.event.streamRevision,
    );
    equal(rearmed.status, "rearmed");
    equal(rearmed.rearm.generation, 2);
    equal(rearmed.delivery.phase, "delivery-prepared");
    equal(rearmed.event.streamRevision, rejected.event.streamRevision + 1);
    const fence = rearmed.permit.fence;
    if (fence === null) throw new Error("Expected a target rearm fence.");
    equal(existsSync(claimPath(fixture)), true);

    // W16：rearm 的同键重放同样先核对；恢复后是同一围栏的幂等回执。
    drift(helper, CLAUDE_CODE_TMUX_ASSET_CONTENT);
    await rejects(
      rearm(fixture, prepared.delivery.deliveryId, rejected.event.streamRevision),
      rejectedByHostAsset(helperDrift, "$request.deliveryId"),
    );
    restore(helper, CLAUDE_CODE_TMUX_ASSET_CONTENT);
    const replayedRearm = await rearm(
      fixture,
      prepared.delivery.deliveryId,
      rejected.event.streamRevision,
    );
    equal(replayedRearm.status, "idempotent");
    equal(replayedRearm.rearm.generation, 2);
    equal(replayedRearm.permit.fence?.claimDigest, fence.claimDigest);
  } finally {
    await cleanupTargetTaskPlanningWorkspaceFixture(fixture);
  }
});

test("窗口在签发之后被换代（V5 L07 DF1，1.4.11）：prepare 与 rearm 的同键重放都拒绝为 binding-changed，不把旧那一代的许可交给新会话；换一个键重新准备给出指向当前绑定的新信封", async () => {
  const fixture = await createClaudeDeliveryFixture();
  try {
    materializeClaudeAssets(fixture);
    const options = (at: UtcInstant) => ({
      durability: DISPOSABLE_WORKSPACE_DURABILITY,
      clock: () => at,
    });
    const rejectBeforeSend = (
      idempotencyKey: string,
      deliveryId: string,
      claimDigest: string,
      expectedStreamRevision: number,
    ) =>
      RECORD_DELIVERY_OUTCOME_TOOL.run(
        CLAUDE_DELIVERY_HOST,
        {
          root: fixture.workspacePath,
          demandId: fixture.demandId,
          idempotencyKey,
          expectedStreamRevision,
          deliveryId,
          claimDigest,
          attempt: { status: "failed-before-send", failure: { code: "pane-dead", summary: null } },
          readback: { status: "unavailable" },
          observedAt: OUTCOME_AT,
        },
        options(OUTCOME_AT),
      );
    const prepared = await prepare(fixture);
    equal(prepared.status, "committed");
    const first = await recordRejected(
      fixture,
      prepared.delivery.deliveryId,
      prepared.permit.fence.claimDigest,
      prepared.event.streamRevision,
    );
    const rearmed = await rearm(fixture, prepared.delivery.deliveryId, first.event.streamRevision);
    equal(rearmed.status, "rearmed");
    const fence = rearmed.permit.fence;
    if (fence === null) throw new Error("Expected a target rearm fence.");
    const second = await rejectBeforeSend(
      "claude-outcome-2",
      prepared.delivery.deliveryId,
      fence.claimDigest,
      rearmed.event.streamRevision,
    );
    equal(existsSync(claimPath(fixture)), false);

    // 窗口没了，按判断重开：新会话的开始记录，再 replace（新的绑定代际）。
    const inspected = await WINDOW_BINDING_TOOL.run(CLAUDE_DELIVERY_HOST, {
      root: fixture.workspacePath,
      operation: "inspect",
      windowId: fixture.windowId,
    });
    if (
      inspected.kind !== "WakeflowWindowBindingInspection" ||
      inspected.binding.status !== "registered"
    ) {
      throw new Error("Expected a registered binding.");
    }
    const intent = compileWakeflowWindowLaunchIntents(
      parseWakeflowConfig(createMinimalWakeflowConfig()),
      claudeCodeWorkspaceHostResourceProfile,
    ).intents.find((entry) => entry.windowId === fixture.windowId);
    if (intent === undefined) throw new Error("Expected the launch intent.");
    await writeObservedHookRecord(fixture.workspaceRoot, {
      hostId: "claude-code",
      event: "session-start",
      sessionId: LATER_SESSION_ID,
      cwd: path.resolve(fixture.workspacePath, intent.root.configuredPlacement),
      at: REARMED_AT,
    });
    const replaced = await WINDOW_BINDING_TOOL.run(
      CLAUDE_DELIVERY_HOST,
      {
        root: fixture.workspacePath,
        operation: "replace",
        windowId: fixture.windowId,
        observation: {
          handle: { kind: "claude-session", value: LATER_SESSION_ID },
          launchIntentDigest: intent.intentDigest,
          observedAt: "2026-08-29T12:07:30.000Z",
          tmux: { ...CLAUDE_TMUX, windowId: "@6", paneId: "%12" },
        },
        expectedBindingId: inspected.binding.bindingId,
        expectedBindingDigest: inspected.binding.bindingDigest,
      },
      { durability: DISPOSABLE_WORKSPACE_DURABILITY, clock: () => REARMED_AT },
    );
    if (replaced.kind !== "WakeflowWindowBindingMutation" || replaced.binding === null) {
      throw new Error("Expected a replaced binding.");
    }

    // 同键重放：此前交回旧信封、却以新绑定为落点的许可。
    const bindingChanged = (requestPath: string) => (error: unknown) =>
      isWakeflowError(error) &&
      error.code === "precondition-failed" &&
      error.reason === "binding-changed" &&
      error.path === requestPath;
    await rejects(prepare(fixture), bindingChanged("$request.targetTaskId"));
    await rejects(
      rearm(fixture, prepared.delivery.deliveryId, first.event.streamRevision),
      bindingChanged("$request.deliveryId"),
    );
    equal(existsSync(claimPath(fixture)), false, "a refused replay must not take a claim");

    const fresh = await PREPARE_DELIVERY_TOOL.run(
      CLAUDE_DELIVERY_HOST,
      {
        root: fixture.workspacePath,
        demandId: fixture.demandId,
        idempotencyKey: "claude-prepare-2",
        expectedStreamRevision: second.event.streamRevision,
        targetTaskId: fixture.targetTaskId,
        authored: DELIVERY_AUTHORED,
        language: "en",
      },
      options(REARMED_AT),
    );
    equal(fresh.status, "committed");
    notEqual(fresh.delivery.deliveryId, prepared.delivery.deliveryId);
    equal(fresh.permit.hostAction.bindingId, replaced.binding.bindingId);
  } finally {
    await cleanupTargetTaskPlanningWorkspaceFixture(fixture);
  }
});

test("只有助手的资产期望（桌面传输的形状，ADR-0025 D6）：许可前只核对助手字节——状态栏资产、它的设置条目与 tmux 助手都不在场也照常签发；助手缺失或漂移即拒绝且不取声明", async () => {
  const fixture = await createClaudeDeliveryFixture();
  try {
    const helper = workspaceFile(fixture, CLAUDE_CODE_DESKTOP_ASSET_REF);
    const helperOnly = CLAUDE_HELPER_ONLY_DELIVERY_HOST;
    await rejects(
      prepare(fixture, helperOnly),
      rejectedByHostAsset(
        `host-asset-missing:${CLAUDE_CODE_DESKTOP_ASSET_FILE_NAME}`,
        "$request.targetTaskId",
      ),
    );
    equal(existsSync(claimPath(fixture)), false, "a rejected prepare must not take a claim");
    mkdirSync(path.dirname(helper), { recursive: true, mode: 0o700 });
    writeFileSync(helper, `${CLAUDE_CODE_DESKTOP_ASSET_CONTENT}\n`, { mode: 0o600 });
    await rejects(
      prepare(fixture, helperOnly),
      rejectedByHostAsset(
        `host-asset-drift:${CLAUDE_CODE_DESKTOP_ASSET_FILE_NAME}`,
        "$request.targetTaskId",
      ),
    );
    restore(helper, CLAUDE_CODE_DESKTOP_ASSET_CONTENT);
    for (const ref of [CLAUDE_CODE_STATUSLINE_ASSET_REF, CLAUDE_CODE_TMUX_ASSET_REF]) {
      equal(existsSync(workspaceFile(fixture, ref)), false, ref);
    }
    const prepared = await prepare(fixture, helperOnly);
    equal(prepared.status, "committed");
    equal(prepared.permit.hostAction.hostId, "claude-code");
    equal(existsSync(claimPath(fixture)), true);
  } finally {
    await cleanupTargetTaskPlanningWorkspaceFixture(fixture);
  }
});

test("许可的 hostAction 带传输与接收窗口的桌面会话 id（open-items X29）：tmux 传输没有 id；传输端口从接收窗口当前绑定代际的定位记录给出 id 时原样给出，重发的许可相同", async () => {
  const fixture = await createClaudeDeliveryFixture();
  try {
    materializeClaudeAssets(fixture);
    const desktopSessionId = "local_0f0f0f0f-0f0f-4f0f-8f0f-0f0f0f0f0f0f";
    const asked: string[] = [];
    const tmuxPort = CLAUDE_CODE_HOST.transports.tmux.port;
    const withReader = withCurrentTransport(CLAUDE_DELIVERY_HOST, "tmux", {
      port: Object.freeze({
        ...tmuxPort,
        sessionIdOf: (locator: Parameters<typeof tmuxPort.sessionIdOf>[0]) => {
          asked.push(locator.windowId);
          return locator.windowId === fixture.windowId ? desktopSessionId : null;
        },
      }),
    });
    const prepared = await prepare(fixture, withReader);
    equal(prepared.permit.hostAction.transport, "tmux-session");
    equal(prepared.permit.hostAction.desktopSessionId, desktopSessionId);
    equal(asked.includes(fixture.windowId), true, "the recipient window's locator was read");
    // tmux 传输自己的端口（定位是 pane 坐标，没有会话 id）：同键重放，id 为 null，其余不变。
    const replayed = await prepare(fixture);
    equal(replayed.status, "idempotent");
    equal(replayed.permit.hostAction.transport, "tmux-session");
    equal(replayed.permit.hostAction.desktopSessionId, null);
    equal(replayed.permit.hostAction.handleDigest, prepared.permit.hostAction.handleDigest);
  } finally {
    await cleanupTargetTaskPlanningWorkspaceFixture(fixture);
  }
});

test("落地记录报告的模式与选出 profile 要求的不同：处置仍 accepted，next 与模式相同时一样、不带任何关于模式的阻塞，同键重放也一样；status 的窗口 session 照实报 mismatch，nextActions 不为它出动作（使用者 2026-12-01）", async () => {
  const fixture = await createClaudeDeliveryFixture({ coverAllCriteria: true });
  try {
    materializeClaudeAssets(fixture);
    const prepared = await prepare(fixture);
    const landed = await writeUnproducibleHookRecord(
      fixture.workspaceRoot,
      {
        hostId: "claude-code",
        event: "user-prompt-submit",
        sessionId: CLAUDE_SESSION_ID,
        cwd: fixture.workspacePath,
        recordedAt: parseUtcInstant("2026-08-29T12:05:30.000Z"),
        promptDigest: computeDeliveryPromptDigest(prepared.permit.prompt),
        permissionMode: "default",
      },
      "a landing record from an observer before promptCharacters existed: the outcome carries recordCharacters null",
    );
    const record = () =>
      RECORD_DELIVERY_OUTCOME_TOOL.run(
        CLAUDE_DELIVERY_HOST,
        {
          root: fixture.workspacePath,
          demandId: fixture.demandId,
          idempotencyKey: "claude-outcome-landed",
          expectedStreamRevision: prepared.event.streamRevision,
          deliveryId: prepared.delivery.deliveryId,
          claimDigest: prepared.permit.fence.claimDigest,
          attempt: { status: "sent" },
          readback: { status: "pending" },
          observedAt: OUTCOME_AT,
        },
        { durability: DISPOSABLE_WORKSPACE_DURABILITY, clock: () => OUTCOME_AT },
      );
    const accepted = await record();
    equal(accepted.status, "recorded");
    equal(accepted.outcome.disposition, "accepted");
    equal(accepted.outcome.evidenceKind, "hook-record");
    equal(accepted.outcome.hookRecordId, landed.record.recordId);
    // 摘要相符的落地：许可的字符数照给；这条记录没带字符数（早于该字段的记录也是这样），那一边为 null。
    deepEqual(JSON.parse(JSON.stringify(accepted.outcome.landing)), {
      permitCharacters: countPromptCharacters(prepared.permit.prompt),
      recordCharacters: null,
    });
    equal(accepted.target.phase, "host-effect-accepted");
    // 模式只是记录：next 是落地之后那一步本来的样子，没有阻塞项。
    deepEqual(
      { ...accepted.next, subject: undefined },
      {
        frontier: "implementation-target-result-import",
        owner: "target",
        suggestedTool: "wakeflow_import_target_result",
        blockers: [],
        subject: undefined,
      },
    );
    const replayed = await record();
    equal(replayed.status, "idempotent");
    equal(replayed.outcome.outcomeDigest, accepted.outcome.outcomeDigest);
    deepEqual(
      JSON.parse(JSON.stringify(replayed.outcome.landing)),
      JSON.parse(JSON.stringify(accepted.outcome.landing)),
      "the replay rereads the same record for the counts too",
    );
    deepEqual(replayed.next.blockers, [], "the replay carries no mode blocker either");

    // status 照实报这个事实：窗口的会话事实并排给出两个模式，不加比较的结论；nextActions 不为它出动作。
    const status = await STATUS_TOOL.run(
      CLAUDE_STATUS_HOST,
      { root: fixture.workspacePath },
      { durability: DISPOSABLE_WORKSPACE_DURABILITY, clock: () => OUTCOME_AT },
    );
    const window = status.windows.find((entry) => entry.windowId === fixture.windowId);
    deepEqual(JSON.parse(JSON.stringify(window?.session?.permissionMode ?? null)), {
      configured: "auto",
      observed: "default",
    });
    deepEqual(
      status.nextActions.filter(
        (action) =>
          action.reason === "permission-mode-mismatch" || action.subject === fixture.windowId,
      ),
      [],
    );
  } finally {
    await cleanupTargetTaskPlanningWorkspaceFixture(fixture);
  }
});

/**
 * 一次会话起止（L37），经真实的 hook 观察器写下（1.4.11 整版评审 M1）：喂宿主的 SessionStart / SessionEnd 输入，
 * 写不写由观察器决定——换进来的会话没有绑定，它的结束也照写。缺省是在那个进程里 `/resume` 进来的开始。
 */
async function sessionBoundary(
  fixture: Readonly<ClaudeDeliveryFixture>,
  input: Readonly<{
    event: "session-start" | "session-end";
    sessionId: string;
    at: string;
    startSource?: string;
    endReason?: string;
  }>,
): Promise<void> {
  const observed = await observeClaudeHook({
    event: input.event === "session-start" ? "SessionStart" : "SessionEnd",
    sessionId: input.sessionId,
    cwd: fixture.workspacePath,
    at: input.at,
    hostProcessId: HOST_PROCESS,
    ...(input.event === "session-start"
      ? { source: input.startSource ?? "resume" }
      : { reason: input.endReason ?? "prompt_input_exit" }),
  });
  deepEqual(
    observed.written.map((entry) => entry.workspaceRoot),
    [realpathSync(fixture.workspacePath)],
    `the observer wrote the ${input.event} of ${input.sessionId}`,
  );
}

function rejectedAsSwitched(fixture: Readonly<ClaudeDeliveryFixture>, requestPath: string) {
  return (error: unknown) =>
    isWakeflowError(error) &&
    error.code === "precondition-failed" &&
    error.reason === "window-session-switched" &&
    error.path === requestPath &&
    error.details?.windowId === fixture.windowId &&
    error.details?.route === "window-session-switched" &&
    error.details?.nextOwner === "user";
}

test("窗口换成了别的对话（L37，1.4.11）：记录说得出时新 prepare、同键重放与 rearm 都拒绝为 window-session-switched、不取声明；那段对话结束或换回绑定的会话之后照常签发；带 Demand 的 status 的 next 仍是 Demand 的那一步，归使用者的路线在 nextActions 里", async () => {
  const fixture = await createClaudeDeliveryFixture();
  try {
    materializeClaudeAssets(fixture);
    // 绑定的会话在宿主进程 9001 里开始；使用者随后在同一个窗口里 `/resume` 了另一段对话。
    await sessionBoundary(fixture, {
      event: "session-start",
      sessionId: CLAUDE_SESSION_ID,
      at: "2026-08-29T12:03:10.000Z",
      startSource: "startup",
    });
    await sessionBoundary(fixture, {
      event: "session-start",
      sessionId: OTHER_SESSION_ID,
      at: "2026-08-29T12:04:30.000Z",
    });
    await rejects(prepare(fixture), rejectedAsSwitched(fixture, "$request.targetTaskId"));
    equal(existsSync(claimPath(fixture)), false, "a refused prepare must not take a claim");

    // 带 Demand 的 status：next 是 Demand 自己的那一步，归使用者的路线照样列在 nextActions 里。
    const status = await STATUS_TOOL.run(
      CLAUDE_STATUS_HOST,
      { root: fixture.workspacePath, demandId: fixture.demandId },
      { durability: DISPOSABLE_WORKSPACE_DURABILITY, clock: () => PREPARED_AT },
    );
    deepEqual(
      [status.next.frontier, status.next.owner],
      ["implementation-delivery-planning", "controller"],
    );
    deepEqual(
      status.nextActions
        .filter((action) => action.subject === fixture.windowId)
        .map((action) => [action.owner, action.tool, action.reason]),
      [["user", null, "window-session-switched"]],
    );

    // 那段对话结束了（使用者退出了它）：进程没有在跑它，不再拒绝。
    await sessionBoundary(fixture, {
      event: "session-end",
      sessionId: OTHER_SESSION_ID,
      at: "2026-08-29T12:04:50.000Z",
    });
    const prepared = await prepare(fixture);
    equal(prepared.status, "committed");
    equal(existsSync(claimPath(fixture)), true);

    // 又换进来一段：同键重放也是一次发出许可，同样拒绝。
    await sessionBoundary(fixture, {
      event: "session-start",
      sessionId: LATER_SESSION_ID,
      at: "2026-08-29T12:05:10.000Z",
    });
    await rejects(prepare(fixture), rejectedAsSwitched(fixture, "$request.targetTaskId"));

    // 结局记录不发出许可：照常记录 rejected-before-send 并释放声明；rearm 换代拒绝、不取声明。
    const rejected = await recordRejected(
      fixture,
      prepared.delivery.deliveryId,
      prepared.permit.fence.claimDigest,
      prepared.event.streamRevision,
    );
    equal(rejected.outcome.disposition, "rejected-before-send");
    await rejects(
      rearm(fixture, prepared.delivery.deliveryId, rejected.event.streamRevision),
      rejectedAsSwitched(fixture, "$request.deliveryId"),
    );
    equal(existsSync(claimPath(fixture)), false, "a refused rearm must not take a claim");

    // 使用者把窗口换回绑定的会话：同一个 rearm 照常签发第二代。
    await sessionBoundary(fixture, {
      event: "session-start",
      sessionId: CLAUDE_SESSION_ID,
      at: "2026-08-29T12:06:30.000Z",
    });
    const rearmed = await rearm(
      fixture,
      prepared.delivery.deliveryId,
      rejected.event.streamRevision,
    );
    equal(rearmed.status, "rearmed");
    equal(rearmed.rearm.generation, 2);

    // 又换进来一段：rearm 的同键重放也是一次发出许可，同样拒绝；换回去之后是同一围栏的幂等回执。
    await sessionBoundary(fixture, {
      event: "session-start",
      sessionId: "c4a0dec0-de00-4000-8000-0000000000c4",
      at: "2026-08-29T12:07:30.000Z",
    });
    await rejects(
      rearm(fixture, prepared.delivery.deliveryId, rejected.event.streamRevision),
      rejectedAsSwitched(fixture, "$request.deliveryId"),
    );
    await sessionBoundary(fixture, {
      event: "session-start",
      sessionId: CLAUDE_SESSION_ID,
      at: "2026-08-29T12:08:00.000Z",
    });
    const replayedRearm = await rearm(
      fixture,
      prepared.delivery.deliveryId,
      rejected.event.streamRevision,
    );
    equal(replayedRearm.status, "idempotent");
    equal(replayedRearm.permit.fence?.claimDigest, rearmed.permit.fence?.claimDigest);
  } finally {
    await cleanupTargetTaskPlanningWorkspaceFixture(fixture);
  }
});

test("记录说不出窗口换没换对话（绑定会话的开始记录没有宿主进程号，1.4.7 之前的观察器写的；L37）：prepare 不拒绝，status 也没有归使用者的路线", async () => {
  const fixture = await createClaudeDeliveryFixture();
  try {
    materializeClaudeAssets(fixture);
    // 夹具登记时那条开始记录不带进程号；同一个窗口里换进来的会话即使带着进程号，也连不到绑定的会话。
    await sessionBoundary(fixture, {
      event: "session-start",
      sessionId: OTHER_SESSION_ID,
      at: "2026-08-29T12:04:30.000Z",
    });
    const prepared = await prepare(fixture);
    equal(prepared.status, "committed");
    const status = await STATUS_TOOL.run(
      CLAUDE_STATUS_HOST,
      { root: fixture.workspacePath },
      { durability: DISPOSABLE_WORKSPACE_DURABILITY, clock: () => PREPARED_AT },
    );
    equal(
      status.nextActions.some((action) => action.reason === "window-session-switched"),
      false,
    );
  } finally {
    await cleanupTargetTaskPlanningWorkspaceFixture(fixture);
  }
});

test("`/resume` 之后又在换进来的那段对话里 `/clear`（评审 2 第 1 条）：仍是换了对话，prepare 拒绝；记录说不出时——一条读不出的开始记录、记录的位置上是目录、hook 目录读不了——prepare 照常签发、同键重放照常交回，既不拒绝也不失败（L37）", async () => {
  const fixture = await createClaudeDeliveryFixture();
  const hooksRoot = path.join(
    fixture.workspacePath,
    ".wakeflow-local/runtime/hosts/claude-code/observations/hooks",
  );
  try {
    materializeClaudeAssets(fixture);
    await sessionBoundary(fixture, {
      event: "session-start",
      sessionId: CLAUDE_SESSION_ID,
      at: "2026-08-29T12:03:10.000Z",
      startSource: "startup",
    });
    // `/resume B`，然后在 B 里 `/clear` 得到 C：进程跑的是 C，C 的清空链往回走到 B 就到头，走不到绑定的会话。
    await sessionBoundary(fixture, {
      event: "session-start",
      sessionId: OTHER_SESSION_ID,
      at: "2026-08-29T12:04:10.000Z",
    });
    await sessionBoundary(fixture, {
      event: "session-end",
      sessionId: OTHER_SESSION_ID,
      at: "2026-08-29T12:04:20.000Z",
      endReason: "clear",
    });
    await sessionBoundary(fixture, {
      event: "session-start",
      sessionId: LATER_SESSION_ID,
      at: "2026-08-29T12:04:20.100Z",
      startSource: "clear",
    });
    await rejects(prepare(fixture), rejectedAsSwitched(fixture, "$request.targetTaskId"));

    // 一条读不出的开始记录（别的进程里的一个会话）：开始记录读不全，说不出，照常签发。
    const unreadable = await writeObservedHookRecord(fixture.workspaceRoot, {
      hostId: "claude-code",
      event: "session-start",
      sessionId: "c5a0dec0-de00-4000-8000-0000000000c5",
      cwd: fixture.workspacePath,
      at: "2026-08-29T12:04:40.000Z",
      startSource: "startup",
      hostProcessId: HOST_PROCESS + 1,
    });
    const unreadableName = readdirSync(hooksRoot, { recursive: true, encoding: "utf8" }).find(
      (name) => name.endsWith(`-${unreadable.record.recordId}.json`),
    );
    if (unreadableName === undefined) throw new Error("Expected the observer's record file.");
    const unreadablePath = path.join(hooksRoot, unreadableName);
    const intact = readFileSync(unreadablePath, "utf8");
    writeFileSync(unreadablePath, "{");
    const prepared = await prepare(fixture);
    equal(prepared.status, "committed");
    writeFileSync(unreadablePath, intact);
    await rejects(prepare(fixture), rejectedAsSwitched(fixture, "$request.targetTaskId"));

    // 记录的位置上是一个目录：同样说不出。
    rmSync(unreadablePath);
    mkdirSync(unreadablePath);
    equal((await prepare(fixture)).status, "idempotent");
    rmSync(unreadablePath, { recursive: true });
    writeFileSync(unreadablePath, intact, { mode: 0o600 });
    await rejects(prepare(fixture), rejectedAsSwitched(fixture, "$request.targetTaskId"));

    // hook 目录读不了：同样说不出。
    chmodSync(hooksRoot, 0o000);
    try {
      equal((await prepare(fixture)).status, "idempotent");
    } finally {
      chmodSync(hooksRoot, 0o700);
    }
  } finally {
    await cleanupTargetTaskPlanningWorkspaceFixture(fixture);
  }
});
