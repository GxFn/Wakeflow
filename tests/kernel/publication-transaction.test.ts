import { deepEqual, equal, rejects } from "node:assert/strict";
import { mkdirSync, readdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { type TestContext, test } from "node:test";

import {
  parseWakeflowDurableIdOfKind,
  type WakeflowDurableId,
} from "../../src/contracts/identity/wakeflow-durable-id.js";
import { computeCanonicalJsonSha256Digest } from "../../src/foundation/crypto/canonical-json-sha256.js";
import { parseSha256Digest, type Sha256Digest } from "../../src/foundation/crypto/sha256.js";
import {
  type JsonObject,
  type JsonValue,
  parseJsonValue,
} from "../../src/foundation/data/json-value.js";
import type { RootedDirectory } from "../../src/foundation/filesystem/rooted-directory.js";
import { isWakeflowError } from "../../src/kernel/error.js";
import { deriveDurableId } from "../../src/kernel/ids.js";
import { NO_NEXT } from "../../src/kernel/next-projection.js";
import {
  type PublicationFrame,
  type PublicationTransaction,
  runPublicationTransaction,
} from "../../src/kernel/publication-transaction.js";
import { useDisposableDurability } from "../support/disposable-durability.js";
import { disposableRoot } from "../support/temp-root.js";

useDisposableDurability();

/**
 * 1 级：效果型调用的内核外壳（ADR-0013 决定 C；主题 C 批 P）。在一次性根上用假规格验证外壳持有的形状：模式
 * 分派（recover 从不计划）、摘要核对、一次调用即应用、preview 的 `next` 规则、两种结果框架与自组装结果、
 * 计划事实只进 preview，以及 preview 不过过期制品守卫。刷新绑在 application，由它的测试覆盖。
 */

function fixture(t: TestContext): string {
  const root = disposableRoot(t, "wakeflow-effect-");
  mkdirSync(path.join(root, ".wakeflow-local/runtime/locks"), { recursive: true, mode: 0o700 });
  writeFileSync(
    path.join(root, "wakeflow.config.json"),
    '{\n  "kind": "WakeflowConfig",\n  "schemaVersion": 2\n}\n',
  );
  return root;
}

type DemandId = WakeflowDurableId<"demand">;

type TestRequest =
  | Readonly<{
      root: string;
      mode: "preview" | "apply";
      planDigest?: Sha256Digest;
      selection: "a" | "b";
    }>
  | Readonly<{ root: string; mode: "recover"; demandId: DemandId }>;

function isJsonObject(value: JsonValue): value is JsonObject {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

/** 测试自己的请求 Schema：只认这两支，摘要与标识按各自的解析器取得品牌。 */
function parseTestRequest(value: JsonValue): TestRequest {
  if (!isJsonObject(value)) throw new Error("Expected a request object.");
  const { root, mode, planDigest, demandId, selection } = value;
  if (typeof root !== "string") throw new Error("Expected a root.");
  if (mode === "recover")
    return { root, mode, demandId: parseWakeflowDurableIdOfKind(demandId, "demand") };
  if (mode !== "preview" && mode !== "apply") throw new Error("Expected a mode.");
  return {
    root,
    mode,
    selection: selection === "b" ? "b" : "a",
    ...(planDigest === undefined ? {} : { planDigest: parseSha256Digest(planDigest) }),
  };
}

interface Context {
  readonly root: RootedDirectory;
  readonly label: string;
}

type Plan = Readonly<{ kind: "a" | "b"; steps: readonly string[] }>;
type Facts = Readonly<{ seen: string }>;
type Outcome = Readonly<{ disposition: string; demandId: DemandId | null }>;

const DEMAND_ID = deriveDurableId("demand", "publication-transaction-test", "one");
const PLAN_A: Plan = Object.freeze({ kind: "a", steps: ["x", "y"] });
const READY_DIGEST = computeCanonicalJsonSha256Digest(PLAN_A);
const OTHER_DIGEST = computeCanonicalJsonSha256Digest({ other: true });

function frame(trace: string[]): PublicationFrame<TestRequest, Context, Plan, Facts, Outcome> {
  return {
    previewKind: "TestPreview",
    mutationKind: "TestMutation",
    schemaVersion: 7,
    previewBody: (context, request, planned) => ({
      selection: request.selection,
      seen: planned.facts.seen,
      label: context.label,
    }),
    mutation: async (_context, phase) => {
      trace.push(`frame:${phase.mode}`);
      return {
        body: {
          disposition: phase.outcome.disposition,
          ...(phase.mode === "apply" ? { steps: phase.plan.steps.join("") } : {}),
        },
        next: NO_NEXT,
      };
    },
  };
}

type TestTransaction = PublicationTransaction<
  TestRequest,
  "demandId",
  Context,
  Plan,
  Facts,
  Outcome,
  JsonValue
>;

function transaction(
  trace: string[],
  status: "ready" | "blocked" = "ready",
  overrides: Partial<TestTransaction> = {},
): TestTransaction {
  return {
    tool: "wakeflow_record_evidence",
    scope: "shared",
    operationIdField: "demandId",
    parseRequest: parseTestRequest,
    // 准入只核对它是 JSON，交回普通对象，断言按值比较。
    admitResult: (value) => {
      trace.push("admit");
      return JSON.parse(JSON.stringify(parseJsonValue(value, "$result")));
    },
    open: async (root) => ({ root, label: "opened" }),
    close: async () => {
      trace.push("close");
    },
    plan: async (_context, request) => {
      trace.push(`plan:${request.mode}`);
      return status === "ready"
        ? {
            status,
            blockers: [],
            plan: request.selection === "a" ? PLAN_A : { kind: "b", steps: ["z"] },
            digest: READY_DIGEST,
            facts: { seen: `facts:${request.selection}` },
          }
        : {
            status,
            blockers: ["not-ready", "still-not-ready", "third"],
            plan: null,
            digest: null,
            facts: { seen: "facts:blocked" },
          };
    },
    apply: async (_context, request, plan) => {
      trace.push(`apply:${request.mode}:${plan.steps.join("")}`);
      return { disposition: "applied", demandId: null };
    },
    // 恢复拿到的是请求 recover 分支里带品牌的标识，不再解析也不强转。
    recover: async (_context, demandId: DemandId) => {
      trace.push(`recover:${demandId === DEMAND_ID}`);
      return { disposition: "recovered", demandId };
    },
    previewNext: { ready: "evidence-record-apply" },
    result: frame(trace),
    ...overrides,
  };
}

function guard(trace: string[]) {
  return { beforeMutation: () => void trace.push("guard") };
}

test("preview 零写交回 preview 框架与计划事实；apply 重算比对后执行并交回变更框架；recover 只凭带品牌的操作标识、从不计划", async (t) => {
  const root = fixture(t);
  const trace: string[] = [];
  const preview = await runPublicationTransaction(
    transaction(trace),
    { root, mode: "preview", selection: "a" },
    guard(trace),
  );
  deepEqual(preview, {
    kind: "TestPreview",
    schemaVersion: 7,
    tool: "wakeflow_record_evidence",
    mode: "preview",
    status: "ready",
    blockers: [],
    planDigest: READY_DIGEST,
    next: {
      frontier: "evidence-record-apply",
      owner: "controller",
      suggestedTool: "wakeflow_record_evidence",
      blockers: [],
    },
    selection: "a",
    seen: "facts:a",
    label: "opened",
  });
  deepEqual(trace.splice(0), ["plan:preview", "admit", "close"], "preview 不过过期制品守卫");
  deepEqual(readdirSync(root).sort(), [".wakeflow-local", "wakeflow.config.json"], "preview 不写");

  const applied = await runPublicationTransaction(
    transaction(trace),
    { root, mode: "apply", selection: "a", planDigest: READY_DIGEST },
    guard(trace),
  );
  deepEqual(applied, {
    kind: "TestMutation",
    schemaVersion: 7,
    tool: "wakeflow_record_evidence",
    mode: "apply",
    next: NO_NEXT,
    disposition: "applied",
    steps: "xy",
  });
  deepEqual(trace.splice(0), [
    "guard",
    "plan:apply",
    "apply:apply:xy",
    "frame:apply",
    "admit",
    "close",
  ]);

  const recovered = await runPublicationTransaction(
    transaction(trace),
    { root, mode: "recover", demandId: DEMAND_ID },
    guard(trace),
  );
  deepEqual(recovered, {
    kind: "TestMutation",
    schemaVersion: 7,
    tool: "wakeflow_record_evidence",
    mode: "recover",
    next: NO_NEXT,
    disposition: "recovered",
  });
  deepEqual(trace.splice(0), ["guard", "recover:true", "frame:recover", "admit", "close"]);
});

test("拒绝摘要漂移、阻塞计划与不合模式的摘要；被拒的 apply 不执行", async (t) => {
  const root = fixture(t);
  const trace: string[] = [];
  const refusal = (code: string, reason: string) => (error: unknown) =>
    isWakeflowError(error) &&
    error.code === code &&
    error.reason === reason &&
    error.path === "$request.planDigest";
  await rejects(
    runPublicationTransaction(transaction(trace), {
      root,
      mode: "apply",
      selection: "a",
      planDigest: OTHER_DIGEST,
    }),
    refusal("precondition-failed", "plan-drift"),
  );
  await rejects(
    runPublicationTransaction(transaction(trace, "blocked"), {
      root,
      mode: "apply",
      selection: "a",
      planDigest: READY_DIGEST,
    }),
    refusal("precondition-failed", "plan-blocked"),
  );
  // 没有声明 directApply：apply 必须带摘要；preview 从不带摘要。两者都在计划之前拒绝。
  await rejects(
    runPublicationTransaction(transaction(trace), { root, mode: "apply", selection: "a" }),
    refusal("invalid-request", "plan-digest-required"),
  );
  await rejects(
    runPublicationTransaction(transaction(trace), {
      root,
      mode: "preview",
      selection: "a",
      planDigest: READY_DIGEST,
    }),
    refusal("invalid-request", "plan-digest-unexpected"),
  );
  equal(trace.filter((entry) => entry.startsWith("apply:")).length, 0);
  equal(trace.filter((entry) => entry.startsWith("plan:")).length, 2);
});

test("一次调用即应用（ADR-0029 决定 2）：不带摘要就地推导并执行；阻塞时不执行、交回 preview 框架；带了摘要仍核对漂移", async (t) => {
  const root = fixture(t);
  const trace: string[] = [];
  const direct = (status: "ready" | "blocked" = "ready") =>
    transaction(trace, status, { directApply: true });

  const applied = await runPublicationTransaction(direct(), {
    root,
    mode: "apply",
    selection: "a",
  });
  deepEqual(applied, {
    kind: "TestMutation",
    schemaVersion: 7,
    tool: "wakeflow_record_evidence",
    mode: "apply",
    next: NO_NEXT,
    disposition: "applied",
    steps: "xy",
  });

  const blocked = await runPublicationTransaction(direct("blocked"), {
    root,
    mode: "apply",
    selection: "a",
  });
  deepEqual(blocked, {
    kind: "TestPreview",
    schemaVersion: 7,
    tool: "wakeflow_record_evidence",
    mode: "preview",
    status: "blocked",
    blockers: ["not-ready", "still-not-ready", "third"],
    planDigest: null,
    next: {
      frontier: null,
      owner: "controller",
      suggestedTool: null,
      blockers: ["not-ready", "still-not-ready", "third"],
    },
    selection: "a",
    seen: "facts:blocked",
    label: "opened",
  });
  equal(trace.filter((entry) => entry.startsWith("apply:")).length, 1, "阻塞的那一次没有执行");

  await rejects(
    runPublicationTransaction(direct(), {
      root,
      mode: "apply",
      selection: "a",
      planDigest: OTHER_DIGEST,
    }),
    (error: unknown) => isWakeflowError(error) && error.reason === "plan-drift",
  );
  await rejects(
    runPublicationTransaction(direct("blocked"), {
      root,
      mode: "apply",
      selection: "a",
      planDigest: READY_DIGEST,
    }),
    (error: unknown) => isWakeflowError(error) && error.reason === "plan-blocked",
  );
  await rejects(
    runPublicationTransaction(direct(), {
      root,
      mode: "preview",
      selection: "a",
      planDigest: READY_DIGEST,
    }),
    (error: unknown) => isWakeflowError(error) && error.reason === "plan-digest-unexpected",
  );
  equal(trace.filter((entry) => entry.startsWith("apply:")).length, 1);
});

test("preview 的 next 规则：就绪按计划选前沿、只覆盖有意偏离的责任方；阻塞停在规则的前沿或无前沿，阻塞项按上限截断；函数形状拿到计划连同事实", async (t) => {
  const root = fixture(t);
  const nextOf = async (
    status: "ready" | "blocked",
    previewNext: TestTransaction["previewNext"],
    selection: "a" | "b" = "a",
  ) => {
    const result = await runPublicationTransaction(
      transaction([], status, { previewNext, result: { ...frame([]), previewBody: () => ({}) } }),
      { root, mode: "preview", selection },
    );
    if (!isJsonObject(result)) throw new Error("Expected a preview frame.");
    return result.next;
  };
  const byKind = {
    ready: (plan: Plan) => (plan.kind === "a" ? "pod-create-apply" : "pod-close-apply"),
    readyOwner: (plan: Plan, context: Context) =>
      plan.kind === "b" && context.label === "opened" ? ("user" as const) : ("controller" as const),
    cap: 2,
  } as const;
  deepEqual(await nextOf("ready", byKind, "a"), {
    frontier: "pod-create-apply",
    owner: "controller",
    suggestedTool: "wakeflow_pod",
    blockers: [],
  });
  deepEqual(await nextOf("ready", byKind, "b"), {
    frontier: "pod-close-apply",
    owner: "user",
    suggestedTool: "wakeflow_pod",
    blockers: [],
  });
  deepEqual(await nextOf("blocked", byKind), {
    frontier: null,
    owner: "controller",
    suggestedTool: null,
    blockers: ["not-ready", "still-not-ready"],
  });
  deepEqual(
    await nextOf("blocked", {
      ready: "workspace-maintenance-apply",
      blocked: "workspace-maintenance-blocked",
      cap: 1,
    }),
    {
      frontier: "workspace-maintenance-blocked",
      owner: "user",
      suggestedTool: null,
      blockers: ["not-ready"],
    },
  );
  deepEqual(
    await nextOf("blocked", (planned) => ({
      frontier: null,
      owner: "none",
      suggestedTool: null,
      blockers: [planned.facts.seen],
    })),
    { frontier: null, owner: "none", suggestedTool: null, blockers: ["facts:blocked"] },
  );
});

test("自己组装结果的工具：assemble 拿到阶段（preview 带请求与计划，apply 带请求、计划与结局，recover 只有结局）与外壳算好的 next；mutationNext 只在变更之后调用", async (t) => {
  const root = fixture(t);
  const trace: string[] = [];
  const own = transaction(trace, "ready", {
    result: {
      mutationNext: (_context, phase) => {
        trace.push(`mutationNext:${phase.mode}`);
        return phase.mode === "apply" ? NO_NEXT : { ...NO_NEXT, blockers: ["after-recover"] };
      },
      assemble: (_context, phase, next) => {
        if (phase.mode === "preview") {
          return { own: "preview", selection: phase.request.selection, next };
        }
        if (phase.mode === "apply") {
          return { own: "apply", selection: phase.request.selection, kind: phase.plan.kind, next };
        }
        return { own: "recover", demandId: phase.outcome.demandId, next };
      },
    },
  });
  deepEqual(await runPublicationTransaction(own, { root, mode: "preview", selection: "b" }), {
    own: "preview",
    selection: "b",
    next: {
      frontier: "evidence-record-apply",
      owner: "controller",
      suggestedTool: "wakeflow_record_evidence",
      blockers: [],
    },
  });
  deepEqual(
    await runPublicationTransaction(own, {
      root,
      mode: "apply",
      selection: "b",
      planDigest: READY_DIGEST,
    }),
    { own: "apply", selection: "b", kind: "b", next: NO_NEXT },
  );
  deepEqual(await runPublicationTransaction(own, { root, mode: "recover", demandId: DEMAND_ID }), {
    own: "recover",
    demandId: DEMAND_ID,
    next: { ...NO_NEXT, blockers: ["after-recover"] },
  });
  deepEqual(
    trace.filter((entry) => entry.startsWith("mutationNext:")),
    ["mutationNext:apply", "mutationNext:recover"],
  );
});
