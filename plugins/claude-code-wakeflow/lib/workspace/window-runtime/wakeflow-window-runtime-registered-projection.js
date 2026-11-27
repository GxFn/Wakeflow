import { WAKEFLOW_SHA256_DIGEST_SCHEMA } from "../../contracts/generated/foundation/sha256-digest.generated.js";
import { WAKEFLOW_WINDOW_RUNTIME_REGISTERED_PROJECTION_SCHEMA, } from "../../contracts/generated/workspace/window-runtime-registered-projection.generated.js";
import { WAKEFLOW_WINDOW_RUNTIME_UNREGISTERED_PROJECTION_SCHEMA } from "../../contracts/generated/workspace/window-runtime-unregistered-projection.generated.js";
import { computeCanonicalJsonSha256Digest } from "../../foundation/crypto/canonical-json-sha256.js";
import { computeSha256Digest } from "../../foundation/crypto/sha256.js";
import { renderDeterministicJsonDocument } from "../../foundation/data/deterministic-json-document.js";
import { parseJsonValue } from "../../foundation/data/json-value.js";
import { failWith, ModuleError } from "../../foundation/error/module-error.js";
import { createRuntimeJsonSchemaValidator } from "../../foundation/schema/runtime-json-schema.js";
import { encodeUtf8 } from "../../foundation/text/utf8.js";
import { wakeflowWindowHostBindingRef, wakeflowWindowRuntimeProjectionRef, } from "../wakeflow-window-runtime-paths.js";
import { WAKEFLOW_WINDOW_RUNTIME_PROJECTION_KIND, WAKEFLOW_WINDOW_RUNTIME_PROJECTION_VERSION, } from "./wakeflow-window-runtime-unregistered-projection.js";
/** Registered projection 编译或准入失败的稳定、脱敏错误。 */
export class WakeflowWindowRuntimeRegisteredProjectionError extends ModuleError {
    static code = "wakeflow-window-runtime-registered-projection";
}
const fail = failWith(WakeflowWindowRuntimeRegisteredProjectionError);
const validateWire = createRuntimeJsonSchemaValidator(WAKEFLOW_WINDOW_RUNTIME_REGISTERED_PROJECTION_SCHEMA, [WAKEFLOW_SHA256_DIGEST_SCHEMA, WAKEFLOW_WINDOW_RUNTIME_UNREGISTERED_PROJECTION_SCHEMA]);
function projectionBasis(value) {
    return {
        kind: WAKEFLOW_WINDOW_RUNTIME_PROJECTION_KIND,
        schemaVersion: WAKEFLOW_WINDOW_RUNTIME_PROJECTION_VERSION,
        programId: value.programId,
        hostId: value.hostId,
        windowId: value.windowId,
        role: value.role,
        logicalRoot: value.logicalRoot,
        configuredPlacement: value.configuredPlacement,
        identity: value.identity,
        rootObservation: value.rootObservation,
        preflight: value.preflight,
        sourceFingerprints: value.sourceFingerprints,
    };
}
function assertSources(profile, source, binding) {
    if (!profile.surfaces.windowIdentity ||
        profile.hostId !== source.hostId ||
        source.programId !== binding.programId ||
        source.hostId !== binding.hostId ||
        source.windowId !== binding.windowId) {
        fail("source", "$sources");
    }
}
/**
 * 从当前 topology 投影与私有 Binding 编译脱敏 registered 投影。三份来源都是类型化的（profile 是宿主
 * 常量，投影由本层编译，Binding 由记录读取方解析）；它们之间的关系在这里核对。
 */
function compileWakeflowWindowRuntimeRegisteredProjection(profile, source, binding) {
    assertSources(profile, source, binding);
    const reason = Object.freeze({
        code: "root-unobserved",
        source: "root-observation",
    });
    const basis = {
        kind: WAKEFLOW_WINDOW_RUNTIME_PROJECTION_KIND,
        schemaVersion: WAKEFLOW_WINDOW_RUNTIME_PROJECTION_VERSION,
        programId: source.programId,
        hostId: source.hostId,
        windowId: source.windowId,
        role: source.role,
        logicalRoot: source.logicalRoot,
        configuredPlacement: source.configuredPlacement,
        identity: Object.freeze({
            status: "registered",
            bindingRef: wakeflowWindowHostBindingRef(profile, binding.windowId),
            bindingId: binding.bindingId,
        }),
        rootObservation: source.rootObservation,
        preflight: Object.freeze({
            status: "blocked",
            blockingReasons: Object.freeze([reason]),
        }),
        sourceFingerprints: Object.freeze({
            desiredTopologyDigest: source.sourceFingerprints.desiredTopologyDigest,
            windowTopologyDigest: source.sourceFingerprints.windowTopologyDigest,
            rootObservationDigest: source.sourceFingerprints.rootObservationDigest,
        }),
    };
    const body = projectionBasis(basis);
    const projection = Object.freeze({
        ...body,
        projectionDigest: computeCanonicalJsonSha256Digest(body),
    });
    const validated = validateWire(parseJsonValue(projection, "$projection"));
    if (!validated.ok)
        fail("schema", validated.path);
    return projection;
}
/** 编译一份带资源引用、确定性文档和物理字节摘要的 registered 投影目标。 */
export function compileWakeflowWindowRuntimeRegisteredProjectionEntry(profile, unregistered, binding) {
    const projection = compileWakeflowWindowRuntimeRegisteredProjection(profile, unregistered, binding);
    const document = renderDeterministicJsonDocument(projection, "$windowRuntimeProjection");
    return Object.freeze({
        windowId: projection.windowId,
        resourceRef: wakeflowWindowRuntimeProjectionRef(profile, projection.windowId),
        projection,
        document,
        documentDigest: computeSha256Digest(encodeUtf8(document, "$windowRuntimeProjection")),
    });
}
