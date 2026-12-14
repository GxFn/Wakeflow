import pLimit from "p-limit";

import type { WakeflowHostId } from "../contracts/vocabulary/wakeflow-host-id.js";
import { parseSha256Digest, type Sha256Digest } from "../foundation/crypto/sha256.js";
import {
  parseDeterministicJsonDocument,
  renderDeterministicJsonDocument,
} from "../foundation/data/deterministic-json-document.js";
import { type JsonObject, type JsonValue, parseJsonValue } from "../foundation/data/json-value.js";
import {
  readDeterministicJsonFile,
  readDeterministicJsonFileOrNull,
} from "../foundation/filesystem/deterministic-json-file.js";
import {
  type DurableAtomicFileStageAddress,
  DurableAtomicFileStageAddressError,
  hasDurableAtomicFileStagePrefix,
  parseDurableAtomicFileStageFileName,
  readDurableAtomicFileStageOwnerState,
} from "../foundation/filesystem/durable-atomic-file-stage-address.js";
import { createFileAtomically } from "../foundation/filesystem/durable-atomic-file-write.js";
import { DurableAtomicFileWriteError } from "../foundation/filesystem/durable-atomic-file-write-contract.js";
import {
  DurableDirectoryMaterializationError,
  materializeDirectoryPath,
} from "../foundation/filesystem/durable-directory-materialization.js";
import { sameFileNodeIdentity } from "../foundation/filesystem/file-node-snapshot.js";
import { removeEmptyDirectoryExactly } from "../foundation/filesystem/durable-directory-tree-candidate-retirement.js";
import { unlinkRegularFileExactly } from "../foundation/filesystem/exact-regular-file-unlink.js";
import {
  type PortableResourcePath,
  parsePortableResourcePath,
} from "../foundation/filesystem/portable-resource-path.js";
import {
  RootedDirectory,
  RootedDirectoryError,
} from "../foundation/filesystem/rooted-directory.js";
import {
  type StableDirectoryEntry,
  StableDirectoryReadError,
} from "../foundation/filesystem/stable-directory-read.js";
import { StableFileReadError } from "../foundation/filesystem/stable-file-read.js";
import { deriveUuidV4 } from "../foundation/identity/uuid-v4.js";
import { OperationAbortedError } from "../foundation/node/abort-signal.js";
import { parseByteCount } from "../foundation/numeric/byte-count.js";
import { encodeUtf8 } from "../foundation/text/utf8.js";
import { parseUtcInstant, type UtcInstant } from "../foundation/time/utc-instant.js";
import { fail, failIo } from "./error.js";
import {
  HOST_HOOK_FILE_NAME_PATTERN as FILE_NAME_PATTERN,
  partitionedHostHookRef,
  shardedHostHookRef,
  visitHostHookDirectory,
} from "./hook-observation-directory.js";
import { hostHookObservationsRootRef, parseWakeflowHostId } from "./layout.js";
import {
  DELIVERY_PROMPT_MAXIMUM_CHARACTERS,
  isPromptPermitId,
  PROMPT_PERMIT_IDS_MAXIMUM,
} from "./prompt-digest.js";
import { isWakeflowArtifactVersion } from "./wakeflow-artifact-identity.js";

/**
 * Host hooks persist private facts, never message bodies. Record schema and ids
 * remain v1. New writes use UTC-day/digest-prefix partitions; flat v1 records are
 * read in place, and their retries never migrate or rewrite existing bytes.
 *
 * Directory pages bound memory, not history length. Exact queries distinguish a
 * complete result from truncation; full scans aggregate locally and must discard
 * those aggregates on failure. Directory races, unreadable partitions and aborts
 * cannot become evidence of absence. Known create/0600 stages are not records;
 * unknown names and unsafe nodes count as skipped and are never auto-deleted.
 *
 * Retirement is best effort after a durable create, bounded to 4096 inspected
 * entries per write. The 30-day cutoff is capped by the newest other record,
 * found newest-first, so one future clock jump cannot erase recent evidence and
 * a dense history cannot pin the cutoff to stale leaves (§13.161). Only day
 * partitions before the cutoff day, flat v1 files and the written record's own
 * shard are visited; emptied partitions are removed. Unvisited entries can be
 * retained longer. Known inactive stages older than ten minutes are retired by
 * exact node identity. Caller cancellation still propagates even after the
 * record becomes durable; cancellation does not imply rollback.
 *
 * Foreign names count as skipped for verification but never block evidence
 * queries: only a record-named entry that cannot be read, or a directory or
 * link where a leaf should be, is unreadable. Dot-files other than Wakeflow's
 * own stages (Finder's .DS_Store, editor swap files) are ignored outright.
 *
 * Optional keys are added without a schema bump and render even when null on
 * every record. Since 1.4.10 a reader skips keys it does not know, so a key a
 * later build adds (1.4.11's `effort`) no longer makes the previous build refuse
 * the record; a reader of 1.4.9 or earlier still refuses it until its window
 * restarts. Event names follow the same rule since 1.4.11: a record-named file
 * whose event this build does not know (one a later build writes) is neither
 * read, returned nor counted as skipped, and it is pruned by age like a record;
 * writers still refuse an unknown event. The published helpers pick files by the
 * substring `-<event>-`, so no event name may contain another one as a
 * hyphen-delimited run (pinned over `HOST_HOOK_EVENTS` by a test).
 */

export const HOST_HOOK_EVENTS = Object.freeze([
  "session-start",
  "user-prompt-submit",
  "stop",
  "session-end",
  "turn-complete",
  "notification",
] as const);

export type HostHookEvent = (typeof HOST_HOOK_EVENTS)[number];

export interface HostHookObservation {
  readonly kind: "WakeflowHostHookObservation";
  readonly schemaVersion: 1;
  readonly recordId: string;
  readonly hostId: WakeflowHostId;
  readonly event: HostHookEvent;
  /** Claude 的 session_id 或 Codex 的线程标识；就是绑定句柄的值。 */
  readonly sessionId: string;
  /** 宿主报告的会话工作目录，绝对路径；只在私有记录里出现。 */
  readonly cwd: string;
  readonly recordedAt: UtcInstant;
  readonly turnId: string | null;
  readonly promptDigest: Sha256Digest | null;
  readonly lastAssistantMessageDigest: Sha256Digest | null;
  readonly transcriptRef: string | null;
  /**
   * 写记录的观察脚本所属制品的 manifest 摘要（§13.127）：一个窗口是在哪份制品下启动的。
   * 早于本字段的记录没有它，读成 null。
   */
  readonly artifactManifestDigest: Sha256Digest | null;
  /**
   * 写记录的观察脚本所属制品的 `version`（1.2 计划 §3.6 C6）：窗口是在哪个发布版本下启动的，可跨宿主
   * 比较；早于本字段的记录读成 null。
   */
  readonly artifactVersion: string | null;
  /**
   * Notification 事件带的宿主通知类型（open-items A7，§13.167）：等待权限、空闲等待、登录或用量提示等
   * 阻塞状态只记类型标签，不记消息文本；其他事件与早于本字段的记录读成 null。
   */
  readonly notificationType: string | null;
  /**
   * 宿主 hook 输入的通用字段 `permission_mode`（open-items X8）：会话在这一事件时的权限模式标签（Claude Code 的
   * `default`、`plan`、`acceptEdits`、`auto`、`dontAsk`、`bypassPermissions`；界面上的 Manual 到这里是 `default`）。
   * 不是每个事件都带它（UserPromptSubmit 带，SessionStart 的示例不带）；没带、宿主不报（Codex）与早于本字段的
   * 记录读成 null。内核只核对标签文法，不维护取值表：新模式词不会被降级成 null。
   */
  readonly permissionMode: string | null;
  /*
   * 会话标题不再记（1.4.11，open-items L35）：标题是使用者的选择，除了写入的一方没有读者。此前写下的记录带着
   * `sessionTitle` 键（open-items X8），读者像对任何认不得的键一样略过它（见 `parseHostHookObservation`）。
   */
  /**
   * 宿主 hook 输入的 `model`（open-items X28）：SessionStart 带的当前模型标识（例如 `claude-opus-5`）。它让"配置
   * 的模型是否就是会话实际用的模型"有记录可核对——桌面接管之后尤其如此。宿主可以不带（`/clear` 之后、从对话
   * 恢复的会话）。1.4.13（第 S 批，H19）起已绑定会话的 Stop 也记它：一轮结束时会话报告的模型，同一套标签文法。
   * 没带、别的事件、不报它的宿主与早于这两处的记录读成 null（Codex 的输入样本只在开始时带它）。只是标签，不维护
   * 取值表。
   */
  readonly model: string | null;
  /**
   * 宿主 hook 输入的 `source`（open-items B14）：这条 SessionStart 是怎么来的——Claude Code 的 `startup`、`resume`、
   * `clear`、`compact`。前两种是一个新的宿主进程（插件与它的 MCP 服务随之重新加载），后两种是同一个进程里的
   * 会话继续：只有前两种说明"这个窗口的运行时是在这一刻装载的"。别的事件、不报它的宿主（Codex）与早于本字段
   * 的记录读成 null，按原来的口径当作一次启动。只是标签，不维护取值表。
   */
  readonly startSource: string | null;
  /**
   * prompt 里的许可身份行带的标识（ADR-0027 决定 2）：`- permitId: <target-delivery 标识>`，按出现顺序、
   * 去重、至多 4 个。它让落地判定在宿主改动了文本、摘要对不上时仍能认出"这条许可的 prompt 到了这个
   * 会话"。没有身份行的 prompt 是空数组；其他事件与早于本字段的记录读成 null。
   */
  readonly promptPermitIds: readonly string[] | null;
  /** `promptDigest` 所覆盖文本的字符数（UTF-16 码元）；摘要为 null 时、其他事件与旧记录读成 null。 */
  readonly promptCharacters: number | null;
  /**
   * 宿主 hook 输入的 `reason`（open-items Y22）：这条 SessionEnd 为什么结束——Claude Code 的 `clear`、`logout`、
   * `prompt_input_exit`、`other` 一类标签。`clear` 说明会话是在同一个进程里被清空、换成了一个新的会话标识。
   * 别的事件、没带与早于本字段的记录读成 null。只是标签，不维护取值表；只在私有记录里出现。
   */
  readonly endReason: string | null;
  /**
   * 写记录的观察器进程的父进程号（open-items Y22）：宿主以 exec 形式启动 hook，它就是宿主进程，同一个进程里
   * 先后的会话（`/clear` 之后的新会话）带着同一个号。只在 SessionStart 与 SessionEnd 上记；别的事件与早于本字段
   * 的记录读成 null。只在私有记录里出现，从不进公共结果。
   */
  readonly hostProcessId: number | null;
  /**
   * 宿主 hook 输入的 `effort.level`（1.4.11，open-items H18）：Stop 时会话的推理强度标签（Claude Code 的 `low`、
   * `medium`、`high`、`xhigh`、`max`）。只在 Stop 上记：提示与会话起止的输入不带它。别的事件、不报它的宿主（Codex）
   * 与早于本字段的记录读成 null。只核对标签文法，不维护取值表。与启动取值 `effort` 是同一个设置（名字相同即同一
   * 设置，`permissionMode` 也是）。
   */
  readonly effort: string | null;
}

