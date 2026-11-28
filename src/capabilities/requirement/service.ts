import {
  failWakeflowConfigAuthority,
  readWakeflowConfigAuthoritySnapshot,
  type WakeflowConfigAuthoritySnapshot,
  WakeflowConfigAuthoritySnapshotError,
} from "../../configuration/wakeflow-config-authority-snapshot.js";
import {
  parseWakeflowDurableIdOfKind,
  type WakeflowDurableId,
} from "../../contracts/identity/wakeflow-durable-id.js";
import type {
  RequirementDemandType,
  RequirementDocumentRole,
} from "../../contracts/vocabulary/requirement-sections.js";
import { computeCanonicalJsonSha256Digest } from "../../foundation/crypto/canonical-json-sha256.js";
import { computeSha256Digest, type Sha256Digest } from "../../foundation/crypto/sha256.js";
import { parseJsonValue } from "../../foundation/data/json-value.js";
import { ModuleError } from "../../foundation/error/module-error.js";
import {
  type PortableResourcePath,
  parsePortableResourcePath,
} from "../../foundation/filesystem/portable-resource-path.js";
import {
  RootedDirectory,
  type RootedDirectoryDurability,
  RootedDirectoryError,
} from "../../foundation/filesystem/rooted-directory.js";
import { StableFileReadError } from "../../foundation/filesystem/stable-file-read.js";
import {
  assertStrictTextContent,
  readStrictTextFile,
  StrictTextFileError,
} from "../../foundation/filesystem/strict-text-file.js";
import { signalOptions } from "../../foundation/node/abort-signal.js";
import { parseByteCount } from "../../foundation/numeric/byte-count.js";
import { encodeUtf8 } from "../../foundation/text/utf8.js";
import {
  parseUtcInstant,
  type UtcInstant,
  UtcInstantError,
} from "../../foundation/time/utc-instant.js";
import { readUtcWallClock, type UtcWallClock } from "../../foundation/time/wall-clock.js";
import {
  type CreateRequirementRecordInput,
  createRequirementRecord,
  LedgerAuthorityRecordError,
  type RequirementRecord,
} from "../../governance/ledger/ledger-authority-record.js";
import {
  LedgerAuthorityStore,
  LedgerAuthorityStoreError,
  type LoadedLedgerAuthorityRecord,
} from "../../governance/ledger/ledger-authority-store.js";
import { commandShellExecutionOptions, runCommandShell } from "../../kernel/command-shell.js";
import { fail, failIo, WakeflowError } from "../../kernel/error.js";
import { withWorkspaceLock } from "../../kernel/workspace-locks.js";
import { KernelFileLockError } from "../../foundation/filesystem/kernel-file-lock.js";
import { LEDGER_RECORD_PUBLICATION_LOCK_TIMEOUT_MILLISECONDS } from "../../governance/ledger/ledger-authority-storage-policy.js";
import type { NextProjection } from "../../kernel/next-projection.js";
import {
  type PublicationTransactionEnvelope,
  type PublicationTransactionPhase,
  type PublicationTransactionPlan,
  runPublicationTransaction,
} from "../../kernel/publication-transaction.js";
import {
  activateRequirementClaim,
  createRequirementClaimState,
  createRequirementClaimStateFile,
  listRequirementClaimStates,
  type PendingRequirementWork,
  pendingRequirementWork,
  type RequirementClaimState,
  type RequirementClaimStateSource,
  readRequirementClaimState,
  refreshRequirementBoardIndex,
  replaceRequirementClaimStateFile,
  withdrawRequirementClaim,
} from "../../governance/ledger/requirement-board.js";
import {
  admitBoardInspectionResult,
  admitRequirementPublicationResult,
  type BoardInspectionRequest,
  type BoardInspectionResult,
  parseBoardInspectionRequest,
  parseRequirementPublicationRequest,
  type RequirementPublicationRequest,
  type RequirementPublicationResult,
  WAKEFLOW_BOARD_INSPECTION_PUBLIC_TOOL_NAME,
  WAKEFLOW_REQUIREMENT_PUBLIC_SCHEMA_VERSION,
  WAKEFLOW_REQUIREMENT_PUBLICATION_PUBLIC_TOOL_NAME,
} from "./contract.js";
import {
  analyzePackageDocuments,
  deriveClaimTransitionBlockers,
  derivePublishAssessment,
  deriveRequirementId,
  type PackageAnalysis,
  type PackageDocumentText,
  privacyBlockers,
  type RecordSection,
  type SummarySection,
  type SupplementParentFacts,
} from "./decide.js";
import {
  boardCounts,
  deriveRequirementNext,
  selectBoardEntries,
  toBoardEntry,
} from "./projection.js";

/**
 * Wakeflow Capabilities / Requirement：`wakeflow_publish_requirement` 与
 * `wakeflow_inspect_board` 的薄壳。
 *
 * 发布走内核效果型事务：preview 从设计面读文档、切章、扫隐私、出摘要与阻塞；
 * apply 重算计划比对摘要后写 ledger 记录（幂等）并上板；recover 用记录本身把
 * 看板补齐。activate 与 withdraw 是看板状态的 CAS 替换。看板查询是读外壳。
 */

