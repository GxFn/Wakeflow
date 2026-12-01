/**
 * 级别 0（纯逻辑）：一次公共工具调用的用量记录那一行（ADR-0034）。
 *
 * 钉住这一行的隐私边界与形状：请求的每个成员都塞进路径、会话 id、令牌与一段话，行里一个都没有；表外的
 * 取值被丢掉；Demand id 只在它是带类型的 Demand id 时出现；结果的 `status` 与错误的 `code`、`reason` 只在
 * 封闭词汇之内才写；1.4.8 多记的三个成员（`waitingOn.party`、`continuation.kind`、`package.demandType`）只带
 * 记号；按每个工具最长的取值拼出来的一行也不超过 512 字节。写盘在另一份测试里
 * （`wakeflow-tool-usage-recorder.test.ts`）。
 */
import { deepEqual, equal, ok } from "node:assert/strict";
import { test } from "node:test";

import { WAKEFLOW_ERROR_CODES } from "../../src/contracts/vocabulary/wakeflow-error-code.js";
import type { WakeflowToolName } from "../../src/contracts/vocabulary/wakeflow-tool-names.js";
import {
  renderToolUsageLine,
  TOOL_USAGE_LINE_MAXIMUM_BYTES,
  TOOL_USAGE_OPERATIONS,
  TOOL_USAGE_RESULT_STATUSES,
  type ToolUsageCall,
  type ToolUsageOperationMember,
} from "../../src/entrypoints/wakeflow-tool-usage-record.js";

const AT = new Date("2026-12-01T09:15:27.123Z");
const DEMAND = "demand_11111111-1111-4111-8111-111111111111";
const OTHER_DEMAND = "demand_22222222-2222-4222-8222-222222222222";
const CONTROLLER = { role: null, version: "1.4.6" } as const;
const TOOLS = Object.keys(TOOL_USAGE_OPERATIONS) as WakeflowToolName[];

/** 不该出现在任何一行里的四种东西：路径、会话 id、令牌、一段话。 */
const POISON = [
  "/Users/example-user/Private Repo/notes.md",
  "c1a0de00-1111-4222-8333-444455556666",
  "bearer-EXAMPLE-0123456789abcdef",
  "Please summarise the customer contract before Friday",
] as const;

const ALLOWED_KEYS = [
  "v",
  "at",
  "ms",
  "tool",
  "op",
  "ok",
  "status",
  "code",
  "reason",
  "demand",
  "role",
  "version",
  "dropped",
];

function line(call: Partial<ToolUsageCall> & Pick<ToolUsageCall, "tool">, dropped = 0): string {
  const rendered = renderToolUsageLine(
    { request: {}, outcome: { ok: true, result: {} }, milliseconds: 412, ...call },
    CONTROLLER,
    AT,
    dropped,
  );
  if (rendered === null) throw new Error("Expected a line.");
  return rendered;
}

function fields(text: string): Record<string, unknown> {
  ok(text.endsWith("\n"));
  equal(text.indexOf("\n"), text.length - 1);
  return JSON.parse(text) as Record<string, unknown>;
}

/** 把一个值放到 `path` 指的成员上。 */
function nest(path: readonly string[], value: unknown): Record<string, unknown> {
  const [head = "", ...rest] = path;
  return { [head]: rest.length === 0 ? value : nest(rest, value) };
}

function merge(target: Record<string, unknown>, source: Record<string, unknown>): void {
  for (const [key, value] of Object.entries(source)) {
    const existing = target[key];
    if (typeof existing === "object" && existing !== null && typeof value === "object") {
      merge(existing as Record<string, unknown>, value as Record<string, unknown>);
    } else target[key] = value;
  }
}

/** 每个记下的成员、连同请求的其余部分，都填上同一个值。 */
function stuffedRequest(tool: WakeflowToolName, value: string): Record<string, unknown> {
  const request: Record<string, unknown> = {
    root: value,
    demandId: value,
    idempotencyKey: value,
    reason: value,
    extra: { deep: [value, { deeper: value }] },
  };
  for (const entry of TOOL_USAGE_OPERATIONS[tool]) {
    if ("path" in entry) merge(request, nest(entry.path, value));
  }
  return request;
}

function longest(values: readonly string[]): string {
  return [...values].sort((left, right) => right.length - left.length)[0] ?? "";
}

