/**
 * Level 1 (component): 根作用域内的稳定文件读取在一次性根上的行为——有界读取、摘要、预期节点、列出项的
 * 句柄读取、节点类型与路径的分类，以及没有钉住节点的读输给并发原子提交时从头重读、一共至多三次，钉住了
 * 节点的读不重读（B20）。并发提交用 `RootedDirectory.prototype.inspectExistingResource` 上的钩子在读的
 * 第一次路径检查之后同步做出，不等墙钟。
 */
import { deepEqual, equal, rejects } from "node:assert/strict";
import {
  linkSync,
  mkdirSync,
  mkdtempSync,
  renameSync,
  rmSync,
  symlinkSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import { type TestContext, test } from "node:test";

import { computeSha256Digest } from "../../../src/foundation/crypto/sha256.js";
import {
  type PortableResourcePath,
  parsePortableResourcePath,
} from "../../../src/foundation/filesystem/portable-resource-path.js";
import { RootedDirectory } from "../../../src/foundation/filesystem/rooted-directory.js";
import {
  readStableFile,
  readStableFileDigest,
  readStableFileOrNull,
  StableFileReadError,
  type StableFileReadErrorReason,
} from "../../../src/foundation/filesystem/stable-file-read.js";
import { OperationAbortedError } from "../../../src/foundation/node/abort-signal.js";
import { parseByteCount } from "../../../src/foundation/numeric/byte-count.js";

async function expectStableFileReadError(
  action: () => unknown | Promise<unknown>,
  reason: StableFileReadErrorReason,
  expectedPath: string,
): Promise<StableFileReadError> {
  let caught: unknown;
  try {
    await action();
  } catch (error: unknown) {
    caught = error;
  }

  if (!(caught instanceof StableFileReadError)) {
    throw new Error("Expected StableFileReadError.");
  }
  equal(caught.name, "StableFileReadError");
  equal(caught.code, "wakeflow-stable-file-read");
  equal(caught.reason, reason);
  equal(caught.path, expectedPath);
  return caught;
}

function asPortableResourcePath(value: unknown): PortableResourcePath {
  return value as PortableResourcePath;
}

/**
 * 对 `resourcePath` 的每一次路径检查先照常看一眼，再按 `after(n)`（第 n 次检查，从 1 数）改动文件；
 * 返回的仍是改动之前看到的快照，所以读紧接着打开的已是改动之后的节点。返回检查次数的读数器。
 */
function changeAfterInspection(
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

/** 原子替换：新内容写进旁边的临时名，再改名盖过目标（路径下换成新节点）。 */
function replaceByRename(file: string, content: string): void {
  writeFileSync(`${file}.next`, content);
  renameSync(`${file}.next`, file);
}

test("an unpinned read that loses to one atomic replace reads again and returns the new complete content（B20）", async (t) => {
  const rootPath = mkdtempSync(path.join(os.tmpdir(), "wakeflow-stable-replace-"));
  const file = path.join(rootPath, "state.json");
  writeFileSync(file, "v1\n");
  const root = await RootedDirectory.open(rootPath);
  try {
    const resourcePath = parsePortableResourcePath("state.json");
    const inspections = changeAfterInspection(t, resourcePath, (inspection) => {
      if (inspection === 1) replaceByRename(file, "version-2\n");
    });
    const read = await readStableFile(root, resourcePath, { maximumBytes: parseByteCount(1024) });
    equal(Buffer.from(read.bytes).toString("utf8"), "version-2\n");
    equal(read.digest, computeSha256Digest(Buffer.from("version-2\n")));
    // 第一次读在打开时发现节点换了；第二次读读前读后各看一次路径。
    equal(inspections(), 3);
  } finally {
    await root.close();
    rmSync(rootPath, { recursive: true, force: true });
  }
});

test("an unpinned read that overlaps the stage unlink of an atomic create reads the committed file with one link（B20）", async (t) => {
  const rootPath = mkdtempSync(path.join(os.tmpdir(), "wakeflow-stable-create-"));
  const file = path.join(rootPath, "state.json");
  const stage = path.join(rootPath, ".stage");
  // 新建提交的中间态：目标已链接上，暂存还在，同一个节点两个链接。
  writeFileSync(file, "created\n");
  linkSync(file, stage);
  const root = await RootedDirectory.open(rootPath);
  try {
    const resourcePath = parsePortableResourcePath("state.json");
    changeAfterInspection(t, resourcePath, (inspection) => {
      if (inspection === 1) unlinkSync(stage);
    });
    const read = await readStableFile(root, resourcePath, { maximumBytes: parseByteCount(1024) });
    equal(Buffer.from(read.bytes).toString("utf8"), "created\n");
    equal(read.node.linkCount, 1n);
  } finally {
    await root.close();
    rmSync(rootPath, { recursive: true, force: true });
  }
});

test("a read pinned by expectedNode is not retried: the same lost race is source-changed after one attempt（B20）", async (t) => {
  const rootPath = mkdtempSync(path.join(os.tmpdir(), "wakeflow-stable-pinned-"));
  const file = path.join(rootPath, "state.json");
  const stage = path.join(rootPath, ".stage");
  writeFileSync(file, "created\n");
  linkSync(file, stage);
  const root = await RootedDirectory.open(rootPath);
  try {
    const resourcePath = parsePortableResourcePath("state.json");
    const maximumBytes = parseByteCount(1024);
    const observed = await readStableFileDigest(root, resourcePath, { maximumBytes });
    equal(observed.node.linkCount, 2n);
    const inspections = changeAfterInspection(t, resourcePath, (inspection) => {
      if (inspection === 1) unlinkSync(stage);
    });
    await expectStableFileReadError(
      () => readStableFile(root, resourcePath, { maximumBytes, expectedNode: observed.node }),
      "source-changed",
      "$resourcePath",
    );
    equal(inspections(), 1);
  } finally {
    await root.close();
    rmSync(rootPath, { recursive: true, force: true });
  }
});

test("an unpinned read under persistent churn gives up after three attempts with source-changed（B20）", async (t) => {
  const rootPath = mkdtempSync(path.join(os.tmpdir(), "wakeflow-stable-churn-"));
  const file = path.join(rootPath, "state.json");
  writeFileSync(file, "v0\n");
  const root = await RootedDirectory.open(rootPath);
  try {
    const resourcePath = parsePortableResourcePath("state.json");
    const inspections = changeAfterInspection(t, resourcePath, (inspection) => {
      replaceByRename(file, `v${inspection}\n`);
    });
    await expectStableFileReadError(
      () => readStableFileDigest(root, resourcePath, { maximumBytes: parseByteCount(1024) }),
      "source-changed",
      "$resourcePath",
    );
    equal(inspections(), 3);
  } finally {
    await root.close();
    rmSync(rootPath, { recursive: true, force: true });
  }
});

test("a file removed between the path check and the open is not-found on the reread: readStableFileOrNull returns null（B20）", async (t) => {
  const rootPath = mkdtempSync(path.join(os.tmpdir(), "wakeflow-stable-removed-"));
  const file = path.join(rootPath, "state.json");
  writeFileSync(file, "gone\n");
  const root = await RootedDirectory.open(rootPath);
  try {
    const resourcePath = parsePortableResourcePath("state.json");
    changeAfterInspection(t, resourcePath, (inspection) => {
      if (inspection === 1) rmSync(file);
    });
    equal(
      await readStableFileOrNull(root, resourcePath, { maximumBytes: parseByteCount(1024) }),
      null,
    );
  } finally {
    await root.close();
    rmSync(rootPath, { recursive: true, force: true });
  }
});

test("bounded byte read returns exact bytes, digest, and final node facts", async () => {
  const rootPath = mkdtempSync(path.join(os.tmpdir(), "wakeflow-stable-read-"));
  const file = path.join(rootPath, "records", "state.json");
  mkdirSync(path.dirname(file));
  const expected = Buffer.from('{"state":"ready"}\n', "utf8");
  writeFileSync(file, expected, { mode: 0o600 });

  const root = await RootedDirectory.open(rootPath);
  try {
    const resourcePath = parsePortableResourcePath("records/state.json");
    const result = await readStableFile(root, resourcePath, {
      maximumBytes: parseByteCount(1024),
    });

    deepEqual(result.bytes, expected);
    equal(result.byteCount, expected.byteLength);
    equal(result.digest, computeSha256Digest(expected));
    equal(result.node.kind, "file");
    equal(result.node.permissionBits, 0o600);
    equal(Object.isFrozen(result), true);
  } finally {
    await root.close();
    rmSync(rootPath, { recursive: true, force: true });
  }
});

test("digest-only mode hashes a large file without returning file bytes", async () => {
  const rootPath = mkdtempSync(path.join(os.tmpdir(), "wakeflow-stable-hash-"));
  const file = path.join(rootPath, "large.bin");
  const expected = Buffer.alloc(1024 * 1024 + 17);
  for (let index = 0; index < expected.length; index += 1) {
    expected[index] = index % 251;
  }
  writeFileSync(file, expected);

  const root = await RootedDirectory.open(rootPath);
  try {
    const result = await readStableFileDigest(root, parsePortableResourcePath("large.bin"), {
      maximumBytes: parseByteCount(expected.byteLength),
    });

    equal(Object.hasOwn(result, "bytes"), false);
    equal(result.byteCount, expected.byteLength);
    equal(result.digest, computeSha256Digest(expected));
  } finally {
    await root.close();
    rmSync(rootPath, { recursive: true, force: true });
  }
});

test("empty files are valid for both bytes and digest APIs", async () => {
  const rootPath = mkdtempSync(path.join(os.tmpdir(), "wakeflow-stable-empty-"));
  writeFileSync(path.join(rootPath, "empty"), Buffer.alloc(0));
  const root = await RootedDirectory.open(rootPath);
  try {
    const resourcePath = parsePortableResourcePath("empty");
    const bytes = await readStableFile(root, resourcePath, {
      maximumBytes: parseByteCount(0),
    });
    const digest = await readStableFileDigest(root, resourcePath, {
      maximumBytes: parseByteCount(0),
    });

    equal(bytes.bytes.byteLength, 0);
    equal(Object.hasOwn(digest, "bytes"), false);
    equal(bytes.digest, digest.digest);
    equal(bytes.byteCount, 0);
  } finally {
    await root.close();
    rmSync(rootPath, { recursive: true, force: true });
  }
});

test("caller maximum is enforced before content allocation or hashing", async () => {
  const rootPath = mkdtempSync(path.join(os.tmpdir(), "wakeflow-stable-limit-"));
  writeFileSync(path.join(rootPath, "bounded"), "1234");
  const root = await RootedDirectory.open(rootPath);
  try {
    await expectStableFileReadError(
      () =>
        readStableFile(root, parsePortableResourcePath("bounded"), {
          maximumBytes: parseByteCount(3),
        }),
      "too-large",
      "$resourcePath",
    );
  } finally {
    await root.close();
    rmSync(rootPath, { recursive: true, force: true });
  }
});

test("expectedNode binds the read to one exact previously observed version", async () => {
  const rootPath = mkdtempSync(path.join(os.tmpdir(), "wakeflow-stable-expected-"));
  const physicalPath = path.join(rootPath, "state.json");
  writeFileSync(physicalPath, "old\n");
  const root = await RootedDirectory.open(rootPath);
  try {
    const resourcePath = parsePortableResourcePath("state.json");
    const observed = await readStableFileDigest(root, resourcePath, {
      maximumBytes: parseByteCount(1024),
    });
    writeFileSync(physicalPath, "new-version\n");

    await expectStableFileReadError(
      () =>
        readStableFileDigest(root, resourcePath, {
          maximumBytes: parseByteCount(1024),
          expectedNode: observed.node,
        }),
      "expectation-changed",
      "$options.expectedNode",
    );
  } finally {
    await root.close();
    rmSync(rootPath, { recursive: true, force: true });
  }
});

test("a listed entry is read by handle: no path check, and the handle must be the listed node（open-items B15）", async () => {
  const rootPath = mkdtempSync(path.join(os.tmpdir(), "wakeflow-stable-listed-"));
  const physicalPath = path.join(rootPath, "record.json");
  writeFileSync(physicalPath, "listed\n");
  mkdirSync(path.join(rootPath, "sub"));
  writeFileSync(path.join(rootPath, "sub", "record.json"), "listed\n");
  const root = await RootedDirectory.open(rootPath);
  try {
    const resourcePath = parsePortableResourcePath("record.json");
    const maximumBytes = parseByteCount(1024);
    const listed = await readStableFileDigest(root, resourcePath, { maximumBytes });
    const options = { maximumBytes, expectedNode: listed.node, listed: true } as const;
    const read = await readStableFile(root, resourcePath, options);
    deepEqual(Buffer.from(read.bytes), Buffer.from("listed\n"));
    equal(read.digest, listed.digest);
    deepEqual(read.node, listed.node);

    // 列出来的节点是这种读法的起点（类型要求它在）；名字只能是这个目录里的一段。
    await expectStableFileReadError(
      () => readStableFile(root, parsePortableResourcePath("sub/record.json"), options),
      "input",
      "$resourcePath",
    );

    // 名字下面换了内容：句柄不是列出来的那个节点。
    writeFileSync(physicalPath, "replaced-version\n");
    await expectStableFileReadError(
      () => readStableFile(root, resourcePath, options),
      "expectation-changed",
      "$resourcePath",
    );

    // 列出来之后被删掉：报不在；换成符号链接：不跟随。
    rmSync(physicalPath);
    await expectStableFileReadError(
      () => readStableFile(root, resourcePath, options),
      "not-found",
      "$resourcePath",
    );
    symlinkSync(path.join(rootPath, "sub", "record.json"), physicalPath);
    await expectStableFileReadError(
      () => readStableFile(root, resourcePath, options),
      "source-changed",
      "$resourcePath",
    );
  } finally {
    await root.close();
    rmSync(rootPath, { recursive: true, force: true });
  }
});

test("directories and symlinks are classified without reading their targets", async () => {
  const rootPath = mkdtempSync(path.join(os.tmpdir(), "wakeflow-stable-types-"));
  mkdirSync(path.join(rootPath, "directory"));
  writeFileSync(path.join(rootPath, "target"), "secret-target");
  symlinkSync("target", path.join(rootPath, "link"));
  const root = await RootedDirectory.open(rootPath);
  try {
    await expectStableFileReadError(
      () =>
        readStableFile(root, parsePortableResourcePath("directory"), {
          maximumBytes: parseByteCount(1024),
        }),
      "not-file",
      "$resourcePath",
    );
    await expectStableFileReadError(
      () =>
        readStableFile(root, parsePortableResourcePath("link"), {
          maximumBytes: parseByteCount(1024),
        }),
      "symlink",
      "$resourcePath",
    );
  } finally {
    await root.close();
    rmSync(rootPath, { recursive: true, force: true });
  }
});

test("missing and forged resource paths map to stable read errors", async () => {
  const rootPath = mkdtempSync(path.join(os.tmpdir(), "wakeflow-stable-path-"));
  const root = await RootedDirectory.open(rootPath);
  try {
    await expectStableFileReadError(
      () =>
        readStableFile(root, parsePortableResourcePath("missing"), {
          maximumBytes: parseByteCount(1024),
        }),
      "not-found",
      "$resourcePath",
    );
    await expectStableFileReadError(
      () =>
        readStableFile(root, asPortableResourcePath("../escape"), {
          maximumBytes: parseByteCount(1024),
        }),
      "input",
      "$resourcePath",
    );
  } finally {
    await root.close();
    rmSync(rootPath, { recursive: true, force: true });
  }
});

test("readStableFileOrNull returns null only where readStableFile reports not-found", async () => {
  const rootPath = mkdtempSync(path.join(os.tmpdir(), "wakeflow-stable-or-null-"));
  writeFileSync(path.join(rootPath, "present"), "present\n");
  mkdirSync(path.join(rootPath, "directory"));
  const root = await RootedDirectory.open(rootPath);
  try {
    const maximumBytes = parseByteCount(1024);
    const present = await readStableFileOrNull(root, parsePortableResourcePath("present"), {
      maximumBytes,
    });
    deepEqual(Buffer.from(present?.bytes ?? []), Buffer.from("present\n"));
    equal(
      await readStableFileOrNull(root, parsePortableResourcePath("missing"), { maximumBytes }),
      null,
    );
    await expectStableFileReadError(
      () => readStableFileOrNull(root, parsePortableResourcePath("directory"), { maximumBytes }),
      "not-file",
      "$resourcePath",
    );
  } finally {
    await root.close();
    rmSync(rootPath, { recursive: true, force: true });
  }
});

test("hard links remain observable facts rather than a foundation rejection", async () => {
  const rootPath = mkdtempSync(path.join(os.tmpdir(), "wakeflow-stable-link-"));
  const source = path.join(rootPath, "source");
  writeFileSync(source, "shared");
  linkSync(source, path.join(rootPath, "alias"));
  const root = await RootedDirectory.open(rootPath);
  try {
    const result = await readStableFile(root, parsePortableResourcePath("source"), {
      maximumBytes: parseByteCount(1024),
    });
    equal(result.node.linkCount, 2n);
    equal(Buffer.from(result.bytes).toString("utf8"), "shared");
  } finally {
    await root.close();
    rmSync(rootPath, { recursive: true, force: true });
  }
});

test("an already-aborted signal stops before reading", async () => {
  const rootPath = mkdtempSync(path.join(os.tmpdir(), "wakeflow-stable-abort-"));
  writeFileSync(path.join(rootPath, "file"), "content");
  const root = await RootedDirectory.open(rootPath);
  const controller = new AbortController();
  controller.abort(new Error("private abort reason"));
  try {
    await rejects(
      () =>
        readStableFile(root, parsePortableResourcePath("file"), {
          maximumBytes: parseByteCount(1024),
          signal: controller.signal,
        }),
      (error: unknown) =>
        error instanceof OperationAbortedError && !error.message.includes("private abort reason"),
    );
  } finally {
    await root.close();
    rmSync(rootPath, { recursive: true, force: true });
  }
});

test("sourceChanged is computed once, in the constructor: true only for a pinned read whose node is no longer that one, or an unpinned read still changing after its rereads - the lost race a retry can win (L24)", () => {
  const reasons: readonly StableFileReadErrorReason[] = [
    "input",
    "unsupported-platform",
    "root-scope",
    "not-found",
    "symlink",
    "not-file",
    "expectation-changed",
    "too-large",
    "io-failure",
    "source-changed",
    "close-failure",
  ];
  for (const reason of reasons) {
    equal(
      new StableFileReadError(reason, "$x").sourceChanged,
      reason === "expectation-changed" || reason === "source-changed",
      reason,
    );
  }
});
