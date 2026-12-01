import { deepEqual, equal, ok, throws } from "node:assert/strict";
import { test } from "node:test";

import { parseWakeflowDurableIdOfKind } from "../../../src/contracts/identity/wakeflow-durable-id.js";
import { ModuleError } from "../../../src/foundation/error/module-error.js";
import { parsePortableResourcePath } from "../../../src/foundation/filesystem/portable-resource-path.js";
import { parseUtcInstant } from "../../../src/foundation/time/utc-instant.js";
import * as callbackModule from "../../../src/governance/result/target-result-callback.js";
import {
  assertTargetResultCallbackRecordRelations,
  assertTargetResultCallbackReissueRelations,
  assertTargetResultEvidenceResolutionRelations,
  computeTargetResultCallbackPromptDigest,
  createTargetResultCallbackRecord,
  createTargetResultCallbackReissue,
  decodeTargetResultCallbackRecord,
  decodeTargetResultCallbackReissue,
  deriveTargetResultCallbackId,
} from "../../../src/governance/result/target-result-callback.js";
import { DELIVERY_REARM_LIMIT } from "../../../src/governance/delivery/delivery-rearm.js";
import { MAXIMUM_WORK_CLAIM_GENERATION } from "../../../src/governance/delivery/work-claims.js";
import {
  DELIVERY_BINDING_DIGEST,
  DELIVERY_BINDING_ID,
} from "../delivery/delivery-records.fixture.js";

/**
 * Governance / Result 回调记录的构造与解码，0 级（纯逻辑；open-items L27）。
 *
 * 能力层用构造函数签发回调与重发：命令不再经解析，写进事件的键序就是构造函数给出的键序，所以这里钉住它；
 * 构造函数自己算 prompt 摘要、核对代际关系。读回的记录由事件 Schema 认定之后交给解码函数：解码出来的值与
 * 签发的那一份逐成员相同，时刻与（重发的）绑定身份仍要解析。三种记录自己的关系各有一个函数，事件的关系检查
 * 在解码之后、决策时与写入边界都调用它们；解码时的各条拒绝由字节钉子的解码结果表钉住。
 */

const RESULT_ID = parseWakeflowDurableIdOfKind(
  "target-result_66666666-6666-4666-8666-666666666666",
  "target-result",
);
const WINDOW_ID = parseWakeflowDurableIdOfKind(
  "window_55555555-5555-4555-8555-555555555555",
  "window",
);
const ISSUED_AT = parseUtcInstant("2026-08-29T09:56:00.000Z");
const PROMPT = "Wakeflow callback fixture";

function callbackError(reason: string) {
  return (error: unknown) =>
    error instanceof ModuleError &&
    error.code === "wakeflow-target-result-callback" &&
    error.reason === reason;
}

function record() {
  return createTargetResultCallbackRecord({
    callbackId: deriveTargetResultCallbackId(RESULT_ID),
    controllerWindowId: WINDOW_ID,
    bindingId: DELIVERY_BINDING_ID,
    bindingDigest: DELIVERY_BINDING_DIGEST,
    portablePrompt: PROMPT,
    issuedAt: ISSUED_AT,
  });
}

function reissue(previousGeneration: number, generation: number) {
  const issued = record();
  return createTargetResultCallbackReissue({
    targetResultId: RESULT_ID,
    callbackId: issued.callbackId,
    previousGeneration,
    generation,
    controllerWindowId: WINDOW_ID,
    bindingId: DELIVERY_BINDING_ID,
    bindingDigest: DELIVERY_BINDING_DIGEST,
    promptDigest: issued.promptDigest,
    issuedAt: ISSUED_AT,
  });
}

