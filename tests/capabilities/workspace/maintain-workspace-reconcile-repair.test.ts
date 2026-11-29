import { deepEqual, equal, rejects } from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  constants,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import { type TestContext, test } from "node:test";
import { WINDOW_BINDING_TOOL } from "../../../src/capabilities/endpoint/tool.js";
import { STATUS_TOOL, VERIFY_TOOL } from "../../../src/capabilities/observation/tool.js";
import { MAINTAIN_WORKSPACE_TOOL } from "../../../src/capabilities/workspace/tool.js";
import { filesystemMutation } from "../../../src/foundation/filesystem/filesystem-mutation.js";
import { RootedDirectory } from "../../../src/foundation/filesystem/rooted-directory.js";
import { parseUtcInstant } from "../../../src/foundation/time/utc-instant.js";
import { isWakeflowError } from "../../../src/kernel/error.js";
import { writeHostHookObservation } from "../../../src/kernel/hook-observations.js";
import { createMinimalWakeflowFreshConfigSelection } from "../../configuration/wakeflow-fresh-config-selection.fixture.js";
import { useDisposableDurability } from "../../support/disposable-durability.js";
import {
  failWorkspaceLockAcquisition,
  makeWorkspaceLockBusyAndExpired,
} from "../../support/expired-lock-wait.js";
import { CODEX_TEST_HOST_RUNTIME } from "../../support/host-runtimes.js";

useDisposableDurability();

/**
 * 能力级 given-when-then（能力卡 1 §1.4 自动修复）：fresh 之后删掉 Wakeflow 拥有的静态目录
 * ——支撑面 scaffold、宿主 capability 目录、活动布局与看板、ledger 固定容器——reconcile 只补齐
 * 它们，apply 后再次 reconcile 零步；scaffold 位置被文件占用时只报告不覆盖。
 */

async function fixture(t: TestContext): Promise<string> {
  const absolutePath = realpathSync(
    mkdtempSync(path.join(os.tmpdir(), "wakeflow-maintain-repair-")),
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

function stepKinds(result: unknown): readonly string[] {
  const plan = (result as { plan?: { steps?: readonly { stepKind?: string }[] } | null }).plan;
  return (plan?.steps ?? []).map((step) => step.stepKind ?? "<host-step>");
}

async function reconcilePreview(root: string) {
  return MAINTAIN_WORKSPACE_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
    root,
    action: "reconcile",
    mode: "preview",
    request: {},
  });
}

/** 观察侧（G6）：status 里该窗口的投影新鲜度，verify 里 window-runtime-projection 门的 [status, code]。 */
async function observeProjection(root: string, windowId: string) {
  const status = await STATUS_TOOL.run(CODEX_TEST_HOST_RUNTIME, { root });
  const verify = await VERIFY_TOOL.run(CODEX_TEST_HOST_RUNTIME, { root });
  const gate = verify.gates.find((entry) => entry.name === "window-runtime-projection");
  return {
    window: status.windows.find((entry) => entry.windowId === windowId)?.projection ?? null,
    domain: status.domains.windowRuntime.status,
    maintenanceNext: status.nextActions.some(
      (action) => action.tool === "wakeflow_maintain_workspace",
    ),
    gate: [gate?.status ?? null, gate?.code ?? null] as const,
  };
}

