import { deepEqual, equal, ok, throws } from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { type TestContext, test } from "node:test";

import { expectedClaudeMarketplaceEntry } from "../../tooling/artifacts/plugin-metadata.js";
import { checkWakeflowReleaseConsistency } from "../../tooling/release/check-release-consistency.js";

/**
 * 第 5 级（artifact 与发布）。场景 `card-10/release-consistency`（能力卡 10 Q5–Q7）：五源一致、新序列、
 * Node 引擎范围（24 与 26 两段，24 那一段从 Codex 桌面应用自带的 24.22.3 起）、清单可发布、main、干净树、
 * 标签在 HEAD、本地 origin/main 与 HEAD 同一提交。它不经 MCP，所以以 tooling 测试形式接线：在一次性 Git
 * 仓库里摆出五个版本源，逐道门制造不一致。运行时的版本由 `nodeVersion` 注入，不取决于跑测试的那个 Node。
 */

const VERSION = "1.0.0";
const ENGINES = ">=24.22.3 <25 || >=26.13.1 <27";
const ALL_GATES = Object.freeze({
  requireMain: true,
  requireClean: true,
  requireTag: true,
  requireRemote: true,
  nodeVersion: "24.22.3",
});

interface FixtureOverrides {
  readonly releaseVersion?: string;
  readonly codexPackageVersion?: string;
  readonly claudeManifestVersion?: string;
  readonly marketplaceVersion?: string;
  /** Claude marketplace 自己的目录版本；缺省合法，不等于发布版本。 */
  readonly catalogVersion?: string;
  readonly pluginEngines?: string;
  readonly releaseEligible?: boolean;
  /** 构建清单里记录的版本；缺省与发布版本一致。 */
  readonly manifestVersion?: string;
  /** 清单里额外列出、但不写进磁盘也不进 Git 的路径。 */
  readonly untrackedManifestPath?: string;
}

function json(value: unknown): string {
  return `${JSON.stringify(value, null, 2)}\n`;
}

function git(root: string, ...args: readonly string[]): string {
  const result = spawnSync(
    "git",
    ["-c", "user.name=wakeflow", "-c", "user.email=wakeflow@example.invalid", ...args],
    {
      cwd: root,
      encoding: "utf8",
      env: {
        PATH: process.env.PATH ?? "",
        HOME: process.env.HOME ?? "",
        GIT_CONFIG_GLOBAL: os.devNull,
        GIT_CONFIG_NOSYSTEM: "1",
      },
      shell: false,
      windowsHide: true,
      timeout: 30_000,
    },
  );
  if (result.status !== 0) throw new Error(`git ${args.join(" ")} failed: ${result.stderr}`);
  return result.stdout;
}

function writeSources(root: string, overrides: FixtureOverrides): void {
  const version = overrides.releaseVersion ?? VERSION;
  const engines = overrides.pluginEngines ?? ENGINES;
  mkdirSync(path.join(root, "assets", "release"), { recursive: true });
  writeFileSync(
    path.join(root, "assets", "release", "version.json"),
    json({ kind: "WakeflowReleaseVersion", schemaVersion: 1, version }),
  );
  writeFileSync(
    path.join(root, "package.json"),
    json({ name: "wakeflow-repo", version: "0.0.0", engines: { node: ENGINES } }),
  );
  for (const [directory, manifestDirectory, packageVersion, manifestVersion] of [
    ["codex-wakeflow", ".codex-plugin", overrides.codexPackageVersion ?? version, version],
    ["claude-code-wakeflow", ".claude-plugin", version, overrides.claudeManifestVersion ?? version],
  ] as const) {
    const pluginRoot = path.join(root, "plugins", directory);
    mkdirSync(path.join(pluginRoot, manifestDirectory), { recursive: true });
    writeFileSync(
      path.join(pluginRoot, "package.json"),
      json({ name: directory, version: packageVersion, engines: { node: engines } }),
    );
    writeFileSync(
      path.join(pluginRoot, manifestDirectory, "plugin.json"),
      json({ name: "wakeflow", version: manifestVersion }),
    );
    writeFileSync(
      path.join(pluginRoot, "artifact-manifest.json"),
      json({
        kind: "WakeflowPluginArtifactManifest",
        schemaVersion: 1,
        version: overrides.manifestVersion ?? version,
        releaseEligible: overrides.releaseEligible ?? true,
        files:
          overrides.untrackedManifestPath === undefined
            ? []
            : [
                {
                  path: overrides.untrackedManifestPath,
                  bytes: 0,
                  sha256: "sha256:0",
                  mode: "0644",
                },
              ],
      }),
    );
  }
  mkdirSync(path.join(root, ".claude-plugin"), { recursive: true });
  writeFileSync(
    path.join(root, ".claude-plugin", "marketplace.json"),
    json({
      name: "gxfn",
      metadata: { description: "fixture catalog", version: overrides.catalogVersion ?? "1.0.0" },
      plugins: [expectedClaudeMarketplaceEntry(overrides.marketplaceVersion ?? version)],
    }),
  );
}

