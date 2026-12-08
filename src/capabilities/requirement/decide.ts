import type { WakeflowPresentationLanguage } from "../../configuration/wakeflow-config.js";
import type { WakeflowDurableId } from "../../contracts/identity/wakeflow-durable-id.js";
import {
  REQUIRED_REQUIREMENT_SECTIONS,
  REQUIREMENT_SUMMARY_ANCHORS,
  type RequirementDemandType,
  type RequirementDocumentRole,
  resolveRequirementSectionAnchor,
} from "../../contracts/vocabulary/requirement-sections.js";
import { realEnvironmentCriteriaBlockers } from "../../contracts/vocabulary/test-step-vocabulary.js";
import { computeCanonicalJsonSha256Digest } from "../../foundation/crypto/canonical-json-sha256.js";
import type { Sha256Digest } from "../../foundation/crypto/sha256.js";
import { parseJsonValue } from "../../foundation/data/json-value.js";
import type { PortableResourcePath } from "../../foundation/filesystem/portable-resource-path.js";
import { truncateToCodePoints } from "../../foundation/text/bounded-text.js";
import { deriveDurableId } from "../../kernel/ids.js";
import {
  markdownSectionBodyDigest,
  normalizeMarkdownAnchor,
  parseMarkdownListItems,
  parseMarkdownSections,
} from "../../kernel/markdown-sections.js";
import { scanPrivacy } from "../../kernel/privacy-scan.js";
import { parseAcceptanceCriteria } from "../../governance/ledger/requirement-acceptance.js";
import {
  type RequirementClaimState,
  type RequirementClaimStatus,
  type RequirementWithdrawalCause,
  requirementWithdrawalCause,
} from "../../governance/ledger/requirement-board.js";

/**
 * Wakeflow Capabilities / Requirement：纯决定。
 *
 * 输入是读好的文档文本与看板状态，输出是章节、缺章、摘要、阻塞与确定性标识；
 * 不读文件、不看时钟。认领状态的转移是内核纯函数，这里只判定能否转移。
 */

export interface PackageDocumentText {
  readonly role: RequirementDocumentRole;
  readonly path: PortableResourcePath;
  readonly text: string;
  readonly digest: Sha256Digest;
}

export interface RecordSection {
  readonly path: PortableResourcePath;
  readonly anchor: string;
  readonly heading: string;
  readonly line: number;
  readonly bodyDigest: Sha256Digest;
}

export interface SummarySection {
  readonly path: PortableResourcePath;
  readonly anchor: string;
  readonly heading: string;
  readonly text: string;
}

export interface MissingSection {
  readonly path: PortableResourcePath;
  readonly anchor: string;
}

export interface PackageAnalysis {
  readonly sections: readonly RecordSection[];
  readonly missing: readonly MissingSection[];
  readonly summary: readonly SummarySection[];
  /** 独立的披露判定；不从有界的诊断展示列表反推。 */
  readonly privacyHit: boolean;
  /** requirement.md 用户确认节正文的摘要；缺节或空节为 `null`。 */
  readonly confirmationSectionDigest: Sha256Digest | null;
  /** requirement 文档验收标准一节解析出的条目数（与规划、覆盖读的是同一个解析）。 */
  readonly acceptanceCriteriaCount: number;
  /** 阻塞项：重复章节与隐私命中。 */
  readonly blockers: readonly string[];
}

/**
 * 确认摘要的两个上限（1.4.11 B4，按码点）：每一节至多 12,000，各节正文加测试决策的头部摘要合计至多 24,000。
 * 依据是真实宿主上的测量：按走查的写法，20 条验收标准的包合计约 12,000 至 15,250，测试决策一节 4,700 至 8,000；
 * 合计到上限的结果约 25,600 个字符，在实测整份直接给到会话的范围之内。结果 Schema 每一节的 `maxLength` 跟着第一个数。
 */
