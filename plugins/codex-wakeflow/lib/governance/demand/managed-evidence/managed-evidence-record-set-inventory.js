import pLimit from "p-limit";
import { failWith, ModuleError } from "../../../foundation/error/module-error.js";
import { inspectDirectoryTreeCandidate, inspectDirectoryTreeCandidateProgress, } from "../../../foundation/filesystem/directory-tree-candidate-inspection.js";
import { DurableDirectoryTreeCandidateError, } from "../../../foundation/filesystem/directory-tree-candidate-plan.js";
import { sameFileNodeSnapshot, } from "../../../foundation/filesystem/file-node-snapshot.js";
import { isPrivateDirectory } from "../../../foundation/filesystem/private-node-policy.js";
import { readStableResourceDirectory, StableDirectoryReadError, } from "../../../foundation/filesystem/stable-directory-read.js";
import { throwIfAborted } from "../../../foundation/node/abort-signal.js";
import { deriveManagedEvidencePublicationRecordTreePlan, } from "./managed-evidence-publication-transaction.js";
import { loadManagedEvidencePublicationTransaction, ManagedEvidencePublicationTransactionStoreError, } from "./managed-evidence-publication-transaction-store.js";
import { loadManagedEvidenceRecord, ManagedEvidenceRecordReaderError, } from "../../evidence/managed-evidence-record-reader.js";
import { MANAGED_EVIDENCE_ROOT_REF, parseManagedEvidenceRecordDirectoryName, parseManagedEvidenceStageDirectoryName, } from "../../evidence/managed-evidence-resource-paths.js";
/**
 * Wakeflow Governance / Demand Managed Evidence：Demand根内Managed Evidence记录集合的稳定只读清单。
 *
 * healthy观察只接纳完整final record。事务观察额外读取固定journal，并只允许该
 * journal绑定Evidence的一个安全partial/complete stage或完整final。healthy集合稳定
 * 关闭Evidence ID、`manifest.json`/`payload/`顶层并读取有界Manifest，以便和Demand
 * Identity/Authority/Event selector闭合，但不散列全部历史payload；当前事务自己的
 * stage/final仍按完整record tree plan复验。
 *
 * 本模块不读取原source、不创建或补齐stage、不追加Event、不退休candidate/journal，
 * 也不判断Event是否已经提交；后者由Demand Root Authority与恢复Application闭合。
 * 专用Evidence Reader在读取具体记录时负责该份payload的完整或定向内容复验。
 */
const MANAGED_EVIDENCE_RECORD_SET_MAXIMUM_RECORDS = 10_000;
/** Record-set结构、事务或Manifest闭包无法稳定证明时的脱敏错误。 */
export class ManagedEvidenceRecordSetInventoryError extends ModuleError {
    static code = "wakeflow-managed-evidence-record-set-inventory";
}
const fail = failWith(ManagedEvidenceRecordSetInventoryError);
const RECORD_INSPECTION_CONCURRENCY = 4;
function mapDirectoryError(error) {
    if (error.reason === "root-scope")
        fail("root-scope", "$root", error);
    if (error.reason === "too-many-entries") {
        fail("capacity", "$managedEvidence", error);
    }
    if (error.reason === "source-changed" || error.reason === "expectation-changed") {
        fail("source-changed", "$managedEvidence", error);
    }
    if (error.reason === "not-found" ||
        error.reason === "symlink" ||
        error.reason === "not-directory") {
        fail("tree-shape", "$managedEvidence", error);
    }
    fail("operation-failure", "$managedEvidence", error);
}
function mapCandidateError(error, owner) {
    if (error.reason === "source-changed") {
        fail("source-changed", owner === "record" ? "$record" : "$stage", error);
    }
    fail(owner, owner === "record" ? "$record" : "$stage", error);
}
async function readContainer(root, expectedNode, signal) {
    try {
        return await readStableResourceDirectory(root, MANAGED_EVIDENCE_ROOT_REF, {
            maximumEntries: MANAGED_EVIDENCE_RECORD_SET_MAXIMUM_RECORDS + 1,
            expectedNode,
            ...(signal === undefined ? {} : { signal }),
        });
    }
    catch (error) {
        if (error instanceof StableDirectoryReadError)
            mapDirectoryError(error);
        throw error;
    }
}
/**
 * 读 journal 的失败：Store 的根作用域、容量与冲突按原因分；读出的字节不是一份事务（严格文本、确定性
 * 文档、事务与它下面的值解析的错误原样从 Store 上抛）与冲突同为坏事务。
 */
