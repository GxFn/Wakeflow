import { DeterministicJsonDocumentError } from "../../../foundation/data/deterministic-json-document.js";
import { failWith, ModuleError } from "../../../foundation/error/module-error.js";
import { readDeterministicJsonFile, } from "../../../foundation/filesystem/deterministic-json-file.js";
import { createFileAtomically, DurableAtomicFileWriteError, } from "../../../foundation/filesystem/durable-atomic-file-write.js";
import { ExactRegularFileUnlinkError, unlinkRegularFileExactly, } from "../../../foundation/filesystem/exact-regular-file-unlink.js";
import { sameFileNodeSnapshot, } from "../../../foundation/filesystem/file-node-snapshot.js";
import { isPrivateFile } from "../../../foundation/filesystem/private-node-policy.js";
import { RootedDirectoryError, } from "../../../foundation/filesystem/rooted-directory.js";
import { StableFileReadError } from "../../../foundation/filesystem/stable-file-read.js";
import { StrictTextFileError } from "../../../foundation/filesystem/strict-text-file.js";
import { throwIfAborted } from "../../../foundation/node/abort-signal.js";
import { parseByteCount } from "../../../foundation/numeric/byte-count.js";
import { admitWakeflowResourceOperation, WakeflowResourceProcessingContractError, } from "../../../foundation/resource/resource-processing-contract.js";
import { encodeUtf8 } from "../../../foundation/text/utf8.js";
import { computeManagedEvidencePublicationTransactionDigest, MANAGED_EVIDENCE_PUBLICATION_TRANSACTION_MAXIMUM_BYTES, ManagedEvidencePublicationTransactionError, parseManagedEvidencePublicationTransactionDocument, renderManagedEvidencePublicationTransaction, } from "./managed-evidence-publication-transaction.js";
import { createManagedEvidencePublicationTransactionResourceDeclaration } from "../../evidence/managed-evidence-resource-catalog.js";
import { MANAGED_EVIDENCE_PUBLICATION_TRANSACTION_REF } from "../../evidence/managed-evidence-resource-paths.js";
/**
 * Wakeflow Governance / Demand Managed Evidence：固定Publication Transaction journal的耐久Store。
 *
 * Store只拥有Demand根内一个0600、single-link、absent-only journal槽位。正常create
 * 遇到任何现存文件都会拒绝并路由显式恢复；load稳定读取并签发进程内retire能力；
 * retire在提交前重读exact文档，再按节点预期耐久unlink。
 *
 * 本模块不保存可变phase、不创建Managed Evidence容器或stage、不读取原source、
 * 不追加Event，也不判断何时允许退休。Event前取消与Event后前向完成仍由未来
 * Publication Application根据Transaction、Inventory与Event Store共同决定。
 */
