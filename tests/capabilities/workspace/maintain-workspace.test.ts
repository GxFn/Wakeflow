import { deepEqual, equal, rejects } from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import { type TestContext, test } from "node:test";

import { MAINTAIN_WORKSPACE_TOOL } from "../../../src/capabilities/workspace/tool.js";
import { parseSha256Digest } from "../../../src/foundation/crypto/sha256.js";
import { RootedDirectory } from "../../../src/foundation/filesystem/rooted-directory.js";
import { parseUtcInstant } from "../../../src/foundation/time/utc-instant.js";
import { isWakeflowError } from "../../../src/kernel/error.js";
import { writeHostHookObservation } from "../../../src/kernel/hook-observations.js";
import { createIncidentId, recordIncident } from "../../../src/kernel/incident.js";
import { WAKEFLOW_ACTIVE_WORKSPACE_INDEX_REF } from "../../../src/kernel/layout.js";
import type { WakeflowHostMaintenanceCapability } from "../../../src/workspace/maintenance/wakeflow-host-maintenance-capability.js";
import { peekWakeflowMaintenanceIntentWriter } from "../../../src/workspace/maintenance/wakeflow-maintenance-execution-intent-store.js";
import { createMinimalWakeflowFreshConfigSelection } from "../../configuration/wakeflow-fresh-config-selection.fixture.js";
import { useDisposableDurability } from "../../support/disposable-durability.js";
import {
  CLAUDE_CODE_TEST_HOST_RUNTIME,
  CODEX_TEST_HOST_RUNTIME,
  withCurrentHost,
} from "../../support/host-runtimes.js";

useDisposableDurability();

/** Codex 测试宿主运行时换上给定的已装载制品根（维护的重叠护栏与过期守卫读它）。 */
function codexHostAt(artifactRoot: string | null) {
  return Object.freeze({ ...CODEX_TEST_HOST_RUNTIME, artifactRoot });
}

/**
 * 级别 2（能力）：效果型切片的 given-when-then：preview 零写并给出摘要；apply 重算计划，摘要漂移拒绝，
 * 相符执行；已初始化后旧摘要不再可用；reconcile 为 no-op；缺摘要与私有路径在边界拒绝；
 * 过期进程（有会话在更高版本的制品下启动过）的 preview 与 apply 被阻塞（1.2 计划 §3.6 C6）；
 * 预览之后写下的事故记录不算漂移（open-items Y23）。
 */

