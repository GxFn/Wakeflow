import { type Dirent, lstatSync, readdirSync, realpathSync } from "node:fs";
import path from "node:path";
import {
  isUnreadable,
  readLedgerArchives,
  type TimedEvent,
  unreadableReason,
} from "./archive-reading.js";
import {
  type ArchiveRuntime,
  loadArchiveRuntime,
  type RuntimeHookRecord,
  type RuntimeRoot,
} from "./archive-runtime.js";

/**
 * Wakeflow Tooling / Metrics：一个工作区的普查（`wf metrics census`，测量清单第 7 节的工具批次 3）。
 *
 * 只能在工作区上跑，只读：根以 `durability: "none"` 打开，不往工作区写任何东西；hook 记录只留 30 天，所以 F7、
 * B4、E5 只看得见保留期里的。各行：
 *
 * - **F7** 每份有 hook 记录的投递，助手的落地规则与服务端的落地规则在同一批记录上给不给同一个结论。服务端：目标
 *   会话里自准备时刻起的记录（运行时的 `readWakeflowSessionRecords`，它记录投递结局时读的就是这一份），再经运行时的
 *   `findPromptLanding`（摘要相符的第一条，没有再取带许可标识的第一条）。助手：`hook-records.mjs` 的
 *   `landingRecord`——同一会话里摘要相符的最新一条，没有再取带许可标识的最新一条，不限时间。助手是自包含脚本，
 *   不能导入，所以它的取法在这里照写一遍（`helperLanding`），读的是服务端解析出的同一批记录；助手对读不出的
 *   记录文件整次拒绝，这里在 hook 目录里有读不出的 `user-prompt-submit` 记录文件（助手只列这一种事件的名字）时把助手
 *   记作读不出（上界）；记录多于一次读取的上限时 F7 标为不全、各个数是下界。会话取结局引用的那条记录的
 *   会话，没有引用时取摘要或许可标识对得上的记录所在的会话（不读绑定）。
 * - **B4** 落地之后、导入结果之前，目标会话结束过一轮（`stop` 或 `turn-complete` 记录）的投递。
 * - **E5** 按窗口角色：会话数、提示数、压缩（`session-start` 的 `startSource: compact`）与清空的次数。角色按记录的
 *   工作目录对上配置里窗口的根（hook 一侧的结构化配置读取）；对不上的（worktree pod 的检出等）记作 other。
 * - **F9** 助手观察目录的文件数、字节数与最旧的文件有多久。
 * - **F11** Design 面的 `drafts/`、Test 面的 `harnesses/` 与 `fixtures/` 各有多少文件与字节。
 * - **F8** 没有量：首页刷新失败不留记录，新鲜度只有 `verify` 算得出，而一次工具调用会往工作区写用量记录。
 *
 * 输出里没有会话、窗口、认领或 Demand 的标识，也没有路径：Demand 按编号（归档的按归档时刻，同
 * `wf metrics demands`；活动根里还开着的排在后面）。工作区读不出时带原因给出报告，不抛出。
 */

const ACTIVE_CURRENT_ROOT = [".wakeflow-active", "current"];
const HOSTS_ROOT = [".wakeflow-local", "runtime", "hosts"];
const HELPER_OBSERVATIONS = ["observations", "helper"];
const DEMAND_NAME = /^demand_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/u;
const HOST_NAME = /^[a-z][a-z0-9-]{0,63}$/u;
/** 支持面上由角色拥有的脚手架目录（受管资源目录 `WAKEFLOW_MANAGED_SUPPORT_SCAFFOLD_DIRECTORIES`）。 */
export const SCAFFOLD_DIRECTORIES: Readonly<Record<string, readonly string[]>> = {
  design: ["drafts"],
  test: ["harnesses", "fixtures"],
};
const WALK_MAXIMUM_DEPTH = 12;
const TURN_ENDS: ReadonlySet<string> = new Set(["stop", "turn-complete"]);

export interface CensusRequest {
  readonly workspace: string;
  readonly artifact: string;
  /** 算文件年龄用的此刻（毫秒）；缺省是墙钟。 */
  readonly now?: number;
}

export type LandingVerdict = "landed" | "not-landed" | "cannot-read";

/** 一次比对里两边不一致的一项：Demand 的编号、目标的序号与种类。 */
export interface LandingDisagreement {
  readonly number: number;
  readonly open: boolean;
  readonly target: number | null;
  readonly kind: string;
}

