import { deepEqual, equal, throws } from "node:assert/strict";
import {
  appendFileSync,
  linkSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  renameSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import {
  assertSameInventory,
  parseInventory,
  removeInventoriedTree,
  snapshotLabTree,
} from "../../../tooling/lab/inventory.js";

test("lab inventory refuses added content, same-bytes replacement, links and forged paths before deleting anything", (t) => {
  const base = realpathSync(mkdtempSync(path.join(os.tmpdir(), "wakeflow-lab-inventory-")));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const root = path.join(base, "owned");
  mkdirSync(root);
  const file = path.join(root, "known.txt");
  writeFileSync(file, "known");
  const inventory = snapshotLabTree(root);
  deepEqual(parseInventory(inventory), inventory);
  assertSameInventory(parseInventory(JSON.parse(JSON.stringify(inventory))), inventory);
  writeFileSync(path.join(root, "user.txt"), "unowned");
  throws(() => removeInventoriedTree(root, inventory), /lab-resource-drift/u);
  equal(readFileSync(file, "utf8"), "known");
  rmSync(path.join(root, "user.txt"));
  renameSync(file, path.join(base, "saved.txt"));
  writeFileSync(file, "known");
  throws(() => assertSameInventory(inventory, snapshotLabTree(root)), /lab-resource-drift/u);
  rmSync(file);
  symlinkSync(path.join(base, "saved.txt"), file);
  throws(() => snapshotLabTree(root), /lab-unsafe-file/u);
  rmSync(file);
  linkSync(path.join(base, "saved.txt"), file);
  throws(() => snapshotLabTree(root), /lab-unsafe-file/u);
  for (const value of [
    [],
    [...inventory, inventory[0]],
    [{ ...inventory[0], path: "../outside" }],
    [{ ...inventory[0], path: "/outside" }],
  ])
    throws(() => parseInventory(value), /lab-invalid-inventory/u);
});

test("lab inventory rejects a replaced root and an extra empty directory; exact inventory can be disposed", (t) => {
  const base = realpathSync(mkdtempSync(path.join(os.tmpdir(), "wakeflow-lab-dispose-")));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const root = path.join(base, "owned");
  mkdirSync(root);
  mkdirSync(path.join(root, "nested"));
  writeFileSync(path.join(root, "nested/file.txt"), "owned");
  const inventory = snapshotLabTree(root);
  renameSync(root, path.join(base, "original"));
  symlinkSync(path.join(base, "original"), root);
  throws(() => removeInventoriedTree(root, inventory), /lab-noncanonical-root/u);
  rmSync(root);
  renameSync(path.join(base, "original"), root);
  mkdirSync(path.join(root, "unowned"));
  throws(() => removeInventoriedTree(root, inventory), /lab-resource-drift/u);
  rmSync(path.join(root, "unowned"), { recursive: true });
  removeInventoriedTree(root, inventory);
  throws(() => snapshotLabTree(root), /ENOENT/u);
});

/**
 * 级别 4（维护者工具）：工作区的用量记录（ADR-0034）在 lab 清单里的位置。制品里的服务给每次工具调用往月文件
 * 追加一行，lab 自己的只读 readiness 也不例外，所以清单比对不看这些月文件，清理时把在场的月文件一起删掉；
 * 用量目录里别的东西、别处同名的文件，照旧算漂移。
 */
test("usage month files are left out of the comparison and removed at disposal; anything else beside them still drifts", (t) => {
  const base = realpathSync(mkdtempSync(path.join(os.tmpdir(), "wakeflow-lab-usage-")));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const root = path.join(base, "owned");
  const observations = path.join(
    root,
    "Workspace/.wakeflow-local/runtime/hosts/claude-code/observations",
  );
  const usage = path.join(observations, "usage");
  const hooks = path.join(observations, "hooks");
  mkdirSync(usage, { recursive: true });
  mkdirSync(hooks);
  writeFileSync(path.join(hooks, "record.json"), "{}");
  const sealedMonth = path.join(usage, "calls-2026-11.jsonl");
  const prunedMonth = path.join(usage, "calls-2026-05.jsonl");
  writeFileSync(sealedMonth, '{"v":1}\n');
  writeFileSync(prunedMonth, '{"v":1}\n');
  const inventory = snapshotLabTree(root);
  const drifts = (): void => {
    throws(() => assertSameInventory(inventory, snapshotLabTree(root)), /lab-resource-drift/u);
    throws(() => removeInventoriedTree(root, inventory), /lab-resource-drift/u);
  };

  // 一个月文件长了，一个新的月份出现，一个旧的月份被修剪掉：都还是同一份清单。
  appendFileSync(sealedMonth, '{"v":1}\n{"v":1}\n');
  writeFileSync(path.join(usage, "calls-2026-12.jsonl"), '{"v":1}\n');
  rmSync(prunedMonth);
  assertSameInventory(inventory, snapshotLabTree(root));

  // 用量目录里别的东西照旧是漂移：别的文件，以及名字像月文件的目录。
  writeFileSync(path.join(usage, "notes.txt"), "unowned");
  drifts();
  rmSync(path.join(usage, "notes.txt"));
  mkdirSync(path.join(usage, "calls-2027-01.jsonl"));
  drifts();
  rmSync(path.join(usage, "calls-2027-01.jsonl"), { recursive: true });

  // 别处同名的文件、月文件旁边别的记录的改动，同样是漂移。
  writeFileSync(path.join(hooks, "calls-2026-11.jsonl"), "unowned");
  drifts();
  rmSync(path.join(hooks, "calls-2026-11.jsonl"));
  appendFileSync(path.join(hooks, "record.json"), " ");
  drifts();
  writeFileSync(path.join(hooks, "record.json"), "{}");
  assertSameInventory(inventory, snapshotLabTree(root));

  // 清理：长过的、后来出现的月文件连同整棵树一起删掉，什么都不留下。
  equal(readFileSync(sealedMonth, "utf8").split("\n").length, 4);
  removeInventoriedTree(root, inventory);
  throws(() => snapshotLabTree(root), /ENOENT/u);
});
