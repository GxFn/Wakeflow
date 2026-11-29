import type { WakeflowDurableId } from "../../contracts/identity/wakeflow-durable-id.js";
import { LOADED_ARTIFACT_TREE_IDENTITY_LIMITS } from "../../foundation/artifact/loaded-artifact-tree-identity.js";
import { computeCanonicalJsonSha256Digest } from "../../foundation/crypto/canonical-json-sha256.js";
import { computeSha256Digest, type Sha256Digest } from "../../foundation/crypto/sha256.js";
import { type Fail, failWith, ModuleError } from "../../foundation/error/module-error.js";
import {
  type DirectoryTreeCandidatePlan,
  type DirectoryTreeCandidatePlanFile,
  DurableDirectoryTreeCandidateError,
  planDirectoryTreeCandidateFromFileDescriptors,
} from "../../foundation/filesystem/directory-tree-candidate-plan.js";
import {
  type PortableResourcePath,
  parsePortableResourcePath,
} from "../../foundation/filesystem/portable-resource-path.js";
import { parseByteCount } from "../../foundation/numeric/byte-count.js";
import { encodeUtf8 } from "../../foundation/text/utf8.js";
import {
  type ManagedEvidenceManifest,
  renderManagedEvidenceManifest,
} from "./managed-evidence-manifest.js";
import {
  MANAGED_EVIDENCE_MANIFEST_FILE_NAME,
  MANAGED_EVIDENCE_PAYLOAD_DIRECTORY_NAME,
  managedEvidencePublicationStageRef,
  managedEvidenceRecordRootRef,
} from "./managed-evidence-resource-paths.js";

/**
 * Wakeflow Governance / Evidence：完整final record tree的纯清单计划。
 *
 * 计划把确定性`manifest.json`文档和Manifest已闭合的payload文件描述符组合为一份
 * Foundation `DirectoryTreeCandidatePlan`。payload executable bit映射为私有0700，
 * 其他文件为0600，全部目录为0700。计划不读取source、不携带payload字节、不创建
 * stage、不决定Event顺序，也不把tree digest解释为业务Manifest摘要。
 *
 * 物理owner必须先完成payload，再最后写入manifest文件；该写入顺序属于后续事务，
 * 不改变按路径排序的清单身份。
 */

export const MANAGED_EVIDENCE_RECORD_TREE_PLAN_KIND =
  "wakeflow-managed-evidence-record-tree-plan" as const;
export const MANAGED_EVIDENCE_RECORD_TREE_PLAN_VERSION = 1 as const;
export const MANAGED_EVIDENCE_RECORD_DIRECTORY_MODE = 0o700;
export const MANAGED_EVIDENCE_RECORD_FILE_MODE = 0o600;
export const MANAGED_EVIDENCE_RECORD_EXECUTABLE_FILE_MODE = 0o700;

export interface ManagedEvidenceRecordTreePlan {
  readonly artifactKind: typeof MANAGED_EVIDENCE_RECORD_TREE_PLAN_KIND;
  readonly schemaVersion: typeof MANAGED_EVIDENCE_RECORD_TREE_PLAN_VERSION;
  readonly evidenceId: WakeflowDurableId<"evidence">;
  readonly manifest: Readonly<ManagedEvidenceManifest>;
  readonly manifestDocumentDigest: Sha256Digest;
  readonly candidateRootPath: PortableResourcePath;
  readonly destinationRootPath: PortableResourcePath;
  readonly directoryPlan: Readonly<DirectoryTreeCandidatePlan>;
  readonly planDigest: Sha256Digest;
}

export type ManagedEvidenceRecordTreePlanErrorReason = "capacity" | "plan";

/** Managed Evidence record tree无法形成关闭计划时的稳定错误。 */
class ManagedEvidenceRecordTreePlanError extends ModuleError<ManagedEvidenceRecordTreePlanErrorReason> {
  static override readonly code = "wakeflow-managed-evidence-record-tree-plan";
}

const fail: Fail<ManagedEvidenceRecordTreePlanErrorReason> = failWith(
  ManagedEvidenceRecordTreePlanError,
);

