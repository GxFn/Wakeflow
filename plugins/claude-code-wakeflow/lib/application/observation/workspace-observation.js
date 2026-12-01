import { parseWakeflowDurableIdOfKind, WakeflowDurableIdError, } from "../../contracts/identity/wakeflow-durable-id.js";
import { computeCanonicalJsonSha256Digest } from "../../foundation/crypto/canonical-json-sha256.js";
import { computeSha256Digest } from "../../foundation/crypto/sha256.js";
import { JsonValueError, parseJsonValue } from "../../foundation/data/json-value.js";
import { errorReasonOf } from "../../foundation/error/module-error.js";
import { parsePortableResourcePath } from "../../foundation/filesystem/portable-resource-path.js";
import { readStableResourceDirectoryOrNull } from "../../foundation/filesystem/stable-directory-read.js";
import { readStableFileDigest, readStableFileOrNull, StableFileReadError, } from "../../foundation/filesystem/stable-file-read.js";
import { UUID_V4_PATTERN_BODY } from "../../foundation/identity/uuid-v4.js";
import { OperationAbortedError, signalOptions } from "../../foundation/node/abort-signal.js";
import { parseByteCount } from "../../foundation/numeric/byte-count.js";
import { decodeUtf8, encodeUtf8 } from "../../foundation/text/utf8.js";
import { readUtcWallClock } from "../../foundation/time/wall-clock.js";
import { inspectActiveLayout } from "../../kernel/active-layout.js";
import { fail, isWakeflowError } from "../../kernel/error.js";
import { HOST_HOOK_RECORDS_MAXIMUM, scanHostHookObservations, } from "../../kernel/hook-observations.js";
import { summarizeIncidents } from "../../kernel/incident.js";
import { hostHookObservationsRootRef, hostRuntimeRootRef, REQUIREMENT_BOARD_INDEX_REF, WAKEFLOW_ACTIVE_CURRENT_ROOT_REF, WORK_CLAIMS_ROOT_REF, } from "../../kernel/layout.js";
import { listPodWorktreeReceiptsAnyHost, observeWorktreeCheckout, } from "../../governance/pod/pod-worktree-receipts.js";
import { listRequirementClaimStates, renderRequirementBoardIndex, } from "../../governance/ledger/requirement-board.js";
import { newestWakeflowArtifactVersion } from "../../kernel/wakeflow-artifact-identity.js";
import { inspectWorkClaim, isReleasableOrphanWorkClaim, } from "../../governance/delivery/work-claims.js";
import { scanWakeflowLegacyResidue, } from "../../workspace/wakeflow-legacy-residue-scan.js";
import { inspectWakeflowWindowHostBindingInventory } from "../../workspace/window-runtime/wakeflow-window-host-binding-store.js";
import { compileWakeflowWindowHostBindingStoreAuthority } from "../../workspace/window-runtime/wakeflow-window-host-binding-store-authority.js";
import { inspectWakeflowWindowRuntimeProjectionSet } from "../../workspace/window-runtime/wakeflow-window-runtime-projection-inspection.js";
import { buildDemandControllerRoute, } from "../../governance/controller/demand-controller-route.js";
import { closeDemandOperationRoot, openDemandOperationRoot, } from "../../governance/demand/demand-operation-authority-context.js";
import { loadDemandEventSourcingRootAuthority, } from "../../governance/demand/event-sourcing/demand-event-sourcing-root-authority.js";
import { LedgerAuthorityStore } from "../../governance/ledger/ledger-authority-store.js";
import { derivePodState } from "../../governance/pod/pod-state.js";
import { readDemandResultReviewSnapshot, } from "../../governance/demand/demand-result-review-snapshot.js";
import { observeArchivedDemands, } from "../../governance/observation/archived-demand-observation.js";
import { createClearedSessionLinkBuilder, NO_CLEARED_SESSION_LINKS, } from "./cleared-session-link.js";
import { WAKEFLOW_OBSERVATION_POLICY, } from "./observation-policy.js";
import { observeRepositoryPointers, } from "./repository-pointer-observation.js";
const DIRECTORY_MAXIMUM_ENTRIES = 4096;
/** Bound the session aggregate independently of the number of records scanned. */
const HOOK_RECORDS_MAXIMUM = HOST_HOOK_RECORDS_MAXIMUM;
const ASSET_MAXIMUM_BYTES = parseByteCount(256 * 1024, "$asset.maximumBytes");
const SETTINGS_MAXIMUM_BYTES = parseByteCount(1024 * 1024, "$settings.maximumBytes");
const INDEX_MAXIMUM_BYTES = parseByteCount(4 * 1024 * 1024, "$boardIndex.maximumBytes");
const CLAIM_FILE_PATTERN = new RegExp(`^(window_${UUID_V4_PATTERN_BODY})\\.json$`, "u");
/**
 * 域问题记号里的原因：带原因的错误自己的原因（null 即不是归过类的错误，调用方上抛）。I/O 失败的公开原因
 * 只是出口的标签（1.4.5 L24），说不出坏在哪，问题记号取 cause 链上的内层原因（`causeReason`）：
 * `pods:not-directory` 与直接读基础层错误的域（`claims:not-directory`）因此是同一个样子。
 */