export interface HostHookObservationInput {
  readonly hostId: WakeflowHostId;
  readonly event: HostHookEvent;
  readonly sessionId: string;
  readonly cwd: string;
  readonly recordedAt: UtcInstant;
  readonly turnId?: string | null;
  readonly promptDigest?: Sha256Digest | null;
  readonly lastAssistantMessageDigest?: Sha256Digest | null;
  readonly transcriptRef?: string | null;
  readonly artifactManifestDigest?: Sha256Digest | null;
  readonly artifactVersion?: string | null;
  readonly notificationType?: string | null;
  readonly permissionMode?: string | null;
  readonly model?: string | null;
  readonly startSource?: string | null;
  readonly promptPermitIds?: readonly string[] | null;
  readonly promptCharacters?: number | null;
  readonly endReason?: string | null;
  readonly hostProcessId?: number | null;
  readonly effort?: string | null;
}

/** 一次窗口状态投影看到的：hook 进程的环境、事件，与 Notification 的类型（别的事件为 null）。 */
export interface HostHookWindowStateInput {
  readonly env: Readonly<Record<string, string | undefined>>;
  readonly event: HostHookEvent;
  readonly notificationType: string | null;
}

/**
 * 一个宿主在钩子观察器里的差别（主题 C 批 K2）。观察器两宿主共用，宿主专属的行为只在
 * `src/hosts/<host>/<host>-hook-observation.ts`，由制品的 launcher 把本宿主的这一份交给观察器。类型放在内核：
 * 观察器与宿主模块都在每个 hook 上加载，闭包只到 foundation、contracts 与 kernel。
 */
export interface HostHookObservationProfile {
  readonly hostId: WakeflowHostId;
  /** 宿主送进 hook 之前给 prompt 加的外壳剥掉之后的文本，落地摘要按它算；没有外壳的宿主原样返回。 */
  readonly unwrapPrompt: (prompt: string) => string;
  /**
   * 已绑定会话一次事件之后对宿主窗口的 UI 投影（ADR-0023）；不投影的宿主为 null。只是投影，不是状态权威：
   * 不读回、失败静默、不影响记录。
   */
  readonly projectWindowState: ((input: Readonly<HostHookWindowStateInput>) => void) | null;
}

export interface HostHookObservationFilter {
  readonly event?: HostHookEvent;
  readonly sessionId?: string;
  /** 只取不早于此刻的记录。 */
  readonly since?: UtcInstant;
  /** 最多返回的记录数，缺省 256，上限 16,384；超出时 complete 为 false。 */
  readonly limit?: number;
}

export interface HostHookObservationInventory {
  readonly records: readonly Readonly<HostHookObservation>[];
  /**
   * 目录里存在但无法作为记录读入的条目数：文件名不合法，或内容不可用、与文件名不符。
   * 被 `event` / `since` / `sessionId` 过滤掉的记录不计入；列举后、读取前已被修剪掉的记录
   * 也不计入（它已不在目录里）；写入器自己的原子暂存文件不是记录也不是损坏，同样不计入
   * （§13.134 B12）。调用方据此判断证据通道是否可信。
   */
  readonly skipped: number;
  /**
   * `skipped` 里真正可能藏着记录的那部分：记录命名但读不出的文件，以及叶子位置上的目录或链接
   * （例如模式不对的日目录）。外来文件名（`stray.txt`）只计入 `skipped`，不计入这里——它藏不住
   * 记录，证据查询不该因它失败（§13.161 B5-1）。
   */
  readonly unreadable: number;
  /**
   * `skipped` 里占着 Wakeflow 原子暂存前缀、却不是本写入器会留下的那种暂存的条目数（open-items B13）：名字
   * 畸形、别的暂存形状，或暂存命名的目录与链接。它们不是记录，verify 单独点名，reconcile 把其中能安全
   * 退役的列进计划（`listHostHookStageResidue`）。
   */
  readonly stageResidue: number;
  /** False means the matching set exceeded limit; absence is then not evidence. */
  readonly complete: boolean;
}

const RECORD_KIND = "WakeflowHostHookObservation";
const IDENTIFIER_PATTERN = /^[A-Za-z0-9._:-]{1,256}$/u;
/** Notification 类型标签：Claude Code 的 `permission_prompt`、`idle_prompt` 一类 snake_case 词（§13.167）。 */
const NOTIFICATION_TYPE_PATTERN = /^[A-Za-z][A-Za-z0-9_-]{0,63}$/u;
/** 权限模式标签：`acceptEdits`、`bypassPermissions` 一类 camelCase 词（open-items X8），与通知类型同一文法。 */
const PERMISSION_MODE_PATTERN = /^[A-Za-z][A-Za-z0-9_-]{0,63}$/u;
const CWD_MAXIMUM_LENGTH = 4096;

function hasControlCharacter(text: string): boolean {
  for (const character of text) {
    const code = character.codePointAt(0) ?? 0;
    if (code < 0x20 || code === 0x7f) return true;
  }
  return false;
}
const RECORD_MAXIMUM_BYTES = parseByteCount(64 * 1024, "$observation.maximumBytes");
/** Maximum retained query results/session aggregates, independent of directory capacity. */
export const HOST_HOOK_RECORDS_MAXIMUM = 16384;
/** Best-effort retirement scan and deletion budget per newly committed record. */
const PRUNE_MAXIMUM_ENTRIES = 4096;
const PRUNE_SCAN_COMPLETE = Symbol("prune-scan-budget");
/** 修剪 unlink 的并发上限：与稳定目录读取的 lstat 并发同量级，每次退休量受检查预算限制。 */
const PRUNE_UNLINK_CONCURRENCY = 8;
/** 记录只按龄保留：早于此值的记录文件在下一次成功写入后被 unlink（§13.97 D7b）。 */
export const HOST_HOOK_RETENTION_MILLISECONDS = 30 * 24 * 60 * 60 * 1000;
/**
 * 被遗弃的暂存文件的退休龄（§13.134 B12）：一次 hook 写入里暂存文件只活毫秒级，十分钟远在其上，
 * 仍在写的 hook 的暂存文件不会被下一次写入的修剪抢走。
 */
