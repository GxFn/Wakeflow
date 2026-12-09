import type { Sha256Digest } from "../foundation/crypto/sha256.js";
import { DeterministicJsonDocumentError } from "../foundation/data/deterministic-json-document.js";
import { ModuleError } from "../foundation/error/module-error.js";
import { readDeterministicJsonFile } from "../foundation/filesystem/deterministic-json-file.js";
import type { FileNodeSnapshot } from "../foundation/filesystem/file-node-snapshot.js";
import {
  type PortableResourcePath,
  parsePortableResourcePath,
} from "../foundation/filesystem/portable-resource-path.js";
import {
  type RootedDirectory,
  RootedDirectoryError,
} from "../foundation/filesystem/rooted-directory.js";
import { StableFileReadError } from "../foundation/filesystem/stable-file-read.js";
import { StrictTextFileError } from "../foundation/filesystem/strict-text-file.js";
import { type ByteCount, parseByteCount } from "../foundation/numeric/byte-count.js";
import type { WakeflowDurableId } from "../contracts/identity/wakeflow-durable-id.js";
import { WAKEFLOW_CONFIG_SCHEMA_VERSION } from "../contracts/vocabulary/wakeflow-config-identity.js";
import type { WakeflowCallerWindow } from "../kernel/command-shell.js";
import { fail as failWakeflow } from "../kernel/error.js";
import {
  buildWakeflowConfigIndexes,
  computeWakeflowConfigDigest,
  parseWakeflowConfig,
  WakeflowConfigError,
  type WakeflowConfigIndexes,
  type WakeflowConfigModel,
} from "./wakeflow-config.js";
import { renderWakeflowConfig } from "./wakeflow-config-document.js";
import {
  validateWakeflowConfigRootPlacements,
  WakeflowConfigRootPlacementError,
  type WakeflowConfigRootPlacementReport,
} from "./wakeflow-config-root-placement.js";
import { OperationAbortedError, throwIfAborted } from "../foundation/node/abort-signal.js";

/**
 * Wakeflow Configuration：单次操作范围内的 配置权威快照。
 *
 * 本文件从调用方已经打开的 RootedDirectory 固定读取 `wakeflow.config.json`，绑定
 * 同一次稳定读取的节点、字节数和源摘要，再完成严格 UTF-8/JSON、公开 Schema、
 * 类型化引用、根目录位置和常用索引校验。源摘要证明文件表示字节，配置摘要证明
 * 规范化 JSON 语义；两者不能互相替代。
 *
 * 快照不缓存“当前 Workspace”，也不保证返回后文件继续不变。任何写入职责所有者
 * 必须在自己的互斥锁或比较并交换边界内重新加载，并核对源快照和配置摘要。
 */

export const WAKEFLOW_CONFIG_FILE_REF = parsePortableResourcePath("wakeflow.config.json");
/**
 * detach-workspace 的终态（ADR-0024）：`wakeflow.config.json` 原样改名到这里，字节、权限与摘要不变。
 * 它是有意留下的证据——status / verify 以它为只读来源报 detached；重新启用要用户显式移走它。
 */
export const WAKEFLOW_DETACHED_CONFIG_FILE_REF =
  parsePortableResourcePath("wakeflow.detached.json");
export const WAKEFLOW_CONFIG_MAXIMUM_BYTES = parseByteCount(1024 * 1024);
export const WAKEFLOW_CONFIG_AUTHORITY_FILE_MODE = 0o644;

export interface WakeflowConfigAuthoritySource {
  readonly resourcePath: PortableResourcePath;
  readonly node: Readonly<FileNodeSnapshot>;
  readonly byteCount: ByteCount;
  readonly digest: Sha256Digest;
}

/** 退役配置文件的只读记录：源事实、模型与配置摘要；不验证根放置（根可能已被用户清走）。 */
export interface WakeflowDetachedConfigRecord {
  readonly source: Readonly<WakeflowConfigAuthoritySource>;
  readonly model: WakeflowConfigModel;
  readonly configDigest: Sha256Digest;
}