export interface RoleActivity {
  readonly sessions: number;
  readonly prompts: number;
  readonly compactions: number;
  readonly clears: number;
  readonly maxPromptsPerSession: number;
}

export interface DirectoryCount {
  readonly present: boolean;
  readonly files: number;
  readonly bytes: number;
  /** 最旧的文件距此刻的秒数；没有文件为 null。 */
  readonly oldestAgeSeconds: number | null;
}

export interface WorkspaceCensus {
  readonly kind: "WakeflowWorkspaceCensus";
  readonly schemaVersion: 1;
  readonly status: "passed" | "failed";
  readonly candidate: Readonly<{ hostId: string; version: string; manifestDigest: string }>;
  /** 工作区读不出（根打不开、配置读不出）时的原因；此时下面各行都是空的。 */
  readonly problem: string | null;
  readonly hooks: Readonly<{
    hosts: number;
    records: number;
    sessions: number;
    unreadable: number;
    complete: boolean;
    /** 读不出 hook 目录的宿主数（原因只计数）。 */
    hostsUnreadable: number;
    oldestDay: string | null;
    newestDay: string | null;
  }>;
  readonly demands: Readonly<{
    archived: number;
    open: number;
    unreadable: readonly Readonly<{ number: number; open: boolean; reason: string }>[];
    ledgerProblem: string | null;
  }>;
  readonly F7: Readonly<{
    deliveries: number;
    /** 保留期里没有一条摘要或许可标识对得上的记录：两边都只能说没有落地，不比。 */
    withoutRecords: number;
    /** 比过的投递数；`compared` 是比对的次数（一份投递在它落下的每个会话里各比一次，通常是一个）。 */
    deliveriesCompared: number;
    compared: number;
    same: number;
    byKind: Readonly<Record<string, number>>;
    disagreements: readonly LandingDisagreement[];
    /** hook 目录里有读不出的 `user-prompt-submit` 记录文件：助手的查询整次拒绝（上界）。 */
    helperRefuses: boolean;
    /**
     * `user-prompt-submit` 记录多于一次读取的上限时为 false：读到的是最旧的那些、最新的没读，各个数只是下界，
     * 助手那一边可能缺最新的记录。
     */
    complete: boolean;
  }>;
  readonly B4: Readonly<{
    landed: number;
    endedTurnBeforeImport: number;
    withoutResult: number;
    turnsEnded: number;
  }>;
  readonly E5: Readonly<{ byRole: Readonly<Record<string, RoleActivity>> }>;
  readonly F9: DirectoryCount;
  readonly F11: readonly Readonly<{ surface: string; directory: string } & DirectoryCount>[];
  readonly notMeasured: readonly Readonly<{ id: string; reason: string }>[];
}

/** 普查没有量的行与原因（整张表的 F8 也引它）。 */
export const CENSUS_NOT_MEASURED: readonly Readonly<{ id: string; reason: string }>[] =
  Object.freeze([
    Object.freeze({
      id: "F8",
      reason:
        "a failed refresh of the front page leaves no record; only verify computes the freshness gate, and a tool call would write a usage record into the workspace",
    }),
  ]);

// ---- 读：Demand 的事件 ------------------------------------------------------------

/** 一个 Demand 的事件；`demandId` 只在内存里用（`wf live check` 拿它对上 `wf metrics demands` 的那一行），从不印出。 */
export interface CensusDemand {
  readonly number: number;
  readonly demandId: string;
  readonly open: boolean;
  readonly events: readonly TimedEvent[];
}

export interface DemandsRead {
  readonly demands: readonly CensusDemand[];
  readonly archived: number;
  readonly open: number;
  readonly unreadable: { number: number; open: boolean; reason: string }[];
  readonly ledgerProblem: string | null;
}

function directoryNames(directory: string, pattern: RegExp): readonly string[] {
  try {
    return readdirSync(directory, { withFileTypes: true })
      .filter((entry) => entry.isDirectory() && pattern.test(entry.name))
      .map((entry) => entry.name)
      .sort();
  } catch {
    return [];
  }
}

async function readOpenDemand(
  runtime: ArchiveRuntime,
  workspace: string,
  name: string,
): Promise<readonly TimedEvent[]> {
  const root = await runtime.openRoot(
    path.join(workspace, ...ACTIVE_CURRENT_ROOT, name),
    "$active/demand",
  );
  try {
    const commits = await runtime.readActiveCommits(root);
    return commits.flatMap((commit) =>
      commit.events.map((stored) => ({
        commit: commit.commitSequence,
        revision: stored.streamRevision,
        at: Date.parse(stored.recordedAt),
        event: runtime.upcast(stored),
      })),
    );
  } finally {
    await root.close();
  }
}

