import type { WakeflowDurableId } from "../../contracts/identity/wakeflow-durable-id.js";
import type { WakeflowErrorCode } from "../../contracts/vocabulary/wakeflow-error-code.js";
import type { Sha256Digest } from "../../foundation/crypto/sha256.js";
import type { RootedDirectory } from "../../foundation/filesystem/rooted-directory.js";
import { signalOptions } from "../../foundation/node/abort-signal.js";
import { fail } from "../../kernel/error.js";
import { deriveDemandCommitId } from "../../kernel/ids.js";
import type { WakeflowArtifactWriterStamp } from "../../kernel/wakeflow-artifact-identity.js";
import type { DeliveryEnvelope } from "../delivery/delivery-envelope.js";
import {
  closeDemandOperationAuthorityContext,
  type DemandOperationAuthorityContext,
  DemandOperationAuthorityContextError,
  failDemandOperationContext,
  failIfDemandArchived,
  openDemandOperationAuthorityContext,
} from "./demand-operation-authority-context.js";
import type { DemandEventSourcingAggregate } from "./event-sourcing/demand-event-sourcing-aggregate.js";
import {
  DemandEventSourcingCommandHandlerError,
  type DemandEventSourcingCommandHandlerErrorReason,
  executeDemandEventSourcingCommand,
} from "./event-sourcing/demand-event-sourcing-command-handler.js";
import type { DemandEventSourcingCommand } from "./event-sourcing/demand-event-sourcing-decider.js";
import type { DemandUncommittedEvent } from "./event-sourcing/demand-event-sourcing-event.js";
import {
  type AuditedDemandTargetResultHistory,
  DemandEventSourcingRepository,
  DemandEventSourcingRepositoryError,
  type LocatedDeliveryOutcomeRecordedEvent,
  type LocatedDeliveryPreparedEvent,
  type LocatedTargetResultRecordedEvent,
  type LocatedTargetTaskPlannedEvent,
} from "./event-sourcing/demand-event-sourcing-repository.js";
import { upcastDemandEventSourcingStoredEvent } from "./event-sourcing/demand-event-sourcing-upcaster.js";
import {
  computeDemandEventStreamCommitDigest,
  type DemandEventStreamCommit,
} from "./event-sourcing/demand-event-stream-commit.js";

/**
 * Wakeflow Governance / Demand：幂等追加的协议，只此一份（ADR-0013 决定 C，ADR-0012 决定 D2；层次计划 §7）。
 *
 * 一次追加型调用在 Demand 的事件流上做的事：由幂等键派生提交身份；键已绑定一条提交时核对请求摘要与提交种类、
 * 交给切片重放；否则核对调用方给的流修订（没给就按打开时的当前修订，ADR-0029 决定 3）、请切片决定、经命令
 * 处理器追加；决定或追加失败时按逆序撤回切片登记的补偿；同键的并发赢家先落账时同样走重放。命令处理器的失败
 * 只在这里翻译一次。本模块与 Demand 存储同在 governance，直接用仓储，不经内核端口；刷新、路由 `next`、宿主
 * 与结果准入绑定在 application（`application/command/demand-append-tool.ts`）。生命周期的追加不走这里。
 */

/** 追加请求里外壳读的三项：生成的请求类型自带品牌，外壳不再解析（open-items L22）。 */
export interface DemandAppendRequest {
  readonly demandId: WakeflowDurableId<"demand">;
  readonly idempotencyKey: string;
  readonly expectedStreamRevision?: number | undefined;
}

/** 这次追加的身份；切片只用它里面的值派生事件与声明身份，重试才落在同一条提交上。 */
export interface DemandAppendBinding {
  readonly demandId: WakeflowDurableId<"demand">;
  readonly commitId: WakeflowDurableId<"demand-event-commit">;
  readonly idempotencyKey: string;
  readonly requestDigest: Sha256Digest;
  /** 调用方给的流修订；没给就是打开 Demand 时的当前修订。 */
  readonly expectedStreamRevision: number;
}

export type DemandAppendEventType = DemandUncommittedEvent["eventType"];

/** 一条提交里第一个事件，按工具认得的种类收窄过。 */
export type DemandAppendEvent<EventType extends DemandAppendEventType> = Readonly<
  Extract<DemandUncommittedEvent, { readonly eventType: EventType }>
>;