export interface RequirementServiceOptions {
  /** 本次调用打开工作区根用的持久化级别；与 `clock` 同类的注入值，生产不传。 */
  readonly durability?: RootedDirectoryDurability;
  readonly clock?: UtcWallClock;
  readonly signal?: AbortSignal;
  /**
   * 快速 Demand（ADR-0029 决定 9）：需求与落地两份文档由入口层生成、在这里直接给出，不经设计面里的
   * 文件——预览因此零写，发布走的仍是同一个事务与同一套检查（章节、验收标准、隐私、用户确认）。
   * 它不是 wire 请求的成员，公共工具的调用方给不了；请求里的两个路径成员此时只是占位。
   */
  readonly inlineDocuments?: Readonly<{ readonly requirement: string; readonly landing: string }>;
}

type PublishRequest = Extract<RequirementPublicationRequest, { readonly action: "publish" }>;
type ActivateRequest = Extract<RequirementPublicationRequest, { readonly action: "activate" }>;
type WithdrawRequest = Extract<RequirementPublicationRequest, { readonly action: "withdraw" }>;
type PackageInput = PublishRequest["package"];

interface RequirementContext {
  readonly root: RootedDirectory;
  readonly snapshot: Readonly<WakeflowConfigAuthoritySnapshot>;
  readonly ledgerRoot: RootedDirectory;
  readonly store: LedgerAuthorityStore;
  readonly clock: UtcWallClock | undefined;
  readonly signal: AbortSignal | undefined;
  readonly inlineDocuments: RequirementServiceOptions["inlineDocuments"];
}

interface PublishPlan {
  readonly action: "publish";
  readonly requirementId: string;
  readonly draft: Omit<CreateRequirementRecordInput, "requirementId">;
  /** 需要撤回的被替代包：apply 时若仍 pending/parked 则撤回。 */
  readonly supersedes: string | null;
}

interface ClaimPlan {
  readonly action: "activate" | "withdraw";
  readonly requirementId: string;
  readonly expectedStateDigest: Sha256Digest;
  readonly reason: string | null;
}

type RequirementPlan = PublishPlan | ClaimPlan;

interface PackageReceipt {
  readonly requirementId: string;
  readonly recordRef: PortableResourcePath;
  readonly recordDigest: Sha256Digest;
  readonly status: RequirementClaimState["status"];
  readonly revision: number;
  readonly stateDigest: Sha256Digest;
}

interface Outcome {
  readonly disposition: "published" | "current" | "activated" | "withdrawn" | "recovered";
  readonly package: PackageReceipt;
  readonly superseded: PackageReceipt | null;
  readonly pending: Readonly<PendingRequirementWork>;
}

interface PreviewFacts {
  readonly summary: {
    readonly title: string;
    readonly demandType: RequirementDemandType;
    readonly priority: PackageInput["priority"];
    readonly testingDecision: PackageInput["testingDecision"];
    readonly sections: readonly SummarySection[];
    readonly missingSections: PackageAnalysis["missing"];
  } | null;
  readonly requirementId: string | null;
  readonly confirmationMissing: boolean;
}

const MEMBER_MAXIMUM_BYTES = parseByteCount(4 * 1024 * 1024, "$member.maximumBytes");
const MEDIA_TYPES: Readonly<Record<string, string>> = Object.freeze({
  md: "text/markdown",
  txt: "text/plain",
  json: "application/json",
  csv: "text/csv",
  yaml: "application/yaml",
  yml: "application/yaml",
  toml: "application/toml",
});

function mapStoreError(error: unknown): never {
  // 账本记录锁（ADR-0033）：等到超时是另一条记录正在发布，重试即可；其余是锁文件或卷的问题。
  if (error instanceof KernelFileLockError) {
    if (error.reason === "timeout") {
      fail("concurrency-conflict", "ledger-lock", "$ledger", { cause: error, retryable: true });
    }
    failIo("ledger-lock", "$ledger", error);
  }
  if (error instanceof LedgerAuthorityStoreError) {
    switch (error.reason) {
      case "conflict":
        fail("precondition-failed", "record-conflict", "$request.package", { cause: error });
        break;
      case "not-found":
        fail("not-found", "record-absent", "$request.requirementId", { cause: error });
        break;
      case "recovery-required":
        fail("recovery-required", "ledger-publication", "$ledger", { cause: error });
        break;
      default:
        failIo("ledger", "$ledger", error);
    }
  }
  throw error;
}

async function openContext(
  root: RootedDirectory,
  options: RequirementServiceOptions,
): Promise<RequirementContext> {
  let snapshot: Readonly<WakeflowConfigAuthoritySnapshot>;
  try {
    snapshot = await readWakeflowConfigAuthoritySnapshot(root, signalOptions(options.signal));
  } catch (error: unknown) {
    if (error instanceof WakeflowConfigAuthoritySnapshotError) {
      failWakeflowConfigAuthority(error);
    }
    throw error;
  }
  const placement = snapshot.placements.roots.find((entry) => entry.key === "ledger.root");
  if (placement === undefined || placement.state !== "present" || placement.realPath === null) {
    fail("precondition-failed", "ledger-root-missing", "$request.root");
  }
  let ledgerRoot: RootedDirectory;
  try {
    ledgerRoot = await RootedDirectory.open(placement.absolutePath, "$ledgerRoot");
  } catch (error: unknown) {
    if (error instanceof RootedDirectoryError) {
      fail("precondition-failed", "ledger-root", "$request.root", { cause: error });
    }
    throw error;
  }
  if (ledgerRoot.absolutePath !== placement.realPath) {
    await ledgerRoot.close();
    fail("precondition-failed", "ledger-root-alias", "$request.root");
  }
  return Object.freeze({
    root,
    snapshot,
    ledgerRoot,
    store: new LedgerAuthorityStore(ledgerRoot),
    clock: options.clock,
    signal: options.signal,
    inlineDocuments: options.inlineDocuments,
  });
}

