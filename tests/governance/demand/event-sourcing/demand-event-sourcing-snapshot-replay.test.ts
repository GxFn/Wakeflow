import { deepEqual, equal } from "node:assert/strict";
import { chmodSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";

import { RootedDirectory } from "../../../../src/foundation/filesystem/rooted-directory.js";
import type { DemandEventSourcingAggregate } from "../../../../src/governance/demand/event-sourcing/demand-event-sourcing-aggregate.js";
import { DemandEventSourcingRepository } from "../../../../src/governance/demand/event-sourcing/demand-event-sourcing-repository.js";
import {
  createDemandEventSourcingSnapshot,
  parseDemandEventSourcingSnapshotDocument,
  renderDemandEventSourcingSnapshot,
  restoreDemandEventSourcingSnapshot,
} from "../../../../src/governance/demand/event-sourcing/demand-event-sourcing-snapshot.js";
import {
  applyDemandEventStreamCommit,
  type DemandEventStreamCommit,
  parseDemandEventStreamCommitDocument,
} from "../../../../src/governance/demand/event-sourcing/demand-event-stream-commit.js";
import { useDisposableDurability } from "../../../support/disposable-durability.js";
import { disposableRoot } from "../../../support/temp-root.js";

useDisposableDurability();

/**
 * 级别 1（组件，一次性根）："快照加尾部等于完整重放"（1.4.12 T0a，调研 s8 #7）。不用生成库：在同目录 golden 语料的
 * 每一段真实历史上穷举每个切点 k——提交 k 之后的聚合做成快照、渲染、解析回来，在提交 k 上恢复：恢复出的与
 * 完整重放在 k 的聚合逐成员相同，从它应用提交 k+1 得到完整重放在 k+1 的聚合。归纳起来任何切点的快照加尾部都
 * 等于完整重放，每个切点只付一次应用（逐点比也看得见后面的提交会盖掉的恢复差错）。整段尾部真的重放一遍在仓库
 * 那一面：每段历史取一个中间切点发布快照，之后 `load` 用上它、只重放尾部，结果与内存里的完整重放相同。golden
 * 回放测试钉住每段历史的最终状态摘要，这里只比两条路是否一致。提交文件的字节往返不另断言：
 * `parseDemandEventStreamCommitDocument` 自己把解析结果再渲染、与原文不同即以 `representation` 拒绝，上面的解析已经是它。
 */

const CORPUS = path.join(
  process.cwd(),
  "tests",
  "governance",
  "demand",
  "event-sourcing",
  "golden-replay",
);
const STREAMS = readdirSync(CORPUS).filter((name) => /^\d{4}-\d{2}-\d{2}-/u.test(name));

test("golden 语料有五段历史", () => {
  equal(STREAMS.length, 5);
});

for (const stream of STREAMS) {
  test(`快照加尾部等于完整重放，每个切点：${stream}`, async (t) => {
    const files = readdirSync(path.join(CORPUS, stream)).sort();
    const texts = files.map((file) => readFileSync(path.join(CORPUS, stream, file), "utf8"));
    const commits = texts.map(parseDemandEventStreamCommitDocument);
    const aggregates: Readonly<DemandEventSourcingAggregate>[] = [];
    for (const commit of commits) {
      aggregates.push(applyDemandEventStreamCommit(aggregates.at(-1) ?? null, commit));
    }
    const full = aggregates.at(-1);
    for (const [index, aggregate] of aggregates.entries()) {
      const label = `cut after commit ${index + 1} of ${commits.length}`;
      let restored: Readonly<DemandEventSourcingAggregate>;
      try {
        const text = renderDemandEventSourcingSnapshot(
          createDemandEventSourcingSnapshot(aggregate),
        );
        const snapshot = parseDemandEventSourcingSnapshotDocument(text);
        restored = restoreDemandEventSourcingSnapshot(
          snapshot,
          commits[index] as DemandEventStreamCommit,
        );
      } catch (error: unknown) {
        throw new Error(`${label}: the snapshot did not restore`, { cause: error });
      }
      // 恢复出的就是完整重放在这一点的聚合，从它应用下一条提交得到完整重放的下一点：两步合起来对每个切点
      // 归纳出"快照加尾部等于完整重放"，每个切点只付一次应用（逐点比，后面的提交盖不住恢复时错了的成员）。
      deepEqual(restored, aggregate, label);
      const next = commits[index + 1];
      if (next !== undefined)
        deepEqual(applyDemandEventStreamCommit(restored, next), aggregates[index + 1], label);
    }

    // 仓库：语料按 0700 / 0600 物化，在中间切点发布快照。
    const root = disposableRoot(t, "wakeflow-snapshot-replay-");
    for (const folder of ["event-sourcing", "event-sourcing/commits", "event-sourcing/snapshots"]) {
      mkdirSync(path.join(root, folder), { mode: 0o700 });
      chmodSync(path.join(root, folder), 0o700);
    }
    for (const [index, file] of files.entries()) {
      const target = path.join(
        root,
        "event-sourcing",
        "commits",
        file.replace(/\.commit$/u, ".json"),
      );
      writeFileSync(target, texts[index] as string, { mode: 0o600 });
    }
    const directory = await RootedDirectory.open(root);
    t.after(() => directory.close());
    const repository = new DemandEventSourcingRepository(directory);
    const cut = Math.ceil(commits.length / 2);
    await repository.publishSnapshot(aggregates[cut - 1] as DemandEventSourcingAggregate);
    const loaded = await repository.load();
    deepEqual(
      [loaded?.snapshotStatus, loaded?.snapshotCommitSequence, loaded?.replayedCommitCount],
      ["used", cut, commits.length - cut],
    );
    deepEqual(loaded?.aggregate, full);
  });
}
