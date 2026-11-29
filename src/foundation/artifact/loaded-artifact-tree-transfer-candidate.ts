import { type Fail, failWith, ModuleError } from "../error/module-error.js";
import {
  type DirectoryTreeCandidateResult,
  DurableDirectoryTreeCandidateError,
  joinDirectoryTreeCandidatePath,
} from "../filesystem/directory-tree-candidate-plan.js";
import {
  createDirectoryAtomically,
  DurableDirectoryMaterializationError,
} from "../filesystem/durable-directory-materialization.js";
import {
  inspectDirectoryTreeCandidate,
  inspectDirectoryTreeCandidateProgress,
} from "../filesystem/directory-tree-candidate-inspection.js";
import {
  copyFileToCandidateDurably,
  DurableFileCopyCandidateError,
} from "../filesystem/durable-file-copy-candidate.js";
import type { PortableResourcePath } from "../filesystem/portable-resource-path.js";
import type { RootedDirectory } from "../filesystem/rooted-directory.js";
import {
  inspectLoadedArtifactTree,
  type LoadedArtifactTreeIdentity,
  LoadedArtifactTreeIdentityError,
} from "./loaded-artifact-tree-identity.js";
import type { LoadedArtifactTreeTransferPlan } from "./loaded-artifact-tree-transfer-plan.js";
import { throwIfAborted } from "../node/abort-signal.js";

/**
 * Wakeflow Foundation / Artifact：Loaded Artifact Tree 的目标根内候选物化。
 *
 * 本 owner 先重新观察完整来源树并绑定 transfer plan 的 artifact digest，再在目标
 * `RootedDirectory` 内创建或验证 candidate 根。已有目录和文件必须是计划的安全精确子集；
 * 缺失目录逐级持久物化，缺失文件逐项调用跨根 streaming copy。最后使用同一
 * `DirectoryTreeCandidatePlan` 证明整树闭合，并再次观察来源树以确认复制期间未漂移。
 *
 * 中途失败会保留已经完成且可由同一计划证明的 candidate 前缀，供精确重试；本模块不
 * 发布最终路径、不删除来源、不清理未知节点，也不把 candidate 视为权威事实。
 */

interface LoadedArtifactTreeTransferCandidateOptions {
  readonly signal?: AbortSignal;
}

interface LoadedArtifactTreeTransferCandidateResult {
  readonly plan: Readonly<LoadedArtifactTreeTransferPlan>;
  readonly sourceIdentity: Readonly<LoadedArtifactTreeIdentity>;
  readonly candidate: Readonly<DirectoryTreeCandidateResult>;
  readonly copiedFiles: readonly PortableResourcePath[];
}

export type LoadedArtifactTreeTransferCandidateErrorReason =
  | "input"
  | "capacity"
  | "source-root-scope"
  | "source-changed"
  | "destination-root-scope"
  | "candidate-conflict"
  | "copy-failure"
  | "operation-failure";

/** Loaded Artifact Tree candidate 物化失败的稳定、脱敏错误。 */
export class LoadedArtifactTreeTransferCandidateError extends ModuleError<LoadedArtifactTreeTransferCandidateErrorReason> {
  static override readonly code = "wakeflow-loaded-artifact-tree-transfer-candidate";
}

const fail: Fail<LoadedArtifactTreeTransferCandidateErrorReason> = failWith(
  LoadedArtifactTreeTransferCandidateError,
);

function mapSourceError(error: LoadedArtifactTreeIdentityError): never {
  if (error.reason === "root-scope") fail("source-root-scope", "$sourceRoot", error);
  if (
    error.reason === "entry-limit" ||
    error.reason === "depth-limit" ||
    error.reason === "file-count" ||
    error.reason === "file-bytes" ||
    error.reason === "total-bytes" ||
    error.reason === "ref-bytes"
  ) {
    fail("capacity", "$source", error);
  }
  if (error.reason === "input") fail("input", error.path, error);
  fail("source-changed", "$source", error);
}

