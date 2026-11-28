import { WAKEFLOW_PORTABLE_RESOURCE_PATH_SCHEMA } from "../../contracts/generated/foundation/portable-resource-path.generated.js";
import { WAKEFLOW_SHA256_DIGEST_SCHEMA } from "../../contracts/generated/foundation/sha256-digest.generated.js";
import type { WakeflowLedgerAuthorityMemberReference as MemberReferenceWire } from "../../contracts/generated/governance/ledger/ledger-authority-member-reference.generated.js";
import { WAKEFLOW_LEDGER_AUTHORITY_MEMBER_REFERENCE_SCHEMA } from "../../contracts/generated/governance/ledger/ledger-authority-member-reference.generated.js";
import {
  parseWakeflowDurableIdOfKind,
  type WakeflowDurableId,
  WakeflowDurableIdError,
} from "../../contracts/identity/wakeflow-durable-id.js";
import {
  parseSha256Digest,
  type Sha256Digest,
  Sha256Error,
} from "../../foundation/crypto/sha256.js";
import { DeterministicJsonDocumentError } from "../../foundation/data/deterministic-json-document.js";
import {
  type JsonValue,
  JsonValueError,
  parseJsonValue,
} from "../../foundation/data/json-value.js";
import {
  type DeterministicJsonFileResult,
  readDeterministicJsonFile,
} from "../../foundation/filesystem/deterministic-json-file.js";
import type { FileNodeSnapshot } from "../../foundation/filesystem/file-node-snapshot.js";
import {
  type PortableResourcePath,
  PortableResourcePathError,
  parsePortableResourcePath,
  splitPortableResourcePath,
} from "../../foundation/filesystem/portable-resource-path.js";
import type { RootedDirectory } from "../../foundation/filesystem/rooted-directory.js";
import {
  readStableFile,
  StableFileReadError,
  type StableFileSource,
} from "../../foundation/filesystem/stable-file-read.js";
import {
  readStableResourceTree,
  StableResourceTreeReadError,
} from "../../foundation/filesystem/stable-resource-tree-read.js";
import { StrictTextFileError } from "../../foundation/filesystem/strict-text-file.js";
import { createRuntimeJsonSchemaValidator } from "../../foundation/schema/runtime-json-schema.js";
import {
  LEDGER_AUTHORITY_FAMILY,
  ledgerAuthorityMemberRef,
  ledgerAuthorityRecordRef,
  ledgerAuthorityRootRef,
  requirementRootRef,
} from "./ledger-authority-paths.js";
import {
  computeLedgerAuthorityRecordDigest,
  type LedgerAuthorityRecord,
  LedgerAuthorityRecordError,
  parseLedgerAuthorityRecordDocument,
} from "./ledger-authority-record.js";
import {
  LEDGER_AUTHORITY_MAXIMUM_TREE_DEPTH,
  LEDGER_AUTHORITY_MAXIMUM_TREE_ENTRIES,
  LEDGER_AUTHORITY_MAXIMUM_TREE_FILES,
  LEDGER_AUTHORITY_MEMBER_MAXIMUM_BYTES,
  LEDGER_AUTHORITY_RECORD_MAXIMUM_BYTES,
  LEDGER_AUTHORITY_TREE_MAXIMUM_BYTES,
} from "./ledger-authority-storage-policy.js";
import {
  assertLedgerAuthorityNode,
  throwLedgerAuthorityStoreError as fail,
  type LedgerAuthorityFileSource,
  type LedgerAuthorityMemberReference,
  type LoadedLedgerAuthorityRecord,
  type ResolvedLedgerAuthorityMember,
} from "./ledger-authority-store-contract.js";

/**
 * Wakeflow Governance / Ledger：不可变权威目录树读取器与成员引用编解码器。
 *
 * 读取器只按指定记录标识加载最终目录，不观察事务目录。因此，一条记录的发布残留
 * 不会阻断另一条已提交记录。读取器仍在同一次稳定目录树观察中复验全部目录、文件、
 * 摘要和清单闭合关系。
 */

const MEMBER_REFERENCE_ARTIFACT_KIND = "wakeflow-ledger-authority-member-reference" as const;
const MEMBER_REFERENCE_SCHEMA_VERSION = 1 as const;

