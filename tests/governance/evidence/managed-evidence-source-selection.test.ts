import { deepEqual, equal, throws } from "node:assert/strict";
import { test } from "node:test";

import { parseWakeflowDurableIdOfKind } from "../../../src/contracts/identity/wakeflow-durable-id.js";
import { parseSha256Digest } from "../../../src/foundation/crypto/sha256.js";
import { ModuleError } from "../../../src/foundation/error/module-error.js";
import { parseUuidV4 } from "../../../src/foundation/identity/uuid-v4.js";
import { parseUtcInstant } from "../../../src/foundation/time/utc-instant.js";
import {
  assertManagedEvidenceKindMatchesSource,
  ManagedEvidenceSourceSelectionError,
  type ManagedEvidenceSourceSelectionErrorReason,
  managedEvidenceSourceKey,
  parseManagedEvidenceLinkUrl,
  parseManagedEvidenceSourceDescriptor,
  parseManagedEvidenceSourceSelection,
} from "../../../src/governance/evidence/managed-evidence-source-selection.js";

/**
 * 0 级（纯）：选择与来源投影的输入是 Schema 运行过的值（记录证据请求的 `selection`、Manifest 的 `source`）：标识与摘要
 * 带品牌，字段集合与枚举由 Schema 证明。这里测的是 Schema 表达不了的规则：种类与来源的关系、保留段、
 * 路径与 URL、提交号，以及普通记录准入（accessor、Proxy）。
 */

const REPOSITORY_ID = parseWakeflowDurableIdOfKind(
  "repository_22222222-2222-4222-8222-222222222222",
  "repository",
);
const SURFACE_ID = parseWakeflowDurableIdOfKind(
  "surface_33333333-3333-4333-8333-333333333333",
  "surface",
);
const RECORD_ID = parseUuidV4("0f0f0f0f-0f0f-4f0f-8f0f-0f0f0f0f0f0f");
const DIGEST = parseSha256Digest(`sha256:${"a".repeat(64)}`);

function selection() {
  return {
    kind: "test-output" as const,
    source: {
      kind: "managed-path" as const,
      root: { kind: "repository" as const, repositoryId: REPOSITORY_ID },
      path: "artifacts/test-run",
      resourceType: "tree" as const,
    },
    contentReview: "controller-confirmed" as const,
  };
}

function expectSelectionError(
  action: () => unknown,
  reason: ManagedEvidenceSourceSelectionErrorReason,
  path: string,
): void {
  throws(
    action,
    (error: unknown) =>
      error instanceof ManagedEvidenceSourceSelectionError &&
      error.code === "wakeflow-managed-evidence-source-selection" &&
      error.reason === reason &&
      error.path === path,
  );
}

/** 值解析器（普通记录、路径）拒绝的输入：错误原样上抛，位置是选择里的那个字段。 */
function expectRejectedAt(action: () => unknown, path: string): void {
  throws(action, (error: unknown) => error instanceof ModuleError && error.path === path);
}

test("证据选择只保留种类、逻辑来源与内容审阅策略，四种来源各有稳定键", () => {
  const parsed = parseManagedEvidenceSourceSelection(selection());
  deepEqual(parsed, selection());
  equal(Object.isFrozen(parsed), true);
  equal(Object.isFrozen(parsed.source), true);
  equal(
    managedEvidenceSourceKey(parsed.source),
    `managed-path:repository:${REPOSITORY_ID}:tree:artifacts/test-run`,
  );
  const observation = parseManagedEvidenceSourceSelection({
    kind: "hook-observation",
    source: { kind: "observation", hostId: "codex", recordId: RECORD_ID },
    contentReview: "reject",
  });
  equal(managedEvidenceSourceKey(observation.source), `observation:codex:${RECORD_ID}`);
  const link = parseManagedEvidenceSourceSelection({
    kind: "link",
    source: { kind: "link", url: "https://example.com/report" },
    contentReview: "reject",
  });
  deepEqual(link.source, { kind: "link", url: "https://example.com/report", digest: null });
  equal(managedEvidenceSourceKey(link.source), "link:https://example.com/report");
  const commit = parseManagedEvidenceSourceSelection({
    kind: "commit",
    source: { kind: "commit", repositoryId: REPOSITORY_ID, commitOid: "a".repeat(40) },
    contentReview: "reject",
  });
  equal(managedEvidenceSourceKey(commit.source), `commit:${REPOSITORY_ID}:${"a".repeat(40)}`);
  deepEqual(
    parseManagedEvidenceSourceDescriptor({
      kind: "managed-path",
      root: { kind: "support-surface", surfaceId: SURFACE_ID },
      path: "reports/result.txt",
      resourceType: "file",
    }),
    {
      kind: "managed-path",
      root: { kind: "support-surface", surfaceId: SURFACE_ID },
      path: "reports/result.txt",
      resourceType: "file",
    },
  );
});

