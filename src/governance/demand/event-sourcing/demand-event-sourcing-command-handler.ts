import type { DemandEventCommitSequence } from "../../../contracts/identity/demand-event-stream-position.js";
import type { WakeflowDurableId } from "../../../contracts/identity/wakeflow-durable-id.js";
import type { Sha256Digest } from "../../../foundation/crypto/sha256.js";
import { type Fail, failWith, ModuleError } from "../../../foundation/error/module-error.js";
import { OperationAbortedError, throwIfAborted } from "../../../foundation/node/abort-signal.js";
import type { WakeflowArtifactWriterStamp } from "../../../kernel/wakeflow-artifact-identity.js";
import type { DemandEventSourcingAggregate } from "./demand-event-sourcing-aggregate.js";
import {
  assertDemandEventSourcingCommandRelations,
  computeDemandEventSourcingCommandDigest,
  type DemandEventSourcingCommand,
  decideDemandEventSourcingCommand,
} from "./demand-event-sourcing-decider.js";
import {
  type DemandEventSourcingRepository,
  DemandEventSourcingRepositoryError,
  type LoadedDemandEventSourcingAggregate,
} from "./demand-event-sourcing-repository.js";
import {
  type DemandEventStreamCommit,
  prepareDemandEventStreamCommit,
} from "./demand-event-stream-commit.js";
import { DemandFileEventStoreError } from "./demand-file-event-store-contract.js";

/**
 * Wakeflow Governance / Demand Event Sourcing：标准命令执行管线。
 *
 * 固定顺序为“加载 → 决策 → 演进并准备 → 按预期游标追加 → 刷新快照”。命令是调用方建出的带类型的值
 * （open-items L27），这里不再从未知值解析它：先查命令自己的关系（不成立报 `input`，与解析时相同），命令
 * 摘要由它算出。带客户端幂等键时，加载之后、任何领域转换之前按键找已有的提交：查找拿加载到的聚合去对身份
 * 索引，没绑定过的键只读索引之后的提交；调用方已经查过、流又没有动时不查第二次（open-items K19）。使用相同
 * `commitId` 重试时，处理程序会在再次执行领域转换前先解析已有提交记录。快照按 ADR-0005 在每次成功追加后
 * 刷新，刷新失败不改变提交。
 */

export interface ExecuteDemandEventSourcingCommandOptions {
  readonly commitId: WakeflowDurableId<"demand-event-commit">;
  readonly expectedStreamRevision: number;
  /**
   * 客户端幂等绑定：同键同请求摘要的重试返回首次结果，同键不同摘要以
   * `idempotency-conflict` 拒绝。键随提交持久化并进入索引。
   */
  readonly idempotency?: Readonly<{
    readonly key: string;
    readonly requestDigest: Sha256Digest;
  }>;
  /**
   * 调用方已经按 `idempotency.key` 查过、没有绑定时，它查找所依据的聚合停在哪一条提交：到那里为止没有提交
   * 带着这个键。处理程序加载到的聚合仍停在同一条提交时不再查第二次（open-items K19）；之后又有提交落账，
   * 或没有给出，就按键再查。它只省一次查找：同一个键不会落账两次仍由追加准入把守。
   */
  readonly idempotencyKeyUnboundThrough?: DemandEventCommitSequence;
  /**
   * 写者戳：本进程制品身份的发布版本与 manifest 摘要，由组合根注入并随提交持久化。
   * 省略或 `null` 即不盖戳（测试构建没有 manifest）；它不参与命令摘要、事件数据摘要与幂等判定。
   */
  readonly writer?: Readonly<WakeflowArtifactWriterStamp> | null;
  readonly signal?: AbortSignal;
}

export interface DemandEventSourcingCommandResult {
  readonly disposition: "committed" | "idempotent";
  /**
   * 本次传入的命令。经幂等键命中得到的 `idempotent` 结果里，`command` 与
   * `commandDigest` 描述的是传入请求；已提交命令的摘要是 `commit.commandDigest`。
   */
  readonly command: Readonly<DemandEventSourcingCommand>;
  readonly commandDigest: Sha256Digest;
  readonly commit: Readonly<DemandEventStreamCommit>;
  readonly aggregate: Readonly<DemandEventSourcingAggregate>;
  /** 提交后的快照刷新结果；快照是可重建缓存，`stale` 不影响提交有效性。 */
  readonly checkpoint: "refreshed" | "stale" | "unchanged";
}

