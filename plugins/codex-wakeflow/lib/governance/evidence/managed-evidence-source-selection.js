import { failWith, ModuleError } from "../../foundation/error/module-error.js";
import { parsePortableResourcePath, } from "../../foundation/filesystem/portable-resource-path.js";
import { parseUtcInstant } from "../../foundation/time/utc-instant.js";
/** 清单里保留的改动路径条数上限。 */
export const MANAGED_EVIDENCE_COMMIT_CHANGED_PATHS_MAXIMUM = 500;
export class ManagedEvidenceSourceSelectionError extends ModuleError {
    static code = "wakeflow-managed-evidence-source-selection";
}
const fail = failWith(ManagedEvidenceSourceSelectionError);
const URL_MAXIMUM_LENGTH = 2048;
const RESERVED_SOURCE_ROOT_SEGMENTS = new Set([".git", ".wakeflow-active", ".wakeflow-local"]);
/** 种类与来源的固定关系：`transcript` 只能引用带 transcript 的 hook 记录（Q3）。 */
const KINDS_BY_SOURCE = Object.freeze({
    "managed-path": Object.freeze(["test-output", "diff", "document"]),
    observation: Object.freeze(["hook-observation", "transcript"]),
    link: Object.freeze(["link"]),
    commit: Object.freeze(["commit"]),
});
/*
 * 两条进来的路都先过了一次 Schema：调用方的选择是记录证据请求的 `selection`（Wakeflow 自己登记提交证据时
 * 构造同形的值，取自导入请求证明过的结果），Manifest 的来源是 Manifest Schema 运行过的 `source`（读回与新建
 * 都经 `parseManagedEvidenceManifest` 的那一次 Schema 运行）。字段集合、种类与内容审阅的闭集、来源种类、
 * 根的形状、宿主与 hook 事件的闭集、记录号、轮次号、提交号、改动路径的状态与长度、各列表的条数，都已由它
 * 证明；JSON 值的准入（请求边界与 Manifest 解析的 `parseJsonValue`）已排除 accessor 与 Proxy。这里只查
 * Schema 说不出的：资源路径（NFC 与唯一结构，路径解析器）与保留段、URL 的凭证与主机、时刻（日历）、数字
 * 是安全整数、提交观察里"截断"与条数的关系，以及种类与来源的关系。键序照记录重建（确定性 JSON 按插入
 * 顺序写字节）。
 */
