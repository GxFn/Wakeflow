import { deepEqual, equal } from "node:assert/strict";
import { test } from "node:test";
import { VERIFY_CONTRACT } from "../../../src/capabilities/observation/contract.js";
import {
  capStatusList,
  type DemandRecoveryAction,
  deriveNextActions,
  deriveServerRuntime,
  deriveWorkspaceGates,
  hostAssetsNeedRepair,
  IDLE_REQUIREMENT_AUTHORING,
  type NextActionInput,
  nextFromActions,
  projectionFreshness,
  STALE_WINDOW_RELAUNCH,
  STALE_WINDOW_RESUME,
  STATUS_LIST_MAXIMUMS,
  summarizeGates,
  type VerifyGate,
  verifyNext,
  type WindowRouteInput,
  WORK_CLAIM_RECOVERY,
  type WorkspaceGateFacts,
} from "../../../src/capabilities/observation/decide.js";
import { deriveWindowRuntime } from "../../../src/application/observation/window-runtime.js";
import { WAKEFLOW_CONFIG_FILE_REF } from "../../../src/configuration/wakeflow-config-authority-snapshot.js";
import { WAKEFLOW_VERIFY_RESULT_SCHEMA } from "../../../src/contracts/generated/entrypoints/wakeflow-verify-result.generated.js";
import { computeCanonicalJsonSha256Digest } from "../../../src/foundation/crypto/canonical-json-sha256.js";
import type { Sha256Digest } from "../../../src/foundation/crypto/sha256.js";
import { parsePortableResourcePath } from "../../../src/foundation/filesystem/portable-resource-path.js";
import {
  WAKEFLOW_ACTIVE_WORKSPACE_INDEX_REF,
  WAKEFLOW_ACTIVE_WORKSPACE_STATUS_REF,
} from "../../../src/kernel/layout.js";
import { deriveNextProjection, NEXT_FRONTIER_TABLE } from "../../../src/kernel/next-projection.js";

/**
 * 级别 0（纯逻辑）：观察切片的纯决定（gate-log §13.94 D1、D3、D10）：下一步的排序、去重与上限；十六道工作区门
 * 按名字排序，每门只看纯事实；汇总里 unavailable 算不通过但分开计数；verify 的 next 指向维护
 * （制品过期先指向用户或 resume，只有孤儿认领不通过时指向认领恢复）；status 自己的原因都是 next 表的行（S7）；
 * 投影新鲜度取最坏目标。
 */

const DEMAND_A = "demand_aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const DEMAND_B = "demand_bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const WINDOW_A = "window_11111111-1111-4111-8111-111111111111";
const WINDOW_B = "window_22222222-2222-4222-8222-222222222222";
const WINDOW_C = "window_33333333-3333-4333-8333-333333333333";
const POD_MAIN = "pod_99999999-9999-4999-8999-999999999999";
const POD_FEATURE = "pod_88888888-8888-4888-8888-888888888888";
const REPOSITORY = "repository_22222222-2222-4222-8222-222222222222";
const GATE_NAMES = Object.freeze([
  "active-projection",
  "append-candidates-clear",
  "artifact-older-than-stream",
  "board-consistency",
  "config-authority",
  "demand-root-audit",
  "evidence-integrity",
  "host-hook-channel",
  "host-settings-assets",
  "ledger-layout",
  "local-layout",
  "pod-execution-location",
  "runtime-artifact",
  "window-identity",
  "window-runtime-projection",
  "work-claims",
]);

function digest(seed: string): Sha256Digest {
  return computeCanonicalJsonSha256Digest({ seed });
}

const OBSERVED = Object.freeze({ status: "observed" as const, issue: null });
/** 读到了流或维护日志，但没有任何写者戳（旧流、测试构建写出的记录）。 */
const OBSERVED_WRITER = Object.freeze({ status: "observed" as const, newestVersion: null });

function healthyFacts(overrides: Partial<WorkspaceGateFacts> = {}): WorkspaceGateFacts {
  return {
    runtime: { server: null, staleWindows: [], refreshPendingWindows: [], unverifiedWindows: [] },
    domains: { demands: OBSERVED, claims: OBSERVED, pods: OBSERVED },
    configRecheck: "current",
    legacyResidue: { status: "observed", items: 0 },
    configRef: WAKEFLOW_CONFIG_FILE_REF,
    configDigest: digest("config"),
    layout: "current",
    local: { status: "ready", codes: [] },
    ledger: "current",
    board: { status: "observed", skipped: 0, indexCurrent: true, claimedWithoutRoot: [] },
    demands: [
      {
        demandId: DEMAND_A,
        status: "observed",
        audit: "pass",
        evidence: "pass",
        writer: OBSERVED_WRITER,
      },
    ],
    pendingJournals: [],
    lifecycleWithoutJournal: [],
    foreignJournals: 0,
    recoveries: [],
    maintenanceWriter: OBSERVED_WRITER,
    claims: [{ windowId: WINDOW_A, orphan: false }],
    claimsUnreadable: 0,
    hooks: [
      {
        hostId: "codex",
        current: true,
        status: "observed",
        directory: "private",
        records: 2,
        skipped: 0,
        writeFailures: 0,
      },
      {
        hostId: "claude-code",
        current: false,
        status: "observed",
        directory: "absent",
        records: 0,
        skipped: 0,
        writeFailures: 0,
      },
    ],
    windows: [
      { windowId: WINDOW_A, identity: "registered" },
      { windowId: WINDOW_B, identity: "registered" },
    ],
    windowRuntime: [
      {
        hostId: "codex",
        status: "observed",
        issue: null,
        windows: [
          { windowId: WINDOW_A, status: "current" },
          { windowId: WINDOW_B, status: "current" },
        ],
      },
      {
        hostId: "claude-code",
        status: "observed",
        issue: null,
        windows: [
          { windowId: WINDOW_A, status: "current" },
          { windowId: WINDOW_B, status: "current" },
        ],
      },
    ],
    pods: [
      { podId: POD_MAIN, placement: "primary", lifecycle: "open", state: "ready", worktrees: [] },
    ],
    primaryCheckouts: true,
    assets: [
      { hostId: "codex", status: "not-applicable", settings: "not-applicable" },
      { hostId: "claude-code", status: "not-applicable", settings: "not-applicable" },
    ],
    projection: {
      status: "observed",
      targets: [
        {
          resourcePath: WAKEFLOW_ACTIVE_WORKSPACE_INDEX_REF,
          status: "current",
          reason: null,
          digest: digest("index"),
        },
        {
          resourcePath: WAKEFLOW_ACTIVE_WORKSPACE_STATUS_REF,
          status: "current",
          reason: null,
          digest: digest("status"),
        },
      ],
    },
    ...overrides,
  };
}

function gateOf(gates: readonly Readonly<VerifyGate>[], name: string): Readonly<VerifyGate> {
  const found = gates.find((gate) => gate.name === name);
  if (found === undefined) throw new Error(`gate ${name} missing`);
  return found;
}

function verdictOf(
  facts: WorkspaceGateFacts,
  name: string,
): readonly [VerifyGate["status"], string | null] {
  const gate = gateOf(deriveWorkspaceGates(facts), name);
  return [gate.status, gate.code];
}

function nextInput(overrides: Partial<NextActionInput> = {}): NextActionInput {
  return {
    maintenance: false,
    unregisteredWindows: [],
    demands: [],
    pendingPackages: [],
    artifactServerOutdated: false,
    artifactServerSupersededBy: null,
    artifactServerRefreshOwner: "user",
    artifactServerUnavailable: false,
    ...overrides,
  };
}

/** 版本旧了而由 Controller 重启的窗口：有过对话的原地重启，从未对话的重开（判断的动作，1.4.12 批 E2a）。 */
function staleRoute(windowId: string, conversed: boolean): WindowRouteInput {
  return {
    windowId,
    condition: "stale",
    action: conversed ? "restart-in-place" : "launch-and-bind",
    artifactStale: true,
    claimHeld: false,
  };
}

/** 服务进程的制品事实：缺省没有版本轴（旧制品或测试构建），只比摘要。 */
function server(
  manifestDigest: Sha256Digest | null,
  onDiskDigest: Sha256Digest | null,
  version: string | null = null,
  newestSessionStartVersion: string | null = null,
): WorkspaceGateFacts["runtime"]["server"] {
  return { version, manifestDigest, onDiskDigest, newestSessionStartVersion };
}

test("deriveNextActions：维护 > 活动 pod 的未登记窗口（按 windowId）> Demand 前沿（primary 先，再按 demandId）> 待认领需求包（看板顺序，即 service 交来的顺序）；终态与无前沿的 Demand 不进列表", () => {
  const actions = deriveNextActions(
    nextInput({
      maintenance: true,
      unregisteredWindows: [
        { windowId: WINDOW_C, podId: POD_MAIN, placement: "primary", podActive: true },
        { windowId: WINDOW_B, podId: POD_FEATURE, placement: "worktree", podActive: false },
        { windowId: WINDOW_A, podId: POD_FEATURE, placement: "worktree", podActive: true },
      ],
      demands: [
        {
          demandId: DEMAND_A,
          placement: "worktree",
          disposition: "work-available",
          frontier: "implementation-delivery-planning",
          owner: "controller",
          suggestedTool: "wakeflow_prepare_delivery",
        },
        {
          demandId: DEMAND_B,
          placement: "primary",
          disposition: "blocked",
          frontier: "implementation-result-import",
          owner: "target",
          suggestedTool: null,
        },
        {
          demandId: "demand_cccccccc-cccc-4ccc-8ccc-cccccccccccc",
          placement: "primary",
          disposition: "terminal",
          frontier: null,
          owner: "none",
          suggestedTool: null,
        },
        {
          demandId: "demand_dddddddd-dddd-4ddd-8ddd-dddddddddddd",
          placement: "primary",
          disposition: "work-available",
          frontier: null,
          owner: "none",
          suggestedTool: null,
        },
      ],
      pendingPackages: [
        { requirementId: "requirement_22222222-2222-4222-8222-222222222222" },
        { requirementId: "requirement_11111111-1111-4111-8111-111111111111" },
      ],
    }),
  );
  deepEqual(
    actions.map((action) => [action.owner, action.tool, action.reason, action.subject]),
    [
      ["controller", "wakeflow_maintain_workspace", "workspace-maintenance", null],
      ["controller", "wakeflow_register_window_binding", "pod-window-registration", WINDOW_A],
      ["controller", "wakeflow_register_window_binding", "pod-window-registration", WINDOW_C],
      ["target", null, "implementation-result-import", DEMAND_B],
      ["controller", "wakeflow_prepare_delivery", "implementation-delivery-planning", DEMAND_A],
      [
        "controller",
        "wakeflow_create_demand",
        "requirement-claim",
        "requirement_22222222-2222-4222-8222-222222222222",
      ],
      [
        "controller",
        "wakeflow_create_demand",
        "requirement-claim",
        "requirement_11111111-1111-4111-8111-111111111111",
      ],
    ],
  );
  deepEqual(nextFromActions(actions), {
    frontier: "workspace-maintenance",
    owner: "controller",
    suggestedTool: "wakeflow_maintain_workspace",
    blockers: [],
  });
  deepEqual(nextFromActions([]), {
    frontier: null,
    owner: "none",
    suggestedTool: null,
    blockers: [],
  });
});

