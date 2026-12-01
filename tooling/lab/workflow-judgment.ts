import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { isDeepStrictEqual } from "node:util";
import { labGit } from "./inventory.js";
import { observeSyntheticHook, type SyntheticHost } from "./synthetic-host.js";
import {
  assertLab,
  type LabWindow,
  previewApply,
  recordAt,
  revision,
  rowsAt,
  textAt,
  type WorkflowContext,
} from "./workflow-context.js";
import {
  type LabArchive,
  type LabRequirementContent,
  pageSection,
  readLabArchivePage,
} from "./workflow-demand.js";
import {
  deliverLabTarget,
  importLabResult,
  inspectLabReview,
  type ProductEvidence,
  recheckProduct,
  requirementRef,
  taskContext,
  writeLabProduct,
} from "./workflow-target.js";

/**
 * `judgment`: one controller-only Demand on the two products that walks out, through the public tools
 * of a built artifact, the judgment facts the record keeps since 1.4.8 and the contradictions they
 * reveal, then reads them back where the user sees them: the accept results, the completion result
 * and its recover, the archive page and the progress index.
 *
 * The Alpha target reports its lint anchor failed and its sum anchor passed. The Controller escalates,
 * the user's decision is recorded, the result is parked for the user with a question (the progress
 * index lists it while parked), and the accept brings the user's answer back and names the delegated
 * item `cd-1`: the failed anchor is accepted with two grounds and leaves nothing to look at.
 * The Beta target reports its docs anchor not run, ten commits (the first changes 501 paths) and no
 * outside instruction, while a prompt was typed into its session between landing and import. Its
 * accept binds the anchor to the Alpha target's commit record only, names no check for it and no
 * ground: kinds 2, 3, 4, 5 and 7 of "what you need to look at". Kind 1 is not walked (a named ground
 * silences it for Alpha, and a second unexplained accept adds nothing to kind 2), nor kind 6 (a result
 * left uncommitted against a commit expectation), which the level 0 and level 2 tests cover. The test
 * step is walked by `dual-product`: a real-environment Demand cannot carry these completion lines.
 *
 * "Target N" in the completion lines and on the page numbers the targets in the review snapshot's
 * order, which is the lexical order of their target task ids, not the order they were planned; the
 * assertions take each target's number from that order.
 */

const CRITERIA = [
  "Alpha passes its lint check.",
  "Alpha summarize returns the right count and total for the fixed sample.",
  "Beta has its documentation pages.",
] as const;
const DELEGATED_ITEM = "A check that the synthetic fixture cannot run may be accepted without it.";

export const JUDGMENT_REQUIREMENT: LabRequirementContent = {
  criteria: CRITERIA,
  sections: `## 可由 Controller 直接决定的事项\n\n- ${DELEGATED_ITEM}\n\n## 默认与假设\n\n- The fixture has no linter; the lint criterion is kept as written. Another choice: drop it.\n\n`,
};

const ESCALATION = {
  issue: "The lint check cannot pass in a fixture without a linter.",
  requirementRefs: [],
  evidence: [],
  options: [
    { option: "Keep the criterion and decide the result later.", impact: "The result waits." },
    { option: "Drop the criterion.", impact: "The requirement changes." },
  ],
  recommendation: "Keep the criterion and decide the result later.",
} as const;
const RECORDED_DECISION = {
  text: "Keep the criterion; ask me again about this result.",
  chosenOption: ESCALATION.options[0].option,
} as const;
const QUESTION = "May the failed lint check be accepted under cd-1?";
const ANSWER = "Yes, accept it under cd-1.";
const OUTSIDE_PROMPT = "Please also tidy the notes while you are there.";

const PAGES = 501;
const COMMITS = 10;
const LAB_AUTHOR = ["-c", "user.name=Wakeflow Lab", "-c", "user.email=lab@example.invalid"];

interface LabAnchor {
  readonly anchorId: string;
  /** Index into `CRITERIA`. */
  readonly criterion: number;
  readonly claim: string;
}

