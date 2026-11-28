import type { ImplementationReportContent as ImplementationReportContentWire } from "../../contracts/generated/entrypoints/wakeflow-target-result-import-request.generated.js";
import { WAKEFLOW_GIT_OBJECT_ID_SCHEMA } from "../../contracts/generated/foundation/git-object-id.generated.js";
import { WAKEFLOW_PORTABLE_RESOURCE_PATH_SCHEMA } from "../../contracts/generated/foundation/portable-resource-path.generated.js";
import { WAKEFLOW_SHA256_DIGEST_SCHEMA } from "../../contracts/generated/foundation/sha256-digest.generated.js";
import { WAKEFLOW_UTC_INSTANT_SCHEMA } from "../../contracts/generated/foundation/utc-instant.generated.js";
import { WAKEFLOW_IMPLEMENTATION_TARGET_RESULT_REPORT_SCHEMA } from "../../contracts/generated/governance/result/implementation-target-result-report.generated.js";
import { WAKEFLOW_IMPLEMENTATION_TARGET_RESULT_REPORT_V2_SCHEMA } from "../../contracts/generated/governance/result/implementation-target-result-report-v2.generated.js";
import type { WakeflowDurableId } from "../../contracts/identity/wakeflow-durable-id.js";
import { computeCanonicalJsonSha256Digest } from "../../foundation/crypto/canonical-json-sha256.js";
import type { Sha256Digest } from "../../foundation/crypto/sha256.js";
import { type JsonObject, parseJsonValue } from "../../foundation/data/json-value.js";
import { type Fail, failWith, ModuleError } from "../../foundation/error/module-error.js";
import {
  type PortableResourcePath,
  parsePortableResourcePath,
} from "../../foundation/filesystem/portable-resource-path.js";
import {
  type GitObjectId,
  GitObjectIdError,
  parseGitObjectId,
} from "../../foundation/git/git-object-id.js";
import { createRuntimeJsonSchemaValidator } from "../../foundation/schema/runtime-json-schema.js";
import { parseUtcInstant, type UtcInstant } from "../../foundation/time/utc-instant.js";
import { readUtcWallClock, type UtcWallClock } from "../../foundation/time/wall-clock.js";
import {
  admitTargetResultOutsideInstructions,
  type TargetResultOutsideInstruction,
} from "./target-result-outside-instructions.js";
import type {
  TargetResultEvidenceLocator,
  TargetResultOutcome,
} from "./target-result-report-contract.js";

/**
 * Wakeflow Governance / Result：目标 Agent 提交的单仓库 implementation 结果陈述。
 *
 * Report只描述目标窗口声称完成了什么、留下了哪些repository状态和review输入；它不声明
 * transport、Claim、Event或Controller acceptance。Import owner会从当前Event Sourcing
 * authority补齐这些事实后再生成TargetResult。
 */

const REPORT_KIND = "WakeflowImplementationTargetResultReport" as const;
/**
 * 记录版本（ADR-0030）。版本 1 是 1.4 之前写下的报告；版本 2 多了逐条锚点的结论与任务包之外收到的指示。
 * 旧记录原样读入、原样参与摘要——它没有这两项就是"未记录"，这里不替它补任何东西。新报告一律写版本 2。
 */
const LEGACY_REPORT_SCHEMA_VERSION = 1 as const;
const REPORT_SCHEMA_VERSION = 2 as const;

export const IMPLEMENTATION_ANCHOR_RESULT_STATUSES = Object.freeze([
  "passed",
  "failed",
  "blocked",
  "not-run",
] as const);
export type ImplementationAnchorResultStatus =
  (typeof IMPLEMENTATION_ANCHOR_RESULT_STATUSES)[number];

/**
 * 一条验收锚点的结论：passed 核对过且成立，failed 核对过且不成立，blocked 想核对但被挡住，not-run 没有核对。
 * `observed` 是目标实际看到的事实。没有核对的不许写成 passed——这句话在目标技能里。
 */
export interface ImplementationTargetResultAnchorResult {
  readonly anchorId: string;
  readonly status: ImplementationAnchorResultStatus;
  readonly observed: string;
}
export type ImplementationTargetResultRepositoryDisposition =
  | "committed"
  | "left-uncommitted"
  | "no-changes";

export interface ImplementationTargetResultAnchorEvidence {
  readonly anchorId: string;
  readonly evidenceRefs: readonly Readonly<{
    readonly ref: PortableResourcePath;
    readonly digest: Sha256Digest;
  }>[];
}

