import { ModuleError } from "../../foundation/error/module-error.js";
import { DurableAtomicFileStageRecoveryError, recoverDurableAtomicFileStagesForTargets, } from "../../foundation/filesystem/durable-atomic-file-stage-recovery.js";
import { createFileAtomically, DurableAtomicFileWriteError, replaceFileAtomically, } from "../../foundation/filesystem/durable-atomic-file-write.js";
import { createDirectoryAtomically, DurableDirectoryMaterializationError, } from "../../foundation/filesystem/durable-directory-materialization.js";
import { parsePortableResourcePath } from "../../foundation/filesystem/portable-resource-path.js";
import { RootedDirectoryError, } from "../../foundation/filesystem/rooted-directory.js";
import { readStableFile, StableFileReadError, } from "../../foundation/filesystem/stable-file-read.js";
import { throwIfAborted } from "../../foundation/node/abort-signal.js";
import { currentUserIdOrNull } from "../../foundation/node/current-user.js";
import { parseByteCount } from "../../foundation/numeric/byte-count.js";
import { decodeUtf8, encodeUtf8, Utf8Error } from "../../foundation/text/utf8.js";
import { planClaudeCodePortableSettingsRemovalTransition, planClaudeCodePortableSettingsTransition, } from "./claude-code-portable-settings-transition.js";
/**
 * Wakeflow Host / Claude Code：单个已授权根的 portable settings CAS owner。
 *
 * 本 owner 只创建或精确替换 `.claude/settings.json`，写入内容完全来自 portable
 * transition。它不处理 local settings、statusline、Git ignore、Repository 授权或多根
 * transaction；这些仍由上层 maintenance participant 排序和授权。退出路径（ADR-0024）
 * 用同一个 CAS 精确删除 Wakeflow 的条目：`removedRules` 选项换掉 transition 的规划器，
 * 读取、期望源核对、替换与读回不变。
 */
