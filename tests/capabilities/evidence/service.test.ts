import { deepEqual, equal, ok, rejects } from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";

import { RECORD_EVIDENCE_TOOL } from "../../../src/capabilities/evidence/tool.js";
import { parseWakeflowDurableIdOfKind } from "../../../src/contracts/identity/wakeflow-durable-id.js";
import { filesystemMutation } from "../../../src/foundation/filesystem/filesystem-mutation.js";
import { RootedDirectory } from "../../../src/foundation/filesystem/rooted-directory.js";
import { deriveManagedEvidenceEventIdentity } from "../../../src/governance/evidence/managed-evidence-event-identity.js";
import { MANAGED_EVIDENCE_PUBLICATION_TRANSACTION_REF } from "../../../src/governance/evidence/managed-evidence-resource-paths.js";
import { readStableRootResourceTree } from "../../../src/foundation/filesystem/stable-resource-tree-read.js";
import { parseByteCount } from "../../../src/foundation/numeric/byte-count.js";
import { parseUtcInstant } from "../../../src/foundation/time/utc-instant.js";
import { executeDemandEventSourcingCommand } from "../../../src/governance/demand/event-sourcing/demand-event-sourcing-command-handler.js";
import { DemandEventSourcingRepository } from "../../../src/governance/demand/event-sourcing/demand-event-sourcing-repository.js";
import { demandFinalRootRef } from "../../../src/kernel/layout.js";
import { ManagedEvidenceCapturePlanningService } from "../../../src/governance/evidence-publication/managed-evidence-capture-planning-service.js";
import { materializeManagedEvidencePublicationStage } from "../../../src/governance/evidence-publication/managed-evidence-publication-stage-materializer.js";
import { createManagedEvidencePublicationTransaction } from "../../../src/governance/demand/managed-evidence/managed-evidence-publication-transaction.js";
import { createManagedEvidencePublicationTransactionJournal } from "../../../src/governance/demand/managed-evidence/managed-evidence-publication-transaction-store.js";
import { isWakeflowError } from "../../../src/kernel/error.js";
import { writeHostHookObservation } from "../../../src/kernel/hook-observations.js";
import { WAKEFLOW_DEMAND_TREE_CAPACITY } from "../../../src/kernel/limits.js";
import { workspaceLockRef } from "../../../src/kernel/workspace-locks.js";
import {
  cleanupManagedEvidenceCapturePlanningWorkspaceFixture,
  createManagedEvidenceCapturePlanningWorkspaceFixture,
  EVIDENCE_CAPTURED_AT,
  EVIDENCE_REPOSITORY_ID,
  fileSelection,
  type ManagedEvidenceCapturePlanningWorkspaceFixture,
  readyCapturePlan,
} from "../../governance/evidence-publication/managed-evidence-capture-planning-service.fixture.js";
import { useDisposableDurability } from "../../support/disposable-durability.js";
import { makeWorkspaceLockBusyAndExpired } from "../../support/expired-lock-wait.js";
import { CODEX_TEST_HOST_RUNTIME } from "../../support/host-runtimes.js";

useDisposableDurability();

/**
 * 2 级（能力）：evidence 切片效果（§13.89 D1 到 D3）：preview 零写、apply 重算并按内容摘要执行、同内容
 * `already-recorded`、结果给出报告引用的那几对（open-items I23 ②，含目录来源的上限与重放）、源漂移 `plan-drift`、
 * 内容阻塞、四种来源各成一份记录、recover 的 healthy、recovered 与 retired 结局，
 * 以及能归档的深度与累计容量阻塞（open-items W10）、notification 观察记录可记录（open-items W32），证据锁拿不到时
 * 只有等到超时是冲突（L24）。
 */

const CLOCK = { clock: () => EVIDENCE_CAPTURED_AT };

function rejectedWith(reason: string, code = "precondition-failed") {
  return (error: unknown) =>
    isWakeflowError(error) && error.code === code && error.reason === reason;
}

/** kind 与来源不配：专门的原因，路径指到 kind 字段（§13.134，收 §13.133 G12）。 */
function kindSourceMismatch(error: unknown): boolean {
  return (
    isWakeflowError(error) &&
    error.code === "invalid-request" &&
    error.reason === "kind-source-mismatch" &&
    error.path === "$request.selection.kind"
  );
}

function request(
  fixture: Readonly<ManagedEvidenceCapturePlanningWorkspaceFixture>,
  body: Readonly<Record<string, unknown>>,
) {
  return { root: fixture.publication.workspacePath, demandId: fixture.demandId, ...body };
}

async function preview(
  fixture: Readonly<ManagedEvidenceCapturePlanningWorkspaceFixture>,
  selection: unknown,
) {
  const result = await RECORD_EVIDENCE_TOOL.run(
    CODEX_TEST_HOST_RUNTIME,
    request(fixture, { mode: "preview", selection }),
    CLOCK,
  );
  if (result.kind !== "WakeflowRecordEvidencePreview") throw new Error("Expected a preview.");
  return result;
}

