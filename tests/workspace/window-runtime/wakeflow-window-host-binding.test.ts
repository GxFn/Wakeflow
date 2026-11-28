import { deepEqual, equal, throws } from "node:assert/strict";
import { test } from "node:test";
import { parseWakeflowDurableIdOfKind } from "../../../src/contracts/identity/wakeflow-durable-id.js";
import { parseSha256Digest } from "../../../src/foundation/crypto/sha256.js";
import { ModuleError } from "../../../src/foundation/error/module-error.js";
import { parseUtcInstant } from "../../../src/foundation/time/utc-instant.js";
import { claudeCodeWindowHostIdentityProfile } from "../../../src/hosts/claude-code/claude-code-window-host-identity-profile.js";
import { codexWindowHostIdentityProfile } from "../../../src/hosts/codex/codex-window-host-identity-profile.js";
import {
  createWakeflowWindowHostBinding,
  parseWakeflowWindowHostBinding,
  parseWakeflowWindowHostBindingDocument,
  renderWakeflowWindowHostBinding,
  WakeflowWindowHostBindingError,
} from "../../../src/workspace/window-runtime/wakeflow-window-host-binding.js";
import { parseWakeflowWindowHostBindingId } from "../../../src/contracts/identity/wakeflow-window-host-binding-id.js";
import {
  parseWakeflowWindowHostHandle,
  parseWakeflowWindowHostIdentityProfile,
  WakeflowWindowHostIdentityProfileError,
} from "../../../src/workspace/window-runtime/wakeflow-window-host-identity-profile.js";

const PROGRAM_ID = parseWakeflowDurableIdOfKind(
  "program_11111111-1111-4111-8111-111111111111",
  "program",
);
const WINDOW_ID = parseWakeflowDurableIdOfKind(
  "window_22222222-2222-4222-8222-222222222222",
  "window",
);
const BINDING_ID = parseWakeflowWindowHostBindingId(
  "window_binding_33333333-3333-4333-8333-333333333333",
);
const INTENT_DIGEST = parseSha256Digest(`sha256:${"a".repeat(64)}`);

test("Host Identity Profile 把宿主 ID 当作不透明值而非旧 UUID 假设", () => {
  throws(
    () =>
      parseWakeflowWindowHostIdentityProfile({
        ...codexWindowHostIdentityProfile,
        reservedHandleValues: ["unknown", "current thread"],
      }),
    (error: unknown) =>
      error instanceof WakeflowWindowHostIdentityProfileError && error.reason === "reserved",
  );
  const handle = parseWakeflowWindowHostHandle(codexWindowHostIdentityProfile, {
    kind: "codex-thread",
    value: "host-owned:opaque/thread?id=7",
  });
  deepEqual(handle, {
    kind: "codex-thread",
    value: "host-owned:opaque/thread?id=7",
  });
  throws(
    () =>
      parseWakeflowWindowHostHandle(codexWindowHostIdentityProfile, {
        kind: "codex-thread",
        value: "current thread",
      }),
    (error: unknown) =>
      error instanceof WakeflowWindowHostIdentityProfileError && error.reason === "handle",
  );
  throws(
    () =>
      parseWakeflowWindowHostHandle(codexWindowHostIdentityProfile, {
        kind: "claude-session",
        value: "opaque",
      }),
    WakeflowWindowHostIdentityProfileError,
  );
});

