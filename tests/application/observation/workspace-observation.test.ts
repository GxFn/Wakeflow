import { deepEqual, equal, rejects } from "node:assert/strict";
import { chmodSync, mkdirSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { type TestContext, test } from "node:test";

import {
  readWakeflowConfigAuthoritySnapshot,
  type WakeflowConfigAuthoritySnapshot,
} from "../../../src/configuration/wakeflow-config-authority-snapshot.js";
import {
  createWakeflowDurableId,
  parseWakeflowDurableIdOfKind,
} from "../../../src/contracts/identity/wakeflow-durable-id.js";
import { MAINTAIN_WORKSPACE_TOOL } from "../../../src/capabilities/workspace/tool.js";
import { computeSha256Digest } from "../../../src/foundation/crypto/sha256.js";
import { RootedDirectory } from "../../../src/foundation/filesystem/rooted-directory.js";
import { OperationAbortedError } from "../../../src/foundation/node/abort-signal.js";
import { parseUtcInstant } from "../../../src/foundation/time/utc-instant.js";
import type { DemandControllerRoute } from "../../../src/governance/controller/demand-controller-route.js";
import {
  deriveOverallStatus,
  observeWorkspace,
  orphanWorkClaims,
  releasableOrphanWorkClaims,
  type WorkspaceObservation,
} from "../../../src/application/observation/workspace-observation.js";
import { CLAUDE_CODE_DESKTOP_ASSET_FILE_NAME } from "../../../src/hosts/claude-code/claude-code-desktop-asset.js";
import { CLAUDE_CODE_STATUSLINE_ASSET_FILE_NAME } from "../../../src/hosts/claude-code/claude-code-statusline-asset.js";
import {
  CLAUDE_CODE_LOCAL_SETTINGS_REF,
  CLAUDE_CODE_STATUSLINE_SETTINGS_KEY,
  claudeCodeStatuslineEntryIsWakeflows,
  claudeCodeStatuslineSettingsEntry,
} from "../../../src/hosts/claude-code/claude-code-statusline-settings-operation.js";
import {
  hostRuntimeRootRef,
  REQUIREMENT_BOARD_ROOT_REF,
  WORK_CLAIMS_ROOT_REF,
} from "../../../src/kernel/layout.js";
import { createWorkClaim, takeWorkClaim } from "../../../src/governance/delivery/work-claims.js";
import { createWakeflowWindowHostBindingId } from "../../../src/contracts/identity/wakeflow-window-host-binding-id.js";
import { createMinimalWakeflowFreshConfigSelection } from "../../configuration/wakeflow-fresh-config-selection.fixture.js";
import { useDisposableDurability } from "../../support/disposable-durability.js";
import { runGit } from "../../support/git-fixture.js";
import {
  CODEX_TEST_HOST_RUNTIME,
  CODEX_TEST_OBSERVATION_HOSTS,
} from "../../support/host-runtimes.js";
import { createPreparedWorkspaceStore } from "../../support/prepared-workspace.js";
import {
  cleanupDeliveryWorkspaceFixture,
  createDeliveryWorkspaceFixture,
  prepareFixtureDelivery,
} from "../../governance/delivery/delivery-workspace.fixture.js";

useDisposableDurability();

/**
 * 级别 2（能力）：在维护工具建的工作区与投递夹具上做真实的一次观察（目录缺省是 1 级，这里跑了公共工具）。
 * 一次观察多域（gate-log §13.94 D1、D4）：每个域独立读取并隔离失败，读不出只让该域
 * unavailable 并带 issue；中止一律上抛；宿主运行时未物化的宿主绑定为空而不是失败；
 * 孤儿声明与 overall 的五档派生只看观察记录；status 的认领恢复只点 release-claim 也会放行的孤儿。
 */

const OBSERVED_AT = parseUtcInstant("2026-09-18T08:00:00.000Z");
const CLAIMED_AT = parseUtcInstant("2026-09-18T07:59:00.000Z");
const CONTROLLER_WINDOW_ID = "window_55555555-5555-4555-8555-555555555555";
const DESIGN_WINDOW_ID = "window_66666666-6666-4666-8666-666666666666";

/** 共享的 git 夹具：隔离环境、失败即抛、返回去空白的 stdout（§13.166 D10）。 */
const git = runGit;

interface Workspace {
  readonly root: string;
  readonly rooted: RootedDirectory;
  readonly snapshot: Readonly<WakeflowConfigAuthoritySnapshot>;
  readonly ledgerRoot: RootedDirectory;
  readonly headCommit: string;
}

async function openLedger(snapshot: Readonly<WakeflowConfigAuthoritySnapshot>) {
  const placement = snapshot.placements.roots.find((entry) => entry.key === "ledger.root");
  if (placement === undefined) throw new Error("Expected a ledger placement.");
  return RootedDirectory.open(placement.absolutePath);
}

interface ObservationWorkspaceFacts {
  readonly headCommit: string;
}

/**
 * 经公共维护工具（Codex 制品）初始化的工作区基线，兄弟产品仓库带一个提交。
 *
 * 初始化链只跑一次：前三个测试之前各跑一遍 `git init` 与 `fresh-initialize` 的 preview
 * 与 apply，现在链留在基线里，每个测试按需复制一份自己的真实文件系统副本。配置权威快照
 * 与 Ledger 句柄仍在副本上现开，因为它们记的是这一份副本的绝对路径。
 */
const observationWorkspaceStore = createPreparedWorkspaceStore<
  undefined,
  Readonly<ObservationWorkspaceFacts>
>({
  prefix: "wakeflow-observation-",
  keyOf: () => "maintained",
  build: async (base) => {
    const root = path.join(base, "Workspace");
    const product = path.join(base, "ProductA");
    mkdirSync(root);
    mkdirSync(product);
    git(root, "init", "--quiet");
    git(product, "init", "--quiet", "--initial-branch=main");
    git(product, "commit", "--quiet", "--allow-empty", "-m", "init");
    const selection = createMinimalWakeflowFreshConfigSelection();
    (selection.storage as Record<string, unknown>).ledgerRoot = "Ledger";
    const preview = await MAINTAIN_WORKSPACE_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
      root,
      action: "fresh-initialize",
      mode: "preview",
      request: { selection },
    });
    if (preview.mode !== "preview" || preview.planDigest === null) {
      throw new Error("Expected a ready Fresh plan.");
    }
    await MAINTAIN_WORKSPACE_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
      root,
      action: "fresh-initialize",
      mode: "apply",
      request: { selection },
      planDigest: preview.planDigest,
    });
    return Object.freeze({ headCommit: git(product, "rev-parse", "HEAD") });
  },
});

