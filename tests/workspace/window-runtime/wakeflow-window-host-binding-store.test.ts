import { deepEqual, equal, ok, rejects } from "node:assert/strict";
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";
import { type TestContext, test } from "node:test";

import { parseWakeflowConfig } from "../../../src/configuration/wakeflow-config.js";
import { parseWakeflowDurableIdOfKind } from "../../../src/contracts/identity/wakeflow-durable-id.js";
import { parseWakeflowWindowHostBindingId } from "../../../src/contracts/identity/wakeflow-window-host-binding-id.js";
import { readDeterministicJsonFile } from "../../../src/foundation/filesystem/deterministic-json-file.js";
import { DurableAtomicFileWriteError } from "../../../src/foundation/filesystem/durable-atomic-file-write-contract.js";
import { materializeDirectoryPath } from "../../../src/foundation/filesystem/durable-directory-materialization.js";
import { ExactRegularFileUnlinkError } from "../../../src/foundation/filesystem/exact-regular-file-unlink.js";
import { parsePortableResourcePath } from "../../../src/foundation/filesystem/portable-resource-path.js";
import { RootedDirectory } from "../../../src/foundation/filesystem/rooted-directory.js";
import { parseByteCount } from "../../../src/foundation/numeric/byte-count.js";
import { parseUtcInstant } from "../../../src/foundation/time/utc-instant.js";
import { CLAUDE_CODE_HOST } from "../../../src/hosts/claude-code/claude-code-host.js";
import {
  resolveWakeflowHostView,
  type WakeflowHostView,
} from "../../../src/workspace/host/wakeflow-host.js";
import {
  createWakeflowWindowHostBinding,
  renderWakeflowWindowHostBinding,
  type WakeflowWindowHostBinding,
} from "../../../src/workspace/window-runtime/wakeflow-window-host-binding.js";
import {
  createWakeflowWindowHostBindingInStore,
  inspectWakeflowWindowHostBindingInventory,
  replaceWakeflowWindowHostBindingInStore,
  retireWakeflowWindowHostBindingInStore,
  type WakeflowWindowHostBindingStoreAuthority,
  WakeflowWindowHostBindingStoreError,
  withWakeflowWindowHostBindingStore,
} from "../../../src/workspace/window-runtime/wakeflow-window-host-binding-store.js";
import { compileWakeflowWindowHostBindingStoreAuthority } from "../../../src/workspace/window-runtime/wakeflow-window-host-binding-store-authority.js";
import { parseWakeflowWindowHostHandle } from "../../../src/workspace/window-runtime/wakeflow-window-host-identity-profile.js";
import { compileWakeflowWindowLaunchIntents } from "../../../src/workspace/window-runtime/wakeflow-window-launch-intent.js";
import { publishFreshWakeflowWindowRuntime } from "../../../src/workspace/window-runtime/wakeflow-window-runtime-fresh-publication.js";
import { wakeflowWindowHostBindingRef } from "../../../src/workspace/wakeflow-window-runtime-paths.js";
import { createMinimalWakeflowConfig } from "../../configuration/wakeflow-config.fixture.js";
import { useDisposableDurability } from "../../support/disposable-durability.js";
import { disposableRoot } from "../../support/temp-root.js";
import { materializeFixtureOperationScope } from "../../support/workspace-operation-scope.fixture.js";

useDisposableDurability();

/**
 * 1 级（组件；所在目录的缺省是 2 级，这里只在一次性根上读写一个存储模块，不经公共工具或维护事务）：
 * 绑定存储自己的替换与退役（1.4.11，open-items L31 的写入一半：此前端点直接写替换与退役，
 * 传输退役另删一次）。在一次性根上发布宿主运行时、经存储登记一个窗口，然后在存储的锁内：
 * - 替换按调用方在锁内读到的源核对，文件是给定 Binding 的完整渲染——`launch` 里那张开放的取值表多出的名字照样
 *   写下（下一批要往里写两个名字），登记表随后读得出新的一代；源在读之后变了，以写原语自己的错误拒绝，文件不动。
 * - 替换值写下之前按读者的规矩准入（登记表整库读取，一份读不了全库失败）：读不回的值（取值表里不合文法的名字）、
 *   别的 Program 的值，以存储自己的 `write` 拒绝，文件不动、登记表照常读得出。
 * - 退役按调用方观察到的节点删除，登记表随后为空；节点换过，以删除原语自己的错误拒绝，文件不动。
 * 两种失败都不包进存储的错误：调用方各自命名它们（端点的 `binding-replace`、`binding-retire`，传输退役的
 * `effect`），公开拒绝的 `causeReason` 读的是原语的原因。端点与传输退役照旧的行为由它们自己的测试守着。
 */