async function apply(
  fixture: Readonly<ManagedEvidenceCapturePlanningWorkspaceFixture>,
  selection: unknown,
  planDigest: string,
  clock = EVIDENCE_CAPTURED_AT,
) {
  const result = await RECORD_EVIDENCE_TOOL.run(
    CODEX_TEST_HOST_RUNTIME,
    request(fixture, { mode: "apply", selection, planDigest }),
    { clock: () => clock },
  );
  if (result.kind !== "WakeflowRecordEvidenceMutation") throw new Error("Expected a mutation.");
  return result;
}

function demandRootPath(fixture: Readonly<ManagedEvidenceCapturePlanningWorkspaceFixture>) {
  return path.join(
    fixture.publication.workspacePath,
    ...demandFinalRootRef(fixture.demandId).split("/"),
  );
}

/** 托管证据记录的清单文件：`artifacts/managed-evidence/<evidenceId>/manifest.json`。 */
function evidenceManifestPath(
  fixture: Readonly<ManagedEvidenceCapturePlanningWorkspaceFixture>,
  evidenceId: string,
) {
  return path.join(
    demandRootPath(fixture),
    "artifacts",
    "managed-evidence",
    evidenceId,
    "manifest.json",
  );
}

test("preview 零写返回计划投影与摘要；apply 重算计划落账；同内容再 apply 为 already-recorded；源漂移被拒", async () => {
  const fixture = await createManagedEvidenceCapturePlanningWorkspaceFixture();
  try {
    const selection = fileSelection("artifacts/test-run/logs/report.txt");
    const previewed = await preview(fixture, selection);
    equal(previewed.status, "ready");
    equal(previewed.blockers.length, 0);
    equal(previewed.plan?.kind, "test-output");
    equal(previewed.plan?.recorded, false);
    equal(previewed.plan?.payload.fileCount, 1);
    equal(previewed.next.frontier, "evidence-record-apply");
    if (previewed.planDigest === null) throw new Error("Expected a plan digest.");
    const rendered = JSON.stringify(previewed);
    equal(rendered.includes(fixture.publication.fixtureRoot), false);
    equal(rendered.includes("treeManifest"), false);

    const recorded = await apply(fixture, selection, previewed.planDigest);
    equal(recorded.disposition, "recorded");
    equal(recorded.mode, "apply");
    equal(recorded.publication?.evidenceId, previewed.plan?.evidenceId);
    equal(recorded.publication?.kind, "test-output");
    equal(recorded.publication?.event.streamRevision, 2);
    equal(recorded.next.frontier, "implementation-task-planning");
    equal(JSON.stringify(recorded).includes(fixture.publication.fixtureRoot), false);

    const again = await preview(fixture, selection);
    equal(again.plan?.recorded, true);
    equal(again.planDigest, previewed.planDigest);
    const replayed = await apply(
      fixture,
      selection,
      previewed.planDigest,
      parseUtcInstant("2026-09-01T22:00:00.000Z"),
    );
    equal(replayed.disposition, "already-recorded");
    deepEqual(replayed.publication, recorded.publication);

    writeFileSync(
      path.join(fixture.repositoryRoot, "artifacts/test-run/logs/report.txt"),
      "tests passed again\n",
    );
    await rejects(apply(fixture, selection, previewed.planDigest), rejectedWith("plan-drift"));
    const drifted = await preview(fixture, selection);
    equal(drifted.planDigest === previewed.planDigest, false);
    equal(drifted.plan?.evidenceId === previewed.plan?.evidenceId, false);
    equal(drifted.plan?.recorded, false);
    const second = await apply(fixture, selection, drifted.planDigest as string);
    equal(second.disposition, "recorded");
    equal(second.publication?.event.streamRevision, 3);

    const healthy = await RECORD_EVIDENCE_TOOL.run(
      CODEX_TEST_HOST_RUNTIME,
      request(fixture, { mode: "recover" }),
    );
    if (healthy.kind !== "WakeflowRecordEvidenceMutation") throw new Error("Expected a mutation.");
    equal(healthy.mode, "recover");
    equal(healthy.disposition, "healthy");
    equal(healthy.publication, null);
  } finally {
    await cleanupManagedEvidenceCapturePlanningWorkspaceFixture(fixture);
  }
});

/** 报告引用的摘要：文件字节的 SHA-256，`sha256:` 加小写十六进制。 */
function fileDigest(file: string): string {
  return `sha256:${createHash("sha256").update(readFileSync(file)).digest("hex")}`;
}

/** 结果经 Schema 准入后是无原型的对象：只取这一对的两个值来比。 */
function pairs(
  refs: readonly Readonly<{ ref: string; digest: string }>[],
): readonly Readonly<{ ref: string; digest: string }>[] {
  return refs.map(({ ref, digest }) => ({ ref, digest }));
}

