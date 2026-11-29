import { equal, throws } from "node:assert/strict";
import { test } from "node:test";

import {
  parseDeterministicJsonDocument,
  renderDeterministicJsonDocument,
} from "../../../../src/foundation/data/deterministic-json-document.js";
import type { JsonObject, JsonValue } from "../../../../src/foundation/data/json-value.js";
import { ModuleError } from "../../../../src/foundation/error/module-error.js";
import {
  createDemandEventSourcingPublicationTransaction,
  parseDemandEventSourcingPublicationTransactionDocument,
  renderDemandEventSourcingPublicationTransaction,
} from "../../../../src/governance/demand/publication/demand-event-sourcing-publication-transaction.js";
import { pinPublicationTransactionDraft } from "../event-sourcing/demand-event-sourcing-byte-pins.fixture.js";

/**
 * 发布日志只有一种表示（0 级，纯逻辑；open-items L27，主题 D 批 7 的 C2 之前钉下）。
 *
 * 日志文档读回时要与它自己的渲染逐字节相同。`initialCommand` 今天由命令解析按固定键序重建，所以一份内容相同、
 * 只是 `initialCommand` 键序不同的日志被拒为 `representation`。C2 让 `initialCommand` 由日志的 Schema 认定类型、
 * 不再经命令解析；它仍须按同一键序重建，这份日志仍被拒。这里在改动之前钉住这条拒绝。
 */

function isJsonObject(value: JsonValue | undefined): value is JsonObject {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function representationError(error: unknown): boolean {
  return (
    error instanceof ModuleError &&
    error.code === "wakeflow-demand-event-sourcing-publication-transaction" &&
    error.reason === "representation"
  );
}

test("发布日志的 initialCommand 键序不是规范键序时被拒为 representation，规范的那一份照常读回", () => {
  const text = renderDemandEventSourcingPublicationTransaction(
    createDemandEventSourcingPublicationTransaction(pinPublicationTransactionDraft()),
  );
  equal(
    renderDemandEventSourcingPublicationTransaction(
      parseDemandEventSourcingPublicationTransactionDocument(text),
    ),
    text,
  );

  const document = parseDeterministicJsonDocument(text, "$transaction");
  if (!isJsonObject(document)) throw new Error("Expected the journal to be a JSON object.");
  const command = document.initialCommand;
  if (!isJsonObject(command)) throw new Error("Expected initialCommand to be a JSON object.");
  for (const [name, reorder] of [
    ["sorted keys", (keys: string[]) => [...keys].sort()],
    ["reversed keys", (keys: string[]) => [...keys].reverse()],
  ] as const) {
    const keys = reorder(Object.keys(command));
    const reordered = renderDeterministicJsonDocument(
      { ...document, initialCommand: Object.fromEntries(keys.map((key) => [key, command[key]])) },
      "$transaction",
    );
    equal(reordered === text, false, name);
    equal(reordered.length, text.length, name);
    throws(
      () => parseDemandEventSourcingPublicationTransactionDocument(reordered),
      representationError,
      name,
    );
  }
});
