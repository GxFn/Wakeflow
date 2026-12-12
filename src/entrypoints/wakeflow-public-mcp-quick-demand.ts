import { defineTool } from "../application/command/tool-definition.js";
import type { PrepareDeliveryResult } from "../capabilities/delivery/contract.js";
import { PREPARE_DELIVERY_TOOL } from "../capabilities/delivery/tool.js";
import { CREATE_DEMAND_TOOL } from "../capabilities/demand/tool.js";
import { INSPECT_BOARD_TOOL, PUBLISH_REQUIREMENT_TOOL } from "../capabilities/requirement/tool.js";
import { PLAN_TARGET_TASK_TOOL } from "../capabilities/tasking/tool.js";
import {
  callerControllerPodId,
  failWakeflowConfigAuthority,
  readWakeflowConfigAuthoritySnapshot,
  type WakeflowConfigAuthoritySnapshot,
  WakeflowConfigAuthoritySnapshotError,
} from "../configuration/wakeflow-config-authority-snapshot.js";
import { parseWakeflowDurableIdOfKindOrNull } from "../contracts/identity/wakeflow-durable-id.js";
import { computeCanonicalJsonSha256Digest } from "../foundation/crypto/canonical-json-sha256.js";
import { computeSha256Digest, type Sha256Digest } from "../foundation/crypto/sha256.js";
import {
  RootedDirectory,
  RootedDirectoryError,
} from "../foundation/filesystem/rooted-directory.js";
import { signalOptions } from "../foundation/node/abort-signal.js";
import { truncateToCodePoints } from "../foundation/text/bounded-text.js";
import { encodeUtf8 } from "../foundation/text/utf8.js";
import {
  assertNoActiveDemand,
  readDemandPodId,
} from "../governance/demand/publication/demand-active-guard.js";
import { readPodWorktreeReceipt } from "../governance/pod/pod-worktree-receipts.js";
import type { CommandExecution } from "../kernel/command-shell.js";
import { fail, failWithBlockers, toWakeflowError, WakeflowError } from "../kernel/error.js";
import { isMarkdownFenceLine } from "../kernel/markdown-sections.js";
import { blockedNext, type NextProjection, nextAt } from "../kernel/next-projection.js";
import { parsePublicRequestJson } from "../kernel/public-request.js";
import type { WakeflowHostRuntime } from "../workspace/host/wakeflow-host.js";
import {
  QUICK_DEMAND_CONTRACT,
  type QuickDemandRequest,
  type QuickDemandResult,
} from "./wakeflow-public-mcp-quick-demand-contract.js";

/**
 * Wakeflow Entrypoint / MCP：快速 Demand（ADR-0029 决定 9，open-items K9，1.4 第 4 段）。
 *
 * 使用者的一句话加一个仓库，一次确认，变成一份准备好投递的 Demand。它不是新的流程，是服务端按顺序执行
 * 四条现有的命令——发布需求、认领、规划一个实现目标、准备投递——每一步用从计划摘要派生的幂等键，所以
 * 整次调用可以原样重放；哪一步被拒就停在那里，留下的是普通工具接得上的状态。事件流与归档的格式与
 * 普通 Demand 相同，需求仍然是一份两个文档的需求包——文档由这里从那句话生成，不加新的需求类型。
 *
 * 限制是结构性的，不看改动大小：一个仓库、一个实现目标、Controller 自己核验（没有测试目标）、调用者的 pod
 * （认出的 Controller 在它自己的 pod 里起，ADR-0010 D3；别的调用者在主 pod）、那个 pod 此刻空闲。超出任何一条
 * 就走普通路径。工作树 pod 里的计划带着那个 pod 在这个仓库的检出回执，预览说出 pod 与分支。四条保证不变：
 * 写明的要求（生成的需求包进账本）、落地证明、结果绑定到提交（任务包要求提交）、一个接受的决定。预览零写；
 * 确认只有开头这一次。
 */

type Language = "en" | "zh-Hans";

const CRITERION_MAXIMUM_CODE_POINTS = 500;
/** 生成的需求包不占设计面里的文件；这两个路径只是发布请求里必填成员的占位。 */
const PLACEHOLDER_REQUIREMENT_PATH = "drafts/quick-demand/requirement.md";
const PLACEHOLDER_LANDING_PATH = "drafts/quick-demand/landing.md";

