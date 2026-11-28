import type { WakeflowConfigModel } from "../../configuration/wakeflow-config.js";
import type { WakeflowDurableId } from "../../contracts/identity/wakeflow-durable-id.js";
import type { WakeflowHostId } from "../../contracts/vocabulary/wakeflow-host-id.js";
import { computeCanonicalJsonSha256Digest } from "../../foundation/crypto/canonical-json-sha256.js";
import { computeSha256Digest, type Sha256Digest } from "../../foundation/crypto/sha256.js";
import { parseJsonValue } from "../../foundation/data/json-value.js";
import type { PortableResourcePath } from "../../foundation/filesystem/portable-resource-path.js";
import {
  type RootedDirectory,
  RootedDirectoryError,
} from "../../foundation/filesystem/rooted-directory.js";
import { signalOptions } from "../../foundation/node/abort-signal.js";
import { encodeUtf8 } from "../../foundation/text/utf8.js";
import type { UtcInstant } from "../../foundation/time/utc-instant.js";
import { readPodWorktreeReceipt } from "../../governance/pod/pod-worktree-receipts.js";
import { fail } from "../../kernel/error.js";
import {
  HOST_HOOK_RECORDS_MAXIMUM,
  type HostHookObservation,
  readHostHookObservations,
} from "../../kernel/hook-observations.js";
import { readBoundWindowLocator } from "../host-runtime/wakeflow-window-locator-store.js";
import type { WakeflowWindowHostBinding } from "../window-runtime/wakeflow-window-host-binding.js";
import {
  inspectWakeflowWindowHostBindingInventory,
  WakeflowWindowHostBindingStoreError,
} from "../window-runtime/wakeflow-window-host-binding-store.js";
import { compileWakeflowWindowHostBindingStoreAuthority } from "../window-runtime/wakeflow-window-host-binding-store-authority.js";
import {
  compileWakeflowWindowLaunchIntents,
  type WakeflowWindowLaunchIntent,
} from "../window-runtime/wakeflow-window-launch-intent.js";
import type { WakeflowWorkspaceHostResourceProfile } from "../workspace-host-resource-profile.js";
import type { WakeflowHostTransportData, WakeflowHostView } from "./wakeflow-host.js";

/**
 * Wakeflow Workspace / Host：窗口路由与会话记录，只写一次（ADR-0013 决定 C）。
 *
 * 投递与结果评审都要按窗口找到"它此刻的绑定、启动意图、到达方式与 worktree 检出"，pod 与评审要读一个宿主的
 * 全部绑定，投递与评审要读一个会话的 hook 记录。这些读法此前在各切片里各写一份；这里写一次，拒绝的
 * `path` 由调用方给出（各工具点名目标的请求字段），所以公共字节不变。执行端点切片是绑定的写者，保留它自己
 * 的绑定存储错误表，不走这里。
 */

/** 一个窗口此刻的路由：本工作区经选出的传输到达它的全部事实。 */
export interface WakeflowWindowRoute {
  readonly binding: Readonly<WakeflowWindowHostBinding>;
  readonly bindingDigest: Sha256Digest;
  readonly handleDigest: Sha256Digest;
  /** 本工作区到达窗口的方式（X29）：选出的宿主画像的启动模板种类，许可的 hostAction 原样给出。 */
  readonly transport: WakeflowWorkspaceHostResourceProfile["launch"]["kind"];
  /** 这个窗口的会话 id（X29）：只有以会话 id 为定位的传输给出，其余为 null。 */
  readonly desktopSessionId: string | null;
  readonly intent: Readonly<WakeflowWindowLaunchIntent>;
  /** worktree pod 产品窗口的检出 realpath（来自回执，只在内存里，从不进入 prompt 或结果）。 */
  readonly worktreePath: string | null;
}

/** 一个窗口当前的绑定与它的摘要。 */
export interface WakeflowWindowBindingRead {
  readonly binding: Readonly<WakeflowWindowHostBinding>;
  readonly bindingDigest: Sha256Digest;
}

interface RouteReadOptions {
  /** 拒绝指向的请求字段。 */
  readonly errorPath: string;
  readonly signal?: AbortSignal | undefined;
}

/**
 * 一个宿主在这个工作区登记的全部窗口绑定。`absentRuntime: "empty"`：该宿主的运行时还没物化（它的制品还没
 * 初始化过本工作区）即没有绑定，不是读失败；缺省照常读，缺席由绑定存储自己报出。
 */
export async function readWakeflowWindowBindings(
  root: RootedDirectory,
  view: Readonly<WakeflowHostView<WakeflowHostTransportData>>,
  model: WakeflowConfigModel,
  options: Readonly<RouteReadOptions & { readonly absentRuntime?: "empty" | "read" }>,
): Promise<readonly Readonly<WakeflowWindowHostBinding>[]> {
  const authority = compileWakeflowWindowHostBindingStoreAuthority(
    model,
    view.resourceProfile,
    view.identityProfile,
  );
  if (
    options.absentRuntime === "empty" &&
    !(await bindingRootPresent(root, authority.bindingRootRef, options.errorPath))
  ) {
    return Object.freeze([]);
  }
  try {
    return (
      await inspectWakeflowWindowHostBindingInventory(
        root,
        authority,
        signalOptions(options.signal),
      )
    ).bindings;
  } catch (error: unknown) {
    if (error instanceof WakeflowWindowHostBindingStoreError) {
      fail("precondition-failed", "binding-store", options.errorPath, { cause: error });
    }
    throw error;
  }
}

