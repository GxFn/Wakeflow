import { readWakeflowConfigAuthoritySnapshot, WakeflowConfigAuthoritySnapshotError, } from "../../configuration/wakeflow-config-authority-snapshot.js";
import { openWakeflowLedgerRoot } from "../../configuration/wakeflow-workspace-authority.js";
import { computeCanonicalJsonSha256Digest } from "../../foundation/crypto/canonical-json-sha256.js";
import { failWith, ModuleError } from "../../foundation/error/module-error.js";
import { DurableAtomicFileStageAddressError, hasDurableAtomicFileStagePrefix, parseDurableAtomicFileStageFileName, } from "../../foundation/filesystem/durable-atomic-file-stage-address.js";
import { ExactRegularFileUnlinkError, unlinkRegularFileExactly, } from "../../foundation/filesystem/exact-regular-file-unlink.js";
import { RootedDirectoryError, } from "../../foundation/filesystem/rooted-directory.js";
import { readStableResourceDirectoryOrNull, StableDirectoryReadError, } from "../../foundation/filesystem/stable-directory-read.js";
import { signalOptions } from "../../foundation/node/abort-signal.js";
import { isWakeflowError } from "../../kernel/error.js";
import { DEMAND_LIFECYCLE_JOURNALS_ROOT_REF, demandFinalRootRef } from "../../kernel/layout.js";
import { withPodMutation } from "../pod/pod-mutation-lock.js";
import { locateLatestDemandArchive } from "./demand-archive-locator.js";
import { lifecycleJournalDirectoryEntry } from "./demand-lifecycle-journal-reading.js";
export class DemandLifecycleJournalResidueError extends ModuleError {
    static code = "wakeflow-demand-lifecycle-journal-residue";
}
const fail = failWith(DemandLifecycleJournalResidueError);
const DIRECTORY_MAXIMUM_ENTRIES = 4096;
/** 删除时说明列出的节点已经不在那个名字下的原因：跳过，不算失败。 */
const VANISHED = new Set([
    "source-not-found",
    "source-changed",
    "source-symlink",
    "source-not-file",
]);
function byResourcePath(left, right) {
    const a = left.entry.resourcePath;
    const b = right.entry.resourcePath;
    return a < b ? -1 : a > b ? 1 : 0;
}
function retirable(fact) {
    return fact.entry.node.kind === "file" && !(fact.kind === "foreign" && fact.writerMayRun);
}
/**
 * 纯函数：残留条目的事实变成计划。普通文件可删（外来的暂存名而写者可能还在的除外），其余计入 `kept`；
 * 没有可删的条目就没有计划（留下的仍由 verify 点名，是用户自己的事）。
 */
export function planDemandLifecycleJournalResidue(facts) {
    const listed = facts.filter(retirable).sort(byResourcePath);
    if (listed.length === 0)
        return null;
    const kept = facts.length - listed.length;
    const demandIds = listed.flatMap((fact) => fact.kind === "orphan-journal" ? [fact.demandId] : []);
    const entries = listed.map((fact) => Object.freeze({ resourcePath: fact.entry.resourcePath, node: fact.entry.node }));
    const digest = computeCanonicalJsonSha256Digest({
        kind: "WakeflowLifecycleJournalResidueDigestBasis",
        entries: entries.map((entry) => [
            entry.resourcePath,
            entry.node.deviceId.toString(),
            entry.node.inodeId.toString(),
            entry.node.modifiedAtNanoseconds.toString(),
        ]),
        kept,
    }, "$lifecycleJournalResidue");
    return Object.freeze({
        demandIds: Object.freeze(demandIds),
        foreignEntries: listed.length - demandIds.length,
        kept,
        entries: Object.freeze(entries),
        digest,
    });
}
/** 日志目录的条目；目录不在是空，读不出也是空（verify 自己报 `journals:unreadable`，这里不删任何东西）。 */
async function listJournalDirectory(root, signal) {
    try {
        const listing = await readStableResourceDirectoryOrNull(root, DEMAND_LIFECYCLE_JOURNALS_ROOT_REF, { maximumEntries: DIRECTORY_MAXIMUM_ENTRIES, ...signalOptions(signal) });
        return listing?.entries ?? [];
    }
    catch (error) {
        if (error instanceof StableDirectoryReadError)
            return [];
        throw error;
    }
}
/** 配置里的账本根；配置或账本读不出时为 null（那时没有一份日志能证明无主）。 */
async function openLedgerOrNull(root, signal) {
    try {
        const snapshot = await readWakeflowConfigAuthoritySnapshot(root, signalOptions(signal));
        return await openWakeflowLedgerRoot(root, snapshot);
    }
    catch (error) {
        if (error instanceof WakeflowConfigAuthoritySnapshotError || isWakeflowError(error)) {
            return null;
        }
        throw error;
    }
}
/**
 * 这个 Demand 在这里既没有活动根也没有归档（守卫的"位置未知"）。先看根、再看归档：正在收尾的完成先封存
 * 归档、再删根，所以这个次序看不到"两者都没有"的中间态。说不清的（读不出）不算无主。
 */