test("结果给出报告要引用的那几对（open-items I23 ②）：文件来源一对，即 payload/content 与所存文件字节的摘要；目录来源每个文件一对、按 payload 次序，超过 32 个只列前 32 对并写明截断与总数；重放已记录的给出同样的几对", async () => {
  const fixture = await createManagedEvidenceCapturePlanningWorkspaceFixture();
  try {
    const direct = async (selection: unknown) => {
      const result = await RECORD_EVIDENCE_TOOL.run(
        CODEX_TEST_HOST_RUNTIME,
        request(fixture, { mode: "apply", selection }),
        CLOCK,
      );
      if (result.kind !== "WakeflowRecordEvidenceMutation") throw new Error("Expected a mutation.");
      return result;
    };
    const payload = (evidenceId: string) => `artifacts/managed-evidence/${evidenceId}/payload`;

    const file = await direct(fileSelection("artifacts/test-run/logs/report.txt"));
    const fileRecord = file.publication;
    if (fileRecord === null) throw new Error("Expected a publication.");
    deepEqual(
      [
        fileRecord.evidenceRefCount,
        fileRecord.evidenceRefsTruncated,
        pairs(fileRecord.evidenceRefs),
      ],
      [
        1,
        false,
        [
          {
            ref: `${payload(fileRecord.evidenceId)}/content`,
            digest: fileDigest(
              path.join(fixture.repositoryRoot, "artifacts/test-run/logs/report.txt"),
            ),
          },
        ],
      ],
    );
    // 引用的是文件，不是记录：两个记录级摘要不在引用对里。
    equal(
      fileRecord.evidenceRefs.some(
        (entry) =>
          entry.digest === fileRecord.payloadArtifactDigest ||
          entry.digest === fileRecord.manifestDigest,
      ),
      false,
    );

    const tree = (treePath: string) => ({
      kind: "test-output",
      source: {
        kind: "managed-path",
        root: { kind: "repository", repositoryId: EVIDENCE_REPOSITORY_ID },
        path: treePath,
        resourceType: "tree",
      },
      contentReview: "controller-confirmed",
    });
    const small = await direct(tree("artifacts/test-run"));
    const smallRecord = small.publication;
    if (smallRecord === null) throw new Error("Expected a publication.");
    deepEqual(
      [
        smallRecord.evidenceRefCount,
        smallRecord.evidenceRefsTruncated,
        pairs(smallRecord.evidenceRefs),
      ],
      [
        2,
        false,
        ["logs/report.txt", "screenshots/result.bin"].map((member) => ({
          ref: `${payload(smallRecord.evidenceId)}/${member}`,
          digest: fileDigest(path.join(fixture.repositoryRoot, "artifacts/test-run", member)),
        })),
      ],
    );

    const manyRoot = path.join(fixture.repositoryRoot, "artifacts/many");
    mkdirSync(manyRoot, { recursive: true, mode: 0o755 });
    const names = Array.from(
      { length: 40 },
      (_, index) => `f-${String(index).padStart(2, "0")}.txt`,
    );
    for (const name of names)
      writeFileSync(path.join(manyRoot, name), `${name}\n`, { mode: 0o644 });
    const many = await direct(tree("artifacts/many"));
    const manyRecord = many.publication;
    if (manyRecord === null) throw new Error("Expected a publication.");
    equal(manyRecord.evidenceRefCount, 40);
    equal(manyRecord.evidenceRefsTruncated, true);
    deepEqual(
      pairs(manyRecord.evidenceRefs),
      names.slice(0, 32).map((name) => ({
        ref: `${payload(manyRecord.evidenceId)}/${name}`,
        digest: fileDigest(path.join(manyRoot, name)),
      })),
    );

    // 同内容再记一次是重放：给出的是记下时的同一份收据，几对一个不差。状态摘要是此刻的 Demand 状态（其间又记了
    // 两份），不比。
    for (const [selection, recorded] of [
      [fileSelection("artifacts/test-run/logs/report.txt"), fileRecord],
      [tree("artifacts/many"), manyRecord],
    ] as const) {
      const replayed = await direct(selection);
      equal(replayed.disposition, "already-recorded");
      if (replayed.publication === null) throw new Error("Expected a replayed publication.");
      const { stateDigest: _replayedState, ...replayedReceipt } = replayed.publication;
      const { stateDigest: _recordedState, ...recordedReceipt } = recorded;
      deepEqual(replayedReceipt, recordedReceipt);
    }
  } finally {
    await cleanupManagedEvidenceCapturePlanningWorkspaceFixture(fixture);
  }
});

