import { deepEqual, equal, ok } from "node:assert/strict";
import { test } from "node:test";

import {
  type DeliveryPromptReadingOrder,
  deliveryPromptRequirementMembers,
  deliveryPromptRequirementPackage,
  renderDeliveryPortablePrompt,
} from "../../../src/capabilities/delivery/prompt.js";
import type { WakeflowPresentationLanguage } from "../../../src/configuration/wakeflow-config.js";
import { parsePortableResourcePath } from "../../../src/foundation/filesystem/portable-resource-path.js";
import { DELIVERY_PROMPT_EARLIER_SESSION } from "../../../src/governance/delivery/delivery-prompt-capacity.js";
import type { ResolvedDemandAuthorityReference } from "../../../src/governance/demand/model/demand-authority.js";
import { createTaskPackage } from "../../../src/governance/tasking/task-package.js";
import {
  TASKING_CREATED_AT,
  taskPackageDraft,
} from "../../governance/tasking/task-package.fixture.js";

/**
 * 0 级（纯逻辑：只渲染 prompt，不写盘；所在目录的缺省是 2 级）。
 * 投递 prompt 的阅读顺序（gate-log §13.134，收 §13.133 I7）：需求包按文档列出，requirement.md
 * 在 landing.md 之前，每份文档是从窗口根可解析的完整 ledger 路径，任务包指向的章节列在它所在的
 * 文档下，不再挂在 requirement.md 后面。最后一项 Demand 根下面有一行说明它是什么（open-items I23 ③）。
 */

const REQUIREMENT_ROOT = "requirements/requirement_77777777-7777-4777-8777-777777777777";

const TASK_PACKAGE = createTaskPackage(
  { ...taskPackageDraft(), sectionAnchors: ["landing-plan", "code-facts"] },
  { clock: () => TASKING_CREATED_AT },
);

const RECORD_SECTIONS = [
  { path: parsePortableResourcePath("landing.md"), anchor: "code-facts" },
  { path: parsePortableResourcePath("landing.md"), anchor: "landing-plan" },
  { path: parsePortableResourcePath("landing.md"), anchor: "testing-decision" },
  { path: parsePortableResourcePath("requirement.md"), anchor: "acceptance-criteria" },
  { path: parsePortableResourcePath("requirement.md"), anchor: "background" },
];

/** Demand 权威引用的成员视图：成员按 memberRef 升序（landing.md 在前），章节来自需求包记录。 */
const RESOLVED_MEMBERS = [
  {
    reference: {
      role: "landing" as const,
      memberPath: parsePortableResourcePath("landing.md"),
      memberRef: parsePortableResourcePath(`${REQUIREMENT_ROOT}/landing.md`),
    },
    record: { record: { sections: RECORD_SECTIONS } },
  },
  {
    reference: {
      role: "requirement" as const,
      memberPath: parsePortableResourcePath("requirement.md"),
      memberRef: parsePortableResourcePath(`${REQUIREMENT_ROOT}/requirement.md`),
    },
    record: { record: { sections: RECORD_SECTIONS } },
  },
];

/** 投递服务的接线形态：Demand 权威引用（`admittedAuthority.resolvedAuthority`）原样传入，编译期守住结构。 */
function packageFromAuthority(members: readonly Readonly<ResolvedDemandAuthorityReference>[]) {
  return deliveryPromptRequirementPackage("../wakeflow-ledger", members);
}

function readingOrder(
  overrides: Partial<DeliveryPromptReadingOrder> = {},
): DeliveryPromptReadingOrder {
  return {
    executionRootFromWorkspace: "Product",
    workspaceRootFromWindow: "..",
    attachedWorktrees: [],
    taskPackageRef: parsePortableResourcePath(
      ".wakeflow-active/current/demand_22222222-2222-4222-8222-222222222222/task-packages/task-package_33333333-3333-4333-8333-333333333333.json",
    ),
    requirementSections:
      TASK_PACKAGE.workType === "implementation" ? TASK_PACKAGE.sectionAnchors : [],
    requirementPackage: deliveryPromptRequirementPackage("../wakeflow-ledger", RESOLVED_MEMBERS),
    workspaceInstructionFile: "CLAUDE.md",
    repositoryInstructionFile: "CLAUDE.md",
    stateRootRef: parsePortableResourcePath(
      ".wakeflow-active/current/demand_22222222-2222-4222-8222-222222222222",
    ),
    ...overrides,
  };
}