/** 账本里的归档（按归档时刻编号）与活动根里还开着的 Demand（排在后面）。 */
export async function readDemands(
  runtime: ArchiveRuntime,
  workspace: string,
  ledger: string | null,
): Promise<DemandsRead> {
  const demands: CensusDemand[] = [];
  const unreadable: { number: number; open: boolean; reason: string }[] = [];
  let ledgerProblem: string | null = null;
  let archived = 0;
  if (ledger !== null) {
    try {
      for (const archive of await readLedgerArchives(runtime, ledger, { lenient: false })) {
        archived += 1;
        if (isUnreadable(archive.strict)) {
          unreadable.push({
            number: archive.number,
            open: false,
            reason: archive.strict.unreadable,
          });
        } else {
          demands.push({
            number: archive.number,
            demandId: archive.demandId,
            open: false,
            events: archive.strict.events,
          });
        }
      }
    } catch (error: unknown) {
      ledgerProblem = unreadableReason(error);
    }
  }
  const names = directoryNames(path.join(workspace, ...ACTIVE_CURRENT_ROOT), DEMAND_NAME);
  for (const [index, name] of names.entries()) {
    const number = archived + index + 1;
    try {
      demands.push({
        number,
        demandId: name,
        open: true,
        events: await readOpenDemand(runtime, workspace, name),
      });
    } catch (error: unknown) {
      unreadable.push({ number, open: true, reason: unreadableReason(error) });
    }
  }
  return { demands, archived, open: names.length, unreadable, ledgerProblem };
}

// ---- 读：hook 记录 ---------------------------------------------------------------

export interface HostHooks {
  /** 全部事件的记录（E5、B4 用）；读不出的记录文件数与是否读全也是全部事件的。 */
  readonly records: readonly RuntimeHookRecord[];
  readonly unreadable: number;
  readonly complete: boolean;
  /**
   * 助手的落地查询只列、只读名字里带 `-user-prompt-submit-` 的文件（`hook-records.mjs` 的 `hookNames`）：F7 用同一个
   * 事件筛选另读一遍，它读不出的记录文件数与是否读全决定助手那一边。别的事件的坏文件助手碰不到。
   */
  readonly promptUnreadable: number;
  readonly promptComplete: boolean;
  readonly byId: ReadonlyMap<string, RuntimeHookRecord>;
  /** 每个会话的 `user-prompt-submit` 记录，按文件名（时刻、事件、标识）升序。 */
  readonly prompts: ReadonlyMap<string, readonly RuntimeHookRecord[]>;
  readonly turnEnds: ReadonlyMap<string, readonly RuntimeHookRecord[]>;
}

function groupBySession(
  records: readonly RuntimeHookRecord[],
  keep: (record: RuntimeHookRecord) => boolean,
): ReadonlyMap<string, readonly RuntimeHookRecord[]> {
  const groups = new Map<string, RuntimeHookRecord[]>();
  for (const record of records) {
    if (!keep(record)) continue;
    const group = groups.get(record.sessionId) ?? [];
    group.push(record);
    groups.set(record.sessionId, group);
  }
  return groups;
}

/**
 * 一个宿主的全部记录与全部提示记录。普查不给 `since`，读保留期里的一切；`wf live check` 的落地规则给它自己读 hook
 * 记录的起点（D22）：内核先按文件名去掉早于它的记录再计上限，`complete` 说的是这个范围。
 */
export async function readHostHooks(
  runtime: ArchiveRuntime,
  root: RuntimeRoot,
  hostId: string,
  since?: string,
): Promise<HostHooks> {
  const inventory = await runtime.readHookRecords(root, hostId, undefined, since);
  const prompts = await runtime.readHookRecords(root, hostId, "user-prompt-submit", since);
  return {
    records: inventory.records,
    unreadable: inventory.unreadable,
    complete: inventory.complete,
    promptUnreadable: prompts.unreadable,
    promptComplete: prompts.complete,
    byId: new Map(
      [...inventory.records, ...prompts.records].map((record) => [record.recordId, record]),
    ),
    prompts: groupBySession(prompts.records, () => true),
    turnEnds: groupBySession(inventory.records, (record) => TURN_ENDS.has(record.event)),
  };
}

// ---- F7 与 B4 --------------------------------------------------------------------

