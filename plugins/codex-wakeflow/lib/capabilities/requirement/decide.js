import { REQUIRED_REQUIREMENT_SECTIONS, REQUIREMENT_SUMMARY_ANCHORS, resolveRequirementSectionAnchor, } from "../../contracts/vocabulary/requirement-sections.js";
import { computeCanonicalJsonSha256Digest } from "../../foundation/crypto/canonical-json-sha256.js";
import { parseJsonValue } from "../../foundation/data/json-value.js";
import { truncateToCodePoints } from "../../foundation/text/bounded-text.js";
import { deriveDurableId } from "../../kernel/ids.js";
import { markdownSectionBodyDigest, normalizeMarkdownAnchor, parseMarkdownListItems, parseMarkdownSections, } from "../../kernel/markdown-sections.js";
import { scanPrivacy } from "../../kernel/privacy-scan.js";
import { parseAcceptanceCriteria } from "../../governance/ledger/requirement-acceptance.js";
const SUMMARY_TEXT_MAXIMUM = 4000;
const PRIVACY_BLOCKER_MAXIMUM = 32;
/** 隐私命中（只有凭证类，ADR-0031）只报位置与类别，从不回显命中文本。 */
export function privacyBlockers(label, text) {
    return scanPrivacy(text)
        .slice(0, PRIVACY_BLOCKER_MAXIMUM)
        .map((finding) => `privacy-violation:${label}:${finding.line}:${finding.kind}`);
}
const BLOCKERS_MAXIMUM = 64;
function sectionsOf(document) {
    const recorded = [];
    const bodies = new Map();
    const duplicates = [];
    for (const section of parseMarkdownSections(document.text)) {
        const anchor = resolveRequirementSectionAnchor(section.heading) ?? normalizeMarkdownAnchor(section.heading);
        if (anchor === null)
            continue;
        if (bodies.has(anchor)) {
            duplicates.push(`duplicate-section:${document.path}#${anchor}`);
            continue;
        }
        bodies.set(anchor, section.body);
        recorded.push(Object.freeze({
            path: document.path,
            anchor,
            heading: section.heading,
            line: section.line,
            bodyDigest: markdownSectionBodyDigest(section.body),
        }));
    }
    return Object.freeze({
        recorded: Object.freeze(recorded),
        bodies,
        duplicates: Object.freeze(duplicates),
    });
}
function requiredAnchors(demandType, role) {
    const table = REQUIRED_REQUIREMENT_SECTIONS[demandType];
    return role === "requirement" ? table.requirement : role === "landing" ? table.landing : [];
}
function summaryText(body) {
    // 按码点截断（Codex 审阅 R-ROOT-05）：Schema 的上限按码点，公开结果要求 well-formed。
    return truncateToCodePoints(body, SUMMARY_TEXT_MAXIMUM);
}
function missingSectionsOf(demandType, document, parsed) {
    return requiredAnchors(demandType, document.role)
        .filter((anchor) => (parsed.bodies.get(anchor) ?? "").length === 0)
        .map((anchor) => Object.freeze({ path: document.path, anchor }));
}
function summaryOf(document, parsed) {
    if (document.role === "attachment")
        return [];
    return parsed.recorded
        .filter((section) => REQUIREMENT_SUMMARY_ANCHORS.includes(section.anchor))
        .map((section) => Object.freeze({
        path: document.path,
        anchor: section.anchor,
        heading: section.heading,
        text: summaryText(sectionSummaryBody(section.anchor, parsed.bodies.get(section.anchor) ?? "")),
    }));
}
/** "默认与假设"一节的锚点（1.4.8）：可选章节，带了进确认摘要，没带时摘要里由 Wakeflow 印一行。 */
const DEFAULTS_AND_ASSUMPTIONS_ANCHOR = "defaults-and-assumptions";
/**
 * 摘要里按解析出的条目展示的章节与条目前缀。验收标准是 `ac-N`，任务包的验收锚点引用它；交给 Controller
 * 直接决定的事项是 `cd-N`（ADR-0011 的 2026-11-30 补记），评审决定的 `delegatedItems` 点名它；默认与假设是
 * `da-N`（1.4.8）——没有记录引用它，编号是让使用者在确认时说得出"da-2 不对"。
 */
const SUMMARY_ITEM_PREFIXES = new Map([
    ["acceptance-criteria", "ac"],
    ["controller-decisions", "cd"],
    [DEFAULTS_AND_ASSUMPTIONS_ANCHOR, "da"],
]);
/**
 * 这几节在确认摘要里按解析出的条目展示（`ac-1: …`、`cd-1: …`、`da-1: …`），而不是原文：用户确认的就是
 * 之后被引用、被点名的那份列表；原文里缩进、编号与解析结果不一致时，差异在确认前就看得见（§13.161 B4-2）。
 * 没有写成列表的正文原样展示。
 */
