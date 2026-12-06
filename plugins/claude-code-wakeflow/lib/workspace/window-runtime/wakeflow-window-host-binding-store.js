import { canonicalizeJson } from "../../foundation/data/canonical-json.js";
import { DeterministicJsonDocumentError } from "../../foundation/data/deterministic-json-document.js";
import { JsonValueError } from "../../foundation/data/json-value.js";
import { PassiveOwnDataError } from "../../foundation/data/passive-own-data.js";
import { ModuleError } from "../../foundation/error/module-error.js";
import { readDeterministicJsonFile } from "../../foundation/filesystem/deterministic-json-file.js";
import { hasDurableAtomicFileStagePrefix } from "../../foundation/filesystem/durable-atomic-file-stage-address.js";
import { createFileAtomically, replaceFileAtomically, } from "../../foundation/filesystem/durable-atomic-file-write.js";
import { DurableAtomicFileWriteError } from "../../foundation/filesystem/durable-atomic-file-write-contract.js";
import { unlinkRegularFileExactly } from "../../foundation/filesystem/exact-regular-file-unlink.js";
import { isPrivateDirectory, isPrivateFile, } from "../../foundation/filesystem/private-node-policy.js";
import { RootedDirectoryError, } from "../../foundation/filesystem/rooted-directory.js";
import { readStableResourceDirectory, readStableResourceDirectoryOrNull, StableDirectoryReadError, } from "../../foundation/filesystem/stable-directory-read.js";
import { StableFileReadError, } from "../../foundation/filesystem/stable-file-read.js";
import { StrictTextFileError } from "../../foundation/filesystem/strict-text-file.js";
import { throwIfAborted } from "../../foundation/node/abort-signal.js";
import { parseByteCount } from "../../foundation/numeric/byte-count.js";
import { encodeUtf8 } from "../../foundation/text/utf8.js";
import { readUtcWallClock, UtcWallClockError, } from "../../foundation/time/wall-clock.js";
import { settleStagesOfDeadWritersStrictly, withWorkspaceLockOrRefuse, } from "../../kernel/workspace-locks.js";
import { createWakeflowWindowHostBinding, parseWakeflowWindowHostBindingDocument, renderWakeflowWindowHostBinding, WakeflowWindowHostBindingError, } from "./wakeflow-window-host-binding.js";
import { createWakeflowWindowHostBindingId, WakeflowWindowHostBindingIdError, } from "../../contracts/identity/wakeflow-window-host-binding-id.js";
import { parseWakeflowDurableIdOfKindOrNull } from "../../contracts/identity/wakeflow-durable-id.js";
import { WakeflowWindowHostIdentityProfileError, } from "./wakeflow-window-host-identity-profile.js";
import { wakeflowWindowHostBindingRef, wakeflowWindowHostBindingRootRef, } from "../wakeflow-window-runtime-paths.js";
/** Binding store 物理操作失败的稳定、脱敏错误。 */
export class WakeflowWindowHostBindingStoreError extends ModuleError {
    static code = "wakeflow-window-host-binding-store";
    bindingAuthority;
    constructor(reason, path, bindingAuthority = "unchanged", options) {
        super(reason, path, options);
        this.bindingAuthority = bindingAuthority;
    }
}
const MAXIMUM_BINDING_BYTES = parseByteCount(64 * 1024);
function fail(reason, path, bindingAuthority = "unchanged", cause) {
    throw new WakeflowWindowHostBindingStoreError(reason, path, bindingAuthority, cause === undefined ? undefined : { cause });
}
async function readInventory(root, authority, signal) {
    let directory;
    try {
        // 登记表的成员之外，最多还有一份登记文件的暂存和一个文件锁版本留下的登记锁。
        directory = await readStableResourceDirectory(root, authority.bindingRootRef, {
            maximumEntries: authority.bindingRefs.length + 2,
            ...(signal === undefined ? {} : { signal }),
        });
    }
    catch (error) {
        if (error instanceof StableDirectoryReadError) {
            fail("layout", "$bindingRoot", "unchanged", error);
        }
        throw error;
    }
    if (!isPrivateDirectory(directory.directoryNode))
        fail("layout", "$bindingRoot");
    const expected = new Set(authority.bindingRefs);
    const bindings = [];
    for (const entry of directory.entries) {
        // 登记留下的原子暂存不是成员；清它们的是下一次登记。
        if (hasDurableAtomicFileStagePrefix(entry.name))
            continue;
        // 文件锁版本（1.4.3 及之前）的登记被强杀后留下的锁文件也不是成员：它挡住登记表，就挡住了删掉它的
        // 那次维护（ADR-0033 决定 10）。与清理一起只活一个版本。
        if (entry.name === ".registration.lock")
            continue;
        if (!expected.has(entry.resourcePath))
            fail("inventory", "$inventory");
        if (!isPrivateFile(entry.node))
            fail("layout", "$inventory");
        let read;
        try {
            read = await readDeterministicJsonFile(root, entry.resourcePath, {
                maximumBytes: MAXIMUM_BINDING_BYTES,
                expectedNode: entry.node,
                ...(signal === undefined ? {} : { signal }),
            });
        }
        catch (error) {
            if (error instanceof StableFileReadError ||
                error instanceof StrictTextFileError ||
                error instanceof DeterministicJsonDocumentError) {
                fail("inventory", "$inventory", "unchanged", error);
            }
            throw error;
        }
        let binding;
        try {
            binding = parseWakeflowWindowHostBindingDocument(read.text, authority.identityProfile);
        }
        catch (error) {
            if (error instanceof ModuleError)
                fail("inventory", "$inventory", "unchanged", error);
            throw error;
        }
        if (binding.programId !== authority.programId ||
            binding.hostId !== authority.resourceProfile.hostId ||
            wakeflowWindowHostBindingRef(authority.resourceProfile, binding.windowId) !==
                entry.resourcePath) {
            fail("inventory", "$inventory");
        }
        bindings.push(binding);
    }
    const windowIds = new Set();
    const bindingIds = new Set();
    const handles = new Set();
    for (const binding of bindings) {
        const handleKey = `${binding.handle.kind}\u0000${binding.handle.value}`;
        if (windowIds.has(binding.windowId) ||
            bindingIds.has(binding.bindingId) ||
            handles.has(handleKey)) {
            fail("inventory", "$inventory");
        }
        windowIds.add(binding.windowId);
        bindingIds.add(binding.bindingId);
        handles.add(handleKey);
    }
    return Object.freeze({
        bindings: Object.freeze(bindings),
    });
}
function sameInventory(left, right) {
    return canonicalizeJson(left, "$leftInventory") === canonicalizeJson(right, "$rightInventory");
}
/**
 * 零写入观察一份稳定的完整Binding inventory。
 *
 * 读两遍并比较：一次登记恰好穿过观察窗口时两遍不同，本次读取失败关闭。登记锁在不在不影响读（1.4.2）：
 * 以前锁在场就拒绝，而持有者死掉之后只有下一次登记才清它，这期间每一个只读的调用都失败。现在读到的
 * 是此刻盘面上的登记表——与一次正在进行的登记同时发生时，可能是它之前的样子。锁文件与属于登记的原子
 * 暂存不算登记表的成员。该入口不创建锁、不恢复stage、不清理残留。
 */
