import { deepEqual, equal } from "node:assert/strict";
import { test } from "node:test";

import {
  DELIVERY_REQUIRED_SKILLS,
  type DispositionInput,
  deriveClaimBlocker,
  deriveDeliveryDisposition,
  derivePrepareBlockers,
  deriveRearmBlockers,
  landingSilenceExceeded,
} from "../../../src/capabilities/delivery/decide.js";
import { wakeflowPrepareReplacesCurrentEnvelope } from "../../../src/contracts/vocabulary/wakeflow-target-phases.js";
import { DELIVERY_LANDING_SILENCE_MILLISECONDS } from "../../../src/governance/delivery/delivery-outcome.js";
import { parseSha256Digest } from "../../../src/foundation/crypto/sha256.js";
import { parseUtcInstant } from "../../../src/foundation/time/utc-instant.js";
import { CLAUDE_CODE_HOST } from "../../../src/hosts/claude-code/claude-code-host.js";
import { CODEX_HOST } from "../../../src/hosts/codex/codex-host.js";

/**
 * 级别 0（纯逻辑）：delivery 切片纯决定：处置由证据派生（hook 记录优先、发送失败即拒绝、Codex 发送返回、其余
 * indeterminate、显式解决只在 indeterminate）；准备与 rearm 的 phase 阻塞；声明占用与回收。窗口的权限模式不进
 * 任何决定（使用者 2026-12-01）。
 */

const PROMPT_DIGEST = parseSha256Digest(`sha256:${"1".repeat(64)}`);
const OTHER_DIGEST = parseSha256Digest(`sha256:${"2".repeat(64)}`);
const ISSUED_AT = parseUtcInstant("2026-09-09T10:00:00.000Z");
const PERMIT_ID = "target-delivery_00000000-0000-4000-8000-0000000000d1";
const OTHER_PERMIT_ID = "target-delivery_00000000-0000-4000-8000-0000000000d2";

function input(overrides: Partial<DispositionInput> = {}): DispositionInput {
  return {
    sendReturnProvesLanding: false,
    attempt: { status: "sent", evidenceDigest: null },
    readback: { status: "pending", evidenceDigest: null },
    landingRecords: [],
    expectedPromptDigest: PROMPT_DIGEST,
    permitId: PERMIT_ID,
    resolution: null,
    resolutionRecordFound: false,
    currentlyIndeterminate: false,
    ...overrides,
  };
}

test("处置派生：匹配的 hook 记录为 accepted，发送前失败为 rejected，其余 indeterminate", () => {
  deepEqual(
    deriveDeliveryDisposition(
      input({
        landingRecords: [
          {
            recordId: "r-1",
            promptDigest: OTHER_DIGEST,
            promptPermitIds: null,
            recordedAt: ISSUED_AT,
          },
          {
            recordId: "r-2",
            promptDigest: PROMPT_DIGEST,
            promptPermitIds: null,
            recordedAt: ISSUED_AT,
          },
        ],
      }),
    ),
    {
      accepted: true,
      disposition: "accepted",
      evidenceKind: "hook-record",
      hookRecordId: "r-2",
      rationale: null,
    },
  );
  deepEqual(
    deriveDeliveryDisposition(
      input({ attempt: { status: "failed-before-send", evidenceDigest: null } }),
    ),
    {
      accepted: true,
      disposition: "rejected-before-send",
      evidenceKind: "agent-declaration",
      hookRecordId: null,
      rationale: null,
    },
  );
  deepEqual(deriveDeliveryDisposition(input()), {
    accepted: true,
    disposition: "indeterminate",
    evidenceKind: "agent-declaration",
    hookRecordId: null,
    rationale: null,
  });
  // Agent 声明的 readback 不能把 indeterminate 抬成 accepted。
  const confirmedOnly = deriveDeliveryDisposition(
    input({ readback: { status: "confirmed", evidenceDigest: OTHER_DIGEST } }),
  );
  equal(confirmedOnly.accepted && confirmedOnly.disposition, "indeterminate");
});

test("宿主线程型（Codex）的发送返回摘要是 accepted 证据；tmux 会话型（Claude）的同样声明只是 indeterminate", () => {
  const codex = deriveDeliveryDisposition(
    input({
      sendReturnProvesLanding: true,
      attempt: { status: "sent", evidenceDigest: OTHER_DIGEST },
    }),
  );
  equal(codex.accepted && codex.disposition, "accepted");
  equal(codex.accepted && codex.evidenceKind, "host-send-return");
  const claude = deriveDeliveryDisposition(
    input({
      sendReturnProvesLanding: false,
      attempt: { status: "sent", evidenceDigest: OTHER_DIGEST },
    }),
  );
  equal(claude.accepted && claude.disposition, "indeterminate");
  const codexWithoutReturn = deriveDeliveryDisposition(input({ sendReturnProvesLanding: true }));
  equal(codexWithoutReturn.accepted && codexWithoutReturn.disposition, "indeterminate");
});

