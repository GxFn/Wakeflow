import { deepEqual, equal, rejects, throws } from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { parseWakeflowDurableIdOfKind } from "../../../src/contracts/identity/wakeflow-durable-id.js";
import { ModuleError } from "../../../src/foundation/error/module-error.js";
import { parsePortableResourcePath } from "../../../src/foundation/filesystem/portable-resource-path.js";
import { RootedDirectory } from "../../../src/foundation/filesystem/rooted-directory.js";
import { OperationAbortedError } from "../../../src/foundation/node/abort-signal.js";
import { parseUtcInstant } from "../../../src/foundation/time/utc-instant.js";
import {
  admitDemandAuthority,
  createDemandAuthority,
  DemandAuthorityError,
  parseDemandAuthority,
} from "../../../src/governance/demand/model/demand-authority.js";
import {
  createDemandIdentity,
  DemandIdentityError,
  parseDemandIdentity,
} from "../../../src/governance/demand/model/demand-identity.js";
import {
  parseRequirementLineageReference,
  type RequirementLineageReference,
} from "../../../src/governance/ledger/requirement-lineage.js";
import { LedgerAuthorityStore } from "../../../src/governance/ledger/ledger-authority-store.js";
import {
  createLedgerAuthorityMemberReference,
  parseLedgerAuthorityMemberReference,
} from "../../../src/governance/ledger/ledger-authority-reader.js";
import { useDisposableDurability } from "../../support/disposable-durability.js";
import { publishFixtureRequirement } from "../ledger/requirement-package.fixture.js";
import { requirementLineageOf } from "./requirement-board.fixture.js";

useDisposableDurability();

const PROGRAM_ID = parseWakeflowDurableIdOfKind(
  "program_11111111-1111-4111-8111-111111111111",
  "program",
);
const DEMAND_ID = parseWakeflowDurableIdOfKind(
  "demand_22222222-2222-4222-8222-222222222222",
  "demand",
);
const REQUIREMENT_ID = parseWakeflowDurableIdOfKind(
  "requirement_33333333-3333-4333-8333-333333333333",
  "requirement",
);
const CREATED_AT = parseUtcInstant("2026-08-26T10:00:00.000Z");

const REQUIREMENT_LINEAGE = parseRequirementLineageReference({
  artifactKind: "wakeflow-requirement-lineage",
  schemaVersion: 1,
  requirementId: REQUIREMENT_ID,
  recordRef: `requirements/${REQUIREMENT_ID}/record.json`,
  recordDigest: `sha256:${"a".repeat(64)}`,
});

const POD_ID = "pod_99999999-9999-4999-8999-999999999999";

function identityDraft(
  podId: string = POD_ID,
  source: Readonly<RequirementLineageReference> = REQUIREMENT_LINEAGE,
  title = "Demand Event Sourcing",
) {
  return {
    programId: PROGRAM_ID,
    demandId: DEMAND_ID,
    title,
    goal: "以 immutable domain event 作为 Demand 可变状态唯一权威",
    completionDefinition: "删除 snapshot 后 replay 得到同一 state digest",
    demandType: "requirement" as const,
    source,
    podId,
  };
}

async function ledgerFixture() {
  const rootPath = mkdtempSync(path.join(os.tmpdir(), "wakeflow-demand-authority-"));
  const root = await RootedDirectory.open(rootPath);
  const store = new LedgerAuthorityStore(root);
  await store.initialize({ freshLedger: true });
  const loaded = await publishFixtureRequirement(store, {
    requirementId: REQUIREMENT_ID,
  });
  const refs = loaded.documents.map((document) =>
    createLedgerAuthorityMemberReference(loaded, document.path),
  );
  return { rootPath, root, store, loaded, refs };
}

test("Demand identity binds exact requirement lineage and contains no legacy entry mode", () => {
  const identity = createDemandIdentity(identityDraft(), {
    clock: () => CREATED_AT,
  });

  equal(identity.artifactKind, "wakeflow-demand-identity");
  equal(identity.createdAt, CREATED_AT);
  deepEqual(identity.source, REQUIREMENT_LINEAGE);
  equal(Object.hasOwn(identity, "entryMode"), false);
  deepEqual(parseDemandIdentity(identity), identity);

  throws(
    () => parseDemandIdentity({ ...identity, entryMode: "design-delivery" }),
    DemandIdentityError,
  );
});

test("Demand identity draft is closed before the wall clock is read", () => {
  let clockCalls = 0;
  // 标题是请求原文：非 NFC 文本在读时钟之前就被这一次解析拒绝。
  throws(
    () =>
      createDemandIdentity(identityDraft(undefined, undefined, "Café"), {
        clock: () => {
          clockCalls += 1;
          return CREATED_AT;
        },
      }),
    (error: unknown) => error instanceof DemandIdentityError && error.reason === "text",
  );
  equal(clockCalls, 0);

  throws(
    () =>
      createDemandIdentity(identityDraft(), {
        clock: () => {
          throw new Error("private clock failure");
        },
      }),
    DemandIdentityError,
  );
});