test("maintain_workspace reconcile repairs missing Wakeflow-owned static directories and stays no-op afterwards", async (t) => {
  const root = await fixture(t);
  const fresh = { root, action: "fresh-initialize", request: { selection: selection() } } as const;
  const preview = await MAINTAIN_WORKSPACE_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
    ...fresh,
    mode: "preview",
  });
  equal(preview.status, "ready");
  const applied = await MAINTAIN_WORKSPACE_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
    ...fresh,
    mode: "apply",
    planDigest: preview.planDigest as string,
  });
  equal(applied.status, "completed");

  const drafts = path.join(root, "Design", "drafts");
  const harnesses = path.join(root, "Test", "harnesses");
  const fixtures = path.join(root, "Test", "fixtures");
  // 复审 J5：Codex 的 capability 目录只剩 pod 回执目录（0700）。
  const podReceipts = path.join(root, ".wakeflow-local", "runtime", "hosts", "codex", "pods");
  const boardIndex = path.join(root, ".wakeflow-active", "current", "board", "index.md");
  const archives = path.join(root, "Ledger", "archives");
  for (const directory of [drafts, harnesses, fixtures, podReceipts, archives]) {
    equal(statSync(directory).isDirectory(), true, `fresh must create ${path.basename(directory)}`);
  }
  equal(existsSync(boardIndex), true);
  equal(statSync(drafts).mode & 0o777, 0o755);
  // Wakeflow 管理的支撑面根各有一份只含宿主本机设置路径的 .gitignore 托管块。
  const designIgnore = path.join(root, "Design", ".gitignore");
  const designIgnoreText = readFileSync(designIgnore, "utf8");
  equal(
    designIgnoreText.includes("component=support-ignore owner=workspace-ignore-integration"),
    true,
  );
  equal(designIgnoreText.includes("/.claude/settings.local.json"), true);
  equal(existsSync(path.join(root, "Test", ".gitignore")), true);

  // 健康工作区：零步。
  const healthy = await reconcilePreview(root);
  equal(healthy.status, "ready");
  deepEqual(stepKinds(healthy), []);

  rmSync(drafts, { recursive: true });
  rmSync(harnesses, { recursive: true });
  rmSync(podReceipts, { recursive: true });
  rmSync(path.join(root, ".wakeflow-active", "current"), { recursive: true });
  rmSync(archives, { recursive: true });
  rmSync(designIgnore);
  const repair = await reconcilePreview(root);
  equal(repair.status, "ready");
  deepEqual([...repair.next.blockers], []);
  deepEqual(stepKinds(repair), [
    "materialize-active-layout",
    "initialize-requirement-board",
    "materialize-ledger-layout",
    "materialize-host-capability-layout",
    "materialize-support-root",
    "materialize-support-root",
    "recompose-support-gitignore",
  ]);
  equal(existsSync(drafts), false, "preview must not write");
  equal(existsSync(designIgnore), false, "preview must not write");

  const repaired = await MAINTAIN_WORKSPACE_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
    root,
    action: "reconcile",
    mode: "apply",
    request: {},
    planDigest: repair.planDigest as string,
  });
  equal(repaired.status, "completed");
  for (const directory of [drafts, harnesses, fixtures, podReceipts, archives]) {
    equal(
      statSync(directory).isDirectory(),
      true,
      `reconcile must restore ${path.basename(directory)}`,
    );
    equal(statSync(directory).mode & 0o777, directory === podReceipts ? 0o700 : 0o755);
  }
  equal(existsSync(boardIndex), true);
  equal(readFileSync(designIgnore, "utf8"), designIgnoreText);
  equal(
    readFileSync(path.join(root, "wakeflow.config.json"), "utf8").includes('"programId"'),
    true,
  );

  const again = await reconcilePreview(root);
  equal(again.status, "ready");
  deepEqual(stepKinds(again), []);
  const noop = await MAINTAIN_WORKSPACE_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
    root,
    action: "reconcile",
    mode: "apply",
    request: {},
    planDigest: again.planDigest as string,
  });
  equal(noop.status, "no-op");

  // 支撑面 .gitignore 托管块被手改：只报告，不覆盖。
  writeFileSync(
    designIgnore,
    designIgnoreText.replace(
      "/.claude/settings.local.json",
      "/.claude/settings.local.json\n/edited",
    ),
  );
  const tampered = await reconcilePreview(root);
  equal(tampered.status, "blocked");
  equal(tampered.next.blockers.includes("support-gitignore-envelope"), true);
  writeFileSync(designIgnore, designIgnoreText);

  // scaffold 位置被普通文件占用：只报告，不覆盖。
  rmSync(drafts, { recursive: true });
  writeFileSync(drafts, "not a directory\n");
  const conflict = await reconcilePreview(root);
  equal(conflict.status, "blocked");
  equal(conflict.next.blockers.includes("support-root-conflict"), true);
  equal(readFileSync(drafts, "utf8"), "not a directory\n");
});

