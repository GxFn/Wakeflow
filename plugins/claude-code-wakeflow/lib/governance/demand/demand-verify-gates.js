import { readWakeflowConfigAuthoritySnapshot, } from "../../configuration/wakeflow-config-authority-snapshot.js";
import { computeCanonicalJsonSha256Digest } from "../../foundation/crypto/canonical-json-sha256.js";
import { computeSha256Digest } from "../../foundation/crypto/sha256.js";
import { parseJsonValue } from "../../foundation/data/json-value.js";
import { errorReasonOf, ModuleError } from "../../foundation/error/module-error.js";
import { readDeterministicJsonFile } from "../../foundation/filesystem/deterministic-json-file.js";
import { parsePortableResourcePath } from "../../foundation/filesystem/portable-resource-path.js";
import { readStableFile, StableFileReadError, } from "../../foundation/filesystem/stable-file-read.js";
import { OperationAbortedError } from "../../foundation/node/abort-signal.js";
import { parseByteCount } from "../../foundation/numeric/byte-count.js";
import { inspectWorkClaim } from "../delivery/work-claims.js";
import { parseManagedEvidenceManifest } from "../evidence/managed-evidence-manifest.js";
import { managedEvidenceManifestRef, managedEvidencePayloadRootRef, } from "../evidence/managed-evidence-resource-paths.js";
import { inspectLedgerAuthorityLayout } from "../ledger/ledger-authority-layout.js";
import { readDemandAcceptanceCoverage } from "./demand-acceptance-coverage.js";
import { DemandEventSourcingRepository } from "./event-sourcing/demand-event-sourcing-repository.js";
import { currentTargetsOf, } from "./model/demand-aggregate-state-model.js";
import { signalOptions } from "../../foundation/node/abort-signal.js";
const MANIFEST_MAXIMUM_BYTES = parseByteCount(4 * 1024 * 1024, "$manifest.maximumBytes");
function computeVerifyObservationDigest(gates) {
    return computeCanonicalJsonSha256Digest(parseJsonValue({ gates }, "$verify"));
}
/** 本 Demand 曾派工的全部窗口，去重排序；工作声明按窗口检查与释放。 */
export function demandWindowIds(state) {
    return Object.freeze([...new Set(state.targetTasks.map((target) => target.windowId))].sort());
}
const UNCOVERED_SHOWN_MAXIMUM = 20;
const GATE_DETAIL_MAXIMUM = 256;
/**
 * `uncovered:<总数>:<条目,…>`：最多列 20 条，并且不超过门明细的 256 字符——并入 supplement 包之后条目带着
 * requirementId，按条数截会超长。总数始终是全部未覆盖的条数。
 */
