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
 * lab 的宿主 × 业务场景矩阵（§13.169 批次 5，open-items D9）。矩阵正文在这里，`workflow-matrix.manual.ts`
 * 在制品冒烟里注册 dual-product 与 worktree 的实验。门里原来各宿主注册 `single-product` 的两个文件与 lab
 * 自己的两个行为测试在 1.4.2 的验证瘦身里删掉了（open-items D13）：`single-product` 不再有地方跑。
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
 * 门里每宿主只跑 `single-product`（制品 + stdio + 合成 hook 这条路一定要有人走）；`dual-product` 与
 * `worktree` 四个实验由 `workflow-matrix.manual.ts` 在 `npm run smoke:artifacts` 里跑（§13.206 D2）。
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
      equal(receipt.business.independentTest, scenario !== "single-product");
      equal(receipt.business.nativeHostAcceptance, "unverified");
      equal(receipt.business.hostObservations, "synthetic-generated-hooks");
      ok(receipt.business.acts.includes("archive-recovery-idempotent"));
      const archiveRoot = path.join(root, "ledger", receipt.business.archive.archiveRef);
      ok(existsSync(path.join(archiveRoot, "manifest.json")));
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
      // 并且把这些调用与归档对到同一个 Demand 上。
      const usage = measureUsage({
        workspace: path.join(root, "Workspace"),
        since: null,
        until: null,
        timeline: null,
        scoreboard: null,
      });
      ok(usage.sources.calls > 0);
      deepEqual([usage.sources.unreadableLines, usage.sources.dropped], [0, 0]);
      deepEqual(Object.keys(usage.sources.hosts), [host]);
      equal(Object.keys(usage.sources.versions).includes("unknown"), false);
      deepEqual(
        usage.perDemand.map((row) => row.state),
        ["archived completed"],
      );
      // 封存之后再跑只读 readiness（`lab run --id`）：它的五次调用各让用量的月文件长一行，除此之外整棵树
      // 不变，所以 readiness 通过，之后的 inspect 与清理照常，用量目录连同月文件一起删掉。
      equal(inspectLab(repository, receipt.id).status, "passed");
      const readiness = await runLab(repository, receipt.id);
      equal(readiness.status, "passed", JSON.stringify(readiness));
      const afterReadiness = measureUsage({
        workspace: path.join(root, "Workspace"),
        since: null,
        until: null,
        timeline: null,
        scoreboard: null,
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
