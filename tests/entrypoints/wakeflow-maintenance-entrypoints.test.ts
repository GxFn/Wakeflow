/** 2 级（能力，入口层的组合）：维护工具经两个组合根的宿主运行时登记运行（不经 MCP 客户端）的预览、应用与恢复。 */
import { deepEqual, equal, rejects } from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import { type TestContext, test } from "node:test";

import { MAINTAIN_WORKSPACE_TOOL } from "../../src/capabilities/workspace/tool.js";
import { compileWakeflowFreshConfigSelection } from "../../src/configuration/wakeflow-fresh-config-selection.js";
import { CLAUDE_CODE_HOST_RUNTIME } from "../../src/entrypoints/claude-code-wakeflow-mcp.js";
import { CODEX_HOST_RUNTIME } from "../../src/entrypoints/codex-wakeflow-mcp.js";
import { parseSha256Digest } from "../../src/foundation/crypto/sha256.js";
import { RootedDirectory } from "../../src/foundation/filesystem/rooted-directory.js";
import { CLAUDE_CODE_STATUSLINE_ASSET_REF } from "../../src/hosts/claude-code/claude-code-statusline-asset.js";
import { CLAUDE_CODE_TMUX_ASSET_REF } from "../../src/hosts/claude-code/claude-code-tmux-asset.js";
import { claudeCodeWorkspaceHostResourceProfile } from "../../src/hosts/claude-code/wakeflow-workspace-host-resource-profile.js";
import { codexMaintenanceCapability } from "../../src/hosts/codex/codex-maintenance-capability.js";
import { codexWorkspaceHostResourceProfile } from "../../src/hosts/codex/wakeflow-workspace-host-resource-profile.js";
import { isWakeflowError } from "../../src/kernel/error.js";
import { WORK_CLAIMS_ROOT_REF } from "../../src/kernel/layout.js";
import { createWakeflowMaintenanceExecutionIntent } from "../../src/workspace/maintenance/wakeflow-maintenance-execution-intent.js";
import { publishWakeflowMaintenanceExecutionIntent } from "../../src/workspace/maintenance/wakeflow-maintenance-execution-intent-store.js";
import { previewWakeflowMaintenanceExecution } from "../../src/workspace/maintenance/wakeflow-maintenance-execution-preview.js";
import { withWakeflowMaintenanceGate } from "../../src/workspace/maintenance/wakeflow-maintenance-gate.js";
import { parseWakeflowMaintenanceOperationId } from "../../src/workspace/maintenance/wakeflow-maintenance-operation-id.js";
import { createMinimalWakeflowFreshConfigSelection } from "../configuration/wakeflow-fresh-config-selection.fixture.js";
import { useDisposableDurability } from "../support/disposable-durability.js";

useDisposableDurability();

async function fixture(t: TestContext, label: string) {
  const absolutePath = realpathSync(
    mkdtempSync(path.join(os.tmpdir(), `wakeflow-public-${label}-`)),
  );
  const initialized = spawnSync("git", ["init", "--quiet"], {
    cwd: absolutePath,
    encoding: "utf8",
    shell: false,
    windowsHide: true,
  });
  if (initialized.status !== 0) throw new Error("Cannot initialize fixture Git.");
  t.after(() => rmSync(absolutePath, { recursive: true, force: true }));
  return absolutePath;
}

function selection() {
  const value = createMinimalWakeflowFreshConfigSelection();
  (value.storage as Record<string, unknown>).ledgerRoot = "Ledger";
  return value;
}

/**
 * 公共预览只公开步骤摘要（open-items K8）；要摆出一份被中断的事务，完整的执行计划从宿主的预览直接取——
 * 同一个根、同一份选择，推导出的就是公共预览背后的那一份（两处用例各自核对 `planDigest`）。
 */
async function codexFreshExecutionPlan(
  absoluteRoot: string,
  selected: ReturnType<typeof selection>,
) {
  const rooted = await RootedDirectory.open(absoluteRoot);
  try {
    return await previewWakeflowMaintenanceExecution(
      rooted,
      Object.freeze({
        action: "fresh-initialize" as const,
        desiredConfig: compileWakeflowFreshConfigSelection(selected, {
          workspaceRoot: rooted.absolutePath,
        }).config,
        currentHostProfile: codexWorkspaceHostResourceProfile,
        hostProfiles: Object.freeze([
          codexWorkspaceHostResourceProfile,
          claudeCodeWorkspaceHostResourceProfile,
        ]),
      }),
      codexMaintenanceCapability,
    );
  } finally {
    await rooted.close();
  }
}