test("交付路径以明确的执行目录为基准，不依赖项目聊天的初始 cwd", () => {
  const prompt = render(readingOrder({ executionRootFromWorkspace: "Product" }));
  ok(prompt.includes("Execution root (relative to workspace): Product"));
  ok(prompt.includes("use explicit command workdir"));
  ok(prompt.includes("The chat's initial cwd may differ"));
  const worktree = render(
    readingOrder({ executionRootFromWorkspace: "worktrees/feature/Product" }),
    "zh-Hans",
  );
  ok(worktree.includes("执行目录（相对工作区根）: worktrees/feature/Product"));
  ok(worktree.includes("以下路径均从此执行目录解析"));
});

function render(
  order: DeliveryPromptReadingOrder,
  language: WakeflowPresentationLanguage = "en",
  earlierSession = false,
): string {
  return renderDeliveryPortablePrompt({
    language,
    displayTitle: "ProductA",
    taskPackage: TASK_PACKAGE,
    authored: { goal: "goal", focus: ["focus"], boundary: "boundary" },
    identity: {
      demandId: TASK_PACKAGE.demandId,
      podId: "main (pod-1)",
      windowId: "window-1",
      repositoryId: "repository-1",
      bindingId: "binding-1",
    },
    readingOrder: order,
    returnPointer: {
      deliveryId: "target-delivery_00000000-0000-4000-8000-0000000000d1",
      claimDigest: `sha256:${"1".repeat(64)}`,
      generation: 1,
    },
    rework: null,
    productDefectRemediation: null,
    testContract: null,
    earlierSession,
  });
}

/** 阅读顺序段：从段头到下一个空行。 */
function readingSection(prompt: string, header: string): readonly string[] {
  const lines = prompt.split("\n");
  const start = lines.indexOf(header);
  ok(start >= 0, `prompt lacks ${header}`);
  const end = lines.indexOf("", start);
  return lines.slice(start + 1, end === -1 ? undefined : end);
}

test("换绑之后的新信封在关键边界之后多一节先前的会话：标题与一行、两种语言、不带标识；别的信封没有它（1.4.12 E1a 的改正轮）", () => {
  for (const language of ["en", "zh-Hans"] as const) {
    const [title, line] = DELIVERY_PROMPT_EARLIER_SESSION[language];
    const plain = render(readingOrder(), language);
    const replaced = render(readingOrder(), language, true);
    deepEqual(readingSection(replaced, `${title}:`), [line]);
    equal(plain.includes(`${title}:`), false);
    equal(/[a-z]+_[0-9a-f]{8}-/u.test(line), false);
    // 只多这一节，放在关键边界那一节之后；其余每个字节不变。
    const boundaryEnd = plain.indexOf("\n\n", plain.indexOf("- boundary"));
    equal(
      replaced,
      `${plain.slice(0, boundaryEnd)}\n\n${title}:\n${line}${plain.slice(boundaryEnd)}`,
    );
  }
});

