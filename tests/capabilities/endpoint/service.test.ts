import { deepEqual, equal, match, notEqual, rejects } from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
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
import { MAINTAIN_WORKSPACE_TOOL } from "../../../src/capabilities/workspace/tool.js";
import { createWakeflowDurableId } from "../../../src/contracts/identity/wakeflow-durable-id.js";
import { computeSha256Digest, type Sha256Digest } from "../../../src/foundation/crypto/sha256.js";
import { filesystemMutation } from "../../../src/foundation/filesystem/filesystem-mutation.js";
import { acquireKernelFileLock } from "../../../src/foundation/filesystem/kernel-file-lock.js";
import { RootedDirectory } from "../../../src/foundation/filesystem/rooted-directory.js";
import { encodeUtf8 } from "../../../src/foundation/text/utf8.js";
import { parseUtcInstant, type UtcInstant } from "../../../src/foundation/time/utc-instant.js";
import { WakeflowError } from "../../../src/kernel/error.js";
import {
  WAKEFLOW_HOOK_HOST_ARGUMENT,
  WAKEFLOW_HOOK_OBSERVER_MARKER,
} from "../../../src/contracts/vocabulary/wakeflow-hook-protocol.js";
import { runWakeflowHookObserver } from "../../../src/entrypoints/wakeflow-hook-observer.js";
import { CODEX_HOOK_OBSERVATION } from "../../../src/hosts/codex/codex-hook-observation.js";
import {
  createWorkClaim,
  takeWorkClaim,
  WORK_CLAIM_RECOVERY_WINDOW_MILLISECONDS,
} from "../../../src/governance/delivery/work-claims.js";
import { workspaceLockRef } from "../../../src/kernel/workspace-locks.js";
import type { WakeflowHostRuntime } from "../../../src/workspace/host/wakeflow-host.js";
import { parseWakeflowWindowHostBindingId } from "../../../src/contracts/identity/wakeflow-window-host-binding-id.js";
import { createMinimalWakeflowFreshConfigSelection } from "../../configuration/wakeflow-fresh-config-selection.fixture.js";
import { type ClaudeHookInput, observeClaudeHook } from "../../support/claude-hook-observer.js";
import { useDisposableDurability } from "../../support/disposable-durability.js";
import { makeWorkspaceLockBusyAndExpired } from "../../support/expired-lock-wait.js";
import {
  CLAUDE_CODE_TEST_HOST_RUNTIME,
  CODEX_TEST_HOST_RUNTIME,
  withCurrentHost,
} from "../../support/host-runtimes.js";
import { loadSensitive } from "../../support/load-sensitive.js";
import {
  type ObservedHookInput,
  writeObservedHookRecord,
} from "../../support/observed-hook-record.js";

useDisposableDurability();

/**
 * 端点切片效果（第 2 级，能力；能力卡 2，open-items W1 与 W4）：一次性工作区经 Fresh 初始化后，走 inspect、
 * register、replace、relocate、decommission、release-claim 六种操作。宿主窗口本身从不被创建；会话证据由
 * `session-start` / `session-end` hook 记录提供。
 */

const CODEX = CODEX_TEST_HOST_RUNTIME;
/** Claude Code 是本宿主；夹具配置没有声明传输，解析出 tmux。 */
const CLAUDE = CLAUDE_CODE_TEST_HOST_RUNTIME;
/**
 * 桌面传输作为本宿主的缺省传输（ADR-0025）：夹具配置没有声明传输，端点解析出桌面的 profile 与端口——与配置
 * 选出桌面的结果同形（那条路径见下面"经配置选择"的测试）。
 */
const CLAUDE_DESKTOP = withCurrentHost(CLAUDE_CODE_TEST_HOST_RUNTIME, {
  defaultTransport: "desktop",
});
const DIGEST = (fill: string) => `sha256:${fill.repeat(64)}` as Sha256Digest;

interface Intent {
  readonly windowId: string;
  readonly intentDigest: string;
  readonly root: { readonly configuredPlacement: string };
}

async function fixture(
  t: TestContext,
  maintenanceHost: Readonly<WakeflowHostRuntime>,
  hosts?: Record<string, unknown>,
): Promise<{
  readonly root: string;
  readonly rooted: RootedDirectory;
  readonly intents: readonly Intent[];
}> {
  // 工作区与拓扑声明的产品检出（`../ProductA`）并排放在同一个一次性目录里：产品会话的 hook 记录经观察器写下（T0b）。
  const parent = realpathSync(mkdtempSync(path.join(os.tmpdir(), "wakeflow-endpoint-slice-")));
  t.after(() => rmSync(parent, { recursive: true, force: true }));
  const root = path.join(parent, "Workspace");
  mkdirSync(root);
  mkdirSync(path.join(parent, "ProductA"));
  const initialized = spawnSync("git", ["init", "--quiet"], {
    cwd: root,
    encoding: "utf8",
    shell: false,
  });
  if (initialized.status !== 0) throw new Error("Cannot initialize fixture Git.");
  const selection = createMinimalWakeflowFreshConfigSelection();
  (selection.storage as Record<string, unknown>).ledgerRoot = "Ledger";
  if (hosts !== undefined) (selection as Record<string, unknown>).hosts = hosts;
  const preview = await MAINTAIN_WORKSPACE_TOOL.run(maintenanceHost, {
    root,
    action: "fresh-initialize",
    mode: "preview",
    request: { selection },
  });
  if (preview.mode !== "preview" || preview.planDigest === null)
    throw new Error("Expected a ready Fresh plan.");
  await MAINTAIN_WORKSPACE_TOOL.run(maintenanceHost, {
    root,
    action: "fresh-initialize",
    mode: "apply",
    request: { selection },
    planDigest: preview.planDigest,
  });
  const rooted = await RootedDirectory.open(root);
  t.after(() => rooted.close());
  return { root, rooted, intents: preview.launchIntents as unknown as readonly Intent[] };
}

/** 会话起止经观察器写下（T0b）。 */
async function sessionRecord(
  rooted: RootedDirectory,
  input: Readonly<ObservedHookInput>,
): Promise<void> {
  await writeObservedHookRecord(rooted, input);
}

async function sessionStart(
  rooted: RootedDirectory,
  hostId: "codex" | "claude-code",
  sessionId: string,
  placement: string,
  recordedAt: UtcInstant,
): Promise<void> {
  await sessionRecord(rooted, {
    hostId,
    event: "session-start",
    sessionId,
    cwd: hostId === "codex" ? rooted.absolutePath : path.resolve(rooted.absolutePath, placement),
    at: recordedAt,
  });
}

async function sessionEnd(
  rooted: RootedDirectory,
  hostId: "codex" | "claude-code",
  sessionId: string,
  placement: string,
  recordedAt: UtcInstant,
): Promise<void> {
  await sessionRecord(rooted, {
    hostId,
    event: "session-end",
    sessionId,
    cwd: hostId === "codex" ? rooted.absolutePath : path.resolve(rooted.absolutePath, placement),
    at: recordedAt,
  });
}

async function expectFailure(
  promise: Promise<unknown>,
  code: string,
  reason: string,
): Promise<void> {
  await rejects(promise, (error: unknown) => {
    if (!(error instanceof WakeflowError)) return false;
    equal(`${error.code}/${error.reason}`, `${code}/${reason}`);
    return true;
  });
}

test("项目聊天：所有角色在同一程序根启动，角色目录仅用于执行，子目录会话不能冒充项目聊天", {
  timeout: 60_000,
}, async (t) => {
  const { root, rooted, intents } = await fixture(t, CODEX);
  for (const [index, intent] of intents.entries()) {
    const inspected = await WINDOW_BINDING_TOOL.run(CODEX, {
      root,
      operation: "inspect",
      windowId: intent.windowId,
    });
    if (inspected.kind !== "WakeflowWindowBindingInspection")
      throw new Error("Expected inspection.");
    const execution = inspected.launchIntent.execution as {
      readonly sessionRoot: string;
      readonly executionRoot: string;
      readonly target: { readonly type: string; readonly environment: { readonly type: string } };
    };
    equal(execution.sessionRoot, ".");
    equal(execution.executionRoot, intent.root.configuredPlacement);
    equal(execution.target.type, "project");
    equal(execution.target.environment.type, "local");
    equal("cwd" in execution, false, "create_thread has no arbitrary cwd parameter");
    const handle = { kind: "codex-thread", value: `project-chat-${index}` };
    const request = {
      root,
      operation: "register",
      windowId: intent.windowId,
      observation: {
        handle,
        launchIntentDigest: intent.intentDigest,
        observedAt: "2026-09-04T10:00:00.000Z",
      },
    };
    if (intent.root.configuredPlacement !== ".") {
      await sessionRecord(rooted, {
        hostId: "codex",
        event: "session-start",
        sessionId: handle.value,
        cwd: path.resolve(root, intent.root.configuredPlacement),
        at: "2026-09-04T09:59:00.000Z",
      });
      await expectFailure(
        WINDOW_BINDING_TOOL.run(CODEX, request),
        "precondition-failed",
        "hook-evidence-missing",
      );
    }
    await sessionStart(
      rooted,
      "codex",
      handle.value,
      ".",
      parseUtcInstant("2026-09-04T10:00:00.000Z"),
    );
    const registered = await WINDOW_BINDING_TOOL.run(CODEX, request);
    if (registered.kind !== "WakeflowWindowBindingMutation")
      throw new Error("Expected registration.");
    equal(registered.disposition, "registered");
  }
});

