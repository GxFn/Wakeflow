import type { Sha256Digest } from "../../../foundation/crypto/sha256.js";
import { type Fail, failWith, ModuleError } from "../../../foundation/error/module-error.js";
import type { FileNodeSnapshot } from "../../../foundation/filesystem/file-node-snapshot.js";
import {
  isPrivateDirectory,
  isPrivateFile,
} from "../../../foundation/filesystem/private-node-policy.js";
import { parseByteCount } from "../../../foundation/numeric/byte-count.js";
import {
  type DemandEventStreamCommit,
  renderDemandEventStreamCommit,
} from "./demand-event-stream-commit.js";
import type {
  DemandEventCommitSequence,
  DemandEventStreamRevision,
} from "../../../contracts/identity/demand-event-stream-position.js";

/** Demand 文件事件存储的容量、回执和稳定错误合同。 */

export const DEMAND_FILE_EVENT_STORE_DIRECTORY_MODE = 0o700;
export const DEMAND_FILE_EVENT_STORE_FILE_MODE = 0o600;
export const DEMAND_FILE_EVENT_STORE_MAXIMUM_COMMITS = 10_000;
export const DEMAND_FILE_EVENT_STORE_MAXIMUM_COMMIT_BYTES = parseByteCount(
  16 * 1024 * 1024,
  "$demandFileEventStore.maximumCommitBytes",
);
export const DEMAND_FILE_EVENT_STORE_MAXIMUM_TOTAL_BYTES = parseByteCount(
  64 * 1024 * 1024,
  "$demandFileEventStore.maximumTotalBytes",
);

export interface DemandFileEventStoreCursor {
  readonly commitSequence: DemandEventCommitSequence;
  readonly streamRevision: DemandEventStreamRevision;
  readonly lastCommitDigest: Sha256Digest;
}

/**
 * 一段尾部接在哪一条提交后面：那条提交所属的流、它的序号、它之后的流修订与它的摘要。尾部读取只拿它核对
 * 第一条提交的前序，不读那条提交本身。值可以来自身份索引（派生检查点，字段不带品牌），所以是普通的数与
 * 字符串；接不上的尾部被拒，不靠类型担保。
 */
export interface DemandFileEventStoreChainLink {
  readonly demandId: string;
  readonly commitSequence: number;
  readonly streamRevision: number;
  readonly commitDigest: string;
}

export interface DemandFileEventStoreReadResult {
  readonly commits: readonly Readonly<DemandEventStreamCommit>[];
}

export interface DemandFileEventStoreTailReadResult {
  readonly anchorCommit: Readonly<DemandEventStreamCommit>;
  readonly commits: readonly Readonly<DemandEventStreamCommit>[];
}

export interface DemandFileEventStoreAppendReceipt {
  readonly disposition: "committed" | "idempotent";
  readonly commitSequence: DemandEventCommitSequence;
  readonly streamRevision: number;
}

export interface DemandFileEventStoreCandidateRecoveryReceipt {
  readonly retiredCount: number;
}

export type DemandFileEventStoreErrorReason =
  | "input"
  | "root-scope"
  | "not-initialized"
  | "node-policy"
  | "capacity"
  | "stream-invalid"
  | "stream-changed"
  | "candidate-conflict"
  | "candidate-busy"
  | "concurrency-conflict"
  | "append-identity-conflict"
  | "append-provenance-conflict"
  | "commit-uncertain"
  | "cleanup-required"
  | "operation-failure";

export class DemandFileEventStoreError extends ModuleError<DemandFileEventStoreErrorReason> {
  static override readonly code = "wakeflow-demand-file-event-store";
}

export const failDemandFileEventStore: Fail<DemandFileEventStoreErrorReason> =
  failWith(DemandFileEventStoreError);

export function assertDemandFileEventStoreDirectory(
  node: Readonly<FileNodeSnapshot>,
  path: string,
): void {
  if (!isPrivateDirectory(node)) failDemandFileEventStore("node-policy", path);
}

export function assertDemandFileEventStoreFile(
  node: Readonly<FileNodeSnapshot>,
  path: string,
  admittedLinkCounts: readonly bigint[] = [1n],
): void {
  if (!isPrivateFile(node, admittedLinkCounts)) failDemandFileEventStore("node-policy", path);
}

export function sameDemandEventStreamCommit(
  left: Readonly<DemandEventStreamCommit>,
  right: Readonly<DemandEventStreamCommit>,
): boolean {
  return renderDemandEventStreamCommit(left) === renderDemandEventStreamCommit(right);
}
