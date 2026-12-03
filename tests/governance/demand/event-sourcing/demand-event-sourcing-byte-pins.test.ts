import { deepEqual, equal, ok } from "node:assert/strict";
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";

import { renderDeterministicJsonDocument } from "../../../../src/foundation/data/deterministic-json-document.js";
import { ModuleError } from "../../../../src/foundation/error/module-error.js";
import { RootedDirectory } from "../../../../src/foundation/filesystem/rooted-directory.js";
import type { DemandEventSourcingAggregate } from "../../../../src/governance/demand/event-sourcing/demand-event-sourcing-aggregate.js";
import { executeDemandEventSourcingCommand } from "../../../../src/governance/demand/event-sourcing/demand-event-sourcing-command-handler.js";
import {
  computeDemandEventSourcingCommandDigest,
  decideDemandEventSourcingCommand,
} from "../../../../src/governance/demand/event-sourcing/demand-event-sourcing-decider.js";
import {
  DEMAND_EVENT_SOURCING_EVENT_TYPES,
  decodeDemandEventSourcingPersistedEvent,
} from "../../../../src/governance/demand/event-sourcing/demand-event-sourcing-event-version-codec.js";
import {
  demandEventSourcingSnapshotRef,
  demandEventStreamCommitRef,
} from "../../../../src/governance/demand/event-sourcing/demand-event-sourcing-paths.js";
import { parseDemandEventSourcingPersistedEventEnvelope } from "../../../../src/governance/demand/event-sourcing/demand-event-sourcing-persisted-event-envelope.js";
import { DemandEventSourcingRepository } from "../../../../src/governance/demand/event-sourcing/demand-event-sourcing-repository.js";
import {
  createDemandEventSourcingSnapshot,
  renderDemandEventSourcingSnapshot,
} from "../../../../src/governance/demand/event-sourcing/demand-event-sourcing-snapshot.js";
import {
  type DemandEventStreamCommit,
  parseDemandEventStreamCommitDocument,
  prepareDemandEventStreamCommit,
  renderDemandEventStreamCommit,
} from "../../../../src/governance/demand/event-sourcing/demand-event-stream-commit.js";
import { DemandFileEventStore } from "../../../../src/governance/demand/event-sourcing/demand-file-event-store.js";
import {
  computeManagedEvidencePublicationTransactionDigest,
  createManagedEvidencePublicationTransaction,
  parseManagedEvidencePublicationTransactionDocument,
  renderManagedEvidencePublicationTransaction,
} from "../../../../src/governance/demand/managed-evidence/managed-evidence-publication-transaction.js";
import {
  createDemandEventSourcingPublicationTransaction,
  parseDemandEventSourcingPublicationTransactionDocument,
  renderDemandEventSourcingPublicationTransaction,
} from "../../../../src/governance/demand/publication/demand-event-sourcing-publication-transaction.js";
import { createManagedEvidenceCapturePlan } from "../../../../src/governance/evidence/managed-evidence-capture-plan.js";
import { planManagedEvidenceRecordTree } from "../../../../src/governance/evidence/managed-evidence-record-tree-plan.js";
import { useDisposableDurability } from "../../../support/disposable-durability.js";
import { disposableRoot } from "../../../support/temp-root.js";
import {
  DEMAND_EVENT_SOURCING_BYTE_PINS,
  DEMAND_EVENT_SOURCING_DECODE_OUTCOME_PINS,
  DEMAND_EVENT_SOURCING_GOLDEN_DECODED_EVENT_PINS,
  DEMAND_EVENT_SOURCING_JOURNAL_PINS,
  type PinnedDemandEventStreamCommit,
} from "./demand-event-sourcing-byte-pins.expected.fixture.js";
import {
  DEMAND_EVENT_SOURCING_PIN_JOURNEYS,
  pinCommitId,
  pinCommitOptions,
  pinManagedEvidenceCapturePlanInput,
  pinManagedEvidencePublicationIds,
  pinPublicationTransactionDraft,
} from "./demand-event-sourcing-byte-pins.fixture.js";

