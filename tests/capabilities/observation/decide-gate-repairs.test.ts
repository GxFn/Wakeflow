import { deepEqual } from "node:assert/strict";
import { test } from "node:test";
import {
  type DemandRecoveryAction,
  type VerifyGate,
  verifyNext,
  withGateRepairs,
} from "../../../src/capabilities/observation/decide.js";

/**
 * 级别 0（纯逻辑）：verify 每道门的出路一张表（1.4.12 批 E2a）——每道门至少一个不通过的码，同一道门里互相挡的码，
 * unavailable 的门与通过的门；再是 `verifyNext` 的先后，相邻两级各一条断言，维护的计划被挡下的几种在其中。规则只有一条：
 * 一步只在接它的工具在那个状态下收它时被点名。
 */

const DEMAND_A = "demand_aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const DEMAND_B = "demand_bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const WINDOW_A = "window_11111111-1111-4111-8111-111111111111";
const WINDOW_B = "window_22222222-2222-4222-8222-222222222222";
const POD = "pod_99999999-9999-4999-8999-999999999999";
const OTHER_POD = "pod_88888888-8888-4888-8888-888888888888";
const REPOSITORY = "repository_22222222-2222-4222-8222-222222222222";
const HOST = "claude-code";

/** DEMAND_A 点得出恢复，DEMAND_B 点不出；POD 的检出路线是 Controller 开窗口，OTHER_POD 的不是。 */
const RECOVERIES: readonly DemandRecoveryAction[] = [
  { demandId: DEMAND_A, tool: "wakeflow_complete_demand" },
];
const LAUNCHES = [`${POD}:${REPOSITORY}`];

const GATE_NAMES = [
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
] as const;

const M = ["workspace-maintenance", "controller", null] as const;
const USER = [null, "user", null] as const;
const READ_AGAIN = [null, "controller", null] as const;
const RECOVERY = ["demand-recovery", "controller", null] as const;
const userWith = (fragment: string) => [null, "user", fragment] as const;
const MANAGED = userWith("edited by hand");
const PRIVATE = userWith("not private to you");
const CONFLICT = userWith("maintenance protocol");
const UNSAFE_FILE = userWith("Wakeflow derives");
const UNLOADABLE = userWith("demands[].issue");

type Expected = readonly [string | null, string, string | null] | null;
type Row = readonly [string, string | null, Expected, VerifyGate["status"]?];

const ROWS: readonly Row[] = [
  ["config-authority", "changed", READ_AGAIN],
  ["local-layout", "local:blocked,step:write-file", M],
  [
    "local-layout",
    "local:blocked,private-mode-drift-3:.wakeflow-local/runtime,.wakeflow-active",
    M,
  ],
  ["local-layout", "active:stale,legacy-residue:2", M],
  ["local-layout", "local:blocked,maintenance-protocol-recovery-required", M],
  ["local-layout", "local:blocked,maintenance-protocol-recovery-required,unknown-managed-body", M],
  ["local-layout", "local:blocked,maintenance-protocol-busy", READ_AGAIN],
  ["local-layout", "local:blocked,maintenance-protocol-busy,step:write-file", READ_AGAIN],
  ["local-layout", "local:blocked,maintenance-protocol-conflict", CONFLICT],
  ["local-layout", "local:blocked,unknown-managed-body", MANAGED],
  ["local-layout", "local:blocked,step:write-file,unknown-managed-body", MANAGED],
  ["local-layout", "local:blocked,private-mode-unsafe-1:.wakeflow-local,.wakeflow-active", PRIVATE],
  ["local-layout", "local:blocked,ownership-mismatch", USER],
  ["local-layout", "local:unavailable", null, "unavailable"],
  ["local-layout", null, null, "pass"],
  ["ledger-layout", "incomplete", M],
  ["ledger-layout", "invalid", USER],
  ["board-consistency", "index-stale", M],
  ["board-consistency", `claimed-without-root:${DEMAND_A}`, RECOVERY],
  ["board-consistency", `claimed-without-root:${DEMAND_A},claimed-without-root:${DEMAND_B}`, USER],
  ["board-consistency", "skipped-2", USER],
  ["demand-root-audit", DEMAND_A, RECOVERY],
  ["demand-root-audit", `${DEMAND_A},${DEMAND_B}`, USER],
  ["demand-root-audit", DEMAND_B, UNLOADABLE, "unavailable"],
  ["demand-root-audit", "demands:unavailable", null, "unavailable"],
  ["evidence-integrity", DEMAND_A, RECOVERY],
  ["evidence-integrity", DEMAND_B, USER],
  ["evidence-integrity", DEMAND_A, UNLOADABLE, "unavailable"],
  ["evidence-integrity", "demands:unavailable", null, "unavailable"],
  ["append-candidates-clear", `journal:${DEMAND_A}`, RECOVERY],
  ["append-candidates-clear", `lifecycle:${DEMAND_B}`, RECOVERY],
  ["append-candidates-clear", `journal:${DEMAND_B}`, M],
  ["append-candidates-clear", "journals:foreign-2", M],
  ["append-candidates-clear", "demands:unavailable", null, "unavailable"],
  ["work-claims", `orphan:${WINDOW_A}`, ["work-claim-recovery", "controller", null]],
  ["work-claims", "unreadable:1", USER],
  ["host-hook-channel", `${HOST}:mode`, M],
  ["host-hook-channel", `${HOST}:skipped-2,${HOST}:stage-residue-2`, M],
  ["host-hook-channel", `${HOST}:skipped-2`, USER],
  ["window-identity", "unregistered:1", USER],
  ["window-runtime-projection", `${HOST}:${WINDOW_A}:stale`, M],
  ["window-runtime-projection", `${HOST}:${WINDOW_A}:missing`, M],
  ["window-runtime-projection", `${HOST}:${WINDOW_A}:unsafe`, UNSAFE_FILE],
  [
    "window-runtime-projection",
    `${HOST}:${WINDOW_A}:unsafe,${HOST}:${WINDOW_B}:missing`,
    UNSAFE_FILE,
  ],
  [
    "pod-execution-location",
    `${POD}:${REPOSITORY}:checkout-missing`,
    ["window-launch", "controller", null],
  ],
  ["pod-execution-location", `${OTHER_POD}:${REPOSITORY}:checkout-missing`, USER],
  ["pod-execution-location", `${POD}:main-checkout`, USER],
  ["pod-execution-location", `${POD}:${REPOSITORY}:checkout-unknown`, USER],
  ["host-settings-assets", `${HOST}:stale`, M],
  ["host-settings-assets", `${HOST}:settings-missing`, M],
  ["active-projection", "stale", M],
  ["active-projection", "missing", M],
  ["active-projection", "unsafe-mode-drift", M],
  ["active-projection", "unsafe-mode-drift,stale", M],
  ["active-projection", "unsafe-links", UNSAFE_FILE],
  ["active-projection", "unsafe-mode", UNSAFE_FILE],
  ["active-projection", "unsafe-links,stale", UNSAFE_FILE],
  ["runtime-artifact", "server-outdated", ["runtime-artifact-outdated", "user", null]],
  ["runtime-artifact", "server-outdated:1.4.13", ["runtime-artifact-outdated", "user", null]],
  [
    "runtime-artifact",
    "windows-stale:2,windows-refresh-pending:1",
    ["window-artifact-stale", "controller", null],
  ],
  [
    "artifact-older-than-stream",
    "stream-newer:1.4.13",
    ["runtime-artifact-outdated", "user", null],
  ],
];

