import { equal } from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, realpathSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { type TestContext, test } from "node:test";

import { worktreeDisposalGuidance } from "../../../src/governance/pod/worktree-disposal.js";
import { GIT_FIXTURE_ENVIRONMENT, runGit } from "../../support/git-fixture.js";

/**
 * 级别 4（维护者工具，在一次性目录里起 git 和 `sh`）：status 给关闭中的
 * pod 印的检出处置命令真的照原样跑一遍（1.4.12 批 E3d，L11 G6）。命令从工作区根执行（工作区根自己也是一个仓库，
 * 与真实工作区一样），路径带空格与单引号，走 POSIX 单引号引用；不加锁的形式、加锁的形式，以及登记时加锁而锁随后
 * 已被放掉的检出（解锁失败、删照做，所以用 `;`）。每种都要 git 删掉检出、`worktree list` 不再列它。命令与宿主无关：
 * 两个宿主的 `suggested` 是同一条，只有备选那句随宿主。
 */

function disposableRepositories(t: TestContext) {
  const base = realpathSync(mkdtempSync(path.join(os.tmpdir(), "wakeflow-disposal-")));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const workspace = path.join(base, "Workspace");
  const product = path.join(base, "ProductA");
  mkdirSync(workspace);
  mkdirSync(product);
  runGit(workspace, "init", "--quiet");
  runGit(product, "init", "--quiet", "--initial-branch=main");
  runGit(product, "commit", "--quiet", "--allow-empty", "-m", "init");
  return { workspace, product };
}

/** 照 status 印的原样在工作区根上跑：`sh -c`，与 Agent 在终端里跑它一样。 */
function runPrinted(cwd: string, command: string) {
  return spawnSync("sh", ["-c", command], {
    cwd,
    encoding: "utf8",
    env: { ...process.env, ...GIT_FIXTURE_ENVIRONMENT },
  });
}

for (const [name, lockedAtRegistration, lockedNow] of [
  ["不加锁的检出", false, false],
  ["登记时加锁、锁还在的检出", true, true],
  ["登记时加锁、锁已放掉的检出", true, false],
] as const) {
  test(`处置命令照原样跑：${name}被删掉，worktree list 不再列它`, (t) => {
    const { workspace, product } = disposableRepositories(t);
    const checkout = path.join(workspace, ".wakeflow-test-worktrees", "wt it's here");
    runGit(product, "worktree", "add", "--quiet", checkout, "-b", "wakeflow-feature-x");
    if (lockedNow) runGit(product, "worktree", "lock", checkout);
    const relative = path.relative(workspace, checkout);
    const { suggested } = worktreeDisposalGuidance("git-worktree", relative, lockedAtRegistration);
    equal(
      worktreeDisposalGuidance("claude-worktree-flag", relative, lockedAtRegistration).suggested,
      suggested,
    );
    const result = runPrinted(workspace, suggested);
    equal(result.status, 0, `${suggested}\n${result.stderr}`);
    equal(existsSync(checkout), false, suggested);
    equal(runGit(product, "worktree", "list", "--porcelain").includes(checkout), false);
  });
}
