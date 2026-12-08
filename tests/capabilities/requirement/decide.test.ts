import { deepEqual, equal, ok } from "node:assert/strict";
import { test } from "node:test";

import {
  analyzePackageDocuments,
  boundSummarySections,
  deriveClaimTransitionBlockers,
  derivePublicationEffects,
  derivePublishAssessment,
  deriveRequirementId,
  deriveSupplementBlockers,
  type PackageDocumentText,
  supersededDisposition,
  privacyBlockers,
  SUMMARY_SECTION_MAXIMUM,
  SUMMARY_TOTAL_MAXIMUM,
  type SummarySection,
  summaryWithDefaultsAndAssumptions,
} from "../../../src/capabilities/requirement/decide.js";
import { useDisposableDurability } from "../../support/disposable-durability.js";

useDisposableDurability();

/**
 * 2 级（能力）：requirement 切片的决定——章节切分与确认摘要（含两个可选章节：交给 Controller 直接决定的
 * 事项，与 1.4.8 的默认与假设及它缺席时 Wakeflow 补的那一行）、发布阻塞、标识派生、supplement 与父需求、
 * 看板投影。全部是读好的文本上的纯函数，不建工作区；归 2 级是因为它在能力目录里并沿用这个目录的
 * 一次性耐久约定。
 */

test("requirement prose with routes and filesystem paths is admitted; only a credential blocks (ADR-0031)", () => {
  for (const text of [
    "/api/orders and /docs/spec.md; BigInt/Symbol/函数/数组/Number",
    "file:///Users/example/private/report.txt",
    String.raw`C:\Users\Example\report.txt`,
    "$HOME/.ssh/id",
  ])
    deepEqual(privacyBlockers("requirement", text), [], text);
  equal(
    privacyBlockers("requirement", `API_KEY=${"synthetic".repeat(3)}`).some((b) =>
      b.endsWith("credential-assignment"),
    ),
    true,
  );
});

import {
  boardCounts,
  deriveRequirementNext,
  selectBoardEntries,
} from "../../../src/capabilities/requirement/projection.js";
import { WAKEFLOW_QUICK_DEMAND_REQUEST_SCHEMA } from "../../../src/contracts/generated/entrypoints/wakeflow-quick-demand-request.generated.js";
import { WAKEFLOW_TARGET_TASK_PLANNING_REQUEST_SCHEMA } from "../../../src/contracts/generated/entrypoints/wakeflow-target-task-planning-request.generated.js";
import { WAKEFLOW_TASK_PACKAGE_SCHEMA } from "../../../src/contracts/generated/governance/tasking/task-package.generated.js";
import { REQUIRED_REQUIREMENT_SECTIONS } from "../../../src/contracts/vocabulary/requirement-sections.js";
import {
  realEnvironmentCriteriaBlockers,
  TEST_CONTRACT_STEP_MAXIMUM,
} from "../../../src/contracts/vocabulary/test-step-vocabulary.js";
import { computeSha256Digest } from "../../../src/foundation/crypto/sha256.js";
import { parsePortableResourcePath } from "../../../src/foundation/filesystem/portable-resource-path.js";
import { encodeUtf8 } from "../../../src/foundation/text/utf8.js";
import { parseUtcInstant } from "../../../src/foundation/time/utc-instant.js";
import {
  archiveRequirementClaim,
  claimRequirementPackage,
  computeRequirementClaimStateDigest,
  createRequirementClaimState,
  withdrawRequirementClaim,
} from "../../../src/governance/ledger/requirement-board.js";
import { deriveCancellationWithdrawalReason } from "../../../src/capabilities/demand/decide.js";
import { parseWakeflowDurableIdOfKind } from "../../../src/contracts/identity/wakeflow-durable-id.js";
import {
  FIXTURE_LANDING_MARKDOWN,
  FIXTURE_REQUIREMENT_MARKDOWN,
} from "../../governance/ledger/requirement-package.fixture.js";

function document(
  role: PackageDocumentText["role"],
  path: string,
  text: string,
): PackageDocumentText {
  return {
    role,
    path: parsePortableResourcePath(path),
    text,
    digest: computeSha256Digest(encodeUtf8(text)),
  };
}

const REQUIREMENT = document("requirement", "requirement.md", FIXTURE_REQUIREMENT_MARKDOWN);
const LANDING = document("landing", "landing.md", FIXTURE_LANDING_MARKDOWN);