function mediaTypeOf(path: string): string {
  const extension = path.slice(path.lastIndexOf(".") + 1).toLowerCase();
  const mediaType = MEDIA_TYPES[extension];
  if (mediaType === undefined)
    fail("invalid-request", "attachment-media-type", "$request.package.attachments");
  return mediaType;
}

async function readSurfaceDocument(
  surface: RootedDirectory,
  role: RequirementDocumentRole,
  sourcePath: string,
  recordPath: string,
  requestPath: string,
  signal: AbortSignal | undefined,
): Promise<PackageDocumentText> {
  try {
    const read = await readStrictTextFile(
      surface,
      parsePortableResourcePath(sourcePath, "$request.package"),
      {
        maximumBytes: MEMBER_MAXIMUM_BYTES,
        ...signalOptions(signal),
      },
    );
    return Object.freeze({
      role,
      path: parsePortableResourcePath(recordPath, "$request.package"),
      text: read.text,
      digest: read.digest,
    });
  } catch (error: unknown) {
    if (error instanceof StableFileReadError && error.reason === "not-found") {
      fail("not-found", "package-document", requestPath, { cause: error });
    }
    if (
      error instanceof StableFileReadError &&
      (error.reason === "io-failure" || error.reason === "close-failure")
    )
      failIo("package-document", requestPath, error);
    if (error instanceof StableFileReadError || error instanceof StrictTextFileError) {
      fail("invalid-request", `package-document-${error.reason}`, requestPath, { cause: error });
    }
    throw error;
  }
}

/** 直接给出的一份文档：与从设计面读到的同一套严格文本规则，摘要按同样的字节算。 */
function inlineDocument(
  role: "requirement" | "landing",
  text: string,
  requestPath: string,
): PackageDocumentText {
  try {
    assertStrictTextContent(text);
  } catch (error: unknown) {
    if (error instanceof StrictTextFileError) {
      fail("invalid-request", `package-document-${error.reason}`, requestPath, { cause: error });
    }
    throw error;
  }
  const bytes = encodeUtf8(text, requestPath);
  if (bytes.byteLength > MEMBER_MAXIMUM_BYTES) {
    fail("invalid-request", "package-document-capacity", requestPath);
  }
  return Object.freeze({
    role,
    path: parsePortableResourcePath(`${role}.md`, "$request.package"),
    text,
    digest: computeSha256Digest(bytes, requestPath),
  });
}

function inlinePackageDocuments(
  documents: NonNullable<RequirementServiceOptions["inlineDocuments"]>,
): readonly PackageDocumentText[] {
  return Object.freeze([
    inlineDocument("requirement", documents.requirement, "$request.package.requirementPath"),
    inlineDocument("landing", documents.landing, "$request.package.landingPath"),
  ]);
}

function attachmentRecordPath(sourcePath: string): string {
  const name = sourcePath.slice(sourcePath.lastIndexOf("/") + 1);
  return `attachments/${name}`;
}

/** 从设计面读全部成员；附件按文件名进入 `attachments/`，重名即拒绝。 */
async function readPackageDocuments(
  context: RequirementContext,
  input: PackageInput,
): Promise<readonly PackageDocumentText[]> {
  const surface = context.snapshot.model.topology.supportSurfaces.find(
    (entry) => entry.surfaceId === input.designSurfaceId && entry.capability === "design",
  );
  if (surface === undefined)
    fail("not-found", "design-surface", "$request.package.designSurfaceId");
  if (context.inlineDocuments !== undefined) return inlinePackageDocuments(context.inlineDocuments);
  const placement = context.snapshot.placements.roots.find(
    (entry) => entry.key === `support.${input.designSurfaceId}.root`,
  );
  if (placement === undefined || placement.state !== "present" || placement.realPath === null) {
    fail("precondition-failed", "design-surface-root", "$request.package.designSurfaceId");
  }
  let root: RootedDirectory;
  try {
    root = await RootedDirectory.open(placement.absolutePath, "$designRoot");
  } catch (error: unknown) {
    if (error instanceof RootedDirectoryError) {
      fail("precondition-failed", "design-surface-root", "$request.package.designSurfaceId", {
        cause: error,
      });
    }
    throw error;
  }
  try {
    if (root.absolutePath !== placement.realPath) {
      fail("precondition-failed", "design-surface-alias", "$request.package.designSurfaceId");
    }
    const attachments = input.attachments ?? [];
    const names = new Set(attachments.map(attachmentRecordPath));
    if (names.size !== attachments.length) {
      fail("invalid-request", "attachment-name-collision", "$request.package.attachments");
    }
    const documents = [
      await readSurfaceDocument(
        root,
        "requirement",
        input.requirementPath,
        "requirement.md",
        "$request.package.requirementPath",
        context.signal,
      ),
      await readSurfaceDocument(
        root,
        "landing",
        input.landingPath,
        "landing.md",
        "$request.package.landingPath",
        context.signal,
      ),
    ];
    for (const attachment of [...attachments].sort()) {
      mediaTypeOf(attachment);
      documents.push(
        await readSurfaceDocument(
          root,
          "attachment",
          attachment,
          attachmentRecordPath(attachment),
          "$request.package.attachments",
          context.signal,
        ),
      );
    }
    return Object.freeze(documents);
  } finally {
    await root.close();
  }
}