test("deriveNextActions：等回答而 next 是 Controller 的一步时，这个 Demand 紧跟着多一条使用者的决定（1.4.12 批 N2）；next 已是决定时只有一条", () => {
  const awaiting = (demandId: string, frontier: string, owner: "controller" | "user") => ({
    demandId,
    placement: "primary" as const,
    disposition: "awaiting-decision",
    frontier,
    owner,
    suggestedTool:
      owner === "user"
        ? ("wakeflow_continue_demand" as const)
        : ("wakeflow_prepare_delivery" as const),
  });
  const actions = deriveNextActions(
    nextInput({
      demands: [
        awaiting(DEMAND_A, "implementation-delivery-planning", "controller"),
        awaiting(DEMAND_B, "decision-required", "user"),
      ],
    }),
  );
  deepEqual(
    actions.map((action) => [action.owner, action.tool, action.reason, action.subject]),
    [
      ["controller", "wakeflow_prepare_delivery", "implementation-delivery-planning", DEMAND_A],
      ["user", "wakeflow_continue_demand", "decision-required", DEMAND_A],
      ["user", "wakeflow_continue_demand", "decision-required", DEMAND_B],
    ],
  );
  equal(nextFromActions(actions).frontier, "implementation-delivery-planning");
});

test("deriveNextActions：过期窗口先给汇总项，再按 windowId 逐窗口给路线——从未对话的会话重开（replace 是其中的登记一步），有过对话的 resume（W41）", () => {
  const actions = deriveNextActions(
    nextInput({
      maintenance: true,
      windowRoutes: [
        staleRoute(WINDOW_C, false),
        staleRoute(WINDOW_A, true),
        staleRoute(WINDOW_B, false),
      ],
    }),
  );
  deepEqual(
    actions.map((action) => [action.owner, action.tool, action.reason, action.subject]),
    [
      ["controller", null, "window-artifact-stale", null],
      ["controller", null, STALE_WINDOW_RESUME, WINDOW_A],
      ["controller", "wakeflow_register_window_binding", STALE_WINDOW_RELAUNCH, WINDOW_B],
      ["controller", "wakeflow_register_window_binding", STALE_WINDOW_RELAUNCH, WINDOW_C],
      ["controller", "wakeflow_maintain_workspace", "workspace-maintenance", null],
    ],
  );
  equal(nextFromActions(actions).frontier, "window-artifact-stale");
  deepEqual(
    [STALE_WINDOW_RELAUNCH, STALE_WINDOW_RESUME],
    ["stale-window-relaunch", "stale-window-resume"],
  );
  equal(
    deriveNextActions(nextInput()).some((action) => action.reason.startsWith("stale-window-")),
    false,
  );
});

test("deriveNextActions：已发布的助手待修时，维护排在过期窗口之前——窗口是助手开的，上一版助手开出来的窗口没有这一版在启动时加的东西（1.3.0 终验）", () => {
  const actions = deriveNextActions(
    nextInput({
      hostAssetsNeedRepair: true,
      windowRoutes: [staleRoute(WINDOW_A, true)],
    }),
  );
  deepEqual(
    actions.map((action) => [action.owner, action.tool, action.reason, action.subject]),
    [
      ["controller", "wakeflow_maintain_workspace", "workspace-maintenance", null],
      ["controller", null, "window-artifact-stale", null],
      ["controller", null, STALE_WINDOW_RESUME, WINDOW_A],
    ],
  );
  equal(nextFromActions(actions).frontier, "workspace-maintenance");
  // 本窗口的服务进程过期时它仍在最前：过期的服务拒绝写入，reconcile 也做不了。
  deepEqual(
    deriveNextActions(
      nextInput({
        hostAssetsNeedRepair: true,
        artifactServerOutdated: true,
        artifactServerRefreshOwner: "controller",
        windowRoutes: [staleRoute(WINDOW_A, true)],
      }),
    ).map((action) => action.reason),
    [
      "runtime-artifact-outdated",
      "workspace-maintenance",
      "window-artifact-stale",
      STALE_WINDOW_RESUME,
    ],
  );
  // 维护协议不是 idle 时同样先维护：窗口的重新登记这时进不了操作作用域（从文件锁的版本更新上来的工作区）。
  deepEqual(
    deriveNextActions(
      nextInput({
        maintenanceProtocolPending: true,
        maintenance: true,
        windowRoutes: [staleRoute(WINDOW_A, true)],
      }),
    ).map((action) => action.reason),
    ["workspace-maintenance", "window-artifact-stale", STALE_WINDOW_RESUME],
  );
  // 两个来源都指向维护时只列一次；没有过期窗口时它就是前沿——此前 status 的下一步不提助手待修。
  deepEqual(
    deriveNextActions(nextInput({ hostAssetsNeedRepair: true, maintenance: true })).map(
      (action) => action.reason,
    ),
    ["workspace-maintenance"],
  );
});

test("hostAssetsNeedRepair 与 host-settings-assets 门是同一个判断；verifyNext 在这道门不通过时先指向维护，哪怕还有过期窗口", () => {
  const asset = (
    status: WorkspaceGateFacts["assets"][number]["status"],
    settings: WorkspaceGateFacts["assets"][number]["settings"],
  ): WorkspaceGateFacts["assets"][number] => ({
    hostId: "claude-code",
    status,
    settings,
    companion: null,
  });
  for (const [entry, repair] of [
    [asset("current", "current"), false],
    [asset("current", "custom"), false],
    [asset("current", "not-applicable"), false],
    [asset("not-applicable", "missing"), false],
    [asset("drift", "current"), true],
    [asset("missing", "current"), true],
    [asset("unavailable", "current"), true],
    [asset("current", "drift"), true],
    [asset("current", "unreadable"), true],
  ] as const) {
    equal(hostAssetsNeedRepair([entry]), repair, `${entry.status}/${entry.settings}`);
    const gate = deriveWorkspaceGates(healthyFacts({ assets: [entry] })).find(
      (candidate) => candidate.name === "host-settings-assets",
    );
    equal(gate?.status !== "pass", repair, `gate ${entry.status}/${entry.settings}`);
  }
  equal(hostAssetsNeedRepair([]), false);
  const stale: Readonly<VerifyGate> = {
    name: "runtime-artifact",
    owner: "runtime",
    status: "fail",
    code: "windows-stale:9",
    evidence: [],
  };
  const assets: Readonly<VerifyGate> = {
    name: "host-settings-assets",
    owner: "host-assets",
    status: "fail",
    code: "claude-code:drift",
    evidence: [],
  };
  deepEqual(verifyNext([stale, assets], "controller"), {
    frontier: "workspace-maintenance",
    owner: "controller",
    suggestedTool: "wakeflow_maintain_workspace",
    blockers: ["runtime-artifact:fail", "host-settings-assets:fail"],
  });
  equal(verifyNext([stale], "controller").frontier, "window-artifact-stale");
  // 本地布局不过（例如协议目录不全）时同样先维护。
  equal(
    verifyNext(
      [
        stale,
        {
          name: "local-layout",
          owner: "workspace-layout",
          status: "fail",
          code: "local:blocked,step:materialize-local-protocol",
          evidence: [],
        },
      ],
      "controller",
    ).frontier,
    "workspace-maintenance",
  );
  // 本进程过期仍然最先。
  equal(
    verifyNext([{ ...stale, code: "server-outdated,windows-stale:9" }, assets], "controller")
      .frontier,
    "runtime-artifact-outdated",
  );
});

test("deriveNextActions：被打断的 Demand 事务各出一条 demand-recovery（按 demandId），排在维护之后、登记与前沿之前；这些 Demand 不再出自己的前沿，空闲动作也不出现", () => {
  const frontier = (demandId: string) => ({
    demandId,
    placement: "primary" as const,
    disposition: "work-available",
    frontier: "implementation-delivery-planning",
    owner: "controller" as const,
    suggestedTool: "wakeflow_prepare_delivery" as const,
  });
  const actions = deriveNextActions(
    nextInput({
      maintenance: true,
      unregisteredWindows: [
        { windowId: WINDOW_A, podId: POD_MAIN, placement: "primary", podActive: true },
      ],
      demands: [frontier(DEMAND_A), frontier(DEMAND_B)],
      recoveries: [
        { demandId: DEMAND_B, tool: "wakeflow_continue_demand" },
        { demandId: "demand_00000000-0000-4000-8000-000000000000", tool: "wakeflow_create_demand" },
        { demandId: DEMAND_B, tool: "wakeflow_continue_demand" },
      ],
    }),
  );
  deepEqual(
    actions.map((action) => [action.reason, action.tool, action.subject]),
    [
      ["workspace-maintenance", "wakeflow_maintain_workspace", null],
      ["demand-recovery", "wakeflow_create_demand", "demand_00000000-0000-4000-8000-000000000000"],
      ["demand-recovery", "wakeflow_continue_demand", DEMAND_B],
      ["pod-window-registration", "wakeflow_register_window_binding", WINDOW_A],
      ["implementation-delivery-planning", "wakeflow_prepare_delivery", DEMAND_A],
    ],
  );
  equal(
    actions.every((action) => action.reason !== "demand-recovery" || action.owner === "controller"),
    true,
  );
  // 只有一条恢复时它就是下一步，不退回"去写需求"。
  deepEqual(
    deriveNextActions(
      nextInput({ recoveries: [{ demandId: DEMAND_A, tool: "wakeflow_complete_demand" }] }),
    ),
    [
      {
        owner: "controller",
        tool: "wakeflow_complete_demand",
        reason: "demand-recovery",
        subject: DEMAND_A,
      },
    ],
  );
});