export const SUMMARY_SECTION_MAXIMUM = 12_000;
export const SUMMARY_TOTAL_MAXIMUM = 24_000;
const PRIVACY_BLOCKER_MAXIMUM = 32;

/** 隐私命中（只有凭证类，ADR-0031）只报位置与类别，从不回显命中文本。 */
export function privacyBlockers(label: string, text: string): readonly string[] {
  return scanPrivacy(text)
    .slice(0, PRIVACY_BLOCKER_MAXIMUM)
    .map((finding) => `privacy-violation:${label}:${finding.line}:${finding.kind}`);
}

const BLOCKERS_MAXIMUM = 64;

interface DocumentSections {
  readonly recorded: readonly RecordSection[];
  readonly bodies: ReadonlyMap<string, string>;
  readonly duplicates: readonly string[];
}

function sectionsOf(document: PackageDocumentText): DocumentSections {
  const recorded: RecordSection[] = [];
  const bodies = new Map<string, string>();
  const duplicates: string[] = [];
  for (const section of parseMarkdownSections(document.text)) {
    const anchor =
      resolveRequirementSectionAnchor(section.heading) ?? normalizeMarkdownAnchor(section.heading);
    if (anchor === null) continue;
    if (bodies.has(anchor)) {
      duplicates.push(`duplicate-section:${document.path}#${anchor}`);
      continue;
    }
    bodies.set(anchor, section.body);
    recorded.push(
      Object.freeze({
        path: document.path,
        anchor,
        heading: section.heading,
        line: section.line,
        bodyDigest: markdownSectionBodyDigest(section.body),
      }),
    );
  }
  return Object.freeze({
    recorded: Object.freeze(recorded),
    bodies,
    duplicates: Object.freeze(duplicates),
  });
}

function requiredAnchors(demandType: RequirementDemandType, role: RequirementDocumentRole) {
  const table = REQUIRED_REQUIREMENT_SECTIONS[demandType];
  return role === "requirement" ? table.requirement : role === "landing" ? table.landing : [];
}

function missingSectionsOf(
  demandType: RequirementDemandType,
  document: PackageDocumentText,
  parsed: DocumentSections,
): readonly MissingSection[] {
  return requiredAnchors(demandType, document.role)
    .filter((anchor) => (parsed.bodies.get(anchor) ?? "").length === 0)
    .map((anchor) => Object.freeze({ path: document.path, anchor }));
}

function summaryOf(
  document: PackageDocumentText,
  parsed: DocumentSections,
): readonly SummarySection[] {
  if (document.role === "attachment") return [];
  return parsed.recorded
    .filter((section) =>
      (REQUIREMENT_SUMMARY_ANCHORS as readonly string[]).includes(section.anchor),
    )
    .map((section) => {
      const body = parsed.bodies.get(section.anchor) ?? "";
      return Object.freeze({
        path: document.path,
        anchor: section.anchor,
        heading: section.heading,
        // 整节正文：上限与截断在 `boundSummarySections`，那里同时给出阻塞项。
        text: criteriaUnderOtherHeading(section) ? body : sectionSummaryBody(section.anchor, body),
      });
    });
}

/**
 * 验收标准只从别名标题下解析（`parseAcceptanceCriteria`，有意如此）；派生锚点碰巧也是 acceptance-criteria
 * 的标题（如 `Acceptance-Criteria`）下，摘要原样列正文、不编 `ac-N`，与说它空的阻塞项一致（L05 C5）。
 */
function criteriaUnderOtherHeading(section: RecordSection): boolean {
  return (
    section.anchor === "acceptance-criteria" &&
    resolveRequirementSectionAnchor(section.heading) === null
  );
}

export interface BoundedSummary {
  readonly sections: readonly SummarySection[];
  readonly blockers: readonly string[];
}