const RECOVERY_OPERATION_ID = parseWakeflowMaintenanceOperationId(
  "maintenance_operation_11111111-1111-4111-8111-111111111111",
);

test("Codex public entrypoint completes Fresh preview/apply and a no-op reconcile", async (t) => {
  const root = await fixture(t, "codex");
  const before = readdirSync(root).sort();
  // apply 必须重发同一请求：同一 selection 才能重算出同一计划摘要。
  const selected = selection();
  const preview = await MAINTAIN_WORKSPACE_TOOL.run(CODEX_HOST_RUNTIME, {
    root,
    action: "fresh-initialize",
    mode: "preview",
    request: { selection: selected },
  });

  equal(preview.mode, "preview");
  equal(preview.hostId, "codex");
  equal(preview.status, "ready");
  equal(preview.plan !== null, true);
  equal(preview.launchIntents.length, 4);
  equal(preview.next.frontier, "workspace-maintenance-apply");
  equal(preview.next.owner, "user");
  equal(JSON.stringify(preview).includes(root), false);
  deepEqual(readdirSync(root).sort(), before);
  if (preview.planDigest === null) {
    throw new Error("Expected a ready public plan digest.");
  }

  const applied = await MAINTAIN_WORKSPACE_TOOL.run(CODEX_HOST_RUNTIME, {
    root,
    action: "fresh-initialize",
    mode: "apply",
    request: { selection: selected },
    planDigest: preview.planDigest,
  });
  equal(applied.mode, "apply");
  equal(applied.action, "fresh-initialize");
  equal(applied.status, "completed");
  equal(applied.planDigest, preview.planDigest);
  equal(applied.launchIntents.length, 4);
  equal(applied.next.frontier, "window-launch");
  equal(applied.next.suggestedTool, "wakeflow_register_window_binding");
  equal(existsSync(path.join(root, "wakeflow.config.json")), true);
  const claimRoot = path.join(root, ...WORK_CLAIMS_ROOT_REF.split("/"));
  equal(existsSync(claimRoot), true);
  equal(statSync(claimRoot).mode & 0o777, 0o700);
  equal(JSON.stringify(applied).includes(root), false);

  const reconcile = await MAINTAIN_WORKSPACE_TOOL.run(CODEX_HOST_RUNTIME, {
    root,
    action: "reconcile",
    mode: "preview",
    request: {},
  });
  equal(reconcile.mode, "preview");
  equal(reconcile.status, "ready");
  equal(reconcile.launchIntents.length, 0);
  if (reconcile.planDigest === null) {
    throw new Error("Expected a ready reconcile plan digest.");
  }
  const reconciled = await MAINTAIN_WORKSPACE_TOOL.run(CODEX_HOST_RUNTIME, {
    root,
    action: "reconcile",
    mode: "apply",
    request: {},
    planDigest: reconcile.planDigest,
  });
  equal(reconciled.mode, "apply");
  equal(reconciled.status, "no-op");
  equal(reconciled.operationId, null);
  equal(reconciled.next.frontier, null);
  equal(reconciled.next.owner, "none");
});