function widestRequest(tool: WakeflowToolName): Record<string, unknown> {
  const request: Record<string, unknown> = { demandId: DEMAND };
  for (const entry of TOOL_USAGE_OPERATIONS[tool]) {
    if ("path" in entry) merge(request, nest(entry.path, longest(entry.values)));
    else request[Object.values(entry.present)[0] ?? ""] = true;
  }
  return request;
}

test("三种调用各自的一行：成员次序固定，只有该有的成员", () => {
  equal(
    line({ tool: "wakeflow_status", request: { root: "/w", detail: "summary" } }),
    '{"v":1,"at":"2026-12-01T09:15:27.123Z","ms":412,"tool":"wakeflow_status","op":"detail=summary","ok":true,"version":"1.4.6"}\n',
  );
  equal(
    line({
      tool: "wakeflow_prepare_delivery",
      request: { root: "/w", demandId: DEMAND },
      outcome: { ok: false, code: "precondition-failed", reason: "hook-evidence-missing" },
      milliseconds: 96.4,
    }),
    `{"v":1,"at":"2026-12-01T09:15:27.123Z","ms":96,"tool":"wakeflow_prepare_delivery","ok":false,"code":"precondition-failed","reason":"hook-evidence-missing","demand":"${DEMAND}","version":"1.4.6"}\n`,
  );
  equal(
    line({
      tool: "wakeflow_record_implementation_review_decision",
      request: { root: "/w", demandId: DEMAND, decision: "accept", thenComplete: true },
      outcome: { ok: true, result: { status: "committed", demandId: DEMAND } },
      milliseconds: 1630,
    }),
    `{"v":1,"at":"2026-12-01T09:15:27.123Z","ms":1630,"tool":"wakeflow_record_implementation_review_decision","op":"decision=accept,then=complete","ok":true,"status":"committed","demand":"${DEMAND}","version":"1.4.6"}\n`,
  );
});

test("请求与结果的每个成员都塞进路径、会话 id、令牌与一段话：行里一个都没有", () => {
  for (const tool of TOOLS) {
    for (const value of POISON) {
      const outcomes = [
        { ok: true, result: { status: value, demandId: value, note: value } },
        { ok: false, code: value, reason: value },
      ] as const;
      for (const outcome of outcomes) {
        const text = line({ tool, request: stuffedRequest(tool, value), outcome });
        for (const poison of POISON) equal(text.includes(poison), false, `${tool}: ${poison}`);
        const parsed = fields(text);
        deepEqual(
          Object.keys(parsed).filter((key) => !ALLOWED_KEYS.includes(key)),
          [],
        );
        equal(parsed.tool, tool);
        equal("op" in parsed, false, tool);
        equal("demand" in parsed, false, tool);
        equal("status" in parsed, false, tool);
        equal("code" in parsed, false, tool);
        equal("reason" in parsed, false, tool);
      }
    }
  }
});

test("表内的取值按表的次序写成 键=值；表外的、别的工具的、不是字符串的都丢掉", () => {
  const maintain = (request: Record<string, unknown>) =>
    fields(line({ tool: "wakeflow_maintain_workspace", request })).op;
  equal(maintain({ action: "reconcile", mode: "preview" }), "mode=preview,action=reconcile");
  equal(maintain({ action: "reconcile", mode: "dry-run" }), "action=reconcile");
  equal(maintain({ action: ["reconcile"], mode: { is: "apply" } }), undefined);
  // `publish` 是需求发布的取值，不是维护的。
  equal(maintain({ mode: "apply", action: "publish" }), "mode=apply");
  equal(
    fields(
      line({
        tool: "wakeflow_record_delivery_outcome",
        request: { attempt: { status: "sent" }, resolution: { disposition: "accepted" } },
      }),
    ).op,
    "attempt.status=sent,resolution.disposition=accepted",
  );
  equal(
    fields(
      line({ tool: "wakeflow_pod", request: { mode: "apply", intent: { kind: "close", x: 1 } } }),
    ).op,
    "mode=apply,intent.kind=close",
  );
  // 继承来的成员不算：只读请求自己的成员。
  equal(maintain(Object.create({ mode: "apply", action: "reconcile" })), undefined);
});