const validateMemberReference = createRuntimeJsonSchemaValidator<MemberReferenceWire>(
  WAKEFLOW_LEDGER_AUTHORITY_MEMBER_REFERENCE_SCHEMA,
  [WAKEFLOW_PORTABLE_RESOURCE_PATH_SCHEMA, WAKEFLOW_SHA256_DIGEST_SCHEMA],
);

function fileSource(
  source: Readonly<StableFileSource>,
  path: string,
): Readonly<LedgerAuthorityFileSource> {
  assertLedgerAuthorityNode(source.node, "file", path);
  return Object.freeze({
    resourcePath: source.resourcePath,
    node: source.node,
    byteCount: source.byteCount,
    digest: source.digest,
  });
}

function expectedResourcePaths(
  record: Readonly<LedgerAuthorityRecord>,
): ReadonlyMap<PortableResourcePath, "file" | "directory"> {
  const rootRef = ledgerAuthorityRootRef(record);
  const expected = new Map<PortableResourcePath, "file" | "directory">();
  expected.set(ledgerAuthorityRecordRef(record), "file");
  for (const document of record.documents) {
    const segments = splitPortableResourcePath(document.path);
    for (let index = 1; index < segments.length; index += 1) {
      expected.set(
        parsePortableResourcePath(`${rootRef}/${segments.slice(0, index).join("/")}`),
        "directory",
      );
    }
    expected.set(ledgerAuthorityMemberRef(record, document.path), "file");
  }
  return expected;
}

function mapTreeError(error: StableResourceTreeReadError): never {
  if (error.reason === "not-found") fail("not-found", "$record");
  if (
    error.reason === "entry-limit" ||
    error.reason === "depth-limit" ||
    error.reason === "file-count" ||
    error.reason === "file-bytes" ||
    error.reason === "total-bytes"
  ) {
    fail("capacity", "$record");
  }
  if (error.reason === "root-scope") fail("root-scope", "$root");
  fail("conflict", "$record");
}

/** 稳定读取失败的归类：根作用域、超过容量；其余读不出都是与预期节点冲突。 */
function failStableRead(error: StableFileReadError, path: "$record" | "$reference"): never {
  if (error.reason === "root-scope") fail("root-scope", "$root", error);
  if (error.reason === "too-large") fail("capacity", path, error);
  fail("conflict", path, error);
}

async function readRecordDocument(
  root: RootedDirectory,
  recordRef: PortableResourcePath,
  expectedNode: Readonly<FileNodeSnapshot>,
  signal: AbortSignal | undefined,
): Promise<Readonly<DeterministicJsonFileResult>> {
  try {
    return await readDeterministicJsonFile(root, recordRef, {
      maximumBytes: LEDGER_AUTHORITY_RECORD_MAXIMUM_BYTES,
      expectedNode,
      ...(signal === undefined ? {} : { signal }),
    });
  } catch (error: unknown) {
    if (error instanceof StableFileReadError) failStableRead(error, "$record");
    if (error instanceof StrictTextFileError || error instanceof DeterministicJsonDocumentError) {
      fail("record", "$record", error);
    }
    throw error;
  }
}