async function hasNeitherRootNorArchive(root, ledger, demandId, signal) {
    try {
        if ((await root.inspectResourceOrNull(demandFinalRootRef(demandId))) !== null)
            return false;
        return (await locateLatestDemandArchive(ledger, demandId, signal)) === null;
    }
    catch (error) {
        if (error instanceof RootedDirectoryError || isWakeflowError(error))
            return false;
        throw error;
    }
}
/** 外来条目的名字是合法的暂存名：分类器只在所有者说不清时把它算作外来的。 */
function wellFormedStageName(name) {
    if (!hasDurableAtomicFileStagePrefix(name))
        return false;
    try {
        parseDurableAtomicFileStageFileName(name);
        return true;
    }
    catch (error) {
        if (error instanceof DurableAtomicFileStageAddressError)
            return false;
        throw error;
    }
}
/** 目录条目里的残留：外来的条目，与名下 Demand 既没有根也没有归档的日志。 */
async function directoryFacts(root, listing, signal) {
    const facts = [];
    const journals = [];
    for (const entry of listing) {
        const kind = lifecycleJournalDirectoryEntry(entry);
        if (kind.kind === "journal")
            journals.push([kind.demandId, entry]);
        else if (kind.kind === "foreign") {
            facts.push(Object.freeze({ kind: "foreign", writerMayRun: wellFormedStageName(entry.name), entry }));
        }
    }
    if (journals.length === 0)
        return facts;
    const ledger = await openLedgerOrNull(root, signal);
    if (ledger === null)
        return facts;
    try {
        for (const [demandId, entry] of journals) {
            if (await hasNeitherRootNorArchive(root, ledger, demandId, signal)) {
                facts.push(Object.freeze({ kind: "orphan-journal", demandId, entry }));
            }
        }
    }
    finally {
        await ledger.close();
    }
    return facts;
}
/** 只读：日志目录里现在的残留计划；没有可删的条目为 null。 */
export async function inspectDemandLifecycleJournalResidue(root, options = {}) {
    const listing = await listJournalDirectory(root, options.signal);
    if (listing.length === 0)
        return null;
    return planDemandLifecycleJournalResidue(await directoryFacts(root, listing, options.signal));
}
/** 按列出时的节点删除一个条目；节点已经不在那个名字下时返回 false。 */
async function unlinkListed(root, entry, signal) {
    try {
        await unlinkRegularFileExactly(root, entry.resourcePath, {
            expectedNode: entry.node,
            ...signalOptions(signal),
        });
        return true;
    }
    catch (error) {
        // 中止与别的失败原样上抛；只有删除自己的分类在这里分开。
        if (!(error instanceof ExactRegularFileUnlinkError))
            throw error;
        if (VANISHED.has(error.reason))
            return false;
        fail("retire", "$residue", error);
    }
}
/**
 * 退役列出的残留：在 pod 变更锁里（与创建、生命周期与 pod 关闭的守卫同一把，ADR-0033）重新观察，摘要
 * 对不上以 `changed` 拒绝、什么都不删；对得上就按列出时的节点逐个精确删除。
 */
export async function retireDemandLifecycleJournalResidue(root, expected, options = {}) {
    return withPodMutation(root, async () => {
        const current = await inspectDemandLifecycleJournalResidue(root, options);
        if (current === null || current.digest !== expected.digest)
            fail("changed", "$residue");
        let retired = 0;
        for (const entry of expected.entries) {
            if (await unlinkListed(root, entry, options.signal))
                retired += 1;
        }
        return Object.freeze({ retired, skipped: expected.entries.length - retired });
    }, options.signal);
}
