import { deepEqual, equal, notEqual, rejects } from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";

import { IMPORT_TARGET_RESULT_TOOL } from "../../../src/capabilities/result-review/tool.js";
import { parseWakeflowConfig } from "../../../src/configuration/wakeflow-config.js";
import { parseSha256Digest } from "../../../src/foundation/crypto/sha256.js";
import { parseUtcInstant, type UtcInstant } from "../../../src/foundation/time/utc-instant.js";
import { computeDeliveryPromptDigest } from "../../../src/governance/delivery/delivery-envelope.js";
import { DELIVERY_PROMPT_EARLIER_SESSION } from "../../../src/governance/delivery/delivery-prompt-capacity.js";
import { codexWorkspaceHostResourceProfile } from "../../../src/hosts/codex/wakeflow-workspace-host-resource-profile.js";
import { isWakeflowError } from "../../../src/kernel/error.js";
import { inspectWorkClaim } from "../../../src/governance/delivery/work-claims.js";
import { compileWakeflowWindowLaunchIntents } from "../../../src/workspace/window-runtime/wakeflow-window-launch-intent.js";
import { createMinimalWakeflowConfig } from "../../configuration/wakeflow-config.fixture.js";
import {
  cleanupDeliveryWorkspaceFixture,
  createDeliveryWorkspaceFixture,
  deliverFixtureTarget,
  landFixturePrompt,
  loadFixtureDeliveryEnvelope,
  prepareFixtureDelivery,
  recordFixtureDeliveryOutcome,
  registerFixtureWindowRoute,
  replaceFixtureWindowRoute,
} from "../../governance/delivery/delivery-workspace.fixture.js";
import {
  cleanupTestDeliveryWorkspaceFixture,
  createTestDeliveryWorkspaceFixture,
} from "../../governance/delivery/test-delivery-workspace.fixture.js";
import { createImplementationTargetResultReportContentFixture } from "../../governance/result/implementation-target-result-report.fixture.js";
import { implementationReviewJudgmentWire } from "../../governance/review/controller-implementation-review-decision.fixture.js";
import {
  cleanupControllerImplementationReviewDecisionServiceFixture,
  createControllerImplementationReviewDecisionServiceFixture,
  currentFixtureStreamRevision,
  decideFixtureImplementation,
  fixtureImplementationDecisionRequest,
  importFixtureImplementationResult,
  inspectFixtureReview,
  landFixtureTargetCompletion,
  loadFixtureTaskPackage,
  recordFixtureEvidence,
  registerFixtureControllerWindow,
} from "../../governance/review/controller-implementation-review-decision-service.fixture.js";
import { useDisposableDurability } from "../../support/disposable-durability.js";
import { CODEX_TEST_HOST_RUNTIME } from "../../support/host-runtimes.js";
import {
  allows,
  at,
  decisionOptions,
  plain,
  rearmCallback,
  rejectedWith,
} from "./service.fixture.js";

useDisposableDurability();

/**
 * result-review 切片效果（§13.87 D1–D8）之导入与回调，2 级（能力）测试：导入重放幂等、已回报目标拒绝
 * 二次导入；回调只在静默后重发、重放幂等、第四代之后到顶；rearm 不重渲染 prompt，第一代 claimDigest
 * 仍被接纳而陌生摘要被拒；rearm 用尽的返工投递与测试投递换新信封；评审前一次 supersedes 导入换新身份
 * 与新回调（R5，§13.210）；导入不必断言流修订（H11）。拆自 service.test.ts（测试门清理 D4，open-items D9），与
 * service-implementation-review-and-inspection、service-test-review 共用 service.fixture.ts。
 */

const STRANGER_CLAIM_DIGEST = parseSha256Digest(`sha256:${"b".repeat(64)}`);
const SILENCE_PLUS_ONE_MINUTE = 11 * 60_000;

function after(instant: string, milliseconds: number): UtcInstant {
  return parseUtcInstant(new Date(Date.parse(instant) + milliseconds).toISOString());
}