function projectionSteps(result: unknown): readonly string[] {
  const plan = (
    result as {
      plan?: { steps?: readonly { operationKind?: string; targetKey?: string }[] } | null;
    }
  ).plan;
  return (plan?.steps ?? [])
    .filter((step) => step.operationKind === "window-runtime-projection")
    .map((step) => step.targetKey ?? "");
}

test("maintain_workspace reconcile rebuilds a missing or stale registered window projection and only reports an unsafe one", async (t) => {
  const root = await fixture(t);
  const fresh = { root, action: "fresh-initialize", request: { selection: selection() } } as const;
  const preview = await MAINTAIN_WORKSPACE_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
    ...fresh,
    mode: "preview",
  });
  await MAINTAIN_WORKSPACE_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
    ...fresh,
    mode: "apply",
    planDigest: preview.planDigest as string,
  });
  const intent = (
    preview.launchIntents as unknown as readonly {
      windowId: string;
      intentDigest: string;
      root: { configuredPlacement: string };
    }[]
  )[0];
  if (intent === undefined) throw new Error("Expected a launch intent.");
  const rooted = await RootedDirectory.open(root);
  t.after(() => rooted.close());
  const handle = { kind: "codex-thread", value: "codex-host-owned-thread:opaque-repair" };
  await writeHostHookObservation(rooted, {
    hostId: "codex",
    event: "session-start",
    sessionId: handle.value,
    cwd: root,
    recordedAt: parseUtcInstant("2026-09-21T09:58:00.000Z"),
  });
  const registered = await WINDOW_BINDING_TOOL.run(
    CODEX_TEST_HOST_RUNTIME,
    {
      root,
      operation: "register",
      windowId: intent.windowId,
      observation: {
        handle,
        launchIntentDigest: intent.intentDigest,
        observedAt: "2026-09-21T09:59:00.000Z",
      },
    },
    {
      clock: () => parseUtcInstant("2026-09-21T10:00:00.000Z"),
      uuidFactory: () => "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    },
  );
  if (registered.kind !== "WakeflowWindowBindingMutation") throw new Error("Expected a mutation.");
  equal(registered.disposition, "registered");
  const projectionPath = path.join(
    root,
    ".wakeflow-local/runtime/hosts/codex/projections/window-runtime",
    `${intent.windowId}.json`,
  );
  const registeredDocument = readFileSync(projectionPath, "utf8");
  equal(registeredDocument.includes('"registered"'), true);

  // 登记后的健康工作区：零步；观察侧投影 current、门 pass、下一步不指向维护。
  const healthy = await reconcilePreview(root);
  equal(healthy.status, "ready");
  deepEqual(stepKinds(healthy), []);
  deepEqual(await observeProjection(root, intent.windowId), {
    window: "current",
    domain: "observed",
    maintenanceNext: false,
    gate: ["pass", null],
  });

  // 投影缺失：一条宿主操作，apply 后逐字节复原为 registered 投影；
  // 观察侧（G6，§13.111）逐窗口报 missing、门 fail 点名窗口、下一步指向维护。
  rmSync(projectionPath);
  const missing = await reconcilePreview(root);
  equal(missing.status, "ready");
  deepEqual(projectionSteps(missing), [intent.windowId]);
  equal(existsSync(projectionPath), false, "preview must not write");
  deepEqual(await observeProjection(root, intent.windowId), {
    window: "missing",
    domain: "observed",
    maintenanceNext: true,
    gate: ["fail", `codex:${intent.windowId}:missing`],
  });
  const restored = await MAINTAIN_WORKSPACE_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
    root,
    action: "reconcile",
    mode: "apply",
    request: {},
    planDigest: missing.planDigest as string,
  });
  equal(restored.status, "completed");
  equal(readFileSync(projectionPath, "utf8"), registeredDocument);
  equal(statSync(projectionPath).mode & 0o777, 0o600);

  // 投影过期（合法 JSON、内容不同）：同样重建。
  writeFileSync(projectionPath, registeredDocument.replace('"registered"', '"unregistered"'));
  const stale = await reconcilePreview(root);
  deepEqual(projectionSteps(stale), [intent.windowId]);
  const refreshed = await MAINTAIN_WORKSPACE_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
    root,
    action: "reconcile",
    mode: "apply",
    request: {},
    planDigest: stale.planDigest as string,
  });
  equal(refreshed.status, "completed");
  equal(readFileSync(projectionPath, "utf8"), registeredDocument);
  deepEqual(stepKinds(await reconcilePreview(root)), []);

  // 投影读不出：只报告，不覆盖；观察侧报 unsafe、门 fail，但下一步不指向维护（reconcile 修不了）。
  writeFileSync(projectionPath, "not a projection\n");
  const unsafe = await reconcilePreview(root);
  equal(unsafe.status, "blocked");
  equal(
    unsafe.next.blockers.includes("host:codex:codex-maintenance:window-runtime-projection-unsafe"),
    true,
  );
  equal(readFileSync(projectionPath, "utf8"), "not a projection\n");
  deepEqual(await observeProjection(root, intent.windowId), {
    window: "unsafe",
    domain: "observed",
    maintenanceNext: false,
    gate: ["fail", `codex:${intent.windowId}:unsafe`],
  });
});

