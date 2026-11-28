import { WAKEFLOW_PORTABLE_RESOURCE_PATH_SCHEMA } from "../../contracts/generated/foundation/portable-resource-path.generated.js";
import { WAKEFLOW_SHA256_DIGEST_SCHEMA } from "../../contracts/generated/foundation/sha256-digest.generated.js";
import type { WakeflowRequirementLineageReference as RequirementLineageWire } from "../../contracts/generated/governance/ledger/requirement-lineage.generated.js";
import { WAKEFLOW_REQUIREMENT_LINEAGE_SCHEMA } from "../../contracts/generated/governance/ledger/requirement-lineage.generated.js";
import {
  parseWakeflowDurableIdOfKind,
  type WakeflowDurableId,
} from "../../contracts/identity/wakeflow-durable-id.js";
import { parseSha256Digest, type Sha256Digest } from "../../foundation/crypto/sha256.js";
import { parseJsonValue } from "../../foundation/data/json-value.js";
import { type Fail, failWith, ModuleError } from "../../foundation/error/module-error.js";
import {
  type PortableResourcePath,
  parsePortableResourcePath,
} from "../../foundation/filesystem/portable-resource-path.js";
import { createRuntimeJsonSchemaValidator } from "../../foundation/schema/runtime-json-schema.js";
import { requirementRootRef } from "./ledger-authority-paths.js";

/**
 * Wakeflow Governance / Ledger：Demand 身份绑定的需求包谱系引用。
 *
 * 本引用只绑定需求包标识、Ledger 记录的可移植引用和记录摘要；它不引用看板
 * 状态、成员正文或认领修订。Demand 发布流程必须重新解析该引用，并由 Ledger
 * 与看板职责所有者验证当前记录、认领状态和 CAS 预期（ADR-0011 D7）。
 */

const REQUIREMENT_LINEAGE_ARTIFACT_KIND = "wakeflow-requirement-lineage" as const;
const REQUIREMENT_LINEAGE_SCHEMA_VERSION = 1 as const;

export interface RequirementLineageReference {
  readonly artifactKind: typeof REQUIREMENT_LINEAGE_ARTIFACT_KIND;
  readonly schemaVersion: typeof REQUIREMENT_LINEAGE_SCHEMA_VERSION;
  readonly requirementId: WakeflowDurableId<"requirement">;
  readonly recordRef: PortableResourcePath;
  readonly recordDigest: Sha256Digest;
}

type RequirementLineageErrorReason = "schema" | "path";

class RequirementLineageError extends ModuleError<RequirementLineageErrorReason> {
  static override readonly code = "wakeflow-requirement-lineage";
}

const fail: Fail<RequirementLineageErrorReason> = failWith(RequirementLineageError);

const validateWire = createRuntimeJsonSchemaValidator<RequirementLineageWire>(
  WAKEFLOW_REQUIREMENT_LINEAGE_SCHEMA,
  [WAKEFLOW_PORTABLE_RESOURCE_PATH_SCHEMA, WAKEFLOW_SHA256_DIGEST_SCHEMA],
);

/** 需求包记录在 Ledger 根内的固定引用：`requirements/<requirementId>/record.json`。 */
export function requirementLineageRecordRef(
  requirementId: WakeflowDurableId<"requirement">,
): PortableResourcePath {
  return parsePortableResourcePath(
    `${requirementRootRef(requirementId)}/record.json`,
    "$recordRef",
  );
}

/**
 * 解析字段关系严格受限、与 Ledger 布局一致的需求包谱系引用。JSON、身份、路径与摘要的值解析器错误原样
 * 上抛，带着同一个位置；谱系自己的规则（形状、记录引用与身份的关系）报本模块的原因。`errorPath` 是这份
 * 引用在外层记录里的位置（`$/packageSource`）时，每个拒绝都落在它之下（`$/packageSource/recordRef`）；
 * 不给时位置是引用自己的（`$/recordRef`、整份是 `$lineage`），与以前相同。
 */
export function parseRequirementLineageReference(
  value: unknown,
  errorPath?: string,
): Readonly<RequirementLineageReference> {
  const at = (member: string): string =>
    errorPath === undefined ? member : `${errorPath}${member.slice(1)}`;
  const result = validateWire(parseJsonValue(value, errorPath ?? "$lineage"));
  if (!result.ok) fail("schema", at(result.path));
  const requirementId = parseWakeflowDurableIdOfKind(
    result.value.requirementId,
    "requirement",
    at("$/requirementId"),
  );
  const recordRef = parsePortableResourcePath(result.value.recordRef, at("$/recordRef"));
  if (recordRef !== requirementLineageRecordRef(requirementId)) {
    fail("path", at("$/recordRef"));
  }
  const recordDigest = parseSha256Digest(result.value.recordDigest, at("$/recordDigest"));
  return Object.freeze({
    artifactKind: REQUIREMENT_LINEAGE_ARTIFACT_KIND,
    schemaVersion: REQUIREMENT_LINEAGE_SCHEMA_VERSION,
    requirementId,
    recordRef,
    recordDigest,
  });
}