test("Codex：inspect 给出启动意图与执行参数，register 需要 hook 证据，重放幂等，异句柄冲突", {
  timeout: 60_000,
}, async (t) => {
  const { root, rooted, intents } = await fixture(t, CODEX);
  const intent = intents[0];
  if (intent === undefined) throw new Error("Expected a launch intent.");
  const clock = () => parseUtcInstant("2026-09-04T10:00:00.000Z");

  const inspected = await WINDOW_BINDING_TOOL.run(
    CODEX,
    { root, operation: "inspect", windowId: intent.windowId },
    { clock },
  );
  if (inspected.kind !== "WakeflowWindowBindingInspection")
    throw new Error("Expected an inspection.");
  equal(inspected.binding.status, "unregistered");
  equal(inspected.claim.status, "absent");
  equal(inspected.locator.status, "not-applicable");
  equal(inspected.launchIntent.intentDigest, intent.intentDigest);
  // 意图里的 role 与顶层一致：宿主助手据此选许可规则（§13.182 F-L1-8）。
  equal(inspected.launchIntent.role, inspected.role);
  equal((inspected.launchIntent.execution as { kind: string }).kind, "codex");
  // Codex 不从会话带启动取值（1.4.11）：没有解析器，`launchValues` 为 null，一律照配置。
  equal(inspected.launchValues, null);
  equal(inspected.next.frontier, "window-registration");
  equal(inspected.next.owner, "controller", "registering a window is the Controller's own step");
  equal(JSON.stringify(inspected).includes(root), false, "inspection leaked the workspace path");

  const handle = { kind: "codex-thread", value: "codex-host-owned-thread:opaque-7" };
  const observation = {
    handle,
    launchIntentDigest: intent.intentDigest,
    observedAt: "2026-09-04T09:59:00.000Z",
  };
  await expectFailure(
    WINDOW_BINDING_TOOL.run(
      CODEX,
      { root, operation: "register", windowId: intent.windowId, observation },
      { clock },
    ),
    "precondition-failed",
    "hook-evidence-missing",
  );
  await sessionStart(
    rooted,
    "codex",
    handle.value,
    intent.root.configuredPlacement,
    parseUtcInstant("2026-09-04T09:58:00.000Z"),
  );
  const registered = await WINDOW_BINDING_TOOL.run(
    CODEX,
    { root, operation: "register", windowId: intent.windowId, observation },
    { clock, uuidFactory: () => "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa" },
  );
  if (registered.kind !== "WakeflowWindowBindingMutation" || registered.binding === null)
    throw new Error("Expected a mutation.");
  equal(registered.disposition, "registered");
  equal(registered.binding.bindingId, "window_binding_aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa");
  equal(registered.projection === null, false);
  equal(JSON.stringify(registered).includes(handle.value), false, "raw handle leaked");
  const bindingFile = path.join(
    root,
    ".wakeflow-local/runtime/hosts/codex/identity/window-bindings",
    `${intent.windowId}.json`,
  );
  equal(statSync(bindingFile).mode & 0o777, 0o600);
  equal(readFileSync(bindingFile, "utf8").includes(handle.value), true);
  const projectionFile = path.join(
    root,
    ".wakeflow-local/runtime/hosts/codex/projections/window-runtime",
    `${intent.windowId}.json`,
  );
  match(readFileSync(projectionFile, "utf8"), /"status": "registered"/u);
  equal(readFileSync(projectionFile, "utf8").includes(handle.value), false);

  const replayed = await WINDOW_BINDING_TOOL.run(
    CODEX,
    { root, operation: "register", windowId: intent.windowId, observation },
    { clock },
  );
  if (replayed.kind !== "WakeflowWindowBindingMutation") throw new Error("Expected a mutation.");
  equal(replayed.disposition, "replayed");
  deepEqual(replayed.binding, registered.binding);

  const other = { ...handle, value: "codex-host-owned-thread:opaque-8" };
  await sessionStart(
    rooted,
    "codex",
    other.value,
    intent.root.configuredPlacement,
    parseUtcInstant("2026-09-04T09:58:30.000Z"),
  );
  await expectFailure(
    WINDOW_BINDING_TOOL.run(
      CODEX,
      {
        root,
        operation: "register",
        windowId: intent.windowId,
        observation: { ...observation, handle: other },
      },
      { clock },
    ),
    "precondition-failed",
    "handle-conflict",
  );
  await expectFailure(
    WINDOW_BINDING_TOOL.run(
      CODEX,
      {
        root,
        operation: "register",
        windowId: intent.windowId,
        observation: { ...observation, launchIntentDigest: DIGEST("9") },
      },
      { clock },
    ),
    "precondition-failed",
    "launch-intent-drift",
  );
  await expectFailure(
    WINDOW_BINDING_TOOL.run(
      CODEX,
      { root, operation: "inspect", windowId: "window_00000000-0000-4000-8000-000000000000" },
      { clock },
    ),
    "not-found",
    "window-unknown",
  );

  const after = await WINDOW_BINDING_TOOL.run(
    CODEX,
    { root, operation: "inspect", windowId: intent.windowId },
    { clock },
  );
  if (after.kind !== "WakeflowWindowBindingInspection" || after.binding.status !== "registered")
    throw new Error("Expected registered.");
  equal(after.binding.bindingId, registered.binding.bindingId);
  equal(after.next.frontier, "window-registration");
  equal(after.next.blockers.length, intents.length - 1);
});

test("Codex：登记锁正被别人持有时，只读的 inspect 照常回答（ADR-0033）", {
  timeout: 60_000,
}, async (t) => {
  const { root, rooted, intents } = await fixture(t, CODEX);
  const intent = intents[0];
  if (intent === undefined) throw new Error("Expected a launch intent.");
  // 只读的调用不拿登记锁：一次登记正在进行时，它读到的是登记之前的那份登记表。
  const lease = await acquireKernelFileLock(
    rooted,
    workspaceLockRef("window-binding"),
    "exclusive",
  );
  try {
    const inspected = await WINDOW_BINDING_TOOL.run(CODEX, {
      root,
      operation: "inspect",
      windowId: intent.windowId,
    });
    if (inspected.kind !== "WakeflowWindowBindingInspection")
      throw new Error("Expected an inspection.");
    equal(inspected.binding.status, "unregistered");
  } finally {
    await lease.release();
  }
});

test("Codex：登记锁拿不到——等到超时是可重试的 concurrency-conflict/binding-lock，锁文件不安全是不可重试的 io-failure/binding-lock；内层原因是存储的 lock-timeout、lock-unsafe（L24）", {
  timeout: 60_000,
}, async (t) => {
  const { root, rooted, intents } = await fixture(t, CODEX);
  const intent = intents[0];
  if (intent === undefined) throw new Error("Expected a launch intent.");
  const clock = () => parseUtcInstant("2026-09-04T10:00:00.000Z");
  const handle = { kind: "codex-thread", value: "codex-host-owned-thread:opaque-lock" };
  await sessionStart(
    rooted,
    "codex",
    handle.value,
    intent.root.configuredPlacement,
    parseUtcInstant("2026-09-04T09:58:00.000Z"),
  );
  const register = () =>
    WINDOW_BINDING_TOOL.run(
      CODEX,
      {
        root,
        operation: "register",
        windowId: intent.windowId,
        observation: {
          handle,
          launchIntentDigest: intent.intentDigest,
          observedAt: "2026-09-04T09:59:00.000Z",
        },
      },
      { clock },
    );
  const refusedAs = (code: string, retryable: boolean, causeReason: string) => (error: unknown) => {
    if (!(error instanceof WakeflowError)) return false;
    const details = error.toPublicDetails();
    deepEqual(
      [details.code, details.reason, details.path, details.retryable, details.causeReason],
      [code, "binding-lock", "$request.windowId", retryable, causeReason],
    );
    return true;
  };
  makeWorkspaceLockBusyAndExpired(t, "window-binding");
  await rejects(register(), refusedAs("concurrency-conflict", true, "lock-timeout"));
  t.mock.restoreAll();
  const lockPath = path.join(root, ...workspaceLockRef("window-binding").split("/"));
  rmSync(lockPath, { force: true });
  mkdirSync(lockPath, { mode: 0o700 });
  await rejects(register(), refusedAs("io-failure", false, "lock-unsafe"));
  rmSync(lockPath, { recursive: true });
  const registered = await register();
  if (registered.kind !== "WakeflowWindowBindingMutation") throw new Error("Expected a mutation.");
  equal(registered.disposition, "registered");
});

test("Codex：两个窗口以同一句柄交错登记——都在锁外看到无人持有，锁内复验让后进锁的以 handle-conflict 拒绝，登记表仍可读（open-items W1）", {
  timeout: 60_000,
}, async (t) => {
  const { root, rooted, intents } = await fixture(t, CODEX);
  const [firstIntent, secondIntent] = intents;
  if (firstIntent === undefined || secondIntent === undefined)
    throw new Error("Expected two launch intents.");
  const clock = () => parseUtcInstant("2026-09-04T10:00:00.000Z");
  const handle = { kind: "codex-thread", value: "codex-host-owned-thread:raced" };
  await sessionStart(
    rooted,
    "codex",
    handle.value,
    ".",
    parseUtcInstant("2026-09-04T09:58:00.000Z"),
  );
  type Lane = "first" | "second";
  const lanes: readonly Lane[] = ["first", "second"];
  const loaded: Record<Lane, boolean> = { first: false, second: false };
  const atDoor: Record<Lane, boolean> = { first: false, second: false };
  const doors = { first: Promise.withResolvers<void>(), second: Promise.withResolvers<void>() };
  const releases = { first: Promise.withResolvers<void>(), second: Promise.withResolvers<void>() };
  // 锁外加载完成（注入时钟被读到）之后第一次去开登记锁的文件就是绑定库的门口：停在那里，让另一个窗口也在
  // 锁外完成加载并同样看到无人持有这个句柄，再先后放行进锁。
  const openLockFile = filesystemMutation.openLockFile;
  t.mock.method(
    filesystemMutation,
    "openLockFile",
    async (target: string, flags: number, mode: number) => {
      if (/[/\\]locks[/\\]window-binding\.lock$/u.test(target)) {
        const lane = lanes.find((candidate) => loaded[candidate] && !atDoor[candidate]);
        if (lane !== undefined) {
          atDoor[lane] = true;
          doors[lane].resolve();
          await releases[lane].promise;
        }
      }
      return openLockFile.call(filesystemMutation, target, flags, mode);
    },
  );
  const register = (lane: Lane, intent: Intent) =>
    WINDOW_BINDING_TOOL.run(
      CODEX,
      {
        root,
        operation: "register",
        windowId: intent.windowId,
        observation: {
          handle,
          launchIntentDigest: intent.intentDigest,
          observedAt: "2026-09-04T09:59:00.000Z",
        },
      },
      {
        clock: () => {
          loaded[lane] = true;
          return clock();
        },
      },
    );
  type Settled =
    | { readonly ok: true; readonly value: Awaited<ReturnType<typeof register>> }
    | { readonly ok: false; readonly error: unknown };
  let first: ReturnType<typeof register> | undefined;
  let second: Promise<Settled> | undefined;
  try {
    first = register("first", firstIntent);
    await Promise.race([
      doors.first.promise,
      first.then(() => {
        throw new Error("The first registration skipped the store door.");
      }),
    ]);
    second = register("second", secondIntent).then(
      (value) => ({ ok: true as const, value }),
      (error: unknown) => ({ ok: false as const, error }),
    );
    await Promise.race([
      doors.second.promise,
      second.then(() => {
        throw new Error("The second registration skipped the store door.");
      }),
    ]);
    releases.first.resolve();
    const registered = await first;
    if (registered.kind !== "WakeflowWindowBindingMutation")
      throw new Error("Expected a mutation.");
    equal(registered.disposition, "registered");
    releases.second.resolve();
    const outcome = await second;
    if (outcome.ok || !(outcome.error instanceof WakeflowError))
      throw new Error("Expected the second registration to be rejected.");
    equal(`${outcome.error.code}/${outcome.error.reason}`, "precondition-failed/handle-conflict");
  } finally {
    releases.first.resolve();
    releases.second.resolve();
    await first?.catch(() => undefined);
    await second;
    t.mock.restoreAll();
  }
  // 登记表仍可读：第一个窗口已登记、第二个仍未登记，而不是整张表 io-failure/binding-inventory。
  for (const [intent, status] of [
    [firstIntent, "registered"],
    [secondIntent, "unregistered"],
  ] as const) {
    const inspected = await WINDOW_BINDING_TOOL.run(
      CODEX,
      { root, operation: "inspect", windowId: intent.windowId },
      { clock },
    );
    if (inspected.kind !== "WakeflowWindowBindingInspection")
      throw new Error("Expected an inspection.");
    equal(inspected.binding.status, status);
  }
});