async function maintainedWorkspace(t: TestContext): Promise<Workspace> {
  const prepared = await observationWorkspaceStore.materialize(undefined);
  t.after(() => rmSync(prepared.fixtureRoot, { recursive: true, force: true }));
  const root = path.join(realpathSync(prepared.fixtureRoot), "Workspace");
  const rooted = await RootedDirectory.open(root);
  const snapshot = await readWakeflowConfigAuthoritySnapshot(rooted);
  const ledgerRoot = await openLedger(snapshot);
  t.after(async () => {
    await ledgerRoot.close();
    await rooted.close();
  });
  return { root, rooted, snapshot, ledgerRoot, headCommit: prepared.facts.headCommit };
}

async function observe(
  workspace: Pick<Workspace, "rooted" | "snapshot" | "ledgerRoot">,
  scope: "projection" | "full" = "full",
  signal?: AbortSignal,
): Promise<Readonly<WorkspaceObservation>> {
  return observeWorkspace(workspace.rooted, workspace.snapshot, workspace.ledgerRoot, {
    hosts: CODEX_TEST_OBSERVATION_HOSTS,
    currentHostId: "codex",
    scope,
    clock: () => OBSERVED_AT,
    ...(signal === undefined ? {} : { signal }),
  });
}

function absolute(root: string, ref: string): string {
  return path.join(root, ...ref.split("/"));
}