async function fixture(t: TestContext): Promise<string> {
  const absolutePath = realpathSync(
    mkdtempSync(path.join(os.tmpdir(), "wakeflow-maintain-slice-")),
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

function wakeflowFailure(code: string, reason: string, path?: string): (error: unknown) => boolean {
  return (error: unknown) =>
    isWakeflowError(error) &&
    error.code === code &&
    error.reason === reason &&
    (path === undefined || error.path === path);
}

test("maintain_workspace preview 零写给出摘要，apply 重算比对，漂移拒绝，reconcile no-op", async (t) => {
  const root = await fixture(t);
  const before = readdirSync(root).sort();
  const fresh = { root, action: "fresh-initialize", request: { selection: selection() } } as const;

  const preview = await MAINTAIN_WORKSPACE_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
    ...fresh,
    mode: "preview",
  });
  equal(preview.mode, "preview");
  equal(preview.status, "ready");
  equal(typeof preview.planDigest, "string");
  equal(preview.plan !== null, true);
  equal(preview.launchIntents.length, 4);
  deepEqual(
    { ...preview.next },
    {
      frontier: "workspace-maintenance-apply",
      owner: "user",
      suggestedTool: "wakeflow_maintain_workspace",
      blockers: [],
    },
  );
  deepEqual(readdirSync(root).sort(), before, "preview must not write");
  equal(JSON.stringify(preview).includes(root), false);
  const planDigest = preview.planDigest as string;

  await rejects(
    MAINTAIN_WORKSPACE_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
      ...fresh,
      mode: "apply",
      planDigest: `sha256:${"0".repeat(64)}`,
    }),
    wakeflowFailure("precondition-failed", "plan-drift", "$request.planDigest"),
  );
  deepEqual(readdirSync(root).sort(), before, "rejected apply must not write");

  const applied = await MAINTAIN_WORKSPACE_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
    ...fresh,
    mode: "apply",
    planDigest,
  });
  equal(applied.mode, "apply");
  equal(applied.status, "completed");
  equal(applied.planDigest, planDigest);
  equal(applied.next.frontier, "window-launch");
  // 开窗归执行维护的会话自己（Controller 或引导会话），与 status 的 pod-window-registration 同一 owner。
  equal(applied.next.owner, "controller");
  equal(applied.next.suggestedTool, "wakeflow_register_window_binding");
  equal(existsSync(path.join(root, "wakeflow.config.json")), true);
  equal(JSON.stringify(applied).includes(root), false);

  // 初始化完成后，同一摘要不再对应当前工作区上重算的计划。
  await rejects(
    MAINTAIN_WORKSPACE_TOOL.run(CODEX_TEST_HOST_RUNTIME, { ...fresh, mode: "apply", planDigest }),
    (error: unknown) =>
      isWakeflowError(error) &&
      error.code === "precondition-failed" &&
      (error.reason === "plan-drift" || error.reason === "plan-blocked"),
  );

  const reconcile = await MAINTAIN_WORKSPACE_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
    root,
    action: "reconcile",
    mode: "preview",
    request: {},
  });
  equal(reconcile.status, "ready");
  equal(reconcile.launchIntents.length, 0);
  const reconciled = await MAINTAIN_WORKSPACE_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
    root,
    action: "reconcile",
    mode: "apply",
    request: {},
    planDigest: reconcile.planDigest as string,
  });
  equal(reconciled.status, "no-op");
  equal(reconciled.operationId, null);
  deepEqual(
    { ...reconciled.next },
    { frontier: null, owner: "none", suggestedTool: null, blockers: [] },
  );
});

test("recover 做完一次被中断的 fresh-initialize（1.4.12 E2b，L01 F8）：结果带那次 apply 本该给的启动意图与开窗的 next", async (t) => {
  const root = await fixture(t);
  const fresh = { root, action: "fresh-initialize", request: { selection: selection() } } as const;
  const preview = await MAINTAIN_WORKSPACE_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
    ...fresh,
    mode: "preview",
  });
  if (preview.mode !== "preview" || preview.planDigest === null)
    throw new Error("Expected a ready fresh plan.");
  // 意图一落盘就取消：事务在第一步之前停下、意图留在盘上，像进程在那里被打断。
  const transactions = path.join(root, ".wakeflow-local", "runtime", "maintenance", "transactions");
  const controller = new AbortController();
  Object.defineProperty(controller.signal, "aborted", {
    get: () =>
      existsSync(transactions) &&
      readdirSync(transactions).some((name) => name.endsWith(".intent.json")),
  });
  const failure = await MAINTAIN_WORKSPACE_TOOL.run(
    CODEX_TEST_HOST_RUNTIME,
    { ...fresh, mode: "apply", planDigest: preview.planDigest },
    { signal: controller.signal },
  ).then(
    () => null,
    (error: unknown) => error,
  );
  if (!isWakeflowError(failure)) throw new Error("Expected the apply to be cut short.");
  deepEqual([failure.code, failure.reason], ["io-failure", "aborted"]);
  const operationId = failure.details?.operationId;
  if (typeof operationId !== "string") throw new Error("Expected the operation ID.");
  equal(existsSync(path.join(root, "wakeflow.config.json")), false);

  const recovered = await MAINTAIN_WORKSPACE_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
    root,
    mode: "recover",
    operationId,
  });
  if (recovered.mode !== "recover") throw new Error("Expected a recover result.");
  equal(recovered.status, "recovered");
  equal(existsSync(path.join(root, "wakeflow.config.json")), true);
  equal(recovered.launchIntents.length, 4);
  equal(recovered.launchSetDigest, preview.launchSetDigest);
  deepEqual(
    JSON.parse(JSON.stringify(recovered.launchIntents)),
    JSON.parse(JSON.stringify(preview.launchIntents)),
  );
  equal(recovered.next.frontier, "window-launch");
  equal(recovered.next.owner, "controller");
});

