import type {
  CommitSource as CommitSelectionWire,
  ManagedPathSource as ManagedPathSourceWire,
  ObservationSelection as ObservationSelectionWire,
  Selection as SelectionWire,
} from "../../contracts/generated/entrypoints/wakeflow-record-evidence-request.generated.js";
import type {
  CommitObservation as CommitObservationWire,
  CommitSource as CommitSourceWire,
  ObservationSource as ObservationSourceWire,
  Source as SourceDescriptorWire,
} from "../../contracts/generated/governance/evidence/managed-evidence-manifest.generated.js";
import type { WakeflowDurableId } from "../../contracts/identity/wakeflow-durable-id.js";
import { type EvidenceKind, isEvidenceKind } from "../../contracts/vocabulary/evidence-kinds.js";
import {
  isWakeflowHostId,
  type WakeflowHostId,
} from "../../contracts/vocabulary/wakeflow-host-id.js";
import type { Sha256Digest } from "../../foundation/crypto/sha256.js";
import { parsePlainRecord } from "../../foundation/data/passive-own-data.js";
import { type Fail, failWith, ModuleError } from "../../foundation/error/module-error.js";
import {
  type PortableResourcePath,
  parsePortableResourcePath,
} from "../../foundation/filesystem/portable-resource-path.js";
import { parseUtcInstant, type UtcInstant } from "../../foundation/time/utc-instant.js";
import { HOST_HOOK_EVENTS, type HostHookEvent } from "../../kernel/hook-observations.js";

/**
 * Wakeflow Governance / Evidence：调用方可选择的证据来源与 Manifest 里的来源投影（能力卡 8 Q2、Q3）。
 *
 * 选择只表达种类、逻辑来源和内容审阅策略：`managed-path` 指配置根下的文件或目录树，
 * `observation` 指本工作区的一条宿主 hook 观察记录，`link` 与 `commit` 是只做定位的引用。
 * 它不接收绝对路径、来源摘要、Evidence ID、时间或 payload 清单；这些由捕获规划从当前权威
 * 和实际字节派生。Manifest 的来源投影在 `observation` 上多出记录的脱敏字段：事件、时间、
 * 摘要和 transcript 有无，永不包含会话句柄与工作目录。
 */

export type ManagedEvidenceContentReviewPolicy = "reject" | "controller-confirmed";
export type ManagedEvidenceResourceType = "file" | "tree";

export type ManagedEvidenceSourceRoot =
  | Readonly<{
      readonly kind: "repository";
      readonly repositoryId: WakeflowDurableId<"repository">;
    }>
  | Readonly<{
      readonly kind: "support-surface";
      readonly surfaceId: WakeflowDurableId<"surface">;
    }>
  | Readonly<{
      /** worktree pod 产品窗口登记的检出（ADR-0010 后果：能力卡 8 的 `pod-worktree` 根）。 */
      readonly kind: "pod-worktree";
      readonly podId: WakeflowDurableId<"pod">;
      readonly repositoryId: WakeflowDurableId<"repository">;
    }>;

export interface ManagedEvidenceManagedPathSource {
  readonly kind: "managed-path";
  readonly root: ManagedEvidenceSourceRoot;
  readonly path: PortableResourcePath;
  readonly resourceType: ManagedEvidenceResourceType;
}

export interface ManagedEvidenceObservationSelection {
  readonly kind: "observation";
  readonly hostId: WakeflowHostId;
  readonly recordId: string;
}

/** hook 记录的脱敏投影：会话句柄与工作目录永不进入。 */
export interface ManagedEvidenceObservationSource extends ManagedEvidenceObservationSelection {
  readonly event: HostHookEvent;
  readonly recordedAt: UtcInstant;
  readonly turnId: string | null;
  readonly promptDigest: Sha256Digest | null;
  readonly lastAssistantMessageDigest: Sha256Digest | null;
  readonly transcript: "present" | "absent";
  readonly recordDigest: Sha256Digest;
}