test("一次调用即记下（ADR-0029 决定 2）：不带 planDigest 的 apply 就地推导并记录；内容审查有发现时不写、交回 preview，确认后一次调用记下", async () => {
  const fixture = await createManagedEvidenceCapturePlanningWorkspaceFixture();
  try {
    const direct = (selection: unknown) =>
      RECORD_EVIDENCE_TOOL.run(
        CODEX_TEST_HOST_RUNTIME,
        request(fixture, { mode: "apply", selection }),
        CLOCK,
      );
    const file = fileSelection("artifacts/test-run/logs/report.txt");
    const recorded = await direct(file);
    if (recorded.kind !== "WakeflowRecordEvidenceMutation") throw new Error("Expected a mutation.");
    equal(recorded.disposition, "recorded");
    const again = await direct(file);
    if (again.kind !== "WakeflowRecordEvidenceMutation") throw new Error("Expected a mutation.");
    equal(again.disposition, "already-recorded");
    equal(again.publication?.evidenceId, recorded.publication?.evidenceId);

    const tree = (contentReview: "reject" | "controller-confirmed") => ({
      kind: "test-output",
      source: {
        kind: "managed-path",
        root: { kind: "repository", repositoryId: EVIDENCE_REPOSITORY_ID },
        path: "artifacts/test-run",
        resourceType: "tree",
      },
      contentReview,
    });
    const before = await readDemandTree(fixture);
    const blocked = await direct(tree("reject"));
    if (blocked.kind !== "WakeflowRecordEvidencePreview") throw new Error("Expected the preview.");
    equal(blocked.status, "blocked");
    deepEqual(blocked.blockers, ["opaque-content:screenshots/result.bin"]);
    deepEqual((await readDemandTree(fixture)).entries, before.entries, "a blocked plan wrote");
    const confirmed = await direct(tree("controller-confirmed"));
    if (confirmed.kind !== "WakeflowRecordEvidenceMutation")
      throw new Error("Expected a mutation.");
    equal(confirmed.disposition, "recorded");
  } finally {
    await cleanupManagedEvidenceCapturePlanningWorkspaceFixture(fixture);
  }
});

test("内容阻塞：opaque 与非凭证命中在 reject 下阻塞、确认后进入记录；凭证命中永远阻塞", async () => {
  const fixture = await createManagedEvidenceCapturePlanningWorkspaceFixture();
  try {
    const tree = (contentReview: "reject" | "controller-confirmed") => ({
      kind: "test-output",
      source: {
        kind: "managed-path",
        root: { kind: "repository", repositoryId: EVIDENCE_REPOSITORY_ID },
        path: "artifacts/test-run",
        resourceType: "tree",
      },
      contentReview,
    });
    const blocked = await preview(fixture, tree("reject"));
    equal(blocked.status, "blocked");
    deepEqual(blocked.blockers, ["opaque-content:screenshots/result.bin"]);
    equal(blocked.planDigest, null);
    equal(blocked.plan, null);
    equal(blocked.next.frontier, null);
    deepEqual(blocked.next.blockers, blocked.blockers);
    await rejects(
      RECORD_EVIDENCE_TOOL.run(
        CODEX_TEST_HOST_RUNTIME,
        request(fixture, {
          mode: "apply",
          selection: tree("reject"),
          planDigest: `sha256:${"0".repeat(64)}`,
        }),
        CLOCK,
      ),
      rejectedWith("plan-blocked"),
    );
    const confirmed = await preview(fixture, tree("controller-confirmed"));
    equal(confirmed.status, "ready");
    equal(confirmed.plan?.contentReview.disposition, "controller-confirmed");
    equal(confirmed.plan?.contentReview.opaqueFileCount, 1);
    const recorded = await apply(
      fixture,
      tree("controller-confirmed"),
      confirmed.planDigest as string,
    );
    equal(recorded.disposition, "recorded");

    writeFileSync(
      path.join(fixture.repositoryRoot, "artifacts/test-run/logs/secret.txt"),
      "api_key = abcdefghijklmnop\n",
    );
    const credential = await preview(fixture, tree("controller-confirmed"));
    equal(credential.status, "blocked");
    deepEqual(credential.blockers, ["privacy:credential-assignment:logs/secret.txt:1"]);
  } finally {
    await cleanupManagedEvidenceCapturePlanningWorkspaceFixture(fixture);
  }
});