useDisposableDurability();

/**
 * Demand 事件溯源的字节钉子（第 1 级，组件；open-items L27，主题 D 批 7 的 C0）。
 *
 * 历史只追加：写下去的字节改不回来，升级前后同一次重试靠持久化的 `commandDigest` 认出来。批 7 把事件与命令改成
 * 内存里有类型、不再反复解析；这里先在没有改动的代码上钉住每一种事件、每一种命令经今天的路径写出的东西：
 *
 * - 每条命令的 `commandDigest`；
 * - 每个事件的持久化封装渲染出的字节（SHA-256）与它带的 `resultingStateDigest`；
 * - 每条提交记录渲染出的字节（落盘的形式），以及随后快照文档的字节；
 * - 内存里的状态按自有键序渲染出的字节（状态的键序就是快照里的键序），事件与状态深度冻结；
 * - 读回提交文档再解码得到的事件与决策器给出的事件逐字节相同；`golden-replay/` 里以前的版本写下的历史解码出
 *   的事件，内容与内存键序也钉住（状态摘要由 golden 回放测试管）；
 * - 读回的事件违反关系或文本规则时解码的结果（接受，或拒绝它的错误的 `code:reason`）：解码器今天查的每一条
 *   关系在批 7 之后一条不少、一条不多；
 * - 发布日志、受管证据发布事务渲染出的字节，受管证据 capture plan 与 record tree plan 的摘要与字节（预览把计划
 *   交给调用方，应用时按摘要核对）。
 *
 * 两条管线走同一批命令（`demand-event-sourcing-byte-pins.fixture.ts`）：纯管线（决策、预备提交、渲染）与落盘
 * 管线（命令处理程序在一次性根上追加，再从磁盘读回提交文件与快照文件）。期望值在
 * `demand-event-sourcing-byte-pins.expected.fixture.ts`，取自 `a252dc03`（批 7 之前）的代码；第三段历程
 * `judgment-facts`（评审决定带着 1.4.8 的可选成员）是 1.4.8 批 1 新加的，第四段 `contract-replacement`（合同替换，
 * 1.4.11 B4）同样，只增不改。
 *
 * 这些期望值不随代码改动而更新：对不上说明改动改了持久化的字节或命令摘要，要改的是代码。确实要改持久化形状
 * 的改动（新事件版本、新成员）是另一回事，那时连同理由一起改这张表。
 */

type ObservedCommits = Record<string, PinnedDemandEventStreamCommit>;

function sha256(text: string): string {
  return `sha256:${createHash("sha256").update(text, "utf8").digest("hex")}`;
}

function deepFrozen(value: unknown): boolean {
  if (value === null || typeof value !== "object") return true;
  return Object.isFrozen(value) && Object.values(value).every(deepFrozen);
}

function pinnedOf(key: string): PinnedDemandEventStreamCommit {
  const pinned = DEMAND_EVENT_SOURCING_BYTE_PINS[key];
  if (pinned === undefined) throw new Error(`No pin registered for ${key}.`);
  return pinned;
}

interface PureStep {
  readonly key: string;
  readonly commandType: string;
  readonly commandDigest: string;
  readonly events: ReturnType<typeof decideDemandEventSourcingCommand>;
  readonly commit: Readonly<DemandEventStreamCommit>;
  readonly aggregate: Readonly<DemandEventSourcingAggregate>;
}

/** 纯管线：决策、预备提交；每一步交给 `visit`。两段历程各从空流开始。 */
async function runPurePipeline(visit: (step: PureStep) => void): Promise<void> {
  for (const journey of DEMAND_EVENT_SOURCING_PIN_JOURNEYS) {
    let current: Readonly<DemandEventSourcingAggregate> | null = null;
    let ordinal = 0;
    await journey.run(async (label, command) => {
      ordinal += 1;
      const commandDigest = computeDemandEventSourcingCommandDigest(command);
      const events = decideDemandEventSourcingCommand(current?.state ?? null, command);
      const prepared = prepareDemandEventStreamCommit(current, {
        commitId: pinCommitId(ordinal),
        commandDigest,
        events,
        ...pinCommitOptions(journey.name, ordinal),
      });
      current = prepared.aggregate;
      visit({
        key: `${journey.name}/${label}`,
        commandType: command.commandType,
        commandDigest,
        events,
        commit: prepared.commit,
        aggregate: current,
      });
      return current;
    });
  }
}

