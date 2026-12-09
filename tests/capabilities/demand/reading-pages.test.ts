import { deepEqual, equal, notEqual, ok } from "node:assert/strict";
import { existsSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";

import { CANCEL_DEMAND_TOOL, COMPLETE_DEMAND_TOOL } from "../../../src/capabilities/demand/tool.js";
import { STATUS_TOOL } from "../../../src/capabilities/observation/tool.js";
import { computeDurableAtomicFileStageTargetDigest } from "../../../src/foundation/filesystem/durable-atomic-file-stage-address.js";
import { filesystemMutation } from "../../../src/foundation/filesystem/filesystem-mutation.js";
import { RootedDirectory } from "../../../src/foundation/filesystem/rooted-directory.js";
import { refreshLedgerReadingPagesAfterMaintenance } from "../../../src/application/observation/active-projection-refresh.js";
import { refreshRequirementBoardIndex } from "../../../src/governance/ledger/requirement-board.js";
import { refreshLedgerReadingPages } from "../../../src/governance/observation/ledger-reading-pages.js";
import {
  demandLifecycleJournalRef,
  REQUIREMENT_BOARD_INDEX_REF,
} from "../../../src/kernel/layout.js";
import {
  cleanupAcceptedDemandCompletionWorkspaceFixture,
  createAcceptedDemandCompletionWorkspaceFixture,
} from "../../governance/lifecycle/demand-completion-service.fixture.js";
import { useDisposableDurability } from "../../support/disposable-durability.js";
import { CODEX_TEST_HOST_RUNTIME } from "../../support/host-runtimes.js";

useDisposableDurability();

/**
 * 2 级（能力）：账本里的人读页面（open-items I22，1.4 第 3 段；1.4.8 第 3 版）在一个真实归档上的读写。完成
 * 一个 Demand 之后，归档修订目录的旁边多出它的一页、账本根上多出历史索引（0644，可进版本库）；页面的内容
 * 来自封存的归档（十段，验收条目的原文来自账本里核对过的需求正文）；旁边的页面不干扰归档的定位；刷新是幂等的；
 * 页面被删、语言被换、渲染器版本变了都由下一次刷新补上；渲染上限用完时那一行不给链接；维护之后的那一步从
 * 工作区根自己找到账本与语言。收尾里一页派生页面刷新出错，事务照样做完，那一页由下一次刷新补上（1.4.12 E2a，
 * L10 D2）。
 */

async function complete(root: string, demandId: string): Promise<void> {
  const request = { root, demandId, mode: "preview" as const };
  const preview = await COMPLETE_DEMAND_TOOL.run(CODEX_TEST_HOST_RUNTIME, request, {
    durability: "none",
  });
  if (preview.kind !== "WakeflowDemandCompletionPreview") throw new Error("Expected a preview.");
  equal(preview.status, "ready");
  const completed = await COMPLETE_DEMAND_TOOL.run(
    CODEX_TEST_HOST_RUNTIME,
    { ...request, mode: "apply", planDigest: preview.planDigest },
    { durability: "none" },
  );
  if (completed.kind !== "WakeflowDemandCompletionMutation") throw new Error("Expected apply.");
  equal(completed.disposition, "completed");
}

test("完成之后账本里有这个 Demand 的一页与历史索引；内容来自归档；刷新幂等并自愈", {
  timeout: 120_000,
}, async () => {
  const fixture = await createAcceptedDemandCompletionWorkspaceFixture({ coverAllCriteria: true });
  try {
    const { demandId } = fixture;
    await complete(fixture.workspacePath, demandId);

    const ledgerPath = path.join(fixture.fixtureRoot, "wakeflow-ledger");
    const demandArchives = path.join(ledgerPath, "archives", demandId);
    const names = readdirSync(demandArchives).sort();
    const revision = names.find((name) => /^[0-9]{10}$/u.test(name));
    if (revision === undefined) throw new Error("Expected one sealed archive.");
    // 页面在修订目录的旁边，不在里面：封存的归档包没有多出文件。
    deepEqual(names, [revision, `${revision}.md`]);
    deepEqual(readdirSync(path.join(demandArchives, revision)).sort(), [
      "manifest.json",
      "payload",
      "verify-report.json",
    ]);
    const pagePath = path.join(demandArchives, `${revision}.md`);
    const historyPath = path.join(ledgerPath, "history.md");
    equal(statSync(pagePath).mode & 0o777, 0o644);
    equal(statSync(historyPath).mode & 0o777, 0o644);

    const page = readFileSync(pagePath, "utf8");
    const manifest = JSON.parse(
      readFileSync(path.join(demandArchives, revision, "manifest.json"), "utf8"),
    ) as { readonly manifestDigest: string; readonly archivedAt: string };
    const marker = `<!-- wakeflow:demand-archive-page:v4:en:${manifest.manifestDigest} -->`;
    ok(page.includes(marker), page);
    ok(page.includes(`- Demand: \`${demandId}\``));
    ok(page.includes(`- Outcome: completed · archived ${manifest.archivedAt}`));
    const headings = [
      "## What you need to look at",
      "## What was asked",
      "## Acceptance criteria",
      "## Questions put to you",
      "## What changed",
      "## What was verified",
      "## Instructions outside the task package",
      "## Timeline",
      "## What remains",
      "## Measures",
    ].map((heading) => page.indexOf(`\n${heading}\n`));
    ok(
      headings.every(
        (position, index) => position !== -1 && position > (headings[index - 1] ?? -1),
      ),
      page,
    );
    // 目标、它的逐条结论（记录版本 2）与 Controller 的接受决定都从归档里读出来了；验收条目表的原文来自
    // 账本里核对过的需求正文，结论与依据来自判断函数。
    ok(page.includes("### Target 1 · implementation"), page);
    ok(
      page.includes(
        "| Anchor | Claim | Target's result | Observed | Conclusion | Basis | Bound evidence |",
      ),
      page,
    );
    ok(/\n1\. \*\*accept\*\* · /u.test(page), page);
    ok(/\n\| `ac-1` \| [^(|][^|]* \| met \| /u.test(page), page);
    equal(page.includes("(requirement text not read)"), false, page);
    ok(/\n- [0-9TZ:.-]+ · planned\n/u.test(page), page);
    ok(/Recorded steps: [1-9][0-9]* event commits, 1 of them result imports/u.test(page), page);
    ok(/bytes over 1 target, /u.test(page), page);
    // 页面进账本：不带本机路径，也不带任何会话标识。
    equal(page.includes(fixture.fixtureRoot), false);
    equal(/local_[0-9a-f]{8}-/u.test(page), false);

    const history = readFileSync(historyPath, "utf8");
    ok(history.includes("<!-- wakeflow:ledger-history:v1:en -->"));
    ok(
      history.includes(`| completed | [\`${demandId}\`](archives/${demandId}/${revision}.md) |`),
      history,
    );

    // 旁边多了一个文件，归档照样找得到：status 仍读回这份归档。
    const status = await STATUS_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
      root: fixture.workspacePath,
      demandId,
    });
    equal(status.archive?.outcome, "completed");

    const ledgerRoot = await RootedDirectory.open(ledgerPath);
    // 原子写入换节点：节点与修改时刻都没变，就是没有重写。
    const nodeOf = (file: string) => {
      const stats = statSync(file, { bigint: true });
      return `${stats.ino}:${stats.mtimeNs}`;
    };
    try {
      // 幂等：标记没变就不重读归档，字节相同就不重写。
      const pageNode = nodeOf(pagePath);
      const historyNode = nodeOf(historyPath);
      await refreshLedgerReadingPages(ledgerRoot, { language: "en" });
      equal(nodeOf(pagePath), pageNode);
      equal(nodeOf(historyPath), historyNode);
      // 页面被删：下一次刷新补上，字节与之前相同；索引没变，不重写。
      rmSync(pagePath);
      await refreshLedgerReadingPages(ledgerRoot, { language: "en" });
      equal(readFileSync(pagePath, "utf8"), page);
      equal(nodeOf(historyPath), historyNode);
      // 渲染器换了版本（1.4.8：2 → 3；1.4.12 E1：3 → 4）：页面上的标记是旧版本的，这一页算过期——这一轮的上限
      // 用完时索引那一行暂时没有链接，下一次刷新按新版式重排这一页，链接回来。
      writeFileSync(pagePath, page.replace(marker, marker.replace(":v4:", ":v3:")));
      await refreshLedgerReadingPages(ledgerRoot, { language: "en", renderLimit: 0 });
      ok(readFileSync(historyPath, "utf8").includes(`| completed | \`${demandId}\` |`));
      await refreshLedgerReadingPages(ledgerRoot, { language: "en" });
      equal(readFileSync(pagePath, "utf8"), page);
      equal(readFileSync(historyPath, "utf8"), history);
      // 工作区换了语言：页面与索引都按新语言重写。
      await refreshLedgerReadingPages(ledgerRoot, { language: "zh-Hans" });
      ok(readFileSync(pagePath, "utf8").includes("## 要求了什么"));
      ok(readFileSync(historyPath, "utf8").includes("# Wakeflow Demand 历史"));
      // 这一轮的渲染上限用完：页面留给下一轮，索引里那一行不给链接。
      rmSync(pagePath);
      await refreshLedgerReadingPages(ledgerRoot, { language: "zh-Hans", renderLimit: 0 });
      equal(statSync(pagePath, { throwIfNoEntry: false }), undefined);
      ok(readFileSync(historyPath, "utf8").includes(`| completed | \`${demandId}\` |`));
    } finally {
      await ledgerRoot.close();
    }

    // 维护之后的那一步：从工作区根找到账本与配置的语言，把缺的页面与索引补齐。
    rmSync(historyPath);
    await refreshLedgerReadingPagesAfterMaintenance(fixture.workspaceRoot, undefined);
    equal(readFileSync(pagePath, "utf8"), page);
    equal(readFileSync(historyPath, "utf8"), history);
  } finally {
    await cleanupAcceptedDemandCompletionWorkspaceFixture(fixture);
  }
});

