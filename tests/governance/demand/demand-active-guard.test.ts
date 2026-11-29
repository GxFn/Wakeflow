/**
 * Level 1 (component): 活动 Demand 守卫在一次性工作区上的判定（ADR-0011 D7，ADR-0010 D3）——身份记录读不出
 * 时落到归档的 pod（W19）、中止不被说成 pod-busy、根外的旧事务目录不占 pod（ADR-0031），看板上那份
 * claimed 状态读不稳时以可重试的冲突拒绝、不当作没有占用（B20），以及生命周期的残留（B21）：包已经归档而根
 * 还在时根照样占着它的 pod，不属于这里任何 Demand 的日志与日志目录里外来的条目占着每一个 pod
 * （`pod-lifecycle-residue`，前者带 `details.demandId`）。
 */
import { deepEqual, equal, rejects } from "node:assert/strict";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";

import { parseWakeflowDurableIdOfKind } from "../../../src/contracts/identity/wakeflow-durable-id.js";
import { RootedDirectory } from "../../../src/foundation/filesystem/rooted-directory.js";
import { parseUtcInstant } from "../../../src/foundation/time/utc-instant.js";
import { createDemandAuthority } from "../../../src/governance/demand/model/demand-authority.js";
import { createDemandIdentity } from "../../../src/governance/demand/model/demand-identity.js";
import {
  assertNoActiveDemand,
  readDemandPodId,
} from "../../../src/governance/demand/publication/demand-active-guard.js";
import { publishDemandFromPackage } from "../../../src/governance/demand/publication/demand-event-sourcing-publication-service.js";
import { createDemandEventSourcingPublicationTransaction } from "../../../src/governance/demand/publication/demand-event-sourcing-publication-transaction.js";
import {
  DEMAND_PUBLICATION_STAGES_ROOT_REF,
  DEMAND_PUBLICATION_TRANSACTIONS_ROOT_REF,
} from "../../../src/governance/demand/publication/demand-publication-paths.js";
import { WakeflowError } from "../../../src/kernel/error.js";
import {
  DEMAND_LIFECYCLE_JOURNALS_ROOT_REF,
  demandFinalRootRef,
  REQUIREMENT_BOARD_ROOT_REF,
} from "../../../src/kernel/layout.js";
import { LedgerAuthorityStore } from "../../../src/governance/ledger/ledger-authority-store.js";
import {
  archiveRequirementClaim,
  readRequirementClaimState,
  replaceRequirementClaimStateFile,
} from "../../../src/governance/ledger/requirement-board.js";
import { createLedgerAuthorityMemberReference } from "../../../src/governance/ledger/ledger-authority-reader.js";
import { materializeActiveLayout } from "../../../src/kernel/active-layout.js";
import { OperationAbortedError } from "../../../src/foundation/node/abort-signal.js";
import {
  createMinimalWakeflowConfig,
  serializeWakeflowConfigFixture,
} from "../../configuration/wakeflow-config.fixture.js";
import { useDisposableDurability } from "../../support/disposable-durability.js";
import { publishFixtureRequirement } from "../ledger/requirement-package.fixture.js";
import { placePendingClaimState, requirementLineageOf } from "./requirement-board.fixture.js";

useDisposableDurability();

const CREATED_AT = parseUtcInstant("2026-08-26T10:00:00.000Z");
const OWNER_POD_ID = "pod_99999999-9999-4999-8999-999999999999";
const OTHER_POD_ID = "pod_aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const ACTIVE_DEMAND_ID = parseWakeflowDurableIdOfKind(
  "demand_22222222-2222-4222-8222-222222222222",
  "demand",
);

/**
 * 看板上一个已认领、未到终态、属于 OWNER_POD_ID 的 Demand。工作区带最小配置，账本根指向 `../ledger`，
 * 让 `readDemandPodId` 的归档分支能打开账本。
 */