test("阅读顺序里的需求文档跟任务包选定的成员走：选了并入的 supplement 包的成员就列它们，带 supplement 记录自己的章节；没选时仍是源需求的全部成员（1.3.0 终验）", () => {
  const SOURCE_DIGEST = `sha256:${"a".repeat(64)}`;
  const SUPPLEMENT_DIGEST = `sha256:${"b".repeat(64)}`;
  const SUPPLEMENT_ROOT = "requirements/requirement_99999999-9999-4999-8999-999999999999";
  const selectedOf = (root: string, recordDigest: string, file: "requirement" | "landing") => ({
    role: file,
    memberPath: parsePortableResourcePath(`${file}.md`),
    memberRef: parsePortableResourcePath(`${root}/${file}.md`),
    recordDigest: recordDigest as never,
  });
  const supplement = {
    recordDigest: SUPPLEMENT_DIGEST,
    record: {
      sections: [
        { path: parsePortableResourcePath("requirement.md"), anchor: "requirement-delta" },
        { path: parsePortableResourcePath("requirement.md"), anchor: "acceptance-criteria" },
        { path: parsePortableResourcePath("landing.md"), anchor: "landing-plan" },
      ],
    },
  };
  // 只选了源需求的成员（或 Demand 没有并入任何 supplement）：原样返回源需求的全部成员。
  equal(
    deliveryPromptRequirementMembers(
      RESOLVED_MEMBERS,
      [selectedOf(REQUIREMENT_ROOT, SOURCE_DIGEST, "requirement")],
      [supplement],
    ),
    RESOLVED_MEMBERS,
  );
  equal(
    deliveryPromptRequirementMembers(
      RESOLVED_MEMBERS,
      [selectedOf(SUPPLEMENT_ROOT, SUPPLEMENT_DIGEST, "requirement")],
      [],
    ),
    RESOLVED_MEMBERS,
  );
  // supplement 任务：只列它选定的 supplement 文档，章节取 supplement 记录的，不再指向源需求的文档。
  const members = deliveryPromptRequirementMembers(
    RESOLVED_MEMBERS,
    [
      selectedOf(SUPPLEMENT_ROOT, SUPPLEMENT_DIGEST, "requirement"),
      selectedOf(SUPPLEMENT_ROOT, SUPPLEMENT_DIGEST, "landing"),
    ],
    [supplement],
  );
  const lines = readingSection(
    render(
      readingOrder({
        requirementSections: ["requirement-delta", "acceptance-criteria", "landing-plan"],
        requirementPackage: deliveryPromptRequirementPackage("../wakeflow-ledger", members),
      }),
      "zh-Hans",
    ),
    "按序阅读:",
  );
  deepEqual(
    lines.filter((line) => line.includes("requirement_") && line.includes("wakeflow-ledger")),
    [
      `2. ../../wakeflow-ledger/${SUPPLEMENT_ROOT}/requirement.md`,
      `3. ../../wakeflow-ledger/${SUPPLEMENT_ROOT}/landing.md`,
    ],
  );
  ok(lines.includes("   章节: requirement-delta, acceptance-criteria"));
  ok(lines.includes("   章节: landing-plan"));
  ok(!lines.some((line) => line.includes(REQUIREMENT_ROOT)));
  // 同时选了源需求与 supplement 的成员：按选定顺序都列，各带各自记录的章节。
  deepEqual(
    deliveryPromptRequirementMembers(
      RESOLVED_MEMBERS,
      [
        selectedOf(REQUIREMENT_ROOT, SOURCE_DIGEST, "requirement"),
        selectedOf(SUPPLEMENT_ROOT, SUPPLEMENT_DIGEST, "requirement"),
      ],
      [supplement],
    ).map((member) => [member.reference.memberRef, member.record.record.sections.length]),
    [
      [`${REQUIREMENT_ROOT}/requirement.md`, RECORD_SECTIONS.length],
      [`${SUPPLEMENT_ROOT}/requirement.md`, 3],
    ],
  );
});

test("需求包成员按记录章节归组：每份成员只带落在自己路径上的锚点", () => {
  const requirementPackage = deliveryPromptRequirementPackage(
    "../wakeflow-ledger",
    RESOLVED_MEMBERS,
  );
  equal(requirementPackage.ledgerRootFromWorkspace, "../wakeflow-ledger");
  deepEqual(packageFromAuthority([]).documents, []);
  deepEqual(
    requirementPackage.documents.map((document) => [
      document.role,
      document.memberRef,
      [...document.sectionAnchors],
    ]),
    [
      [
        "landing",
        `${REQUIREMENT_ROOT}/landing.md`,
        ["code-facts", "landing-plan", "testing-decision"],
      ],
      ["requirement", `${REQUIREMENT_ROOT}/requirement.md`, ["acceptance-criteria", "background"]],
    ],
  );
});