async function planCommittingTarget(
  context: WorkflowContext,
  product: LabWindow,
  objective: string,
  anchors: readonly LabAnchor[],
): Promise<string> {
  const planned = await context.call("wakeflow_plan_target_task", {
    root: context.root,
    demandId: context.demandId,
    idempotencyKey: `lab-plan-${product.id}`,
    expectedStreamRevision: await revision(context),
    taskPackage: {
      ...taskContext(context),
      workType: "implementation",
      assignment: { repositoryId: product.repositoryId, windowId: product.id },
      objective,
      commitExpectation: "commit",
      acceptanceAnchors: anchors.map((anchor) => ({
        anchorId: anchor.anchorId,
        claim: anchor.claim,
        probe: "Run the check named by the claim",
        expected: "The claim holds",
        requirementRef: requirementRef(context, anchor.criterion),
      })),
      sectionAnchors: ["goal"],
    },
  });
  assertLab(planned.status === "committed", "lab-task-not-planned");
  return textAt(planned, "targetTask", "targetTaskId");
}

/** A commit as a report names it (the lab's repositories use SHA-1 object ids). */
function reportedCommit(commit: string) {
  return { algorithm: "sha1", value: commit };
}

/** Commits the given paths in the product's own checkout and returns the new commit. */
function commitPaths(product: LabWindow, paths: readonly string[], message: string): string {
  labGit(product.cwd, ["add", "--", ...paths]);
  labGit(product.cwd, [...LAB_AUTHOR, "commit", "--quiet", "-m", message]);
  return labGit(product.cwd, ["rev-parse", "HEAD"]);
}

/** One review decision on the target's current unit, inspected just before it. */
async function decide(
  context: WorkflowContext,
  targetId: string,
  idempotencyKey: string,
  body: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  const unit = await inspectLabReview(context, targetId);
  return context.call("wakeflow_record_implementation_review_decision", {
    root: context.root,
    demandId: context.demandId,
    idempotencyKey,
    expectedStreamRevision: await revision(context),
    targetResultId: textAt(unit, "targetResult", "targetResultId"),
    reviewUnitDigest: textAt(unit, "reviewUnitDigest"),
    ...body,
  });
}

function decisionIdOf(decided: Record<string, unknown>): string {
  return textAt(decided, "decision", "targetReviewDecisionId");
}

function phaseOf(decided: Record<string, unknown>): unknown {
  return recordAt(decided, "target").phase;
}

function readProgressIndex(context: WorkflowContext): string {
  return readFileSync(path.join(context.root, ".wakeflow-active", "index.md"), "utf8");
}

/** The evidence ids of the commit records import made for these reported commits, in report order. */
function commitEvidenceIds(unit: Record<string, unknown>, commits: readonly string[]) {
  return commits.map((commit) => {
    const view = rowsAt(unit, "reportedCommits").find((entry) => entry.commitOid === commit);
    return view?.verified === true && typeof view.evidenceId === "string" ? view.evidenceId : null;
  });
}

function sumCheck(evidence: ProductEvidence) {
  return {
    checkId: "lab-sum-rerun",
    method: "Re-execute the fixed arithmetic sample and compare the recorded evidence bytes.",
    outcome: "passed",
    observation: evidence.observed.trim(),
    anchorIds: ["sum"],
    establishedBy: "own-run",
  };
}

const UNRESOLVED = { requirementAlignment: "unresolved", implementationQuality: "unverified" };