test("observation、link、commit 各成一份记录：payload 是来源投影，不含句柄与路径，可经读取服务读回", async () => {
  const fixture = await createManagedEvidenceCapturePlanningWorkspaceFixture();
  try {
    const written = await writeHostHookObservation(fixture.publication.workspaceRoot, {
      hostId: "codex",
      event: "user-prompt-submit",
      sessionId: "codex-host-thread:evidence-service",
      cwd: fixture.publication.workspacePath,
      recordedAt: parseUtcInstant("2026-09-01T20:55:00.000Z"),
      promptDigest: `sha256:${"7".repeat(64)}` as never,
    });
    // notification 是 HOST_HOOK_EVENTS 的一员，此前 Manifest 枚举漏了它，真实观察到的记录在准入处变成 unexpected（W32）。
    const notification = await writeHostHookObservation(fixture.publication.workspaceRoot, {
      hostId: "codex",
      event: "notification",
      sessionId: "codex-host-thread:evidence-service",
      cwd: fixture.publication.workspacePath,
      recordedAt: parseUtcInstant("2026-09-01T20:56:00.000Z"),
      notificationType: "idle_prompt",
    });
    const selections = [
      {
        kind: "hook-observation",
        source: { kind: "observation", hostId: "codex", recordId: written.record.recordId },
        contentReview: "reject",
      },
      {
        kind: "hook-observation",
        source: { kind: "observation", hostId: "codex", recordId: notification.record.recordId },
        contentReview: "reject",
      },
      {
        kind: "link",
        source: {
          kind: "link",
          url: "https://example.com/ci/run/42",
          digest: `sha256:${"8".repeat(64)}`,
        },
        contentReview: "reject",
      },
      {
        kind: "commit",
        source: { kind: "commit", repositoryId: EVIDENCE_REPOSITORY_ID, commitOid: "b".repeat(40) },
        contentReview: "reject",
      },
    ];
    for (const [index, selection] of selections.entries()) {
      const previewed = await preview(fixture, selection);
      equal(previewed.status, "ready", previewed.blockers.join(","));
      const recorded = await apply(fixture, selection, previewed.planDigest as string);
      equal(recorded.disposition, "recorded");
      equal(recorded.publication?.kind, selection.kind);
      equal(recorded.publication?.event.streamRevision, index + 2);
      const evidenceId = recorded.publication?.evidenceId as string;
      const content = readFileSync(
        path.join(
          demandRootPath(fixture),
          "artifacts",
          "managed-evidence",
          evidenceId,
          "payload",
          "content",
        ),
        "utf8",
      );
      equal(content.includes("codex-host-thread:evidence-service"), false);
      equal(content.includes(fixture.publication.workspacePath), false);
      // Q12：读取服务随 L3 删除，直接读清单文件核对种类与来源。
      const recordedManifest = JSON.parse(
        readFileSync(evidenceManifestPath(fixture, evidenceId), "utf8"),
      ) as { kind: string; source: { kind: string } };
      equal(recordedManifest.kind, selection.kind);
      equal(recordedManifest.source.kind, selection.source.kind);
    }
    const manifest = JSON.parse(
      readFileSync(
        evidenceManifestPath(
          fixture,
          (await preview(fixture, selections[0])).plan?.evidenceId as string,
        ),
        "utf8",
      ),
    ) as { source: { kind: string; event?: string; promptDigest?: string; transcript?: string } };
    const source = manifest.source;
    if (source.kind !== "observation") throw new Error("Expected an observation source.");
    equal(source.event, "user-prompt-submit");
    equal(source.promptDigest, `sha256:${"7".repeat(64)}`);
    equal(source.transcript, "absent");
    const notificationManifest = JSON.parse(
      readFileSync(
        evidenceManifestPath(
          fixture,
          (await preview(fixture, selections[1])).plan?.evidenceId as string,
        ),
        "utf8",
      ),
    ) as { source: { kind: string; event?: string } };
    equal(notificationManifest.source.event, "notification");
    await rejects(
      preview(fixture, {
        kind: "transcript",
        source: { kind: "observation", hostId: "codex", recordId: written.record.recordId },
        contentReview: "reject",
      }),
      kindSourceMismatch,
    );
    await rejects(
      preview(fixture, {
        kind: "link",
        source: { kind: "link", url: "http://example.com/plain" },
        contentReview: "reject",
      }),
      rejectedWith("schema", "invalid-request"),
    );
  } finally {
    await cleanupManagedEvidenceCapturePlanningWorkspaceFixture(fixture);
  }
});

/** 在 Demand 根下留一份发布 journal（可选物化 stage），身份按切片自己的派生规则。 */
async function leaveJournal(
  fixture: Readonly<ManagedEvidenceCapturePlanningWorkspaceFixture>,
  stage: boolean,
) {
  const capturePlan = readyCapturePlan(
    await new ManagedEvidenceCapturePlanningService(fixture.publication.workspaceRoot).preview(
      parseWakeflowDurableIdOfKind(fixture.demandId, "demand"),
      fileSelection("artifacts/test-run/logs/report.txt"),
      CLOCK,
    ),
  );
  const identity = deriveManagedEvidenceEventIdentity(capturePlan.manifest.evidenceId);
  const transaction = createManagedEvidencePublicationTransaction({ capturePlan, ...identity });
  const demandRoot = await RootedDirectory.open(
    path.join(fixture.publication.workspacePath, ".wakeflow-active", "current", fixture.demandId),
  );
  try {
    await createManagedEvidencePublicationTransactionJournal(demandRoot, transaction);
    if (stage) {
      const sourceRoot = await RootedDirectory.open(fixture.repositoryRoot);
      try {
        await materializeManagedEvidencePublicationStage(sourceRoot, demandRoot, transaction);
      } finally {
        await sourceRoot.close();
      }
    } else {
      await executeDemandEventSourcingCommand(
        new DemandEventSourcingRepository(demandRoot),
        {
          commandType: "lifecycle.cancel-demand",
          commandVersion: 1,
          demandId: fixture.demandId,
          eventId: STALE_EVENT_ID,
          recordedAt: parseUtcInstant("2026-09-01T21:01:00.000Z"),
          reason: "stale recovery",
        },
        {
          commitId: STALE_COMMIT_ID,
          expectedStreamRevision: transaction.demandEventSourcingAppend.expectedStreamRevision,
        },
      );
    }
  } finally {
    await demandRoot.close();
  }
  return identity;
}