test("健康工作区：各域 observed；未物化的宿主运行时给出空绑定而不是不可用；projection 作用域不读宿主域；overall idle", {
  timeout: 120_000,
}, async (t) => {
  const workspace = await maintainedWorkspace(t);
  const full = await observe(workspace);
  equal(full.observedAt, OBSERVED_AT);
  equal(full.scope, "full");
  equal(full.configDigest, workspace.snapshot.configDigest);
  equal(full.layout.status, "observed");
  equal(full.layout.value?.status, "current");
  equal(full.board.status, "observed");
  deepEqual(full.board.value?.counts, {
    pending: 0,
    parked: 0,
    claimed: 0,
    withdrawn: 0,
    archived: 0,
  });
  equal(full.board.value?.indexDigest, full.board.value?.expectedIndexDigest);
  deepEqual(full.demands, { status: "observed", issue: null, value: [] });
  equal(full.claims.status, "observed");
  deepEqual(full.claims.value, { claims: [], unreadable: 0 });
  // Codex 制品初始化的工作区没有 Claude Code 的宿主运行时：那是"没有绑定"，不是读失败。
  deepEqual(
    full.bindings.map((host) => [host.hostId, host.status, host.issue, host.bindings.length]),
    [
      ["codex", "observed", null, 0],
      ["claude-code", "observed", null, 0],
    ],
  );
  deepEqual(
    full.hooks.map((host) => [
      host.hostId,
      host.status,
      host.directory,
      host.records,
      host.skipped,
    ]),
    [
      ["codex", "observed", "absent", 0, 0],
      ["claude-code", "observed", "absent", 0, 0],
    ],
  );
  equal(full.pods.status, "observed");
  deepEqual(
    full.pods.value?.map((pod) => [
      pod.pod.placement,
      pod.state,
      pod.activeDemandId,
      pod.receipts.length,
      pod.windowIds.length,
      pod.boundWindowIds.length,
    ]),
    [["primary", "creating", null, 0, 4, 0]],
  );
  equal(full.repositories.status, "observed");
  deepEqual(
    full.repositories.value?.map((repository) => [
      repository.status,
      repository.head,
      repository.branch,
      repository.detached,
    ]),
    [["observed", workspace.headCommit, "main", false]],
  );
  deepEqual(
    full.assets.map((asset) => [asset.hostId, asset.status]),
    [
      ["codex", "not-applicable"],
      ["claude-code", "not-applicable"],
    ],
  );
  deepEqual(orphanWorkClaims(full), []);
  equal(deriveOverallStatus(full), "idle");

  const projection = await observe(workspace, "projection");
  equal(projection.scope, "projection");
  deepEqual(projection.bindings, []);
  deepEqual(projection.hooks, []);
  deepEqual(projection.assets, []);
  deepEqual(projection.repositories, {
    status: "unavailable",
    issue: "scope:projection",
    value: null,
  });
  equal(projection.pods.value?.[0]?.state, null);
  equal(deriveOverallStatus(projection), "idle");
});

