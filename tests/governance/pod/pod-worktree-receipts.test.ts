import { deepEqual, equal, rejects } from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  realpathSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import { type TestContext, test } from "node:test";
import { parseWakeflowDurableIdOfKind } from "../../../src/contracts/identity/wakeflow-durable-id.js";
import {
  RootedDirectory,
  RootedDirectoryError,
} from "../../../src/foundation/filesystem/rooted-directory.js";
import { RootedResourceParentHandle } from "../../../src/foundation/filesystem/rooted-resource-parent-handle.js";
import { parseUtcInstant } from "../../../src/foundation/time/utc-instant.js";
import { WakeflowError } from "../../../src/kernel/error.js";
import { podReceiptRootRef } from "../../../src/kernel/layout.js";
import {
  admitPodWorktreeObservation,
  candidateWorktreePaths,
  createPodWorktreeReceipt,
  findPodWorktreeReceiptByPath,
  listPodReceiptDirectories,
  listPodWorktreeReceipts,
  listPodWorktreeReceiptsAnyHost,
  observeWorktreeCheckout,
  parseGitWorktreePorcelain,
  readPodWorktreeReceipt,
  retirePodReceipts,
  retirePodReceiptsAllHosts,
  retirePodWorktreeReceipt,
  writePodWorktreeReceipt,
} from "../../../src/governance/pod/pod-worktree-receipts.js";
import { countFsyncs } from "../../foundation/filesystem/fsync-count-probe.js";
import { useDisposableDurability } from "../../support/disposable-durability.js";

useDisposableDurability();

/**
 * 1 级（组件）：worktree 回执（§13.91 D4）：porcelain 解析、用 `.git` 指针文件与 admin 目录核对的
 * 准入、0700/0600 回执存储；跨宿主列举按仓库合并、同仓库两宿主都有回执即 receipt-conflict，全部宿主
 * 的回执目录一次清除（open-items W9、W7），退役时没能检查不冒充目录不在（G7 的规则，§13.167）。
 * 宿主由测试代替：真实 `git worktree add` 造出检出。
 */

const POD_ID = parseWakeflowDurableIdOfKind("pod_aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", "pod");
const WINDOW_ID = "window_bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const REPOSITORY_ID = parseWakeflowDurableIdOfKind(
  "repository_cccccccc-cccc-4ccc-8ccc-cccccccccccc",
  "repository",
);
const BINDING_ID = "window_binding_dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const OBSERVED_AT = parseUtcInstant("2026-09-10T10:00:00.000Z");

function git(cwd: string, ...args: readonly string[]): string {
  const result = spawnSync("git", [...args], {
    cwd,
    encoding: "utf8",
    shell: false,
    env: {
      ...process.env,
      GIT_AUTHOR_NAME: "t",
      GIT_AUTHOR_EMAIL: "t@example.invalid",
      GIT_COMMITTER_NAME: "t",
      GIT_COMMITTER_EMAIL: "t@example.invalid",
    },
  });
  if (result.status !== 0) throw new Error(`git ${args.join(" ")} failed: ${result.stderr}`);
  return result.stdout;
}

function gitFixture(t: TestContext) {
  const base = realpathSync(mkdtempSync(path.join(os.tmpdir(), "wakeflow-worktree-receipt-")));
  // 打开在夹具目录里的根要先关、再删目录（先删后关会让清理挂住）。
  const closers: (() => Promise<void>)[] = [];
  t.after(async () => {
    for (const close of closers) await close();
    rmSync(base, { recursive: true, force: true });
  });
  const main = path.join(base, "main");
  mkdirSync(main);
  git(main, "init", "--quiet");
  git(main, "commit", "--quiet", "--allow-empty", "-m", "init");
  const linked = path.join(base, "linked");
  git(main, "worktree", "add", "--quiet", linked, "-b", "feature");
  const detached = path.join(base, "detached");
  git(main, "worktree", "add", "--quiet", "--detach", detached);
  return {
    base,
    closers,
    main,
    linked,
    detached,
    head: git(main, "rev-parse", "HEAD").trim(),
    porcelain: () => git(linked, "worktree", "list", "--porcelain"),
    commonDir: () => git(linked, "rev-parse", "--git-common-dir").trim(),
  };
}

