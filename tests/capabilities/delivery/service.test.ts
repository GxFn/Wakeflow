import { deepEqual, equal, notEqual, ok, rejects } from "node:assert/strict";
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { test } from "node:test";

import {
  REARM_DELIVERY_TOOL,
  RECORD_DELIVERY_OUTCOME_TOOL,
} from "../../../src/capabilities/delivery/tool.js";
import { computeCanonicalJsonSha256Digest } from "../../../src/foundation/crypto/canonical-json-sha256.js";
import { computeSha256Digest, parseSha256Digest } from "../../../src/foundation/crypto/sha256.js";
import { renderDeterministicJsonDocument } from "../../../src/foundation/data/deterministic-json-document.js";
import { parseJsonValue } from "../../../src/foundation/data/json-value.js";
import { parseUtcInstant } from "../../../src/foundation/time/utc-instant.js";
import {
  WAKEFLOW_HOOK_HOST_ARGUMENT,
  WAKEFLOW_HOOK_OBSERVER_MARKER,
} from "../../../src/contracts/vocabulary/wakeflow-hook-protocol.js";
import { runWakeflowHookObserver } from "../../../src/entrypoints/wakeflow-hook-observer.js";
import { computeDeliveryPromptDigest } from "../../../src/governance/delivery/delivery-envelope.js";
import { DELIVERY_PROMPT_EARLIER_SESSION } from "../../../src/governance/delivery/delivery-prompt-capacity.js";
import { CODEX_HOOK_OBSERVATION } from "../../../src/hosts/codex/codex-hook-observation.js";
import { isWakeflowError } from "../../../src/kernel/error.js";
import { deriveDurableId } from "../../../src/kernel/ids.js";
import {
  createHostHookObservation,
  HOST_HOOK_RECORDS_MAXIMUM,
} from "../../../src/kernel/hook-observations.js";
import { hostHookObservationsRootRef, workClaimRef } from "../../../src/kernel/layout.js";
import { countPromptCharacters } from "../../../src/kernel/prompt-digest.js";
import { inspectWorkClaim } from "../../../src/governance/delivery/work-claims.js";
import {
  cleanupDeliveryWorkspaceFixture,
  createDeliveryWorkspaceFixture,
  DELIVERY_AUTHORED,
  type DeliveryWorkspaceFixture,
  landFixturePrompt,
  prepareFixtureDelivery,
  recordFixtureDeliveryOutcome,
  replaceFixtureWindowRoute,
} from "../../governance/delivery/delivery-workspace.fixture.js";
import {
  cleanupTestDeliveryWorkspaceFixture,
  createTestDeliveryWorkspaceFixture,
} from "../../governance/delivery/test-delivery-workspace.fixture.js";
import {
  PLANNING_REQUIREMENT_ID,
  planFixtureTargetTask,
} from "../../governance/tasking/target-task-planning-service.fixture.js";
import { useDisposableDurability } from "../../support/disposable-durability.js";
import { CODEX_TEST_HOST_RUNTIME } from "../../support/host-runtimes.js";
import { loadSensitive } from "../../support/load-sensitive.js";
import { writeUnproducibleHookRecord } from "../../support/observed-hook-record.js";

useDisposableDurability();

/**
 * delivery 切片效果（第 2 级，能力；能力卡 6）：prepare 一次追加并返回可移植许可（声明、信封、围栏）；
 * 重放、异请求、过期修订、非法 phase 各有结局；结局按证据派生并处理声明；rearm 换代直至上限；
 * 结局记录之后的同键重放仍是通过结果 Schema 的幂等回执，阶段来自签发事件、当前状态只进 next
 * （open-items W17）。Claude 宿主的资产前置在 host-assets.test.ts。断言落地之后 `next` 是结果导入的两条用覆盖全部
 * 验收条目的包（`coverAllCriteria`），路线里没有规划缺口（只锚 ac-1 时缺口列在导入之后、目标还开着时不被选中，
 * 1.4.12 批 N1）。
 */

test("发送前被拒之后窗口被替换：旧信封 rearm 不了（binding-changed），准备新信封不再被 rearm-available 挡住（1.3.0 终验，桌面一轮的死结）", async () => {
  const fixture = await createDeliveryWorkspaceFixture();
  try {
    const prepared = await prepareFixtureDelivery(fixture);
    const rejected = await recordFixtureDeliveryOutcome(fixture, prepared, {
      attempt: {
        status: "failed-before-send",
        failure: { code: "session-absent", summary: "the bound session no longer exists" },
      },
      readback: { status: "unavailable" },
    });
    equal(rejected.outcome.disposition, "rejected-before-send");
    equal(rejected.target.phase, "host-effect-rejected");
    const revision = rejected.event.streamRevision;
    // 窗口还是原来那个绑定时规则不变：先 rearm。
    await rejects(
      prepareFixtureDelivery(fixture, {
        idempotencyKey: "fixture-prepare-same-binding",
        expectedStreamRevision: revision,
      }),
      rejectedWith("rearm-available"),
    );

    const replaced = await replaceFixtureWindowRoute(fixture, fixture.route.windowId, {
      value: "codex-thread-replacement-0001",
      uuid: "5a5a5a5a-5a5a-4a5a-8a5a-5a5a5a5a5a5a",
      observedAt: parseUtcInstant("2026-08-29T12:30:00.000Z"),
      registeredAt: parseUtcInstant("2026-08-29T12:30:05.000Z"),
    });
    notEqual(replaced.bindingId, fixture.route.bindingId);

    // 旧信封绑定的是被替换掉的绑定：rearm 拒绝，而且不消耗代际。
    await rejects(
      rearm(fixture, prepared.delivery.deliveryId, "fixture-rearm-after-replace", revision),
      rejectedWith("binding-changed"),
    );
    // 此前这里拒绝 rearm-available:1——目标既不能重签也不能重新准备。
    const reprepared = await prepareFixtureDelivery(fixture, {
      idempotencyKey: "fixture-prepare-after-replace",
      expectedStreamRevision: revision,
    });
    equal(reprepared.status, "committed");
    notEqual(reprepared.delivery.deliveryId, prepared.delivery.deliveryId);
    equal(reprepared.delivery.generation, 1);
    equal(reprepared.delivery.phase, "delivery-prepared");
    equal(reprepared.permit.hostAction.bindingId, replaced.bindingId);
    // 发送前被拒的 prompt 没有到过任何会话（准许 `after-rearm-exhausted`）：新 prompt 不说先前的会话（E1a 的改正轮）。
    for (const [title] of Object.values(DELIVERY_PROMPT_EARLIER_SESSION)) {
      equal(reprepared.permit.prompt.includes(`\n\n${title}:\n`), false);
    }
    equal(reprepared.next.suggestedTool, "wakeflow_record_delivery_outcome");
    equal(existsSync(claimPath(fixture)), true, "the new envelope holds the window's claim");
  } finally {
    await cleanupDeliveryWorkspaceFixture(fixture);
  }
});