test("maintain_workspace reconcile rebuilds a missing ledger root, a missing host runtime root, a missing maintenance protocol root and a deleted .wakeflow-local", async (t) => {
  const root = await fixture(t);
  const fresh = { root, action: "fresh-initialize", request: { selection: selection() } } as const;
  const preview = await MAINTAIN_WORKSPACE_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
    ...fresh,
    mode: "preview",
  });
  await MAINTAIN_WORKSPACE_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
    ...fresh,
    mode: "apply",
    planDigest: preview.planDigest as string,
  });

  rmSync(path.join(root, "Ledger"), { recursive: true });
  const missingLedger = await reconcilePreview(root);
  equal(missingLedger.status, "ready");
  deepEqual(stepKinds(missingLedger), ["materialize-ledger-layout"]);
  const rebuilt = await MAINTAIN_WORKSPACE_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
    root,
    action: "reconcile",
    mode: "apply",
    request: {},
    planDigest: missingLedger.planDigest as string,
  });
  equal(rebuilt.status, "completed");
  for (const container of ["requirements", "transactions", "archives"]) {
    equal(statSync(path.join(root, "Ledger", container)).isDirectory(), true);
  }

  // 宿主运行时根整个缺失由对账重建（§13.114 D2）：先补目录骨架与未登记投影，再补 capability 目录。
  const hostsRoot = path.join(root, ".wakeflow-local", "runtime", "hosts");
  rmSync(hostsRoot, { recursive: true });
  const missingRuntime = await reconcilePreview(root);
  equal(missingRuntime.status, "ready", JSON.stringify(missingRuntime.next.blockers));
  deepEqual(stepKinds(missingRuntime), [
    "publish-unregistered-window-runtime",
    "materialize-host-capability-layout",
  ]);
  equal(existsSync(hostsRoot), false, "preview must not write");
  const runtimeRebuilt = await MAINTAIN_WORKSPACE_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
    root,
    action: "reconcile",
    mode: "apply",
    request: {},
    planDigest: missingRuntime.planDigest as string,
  });
  equal(runtimeRebuilt.status, "completed");
  const projectionsRoot = path.join(hostsRoot, "codex", "projections", "window-runtime");
  for (const intent of preview.launchIntents as unknown as readonly { windowId: string }[]) {
    equal(existsSync(path.join(projectionsRoot, `${intent.windowId}.json`)), true);
  }
  equal(statSync(path.join(hostsRoot, "codex", "pods")).isDirectory(), true);
  // 复审 J5：无人使用的 operations 目录不再创建。
  equal(existsSync(path.join(hostsRoot, "codex", "operations")), false);
  deepEqual(stepKinds(await reconcilePreview(root)), []);

  // 维护协议根缺失而其他 Wakeflow 目录仍在：gate 以 repair 模式引导，预览只剩协议步骤。
  const protocolRoot = path.join(root, ".wakeflow-local", "runtime", "maintenance");
  rmSync(protocolRoot, { recursive: true });
  const missingProtocol = await reconcilePreview(root);
  equal(missingProtocol.status, "ready", JSON.stringify(missingProtocol.next.blockers));
  deepEqual(stepKinds(missingProtocol), ["materialize-local-protocol"]);
  const protocolRebuilt = await MAINTAIN_WORKSPACE_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
    root,
    action: "reconcile",
    mode: "apply",
    request: {},
    planDigest: missingProtocol.planDigest as string,
  });
  equal(protocolRebuilt.status, "completed");
  equal(statSync(path.join(protocolRoot, "transactions")).isDirectory(), true);
  deepEqual(stepKinds(await reconcilePreview(root)), []);

  // 整个 .wakeflow-local 缺失：一次对账重建协议根、共享协调目录、宿主运行时骨架与 capability 目录。
  rmSync(path.join(root, ".wakeflow-local"), { recursive: true });
  const missingLocal = await reconcilePreview(root);
  equal(missingLocal.status, "ready", JSON.stringify(missingLocal.next.blockers));
  for (const kind of [
    "materialize-local-protocol",
    "publish-unregistered-window-runtime",
    "materialize-host-capability-layout",
  ]) {
    equal(stepKinds(missingLocal).includes(kind), true, `${kind} missing from the plan`);
  }
  const localRebuilt = await MAINTAIN_WORKSPACE_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
    root,
    action: "reconcile",
    mode: "apply",
    request: {},
    planDigest: missingLocal.planDigest as string,
  });
  equal(localRebuilt.status, "completed");
  equal(statSync(path.join(protocolRoot, "transactions")).isDirectory(), true);
  equal(statSync(projectionsRoot).isDirectory(), true);
  deepEqual(stepKinds(await reconcilePreview(root)), []);
});

