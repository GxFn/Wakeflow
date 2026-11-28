import { deepEqual, equal, throws } from "node:assert/strict";
import { test } from "node:test";

import {
  createWakeflowDurableId,
  type ParsedWakeflowDurableId,
  parseWakeflowDurableId,
  parseWakeflowDurableIdOfKind,
  parseWakeflowDurableIdOfKindOrNull,
  WAKEFLOW_DURABLE_ID_KINDS,
  type WakeflowDurableId,
  WakeflowDurableIdError,
  type WakeflowDurableIdErrorReason,
  type WakeflowDurableIdKind,
} from "../../../src/contracts/identity/wakeflow-durable-id.js";
import {
  createUuidV4,
  parseUuidV4,
  type UuidV4,
} from "../../../src/foundation/identity/uuid-v4.js";

const FIXED_UUID_TEXT = "12345678-90ab-4cde-8fab-1234567890ab";
const FIXED_UUID = parseUuidV4(FIXED_UUID_TEXT);
const RETIRED_DURABLE_ID_KINDS = [
  "confirmation",
  "delivery",
  "delivery-run",
  "dispatch-group",
  "dispatch-packet",
  "pod-design-handoff",
  "pod-design-request",
  "preservation",
  "review-candidate",
  "todo",
] as const;

function expectWakeflowDurableIdError(
  action: () => unknown,
  reason: WakeflowDurableIdErrorReason,
  expectedPath: string,
): WakeflowDurableIdError {
  let caught: unknown;
  try {
    action();
  } catch (error: unknown) {
    caught = error;
  }

  if (!(caught instanceof WakeflowDurableIdError)) {
    throw new Error("Expected WakeflowDurableIdError.");
  }
  equal(caught.name, "WakeflowDurableIdError");
  equal(caught.code, "wakeflow-durable-id");
  equal(caught.reason, reason);
  equal(caught.path, expectedPath);
  return caught;
}

function asDurableKind(value: unknown): WakeflowDurableIdKind {
  return value as WakeflowDurableIdKind;
}

function asUuidV4(value: unknown): UuidV4 {
  return value as UuidV4;
}

test("durable kind vocabulary is runtime frozen and parser-compatible", () => {
  equal(Object.isFrozen(WAKEFLOW_DURABLE_ID_KINDS), true);
  throws(() => (WAKEFLOW_DURABLE_ID_KINDS as unknown as string[]).push("lease"), TypeError);

  for (const kind of WAKEFLOW_DURABLE_ID_KINDS) {
    const value = createWakeflowDurableId(kind, FIXED_UUID);
    const parsed = parseWakeflowDurableId(value);
    equal(parsed.kind, kind);
    equal(parsed.uuid, FIXED_UUID);
    equal(parsed.value, value);
    equal(parseWakeflowDurableIdOfKind(value, kind), value);
  }
});

test("creation preserves the exact kind in the branded return type", () => {
  const programId: WakeflowDurableId<"program"> = createWakeflowDurableId("program", FIXED_UUID);
  equal(programId, `program_${FIXED_UUID_TEXT}`);

  const broadId: WakeflowDurableId = programId;
  equal(broadId, programId);

  // @ts-expect-error program ID 不能赋给 window ID。
  const wrongKind: WakeflowDurableId<"window"> = programId;
  equal(wrongKind, programId);

  const uncheckedText: string = `program_${FIXED_UUID_TEXT}`;
  // @ts-expect-error 未经解析的普通 string 不能直接获得 durable ID 品牌。
  const uncheckedId: WakeflowDurableId<"program"> = uncheckedText;
  equal(uncheckedId, uncheckedText);
});

test("untyped parsing returns frozen discriminated lexical facts", () => {
  const value = `repository_${FIXED_UUID_TEXT}`;
  const parsed = parseWakeflowDurableId(value);

  deepEqual(parsed, {
    kind: "repository",
    uuid: FIXED_UUID_TEXT,
    value,
  });
  equal(Object.isFrozen(parsed), true);

  const facts: ParsedWakeflowDurableId = parsed;
  if (facts.kind === "repository") {
    const narrowed: WakeflowDurableId<"repository"> = facts.value;
    equal(narrowed, value);
  } else {
    throw new Error("Expected repository lexical facts.");
  }
});

test("kind-specific parsing returns the requested branded scalar", () => {
  const value = `requirement_${FIXED_UUID_TEXT}`;
  const requirementId: WakeflowDurableId<"requirement"> = parseWakeflowDurableIdOfKind(
    value,
    "requirement",
    "$.requirementId",
  );

  equal(requirementId, value);
  expectWakeflowDurableIdError(
    () => parseWakeflowDurableIdOfKind(value, "window", "$.windowId"),
    "kind-mismatch",
    "$.windowId",
  );
});

