import {
  parseWakeflowDurableIdOfKind,
  type WakeflowDurableId,
} from "../../contracts/identity/wakeflow-durable-id.js";
import { LOADED_ARTIFACT_TREE_IDENTITY_LIMITS } from "../../foundation/artifact/loaded-artifact-tree-identity.js";
import { computeCanonicalJsonSha256Digest } from "../../foundation/crypto/canonical-json-sha256.js";
import {
  computeSha256Digest,
  parseSha256Digest,
  type Sha256Digest,
} from "../../foundation/crypto/sha256.js";
import { parsePlainRecord } from "../../foundation/data/passive-own-data.js";
import { type Fail, failWith, ModuleError } from "../../foundation/error/module-error.js";
import {
  type DirectoryTreeCandidatePlan,
  type DirectoryTreeCandidatePlanFile,
  DurableDirectoryTreeCandidateError,
  parseDirectoryTreeCandidatePlan,
  planDirectoryTreeCandidateFromFileDescriptors,
} from "../../foundation/filesystem/durable-directory-tree-candidate.js";
import {
  type PortableResourcePath,
  parsePortableResourcePath,
} from "../../foundation/filesystem/portable-resource-path.js";
import { parseByteCount } from "../../foundation/numeric/byte-count.js";
import { encodeUtf8 } from "../../foundation/text/utf8.js";
import {
  type ManagedEvidenceManifest,
  parseManagedEvidenceManifest,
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

export type ManagedEvidenceRecordTreePlanErrorReason =
  | "input"
  | "identifier"
  | "manifest"
  | "capacity"
  | "path"
  | "plan";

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

const PLAN_FIELDS = Object.freeze([
  "artifactKind",
  "candidateRootPath",
  "destinationRootPath",
  "directoryPlan",
  "evidenceId",
  "manifest",
  "manifestDocumentDigest",
  "planDigest",
  "schemaVersion",
] as const);
const RECORD_CAPACITY = Object.freeze({
  maximumDepth: LOADED_ARTIFACT_TREE_IDENTITY_LIMITS.maxDepth,
  maximumEntries: LOADED_ARTIFACT_TREE_IDENTITY_LIMITS.maxEntries,
  maximumFileBytes: LOADED_ARTIFACT_TREE_IDENTITY_LIMITS.maxFileBytes,
  maximumFiles: LOADED_ARTIFACT_TREE_IDENTITY_LIMITS.maxFiles,
  maximumTotalBytes: LOADED_ARTIFACT_TREE_IDENTITY_LIMITS.maxTotalBytes,
} as const);

/**
 * 字段集合不对报本模块的 `input`；普通记录、Manifest、身份、路径与摘要的解析错误原样上抛，带着同一个
 * 位置——三个调用方（记录读取器、事务、证据出口）都把计划里的任何失败报成自己的一个原因。
 */
function exactRecord(value: unknown): Readonly<Record<string, unknown>> {
  const record = parsePlainRecord(value, "$plan");
  const actual = Object.keys(record).sort();
  const expected = [...PLAN_FIELDS].sort();
  if (actual.length !== expected.length || actual.some((key, index) => key !== expected[index])) {
    fail("input", "$plan");
  }
  return record;
}

function parseDirectoryPlan(value: unknown): Readonly<DirectoryTreeCandidatePlan> {
  try {
    return parseDirectoryTreeCandidatePlan(value, RECORD_CAPACITY);
  } catch (error: unknown) {
    if (error instanceof DurableDirectoryTreeCandidateError) {
      if (error.reason === "capacity") fail("capacity", "$/directoryPlan", error);
      fail("plan", "$/directoryPlan", error);
    }
    throw error;
  }
}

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

/** 严格重验Manifest文档、payload映射、stage/final路径和完整计划摘要。 */
export function parseManagedEvidenceRecordTreePlan(
  value: unknown,
): Readonly<ManagedEvidenceRecordTreePlan> {
  const record = exactRecord(value);
  if (
    record.artifactKind !== MANAGED_EVIDENCE_RECORD_TREE_PLAN_KIND ||
    record.schemaVersion !== MANAGED_EVIDENCE_RECORD_TREE_PLAN_VERSION
  ) {
    fail("input", "$plan");
  }
  const manifest = parseManagedEvidenceManifest(record.manifest);
  const evidenceId = parseWakeflowDurableIdOfKind(record.evidenceId, "evidence", "$/evidenceId");
  const manifestDocumentDigest = parseSha256Digest(
    record.manifestDocumentDigest,
    "$/manifestDocumentDigest",
  );
  const candidateRootPath = parsePortableResourcePath(
    record.candidateRootPath,
    "$/candidateRootPath",
  );
  const destinationRootPath = parsePortableResourcePath(
    record.destinationRootPath,
    "$/destinationRootPath",
  );
  const directoryPlan = parseDirectoryPlan(record.directoryPlan);
  const planDigest = parseSha256Digest(record.planDigest, "$/planDigest");
  const expected = buildBasis(manifest);
  if (
    evidenceId !== expected.evidenceId ||
    manifestDocumentDigest !== expected.manifestDocumentDigest ||
    candidateRootPath !== expected.candidateRootPath ||
    destinationRootPath !== expected.destinationRootPath ||
    computeCanonicalJsonSha256Digest(directoryPlan) !==
      computeCanonicalJsonSha256Digest(expected.directoryPlan)
  ) {
    fail("plan", "$plan");
  }
  const basis = Object.freeze({
    ...expected,
    directoryPlan,
  });
  if (planDigest !== computeCanonicalJsonSha256Digest(basis, "$plan")) {
    fail("plan", "$/planDigest");
  }
  return Object.freeze({ ...basis, planDigest });
}

/** 从完整Manifest编译一份零I/O、确定性的final record tree计划。 */
export function planManagedEvidenceRecordTree(
  manifest: Readonly<ManagedEvidenceManifest>,
): Readonly<ManagedEvidenceRecordTreePlan> {
  const basis = buildBasis(manifest);
  return parseManagedEvidenceRecordTreePlan({
    ...basis,
    planDigest: computeCanonicalJsonSha256Digest(basis, "$plan"),
  });
}
