import {
  parseWakeflowDurableIdOfKind,
  parseWakeflowDurableIdOfKindOrNull,
  type WakeflowDurableId,
} from "../../contracts/identity/wakeflow-durable-id.js";
import { type Fail, failWith, ModuleError } from "../../foundation/error/module-error.js";
import {
  type PortableResourcePath,
  parsePortableResourcePath,
} from "../../foundation/filesystem/portable-resource-path.js";
import { UUID_V4_PATTERN_BODY } from "../../foundation/identity/uuid-v4.js";

/**
 * Wakeflow Governance / Evidence：Demand根内Managed Evidence资源的关闭路径词汇。
 *
 * 最终记录位于`artifacts/managed-evidence/<evidenceId>`，并固定包含`manifest.json`
 * 与`payload/`。同一Evidence的未发布stage使用隐藏且可逆解析的同父名称；Demand级
 * publication journal使用一个固定槽位，从路径层面禁止同一Demand并行存在两份
 * 跨资源Evidence事务。
 *
 * 本模块只负责typed ID与PortableResourcePath之间的双向词法映射，不读取目录、
 * 不判断stage/final是否存在，也不授予创建、发布、恢复或删除权限。
 */

export const MANAGED_EVIDENCE_ROOT_REF = parsePortableResourcePath("artifacts/managed-evidence");
export const MANAGED_EVIDENCE_MANIFEST_FILE_NAME = "manifest.json" as const;
export const MANAGED_EVIDENCE_PAYLOAD_DIRECTORY_NAME = "payload" as const;
export const MANAGED_EVIDENCE_PUBLICATION_TRANSACTION_FILE_NAME =
  "managed-evidence-publication.json" as const;
export const MANAGED_EVIDENCE_PUBLICATION_TRANSACTION_REF = parsePortableResourcePath(
  `transactions/${MANAGED_EVIDENCE_PUBLICATION_TRANSACTION_FILE_NAME}`,
);

const MANAGED_EVIDENCE_STAGE_DIRECTORY_PATTERN = new RegExp(
  `^\\.(?<evidenceId>evidence_${UUID_V4_PATTERN_BODY})\\.wakeflow-stage$`,
  "u",
);

export interface ManagedEvidenceRecordAddress {
  readonly evidenceId: WakeflowDurableId<"evidence">;
  readonly directoryName: string;
  readonly recordRootRef: PortableResourcePath;
  readonly manifestRef: PortableResourcePath;
  readonly payloadRootRef: PortableResourcePath;
}

export interface ManagedEvidenceStageAddress {
  readonly evidenceId: WakeflowDurableId<"evidence">;
  readonly directoryName: string;
  readonly stageRootRef: PortableResourcePath;
}

export type ManagedEvidenceResourcePathErrorReason =
  | "record-directory-name"
  | "stage-directory-name";

/** Managed Evidence资源路径无法形成唯一映射时的稳定错误。 */
class ManagedEvidenceResourcePathError extends ModuleError<ManagedEvidenceResourcePathErrorReason> {
  static override readonly code = "wakeflow-managed-evidence-resource-path";
}

const fail: Fail<ManagedEvidenceResourcePathErrorReason> = failWith(
  ManagedEvidenceResourcePathError,
);

function recordAddress(id: WakeflowDurableId<"evidence">): Readonly<ManagedEvidenceRecordAddress> {
  const recordRootRef = parsePortableResourcePath(`${MANAGED_EVIDENCE_ROOT_REF}/${id}`);
  return Object.freeze({
    evidenceId: id,
    directoryName: id,
    recordRootRef,
    manifestRef: parsePortableResourcePath(
      `${recordRootRef}/${MANAGED_EVIDENCE_MANIFEST_FILE_NAME}`,
    ),
    payloadRootRef: parsePortableResourcePath(
      `${recordRootRef}/${MANAGED_EVIDENCE_PAYLOAD_DIRECTORY_NAME}`,
    ),
  });
}

/** 从Evidence身份派生最终记录根、Manifest与payload引用。 */
export function managedEvidenceRecordAddress(
  id: WakeflowDurableId<"evidence">,
): Readonly<ManagedEvidenceRecordAddress> {
  return recordAddress(id);
}

export function managedEvidenceRecordRootRef(
  id: WakeflowDurableId<"evidence">,
): PortableResourcePath {
  return recordAddress(id).recordRootRef;
}

export function managedEvidenceManifestRef(
  id: WakeflowDurableId<"evidence">,
): PortableResourcePath {
  return recordAddress(id).manifestRef;
}

export function managedEvidencePayloadRootRef(
  id: WakeflowDurableId<"evidence">,
): PortableResourcePath {
  return recordAddress(id).payloadRootRef;
}

/** 从Evidence身份派生唯一未发布stage引用。 */
export function managedEvidencePublicationStageRef(
  id: WakeflowDurableId<"evidence">,
): PortableResourcePath {
  return parsePortableResourcePath(`${MANAGED_EVIDENCE_ROOT_REF}/.${id}.wakeflow-stage`);
}

/** 从最终记录目录名恢复Evidence身份及完整地址。 */
export function parseManagedEvidenceRecordDirectoryName(
  value: unknown,
): Readonly<ManagedEvidenceRecordAddress> {
  // 目录名没有 Schema 证明：这是它唯一的一次解析，名字就是 Evidence 身份本身。
  const id = parseWakeflowDurableIdOfKindOrNull(value, "evidence");
  if (id === null) fail("record-directory-name", "$directoryName");
  return recordAddress(id);
}

/** 从隐藏stage目录名恢复Evidence身份及stage引用。 */
export function parseManagedEvidenceStageDirectoryName(
  value: unknown,
): Readonly<ManagedEvidenceStageAddress> {
  if (typeof value !== "string") {
    fail("stage-directory-name", "$directoryName");
  }
  const text = MANAGED_EVIDENCE_STAGE_DIRECTORY_PATTERN.exec(value)?.groups?.evidenceId;
  if (text === undefined) {
    fail("stage-directory-name", "$directoryName");
  }
  const id = parseWakeflowDurableIdOfKind(text, "evidence", "$directoryName");
  const directoryName = `.${id}.wakeflow-stage`;
  if (directoryName !== value) {
    fail("stage-directory-name", "$directoryName");
  }
  return Object.freeze({
    evidenceId: id,
    directoryName,
    stageRootRef: managedEvidencePublicationStageRef(id),
  });
}