/** 两个记录版本共有的内容。 */
interface ImplementationTargetResultReportCommonContent {
  readonly outcome: TargetResultOutcome;
  readonly summary: string;
  readonly repositoryChange: Readonly<{
    readonly repositoryId: WakeflowDurableId<"repository">;
    readonly disposition: ImplementationTargetResultRepositoryDisposition;
    /** 结果所在分支；主检出为 null，pod 切片后为 worktree 分支（ADR-0010）。 */
    readonly branch: string | null;
    readonly commits: readonly Readonly<GitObjectId>[];
  }>;
  readonly evidenceLocators: readonly Readonly<TargetResultEvidenceLocator>[];
  readonly verification: readonly string[];
  readonly risks: readonly string[];
  readonly anchorEvidence: readonly Readonly<ImplementationTargetResultAnchorEvidence>[];
}

/**
 * 解析前的报告内容：导入请求 Schema 运行过的 `report.content`（生成类型，标识与摘要已带品牌，L22）。读回
 * 一份记录时，它记录版本的 Schema 证明同一个形状，读回路径把那份线上值交到同一个解析器。
 */
export type ImplementationTargetResultReportContentInput =
  Readonly<ImplementationReportContentWire>;
type ImplementationTargetResultReportCommonInput = Omit<
  ImplementationTargetResultReportContentInput,
  "anchorResults" | "outsideInstructions"
>;

/** 一份新报告的内容（记录版本 2）：目标提交的就是这个形状。 */
export interface ImplementationTargetResultReportContent
  extends ImplementationTargetResultReportCommonContent {
  /** 任务包里的每条验收锚点恰好一项；与任务包是否一致由结果的合成去核对。 */
  readonly anchorResults: readonly Readonly<ImplementationTargetResultAnchorResult>[];
  readonly outsideInstructions: readonly Readonly<TargetResultOutsideInstruction>[];
}

/**
 * 读回来的报告。`schemaVersion` 为 2 时 `anchorResults` 与 `outsideInstructions` 一定在；为 1 时一定不在，
 * 意思是"未记录"。用 `implementationReportAnchorResults` 与 `implementationReportOutsideInstructions`
 * 读它们，得到的是数组或 null。
 */
export interface ImplementationTargetResultReport
  extends ImplementationTargetResultReportCommonContent {
  readonly kind: typeof REPORT_KIND;
  readonly schemaVersion: typeof LEGACY_REPORT_SCHEMA_VERSION | typeof REPORT_SCHEMA_VERSION;
  readonly anchorResults?: readonly Readonly<ImplementationTargetResultAnchorResult>[];
  readonly outsideInstructions?: readonly Readonly<TargetResultOutsideInstruction>[];
  readonly reportedAt: UtcInstant;
  readonly reportDigest: Sha256Digest;
}

/** 逐条锚点的结论；版本 1 的报告没有记录，返回 null。 */
export function implementationReportAnchorResults(
  report: Readonly<ImplementationTargetResultReport>,
): readonly Readonly<ImplementationTargetResultAnchorResult>[] | null {
  return report.anchorResults ?? null;
}

/** 任务包之外收到的指示；版本 1 的报告没有记录，返回 null（与"记录了、一条也没有"的空数组不同）。 */
export function implementationReportOutsideInstructions(
  report: Readonly<ImplementationTargetResultReport>,
): readonly Readonly<TargetResultOutsideInstruction>[] | null {
  return report.outsideInstructions ?? null;
}

export interface CreateImplementationTargetResultReportOptions {
  readonly clock?: UtcWallClock;
}

export type ImplementationTargetResultReportErrorReason =
  | "schema"
  | "digest"
  | "git-object-id"
  | "text"
  | "relation";

export class ImplementationTargetResultReportError extends ModuleError<ImplementationTargetResultReportErrorReason> {
  static override readonly code = "wakeflow-implementation-target-result-report";
}

const fail: Fail<ImplementationTargetResultReportErrorReason> = failWith(
  ImplementationTargetResultReportError,
);

const REPORT_SCHEMA_DEPENDENCIES = [
  WAKEFLOW_GIT_OBJECT_ID_SCHEMA,
  WAKEFLOW_PORTABLE_RESOURCE_PATH_SCHEMA,
  WAKEFLOW_SHA256_DIGEST_SCHEMA,
  WAKEFLOW_UTC_INSTANT_SCHEMA,
];
const validateLegacyWire = createRuntimeJsonSchemaValidator(
  WAKEFLOW_IMPLEMENTATION_TARGET_RESULT_REPORT_SCHEMA,
  REPORT_SCHEMA_DEPENDENCIES,
);
const validateWire = createRuntimeJsonSchemaValidator(
  WAKEFLOW_IMPLEMENTATION_TARGET_RESULT_REPORT_V2_SCHEMA,
  REPORT_SCHEMA_DEPENDENCIES,
);

