import { deepEqual, equal } from "node:assert/strict";
import { mkdirSync, realpathSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";

import {
  PREPARE_DELIVERY_TOOL,
  RECORD_DELIVERY_OUTCOME_TOOL,
} from "../../../src/capabilities/delivery/tool.js";
import { WINDOW_BINDING_TOOL } from "../../../src/capabilities/endpoint/tool.js";
import { parseWakeflowConfig } from "../../../src/configuration/wakeflow-config.js";
import { parseSha256Digest, type Sha256Digest } from "../../../src/foundation/crypto/sha256.js";
import { parseUtcInstant } from "../../../src/foundation/time/utc-instant.js";
import { claudeCodeWorkspaceHostResourceProfile } from "../../../src/hosts/claude-code/wakeflow-workspace-host-resource-profile.js";
import type { WakeflowHostRuntime } from "../../../src/workspace/host/wakeflow-host.js";
import { publishFreshWakeflowWindowRuntime } from "../../../src/workspace/window-runtime/wakeflow-window-runtime-fresh-publication.js";
import { createMinimalWakeflowConfig } from "../../configuration/wakeflow-config.fixture.js";
import { DELIVERY_AUTHORED } from "../../governance/delivery/delivery-workspace.fixture.js";
import {
  cleanupTargetTaskPlanningWorkspaceFixture,
  createTargetTaskPlanningWorkspaceFixture,
  planFixtureTargetTask,
} from "../../governance/tasking/target-task-planning-service.fixture.js";
import { observeClaudeHook } from "../../support/claude-hook-observer.js";
import { useDisposableDurability } from "../../support/disposable-durability.js";
import {
  CLAUDE_CODE_TEST_HOST_RUNTIME,
  withCurrentHost,
  withCurrentTransport,
} from "../../support/host-runtimes.js";
import { DISPOSABLE_WORKSPACE_DURABILITY } from "../../support/prepared-workspace.js";

useDisposableDurability();

/**
 * 级别 2（能力）：插件在一次投递中途原地更新（1.4.11 第 1 项；B7a 评审 S2）。产品窗口在旧制品下启动，Controller 经
 * 投递工具签发投递（取得认领）、落地记录经真实的 hook 观察器写下、结局记为 accepted，之后安装的制品换了：窗口的
 * 会话是旧的，手里的认领有已落地、结果还没导入的投递。inspect 读这些记录（认领、落地、结果是否导入）给出动作：
 * tmux 回到原来的会话（助手原地重启并带上继续的那一句，`return-to-session`）；桌面会话不会自己换代，请使用者
 * （`ask-user`，`stale-holding-work`）。
 */

const OLDER = parseSha256Digest(`sha256:${"c".repeat(64)}`);
const INSTALLED = parseSha256Digest(`sha256:${"d".repeat(64)}`);
const SESSION_ID = "c5a0dec0-de00-4000-8000-0000000000c5";
const HOST_PROCESS = 9105;
const INSPECTED_AT = parseUtcInstant("2026-08-29T12:10:00.000Z");

/** 这种传输作缺省、不带资产期望（投递前置的资产核对由 host-assets 测试覆盖）、带给定制品身份的运行时。 */
function runtimeOf(
  transport: "tmux" | "desktop",
  artifact: Sha256Digest,
): Readonly<WakeflowHostRuntime> {
  const host = withCurrentTransport(
    withCurrentHost(CLAUDE_CODE_TEST_HOST_RUNTIME, { defaultTransport: transport }),
    transport,
    { assets: null },
  );
  return Object.freeze({
    ...host,
    artifact: Object.freeze({
      version: artifact === INSTALLED ? "1.4.11" : "1.4.10",
      manifestDigest: artifact,
      readCurrentManifestDigest: (): Sha256Digest => artifact,
      assertUnchanged: () => {},
    }),
  });
}

async function staleWindowHoldingLandedWork(
  transport: "tmux" | "desktop",
  locator: Readonly<Record<string, unknown>>,
): Promise<readonly [string, string, string | null]> {
  const fixture = await createTargetTaskPlanningWorkspaceFixture();
  try {
    const planned = await planFixtureTargetTask(fixture);
    mkdirSync(path.join(fixture.workspacePath, ".wakeflow-local", "runtime"), {
      recursive: true,
      mode: 0o700,
    });
    const config = parseWakeflowConfig(createMinimalWakeflowConfig());
    await publishFreshWakeflowWindowRuntime(
      fixture.workspaceRoot,
      config,
      claudeCodeWorkspaceHostResourceProfile,
      { recoveringFreshPublication: false },
    );
    const before = runtimeOf(transport, OLDER);
    const options = { durability: DISPOSABLE_WORKSPACE_DURABILITY };
    // 这种传输给这个窗口的启动意图（桌面与 tmux 的意图不同）。
    const windowId = planned.targetTask.windowId;
    const fresh = await WINDOW_BINDING_TOOL.run(
      before,
      { root: fixture.workspacePath, operation: "inspect", windowId },
      { ...options, clock: () => parseUtcInstant("2026-08-29T12:02:00.000Z") },
    );
    if (fresh.kind !== "WakeflowWindowBindingInspection") throw new Error("Expected inspect.");
    const intent = fresh.launchIntent;
    const cwd = realpathSync(path.resolve(fixture.workspacePath, intent.root.configuredPlacement));

    // 窗口在旧制品下启动并登记。
    const started = await observeClaudeHook({
      event: "SessionStart",
      sessionId: SESSION_ID,
      cwd,
      at: "2026-08-29T12:03:00.000Z",
      hostProcessId: HOST_PROCESS,
      source: "startup",
      artifactManifestDigest: OLDER,
      artifactVersion: "1.4.10",
    });
    equal(started.written.length, 1, "the observer wrote the session start");
    const registered = await WINDOW_BINDING_TOOL.run(
      before,
      {
        root: fixture.workspacePath,
        operation: "register",
        windowId,
        observation: {
          handle: { kind: "claude-session", value: SESSION_ID },
          launchIntentDigest: intent.intentDigest,
          observedAt: "2026-08-29T12:03:30.000Z",
          ...locator,
        },
      },
      { ...options, clock: () => parseUtcInstant("2026-08-29T12:04:00.000Z") },
    );
    equal(registered.kind, "WakeflowWindowBindingMutation");

    // 投递经投递工具签发（取得认领），落地记录经观察器写下，结局派生为 accepted。
    const prepared = await PREPARE_DELIVERY_TOOL.run(
      before,
      {
        root: fixture.workspacePath,
        demandId: fixture.request.demandId,
        idempotencyKey: "stale-prepare-1",
        expectedStreamRevision: 2,
        targetTaskId: planned.targetTask.targetTaskId,
        authored: DELIVERY_AUTHORED,
        language: "en",
      },
      { ...options, clock: () => parseUtcInstant("2026-08-29T12:05:00.000Z") },
    );
    const landed = await observeClaudeHook({
      event: "UserPromptSubmit",
      sessionId: SESSION_ID,
      cwd,
      at: "2026-08-29T12:05:30.000Z",
      hostProcessId: HOST_PROCESS,
      prompt: prepared.permit.prompt,
    });
    equal(landed.written.length, 1, "the observer wrote the landing");
    const recorded = await RECORD_DELIVERY_OUTCOME_TOOL.run(
      before,
      {
        root: fixture.workspacePath,
        demandId: fixture.request.demandId,
        idempotencyKey: "stale-outcome-1",
        expectedStreamRevision: prepared.event.streamRevision,
        deliveryId: prepared.delivery.deliveryId,
        claimDigest: prepared.permit.fence.claimDigest,
        attempt: { status: "sent" },
        readback: { status: "pending" },
        observedAt: "2026-08-29T12:06:00.000Z",
      },
      { ...options, clock: () => parseUtcInstant("2026-08-29T12:06:00.000Z") },
    );
    equal(recorded.outcome.disposition, "accepted");

    // 插件原地更新：安装的制品换了，窗口的会话还是旧的。
    const inspected = await WINDOW_BINDING_TOOL.run(
      runtimeOf(transport, INSTALLED),
      { root: fixture.workspacePath, operation: "inspect", windowId },
      { ...options, clock: () => INSPECTED_AT },
    );
    if (inspected.kind !== "WakeflowWindowBindingInspection") throw new Error("Expected inspect.");
    return [inspected.judgment.condition, inspected.judgment.action, inspected.judgment.reason];
  } finally {
    await cleanupTargetTaskPlanningWorkspaceFixture(fixture);
  }
}

test("tmux：版本旧了的窗口持有已落地、结果还没导入的投递，inspect 给出 return-to-session（助手重启时带上继续的那一句）", {
  timeout: 60_000,
}, async () => {
  deepEqual(
    await staleWindowHoldingLandedWork("tmux", {
      tmux: { socketName: null, sessionName: "wakeflow", windowId: "@5", paneId: "%11" },
    }),
    ["stale", "return-to-session", null],
  );
});

test("桌面会话：同样的窗口请使用者（stale-holding-work），Controller 自己不重启它", {
  timeout: 60_000,
}, async () => {
  deepEqual(
    await staleWindowHoldingLandedWork("desktop", {
      desktop: { sessionId: `local_${SESSION_ID}` },
    }),
    ["stale", "ask-user", "stale-holding-work"],
  );
});
