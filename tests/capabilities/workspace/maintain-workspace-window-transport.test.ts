import { deepEqual, equal, ok } from "node:assert/strict";
import { chmodSync, existsSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";

import { STATUS_TOOL, VERIFY_TOOL } from "../../../src/capabilities/observation/tool.js";
import { MAINTAIN_WORKSPACE_TOOL } from "../../../src/capabilities/workspace/tool.js";
import { parseWakeflowConfig } from "../../../src/configuration/wakeflow-config.js";
import { createWakeflowConfigDocumentValue } from "../../../src/configuration/wakeflow-config-document.js";
import { computeSha256Digest, parseSha256Digest } from "../../../src/foundation/crypto/sha256.js";
import { renderDeterministicJsonDocument } from "../../../src/foundation/data/deterministic-json-document.js";
import { RootedDirectory } from "../../../src/foundation/filesystem/rooted-directory.js";
import {
  CLAUDE_CODE_DESKTOP_ASSET_DIGEST,
  CLAUDE_CODE_DESKTOP_ASSET_REF,
  WAKEFLOW_CLAUDE_CODE_DESKTOP_PERMISSION_RULE,
} from "../../../src/hosts/claude-code/claude-code-desktop-asset.js";
import { WAKEFLOW_CLAUDE_CODE_MCP_SERVER_PERMISSION_RULE } from "../../../src/hosts/claude-code/claude-code-mcp-permission-rules.js";
import { CLAUDE_CODE_STATUSLINE_ASSET_REF } from "../../../src/hosts/claude-code/claude-code-statusline-asset.js";
import { CLAUDE_CODE_LOCAL_SETTINGS_REF } from "../../../src/hosts/claude-code/claude-code-statusline-settings-operation.js";
import { CLAUDE_CODE_TMUX_ASSET_REF } from "../../../src/hosts/claude-code/claude-code-tmux-asset.js";
import { claudeCodeWorkspaceHostResourceProfile } from "../../../src/hosts/claude-code/wakeflow-workspace-host-resource-profile.js";
import { codexMaintenanceCapability } from "../../../src/hosts/codex/codex-maintenance-capability.js";
import { codexWorkspaceHostResourceProfile } from "../../../src/hosts/codex/wakeflow-workspace-host-resource-profile.js";
import { isWakeflowError } from "../../../src/kernel/error.js";
import { previewWakeflowMaintenanceExecution } from "../../../src/workspace/maintenance/wakeflow-maintenance-execution-preview.js";
import {
  parseWakeflowMaintenanceOperationId,
  wakeflowMaintenanceIntentRef,
} from "../../../src/workspace/maintenance/wakeflow-maintenance-operation-id.js";
import { createMinimalWakeflowFreshConfigSelection } from "../../configuration/wakeflow-fresh-config-selection.fixture.js";
import { useDisposableDurability } from "../../support/disposable-durability.js";
import { runGit } from "../../support/git-fixture.js";
import {
  CLAUDE_CODE_TEST_HOST_RUNTIME,
  CODEX_TEST_HOST_RUNTIME,
} from "../../support/host-runtimes.js";
import { disposableRoot } from "../../support/temp-root.js";

useDisposableDurability();

/**
 * 2 级（能力）：公共维护请求按窗口传输选 profile（ADR-0025 D1、D6）。在一次性 Git 工作区上经 Claude 组合根以
 * `hosts.claude-code.windowTransport: "desktop"` 的选择 fresh-initialize：发布桌面助手而不是状态栏与 tmux 助手，
 * 工作区根放行桌面助手；reconcile 按当前配置选出同一传输、零步；reconfigure 改传输在 K2 起就绪并按新传输
 * 计划（切换的完整效果见 maintain-workspace-transport-switch.test.ts）；status 的 hostAssets 与 verify 的
 * host-settings-assets、local-layout 门按同一份桌面期望读，没有状态栏条目也通过。
 *
 * 第二个用例经 Codex 组合根在桌面传输的工作区上恢复被中断的维护：1.4.4 写下的意图把 Claude 对端记成 tmux
 * profile，本构建写下的意图记配置选出的桌面 profile；恢复只按意图记下的计划与 profile 做完剩下的步骤。
 */

/**
 * 与 Claude Code 组合根一致的宿主运行时：本宿主两种传输各带 profile 与资产期望，按工作区配置解析出一种；对端
 * Codex 只有数据，没有资产面。
 */
const CLAUDE_HOST = CLAUDE_CODE_TEST_HOST_RUNTIME;

function desktopSelection() {
  const value = createMinimalWakeflowFreshConfigSelection();
  (value.storage as Record<string, unknown>).ledgerRoot = "Ledger";
  (value.hosts as Record<string, unknown>)["claude-code"] = { windowTransport: "desktop" };
  return value;
}

function allowOf(root: string): readonly string[] {
  return (
    JSON.parse(readFileSync(path.join(root, ".claude", "settings.json"), "utf8")) as {
      permissions: { allow: string[] };
    }
  ).permissions.allow;
}

function operationKindsOf(plan: unknown): readonly string[] {
  // 公共预览的步骤摘要里，宿主步带 `operationKind`（open-items K8）。
  const steps = (plan as { steps: readonly { operationKind?: string }[] } | null)?.steps ?? [];
  return steps
    .flatMap((step) => (step.operationKind === undefined ? [] : [step.operationKind]))
    .sort();
}

test("desktop transport through the public maintenance request: fresh publishes the desktop helper set, reconcile re-selects the same transport as a no-op, a transport-switching reconfigure previews the tmux set, and status/verify read the desktop expectation", async (t) => {
  const root = disposableRoot(t, "wakeflow-maintain-transport-");
  runGit(root, "init", "--quiet");
  const fresh = {
    root,
    action: "fresh-initialize",
    request: { selection: desktopSelection() },
  } as const;

  const preview = await MAINTAIN_WORKSPACE_TOOL.run(CLAUDE_CODE_TEST_HOST_RUNTIME, {
    ...fresh,
    mode: "preview",
  });
  equal(preview.mode, "preview");
  equal(preview.status, "ready");
  deepEqual([...preview.blockerCodes], []);
  // 宿主贡献是桌面传输的集合：桌面助手加三条便携设置，没有状态栏资产、tmux 助手与本地设置条目（ADR-0025 D6）。
  deepEqual(operationKindsOf(preview.plan), [
    "desktop-asset",
    "portable-settings",
    "portable-settings",
    "portable-settings",
  ]);
  equal(preview.launchIntents.length, 4);
  const applied = await MAINTAIN_WORKSPACE_TOOL.run(CLAUDE_CODE_TEST_HOST_RUNTIME, {
    ...fresh,
    mode: "apply",
    planDigest: preview.planDigest as string,
  });
  equal(applied.status, "completed");
  const desktopAsset = path.join(root, ...CLAUDE_CODE_DESKTOP_ASSET_REF.split("/"));
  equal(statSync(desktopAsset).mode & 0o777, 0o600);
  equal(computeSha256Digest(readFileSync(desktopAsset)), CLAUDE_CODE_DESKTOP_ASSET_DIGEST);
  for (const ref of [
    CLAUDE_CODE_STATUSLINE_ASSET_REF,
    CLAUDE_CODE_TMUX_ASSET_REF,
    CLAUDE_CODE_LOCAL_SETTINGS_REF,
  ]) {
    equal(existsSync(path.join(root, ...ref.split("/"))), false, ref);
  }
  deepEqual(allowOf(root), [
    WAKEFLOW_CLAUDE_CODE_MCP_SERVER_PERMISSION_RULE,
    WAKEFLOW_CLAUDE_CODE_DESKTOP_PERMISSION_RULE,
  ]);
  const config = JSON.parse(readFileSync(path.join(root, "wakeflow.config.json"), "utf8")) as {
    hosts: Record<string, unknown>;
  };
  deepEqual(config.hosts["claude-code"], { windowTransport: "desktop" });

  // reconcile 按当前配置选出同一传输：零步、no-op，不会按缺省的 tmux 再发布状态栏与 tmux 助手。
  const reconcile = await MAINTAIN_WORKSPACE_TOOL.run(CLAUDE_CODE_TEST_HOST_RUNTIME, {
    root,
    action: "reconcile",
    mode: "preview",
    request: {},
  });
  equal(reconcile.status, "ready");
  deepEqual([...reconcile.blockerCodes], []);
  const reconciled = await MAINTAIN_WORKSPACE_TOOL.run(CLAUDE_CODE_TEST_HOST_RUNTIME, {
    root,
    action: "reconcile",
    mode: "apply",
    request: {},
    planDigest: reconcile.planDigest as string,
  });
  equal(reconciled.status, "no-op");
  for (const ref of [CLAUDE_CODE_STATUSLINE_ASSET_REF, CLAUDE_CODE_TMUX_ASSET_REF]) {
    equal(existsSync(path.join(root, ...ref.split("/"))), false, ref);
  }

  // K2 起 reconfigure 可以换传输（裁定 4）：期望配置改回 tmux 时按 tmux 的资产集合计划并带四条启动意图（只预览，
  // 下面的 status 与 verify 仍读桌面期望）；不改传输的 reconfigure 没有启动意图。
  const switching = await MAINTAIN_WORKSPACE_TOOL.run(CLAUDE_CODE_TEST_HOST_RUNTIME, {
    root,
    action: "reconfigure",
    mode: "preview",
    request: {
      desiredConfig: {
        ...config,
        hosts: { ...config.hosts, "claude-code": { windowTransport: "tmux" } },
      },
    },
  });
  if (switching.mode !== "preview") throw new Error("Expected a preview result.");
  equal(switching.status, "ready", JSON.stringify(switching.blockerCodes));
  const switchingKinds = operationKindsOf(switching.plan);
  for (const kind of ["tmux-asset", "statusline-asset", "statusline-settings"]) {
    ok(switchingKinds.includes(kind), kind);
  }
  equal(switchingKinds.includes("desktop-asset"), false);
  equal(switching.launchIntents.length, 4);
  const same = await MAINTAIN_WORKSPACE_TOOL.run(CLAUDE_CODE_TEST_HOST_RUNTIME, {
    root,
    action: "reconfigure",
    mode: "preview",
    request: { desiredConfig: config },
  });
  if (same.mode !== "preview") throw new Error("Expected a preview result.");
  equal(same.launchIntents.length, 0);

  // status 与 verify 按桌面期望读资产：助手 current、设置条目不适用，门通过且不点名；本地布局按桌面 profile 对账。
  const status = await STATUS_TOOL.run(CLAUDE_HOST, { root });
  deepEqual(
    status.hostAssets.map((asset) => ({ ...asset })),
    [
      { hostId: "claude-code", status: "current", settings: "not-applicable", companion: null },
      { hostId: "codex", status: "not-applicable", settings: "not-applicable", companion: null },
    ],
  );
  const verified = await VERIFY_TOOL.run(CLAUDE_HOST, { root });
  const gateOf = (name: string) => verified.gates.find((gate) => gate.name === name);
  equal(gateOf("host-settings-assets")?.status, "pass");
  equal(gateOf("host-settings-assets")?.code, null);
  equal(gateOf("local-layout")?.status, "pass", JSON.stringify(gateOf("local-layout")));
});

/**
 * 1.4.4 的 Codex 组合交给宿主预览与意图的 profile 集合：v1.4.4 的 `codex-wakeflow-maintenance.ts` 把对端 Claude
 * 固定成 tmux 缺省 profile，`maintain-workspace.ts` 的 `selectHostProfiles` 对没有传输表的 Codex 门面原样放行，
 * 所以不论配置选哪种传输，意图里记的都是它。
 */
const PROFILES_AS_1_4_4 = Object.freeze({
  currentHostProfile: codexWorkspaceHostResourceProfile,
  hostProfiles: Object.freeze([
    codexWorkspaceHostResourceProfile,
    claudeCodeWorkspaceHostResourceProfile,
  ]),
});

/** 写下意图的那一版与恢复它的这一版：两份不同的制品戳，恢复时本构建算不出同一份计划就会说出 1.4.4。 */
const WRITER_1_4_4 = { version: "1.4.4", manifestDigest: `sha256:${"4".repeat(64)}` } as const;
const THIS_BUILD = {
  version: "1.4.5",
  manifestDigest: parseSha256Digest(`sha256:${"5".repeat(64)}`),
};

/** 1.4.4 的事务在门内重推的那份 reconcile 计划：同一个宿主预览，profile 集合按 1.4.4 的组合。 */
async function reconcilePlanAs144(root: string) {
  const rooted = await RootedDirectory.open(root);
  try {
    return await previewWakeflowMaintenanceExecution(
      rooted,
      Object.freeze({ action: "reconcile" as const, desiredConfig: null, ...PROFILES_AS_1_4_4 }),
      codexMaintenanceCapability,
    );
  } finally {
    await rooted.close();
  }
}

function intentFileOf(root: string, operationId: string): string {
  const ref = wakeflowMaintenanceIntentRef(parseWakeflowMaintenanceOperationId(operationId));
  return path.join(root, ...ref.split("/"));
}

/**
 * 崩溃的 1.4.4 进程留下的意图文件，不经今天的意图写者：字段与次序照 v1.4.4
 * `wakeflow-maintenance-execution-intent.ts` 的 `intentRepresentation`（reconcile 的 desiredConfig 是当前配置，
 * 两份 profile 按宿主词汇排序），用确定性渲染器写盘。`completedSteps` 是它死前记下做完的步数。
 */
function writeIntentAs144(
  root: string,
  operationId: string,
  plan: Awaited<ReturnType<typeof reconcilePlanAs144>>,
  completedSteps: number,
): void {
  const config = parseWakeflowConfig(
    JSON.parse(readFileSync(path.join(root, "wakeflow.config.json"), "utf8")),
  );
  const intent = {
    artifactKind: "wakeflow-maintenance-execution-intent",
    schemaVersion: 1,
    operationId,
    desiredConfig: createWakeflowConfigDocumentValue(config),
    currentHostProfile: codexWorkspaceHostResourceProfile,
    hostProfiles: [claudeCodeWorkspaceHostResourceProfile, codexWorkspaceHostResourceProfile],
    sharedPreview: plan.sharedPreview,
    hostContribution: plan.hostContribution,
    planDigest: plan.planDigest,
    completedSteps,
    writer: WRITER_1_4_4,
  };
  writeFileSync(
    intentFileOf(root, operationId),
    renderDeterministicJsonDocument(intent, "$intent"),
    {
      mode: 0o600,
      flag: "wx",
    },
  );
}

test("Codex on a desktop-transport workspace: an intent 1.4.4 wrote with the tmux Claude profile recovers and finishes exactly its recorded steps; an intent this build wrote records the desktop profile, refuses recovery after a hand edit of the config and recovers once the edit is reverted", async (t) => {
  const root = disposableRoot(t, "wakeflow-maintain-recover-");
  runGit(root, "init", "--quiet");
  const fresh = {
    root,
    action: "fresh-initialize",
    request: { selection: desktopSelection() },
  } as const;
  const freshPreview = await MAINTAIN_WORKSPACE_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
    ...fresh,
    mode: "preview",
  });
  if (freshPreview.planDigest === null) throw new Error("Expected a ready fresh plan.");
  await MAINTAIN_WORKSPACE_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
    ...fresh,
    mode: "apply",
    planDigest: freshPreview.planDigest,
  });
  const configFile = path.join(root, "wakeflow.config.json");
  const configBytes = readFileSync(configFile, "utf8");
  const config = JSON.parse(configBytes) as { hosts: Record<string, unknown> };
  deepEqual(config.hosts["claude-code"], { windowTransport: "desktop" });
  // 两个托管的忽略块的正文都从全部宿主的 profile 算出（根的工作区块与 Design 面的支撑块）。
  const ignoreFile = path.join(root, ".gitignore");
  const supportIgnoreFile = path.join(root, "Design", ".gitignore");
  const ignoreBytes = readFileSync(ignoreFile, "utf8");
  const supportIgnoreBytes = readFileSync(supportIgnoreFile, "utf8");

  // 1.4.4 的意图：死在第一步之前（1.4.4 的 apply 在这一步失败时留下的就是它），或记下第一步之后。
  for (const completedSteps of [0, 1]) {
    rmSync(ignoreFile);
    rmSync(supportIgnoreFile);
    const plan = await reconcilePlanAs144(root);
    // 本构建的公共预览按配置给对端桌面 profile，1.4.4 的组合给 tmux：两者是同一份计划。
    const preview = await MAINTAIN_WORKSPACE_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
      root,
      action: "reconcile",
      mode: "preview",
      request: {},
    });
    equal(plan.planDigest, preview.planDigest);
    deepEqual(
      plan.steps.map((step) =>
        step.boundary === "shared-static" ? step.stepKind : step.operationKind,
      ),
      ["recompose-gitignore", "recompose-support-gitignore"],
    );
    // 记下第一步之后才死：第一步的效果已经在盘上。
    if (completedSteps === 1) writeFileSync(ignoreFile, ignoreBytes);
    const operationId = `maintenance_operation_44444444-4444-4444-8444-44444444444${completedSteps}`;
    writeIntentAs144(root, operationId, plan, completedSteps);

    const recovered = await MAINTAIN_WORKSPACE_TOOL.run(
      CODEX_TEST_HOST_RUNTIME,
      { root, mode: "recover", operationId },
      { writer: THIS_BUILD },
    );
    if (recovered.mode !== "recover") throw new Error("Expected a recover result.");
    equal(recovered.status, "recovered");
    equal(recovered.operationId, operationId);
    equal(recovered.planDigest, plan.planDigest);
    deepEqual(
      recovered.stepReceipts.map((receipt) => receipt.stepId),
      plan.steps.slice(completedSteps).map((step) => step.stepId),
      "exactly the recorded steps that were not done yet",
    );
    equal(readFileSync(ignoreFile, "utf8"), ignoreBytes);
    equal(readFileSync(supportIgnoreFile, "utf8"), supportIgnoreBytes);
    equal(existsSync(intentFileOf(root, operationId)), false, "the intent is retired");
  }

  // 本构建写下的意图：同样的漂移，公共 apply 在第一步失败（根目录只读），意图里记的是配置选出的桌面 profile。
  rmSync(ignoreFile);
  const pending = await MAINTAIN_WORKSPACE_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
    root,
    action: "reconcile",
    mode: "preview",
    request: {},
  });
  if (pending.planDigest === null) throw new Error("Expected a ready reconcile plan.");
  const pendingDigest = pending.planDigest;
  chmodSync(root, 0o555);
  let failure: unknown;
  try {
    await MAINTAIN_WORKSPACE_TOOL.run(
      CODEX_TEST_HOST_RUNTIME,
      { root, action: "reconcile", mode: "apply", request: {}, planDigest: pendingDigest },
      { writer: THIS_BUILD },
    );
  } catch (error: unknown) {
    failure = error;
  } finally {
    chmodSync(root, 0o755);
  }
  if (!isWakeflowError(failure)) throw new Error("Expected the apply to fail at its step.");
  deepEqual([failure.code, failure.reason], ["io-failure", "step"]);
  const operationId = failure.details?.operationId;
  if (operationId === undefined) throw new Error("Expected the operation ID of the transaction.");
  const recorded = JSON.parse(readFileSync(intentFileOf(root, operationId), "utf8")) as {
    hostProfiles: readonly { hostId: string; launch: { kind: string } }[];
  };
  deepEqual(
    recorded.hostProfiles.map((profile) => [profile.hostId, profile.launch.kind]),
    [
      ["claude-code", "desktop-session"],
      ["codex", "project-thread"],
    ],
  );

  // 配置事后被手改（换回 tmux）：恢复在任何一步之前以 source-config 拒绝，意图与工作区都不动。
  writeFileSync(
    configFile,
    `${JSON.stringify(
      { ...config, hosts: { ...config.hosts, "claude-code": { windowTransport: "tmux" } } },
      null,
      2,
    )}\n`,
  );
  const refused = await MAINTAIN_WORKSPACE_TOOL.run(
    CODEX_TEST_HOST_RUNTIME,
    { root, mode: "recover", operationId },
    { writer: THIS_BUILD },
  ).then(
    () => null,
    (error: unknown) => error,
  );
  if (!isWakeflowError(refused)) throw new Error("Expected recovery to be refused.");
  deepEqual([refused.code, refused.reason], ["precondition-failed", "source-config"]);
  equal(existsSync(intentFileOf(root, operationId)), true);
  equal(existsSync(ignoreFile), false);

  // 改回之后照常恢复：做完记下的那一步。
  writeFileSync(configFile, configBytes);
  const recovered = await MAINTAIN_WORKSPACE_TOOL.run(
    CODEX_TEST_HOST_RUNTIME,
    { root, mode: "recover", operationId },
    { writer: THIS_BUILD },
  );
  equal(recovered.status, "recovered");
  equal(readFileSync(ignoreFile, "utf8"), ignoreBytes);
  equal(existsSync(intentFileOf(root, operationId)), false);
});