/** 一次性 Git 仓库：五个版本源、一次提交、标签在 HEAD、本地 origin/main 指向 HEAD。 */
function repositoryFixture(t: TestContext, overrides: FixtureOverrides = {}): string {
  const root = realpathSync(mkdtempSync(path.join(os.tmpdir(), "wakeflow-release-check-")));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  writeSources(root, overrides);
  git(root, "init", "--quiet", "--initial-branch=main");
  git(root, "add", "--all");
  git(root, "commit", "--quiet", "--message", "release fixture");
  git(root, "tag", `v${overrides.releaseVersion ?? VERSION}`);
  git(root, "update-ref", "refs/remotes/origin/main", "HEAD");
  return root;
}

function expectReleaseErrorCode(code: string): (error: unknown) => true {
  return (error: unknown): true => {
    ok(error instanceof Error, "抛出的必须是 Error");
    equal(error.name, "ReleaseCheckError");
    equal((error as { readonly code?: unknown }).code, code);
    return true;
  };
}

test("五源一致、新序列、引擎与清单合格、标签在 HEAD、本地远端同步的 main 干净树通过全部门", (t) => {
  const root = repositoryFixture(t);
  const result = checkWakeflowReleaseConsistency(root, ALL_GATES);
  equal(result.version, VERSION);
  deepEqual(
    result.sources.map((source) => source.label),
    [
      "codex package",
      "codex plugin manifest",
      "claude package",
      "claude plugin manifest",
      "claude marketplace",
    ],
  );
  ok(result.sources.every((source) => source.version === VERSION));
  equal(result.enginesNode, ENGINES);
  equal(result.git.branch, "main");
  equal(result.git.clean, true);
  equal(result.git.tag, `v${VERSION}`);
  equal(result.git.remote, git(root, "rev-parse", "HEAD").trim());
});

test("任一版本源漂移、主版本号为 0、引擎不一致、运行时不在范围、清单不可发布，各以稳定错误码拒绝", (t) => {
  throws(
    () => checkWakeflowReleaseConsistency(repositoryFixture(t, { codexPackageVersion: "1.0.1" })),
    expectReleaseErrorCode("wakeflow-release-version-drift"),
  );
  throws(
    () => checkWakeflowReleaseConsistency(repositoryFixture(t, { claudeManifestVersion: "1.0.1" })),
    expectReleaseErrorCode("wakeflow-release-version-drift"),
  );
  throws(
    () => checkWakeflowReleaseConsistency(repositoryFixture(t, { marketplaceVersion: "0.9.6" })),
    expectReleaseErrorCode("wakeflow-release-version-drift"),
  );
  // 目录版本不是发布版本源：与发布版本不同也通过，但必须是合法 semver（§13.165 C13）。
  equal(
    checkWakeflowReleaseConsistency(repositoryFixture(t, { catalogVersion: "2.3.4" })).version,
    "1.0.0",
  );
  throws(
    () => checkWakeflowReleaseConsistency(repositoryFixture(t, { catalogVersion: "latest" })),
    expectReleaseErrorCode("wakeflow-release-marketplace-catalog"),
  );
  throws(
    () => checkWakeflowReleaseConsistency(repositoryFixture(t, { releaseVersion: "0.9.7" })),
    expectReleaseErrorCode("wakeflow-release-series"),
  );
  throws(
    () => checkWakeflowReleaseConsistency(repositoryFixture(t, { pluginEngines: ">=20" })),
    expectReleaseErrorCode("wakeflow-release-engines"),
  );
  throws(
    () => checkWakeflowReleaseConsistency(repositoryFixture(t), { nodeVersion: "22.12.0" }),
    expectReleaseErrorCode("wakeflow-release-node"),
  );
  throws(
    () => checkWakeflowReleaseConsistency(repositoryFixture(t), { nodeVersion: "25.0.0" }),
    expectReleaseErrorCode("wakeflow-release-node"),
  );
  // 同一主版本里低于下限的次版本与补丁号也要拒绝，高于下限的放行；两段各自如此，两段之间的 25 与
  // 第二段之上的 27 不在范围里。
  for (const outside of ["24.22.2", "24.19.0", "26.13.0", "26.12.9", "27.0.0"]) {
    throws(
      () => checkWakeflowReleaseConsistency(repositoryFixture(t), { nodeVersion: outside }),
      expectReleaseErrorCode("wakeflow-release-node"),
      outside,
    );
  }
  for (const inside of ["24.22.3", "24.23.0", "26.13.1", "26.14.0"]) {
    checkWakeflowReleaseConsistency(repositoryFixture(t), { nodeVersion: inside });
  }
  throws(
    () => checkWakeflowReleaseConsistency(repositoryFixture(t, { releaseEligible: false })),
    expectReleaseErrorCode("wakeflow-release-manifest"),
  );
  // 早先构建留下的旧清单：版本与发布版本不一致。
  throws(
    () => checkWakeflowReleaseConsistency(repositoryFixture(t, { manifestVersion: "0.9.9" })),
    expectReleaseErrorCode("wakeflow-release-manifest"),
  );
  // 清单列出的路径没进 Git（被忽略或忘了 add）：干净树证明不了这一点，所以单独一道门。
  throws(
    () =>
      checkWakeflowReleaseConsistency(
        repositoryFixture(t, { untrackedManifestPath: "node_modules/ghost/dist/index.js" }),
      ),
    expectReleaseErrorCode("wakeflow-release-untracked"),
  );
});