const STALE_EVENT_ID = parseWakeflowDurableIdOfKind(
  "demand-event_d3333333-3333-4333-8333-333333333333",
  "demand-event",
);
const STALE_COMMIT_ID = parseWakeflowDurableIdOfKind(
  "demand-event-commit_d4444444-4444-4444-8444-444444444444",
  "demand-event-commit",
);

async function recoverResult(fixture: Readonly<ManagedEvidenceCapturePlanningWorkspaceFixture>) {
  const result = await RECORD_EVIDENCE_TOOL.run(
    CODEX_TEST_HOST_RUNTIME,
    request(fixture, { mode: "recover" }),
  );
  if (result.kind !== "WakeflowRecordEvidenceMutation") throw new Error("Expected a mutation.");
  equal(result.mode, "recover");
  return result;
}

test("recover 结局：留下的可完成 journal 前向发布为 recovered 并带发布回执；过期 journal 退休为 retired", async () => {
  const completable = await createManagedEvidenceCapturePlanningWorkspaceFixture();
  try {
    const identity = await leaveJournal(completable, true);
    const recovered = await recoverResult(completable);
    equal(recovered.disposition, "recovered");
    equal(recovered.publication?.event.eventId, identity.eventId);
    equal(recovered.publication?.event.commitId, identity.commitId);
    // 前向完成的发布与当场记下的一样给出引用对（I23 ②）。
    deepEqual(
      recovered.publication?.evidenceRefs.map((entry) => entry.ref),
      [`artifacts/managed-evidence/${recovered.publication?.evidenceId}/payload/content`],
    );
  } finally {
    await cleanupManagedEvidenceCapturePlanningWorkspaceFixture(completable);
  }
  const stale = await createManagedEvidenceCapturePlanningWorkspaceFixture();
  try {
    await leaveJournal(stale, false);
    const retired = await recoverResult(stale);
    equal(retired.disposition, "retired");
    equal(retired.publication, null);
  } finally {
    await cleanupManagedEvidenceCapturePlanningWorkspaceFixture(stale);
  }
});

/** RC8 的拒绝：码、原因、路径、应用服务的原因（`causeReason`）与 `details.authority`。 */
function applicationRefusal(
  code: string,
  reason: string,
  causeReason: string,
  authority: string,
): (error: unknown) => boolean {
  return (error: unknown) => {
    if (!isWakeflowError(error)) return false;
    equal(
      `${error.code}/${error.reason}/${error.path}/${error.toPublicDetails().causeReason}`,
      `${code}/${reason}/$request.demandId/${causeReason}`,
    );
    equal(error.details?.authority, authority);
    return true;
  };
}

test("RC8：记录时发布 journal 已经在（创建撞上已有的目标）：recovery-required/evidence-publication-pending，details 点名接手的 recover", async (t) => {
  const fixture = await createManagedEvidenceCapturePlanningWorkspaceFixture();
  try {
    const original = filesystemMutation.link;
    t.mock.method(filesystemMutation, "link", async (existing: string, target: string) => {
      if (target.endsWith(`/${MANAGED_EVIDENCE_PUBLICATION_TRANSACTION_REF}`)) {
        throw Object.assign(new Error("injected existing journal"), { code: "EEXIST" });
      }
      return original.call(filesystemMutation, existing, target);
    });
    const pending = applicationRefusal(
      "recovery-required",
      "evidence-publication-pending",
      "recovery-required",
      "unchanged",
    );
    await rejects(
      RECORD_EVIDENCE_TOOL.run(
        CODEX_TEST_HOST_RUNTIME,
        request(fixture, {
          mode: "apply",
          selection: fileSelection("artifacts/test-run/logs/report.txt"),
        }),
        CLOCK,
      ),
      (error: unknown) => {
        if (!pending(error) || !isWakeflowError(error)) return false;
        equal(error.details?.tool, "wakeflow_record_evidence");
        equal(error.details?.demandId, fixture.demandId);
        return true;
      },
    );
  } finally {
    await cleanupManagedEvidenceCapturePlanningWorkspaceFixture(fixture);
  }
});

test("RC8：recover 退休过期 journal 时删不掉它：precondition-failed/evidence-publication（再调 recover 修不好），服务的原因是 causeReason", async (t) => {
  const fixture = await createManagedEvidenceCapturePlanningWorkspaceFixture();
  try {
    await leaveJournal(fixture, false);
    const original = filesystemMutation.unlink;
    t.mock.method(filesystemMutation, "unlink", async (target: string) => {
      if (target.endsWith(`/${MANAGED_EVIDENCE_PUBLICATION_TRANSACTION_REF}`)) {
        throw Object.assign(new Error("injected unlink failure"), { code: "EIO" });
      }
      return original.call(filesystemMutation, target);
    });
    await rejects(
      RECORD_EVIDENCE_TOOL.run(CODEX_TEST_HOST_RUNTIME, request(fixture, { mode: "recover" })),
      applicationRefusal(
        "precondition-failed",
        "evidence-publication",
        "recovery-required",
        "recoverable",
      ),
    );
  } finally {
    await cleanupManagedEvidenceCapturePlanningWorkspaceFixture(fixture);
  }
});

