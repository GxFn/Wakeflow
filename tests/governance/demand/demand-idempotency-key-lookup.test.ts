import { deepEqual, equal, ok, rejects } from "node:assert/strict";
import { readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { type TestContext, test } from "node:test";

import type { WakeflowDurableId } from "../../../src/contracts/identity/wakeflow-durable-id.js";
import { parseSha256Digest } from "../../../src/foundation/crypto/sha256.js";
import { RootedDirectory } from "../../../src/foundation/filesystem/rooted-directory.js";
import {
  appendDemandCommand,
  type DemandAppendEventType,
  type DemandAppendSteps,
} from "../../../src/governance/demand/demand-append.js";
import type { DemandOperationAuthorityContext } from "../../../src/governance/demand/demand-operation-authority-context.js";
import type { DemandEventSourcingAggregate } from "../../../src/governance/demand/event-sourcing/demand-event-sourcing-aggregate.js";
import {
  DemandEventSourcingCommandHandlerError,
  executeDemandEventSourcingCommand,
} from "../../../src/governance/demand/event-sourcing/demand-event-sourcing-command-handler.js";
import {
  type DemandEventSourcingCommand,
  decideDemandEventSourcingCommand,
} from "../../../src/governance/demand/event-sourcing/demand-event-sourcing-decider.js";
import { DemandEventSourcingRepository } from "../../../src/governance/demand/event-sourcing/demand-event-sourcing-repository.js";
import { upcastDemandEventSourcingStoredEvent } from "../../../src/governance/demand/event-sourcing/demand-event-sourcing-upcaster.js";
import { DemandFileEventStore } from "../../../src/governance/demand/event-sourcing/demand-file-event-store.js";
import { isWakeflowError } from "../../../src/kernel/error.js";
import { useDisposableDurability } from "../../support/disposable-durability.js";
import { createPreparedWorkspaceStore } from "../../support/prepared-workspace.js";
import {
  DEMAND_EVENT_SOURCING_PIN_JOURNEYS,
  pinCommitId,
} from "./event-sourcing/demand-event-sourcing-byte-pins.fixture.js";

useDisposableDurability();

/**
 * 按客户端幂等键找提交（1 级，组件；open-items K19，在改动之前钉下）。
 *
 * 幂等是安全性质：一条已经提交的命令再发一次必须被认出来，不管身份索引处在什么状态。这里在一条 20 个提交的
 * 流上（字节钉子的 real-environment 历程的前 20 步，每条提交都带幂等键）摆出索引的每一种状态——当前、落后一条、
 * 落后几条（提交已链接、索引还没发布时崩溃留下的样子）、没有索引文件、文件损坏、最新一份损坏而前一份完好、
 * 同一个 Demand 另一段历史的索引（等长、超前、落后三种）、别的流的索引——再加上调用方手里的聚合比流旧一条的
 * 两种情形，经命令处理器与追加外壳各发一次：
 *
 * 1. 已提交的命令带同一个键再发：回答是那条已有的提交，字节与盘上的相同，决定一步不被调用。
 * 2. 同一个键配不同的请求摘要：处理器是 `idempotency-conflict`（`$/idempotency/key`），外壳是
 *    `idempotency-mismatch/request-digest`（`$request.idempotencyKey`，没有 causeReason）。
 * 3. 新键读了哪些提交文档：索引接得上这条流时，查找不读索引覆盖范围之内的任何提交，只读索引之后的；接不上
 *    就读完整条流。一次追加只查一次。这两条断言在改动之前不成立（那时新键总是读完整条流，外壳与处理器各查
 *    一次），是 K19 要改的行为。
 *
 * 怎么数：在仓储的边界上包住 `DemandFileEventStore.prototype` 上每个 `read…` 方法，记下查找
 * （`findCommitByIdempotencyKey`）进行期间每次调用交回的提交序号；不点方法名，所以存储多一个读法也数得到。
 *
 * 两个新键的追加赛跑仍以一个赢家、一个 `concurrency-conflict/stream-revision` 收场（决定的是比较并交换，不是
 * 查找）由 `tests/capabilities/delivery/prepare-claim-race.test.ts` 的前两个用例钉着，这里不重复。
 */

const REQUEST_DIGEST = parseSha256Digest(`sha256:${"4".repeat(64)}`);
const OTHER_REQUEST_DIGEST = parseSha256Digest(`sha256:${"5".repeat(64)}`);
const STREAM_COMMITS = 20;

interface Scope {
  readonly authority: Readonly<DemandOperationAuthorityContext>;
}

type Steps<EventType extends DemandAppendEventType> = DemandAppendSteps<
  Scope,
  string,
  string,
  string,
  EventType
>;

interface StreamOptions {
  /** 历史的名字：进幂等键，也是基线的 key。 */
  readonly history: string;
  readonly commitIdBase: number;
  readonly commits: number;
}

/** 一条流与路径无关的事实；`materialize` 给每个用例一份自己的副本。 */
interface StreamFacts {
  readonly demandId: WakeflowDurableId<"demand">;
  /** 第 n 条提交的命令在下标 n - 1。 */
  readonly commands: readonly Readonly<DemandEventSourcingCommand>[];
  /** 历程里接下来的那条命令：没有应用，留给新键的追加。 */
  readonly next: Readonly<DemandEventSourcingCommand> | null;
  /** 第 n 条提交落账之后的聚合。 */
  readonly aggregates: ReadonlyMap<number, Readonly<DemandEventSourcingAggregate>>;
  /** 第 n 条提交落账之后发布的那份索引文件的正文。 */
  readonly indexTexts: ReadonlyMap<number, string>;
}

interface BuiltStream extends StreamFacts {
  readonly rootPath: string;
}

class JourneyStopped extends Error {}

function fileName(sequence: number): string {
  return `${String(sequence).padStart(16, "0")}.json`;
}

function keyOf(history: string, ordinal: number): string {
  return `key-lookup:${history}:${ordinal}`;
}

/** 在一个空目录里经命令处理器走 real-environment 历程的前 `commits` 条提交；每条都带幂等键。 */
async function buildStream(
  rootPath: string,
  options: Readonly<StreamOptions>,
): Promise<Readonly<StreamFacts>> {
  const journey = DEMAND_EVENT_SOURCING_PIN_JOURNEYS.find(
    (entry) => entry.name === "real-environment",
  );
  ok(journey);
  const root = await RootedDirectory.open(realpathSync(rootPath));
  const commands: Readonly<DemandEventSourcingCommand>[] = [];
  const aggregates = new Map<number, Readonly<DemandEventSourcingAggregate>>();
  const indexTexts = new Map<number, string>();
  let next: Readonly<DemandEventSourcingCommand> | null = null;
  let streamRevision = 0;
  try {
    await new DemandFileEventStore(root).initialize();
    const repository = new DemandEventSourcingRepository(root);
    await journey.run(async (_label, command) => {
      const ordinal = commands.length + 1;
      if (ordinal > options.commits) {
        next = command;
        throw new JourneyStopped();
      }
      const result = await executeDemandEventSourcingCommand(repository, command, {
        commitId: pinCommitId(options.commitIdBase + ordinal),
        expectedStreamRevision: streamRevision,
        idempotency: { key: keyOf(options.history, ordinal), requestDigest: REQUEST_DIGEST },
      });
      equal(result.disposition, "committed");
      commands.push(command);
      streamRevision = result.aggregate.streamRevision;
      aggregates.set(ordinal, result.aggregate);
      indexTexts.set(
        ordinal,
        readFileSync(path.join(rootPath, "event-sourcing", "index", fileName(ordinal)), "utf8"),
      );
      return result.aggregate;
    });
  } catch (error: unknown) {
    if (!(error instanceof JourneyStopped)) throw error;
  } finally {
    await root.close();
  }
  equal(commands.length, options.commits);
  const head = aggregates.get(options.commits);
  ok(head);
  return Object.freeze({ demandId: head.demandId, commands, next, aggregates, indexTexts });
}

/** 同一段历史在本文件里只走一遍；每个用例拿一份副本（测试标准的预备基线做法）。 */
const STREAMS = createPreparedWorkspaceStore<Readonly<StreamOptions>, Readonly<StreamFacts>>({
  prefix: "wakeflow-demand-key-lookup-",
  keyOf: (options) => options.history,
  build: buildStream,
});

/** 这条流：历程的前 20 条提交，第 21 条命令留着没发。 */
const OWN: Readonly<StreamOptions> = Object.freeze({
  history: "own",
  commitIdBase: 0,
  commits: STREAM_COMMITS,
});
/** 同一个 Demand 标识的另一段历史：同一批命令，提交标识与幂等键都不同，多走一条提交。 */
const OTHER: Readonly<StreamOptions> = Object.freeze({
  history: "other",
  commitIdBase: 1000,
  commits: STREAM_COMMITS + 1,
});

async function streamCopy(
  t: TestContext,
  options: Readonly<StreamOptions>,
): Promise<Readonly<BuiltStream>> {
  const { fixtureRoot, facts } = await STREAMS.materialize(options);
  t.after(() => rmSync(fixtureRoot, { recursive: true, force: true }));
  return Object.freeze({ ...facts, rootPath: realpathSync(fixtureRoot) });
}

function indexText(stream: Readonly<StreamFacts>, sequence: number): string {
  const text = stream.indexTexts.get(sequence);
  ok(text !== undefined, `no index text captured at commit ${sequence}`);
  return text;
}

function aggregateAt(
  stream: Readonly<StreamFacts>,
  sequence: number,
): Readonly<DemandEventSourcingAggregate> {
  const aggregate = stream.aggregates.get(sequence);
  ok(aggregate !== undefined, `no aggregate captured at commit ${sequence}`);
  return aggregate;
}

/** 把索引目录换成给定的文件；提交与快照不动。 */
function setIndexFiles(rootPath: string, files: Readonly<Record<string, string>>): void {
  const directory = path.join(rootPath, "event-sourcing", "index");
  for (const name of readdirSync(directory)) rmSync(path.join(directory, name));
  for (const [name, text] of Object.entries(files)) {
    writeFileSync(path.join(directory, name), text, { mode: 0o600 });
  }
}

interface IndexState {
  readonly name: string;
  readonly files: Readonly<Record<string, string>>;
  /** 目录里有没有这条流自己的、读得出来的索引；没有时每次按键查找都只能读完整条流。 */
  readonly ownIndex: boolean;
  /** 调用方（外壳的 scope）手里的聚合停在哪一条提交；缺省是流的头。 */
  readonly callerAggregateAt?: number;
}

/**
 * 索引的各种状态。`other` 是同一个 Demand 标识、同一批命令、提交标识与幂等键都不同的另一段历史：它的索引
 * 形状完全合法，流标识也对，只是摘要链不是这条流的——只认流标识的查找会把这条流上已提交的键当成没有绑定。
 */
function indexStates(
  stream: Readonly<StreamFacts>,
  other: Readonly<StreamFacts>,
): readonly IndexState[] {
  const own = (...sequences: number[]) =>
    Object.fromEntries(
      sequences.map((sequence) => [fileName(sequence), indexText(stream, sequence)]),
    );
  const foreign = (sequence: number) => ({ [fileName(sequence)]: indexText(other, sequence) });
  const head = STREAM_COMMITS;
  return [
    { name: "current", files: own(head - 1, head), ownIndex: true },
    { name: "lags by one", files: own(head - 2, head - 1), ownIndex: true },
    { name: "lags by four", files: own(head - 5, head - 4), ownIndex: true },
    { name: "no index file", files: {}, ownIndex: false },
    { name: "damaged", files: { [fileName(head)]: "{not json\n" }, ownIndex: false },
    {
      name: "latest damaged, the one before intact",
      files: {
        ...own(head - 1),
        [fileName(head)]: indexText(stream, head).slice(0, 200),
      },
      ownIndex: true,
    },
    { name: "another history, same length", files: foreign(head), ownIndex: false },
    { name: "another history, ahead", files: foreign(head + 1), ownIndex: false },
    { name: "another history, behind", files: foreign(head - 4), ownIndex: false },
    {
      name: "another stream",
      files: {
        [fileName(head)]: indexText(other, head).replaceAll(
          stream.demandId,
          "demand_99999999-9999-4999-8999-999999999999",
        ),
      },
      ownIndex: false,
    },
    {
      name: "current, caller one commit behind",
      files: own(head - 1, head),
      ownIndex: true,
      callerAggregateAt: head - 1,
    },
    {
      name: "lags by four, caller one commit behind",
      files: own(head - 5, head - 4),
      ownIndex: true,
      callerAggregateAt: head - 1,
    },
  ];
}

/**
 * 外壳只读 `authority.demandRoot` 与 `authority.loaded.aggregate`；这里只给这两项，不搭 Config、Ledger 与
 * Demand 根清单（那是 2 级的 `demand-append.test.ts` 的事）。外壳读了别的成员，这些用例会立刻失败。
 */
function scopeOf(root: RootedDirectory, aggregate: Readonly<DemandEventSourcingAggregate>): Scope {
  return { authority: { demandRoot: root, loaded: { aggregate } } } as unknown as Scope;
}

const APPEND_OPTIONS = Object.freeze({ writer: null, signal: undefined });

function refusedAs(code: string, reason: string, errorPath: string) {
  return (error: unknown) => {
    if (!isWakeflowError(error)) return false;
    const details = error.toPublicDetails();
    equal(details.code, code);
    equal(details.reason, reason);
    equal(details.path, errorPath);
    equal(details.causeReason, undefined);
    return true;
  };
}

function handlerRefusal(reason: string, errorPath: string) {
  return (error: unknown) =>
    error instanceof DemandEventSourcingCommandHandlerError &&
    error.reason === reason &&
    error.path === errorPath;
}

/** `[17, 18, 19, 20]` 写成 `17-20`。 */
function ranges(sequences: readonly number[]): string {
  const parts: string[] = [];
  let start: number | undefined;
  let previous: number | undefined;
  for (const sequence of [...sequences, Number.NaN]) {
    if (previous !== undefined && sequence === previous + 1) {
      previous = sequence;
      continue;
    }
    if (start !== undefined && previous !== undefined) {
      parts.push(start === previous ? String(start) : `${start}-${previous}`);
    }
    start = sequence;
    previous = sequence;
  }
  return parts.join(",");
}

/**
 * 一次存储读取交回的提交序号：单条提交、提交的数组、`{ commits }`、锚点加尾部；别的结果（索引、没有提交）
 * 是空。按形状认，不按方法名认。
 */
function commitSequencesOf(result: unknown): readonly number[] {
  if (typeof result !== "object" || result === null) return [];
  const sequenceOf = (value: unknown): number[] => {
    if (typeof value !== "object" || value === null) return [];
    const commit = value as { readonly commitId?: unknown; readonly commitSequence?: unknown };
    return typeof commit.commitId === "string" && typeof commit.commitSequence === "number"
      ? [commit.commitSequence]
      : [];
  };
  if (Array.isArray(result)) return result.flatMap((commit) => sequenceOf(commit));
  const read = result as { readonly anchorCommit?: unknown; readonly commits?: unknown };
  return [
    ...sequenceOf(result),
    ...sequenceOf(read.anchorCommit),
    ...(Array.isArray(read.commits) ? read.commits.flatMap((commit) => sequenceOf(commit)) : []),
  ];
}

/**
 * 数查找的次数，以及查找期间仓储从存储读出的提交文档：每次交回提交的存储读取记一项（序号写成区间），读取
 * 失败记 `threw`。一次调用里的各步是顺序等待的，所以用一个深度计数就能分出"查找期间"。
 */
function watchLookups(t: TestContext) {
  let depth = 0;
  let lookups = 0;
  let read: string[] = [];
  const lookup = DemandEventSourcingRepository.prototype.findCommitByIdempotencyKey;
  t.mock.method(
    DemandEventSourcingRepository.prototype,
    "findCommitByIdempotencyKey",
    async function (this: DemandEventSourcingRepository, ...args: Parameters<typeof lookup>) {
      lookups += 1;
      depth += 1;
      try {
        return await lookup.apply(this, args);
      } finally {
        depth -= 1;
      }
    },
  );
  type StoreRead = (this: unknown, ...args: unknown[]) => Promise<unknown>;
  const store = DemandFileEventStore.prototype as unknown as Record<string, StoreRead>;
  for (const name of Object.getOwnPropertyNames(DemandFileEventStore.prototype)) {
    const original = store[name];
    if (!name.startsWith("read") || original === undefined) continue;
    t.mock.method(store, name, async function (this: unknown, ...args: unknown[]) {
      let result: unknown;
      try {
        result = await original.apply(this, args);
      } catch (error: unknown) {
        if (depth > 0) read.push("threw");
        throw error;
      }
      const sequences = commitSequencesOf(result);
      if (depth > 0 && sequences.length > 0) read.push(ranges(sequences));
      return result;
    });
  }
  return Object.freeze({
    take(): Readonly<{ lookups: number; read: readonly string[] }> {
      const taken = { lookups, read };
      lookups = 0;
      read = [];
      return taken;
    },
  });
}

test("已提交的命令带同一个键再发，索引处在任何状态都回答那条已有的提交；同键不同请求摘要照旧被拒", async (t) => {
  const stream = await streamCopy(t, OWN);
  const other = await streamCopy(t, OTHER);
  const root = await RootedDirectory.open(stream.rootPath);
  try {
    const repository = new DemandEventSourcingRepository(root);
    const storedCommit = (ordinal: number) =>
      readFileSync(
        path.join(stream.rootPath, "event-sourcing", "commits", fileName(ordinal)),
        "utf8",
      );
    for (const state of indexStates(stream, other)) {
      setIndexFiles(stream.rootPath, state.files);
      const loaded = await repository.load();
      ok(loaded);
      equal(loaded.aggregate.commitSequence, STREAM_COMMITS);
      const scope = scopeOf(
        root,
        state.callerAggregateAt === undefined
          ? loaded.aggregate
          : aggregateAt(stream, state.callerAggregateAt),
      );
      // 索引覆盖范围深处的、落后四条的索引头上的、它之后尾部里第一条的，以及流头上的提交；没有可用的索引时
      // 每次查找都是同一次完整读取，只查深处与流头两条。
      const head = STREAM_COMMITS;
      for (const ordinal of state.ownIndex ? [2, head - 4, head - 3, head] : [2, head]) {
        const label = `${state.name}, commit ${ordinal}`;
        const command = stream.commands[ordinal - 1];
        ok(command);
        const key = keyOf("own", ordinal);
        // 换一个提交标识、给当前修订：只有按键认得出，才不会再去决定。
        const viaHandler = await executeDemandEventSourcingCommand(repository, command, {
          commitId: pinCommitId(5000 + ordinal),
          expectedStreamRevision: loaded.aggregate.streamRevision,
          idempotency: { key, requestDigest: REQUEST_DIGEST },
        });
        equal(viaHandler.disposition, "idempotent", label);
        equal(viaHandler.checkpoint, "unchanged", label);
        equal(viaHandler.commit.commitSequence, ordinal, label);
        equal(viaHandler.commit.commitId, pinCommitId(ordinal), label);
        equal(viaHandler.aggregate.stateDigest, loaded.aggregate.stateDigest, label);

        const steps: Steps<DemandAppendEventType> = {
          eventTypes: [upcastDemandEventSourcingStoredEvent(viaHandler.commit.events[0]).eventType],
          decide: async () => {
            throw new Error(`decide ran for a bound key (${label})`);
          },
          committed: async () => {
            throw new Error(`committed ran for a bound key (${label})`);
          },
          replay: async (_scope, _input, commit) => `replayed:${commit.commitSequence}`,
        };
        const viaShell = await appendDemandCommand(
          scope,
          { demandId: stream.demandId, idempotencyKey: key },
          REQUEST_DIGEST,
          "resent",
          steps,
          APPEND_OPTIONS,
        );
        equal(viaShell.disposition, "idempotent", label);
        equal(viaShell.outcome, `replayed:${ordinal}`, label);
        equal(viaShell.commit.commitId, pinCommitId(ordinal), label);
        // 两条路交回的都是盘上那条提交本身。
        const stored: unknown = JSON.parse(storedCommit(ordinal));
        deepEqual(JSON.parse(JSON.stringify(viaHandler.commit)), stored, label);
        deepEqual(JSON.parse(JSON.stringify(viaShell.commit)), stored, label);

        // 流头上的那条提交：索引落后时它在尾部里，索引当前时它在索引里。
        if (ordinal !== STREAM_COMMITS) continue;
        await rejects(
          executeDemandEventSourcingCommand(repository, command, {
            commitId: pinCommitId(5000 + ordinal),
            expectedStreamRevision: loaded.aggregate.streamRevision,
            idempotency: { key, requestDigest: OTHER_REQUEST_DIGEST },
          }),
          handlerRefusal("idempotency-conflict", "$/idempotency/key"),
          label,
        );
        await rejects(
          appendDemandCommand(
            scope,
            { demandId: stream.demandId, idempotencyKey: key },
            OTHER_REQUEST_DIGEST,
            "another body",
            steps,
            APPEND_OPTIONS,
          ),
          refusedAs("idempotency-mismatch", "request-digest", "$request.idempotencyKey"),
          label,
        );
      }
    }
  } finally {
    await root.close();
  }
});

test("新键的查找只读索引之后的提交；索引接不上这条流时读完整条流", async (t) => {
  const stream = await streamCopy(t, OWN);
  const other = await streamCopy(t, OTHER);
  const next = stream.next;
  ok(next);
  const watch = watchLookups(t);
  const root = await RootedDirectory.open(stream.rootPath);
  try {
    const repository = new DemandEventSourcingRepository(root);
    const observed: Record<string, { shell: readonly string[]; handler: readonly string[] }> = {};
    for (const [position, state] of indexStates(stream, other).entries()) {
      setIndexFiles(stream.rootPath, state.files);
      const loaded = await repository.load();
      ok(loaded);
      const scope = scopeOf(
        root,
        state.callerAggregateAt === undefined
          ? loaded.aggregate
          : aggregateAt(stream, state.callerAggregateAt),
      );
      watch.take();
      // 外壳：查找之后在决定一步停下，什么都不写。
      await rejects(
        appendDemandCommand(
          scope,
          { demandId: stream.demandId, idempotencyKey: `fresh:shell:${position}` },
          REQUEST_DIGEST,
          "fresh",
          {
            eventTypes: ["lifecycle.demand-cancelled"],
            decide: async () => {
              throw new Error("stopped at decide");
            },
            committed: async () => "committed",
            replay: async () => "replayed",
          } satisfies Steps<"lifecycle.demand-cancelled">,
          APPEND_OPTIONS,
        ),
        /stopped at decide/u,
        state.name,
      );
      const shell = watch.take();
      equal(shell.lookups, 1, state.name);
      // 处理器：新键配过期的修订，查找之后以并发冲突拒绝，什么都不写。
      await rejects(
        executeDemandEventSourcingCommand(repository, next, {
          commitId: pinCommitId(7000 + position),
          expectedStreamRevision: loaded.aggregate.streamRevision - 1,
          idempotency: { key: `fresh:handler:${position}`, requestDigest: REQUEST_DIGEST },
        }),
        handlerRefusal("concurrency-conflict", "$/expectedStreamRevision"),
        state.name,
      );
      const handler = watch.take();
      equal(handler.lookups, 1, state.name);
      observed[state.name] = { shell: shell.read, handler: handler.read };
    }
    equal((await repository.audit()).replayedCommitCount, STREAM_COMMITS);
    const none: readonly string[] = [];
    const whole = ["1-20"];
    deepEqual(observed, {
      current: { shell: none, handler: none },
      "lags by one": { shell: ["20"], handler: ["20"] },
      "lags by four": { shell: ["17-20"], handler: ["17-20"] },
      "no index file": { shell: whole, handler: whole },
      damaged: { shell: whole, handler: whole },
      "latest damaged, the one before intact": { shell: ["20"], handler: ["20"] },
      "another history, same length": { shell: whole, handler: whole },
      "another history, ahead": { shell: whole, handler: whole },
      // 索引落后，于是先读它之后的第一条；那条接不上索引的头，改读完整条流。
      "another history, behind": { shell: ["threw", "1-20"], handler: ["threw", "1-20"] },
      "another stream": { shell: whole, handler: whole },
      // 调用方的聚合比索引旧：索引证明不了自己覆盖到哪里，外壳的查找读完整条流；处理器自己加载，与"当前"相同。
      "current, caller one commit behind": { shell: whole, handler: none },
      "lags by four, caller one commit behind": { shell: ["17-20"], handler: ["17-20"] },
    });
  } finally {
    await root.close();
  }
});

test("一次追加只按键查一次，新键在索引当前时不读任何已有的提交；落账之后同一个键被认出", async (t) => {
  const stream = await streamCopy(t, OWN);
  const next = stream.next;
  ok(next);
  const watch = watchLookups(t);
  const root = await RootedDirectory.open(stream.rootPath);
  try {
    const repository = new DemandEventSourcingRepository(root);
    const loaded = await repository.load();
    ok(loaded);
    // 这条命令会写下哪种事件，由决策器先说出来：重放时外壳要核对提交的种类。
    const [decided] = decideDemandEventSourcingCommand(loaded.aggregate.state, next);
    ok(decided);
    const steps: Steps<DemandAppendEventType> = {
      eventTypes: [decided.eventType],
      decide: async () => ({ command: next, pending: "pending" }),
      committed: async (_scope, pending) => `committed:${pending}`,
      replay: async (_scope, _input, commit) => `replayed:${commit.commitSequence}`,
    };
    const request = { demandId: stream.demandId, idempotencyKey: "fresh:append" };
    watch.take();
    const appended = await appendDemandCommand(
      scopeOf(root, loaded.aggregate),
      request,
      REQUEST_DIGEST,
      "fresh",
      steps,
      APPEND_OPTIONS,
    );
    const during = watch.take();
    equal(appended.disposition, "committed");
    equal(appended.outcome, "committed:pending");
    equal(appended.commit.commitSequence, STREAM_COMMITS + 1);
    equal(appended.commit.idempotency?.key, "fresh:append");
    deepEqual(during, { lookups: 1, read: [] });

    // 同一个请求再来：键已绑定，回答是刚才那条提交；调用方的聚合还是追加之前的那一份也一样。
    for (const aggregate of [appended.aggregate, loaded.aggregate]) {
      const replayed = await appendDemandCommand(
        scopeOf(root, aggregate),
        request,
        REQUEST_DIGEST,
        "fresh",
        steps,
        APPEND_OPTIONS,
      );
      equal(replayed.disposition, "idempotent");
      equal(replayed.outcome, `replayed:${STREAM_COMMITS + 1}`);
      equal(replayed.commit.commitId, appended.commit.commitId);
    }
    equal((await repository.audit()).replayedCommitCount, STREAM_COMMITS + 1);
  } finally {
    await root.close();
  }
});