test("Claude entrypoint contributes settings and its plan digest is rejected by Codex", async (t) => {
  const root = await fixture(t, "claude");
  const selected = selection();
  const preview = await MAINTAIN_WORKSPACE_TOOL.run(CLAUDE_CODE_HOST_RUNTIME, {
    root,
    action: "fresh-initialize",
    mode: "preview",
    request: { selection: selected },
  });
  equal(preview.mode, "preview");
  equal(preview.hostId, "claude-code");
  if (preview.planDigest === null || preview.plan === null) {
    throw new Error("Expected a ready Claude plan.");
  }
  // 公共预览给的是步骤摘要（open-items K8）：每一步一次，宿主步以 `boundary: host-capability` 标出。
  const summary = preview.plan as {
    readonly kind: string;
    readonly steps: readonly { readonly boundary: string }[];
  };
  equal(summary.kind, "WakeflowMaintenancePlanSummary");
  deepEqual(
    Object.keys(summary).sort(),
    ["kind", "schemaVersion", "steps"],
    "the full execution plan stays in the process",
  );
  // 三条 portable settings、状态栏资产、三条本地设置条目（根与 Design、Test 面，复审 M2）、tmux 助手资产。
  equal(summary.steps.filter((step) => step.boundary === "host-capability").length, 8);
  // 首次初始化的预览此前是 31 KB（同一批步骤带了三遍）；摘要之后约 11 KB，其中三分之一是启动意图。
  equal(Buffer.byteLength(JSON.stringify(preview)) < 16_000, true, "preview result size");

  let caught: unknown;
  try {
    await MAINTAIN_WORKSPACE_TOOL.run(CODEX_HOST_RUNTIME, {
      root,
      action: "fresh-initialize",
      mode: "apply",
      request: { selection: selected },
      planDigest: preview.planDigest,
    });
  } catch (error: unknown) {
    caught = error;
  }
  equal(isWakeflowError(caught), true);
  if (isWakeflowError(caught)) {
    equal(caught.code, "precondition-failed");
    equal(caught.reason, "plan-drift");
    equal(caught.path, "$request.planDigest");
  }
  equal(existsSync(path.join(root, "wakeflow.config.json")), false);
});

test("没有步骤或只重装私有资产的 reconcile 归 Controller 自己应用；计划里还有用户文件的步骤时仍由用户确认（1.3.0 终验，用户裁决 2026-11-15；零步的一条 2026-11-25）", async (t) => {
  const root = await fixture(t, "claude-assets");
  const selected = selection();
  const fresh = await MAINTAIN_WORKSPACE_TOOL.run(CLAUDE_CODE_HOST_RUNTIME, {
    root,
    action: "fresh-initialize",
    mode: "preview",
    request: { selection: selected },
  });
  // 首次初始化改的是用户的目录：用户确认。
  equal(fresh.next.owner, "user");
  if (fresh.planDigest === null) throw new Error("Expected a ready fresh plan.");
  await MAINTAIN_WORKSPACE_TOOL.run(CLAUDE_CODE_HOST_RUNTIME, {
    root,
    action: "fresh-initialize",
    mode: "apply",
    request: { selection: selected },
    planDigest: fresh.planDigest,
  });
  const previewReconcile = async () => {
    const preview = await MAINTAIN_WORKSPACE_TOOL.run(CLAUDE_CODE_HOST_RUNTIME, {
      root,
      action: "reconcile",
      mode: "preview",
      request: {},
    });
    if (preview.mode !== "preview") throw new Error("Expected a preview result.");
    const plan = preview.plan as {
      readonly steps: readonly { readonly boundary: string; readonly operationKind?: string }[];
    } | null;
    return {
      preview,
      kinds: (plan?.steps ?? []).map((step) => step.operationKind ?? step.boundary),
      next: [preview.next.frontier, preview.next.owner],
    };
  };

  // 没有任何步骤的 reconcile 只重写状态页：也归 Controller（用户裁决 2026-11-25，open-items Y21）。
  const nothingToRepair = await previewReconcile();
  equal(nothingToRepair.preview.status, "ready");
  deepEqual(nothingToRepair.kinds, []);
  deepEqual(nothingToRepair.next, ["workspace-maintenance-apply", "controller"]);

  // 插件更新之后的样子：工作区里的助手是上一版制品发布的字节。计划只有重装它的一步，归 Controller。
  const helper = path.join(root, ...CLAUDE_CODE_TMUX_ASSET_REF.split("/"));
  writeFileSync(helper, "// the helper an older artifact published\n");
  const assetsOnly = await previewReconcile();
  equal(assetsOnly.preview.status, "ready");
  deepEqual(assetsOnly.kinds, ["tmux-asset"]);
  deepEqual(assetsOnly.next, ["workspace-maintenance-apply", "controller"]);
  equal(assetsOnly.preview.next.suggestedTool, "wakeflow_maintain_workspace");

  // 状态栏脚本也落后：仍然只有私有资产，仍归 Controller。
  const statusline = path.join(root, ...CLAUDE_CODE_STATUSLINE_ASSET_REF.split("/"));
  writeFileSync(statusline, "// the status line script an older artifact published\n");
  const bothAssets = await previewReconcile();
  deepEqual(bothAssets.kinds, ["statusline-asset", "tmux-asset"]);
  deepEqual(bothAssets.next, ["workspace-maintenance-apply", "controller"]);

  // 计划里多了一步用户的文件（根的本地设置条目被删掉）：整份计划回到用户确认。
  rmSync(path.join(root, ".claude", "settings.local.json"));
  const mixed = await previewReconcile();
  equal(mixed.preview.status, "ready");
  equal(mixed.kinds.includes("tmux-asset"), true);
  equal(
    mixed.kinds.some((kind) => kind !== "tmux-asset" && kind !== "statusline-asset"),
    true,
    mixed.kinds.join(","),
  );
  deepEqual(mixed.next, ["workspace-maintenance-apply", "user"]);
});