test("纯管线：每条命令的摘要、每个事件与每条提交渲染出的字节、状态与快照的字节都是钉住的值", async () => {
  const observed: ObservedCommits = {};
  await runPurePipeline(({ key, commandType, commandDigest, events, commit, aggregate }) => {
    ok(events.every(deepFrozen), `${key}: decided events are deeply frozen`);
    ok(deepFrozen(aggregate.state), `${key}: the state is deeply frozen`);
    // 读回提交文档再解码：得到的事件与决策器给出的那个逐字节相同（内存键序），同样深度冻结。
    const commitText = renderDemandEventStreamCommit(commit);
    for (const [index, stored] of parseDemandEventStreamCommitDocument(
      commitText,
    ).events.entries()) {
      const decoded = decodeDemandEventSourcingPersistedEvent(stored);
      ok(deepFrozen(decoded), `${key}: the decoded event is deeply frozen`);
      equal(
        renderDeterministicJsonDocument(decoded, "$event"),
        renderDeterministicJsonDocument(events[index], "$event"),
        `${key}: decoding the persisted event gives back the decided event`,
      );
    }
    observed[key] = {
      commandType,
      commandDigest,
      events: commit.events.map((event) => ({
        eventType: event.eventType,
        sha256: sha256(renderDeterministicJsonDocument(event, "$event")),
        resultingStateDigest: event.resultingStateDigest,
      })),
      commitSha256: sha256(commitText),
      stateSha256: sha256(renderDeterministicJsonDocument(aggregate.state, "$state")),
      snapshotSha256: sha256(
        renderDemandEventSourcingSnapshot(createDemandEventSourcingSnapshot(aggregate)),
      ),
    };
  });
  // 先逐条比，失败点名是哪一步的哪一项；再比整张表，多出或缺少的步骤也算。
  for (const [key, commit] of Object.entries(observed)) {
    deepEqual(commit, DEMAND_EVENT_SOURCING_BYTE_PINS[key], key);
  }
  deepEqual(Object.keys(observed), Object.keys(DEMAND_EVENT_SOURCING_BYTE_PINS));
});

/** 解码一条（可能被改过的）持久化事件：接受，或者是哪个错误拒绝了它。 */
function decodeOutcome(stored: unknown): string {
  try {
    decodeDemandEventSourcingPersistedEvent(parseDemandEventSourcingPersistedEventEnvelope(stored));
    return "accepted";
  } catch (error: unknown) {
    if (error instanceof ModuleError) return `${error.code}:${error.reason}`;
    throw error;
  }
}

interface StoredEventJson {
  readonly eventType: string;
  readonly data: unknown;
}

const OTHER_HEADER = Object.freeze({
  demandId: "demand_99999999-9999-4999-8999-999999999999",
  eventId: "demand-event_99999999-9999-4999-8999-999999999999",
  recordedAt: "2026-11-30T00:00:00.000Z",
});
const OTHER_CALLBACK_ID = "target-delivery_99999999-9999-4999-8999-999999999999";

/** 事件数据里的一处改动：哪种事件、数据里的哪个成员、换成什么。名字就是期望表 `data` 里的键。 */
interface DataChange {
  readonly eventType: string;
  readonly path: readonly [string, ...string[]];
  readonly replace: (current: unknown) => unknown;
}