test("Window Host Binding 保存私有 handle 并形成唯一确定性文档", () => {
  const handle = parseWakeflowWindowHostHandle(codexWindowHostIdentityProfile, {
    kind: "codex-thread",
    value: "host-owned:opaque/thread?id=7",
  });
  const binding = createWakeflowWindowHostBinding(
    {
      programId: PROGRAM_ID,
      hostId: "codex",
      windowId: WINDOW_ID,
      bindingId: BINDING_ID,
      handle,
      launchIntentDigest: INTENT_DIGEST,
      observedAt: parseUtcInstant("2026-08-28T10:00:02.000Z"),
      registeredAt: parseUtcInstant("2026-08-28T10:00:01.000Z"),
    },
    codexWindowHostIdentityProfile,
  );
  const document = renderWakeflowWindowHostBinding(binding);
  equal(document.includes(handle.value), true);
  equal(document.endsWith("\n"), true);
  deepEqual(
    parseWakeflowWindowHostBindingDocument(document, codexWindowHostIdentityProfile),
    binding,
  );
  equal(binding.registeredAt < binding.source.observedAt, true);

  throws(
    () => parseWakeflowWindowHostBinding(binding, claudeCodeWindowHostIdentityProfile),
    (error: unknown) =>
      error instanceof WakeflowWindowHostBindingError && error.reason === "profile",
  );

  // 另一宿主的 handle 由 handle 解析器拒绝；Binding store 把记录解析里的任何模块失败说成自己的
  // `inventory`（读回）或 `write`（创建）。
  throws(
    () =>
      parseWakeflowWindowHostBinding(
        {
          ...binding,
          handle: { kind: "claude-session", value: handle.value },
        },
        codexWindowHostIdentityProfile,
      ),
    (error: unknown) => error instanceof ModuleError,
  );
});

test("Window Host Binding 的 launch（1.3.0，G14）：握手时的启动事实随记录往返，取值按名字排序；没有它的旧记录字节不变", () => {
  const handle = parseWakeflowWindowHostHandle(codexWindowHostIdentityProfile, {
    kind: "codex-thread",
    value: "host-owned:opaque/thread?id=7",
  });
  const base = {
    programId: PROGRAM_ID,
    hostId: "codex" as const,
    windowId: WINDOW_ID,
    bindingId: BINDING_ID,
    handle,
    launchIntentDigest: INTENT_DIGEST,
    observedAt: parseUtcInstant("2026-08-28T10:00:02.000Z"),
    registeredAt: parseUtcInstant("2026-08-28T10:00:03.000Z"),
  };
  const executionDigest = parseSha256Digest(`sha256:${"b".repeat(64)}`);
  const binding = createWakeflowWindowHostBinding(
    {
      ...base,
      launch: {
        executionDigest,
        values: { transport: "project-thread", model: null, effort: "high" },
        hostVersion: "0.99.0",
      },
    },
    codexWindowHostIdentityProfile,
  );
  deepEqual(binding.launch, {
    executionDigest,
    values: { effort: "high", model: null, transport: "project-thread" },
    hostVersion: "0.99.0",
  });
  deepEqual(Object.keys(binding.launch?.values ?? {}), ["effort", "model", "transport"]);
  const document = renderWakeflowWindowHostBinding(binding);
  deepEqual(
    parseWakeflowWindowHostBindingDocument(document, codexWindowHostIdentityProfile),
    binding,
  );

  // 1.3.0 之前写下的记录没有这个键：解析后也没有，重新渲染出的字节与原文件相同。
  const legacy = createWakeflowWindowHostBinding(base, codexWindowHostIdentityProfile);
  equal("launch" in legacy, false);
  const legacyDocument = renderWakeflowWindowHostBinding(legacy);
  equal(legacyDocument.includes('"launch"'), false);
  deepEqual(
    parseWakeflowWindowHostBindingDocument(legacyDocument, codexWindowHostIdentityProfile),
    legacy,
  );

  // 取值名与取值都有界：名字不合文法、取值带控制字符、宿主版本过长都被 Schema 拒绝。
  for (const launch of [
    { executionDigest, values: { "Bad-Name": "x" }, hostVersion: null },
    { executionDigest, values: { model: "line\nbreak" }, hostVersion: null },
    { executionDigest, values: {}, hostVersion: "v".repeat(65) },
  ]) {
    throws(
      () => createWakeflowWindowHostBinding({ ...base, launch }, codexWindowHostIdentityProfile),
      (error: unknown) =>
        error instanceof WakeflowWindowHostBindingError && error.reason === "schema",
    );
  }
});
