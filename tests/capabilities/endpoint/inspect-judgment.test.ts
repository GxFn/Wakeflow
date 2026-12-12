import { deepEqual, equal } from "node:assert/strict";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";

import { STATUS_TOOL } from "../../../src/capabilities/observation/tool.js";
import {
  createWakeflowDurableId,
  parseWakeflowDurableIdOfKind,
} from "../../../src/contracts/identity/wakeflow-durable-id.js";
import { parseWakeflowWindowHostBindingId } from "../../../src/contracts/identity/wakeflow-window-host-binding-id.js";
import { parseSha256Digest, type Sha256Digest } from "../../../src/foundation/crypto/sha256.js";
import { parseUtcInstant } from "../../../src/foundation/time/utc-instant.js";
import { createWorkClaim, takeWorkClaim } from "../../../src/governance/delivery/work-claims.js";
import type { WakeflowHostRuntime } from "../../../src/workspace/host/wakeflow-host.js";
import { useDisposableDurability } from "../../support/disposable-durability.js";
import { runGit } from "../../support/git-fixture.js";
import {
  CLAUDE_CODE_TEST_HOST_RUNTIME,
  CODEX_TEST_HOST_RUNTIME,
} from "../../support/host-runtimes.js";
import {
  addFeatureCheckout,
  createJudgmentWorkspace,
  inspectWindow,
  JUDGMENT_CLOCK,
  type JudgmentWorkspace,
  judgmentWindow,
  registerJudgmentWindow,
  removeFeatureCheckout,
  writeJudgmentRecord,
} from "../observation/window-judgment-workspace.fixture.js";

useDisposableDurability();

/**
 * 级别 2（能力）：`wakeflow_register_window_binding` 的 inspect 给出窗口的状况与唯一的动作（1.4.10 设计 4.2、4.3），
 * 与 status 同一份事实、同一个判断：status 给某个窗口点名的路线与 inspect 对它的判断一致，端点自己的 `next` 也
 * 跟着判断（判断以释放认领开头、或认领是会被放行的孤儿时才指向认领恢复）。这一批 inspect 不带观察：在场、屏幕与让它
 * 继续那几行不成立。原有的成员与 `next` 不变。Codex 与桌面会话的结束不说明窗口不在，新的状况在那里不出现。
 */

const INSTALLED = parseSha256Digest(`sha256:${"d".repeat(64)}`);
const OLDER = parseSha256Digest(`sha256:${"c".repeat(64)}`);

const CLAUDE: Readonly<WakeflowHostRuntime> = Object.freeze({
  ...CLAUDE_CODE_TEST_HOST_RUNTIME,
  artifact: Object.freeze({
    version: "1.4.10",
    manifestDigest: INSTALLED,
    readCurrentManifestDigest: (): Sha256Digest => INSTALLED,
    assertUnchanged: () => {},
  }),
});

let pane = 0;

interface Session {
  readonly sessionId: string;
  readonly hostProcessId: number;
  readonly cwd?: string;
  readonly stale?: boolean;
  readonly conversed?: boolean;
  readonly observation?: Readonly<Record<string, unknown>>;
}

async function bindClaude(workspace: JudgmentWorkspace, windowId: string, session: Session) {
  const window = workspace.windows.find((entry) => entry.windowId === windowId);
  const cwd = session.cwd ?? window?.root ?? workspace.root;
  await writeJudgmentRecord(workspace, {
    hostId: "claude-code",
    event: "session-start",
    sessionId: session.sessionId,
    cwd,
    at: "2026-12-01T09:00:00.000Z",
    startSource: "startup",
    hostProcessId: session.hostProcessId,
    artifactManifestDigest: session.stale === true ? OLDER : INSTALLED,
    artifactVersion: session.stale === true ? "1.4.9" : "1.4.10",
  });
  pane += 1;
  const binding = await registerJudgmentWindow(
    workspace,
    CLAUDE,
    windowId,
    { kind: "claude-session", value: session.sessionId },
    session.observation ?? {
      tmux: { socketName: null, sessionName: "wakeflow", windowId: `@${pane}`, paneId: `%${pane}` },
    },
  );
  if (session.conversed !== false) {
    await writeJudgmentRecord(workspace, {
      hostId: "claude-code",
      event: "user-prompt-submit",
      sessionId: session.sessionId,
      cwd,
      at: "2026-12-01T09:05:00.000Z",
    });
  }
  return binding;
}