/** Alpha: escalated, answered, parked for the user, accepted with the answer under `cd-1`. */
async function walkAlpha(context: WorkflowContext, host: SyntheticHost, alpha: LabWindow) {
  const targetId = await planCommittingTarget(
    context,
    alpha,
    "Implement summarize for the fixed arithmetic fixture and commit it.",
    [
      { anchorId: "green", criterion: 0, claim: "The lint check passes" },
      { anchorId: "sum", criterion: 1, claim: "Correct count and total" },
    ],
  );
  const permit = await deliverLabTarget(context, host, targetId, alpha);
  const evidence = await writeLabProduct(context, alpha);
  const commit = commitPaths(alpha, ["summarize.mjs", "verification.json"], "Add summarize");
  const locator = { ref: evidence.ref, digest: evidence.digest };
  await importLabResult(context, host, targetId, alpha, permit, {
    workType: "implementation",
    content: {
      outcome: "needs-review",
      summary: "Implemented and committed summarize; the lint check fails in this fixture.",
      repositoryChange: {
        repositoryId: alpha.repositoryId,
        disposition: "committed",
        branch: null,
        commits: [reportedCommit(commit)],
      },
      evidenceLocators: [{ kind: "test-output", ...locator }],
      verification: ["Node executed the fixed arithmetic sample."],
      risks: ["The fixture has no linter."],
      anchorEvidence: [{ anchorId: "sum", evidenceRefs: [locator] }],
      anchorResults: [
        { anchorId: "green", status: "failed", observed: "No linter exists, so the check fails." },
        {
          anchorId: "sum",
          status: "passed",
          observed: "The fixed arithmetic sample printed the expected count and total.",
        },
      ],
      outsideInstructions: [],
    },
  });
  const [commitEvidenceId] = commitEvidenceIds(await inspectLabReview(context, targetId), [commit]);
  assertLab(typeof commitEvidenceId === "string", "lab-judgment-commit-record-missing");
  recheckProduct(context, evidence);

  const escalated = await decide(context, targetId, `lab-escalate-${targetId}`, {
    decision: "escalate",
    assessment: UNRESOLVED,
    independentChecks: [sumCheck(evidence)],
    rationale: "Whether a failed lint check can be accepted is the user's call.",
    blockingReasons: [],
    residualRisks: [],
    escalation: ESCALATION,
  });
  assertLab(
    escalated.status === "committed" && phaseOf(escalated) === "escalated",
    "lab-judgment-not-escalated",
  );
  const recorded = await previewApply(context, "wakeflow_continue_demand", {
    demandId: context.demandId,
    action: "record-decision",
    decision: RECORDED_DECISION,
  });
  assertLab(recorded.disposition === "decision-recorded", "lab-judgment-decision-not-recorded");

  const parked = await decide(context, targetId, `lab-park-${targetId}`, {
    decision: "blocked",
    assessment: UNRESOLVED,
    independentChecks: [sumCheck(evidence)],
    rationale: "The user asked to be asked again about this result.",
    blockingReasons: ["The user decides whether the failed lint check is accepted."],
    residualRisks: [],
    resumption: {
      previousDecisionId: decisionIdOf(escalated),
      basis: {
        kind: "decision-recorded",
        escalationEventId: textAt(escalated, "attached", "escalationEventId"),
      },
      summary: "The user kept the criterion and wants to be asked about this result.",
    },
    waitingOn: { party: "user", question: QUESTION },
  });
  assertLab(
    parked.status === "committed" && phaseOf(parked) === "review-blocked",
    "lab-judgment-not-parked",
  );
  // The progress index lists the parked question while it waits, though the route is the Controller's.
  assertLab(
    readProgressIndex(context).includes(`your answer: ${QUESTION}`),
    "lab-judgment-index-question-missing",
  );

  recheckProduct(context, evidence);
  const accepted = await decide(context, targetId, `lab-accept-${targetId}`, {
    decision: "accept",
    assessment: { requirementAlignment: "aligned", implementationQuality: "satisfactory" },
    independentChecks: [sumCheck(evidence)],
    rationale: "Accepted with the failed lint check, as the user answered and cd-1 allows.",
    blockingReasons: [],
    residualRisks: ["The lint criterion stays unmet."],
    resumption: {
      previousDecisionId: decisionIdOf(parked),
      basis: { kind: "condition-cleared", userAnswer: ANSWER },
      summary: "The user answered the question.",
    },
    delegatedItems: ["cd-1"],
    anchorEvidence: [
      { anchorId: "green", evidenceIds: [commitEvidenceId] },
      { anchorId: "sum", evidenceIds: [commitEvidenceId] },
    ],
  });
  assertLab(
    accepted.status === "committed" && phaseOf(accepted) === "accepted",
    "lab-judgment-alpha-not-accepted",
  );
  const grounds = ["cd-1", "user-answer"];
  assertLab(
    isDeepStrictEqual(accepted.acceptance, {
      anchors: [
        {
          anchorId: "green",
          criterion: "ac-1",
          conclusion: "not-met",
          basis: "target-word",
          grounds,
        },
        {
          anchorId: "sum",
          criterion: "ac-2",
          conclusion: "met",
          basis: "controller-own-run",
          grounds,
        },
      ],
      attention: {
        summary: "This accept leaves nothing in the record that needs the user's attention.",
        lines: [],
        omitted: 0,
      },
    }),
    "lab-judgment-alpha-acceptance-mismatch",
  );
  assertLab(!readProgressIndex(context).includes(QUESTION), "lab-judgment-index-question-kept");
  context.acts.push(
    "judgment-escalation-answered",
    "judgment-result-parked-for-user-and-listed",
    "judgment-accept-under-delegated-item-with-answer",
  );
  return { targetId, evidence, commit, commitEvidenceId, acceptance: accepted.acceptance };
}