export interface CensusDelivery {
  readonly number: number;
  readonly open: boolean;
  readonly target: number | null;
  readonly deliveryId: string;
  readonly hostId: string;
  readonly promptDigest: string;
  readonly permitIds: readonly string[];
  readonly preparedAt: string;
  readonly referencedRecordIds: string[];
  readonly resultsAt: number[];
}

/** 一个 Demand 里准备过的投递，按准备的次序。 */
export function deliveriesOf(
  runtime: ArchiveRuntime,
  demand: CensusDemand,
): readonly CensusDelivery[] {
  const ordinals = new Map<string, number>();
  const deliveries = new Map<string, CensusDelivery>();
  for (const { event, at } of demand.events) {
    if (event.eventType === "tasking.target-task-planned") {
      const { targetTaskId } = event.data.taskPackage;
      if (!ordinals.has(targetTaskId)) ordinals.set(targetTaskId, ordinals.size + 1);
    } else if (event.eventType === "delivery.delivery-prepared") {
      const envelope = event.data.envelope;
      if (
        envelope.promptDigest === undefined ||
        envelope.preparedAt === undefined ||
        envelope.route === undefined
      )
        continue;
      deliveries.set(envelope.deliveryId, {
        number: demand.number,
        open: demand.open,
        target: ordinals.get(envelope.target.targetTaskId) ?? null,
        deliveryId: envelope.deliveryId,
        hostId: envelope.route.hostId,
        promptDigest: envelope.promptDigest,
        permitIds: runtime.extractPromptPermitIds(envelope.portablePrompt ?? ""),
        preparedAt: envelope.preparedAt,
        referencedRecordIds: [],
        resultsAt: [],
      });
    } else if (event.eventType === "delivery.delivery-outcome-recorded") {
      const recordId = event.data.outcome.evidence?.hookRecordId ?? null;
      if (recordId !== null) {
        deliveries.get(event.data.outcome.deliveryId)?.referencedRecordIds.push(recordId);
      }
    } else if (event.eventType === "result.target-result-recorded") {
      deliveries.get(event.data.result.deliveryId)?.resultsAt.push(at);
    }
  }
  return [...deliveries.values()];
}

export interface LandingPick {
  readonly verdict: LandingVerdict;
  readonly record: RuntimeHookRecord | null;
}

/**
 * 助手的落地规则（`src/hosts/claude-code/assets/shared/hook-records.mjs` 的 `landingRecord`），照写在这里：同一会话里
 * 摘要相符的最新一条（`match: digest`）；没有再取带着这份 prompt 的许可标识的最新一条（`identity`）；不限时间。
 * `records` 是这个会话的 `user-prompt-submit` 记录，按文件名升序（服务端解析出的次序，与助手比较文件名的次序相同）。
 *
 * 把它钉在原文上的是 `tests/hosts/claude-code/claude-code-landing-conversed-rule.test.ts`：那里同一组记录向量先跑
 * 发布的助手字节，再跑这一份，两份的答案都要等于向量里写的助手答案；片段一改，第 0 档经资源边选中那个测试
 * （`tests/tooling/testing/impacted-tests.test.ts` 钉住这条选择）。
 */
export function helperLanding(
  records: readonly RuntimeHookRecord[],
  promptDigest: string,
  permitIds: readonly string[],
): Readonly<{ record: RuntimeHookRecord; match: "digest" | "identity" }> | null {
  const intact = records.findLast((record) => record.promptDigest === promptDigest);
  if (intact !== undefined) return { record: intact, match: "digest" };
  if (permitIds.length === 0) return null;
  const altered = records.findLast((record) =>
    (record.promptPermitIds ?? []).some((permitId) => permitIds.includes(permitId)),
  );
  return altered === undefined ? null : { record: altered, match: "identity" };
}

/** 两边的结论是不是同一个；不一样时给出种类（`helper <结论> / server <结论>`，或同为落地而记录不同）。 */
export function landingDisagreement(helper: LandingPick, server: LandingPick): string | null {
  if (helper.verdict === "landed" && server.verdict === "landed") {
    return helper.record?.recordId === server.record?.recordId
      ? null
      : "both landed, different records";
  }
  if (helper.verdict === server.verdict) return null;
  return `helper ${helper.verdict} / server ${server.verdict}`;
}