function uncoveredDetail(uncovered) {
    let detail = `uncovered:${uncovered.length}:`;
    for (const [index, label] of uncovered.slice(0, UNCOVERED_SHOWN_MAXIMUM).entries()) {
        const next = `${detail}${index === 0 ? "" : ","}${label}`;
        if (next.length > GATE_DETAIL_MAXIMUM)
            break;
        detail = next;
    }
    return detail;
}
function gate(name, status, detail = null) {
    return Object.freeze({ gate: name, status, detail });
}
async function guarded(name, probe) {
    try {
        return await probe();
    }
    catch (error) {
        // 中止不是门的失败：照常上抛，剩下的门也不再白跑。
        if (error instanceof OperationAbortedError)
            throw error;
        return gate(name, "unavailable", errorReasonOf(error) ?? "error");
    }
}
async function configGate(input) {
    const current = await readWakeflowConfigAuthoritySnapshot(input.workspaceRoot, signalOptions(input.signal));
    return current.configDigest === input.snapshot.configDigest
        ? gate("config-authority", "pass")
        : gate("config-authority", "fail", "config-changed");
}
async function ledgerGate(input) {
    const inspection = await inspectLedgerAuthorityLayout(input.ledgerRoot, input.signal);
    return inspection.status === "current"
        ? gate("ledger-layout", "pass")
        : gate("ledger-layout", "fail", inspection.status);
}
async function auditGate(input) {
    const audited = await new DemandEventSourcingRepository(input.demandRoot).audit(signalOptions(input.signal));
    return audited.aggregate.stateDigest === input.loaded.aggregate.stateDigest
        ? gate("demand-root-audit", "pass")
        : gate("demand-root-audit", "fail", "state-digest-drift");
}
function boardGate(input) {
    const state = input.claim?.state;
    if (state === undefined)
        return gate("board-claim", "fail", "package-unknown");
    if (state.status !== "claimed")
        return gate("board-claim", "fail", state.status);
    return state.claim?.demandId === input.loaded.identity.demandId
        ? gate("board-claim", "pass")
        : gate("board-claim", "fail", "claimed-by-other-demand");
}
async function workClaimGate(input) {
    const held = [];
    for (const windowId of input.windowIds) {
        const result = await inspectWorkClaim(input.workspaceRoot, windowId, signalOptions(input.signal));
        if (result.status !== "absent")
            held.push(windowId);
    }
    return held.length === 0
        ? gate("work-claims-released", "pass")
        : gate("work-claims-released", "fail", held.join(","));
}
/**
 * 复审 G6：每条受管证据的负载字节在完成路径上重新哈希——清单树里每个文件的字节数与 sha256 都要
 * 等于磁盘上的；读不到、超长、摘要不等都算该条证据失败（`<evidenceId>:<ref>`）。上限由证据清单
 * 自己的容量（内核 WAKEFLOW_DEMAND_TREE_CAPACITY）压住，所以可归档的证据必然可重哈希。
 */
async function payloadFileMismatch(input, evidenceId, payloadRoot, file) {
    const ref = parsePortableResourcePath(`${payloadRoot}/${file.ref}`, "$evidence");
    let bytes;
    try {
        bytes = (await readStableFile(input.demandRoot, ref, {
            maximumBytes: parseByteCount(Math.max(file.bytes, 1), "$evidence.maximumBytes"),
            ...signalOptions(input.signal),
        })).bytes;
    }
    catch (error) {
        if (error instanceof StableFileReadError)
            return `${evidenceId}:${file.ref}`;
        throw error;
    }
    const matches = bytes.byteLength === file.bytes && computeSha256Digest(bytes, "$evidence") === file.digest;
    return matches ? null : `${evidenceId}:${file.ref}`;
}
async function evidencePayloadMismatch(input, evidenceId, value) {
    let manifest;
    try {
        manifest = parseManagedEvidenceManifest(value);
    }
    catch (error) {
        if (error instanceof ModuleError)
            return `${evidenceId}:manifest`;
        throw error;
    }
    const payloadRoot = managedEvidencePayloadRootRef(evidenceId);
    for (const file of manifest.payload.treeManifest.files) {
        const mismatch = await payloadFileMismatch(input, evidenceId, payloadRoot, file);
        if (mismatch !== null)
            return mismatch;
    }
    return null;
}
async function evidenceGate(input) {
    for (const summary of input.loaded.aggregate.state.managedEvidence ?? []) {
        const read = await readDeterministicJsonFile(input.demandRoot, managedEvidenceManifestRef(summary.evidenceId), { maximumBytes: MANIFEST_MAXIMUM_BYTES, ...signalOptions(input.signal) });
        const value = read.value;
        const evidenceId = value !== null && typeof value === "object" && !Array.isArray(value)
            ? value.evidenceId
            : undefined;
        if (evidenceId !== summary.evidenceId) {
            return gate("evidence-integrity", "fail", summary.evidenceId);
        }
        const mismatch = await evidencePayloadMismatch(input, summary.evidenceId, value);
        if (mismatch !== null)
            return gate("evidence-integrity", "fail", mismatch);
    }
    return gate("evidence-integrity", "pass");
}
function privacyGate(payloadBlockers) {
    return payloadBlockers.length === 0
        ? gate("payload-privacy", "pass")
        : gate("payload-privacy", "fail", String(payloadBlockers.length));
}
/** research Demand 的完成物：至少一条 document 类受管证据（§13.94 D8）；其他类型不设此门。 */
function researchEvidenceGate(input) {
    if (input.loaded.identity.demandType !== "research")
        return null;
    const documents = (input.loaded.aggregate.state.managedEvidence ?? []).filter((summary) => summary.kind === "document");
    return documents.length > 0
        ? gate("research-evidence", "pass")
        : gate("research-evidence", "fail", "document-evidence-missing");
}
/**
 * 任务包声明的证据要求（R4）：当前目标的包 `requiredEvidenceKinds` 的并集都要在受管证据里出现；
 * 没有任何包声明时不设此门。当前目标与验收覆盖读的是同一份（`currentTargetsOf`，1.4.11 B7b）：被替换的包、
 * 收掉的测试代际声明的种类不再算。包从已规划事件重读（与 coverage 同一做法）。
 */