const TEXT = Object.freeze({
  en: Object.freeze({
    goal: "Goal",
    completion: "Completion definition",
    nonGoals: "Non-goals",
    criteria: "Acceptance criteria",
    confirmation: "User confirmation",
    completionBody:
      "The goal above is met, every acceptance criterion below holds, and the change is committed on the current branch of the repository without being pushed.",
    nonGoalsBody:
      "Anything beyond the goal above. This is a quick Demand: one repository, one implementation task, no separate test target.",
    confirmationBody:
      "The user confirmed the goal, the completion definition, the non-goals and the testing decision in the Controller window before this package was published (quick Demand).",
    landingTitle: (title: string) => `${title} - landing`,
    codeFacts: "Verified code facts",
    codeFactsBody:
      "None were verified before publication. This is a quick Demand written from the user's request without a design pass; the implementation window verifies what it relies on.",
    landingPlan: "Landing plan and impact",
    landingPlanBody: (repository: string) =>
      `One implementation task in the repository ${repository}. Nothing else is in scope.`,
    testing: "Testing decision",
    testingBody:
      "controller-only: the Controller checks the result against the acceptance criteria.",
    testingSummary: "The Controller checks the result against the acceptance criteria.",
    context: [
      "This is a quick Demand: the requirement was written from the user's request and did not go through the Design window.",
      "No code fact was verified beforehand; verify what you rely on in this repository.",
    ],
    inScope: "The smallest change in this repository that meets the goal.",
    outOfScope: "Anything beyond the goal.",
    forbidden: "Changing another repository.",
    probe: "Check the change against this criterion and say what you observed.",
    expected: "The criterion holds as written.",
    commit: "The change is committed on the current branch of this repository; nothing is pushed.",
    boundary:
      "Stay inside this repository and do nothing beyond the goal. Commit the change on the current branch and do not push.",
  }),
  "zh-Hans": Object.freeze({
    goal: "目标",
    completion: "完成定义",
    nonGoals: "非目标",
    criteria: "验收标准",
    confirmation: "用户确认",
    completionBody:
      "上面的目标达成，下面每一条验收标准都成立，并且改动已提交在仓库的当前分支上、没有推送。",
    nonGoalsBody:
      "上述目标之外的任何改动。这是一个快速 Demand：一个仓库、一个实现任务、没有单独的测试目标。",
    confirmationBody:
      "用户在本需求包发布之前，于 Controller 窗口确认了目标、完成定义、非目标与测试决策（快速 Demand）。",
    landingTitle: (title: string) => `${title} - 落地`,
    codeFacts: "已核实的代码事实",
    codeFactsBody:
      "发布之前没有核实任何代码事实。这是一个快速 Demand，需求由使用者的一句话生成，没有经过设计；实现窗口自己核实它所依赖的事实。",
    landingPlan: "落地方案与影响范围",
    landingPlanBody: (repository: string) =>
      `仓库 ${repository} 里的一个实现任务，别的都不在范围内。`,
    testing: "测试决策",
    testingBody: "controller-only：由 Controller 对照验收标准核验结果。",
    testingSummary: "由 Controller 对照验收标准核验结果。",
    context: [
      "这是一个快速 Demand：需求由使用者的一句话生成，没有经过 Design 窗口。",
      "事先没有核实任何代码事实；你所依赖的事实请在本仓库里自己核实。",
    ],
    inScope: "在本仓库内达成目标所需的最小改动。",
    outOfScope: "目标之外的任何改动。",
    forbidden: "改动其他仓库。",
    probe: "对照这条标准核对改动，并说出你实际看到的。",
    expected: "这条标准如其所写地成立。",
    commit: "改动已提交在本仓库的当前分支上，没有推送。",
    boundary: "只在本仓库内完成，不做目标之外的事。把改动提交在当前分支上，不要推送。",
  }),
});

/**
 * 一段话里以 `#` 开头的行会被当成章节标题，围栏标记会把它之后的标题都关进围栏（L05 X1）：两种行都逐行
 * 转义，生成的文档里只有这里写下的那几个章节。
 */