test("报告的隐私口径（ADR-0031）：只有凭证让报告被拒；路由、路径、产品自己的 UUID 与本工作区窗口的会话句柄都不再拒绝", async () => {
  const fixture = await createDeliveryWorkspaceFixture();
  try {
    // Controller 窗口以 UUID 形状的句柄登记（Claude Code 的会话 id 就是这个形状）：它是这个工作区的私有标识。
    const controllerSession = "0f0f0f0f-0f0f-4f0f-8f0f-0f0f0f0f0f0f";
    const controllerWindowId = compileWakeflowWindowLaunchIntents(
      parseWakeflowConfig(createMinimalWakeflowConfig()),
      codexWorkspaceHostResourceProfile,
    ).intents.find((intent) => intent.role === "controller")?.windowId;
    if (controllerWindowId === undefined) throw new Error("Expected a Controller window.");
    await registerFixtureWindowRoute(fixture, controllerWindowId, {
      value: controllerSession,
      uuid: "c0c0c0c0-c0c0-4c0c-8c0c-c0c0c0c0c0c0",
      observedAt: parseUtcInstant("2026-08-29T12:00:10.000Z"),
      registeredAt: parseUtcInstant("2026-08-29T12:00:20.000Z"),
    });
    const delivered = await deliverFixtureTarget(fixture);
    const evidence = await recordFixtureEvidence(fixture);
    const taskPackage = await loadFixtureTaskPackage(
      fixture,
      delivered.envelope.target.taskPackageId,
    );
    const base = createImplementationTargetResultReportContentFixture(taskPackage, evidence);
    const withSummary = (summary: string) => ({ ...base, summary: `${base.summary} ${summary}` });
    const rejected = async (key: string, summary: string, rule: string) => {
      await rejects(
        importFixtureImplementationResult(fixture, delivered, {
          idempotencyKey: key,
          evidence,
          content: withSummary(summary),
        }),
        (error: unknown) =>
          isWakeflowError(error) &&
          error.code === "precondition-failed" &&
          JSON.stringify(error.details ?? {}).includes(`privacy:${rule}`),
      );
    };
    // 该挡的照挡：凭证。
    await rejected("f9-credential", `API_KEY=${"synthetic".repeat(3)}`, "credential-assignment");
    // 路由、模块别名、请求号、本机路径与会话句柄在一份报告里都有，照常导入。后两样此前被拒（ADR-0020
    // 决定 4 的那一道检查）；现在不查，报告里该不该写它们由目标技能的文本约束。这里钉住的是"不再拒绝"。
    const imported = await importFixtureImplementationResult(fixture, delivered, {
      idempotencyKey: "f9-ordinary",
      evidence,
      content: withSummary(
        `GET /api/v1/users 返回 200；import 自 "@/components/Button"；请求号 123e4567-e89b-42d3-a456-426614174000；见 /Users/example/notes.txt；session ${controllerSession}。`,
      ),
    });
    equal(imported.status, "committed");
  } finally {
    await cleanupDeliveryWorkspaceFixture(fixture);
  }
});

test("目标写坏的报告是 invalid-request/report：路径是请求里报告内容的那个成员，记录的规则在 causeReason（W，层次计划 §10.2）", async () => {
  const fixture = await createDeliveryWorkspaceFixture();
  try {
    const delivered = await deliverFixtureTarget(fixture);
    const evidence = await recordFixtureEvidence(fixture);
    const taskPackage = await loadFixtureTaskPackage(
      fixture,
      delivered.envelope.target.taskPackageId,
    );
    const base = createImplementationTargetResultReportContentFixture(taskPackage, evidence);
    const refusedAt = (path: string, causeReason: string) => (error: unknown) => {
      if (!isWakeflowError(error)) return false;
      equal(`${error.code}/${error.reason}/${error.path}`, `invalid-request/report/${path}`);
      equal(error.toPublicDetails().causeReason, causeReason);
      return true;
    };
    // 报告自己的规则：摘要不是规范的 NFC 文本（请求 Schema 不查这一条，报告记录查）。
    await rejects(
      importFixtureImplementationResult(fixture, delivered, {
        idempotencyKey: "w-report-text",
        evidence,
        content: { ...base, summary: "Café 实现已完成。" },
      }),
      refusedAt("$request/report/content/summary", "text"),
    );
    // 报告与任务包的关系：仓库不是任务包指派的那一个（结果合成时查出，仍是目标写的字段）。
    await rejects(
      importFixtureImplementationResult(fixture, delivered, {
        idempotencyKey: "w-report-other-repository",
        evidence,
        content: {
          ...base,
          repositoryChange: {
            ...base.repositoryChange,
            repositoryId: "repository_99999999-9999-4999-8999-999999999999",
          },
        },
      }),
      refusedAt("$request/report/content/repositoryChange/repositoryId", "relation"),
    );
  } finally {
    await cleanupDeliveryWorkspaceFixture(fixture);
  }
});