/**
 * 报告内容在到这里之前已经过一次 Schema：新报告是导入请求的（`report.content`），读回的是它记录版本的。
 * 字段集、词汇、长度、首尾空白与控制字符、分支名与提交号的词法、"已提交"与"有提交"同真同假、各列表不重复、
 * 标识与摘要的词法都已由它证明（生成类型带品牌，L22）；孤立代理项在 JSON 值的准入就被拒（请求边界与读回的
 * `parseJsonValue`）。这里只查 Schema 说不出的，按原来的先后：资源路径（NFC 与唯一结构，路径解析器）、文本是
 * NFC、锚点标识不重复、锚点引用的证据在定位符里。先后决定一份有几处毛病的报告先报哪一处，所以不要调换。
 */
function text(value: string, path: string): string {
  if (value.normalize("NFC") !== value) fail("text", path);
  return value;
}

function textList(value: readonly string[], path: string): readonly string[] {
  return Object.freeze(value.map((entry, index) => text(entry, `${path}/${index}`)));
}

/**
 * Git object ID 的 Schema 拒绝带的是 ID 自己内部的位置（`$/value`），不是报告里的位置：这里改写成调用方给的
 * 报告内位置（B3-091）。导入请求与两个记录版本的 Schema 都含同一份 Git object ID 规则，所以公开调用走不到
 * 这里的拒绝（坏提交号在请求 Schema 就以 `invalid-request/schema` 被拒）；它留着是因为它仍是这份记录的
 * 解析器，键序也由它重建。
 */
function gitObjectId(value: Readonly<GitObjectId>, path: string): Readonly<GitObjectId> {
  try {
    return parseGitObjectId(value, path);
  } catch (error: unknown) {
    if (error instanceof GitObjectIdError) fail("git-object-id", path, error);
    throw error;
  }
}

function parseAnchorResults(
  value: ImplementationTargetResultReportContentInput["anchorResults"],
): readonly Readonly<ImplementationTargetResultAnchorResult>[] {
  const seen = new Set<string>();
  return Object.freeze(
    value.map((entry, index) => {
      const path = `$/anchorResults/${index}`;
      if (seen.has(entry.anchorId)) fail("relation", `${path}/anchorId`);
      seen.add(entry.anchorId);
      return Object.freeze({
        anchorId: entry.anchorId,
        status: entry.status,
        observed: text(entry.observed, `${path}/observed`),
      });
    }),
  );
}

/** 一份新报告的内容（记录版本 2）：共有的七项，加上逐条锚点的结论与任务包之外收到的指示。 */
function parseImplementationTargetResultReportContent(
  value: ImplementationTargetResultReportContentInput,
): Readonly<ImplementationTargetResultReportContent> {
  const { anchorResults, outsideInstructions, ...common } = value;
  return Object.freeze({
    ...parseCommonContent(common),
    anchorResults: parseAnchorResults(anchorResults),
    outsideInstructions: admitTargetResultOutsideInstructions(
      outsideInstructions,
      "$/outsideInstructions",
      text,
    ),
  });
}

function parseCommonContent(
  value: ImplementationTargetResultReportCommonInput,
): Readonly<ImplementationTargetResultReportCommonContent> {
  const change = value.repositoryChange;
  const commits = change.commits.map((entry, index) =>
    gitObjectId(entry, `$/repositoryChange/commits/${index}`),
  );
  const locators = value.evidenceLocators.map((locator, index) =>
    Object.freeze({
      kind: locator.kind,
      ref: parsePortableResourcePath(locator.ref, `$/evidenceLocators/${index}/ref`),
      digest: locator.digest,
    }),
  );
  const locatorRefs = new Set(locators.map((entry) => `${entry.ref}\0${entry.digest}`));
  const anchorIds = new Set<string>();
  const anchorEvidence = value.anchorEvidence.map((anchor, index) => {
    const path = `$/anchorEvidence/${index}`;
    if (anchorIds.has(anchor.anchorId)) fail("relation", `${path}/anchorId`);
    anchorIds.add(anchor.anchorId);
    const references = anchor.evidenceRefs.map((reference, refIndex) => {
      const refPath = `${path}/evidenceRefs/${refIndex}`;
      const admitted = Object.freeze({
        ref: parsePortableResourcePath(reference.ref, `${refPath}/ref`),
        digest: reference.digest,
      });
      if (!locatorRefs.has(`${admitted.ref}\0${admitted.digest}`)) {
        fail("relation", refPath);
      }
      return admitted;
    });
    return Object.freeze({
      anchorId: anchor.anchorId,
      evidenceRefs: Object.freeze(references),
    });
  });
  return Object.freeze({
    outcome: value.outcome,
    summary: text(value.summary, "$/summary"),
    repositoryChange: Object.freeze({
      repositoryId: change.repositoryId,
      disposition: change.disposition,
      branch: change.branch,
      commits: Object.freeze(commits),
    }),
    evidenceLocators: Object.freeze(locators),
    verification: textList(value.verification, "$/verification"),
    risks: textList(value.risks, "$/risks"),
    anchorEvidence: Object.freeze(anchorEvidence),
  });
}