test("发送返回能否证明落地由宿主值里传输条目的 landingEvidence 给出（§13.131 审查）：Codex 的项目聊天是，Claude 的两种传输都不是", () => {
  equal(CODEX_HOST.transports["project-thread"].landingEvidence, "send-return");
  equal(CLAUDE_CODE_HOST.transports.tmux.landingEvidence, "session-hook");
  equal(CLAUDE_CODE_HOST.transports.desktop.landingEvidence, "session-hook");
});

test("indeterminate 之后：再次无证据的记录被阻塞，显式解决只在此时允许且 accepted 需要真实记录", () => {
  deepEqual(deriveDeliveryDisposition(input({ currentlyIndeterminate: true })), {
    accepted: false,
    blocker: "landing-evidence-missing",
  });
  deepEqual(
    deriveDeliveryDisposition(
      input({
        currentlyIndeterminate: true,
        attempt: { status: "failed-before-send", evidenceDigest: null },
      }),
    ),
    { accepted: false, blocker: "attempt-status" },
  );
  const resolution = {
    disposition: "accepted" as const,
    hookRecordId: "r-9",
    rationale: "核对过。",
  };
  deepEqual(deriveDeliveryDisposition(input({ resolution })), {
    accepted: false,
    blocker: "resolution-phase",
  });
  deepEqual(deriveDeliveryDisposition(input({ resolution, currentlyIndeterminate: true })), {
    accepted: false,
    blocker: "resolution-evidence-missing",
  });
  deepEqual(
    deriveDeliveryDisposition(
      input({ resolution, currentlyIndeterminate: true, resolutionRecordFound: true }),
    ),
    {
      accepted: true,
      disposition: "accepted",
      evidenceKind: "controller-resolution",
      hookRecordId: "r-9",
      rationale: "核对过。",
    },
  );
  deepEqual(
    deriveDeliveryDisposition(
      input({
        resolution: {
          disposition: "rejected-before-send",
          hookRecordId: null,
          rationale: "会话无痕。",
        },
        currentlyIndeterminate: true,
      }),
    ),
    {
      accepted: true,
      disposition: "rejected-before-send",
      evidenceKind: "controller-resolution",
      hookRecordId: null,
      rationale: "会话无痕。",
    },
  );
  // 解决优先于同时提交的 hook 记录：Controller 明确说明时不再自动匹配。
  const resolved = deriveDeliveryDisposition(
    input({
      resolution: { disposition: "rejected-before-send", hookRecordId: null, rationale: "误发。" },
      currentlyIndeterminate: true,
      landingRecords: [
        {
          recordId: "r-2",
          promptDigest: PROMPT_DIGEST,
          promptPermitIds: null,
          recordedAt: ISSUED_AT,
        },
      ],
    }),
  );
  equal(resolved.accepted && resolved.evidenceKind, "controller-resolution");
});

test("ADR-0027：摘要不符但带着许可标识的记录按身份落地（hook-record-identity），摘要相符的优先，别的许可的标识不算", () => {
  const altered = {
    recordId: "r-altered",
    promptDigest: OTHER_DIGEST,
    promptPermitIds: [PERMIT_ID],
    recordedAt: ISSUED_AT,
  };
  const byIdentity = deriveDeliveryDisposition(input({ landingRecords: [altered] }));
  deepEqual(byIdentity, {
    accepted: true,
    disposition: "accepted",
    evidenceKind: "hook-record-identity",
    hookRecordId: "r-altered",
    rationale: null,
  });
  // 同一会话里既有被改动的一条、又有原样的一条：认原样的那条，证据种类是 hook-record。
  const both = deriveDeliveryDisposition(
    input({
      landingRecords: [
        altered,
        {
          recordId: "r-intact",
          promptDigest: PROMPT_DIGEST,
          promptPermitIds: [PERMIT_ID],
          recordedAt: ISSUED_AT,
        },
      ],
    }),
  );
  equal(both.accepted && both.evidenceKind, "hook-record");
  equal(both.accepted && both.hookRecordId, "r-intact");
  // 别的许可的标识、没有标识的记录、旧记录（null）都不是这条许可的落地。
  const foreign = deriveDeliveryDisposition(
    input({
      landingRecords: [
        {
          recordId: "r-a",
          promptDigest: OTHER_DIGEST,
          promptPermitIds: [OTHER_PERMIT_ID],
          recordedAt: ISSUED_AT,
        },
        { recordId: "r-b", promptDigest: OTHER_DIGEST, promptPermitIds: [], recordedAt: ISSUED_AT },
        {
          recordId: "r-c",
          promptDigest: OTHER_DIGEST,
          promptPermitIds: null,
          recordedAt: ISSUED_AT,
        },
      ],
    }),
  );
  equal(foreign.accepted && foreign.disposition, "indeterminate");
});

