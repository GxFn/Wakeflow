/**
 * 此文件由 Wakeflow JSON Schema 生成，禁止手工修改。
 * Source: src/contracts/schemas/governance/evidence/managed-evidence-manifest.schema.json
 */

import type { Sha256Digest as WakeflowBrandSha256Digest } from "../../../../foundation/crypto/sha256.js";
import type { PrefixedUuidV4 as WakeflowBrandPrefixedUuidV4, UuidV4 as WakeflowBrandUuidV4 } from "../../../../foundation/identity/uuid-v4.js";
import type { RuntimeJsonSchema } from "../../../../foundation/schema/runtime-json-schema.js";

export type EvidenceId = WakeflowBrandPrefixedUuidV4<"evidence">
export type ProgramId = WakeflowBrandPrefixedUuidV4<"program">
export type DemandId = WakeflowBrandPrefixedUuidV4<"demand">
/**
 * Wakeflow portable records 使用的完整 lowercase SHA-256 digest 文本；算法前缀和 256-bit hexadecimal payload 都属于词法合同。
 */
export type WakeflowSha256DigestText = WakeflowBrandSha256Digest
/**
 * Wakeflow 持久记录与事件使用的严格 UTC instant 文本：四位年份、大写 T/Z，并允许省略小数秒或保留 1 至 9 位小数秒。
 */
export type WakeflowUtcInstantText = string
export type WindowId = WakeflowBrandPrefixedUuidV4<"window">
export type Source = (ManagedPathSource | ObservationSource | LinkSource | CommitSource)
export type RepositoryId = WakeflowBrandPrefixedUuidV4<"repository">
export type SurfaceId = WakeflowBrandPrefixedUuidV4<"surface">
export type PodId = WakeflowBrandPrefixedUuidV4<"pod">
/**
 * Wakeflow 持久协议使用的根内逻辑资源路径：以正斜杠分段、非空、相对且已经处于唯一结构形式。
 */
export type WakeflowPortableResourcePathText = string
export type HostId = ("codex" | "claude-code")
export type RecordId = WakeflowBrandUuidV4
export type HookEvent = ("session-start" | "user-prompt-submit" | "stop" | "session-end" | "turn-complete" | "notification")
export type HttpsUrl = string
export type CommitOid = string
/**
 * Controller 显式确认过的内容：含控制字符的 opaque 成员与非凭证类隐私命中；凭证类命中永远不能进入记录。
 */
export type ContentReview = ({
disposition: ("controller-confirmed" | "not-required")
/**
 * @maxItems 4095
 */
opaqueFileRefs: WakeflowPortableResourcePathText[]
/**
 * @maxItems 64
 */
privacyFindings: PrivacyFinding[]
})

/**
 * Wakeflow 记录的一份不可变受管证据的内容与来源清单：从配置根复制的文件或目录树，或对宿主 hook 观察记录、https 链接、git 提交的引用投影。
 */
export interface WakeflowManagedEvidenceManifest {
artifactKind: "wakeflow-managed-evidence-manifest"
schemaVersion: 1
evidenceId: EvidenceId
programId: ProgramId
demandId: DemandId
demandAuthorityDigest: WakeflowSha256DigestText
/**
 * 闭集种类；未知种类不得被消费者解释为权限、充分性或验收策略。
 */
kind: ("hook-observation" | "transcript" | "test-output" | "diff" | "document" | "link" | "commit")
capturedAt: WakeflowUtcInstantText
recordedBy: RecordedBy
source: Source
payload: Payload
contentReview: ContentReview
manifestDigest: WakeflowSha256DigestText
}
/**
 * 记录权威：恒为记录时配置的 Controller 窗口与配置摘要。MCP 服务不知道调用方是哪个窗口，发布按 Controller 窗口核对本字段；它不是采集来源的窗口，来源由 source 表达（gate-log §13.134）。
 */