test("a zero-step reconcile rewrites a stale board index so an upgraded renderer never leaves board-consistency red（G11，§13.209）", async (t) => {
  const root = await fixture(t);
  const fresh = { root, action: "fresh-initialize", request: { selection: selection() } } as const;
  const preview = await MAINTAIN_WORKSPACE_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
    ...fresh,
    mode: "preview",
  });
  const applied = await MAINTAIN_WORKSPACE_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
    ...fresh,
    mode: "apply",
    planDigest: preview.planDigest as string,
  });
  equal(applied.status, "completed");
  const boardIndex = path.join(root, ".wakeflow-active", "current", "board", "index.md");
  const current = readFileSync(boardIndex, "utf8");
  // 一份旧渲染：上一版标记、少两列；认领状态文件本身没有变。
  writeFileSync(
    boardIndex,
    current
      .replace("board-projection:v2", "board-projection:v1")
      .replace("| Type | Testing | Parked | Published |", "| Type | Published |"),
  );
  const stale = await VERIFY_TOOL.run(CODEX_TEST_HOST_RUNTIME, { root });
  const staleGate = stale.gates.find((entry) => entry.name === "board-consistency");
  deepEqual([staleGate?.status, staleGate?.code], ["fail", "index-stale"]);
  equal(stale.next.frontier, "workspace-maintenance");

  const reconcile = await reconcilePreview(root);
  equal(reconcile.status, "ready");
  deepEqual(stepKinds(reconcile), []);
  equal(
    readFileSync(boardIndex, "utf8").includes("board-projection:v1"),
    true,
    "preview writes nothing",
  );
  const repaired = await MAINTAIN_WORKSPACE_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
    root,
    action: "reconcile",
    mode: "apply",
    request: {},
    planDigest: reconcile.planDigest as string,
  });
  equal(repaired.status, "no-op");
  equal(readFileSync(boardIndex, "utf8"), current);
  const healthy = await VERIFY_TOOL.run(CODEX_TEST_HOST_RUNTIME, { root });
  equal(healthy.gates.find((entry) => entry.name === "board-consistency")?.status, "pass");
});