function mapTransactionStoreError(error) {
    if (error instanceof ManagedEvidencePublicationTransactionStoreError) {
        if (error.reason === "root-scope")
            fail("root-scope", "$root", error);
        if (error.reason === "capacity")
            fail("capacity", "$transaction", error);
        if (error.reason === "conflict")
            fail("transaction", "$transaction", error);
        fail("operation-failure", "$transaction", error);
    }
    fail("transaction", "$transaction", error);
}
async function readTransaction(root, expectedNode, signal) {
    let stored;
    try {
        stored = await loadManagedEvidencePublicationTransaction(root, signal === undefined ? undefined : { signal });
    }
    catch (error) {
        if (error instanceof ModuleError)
            mapTransactionStoreError(error);
        throw error;
    }
    if (stored === null || !sameFileNodeSnapshot(stored.source.node, expectedNode)) {
        fail("source-changed", "$transaction");
    }
    return stored;
}
async function assertTransactionCurrent(root, expected, signal) {
    let current;
    try {
        current = await loadManagedEvidencePublicationTransaction(root, signal === undefined ? undefined : { signal });
    }
    catch (error) {
        if (error instanceof ModuleError)
            mapTransactionStoreError(error);
        throw error;
    }
    if (current === null ||
        current.transactionDigest !== expected.transactionDigest ||
        current.source.text !== expected.source.text ||
        !sameFileNodeSnapshot(current.source.node, expected.source.node)) {
        fail("source-changed", "$transaction");
    }
}
async function inspectRecord(root, entry, signal) {
    let address;
    try {
        address = parseManagedEvidenceRecordDirectoryName(entry.name);
    }
    catch (error) {
        // 纯计算：目录名或它里面的身份解析失败都是树形不对。
        if (error instanceof ModuleError)
            fail("tree-shape", "$managedEvidence", error);
        throw error;
    }
    let loaded;
    try {
        loaded = await loadManagedEvidenceRecord(root, address.evidenceId, {
            expectedRootNode: entry.node,
            ...(signal === undefined ? {} : { signal }),
        });
    }
    catch (error) {
        if (error instanceof ManagedEvidenceRecordReaderError) {
            if (error.reason === "root-scope")
                fail("root-scope", "$root", error);
            if (error.reason === "capacity")
                fail("capacity", "$record", error);
            if (error.reason === "source-changed") {
                fail("source-changed", "$record", error);
            }
            if (error.reason === "node-policy")
                fail("node-policy", "$record", error);
            fail("record", "$record", error);
        }
        throw error;
    }
    const manifest = loaded.manifest;
    return Object.freeze({
        evidenceId: manifest.evidenceId,
        programId: manifest.programId,
        demandId: manifest.demandId,
        demandAuthorityDigest: manifest.demandAuthorityDigest,
        manifestDigest: manifest.manifestDigest,
        payloadArtifactDigest: manifest.payload.artifactDigest,
        recordTreePlanDigest: loaded.recordTreePlan.planDigest,
        payloadVerification: "deferred",
        rootNode: loaded.rootNode,
        manifestNode: loaded.manifestNode,
        payloadNode: loaded.payloadNode,
    });
}
function sameDirectoryRead(left, right) {
    return (sameFileNodeSnapshot(left.directoryNode, right.directoryNode) &&
        left.entries.length === right.entries.length &&
        left.entries.every((entry, index) => {
            const other = right.entries[index];
            return (other !== undefined &&
                entry.name === other.name &&
                sameFileNodeSnapshot(entry.node, other.node));
        }));
}
async function inspectRecords(root, entries, signal) {
    const limit = pLimit(RECORD_INSPECTION_CONCURRENCY);
    const settled = await Promise.allSettled(entries.map((entry) => limit(() => inspectRecord(root, entry, signal))));
    const values = [];
    for (const result of settled) {
        if (result.status === "rejected")
            throw result.reason;
        values.push(result.value);
    }
    return Object.freeze(values);
}
async function inspectStage(root, entry, transaction, signal) {
    let address;
    try {
        address = parseManagedEvidenceStageDirectoryName(entry.name);
    }
    catch (error) {
        if (error instanceof ModuleError)
            fail("tree-shape", "$managedEvidence", error);
        throw error;
    }
    if (address.evidenceId !== transaction.manifest.evidenceId) {
        fail("transaction", "$stage");
    }
    if (!isPrivateDirectory(entry.node))
        fail("node-policy", "$stage");
    const plan = deriveManagedEvidencePublicationRecordTreePlan(transaction);
    try {
        return await inspectDirectoryTreeCandidateProgress(root, address.stageRootRef, plan.directoryPlan, {
            expectedRootNode: entry.node,
            ...(signal === undefined ? {} : { signal }),
        });
    }
    catch (error) {
        if (error instanceof DurableDirectoryTreeCandidateError) {
            mapCandidateError(error, "transaction");
        }
        throw error;
    }
}
async function inspectCurrentFinal(root, transaction, expectedRootNode, signal) {
    const plan = deriveManagedEvidencePublicationRecordTreePlan(transaction);
    try {
        await inspectDirectoryTreeCandidate(root, plan.destinationRootPath, plan.directoryPlan, {
            expectedRootNode,
            ...(signal === undefined ? {} : { signal }),
        });
    }
    catch (error) {
        if (error instanceof DurableDirectoryTreeCandidateError) {
            mapCandidateError(error, "transaction");
        }
        throw error;
    }
}
/** 稳定分类Managed Evidence final集合及可选的单槽publication事务。 */
export async function inspectManagedEvidenceRecordSetInventory(root, options = {}) {
    throwIfAborted(options.signal);
    const readTransactionResult = options.expectedTransactionNode === undefined
        ? null
        : await readTransaction(root, options.expectedTransactionNode, options.signal);
    if (options.expectedRootNode === undefined) {
        if (readTransactionResult !== null) {
            await assertTransactionCurrent(root, readTransactionResult, options.signal);
        }
        return Object.freeze({
            recordCount: 0,
            records: Object.freeze([]),
            publication: readTransactionResult === null
                ? null
                : Object.freeze({
                    transaction: readTransactionResult.transaction,
                    transactionDigest: readTransactionResult.transactionDigest,
                    transactionNode: readTransactionResult.source.node,
                    evidenceId: readTransactionResult.transaction.manifest.evidenceId,
                    physicalState: "absent",
                }),
        });
    }
    const before = await readContainer(root, options.expectedRootNode, options.signal);
    if (!isPrivateDirectory(before.directoryNode))
        fail("node-policy", "$managedEvidence");
    const recordEntries = [];
    let stageEntry;
    for (const entry of before.entries) {
        // 不是最终记录名（名字或它里面的身份解析不过）就当暂存名再试一次；两者都不是即树形不对。
        try {
            parseManagedEvidenceRecordDirectoryName(entry.name);
            recordEntries.push(entry);
            continue;
        }
        catch (error) {
            if (!(error instanceof ModuleError))
                throw error;
        }
        try {
            parseManagedEvidenceStageDirectoryName(entry.name);
        }
        catch (error) {
            if (error instanceof ModuleError)
                fail("tree-shape", "$managedEvidence", error);
            throw error;
        }
        if (stageEntry !== undefined)
            fail("tree-shape", "$managedEvidence");
        stageEntry = entry;
    }
    if (recordEntries.length > MANAGED_EVIDENCE_RECORD_SET_MAXIMUM_RECORDS) {
        fail("capacity", "$managedEvidence");
    }
    if (readTransactionResult === null && stageEntry !== undefined) {
        fail("tree-shape", "$managedEvidence");
    }
    const records = await inspectRecords(root, recordEntries, options.signal);
    let publication = null;
    if (readTransactionResult !== null) {
        const transaction = readTransactionResult.transaction;
        const final = records.find((entry) => entry.evidenceId === transaction.manifest.evidenceId);
        if (stageEntry !== undefined && final !== undefined) {
            fail("transaction", "$managedEvidence");
        }
        if (final !== undefined && final.recordTreePlanDigest !== transaction.recordTreePlanDigest) {
            fail("transaction", "$managedEvidence");
        }
        if (final !== undefined) {
            await inspectCurrentFinal(root, transaction, final.rootNode, options.signal);
        }
        const stageProgress = stageEntry === undefined
            ? undefined
            : await inspectStage(root, stageEntry, transaction, options.signal);
        publication = Object.freeze({
            transaction,
            transactionDigest: readTransactionResult.transactionDigest,
            transactionNode: readTransactionResult.source.node,
            evidenceId: transaction.manifest.evidenceId,
            physicalState: final !== undefined
                ? "final"
                : stageProgress === undefined
                    ? "absent"
                    : stageProgress.status === "complete"
                        ? "stage-complete"
                        : "stage-incomplete",
            ...(stageProgress === undefined ? {} : { stageProgress }),
        });
    }
    const after = await readContainer(root, before.directoryNode, options.signal);
    if (!sameDirectoryRead(before, after)) {
        fail("source-changed", "$managedEvidence");
    }
    if (readTransactionResult !== null) {
        await assertTransactionCurrent(root, readTransactionResult, options.signal);
    }
    return Object.freeze({
        recordCount: records.length,
        records,
        rootNode: after.directoryNode,
        publication,
    });
}