test("recover 做完一次被中断的、不换传输的 reconfigure（1.4.12 E2b 复审 S4）：那次 apply 本来就没有启动意图，结果也没有，next 为空", async (t) => {
  const root = await fixture(t);
  const fresh = { root, action: "fresh-initialize", request: { selection: selection() } } as const;
  const initial = await MAINTAIN_WORKSPACE_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
    ...fresh,
    mode: "preview",
  });
  await MAINTAIN_WORKSPACE_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
    ...fresh,
    mode: "apply",
    planDigest: initial.planDigest as string,
  });
  const desired = JSON.parse(readFileSync(path.join(root, "wakeflow.config.json"), "utf8")) as {
    program: { displayName: string };
  };
  desired.program.displayName = "After an interrupted reconfigure";
  const reconfigure = { root, action: "reconfigure", request: { desiredConfig: desired } } as const;
  const preview = await MAINTAIN_WORKSPACE_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
    ...reconfigure,
    mode: "preview",
  });
  if (preview.mode !== "preview" || preview.planDigest === null)
    throw new Error("Expected a ready reconfigure plan.");
  equal(preview.launchIntents.length, 0);
  const transactions = path.join(root, ".wakeflow-local", "runtime", "maintenance", "transactions");
  const controller = new AbortController();
  Object.defineProperty(controller.signal, "aborted", {
    get: () =>
      existsSync(transactions) &&
      readdirSync(transactions).some((name) => name.endsWith(".intent.json")),
  });
  const failure = await MAINTAIN_WORKSPACE_TOOL.run(
    CODEX_TEST_HOST_RUNTIME,
    { ...reconfigure, mode: "apply", planDigest: preview.planDigest },
    { signal: controller.signal },
  ).then(
    () => null,
    (error: unknown) => error,
  );
  if (!isWakeflowError(failure)) throw new Error("Expected the apply to be cut short.");
  const operationId = failure.details?.operationId;
  if (typeof operationId !== "string") throw new Error("Expected the operation ID.");

  const recovered = await MAINTAIN_WORKSPACE_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
    root,
    mode: "recover",
    operationId,
  });
  if (recovered.mode !== "recover") throw new Error("Expected a recover result.");
  equal(recovered.status, "recovered");
  deepEqual([...recovered.launchIntents], []);
  equal(recovered.launchSetDigest, null);
  equal(recovered.next.frontier, null);
});

test("预览与应用之间别的窗口写下一条事故记录不让 apply 以 plan-drift 拒绝（open-items Y23）：事故目录是可丢弃的诊断落点，计划摘要不盖它的内容；runtime 里别的写入照旧拒绝", async (t) => {
  const root = await fixture(t);
  const fresh = { root, action: "fresh-initialize", request: { selection: selection() } } as const;
  const initial = await MAINTAIN_WORKSPACE_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
    ...fresh,
    mode: "preview",
  });
  await MAINTAIN_WORKSPACE_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
    ...fresh,
    mode: "apply",
    planDigest: initial.planDigest as string,
  });
  const rooted = await RootedDirectory.open(root);
  t.after(() => rooted.close());
  const incident = async () =>
    equal(
      await recordIncident(rooted, {
        incidentId: createIncidentId(),
        source: "mcp-tool",
        tool: "wakeflow_status",
        error: new Error("fixture incident"),
      }),
      true,
    );
  // 事故目录已经在（此前的调用写过一条）；预览之后又多出一条记录。
  await incident();
  const reconcile = { root, action: "reconcile", request: {} } as const;
  const preview = await MAINTAIN_WORKSPACE_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
    ...reconcile,
    mode: "preview",
  });
  equal(preview.status, "ready");
  await incident();
  const applied = await MAINTAIN_WORKSPACE_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
    ...reconcile,
    mode: "apply",
    planDigest: preview.planDigest as string,
  });
  equal(applied.status, "no-op");
  // runtime 里别的写入仍是漂移。
  const again = await MAINTAIN_WORKSPACE_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
    ...reconcile,
    mode: "preview",
  });
  writeFileSync(path.join(root, ".wakeflow-local", "runtime", "stray.json"), "{}\n", {
    mode: 0o600,
  });
  await rejects(
    MAINTAIN_WORKSPACE_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
      ...reconcile,
      mode: "apply",
      planDigest: again.planDigest as string,
    }),
    wakeflowFailure("precondition-failed", "plan-drift", "$request.planDigest"),
  );
});