test("import 重放幂等、已回报目标拒绝二次导入；回调只在静默后重发，重放幂等，第四代之后到顶", async () => {
  const fixture = await createControllerImplementationReviewDecisionServiceFixture();
  try {
    const imported = fixture.imported;
    equal(imported.status, "committed");
    equal(imported.callback.permit.generation, 1);
    equal(imported.callback.permit.hostAction.windowId, fixture.controllerRoute.windowId);
    // 回调许可说明走哪条路（X29）：夹具是 Codex 的项目聊天，没有桌面会话 id。
    equal(imported.callback.permit.hostAction.transport, "project-thread");
    equal(imported.callback.permit.hostAction.desktopSessionId, null);
    // K6：回调 prompt 也落在 Demand 根下，目标侧助手按 promptRef 读取并核对 promptDigest。
    equal(
      imported.callback.permit.promptRef,
      `.wakeflow-active/current/${fixture.demandId}/artifacts/permits/callback/${imported.callback.callbackId}.txt`,
    );
    equal(
      imported.callback.permit.promptDigest,
      computeDeliveryPromptDigest(imported.callback.permit.prompt),
    );
    equal(
      readFileSync(
        path.join(fixture.workspacePath, ...imported.callback.permit.promptRef.split("/")),
        "utf8",
      ),
      imported.callback.permit.prompt,
    );
    equal(imported.next.frontier, "implementation-result-review");
    const replayed = await importFixtureImplementationResult(fixture, fixture.delivered, {
      evidence: fixture.evidence,
      expectedStreamRevision: imported.event.streamRevision - 1,
    });
    equal(replayed.status, "idempotent");
    equal(replayed.callback.callbackId, imported.callback.callbackId);
    equal(replayed.result.resultDigest, imported.result.resultDigest);
    await rejects(
      importFixtureImplementationResult(fixture, fixture.delivered, {
        idempotencyKey: "fixture-import-again",
        evidence: fixture.evidence,
      }),
      rejectedWith("target-phase"),
    );

    const callbackId = imported.callback.callbackId;
    let revision = imported.event.streamRevision;
    await rejects(
      rearmCallback(fixture, callbackId, "fixture-callback-rearm-early", revision, at("12:15:00")),
      rejectedWith("callback-pending"),
    );
    let previousIssuedAt = imported.callback.permit.issuedAt;
    for (const generation of [2, 3, 4]) {
      const clock = after(previousIssuedAt, SILENCE_PLUS_ONE_MINUTE);
      const key = `fixture-callback-rearm-${generation}`;
      const reissued = await rearmCallback(fixture, callbackId, key, revision, clock);
      equal(reissued.status, "rearmed");
      equal(reissued.rearm.kind, "callback");
      equal(reissued.rearm.previousGeneration, generation - 1);
      equal(reissued.rearm.generation, generation);
      equal(reissued.permit.fence, null);
      equal(reissued.permit.prompt, imported.callback.permit.prompt);
      equal(reissued.permit.promptRef, imported.callback.permit.promptRef);
      equal(reissued.permit.promptDigest, imported.callback.permit.promptDigest);
      equal(reissued.permit.hostAction.windowId, fixture.controllerRoute.windowId);
      equal(reissued.permit.issuedAt, clock);
      equal(reissued.delivery.deliveryId, callbackId);
      equal(reissued.delivery.workType, "callback");
      equal(reissued.delivery.generation, generation);
      equal(reissued.delivery.envelopeDigest, imported.result.resultDigest);
      equal(reissued.delivery.phase, "result-reported");
      equal(reissued.event.streamRevision, revision + 1);
      equal(
        (await inspectWorkClaim(fixture.workspaceRoot, fixture.route.windowId)).status,
        "absent",
        "a callback reissue never takes a work claim",
      );
      // 重发的重放幂等与"检查投影跟到当前代际"都是逐代同一条路径：在第一次重发上钉住，
      // 其余两代只驱动到第四代的上限。第四代的代际与静默状态由循环后的 `silent` 检查钉住。
      if (generation === 2) {
        const replay = await rearmCallback(fixture, callbackId, key, revision, clock);
        equal(replay.status, "idempotent");
        equal(replay.rearm.generation, generation);
        equal(replay.event.eventId, reissued.event.eventId);
        const inspection = await inspectFixtureReview(fixture, fixture.targetTaskId, {
          clock: () => clock,
        });
        equal(inspection.reviewUnit.callback.generation, generation);
        equal(inspection.reviewUnit.callback.issuedAt, reissued.permit.issuedAt);
        equal(inspection.reviewUnit.callback.status, "pending");
      }
      revision = reissued.event.streamRevision;
      previousIssuedAt = reissued.permit.issuedAt;
    }
    const exhausted = after(previousIssuedAt, SILENCE_PLUS_ONE_MINUTE);
    await rejects(
      rearmCallback(fixture, callbackId, "fixture-callback-rearm-5", revision, exhausted),
      rejectedWith("callback-limit"),
    );
    const silent = await inspectFixtureReview(fixture, fixture.targetTaskId, {
      clock: () => exhausted,
    });
    equal(silent.reviewUnit.callback.status, "silent");
    equal(silent.reviewUnit.callback.generation, 4);
    equal(allows(silent.reviewUnit, "accept"), true);
  } finally {
    await cleanupControllerImplementationReviewDecisionServiceFixture(fixture);
  }
});