/** 按需求包标识从最终根目录严格加载一条不可变 Ledger 权威记录。 */
export async function loadLedgerAuthorityRecord(
  root: RootedDirectory,
  requirementId: WakeflowDurableId<"requirement">,
  signal: AbortSignal | undefined,
): Promise<Readonly<LoadedLedgerAuthorityRecord>> {
  const rootRef = requirementRootRef(requirementId);
  let tree: Awaited<ReturnType<typeof readStableResourceTree>>;
  try {
    tree = await readStableResourceTree(root, rootRef, {
      maximumEntries: LEDGER_AUTHORITY_MAXIMUM_TREE_ENTRIES,
      maximumDepth: LEDGER_AUTHORITY_MAXIMUM_TREE_DEPTH,
      maximumFiles: LEDGER_AUTHORITY_MAXIMUM_TREE_FILES,
      maximumFileBytes: LEDGER_AUTHORITY_MEMBER_MAXIMUM_BYTES,
      maximumTotalBytes: LEDGER_AUTHORITY_TREE_MAXIMUM_BYTES,
      ...(signal === undefined ? {} : { signal }),
    });
  } catch (error: unknown) {
    if (error instanceof StableResourceTreeReadError) mapTreeError(error);
    throw error;
  }
  assertLedgerAuthorityNode(tree.treeRootNode, "directory", "$recordRoot");
  const recordEntry = tree.entries.find((entry) => entry.resourcePath === `${rootRef}/record.json`);
  if (recordEntry === undefined || recordEntry.node.kind !== "file") {
    fail("conflict", "$record/record.json");
  }
  const read = await readRecordDocument(root, recordEntry.resourcePath, recordEntry.node, signal);
  let record: Readonly<LedgerAuthorityRecord>;
  try {
    record = parseLedgerAuthorityRecordDocument(read.text);
  } catch (error: unknown) {
    if (error instanceof LedgerAuthorityRecordError) fail("record", "$record", error);
    throw error;
  }
  if (record.requirementId !== requirementId) fail("conflict", "$record");
  const expected = expectedResourcePaths(record);
  if (
    tree.entries.length !== expected.size ||
    tree.entries.some((entry) => {
      const kind = expected.get(entry.resourcePath);
      return kind === undefined || entry.node.kind !== kind;
    })
  ) {
    fail("conflict", "$recordRoot");
  }
  for (const entry of tree.entries) {
    assertLedgerAuthorityNode(
      entry.node,
      entry.node.kind === "directory" ? "directory" : "file",
      "$recordRoot",
    );
  }
  const fileByRef = new Map(tree.files.map((file) => [file.resourcePath, file]));
  const documents = record.documents.map((document) => {
    const memberRef = ledgerAuthorityMemberRef(record, document.path);
    const source = fileByRef.get(memberRef);
    if (source === undefined || source.digest !== document.digest) {
      fail("member", "$record/documents");
    }
    return Object.freeze({
      ...document,
      memberRef,
      source: fileSource(source, "$record/documents"),
    });
  });
  const recordSource = fileSource(read, "$record/record.json");
  return Object.freeze({
    family: LEDGER_AUTHORITY_FAMILY,
    record,
    recordRootRef: rootRef,
    recordRef: recordSource.resourcePath,
    recordDigest: computeLedgerAuthorityRecordDigest(record),
    recordSource,
    documents: Object.freeze(documents),
  });
}

function parseReferencePath(value: unknown, path: string): PortableResourcePath {
  try {
    return parsePortableResourcePath(value, path);
  } catch (error: unknown) {
    if (error instanceof PortableResourcePathError) fail("input", path, error);
    throw error;
  }
}

function parseReferenceDigest(value: unknown, path: string): Sha256Digest {
  try {
    return parseSha256Digest(value, path);
  } catch (error: unknown) {
    if (error instanceof Sha256Error) fail("input", path, error);
    throw error;
  }
}

/**
 * 解析可持久化的 Ledger 成员引用，并验证引用字段之间的关系。调用方给出这条引用在它自己记录里的位置
 * （`$/selectedAuthorityRefs/3`）时，每个拒绝都落在那个位置之下（`$/selectedAuthorityRefs/3/memberPath`）；
 * 不给时位置是这份引用自己的（`$/memberPath`、整条引用是 `$reference`），与以前相同。
 */
