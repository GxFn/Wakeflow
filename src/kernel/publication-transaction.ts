import type { WakeflowToolName } from "../contracts/vocabulary/wakeflow-tool-names.js";
import type { Sha256Digest } from "../foundation/crypto/sha256.js";
import type { JsonValue } from "../foundation/data/json-value.js";
import type { RootedDirectory } from "../foundation/filesystem/rooted-directory.js";
import { type CommandExecution, runCommandShell } from "./command-shell.js";
import { fail } from "./error.js";
import {
  blockedNext,
  NEXT_FRONTIER_TABLE,
  type NextOwner,
  type NextProjection,
  nextAt,
  type WakeflowFrontier,
} from "./next-projection.js";

/**
 * Wakeflow Kernel / Publication Transaction：效果型调用形状的唯一外壳
 * （ADR-0013 决定 C，ADR-0012 决定 D2，ADR-0004；主题 C 批 P）。
 *
 * 三种模式：`preview` 零写推导计划并返回 `planDigest`；`apply` 用同一请求重新推导
 * 计划，摘要不同即以 `precondition-failed/plan-drift` 拒绝，相同才执行；`recover`
 * 只凭操作标识完成被中断的事务，从不经过计划。摘要不是授权令牌：apply 从不信任客户端回显的
 * 计划，计划永远由服务端在当前工作区状态上重算。`planRef` 在这里就是原请求本身，
 * 因此 preview 不需要为了 apply 而写任何文件。
 *
 * 一次调用即应用（ADR-0029 决定 2）：声明了 `directApply` 的命令，`apply` 可以不带 `planDigest`——就地推导
 * 计划并执行；计划阻塞时什么都不写，以 preview 的形状把阻塞项交回。它只给没有人在两步之间确认的内部
 * 追加用（认领、记证据）：摘要防的是"预览之后状态变了"，而这类调用的调用方没有在预览与应用之间做判断。
 * 带了摘要的 apply 仍照旧核对漂移。
 *
 * 外壳持有整个形状：模式分派、摘要核对、preview 的 `next`（按规则从下一步表取）与两种结果框架；切片只给
 * 打开上下文、计划、应用、恢复与框架里属于自己的正文。计划时顺带得出、只给 preview 用的事实随计划交回
 * （`facts`），不进计划摘要，也不进任何写下的计划。结果准入、`tool` 与请求解析由 application 的绑定交进来，
 * 变更之后的投影刷新也在那里绑定。
 */

/** 三种模式共有的请求形状：切片的请求 Schema 各自闭合，外壳只读这三个成员。 */
export interface PublicationRequest {
  readonly root: string;
  readonly mode: "preview" | "apply" | "recover";
  readonly planDigest?: Sha256Digest;
}

/** preview 与 apply 的请求分支：计划与应用只见到它们。 */
export type EffectOf<Request> = Exclude<Request, { readonly mode: "recover" }>;
/** recover 的请求分支：它带着操作标识，从不进计划。 */
export type RecoverOf<Request> = Extract<Request, { readonly mode: "recover" }>;

export interface PublicationPlan<Plan, Facts> {
  readonly status: "ready" | "blocked";
  readonly blockers: readonly string[];
  /** 就绪时的计划；阻塞时为 `null`。 */
  readonly plan: Plan | null;
  /** 就绪计划的摘要；阻塞时为 `null`。 */
  readonly digest: Sha256Digest | null;
  /** 计划时顺带得出、只给 preview 的事实；不进摘要。 */
  readonly facts: Facts;
}

/**
 * preview 的 `next` 规则：就绪指向表里这一步的 apply（`readyOwner` 只写有意偏离表的责任方），阻塞时
 * 列出阻塞项——有 `blocked` 前沿就停在它上面，没有就是无前沿的阻塞；`cap` 按结果 Schema 的上限截断阻塞项。
 */