/**
 * 确认摘要的上限（1.4.11 B4）：只有每一节的上限截断——超出的那一节照旧以省略号结尾，并给阻塞项
 * `summary-section-truncated:<path>#<anchor>`；截完之后再看合计（各节正文加测试决策的头部摘要，使用者确认的
 * 就是这一整页），超出时只给一个阻塞项 `summary-total-exceeded`，不去缩短或清空后面的节（测试决策写在最后，
 * 按次序分配会先把它挤没）。任何一个阻塞项都让预览停在 blocked、拿不到 `planDigest`，带不带确认时间都一样：
 * 截过的一页不能被确认。按码点计（Schema 的上限按码点，公开结果要求 well-formed）。
 */
export function boundSummarySections(
  sections: readonly SummarySection[],
  testingDecisionSummary: string,
  effects: readonly PublicationEffect[] = [],
): BoundedSummary {
  const blockers: string[] = [];
  const bounded = sections.map((section) => {
    const text = truncateToCodePoints(section.text, SUMMARY_SECTION_MAXIMUM);
    if (text === section.text) return section;
    blockers.push(`summary-section-truncated:${section.path}#${section.anchor}`);
    return Object.freeze({ ...section, text });
  });
  const total = [
    ...bounded.map((section) => section.text),
    testingDecisionSummary,
    ...effects.map((effect) => effect.text),
  ].reduce((sum, text) => sum + Array.from(text).length, 0);
  if (total > SUMMARY_TOTAL_MAXIMUM) blockers.push("summary-total-exceeded");
  return Object.freeze({ sections: Object.freeze(bounded), blockers: Object.freeze(blockers) });
}

/** "默认与假设"一节的锚点（1.4.8）：可选章节，带了进确认摘要，没带时摘要里由 Wakeflow 印一行。 */
const DEFAULTS_AND_ASSUMPTIONS_ANCHOR = "defaults-and-assumptions";

/**
 * 摘要里按解析出的条目展示的章节与条目前缀。验收标准是 `ac-N`，任务包的验收锚点引用它；交给 Controller
 * 直接决定的事项是 `cd-N`（ADR-0011 的 2026-11-30 补记），评审决定的 `delegatedItems` 点名它；默认与假设是
 * `da-N`（1.4.8）——没有记录引用它，编号是让使用者在确认时说得出"da-2 不对"。
 */
const SUMMARY_ITEM_PREFIXES: ReadonlyMap<string, string> = new Map([
  ["acceptance-criteria", "ac"],
  ["controller-decisions", "cd"],
  [DEFAULTS_AND_ASSUMPTIONS_ANCHOR, "da"],
]);

/**
 * 这几节在确认摘要里按解析出的条目展示（`ac-1: …`、`cd-1: …`、`da-1: …`），而不是原文：用户确认的就是
 * 之后被引用、被点名的那份列表；原文里缩进、编号与解析结果不一致时，差异在确认前就看得见（§13.161 B4-2）。
 * 没有写成列表的正文原样展示。
 */
function sectionSummaryBody(anchor: string, body: string): string {
  const prefix = SUMMARY_ITEM_PREFIXES.get(anchor);
  if (prefix === undefined) return body;
  const items = parseMarkdownListItems(body, prefix);
  return items.length === 0 ? body : items.map((item) => `${item.itemId}: ${item.text}`).join("\n");
}

/** 那一节缺席时摘要里的那一行，按工作区的呈现语言。 */
const DEFAULTS_AND_ASSUMPTIONS_NOT_LISTED: Readonly<
  Record<WakeflowPresentationLanguage, Readonly<{ heading: string; text: string }>>
> = Object.freeze({
  en: Object.freeze({ heading: "Defaults and assumptions", text: "None listed." }),
  "zh-Hans": Object.freeze({ heading: "默认与假设", text: "未列出默认与假设。" }),
});