export function issueReasonOf(error) {
    if (isWakeflowError(error) && error.code === "io-failure") {
        return error.toPublicDetails().causeReason ?? error.reason;
    }
    return errorReasonOf(error);
}
/** 隔离一个域的失败：带原因的领域或基础错误只让该域不可用，中止一律上抛。 */
async function observeDomain(name, read) {
    try {
        return Object.freeze({ status: "observed", issue: null, value: await read() });
    }
    catch (error) {
        const reason = issueReasonOf(error);
        if (reason === null || error instanceof OperationAbortedError)
            throw error;
        return Object.freeze({
            status: "unavailable",
            issue: `${name}:${reason}`,
            value: null,
        });
    }
}
// ---- 各域 ----------------------------------------------------------------------
async function observeBoard(root, language, signal) {
    const listing = await listRequirementClaimStates(root, signal);
    const counts = { pending: 0, parked: 0, claimed: 0, withdrawn: 0, archived: 0 };
    for (const state of listing.states)
        counts[state.status] += 1;
    let indexDigest = null;
    try {
        indexDigest = (await readStableFileDigest(root, REQUIREMENT_BOARD_INDEX_REF, {
            maximumBytes: INDEX_MAXIMUM_BYTES,
            ...signalOptions(signal),
        })).digest;
    }
    catch (error) {
        if (!(error instanceof StableFileReadError))
            throw error;
    }
    return Object.freeze({
        states: listing.states,
        skipped: listing.skipped,
        counts: Object.freeze(counts),
        indexDigest,
        expectedIndexDigest: computeSha256Digest(
        // 期望的索引按配置的语言渲染：语言与磁盘上的不一致就是陈旧，维护 apply 重写（1.4 第 3 段）。
        encodeUtf8(renderRequirementBoardIndex(listing.states, language), "$boardIndex"), "$boardIndex"),
    });
}
/** 活动根下的一个目录名是 Demand 身份时返回它；别的名字不是 Demand 目录。 */
function demandIdOf(name) {
    try {
        return parseWakeflowDurableIdOfKind(name, "demand");
    }
    catch (error) {
        if (error instanceof WakeflowDurableIdError)
            return null;
        throw error;
    }
}
async function listActiveDemandIds(root, signal) {
    const listing = await readStableResourceDirectoryOrNull(root, WAKEFLOW_ACTIVE_CURRENT_ROOT_REF, {
        maximumEntries: DIRECTORY_MAXIMUM_ENTRIES,
        ...signalOptions(signal),
    });
    if (listing === null)
        return [];
    return listing.entries
        .flatMap((entry) => {
        const demandId = entry.node.kind === "directory" ? demandIdOf(entry.name) : null;
        return demandId === null ? [] : [demandId];
    })
        .sort();
}
async function observeDemand(root, store, demandId, signal) {
    let demandRoot = null;
    try {
        demandRoot = await openDemandOperationRoot(root, demandId);
        const loaded = await loadDemandEventSourcingRootAuthority(demandRoot, store, signalOptions(signal));
        const reviewSnapshot = await readDemandResultReviewSnapshot(demandRoot, signalOptions(signal));
        const route = buildDemandControllerRoute(loaded, reviewSnapshot);
        return Object.freeze({
            demandId,
            status: "observed",
            issue: null,
            cause: null,
            loaded,
            reviewSnapshot,
            route,
        });
    }
    catch (error) {
        const reason = issueReasonOf(error);
        if (reason === null || error instanceof OperationAbortedError)
            throw error;
        return Object.freeze({
            demandId,
            status: "unavailable",
            issue: reason,
            cause: error,
            loaded: null,
            reviewSnapshot: null,
            route: null,
        });
    }
    finally {
        if (demandRoot !== null)
            await closeDemandOperationRoot(demandRoot);
    }
}
async function observeDemands(root, ledgerRoot, signal) {
    const store = new LedgerAuthorityStore(ledgerRoot);
    const demands = [];
    for (const demandId of await listActiveDemandIds(root, signal)) {
        demands.push(await observeDemand(root, store, demandId, signal));
    }
    return Object.freeze(demands);
}
async function observeClaims(root, signal) {
    const listing = await readStableResourceDirectoryOrNull(root, WORK_CLAIMS_ROOT_REF, {
        maximumEntries: DIRECTORY_MAXIMUM_ENTRIES,
        ...signalOptions(signal),
    });
    if (listing === null)
        return Object.freeze({ claims: Object.freeze([]), unreadable: 0 });
    const names = listing.entries
        .filter((entry) => entry.node.kind === "file")
        .map((entry) => entry.name);
    const claims = [];
    let unreadable = 0;
    for (const name of [...names].sort()) {
        const match = CLAIM_FILE_PATTERN.exec(name);
        if (match?.[1] === undefined) {
            unreadable += 1;
            continue;
        }
        try {
            const inspected = await inspectWorkClaim(root, match[1], signalOptions(signal));
            if (inspected.claim !== null)
                claims.push(inspected.claim);
        }
        catch (error) {
            // 没有原因的错误是缺陷，不能记成一份读不出的声明。
            const reason = errorReasonOf(error);
            if (reason === null || reason === "aborted")
                throw error;
            unreadable += 1;
        }
    }
    return Object.freeze({ claims: Object.freeze(claims), unreadable });
}
async function observeHostBindings(root, snapshot, host, signal) {
    try {
        const authority = compileWakeflowWindowHostBindingStoreAuthority(snapshot.model, host.resourceProfile, host.identityProfile);
        // 宿主运行时尚未物化（该宿主的制品还没初始化过本工作区）：该宿主没有绑定，不是读失败。
        if ((await root.inspectResourceOrNull(authority.bindingRootRef, "$bindings")) === null) {
            return Object.freeze({
                hostId: host.hostId,
                status: "observed",
                issue: null,
                bindings: Object.freeze([]),
            });
        }
        const inventory = await inspectWakeflowWindowHostBindingInventory(root, authority, signalOptions(signal));
        return Object.freeze({
            hostId: host.hostId,
            status: "observed",
            issue: null,
            bindings: inventory.bindings,
        });
    }
    catch (error) {
        const reason = issueReasonOf(error);
        if (reason === null || error instanceof OperationAbortedError)
            throw error;
        return Object.freeze({
            hostId: host.hostId,
            status: "unavailable",
            issue: reason,
            bindings: Object.freeze([]),
        });
    }
}
async function hookDirectoryState(root, hostId) {
    const resource = await root.inspectResourceOrNull(hostHookObservationsRootRef(hostId), "$hooks");
    if (resource === null)
        return "absent";
    return resource.node.kind === "directory" && resource.node.permissionBits === 0o700
        ? "private"
        : "mode";
}
/**
 * 在同一个宿主进程里继续会话的 SessionStart 来源：不重新装载运行时。别的词（含今后的新词）与缺省都算启动。
 * `resume` 与 `fork` 也覆盖会话内的 `/resume`、`/branch` 一类切换，这里假定它们重新装载了运行时——宿主文档
 * 没有写会话内的切换是否重启插件的 MCP 服务。对复制安装的插件无害（hook 仍指向旧版本的目录，摘要与旧服务一致）；
 * 就地装载的插件在重建之后被这样切换时，可能把仍跑旧制品的会话判为当前。
 */