test("状态栏资产在场而本地设置是缺状态栏键的 JSON 对象：settings 为 drift 而不是 unreadable", {
  timeout: 120_000,
}, async (t) => {
  const workspace = await maintainedWorkspace(t);
  const assetBytes = new TextEncoder().encode("#!/bin/sh\necho wakeflow\n");
  const assetsDirectory = absolute(
    workspace.root,
    `${hostRuntimeRootRef("claude-code")}/operations/assets`,
  );
  mkdirSync(assetsDirectory, { recursive: true });
  writeFileSync(path.join(assetsDirectory, CLAUDE_CODE_STATUSLINE_ASSET_FILE_NAME), assetBytes, {
    mode: 0o600,
  });
  const settingsPath = absolute(workspace.root, CLAUDE_CODE_LOCAL_SETTINGS_REF);
  mkdirSync(path.dirname(settingsPath), { recursive: true });
  writeFileSync(settingsPath, `${JSON.stringify({ permissions: {} })}\n`, { mode: 0o600 });
  chmodSync(settingsPath, 0o600);
  const claudeHost = CODEX_TEST_OBSERVATION_HOSTS.find((host) => host.hostId === "claude-code");
  if (claudeHost === undefined) throw new Error("Expected a Claude Code observation host.");
  const observation = await observeWorkspace(
    workspace.rooted,
    workspace.snapshot,
    workspace.ledgerRoot,
    {
      hosts: [
        {
          ...claudeHost,
          assets: {
            statusline: {
              fileName: CLAUDE_CODE_STATUSLINE_ASSET_FILE_NAME,
              digest: computeSha256Digest(assetBytes),
              settings: {
                path: CLAUDE_CODE_LOCAL_SETTINGS_REF,
                key: CLAUDE_CODE_STATUSLINE_SETTINGS_KEY,
                expectedEntry: claudeCodeStatuslineSettingsEntry,
                ownsEntry: claudeCodeStatuslineEntryIsWakeflows,
              },
            },
            companions: [],
          },
        },
      ],
      currentHostId: "claude-code",
      scope: "full",
      clock: () => OBSERVED_AT,
    },
  );
  deepEqual(
    observation.assets.map((asset) => [
      asset.hostId,
      asset.status,
      asset.settings,
      asset.companion,
      asset.issue,
    ]),
    [["claude-code", "current", "drift", null, null]],
  );

  // 用户自己的状态行（复审 T31）：没有 Wakeflow 标记的命令报 custom，模式与内容都不比较。
  writeFileSync(
    settingsPath,
    `${JSON.stringify({ statusLine: { type: "command", command: "echo mine" } })}\n`,
    { mode: 0o644 },
  );
  const custom = await observeWorkspace(
    workspace.rooted,
    workspace.snapshot,
    workspace.ledgerRoot,
    {
      hosts: [
        {
          ...claudeHost,
          assets: {
            statusline: {
              fileName: CLAUDE_CODE_STATUSLINE_ASSET_FILE_NAME,
              digest: computeSha256Digest(assetBytes),
              settings: {
                path: CLAUDE_CODE_LOCAL_SETTINGS_REF,
                key: CLAUDE_CODE_STATUSLINE_SETTINGS_KEY,
                expectedEntry: claudeCodeStatuslineSettingsEntry,
                ownsEntry: claudeCodeStatuslineEntryIsWakeflows,
              },
            },
            companions: [],
          },
        },
      ],
      currentHostId: "claude-code",
      scope: "full",
      clock: () => OBSERVED_AT,
    },
  );
  deepEqual(
    custom.assets.map((asset) => [asset.hostId, asset.status, asset.settings]),
    [["claude-code", "current", "custom"]],
  );
});

test("桌面传输的资产期望（ADR-0025 D6）：没有状态栏时 settings 为 not-applicable，整票由桌面助手决定", {
  timeout: 120_000,
}, async (t) => {
  const workspace = await maintainedWorkspace(t);
  const helperBytes = new TextEncoder().encode("#!/usr/bin/env node\nconsole.log('desktop');\n");
  const claudeHost = CODEX_TEST_OBSERVATION_HOSTS.find((host) => host.hostId === "claude-code");
  if (claudeHost === undefined) throw new Error("Expected a Claude Code observation host.");
  const desktopAssets = {
    statusline: null,
    companions: [
      { fileName: CLAUDE_CODE_DESKTOP_ASSET_FILE_NAME, digest: computeSha256Digest(helperBytes) },
    ],
  };
  const observeDesktop = () =>
    observeWorkspace(workspace.rooted, workspace.snapshot, workspace.ledgerRoot, {
      hosts: [{ ...claudeHost, assets: desktopAssets }],
      currentHostId: "claude-code",
      scope: "full",
      clock: () => OBSERVED_AT,
    });
  const assetOf = (observation: Readonly<WorkspaceObservation>) =>
    observation.assets.map((asset) => [
      asset.hostId,
      asset.status,
      asset.settings,
      asset.companion,
      asset.issue,
    ]);
  // 助手还没发布：整票 missing 并点名桌面助手；没有状态栏条目可核对。
  deepEqual(assetOf(await observeDesktop()), [
    ["claude-code", "missing", "not-applicable", CLAUDE_CODE_DESKTOP_ASSET_FILE_NAME, null],
  ]);
  const assetsDirectory = absolute(
    workspace.root,
    `${hostRuntimeRootRef("claude-code")}/operations/assets`,
  );
  mkdirSync(assetsDirectory, { recursive: true });
  const helperPath = path.join(assetsDirectory, CLAUDE_CODE_DESKTOP_ASSET_FILE_NAME);
  writeFileSync(helperPath, helperBytes, { mode: 0o600 });
  deepEqual(assetOf(await observeDesktop()), [
    ["claude-code", "current", "not-applicable", null, null],
  ]);
  writeFileSync(helperPath, new TextEncoder().encode("changed\n"), { mode: 0o600 });
  deepEqual(assetOf(await observeDesktop()), [
    ["claude-code", "drift", "not-applicable", CLAUDE_CODE_DESKTOP_ASSET_FILE_NAME, null],
  ]);
});