test("静默阈值以签发时刻起算，十分钟整不算超过", () => {
  equal(DELIVERY_LANDING_SILENCE_MILLISECONDS, 10 * 60 * 1000);
  equal(landingSilenceExceeded(ISSUED_AT, parseUtcInstant("2026-09-09T10:10:00.000Z")), false);
  equal(landingSilenceExceeded(ISSUED_AT, parseUtcInstant("2026-09-09T10:10:00.001Z")), true);
  equal(landingSilenceExceeded(ISSUED_AT, ISSUED_AT, 0), false);
});

test("准备与 rearm 的 phase 阻塞：rearm 未用尽的 rejected 目标必须先 rearm", () => {
  deepEqual(
    derivePrepareBlockers({ workType: "implementation", phase: "planned", generation: null }),
    [],
  );
  deepEqual(
    derivePrepareBlockers({ workType: "implementation", phase: "rework-requested", generation: 1 }),
    [],
  );
  deepEqual(
    derivePrepareBlockers({
      workType: "implementation",
      phase: "delivery-prepared",
      generation: 1,
    }),
    ["target-phase:delivery-prepared"],
  );
  deepEqual(
    derivePrepareBlockers({
      workType: "implementation",
      phase: "host-effect-rejected",
      generation: 3,
    }),
    ["rearm-available:3"],
  );
  deepEqual(
    derivePrepareBlockers({
      workType: "implementation",
      phase: "host-effect-rejected",
      generation: 4,
    }),
    [],
  );
  // 窗口在信封签发之后被替换过：那份信封 rearm 不了（`binding-changed`），不再要求先把 rearm 用完——否则两条
  // 路互相挡住（1.3.0 终验，桌面一轮）。别的阻塞项不受它影响。
  for (const [workType, phase] of [
    ["implementation", "host-effect-rejected"],
    ["test", "test-host-effect-rejected"],
  ] as const) {
    deepEqual(derivePrepareBlockers({ workType, phase, generation: 1, bindingReplaced: true }), []);
    deepEqual(derivePrepareBlockers({ workType, phase, generation: 1, bindingReplaced: false }), [
      "rearm-available:1",
    ]);
    equal(wakeflowPrepareReplacesCurrentEnvelope(workType, phase), true);
  }
  equal(wakeflowPrepareReplacesCurrentEnvelope("implementation", "planned"), false);
  equal(wakeflowPrepareReplacesCurrentEnvelope("implementation", "result-reported"), false);
  // 投递还在飞而窗口换过绑（1.4.12 E1a，L07 DE1、H36）：持有它的会话不在了，结局、rearm 与导入都没有路，换新信封；
  // 窗口没换绑时照旧 target-phase。
  for (const [workType, phase] of [
    ["implementation", "delivery-prepared"],
    ["implementation", "host-effect-accepted"],
    ["implementation", "host-effect-indeterminate"],
    ["test", "test-delivery-prepared"],
    ["test", "test-host-effect-accepted"],
    ["test", "test-host-effect-indeterminate"],
  ] as const) {
    deepEqual(derivePrepareBlockers({ workType, phase, generation: 1, bindingReplaced: true }), []);
    deepEqual(derivePrepareBlockers({ workType, phase, generation: 1, bindingReplaced: false }), [
      `target-phase:${phase}`,
    ]);
    equal(wakeflowPrepareReplacesCurrentEnvelope(workType, phase), true);
  }
  deepEqual(
    derivePrepareBlockers({
      workType: "test",
      phase: "test-another-attempt-requested",
      generation: 1,
    }),
    [],
  );
  deepEqual(
    derivePrepareBlockers({ workType: "test", phase: "test-host-effect-rejected", generation: 2 }),
    ["rearm-available:2"],
  );
  deepEqual(
    derivePrepareBlockers({ workType: "test", phase: "test-host-effect-rejected", generation: 4 }),
    [],
  );
  deepEqual(derivePrepareBlockers({ workType: "test", phase: "rework-requested", generation: 1 }), [
    "target-phase:rework-requested",
  ]);
  // R4（§13.210）：未接受的依赖排在阶段许可之前；空依赖不阻塞。
  const dependency = "target-task_0d0d0d0d-0d0d-40d0-80d0-0d0d0d0d0d0d";
  deepEqual(
    derivePrepareBlockers({
      workType: "implementation",
      phase: "planned",
      generation: null,
      pendingDependencies: [dependency],
    }),
    [`dependency-pending:${dependency}`],
  );
  deepEqual(
    derivePrepareBlockers({
      workType: "implementation",
      phase: "delivery-prepared",
      generation: 1,
      pendingDependencies: [dependency],
    }),
    [`dependency-pending:${dependency}`],
  );
  deepEqual(
    derivePrepareBlockers({
      workType: "implementation",
      phase: "planned",
      generation: null,
      pendingDependencies: [],
    }),
    [],
  );
  deepEqual(deriveRearmBlockers({ phase: "host-effect-rejected", generation: 3 }), []);
  deepEqual(deriveRearmBlockers({ phase: "test-host-effect-rejected", generation: 1 }), []);
  deepEqual(deriveRearmBlockers({ phase: "host-effect-rejected", generation: 4 }), [
    "rearm-limit:4",
  ]);
  deepEqual(deriveRearmBlockers({ phase: "host-effect-accepted", generation: 1 }), [
    "target-phase:host-effect-accepted",
  ]);
});