/**
 * 发布预览交给使用者确认的摘要（1.4.8）：两份文档都没有"默认与假设"一节时，由 Wakeflow 在 requirement
 * 文档的章节之后（它一节都没进摘要时在最前面）补一行"未列出"。这一行是 Wakeflow 说的，不是 Design 写的：
 * Design 窗口把摘要原样给使用者看，所以拿着旧技能文字的长寿会话也印得出来；Design 把这一节写在了认不出
 * 的标题下面时，使用者确认之前就看见"未列出"。它站在缺席的那一节本该在的位置，不多占摘要的条数；记录的
 * `sections` 来自文档，从不含它。任何一份文档写了这一节（哪怕只在 landing 里）就原样返回。
 */
export function summaryWithDefaultsAndAssumptions(
  sections: readonly SummarySection[],
  requirementPath: PortableResourcePath,
  language: WakeflowPresentationLanguage,
): readonly SummarySection[] {
  if (sections.some((section) => section.anchor === DEFAULTS_AND_ASSUMPTIONS_ANCHOR)) {
    return sections;
  }
  const insertAt = sections.findLastIndex((section) => section.path === requirementPath) + 1;
  const notice = Object.freeze({
    path: requirementPath,
    anchor: DEFAULTS_AND_ASSUMPTIONS_ANCHOR,
    ...DEFAULTS_AND_ASSUMPTIONS_NOT_LISTED[language],
  });
  return Object.freeze([...sections.slice(0, insertAt), notice, ...sections.slice(insertAt)]);
}

function confirmationDigestOf(
  document: PackageDocumentText,
  parsed: DocumentSections,
): Sha256Digest | null {
  if (document.role !== "requirement") return null;
  const section = parsed.recorded.find((entry) => entry.anchor === "user-confirmation");
  if (section === undefined || (parsed.bodies.get("user-confirmation") ?? "").length === 0)
    return null;
  return section.bodyDigest;
}

/** 切分全部文档，按 demandType 报缺章，抽出确认点 1 的摘要与用户确认节摘要。 */
export function analyzePackageDocuments(
  demandType: RequirementDemandType,
  title: string,
  documents: readonly PackageDocumentText[],
): PackageAnalysis {
  const sections: RecordSection[] = [];
  const missing: MissingSection[] = [];
  const summary: SummarySection[] = [];
  const blockers: string[] = [...privacyBlockers("title", title)];
  let privacyHit = blockers.length > 0;
  let confirmationSectionDigest: Sha256Digest | null = null;
  let acceptanceCriteriaCount = 0;
  for (const document of documents) {
    const parsed = sectionsOf(document);
    sections.push(...parsed.recorded);
    const documentPrivacy = privacyBlockers(document.path, document.text);
    privacyHit ||= documentPrivacy.length > 0;
    blockers.push(...parsed.duplicates, ...documentPrivacy);
    missing.push(...missingSectionsOf(demandType, document, parsed));
    summary.push(...summaryOf(document, parsed));
    confirmationSectionDigest ??= confirmationDigestOf(document, parsed);
    // 只收紧新发布准入，不修改 v1 ledger 的历史章节读取合同。
    if (document.role === "requirement") {
      const criteria = parseAcceptanceCriteria(document.text).length;
      acceptanceCriteriaCount += criteria;
      if (demandType !== "research" && criteria === 0) {
        blockers.push(`acceptance-criteria-empty:${document.path}`);
      }
    }
  }
  return Object.freeze({
    sections: Object.freeze(sections),
    missing: Object.freeze(missing),
    summary: Object.freeze(summary),
    privacyHit,
    confirmationSectionDigest,
    acceptanceCriteriaCount,
    blockers: Object.freeze(blockers),
  });
}

