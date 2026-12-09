import path from "node:path";

import {
  CANCEL_DEMAND_TOOL,
  COMPLETE_DEMAND_TOOL,
  CONTINUE_DEMAND_TOOL,
} from "../../../src/capabilities/demand/tool.js";
import type { AcceptedDemandCompletionWorkspaceFixture } from "../../governance/lifecycle/demand-completion-service.fixture.js";
import { CODEX_TEST_HOST_RUNTIME } from "../../support/host-runtimes.js";

/**
 * 一条 Demand 收尾与续接的公共工具调用（1.4.12 批 E2a）：完成、续接、取消的预览与应用，和账本里一份归档清单的位置。
 * 两个收尾测试文件共用。
 */

export type Fixture = Readonly<AcceptedDemandCompletionWorkspaceFixture>;

const CONTINUATION = { kind: "optimization", summary: "Tighten the focused checks." } as const;

export async function complete(fixture: Fixture) {
  const completed = await COMPLETE_DEMAND_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
    root: fixture.workspacePath,
    mode: "apply",
    demandId: fixture.demandId,
  });
  if (completed.kind !== "WakeflowDemandCompletionMutation") throw new Error(completed.kind);
  return completed;
}

export async function continueDemand(fixture: Fixture) {
  const request = {
    root: fixture.workspacePath,
    demandId: fixture.demandId,
    action: "continue",
    continuation: CONTINUATION,
  } as const;
  const preview = await CONTINUE_DEMAND_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
    ...request,
    mode: "preview",
  });
  if (preview.kind !== "WakeflowDemandContinuationPreview" || preview.planDigest === null)
    throw new Error("Expected a ready continuation.");
  const continued = await CONTINUE_DEMAND_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
    ...request,
    mode: "apply",
    planDigest: preview.planDigest,
  });
  if (continued.kind !== "WakeflowDemandContinuationMutation") throw new Error(continued.kind);
  return continued;
}

function cancelRequest(fixture: Fixture) {
  return {
    root: fixture.workspacePath,
    demandId: fixture.demandId,
    reason: "The optimization is no longer wanted.",
  } as const;
}

export async function previewCancel(fixture: Fixture) {
  const preview = await CANCEL_DEMAND_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
    ...cancelRequest(fixture),
    mode: "preview",
  });
  if (preview.kind !== "WakeflowDemandCancellationPreview") throw new Error(preview.kind);
  return preview;
}

export async function cancel(fixture: Fixture) {
  const preview = await previewCancel(fixture);
  if (preview.planDigest === null) throw new Error(preview.blockers.join(","));
  const cancelled = await CANCEL_DEMAND_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
    ...cancelRequest(fixture),
    mode: "apply",
    planDigest: preview.planDigest,
  });
  if (cancelled.kind !== "WakeflowDemandCancellationMutation") throw new Error(cancelled.kind);
  return cancelled;
}

/** 一份归档在账本里的清单文件。 */
export function manifestFile(fixture: Fixture, archiveRef: string): string {
  return path.join(
    fixture.fixtureRoot,
    "wakeflow-ledger",
    ...archiveRef.split("/"),
    "manifest.json",
  );
}