/** 事件流里摘要为 outcomeDigest 的处置记录的 attempt.failure（复审 D6）。 */
function recordedOutcomeFailure(workspacePath: string, outcomeDigest: string): unknown {
  const pending = [path.join(workspacePath, ".wakeflow-active")];
  while (pending.length > 0) {
    const directory = pending.pop() as string;
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      const candidate = path.join(directory, entry.name);
      if (entry.isDirectory()) {
        pending.push(candidate);
        continue;
      }
      if (!entry.isFile() || !candidate.includes(`${path.sep}commits${path.sep}`)) continue;
      const commit = JSON.parse(readFileSync(candidate, "utf8")) as {
        readonly events?: readonly {
          readonly data?: { readonly outcome?: Record<string, unknown> };
        }[];
      };
      for (const event of commit.events ?? []) {
        const outcome = event.data?.outcome;
        if (outcome?.outcomeDigest === outcomeDigest) {
          return (outcome.attempt as { readonly failure?: unknown }).failure;
        }
      }
    }
  }
  throw new Error("outcome record not found in the event stream");
}

function rejectedWith(reason: string, code = "precondition-failed") {
  return (error: unknown) =>
    isWakeflowError(error) && error.code === code && error.reason === reason;
}

/** 公开拒绝的 `code/reason/path` 三元组正是 `expected`。 */
function refusedAs(error: unknown, expected: string): boolean {
  return isWakeflowError(error) && `${error.code}/${error.reason}/${error.path}` === expected;
}

test("准备投递、记结局与重发都可以不给流修订：按当前修订追加；给了过期的照旧拒绝（1.4 第 5 段 5b，ADR-0031）", async () => {
  const fixture = await createDeliveryWorkspaceFixture();
  try {
    await rejects(
      prepareFixtureDelivery(fixture, {
        idempotencyKey: "fixture-prepare-stale",
        expectedStreamRevision: 9,
      }),
      (error: unknown) => isWakeflowError(error) && error.code === "concurrency-conflict",
    );
    const unobserved = {
      idempotencyKey: "fixture-prepare-unobserved",
      expectedStreamRevision: null,
    };
    const prepared = await prepareFixtureDelivery(fixture, unobserved);
    equal(prepared.status, "committed");
    equal(prepared.event.streamRevision, 3);
    // 原样重放（仍然不给）命中幂等键下的那一条提交，流没有再动。
    const replayed = await prepareFixtureDelivery(fixture, unobserved);
    equal(replayed.delivery.deliveryId, prepared.delivery.deliveryId);
    equal(replayed.event.streamRevision, 3);
    // X3：给了过期修订就先于其余核对拒绝——点名一个不存在的投递也是 stream-revision，带着观察到的修订。
    await rejects(
      recordFixtureDeliveryOutcome(
        fixture,
        {
          ...prepared,
          delivery: {
            ...prepared.delivery,
            deliveryId: deriveDurableId("target-delivery", "outcome-test", "unknown"),
          },
        },
        { idempotencyKey: "fixture-outcome-stale", expectedStreamRevision: 9 },
      ),
      (error: unknown) =>
        isWakeflowError(error) &&
        `${error.code}/${error.reason}/${error.path}` ===
          "concurrency-conflict/stream-revision/$request.expectedStreamRevision" &&
        error.toPublicDetails().details?.observed === "3",
    );

    const rejected = await recordFixtureDeliveryOutcome(fixture, prepared, {
      expectedStreamRevision: null,
      attempt: {
        status: "failed-before-send",
        failure: { code: "session-absent", summary: "the bound session no longer exists" },
      },
      readback: { status: "unavailable" },
    });
    equal(rejected.outcome.disposition, "rejected-before-send");
    equal(rejected.event.streamRevision, 4);

    const rearmed = await REARM_DELIVERY_TOOL.run(
      CODEX_TEST_HOST_RUNTIME,
      {
        root: fixture.workspacePath,
        demandId: fixture.demandId,
        idempotencyKey: "fixture-rearm-unobserved",
        deliveryId: prepared.delivery.deliveryId,
      },
      { clock: () => parseUtcInstant("2026-08-29T12:20:00.000Z") },
    );
    equal(rearmed.status, "rearmed");
    equal(rearmed.event.streamRevision, 5);
  } finally {
    await cleanupDeliveryWorkspaceFixture(fixture);
  }
});

function claimPath(fixture: Readonly<DeliveryWorkspaceFixture>): string {
  return path.join(fixture.workspacePath, ...workClaimRef(fixture.route.windowId).split("/"));
}

async function rearm(
  fixture: Readonly<DeliveryWorkspaceFixture>,
  deliveryId: string,
  idempotencyKey: string,
  expectedStreamRevision: number,
  clock = parseUtcInstant("2026-08-29T12:20:00.000Z"),
) {
  return REARM_DELIVERY_TOOL.run(
    CODEX_TEST_HOST_RUNTIME,
    {
      root: fixture.workspacePath,
      demandId: fixture.demandId,
      idempotencyKey,
      expectedStreamRevision,
      deliveryId,
    },
    { clock: () => clock },
  );
}

/** 许可 prompt 文件在工作区里的物理路径（K6：结果里的 `promptRef` 相对工作区根）。 */
function permitPath(
  fixture: Readonly<{ readonly workspacePath: string }>,
  promptRef: string,
): string {
  return path.join(fixture.workspacePath, ...promptRef.split("/"));
}