test("the maintenance gate that cannot be taken: a wait that runs out is a retryable concurrency-conflict/maintenance-gate, a volume without advisory locks is a non-retryable io-failure/maintenance-gate; nothing is written either way (L24)", async (t) => {
  const root = await fixture(t);
  const fresh = { root, action: "fresh-initialize", request: { selection: selection() } } as const;
  const preview = await MAINTAIN_WORKSPACE_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
    ...fresh,
    mode: "preview",
  });
  await MAINTAIN_WORKSPACE_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
    ...fresh,
    mode: "apply",
    planDigest: preview.planDigest as string,
  });
  const drafts = path.join(root, "Design", "drafts");
  rmSync(drafts, { recursive: true });
  const planned = await reconcilePreview(root);
  deepEqual(stepKinds(planned), ["materialize-support-root"]);
  const apply = () =>
    MAINTAIN_WORKSPACE_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
      root,
      action: "reconcile",
      mode: "apply",
      request: {},
      planDigest: planned.planDigest as string,
    });
  const refusedAs = (code: string, retryable: boolean) => (error: unknown) => {
    if (!isWakeflowError(error)) return false;
    deepEqual(
      [error.code, error.reason, error.path, error.retryable],
      [code, "maintenance-gate", "$request.root", retryable],
    );
    return true;
  };
  makeWorkspaceLockBusyAndExpired(t, "maintenance-gate");
  await rejects(apply(), refusedAs("concurrency-conflict", true));
  t.mock.restoreAll();
  failWorkspaceLockAcquisition(t, "maintenance-gate", "ENOTSUP");
  await rejects(apply(), refusedAs("io-failure", false));
  t.mock.restoreAll();
  equal(existsSync(drafts), false);
  equal((await apply()).status, "completed");
  equal(statSync(drafts).isDirectory(), true);
});

test("the board refresh after an apply swallows only contention: a contended refresh still completes the apply, any other refresh failure fails it after its effects are written (A6)", async (t) => {
  const root = await fixture(t);
  const fresh = { root, action: "fresh-initialize", request: { selection: selection() } } as const;
  const preview = await MAINTAIN_WORKSPACE_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
    ...fresh,
    mode: "preview",
  });
  await MAINTAIN_WORKSPACE_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
    ...fresh,
    mode: "apply",
    planDigest: preview.planDigest as string,
  });
  const boardIndex = path.join(root, ".wakeflow-active", "current", "board", "index.md");
  const current = readFileSync(boardIndex, "utf8");
  const stale = current.replace("board-projection:v2", "board-projection:v1");
  const drafts = path.join(root, "Design", "drafts");
  const reconcileWithOneStep = async () => {
    writeFileSync(boardIndex, stale);
    rmSync(drafts, { recursive: true });
    const planned = await reconcilePreview(root);
    deepEqual(stepKinds(planned), ["materialize-support-root"]);
    return () =>
      MAINTAIN_WORKSPACE_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
        root,
        action: "reconcile",
        mode: "apply",
        request: {},
        planDigest: planned.planDigest as string,
      });
  };

  // 争用（看板的锁被占着、等到超时，刷新报可重试的 board-index-contended）：留给下一次刷新，apply 照常
  // 完成，索引还是旧的。只拦上锁的那一次打开（非阻塞）；维护的门在引导时只建锁文件、不上锁。
  const contended = await reconcileWithOneStep();
  makeWorkspaceLockBusyAndExpired(t, "requirement-board");
  equal((await contended()).status, "completed");
  equal(statSync(drafts).isDirectory(), true);
  equal(readFileSync(boardIndex, "utf8"), stale);
  t.mock.restoreAll();

  // 别的失败：效果已经写下，这次调用以刷新的失败结束；索引仍是旧的，下一次维护补齐。锁打不开不是争用
  // （io-failure/board-index-lock，L24），写不进索引是 board-index-write；内层原因都在 causeReason。
  const openLockFile = filesystemMutation.openLockFile;
  const rename = filesystemMutation.rename;
  for (const [injected, expected] of [
    ["lock", "io-failure/board-index-lock/$boardIndex/operation-failure"],
    ["write", "io-failure/board-index-write/$boardIndex/publish-failure"],
  ] as const) {
    const failing = await reconcileWithOneStep();
    t.mock.method(
      filesystemMutation,
      "openLockFile",
      async (target: string, flags: number, mode: number) => {
        if (
          injected === "lock" &&
          target.endsWith(`${path.sep}requirement-board.lock`) &&
          (flags & constants.O_NONBLOCK) !== 0
        ) {
          throw Object.assign(new Error("injected lock failure"), { code: "EIO" });
        }
        return openLockFile.call(filesystemMutation, target, flags, mode);
      },
    );
    t.mock.method(filesystemMutation, "rename", async (from: string, to: string) => {
      if (injected === "write" && to === boardIndex)
        throw Object.assign(new Error("injected write failure"), { code: "EIO" });
      return rename.call(filesystemMutation, from, to);
    });
    await rejects(failing(), (error: unknown) => {
      if (!isWakeflowError(error)) return false;
      const { causeReason } = error.toPublicDetails();
      equal(`${error.code}/${error.reason}/${error.path}/${causeReason}`, expected);
      return true;
    });
    equal(statSync(drafts).isDirectory(), true);
    equal(readFileSync(boardIndex, "utf8"), stale);
    t.mock.restoreAll();
  }
  const repaired = await MAINTAIN_WORKSPACE_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
    root,
    action: "reconcile",
    mode: "apply",
    request: {},
    planDigest: (await reconcilePreview(root)).planDigest as string,
  });
  equal(repaired.status, "no-op");
  equal(readFileSync(boardIndex, "utf8"), current);
});

