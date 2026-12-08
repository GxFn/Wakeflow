import { equal, ok } from "node:assert/strict";
import { test } from "node:test";
import fc from "fast-check";

import { parseSha256Digest, type Sha256Digest } from "../../../src/foundation/crypto/sha256.js";
import { findPromptLanding } from "../../../src/kernel/prompt-digest.js";
import {
  helperLanding,
  type LandingPick,
  landingDisagreement,
} from "../../../tooling/metrics/workspace-census.js";
import { assertProperty } from "../../support/property.js";

/**
 * 级别 0（纯逻辑；`tests/tooling` 的缺省是 4 级）：哪条记录证明一次投递落地了，助手的规则对拍服务端的规则（1.4.12
 * T0a，调研 s8 #4，open-items L32）。助手的规则用维护者普查里照写的那一份（`workspace-census.ts` 的 `helperLanding`，
 * 由 `claude-code-landing-conversed-rule.test.ts` 钉在发布的助手字节上）：同一会话里摘要相符的最新一条，没有再取带
 * 许可标识的最新一条，不限时间。服务端：自投递第一次准备的时刻起的记录（按文件名先后），经 `findPromptLanding`
 * 取第一条。
 *
 * 认可的差别按 L32 今天的样子（含 2026-12-06 的补记）只有一条，每次分歧都必须恰好是它，它按服务端认的方式（摘要、
 * 标识）分开计、两种都必须至少命中一次（认可死了也失败）：① 准备之后有几条记录按同一种方式对得上——两边都说落地了，
 * 服务端取最早的，助手取最新的。
 * L32 原先另列的 ② 只有准备之前的记录、③ 准备之前一条完整的而之后一条改过的，补记证明走不到：服务端的下界是信封
 * 第一次准备的时刻，重新武装沿用同一个信封、时刻与 prompt，所以带着这份许可的摘要或标识的记录不会早于它。生成器
 * 因此不在准备之前造这样的记录；准备之前只有别的投递的记录（摘要 D2、标识 P2）与没有摘要的记录。助手的标识取自
 * Wakeflow 渲染的许可文本，恰好一行，所以总是 [P]。
 */

const ISSUED_MS = Date.UTC(2026, 11, 7, 9, 0, 0);
const ISSUED = new Date(ISSUED_MS).toISOString();
const D = parseSha256Digest(`sha256:${"d".repeat(64)}`);
const D2 = parseSha256Digest(`sha256:${"e".repeat(64)}`);
const P = "target-delivery_11111111-1111-4111-8111-111111111111";
const P2 = "target-delivery_22222222-2222-4222-8222-222222222222";

interface PromptRecord {
  readonly recordId: string;
  readonly event: string;
  readonly sessionId: string;
  readonly cwd: string;
  readonly recordedAt: string;
  readonly promptDigest: Sha256Digest | null;
  readonly promptPermitIds: readonly string[] | null;
  readonly startSource: null;
}

const record = fc
  .record({
    minute: fc.integer({ min: -3, max: 5 }),
    ms: fc.nat({ max: 2 }),
    digest: fc.constantFrom(D, D2, null),
    ids: fc.option(fc.subarray([P, P2]), { nil: null }),
    n: fc.integer({ min: 1, max: 4 }),
  })
  .map(({ minute, ms, digest, ids, n }): PromptRecord => {
    const before = minute < 0;
    return {
      recordId: `0000000${n}-0000-4000-8000-${String((minute + 3) * 10 + ms).padStart(12, "0")}`,
      event: "user-prompt-submit",
      sessionId: "0f0f0f0f-1111-4222-8333-444444444444",
      cwd: "/workspace/product",
      recordedAt: new Date(ISSUED_MS + minute * 60_000 + ms).toISOString(),
      // 准备之前不会有带这份许可的摘要或标识的记录（L32 的 2026-12-06 补记）。
      promptDigest: before && digest === D ? D2 : digest,
      promptPermitIds: before && ids !== null ? ids.filter((id) => id !== P) : ids,
      startSource: null,
    };
  });

/** 按文件名（`<时刻>-<事件>-<标识>.json`）先后，同一个标识只留一条。 */
function byFileName(records: readonly PromptRecord[]): PromptRecord[] {
  const key = (value: PromptRecord) => `${value.recordedAt}-${value.recordId}`;
  const unique = new Map(records.map((value) => [key(value), value]));
  return [...unique.values()].sort((left, right) => (key(left) < key(right) ? -1 : 1));
}

function pick(landed: { readonly record: PromptRecord } | null): LandingPick {
  return landed === null
    ? { verdict: "not-landed", record: null }
    : { verdict: "landed", record: landed.record };
}

type Landing = { readonly record: PromptRecord; readonly match: "digest" | "identity" } | null;

const APPROVED = [
  {
    id: "L32-1 several matches after issuance: the server takes the earliest, the helper the latest",
    matches: (afterIssuance: readonly PromptRecord[], helper: Landing, server: Landing) => {
      if (helper === null || server === null || helper.match !== server.match) return false;
      const matching = afterIssuance.filter((value) =>
        server.match === "digest" ? value.promptDigest === D : value.promptPermitIds?.includes(P),
      );
      return (
        matching.length >= 2 && server.record === matching[0] && helper.record === matching.at(-1)
      );
    },
  },
] as const;

test("落地规则：助手与服务端的分歧只有 L32 认可的那一条，那一条至少命中一次", async (t) => {
  const hits = new Map<string, number>(
    APPROVED.flatMap(({ id }) => [`${id} [digest]`, `${id} [identity]`].map((key) => [key, 0])),
  );
  const verdicts = new Map<string, number>();
  await assertProperty(
    t,
    "landing-rule-differential",
    fc.property(fc.array(record, { maxLength: 8 }), (records) => {
      const sorted = byFileName(records);
      const afterIssuance = sorted.filter((value) => value.recordedAt >= ISSUED);
      const server = findPromptLanding(afterIssuance, { promptDigest: D, permitId: P });
      const helper = helperLanding(sorted, D, [P]) as Landing;
      const verdict = server === null ? "not-landed" : server.match;
      verdicts.set(verdict, (verdicts.get(verdict) ?? 0) + 1);
      const disagreement = landingDisagreement(pick(helper), pick(server));
      if (disagreement === null) return;
      const matched = APPROVED.filter((approval) =>
        approval.matches(afterIssuance, helper, server),
      );
      equal(matched.length, 1, `unapproved difference: ${disagreement}`);
      const key = `${(matched[0] as (typeof APPROVED)[number]).id} [${server?.match}]`;
      hits.set(key, (hits.get(key) ?? 0) + 1);
    }),
    500,
  );
  t.diagnostic(
    JSON.stringify({ verdicts: Object.fromEntries(verdicts), hits: Object.fromEntries(hits) }),
  );
  for (const verdict of ["digest", "identity", "not-landed"]) ok((verdicts.get(verdict) ?? 0) > 0);
  for (const [id, count] of hits) ok(count > 0, `approval never hit: ${id}`);
});