export interface PreviewNextRule<Context, Plan> {
  readonly ready: WakeflowFrontier | ((plan: Plan) => WakeflowFrontier);
  readonly readyOwner?: (plan: Plan, context: Context) => NextOwner;
  readonly blocked?: WakeflowFrontier;
  readonly cap?: number;
}

/** preview 的 `next`：一条规则，或从计划（连同事实）算出它的函数。 */
type PreviewNext<Context, Plan, Facts> =
  | PreviewNextRule<Context, Plan>
  | ((planned: Readonly<PublicationPlan<Plan, Facts>>) => Readonly<NextProjection>);

/** 一次 apply 或 recover 之后的阶段；apply 带着它的请求与计划，recover 只有结局。 */
export type PublicationMutationPhase<Request, Plan, Outcome> =
  | Readonly<{
      readonly mode: "apply";
      readonly request: Readonly<EffectOf<Request>>;
      readonly plan: Plan;
      readonly outcome: Outcome;
    }>
  | Readonly<{ readonly mode: "recover"; readonly outcome: Outcome }>;

export type PublicationPhase<Request, Plan, Facts, Outcome> =
  | Readonly<{
      readonly mode: "preview";
      readonly request: Readonly<EffectOf<Request>>;
      readonly planned: Readonly<PublicationPlan<Plan, Facts>>;
    }>
  | PublicationMutationPhase<Request, Plan, Outcome>;

type PublicationBody = Readonly<Record<string, unknown>>;

/**
 * 结果框架：preview 是 `{ kind, schemaVersion, tool, mode, status, blockers, planDigest, next, ...正文 }`，
 * 变更是 `{ kind, schemaVersion, tool, mode, next, ...正文 }`（正文带 `disposition`）。MCP 边界按规范 JSON
 * 输出，键的次序不进字节。
 */
export interface PublicationFrame<Request, Context, Plan, Facts, Outcome> {
  readonly previewKind: string;
  readonly mutationKind: string;
  readonly schemaVersion: number;
  readonly previewBody: (
    context: Context,
    request: Readonly<EffectOf<Request>>,
    planned: Readonly<PublicationPlan<Plan, Facts>>,
  ) => PublicationBody | Promise<PublicationBody>;
  /** 变更结果的正文与它的 `next`：两者出自同一次观察。 */
  readonly mutation: (
    context: Context,
    phase: PublicationMutationPhase<Request, Plan, Outcome>,
  ) => Promise<Readonly<{ body: PublicationBody; next: Readonly<NextProjection> }>>;
}

/** 自己组装结果的工具（维护）：外壳给它算好的 `next`，结果的形状由它决定。 */
export interface PublicationOwnResult<Request, Context, Plan, Facts, Outcome> {
  readonly mutationNext: (
    context: Context,
    phase: PublicationMutationPhase<Request, Plan, Outcome>,
  ) => Readonly<NextProjection> | Promise<Readonly<NextProjection>>;
  readonly assemble: (
    context: Context,
    phase: PublicationPhase<Request, Plan, Facts, Outcome>,
    next: Readonly<NextProjection>,
  ) => unknown;
}

export interface PublicationSpec<
  Request extends PublicationRequest,
  Field extends keyof RecoverOf<Request> & string,
  Context,
  Plan,
  Facts,
  Outcome,
