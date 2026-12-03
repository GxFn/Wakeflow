import { deepEqual, equal, ok, rejects } from "node:assert/strict";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import { type TestContext, test } from "node:test";
import { runToolingCli } from "../../../tooling/cli.js";
import { disposeLab, inspectLab, runLab } from "../../../tooling/lab/lab.js";
import {
  BUSINESS_SCENARIOS,
  type BusinessScenario,
} from "../../../tooling/lab/workflow-context.js";
import { measureUsage } from "../../../tooling/metrics/usage-metrics.js";
import { loadSensitive } from "../../support/load-sensitive.js";

/**
 * 级别 4（维护者工具，真实子进程与已构建制品，带 `loadSensitive` 标签）：lab 的宿主 × 业务场景矩阵（§13.169
 * 批次 5，open-items D9）。矩阵正文在这里，`workflow-matrix.manual.ts` 在制品冒烟里注册 dual-product、worktree
 * 与 judgment 的实验。门里原来各宿主注册 `single-product` 的两个文件与 lab 自己的两个行为测试在 1.4.2 的验证
 * 瘦身里删掉了（open-items D13）：`single-product` 不再有地方跑。
 */

export function fixture(t: TestContext) {
  const base = realpathSync(mkdtempSync(path.join(os.tmpdir(), "wakeflow-workflow-lab-")));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const repository = path.join(base, "Reports");
  mkdirSync(repository);
  return {
    base,
    repository,
    root: path.join(base, "Lab"),
    candidate: path.join(process.cwd(), "plugins/codex-wakeflow"),
  };
}

/**
 * `judgment` 场景（1.4.8）的回执：场景自己已经逐字核对了两次接受的 `acceptance`、完成与恢复的 `attention`、
 * 归档页的五节与进度页上搁置的问题（任何一处对不上，实验就以 `lab-judgment-…` 失败）；这里核对回执带回来的
 * 形状：接受与完成各说了几行、记下几个回答，以及导入与会话观察这两件实验没法替 Wakeflow 决定的事。
 */
function assertJudgmentReceipt(business: {
  readonly acts: readonly string[];
  readonly archive: { readonly attention: Record<string, unknown> };
  readonly judgment: {
    readonly acceptance: {
      readonly alpha: { readonly attention: { readonly lines: readonly string[] } };
      readonly beta: { readonly attention: { readonly lines: readonly string[] } };
    };
    readonly reportedCommits: number;
    readonly commitRecordsAtImport: number;
    readonly outsidePrompts: number;
  };
}): void {
  for (const act of [
    "judgment-escalation-answered",
    "judgment-result-parked-for-user-and-listed",
    "judgment-accept-under-delegated-item-with-answer",
    "judgment-unchecked-accept-leaves-five-lines",
    "judgment-completion-lists-the-same-lines",
    "judgment-page-shows-the-record",
  ]) {
    ok(business.acts.includes(act), act);
  }
  const { attention } = business.archive;
  equal(attention.state, "listed");
  equal(attention.summary, "5 things in this Demand's record need your attention:");
  equal(attention.answersRecorded, 2);
  // 五行都属于 Beta 的目标：它第二个规划，就是目标 2。
  const lines = attention.lines as readonly string[];
  deepEqual(
    lines.map((line) => line.slice(0, line.indexOf(":"))),
    ["Target 2, ac-3 (anchor `docs`)", "Target 2", "Target 2", "Target 2", "Target 2"],
  );
  equal(business.judgment.acceptance.alpha.attention.lines.length, 0);
  equal(business.judgment.acceptance.beta.attention.lines.length, 5);
  deepEqual(
    [
      business.judgment.reportedCommits,
      business.judgment.commitRecordsAtImport,
      business.judgment.outsidePrompts,
    ],
    [10, 8, 1],
  );
}

/**
 * 一个宿主上若干场景各一个实验。`workflow-matrix.manual.ts` 在 `npm run smoke:artifacts` 里注册两个宿主的
 * `dual-product` 与 `worktree`（§13.206 D2），`judgment` 只注册 Claude Code 一个宿主（它验的是记录与页面，
 * 不是宿主）。
 */