export const CLAUDE_CODE_SETTINGS_DIRECTORY_REF = parsePortableResourcePath(".claude");
export const CLAUDE_CODE_PORTABLE_SETTINGS_REF = parsePortableResourcePath(".claude/settings.json");
/** Claude Code portable settings 发布失败的稳定、脱敏错误。 */
export class ClaudeCodePortableSettingsPublicationError extends ModuleError {
    static code = "wakeflow-claude-code-portable-settings-publication";
    transitionReason;
    constructor(reason, path, transitionReason = null, options) {
        super(reason, path, options);
        this.transitionReason = transitionReason;
    }
}
const MAXIMUM_SETTINGS_BYTES = parseByteCount(1024 * 1024);
function fail(reason, path, transitionReason = null, cause) {
    throw new ClaudeCodePortableSettingsPublicationError(reason, path, transitionReason, cause === undefined ? undefined : { cause });
}
function assertDirectoryNode(node) {
    if (node.kind !== "directory" ||
        (node.permissionBits !== 0o700 && node.permissionBits !== 0o755) ||
        (currentUserIdOrNull() !== null && node.userId !== currentUserIdOrNull())) {
        fail("directory-policy", "$settingsDirectory");
    }
}
function assertSourceNode(node) {
    if (node.kind !== "file" ||
        node.permissionBits !== 0o644 ||
        node.linkCount !== 1n ||
        (currentUserIdOrNull() !== null && node.userId !== currentUserIdOrNull())) {
        fail("source-policy", "$settings");
    }
}
async function directoryNodeOrNull(root) {
    try {
        const resource = await root.inspectResourceOrNull(CLAUDE_CODE_SETTINGS_DIRECTORY_REF);
        if (resource === null)
            return null;
        assertDirectoryNode(resource.node);
        return resource.node;
    }
    catch (error) {
        if (error instanceof ClaudeCodePortableSettingsPublicationError)
            throw error;
        if (error instanceof RootedDirectoryError)
            fail("root-scope", "$root", null, error);
        throw error;
    }
}
async function sourceOrNull(root, signal) {
    let resource;
    try {
        resource = await root.inspectResourceOrNull(CLAUDE_CODE_PORTABLE_SETTINGS_REF);
    }
    catch (error) {
        if (error instanceof RootedDirectoryError)
            fail("root-scope", "$root", null, error);
        throw error;
    }
    if (resource === null)
        return null;
    assertSourceNode(resource.node);
    try {
        return await readStableFile(root, CLAUDE_CODE_PORTABLE_SETTINGS_REF, {
            maximumBytes: MAXIMUM_SETTINGS_BYTES,
            expectedNode: resource.node,
            ...(signal === undefined ? {} : { signal }),
        });
    }
    catch (error) {
        if (error instanceof StableFileReadError) {
            if (error.reason === "root-scope")
                fail("root-scope", "$root", null, error);
            if (error.reason === "expectation-changed" ||
                error.reason === "source-changed" ||
                error.reason === "not-found") {
                fail("source-changed", "$settings", null, error);
            }
            fail("source-policy", "$settings", null, error);
        }
        throw error;
    }
}
/** 写入路径按托管规则表规划，退出路径只按删除表规划（ADR-0024）；两者互斥由选项类型保证。 */
function planTransition(sourceText, options) {
    return options.removedRules === undefined
        ? planClaudeCodePortableSettingsTransition(sourceText, options.rules, options.retiredRules)
        : planClaudeCodePortableSettingsRemovalTransition(sourceText, options.removedRules);
}
async function inspectSource(root, options) {
    const directoryNode = await directoryNodeOrNull(root);
    const source = directoryNode === null ? null : await sourceOrNull(root, options.signal);
    let sourceText = null;
    if (source !== null) {
        try {
            sourceText = decodeUtf8(source.bytes, "$settings");
        }
        catch (error) {
            if (error instanceof Utf8Error)
                fail("source-policy", "$settings", null, error);
            throw error;
        }
    }
    const transition = planTransition(sourceText, options);
    return Object.freeze({ directoryNode, source, sourceText, transition });
}
/** 只读检查一个已授权根的 portable settings，不返回用户源文本或节点身份。 */
export async function inspectClaudeCodePortableSettings(root, options = {}) {
    throwIfAborted(options.signal);
    const inspection = await inspectSource(root, options);
    return Object.freeze({
        kind: "ClaudeCodePortableSettingsInspection",
        directoryStatus: inspection.directoryNode === null ? "absent" : "present",
        sourceDigest: inspection.source?.digest ?? null,
        transition: inspection.transition,
    });
}
async function ensureSettingsDirectory(root, inspection, signal) {
    if (inspection.directoryNode !== null)
        return;
    try {
        const created = await createDirectoryAtomically(root, CLAUDE_CODE_SETTINGS_DIRECTORY_REF, {
            mode: 0o755,
            ...(signal === undefined ? {} : { signal }),
        });
        assertDirectoryNode(created.node);
    }
    catch (error) {
        if (error instanceof ClaudeCodePortableSettingsPublicationError)
            throw error;
        if (error instanceof DurableDirectoryMaterializationError) {
            fail("operation-failure", "$settingsDirectory", null, error);
        }
        throw error;
    }
}
function assertTransitionReady(transition) {
    if ((transition.status !== "create" && transition.status !== "update") ||
        transition.desiredText === null ||
        transition.desiredDigest === null) {
        fail("transition-blocked", "$transition", transition.reason);
    }
}
/** 发布器的 CAS 基底是调用方确认过的 source：自己读到的 before 不是它就拒绝，目录和文件都不动（W6）。 */
function assertExpectedSource(before, expectedSourceDigest) {
    if (expectedSourceDigest === undefined)
        return;
    if ((before.source?.digest ?? null) !== expectedSourceDigest) {
        fail("source-changed", "$settings");
    }
}
async function publishTransition(root, inspection, signal) {
    const { transition } = inspection;
    assertTransitionReady(transition);
    const bytes = encodeUtf8(transition.desiredText, "$settings");
    try {
        if (transition.status === "create") {
            if (inspection.source !== null)
                fail("source-changed", "$settings");
            await createFileAtomically(root, CLAUDE_CODE_PORTABLE_SETTINGS_REF, bytes, {
                mode: 0o644,
                ...(signal === undefined ? {} : { signal }),
            });
            return;
        }
        if (inspection.source === null)
            fail("source-changed", "$settings");
        await replaceFileAtomically(root, CLAUDE_CODE_PORTABLE_SETTINGS_REF, bytes, {
            mode: 0o644,
            expected: Object.freeze({
                resourcePath: inspection.source.resourcePath,
                node: inspection.source.node,
                byteCount: inspection.source.byteCount,
                digest: inspection.source.digest,
            }),
            ...(signal === undefined ? {} : { signal }),
        });
    }
    catch (error) {
        if (error instanceof ClaudeCodePortableSettingsPublicationError)
            throw error;
        if (error instanceof DurableAtomicFileWriteError) {
            if (error.reason === "target-exists" ||
                error.reason === "expectation-changed" ||
                error.reason === "expectation-read-failure") {
                fail("source-changed", "$settings", null, error);
            }
            if (error.reason === "stage-recovery-required") {
                fail("recovery-required", "$settingsStage", null, error);
            }
            fail("operation-failure", "$settings", null, error);
        }
        throw error;
    }
}
/**
 * 创建、最小更新或幂等复用一个已授权根的 portable settings。
 * 带 `expectedSourceDigest` 时，发布器读到的 before 必须就是它，否则在建目录和写入之前以
 * `source-changed` 拒绝（W6）。
 */
