import path from "node:path";
import { pathToFileURL } from "node:url";
import { verifyArtifactAgainstManifest } from "../artifacts/check-plugin-artifacts.js";
import { sha256 } from "../verification/files.js";

/**
 * Wakeflow Tooling / Metrics：从一份制品里加载读归档要用的已编译运行时模块（数据地图第 6 节第 4 条，登记 L34）。
 *
 * 归档已经有三个读者，测量工具不再多一个：提交序列、审计、判断、问题与路线都由制品自己的模块算，这里只按文件
 * 路径动态导入（与 `tooling/lab/synthetic-host.ts` 同一种做法，`tooling/` 不能导入 `src/`），再按结构给回来的
 * 值写上类型。下面的接口只写本目录读到的成员；值的形状由运行时的 Schema 与解码认定，这里不重新解析。
 *
 * 加载前照 lab 的做法核对制品与它的清单（`verifyArtifactAgainstManifest`），结果里带上宿主、版本与清单摘要，
 * 读数的人知道是哪一版运行时算的。整份只读：打开的根都以 `durability: "none"` 打开，从不写。
 *
 * 工作区普查（`workspace-census.ts`）也经这里读：活动根里的提交序列、hook 记录（服务端的解析与它记录投递结局时
 * 读的那一份）、落地判定、hook 一侧的结构化配置读取。需求包的验收条目与测试决策一节同样经运行时的读法读。
 */

/** 缺省的制品：本检出里提交的 Claude Code 制品（相对仓库根）。 */
export const DEFAULT_ARCHIVE_RUNTIME_ARTIFACT = "plugins/claude-code-wakeflow";

/** 运行时打开的根：只用到它的绝对路径与关闭。 */
export interface RuntimeRoot {
  readonly absolutePath: string;
  close(): Promise<void>;
}

/** 提交里的一条持久化事件（升级之前的封装）。 */
export interface RuntimeStoredEvent {
  readonly eventId: string;
  readonly streamRevision: number;
  readonly recordedAt: string;
  readonly eventType: string;
  readonly data: unknown;
}

export interface RuntimeCommit {
  readonly commitSequence: number;
  readonly events: readonly RuntimeStoredEvent[];
}

/** 一个目标在聚合里的当前状态：只读标识、工作类型与阶段。 */
export interface RuntimeTargetState {
  readonly targetTaskId: string;
  readonly workType: string;
  readonly phase: string;
}

export interface RuntimeAggregate {
  readonly streamRevision: number;
  readonly state: Readonly<{
    readonly lifecycle: string;
    readonly targetTasks: readonly RuntimeTargetState[];
  }>;
}

/** 完整审计出的历史：本目录只读聚合与重放的提交数，其余原样交回运行时的函数。 */
export interface RuntimeHistory {
  readonly aggregate: RuntimeAggregate;
  readonly replayedCommitCount: number;
  /** 审计出的已规划包（规划缺口读它们的锚点）；原样交回运行时。 */
  readonly taskPackages?: readonly Readonly<{ readonly taskPackage: unknown }>[];
}

/** 归档清单的回执摘要（`locateLatestDemandArchive`）。 */
export interface RuntimeArchiveSummary {
  readonly demandId: string;
  readonly archiveRef: string;
  readonly outcome: "completed" | "cancelled";
  readonly archivedAt: string;
  readonly terminalEvent: Readonly<{ readonly eventId: string; readonly streamRevision: number }>;
}

/** 测试合同里的一步：只读标识与它引用的验收条目。 */
export interface RuntimeTestContractStep {
  readonly stepId: string;
  readonly requirementRef: Readonly<{ itemId: string }>;
}

/** 测试结果的一步：判定与失败分类（运行时的词汇）。 */
export interface RuntimeTestStepRecord {
  readonly stepId: string;
  readonly verdict: string;
  readonly failure?: Readonly<{ classification: string }>;
  /** 这一步引用的证据（相对 Demand 根的路径与文件字节的摘要）；`wf live check` 拿它比对记下的证据。 */
  readonly evidence?: Readonly<{ ref: string; digest: string }>;
}

/**
 * 结果里的报告：实现报告带上报的提交，测试报告带逐步的判定与整体判定。两种报告的其余成员这里不读。
 */
export interface RuntimeResultReport {
  readonly verdict?: string;
  readonly steps?: readonly RuntimeTestStepRecord[];
  readonly repositoryChange?: Readonly<{
    repositoryId: string;
    commits: readonly Readonly<{ value: string }>[];
  }>;
}