function parseSourceRoot(value) {
    switch (value.kind) {
        case "repository":
            return Object.freeze({ kind: "repository", repositoryId: value.repositoryId });
        case "support-surface":
            return Object.freeze({ kind: "support-surface", surfaceId: value.surfaceId });
        case "pod-worktree":
            return Object.freeze({
                kind: "pod-worktree",
                podId: value.podId,
                repositoryId: value.repositoryId,
            });
        default: {
            const exhaustive = value;
            return exhaustive;
        }
    }
}
function parseManagedPath(value, path) {
    const resourcePath = parsePortableResourcePath(value.path, `${path}/path`);
    const firstSegment = resourcePath.split("/", 1)[0]?.toLowerCase();
    if (firstSegment !== undefined && RESERVED_SOURCE_ROOT_SEGMENTS.has(firstSegment)) {
        fail("path", `${path}/path`);
    }
    return Object.freeze({
        kind: "managed-path",
        root: parseSourceRoot(value.root),
        path: resourcePath,
        resourceType: value.resourceType,
    });
}
function parseObservationSelection(value) {
    return Object.freeze({
        kind: "observation",
        hostId: value.hostId,
        recordId: value.recordId,
    });
}
function parseObservationSource(value, path) {
    return Object.freeze({
        kind: "observation",
        hostId: value.hostId,
        recordId: value.recordId,
        event: value.event,
        recordedAt: parseUtcInstant(value.recordedAt, `${path}/recordedAt`),
        turnId: value.turnId,
        promptDigest: value.promptDigest,
        lastAssistantMessageDigest: value.lastAssistantMessageDigest,
        transcript: value.transcript,
        recordDigest: value.recordDigest,
    });
}
/** 只接受不带凭证、不含空白与引号的 https URL；不做规范化，记录调用方给出的原文。 */
export function parseManagedEvidenceLinkUrl(value, path = "$/source/url") {
    if (typeof value !== "string" ||
        value.length === 0 ||
        value.length > URL_MAXIMUM_LENGTH ||
        /[\s"'`<>]/u.test(value)) {
        fail("url", path);
    }
    let url;
    try {
        url = new URL(value);
    }
    catch (cause) {
        fail("url", path, cause);
    }
    if (url.protocol !== "https:" ||
        url.username !== "" ||
        url.password !== "" ||
        url.hostname.length === 0) {
        fail("url", path);
    }
    return value;
}
function parseLink(value, path) {
    return Object.freeze({
        kind: "link",
        url: parseManagedEvidenceLinkUrl(value.url, `${path}/url`),
        digest: value.digest ?? null,
    });
}
/** 数字不由 Schema 证明（L22 裁定 7）：条数与字节数必须是非负的安全整数。 */
function parseCount(value, path) {
    if (!Number.isSafeInteger(value) || value < 0)
        fail("commit", path);
    return value;
}
function parseCommitObservation(value, path) {
    const changedPathCount = parseCount(value.changedPathCount, `${path}/changedPathCount`);
    if (value.changedPathsTruncated !== changedPathCount > value.changedPaths.length) {
        fail("commit", `${path}/changedPathsTruncated`);
    }
    return Object.freeze({
        treeOid: value.treeOid,
        parents: Object.freeze([...value.parents]),
        changedPathCount,
        changedPathsTruncated: value.changedPathsTruncated,
        changedPaths: Object.freeze(value.changedPaths.map((entry) => Object.freeze({ status: entry.status, path: entry.path }))),
        patch: Object.freeze({
            digest: value.patch.digest,
            bytes: parseCount(value.patch.bytes, `${path}/patch/bytes`),
        }),
    });
}
function parseCommit(value) {
    return Object.freeze({
        kind: "commit",
        repositoryId: value.repositoryId,
        commitOid: value.commitOid,
    });
}
/** 清单里的提交来源：`observation` 可以没有（拿不到结论时登记的记录，以及 1.4 之前的记录）。 */
function parseCommitSource(value, path) {
    const { observation } = value;
    if (observation === undefined)
        return parseCommit(value);
    return Object.freeze({
        kind: "commit",
        repositoryId: value.repositoryId,
        commitOid: value.commitOid,
        observation: parseCommitObservation(observation, `${path}/observation`),
    });
}
/** 解析调用方选择里的来源：observation 只带记录身份，link 的摘要可省略。 */
function parseManagedEvidenceSelectionSource(value, path = "$/source") {
    switch (value.kind) {
        case "managed-path":
            return parseManagedPath(value, path);
        case "observation":
            return parseObservationSelection(value);
        case "link":
            return parseLink(value, path);
        case "commit":
            return parseCommit(value);
        default: {
            const exhaustive = value;
            return exhaustive;
        }
    }
}
/** 解析 Manifest 与规划共用的来源投影：observation 带完整脱敏字段，link 的摘要必须显式。 */
export function parseManagedEvidenceSourceDescriptor(value, path = "$/source") {
    switch (value.kind) {
        case "managed-path":
            return parseManagedPath(value, path);
        case "observation":
            return parseObservationSource(value, path);
        case "link":
            return parseLink(value, path);
        case "commit":
            return parseCommitSource(value, path);
        default: {
            const exhaustive = value;
            return exhaustive;
        }
    }
}
/** 种类必须属于来源允许的集合；`transcript` 还要求记录带 transcript。 */
export function assertManagedEvidenceKindMatchesSource(kind, source, path = "$/kind") {
    if (!KINDS_BY_SOURCE[source.kind].includes(kind))
        fail("kind", path);
    if (kind === "transcript" &&
        source.kind === "observation" &&
        "transcript" in source &&
        source.transcript !== "present") {
        fail("kind", path);
    }
}
/** 解析公共层之下仍只包含调用方意图的证据选择。 */
export function parseManagedEvidenceSourceSelection(value) {
    const source = parseManagedEvidenceSelectionSource(value.source);
    assertManagedEvidenceKindMatchesSource(value.kind, source);
    return Object.freeze({ kind: value.kind, source, contentReview: value.contentReview });
}
function sourceRootKey(root) {
    switch (root.kind) {
        case "repository":
            return `repository:${root.repositoryId}`;
        case "support-surface":
            return `support-surface:${root.surfaceId}`;
        case "pod-worktree":
            return `pod-worktree:${root.podId}:${root.repositoryId}`;
        default: {
            const exhaustive = root;
            return exhaustive;
        }
    }
}
/** 来源的稳定键：同一 Demand 里同键同内容的记录只有一份（切片 8 D1）。 */
export function managedEvidenceSourceKey(source) {
    switch (source.kind) {
        case "managed-path":
            return `managed-path:${sourceRootKey(source.root)}:${source.resourceType}:${source.path}`;
        case "observation":
            return `observation:${source.hostId}:${source.recordId}`;
        case "link":
            return `link:${source.url}`;
        case "commit":
            return `commit:${source.repositoryId}:${source.commitOid}`;
        default: {
            const exhaustive = source;
            return exhaustive;
        }
    }
}