function failsWith(reason: string, check?: string) {
  return (error: unknown) =>
    error instanceof WakeflowError &&
    error.reason === reason &&
    (check === undefined || error.details?.check === check);
}

test("porcelain 解析：主检出、分支检出、detached、bare 与 locked；未知行与相对路径被拒", () => {
  const entries = parseGitWorktreePorcelain(
    [
      "worktree /repo/main",
      "HEAD 67156fa5b20589e53c555919e15ce373ece0c22d",
      "branch refs/heads/main",
      "",
      "worktree /repo/linked",
      "HEAD 67156fa5b20589e53c555919e15ce373ece0c22d",
      "branch refs/heads/feature",
      "locked reason with spaces",
      "",
      "worktree /repo/detached",
      "HEAD 67156fa5b20589e53c555919e15ce373ece0c22d",
      "detached",
      "prunable gitdir file points to non-existent location",
      "",
      "worktree /repo/bare.git",
      "bare",
      "",
    ].join("\n"),
  );
  deepEqual(
    entries.map((entry) => [
      entry.path,
      entry.branch,
      entry.detached,
      entry.locked,
      entry.prunable,
      entry.bare,
    ]),
    [
      ["/repo/main", "main", false, false, false, false],
      ["/repo/linked", "feature", false, true, false, false],
      ["/repo/detached", null, true, false, true, false],
      ["/repo/bare.git", null, false, false, false, true],
    ],
  );
  for (const [text, check] of [
    ["worktree relative/path\nHEAD 67156fa5b20589e53c555919e15ce373ece0c22d\n", "path"],
    ["HEAD 67156fa5b20589e53c555919e15ce373ece0c22d\n", "orphan-line"],
    ["worktree /repo/x\nHEAD zz\n", "head"],
    ["worktree /repo/x\nHEAD 67156fa5b20589e53c555919e15ce373ece0c22d\nfoo bar\n", "unknown-line"],
    ["worktree /repo/x\nbranch refs/heads/x\n", "head-missing"],
  ] as const) {
    let caught: unknown;
    try {
      parseGitWorktreePorcelain(text);
    } catch (error: unknown) {
      caught = error;
    }
    equal(failsWith("worktree-porcelain", check)(caught), true, check);
  }
});

test("准入：会话 cwd 等于一个非主检出且指针互相印证才通过；主检出、错 common dir、篡改指针都被拒", async (t) => {
  const fixture = gitFixture(t);
  const observation = { porcelain: fixture.porcelain(), commonDir: fixture.commonDir() };
  const admitted = await admitPodWorktreeObservation({
    observation,
    executionRoot: fixture.linked,
    repositoryRoot: fixture.main,
  });
  deepEqual(admitted, {
    path: fixture.linked,
    head: fixture.head,
    branch: "feature",
    locked: false,
  });
  const detached = await admitPodWorktreeObservation({
    observation,
    executionRoot: fixture.detached,
    repositoryRoot: fixture.main,
  });
  equal(detached.branch, null);
  equal(detached.head, fixture.head);
  const candidates = await candidateWorktreePaths(observation.porcelain, fixture.main);
  deepEqual([...candidates].sort(), [fixture.detached, fixture.linked].sort());

  await rejects(
    admitPodWorktreeObservation({
      observation,
      executionRoot: fixture.main,
      repositoryRoot: fixture.main,
    }),
    failsWith("worktree-receipt", "main-checkout"),
  );
  await rejects(
    admitPodWorktreeObservation({
      observation: { ...observation, commonDir: path.join(fixture.base, "elsewhere") },
      executionRoot: fixture.linked,
      repositoryRoot: fixture.main,
    }),
    failsWith("worktree-receipt", "common-dir"),
  );
  await rejects(
    admitPodWorktreeObservation({
      observation,
      executionRoot: fixture.base,
      repositoryRoot: fixture.main,
    }),
    failsWith("worktree-receipt", "execution-worktree"),
  );
  await rejects(
    admitPodWorktreeObservation({
      observation: {
        ...observation,
        porcelain: observation.porcelain.replace(
          "branch refs/heads/feature",
          "branch refs/heads/other",
        ),
      },
      executionRoot: fixture.linked,
      repositoryRoot: fixture.main,
    }),
    failsWith("worktree-receipt", "head-mismatch"),
  );
  writeFileSync(path.join(fixture.linked, ".git"), "gitdir: /nowhere/worktrees/linked\n");
  await rejects(
    admitPodWorktreeObservation({
      observation,
      executionRoot: fixture.linked,
      repositoryRoot: fixture.main,
    }),
    failsWith("worktree-receipt", "gitdir-pointer"),
  );
});

