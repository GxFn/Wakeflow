import { equal, rejects } from "node:assert/strict";
import { chmodSync, mkdirSync, renameSync, symlinkSync, writeFileSync } from "node:fs";
import path from "node:path";
import { type TestContext, test } from "node:test";

import {
  executeStatusRequest,
  executeVerifyRequest,
} from "../../../src/capabilities/observation/service.js";
import { RootedDirectory } from "../../../src/foundation/filesystem/rooted-directory.js";
import { isWakeflowError } from "../../../src/kernel/error.js";
import {
  createMinimalWakeflowConfig,
  serializeWakeflowConfigFixture,
} from "../../configuration/wakeflow-config.fixture.js";
import { useDisposableDurability } from "../../support/disposable-durability.js";
import { disposableRoot } from "../../support/temp-root.js";
import { CODEX_OBSERVATION_FACADE } from "./observation-facade.fixture.js";

useDisposableDurability();

/**
 * 2 级（能力）：status 与 verify 打开 Ledger 根走各工具共用的那一个打开法（主题 C 批 W，层次计划 §7 A4）。
 * 快照之后 Ledger 的真实路径变了，两个读工具都以 `precondition-failed/ledger-root-alias/$request.root`
 * 拒绝，而不是在另一个目录上观察；放置不在是 `ledger-root-missing`。快照与打开之间没有别的文件操作，
 * 所以"之后"由打开 Ledger 根的那一次 `RootedDirectory.open`（错误位置 `$ledgerRoot`）之前的改名造出来。
 */

/** 只有配置的工作区：Ledger 放在 `../outer/wakeflow-ledger`，上级目录可以整个换掉。 */
function createWorkspace(t: TestContext): Readonly<{ root: string; outer: string }> {
  const base = disposableRoot(t, "wakeflow-observation-ledger-root-");
  const root = path.join(base, "WakeflowProgram");
  const outer = path.join(base, "outer");
  mkdirSync(root);
  mkdirSync(path.join(base, "ProductA"));
  mkdirSync(path.join(outer, "wakeflow-ledger"), { recursive: true });
  const value = createMinimalWakeflowConfig();
  value.storage = { ledgerRoot: "../outer/wakeflow-ledger" };
  const configPath = path.join(root, "wakeflow.config.json");
  writeFileSync(configPath, serializeWakeflowConfigFixture(value));
  chmodSync(configPath, 0o644);
  return { root, outer };
}

/** 下一次打开 Ledger 根之前把它的上级目录换成指向别处的链接（快照已经读完）。 */
function aliasLedgerOnNextOpen(t: TestContext, outer: string): void {
  const original = RootedDirectory.open;
  let armed = true;
  t.mock.method(RootedDirectory, "open", async (...args: Parameters<typeof original>) => {
    if (armed && args[1] === "$ledgerRoot") {
      armed = false;
      renameSync(outer, `${outer}-moved`);
      symlinkSync(`${outer}-moved`, outer);
    }
    return original.apply(RootedDirectory, args);
  });
}

function refusedAs(reason: string) {
  return (error: unknown) => {
    if (!isWakeflowError(error)) return false;
    equal(
      `${error.code}/${error.reason}/${error.path}`,
      `precondition-failed/${reason}/$request.root`,
    );
    return true;
  };
}

test("status 与 verify 在快照之后 Ledger 真实路径变了时以 ledger-root-alias 拒绝；Ledger 放置不在是 ledger-root-missing", async (t) => {
  const status = createWorkspace(t);
  aliasLedgerOnNextOpen(t, status.outer);
  await rejects(
    executeStatusRequest(CODEX_OBSERVATION_FACADE, { root: status.root }),
    refusedAs("ledger-root-alias"),
  );

  const verify = createWorkspace(t);
  t.mock.restoreAll();
  aliasLedgerOnNextOpen(t, verify.outer);
  await rejects(
    executeVerifyRequest(CODEX_OBSERVATION_FACADE, { root: verify.root }),
    refusedAs("ledger-root-alias"),
  );

  const missing = createWorkspace(t);
  t.mock.restoreAll();
  renameSync(missing.outer, `${missing.outer}-moved`);
  await rejects(
    executeStatusRequest(CODEX_OBSERVATION_FACADE, { root: missing.root }),
    refusedAs("ledger-root-missing"),
  );
});