test("接受之后续接一步只记哪一步在：thenPlan 的内容不进行", () => {
  const decision = (request: Record<string, unknown>) =>
    fields(line({ tool: "wakeflow_record_implementation_review_decision", request })).op;
  equal(
    decision({ decision: "accept", thenPlan: { taskPackage: { objective: POISON[3] } } }),
    "decision=accept,then=plan",
  );
  equal(decision({ decision: "accept", thenComplete: true }), "decision=accept,then=complete");
  equal(decision({ decision: "rework", thenComplete: false, thenPlan: null }), "decision=rework");
});

test("搁置的评审决定只记在等谁：两个决定工具都记 waitingOn.party，问题的原文不进行（1.4.8）", () => {
  for (const tool of [
    "wakeflow_record_implementation_review_decision",
    "wakeflow_record_test_review_decision",
  ] as const) {
    const text = line({
      tool,
      request: { decision: "blocked", waitingOn: { party: "user", question: POISON[3] } },
    });
    equal(fields(text).op, "decision=blocked,waitingOn.party=user", tool);
    equal(text.includes(POISON[3]), false, tool);
    equal(
      fields(line({ tool, request: { decision: "blocked", waitingOn: { party: "condition" } } }))
        .op,
      "decision=blocked,waitingOn.party=condition",
      tool,
    );
    // 表外的取值、没写这个成员：只剩决定。
    equal(
      fields(line({ tool, request: { decision: "blocked", waitingOn: { party: "owner" } } })).op,
      "decision=blocked",
      tool,
    );
    equal(fields(line({ tool, request: { decision: "blocked" } })).op, "decision=blocked", tool);
  }
});

test("续接只记种类、发布只记需求类型：摘要与需求包的其余部分不进行（1.4.8）", () => {
  const continued = line({
    tool: "wakeflow_continue_demand",
    request: {
      mode: "apply",
      action: "continue",
      continuation: { kind: "verified-bug", summary: POISON[3], requirementId: POISON[1] },
    },
  });
  equal(fields(continued).op, "mode=apply,action=continue,continuation.kind=verified-bug");
  for (const poison of POISON) equal(continued.includes(poison), false, poison);
  const published = line({
    tool: "wakeflow_publish_requirement",
    request: {
      mode: "apply",
      action: "publish",
      package: { demandType: "bug", title: POISON[3], requirementPath: POISON[0], priority: "P1" },
    },
  });
  equal(fields(published).op, "mode=apply,action=publish,package.demandType=bug");
  for (const poison of POISON) equal(published.includes(poison), false, poison);
  // 表外的取值丢掉；回答升级的 record-decision 没有续接，行里照旧只有路径。
  equal(
    fields(
      line({
        tool: "wakeflow_continue_demand",
        request: { mode: "apply", action: "continue", continuation: { kind: "hotfix" } },
      }),
    ).op,
    "mode=apply,action=continue",
  );
  equal(
    fields(
      line({
        tool: "wakeflow_continue_demand",
        request: { mode: "preview", action: "record-decision", decision: { text: POISON[3] } },
      }),
    ).op,
    "mode=preview,action=record-decision",
  );
});

test("Demand id 只在它是带类型的 Demand id 时出现：先看请求，再看结果", () => {
  const demand = (request: unknown, result: unknown = {}) =>
    fields(line({ tool: "wakeflow_status", request, outcome: { ok: true, result } })).demand;
  equal(demand({ demandId: DEMAND }), DEMAND);
  equal(demand({}, { demandId: DEMAND }), DEMAND);
  equal(demand({ demandId: DEMAND }, { demandId: OTHER_DEMAND }), DEMAND);
  for (const other of [
    "requirement_11111111-1111-4111-8111-111111111111",
    "11111111-1111-4111-8111-111111111111",
    "demand_11111111-1111-4111-8111-11111111111",
    `${DEMAND} and more`,
    "demand_../../etc/passwd",
    { demandId: DEMAND },
    42,
    null,
  ]) {
    equal(demand({ demandId: other }), undefined, String(other));
    equal(demand({}, { demandId: other }), undefined, String(other));
  }
  // 失败的调用没有结果可看。
  equal(
    fields(
      line({
        tool: "wakeflow_create_demand",
        outcome: { ok: false, code: "not-found", reason: "requirement-package" },
      }),
    ).demand,
    undefined,
  );
});

