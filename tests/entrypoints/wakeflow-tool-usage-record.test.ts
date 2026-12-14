/**
 * 级别 0（纯逻辑）：一次公共工具调用的用量记录那一行（ADR-0034）。
 *
 * 钉住这一行的隐私边界与形状：请求的每个成员都塞进路径、会话 id、令牌与一段话，行里一个都没有；表外的
 * 取值被丢掉；Demand id 只在它是带类型的 Demand id 时出现；结果的 `status` 与错误的 `code`、`reason` 只在
 * 封闭词汇之内才写；1.4.8 多记的三个成员（`waitingOn.party`、`continuation.kind`、`package.demandType`）只带
 * 记号；按每个工具最长的取值拼出来的一行也不超过 512 字节。写盘在另一份测试里
 * （`wakeflow-tool-usage-recorder.test.ts`）。
 *
 * 1.4.12 从结果里抄的四样（ADR-0034 的 2026-12-07 补记）：窗口 inspect 的配置槽（角色，产品窗口再加仓库在配置里的
 * 键，工作树 pod 带 `@worktree`）与判断、每个结果的 `next` 前沿与责任方、导入记提交证据的计数，以及 inspect 带没带
 * 存活观察（`op` 里的 `liveness=present`）。取值不在封闭词汇里的那一项丢掉，窗口、会话与 pod 的标识从不进行；
 * 每个工具的一行按它能带的每个成员最长的取值同时拼出来量，量出的字节数钉在这里；在上限处放不下时先去掉抄来的
 * 几样再写，这次调用仍有它的一行（批 R 评审 N3）。
 */
import { deepEqual, equal, ok } from "node:assert/strict";
import { test } from "node:test";

import { WAKEFLOW_ERROR_CODES } from "../../src/contracts/vocabulary/wakeflow-error-code.js";
import type { WakeflowToolName } from "../../src/contracts/vocabulary/wakeflow-tool-names.js";
import { WAKEFLOW_PUBLIC_TOOLS } from "../../src/entrypoints/wakeflow-public-mcp-catalog.js";
import {
  renderToolUsageLine,
  TOOL_USAGE_COMMIT_COUNTS,
  TOOL_USAGE_LINE_MAXIMUM_BYTES,
  TOOL_USAGE_NEXT_OWNERS,
  TOOL_USAGE_OPERATIONS,
  TOOL_USAGE_RESULT_STATUSES,
  TOOL_USAGE_WINDOW_JUDGMENT,
  type ToolUsageCall,
  type ToolUsageOperationMember,
} from "../../src/entrypoints/wakeflow-tool-usage-record.js";
import { NEXT_FRONTIER_TABLE } from "../../src/kernel/next-projection.js";

const AT = new Date("2026-12-01T09:15:27.123Z");
const DEMAND = "demand_11111111-1111-4111-8111-111111111111";
const OTHER_DEMAND = "demand_22222222-2222-4222-8222-222222222222";
const CONTROLLER = { role: null, version: "1.4.6" } as const;
/** 编出来的仓库键（配置里 `repositoryId` 的形状），不是任何真实工作区的。 */
const REPOSITORY = "repository_33333333-3333-4333-8333-333333333333";
const WINDOW_ID = "window_44444444-4444-4444-8444-444444444444";
const PROGRAM_ROOT = { kind: "program", rootId: "program_55555555-5555-4555-8555-555555555555" };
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
  "window",
  "judgment",
  "next",
  "nextOwner",
  "commits",
  "role",
  "pod",
  "version",
  "dropped",
];