/** 一份投递要比对的会话：结局引用的记录所在的会话，没有引用时取摘要或许可标识对得上的记录所在的会话。 */
export function sessionsOf(delivery: CensusDelivery, hooks: HostHooks): readonly string[] {
  const referenced = new Set(
    delivery.referencedRecordIds.flatMap((id) => {
      const record = hooks.byId.get(id);
      return record === undefined ? [] : [record.sessionId];
    }),
  );
  if (referenced.size > 0) return [...referenced].sort();
  const matching = new Set<string>();
  for (const [sessionId, records] of hooks.prompts) {
    if (
      records.some(
        (record) =>
          record.promptDigest === delivery.promptDigest ||
          (record.promptPermitIds ?? []).includes(delivery.deliveryId),
      )
    )
      matching.add(sessionId);
  }
  return [...matching].sort();
}

/** 服务端的落地规则：这个会话自准备时刻起的记录，经运行时的读法与 `findPromptLanding`。 */
export async function serverLanding(
  runtime: ArchiveRuntime,
  root: RuntimeRoot,
  delivery: CensusDelivery,
  sessionId: string,
): Promise<LandingPick> {
  try {
    const records = await runtime.readSessionRecords(
      root,
      delivery.hostId,
      sessionId,
      delivery.preparedAt,
    );
    const landed = runtime.findPromptLanding(
      records.filter((record) => record.event === "user-prompt-submit"),
      { promptDigest: delivery.promptDigest, permitId: delivery.deliveryId },
    );
    return landed === null
      ? { verdict: "not-landed", record: null }
      : { verdict: "landed", record: landed.record };
  } catch {
    return { verdict: "cannot-read", record: null };
  }
}

interface LandingTally {
  deliveries: number;
  withoutRecords: number;
  deliveriesCompared: number;
  compared: number;
  same: number;
  readonly byKind: Record<string, number>;
  readonly disagreements: LandingDisagreement[];
  landed: number;
  endedTurnBeforeImport: number;
  withoutResult: number;
  turnsEnded: number;
}

/** B4：落地记录之后、这份投递的第一份结果导入之前，同一会话里结束的轮。 */
function tallyTurnEnds(
  tally: LandingTally,
  delivery: CensusDelivery,
  landing: RuntimeHookRecord,
  hooks: HostHooks,
): void {
  tally.landed += 1;
  const landedAt = Date.parse(landing.recordedAt);
  const imported = delivery.resultsAt.filter((at) => at >= landedAt).sort((a, b) => a - b)[0];
  const ended = (hooks.turnEnds.get(landing.sessionId) ?? []).filter((record) => {
    const at = Date.parse(record.recordedAt);
    return at > landedAt && (imported === undefined || at < imported);
  });
  if (ended.length === 0) return;
  tally.endedTurnBeforeImport += 1;
  tally.turnsEnded += ended.length;
  if (imported === undefined) tally.withoutResult += 1;
}

/**
 * 助手那一边：它的查询碰到一个读不出的 `user-prompt-submit` 记录文件就整次拒绝（上界：服务端读不出而助手读得出
 * 的文件也算在里面）；别的事件的坏文件不影响它。
 */
export function helperPick(
  hooks: HostHooks,
  delivery: CensusDelivery,
  sessionId: string,
): LandingPick {
  if (hooks.promptUnreadable > 0) return { verdict: "cannot-read", record: null };
  const landed = helperLanding(
    hooks.prompts.get(sessionId) ?? [],
    delivery.promptDigest,
    delivery.permitIds,
  );
  return landed === null
    ? { verdict: "not-landed", record: null }
    : { verdict: "landed", record: landed.record };
}

async function compareDelivery(
  runtime: ArchiveRuntime,
  root: RuntimeRoot,
  tally: LandingTally,
  delivery: CensusDelivery,
  hooks: HostHooks | undefined,
): Promise<void> {
  tally.deliveries += 1;
  const sessions = hooks === undefined ? [] : sessionsOf(delivery, hooks);
  if (hooks === undefined || sessions.length === 0) {
    tally.withoutRecords += 1;
    return;
  }
  let turnEndsCounted = false;
  tally.deliveriesCompared += 1;
  for (const sessionId of sessions) {
    const helper = helperPick(hooks, delivery, sessionId);
    const server = await serverLanding(runtime, root, delivery, sessionId);
    tally.compared += 1;
    const kind = landingDisagreement(helper, server);
    if (kind === null) tally.same += 1;
    else {
      tally.byKind[kind] = (tally.byKind[kind] ?? 0) + 1;
      tally.disagreements.push({
        number: delivery.number,
        open: delivery.open,
        target: delivery.target,
        kind,
      });
    }
    if (!turnEndsCounted && server.record !== null) {
      tallyTurnEnds(tally, delivery, server.record, hooks);
      turnEndsCounted = true;
    }
  }
}

