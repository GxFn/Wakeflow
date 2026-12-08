import type { WakeflowToolName } from "../../contracts/vocabulary/wakeflow-tool-names.js";
import type { RootedDirectory } from "../../foundation/filesystem/rooted-directory.js";
import { deriveDemandRouteNext } from "../../governance/controller/demand-controller-route.js";
import {
  appendDemandCommand,
  closeDemandToolAuthority,
  type DemandAppendEventType,
  type DemandAppendRequest,
  type DemandAppendSteps,
  type DemandEventLookup,
  demandAppendReceipt,
  demandEventLookup,
  openDemandToolAuthority,
} from "../../governance/demand/demand-append.js";
import type { DemandOperationAuthorityContext } from "../../governance/demand/demand-operation-authority-context.js";
import type { DemandEventSourcingAggregate } from "../../governance/demand/event-sourcing/demand-event-sourcing-aggregate.js";
import { type CommandExecution, runCommandShell } from "../../kernel/command-shell.js";
import type { WakeflowToolContract } from "../../kernel/tool-registry.js";
import {
  resolveWakeflowHostView,
  type WakeflowHostRuntime,
  type WakeflowHostView,
} from "../../workspace/host/wakeflow-host.js";
import { afterMutationRefresh } from "../observation/active-projection-refresh.js";
import { defineTool, type WakeflowTool } from "./tool-definition.js";

/**
 * Wakeflow Application / Command：追加工具的绑定（ADR-0013 决定 C；主题 C 批 A）。
 *
 * 追加协议本身在 governance（`appendDemandCommand`）；这里只把它绑到一次工具调用上，每个追加工具一样：在命令
 * 外壳的共享范围里打开 Demand、按工作区配置解析一次宿主看法，追加与切片的收尾之后刷新一次活动投影，从本次
 * 提交之后的路由派生 `next`，套上结果的框架（种类、版本、工具名、状态、Demand、提交回执、`next`）后准入。
 * 切片只给它的三步、请求到输入的映射与结果的主体。
 */

/** 切片每一步拿到的这次调用：工作区根、Demand 的权威、宿主看法、事件流的读法与注入的执行选项。 */
export interface DemandAppendScope {
  readonly workspaceRoot: RootedDirectory;
  readonly authority: Readonly<DemandOperationAuthorityContext>;
  readonly host: Readonly<WakeflowHostView>;
  readonly events: DemandEventLookup;
  readonly execution: Readonly<CommandExecution>;
}

/** 结果框架的成员由绑定写，主体不得再写一遍。 */
type DemandAppendFrameKey =
  | "kind"
  | "schemaVersion"
  | "tool"
  | "status"
  | "demandId"
  | "event"
  | "commit"
  | "stateDigest"
  | "next";

export type DemandAppendBody = object & { readonly [Key in DemandAppendFrameKey]?: never };

/** 一个追加工具的规格：三步之外，请求到输入、提交之后的收尾、`next` 的附加阻塞项与结果主体。 */
export interface DemandAppendToolSpec<
  Request extends DemandAppendRequest,
  Input,
  Pending,
  Outcome,
  EventType extends DemandAppendEventType,
> extends DemandAppendSteps<DemandAppendScope, Input, Pending, Outcome, EventType> {
  readonly kind: string;
  readonly schemaVersion: number;
  /** 新提交时结果的 `status`；缺省 `committed`，重放一律 `idempotent`。 */
  readonly committedStatus?: "recorded" | "rearmed";
  /** 解析时（打开根之前）由请求得到切片输入；这里的拒绝先于一切 I/O。 */
  input(request: Readonly<Request>): Input;
  /**
   * 追加之后、刷新之前的收尾（写许可文件、登记随附的证据）；交回 `next` 与主体所用的聚合——收尾又追加过事件时
   * 是重读的当前聚合——与主体所用的结局（收尾做了什么要进结果时由它带上，否则原样交回）。
   */
  settle?(
    scope: DemandAppendScope,
    outcome: Outcome,
    aggregate: Readonly<DemandEventSourcingAggregate>,
  ): Promise<Readonly<{ aggregate: Readonly<DemandEventSourcingAggregate>; outcome: Outcome }>>;
  /** 接在路由阻塞项之后的本工具阻塞项。 */
  nextBlockers?(outcome: Outcome): readonly string[];
  body(outcome: Outcome, aggregate: Readonly<DemandEventSourcingAggregate>): DemandAppendBody;
}