async function bindingRootPresent(
  root: RootedDirectory,
  bindingRootRef: PortableResourcePath,
  errorPath: string,
): Promise<boolean> {
  try {
    return (await root.inspectResourceOrNull(bindingRootRef, "$bindings")) !== null;
  } catch (error: unknown) {
    if (error instanceof RootedDirectoryError) {
      fail("precondition-failed", "binding-store", errorPath, { cause: error });
    }
    throw error;
  }
}

/** 一个窗口当前的绑定：没有绑定、或绑定属于别的宿主都拒绝。 */
export async function readWakeflowWindowBinding(
  root: RootedDirectory,
  view: Readonly<WakeflowHostView<WakeflowHostTransportData>>,
  model: WakeflowConfigModel,
  windowId: WakeflowDurableId<"window">,
  options: Readonly<RouteReadOptions>,
): Promise<Readonly<WakeflowWindowBindingRead>> {
  const bindings = await readWakeflowWindowBindings(root, view, model, options);
  const binding = bindings.find((entry) => entry.windowId === windowId);
  if (binding === undefined) fail("precondition-failed", "binding-missing", options.errorPath);
  if (binding.hostId !== view.hostId) {
    fail("precondition-failed", "binding-host", options.errorPath);
  }
  return Object.freeze({
    binding,
    bindingDigest: computeCanonicalJsonSha256Digest(parseJsonValue(binding, "$binding")),
  });
}

/**
 * 一个窗口的路由：绑定，配置里它的启动意图，句柄摘要，到达方式，会话 id，以及 `worktree: "required"` 时
 * worktree 产品窗口的检出（回执必须在、并且与当前绑定同代，能力卡 6，ADR-0010）。会话 id 只在传输有定位子
 * 时读当前绑定代际的定位记录，由端口给出。
 */
export async function resolveWakeflowWindowRoute(
  root: RootedDirectory,
  view: Readonly<WakeflowHostView>,
  model: WakeflowConfigModel,
  windowId: WakeflowDurableId<"window">,
  options: Readonly<RouteReadOptions & { readonly worktree: "required" | "ignore" }>,
): Promise<Readonly<WakeflowWindowRoute>> {
  const { binding, bindingDigest } = await readWakeflowWindowBinding(
    root,
    view,
    model,
    windowId,
    options,
  );
  const intent = compileWakeflowWindowLaunchIntents(model, view.resourceProfile).intents.find(
    (entry) => entry.windowId === windowId,
  );
  if (intent === undefined) fail("precondition-failed", "window-unknown", options.errorPath);
  return Object.freeze({
    binding,
    bindingDigest,
    handleDigest: computeSha256Digest(encodeUtf8(binding.handle.value, "$handle"), "$handle"),
    transport: view.resourceProfile.launch.kind,
    desktopSessionId: await sessionIdFor(root, view, binding, options.signal),
    intent,
    worktreePath:
      options.worktree === "required"
        ? await worktreePathFor(root, view.hostId, intent, binding, options)
        : null,
  });
}

async function sessionIdFor(
  root: RootedDirectory,
  view: Readonly<WakeflowHostView>,
  binding: Readonly<WakeflowWindowHostBinding>,
  signal: AbortSignal | undefined,
): Promise<string | null> {
  const port = view.transport.port;
  if (!port.hasLocator) return null;
  const locator = await readBoundWindowLocator(
    root,
    view.hostId,
    binding.windowId,
    binding.bindingId,
    port.locatorCodecs,
    signal,
  );
  return locator === null ? null : port.sessionIdOf(locator);
}

async function worktreePathFor(
  root: RootedDirectory,
  hostId: WakeflowHostId,
  intent: Readonly<WakeflowWindowLaunchIntent>,
  binding: Readonly<WakeflowWindowHostBinding>,
  options: Readonly<RouteReadOptions>,
): Promise<string | null> {
  if (intent.worktree === null) return null;
  const receipt = await readPodWorktreeReceipt(
    root,
    hostId,
    intent.podId,
    intent.worktree.repositoryId,
    signalOptions(options.signal),
  );
  if (receipt === null) {
    fail("precondition-failed", "worktree-receipt-missing", options.errorPath);
  }
  if (receipt.bindingId !== binding.bindingId) {
    fail("precondition-failed", "worktree-receipt-stale", options.errorPath);
  }
  return receipt.path;
}

/**
 * 一个会话自 `since` 起的全部 hook 记录。一个会话保留的记录很容易超过缺省一页：按全量上限查，只有读不出的
 * 记录候选（从不是外来文件名）让证据作废。
 */
export async function readWakeflowSessionRecords(
  root: RootedDirectory,
  hostId: WakeflowHostId,
  sessionId: string,
  since: UtcInstant,
  signal?: AbortSignal,
): Promise<readonly Readonly<HostHookObservation>[]> {
  const inventory = await readHostHookObservations(
    root,
    hostId,
    { sessionId, since, limit: HOST_HOOK_RECORDS_MAXIMUM },
    signalOptions(signal),
  );
  if (!inventory.complete) fail("io-failure", "observation-query-incomplete", "$observations");
  if (inventory.unreadable > 0)
    fail("io-failure", "observation-query-unavailable", "$observations");
  return inventory.records;
}