test("status 为一个 Demand 列的动作跟着路由的投影走（open-items H15）：一个目标搁置、另一个能动时列能动的那个前沿与它的工具", () => {
  // status 的 `nextActionInput` 与 `demandView` 都把 `deriveNextProjection(route)` 的前沿、责任方与工具原样放进来。
  const next = deriveNextProjection({
    disposition: "work-available",
    frontiers: [
      { kind: "implementation-review-blocked", target: { targetTaskId: "target-task_a" } },
      { kind: "implementation-delivery-planning", target: { targetTaskId: "target-task_b" } },
    ],
    blockers: [{ kind: "external-condition", targetTaskId: "target-task_a" }],
    demandId: DEMAND_A,
    observedEventStream: { streamRevision: 3 },
  });
  deepEqual(
    deriveNextActions(
      nextInput({
        demands: [
          {
            demandId: DEMAND_A,
            placement: "primary",
            disposition: "work-available",
            frontier: next.frontier,
            owner: next.owner,
            suggestedTool: next.suggestedTool,
          },
        ],
      }),
    ).map((action) => [action.owner, action.tool, action.reason, action.subject]),
    [["controller", "wakeflow_prepare_delivery", "implementation-delivery-planning", DEMAND_A]],
  );
});

test("deriveNextActions：持有孤儿认领的窗口各出一条认领恢复（按 windowId，R25），排在 Demand 恢复之后、未登记窗口之前；责任方与工具取自 next 表；没有孤儿时不出现", () => {
  const actions = deriveNextActions(
    nextInput({
      maintenance: true,
      recoveries: [{ demandId: DEMAND_A, tool: "wakeflow_continue_demand" }],
      orphanClaimWindows: [WINDOW_C, WINDOW_B, WINDOW_C],
      unregisteredWindows: [
        { windowId: WINDOW_A, podId: POD_MAIN, placement: "primary", podActive: true },
      ],
      demands: [
        {
          demandId: DEMAND_B,
          placement: "primary",
          disposition: "work-available",
          frontier: "implementation-delivery-planning",
          owner: "controller",
          suggestedTool: "wakeflow_prepare_delivery",
        },
      ],
    }),
  );
  deepEqual(
    actions.map((action) => [action.owner, action.tool, action.reason, action.subject]),
    [
      ["controller", "wakeflow_maintain_workspace", "workspace-maintenance", null],
      ["controller", "wakeflow_continue_demand", "demand-recovery", DEMAND_A],
      ["controller", "wakeflow_register_window_binding", "work-claim-recovery", WINDOW_B],
      ["controller", "wakeflow_register_window_binding", "work-claim-recovery", WINDOW_C],
      ["controller", "wakeflow_register_window_binding", "pod-window-registration", WINDOW_A],
      ["controller", "wakeflow_prepare_delivery", "implementation-delivery-planning", DEMAND_B],
    ],
  );
  deepEqual(NEXT_FRONTIER_TABLE[WORK_CLAIM_RECOVERY], {
    owner: "controller",
    tool: "wakeflow_register_window_binding",
  });
  // 只有孤儿认领时它就是下一步，不退回"去写需求"。
  equal(
    nextFromActions(deriveNextActions(nextInput({ orphanClaimWindows: [WINDOW_A] }))).frontier,
    WORK_CLAIM_RECOVERY,
  );
  equal(
    deriveNextActions(nextInput({ orphanClaimWindows: [] })).some(
      (action) => action.reason === WORK_CLAIM_RECOVERY,
    ),
    false,
  );
});

test("status 自己的原因都是 next 表的行（S7）：逐窗口与空闲原因的责任方与工具取自表，输出与表一致；表里有这几行，权限模式不是一个原因（使用者 2026-12-01）", () => {
  for (const [reason, owner, tool] of [
    [STALE_WINDOW_RESUME, "controller", null],
    [STALE_WINDOW_RELAUNCH, "controller", "wakeflow_register_window_binding"],
    [IDLE_REQUIREMENT_AUTHORING, "user", null],
  ] as const) {
    deepEqual(NEXT_FRONTIER_TABLE[reason], { owner, tool }, reason);
  }
  equal(Object.hasOwn(NEXT_FRONTIER_TABLE, "permission-mode-mismatch"), false);
  const actions = deriveNextActions(
    nextInput({
      windowRoutes: [staleRoute(WINDOW_A, true), staleRoute(WINDOW_B, false)],
    }),
  );
  const fromTable = (reason: keyof typeof NEXT_FRONTIER_TABLE, subject: string | null) => ({
    ...NEXT_FRONTIER_TABLE[reason],
    reason,
    subject,
  });
  deepEqual(
    actions.map((action) => ({ ...action })),
    [
      fromTable("window-artifact-stale", null),
      fromTable(STALE_WINDOW_RESUME, WINDOW_A),
      fromTable(STALE_WINDOW_RELAUNCH, WINDOW_B),
    ],
  );
  deepEqual(
    deriveNextActions(nextInput()).map((action) => ({ ...action })),
    [fromTable(IDLE_REQUIREMENT_AUTHORING, null)],
  );
  // 有意偏离表的两处照旧：制品过期的换代者按宿主画像，恢复的工具随记录的种类。
  deepEqual(
    deriveNextActions(
      nextInput({
        artifactServerOutdated: true,
        artifactServerRefreshOwner: "controller",
        artifactServerSupersededBy: "1.4.9",
        recoveries: [{ demandId: DEMAND_A, tool: "wakeflow_cancel_demand" }],
      }),
    ).map((action) => [action.owner, action.tool, action.reason, action.subject]),
    [
      ["controller", null, "runtime-artifact-outdated", "1.4.9"],
      ["controller", "wakeflow_cancel_demand", "demand-recovery", DEMAND_A],
    ],
  );
});

test("verifyNext：有 Demand 停在被打断的事务上时，排在制品之后、窗口与维护之前指向它的 recover，标识放在 blockers 里；门全过时不指向", () => {
  const failing = (name: string, code: string | null): VerifyGate => ({
    name,
    owner: "demand-stream",
    status: "fail",
    code,
    evidence: [],
  });
  const recoveries: readonly DemandRecoveryAction[] = [
    { demandId: DEMAND_A, tool: "wakeflow_complete_demand" },
    { demandId: DEMAND_B, tool: "wakeflow_maintain_workspace" },
  ];
  deepEqual(
    verifyNext([failing("append-candidates-clear", `journal:${DEMAND_A}`)], "user", recoveries),
    {
      frontier: "demand-recovery",
      owner: "controller",
      suggestedTool: "wakeflow_complete_demand",
      blockers: [
        "append-candidates-clear:fail",
        `demand-recovery:${DEMAND_A}`,
        `demand-recovery:${DEMAND_B}`,
      ],
    },
  );
  // 先于过期窗口与维护。
  equal(
    verifyNext(
      [failing("runtime-artifact", "windows-stale:2"), failing("demand-root-audit", DEMAND_A)],
      "controller",
      recoveries,
    ).frontier,
    "demand-recovery",
  );
  // 本进程过期仍然最先：换不了代的服务进程做不了恢复。
  equal(
    verifyNext([failing("runtime-artifact", "server-outdated")], "user", recoveries).frontier,
    "runtime-artifact-outdated",
  );
  equal(verifyNext([], "user", recoveries).frontier, null);
});

test("verifyNext：work-claims 因孤儿认领不通过时指向登记工具的认领恢复（R25）；码截断的尾巴不妨碍；读不出的认领归使用者、门不可用没有出路，都不再指向维护（1.4.12 E2a）；制品与恢复仍在前", () => {
  const claims = (status: VerifyGate["status"], code: string | null): VerifyGate => ({
    name: "work-claims",
    owner: "work-claims",
    status,
    code,
    evidence: [],
  });
  const orphans = claims("fail", `orphan:${WINDOW_A},orphan:${WINDOW_B}`);
  deepEqual(verifyNext([orphans], "user"), {
    frontier: "work-claim-recovery",
    owner: "controller",
    suggestedTool: "wakeflow_register_window_binding",
    blockers: ["work-claims:fail"],
  });
  // 真实的门从事实算出同一个码：healthy 事实里把认领标成孤儿，只有这一门不通过。
  const fromFacts = deriveWorkspaceGates(
    healthyFacts({ claims: [{ windowId: WINDOW_A, orphan: true }] }),
  );
  equal(verifyNext(fromFacts, "user").frontier, "work-claim-recovery");
  // 五个以上的孤儿让码截断成 `…,more-<n>`：看得见的都是孤儿就照样指向恢复。
  const many = Array.from(
    { length: 8 },
    (_, index) => `window_${String(index).padStart(8, "0")}-0000-4000-8000-000000000000`,
  );
  const truncated = deriveWorkspaceGates(
    healthyFacts({ claims: many.map((windowId) => ({ windowId, orphan: true })) }),
  );
  equal(gateOf(truncated, "work-claims").code?.includes(",more-"), true);
  equal(verifyNext(truncated, "user").frontier, "work-claim-recovery");
  // 1.4.12 批 E2a（L12 D1、D3）：维护只在 reconcile 修得了时被点名，它不碰工作认领。孤儿照样放掉，读不出的认领
  // 归使用者（门的 repair 说），门不可用是没查成——没有前沿、没有责任方。
  equal(
    verifyNext([claims("fail", `orphan:${WINDOW_A},unreadable:1`)], "user").frontier,
    "work-claim-recovery",
  );
  for (const [gate, owner] of [
    [claims("fail", "unreadable:1"), "user"],
    [claims("fail", null), "user"],
    [claims("unavailable", "demands:unavailable"), "none"],
  ] as const) {
    deepEqual(
      [verifyNext([gate], "user").frontier, verifyNext([gate], "user").owner],
      [null, owner],
      String(gate.code),
    );
  }
  // 还有一道没查成的门不挡别的门的出路。
  const other: VerifyGate = {
    name: "config-authority",
    owner: "config",
    status: "unavailable",
    code: null,
    evidence: [],
  };
  equal(verifyNext([orphans, other], "user").frontier, "work-claim-recovery");
  // 更早的分支不变：制品过期与 Demand 恢复仍在前。
  const outdated: VerifyGate = {
    name: "runtime-artifact",
    owner: "runtime",
    status: "fail",
    code: "server-outdated",
    evidence: [],
  };
  equal(verifyNext([orphans, outdated], "user").frontier, "runtime-artifact-outdated");
  equal(
    verifyNext([orphans], "user", [{ demandId: DEMAND_A, tool: "wakeflow_complete_demand" }])
      .frontier,
    "demand-recovery",
  );
});

