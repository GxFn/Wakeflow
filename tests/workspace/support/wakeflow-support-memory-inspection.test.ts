import { deepEqual, equal } from "node:assert/strict";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import { type TestContext, test } from "node:test";

import {
  computeWakeflowConfigDigest,
  parseWakeflowConfig,
} from "../../../src/configuration/wakeflow-config.js";
import { parseWakeflowDurableIdOfKind } from "../../../src/contracts/identity/wakeflow-durable-id.js";
import { RootedDirectory } from "../../../src/foundation/filesystem/rooted-directory.js";
import { encodeUtf8 } from "../../../src/foundation/text/utf8.js";
import { codexWorkspaceHostResourceProfile } from "../../../src/hosts/codex/wakeflow-workspace-host-resource-profile.js";
import { createWakeflowManagedSupportResourceCatalog } from "../../../src/workspace/support/wakeflow-managed-support-resource-catalog.js";
import { materializeWakeflowManagedSupportRoot } from "../../../src/workspace/support/wakeflow-managed-support-root-materialization.js";
import { createWakeflowSupportMemoryAuthority } from "../../../src/workspace/support/wakeflow-support-memory-authority.js";
import {
  inspectWakeflowSupportMemory,
  WakeflowSupportMemoryInspectionError,
  type WakeflowSupportMemoryInspectionErrorReason,
} from "../../../src/workspace/support/wakeflow-support-memory-inspection.js";
import { createMinimalWakeflowConfig } from "../../configuration/wakeflow-config.fixture.js";
import { useDisposableDurability } from "../../support/disposable-durability.js";

useDisposableDurability();

/**
 * 级别 1（组件）：支撑面整文件记忆的检查在一次性根目录上读已有的记忆，判定准入、换新与拒绝，不写记忆。
 * 1.4.13 批 T（H57 ①）：1.4.12 的旧记忆经托管文字的历史准入，换成带"只是主 pod 的"补句的当前记忆。
 */

const DESIGN_ID = parseWakeflowDurableIdOfKind(
  "surface_33333333-3333-4333-8333-333333333333",
  "surface",
);

async function fixture(t: TestContext) {
  const container = realpathSync(
    mkdtempSync(path.join(os.tmpdir(), "wakeflow-support-memory-inspection-")),
  );
  const workspacePath = path.join(container, "Workspace");
  mkdirSync(workspacePath, { mode: 0o755 });
  const workspaceRoot = await RootedDirectory.open(workspacePath);
  const config = parseWakeflowConfig(createMinimalWakeflowConfig());
  const catalog = createWakeflowManagedSupportResourceCatalog(
    config,
    codexWorkspaceHostResourceProfile,
  );
  await materializeWakeflowManagedSupportRoot(workspaceRoot, {
    config,
    expectedConfigDigest: computeWakeflowConfigDigest(config),
    profile: codexWorkspaceHostResourceProfile,
    expectedCatalogDigest: catalog.catalogDigest,
    surfaceId: DESIGN_ID,
  });
  const supportPath = path.join(workspacePath, "Design");
  const supportRoot = await RootedDirectory.open(supportPath);
  t.after(async () => {
    await supportRoot.close();
    await workspaceRoot.close();
    rmSync(container, { recursive: true, force: true });
  });
  return Object.freeze({
    workspacePath,
    supportPath,
    memoryPath: path.join(supportPath, "AGENTS.md"),
    workspaceRoot,
    supportRoot,
  });
}

function config(language: "en" | "zh-Hans") {
  const value = createMinimalWakeflowConfig();
  (value.presentation as Record<string, unknown>).language = language;
  return parseWakeflowConfig(value);
}

function request(
  currentConfig: ReturnType<typeof config> | null,
  desiredConfig: ReturnType<typeof config>,
) {
  const catalog = createWakeflowManagedSupportResourceCatalog(
    desiredConfig,
    codexWorkspaceHostResourceProfile,
  );
  return Object.freeze({
    currentConfig,
    expectedCurrentConfigDigest:
      currentConfig === null ? null : computeWakeflowConfigDigest(currentConfig),
    desiredConfig,
    expectedDesiredConfigDigest: computeWakeflowConfigDigest(desiredConfig),
    profile: codexWorkspaceHostResourceProfile,
    expectedCatalogDigest: catalog.catalogDigest,
    surfaceId: DESIGN_ID,
  });
}

async function expectInspectionError(
  action: () => Promise<unknown>,
  reason: WakeflowSupportMemoryInspectionErrorReason,
  pathValue: string,
): Promise<void> {
  let caught: unknown;
  try {
    await action();
  } catch (error: unknown) {
    caught = error;
  }
  equal(caught instanceof WakeflowSupportMemoryInspectionError, true);
  if (caught instanceof WakeflowSupportMemoryInspectionError) {
    equal(caught.code, "wakeflow-support-memory-inspection");
    equal(caught.reason, reason);
    equal(caught.path, pathValue);
  }
}