test("章节切分：识别中英文标题、报缺章、抽摘要与用户确认摘要", () => {
  const analysis = analyzePackageDocuments("requirement", "示例需求", [REQUIREMENT, LANDING]);
  deepEqual(
    analysis.sections.map((section) => `${section.path}#${section.anchor}`),
    [
      "requirement.md#goal",
      "requirement.md#completion-definition",
      "requirement.md#non-goals",
      "requirement.md#acceptance-criteria",
      "requirement.md#user-confirmation",
      "landing.md#code-facts",
      "landing.md#landing-plan",
      "landing.md#testing-decision",
    ],
  );
  deepEqual(analysis.missing, []);
  deepEqual(
    analysis.summary.map((section) => section.anchor),
    ["goal", "completion-definition", "non-goals", "acceptance-criteria", "testing-decision"],
  );
  equal(analysis.confirmationSectionDigest?.startsWith("sha256:"), true);
  deepEqual(analysis.blockers, []);

  const bug = analyzePackageDocuments("bug", "缺陷", [REQUIREMENT, LANDING]);
  deepEqual(
    bug.missing.map((entry) => `${entry.path}#${entry.anchor}`),
    ["requirement.md#reproduction", "requirement.md#scope", "landing.md#fix-plan"],
  );
  const english = analyzePackageDocuments("requirement", "t", [
    document("requirement", "requirement.md", "## Goal\n\ng\n\n## Goal\n\nagain\n"),
    LANDING,
  ]);
  equal(english.blockers.includes("duplicate-section:requirement.md#goal"), true);
});

test("验收标准的标题（1.4.12 E2b，L05 C5）：别名标题下摘要编 ac-N；派生锚点相同的别的写法下原样列正文、不编号，阻塞项说它空", () => {
  const withHeading = (heading: string) =>
    analyzePackageDocuments("requirement", "示例需求", [
      document(
        "requirement",
        "requirement.md",
        FIXTURE_REQUIREMENT_MARKDOWN.replace("## 验收标准", `## ${heading}`),
      ),
      LANDING,
    ]);
  const criteriaText = (analysis: ReturnType<typeof withHeading>) =>
    analysis.summary.find((section) => section.anchor === "acceptance-criteria")?.text ?? "";
  for (const heading of ["验收标准", "Acceptance criteria"]) {
    const aliased = withHeading(heading);
    equal(criteriaText(aliased).startsWith("ac-1: "), true, heading);
    equal(aliased.blockers.includes("acceptance-criteria-empty:requirement.md"), false, heading);
  }
  for (const heading of ["Acceptance-Criteria", "Acceptance criteria:"]) {
    const other = withHeading(heading);
    equal(criteriaText(other).includes("ac-1"), false, heading);
    equal(criteriaText(other).length > 0, true, heading);
    deepEqual(other.blockers, ["acceptance-criteria-empty:requirement.md"], heading);
  }
});

test("可由 Controller 直接决定的事项是可选的一节：四种标题都认成 controller-decisions，进确认摘要并按 cd-N 展示；没带不报缺章、不阻塞（ADR-0011 的 2026-11-30 补记）", () => {
  const withSection = (heading: string, body: string, demandType: "requirement" | "bug") =>
    analyzePackageDocuments(demandType, "示例需求", [
      document(
        "requirement",
        "requirement.md",
        `${FIXTURE_REQUIREMENT_MARKDOWN}\n## ${heading}\n\n${body}\n`,
      ),
      LANDING,
    ]);
  for (const heading of [
    "可由 Controller 直接决定的事项",
    "可由Controller直接决定的事项",
    "Decisions the Controller may take",
    "controller  decisions",
  ]) {
    const analysis = withSection(
      heading,
      "1. 基线里已经失败的检查按没有新增失败处理。\n2. 不稳定的检查列出来，不阻塞。",
      "requirement",
    );
    deepEqual(analysis.missing, [], heading);
    deepEqual(analysis.blockers, [], heading);
    equal(analysis.sections.at(5)?.anchor, "controller-decisions", heading);
    equal(analysis.sections.at(5)?.heading, heading, heading);
    deepEqual(
      analysis.summary.map((section) => section.anchor),
      [
        "goal",
        "completion-definition",
        "non-goals",
        "acceptance-criteria",
        "controller-decisions",
        "testing-decision",
      ],
      heading,
    );
    equal(
      analysis.summary.find((section) => section.anchor === "controller-decisions")?.text,
      "cd-1: 基线里已经失败的检查按没有新增失败处理。\ncd-2: 不稳定的检查列出来，不阻塞。",
      heading,
    );
  }
  // 没有写成列表的正文原样进摘要：编号是给列表的，不替作者改写。
  equal(
    withSection(
      "Decisions the Controller may take",
      "None beyond the criteria.",
      "requirement",
    ).summary.find((section) => section.anchor === "controller-decisions")?.text,
    "None beyond the criteria.",
  );
  // 不在任何一种 demandType 的必需表里：没带这一节的包与此前一样（上一个测试），带了也不改变别的类型缺什么。
  for (const required of Object.values(REQUIRED_REQUIREMENT_SECTIONS)) {
    equal([...required.requirement, ...required.landing].includes("controller-decisions"), false);
  }
  deepEqual(
    withSection("Decisions the Controller may take", "1. x", "bug").missing.map(
      (entry) => `${entry.path}#${entry.anchor}`,
    ),
    ["requirement.md#reproduction", "requirement.md#scope", "landing.md#fix-plan"],
  );
});

