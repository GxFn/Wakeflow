import type { WakeflowTool } from "../application/command/tool-definition.js";
import type { DemandCompletionResult } from "../capabilities/demand/contract.js";
import type { ImplementationReviewDecisionResult } from "../capabilities/result-review/contract.js";
import type { TargetTaskPlanningResult } from "../capabilities/tasking/contract.js";
import type { WakeflowDemandCancellationResultV1 } from "../contracts/generated/entrypoints/wakeflow-demand-cancellation-result.generated.js";
import type { WakeflowStatusResultV2 } from "../contracts/generated/entrypoints/wakeflow-status-result.generated.js";
import { computeSha256Digest } from "../foundation/crypto/sha256.js";
import { encodeUtf8 } from "../foundation/text/utf8.js";
import type { CommandExecution } from "../kernel/command-shell.js";
import { fail, toWakeflowError } from "../kernel/error.js";
import type { WakeflowHostRuntime } from "../workspace/host/wakeflow-host.js";

/**
 * Wakeflow Entrypoint / MCP：接受之后紧接着的那一步，一次调用（ADR-0029 决定 9、10，1.4 第 4 段）。
 *
 * 实现评审的 accept 请求可以带上两样之一：
 * - `thenPlan`——下一份任务包："接受上一份并续接下一份"；
 * - `thenComplete`——"接受即归档"：完成的预览没有阻塞项时直接完成并归档，快速 Demand 就这样收尾。
 *
 * 这里按顺序执行现有的工具：先记下决定，决定落账之后再走第二步。每个工具各自是一次提交、各自校验
 * 自己的请求；这不是一个跨切片的事务：第二步被拒或被阻塞时 accept 仍然成立，结果里带着原因，
 * Controller 用对应的工具接着做即可。切片之间互不引用，所以这个组合放在入口层。谱系规则与完成的各道门
 * 都不变，仍由规划与完成自己把关。每一步都带同一份执行选项，所以过期制品守卫在每次内层变更之前各过一次
 * （裁定 X2）：两步之间制品被换掉时，第二步以 `runtime-artifact-outdated` 被拒并随结果交回。
 *
 * 完成与取消也在这里接一步（1.4.13 N，H62，使用者裁决甲）：归档之后 Demand 切片的 `next` 是空的（根已经删了，
 * 它说不出工作区的事），这一次调用归档了 Demand 时，再用同一份执行选项读一次不带 Demand 的 status，把那次读的
 * `next`（与这个调用者自己读 `wakeflow_status` 得到的一样）放进结果。那一读被拒时结果原样交回，`next` 仍是空的。
 */

interface FollowUp {
  readonly root: unknown;
  readonly demandId: unknown;
  readonly idempotencyKey: string;
  readonly decision: unknown;
  readonly plan: Readonly<{ readonly taskPackage: unknown; readonly planReview: unknown }> | null;
  readonly complete: boolean;
}

function recordOf(value: unknown): Readonly<Record<string, unknown>> | null {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Readonly<Record<string, unknown>>)
    : null;
}

/** 请求里的后续一步；两样都没带即 null。形状不对的交给决定自己的 Schema 去拒绝。 */
function followUpOf(value: unknown): Readonly<FollowUp> | null {
  const request = recordOf(value);
  if (request === null || typeof request.idempotencyKey !== "string") return null;
  const thenPlan = recordOf(request.thenPlan);
  const complete = request.thenComplete === true;
  if (thenPlan === null && !complete) return null;
  return Object.freeze({
    root: request.root,
    demandId: request.demandId,
    idempotencyKey: request.idempotencyKey,
    decision: request.decision,
    plan:
      thenPlan === null
        ? null
        : Object.freeze({ taskPackage: thenPlan.taskPackage, planReview: thenPlan.planReview }),
    complete,
  });
}

/** 在记下任何东西之前拒绝说不通的组合。 */
function assertFollowUp(followUp: Readonly<FollowUp>): void {
  if (followUp.plan !== null && followUp.complete) {
    fail("invalid-request", "then-plan-and-then-complete", "$request.thenComplete");
  }
  if (followUp.decision !== "accept") {
    fail(
      "invalid-request",
      followUp.complete ? "then-complete-requires-accept" : "then-plan-requires-accept",
      followUp.complete ? "$request.thenComplete" : "$request.thenPlan",
    );
  }
}

/** 规划这一步的幂等键：由决定的键派生，长度固定，所以同一次调用重放时两步都重放。 */
function followUpIdempotencyKey(decisionKey: string): string {
  const digest = computeSha256Digest(encodeUtf8(decisionKey, "$request.idempotencyKey"));
  return `then-plan.${digest.slice("sha256:".length, "sha256:".length + 40)}`;
}

/**
 * 规划所依据的流修订：决定事件自己的修订。accept 的那次提交只有这一个事件，所以它就是决定落账之后的
 * 那一刻；取它而不取结果里 `next` 的修订，是因为重放时 `next` 说的是现在——规划的请求必须与第一次
 * 逐字节相同，幂等重放才认它。两步之间若有别的窗口先提交了，规划以修订不符被拒并随结果交回。
 */
function revisionAfter(decided: Readonly<ImplementationReviewDecisionResult>): number {
  return decided.event.streamRevision;
}

type Decided = Readonly<ImplementationReviewDecisionResult>;
type DecisionTool = WakeflowTool<
  "wakeflow_record_implementation_review_decision",
  unknown,
  ImplementationReviewDecisionResult
>;
type PlanTool = WakeflowTool<"wakeflow_plan_target_task", unknown, TargetTaskPlanningResult>;
type CompleteTool = WakeflowTool<"wakeflow_complete_demand", unknown, DemandCompletionResult>;