test("verifyNext：blockers 不超过结果 Schema 的 64 条；门的条目在前，suggestedTool 对着的那个 Demand 总在里面", () => {
  const gate: VerifyGate = {
    name: "append-candidates-clear",
    owner: "demand-stream",
    status: "fail",
    code: null,
    evidence: [],
  };
  const recoveries = Array.from(
    { length: 70 },
    (_, index): DemandRecoveryAction => ({
      demandId: `demand_${String(index).padStart(8, "0")}-0000-4000-8000-000000000000`,
      tool: index === 0 ? "wakeflow_cancel_demand" : "wakeflow_complete_demand",
    }),
  );
  const next = verifyNext([gate], "user", recoveries);
  equal(next.suggestedTool, "wakeflow_cancel_demand");
  equal(next.blockers.length, 64);
  equal(next.blockers[0], "append-candidates-clear:fail");
  equal(next.blockers[1], `demand-recovery:${recoveries[0]?.demandId}`);
});

test("deriveNextActions：空闲工作区的下一步是用户在 Design 窗口起草需求（§13.188 I1），任何别的动作在场时不出现", () => {
  deepEqual(deriveNextActions(nextInput()), [
    { owner: "user", tool: null, reason: IDLE_REQUIREMENT_AUTHORING, subject: null },
  ]);
  const busy = deriveNextActions(
    nextInput({
      pendingPackages: [{ requirementId: "requirement_00000000-0000-4000-8000-000000000001" }],
    }),
  );
  equal(
    busy.some((action) => action.reason === IDLE_REQUIREMENT_AUTHORING),
    false,
  );
  equal(busy[0]?.reason, "requirement-claim");
});

test("deriveNextActions：pending 的 supplement 包不认领（Q7 裁决）——父需求已由某个 Demand 完成时指向续接，还没有时没有可做的一步；普通的包照常认领；次序是交来的看板顺序", () => {
  const plain = "requirement_00000000-0000-4000-8000-000000000001";
  const attachable = "requirement_00000000-0000-4000-8000-000000000002";
  const waiting = "requirement_00000000-0000-4000-8000-000000000003";
  deepEqual(
    deriveNextActions(
      nextInput({
        pendingPackages: [
          { requirementId: waiting, attachToDemandId: null },
          {
            requirementId: attachable,
            attachToDemandId: "demand_00000000-0000-4000-8000-000000000009",
          },
          { requirementId: plain },
        ],
      }),
    ),
    [
      {
        owner: "controller",
        tool: "wakeflow_continue_demand",
        reason: "supplement-attach",
        subject: attachable,
      },
      {
        owner: "controller",
        tool: "wakeflow_create_demand",
        reason: "requirement-claim",
        subject: plain,
      },
    ],
  );
  // 父需求撤回了的 supplement 包归 Design（H37），从不被点名认领或并入；没有 pod 能认领时普通的包不列认领，
  // 不知道时（null，pod 或 Demand 读不出）照旧列出（L12 D5）。
  deepEqual(
    deriveNextActions(
      nextInput({
        claimablePodIds: [],
        pendingPackages: [
          { requirementId: waiting, attachToDemandId: null, stranded: true },
          { requirementId: plain },
        ],
      }),
    ).map((action) => [action.owner, action.tool, action.reason, action.subject]),
    [["user", "wakeflow_publish_requirement", "supplement-stranded", waiting]],
  );
  for (const claimablePodIds of [null, ["pod-main"]]) {
    deepEqual(
      deriveNextActions(
        nextInput({ claimablePodIds, pendingPackages: [{ requirementId: plain }] }),
      ).map((action) => action.reason),
      ["requirement-claim"],
    );
  }
  // 只有一个还在等父需求完成的 supplement 包：工作区仍算空闲，下一步是用户去写需求。
  deepEqual(
    deriveNextActions(
      nextInput({ pendingPackages: [{ requirementId: waiting, attachToDemandId: null }] }),
    ),
    [{ owner: "user", tool: null, reason: IDLE_REQUIREMENT_AUTHORING, subject: null }],
  );
});

test("deriveNextActions：同一动作去重，总数上限 64", () => {
  const duplicated = deriveNextActions(
    nextInput({
      pendingPackages: [
        { requirementId: "requirement_11111111-1111-4111-8111-111111111111" },
        { requirementId: "requirement_11111111-1111-4111-8111-111111111111" },
      ],
    }),
  );
  equal(duplicated.length, 1);
  const packages = Array.from({ length: 70 }, (_, index) => ({
    requirementId: `requirement_${index.toString(16).padStart(8, "0")}-0000-4000-8000-000000000000`,
  }));
  const capped = deriveNextActions(nextInput({ maintenance: true, pendingPackages: packages }));
  equal(capped.length, 64);
  equal(capped[0]?.reason, "workspace-maintenance");
  equal(capped[63]?.subject, packages[62]?.requirementId);
});

test("deriveWorkspaceGates：健康事实十六门全 pass、按名字排序；汇总 ok 且 next 无前沿", () => {
  const gates = deriveWorkspaceGates(healthyFacts());
  deepEqual(
    gates.map((gate) => gate.name),
    GATE_NAMES,
  );
  deepEqual(
    gates.map((gate) => gate.status),
    GATE_NAMES.map(() => "pass"),
  );
  equal(gateOf(gates, "host-settings-assets").code, "not-applicable");
  equal(gateOf(gates, "window-identity").code, null);
  deepEqual(gateOf(gates, "config-authority").evidence, [
    { ref: WAKEFLOW_CONFIG_FILE_REF, digest: digest("config") },
  ]);
  deepEqual(
    gateOf(gates, "active-projection").evidence.map((entry) => entry.ref),
    [WAKEFLOW_ACTIVE_WORKSPACE_INDEX_REF, WAKEFLOW_ACTIVE_WORKSPACE_STATUS_REF],
  );
  deepEqual(summarizeGates(gates), { ok: true, summary: { pass: 16, fail: 0, unavailable: 0 } });
  deepEqual(verifyNext(gates, "user"), {
    frontier: null,
    owner: "none",
    suggestedTool: null,
    blockers: [],
  });
});