function paragraph(text: string): string {
  return text
    .normalize("NFC")
    .split("\n")
    .map((line) =>
      /^\s{0,3}#/u.test(line) || isMarkdownFenceLine(line)
        ? `\\${line.trimStart()}`
        : line.trimEnd(),
    )
    .join("\n")
    .trim();
}

function singleLine(text: string, maximum: number): string {
  return truncateToCodePoints(text.normalize("NFC").replace(/\s+/gu, " ").trim(), maximum);
}

interface QuickPlan {
  readonly language: Language;
  readonly title: string;
  readonly request: string;
  readonly repositoryId: string;
  readonly repositoryName: string | null;
  readonly designSurfaceId: string | null;
  readonly controllerWindowId: string | null;
  readonly podId: string | null;
  /** 工作树 pod 时它的名字与这个仓库的检出（回执的分支与摘要，没有回执时为 null）；主 pod 为 null。 */
  readonly checkout: Readonly<{
    readonly podName: string;
    readonly branch: string | null;
    readonly receiptDigest: string | null;
  }> | null;
  readonly criteria: readonly Readonly<{ readonly itemId: string; readonly text: string }>[];
  readonly requirement: string;
  readonly landing: string;
  readonly blockers: readonly string[];
}

function documentsOf(
  language: Language,
  title: string,
  request: string,
  criteria: QuickPlan["criteria"],
  repositoryLabel: string,
): Readonly<{ requirement: string; landing: string }> {
  const text = TEXT[language];
  const requirement = [
    `# ${title}`,
    "",
    `## ${text.goal}`,
    "",
    request,
    "",
    `## ${text.completion}`,
    "",
    text.completionBody,
    "",
    `## ${text.nonGoals}`,
    "",
    text.nonGoalsBody,
    "",
    `## ${text.criteria}`,
    "",
    ...criteria.map((entry, index) => `- AC-${index + 1} ${entry.text}`),
    "",
    `## ${text.confirmation}`,
    "",
    text.confirmationBody,
    "",
  ].join("\n");
  const landing = [
    `# ${text.landingTitle(title)}`,
    "",
    `## ${text.codeFacts}`,
    "",
    text.codeFactsBody,
    "",
    `## ${text.landingPlan}`,
    "",
    text.landingPlanBody(repositoryLabel),
    "",
    `## ${text.testing}`,
    "",
    text.testingBody,
    "",
  ].join("\n");
  return Object.freeze({ requirement, landing });
}

/**
 * 结构性前提：仓库在配置里、计划的 pod 开着（关闭中的 pod 在发布之前就报 `pod-closing`，与建 Demand 同一个原因）、
 * 它里面恰好一个根是这个仓库的 product 窗口、有设计面、有 Controller 窗口。计划的 pod 是认出的 Controller 自己的
 * pod（`callerControllerPodId`），否则主 pod。
 */
function topologyOf(
  snapshot: Readonly<WakeflowConfigAuthoritySnapshot>,
  repositoryId: string,
  callerPodId: string | null,
): Readonly<
  Pick<QuickPlan, "repositoryName" | "designSurfaceId" | "controllerWindowId" | "podId"> & {
    readonly podName: string | null;
    readonly worktree: boolean;
    readonly blockers: readonly string[];
  }
> {
  const model = snapshot.model;
  const blockers: string[] = [];
  const pod =
    model.pods.find((entry) =>
      callerPodId === null ? entry.placement === "primary" : entry.podId === callerPodId,
    ) ?? null;
  if (pod === null) blockers.push("primary-pod-missing");
  else if (pod.lifecycle !== "open") blockers.push(`pod-closing:${pod.podId}`);
  const repository = model.topology.repositories.find(
    (entry) => entry.repositoryId === repositoryId,
  );
  if (repository === undefined) blockers.push("repository-unknown");
  const windows = model.topology.windows.filter((window) => window.podId === pod?.podId);
  const product = windows.filter(
    (window) =>
      window.role === "product" &&
      window.root.kind === "repository" &&
      window.root.repositoryId === repositoryId,
  );
  if (repository !== undefined && product.length === 0) blockers.push("repository-window-missing");
  if (product.length > 1) blockers.push("repository-window-ambiguous");
  const controller = windows.find((window) => window.role === "controller");
  if (controller === undefined) blockers.push("controller-window-missing");
  const surface = model.topology.supportSurfaces.find((entry) => entry.capability === "design");
  if (surface === undefined) blockers.push("design-surface-missing");
  return Object.freeze({
    repositoryName: repository?.displayName ?? null,
    designSurfaceId: surface?.surfaceId ?? null,
    controllerWindowId: controller?.windowId ?? null,
    podId: pod?.podId ?? null,
    podName: pod?.name ?? null,
    worktree: pod?.placement === "worktree",
    blockers: Object.freeze(blockers),
  });
}