export const HOST_HOOK_ABANDONED_STAGE_MILLISECONDS = 10 * 60 * 1000;
const NANOSECONDS_PER_MILLISECOND = 1_000_000n;
/** ISO 毫秒形 `YYYY-MM-DDTHH:MM:SS.mmmZ` 的长度：文件名模式要求 9 位数字，其他精度永远读不出。 */
const MILLISECOND_INSTANT_LENGTH = 24;
const DEFAULT_LIMIT = 256;
const DIRECTORY_MODE = 0o700;
const FILE_MODE = 0o600;
const RECORD_KEYS = Object.freeze([
  "kind",
  "schemaVersion",
  "recordId",
  "hostId",
  "event",
  "sessionId",
  "cwd",
  "recordedAt",
  "turnId",
  "promptDigest",
  "lastAssistantMessageDigest",
  "transcriptRef",
]);
/**
 * 后加的可选键：旧记录没有它也合法（§13.127、§13.167、§3.6 C6、open-items X8、Y22、H18）。`sessionTitle` 1.4.11 起
 * 不再写，也不在这里：旧记录里的它与别的认不得的键一样被略过（L35）。
 */
const OPTIONAL_RECORD_KEYS = Object.freeze([
  "artifactManifestDigest",
  "artifactVersion",
  "notificationType",
  "permissionMode",
  "model",
  "startSource",
  "promptPermitIds",
  "promptCharacters",
  "endReason",
  "hostProcessId",
  "effort",
]);

/**
 * 条目若是本写入器自己那种原子暂存文件（§13.134 B12），返回它的暂存地址，否则返回 `null`：普通
 * 文件，名字精确符合 foundation 的暂存命名，且是 `create`、权限位 0600——`writeHostHookObservation`
 * 只会留下这一种。节点也得是这个形状：实际权限位 0600、链接数 1（未发布）或 2（与已发布的记录
 * 双链接）。名字对而节点不对的条目，foundation 的写前暂存清点会拒绝整个目录的写入，它必须计入
 * `skipped` 让 verify 看见，也不许被修剪。先用保留前缀预筛：记录名以数字开头从不占用它，不为每个
 * 记录名付一次解析异常。
 */
function hostHookStageAddress(
  entry: Readonly<StableDirectoryEntry>,
): Readonly<DurableAtomicFileStageAddress> | null {
  const { node } = entry;
  if (
    node.kind !== "file" ||
    node.permissionBits !== FILE_MODE ||
    (node.linkCount !== 1n && node.linkCount !== 2n) ||
    !hasDurableAtomicFileStagePrefix(entry.name)
  ) {
    return null;
  }
  try {
    const address = parseDurableAtomicFileStageFileName(entry.name);
    return address.operation === "create" && address.mode === FILE_MODE ? address : null;
  } catch (error: unknown) {
    if (error instanceof DurableAtomicFileStageAddressError) return null;
    throw error;
  }
}

function isHostHookEvent(value: unknown): value is HostHookEvent {
  return typeof value === "string" && (HOST_HOOK_EVENTS as readonly string[]).includes(value);
}

function identifier(value: unknown, path: string): string {
  if (typeof value !== "string" || !IDENTIFIER_PATTERN.test(value)) {
    fail("invalid-request", "hook-identifier", path);
  }
  return value;
}

function optionalIdentifier(value: unknown, path: string): string | null {
  return value === null || value === undefined ? null : identifier(value, path);
}

function optionalNotificationType(value: unknown, path: string): string | null {
  if (value === null || value === undefined) return null;
  if (typeof value !== "string" || !NOTIFICATION_TYPE_PATTERN.test(value)) {
    fail("invalid-request", "hook-notification-type", path);
  }
  return value;
}

function optionalPermissionMode(value: unknown, path: string): string | null {
  if (value === null || value === undefined) return null;
  if (typeof value !== "string" || !PERMISSION_MODE_PATTERN.test(value)) {
    fail("invalid-request", "hook-permission-mode", path);
  }
  return value;
}

/** 模型标识是宿主给的标签：可打印、不带空白，至多 256 个字符（云提供方的 ARN 形式也在内）。 */
const MODEL_LABEL_PATTERN = /^[!-~]{1,256}$/u;

/** SessionStart 的来源是宿主给的小写标签（`startup`、`resume`、`clear`、`compact`，今后可能有新词）。 */
const START_SOURCE_PATTERN = /^[a-z][a-z0-9-]{0,31}$/u;

function optionalStartSource(value: unknown, path: string): string | null {
  if (value === null || value === undefined) return null;
  if (typeof value !== "string" || !START_SOURCE_PATTERN.test(value)) {
    fail("invalid-request", "hook-start-source", path);
  }
  return value;
}

/** 推理强度是宿主给的小写标签（`low` … `max`，今后可能有新词）：与启动来源同一文法。 */
const EFFORT_PATTERN = /^[a-z][a-z0-9-]{0,31}$/u;

function optionalEffort(value: unknown, path: string): string | null {
  if (value === null || value === undefined) return null;
  if (typeof value !== "string" || !EFFORT_PATTERN.test(value)) {
    fail("invalid-request", "hook-effort", path);
  }
  return value;
}

/** SessionEnd 的原因是宿主给的标签（`clear`、`prompt_input_exit` 一类）：与通知类型同一文法，收下划线。 */
const END_REASON_PATTERN = /^[A-Za-z][A-Za-z0-9_-]{0,63}$/u;

function optionalEndReason(value: unknown, path: string): string | null {
  if (value === null || value === undefined) return null;
  if (typeof value !== "string" || !END_REASON_PATTERN.test(value)) {
    fail("invalid-request", "hook-end-reason", path);
  }
  return value;
}

/** 进程号：正的 32 位整数（macOS 至多 99999，Linux 至多 4194304）。 */
const HOST_PROCESS_ID_MAXIMUM = 2_147_483_647;

function optionalHostProcessId(value: unknown, path: string): number | null {
  if (value === null || value === undefined) return null;
  if (
    typeof value !== "number" ||
    !Number.isSafeInteger(value) ||
    value < 1 ||
    value > HOST_PROCESS_ID_MAXIMUM
  ) {
    fail("invalid-request", "hook-host-process-id", path);
  }
  return value;
}

function optionalModel(value: unknown, path: string): string | null {
  if (value === null || value === undefined) return null;
  if (typeof value !== "string" || !MODEL_LABEL_PATTERN.test(value)) {
    fail("invalid-request", "hook-model", path);
  }
  return value;
}

function optionalDigest(value: unknown, path: string): Sha256Digest | null {
  return value === null || value === undefined ? null : parseSha256Digest(value, path);
}

function optionalPromptPermitIds(value: unknown, path: string): readonly string[] | null {
  if (value === null || value === undefined) return null;
  if (
    !Array.isArray(value) ||
    value.length > PROMPT_PERMIT_IDS_MAXIMUM ||
    !value.every(isPromptPermitId) ||
    new Set(value).size !== value.length
  ) {
    fail("invalid-request", "hook-prompt-permit-ids", path);
  }
  return Object.freeze([...value]);
}

function optionalPromptCharacters(value: unknown, path: string): number | null {
  if (value === null || value === undefined) return null;
  if (
    typeof value !== "number" ||
    !Number.isSafeInteger(value) ||
    value < 1 ||
    value > DELIVERY_PROMPT_MAXIMUM_CHARACTERS
  ) {
    fail("invalid-request", "hook-prompt-characters", path);
  }
  return value;
}

function optionalArtifactVersion(value: unknown, path: string): string | null {
  if (value === null || value === undefined) return null;
  if (!isWakeflowArtifactVersion(value)) fail("invalid-request", "hook-artifact-version", path);
  return value;
}

function cwd(value: unknown, path: string): string {
  if (
    typeof value !== "string" ||
    value.length === 0 ||
    value.length > CWD_MAXIMUM_LENGTH ||
    !value.startsWith("/") ||
    hasControlCharacter(value)
  ) {
    fail("invalid-request", "hook-cwd", path);
  }
  return value;
}

function optionalText(value: unknown, path: string): string | null {
  if (value === null || value === undefined) return null;
  if (
    typeof value !== "string" ||
    value.length === 0 ||
    value.length > CWD_MAXIMUM_LENGTH ||
    hasControlCharacter(value)
  ) {
    fail("invalid-request", "hook-text", path);
  }
  return value;
}

function compactInstant(recordedAt: UtcInstant): string {
  return recordedAt.replace(/[-:.]/gu, "");
}