test("maintain_workspace 的每次 apply 之后都刷新活动投影（A10）：私有树权限收回不进维护事务，apply 之后导航页照样重写", async (t) => {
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
  // 私有树只有安全漂移：reconcile 的计划就是收回权限本身（§13.124 D8）。
  chmodSync(path.join(root, ".wakeflow-local"), 0o755);
  const reconcile = { root, action: "reconcile", request: {} } as const;
  const planned = await MAINTAIN_WORKSPACE_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
    ...reconcile,
    mode: "preview",
  });
  if (planned.mode !== "preview" || planned.planDigest === null) {
    throw new Error("Expected a ready convergence plan.");
  }
  equal(planned.plan?.kind, "WakeflowPrivateModeConvergencePlan");
  equal(planned.next.owner, "controller");
  const projectionIndex = path.join(root, WAKEFLOW_ACTIVE_WORKSPACE_INDEX_REF);
  rmSync(projectionIndex);
  const converged = await MAINTAIN_WORKSPACE_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
    ...reconcile,
    mode: "apply",
    planDigest: planned.planDigest,
  });
  if (converged.mode !== "apply") throw new Error("Expected an apply result.");
  equal(converged.stepReceipts[0]?.kind, "WakeflowPrivateModeConvergenceReceipt");
  equal(converged.next.frontier, "workspace-maintenance");
  equal(existsSync(projectionIndex), true, "the convergence apply refreshes the projection");
});

test("maintain_workspace 在边界拒绝缺摘要的 apply、未知模式与含私有路径的请求", async (t) => {
  const root = await fixture(t);
  await rejects(
    MAINTAIN_WORKSPACE_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
      root,
      action: "reconcile",
      mode: "apply",
      request: {},
    }),
    wakeflowFailure("invalid-request", "schema"),
  );
  await rejects(
    MAINTAIN_WORKSPACE_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
      root,
      mode: "recover",
      operationId: "not-an-operation",
    }),
    wakeflowFailure("invalid-request", "schema"),
  );
  await rejects(
    MAINTAIN_WORKSPACE_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
      root,
      action: "reconfigure",
      mode: "preview",
      request: { desiredConfig: { note: `${root}/wakeflow.config.json` } },
    }),
    wakeflowFailure("privacy-violation", "private-value"),
  );
  await rejects(
    MAINTAIN_WORKSPACE_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
      root: path.join(root, "missing"),
      action: "reconcile",
      mode: "preview",
      request: {},
    }),
    (error: unknown) => isWakeflowError(error) && error.code === "root-invalid",
  );
  deepEqual(readdirSync(root).sort(), [".git"]);
});