async function record(
  workspace: JudgmentWorkspace,
  event: "session-start" | "session-end",
  sessionId: string,
  at: string,
  extra: Readonly<{ startSource?: string; endReason?: string; hostProcessId: number }>,
): Promise<void> {
  await writeJudgmentRecord(workspace, {
    hostId: "claude-code",
    event,
    sessionId,
    cwd: workspace.root,
    at,
    ...extra,
  });
}

async function judgmentOf(
  workspace: JudgmentWorkspace,
  windowId: string,
  runtime: Readonly<WakeflowHostRuntime> = CLAUDE,
) {
  const inspected = await inspectWindow(workspace, runtime, windowId);
  return {
    judgment: [
      inspected.judgment.condition,
      inspected.judgment.action,
      inspected.judgment.reason,
    ] as const,
    next: inspected.next.frontier,
  };
}

async function routesOf(workspace: JudgmentWorkspace, windowId: string) {
  const status = await STATUS_TOOL.run(CLAUDE, { root: workspace.root }, JUDGMENT_CLOCK);
  return status.nextActions
    .filter((action) => action.subject === windowId)
    .map((action) => action.reason);
}

/** 一份活着的认领：持有者在共享活动根下有目录，窗口当前绑定就是认领记下的那一代。 */
async function takeLiveClaim(
  workspace: JudgmentWorkspace,
  windowId: string,
  bindingId: string,
): Promise<void> {
  const demandId = createWakeflowDurableId("demand");
  mkdirSync(path.join(workspace.root, ".wakeflow-active", "current", demandId), {
    recursive: true,
    mode: 0o700,
  });
  await takeWorkClaim(
    workspace.rooted,
    createWorkClaim({
      claimId: createWakeflowDurableId("work-claim"),
      hostId: "claude-code",
      windowId: parseWakeflowDurableIdOfKind(windowId, "window"),
      bindingId: parseWakeflowWindowHostBindingId(bindingId),
      holder: {
        demandId,
        targetTaskId: createWakeflowDurableId("target-task"),
        deliveryId: createWakeflowDurableId("target-delivery"),
        generation: 1,
      },
      claimedAt: parseUtcInstant("2026-12-01T09:50:00.000Z"),
    }),
  );
}