test("签发的回调记录：摘要由 prompt 算出，代际为 1，键序是持久化的键序，值是冻结的", () => {
  const issued = record();
  deepEqual(Object.keys(issued), [
    "callbackId",
    "controllerWindowId",
    "bindingId",
    "bindingDigest",
    "portablePrompt",
    "promptDigest",
    "generation",
    "issuedAt",
  ]);
  equal(issued.promptDigest, computeTargetResultCallbackPromptDigest(PROMPT));
  equal(issued.generation, 1);
  ok(Object.isFrozen(issued));

  // 写进事件再读回（JSON 形状，由事件 Schema 认定）：解码出来的就是签发的那一份。
  const decoded = decodeTargetResultCallbackRecord(JSON.parse(JSON.stringify(issued)));
  deepEqual(decoded, issued);
  deepEqual(Object.keys(decoded), Object.keys(issued));
  // 记录自己的关系：摘要覆盖的就是这份 prompt。带类型的值（不经构造函数）对不上时被拒。
  assertTargetResultCallbackRecordRelations(decoded);
  throws(
    () =>
      assertTargetResultCallbackRecordRelations({
        ...issued,
        portablePrompt: `${PROMPT} changed`,
      }),
    callbackError("relation"),
  );
});

test("签发的重发：键序是持久化的键序，新一代恰好是上一代加一，并且不超过代际上限（声明代际上限，S5）", () => {
  const second = reissue(1, 2);
  deepEqual(Object.keys(second), [
    "targetResultId",
    "callbackId",
    "previousGeneration",
    "generation",
    "controllerWindowId",
    "bindingId",
    "bindingDigest",
    "promptDigest",
    "issuedAt",
  ]);
  ok(Object.isFrozen(second));
  deepEqual(decodeTargetResultCallbackReissue(JSON.parse(JSON.stringify(second))), second);
  equal(
    reissue(MAXIMUM_WORK_CLAIM_GENERATION - 1, MAXIMUM_WORK_CLAIM_GENERATION).generation,
    MAXIMUM_WORK_CLAIM_GENERATION,
  );
  for (const [previousGeneration, generation] of [
    [1, 3],
    [2, 2],
    [0, 1],
    [MAXIMUM_WORK_CLAIM_GENERATION, MAXIMUM_WORK_CLAIM_GENERATION + 1],
  ] as const) {
    throws(() => reissue(previousGeneration, generation), callbackError("relation"));
    throws(
      () => assertTargetResultCallbackReissueRelations({ previousGeneration, generation }),
      callbackError("relation"),
    );
  }
});

test("回调的两个阈值各只有一个来源（S5）：回调模块不再自己写代际上限与静默阈值，调用处直接用声明代际上限与投递落地静默；代际上限是一次签发加 rearm 上限次重发", () => {
  deepEqual(
    Object.keys(callbackModule).filter((name) => name.startsWith("TARGET_RESULT_CALLBACK_")),
    [],
  );
  equal(MAXIMUM_WORK_CLAIM_GENERATION, DELIVERY_REARM_LIMIT + 1);
});

test("证据解析收据的关系：定位符不重复，字节数是安全的非负整数", () => {
  const entry = {
    ref: parsePortableResourcePath("artifacts/managed-evidence/example/payload/content"),
    digest: DELIVERY_BINDING_DIGEST,
    evidenceId: parseWakeflowDurableIdOfKind(
      "evidence_77777777-7777-4777-8777-777777777777",
      "evidence",
    ),
    bytes: 5,
  };
  const other = { ...entry, ref: parsePortableResourcePath("artifacts/other/payload/content") };
  assertTargetResultEvidenceResolutionRelations([]);
  assertTargetResultEvidenceResolutionRelations([entry, other]);
  throws(
    () => assertTargetResultEvidenceResolutionRelations([entry, entry]),
    callbackError("relation"),
  );
  for (const bytes of [-1, 1.5, Number.MAX_SAFE_INTEGER + 1]) {
    throws(
      () => assertTargetResultEvidenceResolutionRelations([{ ...entry, bytes }]),
      callbackError("relation"),
    );
  }
});