test("Public recovery consumes only an operation ID and its private intent", async (t) => {
  const absoluteRoot = await fixture(t, "recover");
  const selected = selection();
  const preview = await MAINTAIN_WORKSPACE_TOOL.run(CODEX_HOST_RUNTIME, {
    root: absoluteRoot,
    action: "fresh-initialize",
    mode: "preview",
    request: { selection: selected },
  });
  if (preview.mode !== "preview" || preview.plan === null) {
    throw new Error("Expected a ready recovery fixture plan.");
  }
  const executionPlan = await codexFreshExecutionPlan(absoluteRoot, selected);
  equal(executionPlan.planDigest, preview.planDigest);
  const rooted = await RootedDirectory.open(absoluteRoot);
  // 维护以工作区根（realpath）作 id 种子（裁决 R2）：手工编译同一 selection 时要传同一根，意图才与计划一致。
  const desiredConfig = compileWakeflowFreshConfigSelection(selected, {
    workspaceRoot: rooted.absolutePath,
  }).config;
  const executionRequest = Object.freeze({
    action: "fresh-initialize" as const,
    desiredConfig,
    currentHostProfile: codexWorkspaceHostResourceProfile,
    hostProfiles: Object.freeze([
      codexWorkspaceHostResourceProfile,
      claudeCodeWorkspaceHostResourceProfile,
    ]),
  });
  const interrupted = new Error("intent-only test interruption");
  try {
    await rejects(
      withWakeflowMaintenanceGate(
        rooted,
        {
          expectedCoreLayoutInspectionDigest:
            executionPlan.sharedPreview.coreLayoutInspectionDigest,
          operationId: RECOVERY_OPERATION_ID,
        },
        async (context) => {
          await publishWakeflowMaintenanceExecutionIntent(
            rooted,
            context,
            createWakeflowMaintenanceExecutionIntent(
              context.operationId,
              executionPlan,
              executionRequest,
              desiredConfig,
            ),
          );
          throw interrupted;
        },
      ),
      (error: unknown) => error === interrupted,
    );
  } finally {
    await rooted.close();
  }

  const recovered = await MAINTAIN_WORKSPACE_TOOL.run(CODEX_HOST_RUNTIME, {
    root: absoluteRoot,
    mode: "recover",
    operationId: RECOVERY_OPERATION_ID,
  });
  equal(recovered.mode, "recover");
  equal(recovered.status, "recovered");
  equal(recovered.operationId, RECOVERY_OPERATION_ID);
  equal(recovered.action, null);
  // 做完的是 fresh-initialize：结果带那次 apply 本该给的启动意图与开窗的 next（1.4.12 E2b，L01 F8）。
  if (recovered.mode !== "recover") throw new Error("Expected a recover result.");
  equal(recovered.launchSetDigest, preview.launchSetDigest);
  equal(recovered.next.frontier, "window-launch");
  equal(existsSync(path.join(absoluteRoot, "wakeflow.config.json")), true);
  equal(JSON.stringify(recovered).includes(absoluteRoot), false);
});