test("证据锁拿不到：等到超时是可重试的 concurrency-conflict/evidence-lock（有一次记录或恢复正在进行），锁文件不安全是不可重试的 io-failure/evidence-lock；内层原因是锁的原因（L24）", async (t) => {
  const fixture = await createManagedEvidenceCapturePlanningWorkspaceFixture();
  try {
    const recover = () =>
      RECORD_EVIDENCE_TOOL.run(CODEX_TEST_HOST_RUNTIME, request(fixture, { mode: "recover" }));
    const refusedAs =
      (code: string, retryable: boolean, causeReason: string) => (error: unknown) => {
        if (!isWakeflowError(error)) return false;
        const details = error.toPublicDetails();
        deepEqual(
          [details.code, details.reason, details.path, details.retryable, details.causeReason],
          [code, "evidence-lock", "$request.demandId", retryable, causeReason],
        );
        return true;
      };
    makeWorkspaceLockBusyAndExpired(t, "evidence-publication");
    await rejects(recover(), refusedAs("concurrency-conflict", true, "timeout"));
    t.mock.restoreAll();
    const lockPath = path.join(
      fixture.publication.workspacePath,
      ...workspaceLockRef("evidence-publication").split("/"),
    );
    rmSync(lockPath, { force: true });
    mkdirSync(lockPath, { mode: 0o700 });
    await rejects(recover(), refusedAs("io-failure", false, "unsafe-lock"));
  } finally {
    await cleanupManagedEvidenceCapturePlanningWorkspaceFixture(fixture);
  }
});

test("RC8：recover 读不下留下的 journal（内容不是一份事务）：precondition-failed/evidence-publication，服务的原因是 journal", async () => {
  const fixture = await createManagedEvidenceCapturePlanningWorkspaceFixture();
  try {
    await leaveJournal(fixture, true);
    writeFileSync(
      path.join(
        demandRootPath(fixture),
        ...MANAGED_EVIDENCE_PUBLICATION_TRANSACTION_REF.split("/"),
      ),
      "{}\n",
    );
    await rejects(
      RECORD_EVIDENCE_TOOL.run(CODEX_TEST_HOST_RUNTIME, request(fixture, { mode: "recover" })),
      applicationRefusal("precondition-failed", "evidence-publication", "journal", "unknown"),
    );
  } finally {
    await cleanupManagedEvidenceCapturePlanningWorkspaceFixture(fixture);
  }
});

/**
 * 证据发布之后才报告 aborted 的信号：只有提交目录多了一份提交、且读取发生在变更后的复核快照
 * 读取之内时才中止，模拟调用方恰在证据提交之后取消。路线读快照与它的审计历史经 `readDemandResultReviewSources`
 * （1.4.12 批 N1：规划事实读同一次审计的包），所以认这个栈帧。
 */
function abortAfterPublicationSignal(demandRoot: string): AbortSignal {
  const controller = new AbortController();
  const commitsPath = path.join(demandRoot, "event-sourcing", "commits");
  const committedBefore = readdirSync(commitsPath).length;
  const nativeAborted = Object.getOwnPropertyDescriptor(AbortSignal.prototype, "aborted")?.get;
  Object.defineProperty(controller.signal, "aborted", {
    get: () => {
      if (
        readdirSync(commitsPath).length > committedBefore &&
        new Error().stack?.includes("readDemandResultReviewSources") === true
      ) {
        controller.abort();
      }
      return nativeAborted?.call(controller.signal) === true;
    },
  });
  return controller.signal;
}

test("证据提交之后才中止：apply 以 io-failure/aborted 于 $signal 失败而不是 unexpected，证据已落账", async () => {
  const fixture = await createManagedEvidenceCapturePlanningWorkspaceFixture();
  try {
    const selection = fileSelection("artifacts/test-run/logs/report.txt");
    const previewed = await preview(fixture, selection);
    const signal = abortAfterPublicationSignal(demandRootPath(fixture));
    await rejects(
      RECORD_EVIDENCE_TOOL.run(
        CODEX_TEST_HOST_RUNTIME,
        request(fixture, { mode: "apply", selection, planDigest: previewed.planDigest }),
        { ...CLOCK, signal },
      ),
      (error: unknown) =>
        isWakeflowError(error) &&
        error.code === "io-failure" &&
        error.reason === "aborted" &&
        error.path === "$signal" &&
        error.cause === undefined,
    );
    equal(signal.aborted, true);
    const after = await preview(fixture, selection);
    equal(after.plan?.recorded, true);
  } finally {
    await cleanupManagedEvidenceCapturePlanningWorkspaceFixture(fixture);
  }
});

