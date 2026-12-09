import { deepEqual, equal } from "node:assert/strict";
import {
  appendFileSync,
  chmodSync,
  cpSync,
  linkSync,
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
import { after, before, type TestContext, test } from "node:test";

import { STATUS_TOOL, VERIFY_TOOL } from "../../../src/capabilities/observation/tool.js";
import { MAINTAIN_WORKSPACE_TOOL } from "../../../src/capabilities/workspace/tool.js";
import { parseWakeflowConfig } from "../../../src/configuration/wakeflow-config.js";
import { parseSha256Digest, type Sha256Digest } from "../../../src/foundation/crypto/sha256.js";
import { RootedDirectory } from "../../../src/foundation/filesystem/rooted-directory.js";
import { parseUtcInstant } from "../../../src/foundation/time/utc-instant.js";
import { renderClaudeCodeWindowLaunchValues } from "../../../src/hosts/claude-code/claude-code-window-launch-instructions.js";
import { codexWorkspaceHostResourceProfile } from "../../../src/hosts/codex/wakeflow-workspace-host-resource-profile.js";
import {
  demandFinalRootRef,
  WAKEFLOW_ACTIVE_CURRENT_ROOT_REF,
  WAKEFLOW_ACTIVE_WORKSPACE_INDEX_REF,
  WAKEFLOW_ACTIVE_WORKSPACE_STATUS_REF,
} from "../../../src/kernel/layout.js";
import { withWorkspaceLock } from "../../../src/kernel/workspace-locks.js";
import type { WakeflowHostRuntime } from "../../../src/workspace/host/wakeflow-host.js";
import { recomposeWakeflowManagedTextEnvelope } from "../../../src/workspace/managed-integration/wakeflow-managed-text-envelope.js";
import { createWakeflowProgramInstructionBodyAuthority } from "../../../src/workspace/managed-integration/wakeflow-program-instruction-body-authority.js";
import {
  WAKEFLOW_MAINTENANCE_ROOT_REF,
  WAKEFLOW_RUNTIME_ROOT_REF,
} from "../../../src/workspace/wakeflow-maintenance-resource-catalog.js";
import { wakeflowWindowRuntimeProjectionRootRef } from "../../../src/workspace/wakeflow-window-runtime-paths.js";
import { createMinimalWakeflowFreshConfigSelection } from "../../configuration/wakeflow-fresh-config-selection.fixture.js";
import {
  cleanupTargetTaskPlanningWorkspaceFixture,
  createTargetTaskPlanningWorkspaceFixture,
} from "../../governance/tasking/target-task-planning-service.fixture.js";
import { useDisposableDurability } from "../../support/disposable-durability.js";
import { runGit } from "../../support/git-fixture.js";
import {
  CLAUDE_CODE_TEST_HOST_RUNTIME,
  CODEX_TEST_HOST_RUNTIME,
  withCurrentHost,
} from "../../support/host-runtimes.js";
import {
  addFeatureCheckout,
  createJudgmentWorkspace,
  JUDGMENT_CLOCK,
  judgmentWindow,
  registerJudgmentWindow,
  removeFeatureCheckout,
  writeJudgmentRecord,
} from "./window-judgment-workspace.fixture.js";

useDisposableDurability();

/**
 * 级别 2（能力）：一步只在接它的工具在那个状态下收它时被点名（1.4.12 批 E2a）。经公共工具在真实工作区上看 status、
 * verify 与 reconcile 的预览说同一件事：维护的计划被挡下时两个读工具都不点名维护，verify 交给挡下它的一方；reconcile
 * 修得了的模式漂移照样点名维护；收不回的活动页面不挡计划，reconcile 修好别的之后只剩那道门归使用者；读不出的活动
 * Demand 归使用者，只因模式漂移读不出时 reconcile 先收敛它、verify 点名维护；维护正在跑时两个读工具都等它；检出没了
 * 而分支还在的过期窗口，verify 与 status 都交给使用者。
 */

const CLOCK = { clock: () => parseUtcInstant("2026-12-01T10:00:00.000Z") };
const UNLOADABLE_DEMAND = "demand_ffffffff-ffff-4fff-8fff-ffffffffffff";
const runtime = CODEX_TEST_HOST_RUNTIME;

let base: string;

before(async () => {
  base = realpathSync(mkdtempSync(path.join(os.tmpdir(), "wakeflow-verify-blocked-plan-")));
  const root = path.join(base, "Workspace");
  const product = path.join(base, "ProductA");
  mkdirSync(root);
  mkdirSync(product);
  runGit(root, "init", "--quiet");
  runGit(product, "init", "--quiet", "--initial-branch=main");
  runGit(product, "commit", "--quiet", "--allow-empty", "-m", "init");
  const selection = createMinimalWakeflowFreshConfigSelection();
  (selection.storage as Record<string, unknown>).ledgerRoot = "Ledger";
  const request = { root, action: "fresh-initialize", request: { selection } } as const;
  const preview = await MAINTAIN_WORKSPACE_TOOL.run(runtime, { ...request, mode: "preview" });
  if (preview.mode !== "preview" || preview.planDigest === null) {
    throw new Error("Expected a ready Fresh plan.");
  }
  await MAINTAIN_WORKSPACE_TOOL.run(runtime, {
    ...request,
    mode: "apply",
    planDigest: preview.planDigest,
  });
});

after(() => {
  if (base !== undefined) rmSync(base, { recursive: true, force: true });
});

/** 每个用例在共享基线的一份复制上改（`fs.cp` 保留权限位），返回复制里的工作区根。 */
function copyBase(t: TestContext): string {
  const copy = realpathSync(mkdtempSync(path.join(os.tmpdir(), "wakeflow-verify-blocked-copy-")));
  t.after(() => rmSync(copy, { recursive: true, force: true }));
  cpSync(base, copy, { recursive: true, preserveTimestamps: true });
  return path.join(copy, "Workspace");
}

const at = (root: string, ref: string) => path.join(root, ...ref.split("/"));

async function statusReasons(root: string) {
  const status = await STATUS_TOOL.run(runtime, { root }, CLOCK);
  return { status, reasons: status.nextActions.map((action) => action.reason) };
}

async function verifyOf(root: string, host: Readonly<WakeflowHostRuntime> = runtime) {
  return VERIFY_TOOL.run(host, { root }, CLOCK);
}

type Verify = Awaited<ReturnType<typeof verifyOf>>;

function gateOf(verify: Verify, name: string) {
  const entry = verify.gates.find((candidate) => candidate.name === name);
  if (entry === undefined) throw new Error(`verify lacks the ${name} gate`);
  return entry;
}

const repairOf = (verify: Verify, name: string) => {
  const repair = gateOf(verify, name).repair;
  return repair === undefined ? null : [repair.step, repair.owner, repair.wayOut !== undefined];
};

const nextOf = (verify: Verify) => [verify.next.frontier, verify.next.owner];

const failing = (verify: Verify) =>
  verify.gates.filter((entry) => entry.status !== "pass").map((entry) => entry.name);

async function reconcilePreview(root: string) {
  const preview = await MAINTAIN_WORKSPACE_TOOL.run(runtime, {
    root,
    action: "reconcile",
    mode: "preview",
    request: {},
  });
  if (preview.mode !== "preview") throw new Error("Expected a preview.");
  return preview;
}

async function reconcile(root: string): Promise<void> {
  const preview = await reconcilePreview(root);
  if (preview.planDigest === null) throw new Error(`blocked: ${preview.blockerCodes.join(",")}`);
  const applied = await MAINTAIN_WORKSPACE_TOOL.run(runtime, {
    root,
    action: "reconcile",
    mode: "apply",
    request: {},
    planDigest: preview.planDigest,
  });
  if (applied.mode !== "apply") throw new Error("Expected an apply result.");
}

function windowProjections(root: string): readonly string[] {
  const directory = at(
    root,
    wakeflowWindowRuntimeProjectionRootRef(codexWorkspaceHostResourceProfile),
  );
  return readdirSync(directory)
    .filter((name) => name.endsWith(".json"))
    .sort()
    .map((name) => path.join(directory, name));
}

test("读不出的活动 Demand：reconcile 的预览被它挡下；status 点名 verify、不点名维护；verify 的两道门没查成，却归使用者并说去 demands[].issue 看，过期的页面门仍说 reconcile，next 是使用者", async (t) => {
  const root = copyBase(t);
  // 页面列着活动 Demand，新出现的根也让它们过期；reconcile 先盘点每个 Demand 根的恢复，读不出的根挡下整份计划。
  mkdirSync(at(root, `${WAKEFLOW_ACTIVE_CURRENT_ROOT_REF}/${UNLOADABLE_DEMAND}`), { mode: 0o700 });
  const preview = await reconcilePreview(root);
  deepEqual(
    [preview.status, preview.blockerCodes],
    ["blocked", ["demand-recovery-not-initialized"]],
  );
  const { status, reasons } = await statusReasons(root);
  deepEqual(
    status.nextActions
      .filter((action) => action.reason === "demand-unavailable")
      .map((action) => [action.owner, action.tool, action.subject]),
    [["controller", "wakeflow_verify", UNLOADABLE_DEMAND]],
  );
  equal(reasons.includes("workspace-maintenance"), false, reasons.join(","));
  const verify = await verifyOf(root);
  for (const name of ["demand-root-audit", "evidence-integrity"]) {
    const entry = gateOf(verify, name);
    deepEqual([entry.status, entry.code], ["unavailable", UNLOADABLE_DEMAND], name);
    equal(entry.repair?.wayOut?.includes("demands[].issue"), true, name);
    deepEqual(repairOf(verify, name), [null, "user", true], name);
  }
  deepEqual(repairOf(verify, "active-projection"), ["workspace-maintenance", "controller", false]);
  deepEqual(nextOf(verify), [null, "user"]);
});

test("活动 Demand 的根只是模式漂移（0750）：它读不出，可 reconcile 先收敛模式、预览就绪；verify 点名维护，一次 reconcile 之后 Demand 读得出", async (t) => {
  const fixture = await createTargetTaskPlanningWorkspaceFixture();
  t.after(() => cleanupTargetTaskPlanningWorkspaceFixture(fixture));
  const root = fixture.workspacePath;
  const demandId = fixture.request.demandId;
  const demandStatus = async () =>
    (await STATUS_TOOL.run(runtime, { root }, CLOCK)).demands.find(
      (demand) => demand.demandId === demandId,
    )?.status;
  chmodSync(at(root, demandFinalRootRef(demandId)), 0o750);
  equal(await demandStatus(), "unavailable");
  const verify = await verifyOf(root);
  equal(gateOf(verify, "demand-root-audit").status, "unavailable");
  deepEqual(repairOf(verify, "local-layout"), ["workspace-maintenance", "controller", false]);
  deepEqual(nextOf(verify), ["workspace-maintenance", "controller"]);
  await reconcile(root);
  equal(await demandStatus(), "observed");
  equal(gateOf(await verifyOf(root), "demand-root-audit").status, "pass");
});

test("维护正在跑（maintenance-gate 被持有）加一个过期页面：status 不点名维护，verify 的本地布局门与 next 都是 Controller 再读一次", async (t) => {
  const root = copyBase(t);
  appendFileSync(at(root, WAKEFLOW_ACTIVE_WORKSPACE_STATUS_REF), "edited\n");
  const rooted = await RootedDirectory.open(root);
  let enter: (() => void) | undefined;
  let release: (() => void) | undefined;
  const entered = new Promise<void>((resolve) => {
    enter = resolve;
  });
  const released = new Promise<void>((resolve) => {
    release = resolve;
  });
  const holder = withWorkspaceLock(rooted, "maintenance-gate", async () => {
    enter?.();
    await released;
  });
  await entered;
  try {
    const { status, reasons } = await statusReasons(root);
    equal(status.maintenance.protocol, "busy");
    equal(reasons.includes("workspace-maintenance"), false, reasons.join(","));
    const verify = await verifyOf(root);
    deepEqual(repairOf(verify, "local-layout"), [null, "controller", false]);
    deepEqual(nextOf(verify), [null, "controller"]);
  } finally {
    release?.();
    await holder;
    await rooted.close();
  }
});

test("0644 的派生页面加一个过期的兄弟页：status 点名维护、不出提醒与出路，verify 的页面门归 reconcile；reconcile 之后页面全是当前的", async (t) => {
  const root = copyBase(t);
  chmodSync(at(root, WAKEFLOW_ACTIVE_WORKSPACE_INDEX_REF), 0o644);
  appendFileSync(at(root, WAKEFLOW_ACTIVE_WORKSPACE_STATUS_REF), "edited\n");
  const { status, reasons } = await statusReasons(root);
  equal(reasons.includes("workspace-maintenance"), true, reasons.join(","));
  equal(reasons.includes("projection-page-unsafe"), false);
  equal(Object.hasOwn(status.projection, "wayOut"), false);
  const verify = await verifyOf(root);
  deepEqual(gateOf(verify, "active-projection").code?.split(",").sort(), [
    "stale",
    "unsafe-mode-drift",
  ]);
  deepEqual(repairOf(verify, "active-projection"), ["workspace-maintenance", "controller", false]);
  deepEqual(nextOf(verify), ["workspace-maintenance", "controller"]);
  await reconcile(root);
  const repaired = await verifyOf(root);
  deepEqual(failing(repaired), []);
});

test("一份窗口运行投影读不出、另一份缺失：reconcile 的预览被挡下，status 不点名维护，verify 的投影门归使用者并带出路，next 是使用者", async (t) => {
  const root = copyBase(t);
  const [unreadable, missing] = windowProjections(root);
  if (unreadable === undefined || missing === undefined) throw new Error("two projections needed");
  writeFileSync(unreadable, "not json\n");
  rmSync(missing);
  const preview = await reconcilePreview(root);
  equal(preview.status, "blocked");
  equal(
    preview.blockerCodes.some((code) => code.endsWith("window-runtime-projection-unsafe")),
    true,
    preview.blockerCodes.join(","),
  );
  const { reasons } = await statusReasons(root);
  equal(reasons.includes("workspace-maintenance"), false, reasons.join(","));
  const verify = await verifyOf(root);
  deepEqual(repairOf(verify, "window-runtime-projection"), [null, "user", true]);
  deepEqual(nextOf(verify), [null, "user"]);
});

test("维护目录里一个外来的文件：协议冲突，reconcile 的预览被挡下；verify 的本地布局门归使用者并说做法，status 连过期页面也不点名维护", async (t) => {
  const root = copyBase(t);
  const maintenance = at(root, WAKEFLOW_MAINTENANCE_ROOT_REF);
  mkdirSync(maintenance, { recursive: true, mode: 0o700 });
  writeFileSync(path.join(maintenance, "stray.txt"), "not Wakeflow's\n", { mode: 0o600 });
  appendFileSync(at(root, WAKEFLOW_ACTIVE_WORKSPACE_STATUS_REF), "edited\n");
  const preview = await reconcilePreview(root);
  equal(preview.status, "blocked");
  equal(preview.blockerCodes.includes("maintenance-protocol-conflict"), true);
  const { status, reasons } = await statusReasons(root);
  equal(status.maintenance.protocol, "conflict");
  equal(reasons.includes("workspace-maintenance"), false, reasons.join(","));
  const verify = await verifyOf(root);
  equal(gateOf(verify, "local-layout").repair?.wayOut?.includes("maintenance protocol"), true);
  deepEqual(repairOf(verify, "local-layout"), [null, "user", true]);
  deepEqual(nextOf(verify), [null, "user"]);
});

test("协议目录的模式不对也是协议冲突：0777 不安全时 reconcile 被挡下、status 不点名维护、verify 归使用者；0750 只是漂移时 reconcile 先收敛它，status 与 verify 都点名维护", async (t) => {
  const root = copyBase(t);
  const runtimeRoot = at(root, WAKEFLOW_RUNTIME_ROOT_REF);
  appendFileSync(at(root, WAKEFLOW_ACTIVE_WORKSPACE_STATUS_REF), "edited\n");
  chmodSync(runtimeRoot, 0o777);
  try {
    equal((await reconcilePreview(root)).status, "blocked");
    const { status, reasons } = await statusReasons(root);
    equal(status.maintenance.protocol, "conflict");
    equal(reasons.includes("workspace-maintenance"), false, reasons.join(","));
    const unsafe = await verifyOf(root);
    equal(gateOf(unsafe, "local-layout").repair?.wayOut?.includes("not private to you"), true);
    deepEqual(nextOf(unsafe), [null, "user"]);

    chmodSync(runtimeRoot, 0o750);
    const drift = await statusReasons(root);
    equal(drift.status.maintenance.protocol, "conflict");
    equal(drift.reasons.includes("workspace-maintenance"), true, drift.reasons.join(","));
    const verify = await verifyOf(root);
    deepEqual(repairOf(verify, "local-layout"), ["workspace-maintenance", "controller", false]);
    deepEqual(nextOf(verify), ["workspace-maintenance", "controller"]);
    await reconcile(root);
  } finally {
    chmodSync(runtimeRoot, 0o700);
  }
  equal((await statusReasons(root)).status.maintenance.protocol, "idle");
});

test("手改过的托管块加一个过期页面：reconcile 的预览被挡下，verify 的 next 是使用者而不是维护（页面门自己仍说 reconcile）", async (t) => {
  const root = copyBase(t);
  const instruction = path.join(root, "AGENTS.md");
  const config = parseWakeflowConfig(
    JSON.parse(readFileSync(path.join(root, "wakeflow.config.json"), "utf8")),
  );
  const authority = createWakeflowProgramInstructionBodyAuthority(
    config,
    codexWorkspaceHostResourceProfile,
  );
  writeFileSync(
    instruction,
    recomposeWakeflowManagedTextEnvelope(readFileSync(instruction), {
      ...authority.envelopeTarget,
      body: "## Edited by hand\n",
    }).bytes,
  );
  appendFileSync(at(root, WAKEFLOW_ACTIVE_WORKSPACE_STATUS_REF), "edited\n");
  const preview = await reconcilePreview(root);
  equal(preview.status, "blocked");
  equal(
    preview.blockerCodes.some((code) => code.includes("unknown-managed-body")),
    true,
    preview.blockerCodes.join(","),
  );
  const verify = await verifyOf(root);
  deepEqual(repairOf(verify, "local-layout"), [null, "user", true]);
  deepEqual(repairOf(verify, "active-projection"), ["workspace-maintenance", "controller", false]);
  deepEqual(nextOf(verify), [null, "user"]);
});

test("收不回的活动页面加一份缺失的窗口运行投影：reconcile 照样收、修好投影，之后只剩页面那道门归使用者", async (t) => {
  const root = copyBase(t);
  const page = at(root, WAKEFLOW_ACTIVE_WORKSPACE_INDEX_REF);
  linkSync(page, path.join(path.dirname(root), "index-link.md"));
  const [missing] = windowProjections(root);
  if (missing === undefined) throw new Error("a projection needed");
  rmSync(missing);
  const { status, reasons } = await statusReasons(root);
  equal(reasons.includes("workspace-maintenance"), true, reasons.join(","));
  equal(reasons.includes("projection-page-unsafe"), true, reasons.join(","));
  equal(Object.hasOwn(status.projection, "wayOut"), true);
  const verify = await verifyOf(root);
  deepEqual(repairOf(verify, "active-projection"), [null, "user", true]);
  deepEqual(repairOf(verify, "window-runtime-projection"), [
    "workspace-maintenance",
    "controller",
    false,
  ]);
  deepEqual(nextOf(verify), ["workspace-maintenance", "controller"]);
  await reconcile(root);
  const repaired = await verifyOf(root);
  deepEqual(failing(repaired), ["active-projection"]);
  deepEqual(gateOf(repaired, "active-projection").code, "unsafe-links");
  deepEqual(nextOf(repaired), [null, "user"]);
});

const INSTALLED = parseSha256Digest(`sha256:${"d".repeat(64)}`);
const OLDER = parseSha256Digest(`sha256:${"c".repeat(64)}`);

/** 与组合根一致的 Claude 进程：带启动取值渲染器与制品身份（1.4.10、磁盘上的摘要是 INSTALLED）。 */
const CLAUDE: Readonly<WakeflowHostRuntime> = Object.freeze({
  ...withCurrentHost(CLAUDE_CODE_TEST_HOST_RUNTIME, {
    renderLaunchValues: renderClaudeCodeWindowLaunchValues,
  }),
  artifact: Object.freeze({
    version: "1.4.10",
    manifestDigest: INSTALLED,
    readCurrentManifestDigest: (): Sha256Digest => INSTALLED,
    assertUnchanged: () => {},
  }),
});

test("worktree pod 里版本旧的产品窗口检出被删掉：verify 不再把它数成过期、不点名 Controller 重启，与 status 的开窗口路线不再相左（分支还在时归使用者，删掉后归 Controller）；pod 回到 creating，verify 里没有哪道门报它", {
  timeout: 90_000,
}, async (t) => {
  const workspace = await createJudgmentWorkspace(t, CLAUDE);
  const feature = judgmentWindow(workspace, "feature-x", "product");
  const checkout = addFeatureCheckout(workspace);
  const sessionId = "c9c9c9c9-9999-4999-8999-999999999999";
  await writeJudgmentRecord(workspace, {
    hostId: "claude-code",
    event: "session-start",
    sessionId,
    cwd: checkout.checkout,
    at: "2026-12-01T09:00:00.000Z",
    startSource: "startup",
    hostProcessId: 5150,
    artifactManifestDigest: OLDER,
    artifactVersion: "1.4.9",
  });
  await registerJudgmentWindow(
    workspace,
    CLAUDE,
    feature.windowId,
    { kind: "claude-session", value: sessionId },
    {
      tmux: { socketName: null, sessionName: "wakeflow", windowId: "@1", paneId: "%1" },
      worktree: { porcelain: checkout.porcelain, commonDir: checkout.commonDir },
    },
  );
  await writeJudgmentRecord(workspace, {
    hostId: "claude-code",
    event: "user-prompt-submit",
    sessionId,
    cwd: checkout.checkout,
    at: "2026-12-01T09:05:00.000Z",
  });
  removeFeatureCheckout(workspace, checkout.checkout);

  const route = async () =>
    (await STATUS_TOOL.run(CLAUDE, { root: workspace.root }, JUDGMENT_CLOCK)).nextActions
      .filter((action) => action.subject === feature.windowId)
      .map((action) => [action.owner, action.reason]);
  const verifyNow = async () => {
    const verify = await VERIFY_TOOL.run(CLAUDE, { root: workspace.root }, JUDGMENT_CLOCK);
    return [gateOf(verify, "runtime-artifact").code, failing(verify), nextOf(verify)];
  };

  deepEqual(await route(), [["user", "window-launch"]]);
  deepEqual(await verifyNow(), [null, [], [null, "none"]]);
  runGit(workspace.product, "branch", "-D", "wakeflow-feature-x");
  deepEqual(await route(), [["controller", "window-launch"]]);
  deepEqual(await verifyNow(), [null, [], [null, "none"]]);
});