test("H11：导入不必断言流修订——投递之后 Controller 的追加不再让目标撞并发冲突；给了过期修订仍被拒", async () => {
  const fixture = await createDeliveryWorkspaceFixture();
  try {
    await registerFixtureControllerWindow(fixture);
    const delivered = await deliverFixtureTarget(fixture);
    // 现场的顺序（正式工作区首个 Demand）：prompt 在准备投递时渲染，Controller 随后记录结局、再记录证据，
    // 流修订一路前进；目标手里的任何修订到导入时都已过期。
    const evidence = await recordFixtureEvidence(fixture);
    const current = await currentFixtureStreamRevision(fixture);
    equal(current > delivered.prepared.event.streamRevision, true);
    await rejects(
      importFixtureImplementationResult(fixture, delivered, {
        idempotencyKey: "fixture-import-stale",
        evidence,
        expectedStreamRevision: delivered.prepared.event.streamRevision,
      }),
      rejectedWith("stream-revision", "concurrency-conflict"),
    );
    const imported = await importFixtureImplementationResult(fixture, delivered, {
      idempotencyKey: "fixture-import-unobserved",
      evidence,
      expectedStreamRevision: null,
    });
    equal(imported.status, "committed");
    equal(imported.event.streamRevision, current + 1);
    const replayed = await importFixtureImplementationResult(fixture, delivered, {
      idempotencyKey: "fixture-import-unobserved",
      evidence,
      expectedStreamRevision: null,
    });
    equal(replayed.status, "idempotent");
    equal(replayed.result.resultDigest, imported.result.resultDigest);
  } finally {
    await cleanupDeliveryWorkspaceFixture(fixture);
  }
});

test("重新武装不重渲染 prompt：目标用 prompt 里第一代的 claimDigest 导入仍被接受，陌生摘要被拒", async () => {
  const fixture = await createDeliveryWorkspaceFixture();
  try {
    await registerFixtureControllerWindow(fixture);
    const prepared = await prepareFixtureDelivery(fixture);
    const rejected = await recordFixtureDeliveryOutcome(fixture, prepared, {
      attempt: { status: "failed-before-send" },
      readback: { status: "unavailable" },
    });
    const rearmed = await rearmCallback(
      fixture,
      prepared.delivery.deliveryId,
      "fixture-rearm-2",
      rejected.event.streamRevision,
      at("12:07:00"),
    );
    const fence = rearmed.permit.fence;
    if (fence === null) throw new Error("Expected a target rearm fence.");
    equal(fence.claimDigest === prepared.permit.fence.claimDigest, false);
    const landed = await landFixturePrompt(
      fixture,
      fixture.route,
      prepared.permit.prompt,
      at("12:07:30"),
    );
    const recorded = await recordFixtureDeliveryOutcome(
      fixture,
      {
        ...prepared,
        permit: { ...rearmed.permit, fence },
        event: rearmed.event,
        delivery: { ...prepared.delivery, generation: rearmed.delivery.generation },
      },
      { idempotencyKey: "fixture-outcome-accepted-2", observedAt: at("12:08:00") },
      { clock: () => at("12:08:00") },
    );
    equal(recorded.outcome.disposition, "accepted");
    const envelope = await loadFixtureDeliveryEnvelope(fixture, prepared.delivery.deliveryId);
    const delivered = { prepared, landed, recorded, envelope };
    const evidence = await recordFixtureEvidence(fixture);
    await rejects(
      importFixtureImplementationResult(
        fixture,
        {
          ...delivered,
          prepared: {
            ...prepared,
            permit: {
              ...prepared.permit,
              fence: { ...prepared.permit.fence, claimDigest: STRANGER_CLAIM_DIGEST },
            },
          },
        },
        { idempotencyKey: "fixture-import-stranger", evidence },
      ),
      rejectedWith("fence-mismatch"),
    );
    const imported = await importFixtureImplementationResult(fixture, delivered, { evidence });
    equal(imported.status, "committed");
    equal(imported.result.delivery.generation, 2);
    equal(imported.result.delivery.fence.claimDigest, fence.claimDigest);
  } finally {
    await cleanupDeliveryWorkspaceFixture(fixture);
  }
});

