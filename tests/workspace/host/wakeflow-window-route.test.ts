import { deepEqual, equal, rejects } from "node:assert/strict";
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { type TestContext, test } from "node:test";

import {
  parseWakeflowConfig,
  type WakeflowConfigModel,
} from "../../../src/configuration/wakeflow-config.js";
import {
  parseWakeflowDurableIdOfKind,
  type WakeflowDurableId,
} from "../../../src/contracts/identity/wakeflow-durable-id.js";
import { computeCanonicalJsonSha256Digest } from "../../../src/foundation/crypto/canonical-json-sha256.js";
import { parseJsonValue } from "../../../src/foundation/data/json-value.js";
import { materializeDirectoryPath } from "../../../src/foundation/filesystem/durable-directory-materialization.js";
import { parsePortableResourcePath } from "../../../src/foundation/filesystem/portable-resource-path.js";
import { RootedDirectory } from "../../../src/foundation/filesystem/rooted-directory.js";
import { parseUtcInstant } from "../../../src/foundation/time/utc-instant.js";
import {
  createPodWorktreeReceipt,
  writePodWorktreeReceipt,
} from "../../../src/governance/pod/pod-worktree-receipts.js";
import { CLAUDE_CODE_HOST } from "../../../src/hosts/claude-code/claude-code-host.js";
import { CODEX_HOST } from "../../../src/hosts/codex/codex-host.js";
import { WakeflowError } from "../../../src/kernel/error.js";
import { hostWindowLocatorsRootRef } from "../../../src/kernel/layout.js";
import {
  resolveWakeflowHostView,
  type WakeflowHost,
  type WakeflowHostView,
} from "../../../src/workspace/host/wakeflow-host.js";
import {
  readWakeflowWindowBindings,
  resolveWakeflowWindowRoute,
} from "../../../src/workspace/host/wakeflow-window-route.js";
import {
  createWindowLocatorRecord,
  writeWindowLocator,
} from "../../../src/workspace/host-runtime/wakeflow-window-locator-store.js";
import type { WakeflowWindowLocatorTarget } from "../../../src/workspace/host-runtime/wakeflow-window-transport-port.js";
import type { WakeflowWindowHostBinding } from "../../../src/workspace/window-runtime/wakeflow-window-host-binding.js";
import {
  createWakeflowWindowHostBindingInStore,
  WakeflowWindowHostBindingStoreError,
  withWakeflowWindowHostBindingStore,
} from "../../../src/workspace/window-runtime/wakeflow-window-host-binding-store.js";
import { compileWakeflowWindowHostBindingStoreAuthority } from "../../../src/workspace/window-runtime/wakeflow-window-host-binding-store-authority.js";
import { parseWakeflowWindowHostHandle } from "../../../src/workspace/window-runtime/wakeflow-window-host-identity-profile.js";
import { compileWakeflowWindowLaunchIntents } from "../../../src/workspace/window-runtime/wakeflow-window-launch-intent.js";
import { publishFreshWakeflowWindowRuntime } from "../../../src/workspace/window-runtime/wakeflow-window-runtime-fresh-publication.js";
import { wakeflowWindowHostBindingRef } from "../../../src/workspace/wakeflow-window-runtime-paths.js";
import { createMinimalWakeflowConfig } from "../../configuration/wakeflow-config.fixture.js";
import { useDisposableDurability } from "../../support/disposable-durability.js";
import { materializeFixtureOperationScope } from "../../support/workspace-operation-scope.fixture.js";

useDisposableDurability();

/**
 * 1 级（组件）：窗口路由与绑定读取只写一次（ADR-0013 决定 C，theme C 批 H）。在一次性根上发布宿主运行时、经
 * 绑定存储登记窗口、写定位记录与 worktree 回执，然后按宿主视图读：运行时未物化时读出空集或以 binding-store 拒绝；
 * 路由的拒绝都在调用方给的路径；会话 id 只在传输有定位子时读当前绑定代际的定位记录，由传输端口给出——桌面
 * 给出 id，tmux 与项目聊天给 null，项目聊天连读都不读。
 */

const CONTROLLER = window("window_55555555-5555-4555-8555-555555555555");
const PRODUCT = window("window_88888888-8888-4888-8888-888888888888");
const FEATURE_PRODUCT = window("window_aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa");
const FEATURE_POD_ID = "pod_bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const REPOSITORY_ID = "repository_22222222-2222-4222-8222-222222222222";
const REGISTERED_AT = parseUtcInstant("2026-11-28T09:00:00.000Z");
const DESKTOP_SESSION_ID = "local_0f0f0f0f-0f0f-4f0f-8f0f-0f0f0f0f0f0f";
const ERROR_PATH = "$request.targetTaskId";

