/**
 * 第 4 级（tooling）：整门只在 `.nvmrc` 钉住的 Node 上跑（open-items D14，gate-log §13.320）。
 * `tooling/verification/node-pin.ts` 的比对与显式开关用一次性目录里的 `.nvmrc` 测；
 * `tooling/sandbox-gate.mjs` 不经编译、自己实现同一条规则，用真实子进程在一次性 Git 检出里证明两件事：
 * 版本不同时在建任何检出之前就停，带开关时越过这一步。没有墙钟等待，留在常规道。
 * `wf verify gate` 一侧的拒绝在 `verify.test.ts`。
 */
import { deepEqual, equal, match, throws } from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import {
  ALLOW_UNPINNED_NODE_VARIABLE,
  inspectNodePin,
  NodePinError,
  requirePinnedNode,
} from "../../../tooling/verification/node-pin.js";
import { runGit } from "../../support/git-fixture.js";
import { disposableRoot } from "../../support/temp-root.js";
import { writeTextFile } from "../../support/write-tree.js";

const SANDBOX_GATE = fileURLToPath(
  new URL("../../../../tooling/sandbox-gate.mjs", import.meta.url),
);
const RUNNING = process.versions.node;
/** 一个不会是任何运行时的版本。 */
const OTHER = "0.0.1";

test("比对：没有 .nvmrc 不比，写着正在运行的版本（带不带 v、带不带换行）是一致，别的版本是不一致", (t) => {
  const root = disposableRoot(t, "wakeflow-node-pin-");
  deepEqual(inspectNodePin(root), { running: RUNNING, pinned: null, matches: null });
  for (const text of [RUNNING, `${RUNNING}\n`, `v${RUNNING}\n`]) {
    writeTextFile(root, ".nvmrc", text);
    deepEqual(inspectNodePin(root), { running: RUNNING, pinned: RUNNING, matches: true });
  }
  writeTextFile(root, ".nvmrc", `${OTHER}\n`);
  deepEqual(inspectNodePin(root), { running: RUNNING, pinned: OTHER, matches: false });
});

test("整门的入口：版本不同即拒绝并说出两个版本与开关；只有开关恰为 1 才放行；一致或没有 .nvmrc 时不问开关", (t) => {
  const root = disposableRoot(t, "wakeflow-node-pin-");
  equal(requirePinnedNode(root, {}).matches, null);
  writeTextFile(root, ".nvmrc", `${OTHER}\n`);
  for (const env of [{}, { [ALLOW_UNPINNED_NODE_VARIABLE]: "true" }]) {
    throws(
      () => requirePinnedNode(root, env),
      (error: unknown) => {
        if (!(error instanceof NodePinError)) return false;
        equal(error.code, "node-not-pinned-version");
        equal(error.message.includes(`(${OTHER})`), true);
        equal(error.message.includes(`this is ${RUNNING}`), true);
        equal(error.message.includes(`${ALLOW_UNPINNED_NODE_VARIABLE}=1`), true);
        return true;
      },
    );
  }
  equal(requirePinnedNode(root, { [ALLOW_UNPINNED_NODE_VARIABLE]: "1" }).matches, false);
  writeTextFile(root, ".nvmrc", `${RUNNING}\n`);
  equal(requirePinnedNode(root, {}).matches, true);
});

test("沙箱门：提交里的 .nvmrc 与正在运行的 Node 不同时在建检出之前就停（退出码 2），带开关时越过这一步", (t) => {
  // 沙箱建在检出的旁边，所以检出放在一次性根的子目录里。
  const parent = disposableRoot(t, "wakeflow-sandbox-gate-");
  const tree = path.join(parent, "tree");
  mkdirSync(tree);
  runGit(tree, "init", "--quiet");
  writeTextFile(tree, ".nvmrc", `${OTHER}\n`);
  runGit(tree, "add", ".");
  runGit(tree, "commit", "-qm", "fixture");
  const commit = runGit(tree, "rev-parse", "--short=12", "HEAD");
  const gate = (allow: boolean) => {
    const env = { ...process.env };
    delete env[ALLOW_UNPINNED_NODE_VARIABLE];
    if (allow) env[ALLOW_UNPINNED_NODE_VARIABLE] = "1";
    return spawnSync(process.execPath, [SANDBOX_GATE], { cwd: tree, env, encoding: "utf8" });
  };

  const refused = gate(false);
  equal(refused.status, 2);
  equal(refused.stdout, "");
  match(refused.stderr, new RegExp(`pins \\(${OTHER.replaceAll(".", "\\.")}\\); this is `, "u"));
  equal(refused.stderr.includes(`this is ${RUNNING}.`), true);
  equal(refused.stderr.includes(`${ALLOW_UNPINNED_NODE_VARIABLE}=1`), true);
  // 什么都没有建：旁边没有沙箱，这里没有 .build，Git 只认得这一个检出。
  deepEqual(readdirSync(parent), ["tree"]);
  equal(existsSync(path.join(tree, ".build")), false);
  equal(runGit(tree, "worktree", "list", "--porcelain").match(/^worktree /gmu)?.length, 1);

  // 带开关：越过版本比对，停在后面那一步（同名沙箱已存在），仍然什么都没有建。
  mkdirSync(path.join(parent, `gate-${commit}`));
  const allowed = gate(true);
  equal(allowed.status, 1);
  match(allowed.stderr, /running on Node .*\(WAKEFLOW_ALLOW_UNPINNED_NODE=1\)/u);
  match(allowed.stderr, /already exists/u);
  equal(runGit(tree, "worktree", "list", "--porcelain").match(/^worktree /gmu)?.length, 1);
});