/** 发送前失败，再 rearm 三次仍失败：返回第四代的拒绝结局，此后只能换新信封。 */
async function exhaustRearms(
  fixture: Readonly<{ readonly workspacePath: string; readonly demandId: string }>,
  prepared: Awaited<ReturnType<typeof prepareFixtureDelivery>>,
  prefix: string,
) {
  const failed = {
    attempt: { status: "failed-before-send" as const },
    readback: { status: "unavailable" as const },
  };
  let rejected = await recordFixtureDeliveryOutcome(fixture, prepared, {
    ...failed,
    idempotencyKey: `${prefix}-outcome-1`,
  });
  for (const generation of [2, 3, 4]) {
    const rearmed = await rearmCallback(
      fixture,
      prepared.delivery.deliveryId,
      `${prefix}-rearm-${generation}`,
      rejected.event.streamRevision,
      at("12:20:00"),
    );
    const fence = rearmed.permit.fence;
    if (fence === null) throw new Error("Expected a target rearm fence.");
    rejected = await recordFixtureDeliveryOutcome(
      fixture,
      {
        ...prepared,
        permit: { ...rearmed.permit, fence },
        event: rearmed.event,
        delivery: { ...prepared.delivery, generation },
      },
      { ...failed, idempotencyKey: `${prefix}-outcome-${generation}` },
    );
  }
  return rejected;
}

/** "先前的会话"那一节只在 `after-binding-replaced` 时出现（E1a S4）：两种语言的标题都不在。 */
function lacksEarlierSession(prompt: string): void {
  for (const [title] of Object.values(DELIVERY_PROMPT_EARLIER_SESSION)) {
    equal(prompt.includes(`\n\n${title}:\n`), false);
  }
}

test("rearm 用尽的返工投递换新信封：前沿回到准备，新信封原样带上被拒信封的返工依据", async () => {
  const fixture = await createControllerImplementationReviewDecisionServiceFixture();
  try {
    const rework = await decideFixtureImplementation(fixture, {
      ...implementationReviewJudgmentWire("rework"),
      idempotencyKey: "fixture-decision-rework",
    });
    const prepared = await prepareFixtureDelivery(fixture, {
      idempotencyKey: "fixture-prepare-rework",
      expectedStreamRevision: rework.event.streamRevision,
    });
    lacksEarlierSession(prepared.permit.prompt);
    const rejected = await exhaustRearms(fixture, prepared, "fixture-rework");
    equal(rejected.target.phase, "host-effect-rejected");
    equal(rejected.next.frontier, "implementation-delivery-planning");
    const reprepared = await prepareFixtureDelivery(fixture, {
      idempotencyKey: "fixture-prepare-rework-again",
      expectedStreamRevision: rejected.event.streamRevision,
    });
    equal(reprepared.status, "committed");
    lacksEarlierSession(reprepared.permit.prompt);
    const before = await loadFixtureDeliveryEnvelope(fixture, prepared.delivery.deliveryId);
    const after = await loadFixtureDeliveryEnvelope(fixture, reprepared.delivery.deliveryId);
    if (before.workType !== "implementation" || after.workType !== "implementation") {
      throw new Error("Expected implementation envelopes.");
    }
    equal(before.rework === undefined, false);
    deepEqual(plain(after.rework), plain(before.rework));
  } finally {
    await cleanupControllerImplementationReviewDecisionServiceFixture(fixture);
  }
});