async function activeDemandWorkspace() {
  const fixtureRoot = realpathSync(mkdtempSync(path.join(os.tmpdir(), "wakeflow-active-guard-")));
  const workspacePath = path.join(fixtureRoot, "workspace");
  const ledgerPath = path.join(fixtureRoot, "ledger");
  mkdirSync(workspacePath, { mode: 0o700 });
  mkdirSync(ledgerPath, { mode: 0o700 });
  const config = createMinimalWakeflowConfig();
  config.storage = { ledgerRoot: "../ledger" };
  const configPath = path.join(workspacePath, "wakeflow.config.json");
  writeFileSync(configPath, serializeWakeflowConfigFixture(config), { mode: 0o644 });
  chmodSync(configPath, 0o644);
  const workspaceRoot = await RootedDirectory.open(workspacePath);
  const ledgerRoot = await RootedDirectory.open(ledgerPath);
  await materializeActiveLayout(workspaceRoot, { recovering: false });
  const ledgerStore = new LedgerAuthorityStore(ledgerRoot);
  await ledgerStore.initialize({ freshLedger: true });
  const loaded = await publishFixtureRequirement(ledgerStore);
  const claim = await placePendingClaimState(workspaceRoot, loaded);
  const identity = createDemandIdentity(
    {
      programId: parseWakeflowDurableIdOfKind(
        "program_11111111-1111-4111-8111-111111111111",
        "program",
      ),
      demandId: ACTIVE_DEMAND_ID,
      title: "Active Guard",
      goal: "占用一个 pod",
      completionDefinition: "保持活动",
      demandType: "requirement",
      source: requirementLineageOf(loaded),
      podId: OWNER_POD_ID,
    },
    { clock: () => CREATED_AT },
  );
  await publishDemandFromPackage(
    workspaceRoot,
    ledgerStore,
    createDemandEventSourcingPublicationTransaction({
      identity,
      authority: createDemandAuthority(identity, {
        authorityRefs: loaded.documents.map((document) =>
          createLedgerAuthorityMemberReference(loaded, document.path),
        ),
        testingDecision: {
          mode: "controller-only",
          summary: "聚焦测试",
          environmentMemberRef: null,
        },
      }),
      eventId: parseWakeflowDurableIdOfKind(
        "demand-event_44444444-4444-4444-8444-444444444444",
        "demand-event",
      ),
      commitId: parseWakeflowDurableIdOfKind(
        "demand-event-commit_77777777-7777-4777-8777-777777777777",
        "demand-event-commit",
      ),
      recordedAt: CREATED_AT,
      expectedClaimStateDigest: claim.digest,
    }),
  );
  return {
    workspaceRoot,
    ledgerPath,
    requirementId: loaded.record.requirementId,
    async cleanup() {
      await workspaceRoot.close();
      await ledgerRoot.close();
      rmSync(fixtureRoot, { recursive: true, force: true });
    },
  };
}

/** 一个真实 AbortSignal，从第 `abortFrom` 次读取 `aborted` 起报告已中止，并记录每次读取的调用栈。 */
function scriptedSignal(abortFrom: number) {
  const stacks: string[] = [];
  const signal = new AbortController().signal;
  Object.defineProperty(signal, "aborted", {
    get: () => {
      stacks.push(new Error("probe").stack ?? "");
      return stacks.length > abortFrom;
    },
  });
  return { signal, stacks };
}

test("活动根在而身份记录读不出时 readDemandPodId 落到归档清单记下的 pod，没有归档仍为 null（W19）", async () => {
  const workspace = await activeDemandWorkspace();
  try {
    const demandRoot = path.join(
      workspace.workspaceRoot.absolutePath,
      ...demandFinalRootRef(ACTIVE_DEMAND_ID).split("/"),
    );
    equal(await readDemandPodId(workspace.workspaceRoot, ACTIVE_DEMAND_ID), OWNER_POD_ID);
    // 删根中断留下的残根：身份记录已删，其余仍在。
    rmSync(path.join(demandRoot, "identity.json"));
    equal(await readDemandPodId(workspace.workspaceRoot, ACTIVE_DEMAND_ID), null);
    const archive = path.join(workspace.ledgerPath, "archives", ACTIVE_DEMAND_ID, "0000000002");
    mkdirSync(archive, { recursive: true });
    writeFileSync(
      path.join(archive, "manifest.json"),
      serializeWakeflowConfigFixture({
        kind: "WakeflowDemandArchiveManifest",
        outcome: "completed",
        archivedAt: "2026-08-26T11:00:00.000Z",
        terminalEvent: {
          eventId: "demand-event_55555555-5555-4555-8555-555555555555",
          streamRevision: 2,
          commitId: "demand-event-commit_88888888-8888-4888-8888-888888888888",
        },
        manifestDigest: `sha256:${"0".repeat(64)}`,
        podId: OWNER_POD_ID,
      }),
    );
    equal(await readDemandPodId(workspace.workspaceRoot, ACTIVE_DEMAND_ID), OWNER_POD_ID);
    equal(existsSync(demandRoot), true, "readDemandPodId must not touch the residual root");
  } finally {
    await workspace.cleanup();
  }
});