const IN_PROCESS_START_SOURCES = Object.freeze(["clear", "compact"]);
function sessionStartLoadsRuntime(startSource) {
    return startSource === null || !IN_PROCESS_START_SOURCES.includes(startSource);
}
/** 会话的一项事实取"最近一条带了它的记录"：记录没带这一项不动，键不早于已记下的才覆盖。 */
function keepLatestFact(keys, values, sessionId, key, value) {
    if (value === null || (keys.get(sessionId) ?? "") > key)
        return;
    keys.set(sessionId, key);
    values.set(sessionId, value);
}
/** hook 观察器的写失败计入门的时间窗：七天之内。 */
const HOOK_WRITE_FAILURE_WINDOW_MILLISECONDS = 7 * 24 * 60 * 60 * 1000;
async function observeHostHooks(root, hostId, current, observedAt, signal) {
    try {
        const directory = await hookDirectoryState(root, hostId);
        const latestBySession = new Map();
        const conversed = new Set();
        // 两项会话事实各取"最近一条带了它的记录"：不是每条记录都带模型或权限模式。
        const modelKeys = new Map();
        const models = new Map();
        const modeKeys = new Map();
        const modes = new Map();
        const latestKeys = new Map();
        const startKeys = new Map();
        const startDigests = new Map();
        const startVersions = new Map();
        const links = createClearedSessionLinkBuilder(HOOK_RECORDS_MAXIMUM);
        const inventory = await scanHostHookObservations(root, hostId, {}, (record) => {
            if (!latestBySession.has(record.sessionId) &&
                latestBySession.size >= HOOK_RECORDS_MAXIMUM) {
                fail("io-failure", "observation-session-limit", "$observations");
            }
            links.add(record);
            const key = `${record.recordedAt}-${record.event}-${record.recordId}`;
            if (record.event === "user-prompt-submit")
                conversed.add(record.sessionId);
            if (record.event === "session-start") {
                const previousStart = startKeys.get(record.sessionId);
                // 运行时身份只取"进程启动"的那条 SessionStart（open-items B14）：`clear` 与 `compact` 是同一个宿主
                // 进程里的会话继续，插件的 MCP 服务没有重新装载；拿它的观察器摘要当启动摘要，会把一个还跑着旧
                // 制品的窗口判成已经换代。没有来源的记录（Codex、更早的记录）照旧算一次启动。
                if (sessionStartLoadsRuntime(record.startSource) &&
                    (previousStart === undefined || previousStart <= key)) {
                    startKeys.set(record.sessionId, key);
                    startDigests.set(record.sessionId, record.artifactManifestDigest);
                    startVersions.set(record.sessionId, record.artifactVersion);
                }
                keepLatestFact(modelKeys, models, record.sessionId, key, record.model);
            }
            keepLatestFact(modeKeys, modes, record.sessionId, key, record.permissionMode);
            const previous = latestKeys.get(record.sessionId);
            if (previous === undefined || previous <= key) {
                latestKeys.set(record.sessionId, key);
                latestBySession.set(record.sessionId, {
                    event: record.event,
                    recordedAt: record.recordedAt,
                    observerManifestDigest: record.artifactManifestDigest,
                    notificationType: record.notificationType,
                    sessionStartObserverManifestDigest: null,
                    sessionStartArtifactVersion: null,
                    conversed: false,
                    sessionStartModel: null,
                    permissionMode: null,
                });
            }
        }, signalOptions(signal));
        const clearedSessionLinks = links.build();
        const loadsRuntime = (sessionId) => startKeys.has(sessionId);
        for (const [sessionId, latest] of latestBySession) {
            // 由清空开始的会话没有自己的进程启动记录：运行时是同一个进程里清空前那个会话的（Y22）。
            const runtimeSession = clearedSessionLinks.runtimeSessionOf(sessionId, loadsRuntime) ?? sessionId;
            latestBySession.set(sessionId, {
                ...latest,
                sessionStartObserverManifestDigest: startDigests.get(runtimeSession) ?? null,
                sessionStartArtifactVersion: startVersions.get(runtimeSession) ?? null,
                conversed: conversed.has(sessionId),
                sessionStartModel: models.get(sessionId) ?? null,
                permissionMode: modes.get(sessionId) ?? null,
            });
        }
        const writeFailures = await summarizeIncidents(root, {
            source: "hook-observer",
            hostId,
            since: new Date(Date.parse(observedAt) - HOOK_WRITE_FAILURE_WINDOW_MILLISECONDS).toISOString(),
        }, signalOptions(signal));
        return Object.freeze({
            hostId,
            current,
            status: "observed",
            issue: null,
            directory,
            records: inventory.records,
            skipped: inventory.skipped,
            stageResidue: inventory.stageResidue,
            writeFailures: writeFailures.count,
            latestWriteFailureAt: writeFailures.latestRecordedAt,
            clearedSessionLinks,
            latestBySession,
        });
    }
    catch (error) {
        const reason = issueReasonOf(error);
        if (reason === null || error instanceof OperationAbortedError)
            throw error;
        return Object.freeze({
            hostId,
            current,
            status: "unavailable",
            issue: reason,
            directory: "absent",
            records: 0,
            skipped: 0,
            stageResidue: 0,
            writeFailures: 0,
            latestWriteFailureAt: null,
            clearedSessionLinks: NO_CLEARED_SESSION_LINKS,
            latestBySession: new Map(),
        });
    }
}
/**
 * 所有给定宿主的 hook 会话里，各会话最新一条 session-start 记录所带的最高制品版本（1.2 计划
 * §3.6 C6）：高于本进程的版本即有更新的制品已在这个工作区里启动过窗口。目录缺席是零条记录；读不出
 * 的宿主跳过——通道的健康由 verify 的 host-hook-channel 门报，这里只回答"有没有看见更新的版本"；
 * 中止上抛。维护的预览用它拒绝过期进程的 apply，与 status / verify 的 `superseded` 同一条规则。
 */