export interface RecordedBy {
windowId: WindowId
configDigest: WakeflowSha256DigestText
}
export interface ManagedPathSource {
kind: "managed-path"
root: (RepositoryRoot | SupportSurfaceRoot | PodWorktreeRoot)
path: WakeflowPortableResourcePathText
resourceType: ("file" | "tree")
}
export interface RepositoryRoot {
kind: "repository"
repositoryId: RepositoryId
}
export interface SupportSurfaceRoot {
kind: "support-surface"
surfaceId: SurfaceId
}
/**
 * The git worktree checkout a worktree pod's product window registered for one repository; resolved through the pod's worktree receipt.
 */
export interface PodWorktreeRoot {
kind: "pod-worktree"
podId: PodId
repositoryId: RepositoryId
}
/**
 * 宿主 hook 观察记录的脱敏投影：不含原始会话句柄与工作目录；transcript 只记有无。
 */
export interface ObservationSource {
kind: "observation"
hostId: HostId
recordId: RecordId
event: HookEvent
recordedAt: WakeflowUtcInstantText
turnId: (null | string)
promptDigest: (null | WakeflowSha256DigestText)
lastAssistantMessageDigest: (null | WakeflowSha256DigestText)
transcript: ("present" | "absent")
recordDigest: WakeflowSha256DigestText
}
export interface LinkSource {
kind: "link"
url: HttpsUrl
digest: (null | WakeflowSha256DigestText)
}
export interface CommitSource {
kind: "commit"
repositoryId: RepositoryId
commitOid: CommitOid
observation?: CommitObservation
}
/**
 * Wakeflow 只读地从仓库里观察到的提交事实（ADR-0028）：树、父提交、相对第一父提交改动的路径与补丁的摘要；由登记时的观察得出，调用方不能提供。
 */
export interface CommitObservation {
treeOid: CommitOid
/**
 * @maxItems 64
 */
parents: CommitOid[]
changedPathCount: number
changedPathsTruncated: boolean
/**
 * @maxItems 500
 */
changedPaths: {
status: ("added" | "modified" | "deleted" | "type-changed" | "other")
path: string
}[]
patch: {
digest: WakeflowSha256DigestText
bytes: number
}
}
export interface Payload {
artifactDigest: WakeflowSha256DigestText
treeManifest: LoadedArtifactTreeManifest
}
/**
 * Wakeflow 已加载制品树的位置无关内容身份：按 portable ref 排序的 regular-file 摘要、字节数与 executable bit。
 */
export interface LoadedArtifactTreeManifest {
artifactKind: "wakeflow-loaded-artifact-tree"
fileCount: number
/**
 * @minItems 1
 * @maxItems 4096
 */
files: [LoadedArtifactTreeFile, ...(LoadedArtifactTreeFile)[]]
schemaVersion: 1
totalBytes: number
}
export interface LoadedArtifactTreeFile {
bytes: number
digest: WakeflowSha256DigestText
executable: boolean
ref: WakeflowPortableResourcePathText
}
export interface PrivacyFinding {
ref: WakeflowPortableResourcePathText
line: number
kind: ("unlisted-absolute-path" | "bare-uuid")
}

/** 递归冻结生成的 Schema，阻止校验器首次使用前发生嵌套漂移。 */
function freezeGeneratedSchema<Value>(value: Value): Readonly<Value> {
  if (value !== null && typeof value === "object" && !Object.isFrozen(value)) {
    for (const child of Object.values(value)) freezeGeneratedSchema(child);
    Object.freeze(value);
  }
  return value;
}

/** 从 JSON 文本恢复 Schema，保留 `__proto__` 等普通 JSON 自有键。 */
function restoreGeneratedSchema(
  serialized: string,
): Readonly<Record<string, unknown>> {
  const value: unknown = JSON.parse(serialized);
  if (value === null || Array.isArray(value) || typeof value !== "object") {
    throw new TypeError("Generated Schema must be an object.");
  }
  return freezeGeneratedSchema(value as Record<string, unknown>);
}