test("回执存储：0700 目录 0600 文件，读回一致，换代替换，退休与整目录清除", async (t) => {
  const fixture = gitFixture(t);
  const workspacePath = path.join(fixture.base, "Workspace");
  mkdirSync(path.join(workspacePath, ".wakeflow-local", "runtime", "hosts", "codex"), {
    recursive: true,
  });
  const root = await RootedDirectory.open(workspacePath);
  fixture.closers.push(() => root.close());
  const receipt = createPodWorktreeReceipt({
    hostId: "codex",
    podId: POD_ID,
    windowId: WINDOW_ID,
    repositoryId: REPOSITORY_ID,
    bindingId: BINDING_ID,
    worktree: { path: fixture.linked, head: fixture.head, branch: "feature", locked: false },
    observedAt: OBSERVED_AT,
  });
  equal(receipt.receiptDigest.startsWith("sha256:"), true);
  await writePodWorktreeReceipt(root, receipt);
  const file = path.join(
    workspacePath,
    ".wakeflow-local/runtime/hosts/codex/pods",
    POD_ID,
    "worktrees",
    `${REPOSITORY_ID}.json`,
  );
  equal(statSync(file).mode & 0o777, 0o600);
  equal(statSync(path.dirname(file)).mode & 0o777, 0o700);
  deepEqual(await readPodWorktreeReceipt(root, "codex", POD_ID, REPOSITORY_ID), receipt);
  // 杂项条目（非回执 JSON、非 pod 标识的目录）被跳过，不进入任何列举。
  writeFileSync(path.join(path.dirname(file), "notes.json"), "{}\n");
  mkdirSync(path.join(workspacePath, ".wakeflow-local/runtime/hosts/codex/pods/pod_old"));
  deepEqual(await listPodWorktreeReceipts(root, "codex", POD_ID), [receipt]);
  deepEqual(await listPodWorktreeReceiptsAnyHost(root, POD_ID), [receipt]);
  deepEqual(await listPodReceiptDirectories(root, "codex"), [POD_ID]);
  // 跨宿主合并（W9）：对端宿主对另一仓库的回执并入同一集合（按仓库排序）；同一仓库在两个宿主都有
  // 回执是矛盾事实，显式 receipt-conflict 而不是任取其一；单宿主列举不受影响。
  mkdirSync(path.join(workspacePath, ".wakeflow-local", "runtime", "hosts", "claude-code"), {
    recursive: true,
  });
  const otherRepositoryId = "repository_11111111-1111-4111-8111-111111111111";
  const claudeDraft = (repositoryId: string) => ({
    hostId: "claude-code" as const,
    podId: POD_ID,
    windowId: WINDOW_ID,
    repositoryId,
    bindingId: BINDING_ID,
    worktree: { path: fixture.detached, head: fixture.head, branch: null, locked: false },
    observedAt: OBSERVED_AT,
  });
  const claudeReceipt = createPodWorktreeReceipt(claudeDraft(otherRepositoryId));
  await writePodWorktreeReceipt(root, claudeReceipt);
  deepEqual(await listPodWorktreeReceiptsAnyHost(root, POD_ID), [claudeReceipt, receipt]);
  await writePodWorktreeReceipt(root, createPodWorktreeReceipt(claudeDraft(REPOSITORY_ID)));
  await rejects(
    listPodWorktreeReceiptsAnyHost(root, POD_ID),
    (error: unknown) =>
      error instanceof WakeflowError &&
      error.code === "io-failure" &&
      error.reason === "receipt-conflict" &&
      error.details?.repositoryId === REPOSITORY_ID &&
      error.details?.hostId === "codex" &&
      error.details?.otherHostId === "claude-code",
  );
  deepEqual(await listPodWorktreeReceipts(root, "codex", POD_ID), [receipt]);
  equal(await retirePodWorktreeReceipt(root, "claude-code", POD_ID, REPOSITORY_ID), true);
  deepEqual(await listPodWorktreeReceiptsAnyHost(root, POD_ID), [claudeReceipt, receipt]);
  equal(await observeWorktreeCheckout(receipt), "present");
  // 占用查找（§13.128）：同一检出被另一个 pod 的回执指着即命中；排除自己的 pod；别的路径不命中。
  const otherPod = "pod_ffffffff-ffff-4fff-8fff-ffffffffffff";
  equal(
    (await findPodWorktreeReceiptByPath(root, "codex", fixture.linked, otherPod))?.podId,
    POD_ID,
  );
  equal(await findPodWorktreeReceiptByPath(root, "codex", fixture.linked, POD_ID), null);
  equal(await findPodWorktreeReceiptByPath(root, "codex", fixture.detached, otherPod), null);

  const replaced = createPodWorktreeReceipt({
    hostId: "codex",
    podId: POD_ID,
    windowId: WINDOW_ID,
    repositoryId: REPOSITORY_ID,
    bindingId: "window_binding_eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee",
    worktree: { path: fixture.detached, head: fixture.head, branch: null, locked: true },
    observedAt: OBSERVED_AT,
  });
  await writePodWorktreeReceipt(root, replaced);
  equal((await readPodWorktreeReceipt(root, "codex", POD_ID, REPOSITORY_ID))?.branch, null);
  equal(await retirePodWorktreeReceipt(root, "codex", POD_ID, REPOSITORY_ID), true);
  equal(await retirePodWorktreeReceipt(root, "codex", POD_ID, REPOSITORY_ID), false);
  equal(await readPodWorktreeReceipt(root, "codex", POD_ID, REPOSITORY_ID), null);
  await writePodWorktreeReceipt(root, receipt);
  // 回执目录是权威记录：删除原语总在树消失之后同步它的父目录恰好一次（1.4.1 第 1 段）。
  const podReceiptDirectory = path.dirname(path.dirname(file));
  const originalParentSync = RootedResourceParentHandle.prototype.sync;
  const parentSyncs: string[] = [];
  RootedResourceParentHandle.prototype.sync = async function observedSync() {
    parentSyncs.push(
      `${path.dirname(this.resourceAbsolutePath)} ${
        existsSync(this.resourceAbsolutePath) ? "present" : "absent"
      }`,
    );
    return originalParentSync.call(this);
  };
  try {
    equal(await retirePodReceipts(root, "codex", POD_ID), true);
  } finally {
    RootedResourceParentHandle.prototype.sync = originalParentSync;
  }
  deepEqual(parentSyncs, [`${realpathSync(path.dirname(podReceiptDirectory))} absent`]);
  equal(existsSync(podReceiptDirectory), false);
  equal(await retirePodReceipts(root, "codex", POD_ID), false);
  // 全部宿主的回执目录一次清除（W7）：两个宿主目录都在即 2，再来即 0。
  await writePodWorktreeReceipt(root, receipt);
  equal(await retirePodReceiptsAllHosts(root, POD_ID), 2);
  equal(
    existsSync(path.join(workspacePath, ".wakeflow-local/runtime/hosts/claude-code/pods", POD_ID)),
    false,
  );
  equal(await retirePodReceiptsAllHosts(root, POD_ID), 0);
  git(fixture.main, "worktree", "remove", "--force", fixture.linked);
  equal(await observeWorktreeCheckout(receipt), "absent");
});