/** 记录时间必须恰好 3 位小数秒：文件名的 9 位数字由此而来（§13.97 D7a）。 */
function millisecondInstant(value: unknown, path: string): UtcInstant {
  const instant = parseUtcInstant(value, path);
  if (instant.length !== MILLISECOND_INSTANT_LENGTH || instant[19] !== ".") {
    fail("invalid-request", "hook-instant-precision", path);
  }
  return instant;
}

/**
 * 由宿主、事件、会话、时间与 turn 派生记录标识：hook 重复触发不会造出第二条记录。Notification 的类型
 * 只在非 null 时参与（§13.167）：同一毫秒的两种通知是两条记录，早于该字段的记录标识不变。
 */
function deriveHostHookObservationId(
  input: Pick<
    HostHookObservation,
    "hostId" | "event" | "sessionId" | "recordedAt" | "turnId" | "notificationType"
  >,
): string {
  return deriveUuidV4(
    "wakeflow-host-hook-observation",
    input.hostId,
    input.event,
    input.sessionId,
    input.recordedAt,
    input.turnId ?? "",
    ...(input.notificationType === null ? [] : [input.notificationType]),
  );
}

/**
 * 用宿主交回的事实创建一条记录；不合法的输入以 `invalid-request` 拒绝。三个摘要带着品牌进来（宿主侧由
 * 摘要构造器算出，读回的记录由 `parseHostHookObservation` 先解析），这里不再复核。
 */
export function createHostHookObservation(
  input: Readonly<HostHookObservationInput>,
): Readonly<HostHookObservation> {
  const hostId = parseWakeflowHostId(input.hostId, "$observation.hostId");
  if (!isHostHookEvent(input.event)) fail("invalid-request", "hook-event", "$observation.event");
  const partial = {
    hostId,
    event: input.event,
    sessionId: identifier(input.sessionId, "$observation.sessionId"),
    cwd: cwd(input.cwd, "$observation.cwd"),
    recordedAt: millisecondInstant(input.recordedAt, "$observation.recordedAt"),
    turnId: optionalIdentifier(input.turnId, "$observation.turnId"),
    promptDigest: input.promptDigest ?? null,
    lastAssistantMessageDigest: input.lastAssistantMessageDigest ?? null,
    transcriptRef: optionalText(input.transcriptRef, "$observation.transcriptRef"),
    artifactManifestDigest: input.artifactManifestDigest ?? null,
    artifactVersion: optionalArtifactVersion(input.artifactVersion, "$observation.artifactVersion"),
    notificationType: optionalNotificationType(
      input.notificationType,
      "$observation.notificationType",
    ),
    permissionMode: optionalPermissionMode(input.permissionMode, "$observation.permissionMode"),
    model: optionalModel(input.model, "$observation.model"),
    startSource: optionalStartSource(input.startSource, "$observation.startSource"),
    promptPermitIds: optionalPromptPermitIds(input.promptPermitIds, "$observation.promptPermitIds"),
    promptCharacters: optionalPromptCharacters(
      input.promptCharacters,
      "$observation.promptCharacters",
    ),
    endReason: optionalEndReason(input.endReason, "$observation.endReason"),
    hostProcessId: optionalHostProcessId(input.hostProcessId, "$observation.hostProcessId"),
    effort: optionalEffort(input.effort, "$observation.effort"),
  };
  return Object.freeze({
    kind: RECORD_KIND,
    schemaVersion: 1,
    recordId: deriveHostHookObservationId(partial),
    ...partial,
  });
}

/** 后加的可选键：旧记录里没有它，读成 null；取值由 `createHostHookObservation` 核对。 */
function optionalKey(object: JsonObject, key: (typeof OPTIONAL_RECORD_KEYS)[number]): JsonValue {
  return object[key] ?? null;
}

/**
 * 解析一条持久化记录：必有的键一个不少，认得的键逐个核对取值，摘要与标识必须自洽。认不得的键略过（1.4.10）：
 * 更新途中，新版观察器写下的记录可能多一个可选键，旧版的读者不能因此把整条记录当成读不出（那会让它的 status 降级、
 * verify 的 host-hook-channel 门失败）；所以这一版先让读者容得下，新键留到下一版才写。记录标识只由认得的键派生，
 * 略过的键不影响它。
 */
function parseHostHookObservation(value: JsonValue): Readonly<HostHookObservation> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    fail("invalid-request", "hook-record", "$record");
  }
  const object = value as JsonObject;
  const keys = Object.keys(object);
  if (RECORD_KEYS.some((key) => !keys.includes(key))) {
    fail("invalid-request", "hook-record", "$record");
  }
  if (object.kind !== RECORD_KIND || object.schemaVersion !== 1) {
    fail("invalid-request", "hook-record", "$record");
  }
  const record = createHostHookObservation({
    hostId: object.hostId as WakeflowHostId,
    event: object.event as HostHookEvent,
    sessionId: object.sessionId as string,
    cwd: object.cwd as string,
    recordedAt: millisecondInstant(object.recordedAt, "$record.recordedAt"),
    turnId: object.turnId as string | null,
    promptDigest: optionalDigest(object.promptDigest, "$record.promptDigest"),
    lastAssistantMessageDigest: optionalDigest(
      object.lastAssistantMessageDigest,
      "$record.lastAssistantMessageDigest",
    ),
    transcriptRef: object.transcriptRef as string | null,
    artifactManifestDigest: optionalDigest(
      optionalKey(object, "artifactManifestDigest"),
      "$record.artifactManifestDigest",
    ),
    artifactVersion: optionalKey(object, "artifactVersion") as string | null,
    notificationType: optionalKey(object, "notificationType") as string | null,
    permissionMode: optionalKey(object, "permissionMode") as string | null,
    model: optionalKey(object, "model") as string | null,
    startSource: optionalKey(object, "startSource") as string | null,
    promptPermitIds: optionalKey(object, "promptPermitIds") as readonly string[] | null,
    promptCharacters: optionalKey(object, "promptCharacters") as number | null,
    endReason: optionalKey(object, "endReason") as string | null,
    hostProcessId: optionalKey(object, "hostProcessId") as number | null,
    effort: optionalKey(object, "effort") as string | null,
  });
  if (record.recordId !== object.recordId) {
    fail("invalid-request", "hook-record-id", "$record.recordId");
  }
  return record;
}

function renderHostHookObservation(record: Readonly<HostHookObservation>): string {
  return renderDeterministicJsonDocument(parseJsonValue(record, "$record"), "$record");
}

/** Optional v1 fields may be absent in older durable bytes; retries preserve them. */
function sameObservationDocument(value: JsonValue, document: string): boolean {
  try {
    return renderHostHookObservation(parseHostHookObservation(value)) === document;
  } catch {
    return false;
  }
}

/** 记录文件名：`<时间紧凑形>-<事件>-<recordId>.json`，按名字即可按时间与事件预筛。 */
function hostHookObservationFileName(record: Readonly<HostHookObservation>): string {
  return `${compactInstant(record.recordedAt)}-${record.event}-${record.recordId}.json`;
}

function legacyHostHookObservationRef(record: Readonly<HostHookObservation>): PortableResourcePath {
  return parsePortableResourcePath(
    `${hostHookObservationsRootRef(record.hostId)}/${hostHookObservationFileName(record)}`,
    "$record",
  );
}

/** 一条记录可能在的三个位置：现在写的日目录、此前的分片、最早的平铺。 */
function recordRefs(record: Readonly<HostHookObservation>): readonly PortableResourcePath[] {
  const fileName = hostHookObservationFileName(record);
  return [
    partitionedHostHookRef(record.hostId, fileName),
    shardedHostHookRef(record.hostId, fileName),
    legacyHostHookObservationRef(record),
  ];
}

export interface WriteHostHookObservationReceipt {
  readonly record: Readonly<HostHookObservation>;
  readonly resourceRef: PortableResourcePath;
  readonly disposition: "created" | "current";
}

/** 紧凑形 `YYYYMMDDTHHMMSSmmmZ` 还原成 ISO 毫秒形；日期不自洽的合成文件名返回 `null`。 */
function expandCompactInstant(value: string): UtcInstant | null {
  const iso = `${value.slice(0, 4)}-${value.slice(4, 6)}-${value.slice(6, 8)}T${value.slice(9, 11)}:${value.slice(11, 13)}:${value.slice(13, 15)}.${value.slice(15, 18)}Z`;
  const milliseconds = Date.parse(iso);
  if (!Number.isFinite(milliseconds)) return null;
  return new Date(milliseconds).toISOString() === iso ? parseUtcInstant(iso) : null;
}