/** Ten commits in Beta: the first adds 501 pages, each later one adds one note. */
function writeBetaHistory(beta: LabWindow): string[] {
  mkdirSync(path.join(beta.cwd, "docs"), { mode: 0o700 });
  for (let page = 1; page <= PAGES; page += 1) {
    writeFileSync(
      path.join(beta.cwd, "docs", `page-${String(page).padStart(3, "0")}.md`),
      `# Page ${page}\n`,
      { flag: "wx", mode: 0o600 },
    );
  }
  const commits = [commitPaths(beta, ["docs"], "Add the documentation pages")];
  mkdirSync(path.join(beta.cwd, "notes"), { mode: 0o700 });
  for (let step = 2; step <= COMMITS; step += 1) {
    const note = `notes/step-${String(step).padStart(2, "0")}.md`;
    writeFileSync(path.join(beta.cwd, note), `# Step ${step}\n`, { flag: "wx", mode: 0o600 });
    commits.push(commitPaths(beta, [note], `Add note ${step}`));
  }
  return commits;
}

function shortOid(commit: string): string {
  return commit.slice(0, 12);
}

/** The five things the Beta target's accept leaves in the record, in the words of one scope. */
function betaLines(
  subject: string,
  unitSubject: string,
  alphaCommit: string,
  firstCommit: string,
): string[] {
  return [
    `${unitSubject}ac-3 (anchor \`docs\`): counted as covered, but nothing checked it: the target reported it as not run, and no check of the Controller names it.`,
    `${subject}: anchor \`docs\` is bound to commit record \`${shortOid(alphaCommit)}\`, a commit that no result of this target reported.`,
    `${subject}: Wakeflow counted 1 prompt from outside the delivery in the target's session; the report declares none.`,
    `${subject}: 2 of ${COMMITS} reported commits have no commit record with an observation; what they changed is not in the record. Only the first 8 are recorded at import.`,
    `${subject}: commit \`${shortOid(firstCommit)}\` changed ${PAGES} paths; the record keeps the first 500.`,
  ];
}