export function parseLedgerAuthorityMemberReference(
  value: unknown,
  errorPath?: string,
): Readonly<LedgerAuthorityMemberReference> {
  const whole = errorPath ?? "$reference";
  const at = (member: string): string =>
    errorPath === undefined ? member : `${errorPath}${member.slice(1)}`;
  let json: JsonValue;
  try {
    json = parseJsonValue(value, whole);
  } catch (error: unknown) {
    if (error instanceof JsonValueError) fail("input", error.path, error);
    throw error;
  }
  const result = validateMemberReference(json);
  if (!result.ok) fail("input", at(result.path));
  const recordRef = parseReferencePath(result.value.recordRef, at("$/recordRef"));
  const recordDigest = parseReferenceDigest(result.value.recordDigest, at("$/recordDigest"));
  const memberPath = parseReferencePath(result.value.memberPath, at("$/memberPath"));
  if (
    memberPath.toLowerCase() === "record.json" ||
    memberPath.toLowerCase().startsWith("record.json/")
  ) {
    fail("input", at("$/memberPath"));
  }
  const memberRef = parseReferencePath(result.value.memberRef, at("$/memberRef"));
  const memberDigest = parseReferenceDigest(result.value.memberDigest, at("$/memberDigest"));
  let recordId: WakeflowDurableId<"requirement">;
  try {
    recordId = parseWakeflowDurableIdOfKind(result.value.recordId, "requirement", at("$/recordId"));
  } catch (error: unknown) {
    if (error instanceof WakeflowDurableIdError) fail("input", at("$/recordId"), error);
    throw error;
  }
  const expectedRoot = requirementRootRef(recordId);
  if (
    recordRef !== `${expectedRoot}/record.json` ||
    memberRef !== `${expectedRoot}/${memberPath}`
  ) {
    fail("input", whole);
  }
  return Object.freeze({
    artifactKind: MEMBER_REFERENCE_ARTIFACT_KIND,
    schemaVersion: MEMBER_REFERENCE_SCHEMA_VERSION,
    family: LEDGER_AUTHORITY_FAMILY,
    recordId,
    recordRef,
    recordDigest,
    memberPath,
    memberRef,
    memberDigest,
    role: result.value.role,
    mediaType: result.value.mediaType,
  });
}

/** 从已经严格加载的记录创建可跨领域传递的成员引用；角色取自记录中的成员声明。 */
export function createLedgerAuthorityMemberReference(
  loaded: Readonly<LoadedLedgerAuthorityRecord>,
  memberPathValue: unknown,
): Readonly<LedgerAuthorityMemberReference> {
  const memberPath = parseReferencePath(memberPathValue, "$memberPath");
  const document = loaded.documents.find((candidate) => candidate.path === memberPath);
  if (document === undefined) fail("input", "$memberPath");
  return parseLedgerAuthorityMemberReference({
    artifactKind: MEMBER_REFERENCE_ARTIFACT_KIND,
    schemaVersion: MEMBER_REFERENCE_SCHEMA_VERSION,
    family: loaded.family,
    recordId: loaded.record.requirementId,
    recordRef: loaded.recordRef,
    recordDigest: loaded.recordDigest,
    memberPath: document.path,
    memberRef: document.memberRef,
    memberDigest: document.digest,
    role: document.role,
    mediaType: document.mediaType,
  });
}

/** 解析成员引用，读取对应的不可变成员，并复验摘要与记录关系。 */
export async function resolveLoadedLedgerAuthorityMemberReference(
  root: RootedDirectory,
  loaded: Readonly<LoadedLedgerAuthorityRecord>,
  reference: Readonly<LedgerAuthorityMemberReference>,
  signal: AbortSignal | undefined,
): Promise<Readonly<ResolvedLedgerAuthorityMember>> {
  const document = loaded.documents.find((candidate) => candidate.path === reference.memberPath);
  if (
    loaded.recordRef !== reference.recordRef ||
    loaded.recordDigest !== reference.recordDigest ||
    document === undefined ||
    document.memberRef !== reference.memberRef ||
    document.digest !== reference.memberDigest ||
    document.role !== reference.role ||
    document.mediaType !== reference.mediaType
  ) {
    fail("conflict", "$reference");
  }
  let read: Awaited<ReturnType<typeof readStableFile>>;
  try {
    read = await readStableFile(root, document.memberRef, {
      maximumBytes: LEDGER_AUTHORITY_MEMBER_MAXIMUM_BYTES,
      expectedNode: document.source.node,
      ...(signal === undefined ? {} : { signal }),
    });
  } catch (error: unknown) {
    if (error instanceof StableFileReadError) failStableRead(error, "$reference");
    throw error;
  }
  if (read.digest !== reference.memberDigest) fail("conflict", "$reference");
  return Object.freeze({
    reference,
    loaded,
    document,
    bytes: new Uint8Array(read.bytes),
    source: fileSource(read, "$reference"),
  });
}