test("阅读顺序按文档列出完整 ledger 路径，章节列在所在文档下（§13.134，收 §13.133 I7）", () => {
  const prompt = render(readingOrder());
  deepEqual(readingSection(prompt, "Read in this order:"), [
    "1. ../.wakeflow-active/current/demand_22222222-2222-4222-8222-222222222222/task-packages/task-package_33333333-3333-4333-8333-333333333333.json",
    `2. ../../wakeflow-ledger/${REQUIREMENT_ROOT}/requirement.md`,
    `3. ../../wakeflow-ledger/${REQUIREMENT_ROOT}/landing.md`,
    "   sections: landing-plan, code-facts",
    "4. ../CLAUDE.md",
    "5. CLAUDE.md",
    "6. ../.wakeflow-active/current/demand_22222222-2222-4222-8222-222222222222",
    "   Demand root: evidence refs in the task package resolve against it; nothing to read through",
  ]);
  equal(prompt.includes("requirement.md ("), false, "sections must not hang on requirement.md");
  equal(/^\d+\. requirement\.md$/mu.test(prompt), false, "requirement.md must not be a bare path");
});

test("程序根窗口、没有章节的任务与中文 prompt：路径规整，没有章节行，章节标签随语言", () => {
  const programRoot = render(
    readingOrder({
      executionRootFromWorkspace: ".",
      workspaceRootFromWindow: ".",
      requirementSections: [],
      repositoryInstructionFile: null,
      requirementPackage: deliveryPromptRequirementPackage("ledger", RESOLVED_MEMBERS),
    }),
  );
  deepEqual(readingSection(programRoot, "Read in this order:"), [
    "1. ./.wakeflow-active/current/demand_22222222-2222-4222-8222-222222222222/task-packages/task-package_33333333-3333-4333-8333-333333333333.json",
    `2. ledger/${REQUIREMENT_ROOT}/requirement.md`,
    `3. ledger/${REQUIREMENT_ROOT}/landing.md`,
    "4. ./CLAUDE.md",
    "5. ./.wakeflow-active/current/demand_22222222-2222-4222-8222-222222222222",
    "   Demand root: evidence refs in the task package resolve against it; nothing to read through",
  ]);
  const chinese = render(readingOrder({ workspaceRootFromWindow: "../.." }), "zh-Hans");
  const section = readingSection(chinese, "按序阅读:");
  equal(section[1], `2. ../../../wakeflow-ledger/${REQUIREMENT_ROOT}/requirement.md`);
  equal(section[3], "   章节: landing-plan, code-facts");
  // 最后一项是 Demand 根本身（open-items I23 ③）：路径行只有路径，说明在下一行，随语言。
  deepEqual(section.slice(-2), [
    "6. ../../.wakeflow-active/current/demand_22222222-2222-4222-8222-222222222222",
    "   Demand 根目录：任务包里的证据引用相对它解析，不必通读",
  ]);
});

test("验收锚点超过上限时点明其余条数，不静默略去（§13.134 现场）", () => {
  const base = taskPackageDraft();
  const [first] = base.acceptanceAnchors;
  ok(first !== undefined);
  const anchors = Array.from({ length: 6 }, (_, index) => ({
    ...first,
    anchorId: `anchor-${index + 1}`,
    claim: `claim ${index + 1}`,
  }));
  const taskPackage = createTaskPackage(
    { ...base, sectionAnchors: ["landing-plan"], acceptanceAnchors: anchors },
    { clock: () => TASKING_CREATED_AT },
  );
  const prompt = (language: WakeflowPresentationLanguage) =>
    renderDeliveryPortablePrompt({
      language,
      displayTitle: "ProductA",
      taskPackage,
      authored: { goal: "goal", focus: ["focus"], boundary: "boundary" },
      identity: {
        demandId: taskPackage.demandId,
        podId: "main (pod-1)",
        windowId: "window-1",
        repositoryId: "repository-1",
        bindingId: "binding-1",
      },
      readingOrder: readingOrder({ requirementSections: ["landing-plan"] }),
      returnPointer: {
        deliveryId: "target-delivery_00000000-0000-4000-8000-0000000000d1",
        claimDigest: `sha256:${"1".repeat(64)}`,
        generation: 1,
      },
      rework: null,
      productDefectRemediation: null,
      testContract: null,
      earlierSession: false,
    });
  deepEqual(readingSection(prompt("en"), "Acceptance anchors:"), [
    "- anchor-1: claim 1",
    "- anchor-2: claim 2",
    "- anchor-3: claim 3",
    "- anchor-4: claim 4",
    "- … 2 more acceptance anchors are in the task package",
  ]);
  equal(readingSection(prompt("zh-Hans"), "验收锚点:").at(-1), "- … 2 条验收锚点在任务包里");
  // 不超过上限时没有这一行。
  equal(render(readingOrder()).includes("more acceptance anchors"), false);
});