test("tmux：inspect 对每个窗口给出状况与唯一的动作，与 status 给它的路线一致", {
  timeout: 90_000,
}, async (t) => {
  const workspace = await createJudgmentWorkspace(t, CLAUDE);
  const window = (pod: string, role: string) => judgmentWindow(workspace, pod, role).windowId;
  const running = window("main", "controller");
  const stale = window("main", "design");
  const gone = window("main", "test");
  const cleared = window("main", "product");
  const switched = window("feature-x", "controller");
  const unregistered = window("feature-x", "design");
  const neverConversed = window("feature-x", "test");

  await bindClaude(workspace, running, {
    sessionId: "e0e0e0e0-0000-4000-8000-000000000000",
    hostProcessId: 100,
  });
  await bindClaude(workspace, stale, {
    sessionId: "e1e1e1e1-1111-4111-8111-111111111111",
    hostProcessId: 101,
    stale: true,
  });
  await bindClaude(workspace, gone, {
    sessionId: "e2e2e2e2-2222-4222-8222-222222222222",
    hostProcessId: 102,
  });
  await record(
    workspace,
    "session-end",
    "e2e2e2e2-2222-4222-8222-222222222222",
    "2026-12-01T09:30:00.000Z",
    {
      hostProcessId: 102,
    },
  );
  await bindClaude(workspace, cleared, {
    sessionId: "e3e3e3e3-3333-4333-8333-333333333333",
    hostProcessId: 103,
  });
  await record(
    workspace,
    "session-end",
    "e3e3e3e3-3333-4333-8333-333333333333",
    "2026-12-01T09:30:00.000Z",
    {
      endReason: "clear",
      hostProcessId: 103,
    },
  );
  await record(
    workspace,
    "session-start",
    "e3e3e3e3-9999-4999-8999-999999999999",
    "2026-12-01T09:30:00.200Z",
    {
      startSource: "clear",
      hostProcessId: 103,
    },
  );
  await bindClaude(workspace, switched, {
    sessionId: "e4e4e4e4-4444-4444-8444-444444444444",
    hostProcessId: 104,
  });
  // 会话内的 `/resume`：宿主先写绑定会话的结束（原因 resume），再写换进来的那段对话的开始（1.4.11 tmux 一轮）。
  await record(
    workspace,
    "session-end",
    "e4e4e4e4-4444-4444-8444-444444444444",
    "2026-12-01T09:39:59.700Z",
    {
      endReason: "resume",
      hostProcessId: 104,
    },
  );
  await record(
    workspace,
    "session-start",
    "e4e4e4e4-9999-4999-8999-999999999999",
    "2026-12-01T09:40:00.000Z",
    {
      startSource: "resume",
      hostProcessId: 104,
    },
  );
  await bindClaude(workspace, neverConversed, {
    sessionId: "e6e6e6e6-6666-4666-8666-666666666666",
    hostProcessId: 106,
    conversed: false,
  });
  await record(
    workspace,
    "session-end",
    "e6e6e6e6-6666-4666-8666-666666666666",
    "2026-12-01T09:30:00.000Z",
    {
      hostProcessId: 106,
    },
  );

  const expected: readonly [string, readonly [string, string, string | null], readonly string[]][] =
    [
      [running, ["nominal", "none", null], []],
      [stale, ["stale", "restart-in-place", null], ["stale-window-resume"]],
      [gone, ["absent-resumable", "recover-session", null], ["stale-window-resume"]],
      [cleared, ["cleared", "adopt-session", null], ["window-session-cleared"]],
      // 换进来的对话可能是使用者自己的：请使用者；status 给它归使用者的路线（1.4.11，open-items L37）。
      [switched, ["switched", "ask-user", "session-switched"], ["window-session-switched"]],
      // 建到一半的 feature-x 的未登记窗口：status 点名它的登记（1.4.12 E3d，L11 G1；此前没有路线）。
      [unregistered, ["unregistered", "launch-and-bind", null], ["pod-window-registration"]],
      [
        neverConversed,
        ["absent-not-resumable", "launch-and-bind", null],
        ["stale-window-relaunch"],
      ],
    ];
  for (const [windowId, judgment, routes] of expected) {
    deepEqual((await judgmentOf(workspace, windowId)).judgment, judgment, windowId);
    deepEqual(await routesOf(workspace, windowId), routes, windowId);
  }
  // 未登记窗口的 next 照旧是先登记它。
  equal((await judgmentOf(workspace, unregistered)).next, "window-registration");
});