/** 内层每一步共用的调用：组合根的宿主运行时与同一份执行选项。 */
interface Step {
  readonly host: Readonly<WakeflowHostRuntime>;
  readonly execution: Readonly<CommandExecution>;
}

/** 第二步的已归类拒绝随结果交回；取消与没人认领的错误（编程错误的出口）照常上抛。 */
function refusalOf(error: unknown, step: Readonly<Step>, path: string) {
  if (step.execution.signal?.aborted === true) throw error;
  const failure = toWakeflowError(error, path);
  if (failure.code === "unexpected") throw error;
  return failure.toPublicDetails();
}

async function planNext(
  decided: Decided,
  followUp: Readonly<FollowUp>,
  plan: PlanTool,
  step: Readonly<Step>,
): Promise<Decided> {
  try {
    const planning = await plan.run(
      step.host,
      {
        root: followUp.root,
        demandId: followUp.demandId,
        idempotencyKey: followUpIdempotencyKey(followUp.idempotencyKey),
        expectedStreamRevision: revisionAfter(decided),
        taskPackage: followUp.plan?.taskPackage,
        ...(followUp.plan?.planReview === undefined
          ? {}
          : { planReview: followUp.plan.planReview }),
      },
      step.execution,
    );
    // 下一步从规划的结果继续：决定自己的 `next` 说的是规划之前的那一刻。
    return Object.freeze({
      ...decided,
      next: planning.next,
      thenPlan: Object.freeze({ status: "planned" as const, planning }),
    });
  } catch (error: unknown) {
    return Object.freeze({
      ...decided,
      thenPlan: Object.freeze({
        status: "refused" as const,
        error: refusalOf(error, step, "$request.thenPlan"),
      }),
    });
  }
}

async function completeNow(
  decided: Decided,
  followUp: Readonly<FollowUp>,
  complete: CompleteTool,
  step: Readonly<Step>,
): Promise<Decided> {
  try {
    const request = { root: followUp.root, demandId: followUp.demandId };
    const preview = await complete.run(step.host, { ...request, mode: "preview" }, step.execution);
    if (preview.kind !== "WakeflowDemandCompletionPreview") {
      fail("unexpected", "completion-preview", "$request.thenComplete");
    }
    if (preview.status !== "ready" || preview.planDigest === null) {
      // 还有别的目标没做完、还缺证据……完成的门说了算；accept 已经记下，next 仍是决定给出的那一步。
      return Object.freeze({
        ...decided,
        thenComplete: Object.freeze({ status: "blocked" as const, blockers: preview.blockers }),
      });
    }
    const completion = await complete.run(
      step.host,
      { ...request, mode: "apply", planDigest: preview.planDigest },
      step.execution,
    );
    return Object.freeze({
      ...decided,
      next: completion.next,
      thenComplete: Object.freeze({ status: "completed" as const, completion }),
    });
  } catch (error: unknown) {
    return Object.freeze({
      ...decided,
      thenComplete: Object.freeze({
        status: "refused" as const,
        error: refusalOf(error, step, "$request.thenComplete"),
      }),
    });
  }
}

type ArchiveResult = DemandCompletionResult | Readonly<WakeflowDemandCancellationResultV1>;
type StatusTool = WakeflowTool<"wakeflow_status", unknown, Readonly<WakeflowStatusResultV2>>;

/**
 * 完成或取消工具加工作区的下一步：同一个合同，`run` 先跑归档的工具；结果是归档的变更（`apply` 或 `recover`——
 * 已完成、已取消、已在先前提交、或恢复补完，四种都意味着 Demand 已归档）时，再读不带 Demand 的 status，用它的
 * `next` 换掉空的那个。预览原样交回，不带 planDigest 直接应用的完成被阻塞时也是（它交回的是带阻塞项的预览）；只有
 * 被拒的调用在那一读之前就抛出。那一读的已归类拒绝丢下、结果原样交回（变更已经提交，不让它报错）；取消与没人认领的错误照常上抛。
 */
export function withWorkspaceNext<
  Name extends "wakeflow_complete_demand" | "wakeflow_cancel_demand",
  Result extends ArchiveResult,
>(
  tool: WakeflowTool<Name, unknown, Result>,
  status: StatusTool,
): WakeflowTool<Name, unknown, Result> {
  return Object.freeze({
    ...tool,
    run: async (
      host: Readonly<WakeflowHostRuntime>,
      value: unknown,
      execution: Readonly<CommandExecution> = {},
    ): Promise<Readonly<Result>> => {
      const archived = await tool.run(host, value, execution);
      if (archived.mode === "preview") return archived;
      const step = Object.freeze({ host, execution });
      try {
        const workspace = await status.run(host, { root: recordOf(value)?.root }, execution);
        return Object.freeze({ ...archived, next: workspace.next });
      } catch (error: unknown) {
        refusalOf(error, step, "$request.root");
        return archived;
      }
    },
  });
}

/** 决定工具加续接一步：同一个合同，`run` 先记下决定，再按请求规划下一份或完成。 */
export function withFollowUp(
  decision: DecisionTool,
  inner: Readonly<{ readonly plan: PlanTool; readonly complete: CompleteTool }>,
): DecisionTool {
  return Object.freeze({
    ...decision,
    run: async (
      host: Readonly<WakeflowHostRuntime>,
      value: unknown,
      execution: Readonly<CommandExecution> = {},
    ): Promise<Decided> => {
      const followUp = followUpOf(value);
      if (followUp !== null) assertFollowUp(followUp);
      const decided = await decision.run(host, value, execution);
      if (followUp === null) return decided;
      const step = Object.freeze({ host, execution });
      return followUp.plan !== null
        ? planNext(decided, followUp, inner.plan, step)
        : completeNow(decided, followUp, inner.complete, step);
    },
  });
}
