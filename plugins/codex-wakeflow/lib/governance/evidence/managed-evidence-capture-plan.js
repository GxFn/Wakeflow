import { parseWakeflowDurableIdOfKind, WakeflowDurableIdError, } from "../../contracts/identity/wakeflow-durable-id.js";
import { computeCanonicalJsonSha256Digest } from "../../foundation/crypto/canonical-json-sha256.js";
import { parseSha256Digest, Sha256Error, } from "../../foundation/crypto/sha256.js";
import { PassiveOwnDataError, parsePlainRecord } from "../../foundation/data/passive-own-data.js";
import { failWith, ModuleError } from "../../foundation/error/module-error.js";
import { DemandEventStreamPositionError, parseDemandEventStreamRevision, } from "../../contracts/identity/demand-event-stream-position.js";
import { ManagedEvidenceManifestError, parseManagedEvidenceManifest, } from "./managed-evidence-manifest.js";
/**
 * Wakeflow Governance / Evidence：零写capture结果的纯计划合同。
 *
 * Capture Planning Service负责读取Config、Demand与source；本模块只关闭它返回的
 * Config摘要、Event Sourcing追加预期和完整Manifest。`planDigest`证明调用方交回的
 * plan仍是同一份preview，不授予文件写入、Event追加或恢复能力。
 */
export const MANAGED_EVIDENCE_CAPTURE_PLAN_KIND = "WakeflowManagedEvidenceCapturePlan";
export const MANAGED_EVIDENCE_CAPTURE_PLAN_VERSION = 1;
/** Capture plan无法形成单一零写preview时的稳定错误。 */
export class ManagedEvidenceCapturePlanError extends ModuleError {
    static code = "wakeflow-managed-evidence-capture-plan";
}
const fail = failWith(ManagedEvidenceCapturePlanError);
const CREATE_FIELDS = Object.freeze(["configDigest", "expectedDemand", "manifest"]);
const EXPECTATION_FIELDS = Object.freeze([
    "lastEventDigest",
    "lastEventId",
    "stateDigest",
    "streamRevision",
]);
function exactRecord(value, fields, path) {
    let record;
    try {
        record = parsePlainRecord(value, path);
    }
    catch (error) {
        if (error instanceof PassiveOwnDataError)
            fail("input", path, error);
        throw error;
    }
    const actual = Object.keys(record).sort();
    const expected = [...fields].sort();
    if (actual.length !== expected.length || actual.some((key, index) => key !== expected[index])) {
        fail("input", path);
    }
    return record;
}
function parseDigest(value, path) {
    try {
        return parseSha256Digest(value, path);
    }
    catch (error) {
        if (error instanceof Sha256Error)
            fail("digest", path, error);
        throw error;
    }
}
function parseLastEventId(value) {
    try {
        return parseWakeflowDurableIdOfKind(value, "demand-event", "$/expectedDemand/lastEventId");
    }
    catch (error) {
        if (error instanceof WakeflowDurableIdError) {
            fail("identifier", "$/expectedDemand/lastEventId", error);
        }
        throw error;
    }
}
function parseExpectation(value) {
    const record = exactRecord(value, EXPECTATION_FIELDS, "$/expectedDemand");
    let streamRevision;
    try {
        streamRevision = parseDemandEventStreamRevision(record.streamRevision, "$/expectedDemand/streamRevision");
    }
    catch (error) {
        if (error instanceof DemandEventStreamPositionError) {
            fail("position", "$/expectedDemand/streamRevision", error);
        }
        throw error;
    }
    return Object.freeze({
        streamRevision,
        stateDigest: parseDigest(record.stateDigest, "$/expectedDemand/stateDigest"),
        lastEventId: parseLastEventId(record.lastEventId),
        lastEventDigest: parseDigest(record.lastEventDigest, "$/expectedDemand/lastEventDigest"),
    });
}
function parseManifest(value) {
    try {
        return parseManagedEvidenceManifest(value);
    }
    catch (error) {
        if (error instanceof ManagedEvidenceManifestError) {
            fail("manifest", "$/manifest", error);
        }
        throw error;
    }
}
function buildBasis(configDigestValue, expectationValue, manifestValue) {
    const configDigest = parseDigest(configDigestValue, "$/configDigest");
    const expectedDemand = parseExpectation(expectationValue);
    const manifest = parseManifest(manifestValue);
    if (configDigest !== manifest.recordedBy.configDigest) {
        fail("relation", "$/configDigest");
    }
    return Object.freeze({
        kind: MANAGED_EVIDENCE_CAPTURE_PLAN_KIND,
        schemaVersion: MANAGED_EVIDENCE_CAPTURE_PLAN_VERSION,
        configDigest,
        expectedDemand,
        manifest,
    });
}
/** 从Planning已确认的三个事实生成确定性capture plan。 */
export function createManagedEvidenceCapturePlan(value) {
    const record = exactRecord(value, CREATE_FIELDS, "$input");
    const basis = buildBasis(record.configDigest, record.expectedDemand, record.manifest);
    return Object.freeze({
        ...basis,
        planDigest: computeCanonicalJsonSha256Digest(basis, "$plan"),
    });
}