export async function inspectWakeflowWindowHostBindingInventory(root, authority, { signal } = {}) {
    throwIfAborted(signal);
    const first = await readInventory(root, authority, signal);
    const second = await readInventory(root, authority, signal);
    if (!sameInventory(first, second))
        fail("inventory", "$inventory");
    return second;
}
/** 在恢复后的专用锁内提供一份完整 Binding inventory。 */
export async function withWakeflowWindowHostBindingStore(root, authoritySource, { uuidFactory, wallClock, signal, acquireTimeoutMilliseconds, }, operation) {
    throwIfAborted(signal);
    const authority = typeof authoritySource === "function" ? await authoritySource() : authoritySource;
    // 登记锁（ADR-0033）：两个宿主的登记共用一把；上一次登记留下的暂存在锁内先恢复（见下）。
    // 拿不到锁时：等到超时是另一次登记正在进行；别的（锁文件不安全、卷不支持、重入）不是争用（L24）。
    // 这句写在调用之外：注释夹在实参之间，编译出的 JS 那一行会带行尾空白。
    return withWorkspaceLockOrRefuse(root, "window-binding", async () => {
        const current = typeof authoritySource === "function" ? await authoritySource() : authority;
        if (current.bindingRootRef !== authority.bindingRootRef ||
            current.programId !== authority.programId ||
            current.resourceProfile.hostId !== authority.resourceProfile.hostId) {
            fail("input", "$authority");
        }
        await settleStagesOfDeadWritersStrictly(root, current.bindingRefs, "closed", signal, (cause) => fail("recovery-required", "$stages", "unchanged", cause));
        return operation(Object.freeze({
            inventory: await readInventory(root, current, signal),
            uuidFactory,
            wallClock,
            signal,
        }));
    }, (error) => fail(error.reason === "timeout" ? "lock-timeout" : "lock-unsafe", "$lock", "unchanged", error), {
        ...(acquireTimeoutMilliseconds === undefined ? {} : { acquireTimeoutMilliseconds }),
        ...(signal === undefined ? {} : { signal }),
    });
}
/** 在已锁定 inventory 下 no-replace 创建一份新的 Binding authority。 */
export async function createWakeflowWindowHostBindingInStore(root, authority, context) {
    let registeredAt;
    try {
        registeredAt =
            context.wallClock === undefined ? readUtcWallClock() : readUtcWallClock(context.wallClock);
    }
    catch (error) {
        if (error instanceof UtcWallClockError)
            fail("time", "$clock", "unchanged", error);
        throw error;
    }
    let binding;
    try {
        const allocatedBindingId = createWakeflowWindowHostBindingId(context.uuidFactory);
        if (context.inventory.bindings.some((entry) => entry.bindingId === allocatedBindingId)) {
            fail("binding-id", "$bindingId");
        }
        binding = createWakeflowWindowHostBinding({
            programId: authority.programId,
            hostId: authority.resourceProfile.hostId,
            windowId: authority.windowId,
            bindingId: allocatedBindingId,
            handle: authority.handle,
            launchIntentDigest: authority.launchIntentDigest,
            observedAt: authority.observedAt,
            registeredAt,
            ...(authority.launch === undefined ? {} : { launch: authority.launch }),
        }, authority.identityProfile);
    }
    catch (error) {
        if (error instanceof WakeflowWindowHostBindingIdError) {
            fail("binding-id", "$bindingId", "unchanged", error);
        }
        if (error instanceof WakeflowWindowHostBindingError && error.reason === "time") {
            fail("time", "$binding", "unchanged", error);
        }
        // 记录构造（编解码的一次构造解析）里任何一层的值失败都是写不出这份记录。
        if (error instanceof WakeflowWindowHostBindingError ||
            error instanceof JsonValueError ||
            error instanceof WakeflowWindowHostIdentityProfileError ||
            error instanceof PassiveOwnDataError) {
            fail("write", "$binding", "unchanged", error);
        }
        throw error;
    }
    try {
        await createFileAtomically(root, authority.bindingRef, encodeUtf8(renderWakeflowWindowHostBinding(binding), "$binding"), {
            mode: 0o600,
            ...(context.signal === undefined ? {} : { signal: context.signal }),
        });
    }
    catch (error) {
        if (error instanceof DurableAtomicFileWriteError) {
            if (error.reason === "stage-recovery-required") {
                fail("recovery-required", "$binding", "unchanged", error);
            }
            if (error.reason === "target-exists" || error.commitUncertain) {
                fail("write", "$binding", "unknown", error);
            }
            fail("write", "$binding", "unchanged", error);
        }
        throw error;
    }
    return binding;
}
/*
 * 替换与退役不把写原语的失败包进本模块的错误：两个调用方早已各自给它起了名字（端点的 `binding-replace`、
 * `binding-retire`，传输退役的 `effect`），公开拒绝的 `causeReason` 读的正是原语自己的原因，包一层就换掉了它。
 * 所以 `DurableAtomicFileWriteError` 与 `ExactRegularFileUnlinkError` 原样上抛，由调用方翻译。替换值本身的准入
 * 失败是本模块的错误（与创建相同的 `write`、`binding-id`）。
 */