const PRODUCT = parseWakeflowDurableIdOfKind(
  "window_88888888-8888-4888-8888-888888888888",
  "window",
);
const REGISTERED_AT = parseUtcInstant("2026-12-02T09:00:00.000Z");
const REPLACED_AT = parseUtcInstant("2026-12-02T09:05:00.000Z");
const FIRST_UUID = "11111111-1111-4111-8111-111111111111";
const SECOND_UUID = "22222222-2222-4222-8222-222222222222";

interface StoreFixture {
  readonly root: RootedDirectory;
  readonly path: string;
  readonly view: Readonly<WakeflowHostView>;
  readonly authority: Readonly<WakeflowWindowHostBindingStoreAuthority>;
  readonly binding: Readonly<WakeflowWindowHostBinding>;
  readonly file: string;
}

/** 一次性根上的最小工作区：锁目录、宿主运行时，与经存储登记的产品窗口。 */
async function storeFixture(t: TestContext): Promise<StoreFixture> {
  const absolutePath = disposableRoot(t, "wakeflow-binding-store-");
  materializeFixtureOperationScope(absolutePath);
  const root = await RootedDirectory.open(absolutePath);
  t.after(() => root.close());
  await materializeDirectoryPath(root, parsePortableResourcePath(".wakeflow-local/runtime"), {
    mode: 0o700,
  });
  const config = parseWakeflowConfig(createMinimalWakeflowConfig());
  const view = resolveWakeflowHostView(CLAUDE_CODE_HOST, config);
  await publishFreshWakeflowWindowRuntime(root, config, view.resourceProfile, {
    recoveringFreshPublication: false,
  });
  const authority = compileWakeflowWindowHostBindingStoreAuthority(
    config,
    view.resourceProfile,
    view.identityProfile,
  );
  const intent = compileWakeflowWindowLaunchIntents(config, view.resourceProfile).intents.find(
    (entry) => entry.windowId === PRODUCT,
  );
  if (intent === undefined) throw new Error("Expected the product window's launch intent.");
  const bindingRef = wakeflowWindowHostBindingRef(view.resourceProfile, PRODUCT);
  const binding = await withWakeflowWindowHostBindingStore(
    root,
    authority,
    { uuidFactory: () => FIRST_UUID, wallClock: () => REGISTERED_AT },
    (store) =>
      createWakeflowWindowHostBindingInStore(
        root,
        {
          ...authority,
          windowId: PRODUCT,
          bindingRef,
          launchIntentDigest: intent.intentDigest,
          handle: parseWakeflowWindowHostHandle(view.identityProfile, {
            kind: view.identityProfile.handleKind,
            value: `session-${FIRST_UUID}`,
          }),
          observedAt: REGISTERED_AT,
        },
        store,
      ),
  );
  return Object.freeze({
    root,
    path: absolutePath,
    view,
    authority,
    binding,
    file: path.join(absolutePath, ...bindingRef.split("/")),
  });
}

/** 下一代：新的标识与登记时刻，启动取值的开放映射里带着今天没有人写的名字。 */
function nextGeneration(fixture: StoreFixture): Readonly<WakeflowWindowHostBinding> {
  return createWakeflowWindowHostBinding(
    {
      programId: fixture.binding.programId,
      hostId: fixture.binding.hostId,
      windowId: fixture.binding.windowId,
      bindingId: parseWakeflowWindowHostBindingId(`window_binding_${SECOND_UUID}`),
      handle: parseWakeflowWindowHostHandle(fixture.view.identityProfile, {
        kind: fixture.view.identityProfile.handleKind,
        value: `session-${SECOND_UUID}`,
      }),
      launchIntentDigest: fixture.binding.source.launchIntentDigest,
      observedAt: REPLACED_AT,
      registeredAt: REPLACED_AT,
      launch: {
        executionDigest: fixture.binding.source.launchIntentDigest,
        values: { carriedEffort: "high", carriedPermissionMode: "default", model: null },
        hostVersion: null,
      },
    },
    fixture.view.identityProfile,
  );
}

async function readSource(fixture: StoreFixture) {
  return readDeterministicJsonFile(
    fixture.root,
    wakeflowWindowHostBindingRef(fixture.view.resourceProfile, PRODUCT),
    { maximumBytes: parseByteCount(64 * 1024) },
  );
}