function assertOriginWindow(context: RequirementContext, input: PackageInput): void {
  if (
    context.snapshot.indexes.windowById[input.originWindowId as WakeflowDurableId<"window">] ===
    undefined
  ) {
    fail("not-found", "origin-window", "$request.package.originWindowId");
  }
}

/** 记录成员按路径的码元顺序排列；这是 ledger 记录编解码器的要求。 */
function sortedByPath<Document extends { readonly path: string }>(
  documents: readonly Document[],
): readonly Document[] {
  return [...documents].sort((left, right) =>
    left.path < right.path ? -1 : left.path > right.path ? 1 : 0,
  );
}

function planDigestOf(plan: RequirementPlan): Sha256Digest {
  return computeCanonicalJsonSha256Digest(parseJsonValue(plan, "$plan"));
}

function recordDraft(
  context: RequirementContext,
  input: PackageInput,
  documents: readonly PackageDocumentText[],
  analysis: PackageAnalysis,
  confirmedAt: UtcInstant,
  confirmationSectionDigest: Sha256Digest,
): Omit<CreateRequirementRecordInput, "requirementId"> {
  return {
    programId: context.snapshot.model.program.programId,
    title: input.title,
    demandType: input.demandType,
    priority: input.priority,
    originWindowId: input.originWindowId as WakeflowDurableId<"window">,
    testingDecision: { mode: input.testingDecision.mode, summary: input.testingDecision.summary },
    taskPlanReview: input.taskPlanReview ?? "controller",
    supersedes: (input.supersedes ?? null) as WakeflowDurableId<"requirement"> | null,
    ...(input.supplements === undefined
      ? {}
      : { supplements: input.supplements as WakeflowDurableId<"requirement"> }),
    parked: input.parked === undefined ? null : { trigger: input.parked.trigger },
    confirmation: {
      confirmedAt,
      sectionDigest: confirmationSectionDigest,
    },
    documents: sortedByPath(documents).map((document) => ({
      role: document.role,
      path: document.path,
      mediaType: document.role === "attachment" ? mediaTypeOf(document.path) : "text/markdown",
      digest: document.digest,
    })),
    sections: analysis.sections.map((section: RecordSection) => ({ ...section })),
  };
}

async function loadExistingRecord(
  context: Pick<RequirementContext, "store" | "signal">,
  requirementId: string,
): Promise<Readonly<LoadedLedgerAuthorityRecord<RequirementRecord>> | null> {
  try {
    // 请求与计划里的需求身份是字符串：换成类型化身份在这里做一次（此前 Ledger 门面自己做）。
    return await context.store.loadRequirement(
      parseWakeflowDurableIdOfKind(requirementId, "requirement", "$requirementId"),
      signalOptions(context.signal),
    );
  } catch (error: unknown) {
    if (error instanceof LedgerAuthorityStoreError && error.reason === "not-found") return null;
    mapStoreError(error);
  }
}

/** supplement 包的父需求记录里的事实；未请求为 `null`，Ledger 里没有那条记录为 `"unknown"`。 */
async function supplementParentFacts(
  context: RequirementContext,
  requirementId: string | undefined,
): Promise<SupplementParentFacts | null | "unknown"> {
  if (requirementId === undefined) return null;
  const parent = await loadExistingRecord(context, requirementId);
  return parent === null
    ? "unknown"
    : Object.freeze({
        demandType: parent.record.demandType,
        testingDecisionMode: parent.record.testingDecision.mode,
      });
}

/** 请求了 supersedes 但看板上没有该包时为 `"unknown"`；未请求为 `null`。 */
async function supersededState(
  context: RequirementContext,
  requirementId: string | undefined,
): Promise<RequirementClaimState | null | "unknown"> {
  if (requirementId === undefined) return null;
  const source = await readRequirementClaimState(context.root, requirementId, context.signal);
  return source === null ? "unknown" : source.state;
}

/** 词法合格但日历上不存在的时刻（如 2 月 31 日）是请求错误，不是未处理异常。 */
function parseConfirmedAt(confirmedAt: string): UtcInstant {
  try {
    return parseUtcInstant(confirmedAt, "$request.package.confirmation.confirmedAt");
  } catch (error: unknown) {
    if (error instanceof UtcInstantError) {
      fail("invalid-request", "confirmed-at", "$request.package.confirmation.confirmedAt", {
        cause: error,
      });
    }
    throw error;
  }
}