test("域隔离：看板目录被文件顶替只让 board 不可用；声明目录被文件顶替只让 claims 不可用；非法声明文件只计 unreadable", {
  timeout: 120_000,
}, async (t) => {
  const workspace = await maintainedWorkspace(t);
  const boardPath = absolute(workspace.root, REQUIREMENT_BOARD_ROOT_REF);
  rmSync(boardPath, { recursive: true, force: true });
  writeFileSync(boardPath, "not a directory\n", { mode: 0o600 });
  const boardBroken = await observe(workspace);
  equal(boardBroken.board.status, "unavailable");
  equal(boardBroken.board.issue?.startsWith("board:"), true, boardBroken.board.issue ?? "");
  equal(boardBroken.board.value, null);
  equal(boardBroken.layout.status, "observed");
  equal(boardBroken.demands.status, "observed");
  equal(boardBroken.claims.status, "observed");
  equal(boardBroken.pods.status, "observed");
  equal(boardBroken.repositories.status, "observed");
  equal(deriveOverallStatus(boardBroken), "degraded");
  rmSync(boardPath);
  mkdirSync(boardPath, { mode: 0o700 });

  const claimsPath = absolute(workspace.root, WORK_CLAIMS_ROOT_REF);
  rmSync(claimsPath, { recursive: true, force: true });
  mkdirSync(path.dirname(claimsPath), { recursive: true, mode: 0o700 });
  writeFileSync(claimsPath, "not a directory\n", { mode: 0o600 });
  const claimsBroken = await observe(workspace);
  equal(claimsBroken.claims.status, "unavailable");
  equal(claimsBroken.claims.issue?.startsWith("claims:"), true, claimsBroken.claims.issue ?? "");
  equal(claimsBroken.board.status, "observed");
  equal(claimsBroken.demands.status, "observed");
  equal(deriveOverallStatus(claimsBroken), "degraded");
  rmSync(claimsPath);

  mkdirSync(claimsPath, { mode: 0o700 });
  writeFileSync(path.join(claimsPath, `${createWakeflowDurableId("window")}.json`), "{not json", {
    mode: 0o600,
  });
  writeFileSync(path.join(claimsPath, "stray.txt"), "x\n", { mode: 0o600 });
  const unreadable = await observe(workspace);
  equal(unreadable.claims.status, "observed");
  deepEqual(unreadable.claims.value, { claims: [], unreadable: 2 });
  equal(deriveOverallStatus(unreadable), "idle");
});

test("中止信号从任一域上抛，不被隔离成 unavailable", { timeout: 120_000 }, async (t) => {
  const workspace = await maintainedWorkspace(t);
  await rejects(observe(workspace, "full", AbortSignal.abort()), OperationAbortedError);
});

