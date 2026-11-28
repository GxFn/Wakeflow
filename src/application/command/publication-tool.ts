import type { WakeflowToolName } from "../../contracts/vocabulary/wakeflow-tool-names.js";
import type { RootedDirectory } from "../../foundation/filesystem/rooted-directory.js";
import type { CommandExecution } from "../../kernel/command-shell.js";
import {
  type PublicationRequest,
  type PublicationSpec,
  type RecoverOf,
  runPublicationTransaction,
} from "../../kernel/publication-transaction.js";
import type { WakeflowToolContract } from "../../kernel/tool-registry.js";
import type { WakeflowHostRuntime } from "../../workspace/host/wakeflow-host.js";
import { afterMutationRefresh } from "../observation/active-projection-refresh.js";
import { defineTool, type WakeflowTool } from "./tool-definition.js";

/**
 * Wakeflow Application / Command：效果型工具的绑定（ADR-0013 决定 C；主题 C 批 P）。
 *
 * 内核的发布事务持有模式、摘要、preview 的 `next` 与结果框架；这里把合同（唯一一次请求解析与结果准入、
 * 工具名）、组合根交给每次调用的宿主与执行选项、以及变更之后的活动投影刷新绑上去。刷新对每个工具都一样：
 * apply 与 recover 交回之后刷新一次（刷新失败不否定已经落下的结果，取消只跳过刷新）；preview 与阻塞的
 * 一次调用即应用什么都没写，不刷新。
 */

/**
 * 效果型工具的规格：内核规格，只是 `open` 还拿到宿主与执行选项。上下文带着它打开时的工作区根，刷新用它。
 * `Execution` 是工具自己的执行扩展（维护的文件系统探测、需求发布的内联文档），只能由进程内的调用方注入。
 */
export type PublicationToolSpec<
  Request extends PublicationRequest,
  Field extends keyof RecoverOf<Request> & string,
  Context extends { readonly root: RootedDirectory },
  Plan,
  Facts,
  Outcome,
  Execution extends CommandExecution = CommandExecution,
> = Omit<PublicationSpec<Request, Field, Context, Plan, Facts, Outcome>, "open"> & {
  readonly open: (
    root: RootedDirectory,
    request: Readonly<Request>,
    host: Readonly<WakeflowHostRuntime>,
    execution: Partial<Execution>,
  ) => Promise<Context>;
};

/** 效果型工具：合同加发布事务；`execution` 原样交给命令外壳（取消信号、过期制品守卫、写者戳）。 */
export function definePublicationTool<
  Name extends WakeflowToolName,
  Request extends PublicationRequest,
  Result,
  Field extends keyof RecoverOf<Request> & string,
  Context extends { readonly root: RootedDirectory },
  Plan,
  Facts,
  Outcome,
  Execution extends CommandExecution = CommandExecution,
>(
  contract: Readonly<WakeflowToolContract<Name, Request, Result>>,
  spec: Readonly<PublicationToolSpec<Request, Field, Context, Plan, Facts, Outcome, Execution>>,
): WakeflowTool<Name, Request, Result, Execution> {
  return defineTool<Name, Request, Result, Execution>(
    contract,
    (host, value, given?: Execution) => {
      // 同一份选项，两种看法：外壳读公共的那几项，切片的 `open` 还读工具自己的扩展。
      const execution: Readonly<CommandExecution> = given ?? {};
      const sliceExecution: Partial<Execution> = given ?? {};
      return runPublicationTransaction(
        {
          ...spec,
          tool: contract.name,
          parseRequest: contract.parseRequest,
          admitResult: contract.admitResult,
          open: (root, request) => spec.open(root, request, host, sliceExecution),
          apply: (context, request, plan) =>
            afterMutationRefresh(context.root, execution.signal, () =>
              spec.apply(context, request, plan),
            ),
          recover: (context, operationId) =>
            afterMutationRefresh(context.root, execution.signal, () =>
              spec.recover(context, operationId),
            ),
        },
        value,
        execution,
      );
    },
  );
}