export type DemandEventSourcingCommandHandlerErrorReason =
  | "input"
  | "idempotency-conflict"
  | "concurrency-conflict"
  | "decision-rejected"
  | "stream";

export class DemandEventSourcingCommandHandlerError extends ModuleError<DemandEventSourcingCommandHandlerErrorReason> {
  static override readonly code = "wakeflow-demand-event-sourcing-command-handler";
}

const fail: Fail<DemandEventSourcingCommandHandlerErrorReason> = failWith(
  DemandEventSourcingCommandHandlerError,
);

function mapRepositoryError(error: unknown): never {
  if (error instanceof DemandEventSourcingRepositoryError) {
    fail("stream", "$repository", error);
  }
  if (error instanceof DemandFileEventStoreError) {
    if (error.reason === "concurrency-conflict") {
      fail("concurrency-conflict", "$commit", error);
    }
    if (error.reason === "append-identity-conflict") {
      fail(
        "idempotency-conflict",
        error.path === "$commit/commitId" ? "$/commitId" : "$command/eventId",
        error,
      );
    }
    fail("stream", "$eventStore", error);
  }
  throw error;
}

async function loadAggregateForCommand(
  repository: DemandEventSourcingRepository,
  signal: AbortSignal | undefined,
) {
  // 同Commit并发winner完成link到退休双链接candidate之间，reader可短暂
  // 保守报告stream。只对该错误最多三次完整重读；不等待、不宽松校验。
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      return await repository.load(signal === undefined ? undefined : { signal });
    } catch (error: unknown) {
      if (
        error instanceof DemandEventSourcingRepositoryError &&
        error.reason === "stream" &&
        attempt < 3
      ) {
        continue;
      }
      mapRepositoryError(error);
    }
  }
  fail("stream", "$repository");
}

async function findCommitForCommand(
  repository: DemandEventSourcingRepository,
  commitId: WakeflowDurableId<"demand-event-commit">,
  signal: AbortSignal | undefined,
): Promise<Readonly<DemandEventStreamCommit> | null> {
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      return await repository.findCommitById(
        commitId,
        signal === undefined ? undefined : { signal },
      );
    } catch (error: unknown) {
      if (
        error instanceof DemandEventSourcingRepositoryError &&
        error.reason === "stream" &&
        attempt < 3
      ) {
        continue;
      }
      mapRepositoryError(error);
    }
  }
  fail("stream", "$repository");
}

/**
 * 客户端键绑定的提交，没有绑定是 `null`。调用方已经查过、加载到的聚合仍停在它查找时的那条提交，就是没有
 * 绑定，不再读索引与事件流。
 */
async function findCommitBoundToKey(
  repository: DemandEventSourcingRepository,
  loaded: Readonly<LoadedDemandEventSourcingAggregate> | null,
  key: string,
  options: ExecuteDemandEventSourcingCommandOptions,
): Promise<Readonly<DemandEventStreamCommit> | null> {
  if (loaded !== null && options.idempotencyKeyUnboundThrough === loaded.aggregate.commitSequence) {
    return null;
  }
  try {
    return await repository.findCommitByIdempotencyKey(key, {
      loaded: loaded?.aggregate ?? null,
      ...(options.signal === undefined ? {} : { signal: options.signal }),
    });
  } catch (error: unknown) {
    mapRepositoryError(error);
  }
}