test("默认与假设是可选的一节：四种标题都认成 defaults-and-assumptions，进确认摘要并按 da-N 展示；不在任何必需表里（1.4.8）", () => {
  const withSection = (heading: string, body: string, demandType: "requirement" | "bug") =>
    analyzePackageDocuments(demandType, "示例需求", [
      document(
        "requirement",
        "requirement.md",
        `${FIXTURE_REQUIREMENT_MARKDOWN}\n## ${heading}\n\n${body}\n`,
      ),
      LANDING,
    ]);
  for (const heading of [
    "默认与假设",
    "默认和假设",
    "Defaults and assumptions",
    "Assumptions  and  Defaults",
  ]) {
    const analysis = withSection(
      heading,
      "- 沿用旧的默认超时；另一个选择是改成可配置。\n- 假设只有一个调用方；核实办法是搜一遍引用。",
      "requirement",
    );
    deepEqual(analysis.missing, [], heading);
    deepEqual(analysis.blockers, [], heading);
    equal(analysis.sections.at(5)?.anchor, "defaults-and-assumptions", heading);
    equal(analysis.sections.at(5)?.heading, heading, heading);
    deepEqual(
      analysis.summary.map((section) => section.anchor),
      [
        "goal",
        "completion-definition",
        "non-goals",
        "acceptance-criteria",
        "defaults-and-assumptions",
        "testing-decision",
      ],
      heading,
    );
    equal(
      analysis.summary.find((section) => section.anchor === "defaults-and-assumptions")?.text,
      "da-1: 沿用旧的默认超时；另一个选择是改成可配置。\nda-2: 假设只有一个调用方；核实办法是搜一遍引用。",
      heading,
    );
  }
  // 没有写成列表的正文原样进摘要。
  equal(
    withSection("Defaults and assumptions", "Nothing was assumed.", "requirement").summary.find(
      (section) => section.anchor === "defaults-and-assumptions",
    )?.text,
    "Nothing was assumed.",
  );
  for (const required of Object.values(REQUIRED_REQUIREMENT_SECTIONS)) {
    equal(
      [...required.requirement, ...required.landing].includes("defaults-and-assumptions"),
      false,
    );
  }
  deepEqual(
    withSection("Defaults and assumptions", "- x", "bug").missing.map(
      (entry) => `${entry.path}#${entry.anchor}`,
    ),
    ["requirement.md#reproduction", "requirement.md#scope", "landing.md#fix-plan"],
  );
});

test("确认摘要里默认与假设缺席时由 Wakeflow 补一行未列出：两种语言，站在 requirement 文档的章节之后；任何一份文档写了就不补（1.4.8）", () => {
  const REQUIREMENT_PATH = parsePortableResourcePath("requirement.md");
  const absent = analyzePackageDocuments("requirement", "示例需求", [REQUIREMENT, LANDING]);
  const english = summaryWithDefaultsAndAssumptions(absent.summary, REQUIREMENT_PATH, "en");
  deepEqual(
    english.map((section) => `${section.path}#${section.anchor}`),
    [
      "requirement.md#goal",
      "requirement.md#completion-definition",
      "requirement.md#non-goals",
      "requirement.md#acceptance-criteria",
      "requirement.md#defaults-and-assumptions",
      "landing.md#testing-decision",
    ],
  );
  deepEqual(english[4], {
    path: "requirement.md",
    anchor: "defaults-and-assumptions",
    heading: "Defaults and assumptions",
    text: "None listed.",
  });
  deepEqual(summaryWithDefaultsAndAssumptions(absent.summary, REQUIREMENT_PATH, "zh-Hans")[4], {
    path: "requirement.md",
    anchor: "defaults-and-assumptions",
    heading: "默认与假设",
    text: "未列出默认与假设。",
  });
  // 分析结果自己不变：记录的章节与摘要来自文档，这一行只在交给使用者的那份摘要里。
  equal(absent.summary.length, 5);
  equal(
    absent.sections.some((section) => section.anchor === "defaults-and-assumptions"),
    false,
  );
  equal(Object.isFrozen(english), true);
  equal(Object.isFrozen(english[4]), true);

  // 写了这一节：原样返回，哪怕它只在 landing 里。
  const inRequirement = analyzePackageDocuments("requirement", "示例需求", [
    document(
      "requirement",
      "requirement.md",
      `${FIXTURE_REQUIREMENT_MARKDOWN}\n## 默认与假设\n\n- 沿用旧的默认超时。\n`,
    ),
    LANDING,
  ]);
  equal(
    summaryWithDefaultsAndAssumptions(inRequirement.summary, REQUIREMENT_PATH, "en"),
    inRequirement.summary,
  );
  const inLanding = analyzePackageDocuments("requirement", "示例需求", [
    REQUIREMENT,
    document(
      "landing",
      "landing.md",
      `${FIXTURE_LANDING_MARKDOWN}\n## Defaults and assumptions\n\n- One caller only.\n`,
    ),
  ]);
  equal(
    summaryWithDefaultsAndAssumptions(inLanding.summary, REQUIREMENT_PATH, "zh-Hans"),
    inLanding.summary,
  );
  // requirement 文档一节都没进摘要时这一行排在最前面；什么都没有时就是这一行。
  deepEqual(
    summaryWithDefaultsAndAssumptions(
      absent.summary.filter((section) => section.path !== "requirement.md"),
      REQUIREMENT_PATH,
      "en",
    ).map((section) => `${section.path}#${section.anchor}`),
    ["requirement.md#defaults-and-assumptions", "landing.md#testing-decision"],
  );
  equal(summaryWithDefaultsAndAssumptions([], REQUIREMENT_PATH, "en").length, 1);
});