function sectionSummaryBody(anchor, body) {
    const prefix = SUMMARY_ITEM_PREFIXES.get(anchor);
    if (prefix === undefined)
        return body;
    const items = parseMarkdownListItems(body, prefix);
    return items.length === 0 ? body : items.map((item) => `${item.itemId}: ${item.text}`).join("\n");
}
/** 那一节缺席时摘要里的那一行，按工作区的呈现语言。 */
const DEFAULTS_AND_ASSUMPTIONS_NOT_LISTED = Object.freeze({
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
export function summaryWithDefaultsAndAssumptions(sections, requirementPath, language) {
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
function confirmationDigestOf(document, parsed) {
    if (document.role !== "requirement")
        return null;
    const section = parsed.recorded.find((entry) => entry.anchor === "user-confirmation");
    if (section === undefined || (parsed.bodies.get("user-confirmation") ?? "").length === 0)
        return null;
    return section.bodyDigest;
}
/** 切分全部文档，按 demandType 报缺章，抽出确认点 1 的摘要与用户确认节摘要。 */
export function analyzePackageDocuments(demandType, title, documents) {
    const sections = [];
    const missing = [];
    const summary = [];
    const blockers = [...privacyBlockers("title", title)];
    let privacyHit = blockers.length > 0;
    let confirmationSectionDigest = null;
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
        if (document.role === "requirement" &&
            demandType !== "research" &&
            parseAcceptanceCriteria(document.text).length === 0) {
            blockers.push(`acceptance-criteria-empty:${document.path}`);
        }
    }
    return Object.freeze({
        sections: Object.freeze(sections),
        missing: Object.freeze(missing),
        summary: Object.freeze(summary),
        privacyHit,
        confirmationSectionDigest,
        blockers: Object.freeze(blockers),
    });
}
/**
 * supplement 包与父需求的关系（Q7 裁决，1.3.0）。supplement 包必须说出它补充哪个需求；父需求是 Demand 的
 * 源需求，所以不能是另一个 supplement，也不能是没有实现的 research；测试模式随父需求——并入的 Demand 的测试
 * 决策在创建时已经冻结，补充包换不了它。
 */
export function deriveSupplementBlockers(input) {
    if (input.demandType !== "supplement") {
        return input.supplements === null ? [] : ["supplements-demand-type"];
    }
    if (input.supplements === null)
        return ["supplements-required"];
    if (input.supplements === "unknown")
        return ["supplements-unknown"];
    const blockers = [];
    if (input.supplements.demandType === "supplement" ||
        input.supplements.demandType === "research") {
        blockers.push(`supplements-parent-type:${input.supplements.demandType}`);
    }
    if (input.supplements.testingDecisionMode !== input.testingDecisionMode) {
        blockers.push(`supplements-testing-mode:${input.supplements.testingDecisionMode}`);
    }
    return blockers;
}
const BLOCKER_TEXT_MAXIMUM = 256;
/** 阻塞项带文档路径，路径可到 1024 码点；按结果 Schema 的 256 码点上限截断并加省略号。 */
function boundedBlocker(blocker) {
    return truncateToCodePoints(blocker, BLOCKER_TEXT_MAXIMUM);
}
/** 披露判定独立于诊断展示；只有后者受 64 项上限约束。 */
export function derivePublishAssessment(input) {
    const headerPrivacy = input.headerTexts.flatMap((entry) => privacyBlockers(entry.label, entry.text));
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
    if (input.supersedes === "unknown")
        blockers.push("supersedes-unknown");
    blockers.push(...deriveSupplementBlockers(input));
    return Object.freeze({
        privacyHit: input.analysis.privacyHit || headerPrivacy.length > 0,
        blockers: Object.freeze([...new Set(blockers.map(boundedBlocker))].slice(0, BLOCKERS_MAXIMUM)),
    });
}
/** requirementId 由内容确定性派生：同内容同标识，改内容即新包。 */
export function deriveRequirementId(input) {
    const digest = computeCanonicalJsonSha256Digest(parseJsonValue({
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
    }, "$identity"));
    return deriveDurableId("requirement", "requirement-package", digest);
}
/** activate 与 withdraw 的阻塞项：包存在、摘要相符、状态允许。 */
export function deriveClaimTransitionBlockers(action, current, expectedStateDigest) {
    if (current === null)
        return Object.freeze(["package-unknown"]);
    const blockers = [];
    if (current.digest !== expectedStateDigest)
        blockers.push("claim-state-drift");
    const allowed = action === "activate" ? ["parked"] : ["pending", "parked"];
    if (!allowed.includes(current.state.status))
        blockers.push(`claim-status:${current.state.status}`);
    return Object.freeze(blockers);
}