test("活动守卫在读取身份记录时被中止报告io-failure/aborted而不是pod-busy", async () => {
  const workspace = await activeDemandWorkspace();
  try {
    // 校准：不中止时，另一个 pod 的守卫通过；找出身份记录读取第一次检查信号的位置。
    const calibration = scriptedSignal(Number.POSITIVE_INFINITY);
    await assertNoActiveDemand(workspace.workspaceRoot, calibration.signal, null, OTHER_POD_ID);
    const identityCheck = calibration.stacks.findIndex((stack) => stack.includes("identityPodId"));
    equal(identityCheck > 0, true);

    const scripted = scriptedSignal(identityCheck);
    await rejects(
      assertNoActiveDemand(workspace.workspaceRoot, scripted.signal, null, OTHER_POD_ID),
      OperationAbortedError,
    );
    equal(scripted.stacks[identityCheck]?.includes("identityPodId"), true);
  } finally {
    await workspace.cleanup();
  }
});

test("根外的事务目录不再被读：1.3 留在那里的任何东西都不占 pod（ADR-0031，5a 的 B 行）", async () => {
  const workspace = await activeDemandWorkspace();
  try {
    // 1.4 起一次创建落盘的记录只有暂存根或 Demand 根里的发布标记；这个目录还在布局里，但守卫不看它。
    const transactions = path.join(
      workspace.workspaceRoot.absolutePath,
      ...DEMAND_PUBLICATION_TRANSACTIONS_ROOT_REF.split("/"),
    );
    mkdirSync(transactions, { recursive: true, mode: 0o700 });
    const sidecar = path.join(transactions, "demand_33333333-3333-4333-8333-333333333333.json");
    writeFileSync(sidecar, "{}", { mode: 0o600 });
    writeFileSync(path.join(transactions, "stray.json"), "{}", { mode: 0o600 });
    await assertNoActiveDemand(workspace.workspaceRoot, undefined, null, OTHER_POD_ID);
    equal(existsSync(sidecar), true);

    // 没有标记的暂存根什么都没有记下，同样不占 pod。
    mkdirSync(
      path.join(
        workspace.workspaceRoot.absolutePath,
        ...DEMAND_PUBLICATION_STAGES_ROOT_REF.split("/"),
        "demand_33333333-3333-4333-8333-333333333333",
      ),
      { recursive: true, mode: 0o700 },
    );
    await assertNoActiveDemand(workspace.workspaceRoot, undefined, null, OTHER_POD_ID);
  } finally {
    await workspace.cleanup();
  }
});

test("看板上 claimed 的那一份在每次重读之间都被重新提交：守卫以可重试的 concurrency-conflict/claim-state-changed 拒绝，不当作没有占用（B20）", async (t) => {
  const workspace = await activeDemandWorkspace();
  try {
    // 校准：读得稳时，同一个 pod 的守卫报 pod-busy。
    await rejects(
      assertNoActiveDemand(workspace.workspaceRoot, undefined, null, OWNER_POD_ID),
      (error: unknown) => error instanceof WakeflowError && error.reason === "pod-busy",
    );
    const board = path.join(workspace.workspaceRoot.absolutePath, REQUIREMENT_BOARD_ROOT_REF);
    const name = readdirSync(board).find((entry) => entry.startsWith("requirement_"));
    if (name === undefined) throw new Error("Expected the claimed state on the board.");
    const file = path.join(board, name);
    const ref = `${REQUIREMENT_BOARD_ROOT_REF}/${name}`;
    const inspect = RootedDirectory.prototype.inspectExistingResource;
    // 每次读这份状态的路径检查之后，同样的字节以一次改名替换重新提交：路径下换成新节点。
    t.mock.method(
      RootedDirectory.prototype,
      "inspectExistingResource",
      async function (this: RootedDirectory, ...args: Parameters<typeof inspect>) {
        const snapshot = await inspect.apply(this, args);
        if (args[0] === ref) {
          writeFileSync(`${file}.next`, readFileSync(file), { mode: 0o600 });
          renameSync(`${file}.next`, file);
        }
        return snapshot;
      },
    );
    await rejects(
      assertNoActiveDemand(workspace.workspaceRoot, undefined, null, OWNER_POD_ID),
      (error: unknown) => {
        if (!(error instanceof WakeflowError)) return false;
        deepEqual(error.toPublicDetails(), {
          code: "concurrency-conflict",
          reason: "claim-state-changed",
          path: "$claimState",
          retryable: true,
          causeReason: "source-changed",
        });
        return true;
      },
    );
  } finally {
    await workspace.cleanup();
  }
});