test("Codex：replace 以 CAS 换代，decommission 走人工宿主门，声明持有时都被拒绝并可强制释放——孤儿声明在活着的窗口上也放，过期而窗口活着不放（裁决第 4 条）", {
  timeout: 60_000,
}, async (t) => {
  const { root, rooted, intents } = await fixture(t, CODEX);
  const intent = intents[0];
  if (intent === undefined) throw new Error("Expected a launch intent.");
  let now = parseUtcInstant("2026-09-04T10:00:00.000Z");
  const clock = () => now;
  const first = { kind: "codex-thread", value: "codex-host-owned-thread:gen-1" };
  const second = { kind: "codex-thread", value: "codex-host-owned-thread:gen-2" };
  for (const handle of [first, second]) {
    await sessionStart(
      rooted,
      "codex",
      handle.value,
      intent.root.configuredPlacement,
      parseUtcInstant("2026-09-04T09:58:00.000Z"),
    );
  }
  const observation = {
    handle: first,
    launchIntentDigest: intent.intentDigest,
    observedAt: "2026-09-04T09:59:00.000Z",
  };
  const registered = await WINDOW_BINDING_TOOL.run(
    CODEX,
    { root, operation: "register", windowId: intent.windowId, observation },
    { clock },
  );
  if (registered.kind !== "WakeflowWindowBindingMutation" || registered.binding === null)
    throw new Error("Expected a mutation.");
  const expectation = {
    expectedBindingId: registered.binding.bindingId,
    expectedBindingDigest: registered.binding.bindingDigest,
  };

  await expectFailure(
    WINDOW_BINDING_TOOL.run(
      CODEX,
      {
        root,
        operation: "replace",
        windowId: intent.windowId,
        observation: { ...observation, handle: second },
        ...expectation,
        expectedBindingDigest: DIGEST("0"),
      },
      { clock },
    ),
    "precondition-failed",
    "binding-drift",
  );
  await expectFailure(
    WINDOW_BINDING_TOOL.run(
      CODEX,
      { root, operation: "replace", windowId: intent.windowId, observation, ...expectation },
      { clock },
    ),
    "precondition-failed",
    "handle-unchanged",
  );

  // 一份孤儿声明：持有者不是活动 Demand（共享活动根下没有它的目录）。窗口还活着也可强制释放，端点的 next
  // 指向认领恢复（使用者裁决 2026-12-01 第 4 条）。
  const bindingId = parseWakeflowWindowHostBindingId(registered.binding.bindingId);
  const orphan = createWorkClaim({
    claimId: createWakeflowDurableId("work-claim"),
    hostId: "codex",
    windowId: intent.windowId as never,
    bindingId,
    holder: {
      demandId: createWakeflowDurableId("demand"),
      targetTaskId: createWakeflowDurableId("target-task"),
      deliveryId: createWakeflowDurableId("target-delivery"),
      generation: 1,
    },
    claimedAt: parseUtcInstant("2026-09-04T10:00:30.000Z"),
  });
  await takeWorkClaim(rooted, orphan);
  const orphaned = await WINDOW_BINDING_TOOL.run(
    CODEX,
    { root, operation: "inspect", windowId: intent.windowId },
    { clock },
  );
  if (orphaned.kind !== "WakeflowWindowBindingInspection" || orphaned.claim.status !== "held")
    throw new Error("Expected a held claim.");
  equal(orphaned.claim.expired, false);
  equal(orphaned.next.frontier, "work-claim-recovery");
  const releasedOrphan = await WINDOW_BINDING_TOOL.run(
    CODEX,
    {
      root,
      operation: "release-claim",
      windowId: intent.windowId,
      expectedClaimDigest: orphan.claimDigest,
      evidence: { liveness: { kind: "codex-thread", status: "active" } },
    },
    { clock },
  );
  if (releasedOrphan.kind !== "WakeflowWindowBindingMutation")
    throw new Error("Expected a mutation.");
  equal(releasedOrphan.disposition, "claim-released");

  // 一份真实工作声明：持有者是活动 Demand（它在共享活动根下有目录）。持有期间替换与退役都被拒绝；两小时后
  // 只在没有观察到窗口还活着时可强制释放。
  const holderDemandId = createWakeflowDurableId("demand");
  mkdirSync(path.join(root, ".wakeflow-active", "current", holderDemandId), {
    recursive: true,
    mode: 0o700,
  });
  const claim = createWorkClaim({
    claimId: createWakeflowDurableId("work-claim"),
    hostId: "codex",
    windowId: intent.windowId as never,
    bindingId,
    holder: {
      demandId: holderDemandId,
      targetTaskId: createWakeflowDurableId("target-task"),
      deliveryId: createWakeflowDurableId("target-delivery"),
      generation: 1,
    },
    claimedAt: parseUtcInstant("2026-09-04T10:01:00.000Z"),
  });
  await takeWorkClaim(rooted, claim);
  await expectFailure(
    WINDOW_BINDING_TOOL.run(
      CODEX,
      {
        root,
        operation: "replace",
        windowId: intent.windowId,
        observation: { ...observation, handle: second },
        ...expectation,
      },
      { clock },
    ),
    "precondition-failed",
    "claim-held",
  );
  const held = await WINDOW_BINDING_TOOL.run(
    CODEX,
    { root, operation: "inspect", windowId: intent.windowId },
    { clock },
  );
  if (held.kind !== "WakeflowWindowBindingInspection" || held.claim.status !== "held")
    throw new Error("Expected a held claim.");
  equal(held.claim.expired, false);
  notEqual(held.next.frontier, "work-claim-recovery");
  equal(
    held.claim.expiresAt,
    new Date(
      Date.parse("2026-09-04T10:01:00.000Z") + WORK_CLAIM_RECOVERY_WINDOW_MILLISECONDS,
    ).toISOString(),
  );
  await expectFailure(
    WINDOW_BINDING_TOOL.run(
      CODEX,
      {
        root,
        operation: "release-claim",
        windowId: intent.windowId,
        expectedClaimDigest: claim.claimDigest,
        evidence: { liveness: { kind: "codex-thread", status: "active" } },
      },
      { clock },
    ),
    "precondition-failed",
    "claim-active",
  );
  now = parseUtcInstant("2026-09-04T12:01:00.000Z");
  const expired = await WINDOW_BINDING_TOOL.run(
    CODEX,
    { root, operation: "inspect", windowId: intent.windowId },
    { clock },
  );
  if (expired.kind !== "WakeflowWindowBindingInspection" || expired.claim.status !== "held")
    throw new Error("Expected a held claim.");
  equal(expired.claim.expired, true);
  // 过期本身不让 next 指向认领恢复：没有观察时判断说不用动，next 跟着判断（释放的关口仍收没观察到存活的过期认领，
  // 下面就这样放掉；指过去会让使用者放掉一个也许还能找回来的会话的认领）。
  notEqual(expired.next.frontier, "work-claim-recovery");
  // 过期本身不够：观察到窗口还活着时不放。
  await expectFailure(
    WINDOW_BINDING_TOOL.run(
      CODEX,
      {
        root,
        operation: "release-claim",
        windowId: intent.windowId,
        expectedClaimDigest: claim.claimDigest,
        evidence: { liveness: { kind: "codex-thread", status: "active" } },
      },
      { clock },
    ),
    "precondition-failed",
    "claim-active",
  );
  await expectFailure(
    WINDOW_BINDING_TOOL.run(
      CODEX,
      {
        root,
        operation: "release-claim",
        windowId: intent.windowId,
        expectedClaimDigest: DIGEST("4"),
        evidence: { liveness: { kind: "unobserved" } },
      },
      { clock },
    ),
    "precondition-failed",
    "claim-drift",
  );
  const released = await WINDOW_BINDING_TOOL.run(
    CODEX,
    {
      root,
      operation: "release-claim",
      windowId: intent.windowId,
      expectedClaimDigest: claim.claimDigest,
      evidence: { liveness: { kind: "unobserved" } },
    },
    { clock },
  );
  if (released.kind !== "WakeflowWindowBindingMutation") throw new Error("Expected a mutation.");
  equal(released.disposition, "claim-released");
  equal(released.claim?.claimId, claim.claimId);
  equal(
    existsSync(
      path.join(
        root,
        ".wakeflow-local/runtime/hosts/codex/observations/claim-releases",
        `${claim.claimId}.json`,
      ),
    ),
    true,
  );
  await expectFailure(
    WINDOW_BINDING_TOOL.run(
      CODEX,
      {
        root,
        operation: "release-claim",
        windowId: intent.windowId,
        expectedClaimDigest: claim.claimDigest,
        evidence: { liveness: { kind: "unobserved" } },
      },
      { clock },
    ),
    "not-found",
    "claim-absent",
  );

  const replaced = await WINDOW_BINDING_TOOL.run(
    CODEX,
    {
      root,
      operation: "replace",
      windowId: intent.windowId,
      observation: { ...observation, handle: second, observedAt: "2026-09-04T12:00:00.000Z" },
      ...expectation,
    },
    { clock, uuidFactory: () => "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb" },
  );
  if (replaced.kind !== "WakeflowWindowBindingMutation" || replaced.binding === null)
    throw new Error("Expected a mutation.");
  equal(replaced.disposition, "replaced");
  equal(replaced.binding.bindingId, "window_binding_bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb");
  equal(replaced.binding.registeredAt, "2026-09-04T12:01:00.000Z");
  const bindingFile = path.join(
    root,
    ".wakeflow-local/runtime/hosts/codex/identity/window-bindings",
    `${intent.windowId}.json`,
  );
  equal(readFileSync(bindingFile, "utf8").includes(second.value), true);
  equal(readFileSync(bindingFile, "utf8").includes(first.value), false);
  await expectFailure(
    WINDOW_BINDING_TOOL.run(
      CODEX,
      {
        root,
        operation: "decommission",
        windowId: intent.windowId,
        ...expectation,
        closure: {
          preClose: { kind: "unobserved" },
          closeResult: { status: "closed" },
          postClose: { kind: "unobserved" },
        },
      },
      { clock },
    ),
    "precondition-failed",
    "binding-drift",
  );
  const current = {
    expectedBindingId: replaced.binding.bindingId,
    expectedBindingDigest: replaced.binding.bindingDigest,
  };
  await expectFailure(
    WINDOW_BINDING_TOOL.run(
      CODEX,
      {
        root,
        operation: "decommission",
        windowId: intent.windowId,
        ...current,
        closure: {
          preClose: { kind: "codex-thread", status: "active" },
          closeResult: { status: "failed" },
          postClose: { kind: "codex-thread", status: "active" },
        },
      },
      { clock },
    ),
    "precondition-failed",
    "closure-blocked",
  );
  const decommissioned = await WINDOW_BINDING_TOOL.run(
    CODEX,
    {
      root,
      operation: "decommission",
      windowId: intent.windowId,
      ...current,
      closure: {
        preClose: { kind: "codex-thread", status: "active" },
        closeResult: { status: "closed" },
        postClose: { kind: "codex-thread", status: "archived" },
      },
    },
    { clock },
  );
  if (decommissioned.kind !== "WakeflowWindowBindingMutation")
    throw new Error("Expected a mutation.");
  equal(decommissioned.disposition, "decommissioned");
  equal(decommissioned.verification, "manual-host-gate");
  equal(decommissioned.binding, null);
  equal(existsSync(bindingFile), false);
  const projectionFile = path.join(
    root,
    ".wakeflow-local/runtime/hosts/codex/projections/window-runtime",
    `${intent.windowId}.json`,
  );
  match(readFileSync(projectionFile, "utf8"), /"status": "unregistered"/u);
  equal(decommissioned.next.frontier, "window-registration");
});