function gate(
  name: string,
  code: string | null,
  status: VerifyGate["status"] = "fail",
): VerifyGate {
  return { name, owner: "test", status, code, evidence: [] };
}

function repairOf(row: Row): Expected {
  const [name, code, expected, status] = row;
  const [entry] = withGateRepairs([gate(name, code, status)], "user", RECOVERIES, LAUNCHES);
  const repair = entry?.repair;
  if (repair === undefined) return null;
  const fragment = expected?.[2] ?? null;
  const wayOut =
    repair.wayOut === undefined
      ? null
      : fragment !== null && repair.wayOut.includes(fragment)
        ? fragment
        : repair.wayOut;
  return [repair.step, repair.owner, wayOut];
}

test("每道门的出路：表里每一行的码得出它的一步、责任方与出路说法；每道门至少一行", () => {
  for (const row of ROWS) deepEqual(repairOf(row), row[2], `${row[0]} ${String(row[1])}`);
  deepEqual(
    GATE_NAMES.filter(
      (name) => !ROWS.some(([gateName, , , status]) => gateName === name && status === undefined),
    ),
    [],
  );
});

const fail = (name: string, code: string | null) => gate(name, code);
const next = (gates: readonly VerifyGate[], recoveries: readonly DemandRecoveryAction[] = []) => {
  const projection = verifyNext(gates, "user", recoveries, LAUNCHES);
  return [projection.frontier, projection.owner];
};

const MANIFEST = fail("runtime-artifact", "manifest-unavailable,server-outdated");
const OUTDATED = fail("runtime-artifact", "server-outdated");
const ASSETS = fail("host-settings-assets", `${HOST}:stale`);
const LOCAL_STEP = fail("local-layout", "local:blocked,step:write-file");
const LOCAL_BLOCKED = fail("local-layout", "local:blocked,step:write-file,unknown-managed-body");
const LOCAL_CONFLICT = fail("local-layout", "local:blocked,maintenance-protocol-conflict");
const LOCAL_BUSY = fail("local-layout", "local:blocked,maintenance-protocol-busy");
const LOCAL_DRIFT = fail("local-layout", "local:blocked,private-mode-drift-1:.wakeflow-active");
const LOCAL_RECOVERY = fail(
  "local-layout",
  "local:blocked,maintenance-protocol-recovery-required,unknown-managed-body",
);
const WINDOWS_STALE = fail("runtime-artifact", "windows-stale:1");
const PAGE_STALE = fail("active-projection", "stale");
const PAGE_UNSAFE = fail("active-projection", "unsafe-links");
const RUNTIME_UNSAFE = fail("window-runtime-projection", `${HOST}:${WINDOW_A}:unsafe`);
const RUNTIME_MISSING = fail("window-runtime-projection", `${HOST}:${WINDOW_B}:missing`);
const ORPHAN = fail("work-claims", `orphan:${WINDOW_A}`);
const LAUNCH = fail("pod-execution-location", `${POD}:${REPOSITORY}:checkout-missing`);
const CONFIG = fail("config-authority", "changed");
const LEDGER = fail("ledger-layout", "invalid");
const UNLOADABLE_ROOT = gate("demand-root-audit", DEMAND_B, "unavailable");