export async function observeNewestSessionStartArtifactVersion(root, hostIds, signal) {
    const versions = [];
    for (const hostId of hostIds) {
        const startKeys = new Map();
        const startVersions = new Map();
        try {
            await scanHostHookObservations(root, hostId, { event: "session-start" }, (record) => {
                const key = `${record.recordedAt}-${record.event}-${record.recordId}`;
                const previous = startKeys.get(record.sessionId);
                if (previous === undefined || previous <= key) {
                    startKeys.set(record.sessionId, key);
                    startVersions.set(record.sessionId, record.artifactVersion);
                }
            }, signalOptions(signal));
        }
        catch (error) {
            const reason = errorReasonOf(error);
            if (reason === null || error instanceof OperationAbortedError)
                throw error;
            continue;
        }
        versions.push(...startVersions.values());
    }
    return newestWakeflowArtifactVersion(versions);
}
async function observePods(root, snapshot, bindings, demands, scope, signal) {
    const bindingIdByWindowId = new Map();
    for (const host of bindings) {
        for (const binding of host.bindings) {
            if (!bindingIdByWindowId.has(binding.windowId)) {
                bindingIdByWindowId.set(binding.windowId, binding.bindingId);
            }
        }
    }
    const bindingsObserved = scope === "full" && bindings.every((host) => host.status === "observed");
    const pods = [];
    for (const pod of snapshot.model.pods) {
        const windowIds = (snapshot.indexes.podScopes[pod.podId]?.windows ?? []).map((window) => window.windowId);
        const stored = await listPodWorktreeReceiptsAnyHost(root, pod.podId, signalOptions(signal));
        const receipts = [];
        for (const receipt of stored) {
            receipts.push(Object.freeze({ receipt, checkout: await observeWorktreeCheckout(receipt) }));
        }
        const state = bindingsObserved
            ? derivePodState({
                pod,
                windowIds,
                bindingIdByWindowId,
                receipts: receipts.map((entry) => Object.freeze({
                    repositoryId: entry.receipt.repositoryId,
                    bindingId: entry.receipt.bindingId,
                    checkout: entry.checkout,
                })),
            })
            : null;
        const active = demands.find((demand) => demand.loaded?.identity.podId === pod.podId &&
            demand.loaded.aggregate.state.lifecycle === "active");
        pods.push(Object.freeze({
            pod,
            windowIds: Object.freeze(windowIds),
            boundWindowIds: Object.freeze(windowIds.filter((id) => bindingIdByWindowId.has(id))),
            receipts: Object.freeze(receipts),
            state,
            activeDemandId: active?.demandId ?? null,
        }));
    }
    return Object.freeze(pods);
}
async function observeRepositories(snapshot, signal) {
    const observations = [];
    for (const repository of snapshot.model.topology.repositories) {
        const placement = snapshot.placements.roots.find((entry) => entry.key === `repository.${repository.repositoryId}.root`);
        if (placement === undefined || placement.state !== "present" || placement.realPath === null) {
            observations.push(Object.freeze({
                repositoryId: repository.repositoryId,
                status: "unavailable",
                issue: "root-missing",
                head: null,
                branch: null,
                detached: false,
                branches: Object.freeze([]),
                worktrees: Object.freeze([]),
            }));
            continue;
        }
        observations.push(await observeRepositoryPointers({
            repositoryId: repository.repositoryId,
            absolutePath: placement.realPath,
            ...signalOptions(signal),
        }));
    }
    return Object.freeze(observations);
}
async function observeAssetFile(root, host, asset, signal) {
    const ref = parsePortableResourcePath(`${hostRuntimeRootRef(host.hostId)}/operations/assets/${asset.fileName}`, "$asset");
    try {
        const read = await readStableFileOrNull(root, ref, {
            maximumBytes: ASSET_MAXIMUM_BYTES,
            ...signalOptions(signal),
        });
        if (read === null)
            return Object.freeze({ status: "missing", issue: null });
        if (read.node.permissionBits !== 0o600)
            return Object.freeze({ status: "mode", issue: null });
        return Object.freeze({
            status: read.digest === asset.digest ? "current" : "drift",
            issue: null,
        });
    }
    catch (error) {
        const reason = issueReasonOf(error);
        if (reason === null || error instanceof OperationAbortedError)
            throw error;
        return Object.freeze({ status: "unavailable", issue: reason });
    }
}
/** 设置文件解析不出或不是 JSON 对象；与“对象里没有该键”（undefined）分开。 */
const SETTINGS_NOT_OBJECT = Symbol("settings-not-object");
function settingsEntryOf(bytes, key) {
    try {
        const document = JSON.parse(decodeUtf8(bytes, "$settings"));
        if (typeof document !== "object" || document === null || Array.isArray(document)) {
            return SETTINGS_NOT_OBJECT;
        }
        return Object.hasOwn(document, key) ? document[key] : undefined;
    }
    catch {
        return SETTINGS_NOT_OBJECT;
    }
}
/**
 * 本地设置里状态栏条目的分类：不是 JSON 对象即 unreadable；条目在但不是 Wakeflow 的命令即 custom（用户自己的
 * 状态行，模式与内容都不比较，复审 T31）；文件不是 0600 即 mode；缺该键即 drift；规范 JSON 与期望相等才 current。
 */