test("替换在锁内按读到的源写下给定 Binding 的完整渲染：开放取值表里多出的名字照样写下，登记表读出新的一代", async (t) => {
  const fixture = await storeFixture(t);
  const replacement = nextGeneration(fixture);
  await withWakeflowWindowHostBindingStore(fixture.root, fixture.authority, {}, async (store) => {
    const source = await readSource(fixture);
    await replaceWakeflowWindowHostBindingInStore(
      fixture.root,
      { ...fixture.authority, source, binding: replacement },
      store,
    );
  });
  equal(readFileSync(fixture.file, "utf8"), renderWakeflowWindowHostBinding(replacement));
  const inventory = await inspectWakeflowWindowHostBindingInventory(
    fixture.root,
    fixture.authority,
  );
  deepEqual(
    inventory.bindings.map((binding) => [binding.bindingId, binding.launch?.values]),
    [
      [
        replacement.bindingId,
        { carriedEffort: "high", carriedPermissionMode: "default", model: null },
      ],
    ],
  );
});

test("替换的源在读之后变了：以写原语自己的错误拒绝（不包进存储的错误），文件不动", async (t) => {
  const fixture = await storeFixture(t);
  const replacement = nextGeneration(fixture);
  const before = readFileSync(fixture.file, "utf8");
  await withWakeflowWindowHostBindingStore(fixture.root, fixture.authority, {}, async (store) => {
    const source = await readSource(fixture);
    // 读之后、写之前，文件被锁外的写者换成同样字节的另一个节点：按源核对的替换必须认出它。
    const stray = `${fixture.file}.stray`;
    writeFileSync(stray, before, { mode: 0o600 });
    renameSync(stray, fixture.file);
    await rejects(
      replaceWakeflowWindowHostBindingInStore(
        fixture.root,
        { ...fixture.authority, source, binding: replacement },
        store,
      ),
      (error: unknown) => error instanceof DurableAtomicFileWriteError,
    );
  });
  equal(readFileSync(fixture.file, "utf8"), before);
});

test("替换值写下之前按读者的规矩准入：读不回的值与别的 Program 的值以存储的 write 拒绝，文件不动，登记表照常读得出", async (t) => {
  const fixture = await storeFixture(t);
  const valid = nextGeneration(fixture);
  const before = readFileSync(fixture.file, "utf8");
  const unreadable: Readonly<WakeflowWindowHostBinding> = {
    ...valid,
    launch: {
      executionDigest: fixture.binding.source.launchIntentDigest,
      values: { "Not A Name": "high" },
      hostVersion: null,
    },
  };
  const foreign: Readonly<WakeflowWindowHostBinding> = {
    ...valid,
    programId: parseWakeflowDurableIdOfKind(
      "program_99999999-9999-4999-8999-999999999999",
      "program",
    ),
  };
  for (const binding of [unreadable, foreign]) {
    await withWakeflowWindowHostBindingStore(fixture.root, fixture.authority, {}, async (store) => {
      const source = await readSource(fixture);
      await rejects(
        replaceWakeflowWindowHostBindingInStore(
          fixture.root,
          { ...fixture.authority, source, binding },
          store,
        ),
        (error: unknown) =>
          error instanceof WakeflowWindowHostBindingStoreError && error.reason === "write",
      );
    });
    equal(readFileSync(fixture.file, "utf8"), before);
  }
  deepEqual(
    (await inspectWakeflowWindowHostBindingInventory(fixture.root, fixture.authority)).bindings.map(
      (binding) => binding.bindingId,
    ),
    [fixture.binding.bindingId],
  );
});

test("退役在锁内按观察到的节点删除这份 Binding，登记表随后为空；节点换过则以删除原语自己的错误拒绝，文件不动", async (t) => {
  const fixture = await storeFixture(t);
  const before = readFileSync(fixture.file, "utf8");
  await withWakeflowWindowHostBindingStore(fixture.root, fixture.authority, {}, async (store) => {
    const source = await readSource(fixture);
    const stray = `${fixture.file}.stray`;
    writeFileSync(stray, before, { mode: 0o600 });
    renameSync(stray, fixture.file);
    await rejects(
      retireWakeflowWindowHostBindingInStore(
        fixture.root,
        { ...fixture.authority, windowId: PRODUCT, node: source.node },
        store,
      ),
      (error: unknown) => error instanceof ExactRegularFileUnlinkError,
    );
  });
  equal(readFileSync(fixture.file, "utf8"), before);

  await withWakeflowWindowHostBindingStore(fixture.root, fixture.authority, {}, async (store) => {
    const source = await readSource(fixture);
    await retireWakeflowWindowHostBindingInStore(
      fixture.root,
      { ...fixture.authority, windowId: PRODUCT, node: source.node },
      store,
    );
  });
  ok(!existsSync(fixture.file));
  deepEqual(
    (await inspectWakeflowWindowHostBindingInventory(fixture.root, fixture.authority)).bindings,
    [],
  );
});