/** 受管证据清单的来源：提交证据带仓库、提交号与登记时的观察（改动的路径数、补丁字节数）。 */
export interface RuntimeEvidenceSource {
  readonly kind: string;
  readonly repositoryId?: string;
  readonly commitOid?: string;
  readonly observation?: Readonly<{
    changedPathCount: number;
    patch: Readonly<{ bytes: number }>;
  }>;
}

/**
 * 升级到当前版本的领域事件：只写本目录读到的事件与成员。别的事件种类按 `eventType` 认，不读数据。
 */
export type RuntimeEvent =
  | Readonly<{
      eventType: "tasking.target-task-planned";
      recordedAt: string;
      data: Readonly<{
        taskPackage: Readonly<{
          targetTaskId: string;
          workType: string;
          testContract?: Readonly<{ steps: readonly RuntimeTestContractStep[] }>;
          lineage?: Readonly<{ kind: string; replacesTargetTaskId?: string }> | null;
        }>;
      }>;
    }>
  | Readonly<{
      eventType: "delivery.delivery-prepared";
      recordedAt: string;
      data: Readonly<{
        envelope: Readonly<{
          deliveryId: string;
          workType: string;
          target: Readonly<{ targetTaskId: string }>;
          /** 普查读的四个：许可的 prompt 摘要与文本（许可身份行在里面）、准备时刻、路由的宿主。 */
          promptDigest?: string;
          portablePrompt?: string;
          preparedAt?: string;
          route?: Readonly<{ hostId: string }>;
        }>;
      }>;
    }>
  | Readonly<{
      eventType: "delivery.delivery-outcome-recorded";
      recordedAt: string;
      data: Readonly<{
        outcome: Readonly<{
          deliveryId: string;
          generation: number;
          disposition: string;
          /** 结局引用的 hook 记录（落地证据）；没有为 null。 */
          evidence?: Readonly<{ hookRecordId: string | null }>;
        }>;
      }>;
    }>
  | Readonly<{
      eventType: "delivery.delivery-rearmed";
      recordedAt: string;
      data: Readonly<{ rearm: Readonly<{ deliveryId: string; generation: number }> }>;
    }>
  | Readonly<{
      eventType: "result.target-result-recorded";
      recordedAt: string;
      data: Readonly<{
        result: Readonly<{
          targetResultId: string;
          targetTaskId: string;
          deliveryId: string;
          workType?: string;
          report?: RuntimeResultReport;
          testExecution?: Readonly<{ ordinal: number }>;
        }>;
        /** 导入那一刻对目标会话的 prompt 归类（事件数据版本 2 的可选成员；更早的结果没有）。 */
        sessionPrompts?: Readonly<{
          status: string;
          nudgePrompts: number;
          outsidePrompts: number;
        }>;
      }>;
    }>
  | Readonly<{
      eventType: "evidence.managed-evidence-recorded";
      recordedAt: string;
      data: Readonly<{
        manifest: Readonly<{
          source: RuntimeEvidenceSource;
          /** `wf live check` 读的两项：记录标识与逐文件的清单（结果返回的引用对由它们给出）。 */
          evidenceId?: string;
          payload?: Readonly<{
            treeManifest: Readonly<{
              files: readonly Readonly<{ ref: string; digest: string }>[];
            }>;
          }>;
        }>;
      }>;
    }>
  | Readonly<{
      eventType: "result.callback-reissued";
      recordedAt: string;
      data: Readonly<{ reissue: Readonly<{ targetResultId: string }> }>;
    }>
  | Readonly<{
      eventType: "review.target-result-decided";
      recordedAt: string;
      data: Readonly<{
        decision: Readonly<{
          targetTaskId: string;
          decision: string;
          reviewed: Readonly<{ targetResultId: string }>;
          /** 测试决定的升级：分类与 `harness-defect` 点名的步骤（`wf live check` 的出路一行读它）；实现决定没有。 */
          escalation?: Readonly<{ classification: string; stepIds?: readonly string[] }> | null;
        }>;
      }>;
    }>
  | Readonly<{
      eventType: "lifecycle.demand-continued";
      recordedAt: string;
      data: Readonly<{ continuation: Readonly<{ kind: string }> }>;
    }>
  | Readonly<{
      eventType:
        | "publication.demand-published"
        | "lifecycle.demand-cancelled"
        | "lifecycle.demand-completed"
        | "lifecycle.demand-escalated"
        | "lifecycle.decision-recorded"
        | "review.product-defect-remediation-authorized";
      recordedAt: string;
      data: unknown;
    }>;

/** 判断的输出（`judgeDemand`）：本目录读到的成员。 */
export interface RuntimeUnitJudgment {
  readonly kind: string;
  readonly conclusion: string;
  readonly basis: string;
  readonly grounds: readonly unknown[];
  readonly own: Readonly<{ readonly conclusion: string }>;
}

