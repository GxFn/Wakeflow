import { mkdirSync, realpathSync } from "node:fs";
import path from "node:path";

import type { PrepareDeliveryResult } from "../../../src/capabilities/delivery/contract.js";
import { PREPARE_DELIVERY_TOOL } from "../../../src/capabilities/delivery/tool.js";
import { WINDOW_BINDING_TOOL } from "../../../src/capabilities/endpoint/tool.js";
import { parseWakeflowConfig } from "../../../src/configuration/wakeflow-config.js";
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
  type TargetTaskPlanningWorkspaceFixture,
} from "../../governance/tasking/target-task-planning-service.fixture.js";
import { observeClaudeHook } from "../../support/claude-hook-observer.js";
import {
  CLAUDE_CODE_TEST_HOST_RUNTIME,
  withCurrentHost,
  withCurrentTransport,
} from "../../support/host-runtimes.js";
import { DISPOSABLE_WORKSPACE_DURABILITY } from "../../support/prepared-workspace.js";

/**
 * 夹具（级别 2 的端点测试用）：Claude Code 的一个产品窗口，按传输经公共工具走到一份签发了的投递——规划目标、发布
 * 窗口运行时、inspect 取启动意图、会话开始（经真实的观察器写下记录）、登记、准备投递。时刻按分钟取
 * `2026-08-29T12:MM`，准备在第 4 分钟；落地与结局由测试自己走。
 */

export type ClaudeTransport = "tmux" | "desktop";

export const OLD_SESSION = "d1d1d1d1-0000-4000-8000-0000000000d1";
export const NEW_SESSION = "d2d2d2d2-0000-4000-8000-0000000000d2";
export const OLD_PROCESS = 9301;
export const NEW_PROCESS = 9302;
const TMUX_OLD = Object.freeze({
  socketName: null,
  sessionName: "wakeflow",
  windowId: "@7",
  paneId: "%17",
});
export const TMUX_NEW = Object.freeze({
  socketName: null,
  sessionName: "wakeflow",
  windowId: "@8",
  paneId: "%18",
});

function claudeRuntimeOf(transport: ClaudeTransport): Readonly<WakeflowHostRuntime> {
  return withCurrentTransport(
    withCurrentHost(CLAUDE_CODE_TEST_HOST_RUNTIME, { defaultTransport: transport }),
    transport,
    { assets: null },
  );
}

export function locatorOf(
  transport: ClaudeTransport,
  session: string,
  pane: Readonly<Record<string, string | null>>,
) {
  return transport === "desktop" ? { desktop: { sessionId: `local_${session}` } } : { tmux: pane };
}

export function at(minute: number): string {
  return `2026-08-29T12:${String(minute).padStart(2, "0")}:00.000Z`;
}

export function clockAt(minute: number) {
  return { durability: DISPOSABLE_WORKSPACE_DURABILITY, clock: () => parseUtcInstant(at(minute)) };
}

/** 一个步骤的简写：`registration:release-claim`、`helper:launch`、`tool:wakeflow_prepare_delivery`……。 */
export function briefOf(step: unknown): string {
  const fields = step as Readonly<Record<string, unknown>>;
  const name = fields.operation ?? fields.command ?? fields.tool ?? fields.reason;
  return `${String(fields.kind)}:${String(name)}`;
}

export interface ClaudeWindowDelivery {
  readonly fixture: TargetTaskPlanningWorkspaceFixture;
  readonly runtime: Readonly<WakeflowHostRuntime>;
  readonly root: string;
  readonly demandId: string;
  readonly targetTaskId: string;
  readonly windowId: string;
  readonly cwd: string;
  readonly prepared: PrepareDeliveryResult;
}

/** `beforePrepare`：登记之后、准备之前在工作区上做的事（例如会话先结束）；它收到会话的工作目录。 */
export async function prepareClaudeWindowDelivery(
  transport: ClaudeTransport,
  beforePrepare: (cwd: string) => Promise<void> = async () => {},
): Promise<ClaudeWindowDelivery> {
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
    const runtime = claudeRuntimeOf(transport);
    const root = fixture.workspacePath;
    const windowId = planned.targetTask.windowId;
    const fresh = await WINDOW_BINDING_TOOL.run(
      runtime,
      { root, operation: "inspect", windowId },
      clockAt(1),
    );
    if (fresh.kind !== "WakeflowWindowBindingInspection") throw new Error("Expected inspect.");
    const cwd = realpathSync(path.resolve(root, fresh.launchIntent.root.configuredPlacement));
    await observeClaudeHook({
      event: "SessionStart",
      sessionId: OLD_SESSION,
      cwd,
      at: at(2),
      hostProcessId: OLD_PROCESS,
      source: "startup",
    });
    await WINDOW_BINDING_TOOL.run(
      runtime,
      {
        root,
        operation: "register",
        windowId,
        observation: {
          handle: { kind: "claude-session", value: OLD_SESSION },
          launchIntentDigest: fresh.launchIntent.intentDigest,
          observedAt: at(2),
          ...locatorOf(transport, OLD_SESSION, TMUX_OLD),
        },
      },
      clockAt(3),
    );
    await beforePrepare(cwd);
    const prepared = await PREPARE_DELIVERY_TOOL.run(
      runtime,
      {
        root,
        demandId: fixture.request.demandId,
        idempotencyKey: "claude-window-prepare-1",
        targetTaskId: planned.targetTask.targetTaskId,
        authored: DELIVERY_AUTHORED,
        language: "en",
      },
      clockAt(4),
    );
    return {
      fixture,
      runtime,
      root,
      demandId: fixture.request.demandId,
      targetTaskId: planned.targetTask.targetTaskId,
      windowId,
      cwd,
      prepared,
    };
  } catch (error: unknown) {
    await cleanupTargetTaskPlanningWorkspaceFixture(fixture);
    throw error;
  }
}

export async function cleanupClaudeWindowDelivery(
  delivery: Readonly<ClaudeWindowDelivery>,
): Promise<void> {
  await cleanupTargetTaskPlanningWorkspaceFixture(delivery.fixture);
}
