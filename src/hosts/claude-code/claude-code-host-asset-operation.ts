import {
  parseSha256Digest,
  type Sha256Digest,
  Sha256Error,
} from "../../foundation/crypto/sha256.js";
import { PassiveOwnDataError, parsePlainRecord } from "../../foundation/data/passive-own-data.js";
import { type Fail, failWith, ModuleError } from "../../foundation/error/module-error.js";
import {
  createFileAtomically,
  replaceFileAtomically,
} from "../../foundation/filesystem/durable-atomic-file-write.js";
import { DurableAtomicFileWriteError } from "../../foundation/filesystem/durable-atomic-file-write-contract.js";
import {
  DurableDirectoryMaterializationError,
  materializeDirectoryPath,
} from "../../foundation/filesystem/durable-directory-materialization.js";
import type { RootedDirectory } from "../../foundation/filesystem/rooted-directory.js";
import {
  readStableFileOrNull,
  StableFileReadError,
  type StableFileSource,
} from "../../foundation/filesystem/stable-file-read.js";
import { parseByteCount } from "../../foundation/numeric/byte-count.js";
import { encodeUtf8 } from "../../foundation/text/utf8.js";
import type { WakeflowHostMaintenanceOperationInput } from "../../workspace/maintenance/wakeflow-host-maintenance-contribution.js";
import { signalOptions } from "../../foundation/node/abort-signal.js";
import {
  CLAUDE_CODE_DESKTOP_ASSET_CONTENT,
  CLAUDE_CODE_DESKTOP_ASSET_DIGEST,
  CLAUDE_CODE_DESKTOP_ASSET_FILE_NAME,
  CLAUDE_CODE_DESKTOP_ASSET_REF,
} from "./claude-code-desktop-asset.js";
import {
  CLAUDE_CODE_ASSETS_DIRECTORY_REF,
  type ClaudeCodePublishedAsset,
} from "./claude-code-helper-asset-template.js";
import {
  CLAUDE_CODE_STATUSLINE_ASSET_CONTENT,
  CLAUDE_CODE_STATUSLINE_ASSET_DIGEST,
  CLAUDE_CODE_STATUSLINE_ASSET_FILE_NAME,
  CLAUDE_CODE_STATUSLINE_ASSET_REF,
} from "./claude-code-statusline-asset.js";
import {
  CLAUDE_CODE_TMUX_ASSET_CONTENT,
  CLAUDE_CODE_TMUX_ASSET_DIGEST,
  CLAUDE_CODE_TMUX_ASSET_FILE_NAME,
  CLAUDE_CODE_TMUX_ASSET_REF,
} from "./claude-code-tmux-asset.js";

/**
 * Wakeflow Host / Claude Code：宿主资产的维护操作（gate-log §13.94 D6 的状态栏资产机制，
 * §13.117 D4 推广到 tmux 助手，ADR-0025 D4 加桌面助手）。
 *
 * 一份资产就是 Wakeflow 私有运行时目录 `operations/assets`（0700）里的一个精确字节文件（0600）。
 * 计划只读：字节与模式等于期望即无操作；缺失或不同即一条操作。执行是单文件 CAS：缺失创建、
 * 不同替换；affected 恢复接受目标已提交。计划与执行只看描述符，不认识任何一份具体资产；三份资产
 * 是谁、各自的操作身份是什么，只写在末尾的资产表里。
 */

/**
 * 一份资产的维护描述：资产本身加它的操作标识、种类、owner、目标键，以及资产读不出（目录、符号链接、
 * 超过 256 KiB、权限不足）时宿主贡献报出的 blocker。
 */
export interface ClaudeCodeHostAssetDescriptor extends ClaudeCodePublishedAsset {
  readonly operationId: string;
  readonly operationKind: string;
  readonly ownerId: string;
  readonly targetKey: string;
  readonly blocker: string;
}

interface ClaudeCodeHostAssetOperationPayload {
  readonly fileName: string;
  readonly digest: Sha256Digest;
}

export interface ExecuteClaudeCodeHostAssetOperationRequest {
  readonly operation: unknown;
  readonly recoveringAffectedOperation: boolean;
  readonly signal?: AbortSignal;
}

export interface ClaudeCodeHostAssetOperationResult {
  readonly operationId: string;
  readonly disposition: "current" | "created" | "updated";
  readonly targetDigest: Sha256Digest;
}