async function openDemandAppendScope(
  workspaceRoot: RootedDirectory,
  demandId: DemandAppendRequest["demandId"],
  host: Readonly<WakeflowHostRuntime>,
  execution: Readonly<CommandExecution>,
): Promise<DemandAppendScope> {
  const authority = await openDemandToolAuthority(workspaceRoot, demandId, execution.signal);
  return Object.freeze({
    workspaceRoot,
    authority,
    // ADR-0025 D1：这个工作区配置的窗口传输决定 profile 与资产期望；此后本次调用只读这一份。
    host: resolveWakeflowHostView(host.current, authority.config.model),
    events: demandEventLookup(authority.demandRoot, execution.signal),
    execution,
  });
}

/** 登记一个追加工具：合同加规格；`execution` 原样交给命令外壳（取消、过期制品守卫、写者戳）。 */
export function defineDemandAppendTool<
  Name extends WakeflowToolName,
  Request extends DemandAppendRequest & { readonly root: string },
  Result,
  Input,
  Pending,
  Outcome,
  EventType extends DemandAppendEventType,
>(
  contract: Readonly<WakeflowToolContract<Name, Request, Result>>,
  spec: Readonly<DemandAppendToolSpec<NoInfer<Request>, Input, Pending, Outcome, EventType>>,
): WakeflowTool<Name, Request, Result> {
  return defineTool(contract, (host, value, execution = {}) =>
    runCommandShell<Readonly<Request>, Input, DemandAppendScope, Readonly<Result>>(
      {
        tool: contract.name,
        scope: () => "shared",
        parseRequest: (json) => {
          const request = contract.parseRequest(json);
          return { envelope: request, input: spec.input(request) };
        },
        open: (root, request) => openDemandAppendScope(root, request.demandId, host, execution),
        close: (scope) => closeDemandToolAuthority(scope.authority),
        privateValues: (scope) => [scope.authority.ledgerRoot.absolutePath],
      },
      value,
      () => undefined,
      async (scope, binding) => {
        const appended = await afterMutationRefresh(
          binding.workspaceRoot,
          execution.signal,
          async () => {
            const result = await appendDemandCommand(
              scope,
              binding.envelope,
              binding.requestDigest,
              binding.input,
              spec,
              { writer: execution.writer ?? null, signal: execution.signal },
            );
            const settled =
              spec.settle === undefined
                ? result
                : await spec.settle(scope, result.outcome, result.aggregate);
            return { ...result, aggregate: settled.aggregate, outcome: settled.outcome };
          },
        );
        const routed = await deriveDemandRouteNext(
          scope.authority.demandRoot,
          scope.authority.ledgerRoot,
          { ...scope.authority.loaded, aggregate: appended.aggregate },
          { errorPath: "$request.demandId", signal: execution.signal },
        );
        const blockers = spec.nextBlockers?.(appended.outcome) ?? [];
        return contract.admitResult({
          kind: spec.kind,
          schemaVersion: spec.schemaVersion,
          tool: contract.name,
          status:
            appended.disposition === "committed"
              ? (spec.committedStatus ?? "committed")
              : "idempotent",
          demandId: binding.envelope.demandId,
          ...spec.body(appended.outcome, appended.aggregate),
          ...demandAppendReceipt(appended.commit),
          next:
            blockers.length === 0
              ? routed
              : { ...routed, blockers: [...routed.blockers, ...blockers] },
        });
      },
      execution,
    ),
  );
}