async function planPublish(
  context: RequirementContext,
  request: PublishRequest,
  facts: { current: PreviewFacts },
): Promise<Readonly<PublicationTransactionPlan<RequirementPlan>>> {
  const input = request.package;
  assertOriginWindow(context, input);
  const documents = await readPackageDocuments(context, input);
  const analysis = analyzePackageDocuments(input.demandType, input.title, documents);
  const supersedes = await supersededState(context, input.supersedes);
  const supplements = await supplementParentFacts(context, input.supplements);
  const confirmedAt = input.confirmation?.confirmedAt ?? null;
  const { blockers, privacyHit } = derivePublishAssessment({
    analysis,
    demandType: input.demandType,
    testingDecisionMode: input.testingDecision.mode,
    confirmedAt,
    supersedes,
    supplements,
    headerTexts: [
      { label: "testingDecision.summary", text: input.testingDecision.summary },
      ...(input.parked === undefined
        ? []
        : [{ label: "parked.trigger", text: input.parked.trigger }]),
    ],
  });
  // 隐私命中时不回显任何章节正文：阻塞项只说位置与类别。
  facts.current = Object.freeze({
    // 命中可能在标题或测试决策摘要里：整份摘要都不回显。
    summary: privacyHit
      ? null
      : Object.freeze({
          title: input.title,
          demandType: input.demandType,
          priority: input.priority,
          testingDecision: input.testingDecision,
          sections: analysis.summary,
          missingSections: analysis.missing,
        }),
    requirementId: null,
    // 阻塞项有 64 项上限，确认缺失从输入直接判定，不依赖它是否留在列表里。
    confirmationMissing: confirmedAt === null || analysis.confirmationSectionDigest === null,
  });
  if (blockers.length > 0 || analysis.confirmationSectionDigest === null || confirmedAt === null) {
    return Object.freeze({ status: "blocked", blockers, plan: null, digest: null });
  }
  const confirmedInstant = parseConfirmedAt(confirmedAt);
  const requirementId = deriveRequirementId({
    programId: context.snapshot.model.program.programId,
    designSurfaceId: input.designSurfaceId,
    title: input.title,
    demandType: input.demandType,
    priority: input.priority,
    originWindowId: input.originWindowId,
    testingDecision: input.testingDecision,
    taskPlanReview: input.taskPlanReview ?? "controller",
    supersedes: input.supersedes ?? null,
    supplements: input.supplements ?? null,
    parkedTrigger: input.parked?.trigger ?? null,
    documents,
    confirmedAt,
    confirmationSectionDigest: analysis.confirmationSectionDigest,
  });
  if (input.supersedes === requirementId) {
    return Object.freeze({
      status: "blocked",
      blockers: Object.freeze(["supersedes-self"]),
      plan: null,
      digest: null,
    });
  }
  facts.current = Object.freeze({ ...facts.current, requirementId });
  const plan: PublishPlan = Object.freeze({
    action: "publish",
    requirementId,
    draft: recordDraft(
      context,
      input,
      documents,
      analysis,
      confirmedInstant,
      analysis.confirmationSectionDigest,
    ),
    supersedes: input.supersedes ?? null,
  });
  // preview 就把记录过一遍编解码器：apply 写不进去的记录在这里就报阻塞。
  const recordBlocker = candidateRecordBlocker(plan);
  if (recordBlocker !== null) {
    return Object.freeze({
      status: "blocked",
      blockers: Object.freeze([recordBlocker]),
      plan: null,
      digest: null,
    });
  }
  return Object.freeze({
    status: "ready",
    blockers: Object.freeze([]),
    plan,
    digest: planDigestOf(plan),
  });
}

/**
 * 记录编解码器不收这份计划时的阻塞项，收下为 null。阻塞项没有 path，后缀是唯一的定位：记录自己的原因
 * 点名需求包的哪一部分（`document`、`section`）或哪条记录规则；值解析器的原因只是内层规则名，不进阻塞项。
 */
function candidateRecordBlocker(plan: PublishPlan): string | null {
  try {
    candidateRecord(plan);
    return null;
  } catch (error: unknown) {
    if (error instanceof LedgerAuthorityRecordError) return `record-invalid:${error.reason}`;
    if (error instanceof ModuleError) return "record-invalid";
    throw error;
  }
}

/** 记录字节由计划完全决定：`recordedAt` 取确认时间，重放与恢复都得到同一份记录。 */
function candidateRecord(plan: PublishPlan): Readonly<RequirementRecord> {
  return createRequirementRecord(
    { requirementId: plan.requirementId as WakeflowDurableId<"requirement">, ...plan.draft },
    { clock: () => plan.draft.confirmation.confirmedAt },
  );
}

async function planClaimTransition(
  context: RequirementContext,
  request: ActivateRequest | WithdrawRequest,
): Promise<Readonly<PublicationTransactionPlan<RequirementPlan>>> {
  const source = await readRequirementClaimState(
    context.root,
    request.requirementId,
    context.signal,
  );
  const blockers = [
    ...deriveClaimTransitionBlockers(request.action, source, request.expectedStateDigest),
    ...(request.action === "withdraw" ? privacyBlockers("reason", request.reason) : []),
  ];
  if (blockers.length > 0) {
    return Object.freeze({
      status: "blocked",
      blockers: Object.freeze(blockers),
      plan: null,
      digest: null,
    });
  }
  const plan: ClaimPlan = Object.freeze({
    action: request.action,
    requirementId: request.requirementId,
    expectedStateDigest: request.expectedStateDigest as Sha256Digest,
    reason: request.action === "withdraw" ? request.reason : null,
  });
  return Object.freeze({
    status: "ready",
    blockers: Object.freeze([]),
    plan,
    digest: planDigestOf(plan),
  });
}

function receiptOf(
  loaded: Readonly<LoadedLedgerAuthorityRecord<RequirementRecord>>,
  source: RequirementClaimStateSource,
): PackageReceipt {
  return Object.freeze({
    requirementId: loaded.record.requirementId,
    recordRef: loaded.recordRef,
    recordDigest: loaded.recordDigest,
    status: source.state.status,
    revision: source.state.revision,
    stateDigest: source.digest,
  });
}

/** 记录去掉 `recordedAt` 后的内容摘要：同内容重发为 current。 */
function contentDigest(record: Readonly<RequirementRecord>): Sha256Digest {
  const { recordedAt: _recordedAt, ...content } = record;
  return computeCanonicalJsonSha256Digest(parseJsonValue(content, "$record"));
}

