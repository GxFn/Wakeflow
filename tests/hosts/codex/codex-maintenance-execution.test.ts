/**
 * 2 级（能力）：Codex 宿主的维护能力交给共享维护执行时在一次性 Git 工作区上的完整效果——fresh 的宿主贡献为空、
 * 两个 detach 动作贡献显式空集，以及 capability 的执行入口先拒绝伪造的门上下文、在维护门内拒绝外来操作。
 */
import { deepEqual, equal, rejects } from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, realpathSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { type TestContext, test } from "node:test";

import { parseWakeflowConfig } from "../../../src/configuration/wakeflow-config.js";
import { ModuleError } from "../../../src/foundation/error/module-error.js";
import { RootedDirectory } from "../../../src/foundation/filesystem/rooted-directory.js";
import { claudeCodeWorkspaceHostResourceProfile } from "../../../src/hosts/claude-code/wakeflow-workspace-host-resource-profile.js";
import { codexMaintenanceCapability } from "../../../src/hosts/codex/codex-maintenance-capability.js";
import { codexWorkspaceHostResourceProfile } from "../../../src/hosts/codex/wakeflow-workspace-host-resource-profile.js";
import type { WakeflowHostMaintenanceOperation } from "../../../src/workspace/maintenance/wakeflow-host-maintenance-contribution.js";
import { previewWakeflowMaintenanceExecution } from "../../../src/workspace/maintenance/wakeflow-maintenance-execution-preview.js";
import { executeWakeflowMaintenanceExecutionTransaction } from "../../../src/workspace/maintenance/wakeflow-maintenance-execution-transaction.js";
import {
  type WakeflowMaintenanceGateContext,
  withWakeflowMaintenanceGate,
} from "../../../src/workspace/maintenance/wakeflow-maintenance-gate.js";
import { createMinimalWakeflowConfig } from "../../configuration/wakeflow-config.fixture.js";
import { useDisposableDurability } from "../../support/disposable-durability.js";

useDisposableDurability();

const PROFILES = Object.freeze([
  codexWorkspaceHostResourceProfile,
  claudeCodeWorkspaceHostResourceProfile,
]);

async function fixture(t: TestContext) {
  const absolutePath = realpathSync(
    mkdtempSync(path.join(os.tmpdir(), "wakeflow-codex-maintenance-execution-")),
  );
  const initialized = spawnSync("git", ["init", "--quiet"], {
    cwd: absolutePath,
    encoding: "utf8",
    shell: false,
    windowsHide: true,
  });
  if (initialized.status !== 0) throw new Error("Cannot initialize fixture Git.");
  const root = await RootedDirectory.open(absolutePath);
  t.after(async () => {
    await root.close();
    rmSync(absolutePath, { recursive: true, force: true });
  });
  return Object.freeze({ absolutePath, root });
}

function desiredConfig() {
  const value = createMinimalWakeflowConfig();
  (value.storage as Record<string, unknown>).ledgerRoot = "Ledger";
  return parseWakeflowConfig(value);
}

test("Codex fixed composition executes shared maintenance with an empty projection contribution on fresh", async (t) => {
  const workspace = await fixture(t);
  const desired = desiredConfig();
  const request = Object.freeze({
    action: "fresh-initialize" as const,
    desiredConfig: desired,
    currentHostProfile: codexWorkspaceHostResourceProfile,
    hostProfiles: PROFILES,
  });
  const plan = await previewWakeflowMaintenanceExecution(
    workspace.root,
    request,
    codexMaintenanceCapability,
  );

  equal(plan.status, "ready");
  // Codex 的唯一宿主贡献是对账时重建窗口运行投影；fresh 由共享步骤发布投影，贡献为空。
  equal(plan.hostContribution?.hostId, "codex");
  equal(plan.hostContribution?.capabilityId, "codex-maintenance");
  equal(plan.hostContribution?.status, "ready");
  deepEqual([...(plan.hostContribution?.operations ?? [{}])], []);
  equal(
    plan.steps.some((entry) => entry.boundary === "host-capability"),
    false,
  );

  const receipt = await executeWakeflowMaintenanceExecutionTransaction(
    workspace.root,
    plan,
    request,
    codexMaintenanceCapability,
    { uuidFactory: () => "11111111-1111-4111-8111-111111111111" },
  );
  equal(receipt.status, "completed");
  equal(existsSync(path.join(workspace.absolutePath, "wakeflow.config.json")), true);
});

