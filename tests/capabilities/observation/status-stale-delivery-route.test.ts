import { deepEqual, equal } from "node:assert/strict";
import { mkdirSync, realpathSync } from "node:fs";
import path from "node:path";
import { test, type TestContext } from "node:test";

import {
  PREPARE_DELIVERY_TOOL,
  RECORD_DELIVERY_OUTCOME_TOOL,
} from "../../../src/capabilities/delivery/tool.js";
import { WINDOW_BINDING_TOOL } from "../../../src/capabilities/endpoint/tool.js";
import { STATUS_TOOL, VERIFY_TOOL } from "../../../src/capabilities/observation/tool.js";
import { parseWakeflowConfig } from "../../../src/configuration/wakeflow-config.js";
import { parseSha256Digest, type Sha256Digest } from "../../../src/foundation/crypto/sha256.js";
import { RootedDirectory } from "../../../src/foundation/filesystem/rooted-directory.js";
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
  CODEX_TEST_HOST_RUNTIME,
  withCurrentHost,
  withCurrentTransport,
} from "../../support/host-runtimes.js";
import { DISPOSABLE_WORKSPACE_DURABILITY } from "../../support/prepared-workspace.js";

useDisposableDurability();

/**
 * 级别 2（能力）：版本旧了而手里有已落地的活的窗口在 status 里的路线（1.4.12 批 E3d，H48）。与
 * `tests/capabilities/endpoint/inspect-stale-delivery.test.ts` 同一个走法：窗口在旧制品下启动并登记，投递经投递工具签发、
 * 落地记录经真实的 hook 观察器写下、结局记为 accepted，之后安装的制品换了。status 为这种窗口读投递事实，路线跟随判断的
 * 动作（`windowActionRoute`），与 inspect 给的相同：桌面会话请使用者（`stale-window-resume`，归使用者、不点名工具），
 * tmux 由 Controller 就地恢复（此前就有这条路线）。走进：更新之前与落地之前都没有这条路线（桌面上手里没有已落地的活时
 * 那一行不成立）。走出：会话在已安装的制品下重新开始（使用者恢复它；观察器写下开始记录），路线不再出现。
 */

const OLDER = parseSha256Digest(`sha256:${"c".repeat(64)}`);
const INSTALLED = parseSha256Digest(`sha256:${"d".repeat(64)}`);
const SESSION_ID = "c5a0dec0-de00-4000-8000-0000000000d6";
const OPTIONS = { durability: DISPOSABLE_WORKSPACE_DURABILITY };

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
      version: artifact === INSTALLED ? "1.4.12" : "1.4.11",
      manifestDigest: artifact,
      readCurrentManifestDigest: (): Sha256Digest => artifact,
      assertUnchanged: () => {},
    }),
  });
}

const at = (time: string) => ({
  ...OPTIONS,
  clock: () => parseUtcInstant(`2026-08-29T${time}.000Z`),
});

interface Walk {
  readonly beforeUpdate: readonly unknown[];
  readonly beforeLanding: readonly unknown[];
  readonly landed: readonly unknown[];
  readonly inspected: readonly unknown[];
  readonly restored: readonly unknown[];
}