/**
 * 工作树 pod 里这个仓库的检出：pod 自己的回执（准备投递要的同一份）。没有回执时预览报
 * `worktree-receipt-missing:<repositoryId>`（与 pod 工具的阻碍同形）——准备投递会以同一个原因拒绝；回执与当前绑定
 * 是否同代由准备投递核对。主 pod 为 null。
 */
async function checkoutOf(
  root: string,
  topology: ReturnType<typeof topologyOf>,
  repositoryId: string,
  context: Context,
): Promise<Readonly<{ checkout: QuickPlan["checkout"]; blockers: readonly string[] }>> {
  if (!topology.worktree || topology.podId === null || topology.podName === null) {
    return Object.freeze({ checkout: null, blockers: topology.blockers });
  }
  const podId = parseWakeflowDurableIdOfKindOrNull(topology.podId, "pod");
  const repository = parseWakeflowDurableIdOfKindOrNull(repositoryId, "repository");
  const directory = await openRoot(root);
  try {
    const receipt =
      podId === null || repository === null
        ? null
        : await readPodWorktreeReceipt(
            directory,
            context.host.current.hostId,
            podId,
            repository,
            signalOptions(context.execution.signal),
          );
    return Object.freeze({
      checkout: Object.freeze({
        podName: topology.podName,
        branch: receipt?.branch ?? null,
        receiptDigest: receipt?.receiptDigest ?? null,
      }),
      blockers: Object.freeze([
        ...topology.blockers,
        ...(receipt === null && repository !== null
          ? [`worktree-receipt-missing:${repositoryId}`]
          : []),
      ]),
    });
  } finally {
    await directory.close();
  }
}

function planOf(
  snapshot: Readonly<WakeflowConfigAuthoritySnapshot>,
  request: QuickDemandRequest,
  topology: ReturnType<typeof topologyOf>,
  checkout: Awaited<ReturnType<typeof checkoutOf>>,
): Readonly<QuickPlan> {
  const language = snapshot.model.presentation.language;
  const title = singleLine(request.title, 120);
  const goal = paragraph(request.request);
  const criteria = (request.doneWhen ?? [request.request]).map((entry, index) =>
    Object.freeze({
      itemId: `ac-${index + 1}`,
      text: singleLine(entry, CRITERION_MAXIMUM_CODE_POINTS),
    }),
  );
  const documents = documentsOf(
    language,
    title,
    goal,
    criteria,
    topology.repositoryName ?? request.repositoryId,
  );
  return Object.freeze({
    language,
    title,
    request: goal,
    repositoryId: request.repositoryId,
    repositoryName: topology.repositoryName,
    designSurfaceId: topology.designSurfaceId,
    controllerWindowId: topology.controllerWindowId,
    podId: topology.podId,
    checkout: checkout.checkout,
    blockers: checkout.blockers,
    criteria: Object.freeze(criteria),
    ...documents,
  });
}

/**
 * 计划摘要只盖调用方确认的内容与解析出来的拓扑；确认时间不在里面，所以预览与应用算出同一个值。工作树 pod 的
 * 计划还盖它的检出（回执摘要），主 pod 的计划没有这一项。
 */
function planDigestOf(plan: Readonly<QuickPlan>): Sha256Digest {
  return computeCanonicalJsonSha256Digest({
    ...(plan.checkout === null ? {} : { checkout: plan.checkout }),
    kind: "WakeflowQuickDemandPlan",
    schemaVersion: 1,
    language: plan.language,
    title: plan.title,
    repositoryId: plan.repositoryId,
    designSurfaceId: plan.designSurfaceId,
    controllerWindowId: plan.controllerWindowId,
    podId: plan.podId,
    requirementDigest: computeSha256Digest(encodeUtf8(plan.requirement, "$plan")),
    landingDigest: computeSha256Digest(encodeUtf8(plan.landing, "$plan")),
  });
}

