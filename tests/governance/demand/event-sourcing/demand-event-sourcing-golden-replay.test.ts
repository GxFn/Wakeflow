import { deepEqual, equal, ok } from "node:assert/strict";
import { chmodSync, copyFileSync, mkdirSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";

import { RootedDirectory } from "../../../../src/foundation/filesystem/rooted-directory.js";
import { buildDemandResultReviewSnapshotFromHistory } from "../../../../src/governance/demand/demand-result-review-snapshot.js";
import { DemandEventSourcingRepository } from "../../../../src/governance/demand/event-sourcing/demand-event-sourcing-repository.js";
import { useDisposableDurability } from "../../../support/disposable-durability.js";
import { disposableRoot } from "../../../support/temp-root.js";

useDisposableDurability();

/**
 * Demand 事件流的 golden 回放（第 1 级，组件；open-items C3）。
 *
 * 每个事件存着 `resultingStateDigest`，所以历史被当前的 reducer 绑死：reducer、upcaster 或事件 Schema
 * 的任何改动只要让旧事件算出不同的状态，已归档的 Demand 就再也审计不过。场景链只证明"当前代码写的
 * 历史当前代码读得回"；这里放的是**以前的版本写下的真实历史**——`golden-replay/` 下每个目录是一次性
 * 测试工作区里一个已归档 Demand 的全部提交文件（原字节，扩展名改为 `.commit` 以免被当成源码检查），
 * 用当前代码从提交 1 完整审计，并钉住提交数、流修订与最终状态摘要。
 *
 * `snapshotDigest` 一列（1.4.8 批 1 的第 0 步，在改动任何源码之前从 `7d1f378c` 量出）是同一段历史重建出的
 * 评审快照的摘要。快照把每个已决目标的评审单元摘要、任务包、结果与解析后的全部评审决定都算进去，所以它
 * 钉住的是"旧决定解析出来的值一个键都没有变"：给决定记录加可选成员的改动，只要把没写的成员归一成 `null`
 * 或别的占位，这一列就对不上（§13.121 D7 的 `anchorEvidence` 就是这样挪动过评审单元摘要的）。
 *
 * 这些期望值不随代码改动而更新：审计失败或摘要变了，说明改动破坏了对旧历史的读取，要改的是代码（或
 * 加一个 upcaster），不是这张表。新增语料见同目录的 README。
 *
 * 审计出的历史来源另带两项提交文件里本来就有的事实（1.4.8 批 1）：评审决定来源带着它所在提交的写者戳
 * （盖戳之前的提交为 null），升级与用户回答的来源带着事件的落账时刻。这两项不钉值，直接与语料文件里的
 * 原始 JSON 对；`sources` 一列只数个数，保证这项核对在每份语料上不是空转。审计出的历史还带着受管证据的
 * 清单（1.4.8 批 2，判断函数读它们）：同样逐个与语料里记录证据的事件对上，个数记在 `evidence`。
 */

const CORPUS_ROOT = path.join(
  process.cwd(),
  "tests",
  "governance",
  "demand",
  "event-sourcing",
  "golden-replay",
);

interface GoldenDemand {
  readonly name: string;
  /** 这段历史覆盖的流程，只作说明。 */
  readonly covers: string;
  readonly commits: number;
  readonly streamRevision: number;
  readonly lifecycle: string;
  readonly stateDigest: string;
  /** 从同一段历史重建的评审快照的摘要：旧决定解析出的值与每个评审单元摘要都在里面。 */
  readonly snapshotDigest: string;
  /** 审计出的来源个数：评审决定、其中所在提交带写者戳的、升级、用户回答、受管证据。 */
  readonly sources: Readonly<{
    decisions: number;
    stampedDecisions: number;
    escalations: number;
    answers: number;
    evidence: number;
  }>;
}

/** 语料提交文件里与来源核对有关的原始成员。 */
interface StoredCommitJson {
  readonly writer?: unknown;
  readonly events: readonly Readonly<{
    eventId: string;
    eventType: string;
    recordedAt: string;
    data: unknown;
  }>[];
}

const GOLDEN_DEMANDS: readonly GoldenDemand[] = [
  {
    name: "2026-09-24-escalated-cancelled",
    covers: "blocked 报告、升级、用户决定、取消（一个提交含两个事件）",
    commits: 9,
    streamRevision: 10,
    lifecycle: "cancelled",
    stateDigest: "sha256:ef7026f59e802c20df85979709c42fed2d8218363f2030905a055e0015d174b5",
    snapshotDigest: "sha256:e9d547ad7188194924a5c6f145672c265f1b15624e13ed2c6c786c60803aa226",
    sources: { decisions: 1, stampedDecisions: 0, escalations: 1, answers: 1, evidence: 1 },
  },
  {
    name: "2026-09-24-rework-accepted",
    covers: "一次返工后接受并归档",
    commits: 14,
    streamRevision: 14,
    lifecycle: "completed",
    stateDigest: "sha256:1fbfea1af628433f3ccc2a5a400b3ff320f14f94f483a949c4d0db577db9d1a6",
    snapshotDigest: "sha256:6efaa128a9e52d211181f820d3a7da27038a323a7b79682b880e8c8e02608e05",
    sources: { decisions: 2, stampedDecisions: 0, escalations: 0, answers: 0, evidence: 3 },
  },
  {
    name: "2026-09-25-implementation-and-test",
    covers: "实现目标加真实环境测试目标，十二条受管证据",
    commits: 24,
    streamRevision: 24,
    lifecycle: "completed",
    stateDigest: "sha256:ccb4527410506676ecf11869508c86048c889805e0b9463eb09bc2cebf442aee",
    snapshotDigest: "sha256:2c8f6f6cb774fbf7c406d0c30821fde469849e556305bd1f60fb0bf0941c0aa6",
    sources: { decisions: 2, stampedDecisions: 0, escalations: 0, answers: 0, evidence: 12 },
  },
  {
    name: "2026-10-19-callback-reissued",
    covers: "回调静默后重发",
    commits: 11,
    streamRevision: 11,
    lifecycle: "completed",
    stateDigest: "sha256:e08279c0b3857c8cbdd3d5d3f9e9f196cb366f86c81942c8c41a65d24d0a561c",
    snapshotDigest: "sha256:2953de8bcabe26e79f0ea7adbeb735ad68b9127a5cfcabfdbe92e1771b08e957",
    sources: { decisions: 1, stampedDecisions: 0, escalations: 0, answers: 0, evidence: 3 },
  },
  {
    name: "2026-11-02-tmux-1.2.0",
    covers: "带写者戳的提交（1.2.0，tmux 传输的现场 L21）",
    commits: 11,
    streamRevision: 11,
    lifecycle: "completed",
    stateDigest: "sha256:c5b8fa54fb2f7503c1c5f7b9ba297180ed52065398b0d50b7a202dd848c054be",
    snapshotDigest: "sha256:a2ff43011e12e495dd1ac2efc433307dcf93f2ba63622ad202615db851a58e03",
    sources: { decisions: 1, stampedDecisions: 1, escalations: 0, answers: 0, evidence: 4 },
  },
];

test("语料目录与期望表一一对应：目录多了或少了都要在这里登记", () => {
  const directories = readdirSync(CORPUS_ROOT, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();
  equal(directories.join("\n"), GOLDEN_DEMANDS.map((demand) => demand.name).join("\n"));
});

for (const demand of GOLDEN_DEMANDS) {
  test(`以前的版本写下的历史仍能从提交 1 完整审计：${demand.name}（${demand.covers}）`, async (t) => {
    // 事件存储只认私有模式的树：语料以普通权限提交，在一次性根里按 0700 / 0600 物化。
    const root = disposableRoot(t, "wakeflow-golden-replay-");
    const commits = path.join(root, "event-sourcing", "commits");
    mkdirSync(commits, { recursive: true, mode: 0o700 });
    chmodSync(path.join(root, "event-sourcing"), 0o700);
    chmodSync(commits, 0o700);
    const files = readdirSync(path.join(CORPUS_ROOT, demand.name)).sort();
    equal(files.length, demand.commits);
    for (const file of files) {
      const target = path.join(commits, file.replace(/\.commit$/u, ".json"));
      copyFileSync(path.join(CORPUS_ROOT, demand.name, file), target);
      chmodSync(target, 0o600);
    }
    // 句柄要显式关：留给垃圾回收去关，Node 24 只告警（DEP0137），Node 26 是错误。
    const directory = await RootedDirectory.open(root);
    t.after(() => directory.close());
    const repository = new DemandEventSourcingRepository(directory);
    const audited = await repository.audit();
    equal(audited.replayedCommitCount, demand.commits);
    equal(audited.aggregate.streamRevision, demand.streamRevision);
    equal(audited.aggregate.state.lifecycle, demand.lifecycle);
    equal(audited.aggregate.stateDigest, demand.stateDigest);
    const history = await repository.auditTargetResultHistory();
    equal(
      buildDemandResultReviewSnapshotFromHistory(history).snapshotDigest,
      demand.snapshotDigest,
    );
    // 来源上的写者戳与落账时刻：与语料文件里的原始 JSON 逐个对上。
    const stored = new Map(
      files.flatMap((file) => {
        const commit: StoredCommitJson = JSON.parse(
          readFileSync(path.join(CORPUS_ROOT, demand.name, file), "utf8"),
        );
        return commit.events.map(
          (event) =>
            [
              event.eventId,
              { recordedAt: event.recordedAt, writer: commit.writer ?? null },
            ] as const,
        );
      }),
    );
    for (const source of history.targetReviewDecisions) {
      const event = stored.get(source.sourceEvent.eventId);
      ok(event !== undefined, source.sourceEvent.eventId);
      deepEqual(source.writer, event.writer);
    }
    for (const source of [...history.escalations, ...history.decisionRecords]) {
      equal(source.recordedAt, stored.get(source.sourceEvent.eventId)?.recordedAt);
    }
    // 受管证据的清单：语料里每个记录证据的事件恰好一份，按流序，清单与事件里存的一字不差。
    const evidenceEvents = files.flatMap((file) => {
      const commit: StoredCommitJson = JSON.parse(
        readFileSync(path.join(CORPUS_ROOT, demand.name, file), "utf8"),
      );
      return commit.events.filter(
        (event) => event.eventType === "evidence.managed-evidence-recorded",
      );
    });
    deepEqual(
      history.managedEvidence.map((source) => source.sourceEvent.eventId),
      evidenceEvents.map((event) => event.eventId),
    );
    for (const [index, source] of history.managedEvidence.entries()) {
      const data = evidenceEvents[index]?.data as { readonly manifest?: unknown } | undefined;
      deepEqual(source.manifest, data?.manifest);
    }
    deepEqual(
      {
        decisions: history.targetReviewDecisions.length,
        stampedDecisions: history.targetReviewDecisions.filter((source) => source.writer !== null)
          .length,
        escalations: history.escalations.length,
        answers: history.decisionRecords.length,
        evidence: history.managedEvidence.length,
      },
      demand.sources,
    );
  });
}