async function inspectSource(
  root: RootedDirectory,
  plan: Readonly<LoadedArtifactTreeTransferPlan>,
  signal: AbortSignal | undefined,
): Promise<Readonly<LoadedArtifactTreeIdentity>> {
  let identity: Readonly<LoadedArtifactTreeIdentity>;
  try {
    identity = await inspectLoadedArtifactTree(root, signal === undefined ? undefined : { signal });
  } catch (error: unknown) {
    if (error instanceof LoadedArtifactTreeIdentityError) mapSourceError(error);
    throw error;
  }
  if (identity.artifactDigest !== plan.artifactDigest) {
    fail("source-changed", "$source");
  }
  return identity;
}

function mapDirectoryError(
  error: DurableDirectoryMaterializationError,
  allowExistingRoot: boolean,
): "existing" | never {
  if (allowExistingRoot && error.reason === "target-exists") return "existing";
  if (error.reason === "root-scope" || error.reason === "parent-changed") {
    fail("destination-root-scope", "$destinationRoot", error);
  }
  if (
    error.reason === "target-symlink" ||
    error.reason === "target-not-directory" ||
    error.reason === "parent-symlink" ||
    error.reason === "parent-not-directory" ||
    error.reason === "target-exists"
  ) {
    fail("candidate-conflict", "$candidate", error);
  }
  fail("operation-failure", "$candidate", error);
}

async function ensureCandidateRoot(
  root: RootedDirectory,
  plan: Readonly<LoadedArtifactTreeTransferPlan>,
  signal: AbortSignal | undefined,
): Promise<void> {
  try {
    await createDirectoryAtomically(root, plan.candidateRootPath, {
      mode: plan.directoryPlan.directoryMode,
      ...(signal === undefined ? {} : { signal }),
    });
  } catch (error: unknown) {
    if (error instanceof DurableDirectoryMaterializationError) {
      if (mapDirectoryError(error, true) === "existing") return;
    }
    throw error;
  }
}

function mapCandidateInspectionError(error: DurableDirectoryTreeCandidateError): never {
  if (error.reason === "input") fail("input", error.path, error);
  if (error.reason === "capacity") fail("capacity", "$candidate", error);
  if (error.reason === "tree-conflict" || error.reason === "source-changed") {
    fail("candidate-conflict", "$candidate", error);
  }
  fail("operation-failure", "$candidate", error);
}

async function inspectProgress(
  root: RootedDirectory,
  plan: Readonly<LoadedArtifactTreeTransferPlan>,
  signal: AbortSignal | undefined,
) {
  try {
    return await inspectDirectoryTreeCandidateProgress(
      root,
      plan.candidateRootPath,
      plan.directoryPlan,
      signal === undefined ? undefined : { signal },
    );
  } catch (error: unknown) {
    if (error instanceof DurableDirectoryTreeCandidateError) {
      mapCandidateInspectionError(error);
    }
    throw error;
  }
}

async function materializeMissingDirectories(
  root: RootedDirectory,
  plan: Readonly<LoadedArtifactTreeTransferPlan>,
  missingDirectories: readonly PortableResourcePath[],
  signal: AbortSignal | undefined,
): Promise<void> {
  for (const directory of missingDirectories) {
    throwIfAborted(signal);
    try {
      await createDirectoryAtomically(
        root,
        joinDirectoryTreeCandidatePath(plan.candidateRootPath, directory),
        {
          mode: plan.directoryPlan.directoryMode,
          ...(signal === undefined ? {} : { signal }),
        },
      );
    } catch (error: unknown) {
      if (error instanceof DurableDirectoryMaterializationError) {
        mapDirectoryError(error, false);
      }
      throw error;
    }
  }
}