async function ensureRecord(
  context: RequirementContext,
  plan: PublishPlan,
): Promise<
  Readonly<{ loaded: Readonly<LoadedLedgerAuthorityRecord<RequirementRecord>>; wrote: boolean }>
> {
  const candidate = candidateRecord(plan);
  const existing = await loadExistingRecord(context, plan.requirementId);
  if (existing !== null) {
    if (contentDigest(existing.record) !== contentDigest(candidate)) {
      fail("precondition-failed", "record-conflict", "$request.package");
    }
    return Object.freeze({ loaded: existing, wrote: false });
  }
  const members = await memberBytes(context, plan);
  try {
    // 发布在账本记录锁内进行：同一条记录的暂存目录只有一个，两次发布不能同时动它。
    await withWorkspaceLock(
      context.root,
      "ledger-record",
      () => context.store.publish(candidate, members, signalOptions(context.signal)),
      {
        acquireTimeoutMilliseconds: LEDGER_RECORD_PUBLICATION_LOCK_TIMEOUT_MILLISECONDS,
        ...signalOptions(context.signal),
      },
    );
  } catch (error: unknown) {
    mapStoreError(error);
  }
  const loaded = await loadExistingRecord(context, plan.requirementId);
  if (loaded === null) fail("recovery-required", "record-vanished", "$ledger");
  return Object.freeze({ loaded, wrote: true });
}

/** apply 时重读设计面成员；计划摘要已由内核比对，这里再核每个成员摘要。 */
async function memberBytes(
  context: RequirementContext,
  plan: PublishPlan,
): Promise<readonly Readonly<{ readonly path: string; readonly bytes: Uint8Array }>[]> {
  const input = requestPackageOf(context);
  const documents = await readPackageDocuments(context, input);
  return sortedByPath(documents).map((document) => {
    const declared = plan.draft.documents.find((entry) => entry.path === document.path);
    if (declared === undefined || declared.digest !== document.digest) {
      fail("precondition-failed", "plan-drift", `$request.package`);
    }
    return Object.freeze({ path: document.path, bytes: encodeUtf8(document.text, "$member") });
  });
}

const requestPackages = new WeakMap<RequirementContext, PackageInput>();

function requestPackageOf(context: RequirementContext): PackageInput {
  const input = requestPackages.get(context);
  if (input === undefined) fail("unexpected", "package-input", "$request.package");
  return input;
}

/** 看板状态由记录补齐：搁置条件在记录头部，发布时间取当下；已存在即沿用。 */
async function ensureClaimState(
  context: RequirementContext,
  loaded: Readonly<LoadedLedgerAuthorityRecord<RequirementRecord>>,
): Promise<RequirementClaimStateSource> {
  const record = loaded.record;
  const state = createRequirementClaimState({
    requirementId: record.requirementId,
    programId: record.programId,
    recordDigest: loaded.recordDigest,
    title: record.title,
    demandType: record.demandType,
    priority: record.priority,
    testingMode: record.testingDecision.mode,
    publishedAt: readUtcWallClock(context.clock),
    supersedes: record.supersedes,
    supplements: record.supplements ?? null,
    parkedTrigger: record.parked?.trigger ?? null,
  });
  const existing = await readRequirementClaimState(
    context.root,
    record.requirementId,
    context.signal,
  );
  if (existing === null) {
    await createRequirementClaimStateFile(context.root, state, context.signal);
  }
  const source = await readRequirementClaimState(
    context.root,
    record.requirementId,
    context.signal,
  );
  if (source === null) fail("recovery-required", "claim-state-vanished", "$board");
  return source;
}

async function withdrawSuperseded(
  context: RequirementContext,
  supersedes: string | null,
  successor: string,
  at: UtcInstant,
): Promise<PackageReceipt | null> {
  if (supersedes === null) return null;
  const source = await readRequirementClaimState(context.root, supersedes, context.signal);
  if (source === null) return null;
  let current = source;
  if (source.state.status === "pending" || source.state.status === "parked") {
    const next = withdrawRequirementClaim(source.state, `superseded-by:${successor}`, at);
    await replaceRequirementClaimStateFile(context.root, source, next, context.signal);
    const reread = await readRequirementClaimState(context.root, supersedes, context.signal);
    if (reread === null) fail("recovery-required", "claim-state-vanished", "$board");
    current = reread;
  }
  const loaded = await loadExistingRecord(context, supersedes);
  if (loaded === null) fail("recovery-required", "record-vanished", "$ledger");
  return receiptOf(loaded, current);
}

async function pendingWork(context: RequirementContext): Promise<Readonly<PendingRequirementWork>> {
  const listing = await listRequirementClaimStates(context.root, context.signal);
  return pendingRequirementWork(listing.states);
}

/** 索引是自愈的投影：权威状态已提交，与并发写者的争用不能让本次调用报失败。 */
async function refreshBoardIndexQuietly(context: RequirementContext): Promise<void> {
  try {
    await refreshRequirementBoardIndex(
      context.root,
      context.signal,
      context.snapshot.model.presentation.language,
    );
  } catch (error: unknown) {
    if (!(error instanceof WakeflowError) || error.reason !== "board-index-contended") throw error;
  }
}