test("rearm 用尽的测试投递换新信封：前沿回到准备，重发同一次尝试而不是新增尝试", async () => {
  const fixture = await createTestDeliveryWorkspaceFixture();
  try {
    const target = {
      workspacePath: fixture.workspacePath,
      demandId: fixture.demandId,
      targetTaskId: fixture.testTargetTaskId,
    };
    const prepared = await prepareFixtureDelivery(target, {
      expectedStreamRevision: 8,
      idempotencyKey: "fixture-test-prepare-1",
    });
    const rejected = await exhaustRearms(fixture, prepared, "fixture-test");
    equal(rejected.target.phase, "test-host-effect-rejected");
    equal(rejected.next.frontier, "test-delivery-planning");
    const reprepared = await prepareFixtureDelivery(target, {
      expectedStreamRevision: rejected.event.streamRevision,
      idempotencyKey: "fixture-test-prepare-again",
    });
    equal(reprepared.status, "committed");
    equal(reprepared.delivery.phase, "test-delivery-prepared");
    const before = await loadFixtureDeliveryEnvelope(fixture, prepared.delivery.deliveryId);
    const after = await loadFixtureDeliveryEnvelope(fixture, reprepared.delivery.deliveryId);
    if (before.workType !== "test" || after.workType !== "test") {
      throw new Error("Expected test envelopes.");
    }
    equal(after.attempt.testAttemptId, before.attempt.testAttemptId);
  } finally {
    await cleanupTestDeliveryWorkspaceFixture(fixture);
  }
});

test("发送前被拒的测试投递在窗口被替换之后换新信封：不必先把 rearm 用完，重发的仍是同一次尝试（1.3.0 终验，桌面一轮的死结）", async () => {
  const fixture = await createTestDeliveryWorkspaceFixture();
  try {
    const target = {
      workspacePath: fixture.workspacePath,
      demandId: fixture.demandId,
      targetTaskId: fixture.testTargetTaskId,
    };
    const prepared = await prepareFixtureDelivery(target, {
      expectedStreamRevision: 8,
      idempotencyKey: "fixture-test-prepare-replaced-1",
    });
    const rejected = await recordFixtureDeliveryOutcome(fixture, prepared, {
      attempt: { status: "failed-before-send" },
      readback: { status: "unavailable" },
      idempotencyKey: "fixture-test-replaced-outcome-1",
    });
    equal(rejected.target.phase, "test-host-effect-rejected");
    const revision = rejected.event.streamRevision;
    await rejects(
      prepareFixtureDelivery(target, {
        expectedStreamRevision: revision,
        idempotencyKey: "fixture-test-prepare-same-binding",
      }),
      rejectedWith("rearm-available"),
    );
    const replaced = await replaceFixtureWindowRoute(fixture, prepared.permit.hostAction.windowId, {
      value: "codex-thread-test-replacement-0001",
      uuid: "6b6b6b6b-6b6b-4b6b-8b6b-6b6b6b6b6b6b",
      observedAt: at("12:30:00"),
      registeredAt: at("12:30:05"),
    });
    notEqual(replaced.bindingId, prepared.permit.hostAction.bindingId);
    await rejects(
      rearmCallback(
        fixture,
        prepared.delivery.deliveryId,
        "fixture-test-rearm-after-replace",
        revision,
        at("12:31:00"),
      ),
      rejectedWith("binding-changed"),
    );
    const reprepared = await prepareFixtureDelivery(target, {
      expectedStreamRevision: revision,
      idempotencyKey: "fixture-test-prepare-after-replace",
    });
    equal(reprepared.status, "committed");
    equal(reprepared.delivery.phase, "test-delivery-prepared");
    equal(reprepared.permit.hostAction.bindingId, replaced.bindingId);
    lacksEarlierSession(reprepared.permit.prompt);
    const before = await loadFixtureDeliveryEnvelope(fixture, prepared.delivery.deliveryId);
    const after = await loadFixtureDeliveryEnvelope(fixture, reprepared.delivery.deliveryId);
    if (before.workType !== "test" || after.workType !== "test") {
      throw new Error("Expected test envelopes.");
    }
    equal(after.attempt.testAttemptId, before.attempt.testAttemptId);
  } finally {
    await cleanupTestDeliveryWorkspaceFixture(fixture);
  }
});