test("deriveWorkspaceGates：每门从事实得出 fail 与 unavailable 并带出原因码", () => {
  deepEqual(verdictOf(healthyFacts({ configRecheck: "changed" }), "config-authority"), [
    "fail",
    "changed",
  ]);
  deepEqual(verdictOf(healthyFacts({ configRecheck: "unavailable" }), "config-authority"), [
    "unavailable",
    "unavailable",
  ]);

  // local-layout：静态资源矩阵的对账预览 ready 且无步骤（§13.94 D3）。
  deepEqual(
    verdictOf(
      healthyFacts({
        local: {
          status: "blocked",
          codes: ["gitignore-git", "step:recompose-program-instruction"],
        },
      }),
      "local-layout",
    ),
    ["fail", "local:blocked,gitignore-git,step:recompose-program-instruction"],
  );
  deepEqual(
    verdictOf(healthyFacts({ local: { status: "unavailable", codes: [] } }), "local-layout"),
    ["unavailable", "local:unavailable"],
  );
  deepEqual(verdictOf(healthyFacts({ layout: "absent" }), "local-layout"), [
    "fail",
    "active:absent",
  ]);
  deepEqual(verdictOf(healthyFacts({ layout: "unavailable" }), "local-layout"), [
    "unavailable",
    "active:unavailable",
  ]);
  // 被打断的维护 apply（§13.129）：预览的核心布局检查把它报成 maintenance-protocol-<状态> 阻塞码。
  deepEqual(
    verdictOf(
      healthyFacts({
        local: { status: "blocked", codes: ["maintenance-protocol-recovery-required"] },
      }),
      "local-layout",
    ),
    ["fail", "local:blocked,maintenance-protocol-recovery-required"],
  );

  deepEqual(verdictOf(healthyFacts({ ledger: "stale" }), "ledger-layout"), ["fail", "stale"]);
  deepEqual(verdictOf(healthyFacts({ ledger: "unavailable" }), "ledger-layout"), [
    "unavailable",
    "unavailable",
  ]);

  deepEqual(
    verdictOf(
      healthyFacts({
        board: {
          status: "observed",
          skipped: 1,
          indexCurrent: false,
          claimedWithoutRoot: [DEMAND_B],
        },
      }),
      "board-consistency",
    ),
    ["fail", `skipped:1,index-stale,claimed-without-root:${DEMAND_B}`],
  );
  deepEqual(
    verdictOf(
      healthyFacts({
        board: { status: "unavailable", skipped: 0, indexCurrent: null, claimedWithoutRoot: [] },
      }),
      "board-consistency",
    ),
    ["unavailable", "unavailable"],
  );

  const failingDemand = healthyFacts({
    demands: [
      {
        demandId: DEMAND_A,
        status: "observed",
        audit: "fail",
        evidence: "fail",
        writer: OBSERVED_WRITER,
      },
      {
        demandId: DEMAND_B,
        status: "unavailable",
        audit: "unavailable",
        evidence: "unavailable",
        writer: { status: "unavailable", newestVersion: null },
      },
    ],
    pendingJournals: ["demand_cccccccc-cccc-4ccc-8ccc-cccccccccccc"],
  });
  deepEqual(verdictOf(failingDemand, "demand-root-audit"), ["fail", `${DEMAND_A},${DEMAND_B}`]);
  // 未通过的 Demand 全部列出：fail 与 unavailable 都不是 pass，状态取最坏的 fail。
  deepEqual(verdictOf(failingDemand, "evidence-integrity"), ["fail", `${DEMAND_A},${DEMAND_B}`]);
  deepEqual(verdictOf(failingDemand, "append-candidates-clear"), [
    "fail",
    "journal:demand_cccccccc-cccc-4ccc-8ccc-cccccccccccc",
  ]);
  // 日志目录读不出：门 unavailable 而不是 pass（读失败不能变成通过）。
  deepEqual(verdictOf(healthyFacts({ pendingJournals: null }), "append-candidates-clear"), [
    "unavailable",
    "journals:unreadable",
  ]);
  // 日志被删掉而恢复还没做的 Demand、日志目录里外来的条目（B21）：同一道门报出，外来的只给条数。
  deepEqual(
    verdictOf(
      healthyFacts({ lifecycleWithoutJournal: [DEMAND_A], foreignJournals: 2 }),
      "append-candidates-clear",
    ),
    ["fail", `lifecycle:${DEMAND_A},journals:foreign-2`],
  );
  deepEqual(
    verdictOf(
      healthyFacts({
        demands: [
          {
            demandId: DEMAND_B,
            status: "unavailable",
            audit: "unavailable",
            evidence: "unavailable",
            writer: { status: "unavailable", newestVersion: null },
          },
        ],
      }),
      "demand-root-audit",
    ),
    ["unavailable", DEMAND_B],
  );

  deepEqual(
    verdictOf(
      healthyFacts({ claims: [{ windowId: WINDOW_A, orphan: true }], claimsUnreadable: 1 }),
      "work-claims",
    ),
    ["fail", `orphan:${WINDOW_A},unreadable:1`],
  );

  deepEqual(
    verdictOf(
      healthyFacts({
        hooks: [
          {
            hostId: "codex",
            current: true,
            status: "observed",
            directory: "private",
            records: 3,
            skipped: 1,
            writeFailures: 0,
          },
          {
            hostId: "claude-code",
            current: false,
            status: "observed",
            directory: "mode",
            records: 0,
            skipped: 0,
            writeFailures: 0,
          },
        ],
      }),
      "host-hook-channel",
    ),
    ["fail", "codex:skipped-1,claude-code:mode"],
  );
  deepEqual(
    verdictOf(
      healthyFacts({
        hooks: [
          {
            hostId: "codex",
            current: true,
            status: "unavailable",
            directory: "absent",
            records: 0,
            skipped: 0,
            writeFailures: 0,
          },
        ],
      }),
      "host-hook-channel",
    ),
    ["unavailable", "codex:unavailable"],
  );

  // §13.166 G8：观察器写失败的事故记录只作信息报出，门仍 pass。
  deepEqual(
    verdictOf(
      healthyFacts({
        hooks: [
          {
            hostId: "codex",
            current: true,
            status: "observed",
            directory: "private",
            records: 3,
            skipped: 0,
            writeFailures: 2,
          },
        ],
      }),
      "host-hook-channel",
    ),
    ["pass", "codex:write-failures-2"],
  );
  // open-items G8：带最近一次的时间（分钟精度，UTC，压成门记号允许的字符）。
  deepEqual(
    verdictOf(
      healthyFacts({
        hooks: [
          {
            hostId: "codex",
            current: true,
            status: "observed",
            directory: "private",
            records: 3,
            skipped: 0,
            writeFailures: 2,
            latestWriteFailureAt: "2026-10-28T02:00:27.568Z",
          },
        ],
      }),
      "host-hook-channel",
    ),
    ["pass", "codex:write-failures-2:last-20261028T0200Z"],
  );

  // §13.97 D10：当前宿主的目录缺席或零记录不是损坏（pass），但 code 报出，让"hook 从未触发"
  // 在 verify 里可见；同伴宿主的缺席与零记录保持沉默（它的记录由另一份制品写）。
  deepEqual(
    verdictOf(
      healthyFacts({
        hooks: [
          {
            hostId: "codex",
            current: true,
            status: "observed",
            directory: "absent",
            records: 0,
            skipped: 0,
            writeFailures: 0,
          },
          {
            hostId: "claude-code",
            current: false,
            status: "observed",
            directory: "absent",
            records: 0,
            skipped: 0,
            writeFailures: 0,
          },
        ],
      }),
      "host-hook-channel",
    ),
    ["pass", "codex:absent"],
  );
  deepEqual(
    verdictOf(
      healthyFacts({
        hooks: [
          {
            hostId: "codex",
            current: false,
            status: "observed",
            directory: "private",
            records: 0,
            skipped: 0,
            writeFailures: 0,
          },
          {
            hostId: "claude-code",
            current: true,
            status: "observed",
            directory: "private",
            records: 0,
            skipped: 0,
            writeFailures: 0,
          },
        ],
      }),
      "host-hook-channel",
    ),
    ["pass", "claude-code:records-0"],
  );
  deepEqual(
    verdictOf(
      healthyFacts({
        hooks: [
          {
            hostId: "codex",
            current: true,
            status: "observed",
            directory: "private",
            records: 1,
            skipped: 0,
            writeFailures: 0,
          },
          {
            hostId: "claude-code",
            current: false,
            status: "observed",
            directory: "private",
            records: 0,
            skipped: 0,
            writeFailures: 0,
          },
        ],
      }),
      "host-hook-channel",
    ),
    ["pass", null],
  );
  // 损坏码优先于提示码：当前宿主模式不对或有读不出的记录时不再报 absent / records-0。
  deepEqual(
    verdictOf(
      healthyFacts({
        hooks: [
          {
            hostId: "codex",
            current: true,
            status: "observed",
            directory: "mode",
            records: 0,
            skipped: 0,
            writeFailures: 0,
          },
        ],
      }),
      "host-hook-channel",
    ),
    ["fail", "codex:mode"],
  );
  deepEqual(
    verdictOf(
      healthyFacts({
        hooks: [
          {
            hostId: "codex",
            current: true,
            status: "observed",
            directory: "private",
            records: 0,
            skipped: 2,
            writeFailures: 0,
          },
        ],
      }),
      "host-hook-channel",
    ),
    ["fail", "codex:skipped-2"],
  );

  // 未登记不是损坏：pass 并在 code 报计数；未观察才 unavailable。
  deepEqual(
    verdictOf(
      healthyFacts({
        windows: [
          { windowId: WINDOW_A, identity: "registered" },
          { windowId: WINDOW_B, identity: "unregistered" },
        ],
      }),
      "window-identity",
    ),
    ["pass", "unregistered:1"],
  );
  deepEqual(
    verdictOf(
      healthyFacts({ windows: [{ windowId: WINDOW_A, identity: "unobserved" }] }),
      "window-identity",
    ),
    ["unavailable", "unobserved:1"],
  );
  // ADR-0020（F4）：旧插件留下的内容只在 local-layout 门上点名，门仍然通过。
  deepEqual(
    verdictOf(healthyFacts({ legacyResidue: { status: "observed", items: 3 } }), "local-layout"),
    ["pass", "legacy-residue:3"],
  );
  deepEqual(
    verdictOf(healthyFacts({ legacyResidue: { status: "unavailable", items: 0 } }), "local-layout"),
    ["pass", null],
  );

  deepEqual(
    verdictOf(
      healthyFacts({
        assets: [
          { hostId: "codex", status: "not-applicable", settings: "not-applicable" },
          { hostId: "claude-code", status: "drift", settings: "current" },
        ],
      }),
      "host-settings-assets",
    ),
    ["fail", "claude-code:drift"],
  );
  // 伴随资产（tmux 助手）出问题时 code 带文件名，让人分得清是哪一份（§13.117 D4）。
  deepEqual(
    verdictOf(
      healthyFacts({
        assets: [
          { hostId: "claude-code", status: "missing", settings: "current", companion: "tmux.mjs" },
        ],
      }),
      "host-settings-assets",
    ),
    ["fail", "claude-code:tmux.mjs:missing"],
  );
  deepEqual(
    verdictOf(
      healthyFacts({
        assets: [{ hostId: "claude-code", status: "unavailable", settings: "current" }],
      }),
      "host-settings-assets",
    ),
    ["unavailable", "claude-code:unavailable"],
  );
  // 本地设置条目各一票：缺文件与条目不等为 fail，不是 JSON 对象为 unavailable（§13.94 D6）。
  deepEqual(
    verdictOf(
      healthyFacts({ assets: [{ hostId: "claude-code", status: "current", settings: "missing" }] }),
      "host-settings-assets",
    ),
    ["fail", "claude-code:settings-missing"],
  );
  deepEqual(
    verdictOf(
      healthyFacts({ assets: [{ hostId: "claude-code", status: "drift", settings: "drift" }] }),
      "host-settings-assets",
    ),
    ["fail", "claude-code:drift,claude-code:settings-drift"],
  );
  deepEqual(
    verdictOf(
      healthyFacts({
        assets: [{ hostId: "claude-code", status: "current", settings: "unreadable" }],
      }),
      "host-settings-assets",
    ),
    ["unavailable", "claude-code:settings-unreadable"],
  );
  // 用户自己的状态行通过，但 code 点名（复审 T31）。
  deepEqual(
    verdictOf(
      healthyFacts({ assets: [{ hostId: "claude-code", status: "current", settings: "custom" }] }),
      "host-settings-assets",
    ),
    ["pass", "claude-code:settings-custom"],
  );
  // 没有状态栏的传输（ADR-0025 D6）：不期望任何设置条目，settings 为 not-applicable 即通过且不点名；
  // 整票由伴随的助手决定，助手出问题时 code 仍带文件名。
  deepEqual(
    verdictOf(
      healthyFacts({
        assets: [{ hostId: "claude-code", status: "current", settings: "not-applicable" }],
      }),
      "host-settings-assets",
    ),
    ["pass", null],
  );
  deepEqual(
    verdictOf(
      healthyFacts({
        assets: [
          {
            hostId: "claude-code",
            status: "drift",
            settings: "not-applicable",
            companion: "desktop.mjs",
          },
        ],
      }),
      "host-settings-assets",
    ),
    ["fail", "claude-code:desktop.mjs:drift"],
  );
});

test("pod-execution-location：ready 的 worktree pod 缺回执或检出即 fail；creating 只报 pending-registration 且不失败；closing 的 pod 检出仍在只报 disposal-pending；primary 仓库根未观察为 unavailable、不是主检出为 fail", () => {
  // §13.94 D3 把回执要求限定在 ready：creating 的 pod 还没登记窗口，回执缺席是过渡态，
  // 只有窗口登记能解决，不该把 verify 的 next 指向工作区维护。
  const creating = healthyFacts({
    pods: [
      { podId: POD_MAIN, placement: "primary", lifecycle: "open", state: "ready", worktrees: [] },
      {
        podId: POD_FEATURE,
        placement: "worktree",
        lifecycle: "open",
        state: "creating",
        worktrees: [{ repositoryId: REPOSITORY, receipt: "absent" }],
      },
    ],
  });
  deepEqual(verdictOf(creating, "pod-execution-location"), [
    "pass",
    `${POD_FEATURE}:${REPOSITORY}:pending-registration`,
  ]);
  const openMissing = healthyFacts({
    pods: [
      { podId: POD_MAIN, placement: "primary", lifecycle: "open", state: "ready", worktrees: [] },
      {
        podId: POD_FEATURE,
        placement: "worktree",
        lifecycle: "open",
        state: "ready",
        worktrees: [{ repositoryId: REPOSITORY, receipt: "absent" }],
      },
    ],
  });
  deepEqual(verdictOf(openMissing, "pod-execution-location"), [
    "fail",
    `${POD_FEATURE}:${REPOSITORY}:absent`,
  ]);
  const openLost = healthyFacts({
    pods: [
      {
        podId: POD_FEATURE,
        placement: "worktree",
        lifecycle: "open",
        state: "ready",
        worktrees: [{ repositoryId: REPOSITORY, receipt: "checkout-missing" }],
      },
    ],
  });
  deepEqual(verdictOf(openLost, "pod-execution-location"), [
    "fail",
    `${POD_FEATURE}:${REPOSITORY}:checkout-missing`,
  ]);
  const closingPresent = healthyFacts({
    pods: [
      {
        podId: POD_FEATURE,
        placement: "worktree",
        lifecycle: "closing",
        state: "closing",
        worktrees: [{ repositoryId: REPOSITORY, receipt: "present" }],
      },
    ],
  });
  deepEqual(verdictOf(closingPresent, "pod-execution-location"), [
    "pass",
    `${POD_FEATURE}:${REPOSITORY}:disposal-pending`,
  ]);
  deepEqual(verdictOf(healthyFacts({ primaryCheckouts: null }), "pod-execution-location"), [
    "unavailable",
    null,
  ]);
  deepEqual(verdictOf(healthyFacts({ primaryCheckouts: false }), "pod-execution-location"), [
    "fail",
    `${POD_MAIN}:main-checkout`,
  ]);
  const unobserved = healthyFacts({
    pods: [
      {
        podId: POD_MAIN,
        placement: "primary",
        lifecycle: "open",
        state: "unobserved",
        worktrees: [],
      },
    ],
  });
  deepEqual(verdictOf(unobserved, "pod-execution-location"), ["unavailable", null]);
  // 状态读不出的 worktree pod：缺席回执报 pending-registration 并随 unobserved 为 unavailable，
  // 丢失的检出仍是失败。
  const unobservedWorktree = (receipt: "absent" | "checkout-missing") =>
    healthyFacts({
      pods: [
        {
          podId: POD_FEATURE,
          placement: "worktree",
          lifecycle: "open",
          state: "unobserved",
          worktrees: [{ repositoryId: REPOSITORY, receipt }],
        },
      ],
    });
  deepEqual(verdictOf(unobservedWorktree("absent"), "pod-execution-location"), [
    "unavailable",
    `${POD_FEATURE}:${REPOSITORY}:pending-registration`,
  ]);
  deepEqual(verdictOf(unobservedWorktree("checkout-missing"), "pod-execution-location"), [
    "fail",
    `${POD_FEATURE}:${REPOSITORY}:checkout-missing`,
  ]);
});