/**
 * 早于"截止基准 - 保留期"的记录文件名前缀：与文件名同为定宽紧凑形，可直接比较。基准取
 * `recordedAt` 与本批观察到的另一条最新记录的**较小者**——钉住基准的是目录自己的历史，所以宿主
 * 时钟跳到未来时，一条未来时间的记录只能修剪到与不跳变时相同的那批，D7b 的 30 天损失边界不会被
 * 一次写入越过。基准或结果不可表示（合成文件名、越出四位年份）时返回 `null`，即不修剪。
 */
function retentionCutoffCompact(recordedAt: UtcInstant, newestOther: string): string | null {
  const basis =
    newestOther < compactInstant(recordedAt) ? expandCompactInstant(newestOther) : recordedAt;
  if (basis === null) return null;
  const iso = new Date(Date.parse(basis) - HOST_HOOK_RETENTION_MILLISECONDS).toISOString();
  if (iso.length !== MILLISECOND_INSTANT_LENGTH) return null;
  return compactInstant(parseUtcInstant(iso, "$retention"));
}

function isExpiredRecordEntry(entry: Readonly<StableDirectoryEntry>, cutoff: string): boolean {
  const match = FILE_NAME_PATTERN.exec(entry.name);
  return match !== null && entry.node.kind === "file" && (match[1] as string) < cutoff;
}

/**
 * unlink 一个过期记录文件或被遗弃的暂存文件。修剪是尽力而为且幂等的：崩溃后重现的过期文件在
 * 下一次成功写入时再被修剪，所以不给每个文件付 inode 与父目录两次 fsync——同步 hook 只有几秒
 * 预算，每次退休量受检查预算限制。单个文件的失败只影响它自己；中止上抛。暂存文件若已与
 * 目标记录双链接（创建在两次同步之间被杀），unlink 只让链接数减一，目标记录不受影响。
 */
async function unlinkPrunedHostHookEntry(
  root: RootedDirectory,
  entry: Readonly<StableDirectoryEntry>,
  signal: { readonly signal?: AbortSignal },
): Promise<void> {
  try {
    await unlinkRegularFileExactly(root, entry.resourcePath, {
      expectedNode: entry.node,
      durability: "none",
      ...signal,
    });
  } catch (error: unknown) {
    if (error instanceof OperationAbortedError) throw error;
  }
}

function recognizedRecordLocation(
  hostId: WakeflowHostId,
  entry: Readonly<StableDirectoryEntry>,
): boolean {
  return (
    entry.resourcePath === `${hostHookObservationsRootRef(hostId)}/${entry.name}` ||
    entry.resourcePath === partitionedHostHookRef(hostId, entry.name) ||
    entry.resourcePath === shardedHostHookRef(hostId, entry.name)
  );
}

function isAbandonedStage(entry: Readonly<StableDirectoryEntry>, cutoff: bigint): boolean {
  if (entry.node.modifiedAtNanoseconds >= cutoff) return false;
  const address = hostHookStageAddress(entry);
  return (
    address !== null && readDurableAtomicFileStageOwnerState(address, entry.node) === "inactive"
  );
}

const PROBE_FOUND = Symbol("probe-found");

/**
 * 目录里除刚落地这条之外最新的记录（紧凑时间戳），从最新的一天往回探，命中即停：这是截止基准的
 * 钳位。只看最旧的 4096 个叶子（§13.142 的实现）会把基准钉在陈旧历史上——每天超过约 137 条记录时
 * 永远修剪不到任何东西（gate-log §13.161 H2-01）。根层的旧平铺记录与分片记录都算；只含本条记录
 * 的日目录不算（它是本条自己造出来的，用它做基准会让一次未来时钟的写入越过 D7b 的保留边界）。
 */
async function newestOtherRecordCompact(
  root: RootedDirectory,
  hostId: WakeflowHostId,
  writtenRef: PortableResourcePath,
  signal: { readonly signal?: AbortSignal },
): Promise<string | null> {
  const probe: { found: string | null } = { found: null };
  try {
    await visitHostHookDirectory(
      root,
      hostId,
      async (entry) => {
        if (entry.resourcePath === writtenRef || entry.node.kind !== "file") return;
        const match = FILE_NAME_PATTERN.exec(entry.name);
        // 本构建不认识的事件（后来的构建写的）不当基准：它照龄被修剪，但不替本构建的记录定截止。
        if (
          match === null ||
          !isHostHookEvent(match[2]) ||
          !recognizedRecordLocation(hostId, entry)
        )
          return;
        probe.found = match[1] as string;
        throw PROBE_FOUND;
      },
      { ...signal, order: "descending" },
    );
  } catch (error: unknown) {
    if (error !== PROBE_FOUND) throw error;
  }
  return probe.found;
}

/**
 * 空分片或空日目录的回收是尽力而为的：非空、已消失或任何别的失败都只让它留到下一次；和记录退役
 * 一样不做 fsync（一次写入可能回收上千个目录，每个付一次父目录同步会把同步 hook 的预算用光）。
 */
async function removeEmptiedHookDirectory(
  root: RootedDirectory,
  entry: Readonly<StableDirectoryEntry>,
  signal: { readonly signal?: AbortSignal },
): Promise<void> {
  try {
    await removeEmptyDirectoryExactly(
      root,
      entry.resourcePath,
      entry.node,
      0o700,
      signal.signal,
      "none",
    );
  } catch (error: unknown) {
    if (error instanceof OperationAbortedError) throw error;
  }
}

/**
 * 保留期修剪（§13.97 D7b，§13.161 重写）：基准由 `newestOtherRecordCompact` 钳住，截止日之前的
 * 日目录整个过期，只走它们、根层的旧平铺文件，以及本条记录所在的日目录自己那一层（退休写入器
 * 留在那里的暂存文件；当天旧布局的分片不进，随那一天过期再清）；不再逐日走全部历史，所以 4096 个叶子的检查预算只花在能退役的条目上，积压随后续
 * 写入逐次清完。清空的分片与日目录随手 rmdir，目录数不再随历史无限增长（H2-02）。
 */
async function pruneExpiredHostHookObservations(
  root: RootedDirectory,
  record: Readonly<HostHookObservation>,
  resourceRef: PortableResourcePath,
  signal: { readonly signal?: AbortSignal },
): Promise<void> {
  try {
    const written = await root.inspectExistingResource(resourceRef, "$record");
    const stageCutoff =
      written.node.modifiedAtNanoseconds -
      BigInt(HOST_HOOK_ABANDONED_STAGE_MILLISECONDS) * NANOSECONDS_PER_MILLISECOND;
    const newestOther = await newestOtherRecordCompact(root, record.hostId, resourceRef, signal);
    const cutoff =
      newestOther === null ? null : retentionCutoffCompact(record.recordedAt, newestOther);
    const cutoffDay = cutoff === null ? null : cutoff.slice(0, 8);
    const writtenDay = compactInstant(record.recordedAt).slice(0, 8);
    const candidates: Readonly<StableDirectoryEntry>[] = [];
    const emptiable: {
      readonly entry: Readonly<StableDirectoryEntry>;
      readonly kind: "day" | "shard";
    }[] = [];
    let inspected = 0;
    try {
      await visitHostHookDirectory(
        root,
        record.hostId,
        async (entry) => {
          if (inspected++ >= PRUNE_MAXIMUM_ENTRIES) throw PRUNE_SCAN_COMPLETE;
          const match = FILE_NAME_PATTERN.exec(entry.name);
          if (match !== null && !recognizedRecordLocation(record.hostId, entry)) return;
          if (candidates.length >= PRUNE_MAXIMUM_ENTRIES) return;
          if (cutoff !== null && isExpiredRecordEntry(entry, cutoff)) candidates.push(entry);
          else if (isAbandonedStage(entry, stageCutoff)) candidates.push(entry);
        },
        {
          ...signal,
          selectDay: (day) => (cutoffDay !== null && day < cutoffDay) || day === writtenDay,
          selectShard: (day) => day !== writtenDay,
          onDirectory: (entry, kind) => {
            // 只有截止日之前、整个过期的日目录才值得回收；本条记录自己的那天不动。
            if (entry.name !== writtenDay && !entry.resourcePath.includes(`/${writtenDay}/`)) {
              emptiable.push({ entry, kind });
            }
          },
        },
      );
    } catch (error: unknown) {
      if (error !== PRUNE_SCAN_COMPLETE) throw error;
    }
    const limit = pLimit(PRUNE_UNLINK_CONCURRENCY);
    const settled = await Promise.allSettled(
      candidates.map((entry) => limit(unlinkPrunedHostHookEntry, root, entry, signal)),
    );
    for (const result of settled) if (result.status === "rejected") throw result.reason;
    // 先分片后日目录，和访问顺序相反：一个日目录只有在它的分片都空了之后才会空。
    for (const { entry } of emptiable.filter((item) => item.kind === "shard"))
      await removeEmptiedHookDirectory(root, entry, signal);
    for (const { entry } of emptiable.filter((item) => item.kind === "day"))
      await removeEmptiedHookDirectory(root, entry, signal);
  } catch (error: unknown) {
    if (error instanceof OperationAbortedError) throw error;
  }
}