function window(value: string): WakeflowDurableId<"window"> {
  return parseWakeflowDurableIdOfKind(value, "window");
}

/** 最小配置，加一个 worktree pod（一个 pod 带全套角色的窗口）：它的产品窗口按回执取检出。 */
function model(transport: "tmux" | "desktop" | null = null): WakeflowConfigModel {
  const value = createMinimalWakeflowConfig();
  const topology = value.topology as { windows: Record<string, unknown>[] };
  topology.windows.push(
    {
      windowId: "window_c1c1c1c1-c1c1-4c1c-8c1c-c1c1c1c1c1c1",
      podId: FEATURE_POD_ID,
      role: "controller",
      displayName: "Controller",
      root: { kind: "program" },
    },
    {
      windowId: "window_c2c2c2c2-c2c2-4c2c-8c2c-c2c2c2c2c2c2",
      podId: FEATURE_POD_ID,
      role: "design",
      displayName: "Design",
      root: { kind: "support-surface", surfaceId: "surface_33333333-3333-4333-8333-333333333333" },
    },
    {
      windowId: "window_c3c3c3c3-c3c3-4c3c-8c3c-c3c3c3c3c3c3",
      podId: FEATURE_POD_ID,
      role: "test",
      displayName: "Test",
      root: { kind: "support-surface", surfaceId: "surface_44444444-4444-4444-8444-444444444444" },
    },
    {
      windowId: FEATURE_PRODUCT,
      podId: FEATURE_POD_ID,
      role: "product",
      displayName: "Product A (feature)",
      root: { kind: "repository", repositoryId: REPOSITORY_ID },
    },
  );
  (value.pods as Record<string, unknown>[]).push({
    podId: FEATURE_POD_ID,
    name: "feature",
    placement: "worktree",
    lifecycle: "open",
    worktrees: [
      { repositoryId: REPOSITORY_ID, windowId: FEATURE_PRODUCT, suggestedName: "wakeflow-feature" },
    ],
    closing: null,
  });
  if (transport !== null) value.hosts = { "claude-code": { windowTransport: transport } };
  return parseWakeflowConfig(value);
}

async function workspace(t: TestContext): Promise<RootedDirectory> {
  const absolutePath = realpathSync(mkdtempSync(path.join(os.tmpdir(), "wakeflow-window-route-")));
  materializeFixtureOperationScope(absolutePath);
  const root = await RootedDirectory.open(absolutePath);
  t.after(async () => {
    await root.close();
    rmSync(absolutePath, { recursive: true, force: true });
  });
  await materializeDirectoryPath(root, parsePortableResourcePath(".wakeflow-local/runtime"), {
    mode: 0o700,
  });
  return root;
}

/** 发布这个宿主选出传输的运行时，返回视图。 */
async function published(
  root: RootedDirectory,
  host: Readonly<WakeflowHost>,
  config: WakeflowConfigModel,
): Promise<Readonly<WakeflowHostView>> {
  const view = resolveWakeflowHostView(host, config);
  await publishFreshWakeflowWindowRuntime(root, config, view.resourceProfile, {
    recoveringFreshPublication: false,
  });
  return view;
}

async function register(
  root: RootedDirectory,
  view: Readonly<WakeflowHostView>,
  config: WakeflowConfigModel,
  windowId: WakeflowDurableId<"window">,
  uuid: string,
): Promise<Readonly<WakeflowWindowHostBinding>> {
  const { resourceProfile, identityProfile } = view;
  const authority = compileWakeflowWindowHostBindingStoreAuthority(
    config,
    resourceProfile,
    identityProfile,
  );
  const intent = compileWakeflowWindowLaunchIntents(config, resourceProfile).intents.find(
    (entry) => entry.windowId === windowId,
  );
  if (intent === undefined) throw new Error("Expected the launch intent of the window.");
  return withWakeflowWindowHostBindingStore(
    root,
    authority,
    { uuidFactory: () => uuid, wallClock: () => REGISTERED_AT },
    (store) =>
      createWakeflowWindowHostBindingInStore(
        root,
        {
          ...authority,
          windowId,
          bindingRef: wakeflowWindowHostBindingRef(resourceProfile, windowId),
          launchIntentDigest: intent.intentDigest,
          handle: parseWakeflowWindowHostHandle(identityProfile, {
            kind: identityProfile.handleKind,
            value: `session-${uuid}`,
          }),
          observedAt: REGISTERED_AT,
        },
        store,
      ),
  );
}