export async function publishClaudeCodePortableSettings(root, options = {}) {
    throwIfAborted(options.signal);
    const before = await inspectSource(root, options);
    assertExpectedSource(before, options.expectedSourceDigest);
    if (before.transition.status === "blocked") {
        fail("transition-blocked", "$transition", before.transition.reason);
    }
    if (before.transition.status === "current") {
        if (before.transition.desiredDigest === null) {
            fail("operation-failure", "$transition");
        }
        return Object.freeze({
            disposition: "current",
            sourceDigest: before.source?.digest ?? null,
            targetDigest: before.transition.desiredDigest,
            transition: before.transition,
        });
    }
    await ensureSettingsDirectory(root, before, options.signal);
    if (before.directoryNode === null) {
        const afterDirectory = await inspectSource(root, options);
        if (afterDirectory.source !== null || afterDirectory.transition.status !== "create") {
            fail("source-changed", "$settings");
        }
    }
    await publishTransition(root, before, options.signal);
    const after = await inspectSource(root, options);
    if (after.transition.status !== "current" ||
        before.transition.desiredDigest === null ||
        after.source?.digest !== before.transition.desiredDigest) {
        fail("operation-failure", "$readback");
    }
    return Object.freeze({
        disposition: before.transition.status === "create" ? "created" : "updated",
        sourceDigest: before.source?.digest ?? null,
        targetDigest: before.transition.desiredDigest,
        transition: before.transition,
    });
}
/** 只结算目标同父目录内属于 portable settings 的 inactive Foundation stage。 */
export async function settleClaudeCodePortableSettingsPublicationStages(root, { signal } = {}) {
    const directory = await directoryNodeOrNull(root);
    if (directory !== null) {
        try {
            const recovery = await recoverDurableAtomicFileStagesForTargets(root, [CLAUDE_CODE_PORTABLE_SETTINGS_REF], signal === undefined ? undefined : { signal });
            if (recovery.activeStageCount !== 0 || recovery.unknownStageCount !== 0) {
                fail("recovery-required", "$settingsStage");
            }
        }
        catch (error) {
            if (error instanceof ClaudeCodePortableSettingsPublicationError)
                throw error;
            if (error instanceof DurableAtomicFileStageRecoveryError) {
                if (error.reason === "root-scope")
                    fail("root-scope", "$root", null, error);
                fail("recovery-required", "$settingsStage", null, error);
            }
            throw error;
        }
    }
}