async function materializeHostHookDirectory(
  root: RootedDirectory,
  resourceRef: PortableResourcePath,
  signal: { readonly signal?: AbortSignal },
): Promise<void> {
  try {
    await materializeDirectoryPath(
      root,
      parsePortableResourcePath(resourceRef.slice(0, resourceRef.lastIndexOf("/")), "$directory"),
      {
        mode: DIRECTORY_MODE,
        ...signal,
      },
    );
  } catch (error: unknown) {
    if (error instanceof DurableDirectoryMaterializationError)
      failIo("observation-directory", "$observation", error);
    throw error;
  }
}

/** 创建记录文件；同名已存在时返回 `false`，其他写失败以 `io-failure` 拒绝。 */
async function createHostHookObservationFile(
  root: RootedDirectory,
  resourceRef: PortableResourcePath,
  document: string,
  signal: { readonly signal?: AbortSignal },
): Promise<boolean> {
  try {
    await createFileAtomically(root, resourceRef, encodeUtf8(document, "$record"), {
      mode: FILE_MODE,
      ...signal,
    });
    return true;
  } catch (error: unknown) {
    if (error instanceof DurableAtomicFileWriteError && error.reason === "target-exists") {
      return false;
    }
    if (error instanceof DurableAtomicFileWriteError)
      failIo("observation-write", "$observation", error);
    throw error;
  }
}

/** 这条记录已经在更早的布局里时它所在的位置：重试留在原地，不迁移、不另写一份。 */
async function earlierLayoutRecordRef(
  root: RootedDirectory,
  record: Readonly<HostHookObservation>,
): Promise<PortableResourcePath | null> {
  for (const earlierRef of [
    legacyHostHookObservationRef(record),
    shardedHostHookRef(record.hostId, hostHookObservationFileName(record)),
  ]) {
    if ((await root.inspectResourceOrNull(earlierRef, "$record")) !== null) return earlierRef;
  }
  return null;
}

/**
 * 写入一条记录：同一事实重复写入返回 `current`，同名不同内容拒绝。只有新落地一条记录（`created`）
 * 才按龄修剪同一宿主目录（§13.97 D7b）——`current` 没有新证据落地，修剪不会有新结果，而 hook 事件
 * 在 D5 下是同步的，不该为一次重复触发再列举一遍整个目录。
 */
export async function writeHostHookObservation(
  root: RootedDirectory,
  input: Readonly<HostHookObservationInput>,
  options: { readonly signal?: AbortSignal } = {},
): Promise<Readonly<WriteHostHookObservationReceipt>> {
  const record = createHostHookObservation(input);
  const signal = options.signal === undefined ? {} : { signal: options.signal };
  const document = renderHostHookObservation(record);
  const resourceRef =
    (await earlierLayoutRecordRef(root, record)) ??
    partitionedHostHookRef(record.hostId, hostHookObservationFileName(record));
  const present = await readDeterministicJsonFileOrNull(root, resourceRef, {
    maximumBytes: RECORD_MAXIMUM_BYTES,
    ...signal,
  });
  if (present !== null) {
    if (!sameObservationDocument(present.value, document))
      fail("precondition-failed", "observation-conflict", "$observation");
    return Object.freeze({ record, resourceRef, disposition: "current" });
  }
  await materializeHostHookDirectory(root, resourceRef, signal);
  let disposition: "created" | "current" = "created";
  if (!(await createHostHookObservationFile(root, resourceRef, document, signal))) {
    const existing = await readDeterministicJsonFile(root, resourceRef, {
      maximumBytes: RECORD_MAXIMUM_BYTES,
      ...signal,
    });
    if (!sameObservationDocument(existing.value, document)) {
      fail("precondition-failed", "observation-conflict", "$observation");
    }
    disposition = "current";
  }
  if (disposition === "created")
    await pruneExpiredHostHookObservations(root, record, resourceRef, signal);
  return Object.freeze({ record, resourceRef, disposition });
}

/**
 * 按文件名预筛：事件与时刻不在过滤之内的不读。事件名本构建不认识的（后来的构建写的新事件，1.4.11 起）也在这里
 * 筛掉——与被事件过滤掉的同一种：不读、不计 skipped、不返回。
 */
function namePrefilter(
  name: string,
  filter: Readonly<HostHookObservationFilter>,
): Readonly<{ readonly event: HostHookEvent; readonly compact: string }> | null {
  const match = FILE_NAME_PATTERN.exec(name);
  if (match === null || !isHostHookEvent(match[2])) return null;
  const event = match[2];
  const compact = match[1] as string;
  if (filter.event !== undefined && event !== filter.event) return null;
  if (filter.since !== undefined && compact < compactInstant(filter.since)) return null;
  return Object.freeze({ event, compact });
}

interface ObservationCandidate {
  readonly entry: Readonly<StableDirectoryEntry>;
  readonly event: HostHookEvent;
}

/** 列举后读取前已不存在的候选：不是证据通道的损坏，不计入 `skipped`（§13.97 D7c）。 */
const VANISHED = Symbol("vanished");

/**
 * 判定候选读取失败是否因为文件已经消失（`not-found` 不是失败，读取直接返回 `null`）：
 * `expectation-changed` 再看一眼路径，节点已不在也成立（列举到读取之间被修剪）。中止一律上抛。
 */
async function candidateVanished(
  root: RootedDirectory,
  candidate: ObservationCandidate,
  error: unknown,
): Promise<boolean> {
  if (error instanceof OperationAbortedError) throw error;
  if (!(error instanceof StableFileReadError)) return false;
  if (error.reason !== "expectation-changed") return false;
  try {
    return (await root.inspectResourceOrNull(candidate.entry.resourcePath, "$candidate")) === null;
  } catch {
    return false;
  }
}

/**
 * 读取一个候选文件；内容不可用、宿主不符或文件名与记录不一致都返回 `null`，列举后已消失返回
 * `VANISHED`。
 */
async function readCandidateRecord(
  root: RootedDirectory,
  hostId: WakeflowHostId,
  candidate: ObservationCandidate,
  signal: { readonly signal?: AbortSignal },
  readRoot: RootedDirectory = root,
): Promise<Readonly<HostHookObservation> | typeof VANISHED | null> {
  let record: Readonly<HostHookObservation>;
  try {
    // 在已经核对过的目录里读它列出来的记录：按句柄读，不再逐条核对路径（1.4.3，open-items B15）。
    const read =
      readRoot === root
        ? await readDeterministicJsonFileOrNull(root, candidate.entry.resourcePath, {
            maximumBytes: RECORD_MAXIMUM_BYTES,
            expectedNode: candidate.entry.node,
            ...signal,
          })
        : await readDeterministicJsonFileOrNull(
            readRoot,
            parsePortableResourcePath(candidate.entry.name),
            {
              maximumBytes: RECORD_MAXIMUM_BYTES,
              expectedNode: candidate.entry.node,
              listed: true,
              ...signal,
            },
          );
    if (read === null) return VANISHED;
    record = parseHostHookObservation(parseDeterministicJsonDocument(read.text, "$record"));
  } catch (error: unknown) {
    return (await candidateVanished(root, candidate, error)) ? VANISHED : null;
  }
  if (record.hostId !== hostId || !recordRefs(record).includes(candidate.entry.resourcePath)) {
    return null;
  }
  return record;
}

export interface ReadHostHookObservationsOptions {
  readonly signal?: AbortSignal;
}

/** 结果上限缺省 256，上限 16,384；扫描不会因达到结果上限而冒充完整。 */
function readLimit(filter: Readonly<HostHookObservationFilter>): number {
  const limit = filter.limit ?? DEFAULT_LIMIT;
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > HOST_HOOK_RECORDS_MAXIMUM) {
    fail("invalid-request", "hook-limit", "$filter.limit");
  }
  return limit;
}

export interface HostHookObservationScan {
  readonly records: number;
  readonly skipped: number;
  readonly unreadable: number;
  readonly stageResidue: number;
}