test("Claude Code：register 需要 tmux 坐标并写定位器，decommission 凭 pane 与 session-end 证据机器核实", {
  timeout: 60_000,
}, async (t) => {
  const { root, rooted, intents } = await fixture(t, CLAUDE);
  const intent = intents[0];
  if (intent === undefined) throw new Error("Expected a launch intent.");
  const clock = () => parseUtcInstant("2026-09-04T10:00:00.000Z");
  const sessionId = "0f0f0f0f-0f0f-4f0f-8f0f-0f0f0f0f0f0f";
  const handle = { kind: "claude-session", value: sessionId };
  const base = {
    handle,
    launchIntentDigest: intent.intentDigest,
    observedAt: "2026-09-04T09:59:00.000Z",
  };
  await sessionStart(
    rooted,
    "claude-code",
    sessionId,
    intent.root.configuredPlacement,
    parseUtcInstant("2026-09-04T09:58:00.000Z"),
  );
  await expectFailure(
    WINDOW_BINDING_TOOL.run(
      CLAUDE,
      { root, operation: "register", windowId: intent.windowId, observation: base },
      { clock },
    ),
    "invalid-request",
    "tmux-coordinates-required",
  );
  // tmux 传输的观察带了桌面会话 id：另一种传输的定位子，拒绝并指向多余的字段（ADR-0025 D3）。
  const tmux = { socketName: null, sessionName: "wakeflow", windowId: "@3", paneId: "%7" };
  await expectFailure(
    WINDOW_BINDING_TOOL.run(
      CLAUDE,
      {
        root,
        operation: "register",
        windowId: intent.windowId,
        observation: { ...base, tmux, desktop: { sessionId: `local_${sessionId}` } },
      },
      { clock },
    ),
    "invalid-request",
    "locator-kind-mismatch",
  );
  const registered = await WINDOW_BINDING_TOOL.run(
    CLAUDE,
    { root, operation: "register", windowId: intent.windowId, observation: { ...base, tmux } },
    { clock },
  );
  if (registered.kind !== "WakeflowWindowBindingMutation" || registered.binding === null)
    throw new Error("Expected a mutation.");
  const locatorFile = path.join(
    root,
    ".wakeflow-local/runtime/hosts/claude-code/identity/window-locators",
    `${intent.windowId}.json`,
  );
  equal(statSync(locatorFile).mode & 0o777, 0o600);
  const locator = JSON.parse(readFileSync(locatorFile, "utf8")) as {
    bindingId: string;
    tmux: typeof tmux;
    locatorId: string;
    programId: string;
  };
  equal(locator.bindingId, registered.binding.bindingId);
  deepEqual(locator.tmux, tmux);
  const inspected = await WINDOW_BINDING_TOOL.run(
    CLAUDE,
    { root, operation: "inspect", windowId: intent.windowId },
    { clock },
  );
  if (inspected.kind !== "WakeflowWindowBindingInspection")
    throw new Error("Expected an inspection.");
  equal(inspected.locator.status, "present");
  equal((inspected.launchIntent.execution as { kind: string }).kind, "claude-code");
  equal(inspected.launchIntent.role, inspected.role);

  const pane = {
    ...tmux,
    paneWindowId: "@3",
    paneDead: false,
    currentCommand: "claude",
    options: {
      programId: locator.programId,
      hostId: "claude-code",
      windowId: intent.windowId,
      bindingId: registered.binding.bindingId,
      locatorId: locator.locatorId,
    },
  };
  const expectation = {
    expectedBindingId: registered.binding.bindingId,
    expectedBindingDigest: registered.binding.bindingDigest,
  };
  await expectFailure(
    WINDOW_BINDING_TOOL.run(
      CLAUDE,
      {
        root,
        operation: "decommission",
        windowId: intent.windowId,
        ...expectation,
        closure: {
          preClose: { kind: "tmux-panes", panes: [pane] },
          closeResult: { status: "closed" },
          postClose: { kind: "tmux-panes", panes: [pane] },
        },
      },
      { clock },
    ),
    "precondition-failed",
    "closure-blocked",
  );
  const manual = await WINDOW_BINDING_TOOL.run(
    CLAUDE,
    {
      root,
      operation: "decommission",
      windowId: intent.windowId,
      ...expectation,
      closure: {
        preClose: { kind: "tmux-panes", panes: [pane] },
        closeResult: { status: "closed" },
        postClose: { kind: "tmux-panes", panes: [] },
      },
    },
    { clock },
  );
  if (manual.kind !== "WakeflowWindowBindingMutation") throw new Error("Expected a mutation.");
  equal(manual.disposition, "decommissioned");
  equal(manual.verification, "manual-host-gate", "no session-end record yet");
  equal(existsSync(locatorFile), false);

  const again = await WINDOW_BINDING_TOOL.run(
    CLAUDE,
    { root, operation: "register", windowId: intent.windowId, observation: { ...base, tmux } },
    { clock },
  );
  if (again.kind !== "WakeflowWindowBindingMutation" || again.binding === null)
    throw new Error("Expected a mutation.");
  await sessionRecord(rooted, {
    hostId: "claude-code",
    event: "session-end",
    sessionId,
    cwd: path.resolve(root, intent.root.configuredPlacement),
    at: "2026-09-04T10:05:00.000Z",
  });
  const verified = await WINDOW_BINDING_TOOL.run(
    CLAUDE,
    {
      root,
      operation: "decommission",
      windowId: intent.windowId,
      expectedBindingId: again.binding.bindingId,
      expectedBindingDigest: again.binding.bindingDigest,
      closure: {
        preClose: {
          kind: "tmux-panes",
          panes: [
            {
              ...pane,
              options: {
                ...pane.options,
                bindingId: again.binding.bindingId,
                locatorId: (JSON.parse(readFileSync(locatorFile, "utf8")) as { locatorId: string })
                  .locatorId,
              },
            },
          ],
        },
        closeResult: { status: "closed" },
        postClose: { kind: "tmux-panes", panes: [] },
      },
    },
    { clock },
  );
  if (verified.kind !== "WakeflowWindowBindingMutation") throw new Error("Expected a mutation.");
  equal(verified.verification, "machine-verified");
  equal(JSON.stringify(verified).includes(sessionId), false, "session id leaked");
});

/** 把一份观察写成助手观察目录里的文件，返回登记工具认的引用（与助手的落盘同形）。 */
function observationFile(
  root: string,
  hostId: "codex" | "claude-code",
  name: string,
  value: unknown,
  text = `${JSON.stringify(value)}\n`,
): { file: string; digest: string } {
  const directory = `.wakeflow-local/runtime/hosts/${hostId}/observations/helper`;
  mkdirSync(path.join(root, directory), { recursive: true, mode: 0o700 });
  writeFileSync(path.join(root, directory, name), text, { mode: 0o600 });
  return {
    file: `${directory}/${name}`,
    digest: computeSha256Digest(encodeUtf8(text, "$observationFile")),
  };
}