test("maintain_workspace 拒绝包含已装载制品、位于制品之内或配置根与制品重叠的工作区（§13.124）", async (t) => {
  const root = await fixture(t);
  const maintainWith = (artifactRoot: string | null, value: unknown) =>
    MAINTAIN_WORKSPACE_TOOL.run(codexHostAt(artifactRoot), value);
  const fresh = {
    root,
    action: "fresh-initialize",
    mode: "preview",
    request: { selection: selection() },
  } as const;
  const blockersOf = (result: unknown) =>
    result as { readonly status: string; readonly next: { readonly blockers: readonly string[] } };

  // 工作区根包含制品：把插件仓库当工作区的经典错误。
  const inside = path.join(root, "plugins", "codex-wakeflow");
  mkdirSync(inside, { recursive: true });
  const contained = blockersOf(await maintainWith(inside, fresh));
  equal(contained.status, "blocked");
  deepEqual(contained.next.blockers, ["workspace-root-overlaps-artifact"]);
  rmSync(path.join(root, "plugins"), { recursive: true, force: true });
  // 工作区位于制品之内。
  const parent = blockersOf(await maintainWith(path.dirname(root), fresh));
  equal(parent.status, "blocked");
  // 上级目录同时包含 ../ProductA 与 Ledger 等配置根，所以两条阻塞都在。
  deepEqual(parent.next.blockers, [
    "workspace-root-overlaps-artifact",
    "configured-root-overlaps-artifact",
  ]);
  // 配置根与制品重叠：制品就是待配置的 ledger 根目录。
  const overlapping = blockersOf(await maintainWith(path.join(root, "Ledger"), fresh));
  equal(overlapping.status, "blocked");
  deepEqual(overlapping.next.blockers, [
    "workspace-root-overlaps-artifact",
    "configured-root-overlaps-artifact",
  ]);
  // 无关的制品根与未知制品根都不阻塞；reconcile 只查工作区根。
  const unrelated = path.join(realpathSync(os.tmpdir()), "wakeflow-unrelated-artifact-root");
  equal(blockersOf(await maintainWith(unrelated, fresh)).status, "ready");
  equal(blockersOf(await maintainWith(null, fresh)).status, "ready");
  const reconcile = { root, action: "reconcile", mode: "preview", request: {} } as const;
  const reconcileBlocked = blockersOf(await maintainWith(path.dirname(root), reconcile));
  equal(reconcileBlocked.status, "blocked");
  deepEqual(reconcileBlocked.next.blockers, ["workspace-root-overlaps-artifact"]);
});

test("maintain_workspace 的过期进程守卫（§3.6 C6）：任一宿主的会话曾在更高版本的制品下启动，preview 以 runtime-artifact-outdated:<版本> 阻塞、apply 以 plan-blocked 拒绝；同一会话更晚的启动记录决定版本；相同或更低的版本、未知制品根与没有版本的 manifest 都不阻塞", async (t) => {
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
  const artifactRoot = realpathSync(mkdtempSync(path.join(os.tmpdir(), "wakeflow-artifact-")));
  t.after(() => rmSync(artifactRoot, { recursive: true, force: true }));
  const manifest = path.join(artifactRoot, "artifact-manifest.json");
  writeFileSync(
    manifest,
    JSON.stringify({ kind: "WakeflowPluginArtifactManifest", version: "1.2.0" }),
  );
  const reconcile = { root, action: "reconcile", mode: "preview", request: {} } as const;
  const previewWith = async (artifact: string | null) =>
    (await MAINTAIN_WORKSPACE_TOOL.run(codexHostAt(artifact), reconcile)) as {
      readonly status: string;
      readonly planDigest: string | null;
      readonly next: { readonly blockers: readonly string[] };
    };
  const startRecord = async (
    hostId: "codex" | "claude-code",
    sessionId: string,
    recordedAt: string,
    artifactVersion: string | null,
  ) => {
    const rooted = await RootedDirectory.open(root);
    try {
      await writeHostHookObservation(rooted, {
        hostId,
        event: "session-start",
        sessionId,
        cwd: root,
        recordedAt: parseUtcInstant(recordedAt),
        artifactVersion,
      });
    } finally {
      await rooted.close();
    }
  };

  // 没有任何启动记录：不阻塞。
  equal((await previewWith(artifactRoot)).status, "ready");
  // 对端宿主（claude-code）的会话在 1.3.0 下启动过：本进程（1.2.0）的 preview 阻塞，apply 同样被挡。
  await startRecord("claude-code", "peer-session", "2026-10-26T09:00:00.000Z", "1.3.0");
  const blocked = await previewWith(artifactRoot);
  equal(blocked.status, "blocked");
  deepEqual(blocked.next.blockers, ["runtime-artifact-outdated:1.3.0"]);
  await rejects(
    MAINTAIN_WORKSPACE_TOOL.run(codexHostAt(artifactRoot), {
      ...reconcile,
      mode: "apply",
      planDigest: `sha256:${"0".repeat(64)}`,
    }),
    wakeflowFailure("precondition-failed", "plan-blocked", "$request.planDigest"),
  );
  // 同一会话更晚的启动记录回到 1.2.0（窗口在当前版本下重启）：最新的启动记录决定，不再阻塞。
  await startRecord("claude-code", "peer-session", "2026-10-26T09:05:00.000Z", "1.2.0");
  equal((await previewWith(artifactRoot)).status, "ready");
  // 更低的版本与没有版本的旧记录都不阻塞；更高的版本在哪个宿主都阻塞。
  await startRecord("codex", "older-session", "2026-10-26T09:06:00.000Z", "1.1.0");
  await startRecord("codex", "legacy-session", "2026-10-26T09:07:00.000Z", null);
  equal((await previewWith(artifactRoot)).status, "ready");
  await startRecord("codex", "newer-session", "2026-10-26T09:08:00.000Z", "1.10.0");
  deepEqual((await previewWith(artifactRoot)).next.blockers, ["runtime-artifact-outdated:1.10.0"]);
  // 制品根未知、manifest 读不出或没有版本：不知道不阻塞（同路径覆盖由入口的 assertUnchanged 守）。
  equal((await previewWith(null)).status, "ready");
  equal(
    (await previewWith(path.join(realpathSync(os.tmpdir()), "wakeflow-missing-artifact-root")))
      .status,
    "ready",
  );
  writeFileSync(manifest, JSON.stringify({ kind: "WakeflowPluginArtifactManifest" }));
  equal((await previewWith(artifactRoot)).status, "ready");
});