test("结果的 status 只认封闭表里的取值；错误的 code 与 reason 只认封闭码与短的 kebab-case 记号", () => {
  for (const status of TOOL_USAGE_RESULT_STATUSES) {
    equal(
      fields(line({ tool: "wakeflow_verify", outcome: { ok: true, result: { status } } })).status,
      status,
    );
  }
  for (const status of ["done", "Ready", "ready ", 1, null, { status: "ready" }]) {
    const parsed = fields(
      line({ tool: "wakeflow_verify", outcome: { ok: true, result: { status } } }),
    );
    equal("status" in parsed, false);
    equal(parsed.ok, true);
  }
  for (const code of WAKEFLOW_ERROR_CODES) {
    const parsed = fields(
      line({ tool: "wakeflow_verify", outcome: { ok: false, code, reason: "plan-drift" } }),
    );
    deepEqual([parsed.ok, parsed.code, parsed.reason], [false, code, "plan-drift"]);
  }
  const refused = fields(
    line({
      tool: "wakeflow_verify",
      outcome: { ok: false, code: "made-up-code", reason: "Not A Token" },
    }),
  );
  deepEqual([refused.ok, "code" in refused, "reason" in refused], [false, false, false]);
  // 太长的，以及合 kebab-case 词法却是会话句柄形状（不带前缀的 UUID）的，同样不写。
  for (const reason of ["a".repeat(65), POISON[1], `session-${POISON[1]}`]) {
    equal(
      "reason" in
        fields(
          line({ tool: "wakeflow_verify", outcome: { ok: false, code: "unexpected", reason } }),
        ),
      false,
      reason,
    );
  }
});

test("角色、版本、耗时与 dropped：缺的不带，带的是记号与整数", () => {
  const render = (
    process: { role: "design" | "product" | "test" | null; version: string | null },
    milliseconds: number,
    dropped: number,
  ) =>
    JSON.parse(
      renderToolUsageLine(
        { tool: "wakeflow_status", request: {}, outcome: { ok: true, result: {} }, milliseconds },
        process,
        AT,
        dropped,
      ) ?? "null",
    ) as Record<string, unknown>;
  const product = render({ role: "product", version: "1.4.6-rc.1" }, 0.4, 3);
  deepEqual(
    [product.role, product.version, product.ms, product.dropped],
    ["product", "1.4.6-rc.1", 0, 3],
  );
  const controller = render({ role: null, version: null }, 1234.5, 0);
  deepEqual(
    ["role" in controller, controller.version, controller.ms, "dropped" in controller],
    [false, null, 1235, false],
  );
  equal(render({ role: null, version: "not a version" }, Number.NaN, 0).version, null);
  equal(render({ role: null, version: POISON[0] }, -5, 0).ms, 0);
  equal(render({ role: null, version: null }, Number.POSITIVE_INFINITY, 0).ms, 0);
  equal(render({ role: null, version: null }, 1e12, 0).ms, 86_400_000);
});

test("每个工具按最长的取值拼出来的一行也不超过 512 字节", () => {
  const longestStatus = longest(TOOL_USAGE_RESULT_STATUSES);
  const longestCode = longest(WAKEFLOW_ERROR_CODES);
  let widest = 0;
  for (const tool of TOOLS) {
    const members: readonly ToolUsageOperationMember[] = TOOL_USAGE_OPERATIONS[tool];
    ok(members.length <= 3, tool);
    const request = widestRequest(tool);
    const outcomes = [
      { ok: true, result: { status: longestStatus } },
      { ok: false, code: longestCode, reason: "a".repeat(64) },
    ] as const;
    for (const outcome of outcomes) {
      const text = renderToolUsageLine(
        { tool, request, outcome, milliseconds: 1e12 },
        { role: "product", version: "9".repeat(32) },
        AT,
        Number.MAX_SAFE_INTEGER,
      );
      ok(text !== null, tool);
      widest = Math.max(widest, Buffer.byteLength(text, "utf8"));
    }
  }
  ok(widest <= TOOL_USAGE_LINE_MAXIMUM_BYTES, `widest line is ${widest} bytes`);
  // 余量是实打实的：最宽的一行离上限还有距离，表里再加一个成员不会立刻撞上。
  ok(widest <= 448, `widest line is ${widest} bytes`);
});