test("active-projection 门：stale 或 missing 为 fail，手写目标 pass 并报 handwritten（同轮被挡的兄弟计数在 code），其他 unsafe 为 fail，未观察为 unavailable", () => {
  const target = (status: "current" | "missing" | "stale" | "unsafe", reason: string | null) => ({
    resourcePath: WAKEFLOW_ACTIVE_WORKSPACE_INDEX_REF,
    status,
    reason,
    digest: status === "missing" ? null : digest(status),
  });
  const withTargets = (...targets: readonly ReturnType<typeof target>[]) =>
    healthyFacts({ projection: { status: "observed", targets } });
  deepEqual(
    verdictOf(withTargets(target("stale", null), target("missing", null)), "active-projection"),
    ["fail", "stale,missing"],
  );
  deepEqual(verdictOf(withTargets(target("unsafe", "handwritten")), "active-projection"), [
    "pass",
    "handwritten",
  ]);
  deepEqual(
    verdictOf(
      withTargets(target("unsafe", "handwritten"), target("stale", null)),
      "active-projection",
    ),
    ["pass", "handwritten,blocked:1"],
  );
  deepEqual(verdictOf(withTargets(target("unsafe", "symlink")), "active-projection"), [
    "fail",
    "unsafe-symlink",
  ]);
  deepEqual(
    verdictOf(
      healthyFacts({ projection: { status: "unavailable", targets: [] } }),
      "active-projection",
    ),
    ["unavailable", "unavailable"],
  );
  equal(
    gateOf(deriveWorkspaceGates(withTargets(target("missing", null))), "active-projection").evidence
      .length,
    0,
  );
});

test("summarizeGates：至少一门且全部 pass 才 ok；unavailable 分开计数；verifyNext 列出未通过的门并按各门的出路挑一步；projectionFreshness 取最坏目标", () => {
  deepEqual(summarizeGates([]), { ok: false, summary: { pass: 0, fail: 0, unavailable: 0 } });
  deepEqual(summarizeGates([{ status: "pass" }, { status: "unavailable" }, { status: "fail" }]), {
    ok: false,
    summary: { pass: 1, fail: 1, unavailable: 1 },
  });
  const gates = deriveWorkspaceGates(
    healthyFacts({ configRecheck: "changed", ledger: "unavailable" }),
  );
  deepEqual(summarizeGates(gates), { ok: false, summary: { pass: 14, fail: 1, unavailable: 1 } });
  // 1.4.12 批 E2a（L12 D3）：配置在读的时候变了，出路是 Controller 再读一次，维护修不了它。
  deepEqual(verifyNext(gates, "user"), {
    frontier: null,
    owner: "controller",
    suggestedTool: null,
    blockers: ["config-authority:fail", "ledger-layout:unavailable"],
  });
  const artifactGate = (code: string): Readonly<VerifyGate> => ({
    name: "runtime-artifact",
    owner: "runtime",
    status: "fail",
    code,
    evidence: [],
  });
  deepEqual(
    verifyNext([...gates, artifactGate("server-outdated,window-runtime-unverified:1")], "user"),
    {
      frontier: "runtime-artifact-outdated",
      owner: "user",
      suggestedTool: null,
      blockers: ["config-authority:fail", "ledger-layout:unavailable", "runtime-artifact:fail"],
    },
  );
  // C17：换代者按宿主画像——Claude Code 的 Controller 就地重启自己的窗口。
  equal(verifyNext([...gates, artifactGate("server-outdated")], "controller").owner, "controller");
  deepEqual(verifyNext([artifactGate("windows-stale:2,window-runtime-unverified:1")], "user"), {
    frontier: "window-artifact-stale",
    owner: "controller",
    suggestedTool: null,
    blockers: ["runtime-artifact:fail"],
  });

  equal(projectionFreshness(null), "unavailable");
  equal(projectionFreshness([]), "current");
  equal(projectionFreshness([{ status: "current" }, { status: "stale" }]), "stale");
  equal(projectionFreshness([{ status: "stale" }, { status: "missing" }]), "missing");
  equal(projectionFreshness([{ status: "missing" }, { status: "unsafe" }]), "unsafe");
});

/** wire 的 `code` 模式取自生成的 verify Schema，测试与 Schema 不各写一份。 */
function schemaCodePattern(): RegExp {
  const defs = WAKEFLOW_VERIFY_RESULT_SCHEMA.$defs;
  const code = (defs as Readonly<Record<string, unknown>>).code;
  const pattern = (code as Readonly<Record<string, unknown>>).pattern;
  if (typeof pattern !== "string") throw new Error("verify Schema lacks $defs.code.pattern");
  return new RegExp(pattern, "u");
}

const CODE_PATTERN = schemaCodePattern();

function longDemandIds(count: number): readonly string[] {
  return Array.from(
    { length: count },
    (_unused, index) => `demand_${index.toString(16).padStart(8, "0")}-aaaa-4aaa-8aaa-aaaaaaaaaaaa`,
  );
}

test("code 截断：收尾串仍在 wire 的 code 字符集内，整串不超过 256，一条都放不下时也能自己起头", () => {
  const [status, code] = verdictOf(
    healthyFacts({
      board: {
        status: "observed",
        skipped: 0,
        indexCurrent: true,
        claimedWithoutRoot: longDemandIds(6),
      },
    }),
    "board-consistency",
  );
  equal(status, "fail");
  if (code === null) throw new Error("board-consistency lost its code");
  equal(code.length <= 256, true, `code is ${code.length} characters long`);
  equal(CODE_PATTERN.test(code), true, `code ${code} is outside the wire pattern`);
  equal(code.endsWith(",more-3"), true, code);

  // 第一条就放不下：收尾串独占整个 code，首字符仍须是字母数字。
  const [, only] = verdictOf(
    healthyFacts({
      board: {
        status: "observed",
        skipped: 0,
        indexCurrent: true,
        claimedWithoutRoot: [`demand_${"a".repeat(250)}`],
      },
    }),
    "board-consistency",
  );
  equal(only, "more-1");
  if (only === null) throw new Error("board-consistency lost its code");
  equal(CODE_PATTERN.test(only), true, `code ${only} is outside the wire pattern`);
});

test("active-projection 门的证据只收两份工作区页：每 Demand 两份投影页不进证据，33 个活动 Demand 也不越过 wire 的 64 条上限", () => {
  const workspacePages = [
    {
      resourcePath: WAKEFLOW_ACTIVE_WORKSPACE_INDEX_REF,
      status: "current" as const,
      reason: null,
      digest: digest("index"),
    },
    {
      resourcePath: WAKEFLOW_ACTIVE_WORKSPACE_STATUS_REF,
      status: "current" as const,
      reason: null,
      digest: digest("status"),
    },
  ];
  const demandPages = longDemandIds(33).flatMap((demandId) =>
    ["index.md", "developer-progress.md"].map((name) => ({
      resourcePath: parsePortableResourcePath(
        `.wakeflow-active/current/${demandId}/${name}`,
        "$target",
      ),
      status: "current" as const,
      reason: null,
      digest: digest(`${demandId}/${name}`),
    })),
  );
  const gates = deriveWorkspaceGates(
    healthyFacts({
      projection: { status: "observed", targets: [...workspacePages, ...demandPages] },
    }),
  );
  const evidence = gateOf(gates, "active-projection").evidence;
  equal(evidence.length <= 64, true, `evidence has ${evidence.length} entries`);
  deepEqual(
    evidence.map((entry) => entry.ref),
    [WAKEFLOW_ACTIVE_WORKSPACE_INDEX_REF, WAKEFLOW_ACTIVE_WORKSPACE_STATUS_REF],
  );
  deepEqual(
    verdictOf(
      healthyFacts({
        projection: { status: "observed", targets: [...workspacePages, ...demandPages] },
      }),
      "active-projection",
    ),
    ["pass", null],
  );
});

test("域读不出：demands、claims、pods 的空列表不当成事实，依赖它们的门是 unavailable 并带域 issue，需要活动 Demand 集合的交叉检查不做", () => {
  const demandsDown = healthyFacts({
    domains: {
      demands: { status: "unavailable", issue: "demands:not-directory" },
      claims: OBSERVED,
      pods: OBSERVED,
    },
  });
  for (const name of [
    "demand-root-audit",
    "append-candidates-clear",
    "evidence-integrity",
    "board-consistency",
    "work-claims",
  ]) {
    deepEqual(verdictOf(demandsDown, name), ["unavailable", "demands:not-directory"], name);
  }
  equal(summarizeGates(deriveWorkspaceGates(demandsDown)).ok, false);

  const claimsDown = healthyFacts({
    domains: {
      demands: OBSERVED,
      claims: { status: "unavailable", issue: "claims:not-directory" },
      pods: OBSERVED,
    },
    claims: [],
  });
  deepEqual(verdictOf(claimsDown, "work-claims"), ["unavailable", "claims:not-directory"]);

  const podsDown = healthyFacts({
    domains: {
      demands: OBSERVED,
      claims: OBSERVED,
      pods: { status: "unavailable", issue: "pods:not-directory" },
    },
    pods: [],
  });
  deepEqual(verdictOf(podsDown, "pod-execution-location"), ["unavailable", "pods:not-directory"]);

  // issue 缺失时仍给得出一个合法的 code。
  const noIssue = healthyFacts({
    domains: { demands: OBSERVED, claims: OBSERVED, pods: { status: "unavailable", issue: null } },
    pods: [],
  });
  deepEqual(verdictOf(noIssue, "pod-execution-location"), ["unavailable", "pods:unavailable"]);
});