/** 一份窗口 inspect 的结果，只有记录器读的那几个成员（其余成员在 Schema 里，记录器不看）。 */
function inspection(
  role: string,
  placement: string,
  judgment: Readonly<{ condition: unknown; action: unknown; reason: unknown }>,
  root: Readonly<Record<string, unknown>> = { kind: "repository", rootId: REPOSITORY },
  next: unknown = { frontier: "window-launch", owner: "controller" },
): Record<string, unknown> {
  return {
    kind: "WakeflowWindowBindingInspection",
    windowId: WINDOW_ID,
    role,
    launchIntent: { podPlacement: placement, podName: "feature-x", root },
    judgment: { ...judgment, steps: [] },
    next,
  };
}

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
      const result = {
        status: value,
        demandId: value,
        note: value,
        commitRecording: Object.fromEntries(TOOL_USAGE_COMMIT_COUNTS.map((key) => [key, value])),
        ...inspection(
          value,
          value,
          { condition: value, action: value, reason: value },
          { kind: "repository", rootId: value },
          { frontier: value, owner: value },
        ),
      };
      const outcomes = [
        { ok: true, result },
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
        for (const key of ["window", "judgment", "next", "nextOwner", "commits"]) {
          equal(key in parsed, false, `${tool} ${key}`);
        }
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

test("建 Demand 的 apply 与 recover 只在回执里带 Demand id：行里记 `publication.demandId`（G23）", () => {
  const row = (request: unknown, result: unknown) =>
    fields(line({ tool: "wakeflow_create_demand", request, outcome: { ok: true, result } }));
  const applied = row(
    { mode: "apply", planDigest: "sha256:0" },
    { mode: "apply", disposition: "created", publication: { demandId: DEMAND } },
  );
  equal(applied.demand, DEMAND);
  equal(applied.op, "mode=apply");
  // recover 的请求只带 `operationId`（它就是那个 Demand id），回执说 `recovered`。
  const recovered = row(
    { mode: "recover", operationId: DEMAND },
    { mode: "recover", disposition: "recovered", publication: { demandId: DEMAND } },
  );
  equal(recovered.demand, DEMAND);
  equal(recovered.op, "mode=recover");
  // 回执里的也只认带类型的 Demand id。
  for (const other of ["requirement_11111111-1111-4111-8111-111111111111", 42, null]) {
    equal(
      row(
        { mode: "apply" },
        { mode: "apply", disposition: "created", publication: { demandId: other } },
      ).demand,
      undefined,
      String(other),
    );
  }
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

test("窗口 inspect 的一行带配置槽与判断：产品窗口是仓库的键，工作树 pod 带 @worktree；窗口标识不进行", () => {
  const inspect = (result: unknown, tool: WakeflowToolName = "wakeflow_register_window_binding") =>
    fields(
      line({
        tool,
        request: { root: "/w", operation: "inspect", windowId: WINDOW_ID },
        outcome: { ok: true, result },
      }),
    );
  const unregistered = { condition: "unregistered", action: "launch-and-bind", reason: null };
  const product = inspect(inspection("product", "primary", unregistered));
  deepEqual(
    [product.op, product.window, product.judgment, product.next, product.nextOwner],
    [
      "operation=inspect",
      `product:${REPOSITORY}`,
      "unregistered/launch-and-bind",
      "window-launch",
      "controller",
    ],
  );
  equal(JSON.stringify(product).includes(WINDOW_ID), false);
  const asking = { condition: "switched", action: "ask-user", reason: "session-switched" };
  const worktree = inspect(inspection("product", "worktree", asking));
  deepEqual(
    [worktree.window, worktree.judgment],
    [`product:${REPOSITORY}@worktree`, "switched/ask-user/session-switched"],
  );
  for (const role of ["controller", "design", "test"]) {
    equal(inspect(inspection(role, "primary", unregistered, PROGRAM_ROOT)).window, role);
    equal(
      inspect(inspection(role, "worktree", unregistered, PROGRAM_ROOT)).window,
      `${role}@worktree`,
    );
  }
  // 槽与判断只从窗口登记的 inspect 抄：别的工具返回同样形状的结果，行里没有它们；next 照抄。
  const other = inspect(inspection("product", "primary", unregistered), "wakeflow_status");
  deepEqual(["window" in other, "judgment" in other, other.next], [false, false, "window-launch"]);
  // 登记、替换这些变更的结果不是 inspect：没有槽与判断，next 与责任方照抄。
  const mutation = inspect({
    kind: "WakeflowWindowBindingMutation",
    role: "product",
    launchIntent: { podPlacement: "primary", root: { kind: "repository", rootId: REPOSITORY } },
    next: { frontier: "window-registration", owner: "controller" },
  });
  deepEqual(
    ["window" in mutation, "judgment" in mutation, mutation.next, mutation.nextOwner],
    [false, false, "window-registration", "controller"],
  );
});

test("inspect 带存活观察只记它在：op 里多一项 liveness=present，观察的内容不进行", () => {
  const op = (request: Record<string, unknown>) =>
    fields(line({ tool: "wakeflow_register_window_binding", request })).op;
  const liveness = { kind: "tmux-pane", source: POISON[0], status: "present" };
  equal(op({ operation: "inspect", liveness }), "operation=inspect,liveness=present");
  equal(op({ operation: "inspect", liveness: null }), "operation=inspect");
  equal(op({ operation: "inspect" }), "operation=inspect");
  // release-claim 的存活观察在 `evidence` 里，不是请求顶层的成员。
  equal(op({ operation: "release-claim", evidence: { liveness } }), "operation=release-claim");
  equal(
    line({ tool: "wakeflow_register_window_binding", request: { liveness } }).includes(POISON[0]),
    false,
  );
});

test("取值不在封闭词汇里的那一项丢掉：槽、判断各自独立；前沿与责任方成对写，任何一个不认得两项都丢", () => {
  const render = (result: unknown) =>
    fields(
      line({
        tool: "wakeflow_register_window_binding",
        request: { operation: "inspect" },
        outcome: { ok: true, result },
      }),
    );
  const nominal = { condition: "nominal", action: "none", reason: null };
  const cases: readonly (readonly [Record<string, unknown>, string])[] = [
    // 产品窗口的根不是仓库、仓库键不是带类型的仓库 id、pod 的位置不认得、角色不认得：没有槽。
    [inspection("product", "primary", nominal, PROGRAM_ROOT), "window"],
    [
      inspection("product", "primary", nominal, { kind: "repository", rootId: POISON[1] }),
      "window",
    ],
    [
      inspection("product", "primary", nominal, { kind: "repository", rootId: POISON[0] }),
      "window",
    ],
    [inspection("product", "elsewhere", nominal), "window"],
    [inspection("reviewer", "primary", nominal, PROGRAM_ROOT), "window"],
    // 判断的任何一个成员不认得，整个判断不写；理由不认得或缺了同样不写。
    [
      inspection("design", "primary", { ...nominal, condition: "sleeping" }, PROGRAM_ROOT),
      "judgment",
    ],
    [inspection("design", "primary", { ...nominal, action: "reboot" }, PROGRAM_ROOT), "judgment"],
    [inspection("design", "primary", { ...nominal, reason: "tired" }, PROGRAM_ROOT), "judgment"],
    [inspection("design", "primary", { ...nominal, reason: undefined }, PROGRAM_ROOT), "judgment"],
  ];
  for (const [result, absent] of cases) {
    const parsed = render(result);
    equal(absent in parsed, false, `${absent}: ${JSON.stringify(result)}`);
    // 其余三项照样写。
    const present = ["window", "judgment", "next", "nextOwner"].filter((key) => key in parsed);
    equal(present.length, 3, JSON.stringify(parsed));
  }
  // 显示的 next 成对写：前沿不在内核的前沿表里，责任方也不写，否则读的一方会把它当成显示了"没有前沿"；责任方不在
  // 表里，前沿也不写（批 R 评审 N1）。槽与判断照样写。
  for (const next of [
    { frontier: "made-up-frontier", owner: "user" },
    { frontier: "window-launch", owner: "nobody" },
  ]) {
    const parsed = render(inspection("design", "primary", nominal, PROGRAM_ROOT, next));
    deepEqual(
      ["window", "judgment", "next", "nextOwner"].map((key) => key in parsed),
      [true, true, false, false],
    );
  }
  // next 为 null、不是对象，或前沿只是继承来的：两项都没有。
  for (const next of [null, "window-launch", Object.create({ frontier: "window-launch" })]) {
    const parsed = render(inspection("design", "primary", nominal, PROGRAM_ROOT, next));
    deepEqual(["next" in parsed, "nextOwner" in parsed], [false, false]);
  }
});

test("结果没有 next 就不写 next：null 前沿只写责任方，失败的调用两项都没有", () => {
  const status = (result: unknown) =>
    fields(line({ tool: "wakeflow_status", outcome: { ok: true, result } }));
  deepEqual(["next" in status({}), "nextOwner" in status({})], [false, false]);
  const none = status({ next: { frontier: null, owner: "none", suggestedTool: null } });
  deepEqual(["next" in none, none.nextOwner], [false, "none"]);
  for (const owner of TOOL_USAGE_NEXT_OWNERS) {
    const parsed = status({ next: { frontier: "demand-recovery", owner } });
    deepEqual([parsed.next, parsed.nextOwner], ["demand-recovery", owner]);
  }
  const failed = fields(
    line({ tool: "wakeflow_status", outcome: { ok: false, code: "not-found", reason: "demand" } }),
  );
  deepEqual(["next" in failed, "nextOwner" in failed], [false, false]);
});

test("导入的一行带记提交证据的计数：不为零的按表的次序写，任何一个计数不合法整项不写", () => {
  const counts = (recording: unknown, tool: WakeflowToolName = "wakeflow_import_target_result") =>
    fields(
      line({
        tool,
        request: { report: { workType: "implementation" } },
        outcome: { ok: true, result: { status: "committed", commitRecording: recording } },
      }),
    ).commits;
  const zero = Object.fromEntries(TOOL_USAGE_COMMIT_COUNTS.map((key) => [key, 0]));
  equal(counts({ ...zero, recorded: 2, skipped: 1 }), "recorded=2,skipped=1");
  equal(
    counts({ ...zero, skipped: 3, failed: 1, unobserved: 1, alreadyRecorded: 4 }),
    "alreadyRecorded=4,unobserved=1,failed=1,skipped=3",
  );
  equal(counts(zero), undefined);
  equal(counts(null), undefined);
  for (const bad of [65, -1, 1.5, "2", null]) {
    equal(counts({ ...zero, recorded: 2, blocked: bad }), undefined, String(bad));
  }
  const missing = Object.fromEntries(
    TOOL_USAGE_COMMIT_COUNTS.filter((key) => key !== "failed").map((key) => [key, 1]),
  );
  equal(counts(missing), undefined);
  // 只从导入的结果里抄。
  equal(counts({ ...zero, recorded: 2 }, "wakeflow_record_evidence"), undefined);
});

type SchemaNode = Readonly<Record<string, unknown>>;

/** 一份 Schema 顶层的各个分支的成员（根自己与它的 oneOf/anyOf，解析根内的 `$ref`）。 */
function topLevelMembers(schema: SchemaNode): readonly SchemaNode[] {
  const definitions = (schema.$defs ?? {}) as Readonly<Record<string, SchemaNode>>;
  const nested = ["oneOf", "anyOf"].flatMap((key) =>
    Array.isArray(schema[key]) ? (schema[key] as readonly SchemaNode[]) : [],
  );
  return [schema, ...nested]
    .map((branch) =>
      typeof branch.$ref === "string"
        ? (definitions[branch.$ref.replace("#/$defs/", "")] ?? {})
        : branch,
    )
    .map((branch) => (branch.properties ?? {}) as SchemaNode);
}

/** 一个工具的一行能带哪几项，按它的 Schema：顶层 `status` 的取值、顶层的 `demandId`、结果带不带 `next`。 */
function lineMembersOf(tool: WakeflowToolName) {
  const entry = WAKEFLOW_PUBLIC_TOOLS.find((candidate) => candidate.name === tool);
  if (entry === undefined) throw new Error(tool);
  const results = topLevelMembers(entry.resultSchema);
  const statuses = results.flatMap((properties) => {
    const status = properties.status as SchemaNode | undefined;
    if (status === undefined) return [];
    return Array.isArray(status.enum) ? (status.enum as string[]) : [String(status.const)];
  });
  return {
    status: statuses.length === 0 ? null : longest(statuses),
    requestDemand: topLevelMembers(entry.requestSchema).some((members) => "demandId" in members),
    resultDemand: results.some((members) => "demandId" in members),
    next: results.some((members) => "next" in members),
  };
}

/** 一个工具最宽的一行：它的一行能带的每个成员都取最长的记号，同时出现；成功与失败两种结局取宽的。 */
function widestLine(tool: WakeflowToolName): number {
  const members = lineMembersOf(tool);
  const request = widestRequest(tool);
  if (!members.requestDemand) delete request.demandId;
  const next = members.next
    ? {
        frontier: longest(Object.keys(NEXT_FRONTIER_TABLE)),
        owner: longest(TOOL_USAGE_NEXT_OWNERS),
      }
    : undefined;
  const result: Record<string, unknown> = {
    ...(members.status === null ? {} : { status: members.status }),
    ...(members.resultDemand ? { demandId: DEMAND } : {}),
    ...(next === undefined ? {} : { next }),
  };
  if (tool === "wakeflow_register_window_binding") {
    const judgment = {
      condition: longest(TOOL_USAGE_WINDOW_JUDGMENT.condition),
      action: longest(TOOL_USAGE_WINDOW_JUDGMENT.action),
      reason: longest(TOOL_USAGE_WINDOW_JUDGMENT.reason),
    };
    Object.assign(result, inspection("product", "worktree", judgment, undefined, next));
  }
  if (tool === "wakeflow_import_target_result") {
    result.commitRecording = Object.fromEntries(TOOL_USAGE_COMMIT_COUNTS.map((key) => [key, 64]));
  }
  const outcomes = [
    { ok: true, result },
    { ok: false, code: longest(WAKEFLOW_ERROR_CODES), reason: "a".repeat(64) },
  ] as const;
  let widest = 0;
  for (const outcome of outcomes) {
    const text = renderToolUsageLine(
      {
        tool,
        request,
        outcome,
        milliseconds: 1e12,
        caller: { role: "controller", podPlacement: "worktree" },
      },
      { role: null, version: "9".repeat(32) },
      AT,
      Number.MAX_SAFE_INTEGER,
    );
    ok(text !== null, tool);
    widest = Math.max(widest, Buffer.byteLength(text, "utf8"));
  }
  return widest;
}

test("一行在上限处放不下时先去掉从结果里抄的几样再写一次：这次调用仍有它的一行，还放不下才不给出", () => {
  const call: ToolUsageCall = {
    tool: "wakeflow_register_window_binding",
    request: { operation: "inspect" },
    outcome: {
      ok: true,
      result: inspection("product", "worktree", {
        condition: "switched",
        action: "ask-user",
        reason: "session-switched",
      }),
    },
    milliseconds: 5,
  };
  const render = (maximumBytes: number) =>
    renderToolUsageLine(call, CONTROLLER, AT, 0, maximumBytes);
  const full = render(TOOL_USAGE_LINE_MAXIMUM_BYTES);
  ok(full !== null);
  const copied = ["window", "judgment", "next", "nextOwner", "commits"];
  const plain = `${JSON.stringify(
    Object.fromEntries(Object.entries(fields(full)).filter(([key]) => !copied.includes(key))),
  )}\n`;
  const bytes = (text: string) => Buffer.byteLength(text, "utf8");
  ok(bytes(plain) < bytes(full));
  equal(render(bytes(full)), full);
  equal(render(bytes(full) - 1), plain);
  equal(render(bytes(plain)), plain);
  equal(render(bytes(plain) - 1), null);
});

test("每个工具按它的一行能带的每个成员最长的取值同时拼出来，也不超过 512 字节；量出的字节数钉住", () => {
  const widest: Record<string, number> = {};
  for (const tool of TOOLS) {
    const members: readonly ToolUsageOperationMember[] = TOOL_USAGE_OPERATIONS[tool];
    ok(members.length <= 3, tool);
    widest[tool] = widestLine(tool);
  }
  const overall = Math.max(...Object.values(widest));
  ok(overall <= TOOL_USAGE_LINE_MAXIMUM_BYTES, `widest line is ${overall} bytes`);
  // 1.4.12 量出的字节数（上限不变）：最宽的是窗口登记（op 取最长的操作再加 liveness、槽是工作树 pod 的产品窗口、
  // 判断三段都取最长、前沿取前沿表里最长的键），离上限 9 字节（批 E3b 的请使用者原因
  // `checkout-missing-holding-work` 比原来最长的多 6 个字符）；导入带满六个两位数的计数。这个量法还假定版本
  // 32 个字符、`dropped` 是最大的安全整数、耗时到了封顶，真实的一行短得多。再加一个成员之前先重量：撞上上限就
  // 按一个说明了的步长提高上限，别把记号缩到失去意思。
  deepEqual(
    [
      overall,
      widest.wakeflow_register_window_binding,
      widest.wakeflow_import_target_result,
      widest.wakeflow_status,
    ],
    [503, 503, 487, 382],
  );
});