export type ClaudeCodeHostAssetOperationErrorReason =
  | "operation"
  | "read"
  | "source-stale"
  | "write";

/** 宿主资产操作失败的稳定、脱敏错误。 */
export class ClaudeCodeHostAssetOperationError extends ModuleError<ClaudeCodeHostAssetOperationErrorReason> {
  static override readonly code = "wakeflow-claude-code-host-asset-operation";
}

const fail: Fail<ClaudeCodeHostAssetOperationErrorReason> = failWith(
  ClaudeCodeHostAssetOperationError,
);

const ASSET_MAXIMUM_BYTES = parseByteCount(256 * 1024, "$asset.maximumBytes");
const ASSET_MODE = 0o600;
const DIRECTORY_MODE = 0o700;

/** 当前资产的稳定来源；缺失为 null。 */
async function currentAsset(
  root: RootedDirectory,
  asset: Readonly<ClaudeCodeHostAssetDescriptor>,
  signal: AbortSignal | undefined,
): Promise<Readonly<StableFileSource> | null> {
  try {
    const read = await readStableFileOrNull(root, asset.ref, {
      maximumBytes: ASSET_MAXIMUM_BYTES,
      ...signalOptions(signal),
    });
    if (read === null) return null;
    return Object.freeze({
      resourcePath: read.resourcePath,
      node: read.node,
      byteCount: read.byteCount,
      digest: read.digest,
    });
  } catch (error: unknown) {
    if (error instanceof StableFileReadError) fail("read", "$asset", error);
    throw error;
  }
}

/** 零写计划：字节已是期望即 null，否则一条操作（sourceDigest 是当前字节摘要或 null）。 */
export async function planClaudeCodeHostAssetOperation(
  root: RootedDirectory,
  asset: Readonly<ClaudeCodeHostAssetDescriptor>,
  { signal }: { readonly signal?: AbortSignal } = {},
): Promise<WakeflowHostMaintenanceOperationInput | null> {
  const current = await currentAsset(root, asset, signal);
  if (
    current !== null &&
    current.digest === asset.digest &&
    current.node.permissionBits === ASSET_MODE
  ) {
    return null;
  }
  return Object.freeze({
    operationId: asset.operationId,
    operationKind: asset.operationKind,
    ownerId: asset.ownerId,
    targetKey: asset.targetKey,
    sourceDigest: current?.digest ?? null,
    targetDigest: asset.digest,
    payload: {
      fileName: asset.fileName,
      digest: asset.digest,
    },
  });
}

function parsePayload(
  value: unknown,
  asset: Readonly<ClaudeCodeHostAssetDescriptor>,
): Readonly<ClaudeCodeHostAssetOperationPayload> {
  let record: Readonly<Record<string, unknown>>;
  try {
    record = parsePlainRecord(value, "$operation");
  } catch (error: unknown) {
    if (error instanceof PassiveOwnDataError) fail("operation", error.path, error);
    throw error;
  }
  let digest: Sha256Digest;
  try {
    digest = parseSha256Digest(record.digest, "$operation.digest");
  } catch (error: unknown) {
    if (error instanceof Sha256Error) fail("operation", "$operation.digest", error);
    throw error;
  }
  if (
    Object.keys(record).sort().join(" ") !== "digest fileName" ||
    record.fileName !== asset.fileName ||
    digest !== asset.digest
  ) {
    fail("operation", "$operation");
  }
  return Object.freeze({ fileName: asset.fileName, digest });
}

async function ensureAssetsDirectory(
  root: RootedDirectory,
  signal: AbortSignal | undefined,
): Promise<void> {
  try {
    await materializeDirectoryPath(root, CLAUDE_CODE_ASSETS_DIRECTORY_REF, {
      mode: DIRECTORY_MODE,
      ...signalOptions(signal),
    });
  } catch (error: unknown) {
    if (error instanceof DurableDirectoryMaterializationError) {
      fail("write", "$asset.directory", error);
    }
    throw error;
  }
}

