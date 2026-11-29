import { deepEqual, rejects } from "node:assert/strict";
import { mkdirSync, mkdtempSync, realpathSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { type TestContext, test } from "node:test";

import { MAINTAIN_WORKSPACE_TOOL } from "../../../src/capabilities/workspace/tool.js";
import { RootedDirectory } from "../../../src/foundation/filesystem/rooted-directory.js";
import { claudeCodeWorkspaceHostResourceProfile } from "../../../src/hosts/claude-code/wakeflow-workspace-host-resource-profile.js";
import { codexMaintenanceCapability } from "../../../src/hosts/codex/codex-maintenance-capability.js";
import { codexWorkspaceHostResourceProfile } from "../../../src/hosts/codex/wakeflow-workspace-host-resource-profile.js";
import { isWakeflowError } from "../../../src/kernel/error.js";
import { previewWakeflowMaintenanceExecution } from "../../../src/workspace/maintenance/wakeflow-maintenance-execution-preview.js";
import { WakeflowMaintenanceGateError } from "../../../src/workspace/maintenance/wakeflow-maintenance-gate.js";
import { WakeflowStaticMaterializationPreviewError } from "../../../src/workspace/maintenance/wakeflow-static-materialization-preview-contract.js";
import { createMinimalWakeflowFreshConfigSelection } from "../../configuration/wakeflow-fresh-config-selection.fixture.js";
import { useDisposableDurability } from "../../support/disposable-durability.js";
import { runGit } from "../../support/git-fixture.js";
import { CODEX_TEST_HOST_RUNTIME, withCurrentHost } from "../../support/host-runtimes.js";

useDisposableDurability();

/**
 * 级别 2（能力）：维护预览的出口（L23，1.4.5 批 6b）。
 *
 * 聚合预览不再把共享预览的失败一律包成 `shared-preview`，而是原样穿出（第一个用例用一次真实的共享预览
 * 失败钉住）；预览的出口按类回答：根的问题是 `root-invalid/root-scope`，读失败是 `io-failure/inspection`，门
 * 挡着是可重试的 `concurrency-conflict/maintenance-gate`，其余（`input`、`profile`）是固定的
 * `precondition-failed/shared-preview`；内层原因只进 `causeReason`。此前共享预览的这四种失败的公开信封都是
 * `precondition-failed/shared-preview`、路径 `$request`、`causeReason` 为 `shared-preview`。
 *
 * 出口的映射用例里，这些失败在真实工作区里难以按需造出（真实的根与读的问题在预览里大多成为阻塞项），所以由
 * 本宿主的维护能力在 fresh-initialize 预览里抛出它们：宿主贡献在共享预览之后、同一个出口之内，抛出的错误与
 * 共享预览原样穿出的错误走同一条映射。
 */

function emptyRepository(t: TestContext): string {
  const base = realpathSync(mkdtempSync(path.join(os.tmpdir(), "wakeflow-preview-exits-")));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const root = path.join(base, "Workspace");
  mkdirSync(root);
  runGit(root, "init", "--quiet");
  return root;
}

/** 本宿主的维护能力在规划宿主贡献时抛出 `failure`；其余与测试宿主相同。 */
function hostFailingWith(failure: Error) {
  const maintenance = CODEX_TEST_HOST_RUNTIME.current.maintenance;
  return withCurrentHost(CODEX_TEST_HOST_RUNTIME, {
    maintenance: Object.freeze({
      ...maintenance,
      capability: Object.freeze({
        ...maintenance.capability,
        planContribution: async () => {
          throw failure;
        },
      }),
    }),
  });
}

async function previewEnvelope(root: string, failure: Error) {
  const selection = createMinimalWakeflowFreshConfigSelection();
  (selection.storage as Record<string, unknown>).ledgerRoot = "Ledger";
  try {
    await MAINTAIN_WORKSPACE_TOOL.run(hostFailingWith(failure), {
      root,
      action: "fresh-initialize",
      mode: "preview",
      request: { selection },
    });
  } catch (error: unknown) {
    if (isWakeflowError(error)) return error.toPublicDetails();
    throw error;
  }
  throw new Error("Expected the preview to be refused.");
}

test("共享预览的失败原样穿出聚合预览，不再包成 shared-preview（detach-repository 缺期望配置是共享预览的 input）", async (t) => {
  const root = emptyRepository(t);
  const selection = createMinimalWakeflowFreshConfigSelection();
  (selection.storage as Record<string, unknown>).ledgerRoot = "Ledger";
  const fresh = { root, action: "fresh-initialize", request: { selection } } as const;
  const preview = await MAINTAIN_WORKSPACE_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
    ...fresh,
    mode: "preview",
  });
  if (preview.mode !== "preview" || preview.planDigest === null) {
    throw new Error("Expected a ready fresh plan.");
  }
  await MAINTAIN_WORKSPACE_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
    ...fresh,
    mode: "apply",
    planDigest: preview.planDigest,
  });
  const rooted = await RootedDirectory.open(root);
  t.after(() => rooted.close());
  await rejects(
    previewWakeflowMaintenanceExecution(
      rooted,
      Object.freeze({
        action: "detach-repository" as const,
        desiredConfig: null,
        currentHostProfile: codexWorkspaceHostResourceProfile,
        hostProfiles: Object.freeze([
          codexWorkspaceHostResourceProfile,
          claudeCodeWorkspaceHostResourceProfile,
        ]),
      }),
      codexMaintenanceCapability,
    ),
    (error: unknown) =>
      error instanceof WakeflowStaticMaterializationPreviewError &&
      error.reason === "input" &&
      error.path === "$request.desiredConfig",
  );
});

test("预览里根的问题是 root-invalid/root-scope，读失败是 io-failure/inspection，内层原因只在 causeReason", async (t) => {
  const root = emptyRepository(t);
  deepEqual(
    await previewEnvelope(
      root,
      new WakeflowStaticMaterializationPreviewError("root-scope", "$root"),
    ),
    {
      code: "root-invalid",
      reason: "root-scope",
      path: "$request.root",
      retryable: false,
      causeReason: "root-scope",
    },
  );
  deepEqual(
    await previewEnvelope(
      root,
      new WakeflowStaticMaterializationPreviewError("inspection", "$coreLayout"),
    ),
    {
      code: "io-failure",
      reason: "inspection",
      path: "$request.root",
      retryable: false,
      causeReason: "inspection",
    },
  );
});

test("预览里门挡着是可重试的 concurrency-conflict/maintenance-gate，与事务表的 gate 一行相同", async (t) => {
  const root = emptyRepository(t);
  deepEqual(await previewEnvelope(root, new WakeflowMaintenanceGateError("busy", "$gate")), {
    code: "concurrency-conflict",
    reason: "maintenance-gate",
    path: "$request.root",
    retryable: true,
    causeReason: "busy",
  });
});

test("共享预览余下的失败（input、profile）是固定的 precondition-failed/shared-preview，不再透出内层原因", async (t) => {
  const root = emptyRepository(t);
  for (const reason of ["input", "profile"] as const) {
    deepEqual(
      await previewEnvelope(
        root,
        new WakeflowStaticMaterializationPreviewError(reason, "$request"),
      ),
      {
        code: "precondition-failed",
        reason: "shared-preview",
        path: "$request",
        retryable: false,
        causeReason: reason,
      },
      reason,
    );
  }
});