/**
 * 替换值写下之前按读者的规矩准入一遍：渲染出的字节要能被登记表的读取原样读回（Schema、当前宿主、规范字节），
 * 属于这个 Program 与宿主、落在登记表的成员里，标识与句柄不与别的窗口的绑定相同。登记表整库读取，一份读不了
 * 全库失败，所以读不了的值在写之前拒绝，而不是写下之后才发现。返回要写的文本。
 */
function admitReplacement(authority, context) {
    const { binding } = authority;
    let text;
    try {
        text = renderWakeflowWindowHostBinding(binding);
        parseWakeflowWindowHostBindingDocument(text, authority.identityProfile);
    }
    catch (error) {
        if (error instanceof ModuleError)
            fail("write", "$binding", "unchanged", error);
        throw error;
    }
    if (binding.programId !== authority.programId ||
        binding.hostId !== authority.resourceProfile.hostId ||
        !authority.bindingRefs.includes(wakeflowWindowHostBindingRef(authority.resourceProfile, binding.windowId))) {
        fail("write", "$binding");
    }
    const others = context.inventory.bindings.filter((entry) => entry.windowId !== binding.windowId);
    if (others.some((entry) => entry.bindingId === binding.bindingId)) {
        fail("binding-id", "$bindingId");
    }
    if (others.some((entry) => entry.handle.kind === binding.handle.kind && entry.handle.value === binding.handle.value)) {
        fail("write", "$binding.handle");
    }
    return text;
}
/**
 * 在已锁定 inventory 下按精确源替换一份 Binding authority：文件内容是给定 Binding 的完整渲染。替换值先过
 * `admitReplacement`，不合读者规矩的以本模块的错误拒绝、文件不动。
 */
