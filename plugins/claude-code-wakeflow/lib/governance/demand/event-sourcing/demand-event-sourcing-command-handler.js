import { failWith, ModuleError } from "../../../foundation/error/module-error.js";
import { OperationAbortedError, throwIfAborted } from "../../../foundation/node/abort-signal.js";
import { computeDemandEventSourcingCommandDigest, DemandEventSourcingDecisionError, decideDemandEventSourcingCommand, parseDemandEventSourcingCommand, } from "./demand-event-sourcing-decider.js";
import { DemandEventSourcingRepositoryError, } from "./demand-event-sourcing-repository.js";
import { DemandEventStreamCommitError, prepareDemandEventStreamCommit, } from "./demand-event-stream-commit.js";
import { DemandFileEventStoreError } from "./demand-file-event-store.js";
export class DemandEventSourcingCommandHandlerError extends ModuleError {
    static code = "wakeflow-demand-event-sourcing-command-handler";
}
const fail = failWith(DemandEventSourcingCommandHandlerError);
function mapRepositoryError(error) {
    if (error instanceof DemandEventSourcingRepositoryError) {
        fail("stream", "$repository");
    }
    if (error instanceof DemandFileEventStoreError) {
        if (error.reason === "concurrency-conflict") {
            fail("concurrency-conflict", "$commit");
        }
        if (error.reason === "append-identity-conflict") {
            fail("idempotency-conflict", error.path === "$commit/commitId" ? "$/commitId" : "$command/eventId");
        }
        fail("stream", "$eventStore");
    }
    throw error;
}
async function loadAggregateForCommand(repository, signal) {
    // 同Commit并发winner完成link到退休双链接candidate之间，reader可短暂
    // 保守报告stream。只对该错误最多三次完整重读；不等待、不宽松校验。
    for (let attempt = 1; attempt <= 3; attempt += 1) {
        try {
            return await repository.load(signal === undefined ? undefined : { signal });
        }
        catch (error) {
            if (error instanceof DemandEventSourcingRepositoryError &&
                error.reason === "stream" &&
                attempt < 3) {
                continue;
            }
            mapRepositoryError(error);
        }
    }
    fail("stream", "$repository");
}
async function findCommitForCommand(repository, commitId, signal) {
    for (let attempt = 1; attempt <= 3; attempt += 1) {
        try {
            return await repository.findCommitById(commitId, signal === undefined ? undefined : { signal });
        }
        catch (error) {
            if (error instanceof DemandEventSourcingRepositoryError &&
                error.reason === "stream" &&
                attempt < 3) {
                continue;
            }
            mapRepositoryError(error);
        }
    }
    fail("stream", "$repository");
}
/** 执行一条 Demand 命令；所有领域转换都在任何文件副作用之前完成。 */
export async function executeDemandEventSourcingCommand(repository, commandValue, options) {
    let command;
    try {
        command = parseDemandEventSourcingCommand(commandValue);
    }
    catch (error) {
        if (error instanceof DemandEventSourcingDecisionError) {
            fail("input", "$command", error);
        }
        throw error;
    }
    const commandDigest = computeDemandEventSourcingCommandDigest(command);
    throwIfAborted(options.signal);
    if (options.idempotency !== undefined) {
        // 客户端键先于任何领域转换解析：同键同摘要即首次结果，同键异摘要即冲突。
        let bound;
        try {
            bound = await repository.findCommitByIdempotencyKey(options.idempotency.key, options.signal === undefined ? undefined : { signal: options.signal });
        }
        catch (error) {
            mapRepositoryError(error);
        }
        if (bound !== null) {
            if (bound.idempotency?.requestDigest !== options.idempotency.requestDigest) {
                fail("idempotency-conflict", "$/idempotency/key");
            }
            const current = await loadAggregateForCommand(repository, options.signal);
            if (current === null)
                fail("stream", "$repository");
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
    const loaded = await loadAggregateForCommand(repository, options.signal);
    const current = loaded?.aggregate ?? null;
    const currentRevision = current?.streamRevision ?? 0;
    if (options.expectedStreamRevision !== currentRevision) {
        // 正常新命令不扫描不可变前缀；只有过期预期可能表示重试，
        // 此时才按 `commitId` 执行有界历史查找。
        const existing = await findCommitForCommand(repository, options.commitId, options.signal);
        if (existing === null) {
            fail("concurrency-conflict", "$/expectedStreamRevision");
        }
        if (existing.commandDigest !== commandDigest ||
            existing.expectedStreamRevision !== options.expectedStreamRevision) {
            fail("idempotency-conflict", "$/commitId");
        }
        if (loaded === null)
            fail("stream", "$repository");
        return Object.freeze({
            disposition: "idempotent",
            command,
            commandDigest,
            commit: existing,
            aggregate: loaded.aggregate,
            checkpoint: "unchanged",
        });
    }
    let events;
    try {
        events = decideDemandEventSourcingCommand(current?.state ?? null, command);
    }
    catch (error) {
        if (error instanceof DemandEventSourcingDecisionError) {
            fail("decision-rejected", "$command", error);
        }
        throw error;
    }
    let prepared;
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
    }
    catch (error) {
        if (error instanceof DemandEventStreamCommitError) {
            fail("decision-rejected", "$command", error);
        }
        throw error;
    }
    let receipt;
    try {
        receipt = await repository.appendPreparedCommit(prepared, options.signal === undefined ? undefined : { signal: options.signal });
    }
    catch (error) {
        mapRepositoryError(error);
    }
    let checkpoint = "unchanged";
    if (receipt.disposition === "committed") {
        try {
            await repository.refreshCheckpoints(prepared.aggregate, options.signal === undefined ? undefined : { signal: options.signal });
            checkpoint = "refreshed";
        }
        catch (error) {
            if (!(error instanceof DemandEventSourcingRepositoryError) &&
                !(error instanceof OperationAbortedError))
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