// ---- E5、F9、F11 ------------------------------------------------------------------

/** 路径的 realpath；读不出时为它的绝对路径（普查与现场判定共用）。 */
export function realpathOrSelf(target: string): string {
  try {
    return realpathSync(target);
  } catch {
    return path.resolve(target);
  }
}

/** 对象的一个成员，是普通对象时给出它，否则为 null。 */
export function recordAt(value: unknown, key: string): Readonly<Record<string, unknown>> | null {
  if (typeof value !== "object" || value === null) return null;
  const member = (value as Readonly<Record<string, unknown>>)[key];
  return typeof member === "object" && member !== null && !Array.isArray(member)
    ? (member as Readonly<Record<string, unknown>>)
    : null;
}

/** 对象的一个成员里是对象的那些项；不是数组为空。 */
export function listAt(value: unknown, key: string): readonly Readonly<Record<string, unknown>>[] {
  if (typeof value !== "object" || value === null) return [];
  const member = (value as Readonly<Record<string, unknown>>)[key];
  return Array.isArray(member)
    ? member.filter(
        (entry): entry is Readonly<Record<string, unknown>> =>
          typeof entry === "object" && entry !== null,
      )
    : [];
}

function pathOf(entries: readonly Readonly<Record<string, unknown>>[], idKey: string, id: unknown) {
  const found = entries.find((entry) => entry[idKey] === id)?.path;
  return typeof found === "string" ? found : null;
}

/**
 * 配置里一个窗口的根（`topology.windows[].root`）落在哪里，相对工作区根：程序根是 `.`，支持面与仓库按拓扑里的
 * `path`。pod 的产品窗口给的是仓库在配置里的落点（主检出），不是 pod 的检出。认不出为 null。
 */
export function windowRootPath(
  config: Readonly<Record<string, unknown>>,
  root: Readonly<Record<string, unknown>>,
): string | null {
  const topology = recordAt(config, "topology");
  if (root.kind === "program") return ".";
  if (root.kind === "support-surface") {
    return pathOf(listAt(topology, "supportSurfaces"), "surfaceId", root.surfaceId);
  }
  if (root.kind === "repository") {
    return pathOf(listAt(topology, "repositories"), "repositoryId", root.repositoryId);
  }
  return null;
}

/** 配置里每个窗口的根目录（realpath）→ 它的角色；同一个根有两种角色时留第一个。 */
function windowRoles(
  config: Readonly<Record<string, unknown>>,
  workspace: string,
): ReadonlyMap<string, string> {
  const topology = recordAt(config, "topology");
  const roles = new Map<string, string>();
  for (const window of listAt(topology, "windows")) {
    const root = recordAt(window, "root");
    const role = typeof window.role === "string" ? window.role : null;
    if (root === null || role === null) continue;
    const relative = windowRootPath(config, root);
    if (relative === null) continue;
    const key = realpathOrSelf(path.resolve(workspace, relative));
    if (!roles.has(key)) roles.set(key, role);
  }
  return roles;
}

function roleActivity(
  hosts: readonly HostHooks[],
  roles: ReadonlyMap<string, string>,
): Readonly<Record<string, RoleActivity>> {
  const sessions = new Map<
    string,
    { role: string; prompts: number; compactions: number; clears: number }
  >();
  const resolved = new Map<string, string>();
  for (const record of hosts.flatMap((host) => host.records)) {
    let entry = sessions.get(record.sessionId);
    if (entry === undefined) {
      const cwd = resolved.get(record.cwd) ?? realpathOrSelf(record.cwd);
      resolved.set(record.cwd, cwd);
      entry = { role: roles.get(cwd) ?? "other", prompts: 0, compactions: 0, clears: 0 };
      sessions.set(record.sessionId, entry);
    }
    if (record.event === "user-prompt-submit") entry.prompts += 1;
    if (record.event === "session-start" && record.startSource === "compact")
      entry.compactions += 1;
    if (record.event === "session-start" && record.startSource === "clear") entry.clears += 1;
  }
  const byRole: Record<string, RoleActivity> = {};
  for (const entry of sessions.values()) {
    const current = byRole[entry.role] ?? {
      sessions: 0,
      prompts: 0,
      compactions: 0,
      clears: 0,
      maxPromptsPerSession: 0,
    };
    byRole[entry.role] = {
      sessions: current.sessions + 1,
      prompts: current.prompts + entry.prompts,
      compactions: current.compactions + entry.compactions,
      clears: current.clears + entry.clears,
      maxPromptsPerSession: Math.max(current.maxPromptsPerSession, entry.prompts),
    };
  }
  return byRole;
}