test("prepare_delivery 一次追加、取得声明并返回可移植许可；重放、异请求、过期修订、非法 phase 各有结局", async () => {
  const fixture = await createDeliveryWorkspaceFixture();
  try {
    await rejects(
      prepareFixtureDelivery(fixture, {
        targetTaskId: "target-task_00000000-0000-4000-8000-000000000000",
      }),
      rejectedWith("target-unknown", "not-found"),
    );
    const prepared = await prepareFixtureDelivery(fixture);
    equal(prepared.status, "committed");
    equal(prepared.delivery.workType, "implementation");
    equal(prepared.delivery.phase, "delivery-prepared");
    equal(prepared.delivery.generation, 1);
    equal(prepared.delivery.targetTaskId, fixture.targetTaskId);
    equal(prepared.permit.hostAction.effect, "send-prompt-to-window");
    equal(prepared.permit.hostAction.windowId, fixture.route.windowId);
    equal(prepared.permit.hostAction.bindingId, fixture.route.bindingId);
    // 宿主动作带本工作区到达窗口的方式（X29）：Codex 是项目聊天，没有桌面会话 id。
    equal(prepared.permit.hostAction.transport, "project-thread");
    equal(prepared.permit.hostAction.desktopSessionId, null);
    equal(prepared.permit.fence.streamRevision, 3);
    equal(prepared.event.streamRevision, 3);
    equal(prepared.next.frontier, "implementation-host-effect-execution");
    equal(prepared.next.owner, "controller");
    equal(prepared.next.suggestedTool, "wakeflow_record_delivery_outcome");
    // next 带着记结局要用的标识（ADR-0029 决定 6）：目标与当前流修订，不必再读 status。
    equal(prepared.next.subject?.targetTaskId, prepared.delivery.targetTaskId);
    equal(prepared.next.subject?.streamRevision, prepared.event.streamRevision);
    const prompt = prepared.permit.prompt;
    equal(prompt.includes(fixture.workspacePath), false, "prompt leaked the workspace root");
    // K6：同一段 prompt 由 Wakeflow 落在 Demand 根下，结果只给工作区相对的 promptRef 与去空白摘要。
    equal(prepared.permit.promptDigest, computeDeliveryPromptDigest(prompt));
    equal(
      prepared.permit.promptRef,
      `.wakeflow-active/current/${fixture.demandId}/artifacts/permits/delivery/${prepared.delivery.deliveryId}.txt`,
    );
    equal(readFileSync(permitPath(fixture, prepared.permit.promptRef), "utf8"), prompt);
    equal(prompt.includes(prepared.delivery.deliveryId), true);
    equal(prompt.includes(prepared.permit.fence.claimDigest), true);
    equal(prompt.includes(DELIVERY_AUTHORED.goal), true);
    equal(prompt.includes("skills/wakeflow-target/SKILL.md"), true);
    const rendered = JSON.stringify(prepared);
    equal(rendered.includes(fixture.workspacePath), false);
    equal(rendered.includes(fixture.route.rawHandle), false);

    equal(existsSync(claimPath(fixture)), true);
    const claim = (await inspectWorkClaim(fixture.workspaceRoot, fixture.route.windowId)).claim;
    equal(claim?.claimId, prepared.permit.fence.claimId);
    equal(claim?.claimDigest, prepared.permit.fence.claimDigest);
    equal(claim?.holder.deliveryId, prepared.delivery.deliveryId);
    equal(claim?.holder.generation, 1);

    const replayed = await prepareFixtureDelivery(
      fixture,
      {},
      {
        clock: () => parseUtcInstant("2026-08-29T12:09:00.000Z"),
      },
    );
    equal(replayed.status, "idempotent");
    equal(replayed.delivery.deliveryId, prepared.delivery.deliveryId);
    equal(replayed.permit.fence.claimDigest, prepared.permit.fence.claimDigest);
    equal(replayed.permit.prompt, prompt);
    equal(replayed.permit.promptRef, prepared.permit.promptRef);
    equal(readFileSync(permitPath(fixture, replayed.permit.promptRef), "utf8"), prompt);
    // 许可目录只认两类子目录与 target-delivery 文件名：杂项文件让 Demand 根清单当场拒绝后续打开。
    const stray = permitPath(
      fixture,
      `.wakeflow-active/current/${fixture.demandId}/artifacts/permits/delivery/stray.txt`,
    );
    writeFileSync(stray, "not a permit\n");
    await rejects(
      prepareFixtureDelivery(
        fixture,
        {},
        { clock: () => parseUtcInstant("2026-08-29T12:09:30.000Z") },
      ),
      rejectedWith("demand-authority", "precondition-failed"),
    );
    unlinkSync(stray);
    equal(replayed.event.eventId, prepared.event.eventId);
    await rejects(
      prepareFixtureDelivery(fixture, {
        authored: { ...DELIVERY_AUTHORED, goal: "另一个目标。" },
      }),
      rejectedWith("request-digest", "idempotency-mismatch"),
    );
    await rejects(
      prepareFixtureDelivery(fixture, { idempotencyKey: "fixture-prepare-2" }),
      rejectedWith("stream-revision", "concurrency-conflict"),
    );
    await rejects(
      prepareFixtureDelivery(fixture, {
        idempotencyKey: "fixture-prepare-2",
        expectedStreamRevision: 3,
      }),
      rejectedWith("target-phase"),
    );
    equal(existsSync(claimPath(fixture)), true);
  } finally {
    await cleanupDeliveryWorkspaceFixture(fixture);
  }
});