export interface RuntimeAttentionItem {
  readonly kind: string;
  readonly by?: string;
  readonly own?: string;
  /** 第五种（`commits-unobserved`）：目标的序号、报告里的提交数与其中没有带观察的提交记录的个数。 */
  readonly ordinal?: number | null;
  readonly reported?: number;
  readonly unobserved?: number;
}

export interface RuntimeJudgment {
  readonly targets: readonly Readonly<{
    readonly workType: string;
    readonly accepted: boolean;
    readonly acceptedKnowingFacts: boolean | null;
    readonly units: readonly RuntimeUnitJudgment[];
  }>[];
  readonly attention: readonly RuntimeAttentionItem[];
  readonly acceptsBeforeJudgmentFacts: number;
  readonly answersRecorded: number;
}

/** 问过使用者的事（`demandUserQuestionsOf`）。 */
export interface RuntimeUserQuestions {
  readonly questions: readonly Readonly<{
    readonly path: "escalation" | "park";
    readonly askedAt: string;
    readonly answer: Readonly<{ readonly answeredAt: string }> | null;
    readonly followedWithoutAnswer: unknown;
  }>[];
  readonly blockedBeforeJudgmentFacts: number;
}

/** 宽松的归档读取（`readDemandArchiveEvents`，归档页的度量用它）。 */
export interface RuntimeLenientArchiveEvents {
  readonly eventCommits: number;
  readonly events: readonly Readonly<{
    readonly eventType: string;
    readonly recordedAt: string;
    readonly data: unknown;
  }>[];
}

/** 路线（`buildDemandControllerRoute`）：本目录读到的成员。 */
export interface RuntimeRoute {
  readonly disposition: string;
  readonly frontiers: readonly Readonly<{
    readonly scope: string;
    readonly kind: string;
    readonly target?: Readonly<{ readonly targetTaskId: string }>;
  }>[];
  readonly blockers: readonly Readonly<{ readonly kind: string }>[];
}

export interface RuntimeNext {
  readonly frontier: string | null;
  readonly owner: string;
  readonly suggestedTool: string | null;
  readonly subject?: Readonly<{ readonly targetTaskId?: string }>;
}

/** 归档模式的根权威：路线读的五个成员，加上它们的出处（归档负载与账本）。 */
export interface RuntimeArchivedAuthority {
  readonly identity: unknown;
  readonly identityDigest: string;
  readonly authority: unknown;
  readonly authorityDigest: string;
  readonly admittedAuthority: unknown;
}

/** 一条 hook 记录：本目录读到的成员（服务端的解析，`readHostHookObservations`）。 */
export interface RuntimeHookRecord {
  readonly recordId: string;
  readonly event: string;
  readonly sessionId: string;
  readonly cwd: string;
  readonly recordedAt: string;
  readonly promptDigest: string | null;
  readonly promptPermitIds: readonly string[] | null;
  readonly startSource: string | null;
  /**
   * 现场一轮的判定（`wf live check`）另读的几项：运行时的解析总是给出它们（没有为 null）；这里写成可缺省，只为
   * 测试手写的记录不必逐项补齐。
   */
  readonly endReason?: string | null;
  readonly hostProcessId?: number | null;
  readonly permissionMode?: string | null;
  readonly effort?: string | null;
  readonly artifactManifestDigest?: string | null;
  readonly artifactVersion?: string | null;
  readonly notificationType?: string | null;
}

export interface RuntimeHookInventory {
  readonly records: readonly RuntimeHookRecord[];
  /** 记录命名而读不出的文件（以及叶子位置上的目录或链接）。 */
  readonly unreadable: number;
  readonly complete: boolean;
}