/** Beta: an unchecked not-run anchor accepted on another target's commit record, with no ground. */
async function walkBeta(
  context: WorkflowContext,
  host: SyntheticHost,
  beta: LabWindow,
  alpha: Readonly<{ commit: string; commitEvidenceId: string }>,
) {
  const targetId = await planCommittingTarget(
    context,
    beta,
    "Add the documentation pages and commit them.",
    [{ anchorId: "docs", criterion: 2, claim: "The documentation pages are present" }],
  );
  const permit = await deliverLabTarget(context, host, targetId, beta);
  // Someone types into the target's session between landing and import; the report will not say so.
  observeSyntheticHook(context, host, beta, "UserPromptSubmit", OUTSIDE_PROMPT);
  const commits = writeBetaHistory(beta);
  const firstCommit = commits[0];
  assertLab(firstCommit !== undefined, "lab-judgment-commit-missing");
  await importLabResult(context, host, targetId, beta, permit, {
    workType: "implementation",
    content: {
      outcome: "needs-review",
      summary: "Added the documentation pages and notes in ten commits.",
      repositoryChange: {
        repositoryId: beta.repositoryId,
        disposition: "committed",
        branch: null,
        commits: commits.map(reportedCommit),
      },
      evidenceLocators: [],
      verification: ["Committed the pages; no check of them was run."],
      risks: ["The pages were not checked."],
      anchorEvidence: [],
      anchorResults: [
        { anchorId: "docs", status: "not-run", observed: "No check of the pages was made." },
      ],
      outsideInstructions: [],
    },
  });
  const unit = await inspectLabReview(context, targetId);
  const recordedCommits = commitEvidenceIds(unit, commits).filter((id) => id !== null).length;
  assertLab(recordedCommits === 8, "lab-judgment-import-commit-records-mismatch");
  // The synthetic hook records must give Wakeflow a count of the session's prompts (spec note 13).
  const prompts = recordAt(unit, "sessionPrompts");
  assertLab(
    prompts.status === "observed" && prompts.outsidePrompts === 1,
    "lab-judgment-outside-prompt-unobserved",
  );
  const accepted = await decide(context, targetId, `lab-accept-${targetId}`, {
    decision: "accept",
    assessment: { requirementAlignment: "aligned", implementationQuality: "satisfactory" },
    independentChecks: [
      {
        checkId: "lab-history-intact",
        method: "Read the reported commits for a push or a history rewrite.",
        outcome: "passed",
        observation: "Ten local commits on main; nothing was pushed or rewritten.",
        establishedBy: "reading",
      },
    ],
    rationale: "Accepted as reported.",
    blockingReasons: [],
    residualRisks: [],
    anchorEvidence: [{ anchorId: "docs", evidenceIds: [alpha.commitEvidenceId] }],
  });
  assertLab(
    accepted.status === "committed" && phaseOf(accepted) === "accepted",
    "lab-judgment-beta-not-accepted",
  );
  assertLab(
    isDeepStrictEqual(accepted.acceptance, {
      anchors: [
        { anchorId: "docs", criterion: "ac-3", conclusion: "unknown", basis: "none", grounds: [] },
      ],
      attention: {
        summary:
          "This accept leaves 5 things in the record that need the user's attention; completion lists those the Demand's outcome rests on:",
        lines: betaLines("This result", "", alpha.commit, firstCommit),
        omitted: 0,
      },
    }),
    "lab-judgment-beta-acceptance-mismatch",
  );
  context.acts.push("judgment-unchecked-accept-leaves-five-lines");
  return {
    targetId,
    commits,
    recordedCommits,
    outsidePrompts: prompts.outsidePrompts,
    acceptance: accepted.acceptance,
  };
}

/** Plans, delivers, imports and decides both targets of the `judgment` scenario. */
export async function walkJudgmentTargets(context: WorkflowContext, host: SyntheticHost) {
  const [alphaWindow, betaWindow] = context.windows.filter((window) => window.role === "product");
  assertLab(
    alphaWindow?.repositoryName === "Alpha" && betaWindow?.repositoryName === "Beta",
    "lab-judgment-products-missing",
  );
  const alpha = await walkAlpha(context, host, alphaWindow);
  const beta = await walkBeta(context, host, betaWindow, alpha);
  return { alpha, beta };
}

export type JudgmentWalk = Awaited<ReturnType<typeof walkJudgmentTargets>>;

/** Every line of the section that starts with `prefix`. */
function linesStarting(section: readonly string[], prefix: string): string[] {
  return section.filter((line) => line.startsWith(prefix));
}

/**
 * What the completion result, its recover and the archive page say about the walked Demand: the same
 * five lines for the Beta target and none for the Alpha target, two answers, the criteria with
 * conclusion, basis and grounds, both shapes of a question put to the user, and what changed as facts.
 */
