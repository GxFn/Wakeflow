/**
 * 1 级组件测试：`src/governance/observation/ledger-reading-pages.ts` 在一次性账本根上的写竞争（1.4.5 L24）。
 *
 * 账本里的人读页面是投影：写的那一刻目标被别人先写了，刷新就重来一轮，几次之后仍输才报失败。认出"输了
 * 一次写竞争"的是 `isWriteRace`；L24 把 `failIo` 的公开原因改成出口的标签之前，它按拼出来的字符串认，
 * 所以这里先钉住两件事：输一次，刷新重来并写成；每次都输，刷新恰好试三轮，然后以写失败结束，内层原因
 * 是基础层的 `expectation-changed`。竞争用 `filesystemMutation.openExclusive` 上的钩子造：写者建暂存的
 * 那一刻，把历史索引换成另一个节点（别处的临时文件改名过来），替换的完整比对因此对不上。
 */
import { equal, rejects } from "node:assert/strict";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import { type TestContext, test } from "node:test";

import { filesystemMutation } from "../../../src/foundation/filesystem/filesystem-mutation.js";
import { RootedDirectory } from "../../../src/foundation/filesystem/rooted-directory.js";
import {
  refreshLedgerReadingPages,
  refreshLedgerReadingPagesQuietly,
} from "../../../src/governance/observation/ledger-reading-pages.js";
import { WakeflowError } from "../../../src/kernel/error.js";
import { useDisposableDurability } from "../../support/disposable-durability.js";

useDisposableDurability();

const STALE_HISTORY = "stale history\n";

async function fixture(t: TestContext) {
  const base = realpathSync(mkdtempSync(path.join(os.tmpdir(), "wakeflow-reading-pages-")));
  const ledger = path.join(base, "ledger");
  mkdirSync(ledger, { mode: 0o700 });
  const historyPath = path.join(ledger, "history.md");
  writeFileSync(historyPath, STALE_HISTORY, { mode: 0o644 });
  const root = await RootedDirectory.open(ledger);
  t.after(async () => {
    await root.close();
    rmSync(base, { recursive: true, force: true });
  });
  return { base, ledger, historyPath, root };
}

/** 账本根里每建一个写入暂存就把历史索引换成另一个节点；`every` 为假时只换第一次。返回换过的次数。 */
function churnHistoryWhenStaged(
  t: TestContext,
  f: Awaited<ReturnType<typeof fixture>>,
  every: boolean,
): () => number {
  const openExclusive = filesystemMutation.openExclusive;
  let churns = 0;
  t.mock.method(
    filesystemMutation,
    "openExclusive",
    async (target: string, flags: number, mode: number) => {
      if (path.dirname(target) === f.ledger && (every || churns === 0)) {
        churns += 1;
        const elsewhere = path.join(f.base, `history-churn-${churns}.md`);
        writeFileSync(elsewhere, `churn ${churns}\n`, { mode: 0o644 });
        renameSync(elsewhere, f.historyPath);
      }
      return openExclusive.call(filesystemMutation, target, flags, mode);
    },
  );
  return () => churns;
}

test("历史索引的写输给一次别处的写入：刷新重来一轮并写成，索引是这一轮的渲染（L24 先钉住的竞争）", async (t) => {
  const f = await fixture(t);
  const churns = churnHistoryWhenStaged(t, f, false);
  await refreshLedgerReadingPages(f.root, { language: "en" });
  equal(churns(), 1);
  const history = readFileSync(f.historyPath, "utf8");
  equal(history.includes("<!-- wakeflow:ledger-history:v1:en -->"), true, history);
});

test("每次都输：刷新恰好试三轮，以写失败结束，内层原因是 expectation-changed；静默刷新吞掉它", async (t) => {
  const f = await fixture(t);
  const churns = churnHistoryWhenStaged(t, f, true);
  await rejects(refreshLedgerReadingPages(f.root, { language: "en" }), (error: unknown) => {
    if (!(error instanceof WakeflowError)) return false;
    equal(error.code, "io-failure");
    equal(error.reason, "reading-page-write");
    equal(error.retryable, false);
    equal(error.toPublicDetails().causeReason, "expectation-changed");
    return true;
  });
  equal(churns(), 3);
  await refreshLedgerReadingPagesQuietly(f.root, { language: "en" });
  equal(churns(), 6);
});
