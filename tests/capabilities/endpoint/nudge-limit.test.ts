import { deepEqual, equal, ok } from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";

import { RECORD_DELIVERY_OUTCOME_TOOL } from "../../../src/capabilities/delivery/tool.js";
import { WINDOW_BINDING_TOOL } from "../../../src/capabilities/endpoint/tool.js";
import { computeSha256Digest } from "../../../src/foundation/crypto/sha256.js";
import { encodeUtf8 } from "../../../src/foundation/text/utf8.js";
import { CLAUDE_CODE_HELPER_BUILD_VALUES } from "../../../src/hosts/claude-code/claude-code-helper-asset-template.js";
import { hostHelperObservationsRootRef } from "../../../src/kernel/layout.js";
import { observeClaudeHook } from "../../support/claude-hook-observer.js";
import { useDisposableDurability } from "../../support/disposable-durability.js";
import {
  at,
  briefOf,
  cleanupClaudeWindowDelivery,
  clockAt,
  OLD_PROCESS,
  OLD_SESSION,
  prepareClaudeWindowDelivery,
} from "./claude-window-delivery.fixture.js";

useDisposableDurability();

/**
 * 级别 2（能力）：推继续的话有上限（1.4.12 批 E1a，L07 GP3）。桌面传输上一份落地了、结果没回来的投递，窗口空闲、
 * 静够了：inspect 让它继续；Controller 照步骤推一次（助手留下推过的记录，目标会话里那一句经真实的观察器写下提交
 * 记录），它又停下、又静够了，再让它继续——推到第三次之后同样的情形请使用者（`nudges-exhausted`），不再推。次数从
 * 已有的记录数：落地之后目标会话里对得上推过的那一句的提交条数。
 */

const PHRASE = (
  JSON.parse(CLAUDE_CODE_HELPER_BUILD_VALUES.__WAKEFLOW_CONTINUE_PHRASES__) as {
    en: string;
  }
).en;

test("桌面：落地之后推过三次继续的话、它又静下来，判断请使用者（nudges-exhausted），之前的每一次都让它继续", {
  timeout: 60_000,
}, async () => {
  const delivery = await prepareClaudeWindowDelivery("desktop");
  try {
    const { runtime, root, demandId, windowId, cwd, prepared } = delivery;
    await observeClaudeHook({
      event: "UserPromptSubmit",
      sessionId: OLD_SESSION,
      cwd,
      at: at(5),
      hostProcessId: OLD_PROCESS,
      prompt: prepared.permit.prompt,
    });
    const recorded = await RECORD_DELIVERY_OUTCOME_TOOL.run(
      runtime,
      {
        root,
        demandId,
        idempotencyKey: "nudge-limit-outcome",
        deliveryId: prepared.delivery.deliveryId,
        claimDigest: prepared.permit.fence.claimDigest,
        attempt: { status: "sent" },
        readback: { status: "pending" },
        observedAt: at(6),
      },
      clockAt(6),
    );
    equal(recorded.outcome.disposition, "accepted");
    const liveness = {
      kind: "desktop-sessions",
      source: "session-list",
      windowId,
      sessions: [
        { sessionId: OLD_SESSION, desktopSessionId: `local_${OLD_SESSION}`, status: "idle" },
      ],
    };
    const judged = async (minute: number) => {
      const inspected = await WINDOW_BINDING_TOOL.run(
        runtime,
        { root, operation: "inspect", windowId, liveness },
        clockAt(minute),
      );
      if (inspected.kind !== "WakeflowWindowBindingInspection")
        throw new Error("Expected inspect.");
      const { condition, action, reason, steps } = inspected.judgment;
      return { verdict: [condition, action, reason], steps: steps.map(briefOf) };
    };
    const helperDirectory = path.join(
      root,
      ...hostHelperObservationsRootRef("claude-code").split("/"),
    );
    mkdirSync(helperDirectory, { recursive: true, mode: 0o700 });
    const textDigest = computeSha256Digest(encodeUtf8(PHRASE, "$test"), "$test");

    for (const [index, minute] of [16, 28, 40].entries()) {
      const before = await judged(minute);
      deepEqual(before.verdict, ["stalled", "continue", null], `before nudge ${index + 1}`);
      ok(before.steps.includes("helper:nudge"), before.steps.join(", "));
      // 照步骤推一次：助手写下推过的记录（与它的 `recordNudge` 同一个形状），那一句落进目标会话，它答完又停下。
      writeFileSync(
        path.join(
          helperDirectory,
          `20260829T12${minute}00000Z-nudge-aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa0${index}.json`,
        ),
        `${JSON.stringify({ kind: "WakeflowWindowNudge", windowId, textDigest, sentAt: at(minute) })}\n`,
        { mode: 0o600 },
      );
      for (const event of ["UserPromptSubmit", "Stop"] as const) {
        const written = await observeClaudeHook({
          event,
          sessionId: OLD_SESSION,
          cwd,
          at: at(minute + 1),
          hostProcessId: OLD_PROCESS,
          ...(event === "UserPromptSubmit" ? { prompt: PHRASE } : {}),
        });
        equal(written.written.length, 1, `the observer wrote the nudge's ${event}`);
      }
    }
    deepEqual(await judged(52), {
      verdict: ["stalled", "ask-user", "nudges-exhausted"],
      steps: ["ask-user:nudges-exhausted"],
    });
  } finally {
    await cleanupClaudeWindowDelivery(delivery);
  }
});