/** 执行：缺失创建、不同 CAS 替换；已是期望字节即 current（恢复与普通执行同一判定）。 */
export async function executeClaudeCodeHostAssetOperation(
  root: RootedDirectory,
  asset: Readonly<ClaudeCodeHostAssetDescriptor>,
  request: Readonly<ExecuteClaudeCodeHostAssetOperationRequest>,
): Promise<Readonly<ClaudeCodeHostAssetOperationResult>> {
  const payload = parsePayload(request.operation, asset);
  const current = await currentAsset(root, asset, request.signal);
  if (
    current !== null &&
    current.digest === payload.digest &&
    current.node.permissionBits === ASSET_MODE
  ) {
    return Object.freeze({
      operationId: asset.operationId,
      disposition: "current" as const,
      targetDigest: payload.digest,
    });
  }
  const bytes = encodeUtf8(asset.content, "$asset");
  try {
    if (current === null) {
      await ensureAssetsDirectory(root, request.signal);
      await createFileAtomically(root, asset.ref, bytes, {
        mode: ASSET_MODE,
        ...signalOptions(request.signal),
      });
      return Object.freeze({
        operationId: asset.operationId,
        disposition: "created" as const,
        targetDigest: payload.digest,
      });
    }
    await replaceFileAtomically(root, asset.ref, bytes, {
      mode: ASSET_MODE,
      expected: current,
      ...signalOptions(request.signal),
    });
  } catch (error: unknown) {
    if (error instanceof DurableAtomicFileWriteError) {
      if (error.reason === "expectation-changed" || error.reason === "target-exists") {
        fail("source-stale", "$asset", error);
      }
      fail("write", "$asset", error);
    }
    throw error;
  }
  return Object.freeze({
    operationId: asset.operationId,
    disposition: "updated" as const,
    targetDigest: payload.digest,
  });
}

/**
 * 本宿主发布的三份资产：状态栏脚本（只有 tmux 传输发布，它在本地设置里的 statusLine 条目是另一条操作，见
 * claude-code-statusline-settings-operation.ts）、tmux 助手与桌面助手（各属一种窗口传输，维护按选出的
 * profile 发布其一）。维护 capability 按这张表计划与分派，宿主值按它给出每种传输已发布资产的期望。状态栏
 * 资产的操作标识按字典序排在每一条 `claude-portable-settings:*` 之后（先写 settings，再装资产），tmux 助手
 * 排在状态栏资产与本地设置条目之后；资产之间互不依赖。
 */
export const CLAUDE_CODE_HOST_ASSETS = Object.freeze({
  statusline: Object.freeze({
    fileName: CLAUDE_CODE_STATUSLINE_ASSET_FILE_NAME,
    ref: CLAUDE_CODE_STATUSLINE_ASSET_REF,
    content: CLAUDE_CODE_STATUSLINE_ASSET_CONTENT,
    digest: CLAUDE_CODE_STATUSLINE_ASSET_DIGEST,
    operationId: "claude-statusline-asset:install",
    operationKind: "statusline-asset",
    ownerId: "claude-code-statusline-asset",
    targetKey: "asset:claude-code:statusline",
    blocker: "claude-statusline-asset-unreadable",
  }),
  tmux: Object.freeze({
    fileName: CLAUDE_CODE_TMUX_ASSET_FILE_NAME,
    ref: CLAUDE_CODE_TMUX_ASSET_REF,
    content: CLAUDE_CODE_TMUX_ASSET_CONTENT,
    digest: CLAUDE_CODE_TMUX_ASSET_DIGEST,
    operationId: "claude-tmux-asset:install",
    operationKind: "tmux-asset",
    ownerId: "claude-code-tmux-asset",
    targetKey: "asset:claude-code:tmux",
    blocker: "claude-tmux-asset-unreadable",
  }),
  desktop: Object.freeze({
    fileName: CLAUDE_CODE_DESKTOP_ASSET_FILE_NAME,
    ref: CLAUDE_CODE_DESKTOP_ASSET_REF,
    content: CLAUDE_CODE_DESKTOP_ASSET_CONTENT,
    digest: CLAUDE_CODE_DESKTOP_ASSET_DIGEST,
    operationId: "claude-desktop-asset:install",
    operationKind: "desktop-asset",
    ownerId: "claude-code-desktop-asset",
    targetKey: "asset:claude-code:desktop",
    blocker: "claude-desktop-asset-unreadable",
  }),
} satisfies Readonly<Record<string, Readonly<ClaudeCodeHostAssetDescriptor>>>);