test("the null-returning kind parser brands a valid name and skips every lexical failure", () => {
  const value = `demand_${FIXED_UUID_TEXT}`;
  const demandId: WakeflowDurableId<"demand"> | null = parseWakeflowDurableIdOfKindOrNull(
    value,
    "demand",
  );

  equal(demandId, value);
  for (const rejected of [
    `pod_${FIXED_UUID_TEXT}`,
    `demand_${FIXED_UUID_TEXT}.json`,
    `demand_${FIXED_UUID_TEXT.toUpperCase()}`,
    "notes",
    42,
    null,
  ]) {
    equal(parseWakeflowDurableIdOfKindOrNull(rejected, "demand"), null);
  }
});

test("parsing rejects malformed, unknown, non-durable, and invalid UUID values", () => {
  const invalidCases: readonly Readonly<{
    value: unknown;
    reason: WakeflowDurableIdErrorReason;
  }>[] = [
    { value: null, reason: "format" },
    { value: {}, reason: "format" },
    { value: FIXED_UUID_TEXT, reason: "format" },
    { value: `_${FIXED_UUID_TEXT}`, reason: "format" },
    { value: `program__${FIXED_UUID_TEXT}`, reason: "format" },
    { value: `PROGRAM_${FIXED_UUID_TEXT}`, reason: "kind-unknown" },
    { value: `binding_${FIXED_UUID_TEXT}`, reason: "kind-unknown" },
    { value: `lease_${FIXED_UUID_TEXT}`, reason: "kind-unknown" },
    ...RETIRED_DURABLE_ID_KINDS.map((kind) => ({
      value: `${kind}_${FIXED_UUID_TEXT}`,
      reason: "kind-unknown" as const,
    })),
    {
      value: "program_12345678-90ab-7cde-8fab-1234567890ab",
      reason: "uuid-format",
    },
    {
      value: "program_12345678-90ab-4cde-cfab-1234567890ab",
      reason: "uuid-format",
    },
    {
      value: `program_${FIXED_UUID_TEXT.toUpperCase()}`,
      reason: "uuid-format",
    },
  ];

  for (const invalidCase of invalidCases) {
    expectWakeflowDurableIdError(
      () => parseWakeflowDurableId(invalidCase.value, "$.id"),
      invalidCase.reason,
      "$.id",
    );
  }
});

test("creation and expected-kind boundaries revalidate runtime values", () => {
  expectWakeflowDurableIdError(
    () => createWakeflowDurableId(asDurableKind("binding"), FIXED_UUID),
    "kind-unknown",
    "$kind",
  );
  expectWakeflowDurableIdError(
    () => createWakeflowDurableId("program", asUuidV4("not-a-uuid")),
    "uuid-format",
    "$uuid",
  );
  expectWakeflowDurableIdError(
    () =>
      parseWakeflowDurableIdOfKind(`program_${FIXED_UUID_TEXT}`, asDurableKind("binding"), "$.id"),
    "kind-unknown",
    "$expectedKind",
  );

  let conversionCalls = 0;
  const executableValue = {
    toString() {
      conversionCalls += 1;
      return `program_${FIXED_UUID_TEXT}`;
    },
  };
  expectWakeflowDurableIdError(
    () => parseWakeflowDurableId(executableValue, "$.id"),
    "format",
    "$.id",
  );
  equal(conversionCalls, 0);
});

test("default creation composes the official UUIDv4 source", () => {
  const demandId = createWakeflowDurableId("demand");
  const parsed = parseWakeflowDurableId(demandId);

  equal(parsed.kind, "demand");
  equal(parsed.value, demandId);
  equal(parsed.uuid.length, FIXED_UUID_TEXT.length);

  const injectedUuid = createUuidV4(() => FIXED_UUID_TEXT);
  equal(createWakeflowDurableId("evidence", injectedUuid), `evidence_${FIXED_UUID_TEXT}`);
});

test("errors normalize paths and do not disclose rejected identity material", () => {
  const rejected = "private-kind_private-uuid";
  const error = expectWakeflowDurableIdError(
    () => parseWakeflowDurableId(rejected, ""),
    "kind-unknown",
    "$",
  );

  equal(error.message.includes("private-kind"), false);
  equal(error.message.includes("private-uuid"), false);
  equal("cause" in error, false);
});