test("Git 门各自独立：非 main 分支、脏树、标签不在 HEAD、本地 origin/main 落后各以稳定错误码拒绝", (t) => {
  const onBranch = repositoryFixture(t);
  git(onBranch, "checkout", "--quiet", "-b", "release-candidate");
  throws(
    () => checkWakeflowReleaseConsistency(onBranch, { requireMain: true }),
    expectReleaseErrorCode("wakeflow-release-branch"),
  );
  checkWakeflowReleaseConsistency(onBranch, {
    requireClean: true,
    requireTag: true,
    requireRemote: true,
  });

  const dirty = repositoryFixture(t);
  writeFileSync(path.join(dirty, "stray.txt"), "untracked\n");
  throws(
    () => checkWakeflowReleaseConsistency(dirty, { requireClean: true }),
    expectReleaseErrorCode("wakeflow-release-dirty"),
  );

  const untagged = repositoryFixture(t);
  git(untagged, "tag", "--delete", `v${VERSION}`);
  throws(
    () => checkWakeflowReleaseConsistency(untagged, { requireTag: true }),
    expectReleaseErrorCode("wakeflow-release-tag"),
  );

  const behind = repositoryFixture(t);
  writeFileSync(path.join(behind, "CHANGES.md"), "second commit\n");
  git(behind, "add", "--all");
  git(behind, "commit", "--quiet", "--message", "second");
  throws(
    () => checkWakeflowReleaseConsistency(behind, { requireRemote: true }),
    expectReleaseErrorCode("wakeflow-release-remote"),
  );
  // 标签还在第一次提交上：存在但不在 HEAD。
  throws(
    () => checkWakeflowReleaseConsistency(behind, { requireTag: true }),
    expectReleaseErrorCode("wakeflow-release-tag"),
  );
  git(behind, "update-ref", "refs/remotes/origin/main", "HEAD");
  git(behind, "tag", "--force", `v${VERSION}`, "HEAD");
  checkWakeflowReleaseConsistency(behind, ALL_GATES);
});

test("远端门（open-items C12）：要求 HEAD 在远端的门为绿——只认对 main 的 push 触发的那次运行，红、未结束、没有运行与读不到各以同一个错误码拒绝", (t) => {
  const root = repositoryFixture(t);
  const head = git(root, "rev-parse", "HEAD").trim();
  const run = (overrides: Readonly<Record<string, string | null>> = {}) => ({
    headSha: head,
    headBranch: "main",
    event: "push",
    status: "completed",
    conclusion: "success",
    createdAt: "2026-11-14T02:00:00Z",
    ...overrides,
  });
  const asked: unknown[] = [];
  const check = (runs: readonly ReturnType<typeof run>[] | null) =>
    checkWakeflowReleaseConsistency(root, {
      ...ALL_GATES,
      requireRemoteGate: true,
      readRemoteGate: (_root, query) => {
        asked.push(query);
        return runs as never;
      },
    });
  equal(check([run()]).git.remoteGate, "green");
  deepEqual(asked, [{ commit: head }]);
  // 没有要求时不读网络，结果里是 null。
  equal(checkWakeflowReleaseConsistency(root, ALL_GATES).git.remoteGate, null);
  for (const runs of [
    [run({ conclusion: "failure" })],
    [run({ status: "in_progress", conclusion: null })],
    // tag 自己触发的运行、PR 与别的提交的运行都不算数。
    [
      run({ headBranch: "v1.0.0" }),
      run({ event: "pull_request" }),
      run({ headSha: "b".repeat(40) }),
    ],
    [],
    null,
  ]) {
    throws(() => check(runs), expectReleaseErrorCode("wakeflow-release-remote-gate"));
  }
});
