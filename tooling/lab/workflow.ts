import path from "node:path";
import { runReadinessScenario } from "./scenarios.js";
import { decommissionSyntheticWindow, syntheticHost } from "./synthetic-host.js";
import {
  assertLab,
  type BusinessScenario,
  type LabCall,
  readLabConfig,
  recordAt,
  rowsAt,
  scenarioTestingMode,
  type WorkflowContext,
} from "./workflow-context.js";
import {
  assertArchiveNeedsNoAttention,
  completeLabDemand,
  publishLabDemand,
} from "./workflow-demand.js";
import {
  assertJudgmentArchive,
  JUDGMENT_REQUIREMENT,
  type JudgmentWalk,
  walkJudgmentTargets,
} from "./workflow-judgment.js";
import { closeLabPod, registerLabWindows } from "./workflow-pod.js";
import { implementLabProduct, type ProductEvidence } from "./workflow-target.js";
import { assertCriteriaMetByTestSteps, testLabProducts } from "./workflow-test.js";

/** A fixed protocol experiment inside a newly allocated lab, before its inventory is sealed.
 * Never accepts an existing workspace or turns imported/native observations into acceptance. */
export async function runWorkflowScenario(
  labRoot: string,
  artifactDigest: string,
  hostId: string,
  scenario: BusinessScenario,
  call: LabCall,
  signal?: AbortSignal,
) {
  const acts = [...(await runReadinessScenario(labRoot, artifactDigest, call))];
  const root = path.join(labRoot, "Workspace");
  const primary = readLabConfig(root).pods.find((pod) => pod.placement === "primary");
  assertLab(primary, "lab-primary-pod-missing");
  const context: WorkflowContext = {
    labRoot,
    root,
    artifact: path.join(labRoot, "Artifact"),
    call,
    scenario,
    signal,
    acts,
    windows: [],
    podId: primary.podId,
    demandId: "",
    requirementId: "",
    recordDigest: "",
    members: [],
  };
  const host = await syntheticHost(context.artifact, hostId);
  await registerLabWindows(context, host);
  const tested = scenarioTestingMode(scenario) === "real-environment";
  const productWindows = context.windows.filter((window) => window.role === "product");
  const products: ProductEvidence[] = [];
  let judgment: JudgmentWalk | null = null;
  if (scenario === "judgment") {
    await publishLabDemand(context, JUDGMENT_REQUIREMENT);
    judgment = await walkJudgmentTargets(context, host);
  } else {
    await publishLabDemand(context);
    for (const [index, product] of productWindows.entries())
      products.push(await implementLabProduct(context, host, product, index));
    if (tested) await testLabProducts(context, host, products);
  }
  const archive = await completeLabDemand(context);
  if (judgment === null) assertArchiveNeedsNoAttention(context, archive);
  else assertJudgmentArchive(context, archive, judgment);
  if (tested) assertCriteriaMetByTestSteps(context, archive);
  const boundVerification = await call("wakeflow_verify", { root });
  const boundGates = rowsAt(boundVerification, "gates");
  // Synthetic hooks never become a native MCP association: every bound window stays reported as
  // unverified on the passing runtime-artifact gate (not stale, not failed).
  const runtimeGate = boundGates.find((gate) => gate.name === "runtime-artifact");
  assertLab(
    boundVerification.ok === true &&
      recordAt(boundVerification, "summary").fail === 0 &&
      recordAt(boundVerification, "summary").unavailable === 0 &&
      runtimeGate?.status === "pass" &&
      runtimeGate.code === `window-runtime-unverified:${context.windows.length}`,
    "lab-synthetic-runtime-boundary-mismatch",
  );
  acts.push("synthetic-window-runtime-remains-unverified");
  if (scenario === "worktree") await closeLabPod(context, host, products);
  else {
    for (const window of context.windows) await decommissionSyntheticWindow(context, host, window);
    acts.push("synthetic-bindings-retired");
  }
  const final = await call("wakeflow_verify", { root });
  assertLab(
    final.ok === true &&
      recordAt(final, "summary").fail === 0 &&
      recordAt(final, "summary").unavailable === 0,
    "lab-final-verification-failed",
  );
  acts.push("final-workspace-verification");
  return {
    scenario,
    acts,
    archive,
    verificationBeforeRetirement: boundVerification,
    implementations: productWindows.length,
    independentTest: tested,
    judgment:
      judgment === null
        ? null
        : {
            acceptance: { alpha: judgment.alpha.acceptance, beta: judgment.beta.acceptance },
            reportedCommits: judgment.beta.commits.length,
            commitRecordsAtImport: judgment.beta.recordedCommits,
            outsidePrompts: judgment.beta.outsidePrompts,
          },
    hostObservations: "synthetic-generated-hooks" as const,
    nativeHostAcceptance: "unverified" as const,
  };
}