export interface ManagedEvidenceLinkSource {
  readonly kind: "link";
  readonly url: string;
  /** 调用方给出的内容摘要；Wakeflow 从不抓取链接。 */
  readonly digest: Sha256Digest | null;
}

/** 调用方选择里的提交来源：只有仓库与完整的提交号。 */
export interface ManagedEvidenceCommitSelection {
  readonly kind: "commit";
  readonly repositoryId: WakeflowDurableId<"repository">;
  readonly commitOid: string;
}

export type ManagedEvidenceChangedPathStatus =
  | "added"
  | "modified"
  | "deleted"
  | "type-changed"
  | "other";

/**
 * Wakeflow 只读地从仓库里观察到的提交事实（ADR-0028）：树、父提交、相对第一父提交改动的路径、补丁的
 * 摘要与字节数。清单里保留的路径有条数上限，`changedPathCount` 始终是总数。
 */
export interface ManagedEvidenceCommitObservation {
  readonly treeOid: string;
  readonly parents: readonly string[];
  readonly changedPathCount: number;
  readonly changedPathsTruncated: boolean;
  readonly changedPaths: readonly Readonly<{
    readonly status: ManagedEvidenceChangedPathStatus;
    readonly path: string;
  }>[];
  readonly patch: Readonly<{ readonly digest: Sha256Digest; readonly bytes: number }>;
}

/** 清单里的提交来源：登记时观察到了就带 `observation`，拿不到结论时与调用方的选择同形。 */
export interface ManagedEvidenceCommitSource extends ManagedEvidenceCommitSelection {
  readonly observation?: Readonly<ManagedEvidenceCommitObservation>;
}

/** 清单里保留的改动路径条数上限。 */
export const MANAGED_EVIDENCE_COMMIT_CHANGED_PATHS_MAXIMUM = 500;

export type ManagedEvidenceSelectionSource =
  | Readonly<ManagedEvidenceManagedPathSource>
  | Readonly<ManagedEvidenceObservationSelection>
  | Readonly<ManagedEvidenceLinkSource>
  | Readonly<ManagedEvidenceCommitSelection>;

export type ManagedEvidenceSource =
  | Readonly<ManagedEvidenceManagedPathSource>
  | Readonly<ManagedEvidenceObservationSource>
  | Readonly<ManagedEvidenceLinkSource>
  | Readonly<ManagedEvidenceCommitSource>;

export interface ManagedEvidenceSourceSelection {
  readonly kind: EvidenceKind;
  readonly source: ManagedEvidenceSelectionSource;
  readonly contentReview: ManagedEvidenceContentReviewPolicy;
}

/**
 * 解析前的证据选择：记录证据请求 Schema 运行过的 `selection` 子对象（Wakeflow 自己登记提交证据时按同一
 * 形状构造）。标识与摘要因此已带品牌；种类与来源的关系、保留段、URL 与提交号的规则由本模块核对。
 */
export type ManagedEvidenceSourceSelectionInput = Readonly<SelectionWire>;

type LinkSourceInput = Readonly<{
  readonly kind: "link";
  readonly url: string;
  readonly digest?: Sha256Digest | null;
}>;

export type ManagedEvidenceSourceSelectionErrorReason =
  | "input"
  | "path"
  | "kind"
  | "source"
  | "record"
  | "url"
  | "commit"
  | "content-review";

export class ManagedEvidenceSourceSelectionError extends ModuleError<ManagedEvidenceSourceSelectionErrorReason> {
  static override readonly code = "wakeflow-managed-evidence-source-selection";
}

const fail: Fail<ManagedEvidenceSourceSelectionErrorReason> = failWith(
  ManagedEvidenceSourceSelectionError,
);

