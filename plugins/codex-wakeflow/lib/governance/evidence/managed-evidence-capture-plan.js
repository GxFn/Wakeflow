import { computeCanonicalJsonSha256Digest } from "../../foundation/crypto/canonical-json-sha256.js";
import { failWith, ModuleError } from "../../foundation/error/module-error.js";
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
/**
 * 从Planning已确认的三个事实生成确定性capture plan。三个事实都是带类型的值（open-items L27）：摘要与身份
 * 的品牌、流位置的数字品牌由交来它们的一方在各自的源头认定，Manifest 由它的编解码签发；这里只按计划的键序
 * 合成，并核对一条关系：计划的 Config 摘要就是 Manifest 记录的那一个。
 */
export function createManagedEvidenceCapturePlan(facts) {
    const { configDigest, expectedDemand, manifest } = facts;
    if (configDigest !== manifest.recordedBy.configDigest) {
        fail("relation", "$/configDigest");
    }
    const basis = Object.freeze({
        kind: MANAGED_EVIDENCE_CAPTURE_PLAN_KIND,
        schemaVersion: MANAGED_EVIDENCE_CAPTURE_PLAN_VERSION,
        configDigest,
        expectedDemand: Object.freeze({
            streamRevision: expectedDemand.streamRevision,
            stateDigest: expectedDemand.stateDigest,
            lastEventId: expectedDemand.lastEventId,
            lastEventDigest: expectedDemand.lastEventDigest,
        }),
        manifest,
    });
    return Object.freeze({
        ...basis,
        planDigest: computeCanonicalJsonSha256Digest(basis, "$plan"),
    });
}
