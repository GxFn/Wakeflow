import { deepEqual, equal } from "node:assert/strict";
import { mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";

import { RECORD_DELIVERY_OUTCOME_TOOL } from "../../../src/capabilities/delivery/tool.js";
import { WINDOW_BINDING_TOOL } from "../../../src/capabilities/endpoint/tool.js";
import { computeSha256Digest } from "../../../src/foundation/crypto/sha256.js";
import { encodeUtf8 } from "../../../src/foundation/text/utf8.js";
import { parseUtcInstant } from "../../../src/foundation/time/utc-instant.js";
import { inspectWorkClaim, takeWorkClaim } from "../../../src/governance/delivery/work-claims.js";
import { CLAUDE_CODE_HELPER_BUILD_VALUES } from "../../../src/hosts/claude-code/claude-code-helper-asset-template.js";
import {
  hostHelperObservationsRootRef,
  hostHookObservationsRootRef,
} from "../../../src/kernel/layout.js";
import { renderPromptPermitIdLine } from "../../../src/kernel/prompt-digest.js";
import {
  cleanupDeliveryWorkspaceFixture,
  createDeliveryWorkspaceFixture,
  type DeliveryWorkspaceFixture,
  deliverFixtureTarget,
  fixtureLandingInstant,
  prepareFixtureDelivery,
  recordFixtureDeliveryOutcome,
} from "../../governance/delivery/delivery-workspace.fixture.js";
import {
  importFixtureImplementationResult,
  recordFixtureEvidence,
  registerFixtureControllerWindow,
} from "../../governance/review/controller-implementation-review-decision-service.fixture.js";
import { observeClaudeHook } from "../../support/claude-hook-observer.js";
import { useDisposableDurability } from "../../support/disposable-durability.js";
import { CODEX_TEST_HOST_RUNTIME } from "../../support/host-runtimes.js";
import { writeObservedHookRecord } from "../../support/observed-hook-record.js";
import { DISPOSABLE_WORKSPACE_DURABILITY } from "../../support/prepared-workspace.js";
import {
  at,
  type ClaudeTransport,
  cleanupClaudeWindowDelivery,
  clockAt,
  OLD_PROCESS,
  OLD_SESSION,
  prepareClaudeWindowDelivery,
} from "./claude-window-delivery.fixture.js";

useDisposableDurability();

/**
 * 级别 2（能力）：inspect 结果在判断旁边带出落地之后的外来提示数（1.4.13 J1，open-items H54）。`stalled` 那一行要求
 * 落地之后没有外来提示；Controller 原来只看得到判断，有人在那个会话里说过话之后的 `none` 与别的 `none` 一样。现在
 * 持有认领、这份投递已落地、结果还没导入、会话的记录读得全时，结果带 `sinceLanding.outsidePrompts`：没带 Wakeflow
 * 许可、也对不上这个窗口推过的短句的提示条数，零照实给；没落地、没有认领、落地记录读不到、已导入时没有这个成员（数
 * 不出不是零）。两种 Claude Code 传输一样；Codex 上由 hook 记录证明的落地给出它，只凭发送返回接受的落地不给（没有起点）。
 * 计数与评审单元的 `sessionPrompts` 同一个归类（`classifyTargetSessionPrompts`）。
 */

const PHRASE = (
  JSON.parse(CLAUDE_CODE_HELPER_BUILD_VALUES.__WAKEFLOW_CONTINUE_PHRASES__) as { en: string }
).en;

/** 助手推过一句的记录（与它的 `recordNudge` 同一个形状）。 */
function writeNudgeRecord(
  root: string,
  hostId: "claude-code" | "codex",
  windowId: string,
  text: string,
  stamp: string,
  sentAt: string,
): void {
  const directory = path.join(root, ...hostHelperObservationsRootRef(hostId).split("/"));
  mkdirSync(directory, { recursive: true, mode: 0o700 });
  writeFileSync(
    path.join(directory, `${stamp}-nudge-aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1.json`),
    `${JSON.stringify({
      kind: "WakeflowWindowNudge",
      windowId,
      textDigest: computeSha256Digest(encodeUtf8(text, "$test"), "$test"),
      sentAt,
    })}\n`,
    { mode: 0o600 },
  );
}

/** 结果里的这个成员，复制成普通对象再比较（准入后的值没有原型）；没有这个成员为 `absent`。 */
function sinceLandingOf(
  inspected: Readonly<{ sinceLanding?: Readonly<{ outsidePrompts: number }> }>,
): Readonly<{ outsidePrompts: number }> | "absent" {
  return inspected.sinceLanding === undefined ? "absent" : { ...inspected.sinceLanding };
}

/**
 * 结局点名的落地记录读不到了（过期清掉了）：数不出起点。记录目录里有读不了的条目时 inspect 自己就以
 * `observation-query-unavailable` 拒绝（会话的记录要读全），走不到这个成员；读不全的那一支由
 * `tests/application/observation/window-delivery-facts.test.ts` 直接覆盖。
 */
function removeLandingRecord(root: string, recordId: string): void {
  const hooks = path.join(root, ...hostHookObservationsRootRef("claude-code").split("/"));
  const located = readdirSync(hooks, { recursive: true, encoding: "utf8" }).find((name) =>
    name.includes(recordId),
  );
  if (located === undefined) throw new Error("Expected the landing record's file.");
  rmSync(path.join(hooks, located));
}

for (const transport of ["desktop", "tmux"] as const satisfies readonly ClaudeTransport[]) {
  test(`Claude Code ${transport}：没落地没有这个成员；落地之后为 0，带许可的提示与对得上推送记录的短句不算；记下而没发出的推送不改变 0 与 stalled/continue；一条外来提示之后为 1、两条为 2，桌面上判断变成 nominal/none；落地记录读不到时没有这个成员`, {
    timeout: 60_000,
  }, async () => {
    const delivery = await prepareClaudeWindowDelivery(transport);
    try {
      const { runtime, root, demandId, windowId, cwd, prepared } = delivery;
      // 桌面的一份为这个窗口取的会话清单：会话空闲。tmux 不带观察（这个成员不读在场）。
      const liveness =
        transport === "desktop"
          ? {
              kind: "desktop-sessions",
              source: "session-list",
              windowId,
              sessions: [
                {
                  sessionId: OLD_SESSION,
                  desktopSessionId: `local_${OLD_SESSION}`,
                  status: "idle",
                },
              ],
            }
          : undefined;
      const inspect = async (minute: number) => {
        const inspected = await WINDOW_BINDING_TOOL.run(
          runtime,
          {
            root,
            operation: "inspect",
            windowId,
            ...(liveness === undefined ? {} : { liveness }),
          },
          clockAt(minute),
        );
        if (inspected.kind !== "WakeflowWindowBindingInspection")
          throw new Error("Expected inspect.");
        const { condition, action, reason } = inspected.judgment;
        return {
          verdict: transport === "desktop" ? [condition, action, reason] : null,
          sinceLanding: sinceLandingOf(inspected),
        };
      };
      const say = async (minute: number, prompt: string) => {
        for (const event of ["UserPromptSubmit", "Stop"] as const) {
          const written = await observeClaudeHook({
            event,
            sessionId: OLD_SESSION,
            cwd,
            at: at(minute),
            hostProcessId: OLD_PROCESS,
            ...(event === "UserPromptSubmit" ? { prompt } : {}),
          });
          equal(written.written.length, 1, `the observer wrote the ${event}`);
        }
      };
      const desktopOnly = (verdict: readonly [string, string, string | null]) =>
        transport === "desktop" ? verdict : null;

      // 认领在手，投递签发了还没发出去：没有落地，数不出。
      equal((await inspect(4)).sinceLanding, "absent", "not landed");

      const landing = await observeClaudeHook({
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
          idempotencyKey: "since-landing-outcome",
          deliveryId: prepared.delivery.deliveryId,
          claimDigest: prepared.permit.fence.claimDigest,
          attempt: { status: "sent" },
          readback: { status: "pending" },
          observedAt: at(6),
        },
        clockAt(6),
      );
      equal(recorded.outcome.disposition, "accepted");
      deepEqual(await inspect(7), {
        verdict: desktopOnly(["nominal", "none", null]),
        sinceLanding: { outsidePrompts: 0 },
      });

      // 一条带 Wakeflow 许可身份的提示（重新武装的投递就是这个样子）与一句对得上推送记录的继续：都不是外来的。
      await say(8, `Rearmed delivery.\n${renderPromptPermitIdLine(prepared.delivery.deliveryId)}`);
      writeNudgeRecord(root, "claude-code", windowId, PHRASE, "20260829T120900000Z", at(9));
      await say(9, PHRASE);
      deepEqual(await inspect(20), {
        verdict: desktopOnly(["stalled", "continue", null]),
        sinceLanding: { outsidePrompts: 0 },
      });

      // 记下了一次推送、那一句却没发出去（桌面助手的 `ready` 先记下，Controller 的 `send_message` 没跟上）：会话里没有
      // 提示，计数仍是 0，判断仍让它继续。
      writeNudgeRecord(root, "claude-code", windowId, PHRASE, "20260829T122100000Z", at(21));
      deepEqual(await inspect(22), {
        verdict: desktopOnly(["stalled", "continue", null]),
        sinceLanding: { outsidePrompts: 0 },
      });

      // 有人在那个窗口里说了一句：判断不再让它继续，结果说出有一条；再说一句是两条（是条数，不是有没有）。
      await say(23, "Also check the logs.");
      deepEqual(await inspect(34), {
        verdict: desktopOnly(["nominal", "none", null]),
        sinceLanding: { outsidePrompts: 1 },
      });
      await say(35, "And the README.");
      deepEqual(await inspect(46), {
        verdict: desktopOnly(["nominal", "none", null]),
        sinceLanding: { outsidePrompts: 2 },
      });

      // 落地记录读不到了：没有起点，数不出，不是零。
      const landingRecordId = landing.written[0]?.recordId;
      if (landingRecordId === undefined) throw new Error("Expected the landing record.");
      removeLandingRecord(root, landingRecordId);
      equal((await inspect(47)).sinceLanding, "absent", "landing record unreadable");
    } finally {
      await cleanupClaudeWindowDelivery(delivery);
    }
  });
}

const CODEX_INSPECTED_AT = parseUtcInstant("2026-08-29T12:08:00.000Z");

async function codexSinceLanding(
  fixture: Readonly<DeliveryWorkspaceFixture>,
  instant = CODEX_INSPECTED_AT,
): Promise<Readonly<{ claim: string; sinceLanding: unknown }>> {
  const inspected = await WINDOW_BINDING_TOOL.run(
    CODEX_TEST_HOST_RUNTIME,
    { root: fixture.workspacePath, operation: "inspect", windowId: fixture.route.windowId },
    { clock: () => instant, durability: DISPOSABLE_WORKSPACE_DURABILITY },
  );
  if (inspected.kind !== "WakeflowWindowBindingInspection") throw new Error("Expected inspect.");
  return {
    claim: inspected.claim.status,
    sinceLanding: sinceLandingOf(inspected),
  };
}

function codexPrompt(fixture: Readonly<DeliveryWorkspaceFixture>, seconds: number, text: string) {
  return writeObservedHookRecord(fixture.workspaceRoot, {
    hostId: "codex",
    event: "user-prompt-submit",
    sessionId: fixture.route.rawHandle,
    cwd: fixture.route.windowPath,
    at: parseUtcInstant(
      new Date(Date.parse(fixtureLandingInstant(1)) + seconds * 1000).toISOString(),
    ),
    prompt: text,
  });
}

test("Codex：hook 记录证明的落地给出计数（许可与推送不算，外来的算）；导入之后认领释放了没有，导入了而认领还在也没有", {
  timeout: 60_000,
}, async () => {
  const fixture = await createDeliveryWorkspaceFixture();
  try {
    await registerFixtureControllerWindow(fixture);
    const delivered = await deliverFixtureTarget(fixture);
    deepEqual(await codexSinceLanding(fixture), {
      claim: "held",
      sinceLanding: { outsidePrompts: 0 },
    });
    await codexPrompt(
      fixture,
      30,
      `Rearmed delivery.\n${renderPromptPermitIdLine(delivered.prepared.delivery.deliveryId)}`,
    );
    writeNudgeRecord(
      fixture.workspacePath,
      "codex",
      fixture.route.windowId,
      "Continue.",
      "20260829T120600000Z",
      "2026-08-29T12:06:00.000Z",
    );
    await codexPrompt(fixture, 60, "Continue.");
    deepEqual((await codexSinceLanding(fixture)).sinceLanding, { outsidePrompts: 0 });
    await codexPrompt(fixture, 90, "Also check the logs.");
    deepEqual((await codexSinceLanding(fixture)).sinceLanding, { outsidePrompts: 1 });

    // 导入释放认领：没有认领，没有这个成员。
    const claim = (await inspectWorkClaim(fixture.workspaceRoot, fixture.route.windowId)).claim;
    if (claim === null) throw new Error("Expected a work claim.");
    const imported = await importFixtureImplementationResult(fixture, delivered, {
      evidence: await recordFixtureEvidence(fixture),
    });
    equal(imported.status, "committed");
    const after = parseUtcInstant("2026-08-29T12:11:00.000Z");
    deepEqual(await codexSinceLanding(fixture, after), { claim: "absent", sinceLanding: "absent" });
    // 结果事件已提交、认领还没释放（两步之间断了）：认领在手而结果已导入，也没有这个成员。
    await takeWorkClaim(fixture.workspaceRoot, claim);
    deepEqual(await codexSinceLanding(fixture, after), { claim: "held", sinceLanding: "absent" });
  } finally {
    await cleanupDeliveryWorkspaceFixture(fixture);
  }
});

test("Codex：只凭发送返回接受的落地没有落地记录当起点，没有这个成员；没发出去之前也没有", {
  timeout: 60_000,
}, async () => {
  const fixture = await createDeliveryWorkspaceFixture();
  try {
    const prepared = await prepareFixtureDelivery(fixture);
    deepEqual(await codexSinceLanding(fixture), { claim: "held", sinceLanding: "absent" });
    const recorded = await recordFixtureDeliveryOutcome(fixture, prepared, {
      attempt: {
        status: "sent",
        sendReturn: { thread_id: "thread-7", message_id: "message-9", status: "ok" },
      },
    });
    equal(recorded.outcome.disposition, "accepted");
    equal(recorded.outcome.evidenceKind, "host-send-return");
    await codexPrompt(fixture, 30, "Also check the logs.");
    deepEqual(await codexSinceLanding(fixture), { claim: "held", sinceLanding: "absent" });
  } finally {
    await cleanupDeliveryWorkspaceFixture(fixture);
  }
});