test("收尾里看板索引的刷新出错：取消照样做完、日志删掉，索引留着不是当前的，下一次刷新补上（L10 D2）", async (t) => {
  const fixture = await createAcceptedDemandCompletionWorkspaceFixture();
  t.after(() => cleanupAcceptedDemandCompletionWorkspaceFixture(fixture));
  const { demandId } = fixture;
  const root = fixture.workspacePath;
  const indexPath = path.join(root, ...REQUIREMENT_BOARD_INDEX_REF.split("/"));
  const stale = readFileSync(indexPath, "utf8");
  ok(stale.includes(`\`${demandId}\``), stale);
  // 看板索引的写入暂存（名字里带目标的摘要）建不出来，只这一次：看板索引的静默刷新除争用外都上抛。
  const indexStage = computeDurableAtomicFileStageTargetDigest(REQUIREMENT_BOARD_INDEX_REF).slice(
    "sha256:".length,
  );
  const openExclusive = filesystemMutation.openExclusive;
  let failures = 0;
  t.mock.method(
    filesystemMutation,
    "openExclusive",
    async (target: string, flags: number, mode: number) => {
      if (failures === 0 && path.basename(target).includes(indexStage)) {
        failures += 1;
        throw new TypeError("injected board index failure");
      }
      return openExclusive.call(filesystemMutation, target, flags, mode);
    },
  );
  const request = { root, demandId, reason: "No longer wanted." } as const;
  const preview = await CANCEL_DEMAND_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
    ...request,
    mode: "preview",
  });
  if (preview.kind !== "WakeflowDemandCancellationPreview" || preview.planDigest === null)
    throw new Error("Expected a ready cancellation.");
  const cancelled = await CANCEL_DEMAND_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
    ...request,
    mode: "apply",
    planDigest: preview.planDigest,
  });
  equal(
    cancelled.kind === "WakeflowDemandCancellationMutation" && cancelled.disposition,
    "cancelled",
  );
  equal(failures, 1);
  // 事务做完了：日志删掉，没有要 recover 的。索引还是取消之前的那一份。
  equal(existsSync(path.join(root, ...demandLifecycleJournalRef(demandId).split("/"))), false);
  equal(readFileSync(indexPath, "utf8"), stale);
  const workspace = await RootedDirectory.open(root);
  try {
    await refreshRequirementBoardIndex(workspace);
  } finally {
    await workspace.close();
  }
  const rendered = readFileSync(indexPath, "utf8");
  notEqual(rendered, stale);
  equal(rendered.includes(`\`${demandId}\``), false, rendered);
});