export interface WakeflowConfigAuthoritySnapshot {
  readonly workspaceRoot: string;
  readonly source: Readonly<WakeflowConfigAuthoritySource>;
  readonly model: WakeflowConfigModel;
  readonly indexes: Readonly<WakeflowConfigIndexes>;
  readonly configDigest: Sha256Digest;
  readonly placements: Readonly<WakeflowConfigRootPlacementReport>;
  readonly ledgerRoot: string;
}

/**
 * 调用者自己的 pod：认出的 Controller、它的 pod 在这份配置里时为那个 pod；别的角色、认不出的调用者、认不出调用者的
 * 宿主与已不在这份配置里的 pod 为 null（照旧）。建 Demand 的缺省 pod、快速 Demand 的 pod 与 status 的头只问这一句，
 * 所以三处对同一个调用者、同一份配置答案相同。
 */
export function callerControllerPodId(
  snapshot: Readonly<Pick<WakeflowConfigAuthoritySnapshot, "indexes">>,
  caller: Readonly<WakeflowCallerWindow> | null | undefined,
): WakeflowDurableId<"pod"> | null {
  if (caller === null || caller === undefined || caller.role !== "controller") return null;
  return Object.hasOwn(snapshot.indexes.podById, caller.podId) ? caller.podId : null;
}

interface WakeflowConfigAuthoritySnapshotOptions {
  readonly signal?: AbortSignal;
}

export type WakeflowConfigAuthoritySnapshotErrorReason =
  | "input"
  | "root-scope"
  | "source"
  | "source-policy"
  | "source-changed"
  | "encoding"
  | "json"
  | "representation"
  | "config"
  | "config-version"
  | "placement"
  | "load-failure";

/** 配置权威快照失败时返回的稳定、脱敏错误。 */
export class WakeflowConfigAuthoritySnapshotError extends ModuleError<WakeflowConfigAuthoritySnapshotErrorReason> {
  static override readonly code = "wakeflow-config-authority-snapshot";
  /** `config-version` 时文件里写的 schemaVersion；其余原因为 null。 */
  readonly schemaVersion: number | null;

  constructor(
    reason: WakeflowConfigAuthoritySnapshotErrorReason,
    path: string,
    schemaVersion: number | null = null,
    options?: ErrorOptions,
  ) {
    super(reason, path, options);
    this.schemaVersion = schemaVersion;
  }
}

/**
 * 配置读不成时给公共工具的回答（open-items C7）。文件是 Wakeflow 的配置、只是版本不是本制品读的那一版：
 * `config-version-unsupported`，带文件里的版本与本制品读的版本——旧格式不迁移（ADR-0018），这个工作区要么用
 * 写它的那一版制品，要么保留着另起一个工作区。其余读不成的情况仍是 `config-authority`。
 */
export function failWakeflowConfigAuthority(
  error: Readonly<WakeflowConfigAuthoritySnapshotError>,
  path = "$request.root",
): never {
  if (error.reason === "config-version" && error.schemaVersion !== null) {
    failWakeflow("precondition-failed", "config-version-unsupported", "$config.schemaVersion", {
      cause: error,
      details: {
        found: String(error.schemaVersion),
        supported: String(WAKEFLOW_CONFIG_SCHEMA_VERSION),
      },
    });
  }
  failWakeflow("precondition-failed", "config-authority", path, { cause: error });
}

function fail(
  reason: WakeflowConfigAuthoritySnapshotErrorReason,
  path: string,
  cause?: unknown,
): never {
  throw new WakeflowConfigAuthoritySnapshotError(
    reason,
    path,
    null,
    cause === undefined ? undefined : { cause },
  );
}

function mapStableReadError(error: StableFileReadError): never {
  if (error.reason === "input") fail("input", error.path, error);
  if (error.reason === "root-scope") fail("root-scope", "$root", error);
  if (error.reason === "source-changed") fail("source-changed", "$source", error);
  fail("source", "$source", error);
}