test("record_delivery_outcome：围栏不符被拒；无落地证据为 indeterminate 并保留声明；静默超时交给 Controller；落地后再次记录为 accepted", async () => {
  const fixture = await createDeliveryWorkspaceFixture({ coverAllCriteria: true });
  try {
    const prepared = await prepareFixtureDelivery(fixture);
    await rejects(
      recordFixtureDeliveryOutcome(fixture, {
        ...prepared,
        permit: {
          ...prepared.permit,
          fence: {
            ...prepared.permit.fence,
            claimDigest: parseSha256Digest(`sha256:${"f".repeat(64)}`),
          },
        },
      }),
      rejectedWith("fence-mismatch"),
    );
    await rejects(
      recordFixtureDeliveryOutcome(fixture, prepared, {
        resolution: { disposition: "accepted", hookRecordId: "missing", rationale: "看到了。" },
      }),
      rejectedWith("resolution-phase"),
    );

    const indeterminate = await recordFixtureDeliveryOutcome(fixture, prepared);
    equal(indeterminate.status, "recorded");
    equal(indeterminate.outcome.disposition, "indeterminate");
    equal(indeterminate.outcome.evidenceKind, "agent-declaration");
    equal(indeterminate.outcome.claimHandling, "retain");
    equal(indeterminate.target.phase, "host-effect-indeterminate");
    equal(indeterminate.next.blockers.includes("landing-evidence-missing"), true);
    equal(indeterminate.next.blockers.includes("landing-silence-exceeded"), false);
    equal(existsSync(claimPath(fixture)), true);
    const replayed = await recordFixtureDeliveryOutcome(fixture, prepared);
    equal(replayed.status, "idempotent");
    equal(replayed.outcome.outcomeDigest, indeterminate.outcome.outcomeDigest);
    // 双重故障（主题 C 批 A）：键已绑着另一份请求体，又点名一个不存在的投递——幂等键先于投递查找，
    // 回答是 idempotency-mismatch（此前是 not-found/envelope-unknown）。换一把新键，单是投递不存在仍是 delivery-unknown。
    const unknownDelivery = {
      ...prepared,
      delivery: {
        ...prepared.delivery,
        deliveryId: deriveDurableId("target-delivery", "outcome-test", "unknown"),
      },
    };
    await rejects(recordFixtureDeliveryOutcome(fixture, unknownDelivery), (error: unknown) =>
      refusedAs(error, "idempotency-mismatch/request-digest/$request.idempotencyKey"),
    );
    await rejects(
      recordFixtureDeliveryOutcome(fixture, unknownDelivery, {
        idempotencyKey: "fixture-outcome-unknown-delivery",
        expectedStreamRevision: indeterminate.event.streamRevision,
      }),
      (error: unknown) => refusedAs(error, "not-found/delivery-unknown/$request.deliveryId"),
    );

    // 十分钟后仍无证据：不再追加事件，而是把静默超时作为阻塞交给 Controller 决断。
    await rejects(
      recordFixtureDeliveryOutcome(
        fixture,
        prepared,
        {
          idempotencyKey: "fixture-outcome-silent",
          expectedStreamRevision: indeterminate.event.streamRevision,
          observedAt: parseUtcInstant("2026-08-29T12:17:00.000Z"),
        },
        { clock: () => parseUtcInstant("2026-08-29T12:17:00.000Z") },
      ),
      (error: unknown) =>
        isWakeflowError(error) &&
        error.reason === "landing-evidence-missing" &&
        error.details?.blocker === "landing-evidence-missing" &&
        error.details.blocker2 === "landing-silence-exceeded",
    );
    const silent = indeterminate;
    await rejects(
      recordFixtureDeliveryOutcome(fixture, prepared, {
        idempotencyKey: "fixture-outcome-resolve-missing",
        expectedStreamRevision: silent.event.streamRevision,
        resolution: { disposition: "accepted", hookRecordId: "missing", rationale: "看到了。" },
      }),
      rejectedWith("resolution-evidence-missing"),
    );
    // 显式解决只认落地记录：同一会话的 stop 记录即使带着相同提示摘要也不是落地证据。
    const stopRecord = await writeUnproducibleHookRecord(
      fixture.workspaceRoot,
      {
        hostId: "codex",
        event: "stop",
        sessionId: fixture.route.rawHandle,
        cwd: fixture.route.windowPath,
        recordedAt: parseUtcInstant("2026-08-29T12:16:00.000Z"),
        promptDigest: computeDeliveryPromptDigest(prepared.permit.prompt),
      },
      "a forged stop record carrying the permit's prompt digest, which the observer writes only on prompts: resolution must still refuse it",
    );
    await rejects(
      recordFixtureDeliveryOutcome(fixture, prepared, {
        idempotencyKey: "fixture-outcome-resolve-stop-record",
        expectedStreamRevision: silent.event.streamRevision,
        resolution: {
          disposition: "accepted",
          hookRecordId: stopRecord.record.recordId,
          rationale: "看到了。",
        },
      }),
      rejectedWith("resolution-evidence-missing"),
    );

    const landed = await landFixturePrompt(
      fixture,
      fixture.route,
      prepared.permit.prompt,
      parseUtcInstant("2026-08-29T12:18:00.000Z"),
    );
    const accepted = await recordFixtureDeliveryOutcome(
      fixture,
      prepared,
      {
        idempotencyKey: "fixture-outcome-landed",
        expectedStreamRevision: silent.event.streamRevision,
        observedAt: parseUtcInstant("2026-08-29T12:19:00.000Z"),
      },
      { clock: () => parseUtcInstant("2026-08-29T12:19:00.000Z") },
    );
    equal(accepted.outcome.disposition, "accepted");
    equal(accepted.outcome.evidenceKind, "hook-record");
    equal(accepted.outcome.hookRecordId, landed.record.recordId);
    equal(accepted.outcome.claimHandling, "retain");
    equal(accepted.target.phase, "host-effect-accepted");
    equal(accepted.next.frontier, "implementation-target-result-import");
    equal(accepted.next.blockers.includes("landing-evidence-missing"), false);
    equal(existsSync(claimPath(fixture)), true);
    await rejects(
      recordFixtureDeliveryOutcome(fixture, prepared, {
        idempotencyKey: "fixture-outcome-after-accept",
        expectedStreamRevision: accepted.event.streamRevision,
      }),
      rejectedWith("target-phase"),
    );
    await rejects(
      rearm(
        fixture,
        prepared.delivery.deliveryId,
        "fixture-rearm-x",
        accepted.event.streamRevision,
      ),
      rejectedWith("target-phase"),
    );
  } finally {
    await cleanupDeliveryWorkspaceFixture(fixture);
  }
});

test("ADR-0027：宿主改动了投递文本——摘要不符但记录带着许可标识，结局 accepted（hook-record-identity）；截断掉身份行的仍是 indeterminate", async () => {
  const fixture = await createDeliveryWorkspaceFixture({ coverAllCriteria: true });
  try {
    const prepared = await prepareFixtureDelivery(fixture);
    const prompt = prepared.permit.prompt;
    // 许可身份行是 prompt 的最后一行，带的就是这次投递的 deliveryId。
    equal(prompt.trimEnd().endsWith(`\n- permitId: ${prepared.delivery.deliveryId}`), true);
    // 截断：最后一行没到，记录里没有身份，摘要也不符——与"什么都没到"一样是 indeterminate。
    await landFixturePrompt(fixture, fixture.route, prompt.slice(0, prompt.lastIndexOf("\n")));
    const pending = await recordFixtureDeliveryOutcome(fixture, prepared);
    equal(pending.outcome.disposition, "indeterminate");
    equal(pending.outcome.evidenceKind, "agent-declaration");
    equal(pending.next.blockers.includes("landing-evidence-missing"), true);
    // 没有引用落地记录的结局不带字符数。
    equal(pending.outcome.landing, null);
    // 改字：整段都到了，宿主把一个字符换成了两个。摘要不符，身份还在。
    const altered = prompt.replace(":", "：：");
    equal(altered === prompt, false);
    equal(computeDeliveryPromptDigest(altered) === prepared.permit.promptDigest, false);
    const landed = await landFixturePrompt(
      fixture,
      fixture.route,
      altered,
      parseUtcInstant("2026-08-29T12:18:00.000Z"),
    );
    const accepted = await recordFixtureDeliveryOutcome(
      fixture,
      prepared,
      {
        idempotencyKey: "fixture-outcome-identity",
        expectedStreamRevision: pending.event.streamRevision,
        observedAt: parseUtcInstant("2026-08-29T12:19:00.000Z"),
      },
      { clock: () => parseUtcInstant("2026-08-29T12:19:00.000Z") },
    );
    equal(accepted.outcome.disposition, "accepted");
    equal(accepted.outcome.evidenceKind, "hook-record-identity");
    equal(accepted.outcome.hookRecordId, landed.record.recordId);
    // 结局直接给出许可与落地记录各有多少字符（ADR-0027 未决 1）：差一个，就是宿主多出来的那个字符。
    const characters = countPromptCharacters(prompt) ?? 0;
    deepEqual(JSON.parse(JSON.stringify(accepted.outcome.landing)), {
      permitCharacters: characters,
      recordCharacters: characters + 1,
    });
    equal(accepted.outcome.claimHandling, "retain");
    equal(accepted.target.phase, "host-effect-accepted");
    equal(accepted.next.frontier, "implementation-target-result-import");
  } finally {
    await cleanupDeliveryWorkspaceFixture(fixture);
  }
});

