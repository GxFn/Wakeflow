import {
  type RequirementSectionAnchor,
  resolveRequirementSectionAnchor,
} from "../../contracts/vocabulary/requirement-sections.js";
import {
  normalizeMarkdownAnchor,
  parseMarkdownListItems,
  parseMarkdownSections,
} from "../../kernel/markdown-sections.js";

export interface AcceptanceCriterion {
  readonly itemId: string;
  readonly text: string;
}

/** 交给 Controller 直接决定的一条事项（`cd-N`，ADR-0011 的 2026-11-30 补记）。 */
export interface ControllerDecisionItem {
  readonly itemId: string;
  readonly text: string;
}

/**
 * 需求正文里一个可引用章节的顶层条目：`anchorOf` 把标题认成锚点，取第一个认成 `anchor` 的章节，条目按
 * 顶层列表顺序编号。没有这一节，或者这一节没有写成列表，返回空。
 */
function parseSectionItems(
  requirementText: string,
  anchor: RequirementSectionAnchor,
  prefix: string,
  anchorOf: (heading: string) => string | null,
): readonly Readonly<{ itemId: string; text: string }>[] {
  const section = parseMarkdownSections(requirementText).find(
    (candidate) => anchorOf(candidate.heading) === anchor,
  );
  if (section === undefined) return Object.freeze([]);
  return Object.freeze(
    parseMarkdownListItems(section.body, prefix).map((item) =>
      Object.freeze({ itemId: item.itemId, text: item.text }),
    ),
  );
}

/** 发布、规划与完成共用的验收语法；itemId 按不可变需求正文的顶层列表顺序生成。只认标题别名。 */
export function parseAcceptanceCriteria(requirementText: string): readonly AcceptanceCriterion[] {
  return parseSectionItems(
    requirementText,
    "acceptance-criteria",
    "ac",
    resolveRequirementSectionAnchor,
  );
}

/**
 * 需求里交给 Controller 直接决定的事项：评审决定的 `delegatedItems` 只能点名这里有的条目（1.4.8）。
 * 标题按发布时切章的同一条规则认（别名，认不出再按标题派生锚点），所以这里的 `cd-N` 就是使用者在确认
 * 摘要里看到的那一份；需求没有这一节时一条都没有。
 */
export function parseControllerDecisionItems(
  requirementText: string,
): readonly ControllerDecisionItem[] {
  return parseSectionItems(
    requirementText,
    "controller-decisions",
    "cd",
    (heading) => resolveRequirementSectionAnchor(heading) ?? normalizeMarkdownAnchor(heading),
  );
}

/**
 * 一条验收标准在阻塞项、门明细与覆盖清单里的写法：源需求的条目是 `ac-N`；并入 Demand 的 supplement 包
 * （Q7 裁决）各自编号，写作 `<requirementId>/ac-N`。
 */
export function acceptanceCriterionLabel(requirementId: string | null, itemId: string): string {
  return requirementId === null ? itemId : `${requirementId}/${itemId}`;
}
