import { deepEqual, equal } from "node:assert/strict";
import { chmodSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { type TestContext, test } from "node:test";

import {
  computeWakeflowConfigDigest,
  parseWakeflowConfig,
} from "../../../src/configuration/wakeflow-config.js";
import { RootedDirectory } from "../../../src/foundation/filesystem/rooted-directory.js";
import { encodeUtf8 } from "../../../src/foundation/text/utf8.js";
import { codexWorkspaceHostResourceProfile } from "../../../src/hosts/codex/wakeflow-workspace-host-resource-profile.js";
import { recomposeWakeflowManagedTextEnvelope } from "../../../src/workspace/managed-integration/wakeflow-managed-text-envelope.js";
import { createWakeflowProgramInstructionBodyAuthority } from "../../../src/workspace/managed-integration/wakeflow-program-instruction-body-authority.js";
import {
  inspectWakeflowProgramInstruction,
  WakeflowProgramInstructionInspectionError,
  type WakeflowProgramInstructionInspectionErrorReason,
} from "../../../src/workspace/managed-integration/wakeflow-program-instruction-inspection.js";
import { createWakeflowWorkspaceStaticResourceMatrix } from "../../../src/workspace/wakeflow-workspace-static-resource-matrix.js";
import { createMinimalWakeflowConfig } from "../../configuration/wakeflow-config.fixture.js";
import { useDisposableDurability } from "../../support/disposable-durability.js";

useDisposableDurability();

/**
 * 级别 1（组件）：程序指令块的检查在一次性根目录上读已有的指令文件，判定准入、重组与拒绝，不写盘。
 * 1.4.13 批 T（H57 ①）：1.4.12 的旧块经托管文字的历史准入，换成带"只是主 pod 的"补句的当前块。
 */

async function fixture(
  t: TestContext,
  source?: string | Uint8Array,
): Promise<
  Readonly<{
    readonly absolutePath: string;
    readonly instructionPath: string;
    readonly root: RootedDirectory;
  }>
> {
  const absolutePath = mkdtempSync(
    path.join(os.tmpdir(), "wakeflow-program-instruction-inspection-"),
  );
  const instructionPath = path.join(absolutePath, "AGENTS.md");
  if (source !== undefined) {
    writeFileSync(instructionPath, source, { mode: 0o644 });
  }
  const root = await RootedDirectory.open(absolutePath);
  t.after(async () => {
    await root.close();
    rmSync(absolutePath, { recursive: true, force: true });
  });
  return Object.freeze({ absolutePath, instructionPath, root });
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
  const matrix = createWakeflowWorkspaceStaticResourceMatrix(codexWorkspaceHostResourceProfile);
  return Object.freeze({
    matrix,
    expectedMatrixDigest: matrix.matrixDigest,
    profile: codexWorkspaceHostResourceProfile,
    currentConfig,
    expectedCurrentConfigDigest:
      currentConfig === null ? null : computeWakeflowConfigDigest(currentConfig),
    desiredConfig,
    expectedDesiredConfigDigest: computeWakeflowConfigDigest(desiredConfig),
  });
}

async function expectInspectionError(
  action: () => Promise<unknown>,
  reason: WakeflowProgramInstructionInspectionErrorReason,
  pathValue: string,
): Promise<void> {
  let caught: unknown;
  try {
    await action();
  } catch (error: unknown) {
    caught = error;
  }
  equal(caught instanceof WakeflowProgramInstructionInspectionError, true);
  if (caught instanceof WakeflowProgramInstructionInspectionError) {
    equal(caught.code, "wakeflow-program-instruction-inspection");
    equal(caught.reason, reason);
    equal(caught.path, pathValue);
  }
}

test("Program Instruction inspection is read-only for fresh and user-owned files", async (t) => {
  const desired = config("en");
  const absent = await fixture(t);
  const absentInspection = await inspectWakeflowProgramInstruction(
    absent.root,
    request(null, desired),
  );
  equal(absentInspection.status, "recompose-required");
  equal(absentInspection.source, null);
  equal(absentInspection.currentAuthority, null);
  equal(absentInspection.transition.sourceAuthority, "unmanaged");
  equal(absentInspection.transition.target?.disposition, "inserted");
  equal(existsSync(absent.instructionPath), false);

  const outside = "# User instructions\r\nKeep this text.\n";
  const userOwned = await fixture(t, outside);
  const before = readFileSync(userOwned.instructionPath);
  const userInspection = await inspectWakeflowProgramInstruction(
    userOwned.root,
    request(null, desired),
  );
  equal(userInspection.status, "recompose-required");
  equal(userInspection.transition.target?.disposition, "inserted");
  const targetBytes = userInspection.transition.target?.bytes;
  if (targetBytes === undefined) throw new Error("Expected target bytes.");
  deepEqual(targetBytes.subarray(0, before.byteLength), before);
  deepEqual(readFileSync(userOwned.instructionPath), before);
});

test("Program Instruction inspection admits an exact language transition and retry", async (t) => {
  const current = config("en");
  const desired = config("zh-Hans");
  const currentAuthority = createWakeflowProgramInstructionBodyAuthority(
    current,
    codexWorkspaceHostResourceProfile,
  );
  const source = recomposeWakeflowManagedTextEnvelope(
    encodeUtf8("# User section\n"),
    currentAuthority.envelopeTarget,
  ).bytes;
  const workspace = await fixture(t, source);
  const transitionRequest = request(current, desired);

  const inspected = await inspectWakeflowProgramInstruction(workspace.root, transitionRequest);
  equal(inspected.status, "recompose-required");
  equal(inspected.transition.sourceAuthority, "admitted-current");
  equal(inspected.transition.target?.disposition, "updated");
  equal(inspected.desiredAuthority.language, "zh-Hans");
  const desiredBytes = inspected.transition.target?.bytes;
  if (desiredBytes === undefined) throw new Error("Expected desired bytes.");
  equal(Buffer.from(desiredBytes).includes(Buffer.from("Wakeflow 程序指令")), true);

  writeFileSync(workspace.instructionPath, desiredBytes, { mode: 0o644 });
  const retried = await inspectWakeflowProgramInstruction(workspace.root, transitionRequest);
  equal(retried.status, "managed-current");
  equal(retried.transition.sourceAuthority, "desired");
  equal(retried.transition.target, null);
});

test("Program Instruction inspection admits the 1.4.12 block without the primary-pod note and offers the current one, keeping the outside text (H57)", async (t) => {
  const notes = {
    en: " (primary pod only). In another pod, use that pod's Controller window ID from full status.",
    "zh-Hans":
      "（只是主 pod 的）。在别的 pod 里，用完整的 status 里那个 pod 的 Controller 窗口 ID。",
  } as const;
  for (const language of ["en", "zh-Hans"] as const) {
    const current = config(language);
    const authority = createWakeflowProgramInstructionBodyAuthority(
      current,
      codexWorkspaceHostResourceProfile,
    );
    // The 1.4.12 body is written here independently of the history table, so removing the
    // 1.4.13 history entry turns this inspection into unknown-managed-body.
    equal(authority.body.split(notes[language]).length, 2, language);
    const retiredBody = authority.body.replace(notes[language], "");
    const source = recomposeWakeflowManagedTextEnvelope(encodeUtf8("# User section\n"), {
      ...authority.envelopeTarget,
      body: retiredBody,
    }).bytes;
    const workspace = await fixture(t, source);
    const operation = request(current, current);

    const inspected = await inspectWakeflowProgramInstruction(workspace.root, operation);
    equal(inspected.status, "recompose-required", language);
    equal(inspected.transition.sourceAuthority, "admitted-current", language);
    equal(inspected.transition.target?.disposition, "updated", language);
    const desiredBytes = inspected.transition.target?.bytes;
    if (desiredBytes === undefined) throw new Error("Expected desired bytes.");
    const desiredText = Buffer.from(desiredBytes).toString("utf8");
    equal(desiredText.startsWith("# User section\n"), true, language);
    equal(desiredText.includes(authority.body), true, language);

    writeFileSync(workspace.instructionPath, desiredBytes, { mode: 0o644 });
    const retried = await inspectWakeflowProgramInstruction(workspace.root, operation);
    equal(retried.status, "managed-current", language);
    equal(retried.transition.target, null, language);
  }
});

test("Program Instruction inspection rejects unknown managed text and source-policy drift", async (t) => {
  const desired = config("en");
  const authority = createWakeflowProgramInstructionBodyAuthority(
    desired,
    codexWorkspaceHostResourceProfile,
  );
  const unknown = recomposeWakeflowManagedTextEnvelope(new Uint8Array(), {
    ...authority.envelopeTarget,
    body: "## Unknown but marker-consistent body\n",
  }).bytes;
  const workspace = await fixture(t, unknown);
  await expectInspectionError(
    () => inspectWakeflowProgramInstruction(workspace.root, request(desired, desired)),
    "unknown-managed-body",
    "$source",
  );

  writeFileSync(workspace.instructionPath, authority.body, { mode: 0o644 });
  chmodSync(workspace.instructionPath, 0o600);
  await expectInspectionError(
    () => inspectWakeflowProgramInstruction(workspace.root, request(null, desired)),
    "source-policy",
    "$source",
  );
});