export interface PublishBlockerInput {
  readonly analysis: PackageAnalysis;
  readonly demandType: RequirementDemandType;
  readonly testingDecisionMode: "controller-only" | "real-environment" | "not-applicable";
  readonly confirmedAt: string | null;
  /** 请求了 supersedes 但看板上没有该包时为 `"unknown"`；未请求为 `null`。 */
  readonly supersedes: RequirementClaimState | null | "unknown";
  /**
   * supplement 包补充的父需求（Q7 裁决）：没有请求为 `null`，Ledger 里没有那条记录为 `"unknown"`，否则是父记录
   * 里与它相关的三项事实。
   */
  readonly supplements: SupplementParentFacts | null | "unknown";
  /** 头部里进入记录或看板的自由文本：测试决策摘要、搁置触发条件。 */
  readonly headerTexts: readonly Readonly<{ readonly label: string; readonly text: string }>[];
  /** 确认摘要超了上限的阻塞项（`boundSummarySections`，1.4.11 B4）；省略即没有。 */
  readonly summaryBlockers?: readonly string[];
  /**
   * 这份包的记录已经以同样内容落地（同一请求的重放）：只读看板的阻塞项不再挡它，apply 走到记录那一步答
   * current（1.4.12 E2b 复审 M2）。省略即没有落地。
   */
  readonly landed?: boolean;
}

/** 父需求记录与它的看板状态里决定一个 supplement 包能不能挂上去的事实。 */
export interface SupplementParentFacts {
  readonly requirementId: string;
  readonly title: string;
  readonly demandType: RequirementDemandType;
  readonly testingDecisionMode: "controller-only" | "real-environment" | "not-applicable";
  /** 父需求的看板状态；看板上没有它为 null。 */
  readonly state: RequirementClaimState | null;
}

/**
 * supplement 包与父需求的关系（Q7 裁决，1.3.0）。supplement 包必须说出它补充哪个需求；父需求是 Demand 的
 * 源需求，所以不能是另一个 supplement，也不能是没有实现的 research；测试模式随父需求——并入的 Demand 的测试
 * 决策在创建时已经冻结，补充包换不了它。
 */
export function deriveSupplementBlockers(
  input: Pick<PublishBlockerInput, "demandType" | "testingDecisionMode" | "supplements" | "landed">,
): readonly string[] {
  if (input.demandType !== "supplement") {
    return input.supplements === null ? [] : ["supplements-demand-type"];
  }
  if (input.supplements === null) return ["supplements-required"];
  if (input.supplements === "unknown") return ["supplements-unknown"];
  const blockers: string[] = [];
  if (
    input.supplements.demandType === "supplement" ||
    input.supplements.demandType === "research"
  ) {
    blockers.push(`supplements-parent-type:${input.supplements.demandType}`);
  }
  if (input.supplements.testingDecisionMode !== input.testingDecisionMode) {
    blockers.push(`supplements-testing-mode:${input.supplements.testingDecisionMode}`);
  }
  const cause =
    input.supplements.state === null ? null : requirementWithdrawalCause(input.supplements.state);
  if (cause !== null && input.landed !== true)
    blockers.push(supplementParentWithdrawnBlocker(cause));
  return blockers;
}

/**
 * 撤回的父需求不会再有 Demand 完成它，上板的包既不能认领也不能并入（L05 D1）：阻塞项带上看得出出路的
 * 那一段——被替代的指向后继，取消的指向那个 Demand；Design 的撤回原文不回显。
 */
function supplementParentWithdrawnBlocker(cause: RequirementWithdrawalCause): string {
  switch (cause.kind) {
    case "superseded":
      return `supplements-parent-withdrawn:superseded-by:${cause.successorId}`;
    case "demand-cancelled":
      return `supplements-parent-withdrawn:demand-cancelled:${cause.demandId}`;
    case "withdrawn":
      return "supplements-parent-withdrawn";
  }
}

/** 确认摘要里说明这次应用除了上板还做什么的一行（1.4.12 E2b）。 */
export interface PublicationEffect {
  readonly kind: "supersedes" | "supplements" | "parked";
  readonly text: string;
}

type SupersedesCase =
  | Readonly<{ kind: "withdraws" | "withdrawn" }>
  | Readonly<{ kind: "claimed" | "archived"; demandId: string }>;
type SupplementsCase =
  | Readonly<{ kind: "waiting" | "withdrawn" }>
  | Readonly<{ kind: "attached" | "after"; demandId: string }>;