> {
  /** apply 与 recover 的工作区范围；preview 恒为 `read`。维护自己持有它的门。 */
  readonly scope: "shared" | "exclusive" | "maintenance";
  /** `apply` 不带 `planDigest` 时就地推导并执行；阻塞时返回 preview 形状的结果。缺省不允许。 */
  readonly directApply?: boolean;
  /** recover 分支里操作标识的成员名；它的类型（连同品牌）原样交给 `recover`。 */
  readonly operationIdField: Field;
  readonly open: (root: RootedDirectory, request: Readonly<Request>) => Promise<Context>;
  readonly close?: (context: Context) => Promise<void>;
  /** 除工作区根与 home 之外还必须脱敏的值，例如 ledger 根与宿主句柄。 */
  readonly privateValues?: (context: Context) => Iterable<string>;
  /** 零写推导计划；preview 与 apply 共用同一函数，apply 靠它重算并比对摘要。 */
  readonly plan: (
    context: Context,
    request: Readonly<EffectOf<Request>>,
  ) => Promise<Readonly<PublicationPlan<Plan, Facts>>>;
  /** 执行已重算且摘要相符的计划；事务内部仍可再次验证。 */
  readonly apply: (
    context: Context,
    request: Readonly<EffectOf<Request>>,
    plan: Plan,
  ) => Promise<Outcome>;
  readonly recover: (context: Context, operationId: RecoverOf<Request>[Field]) => Promise<Outcome>;
  readonly previewNext: PreviewNext<Context, Plan, Facts>;
  readonly result:
    | PublicationFrame<Request, Context, Plan, Facts, Outcome>
    | PublicationOwnResult<Request, Context, Plan, Facts, Outcome>;
}

/** 绑定交进来的其余部分：工具名、合同唯一一次请求解析与唯一一次结果准入。 */
export interface PublicationTransaction<
  Request extends PublicationRequest,
  Field extends keyof RecoverOf<Request> & string,
  Context,
  Plan,
  Facts,
  Outcome,
  Result,
> extends PublicationSpec<Request, Field, Context, Plan, Facts, Outcome> {
  readonly tool: WakeflowToolName;
  readonly parseRequest: (value: JsonValue) => Readonly<Request>;
  readonly admitResult: (value: unknown) => Readonly<Result>;
}

function isRecover<Request extends PublicationRequest>(
  request: Readonly<Request>,
): request is Readonly<RecoverOf<Request>> {
  return request.mode === "recover";
}

function isEffect<Request extends PublicationRequest>(
  request: Readonly<Request>,
): request is Readonly<EffectOf<Request>> {
  return request.mode === "preview" || request.mode === "apply";
}

/** 只有声明了 `directApply` 的命令可以不带摘要 apply；preview 与 recover 从不带摘要。 */
function admitPlanDigest(request: Readonly<PublicationRequest>, directApply: boolean): void {
  if (request.mode === "apply" && request.planDigest === undefined && !directApply) {
    fail("invalid-request", "plan-digest-required", "$request.planDigest");
  }
  if (request.mode !== "apply" && request.planDigest !== undefined) {
    fail("invalid-request", "plan-digest-unexpected", "$request.planDigest");
  }
}

function previewNextOf<Context, Plan, Facts>(
  rule: PreviewNext<Context, Plan, Facts>,
  context: Context,
  planned: Readonly<PublicationPlan<Plan, Facts>>,
): Readonly<NextProjection> {
  if (typeof rule === "function") return rule(planned);
  const plan = planned.plan;
  if (planned.status === "ready" && plan !== null) {
    const frontier = typeof rule.ready === "function" ? rule.ready(plan) : rule.ready;
    return nextAt(
      frontier,
      rule.readyOwner === undefined ? {} : { owner: rule.readyOwner(plan, context) },
    );
  }
  // 只被路由挡下（`route:<前沿>`）的预览点名那个前沿：那就是此刻要做的一步（1.4.12 批 E2a）。
  const route = /^route:(.+)$/u.exec(
    planned.blockers.length === 1 ? (planned.blockers[0] ?? "") : "",
  );
  const routed = route?.[1];
  if (rule.blocked === undefined && routed !== undefined && isFrontier(routed)) {
    return nextAt(routed, { blockers: planned.blockers });
  }
  if (rule.blocked === undefined) return blockedNext(planned.blockers, "controller", rule.cap);
  return nextAt(rule.blocked, {
    blockers: planned.blockers,
    ...(rule.cap === undefined ? {} : { cap: rule.cap }),
  });
}

function isFrontier(value: string): value is WakeflowFrontier {
  return Object.hasOwn(NEXT_FRONTIER_TABLE, value);
}

async function closeNothing(): Promise<void> {}