const SELECTION_FIELDS = Object.freeze(["contentReview", "kind", "source"] as const);
const MANAGED_PATH_FIELDS = Object.freeze(["kind", "path", "resourceType", "root"] as const);
const OBSERVATION_SELECTION_FIELDS = Object.freeze(["hostId", "kind", "recordId"] as const);
const OBSERVATION_SOURCE_FIELDS = Object.freeze([
  "event",
  "hostId",
  "kind",
  "lastAssistantMessageDigest",
  "promptDigest",
  "recordDigest",
  "recordId",
  "recordedAt",
  "transcript",
  "turnId",
] as const);
const LINK_SELECTION_FIELDS = Object.freeze(["kind", "url"] as const);
const LINK_SOURCE_FIELDS = Object.freeze(["digest", "kind", "url"] as const);
const COMMIT_FIELDS = Object.freeze(["commitOid", "kind", "repositoryId"] as const);
const COMMIT_OBSERVED_FIELDS = Object.freeze([
  "commitOid",
  "kind",
  "observation",
  "repositoryId",
] as const);
const COMMIT_OBSERVATION_FIELDS = Object.freeze([
  "changedPathCount",
  "changedPaths",
  "changedPathsTruncated",
  "parents",
  "patch",
  "treeOid",
] as const);
const CHANGED_PATH_FIELDS = Object.freeze(["path", "status"] as const);
const PATCH_FIELDS = Object.freeze(["bytes", "digest"] as const);
const CHANGED_PATH_STATUSES: readonly string[] = Object.freeze([
  "added",
  "modified",
  "deleted",
  "type-changed",
  "other",
]);
const COMMIT_PARENTS_MAXIMUM = 64;
const CHANGED_PATH_MAXIMUM_LENGTH = 4096;
const REPOSITORY_ROOT_FIELDS = Object.freeze(["kind", "repositoryId"] as const);
const SUPPORT_ROOT_FIELDS = Object.freeze(["kind", "surfaceId"] as const);
const POD_WORKTREE_ROOT_FIELDS = Object.freeze(["kind", "podId", "repositoryId"] as const);
const RECORD_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/u;
const TURN_ID_PATTERN = /^[A-Za-z0-9._:-]{1,256}$/u;
const COMMIT_OID_PATTERN = /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/u;
const URL_MAXIMUM_LENGTH = 2048;
const RESERVED_SOURCE_ROOT_SEGMENTS = new Set([".git", ".wakeflow-active", ".wakeflow-local"]);

/** 种类与来源的固定关系：`transcript` 只能引用带 transcript 的 hook 记录（Q3）。 */
const KINDS_BY_SOURCE: Readonly<Record<ManagedEvidenceSource["kind"], readonly EvidenceKind[]>> =
  Object.freeze({
    "managed-path": Object.freeze(["test-output", "diff", "document"] as const),
    observation: Object.freeze(["hook-observation", "transcript"] as const),
    link: Object.freeze(["link"] as const),
    commit: Object.freeze(["commit"] as const),
  });

function compareText(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0;
}

/**
 * 字段集合不对报本模块的原因；值解析器（普通记录、路径、时刻）的错误原样上抛，带着同一个位置——捕获
 * 规划把选择里的任何失败报成 `input`，Manifest 的读取者把它报成坏 Manifest。标识与摘要由输入所经的
 * Schema 运行证明（生成类型带品牌），这里不再解析。
 */
function exactRecord(
  value: unknown,
  fields: readonly string[],
  path: string,
  reason: "input" | "source" | "record",
): Readonly<Record<string, unknown>> {
  const record = parsePlainRecord(value, path);
  const keys = Object.keys(record).sort(compareText);
  if (keys.length !== fields.length || keys.some((key, index) => key !== fields[index])) {
    fail(reason, path);
  }
  return record;
}

function parseSourceRoot(
  value: ManagedPathSourceWire["root"],
  path: string,
): ManagedEvidenceSourceRoot {
  const base = parsePlainRecord(value, path);
  if (value.kind === "repository") {
    exactRecord(base, REPOSITORY_ROOT_FIELDS, path, "source");
    return Object.freeze({ kind: "repository" as const, repositoryId: value.repositoryId });
  }
  if (value.kind === "support-surface") {
    exactRecord(base, SUPPORT_ROOT_FIELDS, path, "source");
    return Object.freeze({ kind: "support-surface" as const, surfaceId: value.surfaceId });
  }
  if (value.kind === "pod-worktree") {
    exactRecord(base, POD_WORKTREE_ROOT_FIELDS, path, "source");
    return Object.freeze({
      kind: "pod-worktree" as const,
      podId: value.podId,
      repositoryId: value.repositoryId,
    });
  }
  fail("source", `${path}/kind`);
}

