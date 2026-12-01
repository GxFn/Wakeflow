/**
 * Wakeflow Contracts / Vocabulary：需求包文档的章节词汇（ADR-0011 D3）。
 *
 * 章节以语言无关的锚点为键；标题按别名表识别，中英文都接受。每种 demandType 对
 * `requirement.md` 与 `landing.md` 各有一张必需章节表；缺章在 preview 报出。
 *
 * 两个章节不在任何必需表里，带了就进确认点 1 的摘要，没带不阻塞：
 *
 * - `controller-decisions`（ADR-0011 的 2026-11-30 补记）：需求包可以带一节"可由 Controller 直接决定的事项"，
 *   没带就是什么都没有交出去，没有提示。
 * - `defaults-and-assumptions`（1.4.8）：Design 替使用者定下、而使用者没有明说的事，逐条写。没带时发布预览的
 *   摘要里由 Wakeflow 印一行"未列出"（requirement 切片；快速 Demand 不印），使用者确认时看得见这一节是空的。
 */

export const REQUIREMENT_DOCUMENT_ROLES = Object.freeze([
  "requirement",
  "landing",
  "attachment",
] as const);
export type RequirementDocumentRole = (typeof REQUIREMENT_DOCUMENT_ROLES)[number];

export const REQUIREMENT_DEMAND_TYPES = Object.freeze([
  "requirement",
  "bug",
  "supplement",
  "research",
] as const);
export type RequirementDemandType = (typeof REQUIREMENT_DEMAND_TYPES)[number];

export const REQUIREMENT_SECTION_ANCHORS = Object.freeze([
  "goal",
  "completion-definition",
  "non-goals",
  "acceptance-criteria",
  "user-confirmation",
  "code-facts",
  "landing-plan",
  "testing-decision",
  "reproduction",
  "scope",
  "requirement-delta",
  "research-question",
  "boundaries",
  "known-facts",
  "method",
  "fix-plan",
  "controller-decisions",
  "defaults-and-assumptions",
] as const);
export type RequirementSectionAnchor = (typeof REQUIREMENT_SECTION_ANCHORS)[number];

/** 标题别名，比较前依次做 NFKC、小写、空白折叠与 trim。 */
const REQUIREMENT_SECTION_ALIASES: Readonly<Record<RequirementSectionAnchor, readonly string[]>> =
  Object.freeze({
    goal: ["目标", "goal", "user goal", "confirmed goal"],
    "completion-definition": ["完成定义", "completion definition", "definition of done"],
    "non-goals": ["非目标", "non-goals", "non goals", "non-goals and forbidden shortcuts"],
    "acceptance-criteria": ["验收标准", "acceptance criteria"],
    "user-confirmation": ["用户确认", "user confirmation", "confirmation"],
    "code-facts": [
      "已核实的代码事实",
      "代码事实",
      "code facts",
      "verified code facts",
      "verified code and documentation facts",
    ],
    "landing-plan": [
      "落地方案与影响范围",
      "落地方案",
      "landing plan",
      "landing plan and impact",
      "repository boundaries and landing intent",
    ],
    "testing-decision": [
      "测试决策",
      "测试决定",
      "testing decision",
      "validation and testing decision",
    ],
    reproduction: ["复现", "reproduction", "steps to reproduce"],
    scope: ["范围", "scope"],
    "requirement-delta": ["需求增量", "requirement delta"],
    "research-question": ["研究问题", "research question"],
    boundaries: ["边界", "boundaries"],
    "known-facts": ["已知事实", "known facts"],
    method: ["方法", "method", "approach"],
    "fix-plan": ["修复方案", "fix plan"],
    "controller-decisions": [
      "可由 controller 直接决定的事项",
      "可由controller直接决定的事项",
      "decisions the controller may take",
      "controller decisions",
    ],
    "defaults-and-assumptions": [
      "默认与假设",
      "默认和假设",
      "defaults and assumptions",
      "assumptions and defaults",
    ],
  });

export interface RequiredRequirementSections {
  readonly requirement: readonly RequirementSectionAnchor[];
  readonly landing: readonly RequirementSectionAnchor[];
}

/** ADR-0011 D3 的必需章节表。 */
export const REQUIRED_REQUIREMENT_SECTIONS: Readonly<
  Record<RequirementDemandType, RequiredRequirementSections>
> = Object.freeze({
  requirement: {
    requirement: [
      "goal",
      "completion-definition",
      "non-goals",
      "acceptance-criteria",
      "user-confirmation",
    ],
    landing: ["code-facts", "landing-plan", "testing-decision"],
  },
  bug: {
    requirement: ["reproduction", "scope", "non-goals", "user-confirmation"],
    landing: ["code-facts", "fix-plan", "testing-decision"],
  },
  supplement: {
    requirement: ["requirement-delta", "completion-definition", "user-confirmation"],
    landing: ["code-facts", "landing-plan", "testing-decision"],
  },
  research: {
    requirement: ["research-question", "boundaries", "user-confirmation"],
    landing: ["known-facts", "method"],
  },
});

/**
 * 确认点 1 摘要所列章节（ADR-0011 D4）：各 demandType 的目标类（goal / requirement-delta /
 * research-question / reproduction）、完成定义、非目标、范围类（scope / boundaries）与测试决策，
 * 再加交给 Controller 直接决定的事项（把谁来决定交出去的那一节，使用者确认的摘要里必须看得见）与默认与
 * 假设（使用者没有明说、Design 替他定下的事，同样必须看得见）。
 */
export const REQUIREMENT_SUMMARY_ANCHORS: readonly RequirementSectionAnchor[] = Object.freeze([
  "goal",
  "requirement-delta",
  "research-question",
  "reproduction",
  "completion-definition",
  "non-goals",
  "scope",
  "boundaries",
  "testing-decision",
  "acceptance-criteria",
  "controller-decisions",
  "defaults-and-assumptions",
]);

function normalizeHeading(value: string): string {
  return value.normalize("NFKC").toLowerCase().replace(/\s+/gu, " ").trim();
}

const ALIAS_INDEX: ReadonlyMap<string, RequirementSectionAnchor> = new Map(
  REQUIREMENT_SECTION_ANCHORS.flatMap((anchor) =>
    REQUIREMENT_SECTION_ALIASES[anchor].map((alias) => [normalizeHeading(alias), anchor] as const),
  ),
);

/** 识别一个标题对应的章节锚点；不认识返回 `null`。 */
export function resolveRequirementSectionAnchor(heading: string): RequirementSectionAnchor | null {
  return ALIAS_INDEX.get(normalizeHeading(heading)) ?? null;
}
