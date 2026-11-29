/**
 * Level 1 (component): 根作用域内一层目录的稳定读取在一次性根上的行为——确定顺序、条目上限、预期节点、
 * 目标分类、分页，以及没有钉住目录节点的读输给并发的目录项变化时稍等后从头重读、一共至多三次，钉住了
 * 节点的读不重读（B20）。并发变化用 `RootedDirectory.prototype.inspectExistingResource` 上的钩子在读的
 * 第一次路径检查之后同步做出；重读前的等待是实现自己的固定短等（合计 50 毫秒），用例不等墙钟。
 */
import { deepEqual, equal, rejects } from "node:assert/strict";
import {
  linkSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  symlinkSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import { type TestContext, test } from "node:test";

import {
  type PortableResourcePath,
  parsePortableResourcePath,
} from "../../../src/foundation/filesystem/portable-resource-path.js";
import { RootedDirectory } from "../../../src/foundation/filesystem/rooted-directory.js";
import {
  readStableResourceDirectory,
  readStableResourceDirectoryOrNull,
  readStableResourceDirectoryPage,
  readStableRootDirectory,
  readStableRootDirectoryPage,
  StableDirectoryReadError,
  type StableDirectoryReadErrorReason,
} from "../../../src/foundation/filesystem/stable-directory-read.js";
import { OperationAbortedError } from "../../../src/foundation/node/abort-signal.js";

async function expectStableDirectoryReadError(
  action: () => unknown | Promise<unknown>,
  reason: StableDirectoryReadErrorReason,
  expectedPath: string,
): Promise<StableDirectoryReadError> {
  let caught: unknown;
  try {
    await action();
  } catch (error: unknown) {
    caught = error;
  }

  if (!(caught instanceof StableDirectoryReadError)) {
    throw new Error("Expected StableDirectoryReadError.");
  }
  equal(caught.name, "StableDirectoryReadError");
  equal(caught.code, "wakeflow-stable-directory-read");
  equal(caught.reason, reason);
  equal(caught.path, expectedPath);
  return caught;
}

function asPortableResourcePath(value: unknown): PortableResourcePath {
  return value as PortableResourcePath;
}

/**
 * 对目录 `resourcePath` 的每一次路径检查先照常看一眼，再按 `after(n)`（第 n 次检查，从 1 数）改动目录；
 * 返回的仍是改动之前看到的快照。返回检查次数的读数器。
 */
function changeDirectoryAfterInspection(
  t: TestContext,
  resourcePath: PortableResourcePath,
  after: (inspection: number) => void,
): () => number {
  const inspect = RootedDirectory.prototype.inspectExistingResource;
  let inspections = 0;
  t.mock.method(
    RootedDirectory.prototype,
    "inspectExistingResource",
    async function (this: RootedDirectory, ...args: Parameters<typeof inspect>) {
      const snapshot = await inspect.apply(this, args);
      if (args[0] === resourcePath) {
        inspections += 1;
        after(inspections);
      }
      return snapshot;
    },
  );
  return () => inspections;
}

/** 一次原子写在目录里留下的那一串变化：暂存建了又删，条目集合不变，目录节点变了。 */
function stageChurn(directory: string): void {
  const stage = path.join(directory, ".wakeflow-atomic-churn");
  writeFileSync(stage, "stage");
  unlinkSync(stage);
}

test("an unpinned directory read that loses to one entry change waits briefly and returns the new listing（B20）", async (t) => {
  const rootPath = mkdtempSync(path.join(os.tmpdir(), "wakeflow-stable-dir-retry-"));
  const directory = path.join(rootPath, "records");
  mkdirSync(directory);
  writeFileSync(path.join(directory, "before"), "before");
  const root = await RootedDirectory.open(rootPath);
  try {
    const resourcePath = parsePortableResourcePath("records");
    const inspections = changeDirectoryAfterInspection(t, resourcePath, (inspection) => {
      if (inspection === 1) writeFileSync(path.join(directory, "after"), "after");
    });
    const read = await readStableResourceDirectory(root, resourcePath, { maximumEntries: 2 });
    deepEqual(
      read.entries.map((entry) => entry.name),
      ["after", "before"],
    );
    // 第一次读在打开时发现目录变了；第二次读读前读后各看一次路径。
    equal(inspections(), 3);
  } finally {
    await root.close();
    rmSync(rootPath, { recursive: true, force: true });
  }
});

test("an unpinned directory read under persistent churn gives up after three attempts with source-changed（B20）", async (t) => {
  const rootPath = mkdtempSync(path.join(os.tmpdir(), "wakeflow-stable-dir-churn-"));
  const directory = path.join(rootPath, "records");
  mkdirSync(directory);
  const root = await RootedDirectory.open(rootPath);
  try {
    const resourcePath = parsePortableResourcePath("records");
    const inspections = changeDirectoryAfterInspection(t, resourcePath, () =>
      stageChurn(directory),
    );
    await expectStableDirectoryReadError(
      () => readStableResourceDirectoryOrNull(root, resourcePath, { maximumEntries: 4 }),
      "source-changed",
      "$resourcePath",
    );
    equal(inspections(), 3);
  } finally {
    await root.close();
    rmSync(rootPath, { recursive: true, force: true });
  }
});

test("a directory read pinned by expectedNode is not retried: the same lost race is source-changed after one attempt（B20）", async (t) => {
  const rootPath = mkdtempSync(path.join(os.tmpdir(), "wakeflow-stable-dir-pinned-"));
  const directory = path.join(rootPath, "records");
  mkdirSync(directory);
  writeFileSync(path.join(directory, "entry"), "entry");
  const root = await RootedDirectory.open(rootPath);
  try {
    const resourcePath = parsePortableResourcePath("records");
    const observed = await readStableResourceDirectory(root, resourcePath, { maximumEntries: 1 });
    const inspections = changeDirectoryAfterInspection(t, resourcePath, (inspection) => {
      if (inspection === 1) stageChurn(directory);
    });
    await expectStableDirectoryReadError(
      () =>
        readStableResourceDirectory(root, resourcePath, {
          maximumEntries: 1,
          expectedNode: observed.directoryNode,
        }),
      "source-changed",
      "$resourcePath",
    );
    equal(inspections(), 1);
  } finally {
    await root.close();
    rmSync(rootPath, { recursive: true, force: true });
  }
});

test("root directory entries are code-unit sorted immutable physical facts", async () => {
  const rootPath = mkdtempSync(path.join(os.tmpdir(), "wakeflow-stable-dir-"));
  const outside = mkdtempSync(path.join(os.tmpdir(), "wakeflow-stable-outside-"));
  writeFileSync(path.join(outside, "secret"), "must-not-be-read");
  writeFileSync(path.join(rootPath, "zeta"), "z");
  mkdirSync(path.join(rootPath, "nested"));
  writeFileSync(path.join(rootPath, "Alpha"), "a", { mode: 0o600 });
  symlinkSync(outside, path.join(rootPath, "outside-link"));

  const root = await RootedDirectory.open(rootPath);
  try {
    const result = await readStableRootDirectory(root, {
      maximumEntries: 4,
    });

    equal(result.directoryResourcePath, null);
    equal(result.directoryNode.kind, "directory");
    deepEqual(
      result.entries.map((entry) => entry.name),
      ["Alpha", "nested", "outside-link", "zeta"],
    );
    deepEqual(
      result.entries.map((entry) => entry.resourcePath),
      ["Alpha", "nested", "outside-link", "zeta"],
    );
    deepEqual(
      result.entries.map((entry) => entry.node.kind),
      ["file", "directory", "symbolic-link", "file"],
    );
    equal(result.entries[0]?.node.permissionBits, 0o600);
    equal(Object.isFrozen(result), true);
    equal(Object.isFrozen(result.entries), true);
    equal(
      result.entries.every((entry) => Object.isFrozen(entry)),
      true,
    );
  } finally {
    await root.close();
    rmSync(rootPath, { recursive: true, force: true });
    rmSync(outside, { recursive: true, force: true });
  }
});

test("resource directory read is one level only and keeps full portable paths", async () => {
  const rootPath = mkdtempSync(path.join(os.tmpdir(), "wakeflow-stable-nested-"));
  mkdirSync(path.join(rootPath, "records", "deeper"), { recursive: true });
  writeFileSync(path.join(rootPath, "records", "current.json"), "{}");
  writeFileSync(path.join(rootPath, "records", "deeper", "hidden.json"), "{}");

  const root = await RootedDirectory.open(rootPath);
  try {
    const directoryPath = parsePortableResourcePath("records");
    const result = await readStableResourceDirectory(root, directoryPath, { maximumEntries: 2 });

    equal(result.directoryResourcePath, directoryPath);
    deepEqual(
      result.entries.map((entry) => [entry.name, entry.resourcePath, entry.node.kind]),
      [
        ["current.json", "records/current.json", "file"],
        ["deeper", "records/deeper", "directory"],
      ],
    );
    equal(
      result.entries.some((entry) => entry.resourcePath.endsWith("hidden.json")),
      false,
    );
  } finally {
    await root.close();
    rmSync(rootPath, { recursive: true, force: true });
  }
});

test("maximumEntries is exact and zero admits only an empty directory", async () => {
  const rootPath = mkdtempSync(path.join(os.tmpdir(), "wakeflow-stable-bound-"));
  mkdirSync(path.join(rootPath, "empty"));
  mkdirSync(path.join(rootPath, "two"));
  writeFileSync(path.join(rootPath, "two", "a"), "a");
  writeFileSync(path.join(rootPath, "two", "b"), "b");
  const root = await RootedDirectory.open(rootPath);
  try {
    const empty = await readStableResourceDirectory(root, parsePortableResourcePath("empty"), {
      maximumEntries: 0,
    });
    equal(empty.entries.length, 0);

    const exact = await readStableResourceDirectory(root, parsePortableResourcePath("two"), {
      maximumEntries: 2,
    });
    equal(exact.entries.length, 2);

    await expectStableDirectoryReadError(
      () =>
        readStableResourceDirectory(root, parsePortableResourcePath("two"), { maximumEntries: 1 }),
      "too-many-entries",
      "$entries",
    );
  } finally {
    await root.close();
    rmSync(rootPath, { recursive: true, force: true });
  }
});

test("expectedNode binds a directory read to one exact observed version", async () => {
  const rootPath = mkdtempSync(path.join(os.tmpdir(), "wakeflow-stable-dir-expected-"));
  const directoryPath = path.join(rootPath, "records");
  mkdirSync(directoryPath);
  writeFileSync(path.join(directoryPath, "before"), "before");
  const root = await RootedDirectory.open(rootPath);
  try {
    const resourcePath = parsePortableResourcePath("records");
    const observed = await readStableResourceDirectory(root, resourcePath, {
      maximumEntries: 1,
    });
    writeFileSync(path.join(directoryPath, "after"), "after");

    await expectStableDirectoryReadError(
      () =>
        readStableResourceDirectory(root, resourcePath, {
          maximumEntries: 2,
          expectedNode: observed.directoryNode,
        }),
      "expectation-changed",
      "$options.expectedNode",
    );
  } finally {
    await root.close();
    rmSync(rootPath, { recursive: true, force: true });
  }
});

test("many-entry inspection preserves deterministic order", async () => {
  const rootPath = mkdtempSync(path.join(os.tmpdir(), "wakeflow-stable-dir-many-"));
  const names = Array.from(
    { length: 64 },
    (_, index) => `entry-${String(63 - index).padStart(2, "0")}`,
  );
  for (const name of names) writeFileSync(path.join(rootPath, name), name);
  const root = await RootedDirectory.open(rootPath);
  try {
    const result = await readStableRootDirectory(root, { maximumEntries: 64 });
    deepEqual(
      result.entries.map((entry) => entry.name),
      [...names].sort(),
    );
  } finally {
    await root.close();
    rmSync(rootPath, { recursive: true, force: true });
  }
});

test("missing, file, symlink, and forged directory targets fail distinctly", async () => {
  const rootPath = mkdtempSync(path.join(os.tmpdir(), "wakeflow-stable-target-"));
  mkdirSync(path.join(rootPath, "target"));
  writeFileSync(path.join(rootPath, "file"), "value");
  symlinkSync("target", path.join(rootPath, "link"));
  const root = await RootedDirectory.open(rootPath);
  try {
    const cases: readonly [PortableResourcePath, StableDirectoryReadErrorReason][] = [
      [parsePortableResourcePath("missing"), "not-found"],
      [parsePortableResourcePath("file"), "not-directory"],
      [parsePortableResourcePath("link"), "symlink"],
      [asPortableResourcePath("../escape"), "input"],
    ];
    for (const [resourcePath, reason] of cases) {
      await expectStableDirectoryReadError(
        () => readStableResourceDirectory(root, resourcePath, { maximumEntries: 10 }),
        reason,
        "$resourcePath",
      );
    }
  } finally {
    await root.close();
    rmSync(rootPath, { recursive: true, force: true });
  }
});

test("readStableResourceDirectoryOrNull returns null only where the throwing form reports not-found", async () => {
  const rootPath = mkdtempSync(path.join(os.tmpdir(), "wakeflow-stable-dir-or-null-"));
  mkdirSync(path.join(rootPath, "target"));
  writeFileSync(path.join(rootPath, "target", "entry"), "value");
  writeFileSync(path.join(rootPath, "file"), "value");
  const root = await RootedDirectory.open(rootPath);
  try {
    const options = { maximumEntries: 10 };
    const present = await readStableResourceDirectoryOrNull(
      root,
      parsePortableResourcePath("target"),
      options,
    );
    deepEqual(
      present?.entries.map((entry) => entry.name),
      ["entry"],
    );
    equal(
      await readStableResourceDirectoryOrNull(root, parsePortableResourcePath("missing"), options),
      null,
    );
    await expectStableDirectoryReadError(
      () => readStableResourceDirectoryOrNull(root, parsePortableResourcePath("file"), options),
      "not-directory",
      "$resourcePath",
    );
  } finally {
    await root.close();
    rmSync(rootPath, { recursive: true, force: true });
  }
});

test("hard links remain observable node facts rather than a scanner policy", async () => {
  const rootPath = mkdtempSync(path.join(os.tmpdir(), "wakeflow-stable-hardlink-"));
  const source = path.join(rootPath, "source");
  writeFileSync(source, "shared");
  linkSync(source, path.join(rootPath, "alias"));
  const root = await RootedDirectory.open(rootPath);
  try {
    const result = await readStableRootDirectory(root, {
      maximumEntries: 2,
    });
    equal(result.entries.length, 2);
    equal(result.entries[0]?.node.kind, "file");
    equal(result.entries[1]?.node.kind, "file");
    equal(result.entries[0]?.node.deviceId, result.entries[1]?.node.deviceId);
    equal(result.entries[0]?.node.inodeId, result.entries[1]?.node.inodeId);
    equal(result.entries[0]?.node.linkCount, 2n);
    equal(result.entries[1]?.node.linkCount, 2n);
  } finally {
    await root.close();
    rmSync(rootPath, { recursive: true, force: true });
  }
});

test("non-portable physical entry names fail instead of being normalized", async () => {
  const rootPath = mkdtempSync(path.join(os.tmpdir(), "wakeflow-stable-name-"));
  const decomposed = "e\u0301";
  writeFileSync(path.join(rootPath, decomposed), "value");
  const root = await RootedDirectory.open(rootPath);
  try {
    await expectStableDirectoryReadError(
      () => readStableRootDirectory(root, { maximumEntries: 1 }),
      "entry-path",
      "$entries/0",
    );
  } finally {
    await root.close();
    rmSync(rootPath, { recursive: true, force: true });
  }
});

test("the entry limit is range-checked and pre-aborted reads stop before reading", async () => {
  const rootPath = mkdtempSync(path.join(os.tmpdir(), "wakeflow-stable-options-"));
  const root = await RootedDirectory.open(rootPath);
  try {
    for (const maximumEntries of [-1, 1.5, Number.NaN, Number.MAX_SAFE_INTEGER + 1]) {
      await expectStableDirectoryReadError(
        () => readStableRootDirectory(root, { maximumEntries }),
        "input",
        "$options.maximumEntries",
      );
    }

    const controller = new AbortController();
    controller.abort("private-abort-reason");
    await rejects(
      () =>
        readStableRootDirectory(root, {
          maximumEntries: 0,
          signal: controller.signal,
        }),
      (error: unknown) =>
        error instanceof OperationAbortedError && !error.message.includes("private-abort-reason"),
    );
  } finally {
    await root.close();
    rmSync(rootPath, { recursive: true, force: true });
  }
});

test("directory pages bound memory, cover every name and reject mutation between pages", async () => {
  const rootPath = mkdtempSync(path.join(os.tmpdir(), "wakeflow-directory-pages-"));
  mkdirSync(path.join(rootPath, "records"));
  for (const name of ["z", "b", "d", "a", "c"])
    writeFileSync(path.join(rootPath, "records", name), name);
  const root = await RootedDirectory.open(rootPath);
  const ref = parsePortableResourcePath("records");
  try {
    const rootPage = await readStableRootDirectoryPage(root, { maximumEntries: 2 });
    equal(rootPage.directoryResourcePath, null);
    deepEqual(
      rootPage.entries.map((entry) => entry.name),
      ["records"],
    );
    equal(rootPage.hasMore, false);
    const first = await readStableResourceDirectoryPage(root, ref, { maximumEntries: 2 });
    deepEqual(
      first.entries.map((entry) => entry.name),
      ["a", "b"],
    );
    equal(first.hasMore, true);
    const second = await readStableResourceDirectoryPage(root, ref, {
      maximumEntries: 2,
      afterName: "b",
      expectedNode: first.directoryNode,
    });
    deepEqual(
      second.entries.map((entry) => entry.name),
      ["c", "d"],
    );
    equal(second.hasMore, true);
    const last = await readStableResourceDirectoryPage(root, ref, {
      maximumEntries: 2,
      afterName: "d",
      expectedNode: first.directoryNode,
    });
    deepEqual(
      last.entries.map((entry) => entry.name),
      ["z"],
    );
    equal(last.hasMore, false);
    writeFileSync(path.join(rootPath, "records", "aa"), "new");
    await expectStableDirectoryReadError(
      () =>
        readStableResourceDirectoryPage(root, ref, {
          maximumEntries: 2,
          afterName: "b",
          expectedNode: first.directoryNode,
        }),
      "expectation-changed",
      "$options.expectedNode",
    );
    await rejects(
      () =>
        readStableResourceDirectoryPage(root, ref, {
          maximumEntries: 2,
          signal: AbortSignal.abort(),
        }),
      OperationAbortedError,
    );
    await expectStableDirectoryReadError(
      () => readStableResourceDirectoryPage(root, ref, { maximumEntries: 0 }),
      "input",
      "$options.maximumEntries",
    );
  } finally {
    await root.close();
    rmSync(rootPath, { recursive: true, force: true });
  }
});

test("sourceChanged is computed once, in the constructor: true only for a later page that finds the directory replaced, or an unpinned read still changing after its rereads - the lost race a retry can win (L24)", () => {
  const reasons: readonly StableDirectoryReadErrorReason[] = [
    "input",
    "unsupported-platform",
    "root-scope",
    "not-found",
    "symlink",
    "not-directory",
    "expectation-changed",
    "too-many-entries",
    "entry-path",
    "io-failure",
    "source-changed",
    "close-failure",
  ];
  for (const reason of reasons) {
    equal(
      new StableDirectoryReadError(reason, "$x").sourceChanged,
      reason === "expectation-changed" || reason === "source-changed",
      reason,
    );
  }
});