function parseManagedPath(
  value: Readonly<ManagedPathSourceWire>,
  path: string,
): Readonly<ManagedEvidenceManagedPathSource> {
  const record = exactRecord(value, MANAGED_PATH_FIELDS, path, "source");
  const resourcePath = parsePortableResourcePath(record.path, `${path}/path`);
  const firstSegment = resourcePath.split("/", 1)[0]?.toLowerCase();
  if (firstSegment !== undefined && RESERVED_SOURCE_ROOT_SEGMENTS.has(firstSegment)) {
    fail("path", `${path}/path`);
  }
  if (record.resourceType !== "file" && record.resourceType !== "tree") {
    fail("source", `${path}/resourceType`);
  }
  return Object.freeze({
    kind: "managed-path" as const,
    root: parseSourceRoot(value.root, `${path}/root`),
    path: resourcePath,
    resourceType: record.resourceType,
  });
}

function parseHostId(value: unknown, path: string): WakeflowHostId {
  if (!isWakeflowHostId(value)) fail("source", path);
  return value;
}

function parseRecordId(value: unknown, path: string): string {
  if (typeof value !== "string" || !RECORD_ID_PATTERN.test(value)) fail("record", path);
  return value;
}

function parseObservationSelection(
  value: Readonly<ObservationSelectionWire>,
  path: string,
): Readonly<ManagedEvidenceObservationSelection> {
  const record = exactRecord(value, OBSERVATION_SELECTION_FIELDS, path, "source");
  return Object.freeze({
    kind: "observation" as const,
    hostId: parseHostId(record.hostId, `${path}/hostId`),
    recordId: parseRecordId(record.recordId, `${path}/recordId`),
  });
}

function parseHookEvent(value: unknown, path: string): HostHookEvent {
  if (typeof value !== "string" || !(HOST_HOOK_EVENTS as readonly string[]).includes(value)) {
    fail("record", path);
  }
  return value as HostHookEvent;
}

function parseObservationSource(
  value: Readonly<ObservationSourceWire>,
  path: string,
): Readonly<ManagedEvidenceObservationSource> {
  const record = exactRecord(value, OBSERVATION_SOURCE_FIELDS, path, "record");
  const recordedAt = parseUtcInstant(record.recordedAt, `${path}/recordedAt`);
  if (
    record.turnId !== null &&
    (typeof record.turnId !== "string" || !TURN_ID_PATTERN.test(record.turnId))
  ) {
    fail("record", `${path}/turnId`);
  }
  if (record.transcript !== "present" && record.transcript !== "absent") {
    fail("record", `${path}/transcript`);
  }
  return Object.freeze({
    kind: "observation" as const,
    hostId: parseHostId(record.hostId, `${path}/hostId`),
    recordId: parseRecordId(record.recordId, `${path}/recordId`),
    event: parseHookEvent(record.event, `${path}/event`),
    recordedAt,
    turnId: record.turnId as string | null,
    promptDigest: value.promptDigest,
    lastAssistantMessageDigest: value.lastAssistantMessageDigest,
    transcript: record.transcript,
    recordDigest: value.recordDigest,
  });
}