test("Codex contributes an explicit empty set to both detach actions and refuses the Claude-only exit step kinds（ADR-0024）", async (t) => {
  const workspace = await fixture(t);
  const desired = desiredConfig();
  for (const action of ["detach-workspace", "detach-repository"] as const) {
    const contribution = await codexMaintenanceCapability.planContribution(workspace.root, {
      action,
      config: desired,
      profile: codexWorkspaceHostResourceProfile,
    });
    equal(contribution.hostId, "codex");
    equal(contribution.status, "ready");
    deepEqual([...contribution.blockerCodes], []);
    deepEqual([...contribution.operations], [], `${action} has no Codex host step`);
  }
  const plan = await previewWakeflowMaintenanceExecution(
    workspace.root,
    {
      action: "fresh-initialize" as const,
      desiredConfig: desired,
      currentHostProfile: codexWorkspaceHostResourceProfile,
      hostProfiles: PROFILES,
    },
    codexMaintenanceCapability,
  );
  await withWakeflowMaintenanceGate(
    workspace.root,
    { expectedCoreLayoutInspectionDigest: plan.sharedPreview.coreLayoutInspectionDigest },
    async (context) => {
      for (const operationKind of ["remove-portable-settings-rules", "remove-statusline-entry"]) {
        await rejects(
          codexMaintenanceCapability.executeOperation(workspace.root, context, {
            config: desired,
            profile: codexWorkspaceHostResourceProfile,
            operation: Object.freeze({
              operationId: `claude-exit:${operationKind}`,
              operationKind,
              ownerId: "claude-code-portable-settings",
              targetKey: "program",
              sourceDigest: null,
              targetDigest: `sha256:${"0".repeat(64)}`,
              payload: {},
              payloadDigest: `sha256:${"0".repeat(64)}`,
            }) as unknown as WakeflowHostMaintenanceOperation,
            recoveringAffectedOperation: false,
          }),
          (error: unknown) =>
            error instanceof ModuleError &&
            error.code === "wakeflow-codex-maintenance-capability" &&
            error.reason === "operation" &&
            error.path === "$operation",
        );
      }
    },
  );
});

test("Codex maintenance capability refuses a foreign gate context before it checks the operation, and maps a foreign operation to its own error", async (t) => {
  const workspace = await fixture(t);
  const desired = desiredConfig();
  const plan = await previewWakeflowMaintenanceExecution(
    workspace.root,
    {
      action: "fresh-initialize" as const,
      desiredConfig: desired,
      currentHostProfile: codexWorkspaceHostResourceProfile,
      hostProfiles: PROFILES,
    },
    codexMaintenanceCapability,
  );
  const foreignOperation = Object.freeze({
    operationId: "claude-portable-settings:foreign",
    operationKind: "foreign-kind",
    ownerId: "foreign-owner",
    targetKey: "foreign",
    targetDigest: `sha256:${"0".repeat(64)}`,
  }) as unknown as WakeflowHostMaintenanceOperation;
  const failsWith = (reason: string, errorPath: string) => (error: unknown) =>
    error instanceof ModuleError &&
    error.code === "wakeflow-codex-maintenance-capability" &&
    error.reason === reason &&
    error.path === errorPath;
  const forgedContext = Object.freeze({
    operationId: "forged",
  }) as unknown as WakeflowMaintenanceGateContext;
  // 门上下文的核对在操作检查之前：伪造的上下文由维护门自己拒绝（在维护事务里记为 step 失败），
  // 不是本 capability 对外来操作的 operation 拒绝。
  await rejects(
    codexMaintenanceCapability.executeOperation(workspace.root, forgedContext, {
      config: desired,
      profile: codexWorkspaceHostResourceProfile,
      operation: foreignOperation,
      recoveringAffectedOperation: false,
    }),
    (error: unknown) =>
      error instanceof ModuleError && error.code !== "wakeflow-codex-maintenance-capability",
  );
  await withWakeflowMaintenanceGate(
    workspace.root,
    { expectedCoreLayoutInspectionDigest: plan.sharedPreview.coreLayoutInspectionDigest },
    async (context) => {
      for (const profile of PROFILES) {
        await rejects(
          codexMaintenanceCapability.executeOperation(workspace.root, context, {
            config: desired,
            profile,
            operation: foreignOperation,
            recoveringAffectedOperation: false,
          }),
          failsWith("operation", "$operation"),
        );
      }
    },
  );
});