export function assertJudgmentArchive(
  context: WorkflowContext,
  archive: LabArchive,
  walk: JudgmentWalk,
) {
  const [firstCommit] = walk.beta.commits;
  const lastCommit = walk.beta.commits.at(-1);
  assertLab(firstCommit !== undefined && lastCommit !== undefined, "lab-judgment-commit-missing");
  const order = [walk.alpha.targetId, walk.beta.targetId].sort();
  const alpha = `Target ${order.indexOf(walk.alpha.targetId) + 1}`;
  const beta = `Target ${order.indexOf(walk.beta.targetId) + 1}`;
  const lines = betaLines(beta, `${beta}, `, walk.alpha.commit, firstCommit);
  assertLab(
    isDeepStrictEqual(archive.attention, {
      state: "listed",
      summary: "5 things in this Demand's record need your attention:",
      lines,
      omitted: 0,
      page: archive.page,
      answersRecorded: 2,
    }),
    "lab-judgment-completion-attention-mismatch",
  );
  context.acts.push("judgment-completion-lists-the-same-lines");

  const page = readLabArchivePage(context, archive);
  assertLab(
    isDeepStrictEqual(
      linesStarting(pageSection(page, "What you need to look at"), "- "),
      lines.map((line) => `- ${line}`),
    ),
    "lab-judgment-page-attention-mismatch",
  );
  const criteria = pageSection(page, "Acceptance criteria");
  assertLab(
    isDeepStrictEqual(linesStarting(criteria, "| `ac-"), [
      `| \`ac-1\` | ${CRITERIA[0]} | not met | the target's word only | \`cd-1\`; your answer | ${alpha} · \`green\` |`,
      `| \`ac-2\` | ${CRITERIA[1]} | met | the Controller ran it | — | ${alpha} · \`sum\` |`,
      `| \`ac-3\` | ${CRITERIA[2]} | unknown | nothing | none named | ${beta} · \`docs\` |`,
    ]) && criteria.includes(`- \`cd-1\`: ${DELEGATED_ITEM}`),
    "lab-judgment-page-criteria-mismatch",
  );
  assertQuestionsSection(pageSection(page, "Questions put to you"), alpha);
  const changed = pageSection(page, "What changed");
  assertLab(
    changed.includes(
      `- **${alpha}** · accepted · needs-review · commit \`${walk.alpha.commit}\``,
    ) &&
      changed.includes(
        "  - 1 commit reported; 1 with a commit record that carries Wakeflow's observation",
      ) &&
      changed.includes(`- **${beta}** · accepted · needs-review · commit \`${lastCommit}\``) &&
      changed.includes(
        `  - ${COMMITS} commits reported; 8 with a commit record that carries Wakeflow's observation`,
      ) &&
      // The eight observed commits: 501 pages (500 kept) and seven notes.
      changed.includes(
        "  - changed paths: 508 over the observed commits (a path changed in two commits counts twice); in the kept lists 507 distinct, by top-level directory: docs 500, notes 7",
      ) &&
      linesStarting(changed, "  - patch size, added up per commit: ").length === 2,
    "lab-judgment-page-change-mismatch",
  );
  const outside = linesStarting(
    pageSection(page, "Instructions outside the task package"),
    `- ${beta}: observed by Wakeflow between landing and result import: `,
  );
  assertLab(
    outside.length === 1 &&
      outside[0]?.includes(
        ": 1 prompt from outside the delivery, 0 carrying a Wakeflow permit, 0 matching a continue phrase the Controller pushed (at ",
      ) === true,
    "lab-judgment-page-outside-prompt-mismatch",
  );
  context.acts.push("judgment-page-shows-the-record");
}

/** The escalation and the park, in the order asked, each with its answer and its wait. */
function assertQuestionsSection(section: readonly string[], target: string) {
  const shown = section.filter((line) => line !== "");
  const [option, other] = ESCALATION.options;
  const expected: readonly ((line: string) => boolean)[] = [
    (line) =>
      line.startsWith(`1. **escalated** · ${target} · `) && line.endsWith(` — ${ESCALATION.issue}`),
    (line) =>
      line ===
      `   - options: ${option.option} (${option.impact}); ${other.option} (${other.impact})`,
    (line) => line === `   - recommended: ${ESCALATION.recommendation}`,
    (line) =>
      line.startsWith("   - answered ") &&
      line.endsWith(`: ${RECORDED_DECISION.text} (chosen: ${RECORDED_DECISION.chosenOption})`),
    (line) =>
      line.startsWith("   - waited ") && line.endsWith(" (question recorded to answer recorded)"),
    (line) => line.startsWith(`2. **parked** · ${target} · `) && line.endsWith(` — ${QUESTION}`),
    (line) => line === `   - answered: ${ANSWER}`,
    (line) =>
      line.startsWith("   - at most ") &&
      line.endsWith(
        " (parked to resumed; an upper bound: the question may have been put later and answered earlier)",
      ),
  ];
  assertLab(
    shown.length === expected.length &&
      expected.every((matches, index) => matches(shown[index] ?? "")),
    "lab-judgment-page-questions-mismatch",
  );
}