test("发布阻塞：缺确认、测试决策与类型不符、supersedes 未知、隐私命中", () => {
  const analysis = analyzePackageDocuments("requirement", "示例需求", [REQUIREMENT, LANDING]);
  deepEqual(
    derivePublishAssessment({
      analysis,
      demandType: "requirement",
      testingDecisionMode: "controller-only",
      confirmedAt: "2026-09-04T10:00:00.000Z",
      supersedes: null,
      supplements: null,
      headerTexts: [],
    }),
    { privacyHit: false, blockers: [] },
  );
  deepEqual(
    derivePublishAssessment({
      analysis,
      demandType: "requirement",
      testingDecisionMode: "not-applicable",
      confirmedAt: null,
      supersedes: "unknown",
      supplements: null,
      headerTexts: [
        {
          label: "testingDecision.summary",
          text: "token=sk-ant-abcdefghijklmnopqrstuvwxyz0123456789",
        },
      ],
    }),
    {
      privacyHit: true,
      blockers: [
        "privacy-violation:testingDecision.summary:1:credential-assignment",
        "privacy-violation:testingDecision.summary:1:provider-credential",
        "user-confirmation-missing",
        "testing-decision-mode",
        "supersedes-unknown",
      ],
    },
  );
  const leaking = analyzePackageDocuments("requirement", "示例需求", [
    document(
      "requirement",
      "requirement.md",
      `${FIXTURE_REQUIREMENT_MARKDOWN}\n## 附注\n\n见 API_KEY=${"synthetic".repeat(3)}\n`,
    ),
    LANDING,
  ]);
  equal(
    leaking.blockers.some((blocker) => blocker.startsWith("privacy-violation:requirement.md:")),
    true,
  );
});

/** 沿键路径取 Schema 里的一个节点。 */
function schemaAt(schema: unknown, ...keys: readonly string[]): unknown {
  let node = schema;
  for (const key of keys) node = (node as Readonly<Record<string, unknown>>)[key];
  return node;
}

/** 示例需求，验收标准一节换成 `count` 条可以单独核对的条目。 */
function requirementWithCriteria(count: number): string {
  const items = Array.from(
    { length: count },
    (_value, index) => `- AC-${index + 1} 第 ${index + 1} 条可以单独核对的标准。`,
  ).join("\n");
  const text = FIXTURE_REQUIREMENT_MARKDOWN.replace(/- AC-1[^\n]*\n- AC-2[^\n]*\n/u, `${items}\n`);
  equal(text === FIXTURE_REQUIREMENT_MARKDOWN, false, "the fixture's criteria were not replaced");
  return text;
}

test("真实环境测试的验收标准上限（1.4.11）：合同每条标准恰好一步、至多 20 步，所以超过 20 条的 real-environment 包在预览就被挡住，阻塞项点名两个数；到上限为止、controller-only 与快速 Demand 照常", () => {
  // 上限就是规划请求与任务包 Schema 里合同步骤的 maxItems。
  for (const schema of [
    WAKEFLOW_TARGET_TASK_PLANNING_REQUEST_SCHEMA,
    WAKEFLOW_TASK_PACKAGE_SCHEMA,
  ]) {
    const contract =
      schema === WAKEFLOW_TASK_PACKAGE_SCHEMA ? "testContract" : "testContractRequest";
    equal(
      schemaAt(schema, "$defs", contract, "properties", "steps", "maxItems"),
      TEST_CONTRACT_STEP_MAXIMUM,
    );
  }
  deepEqual(realEnvironmentCriteriaBlockers(TEST_CONTRACT_STEP_MAXIMUM), []);
  deepEqual(realEnvironmentCriteriaBlockers(TEST_CONTRACT_STEP_MAXIMUM + 1), [
    `real-environment-criteria-exceeded:${TEST_CONTRACT_STEP_MAXIMUM + 1}:${TEST_CONTRACT_STEP_MAXIMUM}`,
  ]);

  const assess = (
    count: number,
    testingDecisionMode: "controller-only" | "real-environment",
    demandType: "requirement" | "bug" = "requirement",
  ) => {
    const analysis = analyzePackageDocuments(demandType, "示例需求", [
      document("requirement", "requirement.md", requirementWithCriteria(count)),
      LANDING,
    ]);
    equal(analysis.acceptanceCriteriaCount, count);
    return derivePublishAssessment({
      analysis,
      demandType,
      testingDecisionMode,
      confirmedAt: "2026-09-04T10:00:00.000Z",
      supersedes: null,
      supplements: null,
      headerTexts: [],
    }).blockers.filter((blocker) => blocker.startsWith("real-environment-criteria-exceeded"));
  };
  deepEqual(assess(TEST_CONTRACT_STEP_MAXIMUM, "real-environment"), []);
  deepEqual(assess(TEST_CONTRACT_STEP_MAXIMUM + 1, "real-environment"), [
    "real-environment-criteria-exceeded:21:20",
  ]);
  deepEqual(assess(TEST_CONTRACT_STEP_MAXIMUM + 1, "real-environment", "bug"), [
    "real-environment-criteria-exceeded:21:20",
  ]);
  // controller-only 没有测试合同，条目数不受这个上限约束。
  deepEqual(assess(TEST_CONTRACT_STEP_MAXIMUM + 5, "controller-only"), []);
  // 快速 Demand 一律 controller-only，并且至多五条完成条件：这条规则碰不到它。
  ok(
    (schemaAt(
      WAKEFLOW_QUICK_DEMAND_REQUEST_SCHEMA,
      "properties",
      "doneWhen",
      "maxItems",
    ) as number) <= TEST_CONTRACT_STEP_MAXIMUM,
  );
});