test("maintain_workspace 把执行选项带来的写者戳交给维护事务（C11）：apply 写出的意图带着它，省略即不盖戳；preview 零写不碰它", async (t) => {
  const writer = Object.freeze({
    version: "1.2.0",
    manifestDigest: parseSha256Digest(`sha256:${"b".repeat(64)}`),
  });
  const seen: unknown[] = [];
  // Claude 的首次初始化有宿主步；宿主步执行时意图已经落盘，从它读回写者戳（事务完成后意图退役）。
  const { capability } = CLAUDE_CODE_TEST_HOST_RUNTIME.current.maintenance;
  const recording: WakeflowHostMaintenanceCapability = {
    ...capability,
    executeOperation: async (workspace, context, request) => {
      seen.push(await peekWakeflowMaintenanceIntentWriter(workspace, context.operationId));
      return capability.executeOperation(workspace, context, request);
    },
  };
  const runtime = withCurrentHost(CLAUDE_CODE_TEST_HOST_RUNTIME, {
    maintenance: Object.freeze({
      ...CLAUDE_CODE_TEST_HOST_RUNTIME.current.maintenance,
      capability: Object.freeze(recording),
    }),
  });
  const initialize = async (stamp: typeof writer | undefined) => {
    const root = await fixture(t);
    const execution = stamp === undefined ? {} : { writer: stamp };
    const fresh = { root, action: "fresh-initialize", request: { selection: selection() } };
    const preview = await MAINTAIN_WORKSPACE_TOOL.run(
      runtime,
      { ...fresh, mode: "preview" },
      execution,
    );
    equal(preview.mode, "preview");
    deepEqual(seen, [], "preview never runs a host step");
    const applied = await MAINTAIN_WORKSPACE_TOOL.run(
      runtime,
      { ...fresh, mode: "apply", planDigest: preview.planDigest },
      execution,
    );
    equal(applied.status, "completed");
    const stamps = seen.splice(0);
    equal(stamps.length > 0, true, "the fresh plan has host steps");
    return stamps;
  };
  const stamped = await initialize(writer);
  deepEqual(
    stamped,
    stamped.map(() => writer),
  );
  const unstamped = await initialize(undefined);
  deepEqual(
    unstamped,
    unstamped.map(() => null),
  );
});