async function applyPublish(context: RequirementContext, plan: PublishPlan): Promise<Outcome> {
  const { loaded, wrote } = await ensureRecord(context, plan);
  const source = await ensureClaimState(context, loaded);
  const superseded = await withdrawSuperseded(
    context,
    plan.supersedes,
    plan.requirementId,
    parseUtcInstant(source.state.publishedAt, "$claimState.publishedAt"),
  );
  await refreshBoardIndexQuietly(context);
  return Object.freeze({
    disposition: wrote ? "published" : "current",
    package: receiptOf(loaded, source),
    superseded,
    pending: await pendingWork(context),
  });
}

async function applyClaimTransition(
  context: RequirementContext,
  plan: ClaimPlan,
): Promise<Outcome> {
  const source = await readRequirementClaimState(context.root, plan.requirementId, context.signal);
  if (source === null) fail("not-found", "package-unknown", "$request.requirementId");
  if (source.digest !== plan.expectedStateDigest) {
    fail("concurrency-conflict", "claim-state-drift", "$request.expectedStateDigest", {
      retryable: false,
    });
  }
  const at = readUtcWallClock(context.clock);
  const next =
    plan.action === "activate"
      ? activateRequirementClaim(source.state, at)
      : withdrawRequirementClaim(source.state, plan.reason ?? "withdrawn", at);
  await replaceRequirementClaimStateFile(context.root, source, next, context.signal);
  await refreshBoardIndexQuietly(context);
  const reread = await readRequirementClaimState(context.root, plan.requirementId, context.signal);
  if (reread === null) fail("recovery-required", "claim-state-vanished", "$board");
  const loaded = await loadExistingRecord(context, plan.requirementId);
  if (loaded === null) fail("recovery-required", "record-vanished", "$ledger");
  return Object.freeze({
    disposition: plan.action === "activate" ? "activated" : "withdrawn",
    package: receiptOf(loaded, reread),
    superseded: null,
    pending: await pendingWork(context),
  });
}

/**
 * recover：记录是权威，看板可由记录补齐；被替代包若仍待认领则撤回。记录还没有生效时没有东西可恢复
 *（`record-absent`）——把同一个发布请求再发一次，它会接着上一次留下的暂存做完（1.4 第 5 段 5a，ADR-0031）。
 */
async function recoverPublish(
  context: RequirementContext,
  requirementId: string,
): Promise<Outcome> {
  const loaded = await loadExistingRecord(context, requirementId);
  if (loaded === null) fail("not-found", "record-absent", "$request.operationId");
  const source = await ensureClaimState(context, loaded);
  const superseded = await withdrawSuperseded(
    context,
    loaded.record.supersedes,
    requirementId,
    parseUtcInstant(source.state.publishedAt, "$claimState.publishedAt"),
  );
  await refreshBoardIndexQuietly(context);
  return Object.freeze({
    disposition: "recovered",
    package: receiptOf(loaded, source),
    superseded,
    pending: await pendingWork(context),
  });
}

const NO_PENDING_WORK: Readonly<PendingRequirementWork> = Object.freeze({
  claimable: 0,
  attachable: 0,
});

function nextOf(
  phase: PublicationTransactionPhase<RequirementPlan, Outcome>,
  facts: PreviewFacts,
): Readonly<NextProjection> {
  if (phase.mode === "preview") {
    return deriveRequirementNext({
      confirmationMissing: phase.planned.status === "blocked" && facts.confirmationMissing,
      awaitingApply: phase.planned.status === "ready",
      pending: NO_PENDING_WORK,
    });
  }
  return deriveRequirementNext({
    confirmationMissing: false,
    awaitingApply: false,
    pending: phase.outcome.pending,
  });
}

function assembleResult(
  envelope: Readonly<PublicationTransactionEnvelope>,
  input: RequirementPublicationRequest,
  phase: PublicationTransactionPhase<RequirementPlan, Outcome>,
  next: Readonly<NextProjection>,
  facts: PreviewFacts,
): RequirementPublicationResult {
  const base = {
    schemaVersion: WAKEFLOW_REQUIREMENT_PUBLIC_SCHEMA_VERSION,
    tool: WAKEFLOW_REQUIREMENT_PUBLICATION_PUBLIC_TOOL_NAME,
    next,
  };
  if (phase.mode === "preview") {
    if (input.mode === "recover") fail("unexpected", "preview-mode", "$request.mode");
    return admitRequirementPublicationResult({
      ...base,
      kind: "WakeflowRequirementPublicationPreview",
      mode: "preview",
      action: input.action,
      status: phase.planned.status,
      blockers: phase.planned.blockers,
      planDigest: phase.planned.digest,
      requirementId: facts.requirementId,
      summary: facts.summary,
    });
  }
  const action = input.mode === "recover" ? "publish" : input.action;
  return admitRequirementPublicationResult({
    ...base,
    kind: "WakeflowRequirementPublicationMutation",
    mode: envelope.mode,
    action,
    disposition: phase.outcome.disposition,
    package: phase.outcome.package,
    superseded: phase.outcome.superseded,
  });
}

