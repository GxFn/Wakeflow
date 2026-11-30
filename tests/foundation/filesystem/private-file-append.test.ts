/**
 * 级别 1（组件）：往根内一份私有文件末尾追加一条记录的原语（ADR-0034），在一次性根上。
 *
 * 钉住的是它恰好这么多：文件不在时以 0600 建出来，在时把给的字节原样接在末尾；不写的情形恰好四种——
 * 目标是符号链接、不是普通文件、追加之后会超过上限、打开或写入失败——都作为结果返回，不抛出，也不留下
 * 任何字节；父目录不在单列一种，从不替调用方建目录。每次追加只经改动目录项的接缝一次（`openAppend`）。
 */
import { deepEqual, equal } from "node:assert/strict";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  readFileSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { type TestContext, test } from "node:test";

import { filesystemMutation } from "../../../src/foundation/filesystem/filesystem-mutation.js";
import { parsePortableResourcePath } from "../../../src/foundation/filesystem/portable-resource-path.js";
import { appendToPrivateFile } from "../../../src/foundation/filesystem/private-file-append.js";
import { RootedDirectory } from "../../../src/foundation/filesystem/rooted-directory.js";
import { encodeUtf8 } from "../../../src/foundation/text/utf8.js";
import { DISPOSABLE_ROOT_OPTIONS } from "../../support/prepared-workspace.js";
import { disposableRoot } from "../../support/temp-root.js";

const FILE = parsePortableResourcePath("records/calls.jsonl", "$test");
const LIMIT = { maximumBytes: 64 } as const;

async function fixture(t: TestContext): Promise<{ root: RootedDirectory; file: string }> {
  const base = disposableRoot(t, "wakeflow-private-append-");
  mkdirSync(path.join(base, "records"), { mode: 0o700 });
  const root = await RootedDirectory.open(base, "$root", DISPOSABLE_ROOT_OPTIONS);
  t.after(() => root.close());
  return { root, file: path.join(base, "records", "calls.jsonl") };
}

test("文件不在时以 0600 建出来，之后每次把给的字节原样接在末尾", async (t) => {
  const { root, file } = await fixture(t);
  equal(await appendToPrivateFile(root, FILE, encodeUtf8('{"n":1}\n'), LIMIT), "appended");
  equal(statSync(file).mode & 0o777, 0o600);
  equal(await appendToPrivateFile(root, FILE, encodeUtf8('{"n":2}\n'), LIMIT), "appended");
  equal(readFileSync(file, "utf8"), '{"n":1}\n{"n":2}\n');
});

test("已有文件的权限位不被改动，内容不被截断", async (t) => {
  const { root, file } = await fixture(t);
  writeFileSync(file, "kept\n", { mode: 0o640 });
  chmodSync(file, 0o640);
  equal(await appendToPrivateFile(root, FILE, encodeUtf8("next\n"), LIMIT), "appended");
  equal(readFileSync(file, "utf8"), "kept\nnext\n");
  equal(statSync(file).mode & 0o777, 0o640);
});

test("每次追加只经接缝一次：一次 openAppend，没有别的目录项变化", async (t) => {
  const { root } = await fixture(t);
  const calls: string[] = [];
  for (const name of Object.keys(filesystemMutation) as (keyof typeof filesystemMutation)[]) {
    const original = filesystemMutation[name] as (...args: unknown[]) => Promise<unknown>;
    t.mock.method(filesystemMutation, name, async (...args: unknown[]) => {
      calls.push(name);
      return await original(...args);
    });
  }
  equal(await appendToPrivateFile(root, FILE, encodeUtf8("a\n"), LIMIT), "appended");
  equal(await appendToPrivateFile(root, FILE, encodeUtf8("b\n"), LIMIT), "appended");
  deepEqual(calls, ["openAppend", "openAppend"]);
});

test("父目录不在：返回 parent-missing，不建目录也不建文件", async (t) => {
  const { root } = await fixture(t);
  const missing = parsePortableResourcePath("absent/calls.jsonl", "$test");
  equal(await appendToPrivateFile(root, missing, encodeUtf8("a\n"), LIMIT), "parent-missing");
  equal(existsSync(path.join(root.absolutePath, "absent")), false);
});