function mapStrictTextError(error: StrictTextFileError): never {
  if (error.reason === "utf8" || error.reason === "bom") {
    fail("encoding", "$source", error);
  }
  fail("representation", "$source", error);
}

function mapDeterministicJsonError(error: DeterministicJsonDocumentError): never {
  if (error.reason === "json-syntax") fail("json", "$document", error);
  if (error.reason === "non-deterministic") {
    fail("representation", "$document", error);
  }
  fail("config", error.path, error);
}

async function readConfigSource(
  root: RootedDirectory,
  resourcePath: PortableResourcePath,
  signal: AbortSignal | undefined,
) {
  const options = {
    maximumBytes: WAKEFLOW_CONFIG_MAXIMUM_BYTES,
    ...(signal === undefined ? {} : { signal }),
  };
  try {
    return await readDeterministicJsonFile(root, resourcePath, options);
  } catch (error: unknown) {
    if (error instanceof StableFileReadError) mapStableReadError(error);
    if (error instanceof StrictTextFileError) mapStrictTextError(error);
    if (error instanceof DeterministicJsonDocumentError) {
      mapDeterministicJsonError(error);
    }
    throw error;
  }
}

/** 同 readConfigSource，但文件不在时返回 null 而不是 `source` 错误。 */
async function readConfigSourceOrNull(
  root: RootedDirectory,
  resourcePath: PortableResourcePath,
  signal: AbortSignal | undefined,
) {
  try {
    return await readConfigSource(root, resourcePath, signal);
  } catch (error: unknown) {
    if (
      error instanceof WakeflowConfigAuthoritySnapshotError &&
      error.reason === "source" &&
      !(await resourceExists(root, resourcePath))
    ) {
      return null;
    }
    throw error;
  }
}

async function resourceExists(
  root: RootedDirectory,
  resourcePath: PortableResourcePath,
): Promise<boolean> {
  try {
    return (await root.inspectResourceOrNull(resourcePath, "$source")) !== null;
  } catch (error: unknown) {
    if (error instanceof RootedDirectoryError) fail("root-scope", "$root", error);
    throw error;
  }
}

function assertSourcePolicy(node: Readonly<FileNodeSnapshot>): void {
  let currentUserId: bigint | null = null;
  if (typeof process.geteuid === "function") {
    try {
      currentUserId = BigInt(process.geteuid());
    } catch (error: unknown) {
      fail("source-policy", "$source", error);
    }
  }
  if (
    node.linkCount !== 1n ||
    node.permissionBits !== WAKEFLOW_CONFIG_AUTHORITY_FILE_MODE ||
    (currentUserId !== null && node.userId !== currentUserId)
  ) {
    fail("source-policy", "$source");
  }
}

function parseConfigModel(value: unknown): WakeflowConfigModel {
  try {
    return parseWakeflowConfig(value);
  } catch (error: unknown) {
    if (error instanceof WakeflowConfigError) {
      if (error.reason === "version") {
        throw new WakeflowConfigAuthoritySnapshotError(
          "config-version",
          error.path,
          error.schemaVersion,
          { cause: error },
        );
      }
      fail("config", error.path, error);
    }
    throw error;
  }
}

async function validatePlacements(
  root: RootedDirectory,
  model: WakeflowConfigModel,
): Promise<Readonly<WakeflowConfigRootPlacementReport>> {
  try {
    return await validateWakeflowConfigRootPlacements(root, model);
  } catch (error: unknown) {
    if (error instanceof WakeflowConfigRootPlacementError) {
      if (error.reason === "root-scope") fail("root-scope", "$root", error);
      fail("placement", error.path, error);
    }
    throw error;
  }
}

function requiredLedgerRoot(placements: Readonly<WakeflowConfigRootPlacementReport>): string {
  const ledger = placements.roots.find((entry) => entry.key === "ledger.root");
  if (ledger === undefined) fail("placement", "$placements");
  return ledger.absolutePath;
}