/** Ajv 严格校验器使用的 Schema 派生运行时权威，与同一 Schema 生成的值类型成对；不得手工修改。 */
export const WAKEFLOW_MANAGED_EVIDENCE_MANIFEST_SCHEMA = restoreGeneratedSchema("{\"$schema\":\"https://json-schema.org/draft/2020-12/schema\",\"$id\":\"urn:wakeflow:governance:evidence:managed-evidence-manifest:v1\",\"x-wakeflow-runtime-export\":\"WAKEFLOW_MANAGED_EVIDENCE_MANIFEST_SCHEMA\",\"title\":\"WakeflowManagedEvidenceManifest\",\"description\":\"Wakeflow 记录的一份不可变受管证据的内容与来源清单：从配置根复制的文件或目录树，或对宿主 hook 观察记录、https 链接、git 提交的引用投影。\",\"$comment\":\"本 Schema 闭合 portable manifest shape。typed ID、真实 UTC、NFC、payload artifactDigest、非目录树来源的单一 content 文件映射、kind 与来源的关系、opaque ref 与隐私命中的子集与顺序、为 final record 的 manifest.json 与 payload/ 前缀预留的容量，以及 manifestDigest 由 governance/evidence/managed-evidence-manifest 运行时 codec 复验。Manifest 不包含 payload 字节、原始宿主句柄、会话工作目录、Event 位置或 Controller acceptance。\",\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"artifactKind\",\"schemaVersion\",\"evidenceId\",\"programId\",\"demandId\",\"demandAuthorityDigest\",\"kind\",\"capturedAt\",\"recordedBy\",\"source\",\"payload\",\"contentReview\",\"manifestDigest\"],\"properties\":{\"artifactKind\":{\"const\":\"wakeflow-managed-evidence-manifest\"},\"schemaVersion\":{\"const\":1},\"evidenceId\":{\"$ref\":\"#/$defs/evidenceId\"},\"programId\":{\"$ref\":\"#/$defs/programId\"},\"demandId\":{\"$ref\":\"#/$defs/demandId\"},\"demandAuthorityDigest\":{\"$ref\":\"urn:wakeflow:foundation:crypto:sha256-digest:v1\"},\"kind\":{\"$ref\":\"#/$defs/evidenceKind\",\"description\":\"闭集种类；未知种类不得被消费者解释为权限、充分性或验收策略。\"},\"capturedAt\":{\"$ref\":\"urn:wakeflow:foundation:time:utc-instant:v1\"},\"recordedBy\":{\"$ref\":\"#/$defs/recordedBy\"},\"source\":{\"$ref\":\"#/$defs/source\"},\"payload\":{\"$ref\":\"#/$defs/payload\"},\"contentReview\":{\"$ref\":\"#/$defs/contentReview\"},\"manifestDigest\":{\"$ref\":\"urn:wakeflow:foundation:crypto:sha256-digest:v1\"}},\"$defs\":{\"evidenceId\":{\"type\":\"string\",\"pattern\":\"^evidence_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"programId\":{\"type\":\"string\",\"pattern\":\"^program_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"demandId\":{\"type\":\"string\",\"pattern\":\"^demand_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"windowId\":{\"type\":\"string\",\"pattern\":\"^window_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"repositoryId\":{\"type\":\"string\",\"pattern\":\"^repository_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"surfaceId\":{\"type\":\"string\",\"pattern\":\"^surface_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"evidenceKind\":{\"enum\":[\"hook-observation\",\"transcript\",\"test-output\",\"diff\",\"document\",\"link\",\"commit\"]},\"hostId\":{\"enum\":[\"codex\",\"claude-code\"]},\"recordId\":{\"type\":\"string\",\"pattern\":\"^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"hookEvent\":{\"enum\":[\"session-start\",\"user-prompt-submit\",\"stop\",\"session-end\",\"turn-complete\",\"notification\"]},\"commitOid\":{\"type\":\"string\",\"pattern\":\"^(?:[0-9a-f]{40}|[0-9a-f]{64})$\"},\"httpsUrl\":{\"type\":\"string\",\"minLength\":9,\"maxLength\":2048,\"pattern\":\"^https://[^\\\\s\\\"'`<>]+$\"},\"recordedBy\":{\"type\":\"object\",\"description\":\"记录权威：恒为记录时配置的 Controller 窗口与配置摘要。MCP 服务不知道调用方是哪个窗口，发布按 Controller 窗口核对本字段；它不是采集来源的窗口，来源由 source 表达（gate-log §13.134）。\",\"additionalProperties\":false,\"required\":[\"windowId\",\"configDigest\"],\"properties\":{\"windowId\":{\"$ref\":\"#/$defs/windowId\"},\"configDigest\":{\"$ref\":\"urn:wakeflow:foundation:crypto:sha256-digest:v1\"}}},\"source\":{\"oneOf\":[{\"$ref\":\"#/$defs/managedPathSource\"},{\"$ref\":\"#/$defs/observationSource\"},{\"$ref\":\"#/$defs/linkSource\"},{\"$ref\":\"#/$defs/commitSource\"}]},\"managedPathSource\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"kind\",\"root\",\"path\",\"resourceType\"],\"properties\":{\"kind\":{\"const\":\"managed-path\"},\"root\":{\"oneOf\":[{\"$ref\":\"#/$defs/repositoryRoot\"},{\"$ref\":\"#/$defs/supportSurfaceRoot\"},{\"$ref\":\"#/$defs/podWorktreeRoot\"}]},\"path\":{\"$ref\":\"urn:wakeflow:foundation:filesystem:portable-resource-path:v1\"},\"resourceType\":{\"enum\":[\"file\",\"tree\"]}}},\"observationSource\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"kind\",\"hostId\",\"recordId\",\"event\",\"recordedAt\",\"turnId\",\"promptDigest\",\"lastAssistantMessageDigest\",\"transcript\",\"recordDigest\"],\"description\":\"宿主 hook 观察记录的脱敏投影：不含原始会话句柄与工作目录；transcript 只记有无。\",\"properties\":{\"kind\":{\"const\":\"observation\"},\"hostId\":{\"$ref\":\"#/$defs/hostId\"},\"recordId\":{\"$ref\":\"#/$defs/recordId\"},\"event\":{\"$ref\":\"#/$defs/hookEvent\"},\"recordedAt\":{\"$ref\":\"urn:wakeflow:foundation:time:utc-instant:v1\"},\"turnId\":{\"oneOf\":[{\"type\":\"null\"},{\"type\":\"string\",\"minLength\":1,\"maxLength\":256,\"pattern\":\"^[A-Za-z0-9._:-]{1,256}$\"}]},\"promptDigest\":{\"oneOf\":[{\"type\":\"null\"},{\"$ref\":\"urn:wakeflow:foundation:crypto:sha256-digest:v1\"}]},\"lastAssistantMessageDigest\":{\"oneOf\":[{\"type\":\"null\"},{\"$ref\":\"urn:wakeflow:foundation:crypto:sha256-digest:v1\"}]},\"transcript\":{\"enum\":[\"present\",\"absent\"]},\"recordDigest\":{\"$ref\":\"urn:wakeflow:foundation:crypto:sha256-digest:v1\"}}},\"linkSource\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"kind\",\"url\",\"digest\"],\"properties\":{\"kind\":{\"const\":\"link\"},\"url\":{\"$ref\":\"#/$defs/httpsUrl\"},\"digest\":{\"oneOf\":[{\"type\":\"null\"},{\"$ref\":\"urn:wakeflow:foundation:crypto:sha256-digest:v1\"}]}}},\"commitSource\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"kind\",\"repositoryId\",\"commitOid\"],\"properties\":{\"kind\":{\"const\":\"commit\"},\"repositoryId\":{\"$ref\":\"#/$defs/repositoryId\"},\"commitOid\":{\"$ref\":\"#/$defs/commitOid\"},\"observation\":{\"$ref\":\"#/$defs/commitObservation\"}}},\"commitObservation\":{\"description\":\"Wakeflow 只读地从仓库里观察到的提交事实（ADR-0028）：树、父提交、相对第一父提交改动的路径与补丁的摘要；由登记时的观察得出，调用方不能提供。\",\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"treeOid\",\"parents\",\"changedPathCount\",\"changedPathsTruncated\",\"changedPaths\",\"patch\"],\"properties\":{\"treeOid\":{\"$ref\":\"#/$defs/commitOid\"},\"parents\":{\"type\":\"array\",\"maxItems\":64,\"items\":{\"$ref\":\"#/$defs/commitOid\"}},\"changedPathCount\":{\"type\":\"integer\",\"minimum\":0},\"changedPathsTruncated\":{\"type\":\"boolean\"},\"changedPaths\":{\"type\":\"array\",\"maxItems\":500,\"items\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"status\",\"path\"],\"properties\":{\"status\":{\"enum\":[\"added\",\"modified\",\"deleted\",\"type-changed\",\"other\"]},\"path\":{\"type\":\"string\",\"minLength\":1,\"maxLength\":4096}}}},\"patch\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"digest\",\"bytes\"],\"properties\":{\"digest\":{\"$ref\":\"urn:wakeflow:foundation:crypto:sha256-digest:v1\"},\"bytes\":{\"type\":\"integer\",\"minimum\":0}}}}},\"repositoryRoot\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"kind\",\"repositoryId\"],\"properties\":{\"kind\":{\"const\":\"repository\"},\"repositoryId\":{\"$ref\":\"#/$defs/repositoryId\"}}},\"supportSurfaceRoot\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"kind\",\"surfaceId\"],\"properties\":{\"kind\":{\"const\":\"support-surface\"},\"surfaceId\":{\"$ref\":\"#/$defs/surfaceId\"}}},\"payload\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"artifactDigest\",\"treeManifest\"],\"properties\":{\"artifactDigest\":{\"$ref\":\"urn:wakeflow:foundation:crypto:sha256-digest:v1\"},\"treeManifest\":{\"$ref\":\"urn:wakeflow:foundation:artifact:loaded-artifact-tree-manifest:v1\"}}},\"privacyFinding\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"ref\",\"line\",\"kind\"],\"properties\":{\"ref\":{\"$ref\":\"urn:wakeflow:foundation:filesystem:portable-resource-path:v1\"},\"line\":{\"type\":\"integer\",\"minimum\":1,\"maximum\":9007199254740991},\"kind\":{\"enum\":[\"unlisted-absolute-path\",\"bare-uuid\"]}}},\"contentReview\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"disposition\",\"opaqueFileRefs\",\"privacyFindings\"],\"description\":\"Controller 显式确认过的内容：含控制字符的 opaque 成员与非凭证类隐私命中；凭证类命中永远不能进入记录。\",\"properties\":{\"disposition\":{\"enum\":[\"controller-confirmed\",\"not-required\"]},\"opaqueFileRefs\":{\"type\":\"array\",\"maxItems\":4095,\"uniqueItems\":true,\"items\":{\"$ref\":\"urn:wakeflow:foundation:filesystem:portable-resource-path:v1\"}},\"privacyFindings\":{\"type\":\"array\",\"maxItems\":64,\"items\":{\"$ref\":\"#/$defs/privacyFinding\"}}},\"allOf\":[{\"if\":{\"properties\":{\"disposition\":{\"const\":\"not-required\"}},\"required\":[\"disposition\"]},\"then\":{\"properties\":{\"opaqueFileRefs\":{\"type\":\"array\",\"maxItems\":0},\"privacyFindings\":{\"type\":\"array\",\"maxItems\":0}}}}]},\"podId\":{\"type\":\"string\",\"pattern\":\"^pod_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$\"},\"podWorktreeRoot\":{\"type\":\"object\",\"additionalProperties\":false,\"required\":[\"kind\",\"podId\",\"repositoryId\"],\"description\":\"The git worktree checkout a worktree pod's product window registered for one repository; resolved through the pod's worktree receipt.\",\"properties\":{\"kind\":{\"const\":\"pod-worktree\"},\"podId\":{\"$ref\":\"#/$defs/podId\"},\"repositoryId\":{\"$ref\":\"#/$defs/repositoryId\"}}}}}") as RuntimeJsonSchema<WakeflowManagedEvidenceManifest>;