test("Codex 发送返回摘要直接 accepted；发送前失败释放声明并可 rearm 至上限，之后重新准备新信封", async () => {
  const fixture = await createDeliveryWorkspaceFixture();
  try {
    const prepared = await prepareFixtureDelivery(fixture);
    // 复审 D6：failure 只随没送出去的尝试记录；sent 带 failure 被拒，summary 带凭证被拒。
    await rejects(
      recordFixtureDeliveryOutcome(fixture, prepared, {
        idempotencyKey: "fixture-outcome-failure-on-sent",
        attempt: { status: "sent", failure: { code: "capture-failed", summary: null } },
        readback: { status: "unavailable" },
      }),
      rejectedWith("attempt-failure-unexpected"),
    );
    await rejects(
      recordFixtureDeliveryOutcome(fixture, prepared, {
        idempotencyKey: "fixture-outcome-failure-credential",
        attempt: {
          status: "failed-before-send",
          failure: { code: "capture-failed", summary: "token sk-ant-api03-abcdefghijklmnop1234" },
        },
        readback: { status: "unavailable" },
      }),
      (error: unknown) =>
        isWakeflowError(error) &&
        error.reason === "privacy" &&
        error.path === "$request.attempt.failure.summary",
    );
    const rejected = await recordFixtureDeliveryOutcome(fixture, prepared, {
      attempt: {
        status: "failed-before-send",
        failure: {
          code: "target-not-at-prompt",
          summary: "the target pane shows a dialog or menu instead of its input box",
        },
      },
      readback: { status: "unavailable" },
    });
    equal(rejected.outcome.disposition, "rejected-before-send");
    equal(rejected.outcome.claimHandling, "release-authorized");
    // 失败事实进了事件流里的处置记录（结果投影不复述它）。
    deepEqual(recordedOutcomeFailure(fixture.workspacePath, rejected.outcome.outcomeDigest), {
      code: "target-not-at-prompt",
      summary: "the target pane shows a dialog or menu instead of its input box",
    });
    equal(rejected.target.phase, "host-effect-rejected");
    equal(rejected.next.frontier, "implementation-host-effect-rearm");
    equal(rejected.next.suggestedTool, "wakeflow_rearm_delivery");
    // 被拒之后的重发前沿直接给出要 rearm 的那一份投递。
    equal(rejected.next.subject?.deliveryId, rejected.outcome.deliveryId);
    equal(existsSync(claimPath(fixture)), false, "rejected outcome must release the claim");
    await rejects(
      prepareFixtureDelivery(fixture, {
        idempotencyKey: "fixture-prepare-while-rearmable",
        expectedStreamRevision: rejected.event.streamRevision,
      }),
      rejectedWith("rearm-available"),
    );
    // W17：结局已记录（目标在 host-effect-rejected）之后，同键重放仍是幂等回执并通过结果 Schema：
    // delivery.phase 是签发时的阶段，当前状态只出现在 next。
    const replayedAfterReject = await prepareFixtureDelivery(fixture);
    equal(replayedAfterReject.status, "idempotent");
    equal(replayedAfterReject.delivery.deliveryId, prepared.delivery.deliveryId);
    equal(replayedAfterReject.delivery.phase, "delivery-prepared");
    equal(replayedAfterReject.permit.fence.claimDigest, prepared.permit.fence.claimDigest);
    equal(replayedAfterReject.event.eventId, prepared.event.eventId);
    equal(replayedAfterReject.next.frontier, "implementation-host-effect-rearm");
    equal(replayedAfterReject.next.suggestedTool, "wakeflow_rearm_delivery");
    await rejects(
      rearm(
        fixture,
        "target-delivery_00000000-0000-4000-8000-000000000000",
        "fixture-rearm-unknown",
        rejected.event.streamRevision,
      ),
      rejectedWith("delivery-unknown", "not-found"),
    );

    let streamRevision = rejected.event.streamRevision;
    let permit = prepared.permit;
    for (const generation of [2, 3, 4]) {
      const rearmed = await rearm(
        fixture,
        prepared.delivery.deliveryId,
        `fixture-rearm-${generation}`,
        streamRevision,
      );
      equal(rearmed.status, "rearmed");
      equal(rearmed.rearm.previousGeneration, generation - 1);
      equal(rearmed.rearm.generation, generation);
      equal(rearmed.delivery.deliveryId, prepared.delivery.deliveryId);
      equal(rearmed.delivery.generation, generation);
      equal(rearmed.rearm.kind, "target");
      equal(rearmed.permit.prompt, prepared.permit.prompt);
      equal(rearmed.permit.promptRef, prepared.permit.promptRef);
      equal(rearmed.permit.promptDigest, prepared.permit.promptDigest);
      equal(
        readFileSync(permitPath(fixture, rearmed.permit.promptRef), "utf8"),
        rearmed.permit.prompt,
      );
      const fence = rearmed.permit.fence;
      if (fence === null) throw new Error("Expected a target rearm fence.");
      equal(fence.claimId === permit.fence.claimId, false);
      equal(rearmed.next.frontier, "implementation-host-effect-execution");
      equal(existsSync(claimPath(fixture)), true);
      const claim = (await inspectWorkClaim(fixture.workspaceRoot, fixture.route.windowId)).claim;
      equal(claim?.holder.generation, generation);
      // 同键重放只读不写、返回同一围栏：换代之间是同一条路径，第一代验一次即可。
      if (generation === 2) {
        const replay = await rearm(
          fixture,
          prepared.delivery.deliveryId,
          `fixture-rearm-${generation}`,
          streamRevision,
        );
        equal(replay.status, "idempotent");
        equal(replay.permit.fence?.claimDigest, fence.claimDigest);
      }
      permit = { ...rearmed.permit, fence };
      const rejectedAgain = await recordFixtureDeliveryOutcome(
        fixture,
        {
          ...prepared,
          permit,
          event: rearmed.event,
          delivery: { ...prepared.delivery, generation: rearmed.delivery.generation },
        },
        {
          idempotencyKey: `fixture-outcome-rejected-${generation}`,
          attempt: { status: "failed-before-send" },
          readback: { status: "unavailable" },
        },
      );
      equal(rejectedAgain.outcome.generation, generation);
      equal(rejectedAgain.outcome.disposition, "rejected-before-send");
      equal(existsSync(claimPath(fixture)), false);
      // W17：这一代的结局记录之后，同键重放 rearm 仍是幂等回执，阶段取签发时的 delivery-prepared。
      if (generation === 2) {
        const replayAfterReject = await rearm(
          fixture,
          prepared.delivery.deliveryId,
          `fixture-rearm-${generation}`,
          streamRevision,
        );
        equal(replayAfterReject.status, "idempotent");
        equal(replayAfterReject.rearm.generation, generation);
        equal(replayAfterReject.delivery.phase, "delivery-prepared");
        equal(replayAfterReject.permit.fence?.claimDigest, fence.claimDigest);
        equal(replayAfterReject.next.frontier, "implementation-host-effect-rearm");
        equal(existsSync(claimPath(fixture)), false, "a replay must not take a claim");
      }
      streamRevision = rejectedAgain.event.streamRevision;
    }
    await rejects(
      rearm(fixture, prepared.delivery.deliveryId, "fixture-rearm-5", streamRevision),
      rejectedWith("rearm-limit"),
    );
    const reprepared = await prepareFixtureDelivery(fixture, {
      idempotencyKey: "fixture-prepare-again",
      expectedStreamRevision: streamRevision,
    });
    equal(reprepared.status, "committed");
    equal(reprepared.delivery.deliveryId === prepared.delivery.deliveryId, false);
    equal(reprepared.delivery.generation, 1);
    equal(reprepared.delivery.phase, "delivery-prepared");
    // 目标已换到新信封之后，重放第一代的结局仍返回幂等结果，而不是 delivery-unknown。
    const replayedFirst = await recordFixtureDeliveryOutcome(fixture, prepared, {
      attempt: {
        status: "failed-before-send",
        failure: {
          code: "target-not-at-prompt",
          summary: "the target pane shows a dialog or menu instead of its input box",
        },
      },
      readback: { status: "unavailable" },
    });
    equal(replayedFirst.status, "idempotent");
    equal(replayedFirst.outcome.generation, 1);

    // Codex 宿主：发送调用的返回摘要就是 accepted 证据，无需等待 hook 记录。
    const sentReturn = await recordFixtureDeliveryOutcome(fixture, reprepared, {
      idempotencyKey: "fixture-outcome-send-return",
      attempt: { status: "sent", evidenceDigest: parseSha256Digest(`sha256:${"a".repeat(64)}`) },
      readback: { status: "unavailable" },
    });
    equal(sentReturn.outcome.disposition, "accepted");
    equal(sentReturn.outcome.evidenceKind, "host-send-return");
    equal(sentReturn.target.phase, "host-effect-accepted");
  } finally {
    await cleanupDeliveryWorkspaceFixture(fixture);
  }
});