test("目标是符号链接：不跟随，返回 symbolic-link，链接指向的文件一个字节不变", async (t) => {
  const { root, file } = await fixture(t);
  const elsewhere = path.join(root.absolutePath, "elsewhere.txt");
  writeFileSync(elsewhere, "untouched\n");
  symlinkSync(elsewhere, file);
  equal(await appendToPrivateFile(root, FILE, encodeUtf8("a\n"), LIMIT), "symbolic-link");
  equal(readFileSync(elsewhere, "utf8"), "untouched\n");
});

test("悬空的符号链接同样不跟随：不在链接指向的位置建出文件", async (t) => {
  const { root, file } = await fixture(t);
  const elsewhere = path.join(root.absolutePath, "never-created.txt");
  symlinkSync(elsewhere, file);
  equal(await appendToPrivateFile(root, FILE, encodeUtf8("a\n"), LIMIT), "symbolic-link");
  equal(existsSync(elsewhere), false);
});

test("目标是目录：返回 not-regular-file，目录原样", async (t) => {
  const { root, file } = await fixture(t);
  mkdirSync(file);
  equal(await appendToPrivateFile(root, FILE, encodeUtf8("a\n"), LIMIT), "not-regular-file");
  equal(statSync(file).isDirectory(), true);
});

test("追加之后会超过上限：返回 over-limit，文件不变；恰好到上限的那一次仍然写", async (t) => {
  const { root, file } = await fixture(t);
  writeFileSync(file, "x".repeat(60), { mode: 0o600 });
  equal(await appendToPrivateFile(root, FILE, encodeUtf8("12345"), LIMIT), "over-limit");
  equal(statSync(file).size, 60);
  equal(await appendToPrivateFile(root, FILE, encodeUtf8("1234"), LIMIT), "appended");
  equal(statSync(file).size, 64);
  equal(await appendToPrivateFile(root, FILE, encodeUtf8("1"), LIMIT), "over-limit");
});

test("打开失败（文件只读）：返回 write-failed，文件不变", async (t) => {
  const { root, file } = await fixture(t);
  writeFileSync(file, "kept\n", { mode: 0o400 });
  chmodSync(file, 0o400);
  equal(await appendToPrivateFile(root, FILE, encodeUtf8("a\n"), LIMIT), "write-failed");
  equal(readFileSync(file, "utf8"), "kept\n");
});

test("写入失败：返回 write-failed，句柄照样关闭", async (t) => {
  const { root, file } = await fixture(t);
  let closed = 0;
  const openAppend = filesystemMutation.openAppend;
  t.mock.method(
    filesystemMutation,
    "openAppend",
    async (target: string, flags: number, mode: number) => {
      const handle = await openAppend.call(filesystemMutation, target, flags, mode);
      t.mock.method(handle, "write", async () => {
        throw Object.assign(new Error("no space"), { code: "ENOSPC" });
      });
      const close = handle.close.bind(handle);
      t.mock.method(handle, "close", async () => {
        closed += 1;
        await close();
      });
      return handle;
    },
  );
  equal(await appendToPrivateFile(root, FILE, encodeUtf8("a\n"), LIMIT), "write-failed");
  equal(closed, 1);
  equal(readFileSync(file, "utf8"), "");
});

test("只写下一部分字节算作 write-failed", async (t) => {
  const { root } = await fixture(t);
  const openAppend = filesystemMutation.openAppend;
  t.mock.method(
    filesystemMutation,
    "openAppend",
    async (target: string, flags: number, mode: number) => {
      const handle = await openAppend.call(filesystemMutation, target, flags, mode);
      t.mock.method(handle, "write", async () => ({ bytesWritten: 1, buffer: new Uint8Array(1) }));
      return handle;
    },
  );
  equal(await appendToPrivateFile(root, FILE, encodeUtf8("abc\n"), LIMIT), "write-failed");
});
