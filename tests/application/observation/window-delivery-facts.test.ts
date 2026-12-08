import { deepEqual, equal } from "node:assert/strict";
import { test } from "node:test";

import { observeWindowDelivery } from "../../../src/application/observation/window-delivery-facts.js";
import { WINDOW_STALL_QUIET_MILLISECONDS } from "../../../src/application/observation/window-judgment.js";
import { createWakeflowDurableId } from "../../../src/contracts/identity/wakeflow-durable-id.js";
import { parseUtcInstant } from "../../../src/foundation/time/utc-instant.js";
import { inspectWorkClaim } from "../../../src/governance/delivery/work-claims.js";
import {
  cleanupDeliveryWorkspaceFixture,
  createDeliveryWorkspaceFixture,
  deliverFixtureTarget,
  fixtureLandingInstant,
  prepareFixtureDelivery,
} from "../../governance/delivery/delivery-workspace.fixture.js";
import { useDisposableDurability } from "../../support/disposable-durability.js";
import { writeObservedHookRecord } from "../../support/observed-hook-record.js";

useDisposableDurability();

/**
 * 级别 2（能力；放在 `application` 下是因为被测的是观察层的读法，夹具经公共工具准备投递）：持有认领的窗口的投递
 * 事实（1.4.10 设计 4.2 第 8 行）。准备 → 落地 → accepted 之后，读出落地的那条 hook 记录与时刻、结果还没导入、
 * 落地之后不是 Controller 发的提示条数（会话里多一条不带许可身份的提示即一条）与会话静了多久；还没落地的投递没有
 * 落地；持有者的 Demand 读不出时说不出（null），不让 inspect 失败。
 */

test("落地之后：落地记录与时刻、结果未导入、外来提示与静默按会话里落地之后的记录算；还没落地没有落地；读不出为 null", {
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
      { landing: null, resultImported: false, outsidePromptsSinceLanding: 0, quietMilliseconds: 0 },
    );
    equal(pending.delivery.generation, 1);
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
  } finally {
    await cleanupDeliveryWorkspaceFixture(landedFixture);
  }
});