test("status 列表上限：超出上限的条目被确定性截断并报出略去的条数，未超出时原样保留", () => {
  const maximum = STATUS_LIST_MAXIMUMS.unmergedAccepted;
  const overflowing = Array.from({ length: maximum + 1 }, (_unused, index) => index);
  const truncated = capStatusList(overflowing, maximum);
  equal(truncated.entries.length, maximum);
  equal(truncated.omitted, 1);
  equal(truncated.entries[0], 0);
  equal(truncated.entries[maximum - 1], maximum - 1);

  const kept = capStatusList([1, 2, 3], maximum);
  deepEqual([...kept.entries], [1, 2, 3]);
  equal(kept.omitted, 0);
  deepEqual([STATUS_LIST_MAXIMUMS.claims, STATUS_LIST_MAXIMUMS.worktrees], [512, 64]);
});

test("window-runtime-projection：每个宿主的每个窗口投影都与重算一致才 pass；stale / missing / unsafe 逐窗口报出，宿主读不出即 unavailable（G6，§13.111）", () => {
  deepEqual(verdictOf(healthyFacts(), "window-runtime-projection"), ["pass", null]);
  const drifted = healthyFacts({
    windowRuntime: [
      {
        hostId: "codex",
        status: "observed",
        issue: null,
        windows: [
          { windowId: WINDOW_A, status: "stale" },
          { windowId: WINDOW_B, status: "current" },
        ],
      },
      {
        hostId: "claude-code",
        status: "observed",
        issue: null,
        windows: [
          { windowId: WINDOW_A, status: "missing" },
          { windowId: WINDOW_B, status: "unsafe" },
        ],
      },
    ],
  });
  deepEqual(verdictOf(drifted, "window-runtime-projection"), [
    "fail",
    `codex:${WINDOW_A}:stale,claude-code:${WINDOW_A}:missing,claude-code:${WINDOW_B}:unsafe`,
  ]);
  // 一个宿主读不出而另一个宿主有过期窗口：fail 压过 unavailable（同其他门的聚合规则），两者都在 code 里。
  const unavailable = healthyFacts({
    windowRuntime: [
      {
        hostId: "codex",
        status: "observed",
        issue: null,
        windows: [{ windowId: WINDOW_A, status: "stale" }],
      },
      { hostId: "claude-code", status: "unavailable", issue: "runtime-missing", windows: [] },
    ],
  });
  deepEqual(verdictOf(unavailable, "window-runtime-projection"), [
    "fail",
    `codex:${WINDOW_A}:stale,claude-code:runtime-missing`,
  ]);
  deepEqual(
    verdictOf(
      healthyFacts({
        windowRuntime: [
          { hostId: "claude-code", status: "unavailable", issue: "runtime-missing", windows: [] },
        ],
      }),
      "window-runtime-projection",
    ),
    ["unavailable", "claude-code:runtime-missing"],
  );
});

test("runtime-artifact 门（§13.127）：没有 manifest 记 not-applicable 并 pass；磁盘上的 manifest 变了报 server-outdated；窗口实例未关联时 unavailable，不能从 hook 推断 current/stale", () => {
  const same = digest("artifact-a");
  deepEqual(verdictOf(healthyFacts(), "runtime-artifact"), ["pass", "not-applicable"]);
  deepEqual(
    verdictOf(
      healthyFacts({
        runtime: {
          server: server(same, same),
          staleWindows: [],
          refreshPendingWindows: [],
          unverifiedWindows: [],
        },
      }),
      "runtime-artifact",
    ),
    ["pass", null],
  );
  // 由宿主在下一回合自行换代的过期窗口（`runtimeRefresh: host-next-turn`）只作信息：门仍通过。
  deepEqual(
    verdictOf(
      healthyFacts({
        runtime: {
          server: server(same, same),
          staleWindows: [],
          refreshPendingWindows: [
            "window_aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
            "window_bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
          ],
          unverifiedWindows: [],
        },
      }),
      "runtime-artifact",
    ),
    ["pass", "windows-refresh-pending:2"],
  );
  deepEqual(
    verdictOf(
      healthyFacts({
        runtime: {
          server: server(same, digest("artifact-b")),
          staleWindows: [],
          refreshPendingWindows: [],
          unverifiedWindows: [],
        },
      }),
      "runtime-artifact",
    ),
    ["fail", "server-outdated"],
  );
  deepEqual(
    verdictOf(
      healthyFacts({
        runtime: {
          server: server(same, null),
          staleWindows: [],
          refreshPendingWindows: [],
          unverifiedWindows: [
            "window_aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
            "window_bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
          ],
        },
      }),
      "runtime-artifact",
    ),
    ["unavailable", "manifest-unavailable,window-runtime-unverified:2"],
  );
  // §13.161：没有宿主关联证据只是信息（门通过并带计数）；启动记录旧于磁盘制品才是确定的过期。
  deepEqual(
    verdictOf(
      healthyFacts({
        runtime: {
          server: server(same, same),
          staleWindows: [],
          refreshPendingWindows: [],
          unverifiedWindows: ["window_aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"],
        },
      }),
      "runtime-artifact",
    ),
    ["pass", "window-runtime-unverified:1"],
  );
  deepEqual(
    verdictOf(
      healthyFacts({
        runtime: {
          server: server(same, same),
          staleWindows: ["window_aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"],
          refreshPendingWindows: [],
          unverifiedWindows: ["window_bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb"],
        },
      }),
      "runtime-artifact",
    ),
    ["fail", "windows-stale:1,window-runtime-unverified:1"],
  );
  equal(
    deriveNextActions(
      nextInput({
        windowRoutes: [staleRoute(WINDOW_A, true), staleRoute(WINDOW_C, false)],
      }),
    )[0]?.reason,
    "window-artifact-stale",
  );
  deepEqual(
    deriveNextActions(
      nextInput({
        artifactServerOutdated: true,
      }),
    ).map((action) => [action.owner, action.tool, action.reason, action.subject]),
    [["user", null, "runtime-artifact-outdated", null]],
  );
  deepEqual(
    deriveNextActions(
      nextInput({ artifactServerOutdated: true, artifactServerRefreshOwner: "controller" }),
    ).map((action) => [action.owner, action.reason]),
    [["controller", "runtime-artifact-outdated"]],
  );
});

/** 门数的英文数词：描述里的门数必须跟实现走（§13.129：描述曾两轮停在 "thirteen"）。 */
const GATE_COUNT_WORDS: Readonly<Record<number, string>> = Object.freeze({
  13: "thirteen",
  14: "fourteen",
  15: "fifteen",
  16: "sixteen",
  17: "seventeen",
  18: "eighteen",
});

test("verify 的公共描述与门集合同步：门数的数词与每个门的名字都在描述里（§13.129）", () => {
  const gates = deriveWorkspaceGates(healthyFacts());
  const word = GATE_COUNT_WORDS[gates.length];
  equal(typeof word, "string", `no number word for ${gates.length} gates`);
  const description = VERIFY_CONTRACT.description;
  equal(description.includes(`${word} gates`), true, description);
  // 门名是 kebab-case，描述用自然语言：逐门核对其词干都出现（config authority、runtime artifact …）。
  for (const gate of gates) {
    const words = gate.name.split("-").filter((part) => !["clear"].includes(part));
    const phrase = words.join(" ").replace("demand root", "Demand root");
    equal(
      description.includes(phrase),
      true,
      `${gate.name} → "${phrase}" missing from description`,
    );
  }
});

test("曾有运行制品身份但磁盘清单消失时，verify/status 都要求检查安装，不冒充一致", () => {
  const facts = healthyFacts({
    runtime: {
      server: server(digest("previous-artifact"), null),
      staleWindows: [],
      refreshPendingWindows: [],
      unverifiedWindows: [],
    },
  });
  deepEqual(verdictOf(facts, "runtime-artifact"), ["unavailable", "manifest-unavailable"]);
  deepEqual(
    verifyNext(
      [
        {
          name: "runtime-artifact",
          owner: "runtime",
          status: "unavailable",
          code: "manifest-unavailable",
          evidence: [],
        },
      ],
      "user",
    ),
    {
      frontier: "runtime-artifact-unavailable",
      owner: "user",
      suggestedTool: null,
      blockers: ["runtime-artifact:unavailable"],
    },
  );
  equal(
    deriveNextActions(nextInput({ artifactServerUnavailable: true }))[0]?.reason,
    "runtime-artifact-unavailable",
  );
});

