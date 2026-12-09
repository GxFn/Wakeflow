import type { WakeflowHostId } from "../../contracts/vocabulary/wakeflow-host-id.js";
import type { RootedDirectory } from "../../foundation/filesystem/rooted-directory.js";
import { OperationAbortedError } from "../../foundation/node/abort-signal.js";
import type { UtcInstant } from "../../foundation/time/utc-instant.js";
import type { WorkClaim } from "../../governance/delivery/work-claims.js";
import { demandEventLookup } from "../../governance/demand/demand-append.js";
import {
  closeDemandOperationRoot,
  openDemandOperationRoot,
} from "../../governance/demand/demand-operation-authority-context.js";
import type { LocatedDeliveryOutcomeRecordedEvent } from "../../governance/demand/event-sourcing/demand-event-sourcing-repository.js";
import { classifyTargetSessionPrompts } from "../../governance/result/target-session-prompts.js";
import { listHelperNudgeRecords } from "../../kernel/helper-observation-file.js";
import {
  HOST_HOOK_RECORDS_MAXIMUM,
  readHostHookObservationRecord,
  readHostHookObservations,
} from "../../kernel/hook-observations.js";
import type { WindowDeliveryFacts } from "./window-judgment.js";

/**
 * Wakeflow Application / Observation：一个持有认领的窗口的投递事实（1.4.10 设计 4.2 第 8 行、4.3"让它继续"）。
 *
 * 判断要知道：这份认领的投递落地了没有（落地由目标会话的哪一条 hook 记录证明、什么时候）；这份认领的结果导入了
 * 没有；落地之后会话里有几条不是 Controller 发的提示（与评审单元同一个归类：带许可身份的、对得上 Controller 推过的
 * 续跑短句的，都不算），对得上续跑短句的又有几条（推的次数有上限，L07 GP3）；会话从最后一条记录起静了多久。全部从 Demand 的事件流与 hook 记录里读，不打开 Ledger。
 *
 * 这只是判断的旁证：任何读取问题都落成 null（说不出），绝不让 inspect 或 status 失败；只有取消上抛。status 只为
 * 检出没了而持有认领的窗口读它——那一行按落没落地归不同的人；"让它继续"不做成路线。
 */

export interface WindowDeliveryObservationInput {
  readonly root: RootedDirectory;
  readonly hostId: WakeflowHostId;
  readonly claim: Readonly<WorkClaim>;
  readonly now: UtcInstant;
  readonly signal: AbortSignal | undefined;
}

interface Landing {
  readonly recordId: string;
  readonly recordedAt: UtcInstant;
  readonly sessionId: string;
}

/**
 * 这一代投递被接受时点名的落地记录；没有记下发送时为 null（没发出去）。说不出时为 undefined，不能当成没落地（检出没了
 * 的那一行会撤回一份没落地的投递，把它记成发送前被拒）：发出去了而结局是 indeterminate——发送证明不了落地，之后没有
 * 落地记录也证明不了没落地；被接受了却说不出是哪一条——接受的证据不是 hook 记录，或那条记录读不出（过期清掉了、坏了）。
 */
async function landingOf(
  input: Readonly<WindowDeliveryObservationInput>,
  outcomes: readonly Readonly<LocatedDeliveryOutcomeRecordedEvent>[],
): Promise<Readonly<Landing> | null | undefined> {
  const generation = outcomes
    .map((entry) => entry.event.data.outcome)
    .filter((outcome) => outcome.generation === input.claim.holder.generation);
  const accepted = generation.filter((outcome) => outcome.disposition === "accepted").at(-1);
  if (accepted === undefined)
    return generation.at(-1)?.disposition === "indeterminate" ? undefined : null;
  const recordId = accepted.evidence.hookRecordId;
  if (recordId === null) return undefined;
  const read = await readHostHookObservationRecord(input.root, input.hostId, recordId, {
    ...(input.signal === undefined ? {} : { signal: input.signal }),
  });
  return read === null
    ? undefined
    : Object.freeze({
        recordId,
        recordedAt: read.record.recordedAt,
        sessionId: read.record.sessionId,
      });
}

