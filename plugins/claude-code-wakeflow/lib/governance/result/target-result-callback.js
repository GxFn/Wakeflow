import { failWith, ModuleError } from "../../foundation/error/module-error.js";
import { parsePortableResourcePath, } from "../../foundation/filesystem/portable-resource-path.js";
import { parseUtcInstant } from "../../foundation/time/utc-instant.js";
import { deriveDurableId } from "../../kernel/ids.js";
import { findPromptLanding } from "../../kernel/prompt-digest.js";
import { parseWakeflowWindowHostBindingId, } from "../../contracts/identity/wakeflow-window-host-binding-id.js";
import { computeDeliveryPromptDigest } from "../delivery/delivery-envelope.js";
/**
 * Wakeflow Governance / Result：结果导入随附的 wake-controller 回调记录（§13.87 D1）。
 *
 * 回调不是投递：不取工作声明、不要求目标 Agent 记结局。记录冻结 Controller 窗口、
 * 绑定代际、可移植 prompt 与摘要；落地由 Controller 会话在 `issuedAt` 之后、摘要相符的
 * `user-prompt-submit` 记录证明，读侧惰性派生。重发只换绑定与代际，prompt 不变。
 */
/** 回调代际上限：一次签发加三次重发（复用投递的 rearm 上限）。 */
export const TARGET_RESULT_CALLBACK_GENERATION_LIMIT = 4;
/** 回调静默阈值：签发后十分钟无落地记录即 silent，可由 rearm_delivery 重发（与投递落地静默一致）。 */
export const TARGET_RESULT_CALLBACK_SILENCE_MILLISECONDS = 10 * 60 * 1000;
class TargetResultCallbackError extends ModuleError {
    static code = "wakeflow-target-result-callback";
}
const fail = failWith(TargetResultCallbackError);
function generation(value, minimum, path) {
    if (!Number.isSafeInteger(value) ||
        value < minimum ||
        value > TARGET_RESULT_CALLBACK_GENERATION_LIMIT) {
        fail("relation", path);
    }
    return value;
}
/** 回调 prompt 的摘要覆盖去除首尾空白后的文本，与投递信封的最终 prompt 摘要同一算法。 */
export function computeTargetResultCallbackPromptDigest(prompt, path = "$callback/portablePrompt") {
    return computeDeliveryPromptDigest(prompt, path);
}
/** 回调身份由结果身份派生：一份结果只有一条回调，重发只换代际。 */
export function deriveTargetResultCallbackId(targetResultId) {
    return deriveDurableId("target-delivery", "target-result-callback", targetResultId);
}
/** 签发一条回调记录：摘要由 prompt 算出，代际恒为 1。键序就是持久化的键序。 */
export function createTargetResultCallbackRecord(input) {
    return Object.freeze({
        callbackId: input.callbackId,
        controllerWindowId: input.controllerWindowId,
        bindingId: input.bindingId,
        bindingDigest: input.bindingDigest,
        portablePrompt: input.portablePrompt,
        promptDigest: computeTargetResultCallbackPromptDigest(input.portablePrompt),
        generation: 1,
        issuedAt: input.issuedAt,
    });
}
/** 读回的回调记录（事件 Schema 认定过的值）：标识与摘要的品牌由 Schema 证明，时刻要查日历。 */
export function decodeTargetResultCallbackRecord(wire, path = "$callback") {
    return Object.freeze({
        callbackId: wire.callbackId,
        controllerWindowId: wire.controllerWindowId,
        bindingId: wire.bindingId,
        bindingDigest: wire.bindingDigest,
        portablePrompt: wire.portablePrompt,
        promptDigest: wire.promptDigest,
        generation: wire.generation,
        issuedAt: parseUtcInstant(wire.issuedAt, `${path}/issuedAt`),
    });
}
/** 回调记录自己的关系：摘要覆盖的就是这份 prompt。 */
export function assertTargetResultCallbackRecordRelations(record, path = "$callback") {
    if (computeTargetResultCallbackPromptDigest(record.portablePrompt, `${path}/portablePrompt`) !==
        record.promptDigest) {
        fail("relation", `${path}/promptDigest`);
    }
}
/** 重发自己的关系：上一代在 1 到上限之间，新一代恰好加一。 */
export function assertTargetResultCallbackReissueRelations(reissue, path = "$reissue") {
    generation(reissue.previousGeneration, 1, `${path}/previousGeneration`);
    generation(reissue.generation, 2, `${path}/generation`);
    if (reissue.generation !== reissue.previousGeneration + 1) {
        fail("relation", `${path}/generation`);
    }
}
/** 签发一次重发：代际关系在这里核对。键序就是持久化的键序。 */
export function createTargetResultCallbackReissue(input) {
    assertTargetResultCallbackReissueRelations(input);
    return Object.freeze({
        targetResultId: input.targetResultId,
        callbackId: input.callbackId,
        previousGeneration: input.previousGeneration,
        generation: input.generation,
        controllerWindowId: input.controllerWindowId,
        bindingId: input.bindingId,
        bindingDigest: input.bindingDigest,
        promptDigest: input.promptDigest,
        issuedAt: input.issuedAt,
    });
}
/**
 * 读回的重发（事件 Schema 认定过的值）。重发事件版本 1 的 Schema 对 `bindingId` 比品牌宽，所以它仍要解析；
 * 收紧已持久化的 Schema 会拒绝历史。代际关系由 `assertTargetResultCallbackReissueRelations` 查。
 */