function mapCopyError(error: DurableFileCopyCandidateError): never {
  if (error.reason === "input") fail("input", error.path, error);
  if (error.reason === "capacity") fail("capacity", "$source", error);
  if (error.reason === "source-root-scope") {
    fail("source-root-scope", "$sourceRoot", error);
  }
  if (
    error.reason === "source-not-found" ||
    error.reason === "source-symlink" ||
    error.reason === "source-not-file" ||
    error.reason === "source-changed" ||
    error.reason === "source-mismatch"
  ) {
    fail("source-changed", "$source", error);
  }
  if (error.reason === "destination-root-scope") {
    fail("destination-root-scope", "$destinationRoot", error);
  }
  if (
    error.reason === "destination-parent" ||
    error.reason === "target-exists" ||
    error.reason === "candidate-changed" ||
    error.reason === "cleanup-failure"
  ) {
    fail("candidate-conflict", "$candidate", error);
  }
  fail("copy-failure", "$candidate", error);
}

async function copyMissingFiles(
  sourceRoot: RootedDirectory,
  destinationRoot: RootedDirectory,
  plan: Readonly<LoadedArtifactTreeTransferPlan>,
  missingFiles: readonly PortableResourcePath[],
  signal: AbortSignal | undefined,
): Promise<readonly PortableResourcePath[]> {
  const missing = new Set(missingFiles);
  const copied: PortableResourcePath[] = [];
  for (const [index, plannedFile] of plan.directoryPlan.files.entries()) {
    if (!missing.has(plannedFile.path)) continue;
    const copy = plan.copies[index];
    if (copy === undefined || copy.sourceResourcePath !== plannedFile.path) {
      fail("input", "$plan");
    }
    try {
      await copyFileToCandidateDurably(
        sourceRoot,
        destinationRoot,
        copy.sourceResourcePath,
        copy.candidateResourcePath,
        {
          byteCount: plannedFile.byteCount,
          digest: plannedFile.digest,
        },
        {
          maximumBytes: plannedFile.byteCount,
          mode: plannedFile.mode,
          ...(signal === undefined ? {} : { signal }),
        },
      );
    } catch (error: unknown) {
      if (error instanceof DurableFileCopyCandidateError) mapCopyError(error);
      throw error;
    }
    copied.push(plannedFile.path);
  }
  return Object.freeze(copied);
}

async function inspectCompleteCandidate(
  root: RootedDirectory,
  plan: Readonly<LoadedArtifactTreeTransferPlan>,
  signal: AbortSignal | undefined,
): Promise<Readonly<DirectoryTreeCandidateResult>> {
  try {
    return await inspectDirectoryTreeCandidate(
      root,
      plan.candidateRootPath,
      plan.directoryPlan,
      signal === undefined ? undefined : { signal },
    );
  } catch (error: unknown) {
    if (error instanceof DurableDirectoryTreeCandidateError) {
      mapCandidateInspectionError(error);
    }
    throw error;
  }
}

/** 创建或精确补齐一棵 Loaded Artifact Tree candidate，并证明来源和候选均闭合。 */
export async function materializeLoadedArtifactTreeTransferCandidate(
  sourceRoot: RootedDirectory,
  destinationRoot: RootedDirectory,
  plan: Readonly<LoadedArtifactTreeTransferPlan>,
  options: LoadedArtifactTreeTransferCandidateOptions = {},
): Promise<Readonly<LoadedArtifactTreeTransferCandidateResult>> {
  // 计划由计划器编译（它在签发前自验一次），不再复验；来源树按计划的制品摘要重新观察。
  const { signal } = options;
  throwIfAborted(signal);
  await inspectSource(sourceRoot, plan, signal);
  await ensureCandidateRoot(destinationRoot, plan, signal);
  let progress = await inspectProgress(destinationRoot, plan, signal);
  await materializeMissingDirectories(destinationRoot, plan, progress.missingDirectories, signal);
  progress = await inspectProgress(destinationRoot, plan, signal);
  const copiedFiles = await copyMissingFiles(
    sourceRoot,
    destinationRoot,
    plan,
    progress.missingFiles,
    signal,
  );
  const candidate = await inspectCompleteCandidate(destinationRoot, plan, signal);
  const sourceIdentity = await inspectSource(sourceRoot, plan, signal);
  throwIfAborted(signal);
  return Object.freeze({
    plan,
    sourceIdentity,
    candidate,
    copiedFiles,
  });
}