interface MutableCount {
  present: boolean;
  files: number;
  bytes: number;
  oldest: number | null;
}

/** 一棵目录树里的普通文件：不跟随符号链接，深度有界；读不出的条目跳过。 */
function walkFiles(directory: string, count: MutableCount, depth = 0): void {
  let entries: Dirent[];
  try {
    entries = readdirSync(directory, { withFileTypes: true });
  } catch {
    return;
  }
  for (const entry of entries) {
    const child = path.join(directory, entry.name);
    if (entry.isDirectory() && depth < WALK_MAXIMUM_DEPTH) walkFiles(child, count, depth + 1);
    if (!entry.isFile()) continue;
    try {
      const stats = lstatSync(child);
      count.files += 1;
      count.bytes += stats.size;
      count.oldest = count.oldest === null ? stats.mtimeMs : Math.min(count.oldest, stats.mtimeMs);
    } catch {
      // 列举之后被删掉的文件不算。
    }
  }
}

function countDirectories(directories: readonly string[], now: number): DirectoryCount {
  const count: MutableCount = { present: false, files: 0, bytes: 0, oldest: null };
  for (const directory of directories) {
    try {
      if (!lstatSync(directory).isDirectory()) continue;
    } catch {
      continue;
    }
    count.present = true;
    walkFiles(directory, count);
  }
  return {
    present: count.present,
    files: count.files,
    bytes: count.bytes,
    oldestAgeSeconds:
      count.oldest === null ? null : Math.max(0, Math.round((now - count.oldest) / 1000)),
  };
}

function scaffoldCounts(
  config: Readonly<Record<string, unknown>>,
  workspace: string,
  now: number,
): WorkspaceCensus["F11"] {
  const surfaces = listAt(recordAt(config, "topology"), "supportSurfaces");
  return surfaces.flatMap((surface) => {
    const capability = typeof surface.capability === "string" ? surface.capability : "";
    const base = typeof surface.path === "string" ? surface.path : null;
    if (base === null) return [];
    return (SCAFFOLD_DIRECTORIES[capability] ?? []).map((directory) => ({
      surface: capability,
      directory,
      ...countDirectories([path.resolve(workspace, base, directory)], now),
    }));
  });
}

// ---- 入口 ------------------------------------------------------------------------

function emptyCensus(candidate: WorkspaceCensus["candidate"], problem: string): WorkspaceCensus {
  return {
    kind: "WakeflowWorkspaceCensus",
    schemaVersion: 1,
    status: "failed",
    candidate,
    problem,
    hooks: {
      hosts: 0,
      records: 0,
      sessions: 0,
      unreadable: 0,
      complete: true,
      hostsUnreadable: 0,
      oldestDay: null,
      newestDay: null,
    },
    demands: { archived: 0, open: 0, unreadable: [], ledgerProblem: null },
    F7: {
      deliveries: 0,
      withoutRecords: 0,
      deliveriesCompared: 0,
      compared: 0,
      same: 0,
      byKind: {},
      disagreements: [],
      helperRefuses: false,
      complete: true,
    },
    B4: { landed: 0, endedTurnBeforeImport: 0, withoutResult: 0, turnsEnded: 0 },
    E5: { byRole: {} },
    F9: { present: false, files: 0, bytes: 0, oldestAgeSeconds: null },
    F11: [],
    notMeasured: CENSUS_NOT_MEASURED,
  };
}

/** 配置里写了设置的宿主，加上运行目录里已经物化的宿主（配置的 `hosts` 只放各宿主的设置，可以是空的）。 */
function hostIdsOf(
  config: Readonly<Record<string, unknown>>,
  workspace: string,
): readonly string[] {
  const configured = Object.keys(recordAt(config, "hosts") ?? {}).filter((hostId) =>
    HOST_NAME.test(hostId),
  );
  const materialized = directoryNames(path.join(workspace, ...HOSTS_ROOT), HOST_NAME);
  return [...new Set([...configured, ...materialized])].sort();
}

function dayOf(recordedAt: string | undefined): string | null {
  return recordedAt === undefined ? null : recordedAt.slice(0, 10);
}