export function registerWorkflowMatrix(
  host: "codex" | "claude-code",
  scenarios: readonly BusinessScenario[] = BUSINESS_SCENARIOS,
): void {
  for (const scenario of scenarios) {
    test(`fresh ${host} ${scenario} experiment executes products, archives evidence, then seals cleanup ownership`, {
      timeout: 240_000,
    }, async (t) => {
      if (loadSensitive(t, "lab CLI with real product sessions against a built artifact")) return;
      const { repository, root } = fixture(t);
      const result = await runToolingCli(
        [
          "lab",
          "run",
          "--scenario",
          scenario,
          "--dir",
          root,
          "--candidate",
          path.join(process.cwd(), `plugins/${host}-wakeflow`),
        ],
        repository,
      );
      ok("receipt" in result && typeof result.receipt === "string");
      const receipt = JSON.parse(readFileSync(path.join(repository, result.receipt), "utf8"));
      equal(
        result.status,
        "passed",
        JSON.stringify({ reason: receipt.reason, last: receipt.observations.slice(-2) }),
      );
      equal(receipt.business.scenario, scenario);
      equal(receipt.business.implementations, scenario === "single-product" ? 1 : 2);
      const tested = scenario === "dual-product" || scenario === "worktree";
      equal(receipt.business.independentTest, tested);
      equal(receipt.business.nativeHostAcceptance, "unverified");
      equal(receipt.business.hostObservations, "synthetic-generated-hooks");
      ok(receipt.business.acts.includes("archive-recovery-idempotent"));
      ok(receipt.business.acts.includes("archive-page-rendered"));
      const archiveRoot = path.join(root, "ledger", receipt.business.archive.archiveRef);
      ok(existsSync(path.join(archiveRoot, "manifest.json")));
      // 1.4.8：完成的返回说记录里有没有需要使用者看的；场景自己已经对过页面，这里核对回执带回来的数。
      const attention = receipt.business.archive.attention;
      if (scenario === "judgment") assertJudgmentReceipt(receipt.business);
      else {
        deepEqual([attention.state, attention.lines, attention.answersRecorded], ["none", [], 0]);
        ok(receipt.business.acts.includes("archive-needs-no-attention"));
      }
      // 测试步骤：真实环境的 Demand 里每条验收都由带证据的测试步骤成立（页面的验收条目表）。
      equal(receipt.business.acts.includes("criteria-met-by-test-steps"), tested);
      equal(existsSync(path.join(root, "Beta")), scenario !== "single-product");
      if (scenario === "worktree") {
        equal(existsSync(path.join(root, "Worktree-Alpha")), false);
        equal(existsSync(path.join(root, "Worktree-Beta")), false);
        ok(receipt.business.acts.includes("pod-two-stage-close"));
        ok(receipt.business.acts.includes("test-worktree-attachments-verified"));
        equal(existsSync(path.join(root, "Alpha/summarize.mjs")), false);
      } else {
        const observed = JSON.parse(
          readFileSync(path.join(root, "Alpha/verification.json"), "utf8"),
        );
        equal(observed.total, 6);
        equal(observed.count, 3);
      }
      // 用量记录（ADR-0034）：制品里的服务给这次实验的每次调用追加一行。读取方行行读得回来，一条没丢，
      // 并且把这些调用与归档对到同一个 Demand 上；归档经同一份制品的运行时严格读出（1.4.11，登记 D17）。
      const artifact = path.join(process.cwd(), `plugins/${host}-wakeflow`);
      const usage = await measureUsage({
        workspace: path.join(root, "Workspace"),
        since: null,
        until: null,
        timeline: null,
        scoreboard: null,
        artifact,
      });
      ok(usage.sources.calls > 0);
      deepEqual([usage.sources.archives, usage.sources.archivesUnreadable], [1, 0]);
      deepEqual([usage.sources.unreadableLines, usage.sources.dropped], [0, 0]);
      deepEqual(Object.keys(usage.sources.hosts), [host]);
      equal(Object.keys(usage.sources.versions).includes("unknown"), false);
      deepEqual(
        usage.perDemand.map((row) => row.state),
        ["archived completed"],
      );
      // 1.4.8 起多记的成员经真正的制品写下、经读取方数出来：judgment 有一次升级（停下）与一个搁置着等使用者的
      // 问题；每个实验发布一次 requirement 类型的需求、没有续接，所以归档之后查实的缺陷是 0 而不是"没记下"。
      const parks = scenario === "judgment" ? 1 : 0;
      deepEqual(
        [
          usage.waiting.stops.count,
          usage.waiting.questionsParkedForUser,
          usage.waiting.parkedAsBlocked,
        ],
        [parks, { count: parks, unclassified: 0 }, parks],
      );
      deepEqual(usage.quality, {
        completedDemands: 1,
        // T1（D17）起报告写明严格读法读不出的归档数；这一轮的唯一归档读得出。
        archivesNotRead: 0,
        continuations: { applied: 0, verifiedBug: 0, kindNotRecorded: 0 },
        publications: { applied: 1, bug: 0, typeNotRecorded: 0 },
        defectsAfterAcceptance: 0,
      });
      // 封存之后再跑只读 readiness（`lab run --id`）：它的五次调用各让用量的月文件长一行，除此之外整棵树
      // 不变，所以 readiness 通过，之后的 inspect 与清理照常，用量目录连同月文件一起删掉。
      equal(inspectLab(repository, receipt.id).status, "passed");
      const readiness = await runLab(repository, receipt.id);
      equal(readiness.status, "passed", JSON.stringify(readiness));
      const afterReadiness = await measureUsage({
        workspace: path.join(root, "Workspace"),
        since: null,
        until: null,
        timeline: null,
        scoreboard: null,
        artifact,
      });
      equal(afterReadiness.sources.calls, usage.sources.calls + 5);
      deepEqual([afterReadiness.sources.unreadableLines, afterReadiness.sources.dropped], [0, 0]);
      equal(inspectLab(repository, receipt.id).status, "passed");
      const preview = await disposeLab(repository, receipt.id);
      ok("planDigest" in preview);
      writeFileSync(path.join(root, "user-note.txt"), "preserve");
      await rejects(disposeLab(repository, receipt.id, preview.planDigest), /lab-resource-drift/);
      equal(readFileSync(path.join(root, "user-note.txt"), "utf8"), "preserve");
      rmSync(path.join(root, "user-note.txt"));
      equal((await disposeLab(repository, receipt.id, preview.planDigest)).status, "passed");
      equal(existsSync(root), false);
      ok(existsSync(path.join(repository, result.receipt)));
    });
  }
}