export interface ArchiveRuntime {
  readonly candidate: Readonly<{ hostId: string; version: string; manifestDigest: string }>;
  /** 测试逐步记录的判定与失败分类：运行时自己的词汇，按它的次序。 */
  readonly testVocabulary: Readonly<{
    verdicts: readonly string[];
    classifications: readonly string[];
  }>;
  openRoot(absolutePath: string, label: string): Promise<RuntimeRoot>;
  /** 活动根里一个 Demand 的提交序列（`private` 节点政策，与事件存储读的同一个读取器）。 */
  readActiveCommits(demandRoot: RuntimeRoot): Promise<readonly RuntimeCommit[]>;
  /** 需求包记录的验收条目（`ac-N`，经运行时的 `readRequirementPackageItems`）；读不出为 null。 */
  readCriteria(
    ledger: RuntimeRoot,
    lineage: Readonly<{ requirementId: string; recordDigest: string }>,
  ): Promise<readonly string[] | null>;
  /** landing 文档里测试决策一节的顶层条目（运行时的章节与列表读法）；没有这一节为空，读不出时抛出。 */
  readTestingDecisionItems(
    ledger: RuntimeRoot,
    lineage: Readonly<{ requirementId: string; recordDigest: string }>,
  ): Promise<readonly string[]>;
  /**
   * 一个宿主保留的全部 hook 记录（可按事件筛，可只取不早于 `since` 的），按文件名排序。超过读取上限时内核留下文件名
   * 最早的那些，`complete` 为 false；给 `since` 让一次现场判定读到的是它自己那一段的记录。
   */
  readHookRecords(
    root: RuntimeRoot,
    hostId: string,
    event: string | undefined,
    since?: string,
  ): Promise<RuntimeHookInventory>;
  /** 服务端记录投递结局时读的那一份：一个会话自 `since` 起的记录（`readWakeflowSessionRecords`）。 */
  readSessionRecords(
    root: RuntimeRoot,
    hostId: string,
    sessionId: string,
    since: string,
  ): Promise<readonly RuntimeHookRecord[]>;
  findPromptLanding(
    records: readonly RuntimeHookRecord[],
    permit: Readonly<{ promptDigest: string; permitId: string }>,
  ): Readonly<{ record: RuntimeHookRecord; match: "digest" | "identity" }> | null;
  extractPromptPermitIds(prompt: string): readonly string[];
  /** hook 一侧的结构化配置读取（`readWakeflowConfigRecord`）：读不出为 null。 */
  readConfigRecord(workspacePath: string): Promise<Readonly<Record<string, unknown>> | null>;
  listArchivedDemandIds(ledger: RuntimeRoot): Promise<readonly string[]>;
  locateLatestDemandArchive(
    ledger: RuntimeRoot,
    demandId: string,
  ): Promise<RuntimeArchiveSummary | null>;
  readArchivedDemandHistory(ledger: RuntimeRoot, archiveRef: string): Promise<RuntimeHistory>;
  readArchivedCommits(payload: RuntimeRoot): Promise<readonly RuntimeCommit[]>;
  readLenientArchiveEvents(
    ledger: RuntimeRoot,
    archiveRef: string,
  ): Promise<RuntimeLenientArchiveEvents>;
  auditCommits(commits: readonly RuntimeCommit[]): RuntimeHistory;
  upcast(event: RuntimeStoredEvent): RuntimeEvent;
  applyCommit(aggregate: RuntimeAggregate | null, commit: RuntimeCommit): RuntimeAggregate;
  judge(history: RuntimeHistory): Readonly<{
    judgment: RuntimeJudgment;
    questions: RuntimeUserQuestions;
  }>;
  readArchivedAuthority(
    ledger: RuntimeRoot,
    payload: RuntimeRoot,
    firstCommit: RuntimeCommit,
  ): Promise<RuntimeArchivedAuthority>;
  /**
   * 一个提交前缀之后的路线与 `next`。`gap`：这一步按运行时自己的规划事实（`readDemandPlanningFacts`）与实现规划
   * 准入（`implementationPlanningAdmitted`）算出的规划缺口——准入时是还没有实现包锚到的条目，不准入时为空；制品
   * 没有这两个成员（1.4.12 批 N1 之前）时为 null，路线照旧只用两份来源。
   */
  route(
    ledger: RuntimeRoot,
    authority: RuntimeArchivedAuthority,
    firstCommit: RuntimeCommit,
    history: RuntimeHistory,
  ): Promise<Readonly<{ route: RuntimeRoute; next: RuntimeNext; gap: readonly string[] | null }>>;
  readonly frontierTable: Readonly<
    Record<string, Readonly<{ owner: string; tool: string | null }>>
  >;
}

type Module = Readonly<Record<string, unknown>>;

class ArchiveRuntimeUnavailable extends Error {}

function member<Value>(module: Module, name: string, kind: "function" | "object"): Value {
  const value = module[name];
  if (typeof value !== kind || value === null) {
    throw new ArchiveRuntimeUnavailable(`archive runtime member ${name} is not a ${kind}`);
  }
  return value as Value;
}

/** 较新的制品才有的函数：模块或成员不在时为 null（只有模块找不到这一种加载失败算"不在"）。 */
function optionalFunction<Value>(module: Module | null, name: string): Value | null {
  const value = module?.[name];
  return typeof value === "function" ? (value as Value) : null;
}

function isModuleNotFound(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    (error as { code?: unknown }).code === "ERR_MODULE_NOT_FOUND"
  );
}

/** 运行时自己的读取上限：权威记录 1 MiB（与 `demand-event-sourcing-root-authority` 的那一个相同）。 */
const AUTHORITY_MAXIMUM_BYTES = 1024 * 1024;
/** 需求包文档的读取上限：与覆盖门读 requirement 文档的那一个相同（4 MiB）。 */
const DOCUMENT_MAXIMUM_BYTES = 4 * 1024 * 1024;