test("requirementId 由内容确定性派生", () => {
  const input = {
    programId: "program_11111111-1111-4111-8111-111111111111",
    designSurfaceId: "surface_33333333-3333-4333-8333-333333333333",
    title: "示例需求",
    demandType: "requirement" as const,
    priority: "P1",
    originWindowId: "window_66666666-6666-4666-8666-666666666666",
    testingDecision: { mode: "controller-only", summary: "s" },
    taskPlanReview: "controller",
    supersedes: null,
    supplements: null,
    parkedTrigger: null,
    documents: [REQUIREMENT, LANDING],
    confirmedAt: "2026-09-04T10:00:00.000Z",
    confirmationSectionDigest: computeSha256Digest(encodeUtf8("c")),
  };
  const first = deriveRequirementId(input);
  equal(first, deriveRequirementId(input));
  equal(first.startsWith("requirement_"), true);
  equal(first === deriveRequirementId({ ...input, priority: "P0" }), false);
  // 父需求进标识：同一份内容补充不同的需求是不同的包；没有父需求的包标识的输入里没有这一项（旧包的标识不变）。
  const parent = "requirement_22222222-2222-4222-8222-222222222222";
  const supplement = { ...input, demandType: "supplement" as const };
  const attached = deriveRequirementId({ ...supplement, supplements: parent });
  equal(attached === deriveRequirementId(supplement), false);
  equal(
    attached ===
      deriveRequirementId({
        ...supplement,
        supplements: "requirement_33333333-3333-4333-8333-333333333333",
      }),
    false,
  );
});

test("supplement 包与父需求（Q7 裁决）：必须说出补充哪个需求，父需求不能是 supplement 或 research，测试模式随父需求；别的类型不能带父需求", () => {
  const record = {
    requirementId: "requirement_33333333-3333-4333-8333-333333333333",
    title: "父需求",
    state: null,
  } as const;
  const parent = {
    ...record,
    demandType: "requirement",
    testingDecisionMode: "controller-only",
  } as const;
  const supplement = { demandType: "supplement", testingDecisionMode: "controller-only" } as const;
  deepEqual(deriveSupplementBlockers({ ...supplement, supplements: parent }), []);
  deepEqual(deriveSupplementBlockers({ ...supplement, supplements: null }), [
    "supplements-required",
  ]);
  deepEqual(deriveSupplementBlockers({ ...supplement, supplements: "unknown" }), [
    "supplements-unknown",
  ]);
  deepEqual(
    deriveSupplementBlockers({
      ...supplement,
      supplements: { ...record, demandType: "supplement", testingDecisionMode: "controller-only" },
    }),
    ["supplements-parent-type:supplement"],
  );
  deepEqual(
    deriveSupplementBlockers({
      ...supplement,
      supplements: { ...record, demandType: "research", testingDecisionMode: "not-applicable" },
    }),
    ["supplements-parent-type:research", "supplements-testing-mode:not-applicable"],
  );
  deepEqual(
    deriveSupplementBlockers({
      ...supplement,
      supplements: { ...record, demandType: "bug", testingDecisionMode: "real-environment" },
    }),
    ["supplements-testing-mode:real-environment"],
  );
  // 别的类型：没有父需求照常，带了就拒绝。
  for (const demandType of ["requirement", "bug", "research"] as const) {
    const other = { demandType, testingDecisionMode: "controller-only" } as const;
    deepEqual(deriveSupplementBlockers({ ...other, supplements: null }), []);
    deepEqual(deriveSupplementBlockers({ ...other, supplements: parent }), [
      "supplements-demand-type",
    ]);
  }
});