test("Manifest 来源投影：observation 带脱敏字段，link 的摘要必须显式", () => {
  const projected = parseManagedEvidenceSourceDescriptor({
    kind: "observation",
    hostId: "claude-code",
    recordId: RECORD_ID,
    event: "stop",
    recordedAt: "2026-09-10T08:00:00.000Z",
    turnId: null,
    promptDigest: null,
    lastAssistantMessageDigest: DIGEST,
    transcript: "present",
    recordDigest: DIGEST,
  });
  equal(projected.kind, "observation");
  if (projected.kind === "observation") equal(projected.transcript, "present");
  deepEqual(
    parseManagedEvidenceSourceDescriptor({
      kind: "link",
      url: "https://example.com/x",
      digest: DIGEST,
    }),
    { kind: "link", url: "https://example.com/x", digest: DIGEST },
  );
});

test("种类与来源绑定：transcript 只接引用带 transcript 的记录，其余种类各归其来源", () => {
  expectSelectionError(
    () => parseManagedEvidenceSourceSelection({ ...selection(), kind: "link" }),
    "kind",
    "$/kind",
  );
  expectSelectionError(
    () =>
      parseManagedEvidenceSourceSelection({
        kind: "test-output",
        source: { kind: "observation", hostId: "codex", recordId: RECORD_ID },
        contentReview: "reject",
      }),
    "kind",
    "$/kind",
  );
  expectSelectionError(
    () =>
      assertManagedEvidenceKindMatchesSource("transcript", {
        kind: "observation",
        hostId: "codex",
        recordId: RECORD_ID,
        event: "stop",
        recordedAt: parseUtcInstant("2026-09-10T08:00:00.000Z"),
        turnId: null,
        promptDigest: null,
        lastAssistantMessageDigest: null,
        transcript: "absent",
        recordDigest: DIGEST,
      }),
    "kind",
    "$/kind",
  );
});

test("来源拒绝物理路径、保留段、带凭证的 URL 与非法提交对象", () => {
  expectRejectedAt(
    () =>
      parseManagedEvidenceSourceSelection({
        ...selection(),
        source: { ...selection().source, path: "/private/result" },
      }),
    "$/source/path",
  );
  expectSelectionError(
    () =>
      parseManagedEvidenceSourceSelection({
        ...selection(),
        source: { ...selection().source, path: ".git/objects" },
      }),
    "path",
    "$/source/path",
  );
  for (const url of [
    "http://example.com/x",
    "https://user:secret@example.com/x",
    "https://example.com/a b",
    "ftp://example.com/x",
    "https://",
  ]) {
    expectSelectionError(() => parseManagedEvidenceLinkUrl(url), "url", "$/source/url");
  }
  expectSelectionError(
    () =>
      parseManagedEvidenceSourceSelection({
        kind: "commit",
        source: { kind: "commit", repositoryId: REPOSITORY_ID, commitOid: "not-an-oid" },
        contentReview: "reject",
      }),
    "commit",
    "$/source/commitOid",
  );
});

test("证据选择不执行 accessor 或 Proxy trap", () => {
  const accessor = Object.defineProperty(selection(), "source", {
    enumerable: true,
    get() {
      throw new Error("must not execute");
    },
  });
  expectRejectedAt(() => parseManagedEvidenceSourceSelection(accessor), "$selection/source");
  let trapCalls = 0;
  const proxy = new Proxy(selection(), {
    ownKeys() {
      trapCalls += 1;
      return [];
    },
  });
  expectRejectedAt(() => parseManagedEvidenceSourceSelection(proxy), "$selection");
  equal(trapCalls, 0);
});