const DATA_CHANGES: Readonly<Record<string, DataChange>> = Object.freeze({
  "cancelled reason not NFC": {
    eventType: "lifecycle.demand-cancelled",
    path: ["reason"],
    replace: () => "e\u0301",
  },
  "cancelled reason with a control character": {
    eventType: "lifecycle.demand-cancelled",
    path: ["reason"],
    replace: () => "a\u0007b",
  },
  "result callback id not derived from the result": {
    eventType: "result.target-result-recorded",
    path: ["callback", "callbackId"],
    replace: () => OTHER_CALLBACK_ID,
  },
  "result callback prompt digest": {
    eventType: "result.target-result-recorded",
    path: ["callback", "promptDigest"],
    replace: () => `sha256:${"0".repeat(64)}`,
  },
  "result duplicate evidence resolution": {
    eventType: "result.target-result-recorded",
    path: ["evidenceResolution"],
    replace: (current) => (Array.isArray(current) ? [current[0], current[0]] : current),
  },
  "result session prompts end elsewhere": {
    eventType: "result.target-result-recorded",
    path: ["sessionPrompts", "until"],
    replace: () => OTHER_HEADER.recordedAt,
  },
  "reissue callback id not derived from the result": {
    eventType: "result.callback-reissued",
    path: ["reissue", "callbackId"],
    replace: () => OTHER_CALLBACK_ID,
  },
  "reissue generation does not follow": {
    eventType: "result.callback-reissued",
    path: ["reissue", "generation"],
    replace: () => 3,
  },
  // 重发事件的版本 1 Schema 对 bindingId 比品牌宽：Schema 放行，品牌解析拒绝。
  "reissue binding id outside the brand": {
    eventType: "result.callback-reissued",
    path: ["reissue", "bindingId"],
    replace: () => "legacy-binding",
  },
  "published reference names": {
    eventType: "publication.demand-published",
    path: ["identityRef"],
    replace: () => "other.json",
  },
  "unknown member": {
    eventType: "lifecycle.demand-cancelled",
    path: ["extra"],
    replace: () => true,
  },
});

/** 在磁盘 JSON 形状的事件数据里换掉一个成员。 */
function replaceAt(root: unknown, change: Readonly<DataChange>): void {
  let node = root;
  for (const [index, key] of change.path.entries()) {
    if (typeof node !== "object" || node === null) throw new Error(`No object at ${key}.`);
    const record = node as Record<string, unknown>;
    if (index === change.path.length - 1) record[key] = change.replace(record[key]);
    else node = record[key];
  }
}

test("读回的事件违反关系或文本规则时解码拒绝：改封装头或数据的每一种情形，结果是钉住的值", async () => {
  // 每种事件取历程里第一条持久化封装（磁盘上的 JSON 形状）。
  const first = new Map<string, StoredEventJson>();
  await runPurePipeline(({ commit }) => {
    const document: { readonly events: readonly StoredEventJson[] } = JSON.parse(
      renderDemandEventStreamCommit(commit),
    );
    for (const stored of document.events) {
      if (!first.has(stored.eventType)) first.set(stored.eventType, stored);
    }
  });
  const storedOf = (eventType: string): StoredEventJson => {
    const stored = first.get(eventType);
    if (stored === undefined) throw new Error(`No persisted ${eventType} event in the journeys.`);
    return stored;
  };

  const header: Record<string, Record<string, string>> = {};
  for (const eventType of [...first.keys()].sort()) {
    const stored = storedOf(eventType);
    equal(decodeOutcome(stored), "accepted", eventType);
    header[eventType] = Object.fromEntries(
      Object.entries(OTHER_HEADER).map(([member, value]) => [
        member,
        decodeOutcome({ ...stored, [member]: value }),
      ]),
    );
  }
  deepEqual(header, DEMAND_EVENT_SOURCING_DECODE_OUTCOME_PINS.header);

  const data: Record<string, string> = {};
  for (const [name, change] of Object.entries(DATA_CHANGES)) {
    const stored = structuredClone(storedOf(change.eventType));
    replaceAt(stored.data, change);
    data[name] = decodeOutcome(stored);
  }
  deepEqual(data, DEMAND_EVENT_SOURCING_DECODE_OUTCOME_PINS.data);
});