/** 登记一项补偿：决定或追加失败时按登记的逆序调用，每项自己的失败被吞掉，原来的失败照旧上抛。 */
export type DemandAppendHold = (release: () => Promise<void>) => void;

/**
 * 切片交给外壳的三步。`decide` 只在键没有绑定、修订新鲜时调用；`committed` 在本次提交落账之后；`replay`
 * 在键已绑定或并发赢家先落账时，拿到那条提交与它收窄过的第一个事件。
 */
export interface DemandAppendSteps<
  Scope,
  Input,
  Pending,
  Outcome,
  EventType extends DemandAppendEventType,
> {
  /** 这个工具写出的提交以哪种事件开头；已绑定的提交以别的种类开头即 `commit-kind`。 */
  readonly eventTypes: readonly [EventType, ...EventType[]];
  /** 领域规则拒绝命令时 `decision-rejected` 指向的请求字段；缺省是整个请求。 */
  readonly decisionPath?: string;
  decide(
    scope: Scope,
    input: Input,
    binding: Readonly<DemandAppendBinding>,
    hold: DemandAppendHold,
  ): Promise<Readonly<{ command: Readonly<DemandEventSourcingCommand>; pending: Pending }>>;
  committed(
    scope: Scope,
    pending: Pending,
    commit: Readonly<DemandEventStreamCommit>,
  ): Promise<Outcome>;
  replay(
    scope: Scope,
    input: Input,
    commit: Readonly<DemandEventStreamCommit>,
    event: DemandAppendEvent<EventType>,
  ): Promise<Outcome>;
}

export interface DemandAppendResult<Outcome> {
  readonly disposition: "committed" | "idempotent";
  readonly commit: Readonly<DemandEventStreamCommit>;
  /** 本次提交之后的聚合；重放时是读到的当前聚合。 */
  readonly aggregate: Readonly<DemandEventSourcingAggregate>;
  readonly outcome: Outcome;
}

/** Demand 打不开或关不上时的公开回答都指向请求的 Demand（Config 的失败指向 `$config`）。 */
export async function openDemandToolAuthority(
  root: RootedDirectory,
  demandId: WakeflowDurableId<"demand">,
  signal: AbortSignal | undefined,
): Promise<Readonly<DemandOperationAuthorityContext>> {
  try {
    return await openDemandOperationAuthorityContext(root, demandId, signal);
  } catch (error: unknown) {
    if (error instanceof DemandOperationAuthorityContextError) {
      await failIfDemandArchived(root, demandId, error, "$request.demandId", signal);
      failDemandOperationContext(error, "$request.demandId");
    }
    throw error;
  }
}

export async function closeDemandToolAuthority(
  authority: Readonly<DemandOperationAuthorityContext>,
): Promise<void> {
  try {
    await closeDemandOperationAuthorityContext(authority);
  } catch (error: unknown) {
    if (error instanceof DemandOperationAuthorityContextError) {
      failDemandOperationContext(error, "$request.demandId");
    }
    throw error;
  }
}

/** 读事件流的失败对调用方是同一件事：请求的 Demand 的事件流读不出。 */
function failEventStream(error: unknown): never {
  if (error instanceof DemandEventSourcingRepositoryError) {
    fail("io-failure", "event-stream", "$request.demandId", { cause: error });
  }
  throw error;
}

async function readEventStream<Value>(read: () => Promise<Value>): Promise<Value> {
  try {
    return await read();
  } catch (error: unknown) {
    failEventStream(error);
  }
}

/** 切片从事件流读回的东西：没有就是 `null`（或空列表），由切片说出自己的 `not-found`。 */
export interface DemandEventLookup {
  plannedTask(
    taskPackageId: WakeflowDurableId<"task-package">,
  ): Promise<Readonly<LocatedTargetTaskPlannedEvent> | null>;
  preparedDelivery(
    deliveryId: WakeflowDurableId<"target-delivery">,
  ): Promise<Readonly<LocatedDeliveryPreparedEvent> | null>;
  deliveryOutcomes(
    deliveryId: WakeflowDurableId<"target-delivery">,
  ): Promise<readonly Readonly<LocatedDeliveryOutcomeRecordedEvent>[]>;
  targetResult(
    claimId: WakeflowDurableId<"work-claim">,
  ): Promise<Readonly<LocatedTargetResultRecordedEvent> | null>;
  history(): Promise<Readonly<AuditedDemandTargetResultHistory>>;
  /** 当前聚合：同一次调用在命令之后又追加过事件时重读。 */
  current(): Promise<Readonly<DemandEventSourcingAggregate> | null>;
}