test("选择里 kind 与来源不配（文件来源配 transcript、link、hook-observation 或 commit）报 kind-source-mismatch 并指到 kind 字段（§13.134）", async () => {
  const fixture = await createManagedEvidenceCapturePlanningWorkspaceFixture();
  try {
    const file = fileSelection("artifacts/test-run/logs/report.txt");
    for (const kind of ["transcript", "link", "hook-observation", "commit"]) {
      for (const mode of ["preview", "apply"] as const) {
        await rejects(
          RECORD_EVIDENCE_TOOL.run(
            CODEX_TEST_HOST_RUNTIME,
            request(fixture, {
              mode,
              selection: { ...file, kind },
              ...(mode === "apply" ? { planDigest: `sha256:${"0".repeat(64)}` } : {}),
            }),
            CLOCK,
          ),
          kindSourceMismatch,
          `${mode} ${kind}`,
        );
      }
    }
    await rejects(
      preview(fixture, {
        kind: "test-output",
        source: { kind: "commit", repositoryId: EVIDENCE_REPOSITORY_ID, commitOid: "b".repeat(40) },
        contentReview: "reject",
      }),
      kindSourceMismatch,
    );
    const matched = await preview(fixture, file);
    equal(matched.status, "ready");
    equal(matched.plan?.recorded, false);
  } finally {
    await cleanupManagedEvidenceCapturePlanningWorkspaceFixture(fixture);
  }
});

/** 归档与取消读 Demand 根整树所用的容量（demand 切片 `readDemandRootSnapshot` 的同一组上限）。 */
const DEMAND_TREE_CAPACITY = {
  maximumEntries: WAKEFLOW_DEMAND_TREE_CAPACITY.maximumEntries,
  maximumDepth: WAKEFLOW_DEMAND_TREE_CAPACITY.maximumDepth,
  maximumFiles: WAKEFLOW_DEMAND_TREE_CAPACITY.maximumFiles,
  maximumFileBytes: parseByteCount(WAKEFLOW_DEMAND_TREE_CAPACITY.maximumFileBytes),
  maximumTotalBytes: parseByteCount(WAKEFLOW_DEMAND_TREE_CAPACITY.maximumTotalBytes),
};

async function readDemandTree(fixture: Readonly<ManagedEvidenceCapturePlanningWorkspaceFixture>) {
  const demandRoot = await RootedDirectory.open(demandRootPath(fixture));
  try {
    return await readStableRootResourceTree(demandRoot, DEMAND_TREE_CAPACITY);
  } finally {
    await demandRoot.close();
  }
}

test("提交证据由 Wakeflow 核实（ADR-0028）：真实仓库里的提交记下树、改动路径与补丁摘要，payload 由清单重建；仓库里没有的提交在 preview 被拦下", async () => {
  const fixture = await createManagedEvidenceCapturePlanningWorkspaceFixture();
  try {
    const git = (...args: readonly string[]): string => {
      const result = spawnSync(
        "git",
        ["-c", "user.name=fixture", "-c", "user.email=fixture@example.invalid", ...args],
        {
          cwd: fixture.repositoryRoot,
          encoding: "utf8",
          shell: false,
          env: { ...process.env, GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_NOSYSTEM: "1" },
        },
      );
      if (result.status !== 0) throw new Error(`fixture git ${args[0]} failed`);
      return result.stdout.trim();
    };
    git("init", "--quiet", "--initial-branch=main");
    writeFileSync(path.join(fixture.repositoryRoot, "feature.txt"), "feature\n", { mode: 0o644 });
    git("add", "feature.txt");
    git("commit", "--quiet", "--message", "feature");
    const commitOid = git("rev-parse", "HEAD");
    const selection = {
      kind: "commit",
      source: { kind: "commit", repositoryId: EVIDENCE_REPOSITORY_ID, commitOid },
      contentReview: "reject",
    };

    const previewed = await preview(fixture, selection);
    equal(previewed.status, "ready", previewed.blockers.join(","));
    const recorded = await apply(fixture, selection, previewed.planDigest as string);
    equal(recorded.disposition, "recorded");
    const evidenceId = recorded.publication?.evidenceId as string;
    const manifest = JSON.parse(readFileSync(evidenceManifestPath(fixture, evidenceId), "utf8"));
    equal(manifest.source.commitOid, commitOid);
    deepEqual(manifest.source.observation.changedPaths, [{ status: "added", path: "feature.txt" }]);
    equal(manifest.source.observation.treeOid, git("rev-parse", "HEAD^{tree}"));
    ok(/^sha256:[0-9a-f]{64}$/u.test(manifest.source.observation.patch.digest));
    // payload 是来源投影，带着同一份观察到的事实；由清单的来源字段重建，不再读仓库。
    const content = JSON.parse(
      readFileSync(
        path.join(
          demandRootPath(fixture),
          "artifacts",
          "managed-evidence",
          evidenceId,
          "payload",
          "content",
        ),
        "utf8",
      ),
    );
    deepEqual(content.source, manifest.source);
    // 同一个提交再记一次是 already-recorded：观察是确定的。
    const again = await preview(fixture, selection);
    equal(
      (await apply(fixture, selection, again.planDigest as string)).disposition,
      "already-recorded",
    );

    const missing = await preview(fixture, {
      ...selection,
      source: { ...selection.source, commitOid: "d".repeat(40) },
    });
    equal(missing.status, "blocked");
    deepEqual(missing.blockers, [`commit-unknown:${"d".repeat(40)}`]);
  } finally {
    await cleanupManagedEvidenceCapturePlanningWorkspaceFixture(fixture);
  }
});