test("mandatory Demand authority resolves complete package roles and rejects legacy entryMode", async () => {
  const { rootPath, root, store, loaded, refs } = await ledgerFixture();
  try {
    const identity = createDemandIdentity(identityDraft(undefined, requirementLineageOf(loaded)), {
      clock: () => CREATED_AT,
    });
    const authority = createDemandAuthority(identity, {
      authorityRefs: refs,
      testingDecision: {
        mode: "controller-only",
        summary: "运行新增 TypeScript 聚焦测试",
        environmentMemberRef: null,
      },
    });

    equal(authority.artifactKind, "wakeflow-demand-authority");
    equal(authority.demandId, DEMAND_ID);
    equal(Object.hasOwn(authority, "entryMode"), false);
    deepEqual(
      authority.authorityRefs.map((reference) => reference.role),
      ["landing", "requirement"],
    );
    const admitted = await admitDemandAuthority(identity, authority, store);
    equal(admitted.resolvedAuthority.length, refs.length);
    const controller = new AbortController();
    controller.abort();
    await rejects(
      admitDemandAuthority(identity, authority, store, {
        signal: controller.signal,
      }),
      OperationAbortedError,
    );

    throws(
      () =>
        parseDemandAuthority(
          {
            ...authority,
            entryMode: "controller-inline",
          },
          identity,
        ),
      DemandAuthorityError,
    );
    throws(
      () =>
        createDemandAuthority(identity, {
          authorityRefs: refs.filter((reference) => reference.role !== "landing"),
          testingDecision: authority.testingDecision,
        }),
      (error: unknown) => error instanceof DemandAuthorityError && error.reason === "role",
    );
    // 同一角色两个成员同样违反“恰好一个”：下游按角色 `.find` 不能在两个成员之间猜。
    const landing = refs.find((reference) => reference.role === "landing");
    if (landing === undefined) throw new Error("fixture must publish a landing member");
    const duplicateLanding = parseLedgerAuthorityMemberReference({
      ...landing,
      memberPath: landing.memberPath.replace(/landing\.md$/u, "landing-copy.md"),
      memberRef: landing.memberRef.replace(/landing\.md$/u, "landing-copy.md"),
    });
    throws(
      () =>
        createDemandAuthority(identity, {
          authorityRefs: [duplicateLanding, ...refs],
          testingDecision: authority.testingDecision,
        }),
      (error: unknown) => error instanceof DemandAuthorityError && error.reason === "role",
    );
    // 成员的 recordDigest 与身份记录的需求包记录不一致：必须按身份关系拒绝。
    const [firstRef, ...restRefs] = authority.authorityRefs;
    if (firstRef === undefined) throw new Error("fixture must publish members");
    const lastChar = firstRef.recordDigest.at(-1) === "0" ? "1" : "0";
    const foreignDigest = `${firstRef.recordDigest.slice(0, -1)}${lastChar}`;
    throws(
      () =>
        parseDemandAuthority(
          {
            ...authority,
            authorityRefs: [{ ...firstRef, recordDigest: foreignDigest }, ...restRefs],
          },
          identity,
        ),
      (error: unknown) =>
        error instanceof DemandAuthorityError &&
        error.reason === "identity" &&
        error.path === "$/authorityRefs",
    );
  } finally {
    await root.close();
    rmSync(rootPath, { recursive: true, force: true });
  }
});

test("real-environment testing no longer binds a Ledger environment member", async () => {
  const { rootPath, root, loaded, refs } = await ledgerFixture();
  try {
    const identity = createDemandIdentity(identityDraft(undefined, requirementLineageOf(loaded)), {
      clock: () => CREATED_AT,
    });
    const authority = createDemandAuthority(identity, {
      authorityRefs: refs,
      testingDecision: {
        mode: "real-environment",
        summary: "在已确认的真实环境中执行任务包内的测试合同",
        environmentMemberRef: null,
      },
    });
    equal(authority.testingDecision.environmentMemberRef, null);
    throws(
      () =>
        createDemandAuthority(identity, {
          authorityRefs: refs,
          testingDecision: {
            ...authority.testingDecision,
            environmentMemberRef: authority.authorityRefs[0].memberRef,
          },
        }),
      (error: unknown) => error instanceof DemandAuthorityError && error.reason === "testing",
    );
  } finally {
    await root.close();
    rmSync(rootPath, { recursive: true, force: true });
  }
});

function isLineageError(error: unknown, reason: string): error is ModuleError<string> {
  return (
    error instanceof ModuleError &&
    error.code === "wakeflow-requirement-lineage" &&
    error.reason === reason
  );
}

test("Requirement lineage is a closed JSON reference bound to the Ledger layout", () => {
  equal(REQUIREMENT_LINEAGE.recordRef, parsePortableResourcePath(REQUIREMENT_LINEAGE.recordRef));
  throws(
    () =>
      parseRequirementLineageReference({
        ...REQUIREMENT_LINEAGE,
        boardRef: ".wakeflow-active/current/board/index.md",
      }),
    (error: unknown) => isLineageError(error, "schema"),
  );
  throws(
    () =>
      parseRequirementLineageReference({
        ...REQUIREMENT_LINEAGE,
        recordRef: `requirements/${REQUIREMENT_ID}/requirement.md`,
      }),
    (error: unknown) => isLineageError(error, "path"),
  );
  // 外层记录给出位置时，谱系自己的规则与值解析器的拒绝都落在它之下。
  throws(
    () =>
      parseRequirementLineageReference(
        { ...REQUIREMENT_LINEAGE, recordRef: `requirements/${REQUIREMENT_ID}/requirement.md` },
        "$/packageSource",
      ),
    (error: unknown) => isLineageError(error, "path") && error.path === "$/packageSource/recordRef",
  );
  throws(
    () =>
      parseRequirementLineageReference(
        { ...REQUIREMENT_LINEAGE, recordDigest: "sha256:short" },
        "$/packageSource",
      ),
    (error: unknown) =>
      error instanceof ModuleError && error.path === "$/packageSource/recordDigest",
  );
});