export const MANAGED_EVIDENCE_PUBLICATION_TRANSACTION_FILE_MODE = 0o600;
/** Journal生命周期无法安全证明时的稳定、脱敏错误。 */
export class ManagedEvidencePublicationTransactionStoreError extends ModuleError {
    static code = "wakeflow-managed-evidence-publication-transaction-store";
}
const fail = failWith(ManagedEvidencePublicationTransactionStoreError);
const ISSUED_STORED_TRANSACTIONS = new WeakSet();
const TRANSACTION_MAXIMUM_BYTES = parseByteCount(MANAGED_EVIDENCE_PUBLICATION_TRANSACTION_MAXIMUM_BYTES);
function admitMutation(transaction, recipe) {
    const declaration = createManagedEvidencePublicationTransactionResourceDeclaration(transaction.manifest.demandId);
    try {
        admitWakeflowResourceOperation(declaration.processing, recipe);
    }
    catch (error) {
        if (error instanceof WakeflowResourceProcessingContractError) {
            fail("operation-failure", "$catalog", error);
        }
        throw error;
    }
}
async function journalNodeOrNull(root) {
    try {
        const resource = await root.inspectResourceOrNull(MANAGED_EVIDENCE_PUBLICATION_TRANSACTION_REF, "$transaction");
        return resource?.node ?? null;
    }
    catch (error) {
        if (error instanceof RootedDirectoryError)
            fail("root-scope", "$root", error);
        throw error;
    }
}
function mapReadError(error) {
    if (error instanceof StableFileReadError) {
        if (error.reason === "root-scope" || error.reason === "unsupported-platform") {
            fail("root-scope", "$root");
        }
        if (error.reason === "too-large")
            fail("capacity", "$transaction");
        fail("conflict", "$transaction");
    }
    if (error instanceof StrictTextFileError || error instanceof DeterministicJsonDocumentError) {
        fail("conflict", "$transaction");
    }
    throw error;
}
async function readStoredAtNode(root, expectedNode, signal) {
    if (!isPrivateFile(expectedNode))
        fail("conflict", "$transaction");
    let source;
    try {
        source = await readDeterministicJsonFile(root, MANAGED_EVIDENCE_PUBLICATION_TRANSACTION_REF, {
            maximumBytes: TRANSACTION_MAXIMUM_BYTES,
            expectedNode,
            ...(signal === undefined ? {} : { signal }),
        });
    }
    catch (error) {
        mapReadError(error);
    }
    let transaction;
    try {
        transaction = parseManagedEvidencePublicationTransactionDocument(source.text);
    }
    catch (error) {
        if (error instanceof ManagedEvidencePublicationTransactionError) {
            fail("conflict", "$transaction", error);
        }
        throw error;
    }
    const stored = Object.freeze({
        transaction,
        transactionDigest: computeManagedEvidencePublicationTransactionDigest(transaction),
        source,
    });
    ISSUED_STORED_TRANSACTIONS.add(stored);
    return stored;
}
function sameTransaction(left, right) {
    return (renderManagedEvidencePublicationTransaction(left) ===
        renderManagedEvidencePublicationTransaction(right));
}
/** 读取当前固定journal；严格absent返回null，非法或漂移资源失败关闭。 */
export async function loadManagedEvidencePublicationTransaction(root, options = {}) {
    throwIfAborted(options.signal);
    const node = await journalNodeOrNull(root);
    return node === null ? null : readStoredAtNode(root, node, options.signal);
}
/** 读取并证明固定journal仍绑定exact Transaction与可选原始node。 */
export async function requireCurrentManagedEvidencePublicationTransaction(root, transaction, expectedNode, options = {}) {
    throwIfAborted(options.signal);
    const stored = await loadManagedEvidencePublicationTransaction(root, options.signal === undefined ? undefined : { signal: options.signal });
    if (stored === null ||
        stored.transactionDigest !== computeManagedEvidencePublicationTransactionDigest(transaction) ||
        !sameTransaction(stored.transaction, transaction) ||
        (expectedNode !== undefined && !sameFileNodeSnapshot(stored.source.node, expectedNode))) {
        fail("conflict", "$transaction");
    }
    return stored;
}
function mapCreateError(error) {
    if (error.reason === "root-scope")
        fail("root-scope", "$root");
    if (error.reason === "capacity")
        fail("capacity", "$transaction");
    if (error.reason === "target-exists") {
        fail("transaction-exists", "$transaction");
    }
    if (error.commitUncertain || error.reason === "stage-recovery-required") {
        fail("recovery-required", "$transaction");
    }
    fail("operation-failure", "$transaction", error);
}
/** 严格absent-only创建并同步完整journal；现存exact journal也必须走显式恢复。 */
export async function createManagedEvidencePublicationTransactionJournal(root, transaction, options = {}) {
    throwIfAborted(options.signal);
    admitMutation(transaction, "exclusive-create");
    const text = renderManagedEvidencePublicationTransaction(transaction);
    const bytes = encodeUtf8(text, "$transaction");
    if (bytes.byteLength > MANAGED_EVIDENCE_PUBLICATION_TRANSACTION_MAXIMUM_BYTES) {
        fail("capacity", "$transaction");
    }
    let publication;
    try {
        publication = await createFileAtomically(root, MANAGED_EVIDENCE_PUBLICATION_TRANSACTION_REF, bytes, {
            mode: MANAGED_EVIDENCE_PUBLICATION_TRANSACTION_FILE_MODE,
            ...(options.signal === undefined ? {} : { signal: options.signal }),
        });
    }
    catch (error) {
        if (error instanceof DurableAtomicFileWriteError)
            mapCreateError(error);
        throw error;
    }
    let stored;
    try {
        // journal已经提交后不再让取消遮蔽readback；失败统一要求显式恢复。
        stored = await readStoredAtNode(root, publication.node, undefined);
    }
    catch (error) {
        if (error instanceof ManagedEvidencePublicationTransactionStoreError) {
            fail("recovery-required", "$transaction", error);
        }
        throw error;
    }
    if (!sameTransaction(stored.transaction, transaction)) {
        fail("recovery-required", "$transaction");
    }
    return stored;
}
/** 只有本Store读证后签发、尚未退休的记录才持有退休能力；副本与已退休的记录不算。 */
function assertStoredCapability(stored) {
    if (!ISSUED_STORED_TRANSACTIONS.has(stored))
        fail("input", "$stored");
}
/** 退役之前按原节点重读日志：根作用域原样抛，其余读不出都是与当前状态冲突；中止原样上抛。 */
async function readCurrentForRetirement(root, node, signal) {
    try {
        return await readStoredAtNode(root, node, signal);
    }
    catch (error) {
        if (error instanceof ManagedEvidencePublicationTransactionStoreError) {
            if (error.reason === "root-scope")
                throw error;
            fail("conflict", "$transaction", error);
        }
        throw error;
    }
}
/** 按节点精确删除日志文件；删不掉而又不是中止或根作用域的，一律需要恢复。 */
async function unlinkJournalExactly(root, expectedNode, signal) {
    try {
        return await unlinkRegularFileExactly(root, MANAGED_EVIDENCE_PUBLICATION_TRANSACTION_REF, {
            expectedNode,
            ...(signal === undefined ? {} : { signal }),
        });
    }
    catch (error) {
        if (error instanceof ExactRegularFileUnlinkError) {
            if (error.reason === "root-scope")
                fail("root-scope", "$root", error);
            fail("recovery-required", "$transaction", error);
        }
        throw error;
    }
}
/** 只退休Store重新读证后的exact journal；缺失、替换或提交不确定均不伪造成功。 */
export async function retireManagedEvidencePublicationTransactionJournal(root, storedValue, options = {}) {
    assertStoredCapability(storedValue);
    throwIfAborted(options.signal);
    admitMutation(storedValue.transaction, "exact-retire");
    const current = await readCurrentForRetirement(root, storedValue.source.node, options.signal);
    if (current.transactionDigest !== storedValue.transactionDigest ||
        !sameFileNodeSnapshot(current.source.node, storedValue.source.node) ||
        !sameTransaction(current.transaction, storedValue.transaction)) {
        fail("conflict", "$transaction");
    }
    const retirement = await unlinkJournalExactly(root, current.source.node, options.signal);
    ISSUED_STORED_TRANSACTIONS.delete(storedValue);
    return Object.freeze({
        transactionDigest: storedValue.transactionDigest,
        retirement,
    });
}
