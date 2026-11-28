import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { TestContext } from "node:test";

import { filesystemMutation } from "../../../src/foundation/filesystem/filesystem-mutation.js";

/**
 * 提交之后的读（主题 C 批 N，G17）用的故障缝：下一次把提交链接进某个 Demand 的
 * `event-sourcing/commits/` 之后，把同一目录里第 `sequence` 条提交的一个摘要字符换掉（字节数不变）。
 * 追加本身只读前一条提交与流索引，Demand 根的加载读快照、锚点提交与第 1 条，所以它们都不受影响；
 * 从第 1 条起完整重读的结果审查快照在这一条上断开。返回把那条提交复原的函数。
 */
export function damageCommitAfterNextAppend(t: TestContext, sequence: number): () => void {
  const link = filesystemMutation.link;
  let damaged: Readonly<{ file: string; bytes: string }> | null = null;
  t.mock.method(filesystemMutation, "link", async (existing: string, target: string) => {
    await link.call(filesystemMutation, existing, target);
    const commits = path.dirname(target);
    if (damaged !== null || !commits.endsWith(path.join("event-sourcing", "commits"))) return;
    const name = readdirSync(commits).sort()[sequence - 1];
    if (name === undefined) throw new Error(`The stream has no commit ${sequence}.`);
    const file = path.join(commits, name);
    const bytes = readFileSync(file, "utf8");
    const digest = /sha256:[0-9a-f]{64}/u.exec(bytes);
    if (digest === null) throw new Error("The commit carries no digest to damage.");
    const at = digest.index + digest[0].length - 1;
    const flipped = bytes[at] === "0" ? "1" : "0";
    writeFileSync(file, `${bytes.slice(0, at)}${flipped}${bytes.slice(at + 1)}`);
    damaged = Object.freeze({ file, bytes });
  });
  return () => {
    if (damaged === null) throw new Error("No commit was appended after the seam was installed.");
    writeFileSync(damaged.file, damaged.bytes);
  };
}