/**
 * apply 对被替代的包做什么：只撤回 pending 与 parked（`withdrawSuperseded`），认领中、归档与已撤回的保持原样
 * ——走到最后一支的只有已撤回的包。
 */
function supersedesCase(state: RequirementClaimState): SupersedesCase {
  if (state.status === "pending" || state.status === "parked") return { kind: "withdraws" };
  if (state.status === "claimed" && state.claim !== null) {
    return { kind: "claimed", demandId: state.claim.demandId };
  }
  if (state.status === "archived" && state.archive !== null) {
    return { kind: "archived", demandId: state.archive.demandId };
  }
  return { kind: "withdrawn" };
}

/**
 * 发布计划记下使用者确认的那句对被替代的包做什么（1.4.12 E2b 复审 M1）：pending 或 parked 时撤回；已经被
 * 这一份撤回（落地之后的重放）也记撤回，计划摘要不变、重放答 current；别的保持原样。看板在预览与应用之间
 * 改了这一项，计划摘要随之改变，apply 以 `plan-drift` 拒绝，而不是做一件确认时没说的事。
 */
export function supersededDisposition(
  state: RequirementClaimState,
  successorId: string,
): "withdraw" | "keep" {
  if (state.status === "pending" || state.status === "parked") return "withdraw";
  const cause = requirementWithdrawalCause(state);
  return cause?.kind === "superseded" && cause.successorId === successorId ? "withdraw" : "keep";
}

/** 工作交给谁：父需求归档时是归档它的 Demand（`supplementAttachTarget`），认领中是将来完成它的那个。 */
function supplementsCase(state: RequirementClaimState | null): SupplementsCase {
  if (state?.status === "archived" && state.archive !== null) {
    return { kind: "attached", demandId: state.archive.demandId };
  }
  if (state?.status === "claimed" && state.claim !== null) {
    return { kind: "after", demandId: state.claim.demandId };
  }
  return state?.status === "withdrawn" ? { kind: "withdrawn" } : { kind: "waiting" };
}

interface PublicationEffectWords {
  readonly supersedes: (title: string, id: string, c: SupersedesCase) => string;
  readonly supplements: (title: string, id: string, c: SupplementsCase) => string;
  readonly parked: (trigger: string) => string;
}

// 补充的工作由 Controller 以续接交给那个 Demand（`wakeflow_continue_demand`），apply 只是上板：说"交给"，不说
// "并入"（复审 N3）。认领中的父需求的 Demand 若被取消，父需求随之撤回，这份工作就没人接（复审 S6）。
const PUBLICATION_EFFECT_WORDS: Readonly<
  Record<WakeflowPresentationLanguage, PublicationEffectWords>
