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
}

/** 归档清单的回执摘要（`locateLatestDemandArchive`）。 */
export interface RuntimeArchiveSummary {
  readonly demandId: string;
  readonly archiveRef: string;
  readonly outcome: "completed" | "cancelled";
  readonly archivedAt: string;
  readonly terminalEvent: Readonly<{ readonly eventId: string; readonly streamRevision: number }>;
}

/**
 * 升级到当前版本的领域事件：只写本目录读到的事件与成员。别的事件种类按 `eventType` 认，不读数据。
 */
export type RuntimeEvent =
  | Readonly<{
      eventType: "tasking.target-task-planned";
      recordedAt: string;
      data: Readonly<{ taskPackage: Readonly<{ targetTaskId: string; workType: string }> }>;
    }>
  | Readonly<{
      eventType: "delivery.delivery-prepared";
      recordedAt: string;
      data: Readonly<{
        envelope: Readonly<{
          deliveryId: string;
          workType: string;
          target: Readonly<{ targetTaskId: string }>;
        }>;
      }>;
    }>
  | Readonly<{
      eventType: "delivery.delivery-outcome-recorded";
      recordedAt: string;
      data: Readonly<{
        outcome: Readonly<{ deliveryId: string; generation: number; disposition: string }>;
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
        result: Readonly<{ targetResultId: string; targetTaskId: string; deliveryId: string }>;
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
        | "evidence.managed-evidence-recorded"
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

export interface ArchiveRuntime {
  readonly candidate: Readonly<{ hostId: string; version: string; manifestDigest: string }>;
  openRoot(absolutePath: string, label: string): Promise<RuntimeRoot>;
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
  route(
    authority: RuntimeArchivedAuthority,
    firstCommit: RuntimeCommit,
    history: RuntimeHistory,
  ): Readonly<{ route: RuntimeRoute; next: RuntimeNext }>;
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

/** 运行时自己的读取上限：权威记录 1 MiB（与 `demand-event-sourcing-root-authority` 的那一个相同）。 */
const AUTHORITY_MAXIMUM_BYTES = 1024 * 1024;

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
  const buildRoute = member<(loaded: unknown, snapshot: unknown) => RuntimeRoute>(
    controllerRoute as Module,
    "buildDemandControllerRoute",
    "function",
  );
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

  const runtime: ArchiveRuntime = {
    candidate,
    openRoot: (absolutePath, label) =>
      RootedDirectory.open(absolutePath, label, { durability: "none" }),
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
    route: (authority, firstCommit, audited) => {
      // 路线读的五个成员同活动根加载交出的相同；`inventory` 是活动根的资源清单，归档里没有这样的根，路线也不读它。
      const loaded = Object.freeze({
        ...authority,
        firstCommit,
        aggregate: audited.aggregate,
        loadMode: "audit",
        replayedCommitCount: audited.replayedCommitCount,
      });
      const route = buildRoute(loaded, snapshotOf(audited));
      return Object.freeze({ route, next: deriveNext(route) });
    },
    frontierTable,
  };
  return Object.freeze(runtime);
}