function settingsEntryStatusOf(entry, permissionBits, settings, workspaceRoot) {
    if (entry === SETTINGS_NOT_OBJECT)
        return "unreadable";
    if (entry !== undefined && !settings.ownsEntry(parseJsonValue(entry, "$settings"))) {
        return "custom";
    }
    if (permissionBits !== 0o600)
        return "mode";
    if (entry === undefined)
        return "drift";
    return computeCanonicalJsonSha256Digest(parseJsonValue(entry, "$settings")) ===
        computeCanonicalJsonSha256Digest(settings.expectedEntry(workspaceRoot))
        ? "current"
        : "drift";
}
/**
 * 本地设置里的状态栏条目：只比较该键的规范 JSON，其他键不看；文件不是 JSON 对象即 unreadable，
 * 是对象但缺该键即 drift。
 */
async function observeSettingsEntry(root, settings, signal) {
    try {
        const read = await readStableFileOrNull(root, settings.path, {
            maximumBytes: SETTINGS_MAXIMUM_BYTES,
            ...signalOptions(signal),
        });
        if (read === null)
            return "missing";
        return settingsEntryStatusOf(settingsEntryOf(read.bytes, settings.key), read.node.permissionBits, settings, root.absolutePath);
    }
    catch (error) {
        if (error instanceof JsonValueError)
            return "unreadable";
        const reason = errorReasonOf(error);
        if (reason === null || error instanceof OperationAbortedError)
            throw error;
        return "unreadable";
    }
}
/**
 * F1（ADR-0020 决定 1 的 B 类）：按宿主核对已发布资产的字节与设置条目。投递许可签发前由服务器（制品
 * 字节）调用——被改写的助手自己核对不出自己，只有服务器侧的核对有意义。
 */