test("被中断的维护事务是另一版制品写的（open-items B8）：本构建读不了它的意图时，恢复以 maintenance-recovery-artifact-mismatch 说出那一版；写者戳相同或没有戳时仍是 intent", async (t) => {
  const absoluteRoot = await fixture(t, "recover-other-build");
  const selected = selection();
  const preview = await MAINTAIN_WORKSPACE_TOOL.run(CODEX_HOST_RUNTIME, {
    root: absoluteRoot,
    action: "fresh-initialize",
    mode: "preview",
    request: { selection: selected },
  });
  if (preview.mode !== "preview" || preview.plan === null) {
    throw new Error("Expected a ready recovery fixture plan.");
  }
  const executionPlan = await codexFreshExecutionPlan(absoluteRoot, selected);
  equal(executionPlan.planDigest, preview.planDigest);
  const olderBuild = {
    version: "1.2.9",
    manifestDigest: parseSha256Digest(`sha256:${"a".repeat(64)}`),
  };
  const thisBuild = {
    version: "1.3.0",
    manifestDigest: parseSha256Digest(`sha256:${"b".repeat(64)}`),
  };
  const intentFile = path.join(
    absoluteRoot,
    ".wakeflow-local",
    "runtime",
    "maintenance",
    "transactions",
    `${RECOVERY_OPERATION_ID}.intent.json`,
  );
  /** 留下一份只有意图的中断事务；`writer` 是写它的那一版制品的戳（null 即没有戳）。 */
  const interrupt = async (writer: typeof olderBuild | null): Promise<void> => {
    const rooted = await RootedDirectory.open(absoluteRoot);
    const desiredConfig = compileWakeflowFreshConfigSelection(selected, {
      workspaceRoot: rooted.absolutePath,
    }).config;
    const executionRequest = Object.freeze({
      action: "fresh-initialize" as const,
      desiredConfig,
      currentHostProfile: codexWorkspaceHostResourceProfile,
      hostProfiles: Object.freeze([
        codexWorkspaceHostResourceProfile,
        claudeCodeWorkspaceHostResourceProfile,
      ]),
    });
    const interrupted = new Error("other-build test interruption");
    try {
      await rejects(
        withWakeflowMaintenanceGate(
          rooted,
          {
            expectedCoreLayoutInspectionDigest:
              executionPlan.sharedPreview.coreLayoutInspectionDigest,
            operationId: RECOVERY_OPERATION_ID,
          },
          async (context) => {
            await publishWakeflowMaintenanceExecutionIntent(
              rooted,
              context,
              createWakeflowMaintenanceExecutionIntent(
                context.operationId,
                executionPlan,
                executionRequest,
                desiredConfig,
                writer ?? undefined,
              ),
            );
            throw interrupted;
          },
        ),
        (error: unknown) => error === interrupted,
      );
    } finally {
      await rooted.close();
    }
    // 另一版制品的计划代码算出的摘要与本构建不同：把存下的 planDigest 换成别的值来模拟。
    const stored = readFileSync(intentFile, "utf8");
    const foreign = stored.replace(
      `"planDigest": "${executionPlan.planDigest}"`,
      `"planDigest": "sha256:${"f".repeat(64)}"`,
    );
    equal(foreign === stored, false, "the stored intent carries the plan digest");
    writeFileSync(intentFile, foreign, { mode: 0o600 });
  };
  const recover = async (writer: typeof thisBuild | null) => {
    try {
      await MAINTAIN_WORKSPACE_TOOL.run(
        CODEX_HOST_RUNTIME,
        { root: absoluteRoot, mode: "recover", operationId: RECOVERY_OPERATION_ID },
        { writer },
      );
    } catch (error: unknown) {
      if (!isWakeflowError(error)) throw error;
      return {
        code: error.code,
        reason: error.reason,
        details: JSON.parse(JSON.stringify(error.details ?? null)) as unknown,
      };
    }
    throw new Error("recover unexpectedly succeeded");
  };

  await interrupt(olderBuild);
  // 本构建（另一份 manifest）恢复不了：说出写它的那一版。没有 manifest 的测试构建同样算"不是那一版"。
  for (const running of [thisBuild, null]) {
    deepEqual(await recover(running), {
      code: "recovery-required",
      reason: "maintenance-recovery-artifact-mismatch",
      details: { operationId: RECOVERY_OPERATION_ID, writerVersion: "1.2.9" },
    });
  }
  // 同一份制品也读不了：那是意图本身坏了，不是版本问题。
  deepEqual(await recover(olderBuild), {
    code: "recovery-required",
    reason: "intent",
    details: { operationId: RECOVERY_OPERATION_ID },
  });
  // 什么都没有被改动：意图还在，配置没有被写出。
  equal(existsSync(intentFile), true);
  equal(existsSync(path.join(absoluteRoot, "wakeflow.config.json")), false);
});