function packageOf(plan: Readonly<QuickPlan>, confirmedAt: string | null) {
  return {
    designSurfaceId: plan.designSurfaceId,
    title: plan.title,
    demandType: "requirement",
    priority: "P2",
    originWindowId: plan.controllerWindowId,
    testingDecision: { mode: "controller-only", summary: TEXT[plan.language].testingSummary },
    requirementPath: PLACEHOLDER_REQUIREMENT_PATH,
    landingPath: PLACEHOLDER_LANDING_PATH,
    ...(confirmedAt === null ? {} : { confirmation: { confirmedAt } }),
  };
}

/**
 * 内层每一步共用的那次调用：组合根的宿主运行时与同一份执行选项。每一步都是一个现成工具的 `run`，所以过期
 * 制品守卫在每次内层变更之前各过一次（裁定 X2）：两步之间制品被换掉时，下一个变更的步骤被拒，`runSteps`
 * 把它记成停下的那一步。
 */
interface Context {
  readonly host: Readonly<WakeflowHostRuntime>;
  readonly execution: Readonly<CommandExecution>;
}

function publish(
  root: string,
  plan: Readonly<QuickPlan>,
  body: Readonly<Record<string, unknown>>,
  confirmedAt: string | null,
  context: Context,
) {
  return PUBLISH_REQUIREMENT_TOOL.run(
    context.host,
    { root, action: "publish", package: packageOf(plan, confirmedAt), ...body },
    {
      ...context.execution,
      inlineDocuments: { requirement: plan.requirement, landing: plan.landing },
    },
  );
}

async function openRoot(root: string): Promise<RootedDirectory> {
  try {
    return await RootedDirectory.open(root, "$request.root");
  } catch (error: unknown) {
    if (error instanceof RootedDirectoryError) {
      fail("invalid-request", "workspace-root", "$request.root", { cause: error });
    }
    throw error;
  }
}

/** 计划的 pod 此刻有活动的 Demand（或有没收尾的 pod 事务）时，快速 Demand 不可用。 */
async function idleBlockers(root: string, podId: string | null, context: Context) {
  const directory = await openRoot(root);
  try {
    await assertNoActiveDemand(directory, context.execution.signal, null, podId);
    return Object.freeze([]);
  } catch (error: unknown) {
    if (!(error instanceof WakeflowError) || error.code !== "precondition-failed") throw error;
    const demandId = error.toPublicDetails().details?.demandId;
    return Object.freeze([demandId === undefined ? error.reason : `${error.reason}:${demandId}`]);
  } finally {
    await directory.close();
  }
}

async function readSnapshot(root: string, context: Context) {
  const directory = await openRoot(root);
  try {
    return await readWakeflowConfigAuthoritySnapshot(
      directory,
      signalOptions(context.execution.signal),
    );
  } catch (error: unknown) {
    // 与别的工具同一个回答：`config-authority`，配置比本构建新时是带版本的 `config-version-unsupported`。
    if (error instanceof WakeflowConfigAuthoritySnapshotError) failWakeflowConfigAuthority(error);
    throw error;
  } finally {
    await directory.close();
  }
}

/** 发布这一步的预览里，"还没有确认"不算快速 Demand 的阻塞项：确认发生在预览之后。 */
const CONFIRMATION_BLOCKER = "user-confirmation-missing";

async function previewBlockers(
  root: string,
  plan: Readonly<QuickPlan>,
  context: Context,
): Promise<readonly string[]> {
  if (plan.blockers.length > 0) return plan.blockers;
  const idle = await idleBlockers(root, plan.podId, context);
  const publication = await publish(root, plan, { mode: "preview" }, null, context);
  if (publication.kind !== "WakeflowRequirementPublicationPreview") {
    fail("unexpected", "quick-publication-preview", "$request");
  }
  return Object.freeze([
    ...idle,
    ...publication.blockers.filter((blocker) => blocker !== CONFIRMATION_BLOCKER),
  ]);
}

const STEPS = Object.freeze(["publish", "claim", "plan", "prepare"] as const);
type Step = (typeof STEPS)[number];

function waitingNext(blockers: readonly string[]): Readonly<NextProjection> {
  const ready = blockers.length === 0;
  return nextAt("requirement-confirmation", {
    owner: ready ? "user" : "controller",
    tool: ready ? "wakeflow_quick_demand" : null,
    blockers,
  });
}