test("a reconcile apply backfills the ledger's reading pages for archives that have none (I22, 1.4 stage 3): the history index and the page beside the archive", async (t) => {
  const root = await fixture(t);
  const fresh = { root, action: "fresh-initialize", request: { selection: selection() } } as const;
  const preview = await MAINTAIN_WORKSPACE_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
    ...fresh,
    mode: "preview",
  });
  await MAINTAIN_WORKSPACE_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
    ...fresh,
    mode: "apply",
    planDigest: preview.planDigest as string,
  });
  const ledger = path.join(root, "Ledger");
  // Fresh 初始化不在空账本里凭空放一份历史索引。
  equal(existsSync(path.join(ledger, "history.md")), false);

  // 一份升级前封存的归档：只有清单与身份，旁边没有页面。
  const demandId = "demand_abababab-abab-4bab-8bab-abababababab";
  const archive = path.join(ledger, "archives", demandId, "0000000007");
  mkdirSync(path.join(archive, "payload"), { recursive: true });
  writeFileSync(
    path.join(archive, "manifest.json"),
    `${JSON.stringify(
      {
        archivedAt: "2026-09-18T04:05:06Z",
        manifestDigest: `sha256:${"a".repeat(64)}`,
        outcome: "completed",
        terminalEvent: {
          eventId: "demand-event_cdcdcdcd-cdcd-4dcd-8dcd-cdcdcdcdcdcd",
          streamRevision: 7,
        },
      },
      null,
      2,
    )}\n`,
  );
  writeFileSync(
    path.join(archive, "payload", "identity.json"),
    `${JSON.stringify({ demandType: "requirement", title: "Archived before the upgrade" }, null, 2)}\n`,
  );

  const reconcile = await reconcilePreview(root);
  equal(existsSync(path.join(ledger, "history.md")), false, "preview writes nothing");
  await MAINTAIN_WORKSPACE_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
    root,
    action: "reconcile",
    mode: "apply",
    request: {},
    planDigest: reconcile.planDigest as string,
  });
  const history = readFileSync(path.join(ledger, "history.md"), "utf8");
  equal(
    history.includes(
      `| 2026-09-18T04:05:06Z | Archived before the upgrade | requirement | completed | [\`${demandId}\`](archives/${demandId}/0000000007.md) |`,
    ),
    true,
    history,
  );
  const page = readFileSync(path.join(ledger, "archives", demandId, "0000000007.md"), "utf8");
  equal(page.startsWith("# Demand: Archived before the upgrade\n"), true, page);
  // 这份合成归档没有事件提交：页面照样出，并说出读不出的部分。
  equal(page.includes("The review history in this archive could not be read"), true);
  // 页面与索引不让校验变红：账本布局的门只看三个固定容器。
  const verified = await VERIFY_TOOL.run(CODEX_TEST_HOST_RUNTIME, { root });
  equal(verified.gates.find((entry) => entry.name === "ledger-layout")?.status, "pass");
});