/**
 * 落地之后会话里的记录：不是 Controller 发的提示条数、续跑短句条数，与最后一条记录之后静了多久。推过几次（判断的
 * 上限读它，L07 GP3）数的是：落地的会话里、落地之后、摘要等于这个窗口某条推送记录的提示——助手写下推送记录的
 * 每一种短句都算，重启带过去的那句也在内；三行把关：读全了才数、只读落地的会话、只认这个窗口的推送记录。
 */
async function afterLanding(
  input: Readonly<WindowDeliveryObservationInput>,
  landing: Readonly<Landing>,
): Promise<Readonly<{ outside: number; nudges: number; quietMilliseconds: number }> | null> {
  const signal = input.signal === undefined ? {} : { signal: input.signal };
  const inventory = await readHostHookObservations(
    input.root,
    input.hostId,
    { sessionId: landing.sessionId, since: landing.recordedAt, limit: HOST_HOOK_RECORDS_MAXIMUM },
    signal,
  );
  if (!inventory.complete || inventory.unreadable > 0) return null;
  const records = inventory.records.filter((record) => record.recordId !== landing.recordId);
  const nudges = await listHelperNudgeRecords(input.root, input.hostId, input.signal);
  const prompts = classifyTargetSessionPrompts({
    from: landing.recordedAt,
    until: input.now,
    records: records.filter((record) => record.event === "user-prompt-submit"),
    nudgeDigests: new Set(
      nudges
        .filter((nudge) => nudge.windowId === input.claim.windowId)
        .map((nudge) => nudge.textDigest),
    ),
  });
  const latest = Math.max(
    Date.parse(landing.recordedAt),
    ...records.map((record) => Date.parse(record.recordedAt)),
  );
  return Object.freeze({
    outside: prompts.outsidePrompts,
    nudges: prompts.nudgePrompts,
    quietMilliseconds: Math.max(0, Date.parse(input.now) - latest),
  });
}

async function readDeliveryFacts(
  input: Readonly<WindowDeliveryObservationInput>,
  demandRoot: RootedDirectory,
): Promise<Readonly<WindowDeliveryFacts> | null> {
  const events = demandEventLookup(demandRoot, input.signal);
  const resultImported = (await events.targetResult(input.claim.claimId)) !== null;
  const landing = await landingOf(
    input,
    await events.deliveryOutcomes(input.claim.holder.deliveryId),
  );
  if (landing === undefined) return null;
  if (landing === null) {
    return Object.freeze({
      landing: null,
      resultImported,
      outsidePromptsSinceLanding: 0,
      nudgesSinceLanding: 0,
      quietMilliseconds: 0,
    });
  }
  const after = await afterLanding(input, landing);
  if (after === null) return null;
  return Object.freeze({
    landing: Object.freeze({ recordId: landing.recordId, recordedAt: landing.recordedAt }),
    resultImported,
    outsidePromptsSinceLanding: after.outside,
    nudgesSinceLanding: after.nudges,
    quietMilliseconds: after.quietMilliseconds,
  });
}

export async function observeWindowDelivery(
  input: Readonly<WindowDeliveryObservationInput>,
): Promise<Readonly<WindowDeliveryFacts> | null> {
  let demandRoot: RootedDirectory | null = null;
  try {
    demandRoot = await openDemandOperationRoot(input.root, input.claim.holder.demandId);
    return await readDeliveryFacts(input, demandRoot);
  } catch (error: unknown) {
    if (error instanceof OperationAbortedError || input.signal?.aborted === true) throw error;
    return null;
  } finally {
    if (demandRoot !== null) await closeDemandOperationRoot(demandRoot).catch(() => undefined);
  }
}
