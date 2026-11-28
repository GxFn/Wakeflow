import { parseWakeflowDurableIdOfKind, } from "../../contracts/identity/wakeflow-durable-id.js";
import { computeCanonicalJsonSha256Digest } from "../../foundation/crypto/canonical-json-sha256.js";
import { parseSha256Digest } from "../../foundation/crypto/sha256.js";
import { parsePlainRecord } from "../../foundation/data/passive-own-data.js";
import { failWith, ModuleError } from "../../foundation/error/module-error.js";
import { parseDemandEventStreamRevision, } from "../../contracts/identity/demand-event-stream-position.js";
import { parseManagedEvidenceManifest, } from "./managed-evidence-manifest.js";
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
class ManagedEvidenceCapturePlanError extends ModuleError {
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
/**
 * 字段集合不对报本模块的 `input`；普通记录、摘要、身份、流位置与 Manifest 的解析错误原样上抛，带着同一个
 * 位置——两个调用方（捕获规划的 preview、事务的关系复验）都把计划里的任何失败报成自己的一个原因。
 */
function exactRecord(value, fields, path) {
    const record = parsePlainRecord(value, path);
    const actual = Object.keys(record).sort();
    const expected = [...fields].sort();
    if (actual.length !== expected.length || actual.some((key, index) => key !== expected[index])) {
        fail("input", path);
    }
    return record;
}
function parseExpectation(value) {
    const record = exactRecord(value, EXPECTATION_FIELDS, "$/expectedDemand");
    return Object.freeze({
        streamRevision: parseDemandEventStreamRevision(record.streamRevision, "$/expectedDemand/streamRevision"),
        stateDigest: parseSha256Digest(record.stateDigest, "$/expectedDemand/stateDigest"),
        lastEventId: parseWakeflowDurableIdOfKind(record.lastEventId, "demand-event", "$/expectedDemand/lastEventId"),
        lastEventDigest: parseSha256Digest(record.lastEventDigest, "$/expectedDemand/lastEventDigest"),
    });
}
function buildBasis(configDigestValue, expectationValue, manifestValue) {
    const configDigest = parseSha256Digest(configDigestValue, "$/configDigest");
    const expectedDemand = parseExpectation(expectationValue);
    const manifest = parseManagedEvidenceManifest(manifestValue);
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