function previewResult(
  plan: Readonly<QuickPlan>,
  blockers: readonly string[],
): Readonly<QuickDemandResult> {
  const ready = blockers.length === 0;
  return QUICK_DEMAND_CONTRACT.admitResult({
    kind: "WakeflowQuickDemandPreview" as const,
    schemaVersion: 1 as const,
    tool: QUICK_DEMAND_CONTRACT.name,
    mode: "preview" as const,
    status: ready ? ("ready" as const) : ("blocked" as const),
    blockers: [...blockers],
    planDigest: ready ? planDigestOf(plan) : null,
    summary: {
      title: plan.title,
      repositoryId: plan.repositoryId,
      repositoryName: plan.repositoryName,
      language: plan.language,
      criteria: plan.criteria.map((entry) => ({ ...entry })),
      requirement: plan.requirement,
      landing: plan.landing,
      steps: [...STEPS],
      ...(plan.checkout === null || plan.podId === null
        ? {}
        : {
            pod: { podId: plan.podId, name: plan.checkout.podName, branch: plan.checkout.branch },
          }),
    },
    next: waitingNext(blockers),
  });
}

/** 每一步自己的幂等键：由计划摘要派生，所以同一次确认重放时每一步都重放。 */
function stepKey(planDigest: string, step: Step): string {
  return `quick.${planDigest.slice("sha256:".length, "sha256:".length + 40)}.${step}`;
}

function taskPackageOf(plan: Readonly<QuickPlan>, requirementId: string, recordDigest: string) {
  const text = TEXT[plan.language];
  return {
    assignment: { repositoryId: plan.repositoryId },
    workType: "implementation",
    objective: plan.request,
    confirmedContext: [...text.context],
    selectedAuthorityMemberRefs: [
      `requirements/${requirementId}/requirement.md`,
      `requirements/${requirementId}/landing.md`,
    ],
    boundaries: {
      inScope: [text.inScope],
      outOfScope: [text.outOfScope],
      forbidden: [text.forbidden],
    },
    // 四条保证之一：结果绑定到提交。除了 `commitExpectation`，这句话也写进完成预期与投递文本：1.4 第 6 段的
    // 现场里，生成的文字没有一处说“提交”，目标窗口的 auto 模式把 `git commit` 当成没人要求的动作拒绝了。
    completionExpectations: [...plan.criteria.map((entry) => entry.text), text.commit],
    commitExpectation: "commit",
    acceptanceAnchors: plan.criteria.map((entry) => ({
      anchorId: entry.itemId,
      claim: entry.text,
      probe: text.probe,
      expected: text.expected,
      requirementRef: { recordDigest, sectionAnchor: "acceptance-criteria", itemId: entry.itemId },
    })),
    lineage: null,
    sectionAnchors: ["goal"],
  };
}

interface Progress {
  requirementId: string | null;
  demandId: string | null;
  targetTaskId: string | null;
  /** 等待确认时是本工具的 `next`，否则原样取自最近一步的结果（结果类型里的工具名是字符串）。 */
  next: Readonly<NextProjection> | QuickDemandResult["next"];
  delivery: Readonly<PrepareDeliveryResult> | null;
  readonly steps: { step: Step; status: string; error?: Readonly<Record<string, unknown>> }[];
}

const CLAIM_STREAM_REVISION = 1;

/** 已经认领了这份需求包的 Demand；包还没有发布或还没有被认领时为 null。 */
async function claimingDemandOf(root: string, requirementId: string, context: Context) {
  try {
    const board = await INSPECT_BOARD_TOOL.run(
      context.host,
      { root, view: "package", requirementId },
      context.execution,
    );
    if (!("package" in board) || board.package.claim === null) return null;
    return { id: board.package.claim.demandId, status: board.package.status };
  } catch (error: unknown) {
    if (error instanceof WakeflowError && error.code === "not-found") return null;
    throw error;
  }
}

/**
 * 应用之前再核一次计划的 pod 是否空闲——预览之后可能有别的 Demand 被认领了。在发布之前核，免得留下一份
 * 没人认领的需求包。占着 pod 的 Demand 认领了这份包时放行，重放能否沿用它由认领这一步核对。
 */