test("verifyNext 的先后：相邻两级各一条，维护的计划被挡下时第一处交给挡下它的一方、第二处跳过", () => {
  const cases: readonly (readonly [
    string,
    readonly VerifyGate[],
    readonly unknown[],
    (readonly DemandRecoveryAction[])?,
  ])[] = [
    ["制品 manifest 读不出 > 本进程过期", [MANIFEST], ["runtime-artifact-unavailable", "user"]],
    [
      "本进程过期 > Demand 恢复",
      [OUTDATED, ASSETS],
      ["runtime-artifact-outdated", "user"],
      RECOVERIES,
    ],
    [
      "Demand 恢复 > 第一处维护",
      [ASSETS, LOCAL_STEP],
      ["demand-recovery", "controller"],
      RECOVERIES,
    ],
    [
      "第一处维护（宿主资产）> 重启过期窗口",
      [ASSETS, WINDOWS_STALE],
      ["workspace-maintenance", "controller"],
    ],
    [
      "第一处维护（本地布局）> 重启过期窗口",
      [LOCAL_STEP, WINDOWS_STALE],
      ["workspace-maintenance", "controller"],
    ],
    [
      "第一处被使用者的码挡下：交给使用者，先于过期窗口",
      [LOCAL_BLOCKED, WINDOWS_STALE],
      [null, "user"],
    ],
    ["第一处被协议冲突挡下：交给使用者", [ASSETS, LOCAL_CONFLICT, WINDOWS_STALE], [null, "user"]],
    ["第一处被 unsafe 的窗口运行投影挡下：交给使用者", [ASSETS, RUNTIME_UNSAFE], [null, "user"]],
    ["第一处被读不出的活动 Demand 挡下：交给使用者", [ASSETS, UNLOADABLE_ROOT], [null, "user"]],
    [
      "有模式漂移时 reconcile 先收敛它，读不出的活动 Demand 不挡第一处",
      [LOCAL_DRIFT, UNLOADABLE_ROOT, WINDOWS_STALE],
      ["workspace-maintenance", "controller"],
    ],
    [
      "维护正在跑：Controller 等它，先于过期窗口",
      [LOCAL_BUSY, WINDOWS_STALE, ORPHAN],
      [null, "controller"],
    ],
    [
      "维护留着事务：recover 不经预览，别的码挡不下",
      [LOCAL_RECOVERY, WINDOWS_STALE],
      ["workspace-maintenance", "controller"],
    ],
    [
      "重启过期窗口 > 第二处维护",
      [WINDOWS_STALE, PAGE_STALE],
      ["window-artifact-stale", "controller"],
    ],
    ["第二处维护 > 放掉孤儿认领", [PAGE_STALE, ORPHAN], ["workspace-maintenance", "controller"]],
    [
      "收不回的活动页面不挡计划：第二处照样是维护",
      [PAGE_UNSAFE, RUNTIME_MISSING],
      ["workspace-maintenance", "controller"],
    ],
    [
      "第二处被挡下时跳过：放掉孤儿认领",
      [RUNTIME_UNSAFE, RUNTIME_MISSING, PAGE_STALE, ORPHAN],
      ["work-claim-recovery", "controller"],
    ],
    ["第二处被挡下且只剩使用者的事", [RUNTIME_UNSAFE, PAGE_STALE], [null, "user"]],
    [
      "读不出的活动 Demand 也让第二处跳过",
      [UNLOADABLE_ROOT, PAGE_STALE, ORPHAN],
      ["work-claim-recovery", "controller"],
    ],
    ["放掉孤儿认领 > 开窗口", [ORPHAN, LAUNCH], ["work-claim-recovery", "controller"]],
    ["开窗口 > Controller 再读一次", [LAUNCH, CONFIG], ["window-launch", "controller"]],
    ["Controller 再读一次 > 使用者的事", [CONFIG, LEDGER], [null, "controller"]],
    [
      "使用者的事 > 只剩没查成的门",
      [LEDGER, gate("board-consistency", "unavailable", "unavailable")],
      [null, "user"],
    ],
    [
      "只剩没查成的门：没有责任方",
      [gate("demand-root-audit", "demands:unavailable", "unavailable")],
      [null, "none"],
    ],
  ];
  for (const [title, gates, expected, recoveries] of cases) {
    deepEqual(next(gates, recoveries), expected, title);
  }
});