export async function observeHostAssetState(root, hostId, assets, signal) {
    return observeHostAsset(root, { hostId, assets }, hostId, signal);
}
async function observeHostAsset(root, host, currentHostId, signal) {
    const expected = host.assets;
    if (expected === null || host.hostId !== currentHostId) {
        return Object.freeze({
            hostId: host.hostId,
            status: "not-applicable",
            settings: "not-applicable",
            companion: null,
            issue: null,
        });
    }
    // 没有状态栏的传输（ADR-0025 D6）：设置条目不适用，整票由伴随的助手决定。
    let status = "current";
    let issue = null;
    let settings = "not-applicable";
    if (expected.statusline !== null) {
        const asset = await observeAssetFile(root, host, expected.statusline, signal);
        settings = await observeSettingsEntry(root, expected.statusline.settings, signal);
        status = asset.status;
        issue = asset.issue;
    }
    let companion = null;
    // 状态栏资产先判；它 current 时再按声明顺序看伴随资产，第一份不 current 的决定整票（§13.117 D4）。
    if (status === "current") {
        for (const entry of expected.companions) {
            const observed = await observeAssetFile(root, host, entry, signal);
            if (observed.status === "current")
                continue;
            status = observed.status;
            issue = observed.issue;
            companion = entry.fileName;
            break;
        }
    }
    return Object.freeze({ hostId: host.hostId, status, settings, companion, issue });
}
/**
 * 一个宿主的窗口运行投影：与对账用同一份重算与判定，读不出只让本宿主这一组不可用。
 * 同伴宿主的运行时根缺席与 hook 通道同一裁决（§13.97 D10）：不是本制品维护的东西，保持沉默。
 */
async function observeHostProjections(root, snapshot, host, current, signal) {
    try {
        const inspection = await inspectWakeflowWindowRuntimeProjectionSet(root, {
            config: snapshot.model,
            resourceProfile: host.resourceProfile,
            identityProfile: host.identityProfile,
            ...signalOptions(signal),
        });
        if (inspection.status === "runtime-missing" && !current) {
            return Object.freeze({
                hostId: host.hostId,
                status: "observed",
                issue: null,
                runtime: "absent",
                windows: Object.freeze([]),
            });
        }
        if (inspection.status !== "observed") {
            return Object.freeze({
                hostId: host.hostId,
                status: "unavailable",
                issue: inspection.status,
                runtime: inspection.status === "runtime-missing" ? "absent" : "present",
                windows: Object.freeze([]),
            });
        }
        return Object.freeze({
            hostId: host.hostId,
            status: "observed",
            issue: null,
            runtime: "present",
            windows: Object.freeze(inspection.windows.map((window) => Object.freeze({
                windowId: window.windowId,
                registered: window.registered,
                status: window.status,
            }))),
        });
    }
    catch (error) {
        const reason = issueReasonOf(error);
        if (reason === null || error instanceof OperationAbortedError)
            throw error;
        return Object.freeze({
            hostId: host.hostId,
            status: "unavailable",
            issue: reason,
            runtime: "present",
            windows: Object.freeze([]),
        });
    }
}
/**
 * 已归档 Demand 的候选：看板上 archived 的需求包指向的 Demand，以及因取消而 withdrawn
 * （原因 `demand-cancelled:<demandId>`，取消同样封归档包）的需求包指向的 Demand（gate-log
 * §13.130）；去掉此刻又活动的（续做后重开）。看板读不出就不知道有哪些候选，这一域因此读不出，
 * 而不是"没有"。
 */