async function assertIdleOrOwn(
  request: QuickDemandRequest,
  plan: Readonly<QuickPlan>,
  requirementId: string | null,
  context: Context,
): Promise<void> {
  const busy = await idleBlockers(request.root, plan.podId, context);
  if (busy.length === 0) return;
  const own =
    requirementId === null ? null : await claimingDemandOf(request.root, requirementId, context);
  if (own !== null && busy.includes(`pod-busy:${own.id}`)) return;
  failWithBlockers(busy, "$request");
}

/** 发布之后别的 Controller 也能从看板认领这份包。重放只沿用能确认属于计划的 pod 的 Demand。 */
async function claim(
  request: QuickDemandRequest,
  plan: Readonly<QuickPlan>,
  requirementId: string,
  context: Context,
  progress: Progress,
): Promise<string> {
  const existing = await claimingDemandOf(request.root, requirementId, context);
  if (existing !== null) {
    const directory = await openRoot(request.root);
    try {
      const podId = await readDemandPodId(directory, existing.id, context.execution.signal);
      if (podId !== plan.podId) {
        const blockers = [`package-claim:${existing.status}:${existing.id}:${podId ?? "unknown"}`];
        progress.next = blockedNext(blockers);
        failWithBlockers(blockers, "$board");
      }
    } finally {
      await directory.close();
    }
    progress.demandId = existing.id;
    progress.steps.push({ step: "claim", status: "current" });
    return existing.id;
  }
  const created = await CREATE_DEMAND_TOOL.run(
    context.host,
    {
      root: request.root,
      mode: "apply",
      requirementId,
      demand: {
        title: plan.title,
        goal: plan.request,
        completionDefinition: TEXT[plan.language].completionBody,
      },
    },
    context.execution,
  );
  if (created.kind !== "WakeflowDemandCreationMutation") {
    failWithBlockers(created.blockers, "$request");
  }
  progress.demandId = created.publication.demandId;
  progress.next = created.next;
  progress.steps.push({ step: "claim", status: created.disposition });
  return created.publication.demandId;
}

/** 按顺序走四步；哪一步抛出已归类的拒绝就停在那一步，之前的各步已经落账。 */
async function runSteps(
  request: QuickDemandRequest,
  plan: Readonly<QuickPlan>,
  planDigest: Sha256Digest,
  context: Context,
  progress: Progress,
): Promise<void> {
  const confirmedAt = request.confirmation?.confirmedAt ?? null;
  const preview = await publish(request.root, plan, { mode: "preview" }, confirmedAt, context);
  if (preview.kind !== "WakeflowRequirementPublicationPreview" || preview.planDigest === null) {
    failWithBlockers(
      preview.kind === "WakeflowRequirementPublicationPreview" ? preview.blockers : [],
      "$request",
    );
  }
  await assertIdleOrOwn(request, plan, preview.requirementId, context);
  const published = await publish(
    request.root,
    plan,
    { mode: "apply", planDigest: preview.planDigest },
    confirmedAt,
    context,
  );
  if (published.kind !== "WakeflowRequirementPublicationMutation") {
    fail("unexpected", "quick-publication", "$request");
  }
  progress.requirementId = published.package.requirementId;
  progress.next = published.next;
  progress.steps.push({ step: "publish", status: published.disposition });

  const demandId = await claim(request, plan, published.package.requirementId, context, progress);

  const planned = await PLAN_TARGET_TASK_TOOL.run(
    context.host,
    {
      root: request.root,
      demandId,
      idempotencyKey: stepKey(planDigest, "plan"),
      // 认领是事件流的第一条事件，规划紧跟其后；重放时也是同一个值，规划的请求因此逐字节相同。
      expectedStreamRevision: CLAIM_STREAM_REVISION,
      taskPackage: taskPackageOf(
        plan,
        published.package.requirementId,
        published.package.recordDigest,
      ),
    },
    context.execution,
  );
  progress.targetTaskId = planned.targetTask.targetTaskId;
  progress.next = planned.next;
  progress.steps.push({ step: "plan", status: planned.status });

  const prepared = await PREPARE_DELIVERY_TOOL.run(
    context.host,
    {
      root: request.root,
      demandId,
      idempotencyKey: stepKey(planDigest, "prepare"),
      expectedStreamRevision: planned.event.streamRevision,
      targetTaskId: planned.targetTask.targetTaskId,
      authored: {
        goal: plan.request,
        focus: plan.criteria.slice(0, 2).map((entry) => entry.text),
        boundary: TEXT[plan.language].boundary,
      },
      language: plan.language,
    },
    context.execution,
  );
  progress.delivery = prepared;
  progress.next = prepared.next;
  progress.steps.push({ step: "prepare", status: prepared.status });
}