async function walk(
  t: TestContext,
  transport: "tmux" | "desktop",
  locator: Readonly<Record<string, unknown>>,
): Promise<Walk> {
  const fixture = await createTargetTaskPlanningWorkspaceFixture();
  try {
    const planned = await planFixtureTargetTask(fixture);
    mkdirSync(path.join(fixture.workspacePath, ".wakeflow-local", "runtime"), {
      recursive: true,
      mode: 0o700,
    });
    await publishFreshWakeflowWindowRuntime(
      fixture.workspaceRoot,
      parseWakeflowConfig(createMinimalWakeflowConfig()),
      claudeCodeWorkspaceHostResourceProfile,
      { recoveringFreshPublication: false },
    );
    const before = runtimeOf(transport, OLDER);
    const after = runtimeOf(transport, INSTALLED);
    const root = fixture.workspacePath;
    const windowId = planned.targetTask.windowId;
    /** status 给这个窗口的路线：[前沿, 归谁, 工具]。 */
    const routes = async (runtime: Readonly<WakeflowHostRuntime>, time: string) => {
      const status = await STATUS_TOOL.run(runtime, { root }, at(time));
      return status.nextActions
        .filter((action) => action.subject === windowId)
        .map((action) => [action.reason, action.owner, action.tool]);
    };
    const fresh = await WINDOW_BINDING_TOOL.run(
      before,
      { root, operation: "inspect", windowId },
      at("12:02:00"),
    );
    if (fresh.kind !== "WakeflowWindowBindingInspection") throw new Error("Expected inspect.");
    const intent = fresh.launchIntent;
    const cwd = realpathSync(path.resolve(root, intent.root.configuredPlacement));

    // 窗口在旧制品下启动并登记。
    await observeClaudeHook({
      event: "SessionStart",
      sessionId: SESSION_ID,
      cwd,
      at: "2026-08-29T12:03:00.000Z",
      hostProcessId: 9106,
      source: "startup",
      artifactManifestDigest: OLDER,
      artifactVersion: "1.4.11",
    });
    const registered = await WINDOW_BINDING_TOOL.run(
      before,
      {
        root,
        operation: "register",
        windowId,
        observation: {
          handle: { kind: "claude-session", value: SESSION_ID },
          launchIntentDigest: intent.intentDigest,
          observedAt: "2026-08-29T12:03:30.000Z",
          ...locator,
        },
      },
      at("12:04:00"),
    );
    equal(registered.kind, "WakeflowWindowBindingMutation");

    const prepared = await PREPARE_DELIVERY_TOOL.run(
      before,
      {
        root,
        demandId: fixture.request.demandId,
        idempotencyKey: "stale-route-prepare-1",
        expectedStreamRevision: 2,
        targetTaskId: planned.targetTask.targetTaskId,
        authored: DELIVERY_AUTHORED,
        language: "en",
      },
      at("12:05:00"),
    );
    // 活动 Demand 本身开一次根，只有版本旧了才为认领的投递多开一次。
    const opened = t.mock.method(RootedDirectory, "open");
    const demandOpens = () =>
      opened.mock.calls.filter((call) => call.arguments[1] === "$demandRoot").length;
    const beforeUpdate = await routes(before, "12:05:10");
    equal(demandOpens(), 1);
    opened.mock.resetCalls();
    // 制品已经换了、投递还没落地：手里有认领，没有已落地的活。
    const beforeLanding = await routes(after, "12:05:20");
    equal(demandOpens(), 2);
    opened.mock.restore();
    await observeClaudeHook({
      event: "UserPromptSubmit",
      sessionId: SESSION_ID,
      cwd,
      at: "2026-08-29T12:05:30.000Z",
      hostProcessId: 9106,
      prompt: prepared.permit.prompt,
    });
    const recorded = await RECORD_DELIVERY_OUTCOME_TOOL.run(
      before,
      {
        root,
        demandId: fixture.request.demandId,
        idempotencyKey: "stale-route-outcome-1",
        expectedStreamRevision: prepared.event.streamRevision,
        deliveryId: prepared.delivery.deliveryId,
        claimDigest: prepared.permit.fence.claimDigest,
        attempt: { status: "sent" },
        readback: { status: "pending" },
        observedAt: "2026-08-29T12:06:00.000Z",
      },
      at("12:06:00"),
    );
    equal(recorded.outcome.disposition, "accepted");

    const landed = await routes(after, "12:10:00");
    if (transport === "tmux") {
      // 同一绑定在对端没有传输事实，仍由重启集合给出 Controller 的恢复路线。
      const peer = { ...CODEX_TEST_HOST_RUNTIME, artifact: after.artifact };
      deepEqual(await routes(peer, "12:10:00"), landed);
      for (const runtime of [after, peer]) {
        const verified = await VERIFY_TOOL.run(runtime, { root }, at("12:10:00"));
        const gate = verified.gates.find((entry) => entry.name === "runtime-artifact");
        deepEqual([gate?.status, gate?.code], ["fail", "windows-stale:1"]);
      }
    }
    const inspection = await WINDOW_BINDING_TOOL.run(
      after,
      { root, operation: "inspect", windowId },
      at("12:10:00"),
    );
    if (inspection.kind !== "WakeflowWindowBindingInspection") throw new Error("Expected inspect.");

    // 走出：会话在已安装的制品下重新开始（桌面上是使用者恢复它，tmux 上是助手原地重启）。
    await observeClaudeHook({
      event: "SessionStart",
      sessionId: SESSION_ID,
      cwd,
      at: "2026-08-29T12:11:00.000Z",
      hostProcessId: 9107,
      source: "resume",
      artifactManifestDigest: INSTALLED,
      artifactVersion: "1.4.12",
    });
    const restored = await routes(after, "12:12:00");
    return {
      beforeUpdate,
      beforeLanding,
      landed,
      inspected: [inspection.judgment.condition, inspection.judgment.action],
      restored,
    };
  } finally {
    await cleanupTargetTaskPlanningWorkspaceFixture(fixture);
  }
}

test("桌面会话：版本旧了而手里有已落地的活的窗口，status 的路线请使用者（与 inspect 同一个动作）；会话换代之后路线不再出现", {
  timeout: 60_000,
}, async (t) => {
  deepEqual(await walk(t, "desktop", { desktop: { sessionId: `local_${SESSION_ID}` } }), {
    beforeUpdate: [],
    beforeLanding: [],
    landed: [["stale-window-resume", "user", null]],
    inspected: ["stale", "ask-user"],
    restored: [],
  });
});

test("tmux：本宿主与对端的 status 都交给 Controller 就地恢复，verify 都报 windows-stale", {
  timeout: 60_000,
}, async (t) => {
  deepEqual(
    await walk(t, "tmux", {
      tmux: { socketName: null, sessionName: "wakeflow", windowId: "@5", paneId: "%11" },
    }),
    {
      beforeUpdate: [],
      beforeLanding: [],
      landed: [["stale-window-resume", "controller", null]],
      inspected: ["stale", "return-to-session"],
      restored: [],
    },
  );
});