test("确认摘要的效果（1.4.12 E2b）：替代与补充按对方的看板状态各说一句，两种语言逐字固定；撤回的父需求按原因阻塞，Design 的原因不回显", () => {
  const at = parseUtcInstant("2026-09-04T10:00:00.000Z");
  const id = "requirement_44444444-4444-4444-8444-444444444444";
  const demand = parseWakeflowDurableIdOfKind(
    "demand_55555555-5555-4555-8555-555555555555",
    "demand",
  );
  const pending = createRequirementClaimState({
    requirementId: id,
    programId: "program_11111111-1111-4111-8111-111111111111",
    recordDigest: `sha256:${"a".repeat(64)}` as never,
    title: "旧包",
    demandType: "requirement",
    priority: "P1",
    testingMode: "controller-only",
    publishedAt: at,
    supersedes: null,
    parkedTrigger: null,
  });
  const claimed = claimRequirementPackage(pending, demand, at);
  const parked = createRequirementClaimState({
    requirementId: id,
    programId: "program_11111111-1111-4111-8111-111111111111",
    recordDigest: `sha256:${"a".repeat(64)}` as never,
    title: "旧包",
    demandType: "requirement",
    priority: "P1",
    testingMode: "controller-only",
    publishedAt: at,
    supersedes: null,
    parkedTrigger: "接口冻结之后",
  });
  const states = {
    pending,
    parked,
    claimed,
    archived: archiveRequirementClaim(claimed, at),
    superseded: withdrawRequirementClaim(
      pending,
      "superseded-by:requirement_66666666-6666-4666-8666-666666666666",
      at,
    ),
    cancelled: withdrawRequirementClaim(
      claimed,
      deriveCancellationWithdrawalReason(demand, "/Users/x 不做了"),
      at,
    ),
    withdrawn: withdrawRequirementClaim(pending, "superseded-by: 写错了的原文", at),
  };
  const facts = (state: (typeof states)[keyof typeof states] | null) =>
    ({
      requirementId: id,
      title: "旧包",
      demandType: "requirement",
      testingDecisionMode: "controller-only",
      state,
    }) as const;
  const said = (
    language: "en" | "zh-Hans",
    input: Parameters<typeof derivePublicationEffects>[0],
  ) => derivePublicationEffects(input, language).map((effect) => `${effect.kind}|${effect.text}`);
  const none = { supersedes: null, supplements: null, parkedTrigger: undefined } as const;
  deepEqual(said("en", none), []);
  deepEqual(said("en", { ...none, supersedes: "unknown", supplements: "unknown" }), []);
  const replaced = (["pending", "parked", "claimed", "archived", "superseded"] as const).flatMap(
    (key) => [
      ...said("en", { ...none, supersedes: states[key] }),
      ...said("zh-Hans", { ...none, supersedes: states[key] }),
    ],
  );
  // 搁置的旧包与 pending 的一样被撤回（复审 S2）。
  deepEqual(replaced, [
    `supersedes|Replaces "旧包" (${id}): applying this withdraws it from the board.`,
    `supersedes|替代“旧包”（${id}）：应用后它从看板撤回。`,
    `supersedes|Replaces "旧包" (${id}): applying this withdraws it from the board.`,
    `supersedes|替代“旧包”（${id}）：应用后它从看板撤回。`,
    `supersedes|Replaces "旧包" (${id}), which Demand ${demand} has claimed: applying this leaves it as it is, and this package should be claimed only after that Demand is completed or cancelled.`,
    `supersedes|替代“旧包”（${id}），它已由 Demand ${demand} 认领：应用后它保持原样，本包应等那个 Demand 完成或取消之后再认领。`,
    `supersedes|Replaces "旧包" (${id}), which Demand ${demand} completed: applying this leaves it as it is.`,
    `supersedes|替代“旧包”（${id}），它已由 Demand ${demand} 完成：应用后它保持原样。`,
    `supersedes|Replaces "旧包" (${id}), which is withdrawn: applying this leaves it as it is.`,
    `supersedes|替代“旧包”（${id}），它已撤回：应用后它保持原样。`,
  ]);
  // 计划记下的处置与说法一致（复审 M1）：被这一份撤回的旧包仍记撤回，别的撤回与认领、归档都保持原样。
  const successor = "requirement_66666666-6666-4666-8666-666666666666";
  deepEqual(
    (Object.keys(states) as (keyof typeof states)[]).map(
      (key) => `${key}:${supersededDisposition(states[key], successor)}`,
    ),
    [
      "pending:withdraw",
      "parked:withdraw",
      "claimed:keep",
      "archived:keep",
      "superseded:withdraw",
      "cancelled:keep",
      "withdrawn:keep",
    ],
  );
  equal(supersededDisposition(states.superseded, id), "keep");
  const added = (["archived", "claimed", "pending", "cancelled"] as const).flatMap((key) => [
    ...said("en", { ...none, supplements: facts(states[key]) }),
    ...said("zh-Hans", { ...none, supplements: facts(states[key]) }),
  ]);
  deepEqual(added, [
    `supplements|Adds to "旧包" (${id}): this work goes to Demand ${demand}, which completed that requirement.`,
    `supplements|补充“旧包”（${id}）：这份工作交给完成了那个需求的 Demand ${demand}。`,
    `supplements|Adds to "旧包" (${id}): this work goes to Demand ${demand} after that Demand completes it; if that Demand is cancelled, no Demand takes this work: Design withdraws or republishes it.`,
    `supplements|补充“旧包”（${id}）：这份工作在 Demand ${demand} 完成那个需求之后交给它；那个 Demand 若被取消，没有 Demand 会接这份工作：由 Design 撤回或重新发布本包。`,
    `supplements|Adds to "旧包" (${id}): this work goes to the Demand that completes that requirement, once one has.`,
    `supplements|补充“旧包”（${id}）：这份工作交给将来完成那个需求的 Demand。`,
    `supplements|Adds to "旧包" (${id}), which is withdrawn: no Demand will ever take this work.`,
    `supplements|补充“旧包”（${id}），它已撤回：没有 Demand 会接这份工作。`,
  ]);
  deepEqual(said("en", { ...none, supplements: facts(null) }), [added[4]]);
  deepEqual(
    [
      ...said("en", { ...none, parkedTrigger: "接口冻结之后" }),
      ...said("zh-Hans", { ...none, parkedTrigger: "接口冻结之后" }),
    ],
    ["parked|Parked on the board until: 接口冻结之后", "parked|在看板上搁置，直到：接口冻结之后"],
  );

  const supplement = { demandType: "supplement", testingDecisionMode: "controller-only" } as const;
  const blockersFor = (key: keyof typeof states) =>
    deriveSupplementBlockers({ ...supplement, supplements: facts(states[key]) });
  deepEqual(blockersFor("superseded"), [
    "supplements-parent-withdrawn:superseded-by:requirement_66666666-6666-4666-8666-666666666666",
  ]);
  deepEqual(blockersFor("cancelled"), [`supplements-parent-withdrawn:demand-cancelled:${demand}`]);
  deepEqual(blockersFor("withdrawn"), ["supplements-parent-withdrawn"]);
  for (const key of ["pending", "parked", "claimed", "archived"] as const) {
    deepEqual(blockersFor(key), []);
  }
  // 这份 supplement 包已经落地（重放，复审 M2）：父需求后来撤回不再挡它。
  for (const key of ["superseded", "cancelled", "withdrawn"] as const) {
    deepEqual(
      deriveSupplementBlockers({ ...supplement, supplements: facts(states[key]), landed: true }),
      [],
    );
  }
});