async function writeLocator(
  root: RootedDirectory,
  view: Readonly<WakeflowHostView>,
  binding: Readonly<WakeflowWindowHostBinding>,
  bindingId: string,
  target: WakeflowWindowLocatorTarget,
): Promise<void> {
  const codecs = view.transport.port.locatorCodecs;
  await writeWindowLocator(
    root,
    createWindowLocatorRecord(
      {
        programId: binding.programId,
        hostId: view.hostId,
        windowId: binding.windowId,
        bindingId,
        registeredAt: REGISTERED_AT,
        target,
      },
      codecs,
    ),
    codecs,
    undefined,
  );
}

function refusedAt(reason: string, errorPath = ERROR_PATH) {
  return (error: unknown) =>
    error instanceof WakeflowError &&
    error.code === "precondition-failed" &&
    error.reason === reason &&
    error.path === errorPath;
}

test("绑定读取：宿主运行时未物化时 absentRuntime empty 读出空集，缺省照常读并以 binding-store 拒绝在给定路径（带 cause）；物化后读出登记的绑定", async (t) => {
  const root = await workspace(t);
  const config = model();
  const view = resolveWakeflowHostView(CODEX_HOST, config);
  deepEqual(
    await readWakeflowWindowBindings(root, view, config, {
      errorPath: "$request.root",
      absentRuntime: "empty",
    }),
    [],
  );
  await rejects(
    readWakeflowWindowBindings(root, view, config, { errorPath: "$request.demandId" }),
    (error: unknown) =>
      refusedAt("binding-store", "$request.demandId")(error) &&
      error instanceof WakeflowError &&
      error.cause instanceof WakeflowWindowHostBindingStoreError,
  );
  await published(root, CODEX_HOST, config);
  const binding = await register(
    root,
    view,
    config,
    CONTROLLER,
    "11111111-1111-4111-8111-aaaaaaaaaaaa",
  );
  for (const absentRuntime of ["empty", "read"] as const) {
    deepEqual(
      await readWakeflowWindowBindings(root, view, config, {
        errorPath: "$request.root",
        absentRuntime,
      }),
      [binding],
    );
  }
});

test("路由：绑定、启动意图、摘要与到达方式；没有绑定是 binding-missing，视图的宿主与绑定不同是 binding-host，都在调用方给的路径", async (t) => {
  const root = await workspace(t);
  const config = model();
  const view = await published(root, CODEX_HOST, config);
  await rejects(
    resolveWakeflowWindowRoute(root, view, config, CONTROLLER, {
      errorPath: ERROR_PATH,
      worktree: "required",
    }),
    refusedAt("binding-missing"),
  );
  const binding = await register(
    root,
    view,
    config,
    CONTROLLER,
    "22222222-2222-4222-8222-aaaaaaaaaaaa",
  );
  const route = await resolveWakeflowWindowRoute(root, view, config, CONTROLLER, {
    errorPath: ERROR_PATH,
    worktree: "required",
  });
  equal(route.binding.bindingId, binding.bindingId);
  equal(route.bindingDigest, computeCanonicalJsonSha256Digest(parseJsonValue(binding, "$binding")));
  equal(route.intent.windowId, CONTROLLER);
  equal(route.transport, "project-thread");
  equal(route.desktopSessionId, null);
  equal(route.worktreePath, null, "a primary-pod window has no worktree checkout");
  // 视图的宿主标识与它的 profile 不是同一个宿主：读到的绑定属于 profile 的宿主，不属于视图的宿主。
  const foreign = Object.freeze({ ...view, hostId: "claude-code" as const });
  await rejects(
    resolveWakeflowWindowRoute(root, foreign, config, CONTROLLER, {
      errorPath: "$request.demandId",
      worktree: "ignore",
    }),
    refusedAt("binding-host", "$request.demandId"),
  );
});