export function demandEventLookup(
  demandRoot: RootedDirectory,
  signal: AbortSignal | undefined,
): DemandEventLookup {
  const repository = new DemandEventSourcingRepository(demandRoot);
  const options = signalOptions(signal);
  return Object.freeze({
    plannedTask: (taskPackageId: WakeflowDurableId<"task-package">) =>
      readEventStream(() => repository.findTargetTaskPlannedEvent(taskPackageId, options)),
    preparedDelivery: (deliveryId: WakeflowDurableId<"target-delivery">) =>
      readEventStream(() => repository.findDeliveryPreparedEvent(deliveryId, options)),
    deliveryOutcomes: (deliveryId: WakeflowDurableId<"target-delivery">) =>
      readEventStream(() => repository.findDeliveryOutcomeRecordedEvents(deliveryId, options)),
    targetResult: (claimId: WakeflowDurableId<"work-claim">) =>
      readEventStream(() => repository.findTargetResultRecordedEvent(claimId, options)),
    history: () => readEventStream(() => repository.auditTargetResultHistory(options)),
    current: () => readEventStream(async () => (await repository.load(options))?.aggregate ?? null),
  });
}

/** 这次投递准备时封存的信封；事件流里没有这次投递是 null，由切片说出自己的 `not-found`。 */
export async function preparedEnvelopeOf(
  events: DemandEventLookup,
  deliveryId: WakeflowDurableId<"target-delivery">,
): Promise<Readonly<DeliveryEnvelope> | null> {
  return (await events.preparedDelivery(deliveryId))?.event.data.envelope ?? null;
}

/** 命令处理器的失败：领域规则的拒绝指向切片给的字段，其余各有固定的回答；每一行都带着原因。 */
const HANDLER_REFUSALS = Object.freeze({
  "concurrency-conflict": [
    "concurrency-conflict",
    "stream-revision",
    "$request.expectedStreamRevision",
  ],
  "idempotency-conflict": ["idempotency-mismatch", "request-digest", "$request.idempotencyKey"],
  input: ["invalid-request", "command", "$request"],
  stream: ["io-failure", "event-stream", "$request.demandId"],
} as const satisfies Readonly<
  Record<
    Exclude<DemandEventSourcingCommandHandlerErrorReason, "decision-rejected">,
    readonly [WakeflowErrorCode, string, string]
  >
>);

function failAppend(error: unknown, decisionPath: string): never {
  if (error instanceof DemandEventSourcingCommandHandlerError) {
    if (error.reason === "decision-rejected") {
      fail("precondition-failed", "decision-rejected", decisionPath, { cause: error });
    }
    const [code, reason, path] = HANDLER_REFUSALS[error.reason];
    fail(code, reason, path, { cause: error });
  }
  throw error;
}

/** 补偿按登记的逆序撤回；补偿本身是尽力而为，它的失败不盖过让它运行的那个失败。 */
async function releaseHolds(holds: readonly (() => Promise<void>)[]): Promise<void> {
  for (const release of [...holds].reverse()) {
    try {
      await release();
    } catch {
      // 残留由它自己的恢复门处理（例如 endpoint 的 release-claim）。
    }
  }
}

function isAppendEventOf<EventType extends DemandAppendEventType>(
  event: Readonly<DemandUncommittedEvent>,
  eventTypes: readonly EventType[],
): event is DemandAppendEvent<EventType> {
  return eventTypes.some((eventType) => eventType === event.eventType);
}

async function replayCommit<
  Scope,
  Input,
  Pending,
  Outcome,
  EventType extends DemandAppendEventType,
>(
  scope: Scope,
  input: Input,
  steps: Readonly<DemandAppendSteps<Scope, Input, Pending, Outcome, EventType>>,
  commit: Readonly<DemandEventStreamCommit>,
  aggregate: Readonly<DemandEventSourcingAggregate>,
): Promise<Readonly<DemandAppendResult<Outcome>>> {
  const event = upcastDemandEventSourcingStoredEvent(commit.events[0]);
  if (!isAppendEventOf(event, steps.eventTypes)) {
    fail("precondition-failed", "commit-kind", "$request.idempotencyKey");
  }
  return Object.freeze({
    disposition: "idempotent" as const,
    commit,
    aggregate,
    outcome: await steps.replay(scope, input, commit, event),
  });
}