interface ManagedEvidenceRecordTreePlanBasis {
  readonly artifactKind: typeof MANAGED_EVIDENCE_RECORD_TREE_PLAN_KIND;
  readonly schemaVersion: typeof MANAGED_EVIDENCE_RECORD_TREE_PLAN_VERSION;
  readonly evidenceId: WakeflowDurableId<"evidence">;
  readonly manifest: Readonly<ManagedEvidenceManifest>;
  readonly manifestDocumentDigest: Sha256Digest;
  readonly candidateRootPath: PortableResourcePath;
  readonly destinationRootPath: PortableResourcePath;
  readonly directoryPlan: Readonly<DirectoryTreeCandidatePlan>;
}

const RECORD_CAPACITY = Object.freeze({
  maximumDepth: LOADED_ARTIFACT_TREE_IDENTITY_LIMITS.maxDepth,
  maximumEntries: LOADED_ARTIFACT_TREE_IDENTITY_LIMITS.maxEntries,
  maximumFileBytes: LOADED_ARTIFACT_TREE_IDENTITY_LIMITS.maxFileBytes,
  maximumFiles: LOADED_ARTIFACT_TREE_IDENTITY_LIMITS.maxFiles,
  maximumTotalBytes: LOADED_ARTIFACT_TREE_IDENTITY_LIMITS.maxTotalBytes,
} as const);

function payloadPath(ref: PortableResourcePath): PortableResourcePath {
  return parsePortableResourcePath(`${MANAGED_EVIDENCE_PAYLOAD_DIRECTORY_NAME}/${ref}`);
}

function planFiles(
  manifest: Readonly<ManagedEvidenceManifest>,
  manifestDocument: Uint8Array,
): readonly Readonly<DirectoryTreeCandidatePlanFile>[] {
  return Object.freeze([
    Object.freeze({
      path: parsePortableResourcePath(MANAGED_EVIDENCE_MANIFEST_FILE_NAME),
      byteCount: parseByteCount(manifestDocument.byteLength, "$manifestDocument"),
      digest: computeSha256Digest(manifestDocument, "$manifestDocument"),
      mode: MANAGED_EVIDENCE_RECORD_FILE_MODE,
    }),
    ...manifest.payload.treeManifest.files.map((file) =>
      Object.freeze({
        path: payloadPath(file.ref),
        byteCount: file.bytes,
        digest: file.digest,
        mode: file.executable
          ? MANAGED_EVIDENCE_RECORD_EXECUTABLE_FILE_MODE
          : MANAGED_EVIDENCE_RECORD_FILE_MODE,
      }),
    ),
  ]);
}

function buildBasis(
  manifest: Readonly<ManagedEvidenceManifest>,
): Readonly<ManagedEvidenceRecordTreePlanBasis> {
  const manifestDocument = encodeUtf8(renderManagedEvidenceManifest(manifest), "$manifestDocument");
  let directoryPlan: Readonly<DirectoryTreeCandidatePlan>;
  try {
    directoryPlan = planDirectoryTreeCandidateFromFileDescriptors(
      planFiles(manifest, manifestDocument),
      {
        directoryMode: MANAGED_EVIDENCE_RECORD_DIRECTORY_MODE,
        ...RECORD_CAPACITY,
      },
    );
  } catch (error: unknown) {
    if (error instanceof DurableDirectoryTreeCandidateError) {
      if (error.reason === "capacity") fail("capacity", "$/manifest/payload", error);
      fail("plan", "$/manifest/payload", error);
    }
    throw error;
  }
  return Object.freeze({
    artifactKind: MANAGED_EVIDENCE_RECORD_TREE_PLAN_KIND,
    schemaVersion: MANAGED_EVIDENCE_RECORD_TREE_PLAN_VERSION,
    evidenceId: manifest.evidenceId,
    manifest,
    manifestDocumentDigest: computeSha256Digest(manifestDocument, "$manifestDocument"),
    candidateRootPath: managedEvidencePublicationStageRef(manifest.evidenceId),
    destinationRootPath: managedEvidenceRecordRootRef(manifest.evidenceId),
    directoryPlan,
  });
}

/**
 * 从完整Manifest编译一份零I/O、确定性的final record tree计划。Manifest 是带类型的值，目录计划由规划器
 * 在同一份容量上限下给出；计划直接由它们合成，不再把自己刚建出的计划重新解析一遍（open-items L27）。
 */
export function planManagedEvidenceRecordTree(
  manifest: Readonly<ManagedEvidenceManifest>,
): Readonly<ManagedEvidenceRecordTreePlan> {
  const basis = buildBasis(manifest);
  return Object.freeze({
    ...basis,
    planDigest: computeCanonicalJsonSha256Digest(basis, "$plan"),
  });
}