export async function replaceWakeflowWindowHostBindingInStore(root, authority, context) {
    const { source, binding } = authority;
    const text = admitReplacement(authority, context);
    await replaceFileAtomically(root, wakeflowWindowHostBindingRef(authority.resourceProfile, binding.windowId), encodeUtf8(text, "$binding"), {
        mode: 0o600,
        expected: {
            resourcePath: source.resourcePath,
            node: source.node,
            byteCount: source.byteCount,
            digest: source.digest,
        },
        ...(context.signal === undefined ? {} : { signal: context.signal }),
    });
}
/** 在已锁定 inventory 下按精确节点删除一份 Binding authority。 */
export async function retireWakeflowWindowHostBindingInStore(root, authority, context) {
    await unlinkRegularFileExactly(root, wakeflowWindowHostBindingRef(authority.resourceProfile, authority.windowId), {
        expectedNode: authority.node,
        ...(context.signal === undefined ? {} : { signal: context.signal }),
    });
}
/** 登记目录里不属于配置的窗口登记文件最多看这么多条；更多时整次失败关闭，不猜。 */
const MAXIMUM_STRAY_SCAN_ENTRIES = 1024;
/**
 * 登记目录里以窗口命名、而窗口不在配置里的登记文件（分离一个仓库的旧版本留下的，V1 L01 F1）：它们让严格的
 * 登记表读取失败，于是每一次登记、inspect 与对账都失败。只认 `<windowId>.json` 形的普通文件；目录不在即没有。
 * 零写入，不取锁。
 */