/** 执行一次幂等追加；`scope` 原样交给切片的三步。 */
export async function appendDemandCommand<
  Scope extends { readonly authority: Readonly<DemandOperationAuthorityContext> },
  Input,
  Pending,
  Outcome,
  EventType extends DemandAppendEventType,
>(
  scope: Scope,
  request: Readonly<DemandAppendRequest>,
  requestDigest: Sha256Digest,
  input: Input,
  steps: Readonly<DemandAppendSteps<Scope, Input, Pending, Outcome, EventType>>,
  options: Readonly<{
    writer: Readonly<WakeflowArtifactWriterStamp> | null;
    signal: AbortSignal | undefined;
  }>,
): Promise<Readonly<DemandAppendResult<Outcome>>> {
  const { demandRoot, loaded } = scope.authority;
  const current = loaded.aggregate.streamRevision;
  const binding: Readonly<DemandAppendBinding> = Object.freeze({
    demandId: request.demandId,
    commitId: deriveDemandCommitId(request.demandId, request.idempotencyKey),
    idempotencyKey: request.idempotencyKey,
    requestDigest,
    expectedStreamRevision: request.expectedStreamRevision ?? current,
  });
  const repository = new DemandEventSourcingRepository(demandRoot);
  // 幂等键先于任何领域校验解析：重试不该因为之后才成立的条件被误拒。查找拿打开时加载的聚合去对身份索引，
  // 没绑定过的键只读索引之后的提交（open-items K19）。
  const bound = await readEventStream(() =>
    repository.findCommitByIdempotencyKey(binding.idempotencyKey, {
      loaded: loaded.aggregate,
      ...signalOptions(options.signal),
    }),
  );
  if (bound !== null) {
    if (bound.idempotency?.requestDigest !== requestDigest) {
      fail("idempotency-mismatch", "request-digest", "$request.idempotencyKey");
    }
    return replayCommit(scope, input, steps, bound, loaded.aggregate);
  }
  // 过期修订在任何读取与声明之前拒绝，并说出观察到的修订。
  if (binding.expectedStreamRevision !== current) {
    fail("concurrency-conflict", "stream-revision", "$request.expectedStreamRevision", {
      details: { observed: String(current) },
    });
  }
  const holds: (() => Promise<void>)[] = [];
  let decided: Awaited<ReturnType<typeof steps.decide>>;
  let executed: Awaited<ReturnType<typeof executeDemandEventSourcingCommand>>;
  try {
    decided = await steps.decide(scope, input, binding, (release) => {
      holds.push(release);
    });
    executed = await executeDemandEventSourcingCommand(repository, decided.command, {
      commitId: binding.commitId,
      expectedStreamRevision: binding.expectedStreamRevision,
      idempotency: { key: binding.idempotencyKey, requestDigest },
      // 上面查过了：到打开时的那条提交为止没有绑定。流没有动，处理器就不查第二次。
      idempotencyKeyUnboundThrough: loaded.aggregate.commitSequence,
      writer: options.writer,
      ...signalOptions(options.signal),
    });
  } catch (error: unknown) {
    await releaseHolds(holds);
    failAppend(error, steps.decisionPath ?? "$request");
  }
  // 同键的并发赢家先落账：本次的决定作废，回答与重放相同。
  if (executed.disposition === "idempotent") {
    return replayCommit(scope, input, steps, executed.commit, executed.aggregate);
  }
  return Object.freeze({
    disposition: "committed" as const,
    commit: executed.commit,
    aggregate: executed.aggregate,
    outcome: await steps.committed(scope, decided.pending, executed.commit),
  });
}

/** 结果里的提交回执：第一个事件、提交身份，与提交之后的状态摘要——都取自这条提交，重放也一样。 */
export function demandAppendReceipt(commit: Readonly<DemandEventStreamCommit>) {
  const [first] = commit.events;
  const last = commit.events.at(-1) ?? first;
  return Object.freeze({
    event: Object.freeze({ eventId: first.eventId, streamRevision: first.streamRevision }),
    commit: Object.freeze({
      commitId: commit.commitId,
      commitSequence: commit.commitSequence,
      commitDigest: computeDemandEventStreamCommitDigest(commit),
    }),
    stateDigest: last.resultingStateDigest,
  });
}