/** 经真实的观察器在目标会话里写一条 `user-prompt-submit`（RC-26）：Codex 的项目聊天从程序根启动，交回记录标识。 */
async function observeTargetPrompt(
  fixture: Readonly<DeliveryWorkspaceFixture>,
  prompt: string,
  at: string,
): Promise<string> {
  const outcome = await runWakeflowHookObserver({
    profile: CODEX_HOOK_OBSERVATION,
    argv: [WAKEFLOW_HOOK_OBSERVER_MARKER, WAKEFLOW_HOOK_HOST_ARGUMENT, "codex"],
    env: {},
    stdin: JSON.stringify({
      session_id: fixture.route.rawHandle,
      cwd: fixture.workspacePath,
      transcript_path: null,
      hook_event_name: "UserPromptSubmit",
      prompt,
    }),
    clock: () => new Date(at),
  });
  const written = outcome.written[0];
  if (outcome.code !== null || outcome.written.length !== 1 || written === undefined) {
    throw new Error("Expected the observer to write one user-prompt-submit record.");
  }
  return written.recordId;
}

test("落地的下界是信封第一次准备的时刻，重新武装不挪它（1.4.11 tmux 一轮第 19 行）：发送前被拒之后、重新武装之前落地的那次粘贴是下一代的落地；早于准备时刻的记录不算", async () => {
  const fixture = await createDeliveryWorkspaceFixture();
  try {
    const prepared = await prepareFixtureDelivery(fixture);
    // 摘要相符、却早于这份信封的准备时刻（12:05:00）：不算落地，第一代照样记成发送前被拒。
    const older = await observeTargetPrompt(
      fixture,
      prepared.permit.prompt,
      "2026-08-29T12:04:30.000Z",
    );
    const rejected = await recordFixtureDeliveryOutcome(fixture, prepared, {
      attempt: {
        status: "failed-before-send",
        failure: { code: "target-not-at-prompt", summary: "the pane showed a dialog" },
      },
      readback: { status: "unavailable" },
    });
    equal(rejected.outcome.disposition, "rejected-before-send");
    equal(existsSync(claimPath(fixture)), false);
    // 结局记下之后、重新武装之前，同一份 prompt 还是落进了目标会话。
    const landed = await observeTargetPrompt(
      fixture,
      prepared.permit.prompt,
      "2026-08-29T12:07:00.000Z",
    );
    const rearmed = await rearm(
      fixture,
      prepared.delivery.deliveryId,
      "fixture-rearm-landed-before",
      rejected.event.streamRevision,
    );
    equal(rearmed.delivery.generation, 2);
    equal(rearmed.permit.promptDigest, prepared.permit.promptDigest);
    const fence = rearmed.permit.fence;
    if (fence === null) throw new Error("Expected a target rearm fence.");
    const accepted = await recordFixtureDeliveryOutcome(
      fixture,
      {
        ...prepared,
        permit: { ...rearmed.permit, fence },
        event: rearmed.event,
        delivery: { ...prepared.delivery, generation: rearmed.delivery.generation },
      },
      {
        idempotencyKey: "fixture-outcome-landed-before-rearm",
        observedAt: parseUtcInstant("2026-08-29T12:21:00.000Z"),
      },
      { clock: () => parseUtcInstant("2026-08-29T12:21:00.000Z") },
    );
    equal(accepted.outcome.generation, 2);
    equal(accepted.outcome.disposition, "accepted");
    equal(accepted.outcome.evidenceKind, "hook-record");
    // 读的是准备时刻以来最早的那条：重新武装之前落地的那次，而不是更早的那条。
    equal(accepted.outcome.hookRecordId, landed);
    notEqual(accepted.outcome.hookRecordId, older);
    equal(accepted.target.phase, "host-effect-accepted");
  } finally {
    await cleanupDeliveryWorkspaceFixture(fixture);
  }
});

test("Controller 解决：indeterminate 可被显式判为 rejected-before-send 并释放声明", async () => {
  const fixture = await createDeliveryWorkspaceFixture();
  try {
    const prepared = await prepareFixtureDelivery(fixture);
    const indeterminate = await recordFixtureDeliveryOutcome(fixture, prepared);
    equal(indeterminate.outcome.disposition, "indeterminate");
    const hooks = path.join(fixture.workspacePath, hostHookObservationsRootRef("codex"));
    mkdirSync(hooks, { recursive: true, mode: 0o700 });
    const damaged = path.join(hooks, "unrecognized.txt");
    writeFileSync(damaged, "unavailable hook channel", { mode: 0o600 });
    const resolved = await recordFixtureDeliveryOutcome(fixture, prepared, {
      idempotencyKey: "fixture-outcome-resolved",
      expectedStreamRevision: indeterminate.event.streamRevision,
      resolution: { disposition: "rejected-before-send", rationale: "目标会话没有任何新输入。" },
    });
    equal(resolved.outcome.disposition, "rejected-before-send");
    equal(resolved.outcome.evidenceKind, "controller-resolution");
    equal(resolved.outcome.claimHandling, "release-authorized");
    equal(resolved.target.phase, "host-effect-rejected");
    equal(existsSync(claimPath(fixture)), false);
    equal(existsSync(damaged), true);
    unlinkSync(damaged);
    const rearmed = await rearm(
      fixture,
      prepared.delivery.deliveryId,
      "fixture-rearm-after-resolution",
      resolved.event.streamRevision,
    );
    equal(rearmed.rearm.generation, 2);
    equal(JSON.stringify(rearmed).includes(fixture.workspacePath), false);
    // 第二代的静默从它自己的第一次 indeterminate 起算，不沿用第一代的时刻。
    const fence = rearmed.permit.fence;
    if (fence === null) throw new Error("Expected a target rearm fence.");
    const second = {
      ...prepared,
      permit: { ...rearmed.permit, fence },
      event: rearmed.event,
      delivery: { ...prepared.delivery, generation: 2 },
    };
    const secondAt = parseUtcInstant("2026-08-29T12:30:00.000Z");
    const secondIndeterminate = await recordFixtureDeliveryOutcome(
      fixture,
      second,
      { idempotencyKey: "fixture-outcome-2-indeterminate", observedAt: secondAt },
      { clock: () => secondAt },
    );
    equal(secondIndeterminate.outcome.disposition, "indeterminate");
    const retryAt = parseUtcInstant("2026-08-29T12:31:00.000Z");
    await rejects(
      recordFixtureDeliveryOutcome(
        fixture,
        second,
        {
          idempotencyKey: "fixture-outcome-2-retry",
          expectedStreamRevision: secondIndeterminate.event.streamRevision,
          observedAt: retryAt,
        },
        { clock: () => retryAt },
      ),
      (error: unknown) =>
        isWakeflowError(error) &&
        error.reason === "landing-evidence-missing" &&
        error.details?.blocker2 === undefined,
    );
  } finally {
    await cleanupDeliveryWorkspaceFixture(fixture);
  }
});