export function decodeTargetResultCallbackReissue(wire, path = "$reissue") {
    return Object.freeze({
        targetResultId: wire.targetResultId,
        callbackId: wire.callbackId,
        previousGeneration: wire.previousGeneration,
        generation: wire.generation,
        controllerWindowId: wire.controllerWindowId,
        bindingId: parseWakeflowWindowHostBindingId(wire.bindingId, `${path}/bindingId`),
        bindingDigest: wire.bindingDigest,
        promptDigest: wire.promptDigest,
        issuedAt: parseUtcInstant(wire.issuedAt, `${path}/issuedAt`),
    });
}
/** 读回的证据解析收据（事件 Schema 认定过的值，条数上限由 Schema 证明）：定位符是可移植路径，要解析。 */
export function decodeTargetResultEvidenceResolutions(wire, path = "$evidenceResolution") {
    return Object.freeze(wire.map((entry, index) => Object.freeze({
        ref: parsePortableResourcePath(entry.ref, `${path}/${index}/ref`),
        digest: entry.digest,
        evidenceId: entry.evidenceId,
        bytes: entry.bytes,
    })));
}
/** 证据解析收据自己的关系：定位符不重复，字节数是安全的非负整数。 */
export function assertTargetResultEvidenceResolutionRelations(resolutions, path = "$evidenceResolution") {
    const refs = new Set();
    for (const [index, entry] of resolutions.entries()) {
        if (refs.has(entry.ref))
            fail("relation", `${path}/${index}/ref`);
        refs.add(entry.ref);
        if (!Number.isSafeInteger(entry.bytes) || entry.bytes < 0) {
            fail("relation", `${path}/${index}/bytes`);
        }
    }
}
/** 回调状态由读侧惰性派生：决定已记录即 acknowledged，否则按落地记录与静默阈值判断。 */
export function deriveTargetResultCallbackStatus(input) {
    const issued = Date.parse(input.issuedAt);
    const landed = findPromptLanding(input.landingRecords.filter((record) => Date.parse(record.recordedAt) >= issued), { promptDigest: input.promptDigest, permitId: input.callbackId })?.record;
    if (input.acknowledged) {
        return Object.freeze({
            status: "acknowledged",
            landedRecordId: landed?.recordId ?? null,
            landedAt: landed?.recordedAt ?? null,
        });
    }
    if (landed !== undefined) {
        return Object.freeze({
            status: "landed",
            landedRecordId: landed.recordId,
            landedAt: landed.recordedAt,
        });
    }
    const silent = Date.parse(input.now) - Date.parse(input.issuedAt) > input.silenceMilliseconds;
    return Object.freeze({
        status: silent ? "silent" : "pending",
        landedRecordId: null,
        landedAt: null,
    });
}