/** 执行一条 Demand 命令；所有领域转换都在任何文件副作用之前完成。 */
export async function executeDemandEventSourcingCommand(
  repository: DemandEventSourcingRepository,
  command: Readonly<DemandEventSourcingCommand>,
  options: ExecuteDemandEventSourcingCommandOptions,
): Promise<Readonly<DemandEventSourcingCommandResult>> {
  // 命令自己的关系先于幂等查找与读流：不成立就是命令本身不合法，与流的状态无关。
  try {
    assertDemandEventSourcingCommandRelations(command);
  } catch (error: unknown) {
    if (error instanceof ModuleError) fail("input", "$command", error);
    throw error;
  }
  const commandDigest = computeDemandEventSourcingCommandDigest(command);
  throwIfAborted(options.signal);

  const loaded = await loadAggregateForCommand(repository, options.signal);
  if (options.idempotency !== undefined) {
    // 客户端键先于任何领域转换解析：同键同摘要即首次结果，同键异摘要即冲突。
    const bound = await findCommitBoundToKey(repository, loaded, options.idempotency.key, options);
    if (bound !== null) {
      if (bound.idempotency?.requestDigest !== options.idempotency.requestDigest) {
        fail("idempotency-conflict", "$/idempotency/key");
      }
      // 那条提交可能在上面的加载之后才落账：回答里的聚合要盖到它。
      const current =
        loaded !== null && bound.commitSequence <= loaded.aggregate.commitSequence
          ? loaded
          : await loadAggregateForCommand(repository, options.signal);
      if (current === null) fail("stream", "$repository");
      return Object.freeze({
        disposition: "idempotent",
        command,
        commandDigest,
        commit: bound,
        aggregate: current.aggregate,
        checkpoint: "unchanged",
      });
    }
  }

  const current = loaded?.aggregate ?? null;
  const currentRevision = current?.streamRevision ?? 0;
  if (options.expectedStreamRevision !== currentRevision) {
    // 正常新命令不扫描不可变前缀；只有过期预期可能表示重试，
    // 此时才按 `commitId` 执行有界历史查找。
    const existing = await findCommitForCommand(repository, options.commitId, options.signal);
    if (existing === null) {
      fail("concurrency-conflict", "$/expectedStreamRevision");
    }
    if (
      existing.commandDigest !== commandDigest ||
      existing.expectedStreamRevision !== options.expectedStreamRevision
    ) {
      fail("idempotency-conflict", "$/commitId");
    }
    if (loaded === null) fail("stream", "$repository");
    return Object.freeze({
      disposition: "idempotent",
      command,
      commandDigest,
      commit: existing,
      aggregate: loaded.aggregate,
      checkpoint: "unchanged",
    });
  }
  let events: ReturnType<typeof decideDemandEventSourcingCommand>;
  try {
    events = decideDemandEventSourcingCommand(current?.state ?? null, command);
  } catch (error: unknown) {
    if (error instanceof ModuleError) fail("decision-rejected", "$command", error);
    throw error;
  }
  let prepared: ReturnType<typeof prepareDemandEventStreamCommit>;
  try {
    prepared = prepareDemandEventStreamCommit(current, {
      commitId: options.commitId,
      commandDigest,
      events,
      ...(options.idempotency === undefined ? {} : { idempotency: options.idempotency }),
      ...(options.writer === undefined || options.writer === null
        ? {}
        : { writer: options.writer }),
    });
  } catch (error: unknown) {
    if (error instanceof ModuleError) fail("decision-rejected", "$command", error);
    throw error;
  }
  let receipt: Awaited<ReturnType<DemandEventSourcingRepository["appendPreparedCommit"]>>;
  try {
    receipt = await repository.appendPreparedCommit(
      prepared,
      options.signal === undefined ? undefined : { signal: options.signal },
    );
  } catch (error: unknown) {
    mapRepositoryError(error);
  }
  let checkpoint: DemandEventSourcingCommandResult["checkpoint"] = "unchanged";
  if (receipt.disposition === "committed") {
    try {
      await repository.refreshCheckpoints(
        prepared.aggregate,
        options.signal === undefined ? undefined : { signal: options.signal },
      );
      checkpoint = "refreshed";
    } catch (error: unknown) {
      if (
        !(error instanceof DemandEventSourcingRepositoryError) &&
        !(error instanceof OperationAbortedError)
      )
        throw error;
      checkpoint = "stale";
    }
  }
  return Object.freeze({
    disposition: receipt.disposition,
    command,
    commandDigest,
    commit: prepared.commit,
    aggregate: prepared.aggregate,
    checkpoint,
  });
}