test("窗口声明：他人持有即阻塞，同目标的孤儿声明可回收", () => {
  const holder = {
    demandId: "demand_a",
    targetTaskId: "target-task_a",
    deliveryId: "target-delivery_a",
  };
  deepEqual(deriveClaimBlocker(null, "demand_a", "target-task_a", []), {
    blocker: null,
    reclaim: false,
  });
  deepEqual(deriveClaimBlocker(holder, "demand_b", "target-task_a", []), {
    blocker: "window-claimed:demand_a",
    reclaim: false,
  });
  deepEqual(deriveClaimBlocker(holder, "demand_a", "target-task_b", []), {
    blocker: "window-claimed:target-task_a",
    reclaim: false,
  });
  deepEqual(deriveClaimBlocker(holder, "demand_a", "target-task_a", ["target-delivery_a"]), {
    blocker: "window-claimed:target-delivery_a",
    reclaim: false,
  });
  deepEqual(deriveClaimBlocker(holder, "demand_a", "target-task_a", ["target-delivery_z"]), {
    blocker: null,
    reclaim: true,
  });
  // L07 DE2：已提交的结局准许释放、释放没做完的声明照孤儿回收；另一 Demand 的声明照旧阻塞。
  deepEqual(deriveClaimBlocker(holder, "demand_a", "target-task_b", ["target-delivery_a"], true), {
    blocker: null,
    reclaim: true,
  });
  deepEqual(deriveClaimBlocker(holder, "demand_b", "target-task_a", [], true), {
    blocker: "window-claimed:demand_a",
    reclaim: false,
  });
});

test("目标窗口必须加载的技能路径按 workType 固定", () => {
  deepEqual(DELIVERY_REQUIRED_SKILLS.implementation, ["skills/wakeflow-target/SKILL.md"]);
  deepEqual(DELIVERY_REQUIRED_SKILLS.test, [
    "skills/wakeflow-target/SKILL.md",
    "skills/wakeflow-test/SKILL.md",
  ]);
});

test("升级只停它自己那一条线（1.4.12 批 N2，裁决第 3 项 d；此前复审 D1 让等回答挡住一切准备与 rearm）：被升级的目标按阶段被拒，两种工作类型都是；阶段不挡的来源目标等回答", () => {
  for (const [workType, phase] of [
    ["implementation", "escalated"],
    ["test", "test-escalated"],
    ["test", "test-harness-defect"],
  ] as const) {
    deepEqual(derivePrepareBlockers({ workType, phase, generation: 1, escalated: true }), [
      `target-phase:${phase}`,
    ]);
    deepEqual(deriveRearmBlockers({ phase, generation: 1 }), [`target-phase:${phase}`]);
  }
  const reworkRequested = {
    workType: "implementation",
    phase: "rework-requested",
    generation: 1,
  } as const;
  deepEqual(derivePrepareBlockers(reworkRequested), []);
  // 旧的 rework 刹车把升级的来源目标留在 rework-requested：阶段不挡，等回答挡。
  deepEqual(derivePrepareBlockers({ ...reworkRequested, escalated: true }), ["awaiting-decision"]);
  deepEqual(deriveRearmBlockers({ phase: "host-effect-rejected", generation: 1 }), []);
});
