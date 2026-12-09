import { deepEqual, equal, rejects } from "node:assert/strict";
import {
  chmodSync,
  linkSync,
  mkdirSync,
  mkdtempSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";

import {
  callerControllerPodId,
  readWakeflowConfigAuthoritySnapshot,
  WakeflowConfigAuthoritySnapshotError,
  type WakeflowConfigAuthoritySnapshotErrorReason,
} from "../../src/configuration/wakeflow-config-authority-snapshot.js";
import type { WakeflowDurableId } from "../../src/contracts/identity/wakeflow-durable-id.js";
import { RootedDirectory } from "../../src/foundation/filesystem/rooted-directory.js";
import { OperationAbortedError } from "../../src/foundation/node/abort-signal.js";
import { useDisposableDurability } from "../support/disposable-durability.js";
import {
  createMinimalWakeflowConfig,
  serializeWakeflowConfigFixture,
} from "./wakeflow-config.fixture.js";

useDisposableDurability();

/**
 * 级别 2（能力目录里一次性根上的真实读）：配置权威快照。一次稳定的工作区读把源与配置的摘要绑在一起；字段顺序漂移、
 * 编码、JSON、Schema 与源节点策略各自失败；配置的符号链接与硬链接别名、重叠或符号链接的已配置根在快照发布之前失败；
 * 读可以取消。最后一个用例是纯逻辑：`callerControllerPodId`（1.4.12 批 E3a）只在调用者是 Controller、它的 pod 在这份
 * 快照里时给出 pod——建 Demand、快速 Demand 与 status 都只问它。
 */

interface WorkspaceFixture {
  readonly temporaryRoot: string;
  readonly workspaceRoot: string;
  readonly configPath: string;
}

function createWorkspace(value: unknown = createMinimalWakeflowConfig()): WorkspaceFixture {
  const temporaryRoot = realpathSync(
    mkdtempSync(path.join(os.tmpdir(), "wakeflow-config-authority-ts-")),
  );
  const workspaceRoot = path.join(temporaryRoot, "WakeflowProgram");
  mkdirSync(workspaceRoot);
  mkdirSync(path.join(temporaryRoot, "ProductA"));
  mkdirSync(path.join(temporaryRoot, "wakeflow-ledger"));
  const configPath = path.join(workspaceRoot, "wakeflow.config.json");
  writeFileSync(configPath, serializeWakeflowConfigFixture(value), {
    mode: 0o644,
  });
  chmodSync(configPath, 0o644);
  return { temporaryRoot, workspaceRoot, configPath };
}

async function expectSnapshotError(
  action: () => unknown | Promise<unknown>,
  reason: WakeflowConfigAuthoritySnapshotErrorReason,
): Promise<void> {
  let caught: unknown;
  try {
    await action();
  } catch (error: unknown) {
    caught = error;
  }
  if (!(caught instanceof WakeflowConfigAuthoritySnapshotError)) {
    throw new Error("Expected WakeflowConfigAuthoritySnapshotError.");
  }
  equal(caught.code, "wakeflow-config-authority-snapshot");
  equal(caught.reason, reason);
}

test("snapshot binds the current source/config digests to one stable workspace read", async () => {
  const fixture = createWorkspace();
  const root = await RootedDirectory.open(fixture.workspaceRoot);
  try {
    const snapshot = await readWakeflowConfigAuthoritySnapshot(root);
    equal(snapshot.workspaceRoot, fixture.workspaceRoot);
    equal(snapshot.source.resourcePath, "wakeflow.config.json");
    equal(snapshot.source.byteCount, 2590);
    equal(
      snapshot.source.digest,
      "sha256:a3ae4fe74b7742b4178bf9f8bbc9f941bb3f8546a174e1a6d1bc16e037bc6cfb",
    );
    equal(
      snapshot.configDigest,
      "sha256:115f2fce6f298833110938bb63278a1425ede2f57534ec57fcb0e9d6e5b1f9c9",
    );
    equal(snapshot.indexes.controllerWindow.role, "controller");
    equal(snapshot.ledgerRoot, path.join(fixture.temporaryRoot, "wakeflow-ledger"));
    equal(
      snapshot.placements.roots.find(
        (entry) => entry.key === "repository.repository_22222222-2222-4222-8222-222222222222.root",
      )?.state,
      "present",
    );
    equal(Object.isFrozen(snapshot), true);
    equal(Object.isFrozen(snapshot.source), true);
  } finally {
    await root.close();
    rmSync(fixture.temporaryRoot, { recursive: true, force: true });
  }
});

test("domain field-order drift is rejected instead of becoming another config representation", async () => {
  const value = createMinimalWakeflowConfig();
  const fixture = createWorkspace(value);
  const root = await RootedDirectory.open(fixture.workspaceRoot);
  try {
    await readWakeflowConfigAuthoritySnapshot(root);
    const reordered = Object.fromEntries(Object.entries(value).reverse());
    writeFileSync(fixture.configPath, `${JSON.stringify(reordered, null, 2)}\n`);
    await expectSnapshotError(() => readWakeflowConfigAuthoritySnapshot(root), "representation");
  } finally {
    await root.close();
    rmSync(fixture.temporaryRoot, { recursive: true, force: true });
  }
});

test("encoding, JSON, Schema and source node policy remain distinct failures", async () => {
  const scenarios: Array<{
    readonly reason: WakeflowConfigAuthoritySnapshotErrorReason;
    readonly prepare: (fixture: WorkspaceFixture) => void;
  }> = [
    {
      reason: "encoding",
      prepare: (fixture) => writeFileSync(fixture.configPath, Buffer.from([0xc3, 0x28])),
    },
    {
      reason: "json",
      prepare: (fixture) => writeFileSync(fixture.configPath, "{not-json}\n"),
    },
    {
      reason: "config",
      prepare: (fixture) =>
        writeFileSync(
          fixture.configPath,
          serializeWakeflowConfigFixture({
            ...createMinimalWakeflowConfig(),
            unknown: true,
          }),
        ),
    },
    {
      reason: "source-policy",
      prepare: (fixture) => chmodSync(fixture.configPath, 0o700),
    },
    {
      reason: "source-policy",
      prepare: (fixture) => chmodSync(fixture.configPath, 0o600),
    },
  ];
  for (const scenario of scenarios) {
    const fixture = createWorkspace();
    const root = await RootedDirectory.open(fixture.workspaceRoot);
    try {
      scenario.prepare(fixture);
      await expectSnapshotError(() => readWakeflowConfigAuthoritySnapshot(root), scenario.reason);
    } finally {
      await root.close();
      rmSync(fixture.temporaryRoot, { recursive: true, force: true });
    }
  }
});

test("config symlink and hard-link aliases cannot become authority", async () => {
  const linked = createWorkspace();
  const linkedRoot = await RootedDirectory.open(linked.workspaceRoot);
  try {
    const target = path.join(linked.temporaryRoot, "config-target.json");
    rmSync(linked.configPath);
    writeFileSync(target, serializeWakeflowConfigFixture(createMinimalWakeflowConfig()));
    symlinkSync(target, linked.configPath);
    await expectSnapshotError(() => readWakeflowConfigAuthoritySnapshot(linkedRoot), "source");
  } finally {
    await linkedRoot.close();
    rmSync(linked.temporaryRoot, { recursive: true, force: true });
  }

  const hardlinked = createWorkspace();
  const hardlinkedRoot = await RootedDirectory.open(hardlinked.workspaceRoot);
  try {
    const target = path.join(hardlinked.temporaryRoot, "config-hardlink.json");
    rmSync(hardlinked.configPath);
    writeFileSync(target, serializeWakeflowConfigFixture(createMinimalWakeflowConfig()));
    chmodSync(target, 0o644);
    linkSync(target, hardlinked.configPath);
    await expectSnapshotError(
      () => readWakeflowConfigAuthoritySnapshot(hardlinkedRoot),
      "source-policy",
    );
  } finally {
    await hardlinkedRoot.close();
    rmSync(hardlinked.temporaryRoot, { recursive: true, force: true });
  }
});

test("overlapping and symlinked configured roots fail before snapshot publication", async () => {
  const overlapValue = createMinimalWakeflowConfig();
  (overlapValue.storage as Record<string, unknown>).ledgerRoot = ".wakeflow-active";
  const overlap = createWorkspace(overlapValue);
  const overlapRoot = await RootedDirectory.open(overlap.workspaceRoot);
  try {
    await expectSnapshotError(() => readWakeflowConfigAuthoritySnapshot(overlapRoot), "placement");
  } finally {
    await overlapRoot.close();
    rmSync(overlap.temporaryRoot, { recursive: true, force: true });
  }

  const symbolic = createWorkspace();
  const outside = path.join(symbolic.temporaryRoot, "outside-design");
  mkdirSync(outside);
  symlinkSync(outside, path.join(symbolic.workspaceRoot, "Design"), "dir");
  const symbolicRoot = await RootedDirectory.open(symbolic.workspaceRoot);
  try {
    await expectSnapshotError(() => readWakeflowConfigAuthoritySnapshot(symbolicRoot), "placement");
  } finally {
    await symbolicRoot.close();
    rmSync(symbolic.temporaryRoot, { recursive: true, force: true });
  }
});

test("snapshot reads support cancellation", async () => {
  const fixture = createWorkspace();
  const root = await RootedDirectory.open(fixture.workspaceRoot);
  try {
    const controller = new AbortController();
    controller.abort();
    await rejects(
      () =>
        readWakeflowConfigAuthoritySnapshot(root, {
          signal: controller.signal,
        }),
      OperationAbortedError,
    );
  } finally {
    await root.close();
    rmSync(fixture.temporaryRoot, { recursive: true, force: true });
  }
});

test("callerControllerPodId: a Controller whose pod is in the snapshot gives that pod; any other caller gives null", () => {
  const present = "pod_11111111-1111-4111-8111-111111111111" as WakeflowDurableId<"pod">;
  const gone = "pod_22222222-2222-4222-8222-222222222222" as WakeflowDurableId<"pod">;
  const snapshot = { indexes: { podById: { [present]: {} } } } as unknown as Parameters<
    typeof callerControllerPodId
  >[0];
  const caller = (role: "controller" | "design", podId: WakeflowDurableId<"pod">) => ({
    windowId: "window_33333333-3333-4333-8333-333333333333",
    role,
    podId,
    podPlacement: "worktree" as const,
  });
  deepEqual(
    [
      callerControllerPodId(snapshot, caller("controller", present)),
      callerControllerPodId(snapshot, caller("controller", gone)),
      callerControllerPodId(snapshot, caller("design", present)),
      callerControllerPodId(snapshot, null),
      callerControllerPodId(snapshot, undefined),
    ],
    [present, null, null, null, null],
  );
});