test("Support memory inspection plans absent whole-file creation without writing", async (t) => {
  const workspace = await fixture(t);
  const desired = config("en");
  const inspected = await inspectWakeflowSupportMemory(
    workspace.workspaceRoot,
    workspace.supportRoot,
    request(null, desired),
  );
  equal(inspected.status, "publication-required");
  equal(inspected.source, null);
  equal(inspected.currentAuthority, null);
  equal(inspected.transition.disposition, "create-required");
  equal(inspected.operation.recipe, "deterministic-rewrite");
  equal(existsSync(workspace.memoryPath), false);
});

test("Support memory inspection admits exact language evolution and desired retry", async (t) => {
  const workspace = await fixture(t);
  const current = config("en");
  const desired = config("zh-Hans");
  const currentAuthority = createWakeflowSupportMemoryAuthority(
    current,
    codexWorkspaceHostResourceProfile,
    DESIGN_ID,
  );
  writeFileSync(workspace.memoryPath, currentAuthority.body, { mode: 0o644 });
  const operation = request(current, desired);

  const changing = await inspectWakeflowSupportMemory(
    workspace.workspaceRoot,
    workspace.supportRoot,
    operation,
  );
  equal(changing.status, "publication-required");
  equal(changing.transition.disposition, "replace-required");
  equal(changing.transition.sourceAuthority, "admitted-current");
  equal(
    Buffer.from(changing.transition.desiredBytes).includes(Buffer.from("Wakeflow Design 支持窗口")),
    true,
  );

  writeFileSync(workspace.memoryPath, changing.transition.desiredBytes, { mode: 0o644 });
  const currentInspection = await inspectWakeflowSupportMemory(
    workspace.workspaceRoot,
    workspace.supportRoot,
    operation,
  );
  equal(currentInspection.status, "current");
  equal(currentInspection.transition.sourceAuthority, "desired");
});

test("Support memory inspection admits the 1.4.12 memory without the primary-pod note and offers the current one (H57)", async (t) => {
  const notes = {
    en: " (primary pod only). In another pod, use the window ID in your delivery or find your pod and role in full status.",
    "zh-Hans":
      "（只是主 pod 的）。在别的 pod 里，以投递里的窗口 ID 为准，或在完整的 status 里按 pod 与角色找。",
  } as const;
  for (const language of ["en", "zh-Hans"] as const) {
    const workspace = await fixture(t);
    const current = config(language);
    const authority = createWakeflowSupportMemoryAuthority(
      current,
      codexWorkspaceHostResourceProfile,
      DESIGN_ID,
    );
    // The 1.4.12 memory is written here independently of the history table, so removing the
    // 1.4.13 history entry turns this inspection into unadmitted-source.
    equal(authority.body.split(notes[language]).length, 2, language);
    writeFileSync(workspace.memoryPath, authority.body.replace(notes[language], ""), {
      mode: 0o644,
    });
    const operation = request(current, current);

    const changing = await inspectWakeflowSupportMemory(
      workspace.workspaceRoot,
      workspace.supportRoot,
      operation,
    );
    equal(changing.status, "publication-required", language);
    equal(changing.transition.disposition, "replace-required", language);
    equal(changing.transition.sourceAuthority, "admitted-current", language);
    equal(Buffer.from(changing.transition.desiredBytes).toString("utf8"), authority.body, language);

    writeFileSync(workspace.memoryPath, changing.transition.desiredBytes, { mode: 0o644 });
    const settled = await inspectWakeflowSupportMemory(
      workspace.workspaceRoot,
      workspace.supportRoot,
      operation,
    );
    equal(settled.status, "current", language);
    equal(settled.transition.sourceAuthority, "desired", language);
  }
});

test("Support memory inspection rejects unknown bytes and node-policy drift", async (t) => {
  const workspace = await fixture(t);
  const desired = config("en");
  writeFileSync(workspace.memoryPath, "# User-owned unknown file\n", {
    mode: 0o644,
  });
  const before = readFileSync(workspace.memoryPath);
  await expectInspectionError(
    () =>
      inspectWakeflowSupportMemory(
        workspace.workspaceRoot,
        workspace.supportRoot,
        request(desired, desired),
      ),
    "unadmitted-source",
    "$source",
  );
  deepEqual(readFileSync(workspace.memoryPath), before);

  const authority = createWakeflowSupportMemoryAuthority(
    desired,
    codexWorkspaceHostResourceProfile,
    DESIGN_ID,
  );
  writeFileSync(workspace.memoryPath, encodeUtf8(authority.body), {
    mode: 0o644,
  });
  chmodSync(workspace.memoryPath, 0o600);
  await expectInspectionError(
    () =>
      inspectWakeflowSupportMemory(
        workspace.workspaceRoot,
        workspace.supportRoot,
        request(desired, desired),
      ),
    "source-policy",
    "$source",
  );
});