> = Object.freeze({
  en: Object.freeze<PublicationEffectWords>({
    supersedes: (title, id, c) => {
      const head = `Replaces "${title}" (${id})`;
      switch (c.kind) {
        case "withdraws":
          return `${head}: applying this withdraws it from the board.`;
        case "claimed":
          return `${head}, which Demand ${c.demandId} has claimed: applying this leaves it as it is, and this package should be claimed only after that Demand is completed or cancelled.`;
        case "archived":
          return `${head}, which Demand ${c.demandId} completed: applying this leaves it as it is.`;
        case "withdrawn":
          return `${head}, which is withdrawn: applying this leaves it as it is.`;
      }
    },
    supplements: (title, id, c) => {
      const head = `Adds to "${title}" (${id})`;
      switch (c.kind) {
        case "attached":
          return `${head}: this work goes to Demand ${c.demandId}, which completed that requirement.`;
        case "after":
          return `${head}: this work goes to Demand ${c.demandId} after that Demand completes it; if that Demand is cancelled, no Demand takes this work: Design withdraws or republishes it.`;
        case "waiting":
          return `${head}: this work goes to the Demand that completes that requirement, once one has.`;
        case "withdrawn":
          return `${head}, which is withdrawn: no Demand will ever take this work.`;
      }
    },
    parked: (trigger) => `Parked on the board until: ${trigger}`,
  }),
  "zh-Hans": Object.freeze<PublicationEffectWords>({
    supersedes: (title, id, c) => {
      const head = `替代“${title}”（${id}）`;
      switch (c.kind) {
        case "withdraws":
          return `${head}：应用后它从看板撤回。`;
        case "claimed":
          return `${head}，它已由 Demand ${c.demandId} 认领：应用后它保持原样，本包应等那个 Demand 完成或取消之后再认领。`;
        case "archived":
          return `${head}，它已由 Demand ${c.demandId} 完成：应用后它保持原样。`;
        case "withdrawn":
          return `${head}，它已撤回：应用后它保持原样。`;
      }
    },
    supplements: (title, id, c) => {
      const head = `补充“${title}”（${id}）`;
      switch (c.kind) {
        case "attached":
          return `${head}：这份工作交给完成了那个需求的 Demand ${c.demandId}。`;
        case "after":
          return `${head}：这份工作在 Demand ${c.demandId} 完成那个需求之后交给它；那个 Demand 若被取消，没有 Demand 会接这份工作：由 Design 撤回或重新发布本包。`;
        case "waiting":
          return `${head}：这份工作交给将来完成那个需求的 Demand。`;
        case "withdrawn":
          return `${head}，它已撤回：没有 Demand 会接这份工作。`;
      }
    },
    parked: (trigger) => `在看板上搁置，直到：${trigger}`,
  }),
});

/**
 * 确认摘要里这次应用的效果（1.4.12 E2b，L05 G1）：替代哪个包、它会怎样，补充哪个需求、工作交给谁，
 * 搁置到什么时候。只是投影：从请求与看板读出、由 Wakeflow 按工作区语言说出；文字不进计划与它的摘要，也不进
 * 记录（计划只记下对被替代包的处置，`supersededDisposition`）；三项都没有时为空，摘要就没有这一项。父需求或
 * 被替代的包查不到时不说（阻塞项会说）。
 */
export function derivePublicationEffects(
  input: Pick<PublishBlockerInput, "supersedes" | "supplements"> &
    Readonly<{ parkedTrigger: string | undefined }>,
  language: WakeflowPresentationLanguage,
): readonly PublicationEffect[] {
  const words = PUBLICATION_EFFECT_WORDS[language];
  const effects: PublicationEffect[] = [];
  const replaced = input.supersedes;
  if (replaced !== null && replaced !== "unknown") {
    const text = words.supersedes(replaced.title, replaced.requirementId, supersedesCase(replaced));
    effects.push(Object.freeze({ kind: "supersedes", text }));
  }
  const parent = input.supplements;
  if (parent !== null && parent !== "unknown") {
    const text = words.supplements(
      parent.title,
      parent.requirementId,
      supplementsCase(parent.state),
    );
    effects.push(Object.freeze({ kind: "supplements", text }));
  }
  if (input.parkedTrigger !== undefined) {
    effects.push(Object.freeze({ kind: "parked", text: words.parked(input.parkedTrigger) }));
  }
  return Object.freeze(effects);
}

const BLOCKER_TEXT_MAXIMUM = 256;

/** 阻塞项带文档路径，路径可到 1024 码点；按结果 Schema 的 256 码点上限截断并加省略号。 */
function boundedBlocker(blocker: string): string {
  return truncateToCodePoints(blocker, BLOCKER_TEXT_MAXIMUM);
}