test("观察按引用（open-items K2）：register 与 decommission 接受助手落盘的观察文件，按引用读入后与内联完全同一条准入；摘要不符、文件缺失、别的宿主目录、内容不合 Schema、文件里再套引用都有稳定的拒绝码", {
  timeout: 60_000,
}, async (t) => {
  const { root, rooted, intents } = await fixture(t, CLAUDE);
  const intent = intents[0];
  if (intent === undefined) throw new Error("Expected a launch intent.");
  const clock = () => parseUtcInstant("2026-09-04T10:00:00.000Z");
  const sessionId = "0f0f0f0f-0f0f-4f0f-8f0f-0f0f0f0f0f0f";
  const tmux = { socketName: null, sessionName: "wakeflow", windowId: "@3", paneId: "%7" };
  const observation = {
    handle: { kind: "claude-session", value: sessionId },
    launchIntentDigest: intent.intentDigest,
    observedAt: "2026-09-04T09:59:00.000Z",
    tmux,
    hostVersion: "2.1.303 (Claude Code)",
  };
  await sessionStart(
    rooted,
    "claude-code",
    sessionId,
    intent.root.configuredPlacement,
    parseUtcInstant("2026-09-04T09:58:00.000Z"),
  );
  const register = (reference: { file: string; digest: string }) =>
    WINDOW_BINDING_TOOL.run(
      CLAUDE,
      { root, operation: "register", windowId: intent.windowId, observation: reference },
      { clock },
    );
  const good = observationFile(root, "claude-code", "launch-good.json", observation);

  // 摘要不符：文件在，但不是助手说的那些字节。
  await expectFailure(
    register({ ...good, digest: DIGEST("a") }),
    "precondition-failed",
    "observation-file-digest",
  );
  // 文件不在：照助手打印的引用原样传才找得到（not-found，读取的原因在 causeReason，L24）。
  await expectFailure(
    register({ ...good, file: good.file.replace("launch-good", "launch-missing") }),
    "not-found",
    "observation-file",
  );
  // 名字下不是助手写的那种文件（这里是个目录）：重跑助手，不是"换个标识"（precondition-failed，L24）。
  mkdirSync(path.join(root, good.file.replace("launch-good", "launch-directory")), {
    mode: 0o700,
  });
  await expectFailure(
    register({ ...good, file: good.file.replace("launch-good", "launch-directory") }),
    "precondition-failed",
    "observation-file",
  );
  // 别的宿主的观察目录：Schema 认这个路径形状，本宿主不读它。
  await expectFailure(
    register(observationFile(root, "codex", "launch-foreign.json", observation)),
    "invalid-request",
    "observation-file-host",
  );
  // 目录之外的路径过不了 Schema。
  await expectFailure(
    register({ ...good, file: "wakeflow.config.json" }),
    "invalid-request",
    "schema",
  );
  // 内容不是合法 JSON；内容是 JSON 但不合观察的 Schema；内容本身又是一个引用。
  await expectFailure(
    register(observationFile(root, "claude-code", "launch-broken.json", null, "{not json\n")),
    "precondition-failed",
    "observation-file-content",
  );
  await expectFailure(
    register(observationFile(root, "claude-code", "launch-shape.json", { handle: "nope" })),
    "invalid-request",
    "schema",
  );
  await expectFailure(
    register(observationFile(root, "claude-code", "launch-nested.json", good)),
    "precondition-failed",
    "observation-file-content",
  );
  // 文件内容仍要过同一条业务准入：少了 tmux 坐标照样被拒。
  const { tmux: _tmux, ...withoutTmux } = observation;
  await expectFailure(
    register(observationFile(root, "claude-code", "launch-no-tmux.json", withoutTmux)),
    "invalid-request",
    "tmux-coordinates-required",
  );

  // 按引用登记：与内联的结果相同，定位器照写。
  const registered = await register(good);
  if (registered.kind !== "WakeflowWindowBindingMutation" || registered.binding === null)
    throw new Error("Expected a mutation.");
  equal(registered.disposition, "registered");
  const locatorFile = path.join(
    root,
    ".wakeflow-local/runtime/hosts/claude-code/identity/window-locators",
    `${intent.windowId}.json`,
  );
  const locator = JSON.parse(readFileSync(locatorFile, "utf8")) as {
    tmux: typeof tmux;
    locatorId: string;
    programId: string;
  };
  deepEqual(locator.tmux, tmux);
  // 同一份文件重放：幂等。
  equal(((await register(good)) as { disposition: string }).disposition, "replayed");
  // 内联的同一份观察也是重放：两种写法是同一个请求。
  const inline = await WINDOW_BINDING_TOOL.run(
    CLAUDE,
    { root, operation: "register", windowId: intent.windowId, observation },
    { clock },
  );
  equal((inline as { disposition: string }).disposition, "replayed");

  // decommission 的整份关窗证据按引用：就是助手 close 打印的 closureFile。
  const pane = {
    ...tmux,
    paneWindowId: "@3",
    paneDead: false,
    currentCommand: "claude",
    options: {
      programId: locator.programId,
      hostId: "claude-code",
      windowId: intent.windowId,
      bindingId: registered.binding.bindingId,
      locatorId: locator.locatorId,
    },
  };
  const closure = observationFile(root, "claude-code", "close-good.json", {
    preClose: { kind: "tmux-panes", panes: [pane] },
    closeResult: { status: "closed" },
    postClose: { kind: "tmux-panes", panes: [] },
  });
  const decommissioned = await WINDOW_BINDING_TOOL.run(
    CLAUDE,
    {
      root,
      operation: "decommission",
      windowId: intent.windowId,
      expectedBindingId: registered.binding.bindingId,
      expectedBindingDigest: registered.binding.bindingDigest,
      closure,
    },
    { clock },
  );
  if (decommissioned.kind !== "WakeflowWindowBindingMutation")
    throw new Error("Expected a mutation.");
  equal(decommissioned.disposition, "decommissioned");
  equal(existsSync(locatorFile), false);
});

test("Claude Code：relocate 保留绑定、换定位器代际，句柄变了被拒（Codex 的 locator-provider 拒绝由 decide 测试覆盖，§13.125）", {
  timeout: 60_000,
}, async (t) => {
  const { root, rooted, intents } = await fixture(t, CLAUDE);
  const intent = intents[0];
  if (intent === undefined) throw new Error("Expected a launch intent.");
  const clock = () => parseUtcInstant("2026-09-24T10:00:00.000Z");
  const sessionId = "0f0f0f0f-0f0f-4f0f-8f0f-0f0f0f0f0f0f";
  const handle = { kind: "claude-session", value: sessionId };
  const base = {
    handle,
    launchIntentDigest: intent.intentDigest,
    observedAt: "2026-09-24T09:59:00.000Z",
  };
  await sessionStart(
    rooted,
    "claude-code",
    sessionId,
    intent.root.configuredPlacement,
    parseUtcInstant("2026-09-24T09:58:00.000Z"),
  );
  const tmux = { socketName: null, sessionName: "wakeflow", windowId: "@3", paneId: "%7" };
  const registered = await WINDOW_BINDING_TOOL.run(
    CLAUDE,
    { root, operation: "register", windowId: intent.windowId, observation: { ...base, tmux } },
    { clock },
  );
  if (registered.kind !== "WakeflowWindowBindingMutation" || registered.binding === null)
    throw new Error("Expected a mutation.");
  const locatorFile = path.join(
    root,
    ".wakeflow-local/runtime/hosts/claude-code/identity/window-locators",
    `${intent.windowId}.json`,
  );
  const before = JSON.parse(readFileSync(locatorFile, "utf8")) as {
    locatorId: string;
    bindingId: string;
  };
  const moved = { ...tmux, windowId: "@9", paneId: "%21" };
  const relocated = await WINDOW_BINDING_TOOL.run(
    CLAUDE,
    {
      root,
      operation: "relocate",
      windowId: intent.windowId,
      observation: { ...base, tmux: moved, observedAt: "2026-09-24T10:00:30.000Z" },
      expectedBindingId: registered.binding.bindingId,
      expectedBindingDigest: registered.binding.bindingDigest,
    },
    { clock },
  );
  if (relocated.kind !== "WakeflowWindowBindingMutation" || relocated.binding === null)
    throw new Error("Expected a mutation.");
  equal(relocated.disposition, "relocated");
  equal(relocated.binding.bindingId, registered.binding.bindingId);
  equal(relocated.binding.bindingDigest, registered.binding.bindingDigest);
  const after = JSON.parse(readFileSync(locatorFile, "utf8")) as {
    locatorId: string;
    bindingId: string;
    tmux: typeof tmux;
  };
  equal(after.bindingId, before.bindingId);
  deepEqual(after.tmux, moved);
  equal(
    after.locatorId === before.locatorId,
    false,
    "the locator generation changes with the pane",
  );
  await expectFailure(
    WINDOW_BINDING_TOOL.run(
      CLAUDE,
      {
        root,
        operation: "relocate",
        windowId: intent.windowId,
        observation: {
          ...base,
          handle: { kind: "claude-session", value: "1f1f1f1f-1f1f-4f1f-8f1f-1f1f1f1f1f1f" },
          tmux: moved,
        },
        expectedBindingId: registered.binding.bindingId,
        expectedBindingDigest: registered.binding.bindingDigest,
      },
      { clock },
    ),
    "precondition-failed",
    "handle-changed",
  );
});

