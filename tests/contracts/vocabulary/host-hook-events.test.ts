import { deepEqual, equal } from "node:assert/strict";
import { test } from "node:test";

import {
  type HookEvent as RecordEvidenceResultHookEvent,
  WAKEFLOW_RECORD_EVIDENCE_RESULT_SCHEMA,
} from "../../../src/contracts/generated/entrypoints/wakeflow-record-evidence-result.generated.js";
import { WAKEFLOW_STATUS_RESULT_SCHEMA } from "../../../src/contracts/generated/entrypoints/wakeflow-status-result.generated.js";
import {
  type HookEvent as ManifestHookEvent,
  WAKEFLOW_MANAGED_EVIDENCE_MANIFEST_SCHEMA,
} from "../../../src/contracts/generated/governance/evidence/managed-evidence-manifest.generated.js";
import { HOST_HOOK_EVENTS, type HostHookEvent } from "../../../src/kernel/hook-observations.js";

/**
 * 0 级（纯逻辑）：宿主 hook 事件词汇的同一性（open-items W32）。kernel 的 HOST_HOOK_EVENTS 是唯一来源；
 * Manifest、record_evidence 结果与 status 结果里每一个含 "session-start" 的枚举都必须逐字等于它——此前
 * notification 只在 status 结果里，真实观察到的 notification 记录在证据准入处变成 unexpected/manifest。
 *
 * 命名规则（1.4.11，B2 挑错 S3）：发布出去的助手按文件名里的子串 `-<事件>-` 挑记录、不核对记录里的事件，所以
 * 没有一个事件名可以把另一个事件名当作以连字符分隔的一段包含在内（例如今后的 `subagent-stop` 会被每个已发布的
 * 助手读成 `stop`）。加事件名时先过这一条，或在下一次重建助手时让它们核对 `event`。
 */

/** 类型层面的同一性：生成类型多一个或少一个事件都在这里编译失败。 */
const HOOK_EVENT_TYPE_COVERAGE = {
  manifest: true,
  recordEvidenceResult: true,
} as const satisfies Readonly<{
  readonly manifest: [
    Exclude<ManifestHookEvent, HostHookEvent>,
    Exclude<HostHookEvent, ManifestHookEvent>,
  ] extends [never, never]
    ? true
    : false;
  readonly recordEvidenceResult: [
    Exclude<RecordEvidenceResultHookEvent, HostHookEvent>,
    Exclude<HostHookEvent, RecordEvidenceResultHookEvent>,
  ] extends [never, never]
    ? true
    : false;
}>;

/** Schema 值里所有含 "session-start" 的 enum 数组，不管嵌在 $defs 还是内联在属性里。 */
function hookEventEnums(value: unknown, found: readonly unknown[][] = []): readonly unknown[][] {
  if (Array.isArray(value)) {
    return value.reduce<readonly unknown[][]>((all, item) => hookEventEnums(item, all), found);
  }
  if (typeof value !== "object" || value === null) return found;
  const record = value as Readonly<Record<string, unknown>>;
  const candidate = record.enum;
  const own =
    Array.isArray(candidate) && candidate.includes("session-start") ? [...found, candidate] : found;
  return Object.values(record).reduce<readonly unknown[][]>(
    (all, child) => hookEventEnums(child, all),
    own,
  );
}

test("每份 Schema 里的 hook 事件枚举都与 HOST_HOOK_EVENTS 逐字相同（W32）", () => {
  deepEqual(HOOK_EVENT_TYPE_COVERAGE, { manifest: true, recordEvidenceResult: true });
  equal(HOST_HOOK_EVENTS.includes("notification"), true);
  for (const [name, schema] of [
    ["managed-evidence-manifest", WAKEFLOW_MANAGED_EVIDENCE_MANIFEST_SCHEMA],
    ["wakeflow-record-evidence-result", WAKEFLOW_RECORD_EVIDENCE_RESULT_SCHEMA],
    ["wakeflow-status-result", WAKEFLOW_STATUS_RESULT_SCHEMA],
  ] as const) {
    const enums = hookEventEnums(schema);
    equal(enums.length > 0, true, `${name} declares a hook event enum`);
    for (const candidate of enums) deepEqual(candidate, [...HOST_HOOK_EVENTS], name);
  }
});

/** `name` 里有没有把 `other` 当作连字符分隔的一段：助手的文件名子串 `-<事件>-` 会把它当成 `other`。 */
function containsAsHyphenRun(name: string, other: string): boolean {
  return `-${name}-`.includes(`-${other}-`);
}

test("事件命名规则（1.4.11）：没有一个事件名把另一个事件名当作以连字符分隔的一段包含在内", () => {
  // 规则本身认得出要防的那一种，也不误伤只是字母相同的名字。
  equal(containsAsHyphenRun("subagent-stop", "stop"), true);
  equal(containsAsHyphenRun("stop-hook", "stop"), true);
  equal(containsAsHyphenRun("stopped", "stop"), false);
  equal(containsAsHyphenRun("post-model-switch", "stop"), false);
  for (const name of HOST_HOOK_EVENTS) {
    for (const other of HOST_HOOK_EVENTS) {
      if (name === other) continue;
      equal(containsAsHyphenRun(name, other), false, `${name} contains ${other}`);
    }
  }
});