function refusedWith(code: string, reason: string, details?: Readonly<Record<string, string>>) {
  return (error: unknown): boolean => {
    if (!(error instanceof WakeflowError)) return false;
    equal(`${error.code}/${error.reason}`, `${code}/${reason}`);
    deepEqual(error.details ?? undefined, details);
    return true;
  };
}

test("包已经归档而 Demand 根还在（终态事务删根之前、或续接放回之后）：根照样占着它的 pod，别的 pod 不受影响（B21）", async () => {
  const workspace = await activeDemandWorkspace();
  try {
    const source = await readRequirementClaimState(
      workspace.workspaceRoot,
      workspace.requirementId,
    );
    if (source === null) throw new Error("Expected the claimed state.");
    await replaceRequirementClaimStateFile(
      workspace.workspaceRoot,
      source,
      archiveRequirementClaim(source.state, CREATED_AT),
    );
    await rejects(
      assertNoActiveDemand(workspace.workspaceRoot, undefined, null, OWNER_POD_ID),
      refusedWith("precondition-failed", "pod-busy", { demandId: ACTIVE_DEMAND_ID }),
    );
    await assertNoActiveDemand(workspace.workspaceRoot, undefined, null, OTHER_POD_ID);
    // 续接自己的守卫忽略它自己。
    await assertNoActiveDemand(workspace.workspaceRoot, undefined, ACTIVE_DEMAND_ID, OWNER_POD_ID);
    rmSync(
      path.join(
        workspace.workspaceRoot.absolutePath,
        ...demandFinalRootRef(ACTIVE_DEMAND_ID).split("/"),
      ),
      { recursive: true },
    );
    await assertNoActiveDemand(workspace.workspaceRoot, undefined, null, OWNER_POD_ID);
  } finally {
    await workspace.cleanup();
  }
});

test("不属于这里任何 Demand 的生命周期日志占着每一个 pod：pod-lifecycle-residue 带 demandId；外来的条目不带（B21）", async () => {
  const workspace = await activeDemandWorkspace();
  try {
    const journals = path.join(
      workspace.workspaceRoot.absolutePath,
      ...DEMAND_LIFECYCLE_JOURNALS_ROOT_REF.split("/"),
    );
    mkdirSync(journals, { recursive: true, mode: 0o700 });
    const orphan = "demand_33333333-3333-4333-8333-333333333333";
    writeFileSync(path.join(journals, `${orphan}.json`), "garbage\n", { mode: 0o600 });
    for (const podId of [OWNER_POD_ID, OTHER_POD_ID, null]) {
      await rejects(
        assertNoActiveDemand(workspace.workspaceRoot, undefined, null, podId),
        refusedWith("precondition-failed", "pod-lifecycle-residue", { demandId: orphan }),
      );
    }
    rmSync(path.join(journals, `${orphan}.json`));
    writeFileSync(path.join(journals, "notes.txt"), "x", { mode: 0o600 });
    await rejects(
      assertNoActiveDemand(workspace.workspaceRoot, undefined, null, OTHER_POD_ID),
      refusedWith("precondition-failed", "pod-lifecycle-residue"),
    );
    rmSync(path.join(journals, "notes.txt"));
    // 有根的 Demand 名下的日志照旧只占它自己的 pod。
    writeFileSync(path.join(journals, `${ACTIVE_DEMAND_ID}.json`), "garbage\n", { mode: 0o600 });
    await assertNoActiveDemand(workspace.workspaceRoot, undefined, null, OTHER_POD_ID);
  } finally {
    await workspace.cleanup();
  }
});