test("Claude Code：session-end 按最新 start/end 顺序判定——resume 之后旧的 end 不再给 release-claim 开恢复门，晚于最新 start 的 end 才算会话已结束（open-items W4）；以 /clear 结束的那一次不算持有者已结束（Y25）", {
  timeout: 60_000,
}, async (t) => {
  const { root, rooted, intents } = await fixture(t, CLAUDE);
  const intent = intents[0];
  if (intent === undefined) throw new Error("Expected a launch intent.");
  const clock = () => parseUtcInstant("2026-09-04T10:10:00.000Z");
  const sessionId = "2e2e2e2e-2e2e-4e2e-8e2e-2e2e2e2e2e2e";
  const placement = intent.root.configuredPlacement;
  await sessionStart(
    rooted,
    "claude-code",
    sessionId,
    placement,
    parseUtcInstant("2026-09-04T09:58:00.000Z"),
  );
  const registered = await WINDOW_BINDING_TOOL.run(
    CLAUDE,
    {
      root,
      operation: "register",
      windowId: intent.windowId,
      observation: {
        handle: { kind: "claude-session", value: sessionId },
        launchIntentDigest: intent.intentDigest,
        observedAt: "2026-09-04T09:59:00.000Z",
        tmux: { socketName: null, sessionName: "wakeflow", windowId: "@5", paneId: "%11" },
      },
    },
    { clock },
  );
  if (registered.kind !== "WakeflowWindowBindingMutation" || registered.binding === null)
    throw new Error("Expected a mutation.");
  // 会话结束过一次，随后被 `claude --resume` 续上：同一会话 id 的新 session-start 晚于那条 end。
  await sessionEnd(
    rooted,
    "claude-code",
    sessionId,
    placement,
    parseUtcInstant("2026-09-04T10:02:00.000Z"),
  );
  await sessionStart(
    rooted,
    "claude-code",
    sessionId,
    placement,
    parseUtcInstant("2026-09-04T10:03:00.000Z"),
  );
  // Controller 向恢复后的窗口投递：一份未过期的工作声明，持有者是活动 Demand（共享活动根下有它的目录）。
  const holderDemandId = createWakeflowDurableId("demand");
  mkdirSync(path.join(root, ".wakeflow-active", "current", holderDemandId), {
    recursive: true,
    mode: 0o700,
  });
  const claim = createWorkClaim({
    claimId: createWakeflowDurableId("work-claim"),
    hostId: "claude-code",
    windowId: intent.windowId as never,
    bindingId: parseWakeflowWindowHostBindingId(registered.binding.bindingId),
    holder: {
      demandId: holderDemandId,
      targetTaskId: createWakeflowDurableId("target-task"),
      deliveryId: createWakeflowDurableId("target-delivery"),
      generation: 1,
    },
    claimedAt: parseUtcInstant("2026-09-04T10:05:00.000Z"),
  });
  await takeWorkClaim(rooted, claim);
  const release = {
    root,
    operation: "release-claim",
    windowId: intent.windowId,
    expectedClaimDigest: claim.claimDigest,
    evidence: { liveness: { kind: "unobserved" } },
  };
  const inspect = { root, operation: "inspect", windowId: intent.windowId };
  // 旧的 end 记录不是"持有窗口已消失"：活声明不能被它释放。
  await expectFailure(
    WINDOW_BINDING_TOOL.run(CLAUDE, release, { clock }),
    "precondition-failed",
    "claim-active",
  );
  // 会话被 `/clear` 结束，晚于最新的 start：窗口还在、换了会话，不算持有者已结束（Y25）。拒绝的 details 说明
  // 为什么，端点的 next 也不指向认领恢复。
  await sessionRecord(rooted, {
    hostId: "claude-code",
    event: "session-end",
    sessionId,
    cwd: path.resolve(rooted.absolutePath, placement),
    at: "2026-09-04T10:06:00.000Z",
    endReason: "clear",
  });
  await rejects(WINDOW_BINDING_TOOL.run(CLAUDE, release, { clock }), (error: unknown) => {
    if (!(error instanceof WakeflowError)) return false;
    equal(`${error.code}/${error.reason}`, "precondition-failed/claim-active");
    deepEqual(error.details, {
      orphan: "false",
      expired: "false",
      sessionEnded: "true",
      endedByClear: "true",
      presence: "unknown",
    });
    return true;
  });
  const cleared = await WINDOW_BINDING_TOOL.run(CLAUDE, inspect, { clock });
  if (cleared.kind !== "WakeflowWindowBindingInspection")
    throw new Error("Expected an inspection.");
  notEqual(cleared.next.frontier, "work-claim-recovery");
  // 会话再次结束（不是清空），且晚于最新的 start：恢复门打开，next 指向认领恢复。
  await sessionEnd(
    rooted,
    "claude-code",
    sessionId,
    placement,
    parseUtcInstant("2026-09-04T10:08:00.000Z"),
  );
  const ended = await WINDOW_BINDING_TOOL.run(CLAUDE, inspect, { clock });
  if (ended.kind !== "WakeflowWindowBindingInspection") throw new Error("Expected an inspection.");
  equal(ended.next.frontier, "work-claim-recovery");
  const released = await WINDOW_BINDING_TOOL.run(CLAUDE, release, { clock });
  if (released.kind !== "WakeflowWindowBindingMutation") throw new Error("Expected a mutation.");
  equal(released.disposition, "claim-released");
  equal(released.claim?.claimId, claim.claimId);
});

test("Claude Code（tmux）：会话内的 /resume 让宿主写下持有会话的结束（原因 resume），窗格还在——换进来的那段对话在跑时 release-claim 照旧拒绝、端点的 next 不指向认领恢复、判断是换了对话请使用者；那段对话结束之后那条结束又算数，释放放行（1.4.11 批 B8）", {
  timeout: 60_000,
}, async (t) => {
  const { root, rooted, intents } = await fixture(t, CLAUDE);
  // 观察器只为存在的目录找工作区：取启动根在盘上的那个窗口（夹具在同一个一次性目录里造了产品检出，今天每个启动根都在盘上）。
  const intent = intents.find((candidate) =>
    existsSync(path.resolve(root, candidate.root.configuredPlacement)),
  );
  if (intent === undefined) throw new Error("Expected a launch intent.");
  const clock = () => parseUtcInstant("2026-09-04T10:10:00.000Z");
  const cwd = path.resolve(root, intent.root.configuredPlacement);
  const bound = "3c3c3c3c-3c3c-4c3c-8c3c-3c3c3c3c3c3c";
  const other = "3d3d3d3d-3d3d-4d3d-8d3d-3d3d3d3d3d3d";
  // 每条记录都经真实的观察器写（RC-26）：没有绑定的那段对话的起止它也写，同一个宿主进程号。
  const observe = async (input: Omit<ClaudeHookInput, "cwd" | "hostProcessId">) => {
    const outcome = await observeClaudeHook({ ...input, cwd, hostProcessId: 701 });
    deepEqual(
      [outcome.code, outcome.written.length],
      [null, 1],
      `${input.event} ${input.sessionId}`,
    );
  };
  await observe({
    event: "SessionStart",
    sessionId: bound,
    at: "2026-09-04T09:58:00.000Z",
    source: "startup",
  });
  const registered = await WINDOW_BINDING_TOOL.run(
    CLAUDE,
    {
      root,
      operation: "register",
      windowId: intent.windowId,
      observation: {
        handle: { kind: "claude-session", value: bound },
        launchIntentDigest: intent.intentDigest,
        observedAt: "2026-09-04T09:59:00.000Z",
        tmux: { socketName: null, sessionName: "wakeflow", windowId: "@7", paneId: "%17" },
      },
    },
    { clock },
  );
  if (registered.kind !== "WakeflowWindowBindingMutation" || registered.binding === null)
    throw new Error("Expected a mutation.");
  const holderDemandId = createWakeflowDurableId("demand");
  mkdirSync(path.join(root, ".wakeflow-active", "current", holderDemandId), {
    recursive: true,
    mode: 0o700,
  });
  const claim = createWorkClaim({
    claimId: createWakeflowDurableId("work-claim"),
    hostId: "claude-code",
    windowId: intent.windowId as never,
    bindingId: parseWakeflowWindowHostBindingId(registered.binding.bindingId),
    holder: {
      demandId: holderDemandId,
      targetTaskId: createWakeflowDurableId("target-task"),
      deliveryId: createWakeflowDurableId("target-delivery"),
      generation: 1,
    },
    claimedAt: parseUtcInstant("2026-09-04T10:05:00.000Z"),
  });
  await takeWorkClaim(rooted, claim);
  // 宿主在会话内 `/resume` 时写的一对记录：绑定会话的结束（原因 resume），同一个进程里换进来的那段对话以 resume 开始。
  await observe({
    event: "SessionEnd",
    sessionId: bound,
    at: "2026-09-04T10:06:00.000Z",
    reason: "resume",
  });
  await observe({
    event: "SessionStart",
    sessionId: other,
    at: "2026-09-04T10:06:00.300Z",
    source: "resume",
  });
  const release = {
    root,
    operation: "release-claim",
    windowId: intent.windowId,
    expectedClaimDigest: claim.claimDigest,
    evidence: { liveness: { kind: "unobserved" } },
  };
  const inspect = { root, operation: "inspect", windowId: intent.windowId };
  await rejects(WINDOW_BINDING_TOOL.run(CLAUDE, release, { clock }), (error: unknown) => {
    if (!(error instanceof WakeflowError)) return false;
    equal(`${error.code}/${error.reason}`, "precondition-failed/claim-active");
    deepEqual(error.details, {
      orphan: "false",
      expired: "false",
      sessionEnded: "true",
      endedByClear: "false",
      presence: "unknown",
    });
    return true;
  });
  const switched = await WINDOW_BINDING_TOOL.run(CLAUDE, inspect, { clock });
  if (switched.kind !== "WakeflowWindowBindingInspection")
    throw new Error("Expected an inspection.");
  deepEqual(
    [switched.judgment.condition, switched.judgment.action, switched.judgment.reason],
    ["switched", "ask-user", "session-switched"],
  );
  notEqual(switched.next.frontier, "work-claim-recovery");
  // 使用者退出了那段对话（窗格随之关掉）：进程不再跑它，持有会话的结束又说明窗口不在了。
  await observe({
    event: "SessionEnd",
    sessionId: other,
    at: "2026-09-04T10:08:00.000Z",
    reason: "prompt_input_exit",
  });
  const closed = await WINDOW_BINDING_TOOL.run(CLAUDE, inspect, { clock });
  if (closed.kind !== "WakeflowWindowBindingInspection") throw new Error("Expected an inspection.");
  deepEqual(
    [closed.judgment.condition, closed.judgment.action, closed.next.frontier],
    ["absent-not-resumable", "release-claim-and-launch", "work-claim-recovery"],
  );
  const released = await WINDOW_BINDING_TOOL.run(CLAUDE, release, { clock });
  if (released.kind !== "WakeflowWindowBindingMutation") throw new Error("Expected a mutation.");
  equal(released.disposition, "claim-released");
  equal(released.claim?.claimId, claim.claimId);
});

/** 经真实的观察器写 Codex 的记录（RC-26）：项目聊天从程序根启动。 */
function observeCodexHook(
  event: "SessionStart" | "SessionEnd",
  sessionId: string,
  cwd: string,
  at: string,
) {
  return runWakeflowHookObserver({
    profile: CODEX_HOOK_OBSERVATION,
    argv: [WAKEFLOW_HOOK_OBSERVER_MARKER, WAKEFLOW_HOOK_HOST_ARGUMENT, "codex"],
    env: {},
    stdin: JSON.stringify({
      session_id: sessionId,
      cwd,
      transcript_path: null,
      hook_event_name: event,
    }),
    clock: () => new Date(at),
  });
}