type ConfigSourceRead = NonNullable<Awaited<ReturnType<typeof readConfigSourceOrNull>>>;

/** 源字节到模型与摘要：节点政策、严格表示与配置文法三道准入，配置文件与退役文件相同。 */
function admitConfigRecord(read: ConfigSourceRead): Readonly<WakeflowDetachedConfigRecord> {
  assertSourcePolicy(read.node);
  const model = parseConfigModel(read.value);
  if (renderWakeflowConfig(model) !== read.text) {
    fail("representation", "$document");
  }
  return Object.freeze({
    source: Object.freeze({
      resourcePath: read.resourcePath,
      node: read.node,
      byteCount: read.byteCount,
      digest: read.digest,
    }),
    model,
    configDigest: computeWakeflowConfigDigest(model),
  });
}

async function loadSnapshot(
  root: RootedDirectory,
  signal: AbortSignal | undefined,
  resourcePath: PortableResourcePath,
): Promise<Readonly<WakeflowConfigAuthoritySnapshot>> {
  const record = admitConfigRecord(await readConfigSource(root, resourcePath, signal));
  const placements = await validatePlacements(root, record.model);
  return Object.freeze({
    workspaceRoot: root.absolutePath,
    source: record.source,
    model: record.model,
    indexes: buildWakeflowConfigIndexes(record.model),
    configDigest: record.configDigest,
    placements,
    ledgerRoot: requiredLedgerRoot(placements),
  });
}

function mapLoadFailure(error: unknown): never {
  if (
    error instanceof WakeflowConfigAuthoritySnapshotError ||
    error instanceof OperationAbortedError
  )
    throw error;
  throw new WakeflowConfigAuthoritySnapshotError("load-failure", "$snapshot", null, {
    cause: error,
  });
}

/** 从已经打开的 Workspace 根目录读取并构造完整的 配置权威快照。 */
export async function readWakeflowConfigAuthoritySnapshot(
  root: RootedDirectory,
  { signal }: WakeflowConfigAuthoritySnapshotOptions = {},
): Promise<Readonly<WakeflowConfigAuthoritySnapshot>> {
  try {
    throwIfAborted(signal);
    return await loadSnapshot(root, signal, WAKEFLOW_CONFIG_FILE_REF);
  } catch (error: unknown) {
    mapLoadFailure(error);
  }
}

/**
 * 以 `wakeflow.detached.json` 为只读来源构造完整快照（ADR-0024 终态）：status / verify 用它说
 * "这里曾是 Wakeflow 工作区"；文件不在即 `source`，与配置文件缺失同一准入。
 */
export async function readWakeflowDetachedConfigSnapshot(
  root: RootedDirectory,
  { signal }: WakeflowConfigAuthoritySnapshotOptions = {},
): Promise<Readonly<WakeflowConfigAuthoritySnapshot>> {
  try {
    throwIfAborted(signal);
    return await loadSnapshot(root, signal, WAKEFLOW_DETACHED_CONFIG_FILE_REF);
  } catch (error: unknown) {
    mapLoadFailure(error);
  }
}

/**
 * 读退役配置记录：不在即 null；在但读不出、不是当前用户的 0644 单链接文件或不是严格 Config 表示即抛。
 * 维护事务的终态核对与恢复用它——它不验证根放置，所以用户清走账本或支撑面之后仍能读出摘要。
 */
export async function readWakeflowDetachedConfigRecord(
  root: RootedDirectory,
  { signal }: WakeflowConfigAuthoritySnapshotOptions = {},
): Promise<Readonly<WakeflowDetachedConfigRecord> | null> {
  try {
    throwIfAborted(signal);
    const read = await readConfigSourceOrNull(root, WAKEFLOW_DETACHED_CONFIG_FILE_REF, signal);
    return read === null ? null : admitConfigRecord(read);
  } catch (error: unknown) {
    mapLoadFailure(error);
  }
}