test("落盘管线：命令处理程序写下的提交文件、快照文件与持久化的 commandDigest 是同一批钉住的值，重开后从提交 1 审计得回", async (t) => {
  for (const journey of DEMAND_EVENT_SOURCING_PIN_JOURNEYS) {
    const rootPath = disposableRoot(t, "wakeflow-demand-byte-pins-");
    const fileOf = (ref: string) => readFileSync(path.join(rootPath, ...ref.split("/")), "utf8");
    const root = await RootedDirectory.open(rootPath);
    let lastStateDigest: string | null = null;
    let ordinal = 0;
    try {
      await new DemandFileEventStore(root).initialize();
      const repository = new DemandEventSourcingRepository(root);
      let streamRevision = 0;
      await journey.run(async (label, command) => {
        ordinal += 1;
        const key = `${journey.name}/${label}`;
        const pinned = pinnedOf(key);
        const result = await executeDemandEventSourcingCommand(repository, command, {
          commitId: pinCommitId(ordinal),
          expectedStreamRevision: streamRevision,
          ...pinCommitOptions(journey.name, ordinal),
        });
        equal(result.disposition, "committed", key);
        equal(result.checkpoint, "refreshed", key);
        equal(result.commandDigest, pinned.commandDigest, key);
        equal(result.commit.commandDigest, pinned.commandDigest, key);
        const sequence = result.commit.commitSequence;
        equal(sha256(fileOf(demandEventStreamCommitRef(sequence))), pinned.commitSha256, key);
        equal(sha256(fileOf(demandEventSourcingSnapshotRef(sequence))), pinned.snapshotSha256, key);
        streamRevision = result.aggregate.streamRevision;
        lastStateDigest = result.aggregate.stateDigest;
        return result.aggregate;
      });
    } finally {
      await root.close();
    }
    // 重新打开：写下的流用当前代码从提交 1 完整审计，末状态就是最后一步钉住的那个。
    const reopened = await RootedDirectory.open(rootPath);
    try {
      const audited = await new DemandEventSourcingRepository(reopened).audit();
      equal(audited.replayedCommitCount, ordinal);
      equal(audited.aggregate.stateDigest, lastStateDigest);
    } finally {
      await reopened.close();
    }
  }
});

test("发布日志与受管证据发布事务渲染出的字节、两份证据计划的摘要与字节是钉住的值，文档读回后渲染不变", () => {
  const publication = createDemandEventSourcingPublicationTransaction(
    pinPublicationTransactionDraft(),
  );
  const publicationText = renderDemandEventSourcingPublicationTransaction(publication);
  equal(
    renderDemandEventSourcingPublicationTransaction(
      parseDemandEventSourcingPublicationTransactionDocument(publicationText),
    ),
    publicationText,
  );

  const capturePlan = createManagedEvidenceCapturePlan(pinManagedEvidenceCapturePlanInput());
  const recordTreePlan = planManagedEvidenceRecordTree(capturePlan.manifest);
  const evidence = createManagedEvidencePublicationTransaction({
    capturePlan,
    ...pinManagedEvidencePublicationIds(),
  });
  const evidenceText = renderManagedEvidencePublicationTransaction(evidence);
  equal(
    renderManagedEvidencePublicationTransaction(
      parseManagedEvidencePublicationTransactionDocument(evidenceText),
    ),
    evidenceText,
  );

  deepEqual(
    {
      publicationTransactionSha256: sha256(publicationText),
      publicationInitialCommandDigest: publication.initialCommandDigest,
      publicationInitialCommitDigest: publication.initialCommitDigest,
      capturePlanDigest: capturePlan.planDigest,
      capturePlanSha256: sha256(renderDeterministicJsonDocument(capturePlan, "$plan")),
      recordTreePlanDigest: recordTreePlan.planDigest,
      recordTreePlanSha256: sha256(renderDeterministicJsonDocument(recordTreePlan, "$plan")),
      evidenceTransactionSha256: sha256(evidenceText),
      evidenceTransactionDigest: computeManagedEvidencePublicationTransactionDigest(evidence),
      evidenceCommandDigest: evidence.demandEventSourcingAppend.commandDigest,
    },
    DEMAND_EVENT_SOURCING_JOURNAL_PINS,
  );
});