/** 阅读顺序段：从段头到下一个空行。 */
function readingSection(prompt: string, header: string): readonly string[] {
  const lines = prompt.split("\n");
  const start = lines.indexOf(header);
  if (start === -1) throw new Error(`prompt lacks ${header}`);
  const end = lines.indexOf("", start);
  return lines.slice(start + 1, end === -1 ? undefined : end);
}

/** 带编号的阅读条目：编号去掉后的路径，以及紧跟在它下面的章节行。 */
function readingEntries(
  lines: readonly string[],
): readonly Readonly<{ target: string; sections: string | null }>[] {
  const entries: { target: string; sections: string | null }[] = [];
  for (const line of lines) {
    const numbered = /^\d+\. (.+)$/u.exec(line);
    if (numbered?.[1] !== undefined) entries.push({ target: numbered[1], sections: null });
    else {
      const last = entries.at(-1);
      if (last === undefined) throw new Error(`section line before any entry: ${line}`);
      last.sections = line.trim();
    }
  }
  return entries;
}

/**
 * 阅读顺序从窗口根解析（§13.134，收 §13.133 I7）：夹具的产品仓库是工作区的兄弟目录
 * （`../ProductA`），ledger 也在工作区外（`../wakeflow-ledger`）。任务包、requirement.md、
 * landing.md 与 Demand 状态根都必须从窗口根解析到真实存在的文件，章节列在所在文档下。
 */
function assertReadingOrderResolves(
  prompt: string,
  header: string,
  sectionsLabel: string,
  fixture: Readonly<{ readonly fixtureRoot: string; readonly workspacePath: string }>,
  windowPath: string,
  expectedSections: Readonly<Record<"requirement" | "landing", string | null>>,
): void {
  const executionLabel =
    header === "Read in this order:"
      ? "Execution root (relative to workspace): "
      : "执行目录（相对工作区根）: ";
  const execution = prompt.split("\n").find((line) => line.startsWith(executionLabel));
  ok(execution !== undefined, "the delivery must explicitly select its execution root");
  equal(path.resolve(fixture.workspacePath, execution.slice(executionLabel.length)), windowPath);
  const entries = readingEntries(readingSection(prompt, header));
  const requirementRoot = path.join(
    fixture.fixtureRoot,
    "wakeflow-ledger",
    "requirements",
    PLANNING_REQUIREMENT_ID,
  );
  const resolved = entries.map((entry) => path.resolve(windowPath, entry.target));
  const taskPackage = resolved[0];
  ok(
    taskPackage !== undefined && existsSync(taskPackage),
    `task package path does not resolve from the window: ${entries[0]?.target}`,
  );
  for (const [index, role] of [
    [1, "requirement"],
    [2, "landing"],
  ] as const) {
    equal(resolved[index], path.join(requirementRoot, `${role}.md`), `${role}.md path`);
    ok(existsSync(path.join(requirementRoot, `${role}.md`)));
    equal(
      entries[index]?.sections ?? null,
      expectedSections[role] === null ? null : `${sectionsLabel}: ${expectedSections[role]}`,
      `${role}.md sections`,
    );
  }
  const stateRoot = resolved.at(-1);
  ok(stateRoot !== undefined && existsSync(stateRoot), "state root does not resolve");
  equal(/^\d+\. requirement\.md$/mu.test(prompt), false, "requirement.md must not be bare");
  equal(prompt.includes("requirement.md ("), false, "sections must not hang on requirement.md");
}

test("投递 prompt 的阅读顺序按文档给出从窗口根可解析的需求包路径，章节在所在文档下（§13.134）", async () => {
  for (const [language, header, label] of [
    ["en", "Read in this order:", "sections"],
    ["zh-Hans", "按序阅读:", "章节"],
  ] as const) {
    const fixture = await createDeliveryWorkspaceFixture();
    try {
      const draft = fixture.request.taskPackage;
      if (draft.workType !== "implementation") throw new Error("Expected an implementation draft.");
      const planned = await planFixtureTargetTask(fixture, {
        idempotencyKey: "fixture-plan-sections",
        expectedStreamRevision: 2,
        taskPackage: {
          ...draft,
          sectionAnchors: ["landing-plan", "acceptance-criteria", "code-facts"],
          lineage: { kind: "replacement", replacesTargetTaskId: fixture.targetTaskId },
        },
      });
      const prepared = await prepareFixtureDelivery(fixture, {
        targetTaskId: planned.targetTask.targetTaskId,
        expectedStreamRevision: 3,
        language,
      });
      assertReadingOrderResolves(
        prepared.permit.prompt,
        header,
        label,
        fixture,
        fixture.route.windowPath,
        { requirement: "acceptance-criteria", landing: "landing-plan, code-facts" },
      );
    } finally {
      await cleanupDeliveryWorkspaceFixture(fixture);
    }
  }
});

test("测试投递的 prompt 同样从 Test 窗口根解析需求包文档，不带章节行（§13.134）", async () => {
  const fixture = await createTestDeliveryWorkspaceFixture();
  try {
    const prepared = await prepareFixtureDelivery(
      {
        workspacePath: fixture.workspacePath,
        demandId: fixture.demandId,
        targetTaskId: fixture.testTargetTaskId,
      },
      { expectedStreamRevision: 8, idempotencyKey: "fixture-test-prepare-sections" },
    );
    assertReadingOrderResolves(
      prepared.permit.prompt,
      "按序阅读:",
      "章节",
      fixture,
      fixture.testRoute.windowPath,
      { requirement: null, landing: null },
    );
  } finally {
    await cleanupTestDeliveryWorkspaceFixture(fixture);
  }
});