test("手里有认领时动作随之变，端点的 next 与之一致：不在场而没有已落地的投递时找回来、不带继续的话，判断不放认领所以 next 不指向认领恢复（1.4.12 E3b）；版本旧了而认领没有已落地的投递时与没有认领一样原地重启（1.4.11）；被清空回到原来的会话、不带那一句，清空不算持有者结束", {
  timeout: 90_000,
}, async (t) => {
  const workspace = await createJudgmentWorkspace(t, CLAUDE);
  const window = (role: string) => judgmentWindow(workspace, "main", role).windowId;
  const goneBinding = await bindClaude(workspace, window("test"), {
    sessionId: "f2f2f2f2-2222-4222-8222-222222222222",
    hostProcessId: 202,
  });
  await record(
    workspace,
    "session-end",
    "f2f2f2f2-2222-4222-8222-222222222222",
    "2026-12-01T09:30:00.000Z",
    {
      hostProcessId: 202,
    },
  );
  // 这份认领的投递事实读不出（持有者没有事件流）：不算在飞的已落地投递。持有会话结束了，但判断要的是把会话找回来，
  // 不是放掉认领——放掉一个还找得回来的会话的认领，会让落地了的投递再也导入不了。找回之后投递照常落地的那一段在
  // `recover-without-nudge.test.ts`。
  await takeLiveClaim(workspace, window("test"), goneBinding.bindingId);
  deepEqual(await judgmentOf(workspace, window("test")), {
    judgment: ["absent-resumable", "recover-session", null],
    next: "window-registration",
  });

  const staleBinding = await bindClaude(workspace, window("design"), {
    sessionId: "f1f1f1f1-1111-4111-8111-111111111111",
    hostProcessId: 201,
    stale: true,
  });
  await takeLiveClaim(workspace, window("design"), staleBinding.bindingId);
  deepEqual(await judgmentOf(workspace, window("design")), {
    judgment: ["stale", "restart-in-place", null],
    next: "window-registration",
  });

  const clearedBinding = await bindClaude(workspace, window("product"), {
    sessionId: "f3f3f3f3-3333-4333-8333-333333333333",
    hostProcessId: 203,
  });
  await record(
    workspace,
    "session-end",
    "f3f3f3f3-3333-4333-8333-333333333333",
    "2026-12-01T09:30:00.000Z",
    {
      endReason: "clear",
      hostProcessId: 203,
    },
  );
  await record(
    workspace,
    "session-start",
    "f3f3f3f3-9999-4999-8999-999999999999",
    "2026-12-01T09:30:00.200Z",
    {
      startSource: "clear",
      hostProcessId: 203,
    },
  );
  await takeLiveClaim(workspace, window("product"), clearedBinding.bindingId);
  const clearedJudgment = await judgmentOf(workspace, window("product"));
  deepEqual(clearedJudgment.judgment, ["cleared", "return-to-session-quietly", null]);
  equal(clearedJudgment.next === "work-claim-recovery", false);
});

test("检出没了：分支还在时请使用者（启动会拒绝），分支删掉之后重开并换绑；status 两次都点 window-launch；再拿一份投递事实读不出的认领，请使用者、status 归使用者", {
  timeout: 90_000,
}, async (t) => {
  const workspace = await createJudgmentWorkspace(t, CLAUDE);
  const feature = judgmentWindow(workspace, "feature-x", "product").windowId;
  const checkout = addFeatureCheckout(workspace);
  const binding = await bindClaude(workspace, feature, {
    sessionId: "a7a7a7a7-7777-4777-8777-777777777777",
    hostProcessId: 300,
    cwd: checkout.checkout,
    observation: {
      tmux: { socketName: null, sessionName: "wakeflow", windowId: "@90", paneId: "%90" },
      worktree: { porcelain: checkout.porcelain, commonDir: checkout.commonDir },
    },
  });
  deepEqual((await judgmentOf(workspace, feature)).judgment, ["nominal", "none", null]);
  removeFeatureCheckout(workspace, checkout.checkout);
  deepEqual((await judgmentOf(workspace, feature)).judgment, [
    "checkout-missing",
    "ask-user",
    "checkout-branch-exists",
  ]);
  deepEqual(await routesOf(workspace, feature), ["window-launch"]);
  runGit(workspace.product, "branch", "-D", "wakeflow-feature-x");
  deepEqual((await judgmentOf(workspace, feature)).judgment, [
    "checkout-missing",
    "launch-and-bind",
    null,
  ]);
  deepEqual(await routesOf(workspace, feature), ["window-launch"]);
  // 手里有一份投递事实读不出的认领（持有者没有事件流）：说不出落没落地，就当工作还在那个会话里，请使用者；status
  // 也读同一份投递事实，归使用者（1.4.12 E3b）。落地与没落地两种由 checkout-missing-*.test.ts 走完。
  await takeLiveClaim(workspace, feature, binding.bindingId);
  deepEqual(await judgmentOf(workspace, feature), {
    judgment: ["checkout-missing", "ask-user", "checkout-missing-holding-work"],
    next: "window-registration",
  });
  const status = await STATUS_TOOL.run(CLAUDE, { root: workspace.root }, JUDGMENT_CLOCK);
  deepEqual(
    status.nextActions
      .filter((action) => action.subject === feature)
      .map((action) => [action.reason, action.owner, action.tool]),
    [["window-launch", "user", null]],
  );
});