test("回执目录退役（fsync 根）：删除恰好一次同步；不在即 false；父目录打不开是 io-failure 而不是 false", {
  concurrency: false,
}, async (t) => {
  const base = realpathSync(mkdtempSync(path.join(os.tmpdir(), "wakeflow-receipt-retire-")));
  const root = await RootedDirectory.open(base, "$root", { durability: "fsync" });
  t.after(async () => {
    await root.close();
    rmSync(base, { recursive: true, force: true });
  });
  const receiptDirectory = path.join(base, podReceiptRootRef("codex", POD_ID));
  const seedReceiptDirectory = () => {
    mkdirSync(path.join(receiptDirectory, "worktrees"), { recursive: true, mode: 0o700 });
    writeFileSync(path.join(receiptDirectory, "worktrees", `${REPOSITORY_ID}.json`), "{}\n");
  };

  seedReceiptDirectory();
  const counted = await countFsyncs(() => retirePodReceipts(root, "codex", POD_ID));
  equal(counted.result, true);
  equal(counted.syncCount, 1);
  equal(counted.directorySyncCount, 1);
  equal(existsSync(receiptDirectory), false);

  const absent = await countFsyncs(() => retirePodReceipts(root, "codex", POD_ID));
  equal(absent.result, false);
  equal(absent.syncCount, 0);

  // 父目录句柄打不开：不冒充"目录不在"，按 io-failure 报出，回执原样留着，pod 关闭不会报已关闭。
  seedReceiptDirectory();
  const open = t.mock.method(RootedResourceParentHandle, "open", async () => {
    throw Object.assign(new Error("injected parent open failure"), { code: "EACCES" });
  });
  await rejects(
    retirePodReceipts(root, "codex", POD_ID),
    (error: unknown) =>
      error instanceof WakeflowError &&
      error.code === "io-failure" &&
      error.reason === "receipt-retire-directory",
  );
  equal(open.mock.callCount(), 1);
  equal(existsSync(path.join(receiptDirectory, "worktrees", `${REPOSITORY_ID}.json`)), true);
});