/** 外来文件名：计入 skipped，不阻断证据查询。 */
const FOREIGN = Symbol("foreign");
/** 记录命名但读不出，或叶子位置上的目录 / 链接：可能藏着记录，计入 skipped 与 unreadable。 */
const UNREADABLE = Symbol("unreadable");
/** 占着暂存前缀的非记录条目（B13）：文件按 FOREIGN 计、目录与链接按 UNREADABLE 计，另计一次残留。 */
const STAGE_RESIDUE_FILE = Symbol("stage-residue-file");
const STAGE_RESIDUE_NODE = Symbol("stage-residue-node");
type ScanOutcome =
  | Readonly<HostHookObservation>
  | typeof FOREIGN
  | typeof UNREADABLE
  | typeof STAGE_RESIDUE_FILE
  | typeof STAGE_RESIDUE_NODE
  | null;
// Finder、编辑器等留下的点文件不是证据通道的问题；Wakeflow 自己的暂存前缀除外。
const IGNORED_FOREIGN_NAME_PATTERN = /^\.(?!wakeflow-)/u;

/** 名字不是记录的条目：观察器自己的暂存不计，暂存前缀的残留、外来名字与叶子位置上的目录或链接各归各类。 */
function classifyNonRecordEntry(entry: Readonly<StableDirectoryEntry>): ScanOutcome {
  if (hostHookStageAddress(entry) !== null) return null;
  if (hasDurableAtomicFileStagePrefix(entry.name)) {
    return entry.node.kind === "file" ? STAGE_RESIDUE_FILE : STAGE_RESIDUE_NODE;
  }
  if (entry.node.kind !== "file") return UNREADABLE;
  return IGNORED_FOREIGN_NAME_PATTERN.test(entry.name) ? null : FOREIGN;
}

async function scanEntry(
  root: RootedDirectory,
  hostId: WakeflowHostId,
  entry: Readonly<StableDirectoryEntry>,
  filter: Readonly<HostHookObservationFilter>,
  signal: Readonly<ReadHostHookObservationsOptions>,
  recordId: string | undefined,
  readRoot: RootedDirectory = root,
): Promise<ScanOutcome> {
  const match = FILE_NAME_PATTERN.exec(entry.name);
  if (match === null) return classifyNonRecordEntry(entry);
  // 事件名本构建不认识（后来的构建写的记录，1.4.11 起）：文件不读、不计、不返回；叶子位置上的目录或链接照旧是
  // 读不出的异物（与此前把它当外来名字时一样）。
  if (!isHostHookEvent(match[2])) return entry.node.kind === "file" ? null : UNREADABLE;
  if (recordId !== undefined && match[3] !== recordId) return null;
  const prefilter = namePrefilter(entry.name, filter);
  if (prefilter === null) return null;
  const record = await readCandidateRecord(
    root,
    hostId,
    { entry, event: prefilter.event },
    signal,
    readRoot,
  );
  if (record === VANISHED) return null;
  if (record === null) return UNREADABLE;
  return filter.sessionId === undefined || filter.sessionId === record.sessionId ? record : null;
}

/**
 * Anchor a small batch to its already-verified parent. This avoids re-walking
 * every workspace-relative ancestor for every file while preserving no-follow
 * reads, file snapshots and parent identity checks before and after the batch.
 */
async function scanScopedBatch(
  root: RootedDirectory,
  hostId: WakeflowHostId,
  entries: readonly Readonly<StableDirectoryEntry>[],
  filter: Readonly<HostHookObservationFilter>,
  signal: Readonly<ReadHostHookObservationsOptions>,
  recordId: string | undefined,
): Promise<readonly PromiseSettledResult<ScanOutcome>[]> {
  if (entries.length < 4) {
    return Promise.allSettled(
      entries.map((entry) => scanEntry(root, hostId, entry, filter, signal, recordId)),
    );
  }
  const directoryRef = parsePortableResourcePath(
    (entries[0] as Readonly<StableDirectoryEntry>).resourcePath.replace(/\/[^/]+$/u, ""),
  );
  const parent = await root.inspectExistingResource(directoryRef, "$hooks");
  const scoped = await RootedDirectory.open(parent.physicalPath, "$hooks");
  try {
    if (!sameFileNodeIdentity(parent.node, await scoped.assertCurrent("$hooks")))
      fail("io-failure", "observation-scope-changed", "$hooks");
    const results = await Promise.allSettled(
      entries.map((entry) => scanEntry(root, hostId, entry, filter, signal, recordId, scoped)),
    );
    const after = await root.inspectExistingResource(directoryRef, "$hooks");
    if (!sameFileNodeIdentity(parent.node, after.node))
      fail("io-failure", "observation-scope-changed", "$hooks");
    return results;
  } finally {
    await scoped.close();
  }
}

async function scanEntryBatch(
  root: RootedDirectory,
  hostId: WakeflowHostId,
  entries: readonly Readonly<StableDirectoryEntry>[],
  filter: Readonly<HostHookObservationFilter>,
  signal: Readonly<ReadHostHookObservationsOptions>,
  recordId: string | undefined,
) {
  const groups = new Map<string, Readonly<StableDirectoryEntry>[]>();
  const immediate: Readonly<StableDirectoryEntry>[] = [];
  for (const entry of entries) {
    const match = FILE_NAME_PATTERN.exec(entry.name);
    if (
      match === null ||
      namePrefilter(entry.name, filter) === null ||
      (recordId !== undefined && match[3] !== recordId)
    ) {
      immediate.push(entry);
      continue;
    }
    const key = entry.resourcePath.slice(0, entry.resourcePath.lastIndexOf("/"));
    const group = groups.get(key) ?? [];
    group.push(entry);
    groups.set(key, group);
  }
  const immediateResults = await Promise.allSettled(
    immediate.map((entry) => scanEntry(root, hostId, entry, filter, signal, recordId)),
  );
  const groupsSettled = await Promise.allSettled(
    [...groups.values()].map((group) =>
      scanScopedBatch(root, hostId, group, filter, signal, recordId),
    ),
  );
  const results = [...immediateResults];
  for (const group of groupsSettled) {
    if (group.status === "rejected") throw group.reason;
    results.push(...group.value);
  }
  return results;
}

/** Full, bounded-memory scan. Callers discard their local aggregates if it rejects. */
/** 计数口径：文件形状的非记录只计 skipped，目录与链接再计 unreadable；暂存前缀的另记一笔残留（B13）。 */
function tallyScanOutcome(
  counts: { records: number; skipped: number; unreadable: number; stageResidue: number },
  outcome: ScanOutcome,
  visit: (record: Readonly<HostHookObservation>) => void,
): void {
  if (outcome === null) return;
  if (typeof outcome !== "symbol") {
    counts.records += 1;
    visit(outcome);
    return;
  }
  counts.skipped += 1;
  if (outcome === UNREADABLE || outcome === STAGE_RESIDUE_NODE) counts.unreadable += 1;
  if (outcome === STAGE_RESIDUE_FILE || outcome === STAGE_RESIDUE_NODE) counts.stageResidue += 1;
}

/**
 * 一批读多少条：同一个目录里的一批共用一次目录核对（读前读后各一次），批越大核对越少。记录写在日目录下
 * 之后一个目录里有上百条，8 条一批时目录核对占了剩下路径核对的两成（1.4.3，open-items B15）。
 */
const SCAN_BATCH_ENTRIES = 32;

async function scanObservations(
  root: RootedDirectory,
  hostIdValue: WakeflowHostId,
  filter: Readonly<HostHookObservationFilter>,
  visit: (record: Readonly<HostHookObservation>) => void,
  options: Readonly<ReadHostHookObservationsOptions> = {},
  onListed: (() => Promise<void>) | null = null,
  recordId?: string,
): Promise<Readonly<HostHookObservationScan>> {
  const hostId = parseWakeflowHostId(hostIdValue);
  const counts = { records: 0, skipped: 0, unreadable: 0, stageResidue: 0 };
  let observed = false;
  const signal = options.signal === undefined ? {} : { signal: options.signal };
  const pending: Readonly<StableDirectoryEntry>[] = [];
  const flush = async (): Promise<void> => {
    const settled = await scanEntryBatch(root, hostId, pending.splice(0), filter, signal, recordId);
    for (const result of settled) {
      if (result.status === "rejected") throw result.reason;
      tallyScanOutcome(counts, result.value, visit);
    }
  };
  try {
    await visitHostHookDirectory(
      root,
      hostId,
      async (entry) => {
        if (!observed) {
          observed = true;
          if (onListed !== null) await onListed();
        }
        pending.push(entry);
        if (pending.length >= SCAN_BATCH_ENTRIES) await flush();
      },
      {
        ...signal,
        ...(filter.since === undefined
          ? {}
          : { sinceDay: compactInstant(filter.since).slice(0, 8) }),
        ...(recordId === undefined ? {} : { recordId }),
      },
    );
    await flush();
  } catch (error: unknown) {
    if (error instanceof RootedDirectoryError) failIo("observation-scope", "$observations", error);
    if (error instanceof StableDirectoryReadError)
      failIo("observation-listing", "$observations", error);
    throw error;
  }
  return Object.freeze({ ...counts });
}