/**
 * 摘要的基：每个记录版本恰好是它自己的成员。版本 1 的基里没有新加的两项，所以 1.4 之前写下的报告摘要
 * 一个字节不变——结果、评审单元与决定里引用它的摘要也都不变。
 */
function reportBasis(
  value: Omit<ImplementationTargetResultReport, "reportDigest">,
): Omit<ImplementationTargetResultReport, "reportDigest"> {
  const common = {
    kind: REPORT_KIND,
    outcome: value.outcome,
    summary: value.summary,
    repositoryChange: value.repositoryChange,
    evidenceLocators: value.evidenceLocators,
    verification: value.verification,
    risks: value.risks,
    anchorEvidence: value.anchorEvidence,
    reportedAt: value.reportedAt,
  };
  if (value.schemaVersion === LEGACY_REPORT_SCHEMA_VERSION) {
    return { ...common, schemaVersion: LEGACY_REPORT_SCHEMA_VERSION };
  }
  if (value.anchorResults === undefined || value.outsideInstructions === undefined) {
    fail("relation", "$/schemaVersion");
  }
  return {
    ...common,
    schemaVersion: REPORT_SCHEMA_VERSION,
    anchorResults: value.anchorResults,
    outsideInstructions: value.outsideInstructions,
  };
}

export function parseImplementationTargetResultReport(
  value: unknown,
): Readonly<ImplementationTargetResultReport> {
  const json = parseJsonValue(value, "$report");
  const legacy =
    json !== null &&
    typeof json === "object" &&
    !Array.isArray(json) &&
    (json as JsonObject).schemaVersion === LEGACY_REPORT_SCHEMA_VERSION;
  const validated = legacy ? validateLegacyWire(json) : validateWire(json);
  if (!validated.ok) fail("schema", validated.path);
  const wire = validated.value;
  const common = {
    outcome: wire.outcome,
    summary: wire.summary,
    repositoryChange: wire.repositoryChange,
    evidenceLocators: wire.evidenceLocators,
    verification: wire.verification,
    risks: wire.risks,
    anchorEvidence: wire.anchorEvidence,
  };
  const reportedAt = parseUtcInstant(wire.reportedAt, "$/reportedAt");
  const basis =
    wire.schemaVersion === LEGACY_REPORT_SCHEMA_VERSION
      ? reportBasis({
          kind: REPORT_KIND,
          schemaVersion: LEGACY_REPORT_SCHEMA_VERSION,
          ...parseCommonContent(common),
          reportedAt,
        })
      : reportBasis({
          kind: REPORT_KIND,
          schemaVersion: REPORT_SCHEMA_VERSION,
          ...parseImplementationTargetResultReportContent({
            ...common,
            anchorResults: wire.anchorResults,
            outsideInstructions: wire.outsideInstructions,
          }),
          reportedAt,
        });
  const reportDigest = wire.reportDigest;
  if (computeCanonicalJsonSha256Digest(basis) !== reportDigest) {
    fail("digest", "$/reportDigest");
  }
  return Object.freeze({ ...basis, reportDigest });
}

export function createImplementationTargetResultReport(
  contentValue: ImplementationTargetResultReportContentInput,
  options: CreateImplementationTargetResultReportOptions = {},
): Readonly<ImplementationTargetResultReport> {
  const content = parseImplementationTargetResultReportContent(contentValue);
  const reportedAt = readUtcWallClock(options.clock);
  const basis = reportBasis({
    kind: REPORT_KIND,
    schemaVersion: REPORT_SCHEMA_VERSION,
    ...content,
    reportedAt,
  });
  return parseImplementationTargetResultReport({
    ...basis,
    reportDigest: computeCanonicalJsonSha256Digest(basis),
  });
}