/** 执行一次 `wakeflow_publish_requirement`。 */
export async function executeRequirementPublicationRequest(
  value: unknown,
  options: RequirementServiceOptions = {},
): Promise<RequirementPublicationResult> {
  const facts = {
    current: Object.freeze({
      summary: null,
      requirementId: null,
      confirmationMissing: false,
    }) as PreviewFacts,
  };
  return runPublicationTransaction<
    RequirementPublicationRequest,
    RequirementContext,
    RequirementPlan,
    Outcome,
    RequirementPublicationResult
  >(
    {
      mutationScope: "shared",
      tool: WAKEFLOW_REQUIREMENT_PUBLICATION_PUBLIC_TOOL_NAME,
      parseRequest: (raw) => {
        const request = parseRequirementPublicationRequest(raw);
        if (request.mode === "recover") {
          return {
            envelope: {
              root: request.root,
              mode: "recover",
              planDigest: null,
              operationId: request.operationId,
            },
            input: request,
          };
        }
        return {
          envelope: {
            root: request.root,
            mode: request.mode,
            planDigest:
              request.mode === "apply"
                ? ((request.planDigest ?? null) as Sha256Digest | null)
                : null,
            operationId: null,
          },
          input: request,
        };
      },
      open: (root) => openContext(root, options),
      close: async (context) => {
        await context.ledgerRoot.close();
      },
      plan: async (context, input) => {
        if (input.mode === "recover") fail("unexpected", "plan-mode", "$request.mode");
        if (input.action === "publish") {
          requestPackages.set(context, input.package);
          return planPublish(context, input, facts);
        }
        return planClaimTransition(context, input);
      },
      apply: (context, _input, plan) =>
        plan.action === "publish"
          ? applyPublish(context, plan)
          : applyClaimTransition(context, plan),
      recover: (context, operationId) => recoverPublish(context, operationId),
      next: async (_context, phase) => nextOf(phase, facts.current),
      result: (envelope, input, phase, next) =>
        assembleResult(envelope, input, phase, next, facts.current),
      privateValues: (context) => [context.snapshot.ledgerRoot, context.ledgerRoot.absolutePath],
    },
    value,
    commandShellExecutionOptions(options.durability, options.signal),
  );
}

interface BoardContext {
  readonly root: RootedDirectory;
  readonly snapshot: Readonly<WakeflowConfigAuthoritySnapshot>;
  readonly ledgerRoot: RootedDirectory;
  readonly store: LedgerAuthorityStore;
  readonly signal: AbortSignal | undefined;
}

function recordView(loaded: Readonly<LoadedLedgerAuthorityRecord<RequirementRecord>>) {
  const record = loaded.record;
  return {
    recordRef: loaded.recordRef,
    originWindowId: record.originWindowId,
    testingDecision: record.testingDecision,
    taskPlanReview: record.taskPlanReview,
    confirmedAt: record.confirmation.confirmedAt,
    documents: record.documents.map((document) => ({
      role: document.role,
      path: document.path,
      mediaType: document.mediaType,
      digest: document.digest,
    })),
    sections: record.sections.map((section) => ({
      path: section.path,
      anchor: section.anchor,
      heading: section.heading,
      line: section.line,
    })),
  };
}

async function inspectBoard(
  context: BoardContext,
  request: BoardInspectionRequest,
): Promise<BoardInspectionResult> {
  const listing = await listRequirementClaimStates(context.root, context.signal);
  const counts = boardCounts(listing.states);
  const next = deriveRequirementNext({
    confirmationMissing: false,
    awaitingApply: false,
    pending: pendingRequirementWork(listing.states),
  });
  const base = {
    schemaVersion: WAKEFLOW_REQUIREMENT_PUBLIC_SCHEMA_VERSION,
    tool: WAKEFLOW_BOARD_INSPECTION_PUBLIC_TOOL_NAME,
    next,
  };
  if (request.view === "list") {
    const limit = request.limit ?? 50;
    const selected = selectBoardEntries(listing.states, request.filter ?? {}, limit);
    return admitBoardInspectionResult({
      ...base,
      kind: "WakeflowBoardList",
      view: "list",
      counts,
      totalMatched: selected.totalMatched,
      truncated: selected.totalMatched > selected.entries.length || listing.skipped > 0,
      packages: selected.entries,
    });
  }
  const source = await readRequirementClaimState(
    context.root,
    request.requirementId,
    context.signal,
  );
  if (source === null) fail("not-found", "package-unknown", "$request.requirementId");
  const loaded = await loadExistingRecord(context, request.requirementId);
  if (loaded === null) fail("not-found", "record-absent", "$request.requirementId");
  return admitBoardInspectionResult({
    ...base,
    kind: "WakeflowBoardPackage",
    view: "package",
    package: toBoardEntry(source.state, source.digest),
    record: recordView(loaded),
  });
}

/** 执行一次 `wakeflow_inspect_board`。 */
export async function executeBoardInspectionRequest(
  value: unknown,
  options: RequirementServiceOptions = {},
): Promise<BoardInspectionResult> {
  return runCommandShell<
    { readonly root: string },
    BoardInspectionRequest,
    BoardContext,
    BoardInspectionResult
  >(
    {
      scope: () => "read",
      tool: WAKEFLOW_BOARD_INSPECTION_PUBLIC_TOOL_NAME,
      parseRequest: (raw) => {
        const request = parseBoardInspectionRequest(raw);
        return { envelope: { root: request.root }, input: request };
      },
      open: async (root) => {
        const context = await openContext(root, options);
        return Object.freeze({
          root: context.root,
          snapshot: context.snapshot,
          ledgerRoot: context.ledgerRoot,
          store: context.store,
          signal: context.signal,
        });
      },
      close: async (context) => {
        await context.ledgerRoot.close();
      },
      privateValues: (context) => [context.snapshot.ledgerRoot, context.ledgerRoot.absolutePath],
    },
    value,
    () => {},
    (context, binding) => inspectBoard(context, binding.input),
    commandShellExecutionOptions(options.durability, options.signal),
  );
}