test("看板投影：排序、过滤、计数、认领转移阻塞与 next", () => {
  const at = parseUtcInstant("2026-09-04T10:00:00.000Z");
  const later = parseUtcInstant("2026-09-04T12:00:00.000Z");
  const base = {
    programId: "program_11111111-1111-4111-8111-111111111111",
    recordDigest: `sha256:${"a".repeat(64)}` as never,
    title: "t",
    demandType: "requirement" as const,
    testingMode: "controller-only" as const,
    supersedes: null,
    parkedTrigger: null,
  };
  const a = createRequirementClaimState({
    ...base,
    requirementId: "requirement_aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    priority: "P2",
    publishedAt: at,
  });
  const b = createRequirementClaimState({
    ...base,
    requirementId: "requirement_bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
    priority: "P0",
    publishedAt: later,
  });
  const c = createRequirementClaimState({
    ...base,
    requirementId: "requirement_cccccccc-cccc-4ccc-8ccc-cccccccccccc",
    priority: "P0",
    publishedAt: at,
    parkedTrigger: "later",
  });
  const selected = selectBoardEntries([a, b, c], {}, 2);
  deepEqual(
    selected.entries.map((entry) => entry.requirementId.slice(12, 20)),
    ["cccccccc", "bbbbbbbb"],
  );
  equal(selected.totalMatched, 3);
  deepEqual(
    selectBoardEntries([a, b, c], { statuses: ["parked"] }, 10).entries.map((e) => e.status),
    ["parked"],
  );
  deepEqual(boardCounts([a, b, c]), {
    pending: 2,
    parked: 1,
    claimed: 0,
    withdrawn: 0,
    archived: 0,
  });
  const digest = computeRequirementClaimStateDigest(c);
  deepEqual(deriveClaimTransitionBlockers("activate", { state: c, digest }, digest), []);
  deepEqual(
    deriveClaimTransitionBlockers("activate", { state: a, digest }, `sha256:${"0".repeat(64)}`),
    ["claim-state-drift", "claim-status:pending"],
  );
  deepEqual(deriveClaimTransitionBlockers("withdraw", null, digest), ["package-unknown"]);
  const none = { claimable: 0, attachable: 0 };
  equal(
    deriveRequirementNext({ confirmationMissing: true, awaitingApply: false, pending: none })
      .frontier,
    "requirement-confirmation",
  );
  equal(
    deriveRequirementNext({ confirmationMissing: false, awaitingApply: true, pending: none })
      .frontier,
    "requirement-publication-apply",
  );
  equal(
    deriveRequirementNext({
      confirmationMissing: false,
      awaitingApply: false,
      pending: { claimable: 2, attachable: 1 },
    }).suggestedTool,
    "wakeflow_create_demand",
  );
  // supplement 包不认领：只剩可续接的包时，下一步是续接它的 Demand（与 status 同一条路；1.3.0 终验）。
  deepEqual(
    deriveRequirementNext({
      confirmationMissing: false,
      awaitingApply: false,
      pending: { claimable: 0, attachable: 1 },
    }),
    {
      frontier: "supplement-attach",
      owner: "controller",
      suggestedTool: "wakeflow_continue_demand",
      blockers: [],
    },
  );
  equal(
    deriveRequirementNext({ confirmationMissing: false, awaitingApply: false, pending: none })
      .frontier,
    null,
  );
});

