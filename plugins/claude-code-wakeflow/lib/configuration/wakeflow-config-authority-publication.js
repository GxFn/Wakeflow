import { failWith, ModuleError } from "../foundation/error/module-error.js";
import { createFileAtomically, DurableAtomicFileWriteError, } from "../foundation/filesystem/durable-atomic-file-write.js";
import { sameFileNodeSnapshot } from "../foundation/filesystem/file-node-snapshot.js";
import { OperationAbortedError, throwIfAborted } from "../foundation/node/abort-signal.js";
import { requireCurrentUserId } from "../foundation/node/current-user.js";
import { encodeUtf8 } from "../foundation/text/utf8.js";
import { computeWakeflowConfigDigest } from "./wakeflow-config.js";
import { readWakeflowConfigAuthoritySnapshot, WAKEFLOW_CONFIG_AUTHORITY_FILE_MODE, WAKEFLOW_CONFIG_FILE_REF, WAKEFLOW_CONFIG_MAXIMUM_BYTES, } from "./wakeflow-config-authority-snapshot.js";
import { renderWakeflowConfig } from "./wakeflow-config-document.js";
import { validateWakeflowConfigRootPlacements, WakeflowConfigRootPlacementError, } from "./wakeflow-config-root-placement.js";
/** Config 首次发布失败时返回的稳定、脱敏错误。 */
export class WakeflowConfigAuthorityPublicationError extends ModuleError {
    static code = "wakeflow-config-authority-publication";
}
const fail = failWith(WakeflowConfigAuthorityPublicationError);
async function assertCurrentUserRoot(root, expectedUserId) {
    try {
        const node = await root.assertCurrent("$root");
        if (node.userId !== expectedUserId)
            fail("root-policy", "$root");
    }
    catch (error) {
        if (error instanceof WakeflowConfigAuthorityPublicationError)
            throw error;
        fail("root-scope", "$root", error);
    }
}
function renderModelBytes(model) {
    let bytes;
    try {
        bytes = encodeUtf8(renderWakeflowConfig(model), "$config");
    }
    catch (cause) {
        fail("config", "$config", cause);
    }
    if (bytes.byteLength > WAKEFLOW_CONFIG_MAXIMUM_BYTES) {
        fail("capacity", "$config");
    }
    return bytes;
}
async function assertPlacements(root, model) {
    try {
        await validateWakeflowConfigRootPlacements(root, model);
    }
    catch (error) {
        if (error instanceof WakeflowConfigRootPlacementError) {
            if (error.reason === "root-scope")
                fail("root-scope", "$root", error);
            if (error.reason === "input")
                fail("input", error.path, error);
            fail("placement", error.path, error);
        }
        fail("placement", "$placements", error);
    }
}
function computeModelDigest(model) {
    try {
        return computeWakeflowConfigDigest(model);
    }
    catch (cause) {
        fail("config", "$config", cause);
    }
}
function mapAtomicWriteError(error) {
    if (error.reason === "target-exists") {
        fail("target-exists", "$resourcePath");
    }
    if (error.reason === "input")
        fail("input", error.path);
    if (error.reason === "capacity")
        fail("capacity", "$config");
    if (error.reason === "root-scope" || error.reason === "parent-changed") {
        fail("root-scope", "$root");
    }
    if (error.commitUncertain)
        fail("commit-uncertain", "$resourcePath");
    fail("publication-failure", "$resourcePath");
}
async function publishBytes(root, bytes, signal) {
    try {
        return await createFileAtomically(root, WAKEFLOW_CONFIG_FILE_REF, bytes, {
            mode: WAKEFLOW_CONFIG_AUTHORITY_FILE_MODE,
            ...(signal === undefined ? {} : { signal }),
        });
    }
    catch (error) {
        if (error instanceof OperationAbortedError)
            throw error;
        if (error instanceof DurableAtomicFileWriteError) {
            mapAtomicWriteError(error);
        }
        fail("publication-failure", "$resourcePath", error);
    }
}
async function readBackCommittedAuthority(root) {
    try {
        return await readWakeflowConfigAuthoritySnapshot(root);
    }
    catch (cause) {
        fail("commit-uncertain", "$resourcePath", cause);
    }
}
function assertReadback(publication, authority, expectedConfigDigest, expectedUserId) {
    if (publication.resourcePath !== WAKEFLOW_CONFIG_FILE_REF ||
        publication.node.kind !== "file" ||
        publication.node.permissionBits !== WAKEFLOW_CONFIG_AUTHORITY_FILE_MODE ||
        publication.node.linkCount !== 1n ||
        publication.node.userId !== expectedUserId ||
        authority.source.resourcePath !== publication.resourcePath ||
        authority.source.byteCount !== publication.byteCount ||
        authority.source.digest !== publication.digest ||
        !sameFileNodeSnapshot(authority.source.node, publication.node) ||
        authority.configDigest !== expectedConfigDigest) {
        fail("commit-uncertain", "$resourcePath");
    }
}
/**
 * 从严格模型持久创建此前不存在的 `wakeflow.config.json`。
 *
 * 只有 Foundation 已同步文件与父目录，且 Config Snapshot 回读同一物理节点和语义
 * 权威事实后，函数才返回成功。任意现存目标一律拒绝；本入口不提供确保存在、替换
 * 或隐式修复语义。模型是调用方已解析的类型化值。
 */
export async function publishWakeflowConfigAuthority(root, model, { signal } = {}) {
    throwIfAborted(signal);
    const expectedUserId = requireCurrentUserId(() => fail("unsupported-platform", "$root"));
    const bytes = renderModelBytes(model);
    const expectedConfigDigest = computeModelDigest(model);
    await assertCurrentUserRoot(root, expectedUserId);
    await assertPlacements(root, model);
    // 位置检查可能触及多个同级根目录；提交前再次确认 Workspace 根目录所有者和当前状态。
    await assertCurrentUserRoot(root, expectedUserId);
    throwIfAborted(signal);
    const publication = await publishBytes(root, bytes, signal);
    // 发布已经跨过不替换目标的提交点；此后的失败不能再表述为“提交前已取消”。
    const authority = await readBackCommittedAuthority(root);
    assertReadback(publication, authority, expectedConfigDigest, expectedUserId);
    return Object.freeze({
        publication,
        authority,
    });
}