async function requiredEvidenceGate(input) {
    const repository = new DemandEventSourcingRepository(input.demandRoot);
    const required = new Set();
    for (const target of currentTargetsOf(input.loaded.aggregate.state)) {
        const planned = await repository.findTargetTaskPlannedEvent(target.taskPackageId, signalOptions(input.signal));
        for (const kind of planned?.event.data.taskPackage.requiredEvidenceKinds ?? [])
            required.add(kind);
    }
    if (required.size === 0)
        return null;
    const held = new Set((input.loaded.aggregate.state.managedEvidence ?? []).map((summary) => summary.kind));
    const missing = [...required].filter((kind) => !held.has(kind)).sort();
    return missing.length === 0
        ? gate("required-evidence", "pass")
        : gate("required-evidence", "fail", `missing:${missing.join(",")}`);
}
/** 门按固定顺序评估；报告确定性，摘要只依赖门的结果。 */
export async function evaluateVerifyGates(input) {
    const research = researchEvidenceGate(input);
    const requiredEvidence = await guarded("required-evidence", () => requiredEvidenceGate(input));
    const gates = [
        await guarded("config-authority", () => configGate(input)),
        await guarded("ledger-layout", () => ledgerGate(input)),
        await guarded("demand-root-audit", () => auditGate(input)),
        boardGate(input),
        await guarded("work-claims-released", () => workClaimGate(input)),
        // 这里曾有一道 `append-candidates-clear`：它拿盘点里写死的 0 与 0 比，不可能失败——残留的追加候选让
        // 根盘点直接读不出（`demand-root-audit` 报出来）。1.4 第 5 段删除（ADR-0031，open-items K11 ①）。
        await guarded("evidence-integrity", () => evidenceGate(input)),
        ...(input.payloadBlockers === null ? [] : [privacyGate(input.payloadBlockers)]),
        ...(research === null ? [] : [research]),
        ...(requiredEvidence === null ? [] : [requiredEvidence]),
        ...(input.loaded.identity.demandType === "research" ||
            (input.loaded.aggregate.state.lifecycle !== "active" && input.completionGateSet !== true)
            ? []
            : [
                await guarded("requirement-coverage", async () => {
                    const coverage = await readDemandAcceptanceCoverage(input.demandRoot, input.ledgerRoot, input.loaded, input.signal);
                    if (coverage.total === 0)
                        return gate("requirement-coverage", "fail", "acceptance-criteria-empty");
                    if (coverage.uncovered.length === 0)
                        return gate("requirement-coverage", "pass");
                    return gate("requirement-coverage", "fail", uncoveredDetail(coverage.uncovered));
                }),
            ]),
    ];
    return Object.freeze({
        kind: "WakeflowDemandVerifyReport",
        schemaVersion: 1,
        demandId: input.loaded.identity.demandId,
        gates: Object.freeze(gates),
        observationDigest: computeVerifyObservationDigest(gates),
    });
}
