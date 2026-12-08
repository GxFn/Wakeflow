/**
 * 级别 4（维护者工具）：`wf metrics demands` 与 `wf metrics next` 的接线——参数不对即拒绝，`--candidate` 指向的
 * 目录不是一份与清单相符的制品时不加载任何运行时模块就失败。不起子进程；读真归档的那一半在
 * `archive-metrics.load.test.ts`。
 */
import { rejects } from "node:assert/strict";
import { mkdirSync, mkdtempSync, realpathSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { runToolingCli } from "../../../tooling/cli.js";

test("demands and next refuse invalid arguments and an artifact that does not match its manifest", async (t) => {
  const base = realpathSync(mkdtempSync(path.join(os.tmpdir(), "wakeflow-archive-metrics-")));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const ledger = path.join(base, "ledger");
  mkdirSync(ledger);
  for (const args of [
    ["metrics", "demands"],
    ["metrics", "next"],
    ["metrics", "demands", "--ledger", ledger, "--root", base],
    ["metrics", "next", "--ledger", ledger, "--dir", base],
    ["metrics", "demands", "--ledger", ledger, "--json", "yes"],
    ["metrics", "next", "--ledger"],
    ["metrics", "next", "--ledger", ledger, "--since", "yesterday"],
    ["metrics", "demands", "--ledger", ledger, "--since", "2026-12-07T00:00:00Z"],
  ]) {
    await rejects(runToolingCli(args, process.cwd()), /Invalid command/u, args.join(" "));
  }
  const notAnArtifact = {
    name: "PluginArtifactCheckError",
    code: "wakeflow-artifact-check-missing",
  };
  await rejects(
    runToolingCli(["metrics", "demands", "--ledger", ledger, "--candidate", base], process.cwd()),
    notAnArtifact,
  );
  await rejects(
    runToolingCli(["metrics", "next", "--ledger", ledger, "--candidate", base], process.cwd()),
    notAnArtifact,
  );
});