function archivedDemandCandidates(board, demands) {
    if (board.value === null)
        fail("precondition-failed", "board-unavailable", "$archives");
    const active = new Set((demands.value ?? []).map((demand) => demand.demandId));
    return Object.freeze(board.value.states.flatMap((state) => {
        const candidate = terminalCandidateOf(state);
        return candidate === null || active.has(candidate.demandId) ? [] : [candidate];
    }));
}
function terminalCandidateOf(state) {
    // 并入 Demand 的 supplement 包（Q7）随它一起归档或撤回：候选只从源需求包算，一个 Demand 一个。
    if (state.supplements !== undefined)
        return null;
    if (state.status === "archived" && state.archive !== null) {
        return Object.freeze({
            demandId: state.archive.demandId,
            archivedAt: state.archive.archivedAt,
        });
    }
    if (state.status === "withdrawn" &&
        state.withdrawal !== null &&
        state.claim !== null &&
        state.withdrawal.reason.startsWith(`demand-cancelled:${state.claim.demandId}`)) {
        return Object.freeze({
            demandId: state.claim.demandId,
            archivedAt: state.withdrawal.withdrawnAt,
        });
    }
    return null;
}
function worktreePodIdsOf(snapshot) {
    return new Set(snapshot.model.pods.filter((pod) => pod.placement === "worktree").map((pod) => pod.podId));
}
function observedAtOf(clock) {
    try {
        return readUtcWallClock(clock);
    }
    catch (error) {
        fail("unexpected", "clock", "$clock", { cause: error });
    }
}
// ---- 组合 ----------------------------------------------------------------------
/** 一次观察：各域独立读取；`projection` 作用域不读宿主域。 */
export async function observeWorkspace(root, snapshot, ledgerRoot, options) {
    const { signal, scope } = options;
    const observedAt = observedAtOf(options.clock);
    const layout = await observeDomain("layout", () => inspectActiveLayout(root, signalOptions(signal)));
    const board = await observeDomain("board", () => observeBoard(root, snapshot.model.presentation.language, signal));
    const demands = await observeDomain("demands", () => observeDemands(root, ledgerRoot, signal));
    const claims = await observeDomain("claims", () => observeClaims(root, signal));
    const bindings = [];
    const hooks = [];
    const projections = [];
    const assets = [];
    if (scope === "full") {
        for (const host of options.hosts) {
            bindings.push(await observeHostBindings(root, snapshot, host, signal));
            hooks.push(await observeHostHooks(root, host.hostId, host.hostId === options.currentHostId, observedAt, signal));
            projections.push(await observeHostProjections(root, snapshot, host, host.hostId === options.currentHostId, signal));
            assets.push(await observeHostAsset(root, host, options.currentHostId, signal));
        }
    }
    const pods = await observeDomain("pods", () => observePods(root, snapshot, bindings, demands.value ?? [], scope, signal));
    const repositories = scope === "full"
        ? await observeDomain("repositories", () => observeRepositories(snapshot, signal))
        : Object.freeze({ status: "unavailable", issue: "scope:projection", value: null });
    const archives = scope === "full"
        ? await observeDomain("archives", () => observeArchivedDemands(ledgerRoot, archivedDemandCandidates(board, demands), worktreePodIdsOf(snapshot), signal))
        : Object.freeze({ status: "unavailable", issue: "scope:projection", value: null });
    const legacyResidue = scope === "full"
        ? await observeDomain("legacyResidue", () => observeLegacyResidue(root, snapshot))
        : Object.freeze({ status: "unavailable", issue: "scope:projection", value: null });
    return Object.freeze({
        observedAt,
        scope,
        snapshot,
        configDigest: snapshot.configDigest,
        policy: WAKEFLOW_OBSERVATION_POLICY,
        layout,
        board,
        demands,
        claims,
        bindings: Object.freeze(bindings),
        hooks: Object.freeze(hooks),
        projections: Object.freeze(projections),
        pods,
        repositories,
        archives,
        assets: Object.freeze(assets),
        legacyResidue,
    });
}
/** 遗留残留只看在场的配置根：工作区根、仓库根与支撑面根；缺席的根没有东西可报。 */
async function observeLegacyResidue(root, snapshot) {
    const roots = [
        { key: "workspace.root", absolutePath: root.absolutePath },
        ...snapshot.placements.roots
            .filter((entry) => (entry.key.startsWith("repository.") || entry.key.startsWith("support.")) &&
            entry.state === "present")
            .map((entry) => ({ key: entry.key, absolutePath: entry.realPath ?? entry.absolutePath })),
    ];
    return scanWakeflowLegacyResidue(roots);
}
/** 声明是否孤儿：持有者不是活动 Demand，或窗口当前绑定不是声明记下的那一代。 */
export function orphanWorkClaims(observation) {
    const activeDemandIds = new Set((observation.demands.value ?? [])
        .filter((demand) => demand.loaded?.aggregate.state.lifecycle === "active")
        .map((demand) => demand.demandId));
    const bindingIds = new Set(observation.bindings.flatMap((host) => host.bindings.map((binding) => binding.bindingId)));
    const bindingsObserved = observation.scope === "full" &&
        observation.bindings.every((host) => host.status === "observed");
    return Object.freeze((observation.claims.value?.claims ?? []).filter((claim) => !activeDemandIds.has(claim.holder.demandId) ||
        (bindingsObserved && !bindingIds.has(claim.bindingId))));
}
/**
 * status 为哪些认领点出 `work-claim-recovery`：既是孤儿（`orphanWorkClaims`，`claims[].orphan` 与 work-claims 门报的
 * 那个更宽的事实），release-claim 也会放行（`isReleasableOrphanWorkClaim`，端点用的同一个判断）。动作因此比标记窄：
 * 活动根里列着却读不出的 Demand、根还在而生命周期已到终态的 Demand，标记照报，端点却会以 `claim-active` 拒绝——
 * 指向一个会被拒的调用不如不指。活动 Demand 集合读不出时一份也不点。`hostId` 是服务这次调用的宿主：release-claim
 * 也由它来做，绑定只比它的登记表；那张表读不出时绑定一侧不比。
 */