test("发布阻塞项按 256 码点截断：第 256 个码点是 emoji 时整个保留，结果 well-formed 并以省略号结尾（R-ROOT-05）", () => {
  const analysis = analyzePackageDocuments("requirement", "示例需求", [REQUIREMENT, LANDING]);
  const assessment = derivePublishAssessment({
    analysis: { ...analysis, blockers: [`${"b".repeat(254)}😀${"x".repeat(8)}`] },
    demandType: "requirement",
    testingDecisionMode: "controller-only",
    confirmedAt: "2026-09-04T10:00:00.000Z",
    supersedes: null,
    supplements: null,
    headerTexts: [],
  });
  const [blocker] = assessment.blockers;
  if (blocker === undefined) throw new Error("expected the bounded blocker");
  equal(blocker.isWellFormed(), true);
  equal([...blocker].length, 256);
  equal(blocker.endsWith("😀…"), true);
});

const LANDING_PATH = parsePortableResourcePath("landing.md");
const REQUIREMENT_PATH = parsePortableResourcePath("requirement.md");

function section(anchor: string, text: string, path = REQUIREMENT_PATH): SummarySection {
  return { path, anchor, heading: anchor, text };
}

test("确认摘要的上限（1.4.11 B4）：每一节 12,000 码点是唯一的截断，超了以省略号结尾并点名那一节；按码点计", () => {
  equal(SUMMARY_SECTION_MAXIMUM, 12_000);
  equal(SUMMARY_TOTAL_MAXIMUM, 24_000);
  const atCap = section("goal", "😀".repeat(SUMMARY_SECTION_MAXIMUM));
  const kept = boundSummarySections([atCap], "");
  deepEqual(kept.blockers, []);
  equal(kept.sections[0], atCap);
  // 测试决策写在 landing 的最后一节；它正是被截的那一节时，截的就是它，前面的节不动。
  const goal = section("goal", "目标。");
  const testing = section(
    "testing-decision",
    "测".repeat(SUMMARY_SECTION_MAXIMUM + 1),
    LANDING_PATH,
  );
  const cut = boundSummarySections([goal, testing], "摘要");
  deepEqual(cut.blockers, ["summary-section-truncated:landing.md#testing-decision"]);
  equal(cut.sections[0], goal);
  const text = cut.sections[1]?.text ?? "";
  equal(Array.from(text).length, SUMMARY_SECTION_MAXIMUM);
  equal(text.endsWith("测…"), true);
});

test("确认摘要的合计（1.4.11 B4）：各节都在上限之内而合计超了，只给一个阻塞项，不缩短也不清空后面的节；补的那一行与头部摘要都算进合计", () => {
  const sections = [
    section("goal", "a".repeat(9_000)),
    section("acceptance-criteria", "b".repeat(9_000)),
    section("testing-decision", "c".repeat(6_001), LANDING_PATH),
  ];
  const over = boundSummarySections(sections, "");
  deepEqual(over.blockers, ["summary-total-exceeded"]);
  deepEqual(over.sections, sections);
  // 合计恰好 24,000：头部摘要补上最后那一个码点之前不超。
  const exact = boundSummarySections(
    sections.slice(0, 2),
    "d".repeat(SUMMARY_TOTAL_MAXIMUM - 18_000),
  );
  deepEqual(exact.blockers, []);
  deepEqual(
    boundSummarySections(sections.slice(0, 2), "d".repeat(SUMMARY_TOTAL_MAXIMUM - 18_000 + 1))
      .blockers,
    ["summary-total-exceeded"],
  );
  // Wakeflow 补的"未列出"一行是使用者确认的那一页的一部分。
  const notListed = summaryWithDefaultsAndAssumptions(sections.slice(0, 2), REQUIREMENT_PATH, "en");
  const room = SUMMARY_TOTAL_MAXIMUM - 18_000 - Array.from(notListed[2]?.text ?? "").length;
  deepEqual(boundSummarySections(notListed, "e".repeat(room)).blockers, []);
  deepEqual(boundSummarySections(notListed, "e".repeat(room + 1)).blockers, [
    "summary-total-exceeded",
  ]);
  // 合计按截过之后的那一页算（两节各截到 12,000）；截过的节与超了的合计同时成立时两项都给。
  const twoCut = [
    section("goal", "f".repeat(SUMMARY_SECTION_MAXIMUM + 5)),
    section("non-goals", "g".repeat(12_001)),
  ];
  deepEqual(boundSummarySections(twoCut, "").blockers, [
    "summary-section-truncated:requirement.md#goal",
    "summary-section-truncated:requirement.md#non-goals",
  ]);
  deepEqual(boundSummarySections(twoCut, "h").blockers, [
    "summary-section-truncated:requirement.md#goal",
    "summary-section-truncated:requirement.md#non-goals",
    "summary-total-exceeded",
  ]);
  // 这次应用的效果也是那一页的一部分（1.4.12 E2b 复审 S3）：合计差十个码点时，一行十一码点的效果把它推过。
  const nearly = [section("goal", "i".repeat(11_995)), section("non-goals", "j".repeat(11_994))];
  deepEqual(boundSummarySections(nearly, "k").blockers, []);
  const effect = { kind: "parked", text: "l".repeat(11) } as const;
  deepEqual(boundSummarySections(nearly, "k", [effect]).blockers, ["summary-total-exceeded"]);
  deepEqual(boundSummarySections(nearly, "k", [{ ...effect, text: "l".repeat(10) }]).blockers, []);
});