/** 只接受不带凭证、不含空白与引号的 https URL；不做规范化，记录调用方给出的原文。 */
export function parseManagedEvidenceLinkUrl(value: unknown, path = "$/source/url"): string {
  if (
    typeof value !== "string" ||
    value.length === 0 ||
    value.length > URL_MAXIMUM_LENGTH ||
    /[\s"'`<>]/u.test(value)
  ) {
    fail("url", path);
  }
  let url: URL;
  try {
    url = new URL(value);
  } catch (cause: unknown) {
    fail("url", path, cause);
  }
  if (
    url.protocol !== "https:" ||
    url.username !== "" ||
    url.password !== "" ||
    url.hostname.length === 0
  ) {
    fail("url", path);
  }
  return value;
}

function parseLink(
  value: LinkSourceInput,
  path: string,
  fields: readonly string[],
): Readonly<ManagedEvidenceLinkSource> {
  const record = exactRecord(value, fields, path, "source");
  return Object.freeze({
    kind: "link" as const,
    url: parseManagedEvidenceLinkUrl(record.url, `${path}/url`),
    digest: value.digest ?? null,
  });
}

function parseObjectId(value: unknown, path: string): string {
  if (typeof value !== "string" || !COMMIT_OID_PATTERN.test(value)) fail("commit", path);
  return value;
}

function parseCount(value: unknown, path: string): number {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 0) {
    fail("commit", path);
  }
  return value;
}

function parseList(value: unknown, maximum: number, path: string): readonly unknown[] {
  if (!Array.isArray(value) || value.length > maximum) fail("commit", path);
  return value as readonly unknown[];
}

function parseChangedPath(
  value: unknown,
  path: string,
): ManagedEvidenceCommitObservation["changedPaths"][number] {
  const record = exactRecord(value, CHANGED_PATH_FIELDS, path, "source");
  if (
    typeof record.status !== "string" ||
    !CHANGED_PATH_STATUSES.includes(record.status) ||
    typeof record.path !== "string" ||
    record.path.length === 0 ||
    record.path.length > CHANGED_PATH_MAXIMUM_LENGTH
  ) {
    fail("commit", path);
  }
  return Object.freeze({
    status: record.status as ManagedEvidenceChangedPathStatus,
    path: record.path,
  });
}

function parseCommitObservation(
  value: Readonly<CommitObservationWire>,
  path: string,
): Readonly<ManagedEvidenceCommitObservation> {
  const record = exactRecord(value, COMMIT_OBSERVATION_FIELDS, path, "source");
  const patch = exactRecord(value.patch, PATCH_FIELDS, `${path}/patch`, "source");
  const changedPaths = parseList(
    record.changedPaths,
    MANAGED_EVIDENCE_COMMIT_CHANGED_PATHS_MAXIMUM,
    `${path}/changedPaths`,
  ).map((entry, index) => parseChangedPath(entry, `${path}/changedPaths/${index}`));
  const changedPathCount = parseCount(record.changedPathCount, `${path}/changedPathCount`);
  if (
    typeof record.changedPathsTruncated !== "boolean" ||
    record.changedPathsTruncated !== changedPathCount > changedPaths.length
  ) {
    fail("commit", `${path}/changedPathsTruncated`);
  }
  return Object.freeze({
    treeOid: parseObjectId(record.treeOid, `${path}/treeOid`),
    parents: Object.freeze(
      parseList(record.parents, COMMIT_PARENTS_MAXIMUM, `${path}/parents`).map((parent, index) =>
        parseObjectId(parent, `${path}/parents/${index}`),
      ),
    ),
    changedPathCount,
    changedPathsTruncated: record.changedPathsTruncated,
    changedPaths: Object.freeze(changedPaths),
    patch: Object.freeze({
      digest: value.patch.digest,
      bytes: parseCount(patch.bytes, `${path}/patch/bytes`),
    }),
  });
}

function parseCommit(
  value: Readonly<CommitSelectionWire>,
  path: string,
): Readonly<ManagedEvidenceCommitSelection> {
  const record = exactRecord(value, COMMIT_FIELDS, path, "source");
  return Object.freeze({
    kind: "commit" as const,
    repositoryId: value.repositoryId,
    commitOid: parseObjectId(record.commitOid, `${path}/commitOid`),
  });
}

/** 清单里的提交来源：`observation` 可以没有（拿不到结论时登记的记录，以及 1.4 之前的记录）。 */
function parseCommitSource(
  value: Readonly<CommitSourceWire>,
  path: string,
): Readonly<ManagedEvidenceCommitSource> {
  const { observation } = value;
  if (observation === undefined) return parseCommit(value, path);
  const record = exactRecord(value, COMMIT_OBSERVED_FIELDS, path, "source");
  return Object.freeze({
    kind: "commit" as const,
    repositoryId: value.repositoryId,
    commitOid: parseObjectId(record.commitOid, `${path}/commitOid`),
    observation: parseCommitObservation(observation, `${path}/observation`),
  });
}