test("回执目录退役：没能检查（not-found 之外的观察失败）是 io-failure 而不是 false，回执原样留着", async (t) => {
  const base = realpathSync(mkdtempSync(path.join(os.tmpdir(), "wakeflow-receipt-inspect-")));
  const root = await RootedDirectory.open(base, "$root");
  t.after(async () => {
    await root.close();
    rmSync(base, { recursive: true, force: true });
  });
  const receiptFile = path.join(
    base,
    podReceiptRootRef("codex", POD_ID),
    "worktrees",
    `${REPOSITORY_ID}.json`,
  );
  mkdirSync(path.dirname(receiptFile), { recursive: true, mode: 0o700 });
  writeFileSync(receiptFile, "{}\n");
  // 例如 `pods/` 失去搜索权限时 lstat 报 EACCES，根作用域把它归为 inspection-failure。
  const inspections = t.mock.method(
    RootedDirectory.prototype,
    "inspectExistingResource",
    async () => {
      throw new RootedDirectoryError("inspection-failure", "$receipt", {
        cause: Object.assign(new Error("injected inspection failure"), { code: "EACCES" }),
      });
    },
  );
  const opens = t.mock.method(RootedResourceParentHandle, "open");
  await rejects(
    retirePodReceipts(root, "codex", POD_ID),
    (error: unknown) =>
      error instanceof WakeflowError &&
      error.code === "io-failure" &&
      error.reason === "receipt-retire-directory",
  );
  equal(inspections.mock.callCount(), 1);
  equal(opens.mock.callCount(), 0);
  equal(existsSync(receiptFile), true);
});