test("孤儿声明与 overall：持有者不是活动 Demand 或绑定不是当前代即孤儿；active / degraded / blocked / maintenance 只看观察记录", {
  timeout: 120_000,
}, async () => {
  const fixture = await createDeliveryWorkspaceFixture();
  try {
    git(path.join(fixture.fixtureRoot, "ProductA"), "init", "--quiet", "--initial-branch=main");
    const snapshot = await readWakeflowConfigAuthoritySnapshot(fixture.workspaceRoot);
    const ledgerRoot = await openLedger(snapshot);
    try {
      const workspace = { rooted: fixture.workspaceRoot, snapshot, ledgerRoot };
      const idle = await observe(workspace);
      equal(idle.demands.value?.[0]?.loaded?.aggregate.state.lifecycle, "active");
      equal(idle.repositories.value?.[0]?.status, "observed");
      deepEqual(orphanWorkClaims(idle), []);
      equal(deriveOverallStatus(idle), "active");

      // 经切片取得的声明：活动 Demand 加当前绑定，不是孤儿。
      await prepareFixtureDelivery(fixture);
      const held = await observe(workspace);
      equal(held.claims.value?.claims.length, 1);
      equal(held.claims.value?.claims[0]?.bindingId, fixture.route.bindingId);
      deepEqual(orphanWorkClaims(held), []);
      equal(deriveOverallStatus(held), "active");

      // 绑定不是当前代：孤儿；持有者不是活动 Demand：孤儿。
      const staleBinding = createWorkClaim({
        claimId: createWakeflowDurableId("work-claim"),
        hostId: "codex",
        windowId: parseWakeflowDurableIdOfKind(CONTROLLER_WINDOW_ID, "window"),
        bindingId: createWakeflowWindowHostBindingId(),
        holder: {
          demandId: parseWakeflowDurableIdOfKind(fixture.demandId, "demand"),
          targetTaskId: parseWakeflowDurableIdOfKind(fixture.targetTaskId, "target-task"),
          deliveryId: createWakeflowDurableId("target-delivery"),
          generation: 1,
        },
        claimedAt: CLAIMED_AT,
      });
      const foreignDemand = createWorkClaim({
        claimId: createWakeflowDurableId("work-claim"),
        hostId: "codex",
        windowId: parseWakeflowDurableIdOfKind(DESIGN_WINDOW_ID, "window"),
        bindingId: fixture.route.bindingId,
        holder: {
          demandId: createWakeflowDurableId("demand"),
          targetTaskId: createWakeflowDurableId("target-task"),
          deliveryId: createWakeflowDurableId("target-delivery"),
          generation: 1,
        },
        claimedAt: CLAIMED_AT,
      });
      equal((await takeWorkClaim(fixture.workspaceRoot, staleBinding)).disposition, "created");
      equal((await takeWorkClaim(fixture.workspaceRoot, foreignDemand)).disposition, "created");
      const orphaned = await observe(workspace);
      deepEqual(
        orphanWorkClaims(orphaned)
          .map((claim) => claim.windowId)
          .sort(),
        [CONTROLLER_WINDOW_ID, DESIGN_WINDOW_ID],
      );
      equal(deriveOverallStatus(orphaned), "degraded");
      // status 的认领恢复只点 release-claim 也会放行的孤儿（1.4.9 批 2 A）：这两份都会放行。
      const windowsOf = (claims: readonly Readonly<{ readonly windowId: string }>[]) =>
        claims.map((claim) => claim.windowId).sort();
      deepEqual(windowsOf(releasableOrphanWorkClaims(orphaned, "codex")), [
        CONTROLLER_WINDOW_ID,
        DESIGN_WINDOW_ID,
      ]);
      // 经切片取得的那份认领（持有者是夹具的 Demand、绑定是当前代）在下面两种情形里被标成孤儿，端点却不放行，
      // 动作不点；绑定不是当前代的那份与持有者不在活动根下的那份照样点。
      const heldWindowId = held.claims.value?.claims[0]?.windowId;
      if (heldWindowId === undefined) throw new Error("Expected the fixture claim.");
      const allOrphans = [CONTROLLER_WINDOW_ID, DESIGN_WINDOW_ID, heldWindowId].sort();
      // 持有者列在活动根里却读不出。
      const unreadableHolder: Readonly<WorkspaceObservation> = {
        ...orphaned,
        demands: {
          status: "observed",
          issue: null,
          value: (orphaned.demands.value ?? []).map((demand) => ({
            ...demand,
            status: "unavailable" as const,
            issue: "demand-authority",
            loaded: null,
            reviewSnapshot: null,
            route: null,
            next: null,
          })),
        },
      };
      deepEqual(windowsOf(orphanWorkClaims(unreadableHolder)), allOrphans);
      deepEqual(windowsOf(releasableOrphanWorkClaims(unreadableHolder, "codex")), [
        CONTROLLER_WINDOW_ID,
        DESIGN_WINDOW_ID,
      ]);
      // 持有者的根还在而生命周期已到终态。
      const terminalHolder: Readonly<WorkspaceObservation> = {
        ...orphaned,
        demands: {
          status: "observed",
          issue: null,
          value: (orphaned.demands.value ?? []).map((demand) =>
            demand.loaded === null
              ? demand
              : {
                  ...demand,
                  loaded: {
                    ...demand.loaded,
                    aggregate: {
                      ...demand.loaded.aggregate,
                      state: { ...demand.loaded.aggregate.state, lifecycle: "completed" as const },
                    },
                  },
                },
          ),
        },
      };
      deepEqual(windowsOf(orphanWorkClaims(terminalHolder)), allOrphans);
      deepEqual(windowsOf(releasableOrphanWorkClaims(terminalHolder, "codex")), [
        CONTROLLER_WINDOW_ID,
        DESIGN_WINDOW_ID,
      ]);
      // 活动 Demand 集合读不出：一份也不点。
      equal(
        releasableOrphanWorkClaims(
          { ...orphaned, demands: { status: "unavailable", issue: "demands:x", value: null } },
          "codex",
        ).length,
        0,
      );
      // projection 作用域不核对绑定代际，只核对活动 Demand。
      deepEqual(
        orphanWorkClaims(await observe(workspace, "projection")).map((claim) => claim.windowId),
        [DESIGN_WINDOW_ID],
      );

      // blocked：活动 Demand 路由 blocked / awaiting-decision，或 closing 中的 pod。
      const demands = held.demands.value ?? [];
      for (const disposition of ["blocked", "awaiting-decision"] as const) {
        const rerouted: Readonly<WorkspaceObservation> = {
          ...held,
          demands: {
            status: "observed",
            issue: null,
            value: demands.map((demand) => ({
              ...demand,
              route:
                demand.route === null
                  ? null
                  : ({ ...demand.route, disposition } as Readonly<DemandControllerRoute>),
            })),
          },
        };
        equal(deriveOverallStatus(rerouted), "blocked", disposition);
      }
      const closingPod: Readonly<WorkspaceObservation> = {
        ...held,
        pods: {
          status: "observed",
          issue: null,
          value: (held.pods.value ?? []).map((pod) => ({ ...pod, state: "closing" as const })),
        },
      };
      equal(deriveOverallStatus(closingPod), "blocked");

      // maintenance：配置或活动布局读不到，压过其他一切。
      const layoutUnavailable: Readonly<WorkspaceObservation> = {
        ...closingPod,
        layout: { status: "unavailable", issue: "layout:root-scope", value: null },
      };
      equal(deriveOverallStatus(layoutUnavailable), "maintenance");
      const layoutValue = held.layout.value;
      if (layoutValue === null) throw new Error("Expected an observed active layout.");
      const layoutIncomplete: Readonly<WorkspaceObservation> = {
        ...held,
        layout: {
          status: "observed",
          issue: null,
          value: { ...layoutValue, status: "incomplete" as const },
        },
      };
      equal(deriveOverallStatus(layoutIncomplete), "maintenance");

      // degraded：任一域不可用或 hook 通道有读不出的记录。
      const hooksSkipped: Readonly<WorkspaceObservation> = {
        ...held,
        hooks: held.hooks.map((host) => ({ ...host, skipped: 1 })),
      };
      equal(deriveOverallStatus(hooksSkipped), "degraded");
    } finally {
      await ledgerRoot.close();
    }
  } finally {
    await cleanupDeliveryWorkspaceFixture(fixture);
  }
});