export function releasableOrphanWorkClaims(observation, hostId) {
    if (observation.demands.status !== "observed")
        return Object.freeze([]);
    const listed = new Set((observation.demands.value ?? []).map((d) => d.demandId));
    const host = observation.bindings.find((entry) => entry.hostId === hostId);
    const current = host === undefined || host.status !== "observed"
        ? null
        : new Map(host.bindings.map((b) => [b.windowId, b.bindingId]));
    return Object.freeze(orphanWorkClaims(observation).filter((claim) => isReleasableOrphanWorkClaim(claim, {
        hostId,
        currentBindingId: current === null ? undefined : (current.get(claim.windowId) ?? null),
        holderListed: listed.has(claim.holder.demandId),
    })));
}
/**
 * 总体：配置或布局读不到即 maintenance；任一活动 Demand blocked 或 awaiting-decision、
 * 或 closing 中的 pod 仍有绑定或检出即 blocked；任一域不可用、hook 通道有读不出的记录、
 * 存在孤儿声明即 degraded；有活动 Demand 即 active；否则 idle（§13.94 D1）。
 */
export function deriveOverallStatus(observation) {
    if (observation.layout.status !== "observed" || observation.layout.value?.status !== "current") {
        return "maintenance";
    }
    const demands = observation.demands.value ?? [];
    const blockedDemand = demands.some((demand) => demand.route?.disposition === "blocked" || demand.route?.disposition === "awaiting-decision");
    const blockedPod = (observation.pods.value ?? []).some((pod) => pod.state === "closing");
    if (blockedDemand || blockedPod)
        return "blocked";
    const domainsUnavailable = [observation.board, observation.demands, observation.claims, observation.pods].some((domain) => domain.status !== "observed") ||
        (observation.scope === "full" && observation.repositories.status !== "observed") ||
        observation.bindings.some((host) => host.status !== "observed") ||
        observation.hooks.some((host) => host.status !== "observed") ||
        observation.projections.some((host) => host.status !== "observed");
    const degraded = domainsUnavailable ||
        demands.some((demand) => demand.status !== "observed") ||
        observation.hooks.some((host) => host.skipped > 0) ||
        (observation.board.value?.skipped ?? 0) > 0 ||
        orphanWorkClaims(observation).length > 0;
    if (degraded)
        return "degraded";
    return demands.some((demand) => demand.loaded?.aggregate.state.lifecycle === "active")
        ? "active"
        : "idle";
}