/** 披露判定独立于诊断展示；只有后者受 64 项上限约束。 */
export function derivePublishAssessment(input: Readonly<PublishBlockerInput>): Readonly<{
  readonly privacyHit: boolean;
  readonly blockers: readonly string[];
}> {
  const headerPrivacy = input.headerTexts.flatMap((entry) =>
    privacyBlockers(entry.label, entry.text),
  );
  const blockers = [
    ...input.analysis.blockers,
    ...headerPrivacy,
    ...input.analysis.missing.map((entry) => `missing-section:${entry.path}#${entry.anchor}`),
  ];
  if (input.confirmedAt === null || input.analysis.confirmationSectionDigest === null) {
    blockers.push("user-confirmation-missing");
  }
  if ((input.demandType === "research") !== (input.testingDecisionMode === "not-applicable")) {
    blockers.push("testing-decision-mode");
  }
  if (input.supersedes === "unknown") blockers.push("supersedes-unknown");
  blockers.push(...deriveSupplementBlockers(input));
  // 真实环境测试的合同每条标准恰好一步、至多 20 步（1.4.11）：超了的包到测试规划才走不下去，在预览就挡住。
  if (input.testingDecisionMode === "real-environment") {
    blockers.push(...realEnvironmentCriteriaBlockers(input.analysis.acceptanceCriteriaCount));
  }
  blockers.push(...(input.summaryBlockers ?? []));
  return Object.freeze({
    privacyHit: input.analysis.privacyHit || headerPrivacy.length > 0,
    blockers: Object.freeze([...new Set(blockers.map(boundedBlocker))].slice(0, BLOCKERS_MAXIMUM)),
  });
}

export interface RequirementIdentityInput {
  readonly programId: string;
  readonly designSurfaceId: string;
  readonly title: string;
  readonly demandType: RequirementDemandType;
  readonly priority: string;
  readonly originWindowId: string;
  readonly testingDecision: Readonly<{ readonly mode: string; readonly summary: string }>;
  readonly taskPlanReview: string;
  readonly supersedes: string | null;
  /** supplement 包补充的父需求；其他包为 null，不进标识的输入（旧包的标识不变）。 */
  readonly supplements: string | null;
  readonly parkedTrigger: string | null;
  readonly documents: readonly PackageDocumentText[];
  readonly confirmedAt: string;
  readonly confirmationSectionDigest: Sha256Digest;
}

/** requirementId 由内容确定性派生：同内容同标识，改内容即新包。 */
export function deriveRequirementId(
  input: Readonly<RequirementIdentityInput>,
): WakeflowDurableId<"requirement"> {
  const digest = computeCanonicalJsonSha256Digest(
    parseJsonValue(
      {
        programId: input.programId,
        designSurfaceId: input.designSurfaceId,
        title: input.title,
        demandType: input.demandType,
        priority: input.priority,
        originWindowId: input.originWindowId,
        testingDecision: input.testingDecision,
        taskPlanReview: input.taskPlanReview,
        supersedes: input.supersedes,
        ...(input.supplements === null ? {} : { supplements: input.supplements }),
        parkedTrigger: input.parkedTrigger,
        confirmedAt: input.confirmedAt,
        documents: [...input.documents]
          .sort((left, right) => (left.path < right.path ? -1 : left.path > right.path ? 1 : 0))
          .map((document) => ({
            role: document.role,
            path: document.path,
            digest: document.digest,
          })),
        confirmationSectionDigest: input.confirmationSectionDigest,
      },
      "$identity",
    ),
  );
  return deriveDurableId("requirement", "requirement-package", digest);
}

export type ClaimAction = "activate" | "withdraw";

/** activate 与 withdraw 的阻塞项：包存在、摘要相符、状态允许。 */
export function deriveClaimTransitionBlockers(
  action: ClaimAction,
  current: Readonly<{
    readonly state: RequirementClaimState;
    readonly digest: Sha256Digest;
  }> | null,
  expectedStateDigest: string,
): readonly string[] {
  if (current === null) return Object.freeze(["package-unknown"]);
  const blockers: string[] = [];
  if (current.digest !== expectedStateDigest) blockers.push("claim-state-drift");
  const allowed: readonly RequirementClaimStatus[] =
    action === "activate" ? ["parked"] : ["pending", "parked"];
  if (!allowed.includes(current.state.status))
    blockers.push(`claim-status:${current.state.status}`);
  return Object.freeze(blockers);
}