test("工作集不是整份合同时测试合同点明范围，工作集是整份合同时没有这一行（§13.135 现场，1.4.12 E1）", () => {
  const withContract = (runOnlyStepIds: readonly string[] | null) =>
    renderDeliveryPortablePrompt({
      language: "en",
      displayTitle: "Test",
      taskPackage: TASK_PACKAGE,
      authored: { goal: "goal", focus: ["focus"], boundary: "boundary" },
      identity: {
        demandId: TASK_PACKAGE.demandId,
        podId: "main (pod-1)",
        windowId: "window-1",
        repositoryId: "repository-1",
        bindingId: "binding-1",
      },
      readingOrder: readingOrder(),
      returnPointer: {
        deliveryId: "target-delivery_00000000-0000-4000-8000-0000000000d1",
        claimDigest: `sha256:${"1".repeat(64)}`,
        generation: 1,
      },
      rework: null,
      productDefectRemediation: null,
      testContract: {
        question: "q",
        objectBoundary: "b",
        steps: ["ts-1", "ts-5"].map((stepId) => ({
          stepId,
          given: "g",
          when: "w",
          // biome-ignore lint/suspicious/noThenProperty: Given/When/Then 合同步骤字段（§13.85 D1）
          then: "t",
        })),
        environmentMemberRef: "requirements/r/landing.md",
        allowedSkills: [],
        setupDirective: "reuse",
        attemptOrdinal: runOnlyStepIds === null ? 1 : 2,
        maxAttempts: 2,
        stopConditions: [],
        runOnlyStepIds,
      },
      earlierSession: false,
    });
  const rerun = readingSection(withContract(["ts-5"]), "Test contract:");
  equal(rerun[2], "- attempt: 2 of 2");
  equal(
    rerun[3],
    "- run only: ts-5 (the other steps keep their earlier passing results; do not run them again)",
  );
  equal(withContract(null).includes("- run only:"), false);
});

test("禁止边界超过上限时同样点明其余条数，不再只渲染第一条（复审 D8）", () => {
  const base = taskPackageDraft();
  const forbidden = Array.from({ length: 6 }, (_, index) => `forbidden ${index + 1}`);
  const taskPackage = createTaskPackage(
    { ...base, boundaries: { ...base.boundaries, forbidden } },
    { clock: () => TASKING_CREATED_AT },
  );
  const prompt = (language: WakeflowPresentationLanguage) =>
    renderDeliveryPortablePrompt({
      language,
      displayTitle: "ProductA",
      taskPackage,
      authored: { goal: "goal", focus: ["focus"], boundary: "boundary" },
      identity: {
        demandId: taskPackage.demandId,
        podId: "main (pod-1)",
        windowId: "window-1",
        repositoryId: "repository-1",
        bindingId: "binding-1",
      },
      readingOrder: readingOrder(),
      returnPointer: {
        deliveryId: "target-delivery_00000000-0000-4000-8000-0000000000d1",
        claimDigest: `sha256:${"1".repeat(64)}`,
        generation: 1,
      },
      rework: null,
      productDefectRemediation: null,
      testContract: null,
      earlierSession: false,
    });
  deepEqual(readingSection(prompt("en"), "Critical boundary:"), [
    "- boundary",
    "- forbidden: forbidden 1",
    "- forbidden: forbidden 2",
    "- forbidden: forbidden 3",
    "- forbidden: forbidden 4",
    "- … 2 more forbidden boundaries are in the task package",
  ]);
  equal(readingSection(prompt("zh-Hans"), "关键边界:").at(-1), "- … 2 条禁止边界在任务包里");
});
