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
import type { EvidenceKind } from "../../contracts/vocabulary/evidence-kinds.js";
import type { WakeflowHostId } from "../../contracts/vocabulary/wakeflow-host-id.js";
import type { Sha256Digest } from "../../foundation/crypto/sha256.js";
import { type Fail, failWith, ModuleError } from "../../foundation/error/module-error.js";
import {
  type PortableResourcePath,
  parsePortableResourcePath,
} from "../../foundation/filesystem/portable-resource-path.js";
import { parseUtcInstant, type UtcInstant } from "../../foundation/time/utc-instant.js";
import type { HostHookEvent } from "../../kernel/hook-observations.js";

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
 * 解析前的证据选择：记录证据请求 Schema 运行过的 `selection` 子对象。Wakeflow 自己登记提交证据时按同一
 * 形状构造（`managed-evidence-commit-recording.ts`），仓库标识与提交号取自已落账的结果，导入请求的 Schema
 * 证明过它们（提交号的 40/64 位十六进制正是那里 Git 对象号的模式）。
 */
export type ManagedEvidenceSourceSelectionInput = Readonly<SelectionWire>;

type LinkSourceInput = Readonly<{
  readonly kind: "link";
  readonly url: string;
  readonly digest?: Sha256Digest | null;
}>;

export type ManagedEvidenceSourceSelectionErrorReason = "path" | "kind" | "url" | "commit";

export class ManagedEvidenceSourceSelectionError extends ModuleError<ManagedEvidenceSourceSelectionErrorReason> {
  static override readonly code = "wakeflow-managed-evidence-source-selection";
}

const fail: Fail<ManagedEvidenceSourceSelectionErrorReason> = failWith(
  ManagedEvidenceSourceSelectionError,
);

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

function parseSourceRoot(value: ManagedPathSourceWire["root"]): ManagedEvidenceSourceRoot {
  switch (value.kind) {
    case "repository":
      return Object.freeze({ kind: "repository" as const, repositoryId: value.repositoryId });
    case "support-surface":
      return Object.freeze({ kind: "support-surface" as const, surfaceId: value.surfaceId });
    case "pod-worktree":
      return Object.freeze({
        kind: "pod-worktree" as const,
        podId: value.podId,
        repositoryId: value.repositoryId,
      });
    default: {
      const exhaustive: never = value;
      return exhaustive;
    }
  }
}

function parseManagedPath(
  value: Readonly<ManagedPathSourceWire>,
  path: string,
): Readonly<ManagedEvidenceManagedPathSource> {
  const resourcePath = parsePortableResourcePath(value.path, `${path}/path`);
  const firstSegment = resourcePath.split("/", 1)[0]?.toLowerCase();
  if (firstSegment !== undefined && RESERVED_SOURCE_ROOT_SEGMENTS.has(firstSegment)) {
    fail("path", `${path}/path`);
  }
  return Object.freeze({
    kind: "managed-path" as const,
    root: parseSourceRoot(value.root),
    path: resourcePath,
    resourceType: value.resourceType,
  });
}

function parseObservationSelection(
  value: Readonly<ObservationSelectionWire>,
): Readonly<ManagedEvidenceObservationSelection> {
  return Object.freeze({
    kind: "observation" as const,
    hostId: value.hostId,
    recordId: value.recordId,
  });
}

function parseObservationSource(
  value: Readonly<ObservationSourceWire>,
  path: string,
): Readonly<ManagedEvidenceObservationSource> {
  return Object.freeze({
    kind: "observation" as const,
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

function parseLink(value: LinkSourceInput, path: string): Readonly<ManagedEvidenceLinkSource> {
  return Object.freeze({
    kind: "link" as const,
    url: parseManagedEvidenceLinkUrl(value.url, `${path}/url`),
    digest: value.digest ?? null,
  });
}

/** 数字不由 Schema 证明（L22 裁定 7）：条数与字节数必须是非负的安全整数。 */
function parseCount(value: number, path: string): number {
  if (!Number.isSafeInteger(value) || value < 0) fail("commit", path);
  return value;
}

function parseCommitObservation(
  value: Readonly<CommitObservationWire>,
  path: string,
): Readonly<ManagedEvidenceCommitObservation> {
  const changedPathCount = parseCount(value.changedPathCount, `${path}/changedPathCount`);
  if (value.changedPathsTruncated !== changedPathCount > value.changedPaths.length) {
    fail("commit", `${path}/changedPathsTruncated`);
  }
  return Object.freeze({
    treeOid: value.treeOid,
    parents: Object.freeze([...value.parents]),
    changedPathCount,
    changedPathsTruncated: value.changedPathsTruncated,
    changedPaths: Object.freeze(
      value.changedPaths.map((entry) => Object.freeze({ status: entry.status, path: entry.path })),
    ),
    patch: Object.freeze({
      digest: value.patch.digest,
      bytes: parseCount(value.patch.bytes, `${path}/patch/bytes`),
    }),
  });
}

function parseCommit(
  value: Readonly<CommitSelectionWire>,
): Readonly<ManagedEvidenceCommitSelection> {
  return Object.freeze({
    kind: "commit" as const,
    repositoryId: value.repositoryId,
    commitOid: value.commitOid,
  });
}

/** 清单里的提交来源：`observation` 可以没有（拿不到结论时登记的记录，以及 1.4 之前的记录）。 */
function parseCommitSource(
  value: Readonly<CommitSourceWire>,
  path: string,
): Readonly<ManagedEvidenceCommitSource> {
  const { observation } = value;
  if (observation === undefined) return parseCommit(value);
  return Object.freeze({
    kind: "commit" as const,
    repositoryId: value.repositoryId,
    commitOid: value.commitOid,
    observation: parseCommitObservation(observation, `${path}/observation`),
  });
}

/** 解析调用方选择里的来源：observation 只带记录身份，link 的摘要可省略。 */
function parseManagedEvidenceSelectionSource(
  value: ManagedEvidenceSourceSelectionInput["source"],
  path = "$/source",
): ManagedEvidenceSelectionSource {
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
      const exhaustive: never = value;
      return exhaustive;
    }
  }
}

/** 解析 Manifest 与规划共用的来源投影：observation 带完整脱敏字段，link 的摘要必须显式。 */
export function parseManagedEvidenceSourceDescriptor(
  value: Readonly<SourceDescriptorWire>,
  path = "$/source",
): ManagedEvidenceSource {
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
      const exhaustive: never = value;
      return exhaustive;
    }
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
  const source = parseManagedEvidenceSelectionSource(value.source);
  assertManagedEvidenceKindMatchesSource(value.kind, source);
  return Object.freeze({ kind: value.kind, source, contentReview: value.contentReview });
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