test("绑定窗口的运行身份（§13.161；版本轴 §3.6 C6，R-ROOT-04）：启动版本低于本进程 ⇒ stale，高于 ⇒ unverified（过期的是服务进程）；同版本或记录缺版本时只在绑定宿主的制品摘要读得到时比摘要，对端宿主一律 unverified；Codex 画像一律 unverified", () => {
  const installed = digest("artifact-installed");
  const older = digest("artifact-older");
  const base = {
    bound: true,
    bindingsObserved: true,
    staleness: "session-start-observer-digest" as const,
    serverVersion: "1.2.0",
    installedManifestDigest: installed,
    sessionStartObserverManifestDigest: older,
    sessionStartArtifactVersion: "1.2.0",
  };
  const stale = { status: "stale", reason: "session-started-under-older-artifact" };
  const unverified = { status: "unverified", reason: "host-runtime-association-unavailable" };
  // 同版本、同宿主、摘要不同：就地更新之后没有重启过。
  deepEqual(deriveWindowRuntime(base), stale);
  // 同一制品下启动不证明 MCP 已重载：仍是 unverified，不是 current。
  deepEqual(
    deriveWindowRuntime({ ...base, sessionStartObserverManifestDigest: installed }),
    unverified,
  );
  // 旧窗口 / 新服务器：启动版本低于本进程即 stale，不看摘要，对端宿主也判得出。
  deepEqual(
    deriveWindowRuntime({
      ...base,
      sessionStartArtifactVersion: "1.1.9",
      sessionStartObserverManifestDigest: installed,
    }),
    stale,
  );
  deepEqual(
    deriveWindowRuntime({
      ...base,
      sessionStartArtifactVersion: "1.1.9",
      installedManifestDigest: null,
    }),
    stale,
  );
  // 新窗口 / 旧服务器：启动版本高于本进程，过期的是服务进程（superseded），窗口不标 stale。
  deepEqual(deriveWindowRuntime({ ...base, sessionStartArtifactVersion: "1.3.0" }), unverified);
  // 对端宿主（R-ROOT-04）：读不到它的制品摘要，同版本只能 unverified——此前这里被判 stale。
  deepEqual(deriveWindowRuntime({ ...base, installedManifestDigest: null }), unverified);
  // 记录缺版本（旧记录）：退回摘要规则，同宿主 stale、对端 unverified。
  deepEqual(deriveWindowRuntime({ ...base, sessionStartArtifactVersion: null }), stale);
  deepEqual(
    deriveWindowRuntime({
      ...base,
      sessionStartArtifactVersion: null,
      installedManifestDigest: null,
    }),
    unverified,
  );
  // 本进程没有版本（测试构建）：只比摘要。
  deepEqual(
    deriveWindowRuntime({ ...base, serverVersion: null, sessionStartArtifactVersion: "1.1.0" }),
    stale,
  );
  deepEqual(
    deriveWindowRuntime({
      ...base,
      serverVersion: null,
      sessionStartObserverManifestDigest: installed,
    }),
    unverified,
  );
  deepEqual(deriveWindowRuntime({ ...base, sessionStartObserverManifestDigest: null }), unverified);
  // Codex 宿主：安装按版本目录并存，不作方向性断言。
  deepEqual(
    deriveWindowRuntime({
      ...base,
      staleness: "unverified",
      sessionStartArtifactVersion: "1.0.0",
    }),
    unverified,
  );
  deepEqual(deriveWindowRuntime({ ...base, bound: false }), {
    status: "unregistered",
    reason: null,
  });
  deepEqual(deriveWindowRuntime({ ...base, bound: false, bindingsObserved: false }), {
    status: "unverified",
    reason: "binding-unavailable",
  });
});

test("服务进程的制品状态（§3.6 C6）：任一会话在更高版本下启动 ⇒ superseded 并带那个版本，先于摘要轴；同路径覆盖 ⇒ changed；没有 manifest ⇒ unknown；门报 server-outdated:<版本>，verify 与 nextActions 的下一步带该版本", () => {
  const same = digest("artifact-a");
  const facts = (
    version: string | null,
    newest: string | null,
    onDisk: Sha256Digest | null = same,
  ) =>
    ({
      version,
      manifestDigest: same,
      onDiskDigest: onDisk,
      newestSessionStartVersion: newest,
    }) as const;
  deepEqual(deriveServerRuntime(facts("1.2.0", "1.3.0")), {
    artifactOnDisk: "superseded",
    supersededBy: "1.3.0",
  });
  deepEqual(deriveServerRuntime(facts("1.2.0", "1.2.0")), {
    artifactOnDisk: "same",
    supersededBy: null,
  });
  deepEqual(deriveServerRuntime(facts("1.2.0", "1.1.9")), {
    artifactOnDisk: "same",
    supersededBy: null,
  });
  deepEqual(deriveServerRuntime(facts("1.2.0", null)), {
    artifactOnDisk: "same",
    supersededBy: null,
  });
  // 本进程没有版本：版本轴不可用，只比摘要。
  deepEqual(deriveServerRuntime(facts(null, "1.3.0")), {
    artifactOnDisk: "same",
    supersededBy: null,
  });
  deepEqual(deriveServerRuntime(facts("1.2.0", "1.1.0", digest("artifact-b"))), {
    artifactOnDisk: "changed",
    supersededBy: null,
  });
  // 版本轴先于摘要轴：被取代的进程脚下 manifest 也变了，报的仍是 superseded——换代目标是更高版本。
  deepEqual(deriveServerRuntime(facts("1.2.0", "1.3.0", digest("artifact-b"))), {
    artifactOnDisk: "superseded",
    supersededBy: "1.3.0",
  });
  deepEqual(deriveServerRuntime(facts("1.2.0", "1.3.0", null)), {
    artifactOnDisk: "unknown",
    supersededBy: null,
  });
  deepEqual(
    verdictOf(
      healthyFacts({
        runtime: {
          server: server(same, same, "1.2.0", "1.3.0"),
          staleWindows: [],
          refreshPendingWindows: [],
          unverifiedWindows: [WINDOW_A],
        },
      }),
      "runtime-artifact",
    ),
    ["fail", "server-outdated:1.3.0,window-runtime-unverified:1"],
  );
  deepEqual(
    verdictOf(
      healthyFacts({
        runtime: {
          server: server(same, same, "1.2.0", "1.1.0"),
          staleWindows: [],
          refreshPendingWindows: [],
          unverifiedWindows: [],
        },
      }),
      "runtime-artifact",
    ),
    ["pass", null],
  );
  const artifactGate = (code: string): Readonly<VerifyGate> => ({
    name: "runtime-artifact",
    owner: "runtime",
    status: "fail",
    code,
    evidence: [],
  });
  deepEqual(verifyNext([artifactGate("server-outdated:1.3.0,windows-stale:1")], "controller"), {
    frontier: "runtime-artifact-outdated",
    owner: "controller",
    suggestedTool: null,
    blockers: ["runtime-artifact:fail"],
  });
  deepEqual(
    deriveNextActions(
      nextInput({ artifactServerOutdated: true, artifactServerSupersededBy: "1.3.0" }),
    ).map((action) => [action.owner, action.reason, action.subject]),
    [["user", "runtime-artifact-outdated", "1.3.0"]],
  );
});

test("artifact-older-than-stream 门（C11 版本轴）：流或维护日志里任一写者戳高于本进程版本即 fail 并带那个版本；相等、更低、没有戳或本进程没有版本都 pass；只有读不到流或日志时 unavailable（有更高戳时 fail 优先）；next 与 server-outdated 同款", () => {
  const same = digest("artifact-a");
  const GATE = "artifact-older-than-stream";
  const serverAt = (version: string | null): Pick<WorkspaceGateFacts, "runtime"> => ({
    runtime: {
      server: server(same, same, version),
      staleWindows: [],
      refreshPendingWindows: [],
      unverifiedWindows: [],
    },
  });
  const demandWriter = (
    newestVersion: string | null,
    status: "observed" | "unavailable" = "observed",
    demandId: string = DEMAND_A,
  ): WorkspaceGateFacts["demands"][number] => ({
    demandId,
    status: "observed",
    audit: "pass",
    evidence: "pass",
    writer: { status, newestVersion },
  });
  // 没有戳：本进程有版本 → pass 无码；没有服务进程身份或没有版本（测试构建）→ pass not-applicable。
  deepEqual(verdictOf(healthyFacts(serverAt("1.2.0")), GATE), ["pass", null]);
  deepEqual(verdictOf(healthyFacts(), GATE), ["pass", "not-applicable"]);
  deepEqual(
    verdictOf(healthyFacts({ ...serverAt(null), demands: [demandWriter("9.9.9")] }), GATE),
    ["pass", "not-applicable"],
  );
  // 流里的戳高于本进程 → fail 并带那个版本；相等或更低 → pass。
  deepEqual(
    verdictOf(healthyFacts({ ...serverAt("1.2.0"), demands: [demandWriter("1.3.0")] }), GATE),
    ["fail", "stream-newer:1.3.0"],
  );
  deepEqual(
    verdictOf(healthyFacts({ ...serverAt("1.2.0"), demands: [demandWriter("1.2.0")] }), GATE),
    ["pass", null],
  );
  deepEqual(
    verdictOf(healthyFacts({ ...serverAt("1.2.0"), demands: [demandWriter("1.1.9")] }), GATE),
    ["pass", null],
  );
  // 多个 Demand 取最高；维护日志的戳同样算。
  deepEqual(
    verdictOf(
      healthyFacts({
        ...serverAt("1.2.0"),
        demands: [demandWriter("1.2.5"), demandWriter("2.0.0", "observed", DEMAND_B)],
      }),
      GATE,
    ),
    ["fail", "stream-newer:2.0.0"],
  );
  deepEqual(
    verdictOf(
      healthyFacts({
        ...serverAt("1.2.0"),
        maintenanceWriter: { status: "observed", newestVersion: "1.4.0" },
      }),
      GATE,
    ),
    ["fail", "stream-newer:1.4.0"],
  );
  // 读不到流或日志 → unavailable 并点名；另有可比的更高戳时 fail 优先。
  deepEqual(
    verdictOf(
      healthyFacts({ ...serverAt("1.2.0"), demands: [demandWriter(null, "unavailable")] }),
      GATE,
    ),
    ["unavailable", "streams-unreadable:1"],
  );
  deepEqual(
    verdictOf(
      healthyFacts({
        ...serverAt("1.2.0"),
        maintenanceWriter: { status: "unavailable", newestVersion: null },
      }),
      GATE,
    ),
    ["unavailable", "maintenance-journal:unavailable"],
  );
  deepEqual(
    verdictOf(
      healthyFacts({
        ...serverAt("1.2.0"),
        demands: [demandWriter(null, "unavailable"), demandWriter("1.3.0", "observed", DEMAND_B)],
      }),
      GATE,
    ),
    ["fail", "stream-newer:1.3.0"],
  );
  // 活动 Demand 集合读不出：任何流都读不到，码沿用域的原因。
  deepEqual(
    verdictOf(
      healthyFacts({
        ...serverAt("1.2.0"),
        domains: {
          demands: { status: "unavailable", issue: "demands:unreadable" },
          claims: OBSERVED,
          pods: OBSERVED,
        },
      }),
      GATE,
    ),
    ["unavailable", "demands:unreadable"],
  );
  // next：与 runtime-artifact 的 server-outdated 同一条出路，owner 按本进程宿主画像。
  const gates = deriveWorkspaceGates(
    healthyFacts({ ...serverAt("1.2.0"), demands: [demandWriter("1.3.0")] }),
  );
  deepEqual(verifyNext(gates, "controller"), {
    frontier: "runtime-artifact-outdated",
    owner: "controller",
    suggestedTool: null,
    blockers: ["artifact-older-than-stream:fail"],
  });
  equal(verifyNext(gates, "user").owner, "user");
  deepEqual(summarizeGates(gates), { ok: false, summary: { pass: 15, fail: 1, unavailable: 0 } });
});