test("worktree 产品窗口：要求 worktree 时回执缺失是 worktree-receipt-missing、属于上一代绑定是 worktree-receipt-stale，同代给出检出路径；不要求时不读回执", async (t) => {
  const root = await workspace(t);
  const config = model();
  const view = await published(root, CLAUDE_CODE_HOST, config);
  const binding = await register(
    root,
    view,
    config,
    FEATURE_PRODUCT,
    "33333333-3333-4333-8333-aaaaaaaaaaaa",
  );
  const required = { errorPath: ERROR_PATH, worktree: "required" } as const;
  await rejects(
    resolveWakeflowWindowRoute(root, view, config, FEATURE_PRODUCT, required),
    refusedAt("worktree-receipt-missing"),
  );
  const ignored = await resolveWakeflowWindowRoute(root, view, config, FEATURE_PRODUCT, {
    errorPath: ERROR_PATH,
    worktree: "ignore",
  });
  equal(ignored.worktreePath, null);
  const checkout = path.join(root.absolutePath, "feature-checkout");
  const receiptFor = (bindingId: string) =>
    createPodWorktreeReceipt({
      hostId: view.hostId,
      podId: FEATURE_POD_ID,
      windowId: FEATURE_PRODUCT,
      repositoryId: REPOSITORY_ID,
      bindingId,
      worktree: { path: checkout, head: "a".repeat(40), branch: "feature", locked: false },
      observedAt: REGISTERED_AT,
    });
  await writePodWorktreeReceipt(
    root,
    receiptFor("window_binding_00000000-0000-4000-8000-000000000000"),
  );
  await rejects(
    resolveWakeflowWindowRoute(root, view, config, FEATURE_PRODUCT, required),
    refusedAt("worktree-receipt-stale"),
  );
  await writePodWorktreeReceipt(root, receiptFor(binding.bindingId));
  equal(
    (await resolveWakeflowWindowRoute(root, view, config, FEATURE_PRODUCT, required)).worktreePath,
    checkout,
  );
});

test("会话 id：桌面传输从当前绑定代际的桌面定位记录读出，别的代际为 null；tmux 传输的定位记录给不出会话 id", async (t) => {
  const options = { errorPath: ERROR_PATH, worktree: "ignore" } as const;
  const desktopRoot = await workspace(t);
  const desktopConfig = model("desktop");
  const desktop = await published(desktopRoot, CLAUDE_CODE_HOST, desktopConfig);
  const desktopBinding = await register(
    desktopRoot,
    desktop,
    desktopConfig,
    CONTROLLER,
    "44444444-4444-4444-8444-aaaaaaaaaaaa",
  );
  const desktopTarget = { provider: "desktop", payload: { sessionId: DESKTOP_SESSION_ID } };
  await writeLocator(
    desktopRoot,
    desktop,
    desktopBinding,
    "window_binding_00000000-0000-4000-8000-000000000000",
    desktopTarget,
  );
  const olderGeneration = await resolveWakeflowWindowRoute(
    desktopRoot,
    desktop,
    desktopConfig,
    CONTROLLER,
    options,
  );
  equal(olderGeneration.transport, "desktop-session");
  equal(olderGeneration.desktopSessionId, null);
  await writeLocator(desktopRoot, desktop, desktopBinding, desktopBinding.bindingId, desktopTarget);
  equal(
    (await resolveWakeflowWindowRoute(desktopRoot, desktop, desktopConfig, CONTROLLER, options))
      .desktopSessionId,
    DESKTOP_SESSION_ID,
  );

  const tmuxRoot = await workspace(t);
  const tmuxConfig = model();
  const tmux = await published(tmuxRoot, CLAUDE_CODE_HOST, tmuxConfig);
  const tmuxBinding = await register(
    tmuxRoot,
    tmux,
    tmuxConfig,
    CONTROLLER,
    "55555555-5555-4555-8555-aaaaaaaaaaaa",
  );
  await writeLocator(tmuxRoot, tmux, tmuxBinding, tmuxBinding.bindingId, {
    provider: "tmux",
    payload: { socketName: null, sessionName: "wakeflow", windowId: "@1", paneId: "%1" },
  });
  const tmuxRoute = await resolveWakeflowWindowRoute(
    tmuxRoot,
    tmux,
    tmuxConfig,
    CONTROLLER,
    options,
  );
  equal(tmuxRoute.transport, "tmux-session");
  equal(tmuxRoute.desktopSessionId, null);
});

test("项目聊天没有定位子：路由不读定位记录——那里放着读不出的文件也照常给出路由，会话 id 为 null", async (t) => {
  const root = await workspace(t);
  const config = model();
  const view = await published(root, CODEX_HOST, config);
  await register(root, view, config, PRODUCT, "66666666-6666-4666-8666-aaaaaaaaaaaa");
  const locators = path.join(root.absolutePath, ...hostWindowLocatorsRootRef("codex").split("/"));
  mkdirSync(locators, { recursive: true, mode: 0o700 });
  writeFileSync(path.join(locators, `${PRODUCT}.json`), "not a locator\n", { mode: 0o600 });
  const route = await resolveWakeflowWindowRoute(root, view, config, PRODUCT, {
    errorPath: ERROR_PATH,
    worktree: "required",
  });
  equal(route.desktopSessionId, null);
  equal(route.transport, "project-thread");
});
