import { deepEqual, equal } from "node:assert/strict";
import { mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";

import {
  earlierBindingDeliveryOfAggregate,
  observeWindowDelivery,
} from "../../../src/application/observation/window-delivery-facts.js";
import { WINDOW_STALL_QUIET_MILLISECONDS } from "../../../src/application/observation/window-judgment.js";
import { WINDOW_BINDING_TOOL } from "../../../src/capabilities/endpoint/tool.js";
import { createWakeflowDurableId } from "../../../src/contracts/identity/wakeflow-durable-id.js";
import { computeSha256Digest } from "../../../src/foundation/crypto/sha256.js";
import { encodeUtf8 } from "../../../src/foundation/text/utf8.js";
import { parseUtcInstant } from "../../../src/foundation/time/utc-instant.js";
import { inspectWorkClaim } from "../../../src/governance/delivery/work-claims.js";
import type { DemandEventSourcingAggregate } from "../../../src/governance/demand/event-sourcing/demand-event-sourcing-aggregate.js";
import {
  prepareDeliveryInDemandAggregateState,
  recordDeliveryOutcomeInDemandAggregateState,
} from "../../../src/governance/demand/model/demand-aggregate-state-delivery.js";
import { planTargetTaskInDemandAggregateState } from "../../../src/governance/demand/model/demand-aggregate-state-lifecycle.js";
import type { DemandAggregateState } from "../../../src/governance/demand/model/demand-aggregate-state-model.js";
import { createInitialDemandAggregateState } from "../../../src/governance/demand/model/demand-aggregate-state-wire.js";
import {
  hostHelperObservationsRootRef,
  hostHookObservationsRootRef,
} from "../../../src/kernel/layout.js";
import {
  cleanupDeliveryWorkspaceFixture,
  createDeliveryWorkspaceFixture,
  deliverFixtureTarget,
  fixtureLandingInstant,
  prepareFixtureDelivery,
  recordFixtureDeliveryOutcome,
  replaceFixtureWindowRoute,
} from "../../governance/delivery/delivery-workspace.fixture.js";
import {
  createDeliveryEnvelopeFixture,
  createDeliveryOutcomeFixture,
  createWorkClaimFixture,
  DELIVERY_BINDING_ID,
} from "../../governance/delivery/delivery-records.fixture.js";
import {
  createTaskPackageFixture,
  TASKING_AUTHORITY_DIGEST,
  TASKING_DEMAND_ID,
} from "../../governance/tasking/task-package.fixture.js";
import { useDisposableDurability } from "../../support/disposable-durability.js";
import { CODEX_TEST_HOST_RUNTIME } from "../../support/host-runtimes.js";
import { DISPOSABLE_WORKSPACE_DURABILITY } from "../../support/prepared-workspace.js";
import { writeObservedHookRecord } from "../../support/observed-hook-record.js";

useDisposableDurability();

/**
 * 级别 2（能力；放在 `application` 下是因为被测的是观察层的读法，夹具经公共工具准备投递）：持有认领的窗口的投递
 * 事实（1.4.10 设计 4.2 第 8 行）。准备 → 落地 → accepted 之后，读出落地的那条 hook 记录与时刻、结果还没导入、
 * 落地之后不是 Controller 发的提示条数（会话里多一条不带许可身份的提示即一条）与会话静了多久；还没落地的投递没有
 * 落地；持有者的 Demand 读不出时说不出（null），不让 inspect 失败。推过几次（判断的上限读它）只数三行放过的提示：
 * 记录读全了、在落地的那个会话里、摘要对得上这个窗口的推送记录（助手的推送记录照它的形状直接写成文件）。
 */

test("落地之后：落地记录与时刻、结果未导入、外来提示与静默按会话里落地之后的记录算；还没发出去没有落地；发出去了而结局未定、读不出为 null", {
  timeout: 60_000,
}, async () => {
  const fixture = await createDeliveryWorkspaceFixture();
  try {
    const windowId = fixture.route.windowId;
    const pending = await prepareFixtureDelivery(fixture);
    const claimed = (await inspectWorkClaim(fixture.workspaceRoot, windowId)).claim;
    if (claimed === null) throw new Error("Expected a work claim.");
    const now = parseUtcInstant("2026-08-29T12:30:00.000Z");
    deepEqual(
      await observeWindowDelivery({
        root: fixture.workspaceRoot,
        hostId: "codex",
        claim: claimed,
        now,
        signal: undefined,
      }),
      {
        landing: null,
        resultImported: false,
        outsidePromptsSinceLanding: 0,
        nudgesSinceLanding: 0,
        quietMilliseconds: 0,
      },
    );
    equal(pending.delivery.generation, 1);
    // 发出去了、没有落地记录：结局是 indeterminate，认领还在。发送证明不了落地，之后没有记录也证明不了没落地：说不出
    // （null），不是"没落地"——检出没了的窗口因此请使用者，不把一份发出去的投递记成发送前被拒（1.4.12 E3b）。
    const sent = await recordFixtureDeliveryOutcome(fixture, pending);
    equal(sent.outcome.disposition, "indeterminate");
    equal(
      await observeWindowDelivery({
        root: fixture.workspaceRoot,
        hostId: "codex",
        claim: claimed,
        now,
        signal: undefined,
      }),
      null,
      "a sent delivery with no landing record says nothing",
    );
  } finally {
    await cleanupDeliveryWorkspaceFixture(fixture);
  }

  const landedFixture = await createDeliveryWorkspaceFixture();
  try {
    const windowId = landedFixture.route.windowId;
    const delivered = await deliverFixtureTarget(landedFixture);
    const claim = (await inspectWorkClaim(landedFixture.workspaceRoot, windowId)).claim;
    if (claim === null) throw new Error("Expected a work claim.");
    const landedAt = fixtureLandingInstant(1);
    const now = parseUtcInstant(
      new Date(Date.parse(landedAt) + WINDOW_STALL_QUIET_MILLISECONDS + 1000).toISOString(),
    );
    const observe = (at = now) =>
      observeWindowDelivery({
        root: landedFixture.workspaceRoot,
        hostId: "codex",
        claim,
        now: at,
        signal: undefined,
      });
    deepEqual(await observe(), {
      landing: { recordId: delivered.landed.record.recordId, recordedAt: landedAt },
      resultImported: false,
      outsidePromptsSinceLanding: 0,
      nudgesSinceLanding: 0,
      quietMilliseconds: WINDOW_STALL_QUIET_MILLISECONDS + 1000,
    });
    // 使用者在目标窗口里说了一句：一条外来提示，静默从它算起。
    const spoken = parseUtcInstant(new Date(Date.parse(landedAt) + 60_000).toISOString());
    await writeObservedHookRecord(landedFixture.workspaceRoot, {
      hostId: "codex",
      event: "user-prompt-submit",
      sessionId: landedFixture.route.rawHandle,
      cwd: landedFixture.route.windowPath,
      at: spoken,
      prompt: "Also check the logs.",
    });
    const after = await observe();
    deepEqual(
      [after?.outsidePromptsSinceLanding, after?.quietMilliseconds],
      [1, Date.parse(now) - Date.parse(spoken)],
    );
    // 持有者的 Demand 不在活动根下：说不出。
    equal(
      await observeWindowDelivery({
        root: landedFixture.workspaceRoot,
        hostId: "codex",
        claim: {
          ...claim,
          holder: { ...claim.holder, demandId: createWakeflowDurableId("demand") },
        },
        now,
        signal: undefined,
      }),
      null,
    );
    // 被接受了而落地的那条记录读不出（过期清掉了）：落了地却说不出是哪一条，也是说不出（null），不是"没落地"
    // ——检出没了的窗口因此请使用者，不去撤回一份已被接受的投递（1.4.12 E3b）。
    const hooks = path.join(
      landedFixture.workspacePath,
      ...hostHookObservationsRootRef("codex").split("/"),
    );
    const landingFile = readdirSync(hooks, { recursive: true, encoding: "utf8" }).find((name) =>
      name.includes(delivered.landed.record.recordId),
    );
    if (landingFile === undefined) throw new Error("Expected the landing record's file.");
    rmSync(path.join(hooks, landingFile));
    equal(await observe(), null, "an accepted delivery whose landing record is gone says nothing");
  } finally {
    await cleanupDeliveryWorkspaceFixture(landedFixture);
  }
});

test("推过几次只数三行放过的：别的窗口的推送记录不认、换上来的会话里的提示不数、记录读不全说不出（1.4.12 E1a）", {
  timeout: 60_000,
}, async () => {
  const fixture = await createDeliveryWorkspaceFixture();
  try {
    const { windowId, rawHandle, windowPath } = fixture.route;
    const delivered = await deliverFixtureTarget(fixture);
    const claim = (await inspectWorkClaim(fixture.workspaceRoot, windowId)).claim;
    if (claim === null) throw new Error("Expected a work claim.");
    const landedAt = Date.parse(fixtureLandingInstant(1));
    const later = (seconds: number) =>
      parseUtcInstant(new Date(landedAt + seconds * 1000).toISOString());
    const observe = () =>
      observeWindowDelivery({
        root: fixture.workspaceRoot,
        hostId: "codex",
        claim,
        now: later(3600),
        signal: undefined,
      });
    const counts = async () => {
      const facts = await observe();
      return [facts?.nudgesSinceLanding, facts?.outsidePromptsSinceLanding];
    };
    // 助手推过两句：一句推给这个窗口，一句推给别的窗口（形状与它的 `recordNudge` 一样）。
    const helperDirectory = path.join(
      fixture.workspacePath,
      ...hostHelperObservationsRootRef("codex").split("/"),
    );
    mkdirSync(helperDirectory, { recursive: true, mode: 0o700 });
    const nudged = [
      [windowId, "Please continue.", "20260829T120600000Z", "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1"],
      [
        createWakeflowDurableId("window"),
        "Keep going.",
        "20260829T120610000Z",
        "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2",
      ],
    ] as const;
    for (const [nudgedWindow, text, stamp, uuid] of nudged) {
      writeFileSync(
        path.join(helperDirectory, `${stamp}-nudge-${uuid}.json`),
        `${JSON.stringify({
          kind: "WakeflowWindowNudge",
          windowId: nudgedWindow,
          textDigest: computeSha256Digest(encodeUtf8(text, "$test"), "$test"),
          sentAt: later(30),
        })}\n`,
        { mode: 0o600 },
      );
    }
    const say = (sessionId: string, seconds: number, prompt: string) =>
      writeObservedHookRecord(fixture.workspaceRoot, {
        hostId: "codex",
        event: "user-prompt-submit",
        sessionId,
        cwd: windowPath,
        at: later(seconds),
        prompt,
      });
    await say(rawHandle, 60, "Please continue.");
    deepEqual(await counts(), [1, 0]);
    // 别的窗口推过的那一句落进这个会话：不是推给它的，算外来提示。
    await say(rawHandle, 120, "Keep going.");
    deepEqual(await counts(), [1, 1], "a nudge record of another window does not count");
    // 线程归档、认领释放，窗口换上一个新会话，新会话里也说了推过的那一句：只数落地的那个会话。
    const released = await WINDOW_BINDING_TOOL.run(
      CODEX_TEST_HOST_RUNTIME,
      {
        root: fixture.workspacePath,
        operation: "release-claim",
        windowId,
        expectedClaimDigest: delivered.prepared.permit.fence.claimDigest,
        evidence: { liveness: { kind: "codex-thread", status: "archived" } },
      },
      { clock: () => later(170), durability: DISPOSABLE_WORKSPACE_DURABILITY },
    );
    equal(
      released.kind === "WakeflowWindowBindingMutation" && released.disposition,
      "claim-released",
    );
    const replaced = await replaceFixtureWindowRoute(fixture, windowId, {
      value: "codex-host-thread:after-landing",
      uuid: "c7c7c7c7-c7c7-47c7-87c7-c7c7c7c7c7c7",
      observedAt: later(180),
      registeredAt: later(181),
    });
    await say(replaced.rawHandle, 240, "Please continue.");
    deepEqual(await counts(), [1, 1], "another session's prompt does not count");
    // 落地记录所在的目录里多出一个读不了的条目（记录的位置上是个目录）：记录可能没读全，说不出。
    const hooks = path.join(
      fixture.workspacePath,
      ...hostHookObservationsRootRef("codex").split("/"),
    );
    const located = readdirSync(hooks, { recursive: true, encoding: "utf8" }).find((name) =>
      name.includes(delivered.landed.record.recordId),
    );
    if (located === undefined) throw new Error("Expected the landing record's file.");
    mkdirSync(path.join(hooks, path.dirname(located), "unreadable-entry"));
    equal(await observe(), null, "an incomplete read says nothing");
  } finally {
    await cleanupDeliveryWorkspaceFixture(fixture);
  }
});

test("换绑之后等新信封的目标经 Demand 自己的读：说不定的投递也找得到，绑定没换找不到；结束了的 Demand 没有（1.4.12 E3c，第二评审 T3 与第二眼）", () => {
  const claim = createWorkClaimFixture();
  const envelope = createDeliveryEnvelopeFixture({ claim });
  const planned = planTargetTaskInDemandAggregateState(
    createInitialDemandAggregateState(TASKING_DEMAND_ID, TASKING_AUTHORITY_DIGEST),
    createTaskPackageFixture(),
  );
  const indeterminate = recordDeliveryOutcomeInDemandAggregateState(
    prepareDeliveryInDemandAggregateState(planned, envelope),
    createDeliveryOutcomeFixture({
      claim,
      envelope,
      disposition: "indeterminate",
      readbackStatus: "unavailable",
    }),
  );
  const target = indeterminate.targetTasks[0];
  if (target?.phase !== "host-effect-indeterminate") throw new Error("Expected indeterminate.");
  const of = (state: Readonly<DemandAggregateState>, bindingId: string) =>
    earlierBindingDeliveryOfAggregate(
      {
        demandId: TASKING_DEMAND_ID,
        streamRevision: 4,
        state,
      } as unknown as DemandEventSourcingAggregate,
      target.windowId,
      bindingId,
    );
  const rebound = "window_binding_92929292-9292-4292-8292-929292929292";
  deepEqual(JSON.parse(JSON.stringify(of(indeterminate, rebound))), {
    demandId: TASKING_DEMAND_ID,
    streamRevision: 4,
    targetTaskId: target.targetTaskId,
    workType: "implementation",
  });
  equal(of(indeterminate, DELIVERY_BINDING_ID), null);
  equal(of({ ...indeterminate, lifecycle: "completed" }, rebound), null);
});