test("桌面与 Codex：持有会话以清空以外的原因结束不是窗口没了（sessionEndMeansGone 为假），release-claim 照旧拒绝、details 照实说结束了而不是清空，端点的 next 不指向认领恢复；窗口在不在只由观察说（1.4.11，V3 L04 D1、L13 D1）", {
  timeout: 90_000,
}, async (t) => {
  const clock = () => parseUtcInstant("2026-09-04T10:10:00.000Z");
  const cases = [
    {
      name: "desktop",
      runtime: CLAUDE_DESKTOP,
      maintenance: CLAUDE,
      hostId: "claude-code",
      handle: "4e4e4e4e-4e4e-4e4e-8e4e-4e4e4e4e4e4e",
      // 归档之后的那一行：会话清单给的不在的证据。
      gone: {
        kind: "desktop-sessions",
        sessions: [
          {
            sessionId: "4e4e4e4e-4e4e-4e4e-8e4e-4e4e4e4e4e4e",
            desktopSessionId: "local_4e4e4e4e-4e4e-4e4e-8e4e-4e4e4e4e4e4e",
            status: "idle",
            archived: true,
            cwd: null,
            name: "Design",
          },
        ],
      },
    },
    {
      name: "codex",
      runtime: CODEX,
      maintenance: CODEX,
      hostId: "codex",
      handle: "5f5f5f5f-5f5f-4f5f-8f5f-5f5f5f5f5f5f",
      gone: { kind: "codex-thread", status: "archived" },
    },
  ] as const;
  for (const entry of cases) {
    const { root, rooted, intents } = await fixture(t, entry.maintenance);
    // 观察器只为存在的目录找工作区：取启动根在盘上的那个窗口（夹具在同一个一次性目录里造了产品检出，今天每个启动根都在盘上）。
    const intent = intents.find((candidate) =>
      existsSync(path.resolve(root, candidate.root.configuredPlacement)),
    );
    if (intent === undefined) throw new Error("Expected a launch intent.");
    const inspect = { root, operation: "inspect", windowId: intent.windowId };
    const inspected = await WINDOW_BINDING_TOOL.run(entry.runtime, inspect, { clock });
    if (inspected.kind !== "WakeflowWindowBindingInspection")
      throw new Error("Expected an inspection.");
    const desktop = entry.name === "desktop";
    const cwd = desktop ? path.resolve(root, intent.root.configuredPlacement) : root;
    const observe = (event: "SessionStart" | "SessionEnd", at: string) =>
      desktop
        ? observeClaudeHook({
            event,
            sessionId: entry.handle,
            cwd,
            at,
            hostProcessId: 301,
            ...(event === "SessionStart" ? { source: "startup" } : { reason: "other" }),
          })
        : observeCodexHook(event, entry.handle, cwd, at);
    const started = await observe("SessionStart", "2026-09-04T09:58:00.000Z");
    deepEqual([started.code, started.written.length], [null, 1], `${entry.name} start`);
    const registered = await WINDOW_BINDING_TOOL.run(
      entry.runtime,
      {
        root,
        operation: "register",
        windowId: intent.windowId,
        observation: {
          handle: { kind: desktop ? "claude-session" : "codex-thread", value: entry.handle },
          launchIntentDigest: inspected.launchIntent.intentDigest,
          observedAt: "2026-09-04T09:59:00.000Z",
          ...(desktop ? { desktop: { sessionId: `local_${entry.handle}` } } : {}),
        },
      },
      { clock },
    );
    if (registered.kind !== "WakeflowWindowBindingMutation" || registered.binding === null)
      throw new Error("Expected a mutation.");
    const holderDemandId = createWakeflowDurableId("demand");
    mkdirSync(path.join(root, ".wakeflow-active", "current", holderDemandId), {
      recursive: true,
      mode: 0o700,
    });
    const claim = createWorkClaim({
      claimId: createWakeflowDurableId("work-claim"),
      hostId: entry.hostId,
      windowId: intent.windowId as never,
      bindingId: parseWakeflowWindowHostBindingId(registered.binding.bindingId),
      holder: {
        demandId: holderDemandId,
        targetTaskId: createWakeflowDurableId("target-task"),
        deliveryId: createWakeflowDurableId("target-delivery"),
        generation: 1,
      },
      claimedAt: parseUtcInstant("2026-09-04T10:05:00.000Z"),
    });
    await takeWorkClaim(rooted, claim);
    // 会话结束了（不是清空）：桌面上空闲的会话进程会自己退出，Codex 的线程也是；会话与窗口都还在。
    const ended = await observe("SessionEnd", "2026-09-04T10:06:00.000Z");
    equal(ended.written.length, 1, `${entry.name}: the observer wrote the session end`);
    const release = (liveness: unknown) =>
      WINDOW_BINDING_TOOL.run(
        entry.runtime,
        {
          root,
          operation: "release-claim",
          windowId: intent.windowId,
          expectedClaimDigest: claim.claimDigest,
          evidence: { liveness },
        },
        { clock },
      );
    await rejects(release({ kind: "unobserved" }), (error: unknown) => {
      if (!(error instanceof WakeflowError)) return false;
      equal(`${error.code}/${error.reason}`, "precondition-failed/claim-active", entry.name);
      deepEqual(
        error.details,
        {
          orphan: "false",
          expired: "false",
          sessionEnded: "true",
          endedByClear: "false",
          presence: "unknown",
        },
        entry.name,
      );
      return true;
    });
    const after = await WINDOW_BINDING_TOOL.run(entry.runtime, inspect, { clock });
    if (after.kind !== "WakeflowWindowBindingInspection")
      throw new Error("Expected an inspection.");
    notEqual(after.next.frontier, "work-claim-recovery", entry.name);
    // 观察到窗口不在（会话归档了、线程归档了）才放行。
    const released = await release(entry.gone);
    if (released.kind !== "WakeflowWindowBindingMutation") throw new Error("Expected a mutation.");
    equal(released.disposition, "claim-released", entry.name);
  }
});

interface DesktopExecution {
  readonly kind: string;
  readonly sessionIdPolicy: string;
  readonly arguments: readonly string[];
  readonly desktop: { readonly title: string; readonly cwd: string };
}

interface LocatorFile {
  readonly provider: string;
  readonly bindingId: string;
  readonly locatorId: string;
  readonly desktop?: { readonly sessionId: string };
  readonly tmux?: unknown;
}

test("Claude Code 桌面传输（ADR-0025 D3）：register 要桌面会话 id 并写桌面定位器，tmux 坐标报 locator-kind-mismatch，relocate 不适用，decommission 凭 desktop-sessions 清单与 session-end 证据机器核实", {
  timeout: 60_000,
}, async (t) => {
  const { root, rooted, intents } = await fixture(t, CLAUDE);
  const windowId = intents[0]?.windowId;
  if (windowId === undefined) throw new Error("Expected a launch intent.");
  const clock = () => parseUtcInstant("2026-10-30T10:00:00.000Z");
  const inspected = await WINDOW_BINDING_TOOL.run(
    CLAUDE_DESKTOP,
    { root, operation: "inspect", windowId },
    { clock },
  );
  if (inspected.kind !== "WakeflowWindowBindingInspection")
    throw new Error("Expected an inspection.");
  equal(inspected.locator.status, "absent");
  const execution = inspected.launchIntent.execution as unknown as DesktopExecution;
  equal(execution.kind, "claude-code-desktop");
  equal(execution.sessionIdPolicy, "host-assigned");
  equal(execution.arguments.includes("--session-id"), false);
  equal(execution.desktop.title, inspected.launchIntent.displayTitle);
  equal(execution.desktop.cwd, inspected.launchIntent.root.configuredPlacement);
  const placement = inspected.launchIntent.root.configuredPlacement;
  const sessionId = "3d3d3d3d-3d3d-4d3d-8d3d-3d3d3d3d3d3d";
  const base = {
    handle: { kind: "claude-session", value: sessionId },
    launchIntentDigest: inspected.launchIntent.intentDigest,
    observedAt: "2026-10-30T09:59:00.000Z",
  };
  await sessionStart(
    rooted,
    "claude-code",
    sessionId,
    placement,
    parseUtcInstant("2026-10-30T09:58:00.000Z"),
  );
  const register = (observation: Record<string, unknown>) =>
    WINDOW_BINDING_TOOL.run(
      CLAUDE_DESKTOP,
      { root, operation: "register", windowId, observation },
      { clock },
    );
  await expectFailure(register(base), "invalid-request", "desktop-session-required");
  const tmux = { socketName: null, sessionName: "wakeflow", windowId: "@3", paneId: "%7" };
  await expectFailure(register({ ...base, tmux }), "invalid-request", "locator-kind-mismatch");
  const desktop = { sessionId: `local_${sessionId}` };
  await expectFailure(
    register({ ...base, tmux, desktop }),
    "invalid-request",
    "locator-kind-mismatch",
  );
  // 桌面 id 必须是 local_ 前缀的会话 UUID：裸会话 id 在 Schema 就被拒。
  await expectFailure(register({ ...base, desktop: { sessionId } }), "invalid-request", "schema");
  const registered = await register({ ...base, desktop });
  if (registered.kind !== "WakeflowWindowBindingMutation" || registered.binding === null)
    throw new Error("Expected a mutation.");
  equal(registered.disposition, "registered");
  equal(JSON.stringify(registered).includes(sessionId), false, "session or desktop id leaked");
  const locatorFile = path.join(
    root,
    ".wakeflow-local/runtime/hosts/claude-code/identity/window-locators",
    `${windowId}.json`,
  );
  equal(statSync(locatorFile).mode & 0o777, 0o600);
  const locator = JSON.parse(readFileSync(locatorFile, "utf8")) as LocatorFile;
  equal(locator.provider, "desktop");
  deepEqual(locator.desktop, desktop);
  equal("tmux" in locator, false);
  equal(locator.bindingId, registered.binding.bindingId);
  const present = await WINDOW_BINDING_TOOL.run(
    CLAUDE_DESKTOP,
    { root, operation: "inspect", windowId },
    { clock },
  );
  if (present.kind !== "WakeflowWindowBindingInspection")
    throw new Error("Expected an inspection.");
  equal(present.locator.status, "present");
  // 1.4.10：inspect 给出定位记下的桌面会话 id（与许可的 hostAction 给的是同一个），Controller 按它查那一个会话；
  // 登记与换绑的结果仍不带它，绑定摘要也不带句柄。
  deepEqual({ ...present.locator }, { status: "present", sessionId: desktop.sessionId });
  equal(JSON.stringify(present.binding).includes(sessionId), false, "handle leaked");
  const replayed = await register({ ...base, desktop });
  if (replayed.kind !== "WakeflowWindowBindingMutation") throw new Error("Expected a mutation.");
  equal(replayed.disposition, "replayed");

  await expectFailure(
    WINDOW_BINDING_TOOL.run(
      CLAUDE_DESKTOP,
      {
        root,
        operation: "relocate",
        windowId,
        observation: { ...base, desktop },
        expectedBindingId: registered.binding.bindingId,
        expectedBindingDigest: registered.binding.bindingDigest,
      },
      { clock },
    ),
    "precondition-failed",
    "relocate-not-applicable",
  );

  const expectation = {
    expectedBindingId: registered.binding.bindingId,
    expectedBindingDigest: registered.binding.bindingDigest,
  };
  const row = { sessionId, status: "idle", cwd: null, name: "Controller", pid: 4242 };
  const decommission = (preClose: unknown, postClose: unknown, expected = expectation) =>
    WINDOW_BINDING_TOOL.run(
      CLAUDE_DESKTOP,
      {
        root,
        operation: "decommission",
        windowId,
        ...expected,
        closure: { preClose, closeResult: { status: "closed" }, postClose },
      },
      { clock },
    );
  await expectFailure(
    decommission(
      { kind: "desktop-sessions", sessions: [row] },
      { kind: "desktop-sessions", sessions: [{ ...row, status: "busy" }] },
    ),
    "precondition-failed",
    "closure-blocked",
  );
  const manual = await decommission(
    { kind: "desktop-sessions", sessions: [row] },
    {
      kind: "desktop-sessions",
      sessions: [{ ...row, sessionId: "4e4e4e4e-4e4e-4e4e-8e4e-4e4e4e4e4e4e" }],
    },
  );
  if (manual.kind !== "WakeflowWindowBindingMutation") throw new Error("Expected a mutation.");
  equal(manual.disposition, "decommissioned");
  equal(manual.verification, "manual-host-gate", "no session-end record yet");
  equal(existsSync(locatorFile), false, "the desktop locator is retired with the binding");

  const second = "5f5f5f5f-5f5f-4f5f-8f5f-5f5f5f5f5f5f";
  await sessionStart(
    rooted,
    "claude-code",
    second,
    placement,
    parseUtcInstant("2026-10-30T10:01:00.000Z"),
  );
  const again = await register({
    ...base,
    handle: { kind: "claude-session", value: second },
    desktop: { sessionId: `local_${second}` },
    observedAt: "2026-10-30T10:02:00.000Z",
  });
  if (again.kind !== "WakeflowWindowBindingMutation" || again.binding === null)
    throw new Error("Expected a mutation.");
  deepEqual((JSON.parse(readFileSync(locatorFile, "utf8")) as LocatorFile).desktop, {
    sessionId: `local_${second}`,
  });
  // tmux pane 清单对桌面定位器什么也证明不了：既不算活也不算缺席，退役走人工门而不是被挡。
  const unmatched = await decommission(
    { kind: "tmux-panes", panes: [] },
    { kind: "tmux-panes", panes: [] },
    {
      expectedBindingId: again.binding.bindingId,
      expectedBindingDigest: again.binding.bindingDigest,
    },
  );
  if (unmatched.kind !== "WakeflowWindowBindingMutation") throw new Error("Expected a mutation.");
  equal(unmatched.verification, "manual-host-gate");

  const third = "6a6a6a6a-6a6a-4a6a-8a6a-6a6a6a6a6a6a";
  await sessionStart(
    rooted,
    "claude-code",
    third,
    placement,
    parseUtcInstant("2026-10-30T10:03:00.000Z"),
  );
  const final = await register({
    ...base,
    handle: { kind: "claude-session", value: third },
    desktop: { sessionId: `local_${third}` },
    observedAt: "2026-10-30T10:04:00.000Z",
  });
  if (final.kind !== "WakeflowWindowBindingMutation" || final.binding === null)
    throw new Error("Expected a mutation.");
  await sessionRecord(rooted, {
    hostId: "claude-code",
    event: "session-end",
    sessionId: third,
    cwd: path.resolve(root, placement),
    at: "2026-10-30T10:05:00.000Z",
  });
  // 1.4.10：关闭之后的证据要为这个窗口按桌面 id 查过（带 windowId），查无此会话才是不在了；默认清单里没有这一行
  // 什么也证明不了（见 desktop-liveness.test.ts）。
  const verified = await decommission(
    { kind: "desktop-sessions", sessions: [{ sessionId: third, status: "idle" }] },
    { kind: "desktop-sessions", source: "session-list", windowId, sessions: [] },
    {
      expectedBindingId: final.binding.bindingId,
      expectedBindingDigest: final.binding.bindingDigest,
    },
  );
  if (verified.kind !== "WakeflowWindowBindingMutation") throw new Error("Expected a mutation.");
  equal(verified.verification, "machine-verified");
  equal(JSON.stringify(verified).includes(third), false, "session id leaked");
});