test("Codex 与桌面会话：结束记录不说明窗口不在，inspect 不给不在场；Codex 的检出没了也不给重开", {
  timeout: 90_000,
}, async (t) => {
  const codex = await createJudgmentWorkspace(t, CODEX_TEST_HOST_RUNTIME);
  const codexDesign = judgmentWindow(codex, "main", "design").windowId;
  await writeJudgmentRecord(codex, {
    hostId: "codex",
    event: "session-start",
    sessionId: "codex-thread:design",
    cwd: codex.root,
    at: "2026-12-01T09:00:00.000Z",
    hostProcessId: 400,
  });
  await registerJudgmentWindow(
    codex,
    CODEX_TEST_HOST_RUNTIME,
    codexDesign,
    {
      kind: "codex-thread",
      value: "codex-thread:design",
    },
    {},
  );
  await writeJudgmentRecord(codex, {
    hostId: "codex",
    event: "session-end",
    sessionId: "codex-thread:design",
    cwd: codex.root,
    at: "2026-12-01T09:30:00.000Z",
    hostProcessId: 400,
  });
  deepEqual((await judgmentOf(codex, codexDesign, CODEX_TEST_HOST_RUNTIME)).judgment, [
    "nominal",
    "none",
    null,
  ]);
  // Codex 的 worktree 产品窗口：检出由 Controller 按启动说明自己建，检出没了不给重开。
  const codexFeature = judgmentWindow(codex, "feature-x", "product").windowId;
  const checkout = addFeatureCheckout(codex);
  await writeJudgmentRecord(codex, {
    hostId: "codex",
    event: "session-start",
    sessionId: "codex-thread:feature",
    cwd: codex.root,
    at: "2026-12-01T09:00:00.000Z",
  });
  await registerJudgmentWindow(
    codex,
    CODEX_TEST_HOST_RUNTIME,
    codexFeature,
    { kind: "codex-thread", value: "codex-thread:feature" },
    {
      worktree: {
        porcelain: checkout.porcelain,
        commonDir: checkout.commonDir,
        executionRoot: checkout.checkout,
      },
    },
  );
  removeFeatureCheckout(codex, checkout.checkout);
  deepEqual((await judgmentOf(codex, codexFeature, CODEX_TEST_HOST_RUNTIME)).judgment, [
    "nominal",
    "none",
    null,
  ]);

  const desktop = await createJudgmentWorkspace(t, CLAUDE, {
    "claude-code": { windowTransport: "desktop" },
  });
  const desktopDesign = judgmentWindow(desktop, "main", "design").windowId;
  await bindClaude(desktop, desktopDesign, {
    sessionId: "a8a8a8a8-8888-4888-8888-888888888888",
    hostProcessId: 500,
    observation: { desktop: { sessionId: "local_a8a8a8a8-8888-4888-8888-888888888888" } },
  });
  await record(
    desktop,
    "session-end",
    "a8a8a8a8-8888-4888-8888-888888888888",
    "2026-12-01T09:30:00.000Z",
    {
      hostProcessId: 500,
    },
  );
  deepEqual((await judgmentOf(desktop, desktopDesign)).judgment, ["nominal", "none", null]);
});