test("以前的版本写下的历史解码出的事件，内容与内存键序是钉住的值", () => {
  const corpus = path.join(
    process.cwd(),
    "tests",
    "governance",
    "demand",
    "event-sourcing",
    "golden-replay",
  );
  for (const [name, pinned] of Object.entries(DEMAND_EVENT_SOURCING_GOLDEN_DECODED_EVENT_PINS)) {
    const observed = readdirSync(path.join(corpus, name))
      .sort()
      .map((file) => {
        const commit = parseDemandEventStreamCommitDocument(
          readFileSync(path.join(corpus, name, file), "utf8"),
        );
        return sha256(
          commit.events
            .map((stored) =>
              renderDeterministicJsonDocument(
                decodeDemandEventSourcingPersistedEvent(stored),
                "$event",
              ),
            )
            .join(""),
        );
      });
    deepEqual(observed, pinned, name);
  }
});

test("钉子覆盖全部事件类型与全部命令类型，可选成员在与不在的情形各有一步", () => {
  const pins = Object.values(DEMAND_EVENT_SOURCING_BYTE_PINS);
  deepEqual(
    [...new Set(pins.flatMap((pin) => pin.events.map((event) => event.eventType)))].sort(),
    [...DEMAND_EVENT_SOURCING_EVENT_TYPES].sort(),
  );
  deepEqual([...new Set(pins.map((pin) => pin.commandType))].sort(), [
    "delivery.prepare-delivery",
    "delivery.rearm-delivery",
    "delivery.record-delivery-outcome",
    "evidence.record-managed-evidence",
    "lifecycle.cancel-demand",
    "lifecycle.complete-demand",
    "lifecycle.continue-demand",
    "lifecycle.escalate-demand",
    "lifecycle.record-decision",
    "publication.publish-demand",
    "result.record-target-result",
    "result.reissue-callback",
    "review.decide-target-result",
    "tasking.plan-target-task",
  ]);
  // 可选成员：步骤名说的是哪一种情形；这里只核对两种情形都登记了。
  for (const key of [
    // 命令 prepare-delivery：没有来源、返工来源、缺陷修复来源；test 投递带尝试。
    "real-environment/prepare-implementation",
    "real-environment/prepare-rework",
    "real-environment/prepare-product-defect-remediation",
    "real-environment/prepare-test",
    // 命令与事件 record-target-result：越级观察在（observed、unobserved）与不在；证据解析收据有与没有。
    "real-environment/record-result-with-session-prompts",
    "real-environment/record-remediation-result-unobserved",
    "real-environment/record-result-plain",
    // 命令 decide-target-result：带授权与不带；决定带出升级事件的两条路（实现、测试）。
    "real-environment/decide-test-product-defect-with-authorization",
    "real-environment/decide-escalate",
    "real-environment/decide-test-needs-decision",
    "real-environment/decide-accept-after-decision",
    // 事件 demand-continued：历史 test 目标在与不在；supplement 包在与不在。
    "real-environment/continue-with-historical-test-targets",
    "research/continue-with-supplement",
    // 事件 decision-recorded：选项为文本与为 null；升级来源的两种形状。
    "real-environment/record-decision-with-chosen-option",
    "real-environment/record-decision-without-chosen-option",
    "research/escalate-by-command",
    // 完成的两种测试模式。
    "real-environment/complete-real-environment",
    "research/complete-not-applicable",
    // 评审决定的 1.4.8 可选成员在的情形（不在的情形是前两段历程里的每一份决定）：检查点名锚点与得出的
    // 办法、等条件的搁置；不带回答的续接、等使用者的问题；带回答的续接与决定所依的条目。
    "judgment-facts/decide-with-check-anchors",
    "judgment-facts/decide-blocked-waiting-on-user",
    "judgment-facts/decide-accept-with-user-answer",
  ]) {
    ok(Object.hasOwn(DEMAND_EVENT_SOURCING_BYTE_PINS, key), key);
  }
});