test("Claude Code 桌面传输：replace 以新会话与新桌面 id 换代并整体重写桌面定位器，缺桌面 id 的 replace 被拒", {
  timeout: 60_000,
}, async (t) => {
  const { root, rooted, intents } = await fixture(t, CLAUDE);
  const windowId = intents[0]?.windowId;
  if (windowId === undefined) throw new Error("Expected a launch intent.");
  let now = parseUtcInstant("2026-10-30T10:00:00.000Z");
  const clock = () => now;
  const inspected = await WINDOW_BINDING_TOOL.run(
    CLAUDE_DESKTOP,
    { root, operation: "inspect", windowId },
    { clock },
  );
  if (inspected.kind !== "WakeflowWindowBindingInspection")
    throw new Error("Expected an inspection.");
  const placement = inspected.launchIntent.root.configuredPlacement;
  const first = "7b7b7b7b-7b7b-4b7b-8b7b-7b7b7b7b7b7b";
  const second = "8c8c8c8c-8c8c-4c8c-8c8c-8c8c8c8c8c8c";
  for (const sessionId of [first, second]) {
    await sessionStart(
      rooted,
      "claude-code",
      sessionId,
      placement,
      parseUtcInstant("2026-10-30T09:58:00.000Z"),
    );
  }
  const observation = {
    handle: { kind: "claude-session", value: first },
    launchIntentDigest: inspected.launchIntent.intentDigest,
    observedAt: "2026-10-30T09:59:00.000Z",
    desktop: { sessionId: `local_${first}` },
  };
  const registered = await WINDOW_BINDING_TOOL.run(
    CLAUDE_DESKTOP,
    { root, operation: "register", windowId, observation },
    { clock },
  );
  if (registered.kind !== "WakeflowWindowBindingMutation" || registered.binding === null)
    throw new Error("Expected a mutation.");
  const locatorFile = path.join(
    root,
    ".wakeflow-local/runtime/hosts/claude-code/identity/window-locators",
    `${windowId}.json`,
  );
  const before = JSON.parse(readFileSync(locatorFile, "utf8")) as LocatorFile;
  const expectation = {
    expectedBindingId: registered.binding.bindingId,
    expectedBindingDigest: registered.binding.bindingDigest,
  };
  const { desktop: _desktop, ...withoutDesktop } = observation;
  await expectFailure(
    WINDOW_BINDING_TOOL.run(
      CLAUDE_DESKTOP,
      {
        root,
        operation: "replace",
        windowId,
        observation: { ...withoutDesktop, handle: { kind: "claude-session", value: second } },
        ...expectation,
      },
      { clock },
    ),
    "invalid-request",
    "desktop-session-required",
  );
  now = parseUtcInstant("2026-10-30T10:01:00.000Z");
  const replaced = await WINDOW_BINDING_TOOL.run(
    CLAUDE_DESKTOP,
    {
      root,
      operation: "replace",
      windowId,
      observation: {
        ...observation,
        handle: { kind: "claude-session", value: second },
        desktop: { sessionId: `local_${second}` },
        observedAt: "2026-10-30T10:00:30.000Z",
      },
      ...expectation,
    },
    { clock, uuidFactory: () => "cccccccc-cccc-4ccc-8ccc-cccccccccccc" },
  );
  if (replaced.kind !== "WakeflowWindowBindingMutation" || replaced.binding === null)
    throw new Error("Expected a mutation.");
  equal(replaced.disposition, "replaced");
  equal(replaced.binding.bindingId, "window_binding_cccccccc-cccc-4ccc-8ccc-cccccccccccc");
  const after = JSON.parse(readFileSync(locatorFile, "utf8")) as LocatorFile;
  equal(after.provider, "desktop");
  deepEqual(after.desktop, { sessionId: `local_${second}` });
  equal(after.bindingId, replaced.binding.bindingId);
  equal(after.locatorId === before.locatorId, false, "the locator generation follows the binding");
  equal(readFileSync(locatorFile, "utf8").includes(first), false, "the old desktop id is gone");
  equal(JSON.stringify(replaced).includes(second), false, "session or desktop id leaked");
});

test("Claude Code 桌面传输经配置选择（ADR-0025 D1）：hosts.claude-code.windowTransport = desktop 的工作区让带传输表的门面选出桌面 profile，缺省工作区仍是 tmux", {
  timeout: 60_000,
}, async (t) => {
  // §13.227：两个经 Claude 组合根 fresh-initialize 的工作区；门里 8 个文件 worker 下贴着 60 秒上限（53 秒），
  // 机器另有前台负载时超时。按测试标准进隔离道，不放宽超时。
  if (
    loadSensitive(
      t,
      "two workspaces fresh-initialized through the Claude composition root; timed out in the gate at eight file workers",
    )
  ) {
    return;
  }
  const facade = CLAUDE;
  const desktop = await fixture(t, CLAUDE, {
    "claude-code": { windowTransport: "desktop" },
  });
  const desktopIntent = desktop.intents[0];
  if (desktopIntent === undefined) throw new Error("Expected a launch intent.");
  const inspectedDesktop = await WINDOW_BINDING_TOOL.run(facade, {
    root: desktop.root,
    operation: "inspect",
    windowId: desktopIntent.windowId,
  });
  if (inspectedDesktop.kind !== "WakeflowWindowBindingInspection")
    throw new Error("Expected an inspection.");
  equal((inspectedDesktop.launchIntent.execution as { kind: string }).kind, "claude-code-desktop");
  equal(
    inspectedDesktop.launchIntent.intentDigest,
    desktopIntent.intentDigest,
    "the Fresh preview and the endpoint compile the intent from the same selected profile",
  );
  const tmux = await fixture(t, CLAUDE);
  const tmuxIntent = tmux.intents[0];
  if (tmuxIntent === undefined) throw new Error("Expected a launch intent.");
  const inspectedTmux = await WINDOW_BINDING_TOOL.run(facade, {
    root: tmux.root,
    operation: "inspect",
    windowId: tmuxIntent.windowId,
  });
  if (inspectedTmux.kind !== "WakeflowWindowBindingInspection")
    throw new Error("Expected an inspection.");
  equal((inspectedTmux.launchIntent.execution as { kind: string }).kind, "claude-code");
  equal(inspectedTmux.launchIntent.intentDigest, tmuxIntent.intentDigest);
});