/** 来源是普通记录且带文本 `kind`；分派按带类型的 `kind` 走。 */
function assertSourceKind(value: unknown, path: string): void {
  const base = parsePlainRecord(value, path);
  if (typeof base.kind !== "string") fail("source", `${path}/kind`);
}

/** 解析调用方选择里的来源：observation 只带记录身份，link 的摘要可省略。 */
function parseManagedEvidenceSelectionSource(
  value: ManagedEvidenceSourceSelectionInput["source"],
  path = "$/source",
): ManagedEvidenceSelectionSource {
  assertSourceKind(value, path);
  switch (value.kind) {
    case "managed-path":
      return parseManagedPath(value, path);
    case "observation":
      return parseObservationSelection(value, path);
    case "link":
      return parseLink(
        value,
        path,
        Object.hasOwn(value, "digest") ? LINK_SOURCE_FIELDS : LINK_SELECTION_FIELDS,
      );
    case "commit":
      return parseCommit(value, path);
    default:
      fail("source", `${path}/kind`);
  }
}

/** 解析 Manifest 与规划共用的来源投影：observation 带完整脱敏字段，link 的摘要必须显式。 */
export function parseManagedEvidenceSourceDescriptor(
  value: Readonly<SourceDescriptorWire>,
  path = "$/source",
): ManagedEvidenceSource {
  assertSourceKind(value, path);
  switch (value.kind) {
    case "managed-path":
      return parseManagedPath(value, path);
    case "observation":
      return parseObservationSource(value, path);
    case "link":
      return parseLink(value, path, LINK_SOURCE_FIELDS);
    case "commit":
      return parseCommitSource(value, path);
    default:
      fail("source", `${path}/kind`);
  }
}

/** 种类必须属于来源允许的集合；`transcript` 还要求记录带 transcript。 */
export function assertManagedEvidenceKindMatchesSource(
  kind: EvidenceKind,
  source: ManagedEvidenceSelectionSource | ManagedEvidenceSource,
  path = "$/kind",
): void {
  if (!KINDS_BY_SOURCE[source.kind].includes(kind)) fail("kind", path);
  if (
    kind === "transcript" &&
    source.kind === "observation" &&
    "transcript" in source &&
    source.transcript !== "present"
  ) {
    fail("kind", path);
  }
}

/** 解析公共层之下仍只包含调用方意图的证据选择。 */
export function parseManagedEvidenceSourceSelection(
  value: ManagedEvidenceSourceSelectionInput,
): Readonly<ManagedEvidenceSourceSelection> {
  const record = exactRecord(value, SELECTION_FIELDS, "$selection", "input");
  if (!isEvidenceKind(record.kind)) fail("kind", "$/kind");
  if (record.contentReview !== "reject" && record.contentReview !== "controller-confirmed") {
    fail("content-review", "$/contentReview");
  }
  const source = parseManagedEvidenceSelectionSource(value.source);
  assertManagedEvidenceKindMatchesSource(record.kind, source);
  return Object.freeze({ kind: record.kind, source, contentReview: record.contentReview });
}

function sourceRootKey(root: ManagedEvidenceSourceRoot): string {
  switch (root.kind) {
    case "repository":
      return `repository:${root.repositoryId}`;
    case "support-surface":
      return `support-surface:${root.surfaceId}`;
    case "pod-worktree":
      return `pod-worktree:${root.podId}:${root.repositoryId}`;
    default: {
      const exhaustive: never = root;
      return exhaustive;
    }
  }
}

/** 来源的稳定键：同一 Demand 里同键同内容的记录只有一份（切片 8 D1）。 */
export function managedEvidenceSourceKey(source: ManagedEvidenceSelectionSource): string {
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
      const exhaustive: never = source;
      return exhaustive;
    }
  }
}
