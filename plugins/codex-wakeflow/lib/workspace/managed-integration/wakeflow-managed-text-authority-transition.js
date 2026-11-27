import { computeSha256Digest } from "../../foundation/crypto/sha256.js";
import { failWith, ModuleError } from "../../foundation/error/module-error.js";
import { encodeUtf8, Utf8Error } from "../../foundation/text/utf8.js";
import { inspectWakeflowManagedTextEnvelope, recomposeWakeflowManagedTextEnvelope, WakeflowManagedTextEnvelopeError, } from "./wakeflow-managed-text-envelope.js";
/** Managed Text 权威转换失败的稳定、脱敏错误。 */
export class WakeflowManagedTextAuthorityTransitionError extends ModuleError {
    static code = "wakeflow-managed-text-authority-transition";
}
const fail = failWith(WakeflowManagedTextAuthorityTransitionError);
function withBodyDigest(target, path) {
    let bodyDigest;
    try {
        bodyDigest = computeSha256Digest(encodeUtf8(target.body, path), path);
    }
    catch (error) {
        if (error instanceof Utf8Error)
            fail("target", path, error);
        throw error;
    }
    return Object.freeze({ target, bodyDigest });
}
function inspectSource(value) {
    try {
        return inspectWakeflowManagedTextEnvelope(value);
    }
    catch (error) {
        if (error instanceof WakeflowManagedTextEnvelopeError) {
            fail("envelope", "$source", error);
        }
        throw error;
    }
}
function sameManagedBody(envelope, target) {
    return (envelope.kind === "managed" &&
        envelope.bodyDigest === target.bodyDigest &&
        envelope.body === target.target.body);
}
/**
 * 检查当前正文所有权并生成零 I/O 的幂等 current 或精确重组候选。
 */
export function planWakeflowManagedTextAuthorityTransition(sourceValue, requestValue) {
    const desired = withBodyDigest(requestValue.desiredTarget, "$request.desiredTarget");
    const currentTargets = requestValue.currentTargets.map((target, index) => withBodyDigest(target, `$request.currentTargets/${index}`));
    const sourceEnvelope = inspectSource(sourceValue);
    if (sourceEnvelope.kind === "managed" &&
        (sourceEnvelope.component !== desired.target.component ||
            sourceEnvelope.owner !== desired.target.owner)) {
        fail("relation", "$source");
    }
    if (sameManagedBody(sourceEnvelope, desired)) {
        return Object.freeze({
            disposition: "current",
            sourceAuthority: "desired",
            target: null,
        });
    }
    if (sourceEnvelope.kind === "managed") {
        const admitted = currentTargets.some((target) => sameManagedBody(sourceEnvelope, target));
        if (!admitted)
            fail("unadmitted-source", "$source");
    }
    let target;
    try {
        target = recomposeWakeflowManagedTextEnvelope(sourceValue, desired.target);
    }
    catch (error) {
        if (error instanceof WakeflowManagedTextEnvelopeError) {
            fail("envelope", "$source", error);
        }
        throw error;
    }
    if (target.disposition === "current")
        fail("envelope", "$source");
    return Object.freeze({
        disposition: "recompose-required",
        sourceAuthority: sourceEnvelope.kind === "managed" ? "admitted-current" : "unmanaged",
        target,
    });
}