test("投递查询不完整不能作未落地判断；独立宿主回执仍可证明落地", {
  timeout: 120_000,
}, async (t) => {
  // §13.227：写出并读回一万六千多个记录文件的真实目录树；门里 8 个文件 worker 下贴着上限（84 秒），机器另有
  // 前台负载时超时。按测试标准进隔离道，不放宽超时。
  if (
    loadSensitive(
      t,
      "writes and reads back more than sixteen thousand hook record files; timed out in the gate at eight file workers",
    )
  ) {
    return;
  }
  const fixture = await createDeliveryWorkspaceFixture();
  try {
    const prepared = await prepareFixtureDelivery(fixture);
    const directory = path.join(fixture.workspacePath, hostHookObservationsRootRef("codex"));
    mkdirSync(directory, { recursive: true, mode: 0o700 });
    const files: string[] = [];
    // §13.161：投递读取整个有界集合（HOST_HOOK_RECORDS_MAXIMUM），超出才是不完整。
    for (let index = 0; index < HOST_HOOK_RECORDS_MAXIMUM + 1; index += 1) {
      const record = createHostHookObservation({
        hostId: "codex",
        event: "stop",
        sessionId: fixture.route.rawHandle,
        cwd: fixture.route.windowPath,
        recordedAt: parseUtcInstant("2026-08-29T12:05:10.000Z"),
        turnId: `noise-${index}`,
      });
      const file = path.join(directory, `20260829T120510000Z-stop-${record.recordId}.json`);
      writeFileSync(file, renderDeterministicJsonDocument(parseJsonValue(record)), { mode: 0o600 });
      files.push(file);
    }
    await rejects(
      recordFixtureDeliveryOutcome(fixture, prepared),
      rejectedWith("observation-query-incomplete", "io-failure"),
    );
    equal(existsSync(claimPath(fixture)), true);
    // Retry at the same revision proves the failed observation never appended an outcome.
    for (const file of files) unlinkSync(file);
    // §13.161 B5-1：外来文件名只计 skipped，不再阻断；记录命名却读不出的文件可能藏着落地记录，才阻断。
    const unknown = path.join(directory, "unrecognized.txt");
    writeFileSync(unknown, "not hook evidence", { mode: 0o600 });
    const unreadable = path.join(
      directory,
      "20260829T120510000Z-stop-aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa.json",
    );
    writeFileSync(unreadable, "not hook evidence", { mode: 0o600 });
    await rejects(
      recordFixtureDeliveryOutcome(fixture, prepared),
      rejectedWith("observation-query-unavailable", "io-failure"),
    );
    unlinkSync(unreadable);
    // E2（ADR-0020 决定 2）：交回发送返回值原样，Wakeflow 算它规范 JSON 的 sha256 作为 evidenceDigest，记录只留摘要。
    const sendReturn = { thread_id: "thread-7", message_id: "message-9", status: "ok" };
    const result = await recordFixtureDeliveryOutcome(fixture, prepared, {
      attempt: { status: "sent", sendReturn },
    });
    equal(result.outcome.disposition, "accepted");
    equal(result.outcome.evidenceKind, "host-send-return");
    equal(typeof computeCanonicalJsonSha256Digest(sendReturn), "string");
    equal(
      JSON.stringify(result).includes("message-9"),
      false,
      "the result carries only the digest",
    );
    equal(result.outcome.hookRecordId, null);
    equal(existsSync(unknown), true);
    equal(result.event.streamRevision, prepared.event.streamRevision + 1);
  } finally {
    await cleanupDeliveryWorkspaceFixture(fixture);
  }
});

test("结局按文件引用交回（ADR-0029 决定 4）：助手落盘的 attempt、readback 与观察时刻由引用读回并照常定处置；引用与内联并用、文件内容不合、摘要不符各被拒", async () => {
  const fixture = await createDeliveryWorkspaceFixture();
  try {
    const prepared = await prepareFixtureDelivery(fixture);
    await landFixturePrompt(fixture, fixture.route, prepared.permit.prompt);
    const writeOutcomeFile = (name: string, value: unknown) => {
      const file = `.wakeflow-local/runtime/hosts/codex/observations/helper/${name}.json`;
      const absolute = path.join(fixture.workspacePath, ...file.split("/"));
      mkdirSync(path.dirname(absolute), { recursive: true, mode: 0o700 });
      const text = `${JSON.stringify(value)}\n`;
      writeFileSync(absolute, text, { mode: 0o600 });
      return { file, digest: computeSha256Digest(Buffer.from(text, "utf8")) };
    };
    const request = (outcome: unknown, extra: Record<string, unknown> = {}) =>
      RECORD_DELIVERY_OUTCOME_TOOL.run(
        CODEX_TEST_HOST_RUNTIME,
        {
          root: fixture.workspacePath,
          demandId: fixture.demandId,
          idempotencyKey: "fixture-outcome-by-file",
          expectedStreamRevision: prepared.event.streamRevision,
          deliveryId: prepared.delivery.deliveryId,
          claimDigest: prepared.permit.fence.claimDigest,
          outcome,
          ...extra,
        },
        { clock: () => parseUtcInstant("2026-08-29T12:06:00.000Z") },
      );
    const good = writeOutcomeFile("outcome-good", {
      attempt: { status: "sent" },
      readback: { status: "pending" },
      observedAt: "2026-08-29T12:05:00.000Z",
    });
    // 给了引用就不能再内联任何一项。
    await rejects(
      request(good, { attempt: { status: "sent" } }),
      (error: unknown) => isWakeflowError(error) && error.reason === "outcome-file-and-inline",
    );
    // 文件里只能有那三项，且要合请求 Schema。
    await rejects(
      request(writeOutcomeFile("outcome-extra", { attempt: { status: "sent" }, extra: true })),
      (error: unknown) => isWakeflowError(error) && error.reason === "observation-file-content",
    );
    await rejects(
      request(writeOutcomeFile("outcome-shape", { attempt: { status: "delivered" } })),
      (error: unknown) => isWakeflowError(error) && error.reason === "observation-file-content",
    );
    await rejects(
      request({ ...good, digest: `sha256:${"0".repeat(64)}` }),
      (error: unknown) => isWakeflowError(error) && error.reason === "observation-file-digest",
    );
    // 文件必须直接放在本宿主的助手观察目录里。
    await rejects(
      request({
        ...good,
        file: ".wakeflow-local/runtime/hosts/codex/observations/helper/a/b.json",
      }),
      (error: unknown) => isWakeflowError(error) && error.reason === "observation-file-host",
    );
    const recorded = await request(good);
    equal(recorded.status, "recorded");
    equal(recorded.outcome.disposition, "accepted");
    equal(recorded.outcome.observedAt, "2026-08-29T12:05:00.000Z");
    // 重放不再读文件：同一个键与同一份请求体得到同一条记录。
    rmSync(path.join(fixture.workspacePath, ...good.file.split("/")));
    equal((await request(good)).status, "idempotent");
  } finally {
    await cleanupDeliveryWorkspaceFixture(fixture);
  }
});
