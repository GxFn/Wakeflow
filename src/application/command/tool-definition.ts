import type { WakeflowToolName } from "../../contracts/vocabulary/wakeflow-tool-names.js";
import type { RootedDirectory } from "../../foundation/filesystem/rooted-directory.js";
import { type CommandExecution, runCommandShell } from "../../kernel/command-shell.js";
import type { WakeflowToolContract, WakeflowToolRegistration } from "../../kernel/tool-registry.js";
import type { WakeflowHostRuntime } from "../../workspace/host/wakeflow-host.js";
import { afterMutationRefresh } from "../observation/active-projection-refresh.js";

/**
 * Wakeflow Application / Command：把一个工具的合同与它的运行绑在一起（ADR-0013 决定 B、C；主题 C 批 R）。
 *
 * 每个能力切片在自己的 `tool.ts` 里用这里的工厂登记它的工具，一个工具一次。工厂在命令外壳里跑合同唯一一次
 * 请求解析、对主体交回的值跑唯一一次结果准入；变更之后的活动投影刷新也只在这里绑定一次。切片只给打开上下文、
 * 组装结果的主体与（操作工具的）范围。宿主是组合根交给每次调用的那一个运行时值（批 H）。
 */

/** 一个登记好的公共工具：合同加 `run(host, value, execution)`。 */
export type WakeflowTool<
  Name extends WakeflowToolName = WakeflowToolName,
  Request = unknown,
  Result = unknown,
  Execution extends CommandExecution = CommandExecution,
> = WakeflowToolRegistration<WakeflowHostRuntime, Name, Request, Result, Execution>;

/** 读工具的规格：打开上下文、组装结果；从不写。 */
export interface ReadToolSpec<Request extends { readonly root: string }, Context> {
  open(
    root: RootedDirectory,
    request: Readonly<Request>,
    host: Readonly<WakeflowHostRuntime>,
    execution: Readonly<CommandExecution>,
  ): Promise<Context>;
  close?(context: Context): Promise<void>;
  /** 除工作区根与 home 之外还必须脱敏的值，例如 ledger 根与宿主句柄。 */
  privateValues?(context: Context): Iterable<string>;
  /** 组装公共结果；外壳随后对它跑合同的结果准入、脱敏与上限检查，切片不再自己准入。 */
  body(context: Context, request: Readonly<Request>): Promise<unknown>;
}

/** 操作工具的规格：同一个工具按请求要么只读、要么在共享范围里变更；变更之后刷新活动投影。 */
export interface OperationToolSpec<Request extends { readonly root: string }, Context>
  extends ReadToolSpec<Request, Context> {
  scope(request: Readonly<Request>): "read" | "shared";
  /** 请求隐私扫描跳过的字段路径（见命令外壳）；只给只进私有回执的原文字段。 */
  readonly requestPrivacyExemptPaths?: readonly string[];
}

async function closeNothing(): Promise<void> {}

/**
 * 合同加一个现成的运行：组合工具（快速 Demand、续接一步）用它，追加与效果工具在批 A、P 换上自己的外壳之前
 * 也用它包住今天的入口。
 */
export function defineTool<
  Name extends WakeflowToolName,
  Request,
  Result,
  Execution extends CommandExecution = CommandExecution,
>(
  contract: Readonly<WakeflowToolContract<Name, Request, Result>>,
  run: (
    host: Readonly<WakeflowHostRuntime>,
    value: unknown,
    execution?: Readonly<Execution>,
  ) => Promise<Readonly<Result>>,
): WakeflowTool<Name, Request, Result, Execution> {
  return Object.freeze({ ...contract, run });
}

/**
 * 操作工具：范围不是 `read` 的调用在共享范围里跑主体，主体交回之后刷新一次活动投影（刷新失败不否定已经
 * 落下的结果，取消只跳过刷新）；然后才准入结果。被拒绝的决定在主体里抛出，不会刷新。
 */
export function defineOperationTool<
  Name extends WakeflowToolName,
  Request extends { readonly root: string },
  Result,
  Context,
>(
  contract: Readonly<WakeflowToolContract<Name, Request, Result>>,
  spec: Readonly<OperationToolSpec<NoInfer<Request>, Context>>,
): WakeflowTool<Name, Request, Result> {
  return defineTool(contract, (host, value, execution = {}) =>
    runCommandShell<Readonly<Request>, Readonly<Request>, Context, Readonly<Result>>(
      {
        tool: contract.name,
        scope: ({ input }) => spec.scope(input),
        parseRequest: (json) => {
          const request = contract.parseRequest(json);
          return { envelope: request, input: request };
        },
        open: (root, request) => spec.open(root, request, host, execution),
        close: spec.close ?? closeNothing,
        ...(spec.privateValues === undefined ? {} : { privateValues: spec.privateValues }),
        ...(spec.requestPrivacyExemptPaths === undefined
          ? {}
          : { requestPrivacyExemptPaths: spec.requestPrivacyExemptPaths }),
      },
      value,
      () => undefined,
      async (context, binding) => {
        const assemble = () => spec.body(context, binding.input);
        const assembled =
          spec.scope(binding.input) === "read"
            ? await assemble()
            : await afterMutationRefresh(binding.workspaceRoot, execution.signal, assemble);
        return contract.admitResult(assembled);
      },
      execution,
    ),
  );
}

/** 读工具：范围恒为 `read` 的操作工具，从不过过期制品守卫，也从不刷新。 */
export function defineReadTool<
  Name extends WakeflowToolName,
  Request extends { readonly root: string },
  Result,
  Context,
>(
  contract: Readonly<WakeflowToolContract<Name, Request, Result>>,
  spec: Readonly<ReadToolSpec<NoInfer<Request>, Context>>,
): WakeflowTool<Name, Request, Result> {
  return defineOperationTool(contract, { ...spec, scope: () => "read" });
}