/**
 * 执行一个效果型公共命令；`execution` 是注入的执行选项，不是请求的一部分，原样交给命令外壳（取消信号、
 * 过期制品守卫、写者戳）。
 */
export async function runPublicationTransaction<
  Request extends PublicationRequest,
  Field extends keyof RecoverOf<Request> & string,
  Context,
  Plan,
  Facts,
  Outcome,
  Result,
>(
  transaction: Readonly<
    PublicationTransaction<Request, Field, Context, Plan, Facts, Outcome, Result>
  >,
  value: unknown,
  execution: Readonly<CommandExecution> = {},
): Promise<Readonly<Result>> {
  const { result, tool } = transaction;

  const previewResult = async (
    context: Context,
    request: Readonly<EffectOf<Request>>,
    planned: Readonly<PublicationPlan<Plan, Facts>>,
  ): Promise<unknown> => {
    const next = previewNextOf(transaction.previewNext, context, planned);
    if ("assemble" in result) {
      return result.assemble(context, Object.freeze({ mode: "preview", request, planned }), next);
    }
    return {
      kind: result.previewKind,
      schemaVersion: result.schemaVersion,
      tool,
      mode: "preview",
      status: planned.status,
      blockers: planned.blockers,
      planDigest: planned.digest,
      next,
      ...(await result.previewBody(context, request, planned)),
    };
  };

  const mutationResult = async (
    context: Context,
    phase: PublicationMutationPhase<Request, Plan, Outcome>,
  ): Promise<unknown> => {
    if ("assemble" in result) {
      return result.assemble(context, phase, await result.mutationNext(context, phase));
    }
    const { body, next } = await result.mutation(context, phase);
    return {
      kind: result.mutationKind,
      schemaVersion: result.schemaVersion,
      tool,
      mode: phase.mode,
      next,
      ...body,
    };
  };

  /** 按模式走一遍：recover 直接恢复；preview 与 apply 先计划，apply 再核对并执行。 */
  const settle = async (context: Context, request: Readonly<Request>): Promise<unknown> => {
    if (isRecover(request)) {
      const outcome = await transaction.recover(context, request[transaction.operationIdField]);
      return mutationResult(context, Object.freeze({ mode: "recover", outcome }));
    }
    // 请求 Schema 只认这三种模式；外壳不认识 Schema，所以自己再说一次。
    if (!isEffect(request)) fail("invalid-request", "mode", "$request.mode");
    const planned = await transaction.plan(context, request);
    const { plan, digest } = planned;
    const ready = planned.status === "ready" && plan !== null && digest !== null;
    // 一次调用即应用：准入已保证只有声明了 directApply 的命令能不带摘要走到这里。阻塞时不写，交回 preview。
    if (request.mode === "preview" || (request.planDigest === undefined && !ready)) {
      return previewResult(context, request, planned);
    }
    if (planned.status !== "ready" || plan === null || digest === null) {
      fail("precondition-failed", "plan-blocked", "$request.planDigest");
    }
    if (request.planDigest !== undefined && digest !== request.planDigest) {
      fail("precondition-failed", "plan-drift", "$request.planDigest");
    }
    const outcome = await transaction.apply(context, request, plan);
    return mutationResult(context, Object.freeze({ mode: "apply", request, plan, outcome }));
  };

  return runCommandShell<Readonly<Request>, Readonly<Request>, Context, Readonly<Result>>(
    {
      tool,
      scope: ({ input }) => (input.mode === "preview" ? "read" : transaction.scope),
      parseRequest: (json) => {
        const request = transaction.parseRequest(json);
        return { envelope: request, input: request };
      },
      open: transaction.open,
      close: transaction.close ?? closeNothing,
      ...(transaction.privateValues === undefined
        ? {}
        : { privateValues: transaction.privateValues }),
    },
    value,
    ({ input }) => admitPlanDigest(input, transaction.directApply === true),
    async (context, { input }) => transaction.admitResult(await settle(context, input)),
    execution,
  );
}