type Open = (value: string, label: string, options: { durability: "none" }) => Promise<RuntimeRoot>;
type ReadJson = (
  root: RuntimeRoot,
  ref: unknown,
  options: { maximumBytes: unknown },
) => Promise<{ readonly text: string }>;
type Upcast = (event: unknown) => RuntimeEvent;

/**
 * 加载一份制品的运行时模块。制品与清单不符、或某个成员不在时抛出：命令以"输入或执行不可用"失败，不会拿半份
 * 运行时去读。
 */
export async function loadArchiveRuntime(artifact: string): Promise<ArchiveRuntime> {
  const verified = verifyArtifactAgainstManifest(artifact);
  const { hostId, version } = verified.manifest;
  if (typeof hostId !== "string" || typeof version !== "string") {
    throw new ArchiveRuntimeUnavailable("artifact identity is not available");
  }
  const candidate = Object.freeze({
    hostId,
    version,
    manifestDigest: sha256(verified.manifestBytes),
  });
  const load = async (relative: string): Promise<Module> =>
    import(pathToFileURL(path.join(artifact, "lib", ...relative.split("/"))).href);
  const loadOptional = async (relative: string): Promise<Module | null> => {
    try {
      return await load(relative);
    } catch (error: unknown) {
      if (isModuleNotFound(error)) return null;
      throw error;
    }
  };
  const [planningFactsModule, aggregateStateModel] = await Promise.all([
    loadOptional("governance/demand/demand-planning-facts.js"),
    loadOptional("governance/demand/model/demand-aggregate-state-model.js"),
  ]);
  const readPlanningFacts = optionalFunction<
    (
      ledger: RuntimeRoot,
      loaded: unknown,
      taskPackages: readonly unknown[],
      signal: undefined,
    ) => Promise<Readonly<{ readonly uncovered: readonly string[] }>>
  >(planningFactsModule, "readDemandPlanningFacts");
  const planningAdmitted = optionalFunction<(state: unknown) => boolean>(
    aggregateStateModel,
    "implementationPlanningAdmitted",
  );
  const [
    rooted,
    locator,
    observation,
    reader,
    repository,
    upcaster,
    streamCommit,
    records,
    judgment,
    questions,
    snapshot,
    controllerRoute,
    nextProjection,
    paths,
    identityModel,
    authorityModel,
    rootAuthority,
    ledgerStore,
    jsonFile,
    byteCount,
    testVocabulary,
    acceptance,
    ledgerPaths,
    strictText,
    markdown,
    sectionVocabulary,
    hookObservations,
    windowRoute,
    promptDigest,
    hookWorkspaces,
  ] = await Promise.all(
    [
      "foundation/filesystem/rooted-directory.js",
      "governance/demand/demand-archive-locator.js",
      "governance/observation/archived-demand-observation.js",
      "governance/demand/event-sourcing/demand-file-event-store-reader.js",
      "governance/demand/event-sourcing/demand-event-sourcing-repository.js",
      "governance/demand/event-sourcing/demand-event-sourcing-upcaster.js",
      "governance/demand/event-sourcing/demand-event-stream-commit.js",
      "governance/observation/demand-judgment-records.js",
      "governance/observation/demand-judgment.js",
      "governance/observation/demand-user-questions.js",
      "governance/demand/demand-result-review-snapshot.js",
      "governance/controller/demand-controller-route.js",
      "kernel/next-projection.js",
      "governance/demand/event-sourcing/demand-event-sourcing-paths.js",
      "governance/demand/model/demand-identity.js",
      "governance/demand/model/demand-authority.js",
      "governance/demand/event-sourcing/demand-event-sourcing-root-authority.js",
      "governance/ledger/ledger-authority-store.js",
      "foundation/filesystem/deterministic-json-file.js",
      "foundation/numeric/byte-count.js",
      "contracts/vocabulary/test-step-vocabulary.js",
      "governance/demand/demand-acceptance-coverage.js",
      "governance/ledger/ledger-authority-paths.js",
      "foundation/filesystem/strict-text-file.js",
      "kernel/markdown-sections.js",
      "contracts/vocabulary/requirement-sections.js",
      "kernel/hook-observations.js",
      "workspace/host/wakeflow-window-route.js",
      "kernel/prompt-digest.js",
      "entrypoints/wakeflow-hook-workspaces.js",
    ].map(load),
  );
  const RootedDirectory = member<{ open: Open }>(rooted as Module, "RootedDirectory", "function");
  const Repository = member<{
    auditTargetResultHistoryOfCommits(commits: readonly RuntimeCommit[]): RuntimeHistory;
  }>(repository as Module, "DemandEventSourcingRepository", "function");
  const LedgerAuthorityStore = member<new (root: RuntimeRoot) => unknown>(
    ledgerStore as Module,
    "LedgerAuthorityStore",
    "function",
  );
  const upcast = member<Upcast>(
    upcaster as Module,
    "upcastDemandEventSourcingStoredEvent",
    "function",
  );
  const readJson = member<ReadJson>(jsonFile as Module, "readDeterministicJsonFile", "function");
  const parseByteCount = member<(value: number) => unknown>(
    byteCount as Module,
    "parseByteCount",
    "function",
  );
  const judgmentRecordsOf = member<(history: RuntimeHistory) => unknown>(
    records as Module,
    "demandJudgmentRecordsOf",
    "function",
  );
  const judgeDemand = member<(records: unknown) => RuntimeJudgment>(
    judgment as Module,
    "judgeDemand",
    "function",
  );
  const userQuestionsOf = member<
    (history: RuntimeHistory, records: unknown) => RuntimeUserQuestions
  >(questions as Module, "demandUserQuestionsOf", "function");
  const snapshotOf = member<(history: RuntimeHistory) => unknown>(
    snapshot as Module,
    "buildDemandResultReviewSnapshotFromHistory",
    "function",
  );
  const buildRoute = member<
    (loaded: unknown, snapshot: unknown, planning?: unknown) => RuntimeRoute
  >(controllerRoute as Module, "buildDemandControllerRoute", "function");
  const deriveNext = member<(route: RuntimeRoute) => RuntimeNext>(
    nextProjection as Module,
    "deriveNextProjection",
    "function",
  );
  const parseIdentity = member<(text: string) => unknown>(
    identityModel as Module,
    "parseDemandIdentityDocument",
    "function",
  );
  const identityDigestOf = member<(identity: unknown) => string>(
    identityModel as Module,
    "computeDemandIdentityDigest",
    "function",
  );
  const parseAuthority = member<(text: string, identity: unknown) => unknown>(
    authorityModel as Module,
    "parseDemandAuthorityDocument",
    "function",
  );
  const authorityDigestOf = member<(authority: unknown) => string>(
    authorityModel as Module,
    "computeDemandAuthorityDigest",
    "function",
  );
  const admit = member<(identity: unknown, authority: unknown, store: unknown) => Promise<unknown>>(
    authorityModel as Module,
    "admitDemandAuthority",
    "function",
  );
  const identityRef = (paths as Module).DEMAND_EVENT_SOURCING_IDENTITY_REF;
  const authorityRef = (paths as Module).DEMAND_EVENT_SOURCING_AUTHORITY_REF;
  const identityBytes = (rootAuthority as Module).DEMAND_IDENTITY_MAXIMUM_BYTES;
  if (
    typeof identityRef !== "string" ||
    typeof authorityRef !== "string" ||
    typeof identityBytes !== "number"
  ) {
    throw new ArchiveRuntimeUnavailable("archive runtime paths are not available");
  }
  const authorityBytes = parseByteCount(AUTHORITY_MAXIMUM_BYTES);
  const readArchivedCommits = member<
    (
      root: RuntimeRoot,
      signal: undefined,
      policy: "archived",
    ) => Promise<{
      readonly commits: readonly RuntimeCommit[];
    }>
  >(reader as Module, "readAllDemandFileEventCommits", "function");
  const frontierTable = member<ArchiveRuntime["frontierTable"]>(
    nextProjection as Module,
    "NEXT_FRONTIER_TABLE",
    "object",
  );
  const listIds = member<(ledger: RuntimeRoot, signal: undefined) => Promise<readonly string[]>>(
    locator as Module,
    "listArchivedDemandIds",
    "function",
  );
  const locate = member<
    (
      ledger: RuntimeRoot,
      demandId: string,
      signal: undefined,
    ) => Promise<RuntimeArchiveSummary | null>
  >(locator as Module, "locateLatestDemandArchive", "function");
  const lenient = member<
    (
      ledger: RuntimeRoot,
      archiveRef: string,
      signal: undefined,
    ) => Promise<RuntimeLenientArchiveEvents>
  >(locator as Module, "readDemandArchiveEvents", "function");
  const history = member<
    (ledger: RuntimeRoot, archiveRef: string, signal: undefined) => Promise<RuntimeHistory>
  >(observation as Module, "readArchivedDemandHistory", "function");
  const apply = member<
    (aggregate: RuntimeAggregate | null, commit: RuntimeCommit) => RuntimeAggregate
  >(streamCommit as Module, "applyDemandEventStreamCommit", "function");
  const readActive = member<
    (
      root: RuntimeRoot,
      signal: undefined,
      policy: "private",
    ) => Promise<{ readonly commits: readonly RuntimeCommit[] }>
  >(reader as Module, "readAllDemandFileEventCommits", "function");
  const verdicts = member<readonly string[]>(
    testVocabulary as Module,
    "TEST_STEP_VERDICTS",
    "object",
  );
  const classifications = member<readonly string[]>(
    testVocabulary as Module,
    "TEST_FAILURE_CLASSIFICATIONS",
    "object",
  );
  const requirementItems = member<
    (
      ledger: RuntimeRoot,
      lineage: unknown,
    ) => Promise<Readonly<{ criteria: readonly Readonly<{ itemId: string }>[] }> | null>
  >(acceptance as Module, "readRequirementPackageItems", "function");
  const memberRef = member<(record: unknown, memberPath: string) => string>(
    ledgerPaths as Module,
    "ledgerAuthorityMemberRef",
    "function",
  );
  const readStrictText = member<
    (
      root: RuntimeRoot,
      ref: string,
      options: { maximumBytes: unknown },
    ) => Promise<Readonly<{ text: string; digest: string }>>
  >(strictText as Module, "readStrictTextFile", "function");
  const sectionsOf = member<
    (text: string) => readonly Readonly<{ heading: string; body: string }>[]
  >(markdown as Module, "parseMarkdownSections", "function");
  const listItemsOf = member<(body: string) => readonly Readonly<{ text: string }>[]>(
    markdown as Module,
    "parseMarkdownListItems",
    "function",
  );
  const anchorOf = member<(heading: string) => string | null>(
    sectionVocabulary as Module,
    "resolveRequirementSectionAnchor",
    "function",
  );
  const readHooks = member<
    (
      root: RuntimeRoot,
      hostId: string,
      filter: Readonly<{ event?: string; since?: string; limit: number }>,
      options: Readonly<Record<string, never>>,
    ) => Promise<RuntimeHookInventory>
  >(hookObservations as Module, "readHostHookObservations", "function");
  const hookRecordsMaximum = (hookObservations as Module).HOST_HOOK_RECORDS_MAXIMUM;
  const sessionRecords = member<
    (
      root: RuntimeRoot,
      hostId: string,
      sessionId: string,
      since: string,
      signal: undefined,
    ) => Promise<readonly RuntimeHookRecord[]>
  >(windowRoute as Module, "readWakeflowSessionRecords", "function");
  const findLanding = member<ArchiveRuntime["findPromptLanding"]>(
    promptDigest as Module,
    "findPromptLanding",
    "function",
  );
  const permitIdsOf = member<(prompt: string) => readonly string[]>(
    promptDigest as Module,
    "extractPromptPermitIds",
    "function",
  );
  const configRecord = member<ArchiveRuntime["readConfigRecord"]>(
    hookWorkspaces as Module,
    "readWakeflowConfigRecord",
    "function",
  );
  if (typeof hookRecordsMaximum !== "number") {
    throw new ArchiveRuntimeUnavailable("hook record limit is not available");
  }
  const documentBytes = parseByteCount(DOCUMENT_MAXIMUM_BYTES);

  /** landing 文档里测试决策一节的顶层条目：记录与成员的摘要都要和谱系对上（同覆盖门读 requirement 文档）。 */
  const testingDecisionItems = async (
    ledger: RuntimeRoot,
    lineage: Readonly<{ requirementId: string; recordDigest: string }>,
  ): Promise<readonly string[]> => {
    const store = new LedgerAuthorityStore(ledger) as {
      loadRequirement(id: string): Promise<
        Readonly<{
          record: unknown;
          recordDigest: string;
          documents: readonly Readonly<{ role: string; path: string; digest: string }>[];
        }>
      >;
    };
    const loaded = await store.loadRequirement(lineage.requirementId);
    const landing = loaded.documents.find((document) => document.role === "landing");
    if (loaded.recordDigest !== lineage.recordDigest || landing === undefined) {
      throw Object.assign(new Error("landing document not available"), {
        code: "landing-unavailable",
      });
    }
    const read = await readStrictText(ledger, memberRef(loaded.record, landing.path), {
      maximumBytes: documentBytes,
    });
    if (read.digest !== landing.digest) {
      throw Object.assign(new Error("landing document drifted"), { code: "landing-drift" });
    }
    const section = sectionsOf(read.text).find(
      (candidate) => anchorOf(candidate.heading) === "testing-decision",
    );
    return section === undefined ? [] : listItemsOf(section.body).map((item) => item.text);
  };

  const runtime: ArchiveRuntime = {
    candidate,
    testVocabulary: Object.freeze({ verdicts, classifications }),
    openRoot: (absolutePath, label) =>
      RootedDirectory.open(absolutePath, label, { durability: "none" }),
    readActiveCommits: async (demandRoot) =>
      (await readActive(demandRoot, undefined, "private")).commits,
    readCriteria: async (ledger, lineage) => {
      const items = await requirementItems(ledger, lineage);
      return items === null ? null : items.criteria.map((criterion) => criterion.itemId);
    },
    readTestingDecisionItems: testingDecisionItems,
    readHookRecords: (root, hostId, event, since) =>
      readHooks(
        root,
        hostId,
        {
          ...(event === undefined ? {} : { event }),
          ...(since === undefined ? {} : { since }),
          limit: hookRecordsMaximum,
        },
        {},
      ),
    readSessionRecords: (root, hostId, sessionId, since) =>
      sessionRecords(root, hostId, sessionId, since, undefined),
    findPromptLanding: (records, permit) => findLanding(records, permit),
    extractPromptPermitIds: (prompt) => permitIdsOf(prompt),
    readConfigRecord: (workspacePath) => configRecord(workspacePath),
    listArchivedDemandIds: (ledger) => listIds(ledger, undefined),
    locateLatestDemandArchive: (ledger, demandId) => locate(ledger, demandId, undefined),
    readArchivedDemandHistory: (ledger, archiveRef) => history(ledger, archiveRef, undefined),
    readArchivedCommits: async (payload) =>
      (await readArchivedCommits(payload, undefined, "archived")).commits,
    readLenientArchiveEvents: (ledger, archiveRef) => lenient(ledger, archiveRef, undefined),
    auditCommits: (commits) => Repository.auditTargetResultHistoryOfCommits(commits),
    upcast: (event) => upcast(event),
    applyCommit: (aggregate, commit) => apply(aggregate, commit),
    judge: (audited) => {
      const recordsValue = judgmentRecordsOf(audited);
      return Object.freeze({
        judgment: judgeDemand(recordsValue),
        questions: userQuestionsOf(audited, recordsValue),
      });
    },
    readArchivedAuthority: async (ledger, payload, firstCommit) => {
      const identityText = (await readJson(payload, identityRef, { maximumBytes: identityBytes }))
        .text;
      const authorityText = (
        await readJson(payload, authorityRef, { maximumBytes: authorityBytes })
      ).text;
      const identity = parseIdentity(identityText);
      const authority = parseAuthority(authorityText, identity);
      const identityDigest = identityDigestOf(identity);
      const authorityDigest = authorityDigestOf(authority);
      // 活动根的加载核对的那一条闭合：修订 1 的发布事件记着这两份记录的摘要。归档负载对不上就不当作这条
      // Demand 的权威。
      const first = firstCommit.events[0];
      const published = first === undefined ? null : upcast(first);
      const data = published?.data as Readonly<Record<string, unknown>> | undefined;
      if (
        firstCommit.events.length !== 1 ||
        published?.eventType !== "publication.demand-published" ||
        data?.identityDigest !== identityDigest ||
        data?.authorityDigest !== authorityDigest
      ) {
        throw new ArchiveRuntimeUnavailable("archived authority does not close over revision 1");
      }
      const admittedAuthority = await admit(identity, authority, new LedgerAuthorityStore(ledger));
      return Object.freeze({
        identity,
        identityDigest,
        authority,
        authorityDigest,
        admittedAuthority,
      });
    },
    route: async (ledger, authority, firstCommit, audited) => {
      // 路线读的五个成员同活动根加载交出的相同；`inventory` 是活动根的资源清单，归档里没有这样的根，路线也不读它。
      const loaded = Object.freeze({
        ...authority,
        firstCommit,
        aggregate: audited.aggregate,
        loadMode: "audit",
        replayedCommitCount: audited.replayedCommitCount,
      });
      const reviewSnapshot = snapshotOf(audited);
      if (readPlanningFacts === null || planningAdmitted === null) {
        const route = buildRoute(loaded, reviewSnapshot);
        return Object.freeze({ route, next: deriveNext(route), gap: null });
      }
      // 规划事实读同一次审计出的已规划包，与工具读路线时一样（不逐个目标扫事件流）。
      const planning = await readPlanningFacts(
        ledger,
        loaded,
        (audited.taskPackages ?? []).map((source) => source.taskPackage),
        undefined,
      );
      const route = buildRoute(loaded, reviewSnapshot, planning);
      return Object.freeze({
        route,
        next: deriveNext(route),
        gap: planningAdmitted(audited.aggregate.state) ? planning.uncovered : [],
      });
    },
    frontierTable,
  };
  return Object.freeze(runtime);
}