async function readHooks(
  runtime: ArchiveRuntime,
  root: RuntimeRoot,
  hostIds: readonly string[],
): Promise<{ hooks: Map<string, HostHooks>; hostsUnreadable: number }> {
  const hooks = new Map<string, HostHooks>();
  let hostsUnreadable = 0;
  for (const hostId of hostIds) {
    try {
      hooks.set(hostId, await readHostHooks(runtime, root, hostId));
    } catch {
      hostsUnreadable += 1;
    }
  }
  return { hooks, hostsUnreadable };
}

async function censusOf(
  runtime: ArchiveRuntime,
  root: RuntimeRoot,
  config: Readonly<Record<string, unknown>>,
  workspace: string,
  now: number,
): Promise<WorkspaceCensus> {
  const hostIds = hostIdsOf(config, workspace);
  const { hooks, hostsUnreadable } = await readHooks(runtime, root, hostIds);
  const ledgerRoot = recordAt(config, "storage")?.ledgerRoot;
  const read = await readDemands(
    runtime,
    workspace,
    typeof ledgerRoot === "string" ? path.resolve(workspace, ledgerRoot) : null,
  );
  const tally: LandingTally = {
    deliveries: 0,
    withoutRecords: 0,
    deliveriesCompared: 0,
    compared: 0,
    same: 0,
    byKind: {},
    disagreements: [],
    landed: 0,
    endedTurnBeforeImport: 0,
    withoutResult: 0,
    turnsEnded: 0,
  };
  for (const demand of read.demands) {
    for (const delivery of deliveriesOf(runtime, demand)) {
      await compareDelivery(runtime, root, tally, delivery, hooks.get(delivery.hostId));
    }
  }
  const hosts = [...hooks.values()];
  const records = hosts.flatMap((host) => host.records);
  const times = records.map((record) => record.recordedAt).sort();
  return {
    kind: "WakeflowWorkspaceCensus",
    schemaVersion: 1,
    status: "passed",
    candidate: runtime.candidate,
    problem: null,
    hooks: {
      hosts: hosts.length,
      records: records.length,
      sessions: new Set(records.map((record) => record.sessionId)).size,
      unreadable: hosts.reduce((sum, host) => sum + host.unreadable, 0),
      complete: hosts.every((host) => host.complete),
      hostsUnreadable,
      oldestDay: dayOf(times[0]),
      newestDay: dayOf(times.at(-1)),
    },
    demands: {
      archived: read.archived,
      open: read.open,
      unreadable: read.unreadable,
      ledgerProblem: read.ledgerProblem,
    },
    F7: {
      deliveries: tally.deliveries,
      withoutRecords: tally.withoutRecords,
      deliveriesCompared: tally.deliveriesCompared,
      compared: tally.compared,
      same: tally.same,
      byKind: tally.byKind,
      disagreements: tally.disagreements,
      helperRefuses: hosts.some((host) => host.promptUnreadable > 0),
      complete: hosts.every((host) => host.promptComplete),
    },
    B4: {
      landed: tally.landed,
      endedTurnBeforeImport: tally.endedTurnBeforeImport,
      withoutResult: tally.withoutResult,
      turnsEnded: tally.turnsEnded,
    },
    E5: { byRole: roleActivity(hosts, windowRoles(config, workspace)) },
    F9: countDirectories(
      hostIds.map((hostId) => path.join(workspace, ...HOSTS_ROOT, hostId, ...HELPER_OBSERVATIONS)),
      now,
    ),
    F11: scaffoldCounts(config, workspace, now),
    notMeasured: CENSUS_NOT_MEASURED,
  };
}

/**
 * `wf metrics census`：一个工作区的普查，经 `artifact` 的运行时读。工作区的根打不开或配置读不出时，报告带着原因
 * 给出（`status: failed`），不抛出；制品与清单不符时抛出（同别的度量命令）。
 */
export async function measureWorkspaceCensus(request: CensusRequest): Promise<WorkspaceCensus> {
  const runtime = await loadArchiveRuntime(request.artifact);
  const now = request.now ?? Date.now();
  let root: RuntimeRoot;
  try {
    root = await runtime.openRoot(request.workspace, "$workspace");
  } catch (error: unknown) {
    return emptyCensus(runtime.candidate, `workspace-unreadable: ${unreadableReason(error)}`);
  }
  try {
    const config = await runtime.readConfigRecord(request.workspace);
    if (config === null) return emptyCensus(runtime.candidate, "config-unreadable");
    return await censusOf(runtime, root, config, request.workspace, now);
  } finally {
    await root.close();
  }
}