/** Complete streaming scan; a callback only builds disposable local aggregates. */
export async function scanHostHookObservations(
  root: RootedDirectory,
  hostId: WakeflowHostId,
  filter: Readonly<HostHookObservationFilter>,
  visit: (record: Readonly<HostHookObservation>) => void,
  options: Readonly<ReadHostHookObservationsOptions> = {},
): Promise<Readonly<HostHookObservationScan>> {
  return scanObservations(root, hostId, filter, visit, options);
}

async function readObservations(
  root: RootedDirectory,
  hostIdValue: WakeflowHostId,
  filter: Readonly<HostHookObservationFilter>,
  options: Readonly<ReadHostHookObservationsOptions>,
  onListed: (() => Promise<void>) | null,
): Promise<Readonly<HostHookObservationInventory>> {
  const limit = readLimit(filter);
  const records: Readonly<HostHookObservation>[] = [];
  const compare = (a: Readonly<HostHookObservation>, b: Readonly<HostHookObservation>): number =>
    hostHookObservationFileName(a).localeCompare(hostHookObservationFileName(b));
  const scan = await scanObservations(
    root,
    hostIdValue,
    filter,
    (record) => {
      if (
        records.length === limit &&
        compare(record, records[records.length - 1] as Readonly<HostHookObservation>) >= 0
      )
        return;
      let low = 0;
      let high = records.length;
      while (low < high) {
        const middle = (low + high) >>> 1;
        if (compare(records[middle] as Readonly<HostHookObservation>, record) < 0) low = middle + 1;
        else high = middle;
      }
      records.splice(low, 0, record);
      if (records.length > limit) records.pop();
    },
    options,
    onListed,
  );
  return Object.freeze({
    records: Object.freeze(records),
    skipped: scan.skipped,
    unreadable: scan.unreadable,
    stageResidue: scan.stageResidue,
    complete: scan.records <= limit,
  });
}

// ---- 暂存前缀的残留（open-items B13） -------------------------------------------------------

/** hook 目录里一个占着暂存前缀、却不是本写入器会留下的暂存的条目。 */
export interface HostHookStageResidueEntry {
  readonly resourcePath: PortableResourcePath;
  readonly node: Readonly<StableDirectoryEntry["node"]>;
  /**
   * 能不能由 reconcile 退役：名字畸形的普通文件可以（没有哪个写入器会写出这样的名字）；名字合法但形状不对的
   * 暂存（replace、别的模式）只在所有者确实不在时可以；目录与链接从不由 Wakeflow 删除。
   */
  readonly retirable: boolean;
}

function stageResidueOf(entry: Readonly<StableDirectoryEntry>): boolean | null {
  if (!hasDurableAtomicFileStagePrefix(entry.name) || hostHookStageAddress(entry) !== null) {
    return null;
  }
  if (entry.node.kind !== "file") return false;
  try {
    const address = parseDurableAtomicFileStageFileName(entry.name);
    return readDurableAtomicFileStageOwnerState(address, entry.node) === "inactive";
  } catch (error: unknown) {
    if (error instanceof DurableAtomicFileStageAddressError) return true;
    throw error;
  }
}

/** 列出一个宿主 hook 目录里暂存前缀的残留（按路径排序，至多 `maximum` 条）；只读。 */
export async function listHostHookStageResidue(
  root: RootedDirectory,
  hostIdValue: WakeflowHostId,
  options: Readonly<ReadHostHookObservationsOptions & { readonly maximum?: number }> = {},
): Promise<readonly Readonly<HostHookStageResidueEntry>[]> {
  const hostId = parseWakeflowHostId(hostIdValue);
  const maximum = options.maximum ?? 256;
  const entries: Readonly<HostHookStageResidueEntry>[] = [];
  try {
    await visitHostHookDirectory(
      root,
      hostId,
      async (entry) => {
        const retirable = stageResidueOf(entry);
        if (retirable === null || entries.length >= maximum) return;
        entries.push(
          Object.freeze({ resourcePath: entry.resourcePath, node: entry.node, retirable }),
        );
      },
      options.signal === undefined ? {} : { signal: options.signal },
    );
  } catch (error: unknown) {
    if (error instanceof RootedDirectoryError) failIo("observation-scope", "$observations", error);
    if (error instanceof StableDirectoryReadError)
      failIo("observation-listing", "$observations", error);
    throw error;
  }
  return Object.freeze(
    entries.sort((left, right) => left.resourcePath.localeCompare(right.resourcePath)),
  );
}

/**
 * 退役列出的残留里可退役的那些：按列出时的节点精确删除，节点已经变了或不在了的跳过（下一次列举再看）。
 * 返回实际删除的条数。
 */
export async function retireHostHookStageResidue(
  root: RootedDirectory,
  entries: readonly Readonly<HostHookStageResidueEntry>[],
  options: Readonly<ReadHostHookObservationsOptions> = {},
): Promise<number> {
  let retired = 0;
  for (const entry of entries) {
    if (!entry.retirable) continue;
    try {
      await unlinkRegularFileExactly(root, entry.resourcePath, {
        expectedNode: entry.node,
        durability: "none",
        ...(options.signal === undefined ? {} : { signal: options.signal }),
      });
      retired += 1;
    } catch (error: unknown) {
      if (error instanceof OperationAbortedError) throw error;
    }
  }
  return retired;
}

/** 有界读取一个宿主的记录；无法读入的条目只计数，不让证据通道整体失败。 */
export async function readHostHookObservations(
  root: RootedDirectory,
  hostIdValue: WakeflowHostId,
  filter: Readonly<HostHookObservationFilter> = {},
  options: Readonly<ReadHostHookObservationsOptions> = {},
): Promise<Readonly<HostHookObservationInventory>> {
  return readObservations(root, hostIdValue, filter, options, null);
}

/**
 * 与 `readHostHookObservations` 走同一条读取路径，只是在第一页候选即将读取之前调用一次
 * `onListed`：内核测试用它确定性地复现"观察期间被修剪"的并发（§13.97 D7c）。观察点留在这个单独
 * 命名的导出里，`readHostHookObservations` 的选项因此保持 §13.97 定下的形状，生产调用方既传不进
 * 回调，也不会顺手把带回调的选项对象透传下去。
 */
export async function readHostHookObservationsInterleaved(
  root: RootedDirectory,
  hostIdValue: WakeflowHostId,
  filter: Readonly<HostHookObservationFilter>,
  onListed: () => Promise<void>,
  options: Readonly<ReadHostHookObservationsOptions> = {},
): Promise<Readonly<HostHookObservationInventory>> {
  return readObservations(root, hostIdValue, filter, options, onListed);
}

export interface HostHookObservationRecordRead {
  readonly record: Readonly<HostHookObservation>;
  /** 记录文件字节的摘要：受管证据以它引用记录，不复制记录本身。 */
  readonly digest: Sha256Digest;
  readonly byteCount: number;
}

/** 按记录标识读取一个宿主的一条记录；目录或记录不存在、内容不可用都返回 `null`。 */
export async function readHostHookObservationRecord(
  root: RootedDirectory,
  hostIdValue: WakeflowHostId,
  recordId: string,
  options: { readonly signal?: AbortSignal } = {},
): Promise<Readonly<HostHookObservationRecordRead> | null> {
  const hostId = parseWakeflowHostId(hostIdValue);
  const signal = options.signal === undefined ? {} : { signal: options.signal };
  let found: Readonly<HostHookObservation> | null = null;
  await scanObservations(
    root,
    hostId,
    {},
    (record) => {
      found = record;
    },
    signal,
    null,
    recordId,
  );
  if (found === null) return null;
  const record: Readonly<HostHookObservation> = found;
  for (const ref of recordRefs(record)) {
    try {
      const read = await readDeterministicJsonFileOrNull(root, ref, {
        maximumBytes: RECORD_MAXIMUM_BYTES,
        ...signal,
      });
      if (read === null) continue;
      const parsed = parseHostHookObservation(parseDeterministicJsonDocument(read.text, "$record"));
      if (parsed.recordId !== recordId || parsed.hostId !== hostId) return null;
      return Object.freeze({
        record: parsed,
        digest: read.digest,
        byteCount: Number(read.byteCount),
      });
    } catch (error: unknown) {
      if (error instanceof OperationAbortedError) throw error;
      return null;
    }
  }
  return null;
}