test("R5（§13.210）：评审前一次 supersedes 导入换新身份与新回调；点错、第二次、决定之后都被拒；旧身份的决定失效", async () => {
  const fixture = await createControllerImplementationReviewDecisionServiceFixture();
  try {
    const first = fixture.imported;
    const taskPackage = await loadFixtureTaskPackage(
      fixture,
      fixture.delivered.envelope.target.taskPackageId,
    );
    const corrected = {
      ...createImplementationTargetResultReportContentFixture(taskPackage, fixture.evidence),
      summary: "更正后的摘要：补充了遗漏的验证说明。",
    };
    const supersede = (
      idempotencyKey: string,
      supersedes: string,
      expectedStreamRevision: number,
    ) =>
      IMPORT_TARGET_RESULT_TOOL.run(
        CODEX_TEST_HOST_RUNTIME,
        {
          root: fixture.workspacePath,
          demandId: fixture.demandId,
          idempotencyKey,
          expectedStreamRevision,
          deliveryId: fixture.delivered.prepared.delivery.deliveryId,
          claimDigest: fixture.delivered.prepared.permit.fence.claimDigest,
          report: { workType: "implementation", content: corrected },
          supersedes,
        },
        { clock: () => at("12:12:00"), durability: "none" },
      );
    await rejects(
      supersede(
        "fixture-supersede-wrong",
        `target-result_${"0".repeat(8)}-0000-4000-8000-${"0".repeat(12)}`,
        await currentFixtureStreamRevision(fixture),
      ),
      rejectedWith("supersede-result-mismatch"),
    );
    const second = await supersede(
      "fixture-supersede-1",
      first.result.targetResultId,
      await currentFixtureStreamRevision(fixture),
    );
    equal(second.status, "committed");
    notEqual(second.result.targetResultId, first.result.targetResultId);
    equal(second.result.supersedes, first.result.targetResultId);
    notEqual(second.callback.callbackId, first.callback.callbackId);
    equal(second.callback.permit.generation, 1);
    equal(second.next.frontier, "implementation-result-review");
    const replayed = await supersede(
      "fixture-supersede-1",
      first.result.targetResultId,
      second.event.streamRevision - 1,
    );
    equal(replayed.status, "idempotent");
    equal(replayed.result.targetResultId, second.result.targetResultId);
    await rejects(
      supersede(
        "fixture-supersede-2",
        second.result.targetResultId,
        await currentFixtureStreamRevision(fixture),
      ),
      rejectedWith("supersede-exhausted"),
    );

    const inspection = await inspectFixtureReview(fixture, fixture.targetTaskId);
    equal(inspection.reviewUnit.targetResult.targetResultId, second.result.targetResultId);
    deepEqual(inspection.reviewUnit.supersededResults, [first.result.targetResultId]);
    // 夹具里按第一份结果准备的决定请求点的是旧身份：被取代的结果不再是可决定的单元。
    await rejects(
      decideFixtureImplementation(fixture, {
        expectedStreamRevision: await currentFixtureStreamRevision(fixture),
      }),
      rejectedWith("result-unknown", "not-found"),
    );

    await landFixtureTargetCompletion(fixture, fixture.route, at("12:21:00"));
    const confirmed = await inspectFixtureReview(fixture, fixture.targetTaskId, {
      clock: () => at("12:22:00"),
    });
    equal(allows(confirmed.reviewUnit, "accept"), true);
    const decided = await decideFixtureImplementation(
      fixture,
      fixtureImplementationDecisionRequest(
        fixture,
        confirmed,
        await currentFixtureStreamRevision(fixture),
        "accept",
        "fixture-decision-after-supersede",
      ),
      decisionOptions(at("12:23:00"), "c5c5c5c5-c5c5-4c5c-8c5c-c5c5c5c5c5c5"),
    );
    equal(decided.status, "committed");
    await rejects(
      supersede(
        "fixture-supersede-3",
        second.result.targetResultId,
        await currentFixtureStreamRevision(fixture),
      ),
      rejectedWith("supersede-target-phase"),
    );
  } finally {
    await cleanupControllerImplementationReviewDecisionServiceFixture(fixture);
  }
});