function mutationResult(progress: Progress, stoppedAt: Step | null): Readonly<QuickDemandResult> {
  return QUICK_DEMAND_CONTRACT.admitResult({
    kind: "WakeflowQuickDemandMutation" as const,
    schemaVersion: 1 as const,
    tool: QUICK_DEMAND_CONTRACT.name,
    mode: "apply" as const,
    status: stoppedAt === null ? ("prepared" as const) : ("stopped" as const),
    stoppedAt,
    requirementId: progress.requirementId,
    demandId: progress.demandId,
    targetTaskId: progress.targetTaskId,
    steps: progress.steps,
    ...(progress.delivery === null ? {} : { delivery: progress.delivery }),
    next: progress.next,
  });
}

async function apply(
  request: QuickDemandRequest,
  plan: Readonly<QuickPlan>,
  context: Context,
): Promise<Readonly<QuickDemandResult>> {
  if (plan.blockers.length > 0) failWithBlockers(plan.blockers, "$request.repositoryId");
  const planDigest = planDigestOf(plan);
  if (request.planDigest !== planDigest) {
    fail("precondition-failed", "plan-drift", "$request.planDigest");
  }
  const progress: Progress = {
    requirementId: null,
    demandId: null,
    targetTaskId: null,
    next: waitingNext([]),
    delivery: null,
    steps: [],
  };
  try {
    await runSteps(request, plan, planDigest, context, progress);
    return mutationResult(progress, null);
  } catch (error: unknown) {
    if (context.execution.signal?.aborted === true) throw error;
    const failure = toWakeflowError(error, "$request");
    // 没人认领的错误是编程错误的出口；什么都还没落账时原样拒绝，调用方看到的就是那一步的拒绝。
    if (failure.code === "unexpected" || progress.steps.length === 0) throw error;
    const stoppedAt = STEPS[progress.steps.length] ?? "prepare";
    progress.steps.push({ step: stoppedAt, status: "refused", error: failure.toPublicDetails() });
    return mutationResult(progress, stoppedAt);
  }
}

/**
 * 快速 Demand 的运行：发布、认领、规划与准备投递都是切片 `tool.ts` 里的现成工具，宿主与执行选项原样交下去。
 * 它不经命令外壳：在自己的入口用外壳的同一个被动解析准入一次，再跑一次请求 Schema（R13）；apply 在请求准入
 * 之后、读任何东西之前先过一次过期制品守卫（与外壳同一个位置，裁定 X1），之后每次内层变更各再过一次（X2）。
 */
async function runQuickDemand(
  host: Readonly<WakeflowHostRuntime>,
  value: unknown,
  execution: Readonly<CommandExecution> = {},
): Promise<Readonly<QuickDemandResult>> {
  const request = QUICK_DEMAND_CONTRACT.parseRequest(parsePublicRequestJson(value));
  if (request.mode !== "preview") execution.beforeMutation?.();
  const context: Context = Object.freeze({ host, execution });
  const snapshot = await readSnapshot(request.root, context);
  // 认出的 Controller 在它自己的 pod 里起；别的调用者与认不出的调用者在主 pod。认领走建 Demand 的缺省 pod，问的是
  // 同一句（`callerControllerPodId`），所以不再显式传 `podId`。
  const topology = topologyOf(
    snapshot,
    request.repositoryId,
    callerControllerPodId(snapshot, execution.caller),
  );
  const checkout = await checkoutOf(request.root, topology, request.repositoryId, context);
  const plan = planOf(snapshot, request, topology, checkout);
  if (request.mode === "apply") return apply(request, plan, context);
  return previewResult(plan, await previewBlockers(request.root, plan, context));
}

export const QUICK_DEMAND_TOOL = defineTool(QUICK_DEMAND_CONTRACT, runQuickDemand);