export async function inspectStrayWakeflowWindowHostBindingFiles(root, resourceProfile, configuredWindowIds, signal) {
    throwIfAborted(signal);
    let directory;
    try {
        directory = await readStableResourceDirectoryOrNull(root, wakeflowWindowHostBindingRootRef(resourceProfile), { maximumEntries: MAXIMUM_STRAY_SCAN_ENTRIES, ...(signal === undefined ? {} : { signal }) });
    }
    catch (error) {
        if (error instanceof StableDirectoryReadError)
            fail("layout", "$bindingRoot", "unchanged", error);
        throw error;
    }
    if (directory === null)
        return Object.freeze([]);
    const strays = [];
    for (const entry of directory.entries) {
        if (!entry.name.endsWith(".json") || entry.node.kind !== "file")
            continue;
        const windowId = parseWakeflowDurableIdOfKindOrNull(entry.name.slice(0, -5), "window");
        if (windowId === null || configuredWindowIds.has(windowId))
            continue;
        strays.push(windowId);
    }
    return Object.freeze(strays.sort());
}
/**
 * 在登记锁内按 windowId 精确删除离开配置的窗口的登记文件（分离仓库、退出工作区、对账清掉残留）：先恢复这些文件
 * 留下的暂存，再逐个按锁内观察到的节点删除；文件不在即 absent。不读登记表——这些窗口已不在配置里，读它正是
 * 会失败的那一步。
 */
export async function retireWakeflowWindowHostBindingFiles(root, request) {
    const { resourceProfile, windowIds, signal, acquireTimeoutMilliseconds } = request;
    throwIfAborted(signal);
    const none = Object.freeze({ retired: 0, absent: windowIds.length });
    if (windowIds.length === 0)
        return none;
    // 这个宿主还没有登记目录（从未在这里登记过窗口）：没有可删的，也不取锁。
    let rootNode;
    try {
        rootNode =
            (await root.inspectResourceOrNull(wakeflowWindowHostBindingRootRef(resourceProfile), "$bindingRoot"))?.node ?? null;
    }
    catch (error) {
        if (error instanceof RootedDirectoryError)
            fail("layout", "$bindingRoot", "unchanged", error);
        throw error;
    }
    if (rootNode === null)
        return none;
    const refs = windowIds.map((windowId) => wakeflowWindowHostBindingRef(resourceProfile, windowId));
    return withWorkspaceLockOrRefuse(root, "window-binding", async () => {
        // 只恢复这几份文件的暂存：同目录里别的窗口的暂存归它们自己的下一次登记。
        await settleStagesOfDeadWritersStrictly(root, refs, "matching", signal, (cause) => fail("recovery-required", "$stages", "unchanged", cause));
        let retired = 0;
        let absent = 0;
        for (const ref of refs) {
            throwIfAborted(signal);
            let node;
            try {
                node = (await root.inspectResourceOrNull(ref, "$binding"))?.node ?? null;
            }
            catch (error) {
                if (error instanceof RootedDirectoryError)
                    fail("layout", "$binding", "unchanged", error);
                throw error;
            }
            if (node === null) {
                absent += 1;
                continue;
            }
            if (node.kind !== "file")
                fail("layout", "$binding");
            await unlinkRegularFileExactly(root, ref, {
                expectedNode: node,
                ...(signal === undefined ? {} : { signal }),
            });
            retired += 1;
        }
        return Object.freeze({ retired, absent });
    }, (error) => fail(error.reason === "timeout" ? "lock-timeout" : "lock-unsafe", "$lock", "unchanged", error), {
        ...(acquireTimeoutMilliseconds === undefined ? {} : { acquireTimeoutMilliseconds }),
        ...(signal === undefined ? {} : { signal }),
    });
}
